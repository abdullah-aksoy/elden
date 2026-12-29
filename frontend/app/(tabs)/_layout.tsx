import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTabBarStyleProps } from '../../src/lib/tabBarInsets';
import { useIsDesktop } from '../../src/lib/responsive';
import { useNavBadges } from '../../src/lib/useNavBadges';

export default function TabLayout() {
  const tabBarStyle = useTabBarStyleProps();
  const isDesktop = useIsDesktop();
  const { messagesBadge, profileBadge } = useNavBadges(!isDesktop);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: '#ff3b30',
        tabBarInactiveTintColor: '#999',
        // Masaüstünde menü üstte (DesktopHeader).
        tabBarStyle: isDesktop ? { display: 'none' } : tabBarStyle,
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
          tabBarIcon: ({ color, size }) => <Ionicons name="home" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="search"
        options={{
          title: 'Ara',
          tabBarIcon: ({ color, size }) => <Ionicons name="search" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="add-listing"
        options={{
          title: 'İlan Ekle',
          tabBarIcon: ({ color, size }) => <Ionicons name="add-circle" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="messages"
        options={{
          title: 'Mesajlar',
          tabBarBadge: messagesBadge,
          tabBarIcon: ({ color, size }) => <Ionicons name="chatbubbles" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profil',
          tabBarBadge: profileBadge,
          tabBarIcon: ({ color, size }) => <Ionicons name="person" size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}
