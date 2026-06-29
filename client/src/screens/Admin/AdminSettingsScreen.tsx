import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useToast } from '@/contexts/ToastContext';
import { useColorScheme } from '@/hooks/useColorScheme';
import { useThemeColor } from '@/hooks/useThemeColor';
import { api } from '@/lib';
import {
  ActionButton,
  AdminInput,
  AdminPage,
  BodyText,
  Section,
  ThemedValueText,
} from './components';
import { useAdminToken } from './hooks/useAdminToken';

export function AdminSettingsScreen() {
  const token = useAdminToken();
  const { user, logout, changePassword, refreshMe } = useAuth();
  const toast = useToast();
  const themeContext = useTheme();
  const theme = useColorScheme() ?? 'light';
  const brand = useThemeColor({}, 'brand');
  const brandForeground = useThemeColor({}, 'brandForeground');
  const border = useThemeColor({}, 'border');
  const textColor = useThemeColor({}, 'text');
  const [email, setEmail] = useState(user?.email ?? '');
  const [username, setUsername] = useState(user?.username ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSavingAccount, setIsSavingAccount] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  useEffect(() => {
    setEmail(user?.email ?? '');
    setUsername(user?.username ?? '');
  }, [user?.email, user?.username]);

  const handleThemeChange = useCallback(
    (newTheme: 'light' | 'dark') => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
      try {
        themeContext?.setTheme(newTheme);
      } catch (errorValue) {
        toast.error(errorValue instanceof Error ? errorValue.message : 'Failed to change theme');
      }
    },
    [themeContext, toast],
  );

  const saveIdentity = useCallback(async () => {
    if (!user?.id) return;
    setIsSavingAccount(true);

    try {
      await api.admin.updateAdmin(token, user.id, {
        email: email.trim(),
        username: username.trim(),
      });
      await refreshMe();
      toast.success('Account details updated.');
    } catch (errorValue) {
      toast.error(errorValue instanceof Error ? errorValue.message : 'Failed to update account details');
    } finally {
      setIsSavingAccount(false);
    }
  }, [email, refreshMe, toast, token, user?.id, username]);

  const savePassword = useCallback(async () => {
    setIsSavingPassword(true);

    try {
      if (newPassword !== confirmPassword) {
        throw new Error('New passwords do not match');
      }

      await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password updated.');
    } catch (errorValue) {
      toast.error(errorValue instanceof Error ? errorValue.message : 'Failed to update password');
    } finally {
      setIsSavingPassword(false);
    }
  }, [changePassword, confirmPassword, currentPassword, newPassword, toast]);

  return (
    <AdminPage title="Admin Settings" refreshing={false} onRefresh={() => undefined}>
      <Section title="Profile">
        <ThemedValueText style={styles.itemTitle}>{user?.name ?? user?.email}</ThemedValueText>
        <BodyText>{user?.email}</BodyText>
        <BodyText>Username: {user?.username ?? 'Not set'}</BodyText>
        <BodyText>Role: {user?.role}</BodyText>
      </Section>
      <Section title="Account">
        <AdminInput value={email} onChangeText={setEmail} placeholder="Email" />
        <AdminInput value={username} onChangeText={setUsername} placeholder="Username" />
        <ActionButton
          label={isSavingAccount ? 'Saving...' : 'Save account'}
          disabled={isSavingAccount || !email.trim() || !username.trim()}
          onPress={saveIdentity}
        />
      </Section>
      <Section title="Change password">
        <AdminInput value={currentPassword} onChangeText={setCurrentPassword} placeholder="Current password" secureTextEntry />
        <AdminInput value={newPassword} onChangeText={setNewPassword} placeholder="New password" secureTextEntry />
        <AdminInput
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          placeholder="Confirm new password"
          secureTextEntry
        />
        <ActionButton
          label={isSavingPassword ? 'Saving...' : 'Change password'}
          disabled={isSavingPassword || !currentPassword || newPassword.length < 8 || !confirmPassword}
          onPress={savePassword}
        />
      </Section>
      <Section title="Appearance">
        <View style={styles.themeButtons}>
          {(['light', 'dark'] as const).map(option => {
            const active = theme === option;
            return (
              <TouchableOpacity
                key={option}
                activeOpacity={0.75}
                onPress={() => handleThemeChange(option)}
                style={[
                  styles.themeButton,
                  { borderColor: active ? brand : border },
                  active && { backgroundColor: brand },
                ]}
              >
                <Ionicons
                  name={option === 'light' ? 'sunny-outline' : 'moon-outline'}
                  size={16}
                  color={active ? brandForeground : textColor}
                />
                <Text style={[styles.themeButtonText, { color: active ? brandForeground : textColor }]}>
                  {option === 'light' ? 'Light' : 'Dark'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </Section>
      <ActionButton label="Sign out" tone="danger" onPress={logout} />
    </AdminPage>
  );
}

const styles = StyleSheet.create({
  itemTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  themeButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  themeButton: {
    flex: 1,
    minHeight: 44,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  themeButtonText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
