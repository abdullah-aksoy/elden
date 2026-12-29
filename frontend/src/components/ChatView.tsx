import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  Keyboard,
  Platform,
  ActivityIndicator,
  ScrollView,
  Image,
  Alert,
  useWindowDimensions,
  Pressable,
  Modal,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { listingAPI, messageAPI, userAPI } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { ChatInfo, Message } from '../types';
import { confirmAction } from '../lib/confirm';
import { errorMessage } from '../lib/errors';
import { emitMessageUnreadRefresh } from '../lib/messageUnreadEvents';
import { wsClient } from '../services/ws';
import { uploadImageToR2 } from '../lib/uploads';
import { useFocusEffect } from '@react-navigation/native';
import { useIsDesktop } from '../lib/responsive';
import { emitConversationLocalUpsert } from '../lib/conversationEvents';
import { useOffers } from '../lib/useOffers';
import { colors } from '../theme';
import { OfferPanel } from './OfferPanel';

const MAX_MESSAGE_IMAGE_CHARS = 4_500_000;
const ISTANBUL_TZ = 'Europe/Istanbul';

const BUYER_QUICK_MESSAGES = [
  'Ürün hâlâ satılık mı?',
  'Son fiyat nedir?',
  'Yerinde görebilir miyim?',
  'Ne zaman müsait olursunuz?',
];

const SELLER_QUICK_MESSAGES = [
  'Evet, hâlâ satılık.',
  'Maalesef satıldı.',
  'Konumu mesajla paylaşabilirim.',
  'Yarın uygun musunuz?',
];

