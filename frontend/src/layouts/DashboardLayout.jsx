import { useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  LayoutDashboard,
  Milk,
  Users,
  FileSpreadsheet,
  CalendarRange,
  Receipt,
  FileText,
  IndianRupee,
  FileCheck2,
  SlidersHorizontal,
  Package,
  Settings,
  LogOut,
  UserCircle2,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  MapPin,
  CalendarDays,
  BadgeCheck,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import Modal from '../components/Modal';
import FormAlert from '../components/FormAlert';
import api from '../services/api';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/collections', label: 'Buffalo Milk Collection', icon: Milk },
  { to: '/farmers', label: 'Farmer Management', icon: Users },
  { to: '/reports/daily', label: 'Daily Collection Report', icon: FileSpreadsheet },
  { to: '/reports/10-day', label: '10-Day Farmer Summary', icon: CalendarRange },
  { to: '/receipts/daily', label: 'Daily Receipts', icon: Receipt },
  { to: '/receipts/10-day', label: '10-Day Receipts', icon: FileText },
  { to: '/payments', label: 'Payments & Balances', icon: IndianRupee },
  { to: '/bills', label: 'Bills & Billing', icon: FileCheck2 },
  { to: '/rates', label: 'Buffalo Milk Rate Chart', icon: SlidersHorizontal },
  { to: '/products', label: 'Cattle Feed & Products', icon: Package },
  { to: '/settings', label: 'Dairy Settings', icon: Settings },
];

