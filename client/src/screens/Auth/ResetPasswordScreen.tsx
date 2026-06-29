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

import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { PasswordInput } from '@/components';
import { useThemeColor } from '@/hooks/useThemeColor';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';

export function ResetPasswordScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ token?: string; email?: string }>();
  const { resetPassword } = useAuth();
  const { success: showSuccess, error: showError } = useToast();

  const [tokenValue, setTokenValue] = useState(String(params.token ?? ''));
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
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
  const accent = useThemeColor({}, 'accent');

  const handleSubmit = async () => {
    if (!tokenValue.trim()) {
      showError('Reset token is required');
      return;
    }

    if (newPassword.length < 8) {
      showError('New password must be at least 8 characters');
      return;
    }

    if (newPassword !== confirmPassword) {
      showError('Passwords do not match');
      return;
    }

    setLoading(true);
    try {
      await resetPassword(tokenValue.trim(), newPassword);
      showSuccess('Password reset successfully. You can now sign in.');
      router.replace('/(auth)/login');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to reset password';
      showError(message, 'Reset Failed');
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
        <LinearGradient
          colors={[accent, backgroundColor]}
          style={styles.header}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
        >
          <TouchableOpacity style={styles.backButton} onPress={() => router.back()} activeOpacity={0.7}>
            <Ionicons name="arrow-back" size={24} color={textColor} />
          </TouchableOpacity>
          <View style={styles.iconContainer}>
            <Ionicons name="lock-open-outline" size={32} color={brand} />
          </View>
          <Text style={[styles.title, { color: textColor }]}>Reset Password</Text>
          <Text style={[styles.subtitle, { color: textSecondary }]}>Enter your reset token and set a new password</Text>
          {params.email ? <Text style={[styles.email, { color: textSecondary }]}>{params.email}</Text> : null}
        </LinearGradient>

        <View style={styles.form}>
          <Text style={[styles.label, { color: textColor }]}>Reset Token</Text>
          <View style={[styles.inputContainer, { backgroundColor: inputBg, borderColor: border }]}>
            <Ionicons name="key-outline" size={20} color={icon} style={styles.inputIcon} />
            <TextInput
              value={tokenValue}
              onChangeText={setTokenValue}
              placeholder="Paste reset token"
              placeholderTextColor={icon}
              autoCapitalize="none"
              autoCorrect={false}
              style={[styles.input, { color: textColor }]}
            />
          </View>

          <Text style={[styles.label, { color: textColor, marginTop: 14 }]}>New Password</Text>
          <PasswordInput value={newPassword} onChangeText={setNewPassword} placeholder="Enter new password" />

          <Text style={[styles.label, { color: textColor, marginTop: 14 }]}>Confirm Password</Text>
          <PasswordInput value={confirmPassword} onChangeText={setConfirmPassword} placeholder="Confirm new password" />

          <TouchableOpacity
            style={[styles.button, { backgroundColor: brand }]}
            activeOpacity={0.85}
            onPress={handleSubmit}
          >
            <Text style={[styles.buttonText, { color: brandForeground }]}>
              {loading ? 'Resetting...' : 'Reset Password'}
            </Text>
          </TouchableOpacity>

          <Text style={[styles.help, { color: destructive }]}>Reset tokens expire after one hour.</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  header: {
    paddingTop: 60,
    paddingBottom: 36,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  backButton: {
    position: 'absolute',
    top: 60,
    left: 24,
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconContainer: {
    width: 78,
    height: 78,
    borderRadius: 22,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  title: {
    fontSize: 30,
    fontWeight: '700',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 15,
    textAlign: 'center',
  },
  email: {
    fontSize: 13,
    marginTop: 8,
  },
  form: {
    paddingHorizontal: 24,
    paddingTop: 24,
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
