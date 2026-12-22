import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { useAuth } from './context/AuthContext';
import { AccountsPage } from './pages/AccountsPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { BrandKnowledgePage } from './pages/BrandKnowledgePage';
import { CartsPage } from './pages/CartsPage';
import { InboxPage } from './pages/InboxPage';
import { IntegrationPage } from './pages/IntegrationPage';
import { LoginPage } from './pages/LoginPage';
import { SequencesPage } from './pages/SequencesPage';
import { SettingsPage } from './pages/SettingsPage';
import { SitesPage } from './pages/SitesPage';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--pw-bg)]">
        <div className="flex flex-col items-center gap-2 text-xs font-medium text-[var(--pw-muted)]">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-[var(--pw-border)] border-t-[var(--pw-accent)]" />
          <span>Loading workspace...</span>
        </div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route index element={<AnalyticsPage />} />
        <Route path="inbox" element={<InboxPage />} />
        <Route path="carts" element={<CartsPage />} />
        <Route path="sites" element={<SitesPage />} />
        <Route path="accounts" element={<AccountsPage />} />
        <Route path="sequences" element={<SequencesPage />} />
        <Route path="knowledge" element={<BrandKnowledgePage />} />
        <Route path="integration" element={<IntegrationPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
    </Routes>
  );
}
