import { Platform } from 'react-native';

const brandGreen = '#10b981';

export const Colors = {
  light: {
    text: '#252525',
    textSecondary: '#8e8e8e',
    background: '#ffffff',

    card: '#ffffff',
    cardForeground: '#252525',

    brand: brandGreen,
    brandForeground: '#ffffff',

    primary: '#343434',
    primaryForeground: '#fcfcfc',

    secondary: '#f7f7f7',
    secondaryForeground: '#343434',

    accent: '#f7f7f7',
    accentForeground: '#343434',

    muted: '#f7f7f7',
    mutedForeground: '#8e8e8e',

    success: '#22c55e',
    successForeground: '#ffffff',

    destructive: '#dc2626',
    destructiveForeground: '#ffffff',

    border: '#ebebeb',
    input: '#ebebeb',
    ring: brandGreen,

    tint: brandGreen,
    icon: '#8e8e8e',
    tabIconDefault: '#b5b5b5',
    tabIconSelected: brandGreen,
    tabBar: '#ffffff',
    tabBarBorder: '#ebebeb',
  },
  dark: {
    text: '#fcfcfc',
    textSecondary: '#b5b5b5',
    background: '#0a0a0a',

    card: '#1a1a1a',
    cardForeground: '#fcfcfc',

    brand: brandGreen,
    brandForeground: '#ffffff',

    primary: '#fcfcfc',
    primaryForeground: '#0a0a0a',

    secondary: '#2a2a2a',
    secondaryForeground: '#fcfcfc',

    accent: '#2a2a2a',
    accentForeground: '#fcfcfc',

    muted: '#2a2a2a',
    mutedForeground: '#b5b5b5',

    success: '#22c55e',
    successForeground: '#ffffff',

    destructive: '#ef4444',
    destructiveForeground: '#ffffff',

    border: '#2a2a2a',
    input: '#2a2a2a',
    ring: brandGreen,

    tint: brandGreen,
    icon: '#b5b5b5',
    tabIconDefault: '#707070',
    tabIconSelected: brandGreen,
    tabBar: '#1a1a1a',
    tabBarBorder: '#2a2a2a',
  },
};

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});
