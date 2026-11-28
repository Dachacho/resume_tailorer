import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './providers/auth-provider'
import { ThemeProvider } from './providers/theme-provider'
import { AppShell } from './components/layout/app-shell'
import { ProtectedRoute } from './components/protected-route'
import { HomePage } from './pages/home-page'
import { LoginPage } from './pages/login-page'
import { AuthCallbackPage } from './pages/auth-callback-page'
import { DashboardPage } from './pages/dashboard-page'
import { HistoryPage } from './pages/history-page'
import { HistoryDetailPage } from './pages/history-detail-page'
import { PricingPage } from './pages/pricing-page'
import { NotFoundPage } from './pages/not-found-page'

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<AppShell />}>
              <Route index element={<HomePage />} />
              <Route path="login" element={<LoginPage />} />
              <Route path="auth/callback" element={<AuthCallbackPage />} />
              <Route path="pricing" element={<PricingPage />} />
              <Route element={<ProtectedRoute />}>
                <Route path="dashboard" element={<DashboardPage />} />
                <Route path="history" element={<HistoryPage />} />
                <Route path="history/:id" element={<HistoryDetailPage />} />
              </Route>
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  )
}
