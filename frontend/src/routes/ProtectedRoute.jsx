import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

export default function ProtectedRoute() {
  const { isAuthenticated, loading, registrationOpen } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-cream flex flex-col items-center justify-center p-6">
        <div className="h-12 w-12 rounded-2xl border-4 border-saffron border-t-indiaGreen animate-spin" />
        <p className="mt-4 text-sm font-semibold text-muted">Loading Village Buffalo Dairy Portal...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to={registrationOpen ? '/register' : '/login'} replace />;
  }

  return <Outlet />;
}
