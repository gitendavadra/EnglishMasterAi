import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AppLayout } from './components/AppLayout';
import { ThemeProvider } from './hooks/useTheme';
import { AuthProvider } from './hooks/useAuth';
import { LandingPage } from './pages/LandingPage';
import { RegisterPage } from './pages/RegisterPage';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { ConversationPage } from './pages/ConversationPage';
import { InterviewPage } from './pages/InterviewPage';
import { TechnicalSpeakingPage } from './pages/TechnicalSpeakingPage';
import { FeedbackPage } from './pages/FeedbackPage';
import { HistoryPage } from './pages/HistoryPage';
import { SettingsPage } from './pages/SettingsPage';

function WorkspaceRoute({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute>
      <AppLayout>{children}</AppLayout>
    </ProtectedRoute>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              {/* Public routes */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/login" element={<LoginPage />} />

              {/* Protected workspace routes */}
              <Route
                path="/dashboard"
                element={
                  <WorkspaceRoute>
                    <DashboardPage />
                  </WorkspaceRoute>
                }
              />
              <Route
                path="/conversation"
                element={
                  <WorkspaceRoute>
                    <ConversationPage />
                  </WorkspaceRoute>
                }
              />
              <Route
                path="/interview"
                element={
                  <WorkspaceRoute>
                    <InterviewPage />
                  </WorkspaceRoute>
                }
              />
              <Route
                path="/technical"
                element={
                  <WorkspaceRoute>
                    <TechnicalSpeakingPage />
                  </WorkspaceRoute>
                }
              />
              <Route
                path="/feedback"
                element={
                  <WorkspaceRoute>
                    <FeedbackPage />
                  </WorkspaceRoute>
                }
              />
              <Route
                path="/history"
                element={
                  <WorkspaceRoute>
                    <HistoryPage />
                  </WorkspaceRoute>
                }
              />
              <Route
                path="/settings"
                element={
                  <WorkspaceRoute>
                    <SettingsPage />
                  </WorkspaceRoute>
                }
              />

              {/* Fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
