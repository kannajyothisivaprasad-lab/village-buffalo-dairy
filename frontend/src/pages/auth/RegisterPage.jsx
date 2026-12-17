import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ShieldAlert,
  User,
  Phone,
  Mail,
  AtSign,
  Lock,
  ShieldCheck,
  ArrowRight,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import FormAlert from '../../components/FormAlert';

export default function RegisterPage() {
  const { isAuthenticated, registrationOpen, loading, registerManager } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    fullName: '',
    mobileNumber: '',
    email: '',
    username: '',
    password: '',
    confirmPassword: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (loading) {
    return (
      <div className="min-h-screen bg-cream flex flex-col items-center justify-center p-6">
        <div className="h-12 w-12 rounded-2xl border-4 border-saffron border-t-indiaGreen animate-spin" />
        <p className="mt-4 text-sm font-semibold text-muted">Checking dairy setup status...</p>
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  if (!registrationOpen) {
    return (
      <div className="min-h-screen bg-cream flex flex-col">
        <div className="tricolor-hairline h-1.5 w-full" />
        <div className="flex flex-1 items-center justify-center p-6">
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="dairy-card max-w-lg p-8 text-center border-chakraBlue-border"
          >
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-chakraBlue-soft text-chakraBlue border border-chakraBlue-border">
              <ShieldAlert size={28} />
            </div>
            <span className="inline-block rounded-full bg-saffron-soft px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-saffron-deep">
              Access Blocked • Registration Locked
            </span>
            <h1 className="mt-3 text-xl font-bold text-ink">Milk Manager Already Registered</h1>
            <p className="mt-2 text-sm text-muted leading-relaxed">
              Public registration is permanently disabled because the authorized Dairy Head / Milk Manager account has already been created in MySQL.
            </p>
            <Link to="/login" className="btn-chakra mt-6 inline-flex">
              Go to Milk Manager Login
              <ArrowRight size={16} />
            </Link>
          </motion.div>
        </div>
      </div>
    );
  }

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const validateClient = () => {
    if (form.fullName.trim().length < 2) {
      return 'Please enter your Full Name (minimum 2 characters).';
    }
    if (!/^[6-9]\d{9}$/.test(form.mobileNumber.trim())) {
      return 'Please enter a valid 10-digit Indian mobile number.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      return 'Please enter a valid Email Address.';
    }
    if (!/^[a-zA-Z0-9._-]{3,80}$/.test(form.username.trim())) {
      return 'Username must be 3–80 characters (letters, numbers, dots, underscores, hyphens).';
    }
    if (form.password.length < 8) {
      return 'Password must be at least 8 characters long.';
    }
    if (form.password !== form.confirmPassword) {
      return 'Password and Confirm Password do not match.';
    }
    return '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const validationError = validateClient();
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      await registerManager({
        fullName: form.fullName.trim(),
        mobileNumber: form.mobileNumber.trim(),
        email: form.email.trim(),
        username: form.username.trim().toLowerCase(),
        password: form.password,
        confirmPassword: form.confirmPassword,
      });
      showToast('Milk Manager registered successfully! Please sign in on the Login page.');
      navigate('/login', {
        replace: true,
        state: {
          justRegistered: true,
          registeredUsername: form.username.trim().toLowerCase(),
        },
      });
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed. Please verify all fields.');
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
          {/* Left Visual Showcase */}
          <div className="relative hidden lg:flex lg:col-span-5 flex-col justify-between bg-cream">
            <img
              src="/images/farmer-with-buffalo.jpg"
              alt="Village Buffalo Dairy Farmer"
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/30 to-transparent p-8 flex flex-col justify-between">
              <div className="inline-flex w-fit items-center gap-2.5 rounded-full bg-white/95 px-3.5 py-1.5 shadow-sm border border-chakraBlue-border">
                <img src="/images/dairy-logo.jpg" alt="Logo" className="h-7 w-7 rounded-full object-cover" />
                <span className="text-xs font-bold text-chakraBlue">Smart Village Buffalo Dairy</span>
              </div>
              <div className="text-white space-y-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-saffron px-3 py-1 text-[11px] font-bold text-white">
                  <ShieldCheck size={13} />
                  First-Time Admin Registration
                </span>
                <h2 className="text-2xl font-bold leading-snug">
                  Create Authorized Milk Manager Account
                </h2>
                <p className="text-sm text-white/85 leading-relaxed">
                  Only one Milk Manager admin can register. Once completed, registration locks automatically and all access routes through the Manager Login page.
                </p>
              </div>
            </div>
          </div>

          {/* Right Registration Form */}
          <div className="lg:col-span-7 p-6 sm:p-9 flex flex-col justify-center">
            <div className="mb-6 flex items-center gap-3.5">
              <img
                src="/images/dairy-logo.jpg"
                alt="Buffalo Dairy Logo"
                className="h-12 w-12 rounded-2xl border border-chakraBlue-border object-cover"
              />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-chakraBlue">
                    One-Time Dairy Setup
                  </span>
                  <span className="h-1.5 w-1.5 rounded-full bg-saffron" />
                  <span className="text-xs font-semibold text-indiaGreen">Milk Manager Only</span>
                </div>
                <h1 className="text-2xl font-bold text-ink">Dairy Head Registration</h1>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <FormAlert message={error} />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="label-text">Full Name *</label>
                  <div className="relative">
                    <User size={16} className="pointer-events-none absolute left-3.5 top-3 text-chakraBlue/70" />
                    <input
                      type="text"
                      required
                      value={form.fullName}
                      onChange={handleChange('fullName')}
                      placeholder="e.g. Rameshbhai Patel"
                      className="input-field pl-10"
                    />
                  </div>
                </div>

                <div>
                  <label className="label-text">Mobile Number *</label>
                  <div className="relative">
                    <Phone size={16} className="pointer-events-none absolute left-3.5 top-3 text-indiaGreen/80" />
                    <input
                      type="tel"
                      required
                      maxLength={10}
                      value={form.mobileNumber}
                      onChange={handleChange('mobileNumber')}
                      placeholder="10-digit mobile number"
                      className="input-field pl-10"
                    />
                  </div>
                </div>

                <div>
                  <label className="label-text">Email Address *</label>
                  <div className="relative">
                    <Mail size={16} className="pointer-events-none absolute left-3.5 top-3 text-saffron-deep" />
                    <input
                      type="email"
                      required
                      value={form.email}
                      onChange={handleChange('email')}
                      placeholder="manager@villagedairy.in"
                      className="input-field pl-10"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="label-text">Username *</label>
                  <div className="relative">
                    <AtSign size={16} className="pointer-events-none absolute left-3.5 top-3 text-chakraBlue/70" />
                    <input
                      type="text"
                      required
                      autoComplete="username"
                      value={form.username}
                      onChange={handleChange('username')}
                      placeholder="Choose unique login username (e.g. ramesh.patel)"
                      className="input-field pl-10"
                    />
                  </div>
                </div>

                <div>
                  <label className="label-text">Password *</label>
                  <div className="relative">
                    <Lock size={16} className="pointer-events-none absolute left-3.5 top-3 text-muted" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={form.password}
                      onChange={handleChange('password')}
                      placeholder="Min 8 characters"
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

                <div>
                  <label className="label-text">Confirm Password *</label>
                  <div className="relative">
                    <ShieldCheck size={16} className="pointer-events-none absolute left-3.5 top-3 text-muted" />
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={form.confirmPassword}
                      onChange={handleChange('confirmPassword')}
                      placeholder="Re-enter password"
                      className="input-field pl-10 pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((s) => !s)}
                      className="absolute right-3 top-2.5 rounded-lg p-1 text-muted hover:text-ink"
                      aria-label="Toggle confirm password visibility"
                    >
                      {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>
              </div>

              <motion.button
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.99 }}
                type="submit"
                disabled={submitting}
                className="btn-green w-full py-3 text-base"
              >
                {submitting ? 'Securing Manager Account...' : 'Register Milk Manager & Lock Registration'}
                <ArrowRight size={18} />
              </motion.button>
            </form>

            <div className="mt-5 rounded-2xl border border-chakraBlue-border bg-chakraBlue-soft/60 px-4 py-3 text-xs text-chakraBlue flex items-center gap-2.5">
              <ShieldCheck size={16} className="shrink-0" />
              <span>
                You can customize your Dairy Name, Village, District, Logo, and Rate Chart inside Dairy Settings after signing in.
              </span>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
