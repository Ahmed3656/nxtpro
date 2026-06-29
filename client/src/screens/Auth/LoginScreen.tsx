import React, { useEffect, useState } from 'react';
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

import * as Facebook from 'expo-auth-session/providers/facebook';
import * as Google from 'expo-auth-session/providers/google';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Ionicons } from '@expo/vector-icons';

import { BrandLogo, PasswordInput } from '@/components';
import { useThemeColor } from '@/hooks/useThemeColor';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { getAuthenticatedLandingHref } from '@/lib/navigation';
import { validateLoginForm } from '@/utils';

WebBrowser.maybeCompleteAuthSession();

type GoogleSignInButtonProps = {
  border: string;
  textColor: string;
  showError: (message: string, title?: string) => void;
  showSuccess: (message: string, title?: string) => void;
  oauthLogin: (body: {
    provider: string;
    providerUserId?: string;
    idToken?: string;
    accessToken?: string;
    email?: string;
    name?: string;
  }) => Promise<{ role?: string | null }>;
  onSuccessNavigate: (user?: { role?: string | null }) => void;
  googleExpoClientId?: string;
  googleIosClientId?: string;
  googleAndroidClientId?: string;
  googleWebClientId?: string;
};

type FacebookSignInButtonProps = {
  border: string;
  textColor: string;
  showError: (message: string, title?: string) => void;
  showSuccess: (message: string, title?: string) => void;
  oauthLogin: (body: {
    provider: string;
    providerUserId?: string;
    idToken?: string;
    accessToken?: string;
    email?: string;
    name?: string;
  }) => Promise<{ role?: string | null }>;
  onSuccessNavigate: (user?: { role?: string | null }) => void;
  facebookClientId: string;
};

function GoogleSignInButton({
  border,
  textColor,
  showError,
  showSuccess,
  oauthLogin,
  onSuccessNavigate,
  googleExpoClientId,
  googleIosClientId,
  googleAndroidClientId,
  googleWebClientId,
}: GoogleSignInButtonProps) {
  const [oauthLoading, setOauthLoading] = useState(false);

  const [googleRequest, googleResponse, googlePromptAsync] = Google.useAuthRequest({
    clientId: googleExpoClientId,
    iosClientId: googleIosClientId,
    androidClientId: googleAndroidClientId,
    webClientId: googleWebClientId,
    scopes: ['openid', 'profile', 'email'],
  });

  useEffect(() => {
    if (!googleResponse) {
      return;
    }

    if (googleResponse.type === 'success') {
      (async () => {
        try {
          const params = (googleResponse.params ?? {}) as Record<string, string | undefined>;
          const idToken = params.id_token ?? googleResponse.authentication?.idToken;

          if (!idToken) {
            throw new Error('Google did not return an ID token.');
          }

          const user = await oauthLogin({
            provider: 'google',
            idToken,
          });

          showSuccess('Signed in with Google successfully.');
          onSuccessNavigate(user);
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Google sign-in failed';
          showError(message, 'OAuth Failed');
        } finally {
          setOauthLoading(false);
        }
      })();
      return;
    }

    if (googleResponse.type === 'cancel' || googleResponse.type === 'dismiss') {
      setOauthLoading(false);
      return;
    }

    if (googleResponse.type === 'error') {
      const message = googleResponse.error?.message ?? 'Google sign-in failed';
      showError(message, 'OAuth Failed');
      setOauthLoading(false);
    }
  }, [googleResponse, oauthLogin, onSuccessNavigate, showError, showSuccess]);

  const handleGoogleOAuth = async () => {
    if (!googleRequest) {
      showError('Google sign-in is still initializing. Please try again.', 'OAuth Preparing');
      return;
    }

    setOauthLoading(true);
    try {
      const result = await googlePromptAsync();
      if (result.type !== 'success') {
        setOauthLoading(false);
      }
    } catch {
      setOauthLoading(false);
      showError('Could not start Google sign-in.', 'OAuth Failed');
    }
  };

  return (
    <TouchableOpacity
      style={[styles.socialButton, { borderColor: border }]}
      activeOpacity={0.8}
      onPress={handleGoogleOAuth}
      disabled={oauthLoading}
    >
      <Ionicons name="logo-google" size={20} color={textColor} />
      <Text style={[styles.socialButtonText, { color: textColor }]}>
        {oauthLoading ? 'Connecting to Google...' : 'Continue with Google'}
      </Text>
    </TouchableOpacity>
  );
}

