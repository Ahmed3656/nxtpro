import { useEffect } from 'react';
import { View } from 'react-native';

import { Tabs, usePathname } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { HapticTab, Header } from '@/components';
import { useColorScheme } from '@/hooks/useColorScheme';
import { useThemeColor } from '@/hooks/useThemeColor';
import { useAuth } from '@/contexts/AuthContext';
import { rememberLastNonReelsTab } from '@/lib/navigation';

export default function TabsLayout() {
  const { user } = useAuth();
  const pathname = usePathname();
  const colorScheme = useColorScheme();
  const theme = colorScheme ?? 'light';
  const role = String(user?.role ?? 'player').toLowerCase();
  const isGuest = !user;
  const isAdmin = role === 'admin';
  const isScout = role === 'scout';
  const isPlayer = role === 'player';

  const activeColor = useThemeColor({}, 'tabIconSelected');
  const inactiveColor = useThemeColor({}, 'tabIconDefault');
  const tabBarBackground = useThemeColor({}, 'tabBar');
  const tabBarBorder = useThemeColor({}, 'tabBarBorder');
  const normalizedPath = pathname.replace(/\/\([^/]+\)/g, '');
  const isImmersiveReels = normalizedPath === '/fyp';

  useEffect(() => {
    if (!isImmersiveReels) {
      rememberLastNonReelsTab(normalizedPath);
    }
  }, [isImmersiveReels, normalizedPath]);

  return (
    <View style={{ flex: 1 }}>
      {!isImmersiveReels ? <Header theme={theme} /> : null}
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: activeColor,
          tabBarInactiveTintColor: inactiveColor,
          tabBarStyle: {
            backgroundColor: tabBarBackground,
            borderTopColor: tabBarBorder,
            display: isImmersiveReels ? 'none' : 'flex',
          },
        }}
      >
        <Tabs.Screen
          name="home/index"
          options={{
            title: 'Home',
            tabBarIcon: ({ color, size }) => <Ionicons name="home" size={size} color={color} />,
            ...(isAdmin ? { href: null } : { tabBarButton: (props) => <HapticTab {...props} /> }),
          }}
        />
        <Tabs.Screen
          name="players/index"
          options={{
            title: 'Players',
            tabBarIcon: ({ color, size }) => <Ionicons name="people" size={size} color={color} />,
            ...(isGuest || (isScout && !isAdmin) ? { tabBarButton: (props) => <HapticTab {...props} /> } : { href: null }),
          }}
        />
        <Tabs.Screen
          name="scouts/index"
          options={{
            title: 'Scouts',
            tabBarIcon: ({ color, size }) => <Ionicons name="people" size={size} color={color} />,
            ...(isGuest || (isPlayer && !isAdmin) ? { tabBarButton: (props) => <HapticTab {...props} /> } : { href: null }),
          }}
        />
        <Tabs.Screen
          name="fyp/index"
          options={{
            title: 'FYP',
            tabBarIcon: ({ color, size }) => <Ionicons name="play-circle" size={size} color={color} />,
            ...(isAdmin || isGuest ? { href: null } : { tabBarButton: (props) => <HapticTab {...props} /> }),
          }}
        />
        <Tabs.Screen
          name="events/index"
          options={{
            title: 'events',
            tabBarIcon: ({ color, size }) => <Ionicons name="calendar" size={size} color={color} />,
            ...(isAdmin ? { href: null } : { tabBarButton: (props) => <HapticTab {...props} /> }),
          }}
        />
        <Tabs.Screen
          name="profile/index"
          options={{
            title: 'Profile',
            tabBarIcon: ({ color, size }) => <Ionicons name="person-circle" size={size} color={color} />,
            ...(isAdmin ? { href: null } : { tabBarButton: (props) => <HapticTab {...props} /> }),
          }}
        />
        <Tabs.Screen
          name="admin-dashboard/index"
          options={{
            title: 'Dashboard',
            tabBarIcon: ({ color, size }) => <Ionicons name="speedometer" size={size} color={color} />,
            ...(isAdmin ? { tabBarButton: (props) => <HapticTab {...props} /> } : { href: null }),
          }}
        />
        <Tabs.Screen
          name="admin-reports/index"
          options={{
            title: 'Reports',
            tabBarIcon: ({ color, size }) => <Ionicons name="flag" size={size} color={color} />,
            ...(isAdmin ? { tabBarButton: (props) => <HapticTab {...props} /> } : { href: null }),
          }}
        />
        <Tabs.Screen
          name="admin-verification/index"
          options={{
            title: 'Verify',
            tabBarIcon: ({ color, size }) => <Ionicons name="shield-checkmark" size={size} color={color} />,
            ...(isAdmin ? { tabBarButton: (props) => <HapticTab {...props} /> } : { href: null }),
          }}
        />
        <Tabs.Screen
          name="admin-users/index"
          options={{
            title: 'Admins',
            tabBarIcon: ({ color, size }) => <Ionicons name="key" size={size} color={color} />,
            ...(isAdmin ? { tabBarButton: (props) => <HapticTab {...props} /> } : { href: null }),
          }}
        />
        <Tabs.Screen
          name="admin-audit/index"
          options={{
            title: 'Audit',
            tabBarIcon: ({ color, size }) => <Ionicons name="receipt" size={size} color={color} />,
            ...(isAdmin ? { tabBarButton: (props) => <HapticTab {...props} /> } : { href: null }),
          }}
        />
        <Tabs.Screen
          name="admin-settings/index"
          options={{
            title: 'Settings',
            tabBarIcon: ({ color, size }) => <Ionicons name="settings" size={size} color={color} />,
            ...(isAdmin ? { tabBarButton: (props) => <HapticTab {...props} /> } : { href: null }),
          }}
        />
      </Tabs>
    </View>
  );
}
