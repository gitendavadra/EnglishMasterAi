import type { DifficultyLevel, UserRole } from '../types/models';

export interface FieldValidationResult {
  valid: boolean;
  error?: string;
}

export interface RegisterInput {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
  role: UserRole;
  college?: string;
  targetRole?: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validateEmail(email: string): FieldValidationResult {
  const normalized = normalizeEmail(email);
  if (!normalized) {
    return { valid: false, error: 'Email address is required.' };
  }
  if (!EMAIL_PATTERN.test(normalized)) {
    return { valid: false, error: 'Enter a valid email address.' };
  }
  return { valid: true };
}

export function validateFullName(fullName: string): FieldValidationResult {
  const trimmed = fullName.trim();
  if (!trimmed) {
    return { valid: false, error: 'Full name is required.' };
  }
  if (trimmed.length < 2) {
    return { valid: false, error: 'Full name must be at least 2 characters.' };
  }
  if (trimmed.length > 80) {
    return { valid: false, error: 'Full name must be 80 characters or fewer.' };
  }
  return { valid: true };
}

export function validatePassword(password: string): FieldValidationResult {
  if (!password) {
    return { valid: false, error: 'Password is required.' };
  }
  if (password.length < 8) {
    return { valid: false, error: 'Password must be at least 8 characters.' };
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return {
      valid: false,
      error: 'Password must include at least one letter and one number.',
    };
  }
  return { valid: true };
}

export function validateRegistration(
  input: RegisterInput
): Record<string, string> {
  const errors: Record<string, string> = {};

  const nameCheck = validateFullName(input.fullName);
  if (!nameCheck.valid && nameCheck.error) {
    errors.fullName = nameCheck.error;
  }

  const emailCheck = validateEmail(input.email);
  if (!emailCheck.valid && emailCheck.error) {
    errors.email = emailCheck.error;
  }

  const passwordCheck = validatePassword(input.password);
  if (!passwordCheck.valid && passwordCheck.error) {
    errors.password = passwordCheck.error;
  }

  if (!input.confirmPassword) {
    errors.confirmPassword = 'Please confirm your password.';
  } else if (input.password !== input.confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  if (input.role !== 'student' && input.role !== 'admin') {
    errors.role = 'Choose a valid account role.';
  }

  if (input.college && input.college.trim().length > 100) {
    errors.college = 'College name must be 100 characters or fewer.';
  }

  if (input.targetRole && input.targetRole.trim().length > 80) {
    errors.targetRole = 'Target role must be 80 characters or fewer.';
  }

  return errors;
}

export function validateLogin(input: LoginInput): Record<string, string> {
  const errors: Record<string, string> = {};
  const emailCheck = validateEmail(input.email);
  if (!emailCheck.valid && emailCheck.error) {
    errors.email = emailCheck.error;
  }
  if (!input.password) {
    errors.password = 'Password is required.';
  }
  return errors;
}

export function isDifficultyLevel(value: string): value is DifficultyLevel {
  return value === 'beginner' || value === 'intermediate' || value === 'advanced';
}

export function sanitizeRate(rate: number): number {
  if (!Number.isFinite(rate)) return 1.0;
  return Math.min(1.5, Math.max(0.6, Math.round(rate * 10) / 10));
}
