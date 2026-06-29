import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';

import { useThemeColor } from '@/hooks/useThemeColor';

export function HeroSection() {
  const router = useRouter();
  const backgroundColor = useThemeColor({}, 'background');
  const accent = useThemeColor({}, 'accent');
  const brand = useThemeColor({}, 'brand');
  const brandForeground = useThemeColor({}, 'brandForeground');
  const textColor = useThemeColor({}, 'text');
  const textSecondary = useThemeColor({}, 'textSecondary');
  const border = useThemeColor({}, 'border');

  return (
    <LinearGradient colors={[accent, backgroundColor]} style={styles.container}>
      <View style={styles.content}>
        <Text style={[styles.title, { color: textColor }]}>Discover Africa&apos;s Next Football Stars</Text>
        <Text style={[styles.subtitle, { color: textSecondary }]}>
          Connecting talented players with scouts and clubs across Egypt and Africa
        </Text>
        <View style={styles.buttons}>
          <TouchableOpacity
            style={[styles.primaryButton, { backgroundColor: brand }]}
            activeOpacity={0.8}
            onPress={() => router.push('/register?role=player')}
          >
            <Text style={[styles.buttonText, { color: brandForeground }]}>Join as Player</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.outlineButton, { borderColor: border }]}
            activeOpacity={0.8}
            onPress={() => router.push('/register?role=scout')}
          >
            <Text style={[styles.buttonText, { color: textColor }]}>I&apos;m a Scout</Text>
          </TouchableOpacity>
        </View>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    paddingTop: 32,
    paddingBottom: 48,
  },
  content: {
    alignItems: 'center',
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 16,
    lineHeight: 40,
  },
  subtitle: {
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 24,
  },
  buttons: {
    flexDirection: 'row',
    gap: 12,
  },
  primaryButton: {
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 12,
  },
  outlineButton: {
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 12,
    borderWidth: 1,
    backgroundColor: 'transparent',
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
