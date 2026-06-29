type UserLike =
  | {
      role?: string | null;
    }
  | null
  | undefined;

export function isAdminUser(user: UserLike): boolean {
  return String(user?.role ?? '').toLowerCase() === 'admin';
}

export function getAuthenticatedLandingHref(user: UserLike): '/(tabs)/admin-dashboard' | '/(tabs)/home' {
  return isAdminUser(user) ? '/(tabs)/admin-dashboard' : '/(tabs)/home';
}

type TabHref = '/(tabs)/home' | '/(tabs)/players' | '/(tabs)/scouts' | '/(tabs)/events' | '/(tabs)/profile';

let lastNonReelsTabHref: TabHref = '/(tabs)/home';

export function rememberLastNonReelsTab(normalizedPath: string): void {
  if (normalizedPath === '/home') lastNonReelsTabHref = '/(tabs)/home';
  if (normalizedPath === '/players') lastNonReelsTabHref = '/(tabs)/players';
  if (normalizedPath === '/scouts') lastNonReelsTabHref = '/(tabs)/scouts';
  if (normalizedPath === '/events') lastNonReelsTabHref = '/(tabs)/events';
  if (normalizedPath === '/profile') lastNonReelsTabHref = '/(tabs)/profile';
}

export function getLastNonReelsTabHref(): TabHref {
  return lastNonReelsTabHref;
}
