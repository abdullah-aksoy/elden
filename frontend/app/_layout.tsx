import '../src/lib/alertPolyfill';
import React, { useEffect, useRef } from 'react';
import { Platform, View } from 'react-native';
import { Stack, type Href, usePathname, useRouter, useSegments } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../src/contexts/AuthContext';
import { getBackendHostname } from '../src/lib/backendUrl';
import { InAppBannerHost } from '../src/components/InAppBanner';
import { DesktopHeader } from '../src/components/DesktopHeader';
import { useIsDesktop } from '../src/lib/responsive';
import { useInAppNotifications } from '../src/lib/useNavBadges';
import { setReturnTo, takeReturnTo } from '../src/lib/useRequireLogin';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import * as Linking from 'expo-linking';

/** Tarayıcı sekmesinin adı. İlan sayfası kendi başlığını yazar. */
const PAGE_TITLES: Record<string, string> = {
  '/search': 'Ara',
  '/add-listing': 'İlan ver',
  '/messages': 'Mesajlar',
  '/profile': 'Profil',
  '/auth/login': 'Giriş yap',
  '/auth/register': 'Hesap oluştur',
  '/notifications': 'Bildirimler',
  '/account': 'Hesap ayarları',
  '/admin': 'Şikâyetler',
  '/gizlilik': 'Gizlilik politikası',
  '/kvkk': 'KVKK aydınlatma metni',
};

const PUBLIC_PAGES = ['listing', 'user', 'stories', 'gizlilik', 'kvkk', '+not-found'];

/** Üye olmadan açılan sayfalar. */
function isPublic(segments: string[]): boolean {
  const [first, second] = segments;
  if (first === '(tabs)') return second === 'home' || second === 'search';
  return !first || PUBLIC_PAGES.includes(first);
}

function RootLayoutNav() {
  const { user, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const isDesktop = useIsDesktop();
  const pathname = usePathname();
  useInAppNotifications();

  useEffect(() => {
    if (Platform.OS !== 'web' || pathname.startsWith('/listing/')) return;
    const page = pathname.startsWith('/chat/') ? 'Mesajlar' : PAGE_TITLES[pathname];
    document.title = page ? `${page} | Elden` : 'Elden | İkinci el alım satım';
  }, [pathname]);
  const lastHandledUrlRef = useRef<string | null>(null);

  useEffect(() => {
    // Web'de adresi expo-router zaten açar; burada tekrar yönlendirmek sayfayı döngüye sokar.
    if (Platform.OS === 'web') return;
    const handle = (u: string | null | undefined) => {
      if (!u) return;
      if (lastHandledUrlRef.current === u) return;
      lastHandledUrlRef.current = u;
      try {
        const parsed = Linking.parse(u);
        const host = String(parsed?.hostname || '');
        const path = String(parsed?.path || '');
        const apiHost = getBackendHostname();
        // HTTPS App Link: https://<API host>/listing/<id> → ilan ekranı
        if (apiHost && host === apiHost && path.startsWith('listing/')) {
          const id = path.slice('listing/'.length).split(/[/?#]/)[0];
          if (id) router.replace(`/listing/${id}`);
        }
      } catch {
        // ignore
      }
    };

    void Linking.getInitialURL().then(handle).catch(() => undefined);
    const sub = Linking.addEventListener('url', (e) => handle(e?.url));
    return () => sub.remove();
  }, [router]);

  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((resp) => {
      const data: any = resp?.notification?.request?.content?.data || {};
      const type = String(data?.type || '');
      if (type === 'chat') {
        const listingId = String(data?.listingId || '');
        const otherUserId = String(data?.otherUserId || '');
        if (listingId && otherUserId) router.push(`/chat/${listingId}/${otherUserId}`);
        return;
      }
      if (['seller_offer', 'buyer_sale_confirmation', 'purchase_update', 'question', 'listing_alert'].includes(type)) {
        const listingId = String(data?.listingId || '');
        if (listingId) router.push(`/listing/${listingId}`);
        else router.push('/(tabs)/profile');
      }
    });
    return () => sub.remove();
  }, [router]);

  useEffect(() => {
    if (loading) return;

    const inAuthGroup = segments[0] === 'auth';

    if (!user && !inAuthGroup && !isPublic(segments as string[])) {
      setReturnTo(pathname);
      router.replace('/auth/login');
    } else if (user && inAuthGroup && String((segments as string[])[1]) !== 'reset') {
      router.replace((takeReturnTo() ?? '/(tabs)/home') as Href);
    }
  }, [user, loading, segments, router, pathname]);

  if (loading) {
    return null;
  }

  const showDesktopHeader = isDesktop && segments[0] !== 'auth' && segments[0] !== 'stories';

  return (
    <View style={{ flex: 1 }}>
      {showDesktopHeader ? <DesktopHeader /> : null}
      <Stack screenOptions={{ headerShown: false }} />
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <InAppBannerHost />
        <RootLayoutNav />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
