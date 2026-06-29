import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { useRouter } from 'expo-router';

import { useThemeColor } from '@/hooks/useThemeColor';

export function CTASection() {
  const brand = useThemeColor({}, 'brand');
  const router = useRouter();

  return (
    <View style={[styles.container, { backgroundColor: brand }]}>
      <Text style={styles.title}>Ready to Start Your Journey?</Text>
      <Text style={styles.subtitle}>Join thousands of players getting discovered by top scouts every day</Text>
      <TouchableOpacity
        style={styles.button}
        activeOpacity={0.8}
        onPress={() => {
          router.push('/register');
        }}
      >
        <Text style={[styles.buttonText, { color: brand }]}>Create Your Profile</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 32,
    borderRadius: 16,
    alignItems: 'center',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: 'white',
    textAlign: 'center',
    marginBottom: 12,
  },
  subtitle: {
    fontSize: 16,
    color: 'rgba(255, 255, 255, 0.9)',
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 24,
  },
  button: {
    backgroundColor: 'white',
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 12,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
