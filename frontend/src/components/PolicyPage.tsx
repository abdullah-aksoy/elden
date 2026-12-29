import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Link, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';

/** Dize paragraf, dizi madde listesidir. */
export type PolicySection = { title: string; body: (string | string[])[] };

const UPDATED = '29 Aralık 2026';
const PROJECT_NOTE =
  'Elden bir ödev projesi olarak yapılmıştır. Lütfen kimlik numarası, kart bilgisi gibi hassas bilgilerinizi ilanlara ve mesajlara yazmayın.';

export function PolicyPage({ title, sections }: { title: string; sections: PolicySection[] }) {
  const router = useRouter();
  return (
    <SafeAreaView style={styles.page} edges={['top', 'left', 'right', 'bottom']}>
      <ScrollView contentContainerStyle={styles.body}>
        <TouchableOpacity
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/home'))}
          style={styles.back}
          hitSlop={12}
          accessibilityLabel="Geri"
        >
          <Ionicons name="arrow-back" size={24} color={colors.ink} />
        </TouchableOpacity>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        <Text style={styles.updated}>Son güncelleme: {UPDATED}</Text>
        <Text style={styles.note}>{PROJECT_NOTE}</Text>
        {sections.map((section) => (
          <View key={section.title}>
            <Text style={styles.heading} accessibilityRole="header">
              {section.title}
            </Text>
            {section.body.map((part, i) =>
              typeof part === 'string' ? (
                <Text key={i} style={styles.text}>
                  {part}
                </Text>
              ) : (
                <View key={i} style={styles.list}>
                  {part.map((item) => (
                    <View key={item} style={styles.item}>
                      <Text style={styles.text}>•</Text>
                      <Text style={[styles.text, styles.itemText]}>{item}</Text>
                    </View>
                  ))}
                </View>
              ),
            )}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

/** Giriş, kayıt ve hesap ekranlarının altındaki bağlantılar. */
export function PolicyLinks({ intro }: { intro?: string }) {
  return (
    <Text style={styles.links}>
      {intro ? `${intro} ` : ''}
      <Link href="/gizlilik" style={styles.link}>
        Gizlilik politikası
      </Link>
      {' ve '}
      <Link href="/kvkk" style={styles.link}>
        KVKK aydınlatma metni
      </Link>
    </Text>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.surface },
  body: { width: '100%', maxWidth: 720, alignSelf: 'center', padding: 20, paddingBottom: 48 },
  back: { width: 40, height: 40, justifyContent: 'center' },
  title: { marginTop: 8, fontSize: 26, fontWeight: '700', color: colors.ink },
  updated: { marginTop: 6, fontSize: 14, color: colors.muted },
  note: {
    marginTop: 18,
    padding: 14,
    borderRadius: 12,
    backgroundColor: colors.field,
    fontSize: 15,
    lineHeight: 22,
    color: colors.ink,
  },
  heading: { marginTop: 26, marginBottom: 6, fontSize: 18, fontWeight: '700', color: colors.ink },
  text: { fontSize: 15, lineHeight: 23, color: colors.text },
  list: { marginVertical: 4, gap: 6 },
  item: { flexDirection: 'row', gap: 8 },
  itemText: { flex: 1 },
  links: { marginTop: 20, fontSize: 13, lineHeight: 20, textAlign: 'center', color: colors.muted },
  link: { color: colors.ink, textDecorationLine: 'underline' },
});
