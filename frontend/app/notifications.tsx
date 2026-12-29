import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { alertAPI } from '../src/services/api';
import { wsClient } from '../src/services/ws';
import { errorMessage } from '../src/lib/errors';
import { emitNotificationsRead } from '../src/lib/notificationEvents';
import { FORM_MAX_WIDTH, useIsDesktop } from '../src/lib/responsive';
import type { AppNotification, SavedSearch } from '../src/types';
import { colors } from '../src/theme';

export default function NotificationsScreen() {
  const router = useRouter();
  const isDesktop = useIsDesktop();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [searches, setSearches] = useState<SavedSearch[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');

  const load = useCallback(async () => {
    try {
      const [notifications, saved] = await Promise.all([alertAPI.getNotifications(), alertAPI.getSearches()]);
      setItems(notifications.data);
      setSearches(saved.data);
      setState('ready');
      // Bu açılışta yeni olanlar işaretli kalır, zil sayısı sıfırlanır.
      if (notifications.data.some((n) => !n.isRead)) await alertAPI.markRead();
      emitNotificationsRead();
    } catch (e) {
      console.error('Fetch notifications error:', e);
      setState((s) => (s === 'ready' ? s : 'failed'));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
      return wsClient.on((evt) => {
        if (evt.type === 'notification_new') void load();
      });
    }, [load]),
  );

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/home'));

  const openSearch = (s: SavedSearch) =>
    router.navigate({
      pathname: '/(tabs)/search',
      // `t`: aynı arama yeniden açılınca da süzgeçler uygulansın.
      params: { q: String(s.filters.search ?? ''), f: JSON.stringify(s.filters), t: String(Date.now()) },
    });

  const removeSearch = async (id: string) => {
    try {
      await alertAPI.deleteSearch(id);
      setSearches((prev) => prev.filter((s) => s.id !== id));
    } catch (e) {
      Alert.alert('Hata', errorMessage(e, 'Arama silinemedi.'));
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={[styles.header, isDesktop && styles.desktop]}>
        <TouchableOpacity onPress={goBack} hitSlop={12} accessibilityLabel="Geri">
          <Ionicons name="arrow-back" size={24} color={colors.ink} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Bildirimler</Text>
        <View style={{ width: 24 }} />
      </View>
      {state === 'loading' ? (
        <ActivityIndicator size="large" color={colors.brand} style={{ marginTop: 60 }} />
      ) : state === 'failed' ? (
        <TouchableOpacity style={styles.retry} onPress={() => void load()}>
          <Text style={styles.retryText}>Bildirimler yüklenemedi. Tekrar dene</Text>
        </TouchableOpacity>
      ) : (
        <ScrollView contentContainerStyle={[styles.body, isDesktop && styles.desktop, { paddingBottom: insets.bottom + 40 }]}>
          {items.length === 0 ? (
            <Text style={styles.empty}>
              Henüz bildirim yok. Aramanızı kaydedin ya da bir ilanı favorilere ekleyin: yeni ilan gelince ve fiyat düşünce
              burada görünür.
            </Text>
          ) : null}
          {items.map((n) => (
            <TouchableOpacity
              key={n.id}
              style={[styles.row, !n.isRead && styles.unread]}
              onPress={() => router.push(`/listing/${n.listingId}`)}
            >
              {n.listingImage ? (
                <Image source={{ uri: n.listingImage }} style={styles.thumb} />
              ) : (
                <View style={[styles.thumb, styles.noThumb]}>
                  <Ionicons name="image-outline" size={24} color={colors.faint} />
                </View>
              )}
              <View style={styles.texts}>
                <View style={styles.titleRow}>
                  <Ionicons name={n.type === 'price_drop' ? 'trending-down' : 'search'} size={15} color={colors.brand} />
                  <Text style={styles.title}>{n.title}</Text>
                </View>
                <Text style={styles.text}>{n.body}</Text>
                <Text style={styles.time}>
                  {new Date(n.createdAt).toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' })}
                </Text>
              </View>
            </TouchableOpacity>
          ))}

          <Text style={styles.sectionTitle}>Kayıtlı aramalar</Text>
          {searches.length === 0 ? (
            <Text style={styles.empty}>Ara sayfasında bir arama yapıp “Aramayı kaydet” düğmesine basın.</Text>
          ) : null}
          {searches.map((s) => (
            <View key={s.id} style={styles.search}>
              <TouchableOpacity style={styles.searchMain} onPress={() => openSearch(s)}>
                <Ionicons name="bookmark" size={18} color={colors.brand} />
                <Text style={styles.searchText}>{s.label}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => void removeSearch(s.id)}
                style={styles.remove}
                accessibilityLabel={`${s.label} aramasını sil`}
              >
                <Ionicons name="trash-outline" size={20} color={colors.muted} />
              </TouchableOpacity>
            </View>
          ))}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  desktop: { width: '100%', maxWidth: FORM_MAX_WIDTH, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14 },
  headerTitle: { fontSize: 18, fontWeight: '700', color: colors.ink },
  body: { paddingHorizontal: 16, gap: 10 },
  row: { flexDirection: 'row', gap: 12, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.line },
  unread: { borderColor: colors.brandLine, backgroundColor: colors.brandSoft },
  thumb: { width: 64, height: 64, borderRadius: 10, backgroundColor: colors.field },
  noThumb: { alignItems: 'center', justifyContent: 'center' },
  texts: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.ink },
  text: { marginTop: 3, fontSize: 14, lineHeight: 19, color: colors.text },
  time: { marginTop: 4, fontSize: 12, color: colors.muted },
  sectionTitle: { marginTop: 18, fontSize: 18, fontWeight: '700', color: colors.ink },
  empty: { fontSize: 15, lineHeight: 21, color: colors.text },
  search: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, borderWidth: 1, borderColor: colors.line },
  searchMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingLeft: 14, paddingVertical: 10 },
  searchText: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.ink },
  remove: { width: 48, height: 52, alignItems: 'center', justifyContent: 'center' },
  retry: { marginTop: 60, alignItems: 'center' },
  retryText: { fontSize: 15, fontWeight: '600', color: colors.brand },
});
