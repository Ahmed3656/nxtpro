import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { RegisterPlayerData } from '@/types/auth';

import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { Dropdown, FormInput, PasswordInput } from '@/components';
import { useThemeColor } from '@/hooks/useThemeColor';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { getAuthenticatedLandingHref } from '@/lib/navigation';
import { COUNTRIES } from '@/constants';
import { validatePlayerForm } from '@/utils';

import { DatePickerInput } from './DatePickerInput';

const POSITIONS = ['Goalkeeper', 'Defender', 'Midfielder', 'Forward', 'Winger', 'Striker', 'Center Back', 'Full Back'];

function toLocalDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function PlayerRegistrationForm() {
  const router = useRouter();
  const { register } = useAuth();
  const { success: showSuccess, error: showError } = useToast();
  const [formData, setFormData] = useState<Partial<RegisterPlayerData>>({
    email: '',
    password: '',
    fullName: '',
    dateOfBirth: '',
    phone: '',
    position: '',
    nationality: 'Egyptian',
    city: '',
    country: 'Egypt',
  });
  const [dateOfBirth, setDateOfBirth] = useState<Date | null>(null);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showPositions, setShowPositions] = useState(false);
  const [showNationalities, setShowNationalities] = useState(false);
  const [showCountries, setShowCountries] = useState(false);

  const textColor = useThemeColor({}, 'text');
  const textSecondary = useThemeColor({}, 'textSecondary');
  const brand = useThemeColor({}, 'brand');
  const brandForeground = useThemeColor({}, 'brandForeground');
  const inputBg = useThemeColor({}, 'input');
  const border = useThemeColor({}, 'border');
  const icon = useThemeColor({}, 'icon');
  const destructive = useThemeColor({}, 'destructive');

  const handleRegister = async () => {
    const formDataWithDate = {
      ...formData,
      dateOfBirth: dateOfBirth ? toLocalDateString(dateOfBirth) : '',
    };

    const validationErrors = validatePlayerForm(formDataWithDate, confirmPassword);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setLoading(true);
    try {
      const user = await register({
        email: formDataWithDate.email!,
        password: formDataWithDate.password!,
        role: 'player',
        fullName: formDataWithDate.fullName,
        dateOfBirth: formDataWithDate.dateOfBirth,
        position: formDataWithDate.position,
        city: formDataWithDate.city,
        country: formDataWithDate.country,
        nationality: formDataWithDate.nationality,
      });
      showSuccess('Your player account has been created.');
      router.replace(getAuthenticatedLandingHref(user));
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Registration failed';
      showError(message, 'Registration Failed');
    } finally {
      setLoading(false);
    }
  };

  const updateField = (field: keyof RegisterPlayerData, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: '' }));
    }
  };

  return (
    <View style={styles.container}>
      <FormInput
        label="Full Name"
        icon="person"
        value={formData.fullName}
        onChangeText={(text) => updateField('fullName', text)}
        placeholder="John Doe"
        error={errors.fullName}
      />

      <FormInput
        label="Email"
        icon="mail"
        value={formData.email}
        onChangeText={(text) => updateField('email', text)}
        placeholder="your.email@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        error={errors.email}
      />

      <FormInput
        label="Phone (Optional)"
        icon="call"
        value={formData.phone}
        onChangeText={(text) => updateField('phone', text)}
        placeholder="+20 123 456 7890"
        keyboardType="phone-pad"
      />

      <DatePickerInput
        label="Date of Birth"
        value={dateOfBirth}
        onChange={(date) => {
          setDateOfBirth(date);
          if (errors.dateOfBirth) {
            setErrors((prev) => ({ ...prev, dateOfBirth: '' }));
          }
        }}
        error={errors.dateOfBirth}
        maximumDate={new Date()}
        minimumDate={new Date(1950, 0, 1)}
      />

      <View style={[styles.inputGroup, showPositions ? styles.dropdownOpen : styles.dropdownLayerHigh]}>
        <Text style={[styles.label, { color: textColor }]}>Position</Text>
        <View style={{ position: 'relative' }}>
          <TouchableOpacity
            onPress={() => {
              setShowPositions((open) => !open);
              setShowNationalities(false);
              setShowCountries(false);
            }}
            style={[
              styles.selectContainer,
              { backgroundColor: inputBg, borderColor: errors.position ? destructive : border },
            ]}
          >
            <Ionicons name="shirt" size={20} color={icon} style={styles.inputIcon} />
            <Text style={[styles.selectText, { color: formData.position ? textColor : icon }]}>
              {formData.position || 'Select position'}
            </Text>
            <Ionicons name={showPositions ? 'chevron-up' : 'chevron-down'} size={20} color={icon} />
          </TouchableOpacity>

          {showPositions && (
            <Dropdown
              options={POSITIONS}
              selectedValue={formData.position}
              onSelect={(value) => {
                updateField('position', value);
                setShowPositions(false);
              }}
            />
          )}
        </View>
        {errors.position && <Text style={[styles.errorText, { color: destructive }]}>{errors.position}</Text>}
      </View>

      <View style={styles.stackedFields}>
        <View style={[styles.inputGroup, showNationalities ? styles.dropdownOpen : styles.dropdownLayerHigh]}>
          <Text style={[styles.label, { color: textColor }]}>Nationality</Text>
          <View style={{ position: 'relative' }}>
            <TouchableOpacity
              onPress={() => {
                setShowNationalities((open) => !open);
                setShowPositions(false);
                setShowCountries(false);
              }}
              style={[
                styles.selectContainer,
                { backgroundColor: inputBg, borderColor: errors.nationality ? destructive : border },
              ]}
            >
              <Ionicons name="earth" size={20} color={icon} style={styles.inputIcon} />
              <Text style={[styles.selectText, { color: formData.nationality ? textColor : icon }]}>
                {formData.nationality || 'Select nationality'}
              </Text>
              <Ionicons name={showNationalities ? 'chevron-up' : 'chevron-down'} size={20} color={icon} />
            </TouchableOpacity>

            {showNationalities && (
              <Dropdown
                options={COUNTRIES}
                selectedValue={formData.nationality}
                onSelect={(value) => {
                  updateField('nationality', value === 'Egypt' ? 'Egyptian' : value);
                  setShowNationalities(false);
                }}
              />
            )}
          </View>
          {errors.nationality && <Text style={[styles.errorText, { color: destructive }]}>{errors.nationality}</Text>}
        </View>

        <View style={styles.inputGroup}>
          <Text style={[styles.label, { color: textColor }]}>City</Text>
          <View
            style={[
              styles.selectContainer,
              { backgroundColor: inputBg, borderColor: errors.city ? destructive : border },
            ]}
          >
            <Ionicons name="location" size={20} color={icon} style={styles.inputIcon} />
            <TextInput
              value={formData.city}
              onChangeText={(text) => updateField('city', text)}
              placeholder="Cairo"
              placeholderTextColor={icon}
              style={[styles.selectText, { color: formData.city ? textColor : icon }]}
            />
          </View>
          {errors.city && <Text style={[styles.errorText, { color: destructive }]}>{errors.city}</Text>}
        </View>

        <View style={[styles.inputGroup, showCountries ? styles.dropdownOpen : styles.dropdownLayerBase]}>
          <Text style={[styles.label, { color: textColor }]}>Country</Text>
          <View style={{ position: 'relative' }}>
            <TouchableOpacity
              onPress={() => {
                setShowCountries((open) => !open);
                setShowPositions(false);
                setShowNationalities(false);
              }}
              style={[
                styles.selectContainer,
                { backgroundColor: inputBg, borderColor: errors.country ? destructive : border },
              ]}
            >
              <Ionicons name="flag" size={20} color={icon} style={styles.inputIcon} />
              <Text style={[styles.selectText, { color: formData.country ? textColor : icon }]}>
                {formData.country || 'Select country'}
              </Text>
              <Ionicons name={showCountries ? 'chevron-up' : 'chevron-down'} size={20} color={icon} />
            </TouchableOpacity>

            {showCountries && (
              <Dropdown
                options={COUNTRIES}
                selectedValue={formData.country}
                onSelect={(value) => {
                  updateField('country', value);
                  setShowCountries(false);
                }}
              />
            )}
          </View>
          {errors.country && <Text style={[styles.errorText, { color: destructive }]}>{errors.country}</Text>}
        </View>
      </View>

      <View style={styles.inputGroup}>
        <Text style={[styles.label, { color: textColor }]}>Password</Text>
        <PasswordInput
          value={formData.password}
          onChangeText={(text) => updateField('password', text)}
          placeholder="Create a strong password"
          error={!!errors.password}
        />
        {errors.password && <Text style={[styles.errorText, { color: destructive }]}>{errors.password}</Text>}
      </View>

      <View style={styles.inputGroup}>
        <Text style={[styles.label, { color: textColor }]}>Confirm Password</Text>
        <PasswordInput
          value={confirmPassword}
          onChangeText={(text) => {
            setConfirmPassword(text);
            if (errors.confirmPassword) {
              setErrors((prev) => ({ ...prev, confirmPassword: '' }));
            }
          }}
          placeholder="Re-enter your password"
          error={!!errors.confirmPassword}
        />
        {errors.confirmPassword && (
          <Text style={[styles.errorText, { color: destructive }]}>{errors.confirmPassword}</Text>
        )}
      </View>

      <TouchableOpacity
        style={[styles.registerButton, { backgroundColor: brand }]}
        onPress={handleRegister}
        disabled={loading}
        activeOpacity={0.8}
      >
        <Text style={[styles.registerButtonText, { color: brandForeground }]}>
          {loading ? 'Creating Account...' : 'Create Player Account'}
        </Text>
      </TouchableOpacity>

      <Text style={[styles.terms, { color: textSecondary }]}>
        By signing up, you agree to our Terms of Service and Privacy Policy
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 20,
  },
  inputGroup: {
    gap: 8,
    position: 'relative',
    overflow: 'visible',
  },
  dropdownOpen: {
    zIndex: 50,
    elevation: 50,
  },
  dropdownLayerHigh: {
    zIndex: 3,
    elevation: 3,
  },
  dropdownLayerBase: {
    zIndex: 2,
    elevation: 2,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
  },
  selectContainer: {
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
  selectText: {
    flex: 1,
    fontSize: 16,
  },
  errorText: {
    fontSize: 12,
  },
  stackedFields: {
    gap: 14,
  },
  registerButton: {
    height: 52,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  registerButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  terms: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
});
