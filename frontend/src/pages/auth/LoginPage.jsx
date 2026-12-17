import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Lock, User, ShieldCheck, ArrowRight, Eye, EyeOff, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import FormAlert from '../../components/FormAlert';

export default function LoginPage() {
  const { isAuthenticated, registrationOpen, loading, loginManager } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const justRegistered = Boolean(location.state?.justRegistered);
  const prefilledUsername = location.state?.registeredUsername || '';

  const [form, setForm] = useState({
    username: prefilledUsername,
    password: '',
    rememberMe: true,
  });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (loading) {
    return (
      <div className="min-h-screen bg-cream flex flex-col items-center justify-center p-6">
        <div className="h-12 w-12 rounded-2xl border-4 border-saffron border-t-indiaGreen animate-spin" />
        <p className="mt-4 text-sm font-semibold text-muted">Verifying dairy session...</p>
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  // First-time application flow: Registration must occur before Login
  if (registrationOpen) {
    return <Navigate to="/register" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.username.trim() || !form.password) {
      setError('Please enter your authorized Milk Manager username/mobile and password.');
      return;
    }
    setSubmitting(true);
    try {
      await loginManager({
        username: form.username.trim(),
        password: form.password,
        rememberMe: form.rememberMe,
      });
      showToast('Welcome back to your Smart Village Buffalo Dairy Dashboard.');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid username or password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-cream flex flex-col">
      <div className="tricolor-hairline h-1.5 w-full" />
      <div className="flex flex-1 items-center justify-center p-4 sm:p-8">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="grid w-full max-w-5xl overflow-hidden rounded-3xl border border-line bg-white shadow-cardHover lg:grid-cols-12"
        >
          {/* Visual Hero Column */}
          <div className="relative hidden lg:block lg:col-span-6 bg-cream">
            <img
              src="/images/village-dairy-hero.jpg"
              alt="Indian Village Buffalo Milk Collection Centre"
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-ink/80 via-ink/25 to-transparent p-8 flex flex-col justify-between">
              <div className="inline-flex w-fit items-center gap-2.5 rounded-full bg-white/95 px-3.5 py-1.5 shadow-sm border border-chakraBlue-border">
                <img src="/images/dairy-logo.jpg" alt="Logo" className="h-7 w-7 rounded-full object-cover" />
                <span className="text-xs font-bold text-chakraBlue">Smart Village Buffalo Dairy</span>
              </div>
              <div className="text-white">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-indiaGreen px-3 py-1 text-[11px] font-semibold">
                  <ShieldCheck size={13} />
                  Authorized Milk Manager Portal
                </span>
                <h2 className="mt-3 text-2xl font-bold leading-snug">
                  Pure Buffalo Milk Collection, Fair FAT Pricing & Transparent Farmer Settlements
                </h2>
                <p className="mt-2 text-sm text-white/85">
                  Manage daily morning & evening milk entries, 10-day summaries, thermal receipts, cattle feed inventory, and farmer payouts from one village centre.
                </p>
              </div>
            </div>
          </div>

          {/* Login Form Column */}
          <div className="lg:col-span-6 p-6 sm:p-10 flex flex-col justify-center">
            <div className="mb-6 flex items-center gap-3.5">
              <img
                src="/images/dairy-logo.jpg"
                alt="Buffalo Dairy Emblem"
                className="h-12 w-12 rounded-2xl border border-chakraBlue-border object-cover"
              />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-indiaGreen">
                    Dairy Head Sign In
                  </span>
                  <span className="h-1.5 w-1.5 rounded-full bg-chakraBlue" />
                  <span className="text-[11px] font-semibold text-chakraBlue">Secured</span>
                </div>
                <h1 className="text-2xl font-bold text-ink">Milk Manager Login</h1>
              </div>
            </div>

            {justRegistered && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                className="mb-4 flex items-start gap-2.5 rounded-xl border border-indiaGreen-border bg-indiaGreen-soft px-3.5 py-3 text-xs font-medium text-indiaGreen"
              >
                <CheckCircle2 size={17} className="mt-0.5 shrink-0" />
                <span>
                  Registration successful! Your Milk Manager account has been saved in MySQL and public registration is now permanently locked. Please sign in below.
                </span>
              </motion.div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <FormAlert message={error} />

              <div>
                <label className="label-text">Username or Mobile Number</label>
                <div className="relative">
                  <User size={17} className="pointer-events-none absolute left-3.5 top-3 text-chakraBlue/75" />
                  <input
                    type="text"
                    autoComplete="username"
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                    placeholder="Enter manager username or mobile"
                    className="input-field pl-10"
                  />
                </div>
              </div>

              <div>
                <label className="label-text">Password</label>
                <div className="relative">
                  <Lock size={17} className="pointer-events-none absolute left-3.5 top-3 text-muted" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder="Enter your password"
                    className="input-field pl-10 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-3 top-2.5 rounded-lg p-1 text-muted hover:text-ink"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-0.5">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.rememberMe}
                    onChange={(e) => setForm({ ...form, rememberMe: e.target.checked })}
                    className="h-4 w-4 rounded accent-chakraBlue"
                  />
                  Remember me on this device
                </label>
                <span className="text-[11px] font-semibold text-chakraBlue">
                  JWT + HTTP-only Cookie
                </span>
              </div>

              <motion.button
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.99 }}
                type="submit"
                disabled={submitting}
                className="btn-saffron w-full py-3 text-base"
              >
                {submitting ? 'Verifying Credentials...' : 'Sign In to Dairy Dashboard'}
                <ArrowRight size={18} />
              </motion.button>
            </form>

            <div className="mt-6 rounded-2xl border border-chakraBlue-border bg-chakraBlue-soft/50 p-4">
              <div className="flex items-start gap-2.5 text-xs text-chakraBlue">
                <ShieldCheck size={16} className="mt-0.5 shrink-0 text-indiaGreen" />
                <span>
                  Authorized manager access only. Public registration is permanently locked for this dairy collection centre.
                </span>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
