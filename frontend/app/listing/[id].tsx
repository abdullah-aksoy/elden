import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { getBackendBaseUrl } from '../../src/lib/backendUrl';
import { consumeListingJustPublished } from '../../src/lib/listingPublishFeedback';
import { editListingHref } from '../../src/lib/expoHref';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  useWindowDimensions,
  Share,
  Platform,
  BackHandler,
  Modal,
  TextInput,
  Keyboard,
  FlatList,
  Pressable,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { listingAPI, ratingAPI, purchaseAPI, paytrAPI, questionAPI, storyAPI } from '../../src/services/api';
import { useAuth } from '../../src/contexts/AuthContext';
import { OfferPanel } from '../../src/components/OfferPanel';
import { ReportModal } from '../../src/components/ReportModal';
import { SimilarListings } from '../../src/components/SimilarListings';
import { useOffers } from '../../src/lib/useOffers';
import { confirmAction } from '../../src/lib/confirm';
import { errorMessage } from '../../src/lib/errors';
import { UploadError, uploadStoryVideo } from '../../src/lib/uploads';
import { useRequireLogin } from '../../src/lib/useRequireLogin';
import { BoostPackage, Listing, MessagePartner, MyPurchaseState } from '../../src/types';
import { requestBuyerSaleNotificationsRefresh } from '../../src/lib/buyerSaleNotificationEvents';
import { DesktopGallery, DesktopImageViewer } from '../../src/components/DesktopGallery';
import { PAGE_BACKGROUND, PAGE_MAX_WIDTH, PAGE_PADDING, useIsDesktop } from '../../src/lib/responsive';
import { PaymentFrame } from '../../src/components/PaymentFrame';
import { wsClient } from '../../src/services/ws';
import { isAxiosError } from 'axios';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import { colors } from '../../src/theme';

const BOOST_SCOPES = {
  category: { icon: 'pricetag-outline', text: 'Kendi kategorisinde üstte görünür' },
  city: { icon: 'location-outline', text: 'Şehrinde arayanlara üstte görünür' },
  global: { icon: 'globe-outline', text: "Tüm Türkiye'de üstte görünür" },
} as const;

