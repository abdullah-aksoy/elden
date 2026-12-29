import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../contexts/AuthContext';
import { useUnreadNotifications } from '../lib/notificationEvents';
import { colors } from '../theme';

export function NotificationBell() {
  const router = useRouter();
  const { user } = useAuth();
  const count = useUnreadNotifications();
  const active = usePathname() === '/notifications';
  if (!user) return null;
  return (
    <TouchableOpacity
      style={styles.button}
      onPress={() => router.navigate('/notifications')}
      accessibilityLabel={count ? `Bildirimler, ${count} yeni` : 'Bildirimler'}
    >
      <Ionicons name={active ? 'notifications' : 'notifications-outline'} size={24} color={active ? colors.brand : colors.ink} />
      {count > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{count > 9 ? '9+' : count}</Text>
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: 3,
    right: 0,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: colors.surface, fontSize: 11, fontWeight: '700' },
});
