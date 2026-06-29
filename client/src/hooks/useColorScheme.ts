import { useColorScheme as useRNColorScheme } from 'react-native';

import { useTheme } from '@/contexts/ThemeContext';

/** Returns app theme - uses user preference from Settings when set, else system. */
export function useColorScheme(): 'light' | 'dark' | null {
  const themeContext = useTheme();
  const systemScheme = useRNColorScheme();

  if (themeContext) {
    return themeContext.resolvedTheme;
  }

  return systemScheme ?? 'light';
}
