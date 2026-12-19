import { describe, expect, it } from 'vitest';
import {
  sanitizeRate,
  validateEmail,
  validateLogin,
  validatePassword,
  validateRegistration,
} from './validation';

describe('validation utilities', () => {
  it('validates email addresses', () => {
    expect(validateEmail('').valid).toBe(false);
    expect(validateEmail('not-an-email').valid).toBe(false);
    expect(validateEmail(' Student@College.EDU ').valid).toBe(true);
  });

  it('enforces password strength rules', () => {
    expect(validatePassword('short1').valid).toBe(false);
    expect(validatePassword('onlyletters').valid).toBe(false);
    expect(validatePassword('12345678').valid).toBe(false);
    expect(validatePassword('StrongPass1').valid).toBe(true);
  });

  it('validates full registration payload and confirmPassword mismatch', () => {
    const errors = validateRegistration({
      fullName: 'A',
      email: 'bad',
      password: 'Password1',
      confirmPassword: 'Password2',
      role: 'student',
    });
    expect(errors.fullName).toBeDefined();
    expect(errors.email).toBeDefined();
    expect(errors.confirmPassword).toBeDefined();
  });

  it('validates login inputs', () => {
    expect(validateLogin({ email: '', password: '' })).toEqual({
      email: 'Email address is required.',
      password: 'Password is required.',
    });
    expect(
      validateLogin({ email: 'user@example.com', password: 'secret' })
    ).toEqual({});
  });

  it('clamps speech playback rate between 0.6 and 1.5', () => {
    expect(sanitizeRate(0.2)).toBe(0.6);
    expect(sanitizeRate(2.8)).toBe(1.5);
    expect(sanitizeRate(Number.NaN)).toBe(1.0);
    expect(sanitizeRate(1.24)).toBe(1.2);
  });
});
