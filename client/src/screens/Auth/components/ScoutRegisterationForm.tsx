import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { RegisterScoutData } from '@/types/auth';

import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { Dropdown, FormInput, MultiSelectDropdown, PasswordInput } from '@/components';
import { useThemeColor } from '@/hooks/useThemeColor';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { getAuthenticatedLandingHref } from '@/lib/navigation';
import { COUNTRIES } from '@/constants';
import { validateScoutForm } from '@/utils';

const ORGANIZATION_TYPES = [
  { value: 'club', label: 'Football Club' },
  { value: 'agency', label: 'Sports Agency' },
  { value: 'independent', label: 'Independent Scout' },
];

export function ScoutRegistrationForm() {
  const router = useRouter();
  const { register } = useAuth();
  const { success: showSuccess, error: showError } = useToast();
  const [formData, setFormData] = useState<Partial<RegisterScoutData>>({
    email: '',
    password: '',
    fullName: '',
    phone: '',
    organization: '',
    organizationType: undefined,
    yearsExperience: 0,
    countriesCovered: [],
  });
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showOrgTypes, setShowOrgTypes] = useState(false);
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
    const validationErrors = validateScoutForm(formData, confirmPassword);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setLoading(true);
    try {
      const user = await register({
        email: formData.email!,
        password: formData.password!,
        role: 'scout',
        fullName: formData.fullName,
        organization: formData.organization,
        organizationType: formData.organizationType,
        yearsExperience: formData.yearsExperience,
        countriesCovered: formData.countriesCovered,
      });
      showSuccess('Your scout account has been created.');
      router.replace(getAuthenticatedLandingHref(user));
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Registration failed';
      showError(message, 'Registration Failed');
    } finally {
      setLoading(false);
    }
  };

  const updateField = (field: keyof RegisterScoutData, value: any) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: '' }));
    }
  };

  const toggleCountry = (country: string) => {
    const current = formData.countriesCovered || [];
    const updated = current.includes(country) ? current.filter((c) => c !== country) : [...current, country];
    updateField('countriesCovered', updated);
  };

  return (
    <View style={styles.container}>
      <FormInput
        label="Full Name"
        icon="person-outline"
        value={formData.fullName}
        onChangeText={(text) => updateField('fullName', text)}
        placeholder="John Doe"
        error={errors.fullName}
      />

      <FormInput
        label="Email"
        icon="mail-outline"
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
        icon="call-outline"
        value={formData.phone}
        onChangeText={(text) => updateField('phone', text)}
        placeholder="+20 123 456 7890"
        keyboardType="phone-pad"
      />

      <FormInput
        label="Organization"
        icon="business-outline"
        value={formData.organization}
        onChangeText={(text) => updateField('organization', text)}
        placeholder="Al Ahly SC, etc."
        error={errors.organization}
      />

      <View style={[styles.inputGroup, showOrgTypes ? styles.dropdownOpen : styles.dropdownLayerHigh]}>
        <Text style={[styles.label, { color: textColor }]}>Organization Type</Text>
        <View style={{ position: 'relative' }}>
          <TouchableOpacity
            onPress={() => {
              setShowOrgTypes((open) => !open);
              setShowCountries(false);
            }}
            style={[
              styles.selectContainer,
              { backgroundColor: inputBg, borderColor: errors.organizationType ? destructive : border },
            ]}
          >
            <Ionicons name="briefcase-outline" size={20} color={icon} style={styles.inputIcon} />
            <Text style={[styles.selectText, { color: formData.organizationType ? textColor : icon }]}>
              {ORGANIZATION_TYPES.find((t) => t.value === formData.organizationType)?.label || 'Select type'}
            </Text>
            <Ionicons name={showOrgTypes ? 'chevron-up' : 'chevron-down'} size={20} color={icon} />
          </TouchableOpacity>

          {showOrgTypes && (
            <Dropdown
              options={ORGANIZATION_TYPES.map((t) => t.label)}
              selectedValue={ORGANIZATION_TYPES.find((t) => t.value === formData.organizationType)?.label}
              onSelect={(label) => {
                const type = ORGANIZATION_TYPES.find((t) => t.label === label);
                if (type) {
                  updateField('organizationType', type.value as any);
                  setShowOrgTypes(false);
                }
              }}
            />
          )}
        </View>
        {errors.organizationType && (
          <Text style={[styles.errorText, { color: destructive }]}>{errors.organizationType}</Text>
        )}
      </View>

      <FormInput
        label="Years of Experience"
        icon="trophy-outline"
        value={formData.yearsExperience?.toString() || ''}
        onChangeText={(text) => updateField('yearsExperience', parseInt(text) || 0)}
        placeholder="5"
        keyboardType="number-pad"
        error={errors.yearsExperience}
      />

      <View style={[styles.inputGroup, showCountries ? styles.dropdownOpen : styles.dropdownLayerBase]}>
        <Text style={[styles.label, { color: textColor }]}>Countries Covered</Text>
        <View style={{ position: 'relative' }}>
          <TouchableOpacity
            onPress={() => {
              setShowCountries((open) => !open);
              setShowOrgTypes(false);
            }}
            style={[
              styles.selectContainer,
              { backgroundColor: inputBg, borderColor: errors.countriesCovered ? destructive : border },
            ]}
          >
            <Ionicons name="globe-outline" size={20} color={icon} style={styles.inputIcon} />
            <Text style={[styles.selectText, { color: formData.countriesCovered?.length ? textColor : icon }]}>
              {formData.countriesCovered?.length ? `${formData.countriesCovered.length} selected` : 'Select countries'}
            </Text>
            <Ionicons name={showCountries ? 'chevron-up' : 'chevron-down'} size={20} color={icon} />
          </TouchableOpacity>

          {showCountries && (
            <MultiSelectDropdown
              options={COUNTRIES}
              selectedValues={formData.countriesCovered || []}
              onToggle={toggleCountry}
            />
          )}
        </View>
        {errors.countriesCovered && (
          <Text style={[styles.errorText, { color: destructive }]}>{errors.countriesCovered}</Text>
        )}

        {formData.countriesCovered && formData.countriesCovered.length > 0 && (
          <View style={styles.selectedTags}>
            {formData.countriesCovered.map((country) => (
              <View key={country} style={[styles.tag, { backgroundColor: `${brand}15` }]}>
                <Text style={[styles.tagText, { color: brand }]}>{country}</Text>
                <TouchableOpacity onPress={() => toggleCountry(country)} style={styles.tagRemove}>
                  <Ionicons name="close-circle" size={16} color={brand} />
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}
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
          {loading ? 'Creating Account...' : 'Create Scout Account'}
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
  selectedTags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 12,
    paddingRight: 8,
    paddingVertical: 6,
    borderRadius: 20,
    gap: 6,
  },
  tagText: {
    fontSize: 14,
    fontWeight: '500',
  },
  tagRemove: {
    padding: 2,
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
