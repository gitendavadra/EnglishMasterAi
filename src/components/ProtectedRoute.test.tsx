import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from '../hooks/useTheme';
import { AuthProvider } from '../hooks/useAuth';
import { ProtectedRoute } from './ProtectedRoute';
import { authService } from '../services/auth';
import { setStorageAdapter, type KeyValueStore } from '../services/storage';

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

function renderWithAuth(initialEntry = '/dashboard') {
  return render(
    <ThemeProvider>
      <AuthProvider>
        <MemoryRouter initialEntries={[initialEntry]}>
          <Routes>
            <Route path="/login" element={<div>Login Screen</div>} />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <div>Secret Dashboard</div>
                </ProtectedRoute>
              }
            />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

describe('ProtectedRoute', () => {
  beforeEach(() => {
    setStorageAdapter(createMemoryStore());
  });

  it('redirects unauthenticated users to /login', async () => {
    renderWithAuth('/dashboard');
    expect(await screen.findByText('Login Screen')).toBeInTheDocument();
  });

  it('renders protected content for authenticated users', async () => {
    await authService.register({
      fullName: 'Kiran Das',
      email: 'kiran@college.edu',
      password: 'Password1',
      confirmPassword: 'Password1',
      role: 'student',
    });

    renderWithAuth('/dashboard');
    expect(await screen.findByText('Secret Dashboard')).toBeInTheDocument();
  });
});
