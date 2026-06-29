import React from 'react';
import { StyleSheet, TextInput } from 'react-native';

import { useThemeColor } from '@/hooks/useThemeColor';

interface AdminInputProps {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  secureTextEntry?: boolean;
}

export function AdminInput({ value, onChangeText, placeholder, secureTextEntry }: AdminInputProps) {
  const border = useThemeColor({}, 'border');
  const foreground = useThemeColor({}, 'text');
  const background = useThemeColor({}, 'background');
  const mutedForeground = useThemeColor({}, 'mutedForeground');

  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      secureTextEntry={secureTextEntry}
      autoCapitalize="none"
      style={[styles.input, { borderColor: border, color: foreground, backgroundColor: background }]}
      placeholderTextColor={mutedForeground}
    />
  );
}

const styles = StyleSheet.create({
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    minHeight: 44,
    paddingHorizontal: 12,
    fontSize: 14,
  },
});
