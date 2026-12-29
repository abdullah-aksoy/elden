import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useGlobalSearchParams, usePathname, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../contexts/AuthContext';
import { PAGE_MAX_WIDTH, PAGE_PADDING } from '../lib/responsive';
import { useNavBadges } from '../lib/useNavBadges';
import { useRequireLogin } from '../lib/useRequireLogin';
import { Logo } from './Logo';
import { NotificationBell } from './NotificationBell';
import { colors } from '../theme';

function Badge({ value }: { value?: string | number }) {
  if (value === undefined) return null;
  return (
    <View style={styles.badge}>
      <Text style={styles.badgeText}>{value}</Text>
    </View>
  );
}

/** Masaüstü tarayıcıda alt menünün yerini alan üst menü. */
export function DesktopHeader() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useGlobalSearchParams<{ q?: string }>();
  const { user } = useAuth();
  const requireLogin = useRequireLogin();
  const { messagesBadge, profileBadge } = useNavBadges(true);
  const q = pathname === '/search' ? String(params.q ?? '') : '';
  const [text, setText] = useState(q);

  useEffect(() => setText(q), [q]);

  const search = (value: string) =>
    router.navigate({ pathname: '/(tabs)/search', params: { q: value.trim(), f: '', t: '' } });

  const onMessages = pathname === '/messages' || pathname.startsWith('/chat/');
  const onProfile = ['/profile', '/edit-profile', '/account', '/admin'].includes(pathname);

  return (
    <View style={styles.bar}>
      <View style={styles.inner}>
        <TouchableOpacity
          onPress={() => router.navigate('/(tabs)/home')}
          accessibilityRole="link"
          accessibilityLabel="Elden ana sayfa"
        >
          <Logo size={38} />
        </TouchableOpacity>

        <View style={styles.search}>
          <Ionicons name="search" size={18} color={colors.muted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Ne arıyorsunuz?"
            placeholderTextColor={colors.muted}
            accessibilityLabel="İlanlarda ara"
            value={text}
            onChangeText={setText}
            onSubmitEditing={() => search(text)}
            returnKeyType="search"
          />
          <TouchableOpacity style={styles.searchButton} onPress={() => search(text)}>
            <Text style={styles.searchButtonText}>Ara</Text>
          </TouchableOpacity>
        </View>

        {user ? (
        <>
        <NotificationBell />
        <TouchableOpacity
          style={styles.link}
          onPress={() => router.navigate('/(tabs)/messages')}
          accessibilityRole="link"
        >
          <Ionicons name="chatbubbles-outline" size={20} color={onMessages ? colors.brand : colors.ink} />
          <Text style={[styles.linkText, onMessages && styles.linkTextActive]}>Mesajlar</Text>
          <Badge value={messagesBadge} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.link}
          onPress={() => router.navigate('/(tabs)/profile')}
          accessibilityRole="link"
        >
          {user?.avatar ? (
            <Image source={{ uri: user.avatar }} style={styles.avatar} />
          ) : (
            <Ionicons name="person-circle-outline" size={24} color={onProfile ? colors.brand : colors.ink} />
          )}
          <Text style={[styles.linkText, onProfile && styles.linkTextActive]} numberOfLines={1}>
            Profil
          </Text>
          <Badge value={profileBadge} />
        </TouchableOpacity>
        </>
        ) : (
          <TouchableOpacity style={styles.link} onPress={requireLogin} accessibilityRole="link">
            <Ionicons name="person-circle-outline" size={24} color={colors.ink} />
            <Text style={styles.linkText}>Giriş yap</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={styles.sell}
          onPress={() => router.navigate('/(tabs)/add-listing')}
          accessibilityRole="link"
        >
          <Ionicons name="add" size={20} color={colors.surface} />
          <Text style={styles.sellText}>İlan ver</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    zIndex: 10,
  },
  inner: {
    width: '100%',
    maxWidth: PAGE_MAX_WIDTH,
    alignSelf: 'center',
    height: 68,
    paddingHorizontal: PAGE_PADDING,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 24,
  },
  search: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    paddingLeft: 14,
    paddingRight: 4,
    gap: 10,
    borderRadius: 12,
    backgroundColor: colors.field,
  },
  searchInput: { flex: 1, minWidth: 0, height: 44, fontSize: 15, color: colors.ink },
  searchButton: {
    height: 36,
    paddingHorizontal: 18,
    borderRadius: 9,
    backgroundColor: colors.ink,
    justifyContent: 'center',
  },
  searchButtonText: { color: colors.surface, fontSize: 14, fontWeight: '600' },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 44 },
  linkText: { fontSize: 15, fontWeight: '600', color: colors.ink },
  linkTextActive: { color: colors.brand },
  avatar: { width: 26, height: 26, borderRadius: 13 },
  badge: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: 10,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: colors.surface, fontSize: 11, fontWeight: '700' },
  sell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 44,
    paddingLeft: 12,
    paddingRight: 18,
    borderRadius: 12,
    backgroundColor: colors.brand,
  },
  sellText: { color: colors.surface, fontSize: 15, fontWeight: '700' },
});
