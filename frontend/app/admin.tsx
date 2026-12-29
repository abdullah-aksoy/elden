import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { adminAPI } from '../src/services/api';
import { confirmAction } from '../src/lib/confirm';
import { errorMessage } from '../src/lib/errors';
import { FORM_MAX_WIDTH, PAGE_BACKGROUND } from '../src/lib/responsive';
import { AdminReport } from '../src/types';
import { colors } from '../src/theme';

/** Şikâyet edilen ilanlar. Yetkiyi sunucu denetler (ADMIN_EMAILS). */
export default function AdminScreen() {
  const router = useRouter();
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [demoCount, setDemoCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [list, demo] = await Promise.all([adminAPI.getReports(), adminAPI.getDemo()]);
      setReports(list.data);
      setDemoCount(demo.data.listings);
      setError(null);
    } catch (e) {
      setError(errorMessage(e, 'Şikâyetler yüklenemedi.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const resolve = async (report: AdminReport, action: 'remove' | 'dismiss') => {
    try {
      await adminAPI.resolveReport(report.id, action);
      await load();
    } catch (e) {
      Alert.alert('Hata', errorMessage(e, 'İşlem yapılamadı.'));
    }
  };

  const removeDemo = async () => {
    try {
      await adminAPI.removeDemo();
      await load();
    } catch (e) {
      Alert.alert('Hata', errorMessage(e, 'Örnek ilanlar silinemedi.'));
    }
  };

  return (
    <SafeAreaView style={styles.page} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile'))}
            hitSlop={12}
            accessibilityLabel="Geri"
          >
            <Ionicons name="arrow-back" size={24} color={colors.ink} />
          </TouchableOpacity>
          <Text style={styles.title}>Şikâyetler</Text>
        </View>
        {loading ? <ActivityIndicator size="large" color={colors.brand} /> : null}
        {error ? <Text style={styles.empty}>{error}</Text> : null}
        {!loading && !error && reports.length === 0 ? <Text style={styles.empty}>Bekleyen şikâyet yok.</Text> : null}
        {reports.map((r) => (
          <View key={r.id} style={styles.card}>
            <View style={styles.row}>
              {r.listingImage ? <Image source={{ uri: r.listingImage }} style={styles.image} /> : <View style={styles.image} />}
              <View style={styles.info}>
                <Text style={styles.listing} numberOfLines={2}>
                  {r.listingTitle}
                </Text>
                <Text style={styles.meta}>
                  Satıcı: {r.sellerName} · {r.listingStatus}
                </Text>
              </View>
            </View>
            <Text style={styles.reason}>{r.reason}</Text>
            {r.description ? <Text style={styles.text}>{r.description}</Text> : null}
            <Text style={styles.meta}>
              {r.reporterName}, {new Date(r.createdAt).toLocaleString('tr-TR')}
            </Text>
            <View style={styles.actions}>
              {r.listingStatus === 'aktif' ? (
                <TouchableOpacity style={styles.button} onPress={() => router.push(`/listing/${r.listingId}`)}>
                  <Text style={styles.buttonText}>İlanı aç</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity style={styles.button} onPress={() => void resolve(r, 'dismiss')}>
                <Text style={styles.buttonText}>Sorun yok</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.button, styles.danger]}
                onPress={() =>
                  confirmAction('İlanı kaldır', `"${r.listingTitle}" yayından kaldırılacak.`, {
                    text: 'Kaldır',
                    destructive: true,
                    onPress: () => void resolve(r, 'remove'),
                  })
                }
              >
                <Text style={[styles.buttonText, styles.dangerText]}>İlanı kaldır</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))}
        {demoCount > 0 ? (
          <View style={styles.card}>
            <Text style={styles.listing}>Örnek ilanlar</Text>
            <Text style={styles.text}>
              Sitede {demoCount} örnek ilan var. Gerçek ilanlar gelince hepsini tek seferde silebilirsiniz.
            </Text>
            <View style={styles.actions}>
              <TouchableOpacity
                style={[styles.button, styles.danger]}
                onPress={() =>
                  confirmAction('Örnek ilanları sil', 'Örnek ilanlar ve satıcıları kalıcı olarak silinecek.', {
                    text: 'Hepsini sil',
                    destructive: true,
                    onPress: () => void removeDemo(),
                  })
                }
              >
                <Text style={[styles.buttonText, styles.dangerText]}>Hepsini sil</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: PAGE_BACKGROUND },
  body: { width: '100%', maxWidth: FORM_MAX_WIDTH, alignSelf: 'center', padding: 16, gap: 14 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 6 },
  title: { fontSize: 22, fontWeight: '700', color: colors.ink },
  empty: { fontSize: 16, color: colors.text, textAlign: 'center', marginTop: 40 },
  card: { padding: 16, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  row: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  image: { width: 60, height: 60, borderRadius: 10, backgroundColor: colors.field },
  info: { flex: 1, justifyContent: 'center' },
  listing: { fontSize: 16, fontWeight: '600', color: colors.ink },
  meta: { marginTop: 4, fontSize: 13, color: colors.muted },
  reason: { fontSize: 15, fontWeight: '700', color: colors.danger },
  text: { marginTop: 4, fontSize: 15, lineHeight: 21, color: colors.text },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  button: { minHeight: 42, paddingHorizontal: 14, borderRadius: 10, justifyContent: 'center', backgroundColor: colors.field },
  buttonText: { fontSize: 14, fontWeight: '600', color: colors.ink },
  danger: { backgroundColor: colors.brandSoft },
  dangerText: { color: colors.danger },
});
