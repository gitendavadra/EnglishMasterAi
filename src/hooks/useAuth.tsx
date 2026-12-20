import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { PublicUser, UserPreferences } from '../types/models';
import { authService } from '../services/auth';
import { storageService } from '../services/storage';
import type { LoginInput, RegisterInput } from '../utils/validation';
import { useTheme } from './useTheme';

interface AuthContextValue {
  user: PublicUser | null;
  isLoading: boolean;
  register: (input: RegisterInput) => Promise<PublicUser>;
  login: (input: LoginInput) => Promise<PublicUser>;
  logout: () => void;
  updateProfile: (patch: {
    fullName?: string;
    college?: string;
    targetRole?: string;
  }) => PublicUser;
  updatePreferences: (patch: Partial<UserPreferences>) => PublicUser;
  deleteMyData: (options?: { deleteAccount?: boolean }) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { theme, setTheme } = useTheme();
  const [user, setUser] = useState<PublicUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    try {
      const current = authService.getCurrentUser();
      setUser(current);
      if (current?.preferences.theme) {
        setTheme(current.preferences.theme);
      }
    } finally {
      setIsLoading(false);
    }
  }, [setTheme]);

  const register = useCallback(
    async (input: RegisterInput): Promise<PublicUser> => {
      const created = await authService.register(input);
      const synced =
        theme !== created.preferences.theme
          ? authService.updatePreferences(created.id, { theme })
          : created;
      setUser(synced);
      return synced;
    },
    [theme]
  );

  const login = useCallback(
    async (input: LoginInput): Promise<PublicUser> => {
      const loggedIn = await authService.login(input);
      setUser(loggedIn);
      if (loggedIn.preferences.theme) {
        setTheme(loggedIn.preferences.theme);
      }
      return loggedIn;
    },
    [setTheme]
  );

  const logout = useCallback(() => {
    authService.logout();
    setUser(null);
  }, []);

  const updateProfile = useCallback(
    (patch: { fullName?: string; college?: string; targetRole?: string }) => {
      if (!user) throw new Error('You must be signed in to update your profile.');
      const updated = authService.updateProfile(user.id, patch);
      setUser(updated);
      return updated;
    },
    [user]
  );

  const updatePreferences = useCallback(
    (patch: Partial<UserPreferences>) => {
      if (!user) {
        throw new Error('You must be signed in to update preferences.');
      }
      const updated = authService.updatePreferences(user.id, patch);
      setUser(updated);
      if (patch.theme) {
        setTheme(patch.theme);
      }
      return updated;
    },
    [user, setTheme]
  );

  const deleteMyData = useCallback(
    (options?: { deleteAccount?: boolean }) => {
      if (!user) return;
      storageService.deleteUserData(
        { userId: user.id, role: user.role },
        user.id,
        options
      );
      if (options?.deleteAccount) {
        authService.logout();
        setUser(null);
      }
    },
    [user]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      register,
      login,
      logout,
      updateProfile,
      updatePreferences,
      deleteMyData,
    }),
    [
      user,
      isLoading,
      register,
      login,
      logout,
      updateProfile,
      updatePreferences,
      deleteMyData,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider.');
  }
  return ctx;
}