function FacebookSignInButton({
  border,
  textColor,
  showError,
  showSuccess,
  oauthLogin,
  onSuccessNavigate,
  facebookClientId,
}: FacebookSignInButtonProps) {
  const [oauthLoading, setOauthLoading] = useState(false);

  const [facebookRequest, facebookResponse, facebookPromptAsync] = Facebook.useAuthRequest({
    clientId: facebookClientId,
    scopes: ['public_profile', 'email'],
  });

  useEffect(() => {
    if (!facebookResponse) {
      return;
    }

    if (facebookResponse.type === 'success') {
      (async () => {
        try {
          const params = (facebookResponse.params ?? {}) as Record<string, string | undefined>;
          const accessToken = params.access_token ?? facebookResponse.authentication?.accessToken;

          if (!accessToken) {
            throw new Error('Facebook did not return an access token.');
          }

          const user = await oauthLogin({
            provider: 'facebook',
            accessToken,
          });

          showSuccess('Signed in with Facebook successfully.');
          onSuccessNavigate(user);
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Facebook sign-in failed';
          showError(message, 'OAuth Failed');
        } finally {
          setOauthLoading(false);
        }
      })();
      return;
    }

    if (facebookResponse.type === 'cancel' || facebookResponse.type === 'dismiss') {
      setOauthLoading(false);
      return;
    }

    if (facebookResponse.type === 'error') {
      const message = facebookResponse.error?.message ?? 'Facebook sign-in failed';
      showError(message, 'OAuth Failed');
      setOauthLoading(false);
    }
  }, [facebookResponse, oauthLogin, onSuccessNavigate, showError, showSuccess]);

  const handleFacebookOAuth = async () => {
    if (!facebookRequest) {
      showError('Facebook sign-in is still initializing. Please try again.', 'OAuth Preparing');
      return;
    }

    setOauthLoading(true);
    try {
      const result = await facebookPromptAsync();
      if (result.type !== 'success') {
        setOauthLoading(false);
      }
    } catch {
      setOauthLoading(false);
      showError('Could not start Facebook sign-in.', 'OAuth Failed');
    }
  };

  return (
    <TouchableOpacity
      style={[styles.socialButton, { borderColor: border }]}
      activeOpacity={0.8}
      onPress={handleFacebookOAuth}
      disabled={oauthLoading}
    >
      <Ionicons name="logo-facebook" size={20} color="#1877F2" />
      <Text style={[styles.socialButtonText, { color: textColor }]}>
        {oauthLoading ? 'Connecting to Facebook...' : 'Continue with Facebook'}
      </Text>
    </TouchableOpacity>
  );
}

