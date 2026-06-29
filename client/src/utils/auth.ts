import { RegisterPlayerData, RegisterScoutData } from '@/types/auth';

export interface ValidationErrors {
  [key: string]: string;
}

export const validateCity = (city: string): string | null => {
  if (!city.trim()) {
    return 'City is required';
  }
  if (city.trim().length < 2) {
    return 'City name must be at least 2 characters';
  }
  if (city.trim().length > 100) {
    return 'City name is too long';
  }
  // Allow letters, spaces, hyphens, apostrophes (for cities like Al-Qahira, O'Fallon)
  // Includes Arabic characters for Egyptian cities
  if (!/^[a-zA-Z\u0600-\u06FF\s'-]+$/.test(city.trim())) {
    return 'City name contains invalid characters';
  }
  return null;
};

export const validateEmail = (email: string): string | null => {
  if (!email.trim()) {
    return 'Email is required';
  }
  if (!/\S+@\S+\.\S+/.test(email)) {
    return 'Email is invalid';
  }
  return null;
};

export const validatePassword = (password: string): string | null => {
  if (!password) {
    return 'Password is required';
  }
  if (password.length < 8) {
    return 'Password must be at least 8 characters';
  }
  return null;
};

export const validatePasswordMatch = (password: string, confirmPassword: string): string | null => {
  if (password !== confirmPassword) {
    return 'Passwords do not match';
  }
  return null;
};

export const validatePlayerForm = (
  formData: Partial<RegisterPlayerData>,
  confirmPassword: string,
): ValidationErrors => {
  const errors: ValidationErrors = {};

  if (!formData.fullName?.trim()) {
    errors.fullName = 'Full name is required';
  }

  const emailError = validateEmail(formData.email || '');
  if (emailError) errors.email = emailError;

  const passwordError = validatePassword(formData.password || '');
  if (passwordError) errors.password = passwordError;

  const passwordMatchError = validatePasswordMatch(formData.password || '', confirmPassword);
  if (passwordMatchError) errors.confirmPassword = passwordMatchError;

  if (!formData.dateOfBirth) {
    errors.dateOfBirth = 'Date of birth is required';
  }

  if (!formData.position) {
    errors.position = 'Position is required';
  }

  if (!formData.nationality?.trim()) {
    errors.nationality = 'Nationality is required';
  }

  const cityError = validateCity(formData.city || '');
  if (cityError) errors.city = cityError;

  if (!formData.country?.trim()) {
    errors.country = 'Country is required';
  }

  return errors;
};

export const validateScoutForm = (formData: Partial<RegisterScoutData>, confirmPassword: string): ValidationErrors => {
  const errors: ValidationErrors = {};

  if (!formData.fullName?.trim()) {
    errors.fullName = 'Full name is required';
  }

  const emailError = validateEmail(formData.email || '');
  if (emailError) errors.email = emailError;

  const passwordError = validatePassword(formData.password || '');
  if (passwordError) errors.password = passwordError;

  const passwordMatchError = validatePasswordMatch(formData.password || '', confirmPassword);
  if (passwordMatchError) errors.confirmPassword = passwordMatchError;

  if (!formData.organization?.trim()) {
    errors.organization = 'Organization is required';
  }

  if (!formData.organizationType) {
    errors.organizationType = 'Organization type is required';
  }

  if (!formData.yearsExperience || formData.yearsExperience < 0) {
    errors.yearsExperience = 'Years of experience is required';
  }

  if (!formData.countriesCovered || formData.countriesCovered.length === 0) {
    errors.countriesCovered = 'Select at least one country';
  }

  return errors;
};

export const validateLoginForm = (email: string, password: string): ValidationErrors => {
  const errors: ValidationErrors = {};

  const emailError = validateEmail(email);
  if (emailError) errors.email = emailError;

  if (!password) {
    errors.password = 'Password is required';
  } else if (password.length < 6) {
    errors.password = 'Password must be at least 6 characters';
  }

  return errors;
};
