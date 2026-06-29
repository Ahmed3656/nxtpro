import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '@/contexts/AuthContext';
import { useNotifications } from '@/contexts/NotificationsContext';
import { Colors } from '@/constants';
import { getAuthenticatedLandingHref, isAdminUser } from '@/lib/navigation';

import { BrandLogo } from '../BrandLogo';

interface HeaderProps {
  theme: 'light' | 'dark';
  title?: string;
  showBack?: boolean;
}

export function Header({ theme, title, showBack = false }: HeaderProps) {
  const colors = Colors[theme];
  const router = useRouter();
  const { user } = useAuth();
  const { unreadCount } = useNotifications();
  const isAdmin = isAdminUser(user);

  const handleNotificationPress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push('/notifications');
  };

  const handleDMPress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push('/chats');
  };

  const handleBack = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(getAuthenticatedLandingHref(user));
    }
  };

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.header, { backgroundColor: colors.background + 'F2', borderBottomColor: colors.border }]}
    >
      <View style={styles.container}>
        <View style={styles.leftSection}>
          {showBack ? (
            <TouchableOpacity onPress={handleBack} style={styles.backButton}>
              <Ionicons name="chevron-back" size={28} color={colors.text} />
            </TouchableOpacity>
          ) : (
            <>
              <BrandLogo size={34} style={styles.logo} />
              <Text style={[styles.title, { color: colors.text }]}>NxtPro</Text>
            </>
          )}
        </View>

        {showBack && title && (
          <Text style={[styles.centerTitle, { color: colors.text }]} numberOfLines={1}>
            {title}
          </Text>
        )}

        <View style={styles.rightSection}>
          {!showBack ? (
            <>
              {!isAdmin ? (
                <TouchableOpacity style={styles.iconButton} activeOpacity={0.7} onPress={handleDMPress}>
                  <Ionicons name="paper-plane" size={20} color={colors.icon} />
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity style={styles.iconButton} activeOpacity={0.7} onPress={handleNotificationPress}>
                <Ionicons name="notifications" size={20} color={colors.icon} />
                {unreadCount > 0 ? (
                  <View style={[styles.badge, { backgroundColor: colors.destructive }]}>
                    <Text style={[styles.badgeText, { color: colors.destructiveForeground }]}>
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </Text>
                  </View>
                ) : null}
              </TouchableOpacity>
            </>
          ) : (
            <View style={{ width: 72 }} />
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    width: '100%',
    borderBottomWidth: 1,
  },
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 56,
    paddingHorizontal: 16,
    maxWidth: 512,
    width: '100%',
    alignSelf: 'center',
  },
  leftSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  backButton: { padding: 4 },
  centerTitle: {
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    fontWeight: 'bold',
    fontSize: 18,
    pointerEvents: 'none',
  },
  logo: {
    borderRadius: 8,
  },
  title: {
    fontWeight: 'bold',
    fontSize: 18,
  },
  rightSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: 4,
    right: 2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontSize: 9,
    fontWeight: '800',
  },
});
