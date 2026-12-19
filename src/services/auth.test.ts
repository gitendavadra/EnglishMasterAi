import { beforeEach, describe, expect, it } from 'vitest';
import { AuthError, authService } from './auth';
import { setStorageAdapter, userAccountRepo, type KeyValueStore } from './storage';

function createMemoryStore(): KeyValueStore {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

describe('authService (demo Web Crypto auth)', () => {
  beforeEach(() => {
    setStorageAdapter(createMemoryStore());
  });

  it('registers a user with salted PBKDF2 hash and never stores plaintext password', async () => {
    const publicUser = await authService.register({
      fullName: 'Priya Nair',
      email: 'priya@college.edu',
      password: 'Password123',
      confirmPassword: 'Password123',
      role: 'student',
      college: 'NIT Trichy',
      targetRole: 'Software Engineer',
    });

    expect(publicUser.email).toBe('priya@college.edu');
    expect('passwordHash' in publicUser).toBe(false);

    const stored = userAccountRepo.findByEmail('priya@college.edu');
    expect(stored).not.toBeNull();
    expect(stored?.passwordHash).not.toBe('Password123');
    expect(stored?.passwordSalt.length).toBeGreaterThanOrEqual(16);
  });

  it('rejects duplicate registration emails', async () => {
    await authService.register({
      fullName: 'Priya Nair',
      email: 'priya@college.edu',
      password: 'Password123',
      confirmPassword: 'Password123',
      role: 'student',
    });

    await expect(
      authService.register({
        fullName: 'Another User',
        email: 'PRIYA@college.edu',
        password: 'Password456',
        confirmPassword: 'Password456',
        role: 'student',
      })
    ).rejects.toThrow(AuthError);
  });

  it('logs in with valid password and rejects invalid password', async () => {
    await authService.register({
      fullName: 'Arjun Mehta',
      email: 'arjun@college.edu',
      password: 'ValidPass9',
      confirmPassword: 'ValidPass9',
      role: 'student',
    });
    authService.logout();
    expect(authService.getCurrentUser()).toBeNull();

    await expect(
      authService.login({ email: 'arjun@college.edu', password: 'WrongPass1' })
    ).rejects.toThrow('Invalid email or password.');

    const loggedIn = await authService.login({
      email: 'arjun@college.edu',
      password: 'ValidPass9',
    });
    expect(loggedIn.fullName).toBe('Arjun Mehta');
    expect(authService.getCurrentUser()?.id).toBe(loggedIn.id);
  });

  it('updates profile and preferences safely', async () => {
    const created = await authService.register({
      fullName: 'Neha Rao',
      email: 'neha@college.edu',
      password: 'Password1',
      confirmPassword: 'Password1',
      role: 'student',
    });

    const updatedProfile = authService.updateProfile(created.id, {
      fullName: 'Neha S. Rao',
      targetRole: 'Data Analyst',
    });
    expect(updatedProfile.fullName).toBe('Neha S. Rao');
    expect(updatedProfile.targetRole).toBe('Data Analyst');

    const updatedPrefs = authService.updatePreferences(created.id, {
      theme: 'dark',
      difficulty: 'advanced',
      ttsRate: 2.5,
    });
    expect(updatedPrefs.preferences.theme).toBe('dark');
    expect(updatedPrefs.preferences.difficulty).toBe('advanced');
    expect(updatedPrefs.preferences.ttsRate).toBe(1.5);
  });
});
