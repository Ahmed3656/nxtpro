import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { Appearance, useColorScheme as useRNColorScheme } from 'react-native';

type Theme = 'light' | 'dark';

interface ThemeContextValue {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  resolvedTheme: Theme;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemTheme = useRNColorScheme();
  const [userTheme, setUserTheme] = useState<Theme | null>(null);

  const resolvedTheme: Theme = userTheme ?? systemTheme ?? 'light';

  const setTheme = useCallback((theme: Theme) => {
    try {
      Appearance.setColorScheme(theme);
    } catch {
      // Some platforms do not allow forcing the OS appearance; local theme state still drives app colors.
    }
    setUserTheme(theme);
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme: resolvedTheme,
      setTheme,
      resolvedTheme,
    }),
    [resolvedTheme, setTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
