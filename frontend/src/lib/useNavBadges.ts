import { useEffect, useRef, useState } from 'react';
import { AppState, AppStateStatus, DeviceEventEmitter } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useAuth } from '../contexts/AuthContext';
import { messageAPI, purchaseAPI } from '../services/api';
import { MESSAGE_UNREAD_REFRESH } from './messageUnreadEvents';
import { BUYER_SALE_NOTIFICATIONS_REFRESH } from './buyerSaleNotificationEvents';
import { wsClient } from '../services/ws';
import { showInAppBanner } from '../components/InAppBanner';

/**
 * Menüdeki okunmamış sayıları. Mobilde alt menü, masaüstünde
 * üst menü kullanır; aynı anda yalnızca biri `visible` olmalı. Üye olmayanda çalışmaz.
 */
export function useNavBadges(visible: boolean) {
  const { user } = useAuth();
  const userId = user?.id;
  const enabled = visible && !!userId;
  const [unreadTotal, setUnreadTotal] = useState(0);
  const [buyerSaleNotifyCount, setBuyerSaleNotifyCount] = useState(0);
  const [sellerOfferCount, setSellerOfferCount] = useState(0);
  const unreadFetchRef = useRef<{ lastAt: number; timer: any | null; inFlight: boolean }>({
    lastAt: 0,
    timer: null,
    inFlight: false,
  });

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const ref = unreadFetchRef.current;
    const fetchUnreadNow = async () => {
      if (ref.inFlight) return;
      ref.inFlight = true;
      try {
        const { data } = await messageAPI.getUnreadCount();
        if (!cancelled) setUnreadTotal(typeof data?.total === 'number' ? data.total : 0);
      } catch {
        if (!cancelled) setUnreadTotal(0);
      } finally {
        ref.inFlight = false;
      }
    };
    const fetchUnread = () => {
      const now = Date.now();
      const minGapMs = 1500;
      const dt = now - ref.lastAt;
      if (dt >= minGapMs) {
        ref.lastAt = now;
        void fetchUnreadNow();
        return;
      }
      if (ref.timer) return;
      ref.timer = setTimeout(() => {
        ref.timer = null;
        ref.lastAt = Date.now();
        void fetchUnreadNow();
      }, Math.max(0, minGapMs - dt));
    };

    fetchUnread();
    const onAppState = (state: AppStateStatus) => {
      if (state === 'active') fetchUnread();
    };
    const sub = AppState.addEventListener('change', onAppState);
    const ev = DeviceEventEmitter.addListener(MESSAGE_UNREAD_REFRESH, fetchUnread);
    const offWs = wsClient.on((evt) => {
      if (evt.type === 'refresh_unread') fetchUnread();
    });
    void wsClient.connect();
    return () => {
      cancelled = true;
      if (ref.timer) {
        clearTimeout(ref.timer);
        ref.timer = null;
      }
      sub.remove();
      ev.remove();
      offWs();
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const fetchBuyerSaleCount = async () => {
      try {
        const { data } = await purchaseAPI.getBuyerPendingConfirmations();
        const n = Array.isArray(data) ? data.length : 0;
        if (!cancelled) setBuyerSaleNotifyCount(n);
      } catch {
        if (!cancelled) setBuyerSaleNotifyCount(0);
      }
    };

    void fetchBuyerSaleCount();
    const fetchSellerOfferCount = async () => {
      try {
        const { data } = await purchaseAPI.getSellerPending();
        const n = Array.isArray(data) ? data.length : 0;
        if (!cancelled) setSellerOfferCount(n);
      } catch {
        if (!cancelled) setSellerOfferCount(0);
      }
    };
    void fetchSellerOfferCount();
    const onAppState = (state: AppStateStatus) => {
      if (state === 'active') {
        void fetchBuyerSaleCount();
        void fetchSellerOfferCount();
      }
    };
    const sub = AppState.addEventListener('change', onAppState);
    const ev = DeviceEventEmitter.addListener(BUYER_SALE_NOTIFICATIONS_REFRESH, fetchBuyerSaleCount);
    const offWs = wsClient.on((evt) => {
      if (evt.type === 'refresh_buyer_sales') void fetchBuyerSaleCount();
      if (evt.type === 'seller_offer_new') void fetchSellerOfferCount();
    });
    void wsClient.connect();
    return () => {
      cancelled = true;
      sub.remove();
      ev.remove();
      offWs();
    };
  }, [enabled]);

  const messagesBadge =
    enabled && unreadTotal > 0 ? (unreadTotal > 99 ? '99+' : unreadTotal) : undefined;

  const profileBadge =
    enabled && buyerSaleNotifyCount + sellerOfferCount > 0
      ? buyerSaleNotifyCount + sellerOfferCount > 99
        ? '99+'
        : buyerSaleNotifyCount + sellerOfferCount
      : undefined;

  return { messagesBadge, profileBadge };
}

/** Uygulama açıkken gelen mesaj, teklif ve sorular için bildirim. Kök düzende bir kez çağrılır. */
export function useInAppNotifications() {
  const router = useRouter();
  const userId = useAuth().user?.id;
  const enabled = !!userId;
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    if (!enabled) return;
    const off = wsClient.on((evt) => {
      if (evt.type === 'message_new') {
        const m = (evt as any).message;
        const listingId = String(m?.listingId || '');
        const otherUserId = String(m?.senderId || '');
        // Kendi gönderdiğimiz ya da zaten ekranda açık olan sohbet için bildirim gösterme.
        if (otherUserId === String(userId)) return;
        if (pathnameRef.current === `/chat/${listingId}/${otherUserId}`) return;
        const title = 'Yeni mesaj';
        const body = String(m?.text || '').trim() || (m?.image ? 'Fotoğraf' : 'Yeni mesaj');
        showInAppBanner({
          title,
          body,
          onPress: () => {
            if (listingId && otherUserId) router.push(`/chat/${listingId}/${otherUserId}`);
            else router.push('/(tabs)/messages');
          },
        });
      }
      if (evt.type === 'seller_offer_new') {
        const listingId = String((evt as any).listingId || '');
        showInAppBanner({
          title: 'Satın alma isteği',
          body: 'İlanınızı satın almak isteyen biri var.',
          onPress: () => {
            if (listingId) router.push(`/listing/${listingId}`);
            else router.push('/(tabs)/profile');
          },
        });
      }
      if (evt.type === 'notification_new') {
        showInAppBanner({
          title: String(evt.title),
          body: String(evt.body),
          onPress: () => router.push(`/listing/${evt.listingId}`),
        });
      }
      if (evt.type === 'question_new' || evt.type === 'purchase_update') {
        const listingId = String((evt as any).listingId || '');
        showInAppBanner({
          title: evt.type === 'question_new' ? 'Yeni soru' : 'Satış',
          body: evt.type === 'question_new' ? 'İlanınıza soru soruldu.' : String((evt as any).text || ''),
          onPress: () => router.push(`/listing/${listingId}`),
        });
      }
    });
    return () => off();
  }, [enabled, router, userId]);
}