export default function DashboardLayout() {
  const { user, dairy, logoutManager, updateSessionData } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  const [profileForm, setProfileForm] = useState({
    fullName: user?.fullName || '',
    mobileNumber: user?.mobileNumber || '',
    email: user?.email || '',
    currentPassword: '',
    newPassword: '',
  });
  const [profileError, setProfileError] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const currentDateLabel = useMemo(() => {
    return new Date().toLocaleDateString('en-IN', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }, []);

  const openProfileModal = () => {
    setProfileForm({
      fullName: user?.fullName || '',
      mobileNumber: user?.mobileNumber || '',
      email: user?.email || '',
      currentPassword: '',
      newPassword: '',
    });
    setProfileError('');
    setProfileMenuOpen(false);
    setProfileModalOpen(true);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileError('');
    setSavingProfile(true);
    try {
      const res = await api.put('/auth/profile', profileForm);
      updateSessionData(res.data?.data || {});
      showToast('Manager profile updated successfully.');
      setProfileModalOpen(false);
    } catch (err) {
      setProfileError(err.response?.data?.message || 'Unable to update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleLogout = async () => {
    setProfileMenuOpen(false);
    await logoutManager();
    showToast('Logged out safely.');
    navigate('/login', { replace: true });
  };

  const SidebarBody = ({ mobile = false }) => (
    <div className="flex h-full flex-col bg-white border-r border-line">
      <div className="tricolor-hairline h-1 w-full shrink-0" />
      <div className="flex items-center justify-between gap-2 border-b border-line px-3.5 py-3.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={dairy?.logoUrl || '/images/dairy-logo.jpg'}
            alt="Dairy Emblem"
            className="h-10 w-10 shrink-0 rounded-xl border border-line object-cover bg-white"
          />
          {(!collapsed || mobile) && (
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-ink">{dairy?.dairyName || 'Village Dairy'}</p>
              <p className="truncate text-[11px] font-medium text-indiaGreen">
                Buffalo Dairy Portal
              </p>
            </div>
          )}
        </div>
        {!mobile ? (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-line text-muted hover:bg-cream hover:text-ink"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-muted hover:bg-cream hover:text-ink"
          >
            <X size={18} />
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => mobile && setMobileOpen(false)}
              title={collapsed && !mobile ? item.label : undefined}
              className={({ isActive }) =>
                `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-saffron-soft text-saffron-deep border border-saffron-border shadow-soft font-semibold'
                    : 'text-ink/80 hover:bg-cream hover:text-ink border border-transparent'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    size={18}
                    className={`shrink-0 ${isActive ? 'text-saffron-deep' : 'text-muted group-hover:text-ink'}`}
                  />
                  {(!collapsed || mobile) && <span className="truncate">{item.label}</span>}
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-line p-3">
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-line bg-cream px-3 py-2 text-xs font-semibold text-ink transition-colors hover:border-danger-border hover:bg-danger-soft hover:text-danger"
        >
          <LogOut size={15} />
          {(!collapsed || mobile) && <span>Logout Manager</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-cream text-ink">
      {/* Desktop Animated Sidebar */}
      <motion.aside
        animate={{ width: collapsed ? 76 : 264 }}
        transition={{ duration: 0.22, ease: 'easeInOut' }}
        className="no-print hidden lg:block shrink-0 sticky top-0 h-screen z-20"
      >
        <SidebarBody />
      </motion.aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="no-print fixed inset-0 z-40 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 bg-ink/35"
            />
            <motion.div
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: 0.22 }}
              className="relative z-10 w-72 h-full"
            >
              <SidebarBody mobile />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header */}
        <header className="no-print sticky top-0 z-10 border-b border-line bg-white/95 backdrop-blur-sm">
          <div className="tricolor-hairline h-1 w-full" />
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="inline-flex lg:hidden h-9 w-9 items-center justify-center rounded-xl border border-line text-ink hover:bg-cream"
                aria-label="Open menu"
              >
                <Menu size={19} />
              </button>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="truncate text-base font-bold text-ink sm:text-lg">
                    {dairy?.dairyName || 'Village Buffalo Dairy'}
                  </h1>
                  {dairy?.registrationCode && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-indiaGreen-border bg-indiaGreen-soft px-2.5 py-0.5 text-[11px] font-semibold text-indiaGreen">
                      <BadgeCheck size={12} />
                      Reg: {dairy.registrationCode}
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                  <span className="inline-flex items-center gap-1">
                    <MapPin size={12} className="text-saffron-deep" />
                    {dairy?.village}, {dairy?.district}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays size={12} className="text-indiaGreen" />
                    {currentDateLabel}
                  </span>
                </div>
              </div>
            </div>

            {/* Right Manager Controls */}
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => navigate('/settings')}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-line bg-white px-3 py-2 text-xs font-semibold text-ink hover:bg-cream"
              >
                <Settings size={14} className="text-muted" />
                Settings
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((v) => !v)}
                  className="flex items-center gap-2 rounded-xl border border-line bg-cream/70 px-3 py-1.5 text-left transition-colors hover:bg-saffron-soft/60"
                >
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-saffron text-white font-bold text-xs">
                    {(user?.fullName || 'M').slice(0, 1).toUpperCase()}
                  </div>
                  <div className="hidden md:block leading-tight">
                    <p className="text-xs font-bold text-ink">{user?.fullName}</p>
                    <p className="text-[11px] text-indiaGreen font-medium">Milk Manager</p>
                  </div>
                  <ChevronDown size={14} className="text-muted" />
                </button>

                <AnimatePresence>
                  {profileMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 6, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.97 }}
                      transition={{ duration: 0.15 }}
                      className="absolute right-0 mt-2 w-56 rounded-2xl border border-line bg-white p-1.5 shadow-cardHover z-30"
                    >
                      <div className="border-b border-line px-3 py-2">
                        <p className="text-xs font-bold text-ink">{user?.fullName}</p>
                        <p className="text-[11px] text-muted">@{user?.username} • {user?.mobileNumber}</p>
                      </div>
                      <button
                        type="button"
                        onClick={openProfileModal}
                        className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-ink hover:bg-cream"
                      >
                        <UserCircle2 size={15} className="text-saffron-deep" />
                        Profile & Password
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          navigate('/settings');
                        }}
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-ink hover:bg-cream"
                      >
                        <Settings size={15} className="text-indiaGreen" />
                        Dairy Settings
                      </button>
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-danger hover:bg-danger-soft"
                      >
                        <LogOut size={15} />
                        Logout
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </header>

        {/* Animated Page Outlet */}
        <main className="flex-1 p-4 sm:p-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2 }}
              className="mx-auto max-w-7xl"
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Manager Profile Modal */}
      <Modal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        title="Milk Manager Profile"
        subtitle="Update your authorized manager contact details or password"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSaveProfile} className="space-y-4">
          <FormAlert message={profileError} />
          <div>
            <label className="label-text">Manager Full Name</label>
            <input
              type="text"
              required
              value={profileForm.fullName}
              onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
              className="input-field"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text">Mobile Number</label>
              <input
                type="text"
                required
                value={profileForm.mobileNumber}
                onChange={(e) => setProfileForm({ ...profileForm, mobileNumber: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Email (Optional)</label>
              <input
                type="email"
                value={profileForm.email}
                onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                className="input-field"
              />
            </div>
          </div>
          <div className="rounded-xl border border-line bg-cream p-3.5 space-y-3">
            <p className="text-xs font-bold text-ink">Change Password (Optional)</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="label-text">Current Password</label>
                <input
                  type="password"
                  value={profileForm.currentPassword}
                  onChange={(e) => setProfileForm({ ...profileForm, currentPassword: e.target.value })}
                  className="input-field"
                  placeholder="Enter current password"
                />
              </div>
              <div>
                <label className="label-text">New Password</label>
                <input
                  type="password"
                  value={profileForm.newPassword}
                  onChange={(e) => setProfileForm({ ...profileForm, newPassword: e.target.value })}
                  className="input-field"
                  placeholder="Min 8 characters"
                />
              </div>
            </div>
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setProfileModalOpen(false)} className="btn-outline">
              Cancel
            </button>
            <button type="submit" disabled={savingProfile} className="btn-saffron">
              {savingProfile ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
