import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { ToastProvider } from './hooks/useToast';
import ProtectedRoute from './routes/ProtectedRoute';
import DashboardLayout from './layouts/DashboardLayout';

import LoginPage from './pages/auth/LoginPage';
import RegisterPage from './pages/auth/RegisterPage';
import DashboardPage from './pages/dashboard/DashboardPage';
import FarmersPage from './pages/farmers/FarmersPage';
import FarmerProfilePage from './pages/farmers/FarmerProfilePage';
import CollectionsPage from './pages/collections/CollectionsPage';
import RatesPage from './pages/rates/RatesPage';
import DailyReportPage from './pages/reports/DailyReportPage';
import TenDaySummaryPage from './pages/reports/TenDaySummaryPage';
import DailyReceiptsPage from './pages/receipts/DailyReceiptsPage';
import TenDayReceiptsPage from './pages/receipts/TenDayReceiptsPage';
import PaymentsPage from './pages/payments/PaymentsPage';
import BillsPage from './pages/bills/BillsPage';
import ProductsPage from './pages/products/ProductsPage';
import SettingsPage from './pages/settings/SettingsPage';

function RootRedirect() {
  const { isAuthenticated, loading, registrationOpen } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-cream flex flex-col items-center justify-center p-6">
        <div className="h-12 w-12 rounded-2xl border-4 border-saffron border-t-indiaGreen animate-spin" />
        <p className="mt-4 text-sm font-semibold text-muted">Loading Smart Village Buffalo Dairy...</p>
      </div>
    );
  }
  if (isAuthenticated) return <Navigate to="/dashboard" replace />;
  return <Navigate to={registrationOpen ? '/register' : '/login'} replace />;
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <ToastProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<RootRedirect />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />

              <Route element={<ProtectedRoute />}>
                <Route element={<DashboardLayout />}>
                  <Route path="/dashboard" element={<DashboardPage />} />
                  <Route path="/collections" element={<CollectionsPage />} />
                  <Route path="/farmers" element={<FarmersPage />} />
                  <Route path="/farmers/:id" element={<FarmerProfilePage />} />
                  <Route path="/reports/daily" element={<DailyReportPage />} />
                  <Route path="/reports/10-day" element={<TenDaySummaryPage />} />
                  <Route path="/receipts/daily" element={<DailyReceiptsPage />} />
                  <Route path="/receipts/10-day" element={<TenDayReceiptsPage />} />
                  <Route path="/payments" element={<PaymentsPage />} />
                  <Route path="/bills" element={<BillsPage />} />
                  <Route path="/rates" element={<RatesPage />} />
                  <Route path="/products" element={<ProductsPage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                </Route>
              </Route>

              <Route path="*" element={<RootRedirect />} />
            </Routes>
          </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
    </MotionConfig>
  );
}
