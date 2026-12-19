import type {
  AccessContext,
  AuthSession,
  PublicUser,
  User,
  UserPreferences,
} from '../types/models';
import {
  createId,
  generateSalt,
  hashPassword,
  verifyPassword,
} from '../utils/crypto';
import {
  normalizeEmail,
  sanitizeRate,
  validateLogin,
  validateRegistration,
  type LoginInput,
  type RegisterInput,
} from '../utils/validation';
import {
  createEmptyProgress,
  sessionRepo,
  storageService,
  userAccountRepo,
} from './storage';

/**
 * Local demo authentication service.
 *
 * IMPORTANT: This is demo auth stored in browser localStorage with Web Crypto
 * PBKDF2 hashing. It is NOT production-secure. A production deployment must
 * authenticate users on a backend server with HttpOnly sessions and server-side
 * password hashing (Argon2/bcrypt/scrypt).
 */

const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  theme: 'system',
  difficulty: 'intermediate',
  ttsVoiceURI: null,
  ttsRate: 1.0,
  ttsMuted: false,
};

export class AuthError extends Error {
  public readonly fieldErrors?: Record<string, string>;

  constructor(message: string, fieldErrors?: Record<string, string>) {
    super(message);
    this.name = 'AuthError';
    this.fieldErrors = fieldErrors;
  }
}

export function stripUserSecrets(user: User): PublicUser {
  const { passwordHash: _hash, passwordSalt: _salt, ...safeUser } = user;
  return safeUser;
}

function buildSession(user: User): AuthSession {
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_DURATION_MS);
  return {
    userId: user.id,
    email: user.email,
    role: user.role,
    issuedAt: now.toISOString(),
    expiresAt: expires.toISOString(),
  };
}

export function toAccessContext(user: PublicUser): AccessContext {
  return {
    userId: user.id,
    role: user.role,
  };
}

export const authService = {
  async register(input: RegisterInput): Promise<PublicUser> {
    const fieldErrors = validateRegistration(input);
    if (Object.keys(fieldErrors).length > 0) {
      throw new AuthError(
        'Please fix the highlighted fields before continuing.',
        fieldErrors
      );
    }

    const email = normalizeEmail(input.email);
    const existing = userAccountRepo.findByEmail(email);
    if (existing) {
      throw new AuthError('An account with this email already exists.', {
        email: 'This email is already registered. Try signing in instead.',
      });
    }

    const now = new Date().toISOString();
    const userId = createId('usr');
    const passwordSalt = generateSalt();
    const passwordHash = await hashPassword(input.password, passwordSalt);

    const user: User = {
      id: userId,
      userId,
      fullName: input.fullName.trim(),
      email,
      passwordHash,
      passwordSalt,
      role: input.role,
      college: input.college?.trim() || undefined,
      targetRole: input.targetRole?.trim() || undefined,
      preferences: { ...DEFAULT_USER_PREFERENCES },
      createdAt: now,
      updatedAt: now,
    };

    userAccountRepo.create(user);
    const ctx: AccessContext = { userId: user.id, role: user.role };
    storageService.progress.save(ctx, createEmptyProgress(user.id));

    sessionRepo.set(buildSession(user));
    return stripUserSecrets(user);
  },

  async login(input: LoginInput): Promise<PublicUser> {
    const fieldErrors = validateLogin(input);
    if (Object.keys(fieldErrors).length > 0) {
      throw new AuthError(
        'Please enter your email and password.',
        fieldErrors
      );
    }

    const email = normalizeEmail(input.email);
    const user = userAccountRepo.findByEmail(email);
    if (!user) {
      throw new AuthError('Invalid email or password.');
    }

    const matches = await verifyPassword(
      input.password,
      user.passwordSalt,
      user.passwordHash
    );
    if (!matches) {
      throw new AuthError('Invalid email or password.');
    }

    sessionRepo.set(buildSession(user));
    return stripUserSecrets(user);
  },

  logout(): void {
    sessionRepo.set(null);
  },

  getCurrentSession(): AuthSession | null {
    return sessionRepo.get();
  },

  getCurrentUser(): PublicUser | null {
    const session = sessionRepo.get();
    if (!session) return null;
    const user = userAccountRepo.findById(session.userId);
    if (!user) {
      sessionRepo.set(null);
      return null;
    }
    return stripUserSecrets(user);
  },

  updateProfile(
    userId: string,
    patch: { fullName?: string; college?: string; targetRole?: string }
  ): PublicUser {
    const current = userAccountRepo.findById(userId);
    if (!current) {
      throw new AuthError('Account could not be found.');
    }

    const nextName = patch.fullName !== undefined ? patch.fullName.trim() : current.fullName;
    if (nextName.length < 2 || nextName.length > 80) {
      throw new AuthError('Full name must be between 2 and 80 characters.', {
        fullName: 'Full name must be between 2 and 80 characters.',
      });
    }

    const updated: User = {
      ...current,
      fullName: nextName,
      college: patch.college !== undefined ? patch.college.trim() || undefined : current.college,
      targetRole:
        patch.targetRole !== undefined
          ? patch.targetRole.trim() || undefined
          : current.targetRole,
      updatedAt: new Date().toISOString(),
    };

    const ctx: AccessContext = { userId: current.id, role: current.role };
    return stripUserSecrets(userAccountRepo.update(ctx, updated));
  },

  updatePreferences(
    userId: string,
    patch: Partial<UserPreferences>
  ): PublicUser {
    const current = userAccountRepo.findById(userId);
    if (!current) {
      throw new AuthError('Account could not be found.');
    }

    const nextPreferences: UserPreferences = {
      ...current.preferences,
      ...patch,
      ttsRate:
        patch.ttsRate !== undefined
          ? sanitizeRate(patch.ttsRate)
          : current.preferences.ttsRate,
    };

    const updated: User = {
      ...current,
      preferences: nextPreferences,
      updatedAt: new Date().toISOString(),
    };

    const ctx: AccessContext = { userId: current.id, role: current.role };
    return stripUserSecrets(userAccountRepo.update(ctx, updated));
  },
};
