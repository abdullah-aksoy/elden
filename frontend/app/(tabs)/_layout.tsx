import { StyleSheet, View } from 'react-native';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTabBarStyleProps } from '../../src/lib/tabBarInsets';
import { useIsDesktop } from '../../src/lib/responsive';
import { useNavBadges } from '../../src/lib/useNavBadges';
import { colors } from '../../src/theme';

export default function TabLayout() {
  const tabBarStyle = useTabBarStyleProps();
  const isDesktop = useIsDesktop();
  const { messagesBadge, profileBadge } = useNavBadges(!isDesktop);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: colors.muted,
        // Masaüstünde menü üstte (DesktopHeader).
        tabBarStyle: isDesktop ? { display: 'none' } : tabBarStyle,
        tabBarBadgeStyle: { backgroundColor: colors.brand, color: colors.surface },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: 'Ana Sayfa',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? 'home' : 'home-outline'} size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="search"
        options={{
          title: 'Ara',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? 'search' : 'search-outline'} size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="add-listing"
        options={{
          title: 'İlan ver',
          tabBarIcon: () => (
            <View style={styles.sell}>
              <Ionicons name="add" size={22} color={colors.surface} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="messages"
        options={{
          title: 'Mesajlar',
          tabBarBadge: messagesBadge,
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? 'chatbubbles' : 'chatbubbles-outline'} size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profil',
          tabBarBadge: profileBadge,
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? 'person' : 'person-outline'} size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  sell: {
    width: 44,
    height: 28,
    borderRadius: 10,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
