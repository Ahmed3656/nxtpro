import React from 'react';
import { StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';

interface FormInputProps extends TextInputProps {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  error?: string;
}

export function FormInput({ label, icon, error, ...props }: FormInputProps) {
  const textColor = useThemeColor({}, 'text');
  const inputBg = useThemeColor({}, 'input');
  const border = useThemeColor({}, 'border');
  const iconColor = useThemeColor({}, 'icon');
  const destructive = useThemeColor({}, 'destructive');

  return (
    <View style={[styles.inputGroup]}>
      <Text style={[styles.label, { color: textColor }]}>{label}</Text>
      <View style={[styles.inputContainer, { backgroundColor: inputBg, borderColor: error ? destructive : border }]}>
        <Ionicons name={icon} size={20} color={iconColor} style={styles.inputIcon} />
        <TextInput {...props} placeholderTextColor={iconColor} style={[styles.input, { color: textColor }]} />
      </View>
      {error && <Text style={[styles.errorText, { color: destructive }]}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  inputGroup: {
    gap: 8,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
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
  },
});
