import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as Print from 'expo-print';
import { useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';

import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useToast } from '@/contexts/ToastContext';
import { useColorScheme } from '@/hooks/useColorScheme';
import { useThemeColor } from '@/hooks/useThemeColor';
import { api } from '@/lib';
import type { NotificationPreferences } from '@/lib/api/notifications';
import type { AccountExportData } from '@/types/auth';

const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  inAppNotifications: true,
  emailNotifications: true,
  chatRequests: true,
  chatMessages: true,
  chatAccepted: true,
  connections: true,
  postEngagement: true,
  eventUpdates: true,
  verificationUpdates: true,
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function createExportHtml(exportData: AccountExportData): string {
  const account = exportData.account;
  const json = JSON.stringify(exportData, null, 2);

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    body { font-family: Arial, sans-serif; padding: 24px; line-height: 1.5; color: #111827; }
    h1 { color: #10b981; border-bottom: 2px solid #10b981; padding-bottom: 8px; }
    h2 { color: #111827; margin-top: 24px; }
    .meta { color: #4b5563; margin: 4px 0; }
    pre { white-space: pre-wrap; word-break: break-word; background: #f3f4f6; padding: 16px; border-radius: 8px; }
  </style>
</head>
<body>
  <h1>NxtPro Account Export</h1>
  <p class="meta"><strong>Generated:</strong> ${escapeHtml(exportData.exportedAt)}</p>
  <p class="meta"><strong>Email:</strong> ${escapeHtml(String(account.email ?? ''))}</p>
  <p class="meta"><strong>Role:</strong> ${escapeHtml(String(account.role ?? ''))}</p>
  <h2>Export Data</h2>
  <pre>${escapeHtml(json)}</pre>
</body>
</html>`;
}

function downloadJsonOnWeb(filename: string, exportData: AccountExportData): boolean {
  const web = globalThis as unknown as {
    Blob?: typeof Blob;
    URL?: { createObjectURL: (blob: Blob) => string; revokeObjectURL: (url: string) => void };
    document?: {
      createElement: (tagName: 'a') => HTMLAnchorElement;
      body: { appendChild: (node: HTMLAnchorElement) => void; removeChild: (node: HTMLAnchorElement) => void };
    };
  };

  if (Platform.OS !== 'web' || !web.Blob || !web.URL || !web.document) {
    return false;
  }

  const blob = new web.Blob([JSON.stringify(exportData, null, 2)], {
    type: 'application/json',
  });
  const url = web.URL.createObjectURL(blob);
  const link = web.document.createElement('a');
  link.href = url;
  link.download = filename;
  web.document.body.appendChild(link);
  link.click();
  web.document.body.removeChild(link);
  web.URL.revokeObjectURL(url);
  return true;
}

function ToggleSwitch({
  value,
  onValueChange,
  trackFalse,
  trackTrue,
  thumbActive,
  disabled,
}: {
  value: boolean;
  onValueChange: (value: boolean) => void;
  trackFalse: string;
  trackTrue: string;
  thumbActive: string;
  disabled?: boolean;
}) {
  return (
    <Switch
      value={value}
      disabled={disabled}
      onValueChange={(newValue) => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        onValueChange(newValue);
      }}
      trackColor={{ false: trackFalse, true: trackTrue }}
      thumbColor={value ? thumbActive : '#f4f3f4'}
    />
  );
}

function SettingRow({
  label,
  description,
  rightElement,
  textColor,
  textSecondary,
  disabled,
}: {
  label: string;
  description?: string;
  rightElement: React.ReactNode;
  textColor: string;
  textSecondary: string;
  disabled?: boolean;
}) {
  return (
    <View style={[styles.settingRow, disabled && styles.disabledRow]}>
      <View style={styles.settingInfo}>
        <Text style={[styles.settingLabel, { color: textColor }]}>{label}</Text>
        {description ? <Text style={[styles.settingDescription, { color: textSecondary }]}>{description}</Text> : null}
      </View>
      {rightElement}
    </View>
  );
}

function SettingCard({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const card = useThemeColor({}, 'card');
  const border = useThemeColor({}, 'border');
  return <View style={[styles.card, { backgroundColor: card, borderColor: border }, style]}>{children}</View>;
}

function SettingSection({
  icon,
  title,
  children,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  children: React.ReactNode;
}) {
  const brand = useThemeColor({}, 'brand');
  const cardForeground = useThemeColor({}, 'cardForeground');
  return (
    <SettingCard>
      <View style={styles.sectionHeader}>
        <Ionicons name={icon} size={20} color={brand} />
        <Text style={[styles.sectionTitle, { color: cardForeground }]}>{title}</Text>
      </View>
      {children}
    </SettingCard>
  );
}

export function SettingsScreen() {
  const router = useRouter();
  const themeContext = useTheme();
  const { logout, token, isLoading: isAuthLoading } = useAuth();
  const { info: showInfo, success: showSuccess, error: showError } = useToast();
  const theme = useColorScheme() ?? 'light';

  const backgroundColor = useThemeColor({}, 'background');
  const textColor = useThemeColor({}, 'text');
  const textSecondary = useThemeColor({}, 'textSecondary');
  const border = useThemeColor({}, 'border');
  const brand = useThemeColor({}, 'brand');
  const brandForeground = useThemeColor({}, 'brandForeground');
  const muted = useThemeColor({}, 'muted');
  const destructive = useThemeColor({}, 'destructive');

  const [notificationPreferences, setNotificationPreferences] = useState<NotificationPreferences>(
    DEFAULT_NOTIFICATION_PREFERENCES,
  );
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [savingPreference, setSavingPreference] = useState<keyof NotificationPreferences | null>(null);
  const [exportLoading, setExportLoading] = useState(false);

  useEffect(() => {
    let mounted = true;

    (async () => {
      if (isAuthLoading) return;

      if (!token) {
        if (mounted) {
          setSettingsLoading(false);
        }
        return;
      }

      try {
        const savedPreferences = await api.notifications.preferences(token);
        if (mounted) {
          setNotificationPreferences(savedPreferences);
        }
      } catch (error) {
        if (mounted) {
          showError(error instanceof Error ? error.message : 'Notification preferences could not be loaded.');
        }
      } finally {
        if (mounted) {
          setSettingsLoading(false);
        }
      }
    })();

    return () => {
      mounted = false;
    };
  }, [isAuthLoading, showError, token]);

  const handleNotificationToggle = useCallback(
    async (key: keyof NotificationPreferences, value: boolean) => {
      if (!token || savingPreference) {
        showError('Sign in to update notification preferences.');
        return;
      }

      setSavingPreference(key);
      try {
        const savedPreferences = await api.notifications.updatePreferences(token, {
          [key]: value,
        });
        setNotificationPreferences(savedPreferences);
        showSuccess('Notification preference saved.');
      } catch (error) {
        showError(error instanceof Error ? error.message : 'Notification preference could not be saved.');
      } finally {
        setSavingPreference(null);
      }
    },
    [savingPreference, showError, showSuccess, token],
  );

  const handleThemeChange = useCallback(
    (newTheme: 'light' | 'dark') => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      themeContext?.setTheme(newTheme);
    },
    [themeContext],
  );

  const handleLogout = useCallback(() => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          try {
            await logout();
            showInfo('You have been signed out.', 'Signed Out');
          } catch {
            showError('Sign out failed. Please try again.');
          }
        },
      },
    ]);
  }, [logout, showError, showInfo]);

  const handleDownloadData = useCallback(async () => {
    if (!token) {
      showError('Please sign in to export your data.');
      return;
    }

    setExportLoading(true);
    try {
      const exportData = await api.auth.exportData(token);
      const filename = `nxtpro-account-export-${new Date().toISOString().slice(0, 10)}.json`;

      if (downloadJsonOnWeb(filename, exportData)) {
        showInfo('Your account export has started downloading.', 'Export Ready');
        return;
      }

      const { uri } = await Print.printToFileAsync({
        html: createExportHtml(exportData),
      });

      if (!(await Sharing.isAvailableAsync())) {
        showError('Sharing is not available on this device.');
        return;
      }

      await Sharing.shareAsync(uri, {
        dialogTitle: 'Export NxtPro Account Data',
        mimeType: 'application/pdf',
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to export data';
      showError(message);
    } finally {
      setExportLoading(false);
    }
  }, [showError, showInfo, token]);

  return (
    <View style={[styles.container, { backgroundColor }]}>
      <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
        <SettingSection icon="sunny-outline" title="Appearance">
          <View style={styles.themeSection}>
            <Text style={[styles.themeLabel, { color: textColor }]}>Theme</Text>
            <View style={styles.themeButtons}>
              <TouchableOpacity
                onPress={() => handleThemeChange('light')}
                style={[
                  styles.themeButton,
                  { borderColor: border },
                  theme === 'light' && { backgroundColor: brand, borderColor: brand },
                ]}
              >
                <Ionicons name="sunny-outline" size={16} color={theme === 'light' ? brandForeground : textColor} />
                <Text style={[styles.themeButtonText, { color: theme === 'light' ? brandForeground : textColor }]}>
                  Light
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => handleThemeChange('dark')}
                style={[
                  styles.themeButton,
                  { borderColor: border },
                  theme === 'dark' && { backgroundColor: brand, borderColor: brand },
                ]}
              >
                <Ionicons name="moon-outline" size={16} color={theme === 'dark' ? brandForeground : textColor} />
                <Text style={[styles.themeButtonText, { color: theme === 'dark' ? brandForeground : textColor }]}>
                  Dark
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </SettingSection>

        <SettingSection icon="notifications-outline" title="Notifications">
          <View style={styles.settingsList}>
            <SettingRow
              label="In-App Notifications"
              description={settingsLoading ? 'Loading saved preference...' : 'Controls notifications inside NxtPro'}
              textColor={textColor}
              textSecondary={textSecondary}
              rightElement={
                <ToggleSwitch
                  value={notificationPreferences.inAppNotifications}
                  onValueChange={(value) => handleNotificationToggle('inAppNotifications', value)}
                  trackFalse={muted}
                  trackTrue={brand}
                  thumbActive={brandForeground}
                  disabled={settingsLoading || savingPreference === 'inAppNotifications'}
                />
              }
            />
            <View style={[styles.divider, { backgroundColor: border }]} />
            <SettingRow
              label="Email Notifications"
              description={settingsLoading ? 'Loading saved preference...' : 'Controls important notification emails'}
              textColor={textColor}
              textSecondary={textSecondary}
              rightElement={
                <ToggleSwitch
                  value={notificationPreferences.emailNotifications}
                  onValueChange={(value) => handleNotificationToggle('emailNotifications', value)}
                  trackFalse={muted}
                  trackTrue={brand}
                  thumbActive={brandForeground}
                  disabled={settingsLoading || savingPreference === 'emailNotifications'}
                />
              }
            />
            <View style={[styles.divider, { backgroundColor: border }]} />
            <SettingRow
              label="Chat Requests"
              description="New incoming chat requests"
              textColor={textColor}
              textSecondary={textSecondary}
              rightElement={
                <ToggleSwitch
                  value={notificationPreferences.chatRequests}
                  onValueChange={(value) => handleNotificationToggle('chatRequests', value)}
                  trackFalse={muted}
                  trackTrue={brand}
                  thumbActive={brandForeground}
                  disabled={settingsLoading || savingPreference === 'chatRequests'}
                />
              }
            />
            <View style={[styles.divider, { backgroundColor: border }]} />
            <SettingRow
              label="Chat Messages"
              description="New message alerts inside NxtPro"
              textColor={textColor}
              textSecondary={textSecondary}
              rightElement={
                <ToggleSwitch
                  value={notificationPreferences.chatMessages}
                  onValueChange={(value) => handleNotificationToggle('chatMessages', value)}
                  trackFalse={muted}
                  trackTrue={brand}
                  thumbActive={brandForeground}
                  disabled={settingsLoading || savingPreference === 'chatMessages'}
                />
              }
            />
            <View style={[styles.divider, { backgroundColor: border }]} />
            <SettingRow
              label="Accepted Chat Requests"
              description="Alerts when a scout accepts a request"
              textColor={textColor}
              textSecondary={textSecondary}
              rightElement={
                <ToggleSwitch
                  value={notificationPreferences.chatAccepted}
                  onValueChange={(value) => handleNotificationToggle('chatAccepted', value)}
                  trackFalse={muted}
                  trackTrue={brand}
                  thumbActive={brandForeground}
                  disabled={settingsLoading || savingPreference === 'chatAccepted'}
                />
              }
            />
            <View style={[styles.divider, { backgroundColor: border }]} />
            <SettingRow
              label="Connections"
              description="Connection requests and responses"
              textColor={textColor}
              textSecondary={textSecondary}
              rightElement={
                <ToggleSwitch
                  value={notificationPreferences.connections}
                  onValueChange={(value) => handleNotificationToggle('connections', value)}
                  trackFalse={muted}
                  trackTrue={brand}
                  thumbActive={brandForeground}
                  disabled={settingsLoading || savingPreference === 'connections'}
                />
              }
            />
            <View style={[styles.divider, { backgroundColor: border }]} />
            <SettingRow
              label="Post Engagement"
              description="Likes and comments on your posts"
              textColor={textColor}
              textSecondary={textSecondary}
              rightElement={
                <ToggleSwitch
                  value={notificationPreferences.postEngagement}
                  onValueChange={(value) => handleNotificationToggle('postEngagement', value)}
                  trackFalse={muted}
                  trackTrue={brand}
                  thumbActive={brandForeground}
                  disabled={settingsLoading || savingPreference === 'postEngagement'}
                />
              }
            />
            <View style={[styles.divider, { backgroundColor: border }]} />
            <SettingRow
              label="Event Updates"
              description="Event and registration updates"
              textColor={textColor}
              textSecondary={textSecondary}
              rightElement={
                <ToggleSwitch
                  value={notificationPreferences.eventUpdates}
                  onValueChange={(value) => handleNotificationToggle('eventUpdates', value)}
                  trackFalse={muted}
                  trackTrue={brand}
                  thumbActive={brandForeground}
                  disabled={settingsLoading || savingPreference === 'eventUpdates'}
                />
              }
            />
            <View style={[styles.divider, { backgroundColor: border }]} />
            <SettingRow
              label="Verification Updates"
              description="Verification and account status changes"
              textColor={textColor}
              textSecondary={textSecondary}
              rightElement={
                <ToggleSwitch
                  value={notificationPreferences.verificationUpdates}
                  onValueChange={(value) => handleNotificationToggle('verificationUpdates', value)}
                  trackFalse={muted}
                  trackTrue={brand}
                  thumbActive={brandForeground}
                  disabled={settingsLoading || savingPreference === 'verificationUpdates'}
                />
              }
            />
          </View>
        </SettingSection>

        <SettingSection icon="people-outline" title="Account">
          <View style={styles.accountButtons}>
            <TouchableOpacity
              style={[styles.accountButton, { borderColor: border }]}
              onPress={() => router.push('/change-password' as never)}
            >
              <Text style={[styles.accountButtonText, { color: textColor }]}>Change Password</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.accountButton, { borderColor: border }]}
              onPress={() => router.push('/two-factor-auth' as never)}
            >
              <Text style={[styles.accountButtonText, { color: textColor }]}>Two-Factor Authentication</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.accountButton, { borderColor: border }, exportLoading && styles.disabledAction]}
              onPress={handleDownloadData}
              disabled={exportLoading}
            >
              <Text style={[styles.accountButtonText, { color: textColor }]}>
                {exportLoading ? 'Preparing Export...' : 'Download Your Data'}
              </Text>
              <Text style={[styles.actionDescription, { color: textSecondary }]}>
                Export your account, profile, and activity data.
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.accountButton, styles.logoutButton, { borderColor: destructive + '66' }]}
              onPress={handleLogout}
            >
              <Ionicons name="log-out-outline" size={18} color={destructive} style={styles.logoutIcon} />
              <Text style={[styles.accountButtonText, { color: destructive }]}>Sign Out</Text>
            </TouchableOpacity>
          </View>
        </SettingSection>

        <SettingCard style={[styles.dangerCard, { backgroundColor: destructive + '0D', borderColor: destructive + '4D' }]}>
          <View style={styles.sectionHeader}>
            <Ionicons name="trash-outline" size={20} color={destructive} />
            <Text style={[styles.sectionTitle, { color: destructive }]}>Danger Zone</Text>
          </View>
          <View style={[styles.accountButton, styles.disabledAction, { borderColor: destructive + '4D' }]}>
            <Text style={[styles.accountButtonText, { color: destructive }]}>Delete Profile Unavailable</Text>
            <Text style={[styles.actionDescription, { color: textSecondary }]}>
              Account deletion is disabled until a confirmed deletion flow and backend contract are available.
            </Text>
          </View>
        </SettingCard>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 16,
  },
  card: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    marginBottom: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
  },
  themeSection: {
    gap: 12,
  },
  themeLabel: {
    fontSize: 14,
    fontWeight: '500',
  },
  themeButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  themeButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
  },
  themeButtonText: {
    fontSize: 14,
    fontWeight: '500',
  },
  settingsList: {
    gap: 0,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  disabledRow: {
    opacity: 0.72,
  },
  settingInfo: {
    flex: 1,
    marginRight: 16,
  },
  settingLabel: {
    fontSize: 16,
    fontWeight: '500',
    marginBottom: 4,
  },
  settingDescription: {
    fontSize: 14,
  },
  divider: {
    height: 1,
    marginVertical: 4,
  },
  accountButtons: {
    gap: 12,
  },
  accountButton: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
  },
  disabledAction: {
    opacity: 0.78,
  },
  actionDescription: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 6,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  logoutIcon: {
    marginRight: 8,
  },
  accountButtonText: {
    fontSize: 16,
    fontWeight: '500',
  },
  dangerCard: {
    marginBottom: 16,
  },
});