export function LoginScreen() {
  const router = useRouter();
  const { login, oauthLogin } = useAuth();
  const { success: showSuccess, error: showError, warning: showWarning } = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});

  const googleExpoClientId = process.env.EXPO_PUBLIC_GOOGLE_EXPO_CLIENT_ID;
  const googleIosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? googleExpoClientId;
  const googleAndroidClientId = process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID ?? googleExpoClientId;
  const googleWebClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? googleExpoClientId;

  const hasGoogleClientIdForPlatform =
    (Platform.OS === 'ios' && !!googleIosClientId) ||
    (Platform.OS === 'android' && !!googleAndroidClientId) ||
    (Platform.OS === 'web' && !!googleWebClientId);

  const facebookClientId = process.env.EXPO_PUBLIC_FACEBOOK_APP_ID;

  const backgroundColor = useThemeColor({}, 'background');
  const textColor = useThemeColor({}, 'text');
  const textSecondary = useThemeColor({}, 'textSecondary');
  const brand = useThemeColor({}, 'brand');
  const brandForeground = useThemeColor({}, 'brandForeground');
  const inputBg = useThemeColor({}, 'input');
  const border = useThemeColor({}, 'border');
  const icon = useThemeColor({}, 'icon');
  const destructive = useThemeColor({}, 'destructive');
  const accent = useThemeColor({}, 'accent');

  const handleLogin = async () => {
    const validationErrors = validateLoginForm(email, password);
    setErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) return;

    setLoading(true);
    try {
      const result = await login(email, password);

      if (result.twoFactorRequired && result.twoFactorToken) {
        router.push({
          pathname: '/two-factor-verify',
          params: { twoFactorToken: result.twoFactorToken, email },
        } as any);
        return;
      }

      showSuccess('Welcome back! You are now signed in.');
      router.replace(getAuthenticatedLandingHref(result.user));
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Login failed';
      showError(message, 'Login Failed');
    } finally {
      setLoading(false);
    }
  };

  // TODO: Refactor to header, form body, and other ways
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
          <View style={styles.iconContainer}>
            <BrandLogo size={70} />
          </View>
          <Text style={[styles.title, { color: textColor }]}>Welcome Back</Text>
          <Text style={[styles.subtitle, { color: textSecondary }]}>Sign in to continue your journey</Text>
        </LinearGradient>

        <View style={styles.form}>
          <View style={styles.inputGroup}>
            <Text style={[styles.label, { color: textColor }]}>Email</Text>
            <View
              style={[
                styles.inputContainer,
                { backgroundColor: inputBg, borderColor: errors.email ? destructive : border },
              ]}
            >
              <Ionicons name="mail-outline" size={20} color={icon} style={styles.inputIcon} />
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="your.email@example.com"
                placeholderTextColor={icon}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                style={[styles.input, { color: textColor }]}
              />
            </View>
            {errors.email && <Text style={[styles.errorText, { color: destructive }]}>{errors.email}</Text>}
          </View>

          <View style={styles.inputGroup}>
            <Text style={[styles.label, { color: textColor }]}>Password</Text>
            <PasswordInput
              value={password}
              onChangeText={setPassword}
              placeholder="Enter your password"
              error={!!errors.password}
            />
            {errors.password && <Text style={[styles.errorText, { color: destructive }]}>{errors.password}</Text>}
          </View>

          <TouchableOpacity
            style={styles.forgotPassword}
            activeOpacity={0.6}
            onPress={() => router.push('/forgot-password' as any)}
          >
            <Text style={[styles.forgotPasswordText, { color: brand }]}>Forgot Password?</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.loginButton, { backgroundColor: brand }]}
            onPress={handleLogin}
            disabled={loading}
            activeOpacity={0.8}
          >
            <Text style={[styles.loginButtonText, { color: brandForeground }]}>
              {loading ? 'Signing in...' : 'Sign In'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.exploreButton, { borderColor: border }]}
            activeOpacity={0.8}
            onPress={() => router.replace('/(tabs)/home' as any)}
          >
            <Ionicons name="compass-outline" size={19} color={brand} />
            <Text style={[styles.exploreButtonText, { color: brand }]}>Explore the app</Text>
          </TouchableOpacity>

          <View style={styles.divider}>
            <View style={[styles.dividerLine, { backgroundColor: border }]} />
            <Text style={[styles.dividerText, { color: textSecondary }]}>or</Text>
            <View style={[styles.dividerLine, { backgroundColor: border }]} />
          </View>

          {hasGoogleClientIdForPlatform ? (
            <GoogleSignInButton
              border={border}
              textColor={textColor}
              showError={showError}
              showSuccess={showSuccess}
              oauthLogin={oauthLogin}
              onSuccessNavigate={(user) => router.replace(getAuthenticatedLandingHref(user))}
              googleExpoClientId={googleExpoClientId}
              googleIosClientId={googleIosClientId}
              googleAndroidClientId={googleAndroidClientId}
              googleWebClientId={googleWebClientId}
            />
          ) : (
            <TouchableOpacity
              style={[styles.socialButton, { borderColor: border }]}
              activeOpacity={0.8}
              onPress={() =>
                showWarning(
                  'Google client IDs are missing for this platform. Configure EXPO_PUBLIC_GOOGLE_* env vars.',
                  'OAuth Setup Needed',
                )
              }
            >
              <Ionicons name="logo-google" size={20} color={textColor} />
              <Text style={[styles.socialButtonText, { color: textColor }]}>Continue with Google</Text>
            </TouchableOpacity>
          )}

          {facebookClientId ? (
            <FacebookSignInButton
              border={border}
              textColor={textColor}
              showError={showError}
              showSuccess={showSuccess}
              oauthLogin={oauthLogin}
              onSuccessNavigate={(user) => router.replace(getAuthenticatedLandingHref(user))}
              facebookClientId={facebookClientId}
            />
          ) : (
            <TouchableOpacity
              style={[styles.socialButton, { borderColor: border }]}
              activeOpacity={0.8}
              onPress={() =>
                showWarning('Facebook App ID is missing. Configure EXPO_PUBLIC_FACEBOOK_APP_ID.', 'OAuth Setup Needed')
              }
            >
              <Ionicons name="logo-facebook" size={20} color="#1877F2" />
              <Text style={[styles.socialButtonText, { color: textColor }]}>Continue with Facebook</Text>
            </TouchableOpacity>
          )}

          <View style={styles.footer}>
            <Text style={[styles.footerText, { color: textSecondary }]}>Don&apos;t have an account? </Text>
            <TouchableOpacity onPress={() => router.push('/register')} activeOpacity={0.6}>
              <Text style={[styles.footerLink, { color: brand }]}>Sign Up</Text>
            </TouchableOpacity>
          </View>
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
  header: {
    paddingTop: 60,
    paddingBottom: 40,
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
    width: 80,
    height: 80,
    borderRadius: 20,
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    textAlign: 'center',
  },
  form: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 32,
  },
  inputGroup: {
    marginBottom: 20,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 16,
    height: 52,
  },
  inputIcon: {
    marginRight: 12,
  },
  input: {
    flex: 1,
    fontSize: 16,
  },
  errorText: {
    fontSize: 12,
    marginTop: 4,
  },
  forgotPassword: {
    alignSelf: 'flex-end',
    marginBottom: 24,
  },
  forgotPasswordText: {
    fontSize: 14,
    fontWeight: '600',
  },
  loginButton: {
    height: 52,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  loginButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  exploreButton: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    marginBottom: 24,
  },
  exploreButtonText: {
    fontSize: 15,
    fontWeight: '700',
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
  dividerText: {
    marginHorizontal: 16,
    fontSize: 14,
  },
  socialButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 52,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
  },
  socialButtonText: {
    fontSize: 16,
    fontWeight: '500',
    marginLeft: 12,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 24,
    marginBottom: 32,
  },
  footerText: {
    fontSize: 14,
  },
  footerLink: {
    fontSize: 14,
    fontWeight: '600',
  },
});
