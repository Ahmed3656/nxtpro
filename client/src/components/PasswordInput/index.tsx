import React, { useState } from 'react';
import { StyleSheet, TextInput, TextInputProps, TouchableOpacity, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';

interface PasswordInputProps extends Omit<TextInputProps, 'secureTextEntry'> {
  error?: boolean;
}

export function PasswordInput({ error, ...props }: PasswordInputProps) {
  const [isSecure, setIsSecure] = useState(true);
  const textColor = useThemeColor({}, 'text');
  const inputBg = useThemeColor({}, 'input');
  const border = useThemeColor({}, 'border');
  const icon = useThemeColor({}, 'icon');
  const destructive = useThemeColor({}, 'destructive');

  return (
    <View style={[styles.container, { backgroundColor: inputBg, borderColor: error ? destructive : border }]}>
      <TextInput
        {...props}
        secureTextEntry={isSecure}
        style={[styles.input, { color: textColor }]}
        placeholderTextColor={icon}
      />
      <TouchableOpacity onPress={() => setIsSecure(!isSecure)} style={styles.iconButton} activeOpacity={0.6}>
        <Ionicons name={isSecure ? 'eye-off-outline' : 'eye-outline'} size={20} color={icon} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 16,
    height: 52,
  },
  input: {
    flex: 1,
    fontSize: 16,
    paddingRight: 8,
  },
  iconButton: {
    padding: 4,
  },
});
