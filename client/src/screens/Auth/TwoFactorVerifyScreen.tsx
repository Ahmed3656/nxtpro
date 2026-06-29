import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { AccountHeader } from '@/components';
import { useThemeColor } from '@/hooks/useThemeColor';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { getAuthenticatedLandingHref } from '@/lib/navigation';

export function TwoFactorVerifyScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ twoFactorToken?: string; email?: string }>();
  const { verifyTwoFactor } = useAuth();
  const { success: showSuccess, error: showError } = useToast();

  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);

  const backgroundColor = useThemeColor({}, 'background');
  const textColor = useThemeColor({}, 'text');
  const textSecondary = useThemeColor({}, 'textSecondary');
  const inputBg = useThemeColor({}, 'input');
  const border = useThemeColor({}, 'border');
  const icon = useThemeColor({}, 'icon');
  const brand = useThemeColor({}, 'brand');
  const brandForeground = useThemeColor({}, 'brandForeground');
  const destructive = useThemeColor({}, 'destructive');

  const handleVerify = async () => {
    const twoFactorToken = String(params.twoFactorToken ?? '');
    const normalizedCode = code.replace(/[\s-]/g, '');

    if (!twoFactorToken) {
      showError('Two-factor session is missing. Please sign in again.');
      router.replace('/(auth)/login');
      return;
    }

    if (!normalizedCode) {
      showError('Please enter the verification code.');
      return;
    }

    setLoading(true);
    try {
      const user = await verifyTwoFactor(twoFactorToken, normalizedCode);
      showSuccess('Two-factor verification complete.');
      router.replace(getAuthenticatedLandingHref(user));
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Verification failed';
      showError(message, 'Invalid Code');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={[styles.container, { backgroundColor }]}
    >
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <AccountHeader
          icon="shield-checkmark-outline"
          title="Two-Factor Verification"
          subtitle="Enter the code from your authenticator app"
          onBackPress={() => router.replace('/(auth)/login')}
          footer={params.email ? <Text style={[styles.email, { color: textSecondary }]}>{params.email}</Text> : null}
        />

        <View style={styles.form}>
          <Text style={[styles.label, { color: textColor }]}>Verification Code</Text>
          <View style={[styles.inputContainer, { backgroundColor: inputBg, borderColor: border }]}>
            <Ionicons name="key-outline" size={20} color={icon} style={styles.inputIcon} />
            <TextInput
              value={code}
              onChangeText={(value) => setCode(value.replace(/[\s-]/g, ''))}
              placeholder="123456"
              placeholderTextColor={icon}
              keyboardType="number-pad"
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={8}
              style={[styles.input, { color: textColor }]}
            />
          </View>

          <TouchableOpacity
            style={[styles.button, { backgroundColor: brand }]}
            activeOpacity={0.85}
            onPress={handleVerify}
          >
            <Text style={[styles.buttonText, { color: brandForeground }]}>
              {loading ? 'Verifying...' : 'Verify & Continue'}
            </Text>
          </TouchableOpacity>

          <Text style={[styles.help, { color: destructive }]}>
            If this keeps failing, verify your device time is correct.
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  email: {
    fontSize: 13,
  },
  form: {
    paddingHorizontal: 24,
    paddingTop: 28,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    height: 52,
    paddingHorizontal: 16,
  },
  inputIcon: {
    marginRight: 12,
  },
  input: {
    flex: 1,
    fontSize: 16,
  },
  button: {
    marginTop: 24,
    height: 52,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  help: {
    marginTop: 16,
    fontSize: 12,
    textAlign: 'center',
  },
});
