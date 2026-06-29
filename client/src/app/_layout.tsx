import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { Stack, usePathname, useRootNavigationState, useRouter } from 'expo-router';

import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { NotificationsProvider } from '@/contexts/NotificationsContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { ToastProvider } from '@/contexts/ToastContext';
import { UploadQueueProvider } from '@/contexts/UploadQueueContext';
import { getAuthenticatedLandingHref, isAdminUser } from '@/lib/navigation';

function InitialLayout() {
  const { isAuthenticated, isLoading, user } = useAuth();
  const userRole = user?.role;
  const pathname = usePathname();
  const rootNavigationState = useRootNavigationState();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;
    if (!rootNavigationState?.key) return;

    // Expo route groups can appear in pathname (e.g. /(auth)/login).
    // Normalize them so auth guard checks stay stable across platforms.
    const normalizedPath = pathname.replace(/\/\([^/]+\)/g, '');

    const inGuestRoute =
      normalizedPath === '/login' ||
      normalizedPath === '/register' ||
      normalizedPath === '/forgot-password' ||
      normalizedPath === '/reset-password' ||
      normalizedPath === '/two-factor-verify';
    const routeUser = { role: userRole };
    const isAdmin = isAdminUser(routeUser);
    const normalTabRoots = new Set([
      '/home',
      '/players',
      '/scouts',
      '/fyp',
      '/events',
      '/profile',
    ]);
    const publicBrowseRoute =
      normalizedPath === '/' ||
      normalizedPath === '/home' ||
      normalizedPath === '/players' ||
      normalizedPath === '/scouts' ||
      normalizedPath === '/fyp' ||
      normalizedPath === '/events' ||
      normalizedPath.startsWith('/events/') ||
      normalizedPath.startsWith('/profile/') ||
      normalizedPath.startsWith('/scout/') ||
      normalizedPath.startsWith('/post/');

    if (!isAuthenticated && !inGuestRoute && !publicBrowseRoute) {
      // Logged out — wipe history and go to login
      router.replace('/(auth)/login');
    } else if (isAuthenticated && inGuestRoute) {
      // Logged in — wipe history and go to app
      router.replace(getAuthenticatedLandingHref(routeUser));
    } else if (isAuthenticated && isAdmin && normalTabRoots.has(normalizedPath)) {
      router.replace('/(tabs)/admin-dashboard');
    }
  }, [isAuthenticated, isLoading, pathname, rootNavigationState?.key, router, userRole]);

  if (isLoading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <ToastProvider>
          <UploadQueueProvider>
            <NotificationsProvider>
              <InitialLayout />
            </NotificationsProvider>
          </UploadQueueProvider>
        </ToastProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
