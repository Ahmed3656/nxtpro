import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { UserRole } from '@/types';

import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { BrandLogo } from '@/components';
import { useThemeColor } from '@/hooks/useThemeColor';

import { PlayerRegistrationForm, RoleSelector, ScoutRegistrationForm } from './components';

export function RegisterScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();

  const initialRole = params.role === 'player' || params.role === 'scout' ? (params.role as UserRole) : null;

  const [selectedRole, setSelectedRole] = useState<UserRole | null>(initialRole);

  const backgroundColor = useThemeColor({}, 'background');
  const textColor = useThemeColor({}, 'text');
  const textSecondary = useThemeColor({}, 'textSecondary');
  const brand = useThemeColor({}, 'brand');
  const accent = useThemeColor({}, 'accent');

  const handleBack = () => {
    if (selectedRole) {
      setSelectedRole(null);
    } else {
      router.back();
    }
  };

  // TODO: Refactor header & footer
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={[styles.container, { backgroundColor }]}
    >
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <LinearGradient
          colors={[accent, backgroundColor]}
          style={styles.header}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
        >
          <TouchableOpacity style={styles.backButton} onPress={handleBack} activeOpacity={0.6}>
            <Ionicons name="arrow-back" size={24} color={textColor} />
          </TouchableOpacity>

          <View style={styles.iconContainer}>
            <BrandLogo size={70} />
          </View>
          <Text style={[styles.title, { color: textColor }]}>
            {selectedRole ? `Join as ${selectedRole === 'player' ? 'Player' : 'Scout'}` : 'Create Account'}
          </Text>
          <Text style={[styles.subtitle, { color: textSecondary }]}>
            {selectedRole ? 'Fill in your details to get started' : 'Choose your role to get started'}
          </Text>
        </LinearGradient>

        <View style={styles.content}>
          {!selectedRole ? (
            <RoleSelector onSelectRole={setSelectedRole} />
          ) : selectedRole === 'player' ? (
            <PlayerRegistrationForm />
          ) : (
            <ScoutRegistrationForm />
          )}

          <View style={styles.footer}>
            <Text style={[styles.footerText, { color: textSecondary }]}>Already have an account? </Text>
            <TouchableOpacity onPress={() => router.push('/login')} activeOpacity={0.6}>
              <Text style={[styles.footerLink, { color: brand }]}>Sign In</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  header: {
    paddingTop: 60,
    paddingBottom: 40,
    paddingHorizontal: 24,
    alignItems: 'center',
    position: 'relative',
  },
  backButton: {
    position: 'absolute',
    top: 60,
    left: 24,
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    textAlign: 'center',
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 32,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 32,
    marginBottom: 32,
  },
  footerText: {
    fontSize: 14,
  },
  footerLink: {
    fontSize: 14,
    fontWeight: '600',
  },
});
