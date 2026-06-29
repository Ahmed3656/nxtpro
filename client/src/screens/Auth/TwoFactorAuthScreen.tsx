import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';

import { AccountHeader } from '@/components';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useThemeColor } from '@/hooks/useThemeColor';

export function TwoFactorAuthScreen() {
  const { getTwoFactorStatus, startTwoFactorSetup, confirmTwoFactorSetup, setTwoFactorEnabled } = useAuth();
  const { success: showSuccess, error: showError, info: showInfo } = useToast();

  const [twoFactorEnabledState, setTwoFactorEnabledState] = useState(false);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [setupSecret, setSetupSecret] = useState<string | null>(null);
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);

  const backgroundColor = useThemeColor({}, 'background');
  const textSecondary = useThemeColor({}, 'textSecondary');
  const brand = useThemeColor({}, 'brand');
  const card = useThemeColor({}, 'card');
  const cardForeground = useThemeColor({}, 'cardForeground');
  const border = useThemeColor({}, 'border');
  const inputBg = useThemeColor({}, 'input');
  const icon = useThemeColor({}, 'icon');
  const destructive = useThemeColor({}, 'destructive');

  const clearSetup = useCallback(() => {
    setSetupSecret(null);
    setQrCodeDataUrl(null);
    setCode('');
  }, []);

  const normalizeCode = useCallback((value: string) => value.replace(/[\s-]/g, ''), []);

  const loadTwoFactorStatus = useCallback(async () => {
    setStatusLoading(true);
    setStatusError(null);
    try {
      const enabled = await getTwoFactorStatus();
      setTwoFactorEnabledState(enabled);
      if (enabled) {
        clearSetup();
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to load 2FA status';
      setStatusError(message);
    } finally {
      setStatusLoading(false);
    }
  }, [clearSetup, getTwoFactorStatus]);

  useEffect(() => {
    void loadTwoFactorStatus();
  }, [loadTwoFactorStatus]);

  const handleStartSetup = async () => {
    setLoading(true);
    try {
      clearSetup();
      const setup = await startTwoFactorSetup();
      setSetupSecret(setup.secret);
      setQrCodeDataUrl(setup.qrCodeDataUrl);
      setTwoFactorEnabledState(false);
      showInfo('Scan the QR code and enter the verification code to enable 2FA.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to start setup';
      showError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmSetup = async () => {
    const normalizedCode = normalizeCode(code);

    if (!normalizedCode) {
      showError('Please enter a verification code');
      return;
    }

    setLoading(true);
    try {
      await confirmTwoFactorSetup(normalizedCode);
      const enabled = await getTwoFactorStatus();
      setTwoFactorEnabledState(enabled);
      clearSetup();
      showSuccess('Two-factor authentication is now enabled.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Verification failed';
      showError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleDisable = async () => {
    setLoading(true);
    try {
      await setTwoFactorEnabled(false);
      const enabled = await getTwoFactorStatus();
      setTwoFactorEnabledState(enabled);
      clearSetup();
      showSuccess('Two-factor authentication has been disabled.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to disable 2FA';
      showError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleDisableRequest = () => {
    Alert.alert(
      'Disable Two-Factor Authentication',
      'Your next sign-in will no longer require an authenticator code.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Disable', style: 'destructive', onPress: () => void handleDisable() },
      ],
    );
  };

  const handleCopySetupKey = async () => {
    if (!setupSecret) {
      showError('Setup key is not available yet. Start setup first.');
      return;
    }

    try {
      const clipboard = (
        globalThis as unknown as {
          navigator?: { clipboard?: { writeText: (value: string) => Promise<void> } };
        }
      ).navigator?.clipboard;

      if (Platform.OS === 'web' && clipboard) {
        await clipboard.writeText(setupSecret);
        showSuccess('Setup key copied.');
        return;
      }

      await Share.share({ message: setupSecret, title: 'NxtPro 2FA setup key' });
    } catch {
      showError('Could not share the setup key. You can still select and copy it manually.');
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={[styles.container, { backgroundColor }]}
    >
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <AccountHeader
          icon="shield-checkmark"
          title="Two-Factor Authentication"
          subtitle="Add an extra layer of security to your account"
        />

        <View style={styles.content}>
          <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
            <View style={styles.settingRow}>
              <View style={styles.settingInfo}>
                <Text style={[styles.settingLabel, { color: cardForeground }]}>Two-Factor Authentication</Text>
                <Text style={[styles.settingDescription, { color: textSecondary }]}>
                  {statusLoading
                    ? 'Checking your account security status...'
                    : statusError
                      ? 'Unable to load your current 2FA status.'
                      : twoFactorEnabledState
                    ? 'Your account is currently protected with 2FA.'
                    : 'Protect your account with an authenticator app.'}
                </Text>
              </View>
              {statusError ? (
                <TouchableOpacity
                  style={[styles.inlineButton, { borderColor: brand }]}
                  onPress={loadTwoFactorStatus}
                  disabled={loading || statusLoading}
                >
                  <Text style={[styles.inlineButtonText, { color: brand }]}>Retry</Text>
                </TouchableOpacity>
              ) : twoFactorEnabledState ? (
                <TouchableOpacity
                  style={[styles.inlineButton, { borderColor: destructive }]}
                  onPress={handleDisableRequest}
                  disabled={loading || statusLoading}
                >
                  <Text style={[styles.inlineButtonText, { color: destructive }]}>Disable</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={[styles.inlineButton, { borderColor: brand }]}
                  onPress={handleStartSetup}
                  disabled={loading || statusLoading}
                >
                  <Text style={[styles.inlineButtonText, { color: brand }]}>
                    {statusLoading ? 'Loading...' : 'Start Setup'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
            {statusError ? <Text style={[styles.statusError, { color: destructive }]}>{statusError}</Text> : null}
          </View>

          {!twoFactorEnabledState && qrCodeDataUrl && (
            <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
              <Text style={[styles.sectionTitle, { color: cardForeground }]}>Setup Instructions</Text>
              <Image source={{ uri: qrCodeDataUrl }} contentFit="contain" style={styles.qrImage} />
              <Text style={[styles.secretLabel, { color: textSecondary }]}>Secret</Text>
              <Text selectable style={[styles.secretValue, { color: cardForeground }]}>
                {setupSecret}
              </Text>
              <Text style={[styles.instructionText, { color: textSecondary }]}>
                1. Download an authenticator app like Google Authenticator or Authy{'\n'}
                2. Scan this QR code (or copy the secret manually){'\n'}
                3. Enter the verification code to complete setup
              </Text>
              <TouchableOpacity
                style={[styles.copyKeyButton, { borderColor: brand }]}
                activeOpacity={0.7}
                onPress={handleCopySetupKey}
              >
                <Ionicons name="copy-outline" size={16} color={brand} />
                <Text style={[styles.copyKeyButtonText, { color: brand }]}>Copy Setup Key</Text>
              </TouchableOpacity>
              <View style={[styles.codeInputContainer, { backgroundColor: inputBg, borderColor: border }]}>
                <Ionicons name="key-outline" size={20} color={icon} style={styles.codeIcon} />
                <TextInput
                  value={code}
                  onChangeText={(value) => setCode(normalizeCode(value))}
                  placeholder="Enter code"
                  placeholderTextColor={icon}
                  keyboardType="number-pad"
                  maxLength={8}
                  style={[styles.codeInput, { color: cardForeground }]}
                />
              </View>
              <TouchableOpacity
                style={[styles.setupButton, { borderColor: border }]}
                activeOpacity={0.7}
                onPress={handleConfirmSetup}
                disabled={loading || statusLoading}
              >
                <Text style={[styles.setupButtonText, { color: brand }]}>{loading ? 'Verifying...' : 'Confirm Setup'}</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 32,
  },
  card: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    marginBottom: 16,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  settingInfo: {
    flex: 1,
    marginRight: 16,
  },
  settingLabel: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  settingDescription: {
    fontSize: 14,
  },
  statusError: {
    fontSize: 12,
    marginTop: 12,
  },
  inlineButton: {
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  inlineButtonText: {
    fontSize: 13,
    fontWeight: '600',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 12,
  },
  qrImage: {
    width: '100%',
    height: 220,
    borderRadius: 10,
    marginBottom: 12,
  },
  secretLabel: {
    fontSize: 12,
    marginBottom: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  secretValue: {
    fontSize: 12,
    marginBottom: 12,
  },
  instructionText: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 12,
  },
  copyKeyButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    marginBottom: 12,
  },
  copyKeyButtonText: {
    fontSize: 14,
    fontWeight: '600',
  },
  codeInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 48,
    marginBottom: 12,
  },
  codeIcon: {
    marginRight: 10,
  },
  codeInput: {
    flex: 1,
    fontSize: 15,
  },
  setupButton: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
  },
  setupButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
