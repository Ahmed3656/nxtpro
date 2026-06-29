import React from 'react';
import { ActivityIndicator, StyleProp, StyleSheet, Text, TouchableOpacity, ViewStyle } from 'react-native';

interface ButtonProps {
  variant?: 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link';
  size?: 'default' | 'sm' | 'lg' | 'icon' | 'icon-sm' | 'icon-lg';
  children: React.ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  loading?: boolean;
}

export function Button({
  variant = 'default',
  size = 'default',
  children,
  onPress,
  disabled = false,
  style,
  loading = false,
}: ButtonProps) {
  const sizeKey = `size_${size.replace('-', '_')}` as keyof typeof styles;
  const buttonStyle = [
    styles.base,
    styles[variant],
    styles[sizeKey] as ViewStyle,
    (disabled || loading) && styles.disabled,
    style,
  ].filter(Boolean);

  const textSizeKey = `textSize_${size.replace('-', '_')}` as keyof typeof styles;
  const textStyle = [styles.text, styles[`text_${variant}`], styles[textSizeKey]];

  const renderChildren = () => {
    if (loading) {
      return <ActivityIndicator size="small" color={variant === 'default' ? '#ffffff' : '#0a0a0a'} />;
    }

    if (typeof children === 'string') {
      return <Text style={textStyle}>{children}</Text>;
    }
    return children;
  };

  return (
    <TouchableOpacity style={buttonStyle} onPress={onPress} disabled={disabled || loading} activeOpacity={0.7}>
      {renderChildren()}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
    gap: 8,
  },
  default: {
    backgroundColor: '#0a0a0a',
  },
  destructive: {
    backgroundColor: '#ef4444',
  },
  outline: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  secondary: {
    backgroundColor: '#f3f4f6',
  },
  ghost: {
    backgroundColor: 'transparent',
  },
  link: {
    backgroundColor: 'transparent',
  },
  size_default: {
    height: 36,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  size_sm: {
    height: 32,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  size_lg: {
    height: 40,
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 6,
  },
  size_icon: {
    width: 36,
    height: 36,
    padding: 0,
  },
  size_icon_sm: {
    width: 32,
    height: 32,
    padding: 0,
  },
  size_icon_lg: {
    width: 40,
    height: 40,
    padding: 0,
  },
  disabled: {
    opacity: 0.5,
  },
  text: {
    fontWeight: '500',
  },
  text_default: {
    color: '#ffffff',
  },
  text_destructive: {
    color: '#ffffff',
  },
  text_outline: {
    color: '#0a0a0a',
  },
  text_secondary: {
    color: '#0a0a0a',
  },
  text_ghost: {
    color: '#0a0a0a',
  },
  text_link: {
    color: '#0a0a0a',
    textDecorationLine: 'underline',
  },
  textSize_default: {
    fontSize: 14,
  },
  textSize_sm: {
    fontSize: 14,
  },
  textSize_lg: {
    fontSize: 16,
  },
  textSize_icon: {
    fontSize: 14,
  },
  textSize_icon_sm: {
    fontSize: 12,
  },
  textSize_icon_lg: {
    fontSize: 16,
  },
});