export function ChatView({ listingId, userId }: { listingId?: string; userId?: string }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [info, setInfo] = useState<ChatInfo | null>(null);
  const [failed, setFailed] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const listingTitle = info?.listingTitle ?? '';
  const listingImage = info?.listingImage ?? null;
  const otherUserName = info?.otherUserName ?? '';
  const listingOpen = info?.listingStatus === 'aktif';
  const { user } = useAuth();
  const router = useRouter();
  const isDesktop = useIsDesktop();
  const { width } = useWindowDimensions();
  const bubbleMaxW = isDesktop ? 360 : width * 0.72;
  const flatListRef = useRef<FlatList>(null);
  const insets = useSafeAreaInsets();
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [imageViewerVisible, setImageViewerVisible] = useState(false);
  const [imageViewerUri, setImageViewerUri] = useState<string | null>(null);

  const formatClock = (dateString: string) => {
    const d = new Date(dateString);
    if (!Number.isFinite(d.getTime())) return '';
    return new Intl.DateTimeFormat('tr-TR', {
      timeZone: ISTANBUL_TZ,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d);
  };

  const isSeller = Boolean(user?.id && user.id === info?.sellerId);
  const quickMessages = isSeller ? SELLER_QUICK_MESSAGES : BUYER_QUICK_MESSAGES;

  const { offers, loaded: offersLoaded, refresh: refreshOffers } = useOffers(listingId, listingOpen);
  const offer = offers.find((o) => o.buyerId === (isSeller ? userId : user?.id));

  const agreed = offer?.status === 'accepted';
  const [requested, setRequested] = useState(false);
  useEffect(() => {
    setRequested(false);
    if (!agreed || isSeller || !listingId) return;
    listingAPI.getMyPurchase(listingId).then(
      ({ data }) => setRequested(data.status !== 'none' && data.status !== 'declined'),
      () => undefined,
    );
  }, [agreed, isSeller, listingId]);

  const buy = () =>
    listingId &&
    confirmAction('Satın alma isteği', 'Satıcıya anlaştığınız fiyattan almak istediğiniz bildirilir. Satıcı onaylarsa satış tamamlanır.', {
      text: 'İsteği gönder',
      onPress: () =>
        void listingAPI.createPurchaseRequest(listingId).then(
          ({ data }) => {
            setRequested(true);
            Alert.alert('Satın alma isteği', `${data.message}.`);
          },
          (e) => Alert.alert('Hata', errorMessage(e, 'İstek gönderilemedi.')),
        ),
    });

  const fetchData = useCallback(async () => {
    if (!listingId || !userId) return;
    try {
      const [messagesRes, infoRes] = await Promise.all([
        messageAPI.getChatMessages(listingId, userId),
        messageAPI.getChatInfo(listingId, userId),
      ]);
      setMessages(messagesRes.data);
      setInfo(infoRes.data);
      setBlocked(infoRes.data.isBlocked);
      setFailed(false);
      emitMessageUnreadRefresh();
    } catch (error) {
      console.error('Fetch data error:', error);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [listingId, userId]);

  useFocusEffect(
    useCallback(() => {
      if (!listingId || !userId) return undefined;
      void messageAPI.markRead(listingId, userId).then(() => emitMessageUnreadRefresh()).catch(() => undefined);
      return undefined;
    }, [listingId, userId])
  );

  useEffect(() => {
    if (!listingId || !userId) return;
    void fetchData();
    const off = wsClient.on((evt) => {
      if (evt.type === 'message_new' && evt.message) {
        const m = evt.message as Message;
        if (String(m.listingId) === String(listingId)) {
          const other = String(userId);
          const me = String(user?.id || '');
          const sender = String((m as any).senderId || '');
          const receiver = String((m as any).receiverId || '');
          const isSameChat =
            (sender === other && receiver === me) || (sender === me && receiver === other);
          if (isSameChat) {
            setMessages((prev) => {
              if (prev.some((x) => x.id === m.id)) return prev;
              return [...prev, m];
            });
            emitMessageUnreadRefresh();
            void messageAPI.markRead(listingId, userId).catch(() => undefined);
          }
        }
      }
      if (evt.type === 'message_read' && evt.listingId === listingId && evt.readerId === userId) {
        setMessages((prev) => prev.map((m) => (m.receiverId === userId ? { ...m, isRead: true } : m)));
      }
      if (evt.type === 'message_deleted') setMessages((prev) => prev.filter((m) => m.id !== evt.messageId));
      // Bağlantı koptuysa arada gelen mesajlar kaçmış olabilir.
      if (evt.type === 'hello') void fetchData();
      if (evt.type === 'refresh_unread') emitMessageUnreadRefresh();
    });
    void wsClient.connect();
    return () => {
      off();
    };
  }, [listingId, userId, fetchData, user?.id]);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const onShow = (e: { endCoordinates: { height: number } }) => {
      setKeyboardHeight(e.endCoordinates.height);
    };
    const onHide = () => setKeyboardHeight(0);
    const subShow = Keyboard.addListener(showEvent, onShow);
    const subHide = Keyboard.addListener(hideEvent, onHide);
    return () => {
      subShow.remove();
      subHide.remove();
    };
  }, []);

  useEffect(() => {
    if (keyboardHeight <= 0) return;
    const t = requestAnimationFrame(() => {
      flatListRef.current?.scrollToEnd({ animated: true });
    });
    return () => cancelAnimationFrame(t);
  }, [keyboardHeight, messages.length]);

  const sendMessagePayload = async (payload: { text?: string; image?: string }) => {
    const trimmed = (payload.text ?? '').trim();
    const image = payload.image?.trim();
    if (!trimmed && !image) return;
    if (!listingId || !userId) return;
    if (image && image.length > MAX_MESSAGE_IMAGE_CHARS) {
      Alert.alert('Çok büyük', 'Fotoğraf çok büyük. Daha düşük çözünürlük veya kırpma ile tekrar deneyin.');
      return;
    }

    setSending(true);
    try {
      const res = await messageAPI.send({
        listingId,
        receiverId: userId,
        text: trimmed,
        ...(image ? { image } : {}),
      });
      const sent = res?.data as Message | undefined;
      if (sent && sent.id) {
        setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
        const preview =
          (sent.text && String(sent.text).trim()) || (sent.image ? 'Fotoğraf' : '');
        emitConversationLocalUpsert({
          listingId: String(sent.listingId),
          otherUserId: String(userId),
          lastMessage: preview || 'Yeni mesaj',
          lastMessageTime: String(sent.createdAt || new Date().toISOString()),
          incrementUnread: false,
          listingTitle: listingTitle || undefined,
          listingImage: listingImage || null,
          otherUserName: otherUserName || undefined,
          otherUserAvatar: null,
        });
      }
      setNewMessage('');
      emitMessageUnreadRefresh();
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
    } catch (error) {
      console.error('Send message error:', error);
      Alert.alert('Hata', errorMessage(error, 'Mesaj gönderilemedi.'));
    } finally {
      setSending(false);
    }
  };

  const handleSend = () => {
    if (!newMessage.trim()) return;
    void sendMessagePayload({ text: newMessage.trim() });
  };

  const onQuickPress = (text: string) => {
    if (sending) return;
    void sendMessagePayload({ text });
  };

  const pickAndSendImage = async (fromCamera: boolean) => {
    if (sending || !listingId || !userId) return;
    try {
      const perm = fromCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (perm.status !== 'granted') {
        Alert.alert('İzin gerekli', fromCamera ? 'Kamera izni verin.' : 'Galeri izni verin.');
        return;
      }
      const result = fromCamera
        ? await ImagePicker.launchCameraAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            quality: 0.55,
            base64: false,
          })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: false,
            quality: 0.55,
            base64: false,
          });
      if (result.canceled || !result.assets[0]?.uri) return;
      const asset = result.assets[0];
      const url = await uploadImageToR2({
        uri: asset.uri,
        sizeBytes: asset.fileSize,
        mimeType: (asset as any).mimeType,
        fileName: (asset as any).fileName,
      });
      const caption = newMessage.trim();
      void sendMessagePayload(caption ? { text: caption, image: url } : { image: url });
    } catch (e) {
      console.error('Image pick error:', e);
      const info = (e as any)?.info ? ` (${String((e as any).info)})` : '';
      Alert.alert('Hata', `Fotoğraf gönderilemedi${info}`);
    }
  };

  const showImageSourcePicker = () => {
    if (sending) return;
    if (Platform.OS === 'web') {
      void pickAndSendImage(false);
      return;
    }
    Alert.alert('Fotoğraf gönder', 'Kaynağı seçin', [
      { text: 'İptal', style: 'cancel' },
      { text: 'Galeri', onPress: () => void pickAndSendImage(false) },
      { text: 'Kamera', onPress: () => void pickAndSendImage(true) },
    ]);
  };


  const confirmDeleteMessage = (msg: Message) => {
    if (msg.senderId !== user?.id) return;
    const go = async () => {
      try {
        await messageAPI.deleteMessage(msg.id);
        setMessages((prev) => prev.filter((m) => m.id !== msg.id));
        emitMessageUnreadRefresh();
      } catch {
        Alert.alert('Hata', 'Mesaj silinemedi');
      }
    };
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm('Mesaj karşı taraftan da silinsin mi?')) {
        void go();
      }
      return;
    }
    Alert.alert('Mesajı sil', 'Mesaj karşı taraftan da silinir.', [
      { text: 'İptal', style: 'cancel' },
      { text: 'Sil', style: 'destructive', onPress: () => void go() },
    ]);
  };

  const renderMessage = ({ item }: { item: Message }) => {
    const isMyMessage = item.senderId === user?.id;
    const hasImage = Boolean(item.image);
    const hasText = Boolean(item.text?.trim());

    return (
      <View
        style={[
          styles.messageContainer,
          isMyMessage ? styles.myMessageContainer : styles.otherMessageContainer,
        ]}
      >
        <Pressable
          onLongPress={isMyMessage ? () => confirmDeleteMessage(item) : undefined}
          delayLongPress={350}
          style={[
            styles.messageBubble,
            isMyMessage ? styles.myMessageBubble : styles.otherMessageBubble,
            isDesktop && styles.messageBubbleDesktop,
            hasImage && styles.messageBubbleWithImage,
          ]}
        >
          {hasImage ? (
            <Pressable
              onPress={() => {
                const uri = String(item.image || '').trim();
                if (!uri) return;
                setImageViewerUri(uri);
                setImageViewerVisible(true);
              }}
            >
              <Image
                source={{ uri: item.image as string }}
                style={[styles.messageImage, { maxWidth: bubbleMaxW }]}
                resizeMode="cover"
              />
            </Pressable>
          ) : null}
          {hasText ? (
            <Text
              style={[
                styles.messageText,
                isMyMessage ? styles.myMessageText : styles.otherMessageText,
                hasImage && styles.messageTextBelowImage,
              ]}
            >
              {item.text}
            </Text>
          ) : null}
          <Text
            style={[
              styles.messageTime,
              isMyMessage ? styles.myMessageTime : styles.otherMessageTime,
            ]}
          >
            {formatClock(String(item.createdAt))}
            {isMyMessage ? (item.isRead ? ' · Görüldü' : ' · İletildi') : ''}
          </Text>
        </Pressable>
      </View>
    );
  };

  const toggleBlock = () => {
    if (!userId) return;
    const run = async () => {
      try {
        await (blocked ? userAPI.unblock(userId) : userAPI.block(userId));
        setBlocked(!blocked);
      } catch (e) {
        Alert.alert('Hata', errorMessage(e, 'İşlem yapılamadı.'));
      }
    };
    if (blocked) return void run();
    confirmAction('Kullanıcıyı engelle', `${otherUserName} size yazamaz, siz de ona yazamazsınız.`, {
      text: 'Engelle',
      destructive: true,
      onPress: () => void run(),
    });
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={colors.brand} />
        </View>
      </SafeAreaView>
    );
  }

  if (failed && !info) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
        <View style={styles.centerContainer}>
          <Text style={styles.emptyText}>Sohbet açılamadı</Text>
          <TouchableOpacity style={styles.noticeButton} onPress={() => void fetchData()}>
            <Text style={styles.noticeButtonText}>Tekrar dene</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.noticeButton} onPress={() => router.replace('/(tabs)/messages')}>
            <Text style={styles.noticeButtonText}>Mesajlara dön</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        {isDesktop ? null : (
          <TouchableOpacity onPress={() => router.back()} hitSlop={12}>
            <Ionicons name="arrow-back" size={24} color={colors.ink} />
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={[styles.headerInfo, isDesktop && { marginLeft: 0 }]}
          onPress={() => router.push(`/user/${userId}`)}
        >
          <Text style={styles.headerName}>{otherUserName}</Text>
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            {listingTitle}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={toggleBlock}
          hitSlop={12}
          accessibilityLabel={blocked ? 'Engeli kaldır' : 'Kullanıcıyı engelle'}
        >
          <Ionicons name="ban-outline" size={22} color={blocked ? colors.brand : colors.muted} />
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        style={styles.listingCard}
        activeOpacity={0.85}
        disabled={info?.listingStatus === 'kaldırıldı'}
        onPress={() => router.push(`/listing/${listingId}`)}
      >
        {listingImage ? (
          <Image source={{ uri: listingImage }} style={styles.listingThumb} />
        ) : (
          <View style={[styles.listingThumb, styles.listingThumbPlaceholder]}>
            <Ionicons name="image-outline" size={28} color={colors.faint} />
          </View>
        )}
        <View style={styles.listingCardText}>
          <Text style={styles.listingCardTitle} numberOfLines={2}>
            {listingTitle}
          </Text>
          <Text style={styles.listingCardPrice}>{(info?.listingPrice ?? 0).toLocaleString('tr-TR')} ₺
            {listingOpen ? '' : info?.listingStatus === 'satıldı' ? ' · Satıldı' : ' · İlan kaldırıldı'}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.muted} />
      </TouchableOpacity>

      {info && offersLoaded && listingOpen && !blocked && info.listingPrice > 1 ? (
        <View style={styles.offer}>
          <OfferPanel
            listingId={String(listingId)}
            listingPrice={info.listingPrice}
            side={isSeller ? 'seller' : 'buyer'}
            offer={offer}
            otherName={otherUserName}
            onChanged={() => void refreshOffers()}
            onBuy={buy}
            requested={requested}
          />
        </View>
      ) : null}

      <View style={[styles.content, { paddingBottom: keyboardHeight }]}>
        <FlatList
          ref={flatListRef}
          data={messages}
          renderItem={renderMessage}
          keyExtractor={(item) => item.id}
          style={styles.messagesFlex}
          contentContainerStyle={styles.messagesList}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="chatbubble-outline" size={64} color={colors.faint} />
              <Text style={styles.emptyText}>Henüz mesaj yok</Text>
              <Text style={styles.emptySubtext}>
                Hazır mesaj, yazı veya soldaki simgeyle fotoğraf gönderebilirsiniz
              </Text>
            </View>
          }
        />

        <Modal
          visible={imageViewerVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setImageViewerVisible(false)}
        >
          <View style={styles.imageViewerBackdrop}>
            <View style={[styles.imageViewerHeader, { paddingTop: Math.max(insets.top, 10) }]}>
              <TouchableOpacity
                onPress={() => setImageViewerVisible(false)}
                style={styles.imageViewerClose}
                hitSlop={12}
              >
                <Ionicons name="close" size={28} color={colors.surface} />
              </TouchableOpacity>
            </View>
            {imageViewerUri ? (
              <Image source={{ uri: imageViewerUri }} style={styles.imageViewerImage} resizeMode="contain" />
            ) : null}
          </View>
        </Modal>

        {blocked ? (
          <View style={[styles.notice, { paddingBottom: Math.max(insets.bottom, 14) }]}>
            <Text style={styles.noticeText}>Bu kullanıcıyı engellediniz.</Text>
            <TouchableOpacity style={styles.noticeButton} onPress={toggleBlock}>
              <Text style={styles.noticeButtonText}>Engeli kaldır</Text>
            </TouchableOpacity>
          </View>
        ) : (
        <View style={[styles.footerBlock, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsRow}
            keyboardShouldPersistTaps="handled"
          >
            {quickMessages.map((text) => (
              <TouchableOpacity
                key={text}
                style={[styles.chip, sending && styles.chipDisabled]}
                onPress={() => onQuickPress(text)}
                disabled={sending}
              >
                <Text style={styles.chipText} numberOfLines={2}>
                  {text}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <View style={styles.inputContainer}>
            <TouchableOpacity
              style={[styles.attachButton, sending && styles.sendButtonDisabled]}
              onPress={showImageSourcePicker}
              disabled={sending}
              hitSlop={8}
            >
              <Ionicons name="image-outline" size={26} color={colors.brand} />
            </TouchableOpacity>
            <TextInput
              style={styles.input}
              placeholder="Mesaj veya fotoğraf..."
              placeholderTextColor={colors.muted}
              value={newMessage}
              onChangeText={setNewMessage}
              onKeyPress={(e) => {
                // Masaüstünde Enter gönderir, Shift+Enter alt satıra geçer.
                const key = e.nativeEvent as unknown as KeyboardEvent;
                if (!isDesktop || key.key !== 'Enter' || key.shiftKey || key.isComposing) return;
                e.preventDefault();
                if (!sending) handleSend();
              }}
              multiline
              maxLength={500}
            />
            <TouchableOpacity
              style={[
                styles.sendButton,
                (!newMessage.trim() || sending) && styles.sendButtonDisabled,
              ]}
              onPress={handleSend}
              disabled={!newMessage.trim() || sending}
            >
              {sending ? (
                <ActivityIndicator size="small" color={colors.surface} />
              ) : (
                <Ionicons name="send" size={20} color={colors.surface} />
              )}
            </TouchableOpacity>
          </View>
        </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  offer: { paddingHorizontal: 12, paddingVertical: 10, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.line },
  notice: { alignItems: 'center', padding: 14, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.line },
  noticeText: { fontSize: 15, color: colors.text },
  noticeButton: { minHeight: 44, paddingHorizontal: 16, justifyContent: 'center' },
  noticeButtonText: { fontSize: 15, fontWeight: '600', color: colors.brand },
  container: {
    flex: 1,
    backgroundColor: colors.field,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  headerInfo: {
    flex: 1,
    marginLeft: 16,
  },
  headerName: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.ink,
  },
  headerSubtitle: {
    fontSize: 13,
    color: colors.text,
    marginTop: 2,
  },
  listingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    gap: 10,
  },
  listingThumb: {
    width: 56,
    height: 56,
    borderRadius: 8,
    backgroundColor: colors.field,
  },
  listingThumbPlaceholder: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  listingCardText: {
    flex: 1,
    minWidth: 0,
  },
  listingCardTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.ink,
  },
  listingCardPrice: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.brand,
    marginTop: 4,
  },
  content: {
    flex: 1,
  },
  messagesFlex: {
    flex: 1,
  },
  messagesList: {
    padding: 16,
    flexGrow: 1,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
    minHeight: 200,
  },
  emptyText: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    marginTop: 16,
  },
  emptySubtext: {
    fontSize: 14,
    color: colors.muted,
    marginTop: 8,
    textAlign: 'center',
  },
  messageContainer: {
    marginBottom: 12,
  },
  myMessageContainer: {
    alignItems: 'flex-end',
  },
  otherMessageContainer: {
    alignItems: 'flex-start',
  },
  messageBubble: {
    maxWidth: '75%',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
  },
  myMessageBubble: {
    backgroundColor: colors.brand,
    borderBottomRightRadius: 4,
  },
  otherMessageBubble: {
    backgroundColor: colors.surface,
    borderBottomLeftRadius: 4,
  },
  messageBubbleDesktop: {
    maxWidth: 520,
  },
  messageBubbleWithImage: {
    paddingHorizontal: 6,
    paddingTop: 6,
  },
  messageImage: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.06)',
    marginBottom: 4,
  },
  imageViewerBackdrop: {
    flex: 1,
    backgroundColor: '#000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageViewerHeader: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 60,
    zIndex: 2,
    justifyContent: 'center',
  },
  imageViewerClose: {
    width: 44,
    height: 44,
    borderRadius: 22,
    marginLeft: 10,
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageViewerImage: {
    width: '100%',
    height: '100%',
  },
  messageText: {
    fontSize: 15,
    lineHeight: 20,
  },
  myMessageText: {
    color: colors.surface,
  },
  otherMessageText: {
    color: colors.ink,
  },
  messageTextBelowImage: {
    paddingHorizontal: 10,
    paddingBottom: 2,
  },
  messageTime: {
    fontSize: 11,
    marginTop: 4,
  },
  myMessageTime: {
    color: 'rgba(255,255,255,0.8)',
  },
  otherMessageTime: {
    color: colors.muted,
  },
  footerBlock: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 8,
  },
  chipsRow: {
    paddingHorizontal: 12,
    paddingBottom: 8,
    gap: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  chip: {
    maxWidth: 220,
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: colors.brandSoft,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.brandLine,
  },
  chipDisabled: {
    opacity: 0.5,
  },
  chipText: {
    fontSize: 13,
    color: colors.danger,
    fontWeight: '500',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 8,
    paddingBottom: 8,
    paddingTop: 4,
  },
  attachButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 4,
    marginBottom: 2,
  },
  input: {
    flex: 1,
    backgroundColor: colors.field,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    color: colors.ink,
    maxHeight: 100,
    marginRight: 6,
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.brand,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendButtonDisabled: {
    opacity: 0.5,
  },
});