export default function ListingDetailScreen() {
  const { id: idParam } = useLocalSearchParams<{ id: string }>();
  const id = Array.isArray(idParam) ? idParam[0] : idParam;
  const [listing, setListing] = useState<Listing | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [imageViewerVisible, setImageViewerVisible] = useState(false);
  const [imageViewerIndex, setImageViewerIndex] = useState(0);
  const [publishedBanner, setPublishedBanner] = useState(false);
  const { user } = useAuth();
  const requireLogin = useRequireLogin();
  const [reportVisible, setReportVisible] = useState(false);
  const [storyBusy, setStoryBusy] = useState(false);
  const [boostPackages, setBoostPackages] = useState<BoostPackage[]>([]);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isDesktop = useIsDesktop();
  const [myPurchase, setMyPurchase] = useState<MyPurchaseState | null>(null);
  const [purchaseBusy, setPurchaseBusy] = useState(false);
  const [soldPartnersModalVisible, setSoldPartnersModalVisible] = useState(false);
  const [messagePartners, setMessagePartners] = useState<MessagePartner[]>([]);
  const [partnersLoading, setPartnersLoading] = useState(false);
  const [initiateSoldBusy, setInitiateSoldBusy] = useState(false);
  const [rateModalVisible, setRateModalVisible] = useState(false);
  const [rateStars, setRateStars] = useState(5);
  const [rateComment, setRateComment] = useState('');
  const [rateSubmitting, setRateSubmitting] = useState(false);
  const [rateModalKeyboardPad, setRateModalKeyboardPad] = useState(0);
  const [boostModalVisible, setBoostModalVisible] = useState(false);
  const [boostBusy, setBoostBusy] = useState(false);
  const [boostUrl, setBoostUrl] = useState<string | null>(null);
  const boostMerchantOidRef = useRef<string | null>(null);
  const boostPayHandledRef = useRef(false);
  const [qaLoading, setQaLoading] = useState(false);
  const [qaItems, setQaItems] = useState<
    {
      id: string;
      text: string;
      answerText?: string | null;
      createdAt?: string;
      answeredAt?: string | null;
      askerId: string;
      askerName?: string | null;
      askerAvatar?: string | null;
      sellerId: string;
    }[]
  >([]);
  const { offers, refresh: refreshOffers } = useOffers(listing?.id, !!user && listing?.status === 'aktif');
  const [askModalVisible, setAskModalVisible] = useState(false);
  const [askText, setAskText] = useState('');
  const [askBusy, setAskBusy] = useState(false);
  const [answerModalVisible, setAnswerModalVisible] = useState(false);
  const [answerQuestionId, setAnswerQuestionId] = useState<string | null>(null);
  const [answerText, setAnswerText] = useState('');
  const [answerBusy, setAnswerBusy] = useState(false);
  const [qaModalKeyboardPad, setQaModalKeyboardPad] = useState(0);
  const [qaInputH, setQaInputH] = useState(88);

  const loadQuestions = useCallback(async () => {
    if (!listing?.id) return;
    setQaLoading(true);
    try {
      const { data } = await questionAPI.listForListing(listing.id);
      setQaItems(Array.isArray(data) ? (data as any) : []);
    } catch {
      // ignore
    } finally {
      setQaLoading(false);
    }
  }, [listing?.id]);

  useEffect(() => {
    void loadQuestions();
    const off = wsClient.on((evt) => {
      if (evt.type === 'question_new' || evt.type === 'question_update') {
        if (String((evt as any).listingId || '') === String(listing?.id || '')) void loadQuestions();
      }
    });
    return () => {
      off();
    };
  }, [listing?.id, loadQuestions]);

  const submitAsk = async () => {
    const t = String(askText || '').trim();
    if (t.length < 2) {
      Alert.alert('Hata', 'Soru çok kısa.');
      return;
    }
    if (!listing?.id) return;
    setAskBusy(true);
    try {
      await questionAPI.ask(listing.id, t);
      setAskModalVisible(false);
      setAskText('');
      void loadQuestions();
      Alert.alert('Başarılı', 'Soru gönderildi.');
    } catch (e) {
      Alert.alert('Hata', errorMessage(e, 'Soru gönderilemedi.'));
    } finally {
      setAskBusy(false);
    }
  };

  const submitAnswer = async () => {
    const qid = answerQuestionId;
    const t = String(answerText || '').trim();
    if (!qid) return;
    if (t.length < 1) {
      Alert.alert('Hata', 'Cevap boş.');
      return;
    }
    setAnswerBusy(true);
    try {
      await questionAPI.answer(qid, t);
      setAnswerModalVisible(false);
      setAnswerQuestionId(null);
      setAnswerText('');
      void loadQuestions();
      Alert.alert('Başarılı', 'Cevap gönderildi.');
    } catch (e) {
      Alert.alert('Hata', errorMessage(e, 'Cevap gönderilemedi.'));
    } finally {
      setAnswerBusy(false);
    }
  };

  const confirmDeleteQuestion = (questionId: string) => {
    const run = async () => {
      try {
        await questionAPI.delete(questionId);
        void loadQuestions();
      } catch (e) {
        Alert.alert('Hata', errorMessage(e, 'Soru silinemedi.'));
      }
    };
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm('Bu soruyu silmek istiyor musunuz?')) void run();
      return;
    }
    Alert.alert('Soruyu sil', 'Bu soruyu silmek istiyor musunuz?', [
      { text: 'İptal', style: 'cancel' },
      { text: 'Sil', style: 'destructive', onPress: () => void run() },
    ]);
  };

  const startBoost = async (packageId: string) => {
    if (!listing) return;
    setBoostBusy(true);
    boostPayHandledRef.current = false;
    try {
      const { data } = await paytrAPI.createToken(listing.id, packageId);
      const token = data.iframeToken;
      boostMerchantOidRef.current = data.merchantOid;
      setBoostUrl(`https://www.paytr.com/odeme/guvenli/${token}`);
    } catch (e) {
      Alert.alert('Hata', errorMessage(e, 'Ödeme başlatılamadı.'));
    } finally {
      setBoostBusy(false);
    }
  };

  const handleBoostResult = async (ok: boolean) => {
    if (boostPayHandledRef.current) return;
    boostPayHandledRef.current = true;
    const oid = boostMerchantOidRef.current;
    if (ok && oid) {
      try {
        await paytrAPI.confirmPromo(oid);
      } catch (e) {
        // 403: canlı modda öne çıkarmayı PayTR bildirimi açar.
        if (!isAxiosError(e) || e.response?.status !== 403) {
          Alert.alert('Hata', errorMessage(e, 'Öne çıkarma onaylanamadı.'));
          boostPayHandledRef.current = false;
          return;
        }
      }
    }
    setBoostModalVisible(false);
    setBoostUrl(null);
    boostMerchantOidRef.current = null;
    if (!ok) {
      Alert.alert('Hata', 'Ödeme başarısız.');
      return;
    }
    void fetchListing();
    Alert.alert('Başarılı', 'Ödeme tamamlandı. İlanınız öne çıkarıldı.');
  };

  const goBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/home');
    }
  }, [router]);

  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'android') {
        return undefined;
      }
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        goBack();
        return true;
      });
      return () => sub.remove();
    }, [goBack])
  );

  const fetchListing = useCallback(async () => {
    if (!id) return;
    try {
      const response = await listingAPI.getById(id);
      setListing(response.data);
    } catch (error) {
      console.error('Fetch listing error:', error);
      Alert.alert('Hata', 'İlan bulunamadı');
      goBack();
    } finally {
      setLoading(false);
    }
  }, [id, goBack]);

  useEffect(() => {
    void fetchListing();
  }, [fetchListing]);

  useEffect(() => {
    if (!rateModalVisible) {
      setRateModalKeyboardPad(0);
      return;
    }
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const subShow = Keyboard.addListener(showEvt, (e) => {
      setRateModalKeyboardPad(e.endCoordinates.height);
    });
    const subHide = Keyboard.addListener(hideEvt, () => {
      setRateModalKeyboardPad(0);
    });
    return () => {
      subShow.remove();
      subHide.remove();
    };
  }, [rateModalVisible]);

  useEffect(() => {
    const open = askModalVisible || answerModalVisible;
    if (!open) {
      setQaModalKeyboardPad(0);
      return;
    }
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const subShow = Keyboard.addListener(showEvt, (e) => {
      setQaModalKeyboardPad(e.endCoordinates.height);
    });
    const subHide = Keyboard.addListener(hideEvt, () => {
      setQaModalKeyboardPad(0);
    });
    return () => {
      subShow.remove();
      subHide.remove();
    };
  }, [askModalVisible, answerModalVisible]);

  const canBoost = !!user && !!listing && listing.sellerId === user.id && listing.status === 'aktif';
  useEffect(() => {
    if (!canBoost) return;
    paytrAPI.getPackages().then(
      ({ data }) => setBoostPackages(data.enabled ? data.packages : []),
      () => undefined,
    );
  }, [canBoost]);

  // Tarayıcı sekmesinde ilanın adı görünsün.
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS === 'web' && listing?.title) document.title = `${listing.title} | Elden`;
    }, [listing?.title])
  );

  const fetchMyPurchase = useCallback(async () => {
    if (!id || !user?.id || !listing || listing.sellerId === user.id) {
      setMyPurchase(null);
      return;
    }
    try {
      const res = await listingAPI.getMyPurchase(id);
      setMyPurchase(res.data);
    } catch {
      setMyPurchase(null);
    }
  }, [id, user?.id, listing]);

  useEffect(() => {
    void fetchMyPurchase();
  }, [fetchMyPurchase]);

  useFocusEffect(
    useCallback(() => {
      void fetchMyPurchase();
    }, [fetchMyPurchase])
  );

  useEffect(() => {
    if (!listing) return;
    if (!consumeListingJustPublished(listing.id)) return;
    setPublishedBanner(true);
    const t = setTimeout(() => setPublishedBanner(false), 4500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- yalnızca ilan id; favori vb. güncellemelerde bandı yeniden gösterme
  }, [listing?.id]);

  const handleFavorite = async () => {
    if (!listing || !requireLogin()) return;
    try {
      if (listing.isFavorited) {
        await listingAPI.removeFavorite(listing.id);
      } else {
        await listingAPI.addFavorite(listing.id);
      }
      setListing({
        ...listing,
        isFavorited: !listing.isFavorited,
        favoriteCount: listing.favoriteCount + (listing.isFavorited ? -1 : 1),
      });
    } catch (error) {
      console.error('Favorite error:', error);
    }
  };

  const handleContact = () => {
    if (!listing || !requireLogin()) return;
    if (listing.sellerId === user?.id) {
      Alert.alert('Bilgi', 'Bu sizin ilanınız');
      return;
    }
    router.push(`/chat/${listing.id}/${listing.sellerId}`);
  };

  const openSoldPartnerPicker = async () => {
    if (!listing || !id) return;
    setPartnersLoading(true);
    try {
      const res = await listingAPI.getMessagePartners(id);
      const list: MessagePartner[] = res.data ?? [];
      if (list.length === 0) {
        Alert.alert(
          'Alıcı seçilemiyor',
          'Satıldı işaretlemek için bu ilan kapsamında en az bir kişiyle mesajlaşmış olmalısınız. Önce ilgili kişiyle sohbet edin.',
        );
        return;
      }
      setMessagePartners(list);
      setSoldPartnersModalVisible(true);
    } catch {
      Alert.alert('Hata', 'Mesajlaştığınız kişiler yüklenemedi');
    } finally {
      setPartnersLoading(false);
    }
  };

  const handleMarkSold = () => {
    if (!listing || !id) return;
    if (Platform.OS === 'web') {
      if (
        typeof window !== 'undefined' &&
        window.confirm(
          'Satışı tamamlamak için mesajlaştığınız kişilerden alıcıyı seçeceksiniz. Devam edilsin mi?',
        )
      ) {
        void openSoldPartnerPicker();
      }
      return;
    }
    Alert.alert(
      'Satıldı olarak işaretle',
      'Mesajlaştığınız kişilerden alıcıyı seçeceksiniz; alıcı onayladığında ilan satıldı olur.',
      [
        { text: 'İptal', style: 'cancel' },
        { text: 'Devam', onPress: () => void openSoldPartnerPicker() },
      ],
    );
  };

  const handleInitiateSoldTo = async (buyerId: string) => {
    if (!id) return;
    setInitiateSoldBusy(true);
    try {
      await listingAPI.initiateSoldTo(id, buyerId);
      setSoldPartnersModalVisible(false);
      await fetchListing();
      Alert.alert('Gönderildi', 'Alıcıya satış bildirimi gönderildi. Onayladığında ilan satıldı olarak işaretlenecek.');
    } catch (e: unknown) {
      const msg =
        typeof e === 'object' && e !== null && 'response' in e
          ? (e as { response?: { data?: { detail?: string } } }).response?.data?.detail
          : undefined;
      Alert.alert('Hata', typeof msg === 'string' ? msg : 'İşlem gerçekleştirilemedi');
    } finally {
      setInitiateSoldBusy(false);
    }
  };

  const handleBuyerConfirmSold = async () => {
    if (!myPurchase?.requestId) return;
    setPurchaseBusy(true);
    try {
      await purchaseAPI.buyerConfirmSold(myPurchase.requestId);
      await fetchListing();
      await fetchMyPurchase();
      requestBuyerSaleNotificationsRefresh();
      Alert.alert('Tamam', 'Satışı onayladınız. İlan satıldı olarak işaretlendi.');
    } catch (e: unknown) {
      const msg =
        typeof e === 'object' && e !== null && 'response' in e
          ? (e as { response?: { data?: { detail?: string } } }).response?.data?.detail
          : undefined;
      Alert.alert('Hata', typeof msg === 'string' ? msg : 'Onaylanamadı');
    } finally {
      setPurchaseBusy(false);
    }
  };

  const handleBuyerRejectSold = async () => {
    const requestId = myPurchase?.requestId;
    if (!requestId) return;
    const run = async () => {
      setPurchaseBusy(true);
      try {
        await purchaseAPI.buyerRejectSold(requestId);
        await fetchMyPurchase();
        requestBuyerSaleNotificationsRefresh();
        Alert.alert('Tamam', 'Satış bildirimi reddedildi.');
      } catch (e: unknown) {
        const msg =
          typeof e === 'object' && e !== null && 'response' in e
            ? (e as { response?: { data?: { detail?: string } } }).response?.data?.detail
            : undefined;
        Alert.alert('Hata', typeof msg === 'string' ? msg : 'Reddedilemedi');
      } finally {
        setPurchaseBusy(false);
      }
    };
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm('Bu satış bildirimini reddetmek istiyor musunuz?')) {
        void run();
      }
      return;
    }
    Alert.alert('Reddet', 'Satıcı bildirimini reddetmek istiyor musunuz?', [
      { text: 'İptal', style: 'cancel' },
      { text: 'Reddet', style: 'destructive', onPress: () => void run() },
    ]);
  };

  const submitRating = async () => {
    if (!listing || !user || !id) return;
    setRateSubmitting(true);
    try {
      await ratingAPI.create({
        userId: listing.sellerId,
        listingId: id,
        rating: rateStars,
        comment: rateComment.trim() || undefined,
      });
      setRateModalVisible(false);
      setRateComment('');
      await fetchMyPurchase();
      Alert.alert('Teşekkürler', 'Değerlendirmeniz kaydedildi');
    } catch (e: unknown) {
      const msg =
        typeof e === 'object' && e !== null && 'response' in e
          ? (e as { response?: { data?: { detail?: string } } }).response?.data?.detail
          : undefined;
      Alert.alert('Hata', typeof msg === 'string' ? msg : 'Değerlendirme gönderilemedi');
    } finally {
      setRateSubmitting(false);
    }
  };

  const handleShare = async () => {
    try {
      const priceText =
        typeof listing?.price === 'number' ? listing.price.toLocaleString('tr-TR') : String(listing?.price ?? '');
      const base = getBackendBaseUrl();
      const url = listing?.id ? `${base}/listing/${listing.id}` : '';
      const title = String(listing?.title || '').trim();
      const msg = `${title ? title + ' - ' : ''}${priceText} TL${url ? `\n${url}` : ''}`.trim();
      if (Platform.OS === 'web' && !navigator.share) {
        await navigator.clipboard.writeText(url);
        Alert.alert('Bağlantı kopyalandı', 'İstediğiniz yere yapıştırıp paylaşabilirsiniz.');
        return;
      }
      await Share.share({
        // Web'de adres ayrı alanda gider; metinde de olursa iki kez görünür.
        message: Platform.OS === 'web' ? msg.replace(`\n${url}`, '') : msg,
        ...(url && Platform.OS === 'web' ? { url } : {}),
      });
    } catch (error) {
      console.error('Share error:', error);
    }
  };

  const handleReport = () => {
    if (requireLogin()) setReportVisible(true);
  };

  const handlePurchaseRequest = () =>
    confirmAction(
      'Satın alma isteği',
      'Satıcıya bu ürünü almak istediğiniz bildirilir. Satıcı onaylarsa ilan satıldı olarak işaretlenir. Ödeme ve teslimatı aranızda konuşursunuz.',
      {
        text: 'İsteği gönder',
        onPress: () => {
          if (!listing) return;
          setPurchaseBusy(true);
          listingAPI
            .createPurchaseRequest(listing.id)
            .then(fetchMyPurchase)
            .catch((e) => Alert.alert('Hata', errorMessage(e, 'İstek gönderilemedi.')))
            .finally(() => setPurchaseBusy(false));
        },
      },
    );

  const shareStory = async () => {
    if (!listing) return;
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], videoMaxDuration: 30 });
    const asset = result.canceled ? null : result.assets[0];
    if (!asset) return;
    setStoryBusy(true);
    try {
      const videoUrl = await uploadStoryVideo(asset);
      await storyAPI.create(listing.id, videoUrl);
      Alert.alert('Hikâyeniz yayında', 'Ana sayfada 24 saat görünür.');
    } catch (e) {
      Alert.alert('Hata', e instanceof UploadError ? e.message : errorMessage(e, 'Hikâye paylaşılamadı.'));
    } finally {
      setStoryBusy(false);
    }
  };

  /** Erken return'lerden ÖNCE: hook sırası her render'da aynı olmalı (Rules of Hooks). */
  const scrollBottomPadding = useMemo(() => {
    if (!listing) {
      return 100;
    }
    const owner = listing.sellerId === user?.id;
    const active = listing.status === 'aktif';
    const footerVerticalPadding = 32;
    const bottomInset = 16 + insets.bottom;
    const btn = 52;
    const gap = 10;
    const extra = 32;
    if (owner) {
      const buttonsH = active ? btn + gap + btn : btn;
      return footerVerticalPadding + buttonsH + bottomInset + extra;
    }
    const noteH = !user && active ? 22 : 0;
    const buyerPendingSellerPickH =
      !owner && user && myPurchase?.status === 'pending_buyer_confirmation' ? 44 : 0;
    return footerVerticalPadding + btn + bottomInset + extra + noteH + buyerPendingSellerPickH;
  }, [listing, user, insets.bottom, myPurchase?.status]);

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={colors.brand} />
      </View>
    );
  }

  if (!listing) {
    return null;
  }

  const isOwner = listing.sellerId === user?.id;
  const isActive = listing.status === 'aktif';
  const openOffers = offers.filter((o) => o.status === 'pending' || o.status === 'accepted');

  const listingStatusLabel =
    listing.status === 'satıldı'
      ? 'Satıldı'
      : listing.status === 'kaldırıldı'
        ? 'Kaldırıldı'
        : listing.status !== 'aktif'
          ? listing.status
          : null;

  const gallery = (
    <View style={styles.imagesContainer}>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={(e) => {
          const index = Math.round(e.nativeEvent.contentOffset.x / width);
          setActiveImageIndex(index);
        }}
        scrollEventThrottle={16}
      >
        {(listing.images ?? []).map((image, index) => (
          <Pressable
            key={index}
            onPress={() => {
              setImageViewerIndex(index);
              setImageViewerVisible(true);
            }}
          >
            <Image source={{ uri: image }} style={[styles.image, { width, height: width }]} />
          </Pressable>
        ))}
      </ScrollView>
      {(listing.images ?? []).length > 1 && (
        <View style={styles.imagePagination}>
          {(listing.images ?? []).map((_, index) => (
            <View
              key={index}
              style={[
                styles.paginationDot,
                index === activeImageIndex && styles.paginationDotActive,
              ]}
            />
          ))}
        </View>
      )}
    </View>
  );

  const info = (
    <View style={styles.infoSection}>
      {listingStatusLabel || listing.isDemo ? (
        <View style={styles.statusPill}>
          <Text style={styles.statusPillText}>{listingStatusLabel ?? 'Örnek ilan'}</Text>
        </View>
      ) : null}
      <Text style={styles.price}>
        {Number(listing.price ?? 0).toLocaleString('tr-TR')} ₺
      </Text>
      <Text style={styles.title}>{listing.title}</Text>
      {!isOwner && user && myPurchase?.status === 'pending' ? (
        <Text style={styles.purchaseHint}>Satın alma talebiniz satıcı onayını bekliyor.</Text>
      ) : null}
      {!isOwner && user && myPurchase?.status === 'confirmed' ? (
        <Text style={styles.purchaseHintPositive}>Satın alma satıcı tarafından onaylandı.</Text>
      ) : null}
      {!isOwner && user && myPurchase?.status === 'declined' ? (
        <Text style={styles.purchaseHintWarn}>Satıcı bu talebi reddetti.</Text>
      ) : null}
      {!isOwner && user && myPurchase?.status === 'pending_buyer_confirmation' ? (
        <Text style={styles.purchaseHintSellerPick}>
          Satıcı bu ürünü size sattığını bildirdi. Onaylarsanız satış tamamlanır ve ilan satıldı olur.
        </Text>
      ) : null}
      {!isOwner && user && myPurchase?.canRate ? (
        <Text style={styles.purchaseHintPositive}>
          Satış tamamlandı. Aşağıdan satıcıyı değerlendirebilirsiniz.
        </Text>
      ) : null}

      {!isActive || listing.isDemo ? null : isOwner ? (
        openOffers.length > 0 ? (
          <View style={styles.offers}>
            <Text style={styles.offersTitle}>Gelen teklifler</Text>
            {openOffers.map((offer) => (
              <OfferPanel
                key={offer.buyerId}
                listingId={listing.id}
                listingPrice={listing.price}
                side="seller"
                offer={offer}
                otherName={offer.buyerName}
                onChanged={() => void refreshOffers()}
                onOpenChat={() => router.push(`/chat/${listing.id}/${offer.buyerId}`)}
              />
            ))}
          </View>
        ) : null
      ) : listing.price > 1 && (!myPurchase || ['none', 'declined'].includes(myPurchase.status)) ? (
        <View style={styles.offers}>
          <OfferPanel
            listingId={listing.id}
            listingPrice={listing.price}
            side="buyer"
            offer={offers[0]}
            otherName={listing.sellerName}
            beforeOffer={requireLogin}
            onChanged={() => {
              void refreshOffers();
              void fetchMyPurchase();
            }}
          />
        </View>
      ) : null}

      <View style={styles.metaRow}>
        <View style={styles.metaItem}>
          <Ionicons name="pricetag-outline" size={16} color={colors.text} />
          <Text style={styles.metaText}>{listing.category}</Text>
        </View>
        <View style={styles.metaItem}>
          <Ionicons name="checkmark-circle-outline" size={16} color={colors.text} />
          <Text style={styles.metaText}>
            {listing.condition
              ? listing.condition.charAt(0).toUpperCase() + listing.condition.slice(1)
              : '—'}
          </Text>
        </View>
        <View style={styles.metaItem}>
          <Ionicons name="eye-outline" size={16} color={colors.text} />
          <Text style={styles.metaText}>{listing.views} görüntüleme</Text>
        </View>
      </View>

      {listing.location?.city && (
        <View style={styles.locationRow}>
          <Ionicons name="location" size={20} color={colors.brand} />
          <Text style={styles.locationText}>
            {listing.location.city}
            {listing.location.district && `, ${listing.location.district}`}
          </Text>
        </View>
      )}
    </View>
  );

  const description = (
    <View style={styles.descriptionSection}>
      <Text style={styles.sectionTitle}>Açıklama</Text>
      <Text style={styles.description}>{listing.description}</Text>
    </View>
  );

  const questions = isActive ? (
    <>
      {isDesktop ? null : <View style={styles.divider} />}

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Soru - Cevap</Text>
          {!isOwner && !listing.isDemo ? (
            <TouchableOpacity style={styles.sectionBtn} onPress={() => requireLogin() && setAskModalVisible(true)} activeOpacity={0.85}>
              <Text style={styles.sectionBtnText} allowFontScaling={false}>
                Sor
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
        {isOwner ? (
          <Text style={[styles.muted, { marginBottom: 8 }]}>Kendi ilanınıza soru soramazsınız.</Text>
        ) : null}
        {qaLoading ? <ActivityIndicator color={colors.brand} /> : null}
        {qaItems.length === 0 && !qaLoading ? <Text style={styles.muted}>Henüz soru yok.</Text> : null}
        {qaItems.map((q) => {
          const isMineToAnswer = listing.sellerId === user?.id;
          return (
            <View key={q.id} style={styles.qaCard}>
              <View style={styles.qaRow}>
                {q.askerAvatar ? (
                  <Image source={{ uri: q.askerAvatar }} style={styles.qaAvatar} />
                ) : (
                  <View style={styles.qaAvatarPlaceholder} />
                )}
                <View style={styles.qaBubbleQ}>
                  <Text style={styles.qaName}>{String(q.askerName || 'Kullanıcı')}</Text>
                  <Text style={styles.qaText}>{String(q.text || '')}</Text>
                </View>
              </View>
              {q.answerText ? (
                <View style={styles.qaRowRight}>
                  <View style={styles.qaBubbleA}>
                    <Text style={styles.qaName}>{String(listing.sellerName || 'Satıcı')}</Text>
                    <Text style={styles.qaText}>{String(q.answerText)}</Text>
                  </View>
                </View>
              ) : (
                <Text style={[styles.muted, { marginTop: 8 }]}>Henüz cevap yok.</Text>
              )}
              {isMineToAnswer && !q.answerText ? (
                <View style={styles.qaActionsRow}>
                  <TouchableOpacity
                    style={styles.sectionBtn}
                    onPress={() => {
                      setAnswerQuestionId(q.id);
                      setAnswerText('');
                      setAnswerModalVisible(true);
                    }}
                  >
                    <Text style={styles.sectionBtnText} allowFontScaling={false}>
                      Cevapla
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.sectionBtn, styles.dangerBtn]}
                    onPress={() => confirmDeleteQuestion(q.id)}
                  >
                    <Text style={[styles.sectionBtnText, styles.dangerBtnText]} allowFontScaling={false}>
                      Sil
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : isMineToAnswer ? (
                <TouchableOpacity
                  style={[styles.sectionBtn, styles.dangerBtn, styles.qaDeleteOnlyBtn]}
                  onPress={() => confirmDeleteQuestion(q.id)}
                >
                  <Text style={[styles.sectionBtnText, styles.dangerBtnText]} allowFontScaling={false}>
                    Sil
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          );
        })}
      </View>

      {isDesktop ? null : <View style={styles.divider} />}
    </>
  ) : null;

  const seller = (
    <TouchableOpacity
      style={styles.sellerSection}
      onPress={() => router.push(`/user/${listing.sellerId}`)}
    >
      <View style={styles.sellerInfo}>
        {listing.sellerAvatar ? (
          <Image source={{ uri: listing.sellerAvatar }} style={styles.sellerAvatar} />
        ) : (
          <View style={[styles.sellerAvatar, styles.avatarPlaceholder]}>
            <Ionicons name="person" size={24} color={colors.surface} />
          </View>
        )}
        <View style={styles.sellerDetails}>
          <Text style={styles.sellerName}>{listing.sellerName}</Text>
          <View style={styles.ratingRow}>
            <Ionicons name="star" size={14} color={colors.star} />
            <Text style={styles.ratingText}>
              {(listing.sellerRating?.average ?? 0).toFixed(1)} ({listing.sellerRating?.count ?? 0})
            </Text>
          </View>
        </View>
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.muted} />
    </TouchableOpacity>
  );

  const actions = isOwner ? (
    <View style={isDesktop ? styles.footerDesktop : [styles.footer, { paddingBottom: 16 + insets.bottom }]}>
      {isActive ? (
        <>
          <View style={styles.footerRow}>
            <TouchableOpacity
              style={[styles.footerHalf, styles.contactButton]}
              onPress={() => router.push(editListingHref(listing.id))}
            >
              <Ionicons name="create-outline" size={20} color={colors.surface} />
              <Text style={styles.contactButtonText}>Düzenle</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.footerHalf, styles.secondaryCta, partnersLoading && styles.buttonDisabled]}
              onPress={handleMarkSold}
              disabled={partnersLoading}
            >
              {partnersLoading ? (
                <ActivityIndicator color={colors.brand} />
              ) : (
                <>
                  <Ionicons name="checkmark-done-outline" size={20} color={colors.brand} />
                  <Text style={styles.secondaryCtaText}>Satıldı</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
          <View style={[styles.footerRow, { marginTop: 10 }]}>
            <TouchableOpacity
              style={[styles.footerHalf, styles.secondaryCta, storyBusy && styles.buttonDisabled]}
              onPress={() => void shareStory()}
              disabled={storyBusy}
            >
              {storyBusy ? (
                <ActivityIndicator color={colors.brand} />
              ) : (
                <>
                  <Ionicons name="videocam-outline" size={20} color={colors.brand} />
                  <Text style={styles.secondaryCtaText}>Hikâye paylaş</Text>
                </>
              )}
            </TouchableOpacity>
            {boostPackages.length > 0 ? (
              <TouchableOpacity
                style={[styles.footerHalf, styles.secondaryCta, boostBusy && styles.buttonDisabled]}
                onPress={() => {
                  boostMerchantOidRef.current = null;
                  boostPayHandledRef.current = false;
                  setBoostUrl(null);
                  setBoostModalVisible(true);
                }}
                disabled={boostBusy}
              >
                <Ionicons name="rocket-outline" size={20} color={colors.brand} />
                <Text style={styles.secondaryCtaText}>Öne çıkar</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </>
      ) : (
        <View style={[styles.footerDisabled, { height: 52, borderRadius: 12, alignItems: 'center', justifyContent: 'center', flexDirection: 'row' }]}>
          <Ionicons name="lock-closed-outline" size={20} color={colors.muted} />
          <Text style={[styles.footerDisabledText, { marginLeft: 6 }]}>Düzenleme kapalı</Text>
        </View>
      )}
    </View>
  ) : listing.isDemo ? (
    <View style={isDesktop ? styles.footerDesktop : [styles.footer, { paddingBottom: 16 + insets.bottom }]}>
      <Text style={styles.demoNote}>Bu bir örnek ilan. Satıcısına yazılamaz ve satın alınamaz.</Text>
    </View>
  ) : (
    <View style={isDesktop ? styles.footerDesktop : [styles.footer, { paddingBottom: 16 + insets.bottom }]}>
      {user && (isActive || myPurchase) ? (
        <>
          {myPurchase?.canRate ||
          myPurchase?.status === 'pending_buyer_confirmation' ||
          myPurchase?.status === 'pending' ||
          myPurchase?.status === 'confirmed' ? (
            <View style={styles.footerRow}>
              <TouchableOpacity style={[styles.footerHalf, styles.contactButton]} onPress={handleContact}>
                <Ionicons name="chatbubble" size={20} color={colors.surface} />
                <Text style={styles.contactButtonText}>Satıcıya yaz</Text>
              </TouchableOpacity>
              {myPurchase?.canRate ? (
                <TouchableOpacity
                  style={[styles.footerHalf, styles.secondaryCta]}
                  onPress={() => setRateModalVisible(true)}
                >
                  <Ionicons name="star-outline" size={20} color={colors.brand} />
                  <Text style={styles.secondaryCtaText}>Değerlendir</Text>
                </TouchableOpacity>
              ) : myPurchase?.status === 'pending_buyer_confirmation' ? (
                <TouchableOpacity
                  style={[styles.footerHalf, styles.secondaryCta]}
                  onPress={() => void handleBuyerConfirmSold()}
                  disabled={purchaseBusy}
                >
                  {purchaseBusy ? (
                    <ActivityIndicator color={colors.brand} />
                  ) : (
                    <>
                      <Ionicons name="checkmark-circle-outline" size={20} color={colors.brand} />
                      <Text style={styles.secondaryCtaText}>Satışı onayla</Text>
                    </>
                  )}
                </TouchableOpacity>
              ) : myPurchase?.status === 'pending' ? (
                <View style={[styles.footerHalf, styles.footerDisabled]}>
                  <Ionicons name="time-outline" size={20} color={colors.muted} />
                  <Text style={styles.footerDisabledText}>Onay bekliyor</Text>
                </View>
              ) : myPurchase?.status === 'confirmed' ? (
                <View style={[styles.footerHalf, styles.footerDisabled]}>
                  <Ionicons name="checkmark-circle-outline" size={20} color={colors.success} />
                  <Text style={[styles.footerDisabledText, { color: colors.success }]}>Tamamlandı</Text>
                </View>
              ) : null}
            </View>
          ) : (
            <View style={styles.footerRow}>
              <TouchableOpacity style={[styles.footerHalf, styles.contactButton]} onPress={handleContact}>
                <Ionicons name="chatbubble" size={20} color={colors.surface} />
                <Text style={styles.contactButtonText}>Satıcıya yaz</Text>
              </TouchableOpacity>
              {isActive && myPurchase?.status === 'none' ? (
                <TouchableOpacity
                  style={[styles.footerHalf, styles.secondaryCta, purchaseBusy && styles.buttonDisabled]}
                  onPress={handlePurchaseRequest}
                  disabled={purchaseBusy}
                >
                  <Ionicons name="bag-handle-outline" size={20} color={colors.brand} />
                  <Text style={styles.secondaryCtaText}>Satın al</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          )}
          {myPurchase?.status === 'pending_buyer_confirmation' ? (
            <TouchableOpacity
              style={styles.rejectSoldLink}
              onPress={() => void handleBuyerRejectSold()}
              disabled={purchaseBusy}
            >
              <Text style={styles.rejectSoldLinkText}>Satış bildirimini reddet</Text>
            </TouchableOpacity>
          ) : null}
        </>
      ) : (
        <TouchableOpacity style={styles.contactButton} onPress={handleContact}>
          <Ionicons name="chatbubble" size={20} color={colors.surface} />
          <Text style={styles.contactButtonText}>Satıcıya yaz</Text>
        </TouchableOpacity>
      )}
      {!user && isActive ? (
        <Text style={styles.footerNote}>Satıcıya yazmak için giriş yapın</Text>
      ) : null}
    </View>
  );

  const desktopContent = (
    <ScrollView style={styles.content} contentContainerStyle={styles.desktopPage}>
      <View style={styles.desktopToolbar}>
        <TouchableOpacity style={styles.desktopToolButton} onPress={goBack}>
          <Ionicons name="arrow-back" size={18} color={colors.ink} />
          <Text style={styles.desktopToolText}>Geri</Text>
        </TouchableOpacity>
        <View style={{ flex: 1 }} />
        <TouchableOpacity style={styles.desktopToolButton} onPress={handleShare}>
          <Ionicons name="share-outline" size={18} color={colors.ink} />
          <Text style={styles.desktopToolText}>Paylaş</Text>
        </TouchableOpacity>
        {isOwner ? null : (
          <TouchableOpacity style={styles.desktopToolButton} onPress={handleReport}>
            <Ionicons name="flag-outline" size={18} color={colors.ink} />
            <Text style={styles.desktopToolText}>Şikâyet et</Text>
          </TouchableOpacity>
        )}
      </View>
      <View style={styles.desktopColumns}>
        <View style={styles.desktopMain}>
          <DesktopGallery
            images={listing.images ?? []}
            index={activeImageIndex}
            onIndexChange={setActiveImageIndex}
            onOpen={() => setImageViewerVisible(true)}
          >
            {isOwner ? null : (
              <TouchableOpacity
                style={[styles.favoriteButton, { top: 16 }]}
                onPress={handleFavorite}
                accessibilityLabel={listing.isFavorited ? 'Favorilerden çıkar' : 'Favorilere ekle'}
              >
                <Ionicons
                  name={listing.isFavorited ? 'heart' : 'heart-outline'}
                  size={26}
                  color={listing.isFavorited ? colors.brand : colors.ink}
                />
              </TouchableOpacity>
            )}
          </DesktopGallery>
          <View style={styles.desktopCard}>{description}</View>
          {isActive ? <View style={styles.desktopCard}>{questions}</View> : null}
        </View>
        <View style={styles.desktopSide}>
          <View style={styles.desktopCard}>
            {info}
            {actions}
          </View>
          <View style={styles.desktopCard}>{seller}</View>
        </View>
      </View>
      <View style={styles.desktopSimilar}>
        <SimilarListings listingId={listing.id} cardWidth={210} />
      </View>
    </ScrollView>
  );

  return (
    <SafeAreaView style={[styles.container, isDesktop && { backgroundColor: PAGE_BACKGROUND }]} edges={['top', 'left', 'right']}>
      {publishedBanner ? (
        <View style={styles.publishedBanner}>
          <Ionicons name="checkmark-circle" size={22} color={colors.success} />
          <Text style={styles.publishedBannerText}>İlanınız yayınlandı.</Text>
        </View>
      ) : null}
      {isDesktop ? (
        desktopContent
      ) : (
        <>
          <View
            style={[
              styles.header,
              { top: insets.top + (publishedBanner ? 50 : 8) },
            ]}
          >
            <TouchableOpacity style={styles.backButton} onPress={goBack}>
              <Ionicons name="arrow-back" size={24} color={colors.ink} />
            </TouchableOpacity>
            <View style={styles.headerActions}>
              {isOwner ? null : (
                <TouchableOpacity
                  style={styles.headerButton}
                  onPress={handleFavorite}
                  accessibilityLabel={listing.isFavorited ? 'Favorilerden çıkar' : 'Favorilere ekle'}
                >
                  <Ionicons
                    name={listing.isFavorited ? 'heart' : 'heart-outline'}
                    size={24}
                    color={listing.isFavorited ? colors.brand : colors.ink}
                  />
                </TouchableOpacity>
              )}
              <TouchableOpacity style={styles.headerButton} onPress={handleShare}>
                <Ionicons name="share-outline" size={24} color={colors.ink} />
              </TouchableOpacity>
              {isOwner ? null : (
                <TouchableOpacity style={styles.headerButton} onPress={handleReport} accessibilityLabel="Şikâyet et">
                  <Ionicons name="flag-outline" size={24} color={colors.ink} />
                </TouchableOpacity>
              )}
            </View>
          </View>

          <ScrollView
            style={styles.content}
            contentContainerStyle={{ paddingBottom: scrollBottomPadding }}
            keyboardShouldPersistTaps="handled"
          >
            {gallery}
            {info}
            {description}
            {questions}
            {seller}
            <View style={styles.divider} />
            <SimilarListings listingId={listing.id} cardWidth={160} />

            <View style={{ height: 8 }} />
          </ScrollView>
        </>
      )}

      {isDesktop ? (
        <DesktopImageViewer
          visible={imageViewerVisible}
          onClose={() => setImageViewerVisible(false)}
          images={listing.images ?? []}
          index={activeImageIndex}
          onIndexChange={setActiveImageIndex}
        />
      ) : (
        <Modal
          visible={imageViewerVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setImageViewerVisible(false)}
        >
          <View style={styles.imageViewerBackdrop}>
            <View style={[styles.header, { top: insets.top + 8 }]}>
              <TouchableOpacity style={styles.backButton} onPress={() => setImageViewerVisible(false)}>
                <Ionicons name="close" size={26} color={colors.surface} />
              </TouchableOpacity>
              <View style={styles.headerActions} />
            </View>
            <FlatList
              data={listing.images ?? []}
              keyExtractor={(uri, idx) => `${idx}:${uri}`}
              horizontal
              pagingEnabled
              initialScrollIndex={Math.max(0, Math.min(imageViewerIndex, (listing.images ?? []).length - 1))}
              getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
              showsHorizontalScrollIndicator={false}
              renderItem={({ item }) => (
                <View style={{ width, justifyContent: 'center', alignItems: 'center' }}>
                  <Image source={{ uri: String(item) }} style={[styles.imageViewerImage, { width }]} resizeMode="contain" />
                </View>
              )}
            />
          </View>
        </Modal>
      )}

      {isDesktop ? null : actions}

      <ReportModal listingId={listing.id} visible={reportVisible} onClose={() => setReportVisible(false)} />

      <Modal visible={askModalVisible} animationType="fade" transparent>
        <Pressable style={[styles.modalBackdrop, isDesktop && styles.modalBackdropDesktop]} onPress={() => Keyboard.dismiss()}>
          <KeyboardAwareScrollView
            enableOnAndroid
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[
              styles.modalScrollContent,
              isDesktop && styles.modalBackdropDesktop,
              qaModalKeyboardPad > 0 && { paddingBottom: qaModalKeyboardPad },
            ]}
            extraScrollHeight={Platform.OS === 'android' ? 96 : 12}
            keyboardOpeningTime={0}
          >
            <Pressable
              onPress={() => undefined}
              style={[
                styles.modalCard,
                isDesktop && styles.modalCardDesktop,
                {
                  marginBottom: 8 + insets.bottom + qaModalKeyboardPad,
                  alignSelf: 'center',
                  width: '92%',
                  maxWidth: 520,
                },
              ]}
            >
            <View style={styles.modalTitleRow}>
              <Text style={styles.modalTitle}>Soru sor</Text>
              <TouchableOpacity style={styles.modalKeyboardBtn} onPress={() => Keyboard.dismiss()} hitSlop={10}>
                <Ionicons name="chevron-down" size={22} color={colors.text} />
              </TouchableOpacity>
            </View>
            <TextInput
              style={[styles.modalInput, { height: qaInputH }]}
              placeholder="Sorunuzu yazın"
              placeholderTextColor={colors.muted}
              value={askText}
                onChangeText={setAskText}
              maxLength={400}
              multiline
              scrollEnabled
              onContentSizeChange={(e) => {
                const h = e?.nativeEvent?.contentSize?.height;
                if (typeof h === 'number' && Number.isFinite(h)) {
                  const next = Math.max(88, Math.min(220, Math.round(h + 24)));
                  setQaInputH(next);
                }
              }}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalCancel} onPress={() => setAskModalVisible(false)} disabled={askBusy}>
                <Text style={styles.modalCancelText}>İptal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalSubmit, askBusy && styles.buttonDisabled]}
                onPress={() => void submitAsk()}
                disabled={askBusy}
              >
                {askBusy ? <ActivityIndicator color={colors.surface} /> : <Text style={styles.modalSubmitText}>Gönder</Text>}
              </TouchableOpacity>
            </View>
            </Pressable>
          </KeyboardAwareScrollView>
        </Pressable>
      </Modal>

      <Modal visible={answerModalVisible} animationType="fade" transparent>
        <Pressable style={[styles.modalBackdrop, isDesktop && styles.modalBackdropDesktop]} onPress={() => Keyboard.dismiss()}>
          <KeyboardAwareScrollView
            enableOnAndroid
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[
              styles.modalScrollContent,
              isDesktop && styles.modalBackdropDesktop,
              qaModalKeyboardPad > 0 && { paddingBottom: qaModalKeyboardPad },
            ]}
            extraScrollHeight={Platform.OS === 'android' ? 96 : 12}
            keyboardOpeningTime={0}
          >
            <Pressable
              onPress={() => undefined}
              style={[
                styles.modalCard,
                isDesktop && styles.modalCardDesktop,
                {
                  marginBottom: 8 + insets.bottom + qaModalKeyboardPad,
                  alignSelf: 'center',
                  width: '92%',
                  maxWidth: 520,
                },
              ]}
            >
            <View style={styles.modalTitleRow}>
              <Text style={styles.modalTitle}>Cevapla</Text>
              <TouchableOpacity style={styles.modalKeyboardBtn} onPress={() => Keyboard.dismiss()} hitSlop={10}>
                <Ionicons name="chevron-down" size={22} color={colors.text} />
              </TouchableOpacity>
            </View>
            <TextInput
              style={[styles.modalInput, { height: qaInputH }]}
              placeholder="Cevabınızı yazın"
              placeholderTextColor={colors.muted}
              value={answerText}
                onChangeText={(t) => setAnswerText(t)}
              maxLength={800}
              multiline
              scrollEnabled
              onContentSizeChange={(e) => {
                const h = e?.nativeEvent?.contentSize?.height;
                if (typeof h === 'number' && Number.isFinite(h)) {
                  const next = Math.max(88, Math.min(220, Math.round(h + 24)));
                  setQaInputH(next);
                }
              }}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancel}
                onPress={() => {
                  setAnswerModalVisible(false);
                  setAnswerQuestionId(null);
                  setAnswerText('');
                }}
                disabled={answerBusy}
              >
                <Text style={styles.modalCancelText}>İptal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalSubmit, answerBusy && styles.buttonDisabled]}
                onPress={() => void submitAnswer()}
                disabled={answerBusy}
              >
                {answerBusy ? <ActivityIndicator color={colors.surface} /> : <Text style={styles.modalSubmitText}>Gönder</Text>}
              </TouchableOpacity>
            </View>
            </Pressable>
          </KeyboardAwareScrollView>
        </Pressable>
      </Modal>

      <Modal visible={boostModalVisible} animationType="slide" transparent>
        <View style={[styles.modalBackdrop, isDesktop && styles.modalBackdropDesktop]}>
          <View style={[styles.modalCard, isDesktop && styles.modalCardDesktop, { width: '92%', maxWidth: 520, marginBottom: 8 + insets.bottom, alignSelf: 'center' }]}>
            <Text style={styles.modalTitle}>Öne çıkarma paketi</Text>
            {boostUrl ? (
              <View style={{ height: 520, width: '100%' }}>
                <PaymentFrame url={boostUrl} onResult={(ok) => void handleBoostResult(ok)} />
              </View>
            ) : (
              <>
                <View style={styles.boostOptions}>
                  {boostPackages.map((p) => (
                    <TouchableOpacity
                      key={p.id}
                      style={[styles.boostOption, boostBusy && styles.buttonDisabled]}
                      onPress={() => void startBoost(p.id)}
                      disabled={boostBusy}
                      activeOpacity={0.85}
                    >
                      <View style={styles.boostOptionTop}>
                        <Ionicons name={BOOST_SCOPES[p.scope].icon} size={18} color={colors.brand} />
                        <Text style={styles.boostOptionTitle}>
                          {p.hours % 24 ? `${p.hours} saat` : `${p.hours / 24} gün`}
                        </Text>
                        <Text style={[styles.boostOptionTitle, { marginLeft: 'auto' }]}>
                          {(p.amountKurus / 100).toLocaleString('tr-TR')} ₺
                        </Text>
                      </View>
                      <Text style={styles.boostOptionSub}>{BOOST_SCOPES[p.scope].text}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancel}
                onPress={() => {
                  setBoostModalVisible(false);
                  setBoostUrl(null);
                  boostMerchantOidRef.current = null;
                  boostPayHandledRef.current = false;
                }}
              >
                <Text style={styles.modalCancelText}>Kapat</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={rateModalVisible} animationType="slide" transparent>
        <View
          style={[
            styles.modalBackdrop,
            isDesktop && styles.modalBackdropDesktop,
            rateModalKeyboardPad > 0 && { paddingBottom: rateModalKeyboardPad },
          ]}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            bounces={false}
            showsVerticalScrollIndicator={false}
            style={styles.rateModalScroll}
            contentContainerStyle={[styles.rateModalScrollContent, isDesktop && styles.modalBackdropDesktop]}
          >
            <View style={[styles.modalCard, isDesktop && styles.modalCardDesktop]}>
              <Text style={styles.modalTitle}>Satıcıyı değerlendirin</Text>
              <Text style={styles.modalSubtitle}>{listing.sellerName}</Text>
              <View style={styles.starsRow}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <TouchableOpacity key={n} onPress={() => setRateStars(n)} hitSlop={8}>
                    <Ionicons
                      name={n <= rateStars ? 'star' : 'star-outline'}
                      size={36}
                      color={colors.star}
                    />
                  </TouchableOpacity>
                ))}
              </View>
              <TextInput
                style={styles.modalInput}
                placeholder="Yorum (isteğe bağlı)"
                placeholderTextColor={colors.muted}
                multiline
                value={rateComment}
                onChangeText={setRateComment}
              />
              <View style={styles.modalActions}>
                <TouchableOpacity style={styles.modalCancel} onPress={() => setRateModalVisible(false)}>
                  <Text style={styles.modalCancelText}>İptal</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalSubmit, rateSubmitting && styles.buttonDisabled]}
                  onPress={() => void submitRating()}
                  disabled={rateSubmitting}
                >
                  {rateSubmitting ? (
                    <ActivityIndicator color={colors.surface} />
                  ) : (
                    <Text style={styles.modalSubmitText}>Gönder</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>

      <Modal visible={soldPartnersModalVisible} animationType="slide" transparent>
        <View style={[styles.partnersModalBackdrop, isDesktop && styles.modalBackdropDesktop]}>
          <View style={[styles.partnersModalCard, isDesktop && styles.modalCardDesktop]}>
            <Text style={styles.partnersModalTitle}>Alıcıyı seçin</Text>
            <Text style={styles.partnersModalSubtitle}>
              Bu ilan için mesajlaştığınız kişiler. Satışı onaylaması için birini seçin.
            </Text>
            <FlatList
              data={messagePartners}
              keyExtractor={(item) => item.userId}
              style={styles.partnersList}
              renderItem={({ item }) => (
                <View style={styles.partnerRow}>
                  {item.avatar ? (
                    <Image source={{ uri: item.avatar }} style={styles.partnerAvatar} />
                  ) : (
                    <View style={[styles.partnerAvatar, styles.avatarPlaceholder]}>
                      <Ionicons name="person" size={22} color={colors.surface} />
                    </View>
                  )}
                  <View style={styles.partnerRowText}>
                    <Text style={styles.partnerName} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text style={styles.partnerSub} numberOfLines={1}>
                      Son mesaj: {new Date(item.lastMessageAt).toLocaleString('tr-TR')}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={[styles.partnerSelectBtn, initiateSoldBusy && styles.buttonDisabled]}
                    onPress={() => void handleInitiateSoldTo(item.userId)}
                    disabled={initiateSoldBusy}
                  >
                    <Text style={styles.partnerSelectBtnText}>Seç</Text>
                  </TouchableOpacity>
                </View>
              )}
            />
            <TouchableOpacity
              style={styles.partnersModalClose}
              onPress={() => setSoldPartnersModalVisible(false)}
              disabled={initiateSoldBusy}
            >
              <Text style={styles.partnersModalCloseText}>İptal</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  publishedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#e8f5e9',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#c8e6c9',
    gap: 8,
  },
  publishedBannerText: {
    color: colors.success,
    fontSize: 15,
    fontWeight: '600',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 10,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.9)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerActions: {
    flexDirection: 'row',
  },
  headerButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
  },
  content: {
    flex: 1,
  },
  imagesContainer: {
    position: 'relative',
  },
  image: {
    backgroundColor: colors.field,
  },
  imagePagination: {
    position: 'absolute',
    bottom: 16,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
  },
  paginationDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.5)',
    marginHorizontal: 4,
  },
  paginationDotActive: {
    backgroundColor: colors.surface,
  },
  favoriteButton: {
    position: 'absolute',
    right: 16,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.9)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  infoSection: {
    padding: 16,
  },
  statusPill: {
    alignSelf: 'flex-start',
    backgroundColor: colors.field,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    marginBottom: 8,
  },
  statusPillText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
  },
  purchaseHint: {
    fontSize: 14,
    color: colors.text,
    marginBottom: 8,
  },
  purchaseHintPositive: {
    fontSize: 14,
    color: colors.success,
    marginBottom: 8,
    fontWeight: '500',
  },
  purchaseHintWarn: {
    fontSize: 14,
    color: colors.danger,
    marginBottom: 8,
  },
  purchaseHintSellerPick: {
    fontSize: 14,
    color: '#1565c0',
    marginBottom: 8,
    lineHeight: 20,
  },
  rejectSoldLink: {
    alignSelf: 'center',
    marginTop: 10,
    paddingVertical: 6,
  },
  rejectSoldLinkText: {
    fontSize: 14,
    color: colors.muted,
    textDecorationLine: 'underline',
  },
  partnersModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  partnersModalCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 28,
    maxHeight: '85%',
  },
  partnersModalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.ink,
    marginBottom: 6,
  },
  partnersModalSubtitle: {
    fontSize: 14,
    color: colors.text,
    marginBottom: 16,
    lineHeight: 20,
  },
  partnersList: {
    maxHeight: 360,
  },
  partnerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  partnerAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  partnerRowText: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  partnerName: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.ink,
  },
  partnerSub: {
    fontSize: 12,
    color: colors.muted,
    marginTop: 2,
  },
  partnerSelectBtn: {
    backgroundColor: colors.brand,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  partnerSelectBtnText: {
    color: colors.surface,
    fontWeight: '600',
    fontSize: 14,
  },
  partnersModalClose: {
    marginTop: 16,
    alignItems: 'center',
    paddingVertical: 12,
  },
  partnersModalCloseText: {
    fontSize: 16,
    color: colors.text,
  },
  price: {
    fontSize: 28,
    fontWeight: '800',
    color: colors.ink,
    marginBottom: 8,
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
    color: colors.ink,
    marginBottom: 12,
  },
  offers: { gap: 10, marginBottom: 16 },
  offersTitle: { fontSize: 16, fontWeight: '700', color: colors.ink },
  desktopSimilar: { marginHorizontal: -16, marginTop: 12 },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 12,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 16,
    marginBottom: 8,
  },
  metaText: {
    fontSize: 14,
    color: colors.text,
    marginLeft: 4,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  locationText: {
    fontSize: 15,
    color: colors.ink,
    marginLeft: 4,
    fontWeight: '500',
  },
  divider: {
    height: 8,
    backgroundColor: colors.field,
  },
  descriptionSection: {
    padding: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.ink,
    marginBottom: 12,
  },
  section: {
    padding: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionBtn: {
    borderWidth: 1,
    borderColor: colors.brand,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 36,
    borderRadius: 999,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qaActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 8,
  },
  dangerBtn: {
    borderColor: colors.danger,
  },
  dangerBtnText: {
    color: colors.danger,
  },
  sectionBtnText: {
    color: colors.brand,
    fontSize: 12,
    fontWeight: '700',
  },
  muted: {
    color: colors.muted,
    fontSize: 13,
  },
  qaCard: {
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  qaRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  qaRowRight: {
    marginTop: 10,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  qaAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.line,
  },
  qaAvatarPlaceholder: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.line,
  },
  qaBubbleQ: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.page,
    borderRadius: 12,
    padding: 10,
  },
  qaBubbleA: {
    maxWidth: '92%',
    borderWidth: 1,
    borderColor: colors.brandLine,
    backgroundColor: colors.brandSoft,
    borderRadius: 12,
    padding: 10,
  },
  qaText: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
  },
  description: {
    fontSize: 15,
    color: colors.text,
    lineHeight: 22,
  },
  sellerSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
  },
  sellerInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sellerAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    marginRight: 12,
  },
  avatarPlaceholder: {
    backgroundColor: colors.brand,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sellerDetails: {
    justifyContent: 'center',
  },
  sellerName: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.ink,
    marginBottom: 4,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  ratingText: {
    fontSize: 13,
    color: colors.text,
    marginLeft: 4,
  },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 16,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    gap: 10,
  },
  footerDesktop: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 10,
  },
  desktopPage: {
    width: '100%',
    maxWidth: PAGE_MAX_WIDTH,
    alignSelf: 'center',
    paddingHorizontal: PAGE_PADDING,
    paddingBottom: 48,
  },
  desktopToolbar: {
    flexDirection: 'row',
    gap: 20,
    paddingVertical: 16,
  },
  desktopToolButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 32,
  },
  desktopToolText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.ink,
  },
  desktopColumns: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 24,
  },
  desktopMain: {
    flex: 1,
    minWidth: 0,
    gap: 20,
  },
  desktopSide: {
    width: 380,
    gap: 20,
    // Yalnızca tarayıcıda çizilir; React Native tiplerinde 'sticky' yok.
    ...({ position: 'sticky', top: 20 } as object),
  },
  desktopCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    padding: 4,
  },
  modalBackdropDesktop: {
    justifyContent: 'center',
  },
  modalCardDesktop: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    borderRadius: 16,
  },
  footerRow: {
    flexDirection: 'row',
    gap: 10,
    flexWrap: 'wrap',
  },
  footerHalf: {
    flexGrow: 1,
    flexBasis: '40%',
    borderRadius: 12,
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brand,
    borderRadius: 12,
    height: 52,
  },
  secondaryCta: {
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.brand,
    gap: 6,
  },
  secondaryCtaText: {
    color: colors.brand,
    fontSize: 15,
    fontWeight: '600',
    marginLeft: 4,
  },
  footerDisabled: {
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: colors.line,
    gap: 6,
  },
  footerDisabledText: {
    color: colors.muted,
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 4,
  },
  demoNote: {
    fontSize: 15,
    lineHeight: 21,
    color: colors.text,
    textAlign: 'center',
  },
  footerNote: {
    fontSize: 12,
    color: colors.muted,
    textAlign: 'center',
    marginTop: 4,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  contactButtonText: {
    color: colors.surface,
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  modalScrollContent: {
    flexGrow: 1,
    justifyContent: 'flex-end',
    paddingBottom: 8,
  },
  boostOptions: {
    marginTop: 16,
    gap: 12,
  },
  boostOption: {
    borderWidth: 1,
    borderColor: colors.field,
    backgroundColor: colors.surface,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boostOptionTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  boostOptionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.ink,
  },
  boostOptionSub: {
    fontSize: 13,
    color: colors.text,
    marginTop: 6,
    textAlign: 'center',
  },
  qaName: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.ink,
    marginBottom: 6,
  },
  qaDivider: {
    height: 1,
    backgroundColor: colors.line,
    marginVertical: 10,
  },
  imageViewerBackdrop: {
    flex: 1,
    backgroundColor: '#000',
  },
  imageViewerImage: {
    height: '100%',
  },
  qaDeleteOnlyBtn: {
    alignSelf: 'flex-start',
    marginTop: 10,
  },
  rateModalScroll: {
    flex: 1,
  },
  rateModalScrollContent: {
    flexGrow: 1,
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 20,
    paddingBottom: 28,
  },
  modalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalKeyboardBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.page,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.ink,
  },
  modalSubtitle: {
    fontSize: 15,
    color: colors.text,
    marginTop: 4,
    marginBottom: 16,
  },
  starsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 16,
  },
  modalInput: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    padding: 12,
    minHeight: 88,
    textAlignVertical: 'top',
    fontSize: 15,
    color: colors.ink,
    marginBottom: 16,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 12,
  },
  modalCancel: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelText: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
  },
  modalSubmit: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSubmitText: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.surface,
  },
});
