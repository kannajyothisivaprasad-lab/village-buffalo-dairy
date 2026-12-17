import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Plus, Search, Eye, Pencil, Trash2, Users, Phone, MapPin } from 'lucide-react';
import api from '../../services/api';
import { useToast } from '../../hooks/useToast';
import { formatCurrency, formatNumber } from '../../utils/formatters';
import Modal from '../../components/Modal';
import ConfirmModal from '../../components/ConfirmModal';
import EmptyState from '../../components/EmptyState';
import FormAlert from '../../components/FormAlert';
import { TableSkeleton } from '../../components/SkeletonLoader';

const EMPTY_FARMER = {
  firstName: '',
  lastName: '',
  farmerCode: '',
  mobileNumber: '',
  village: '',
  address: '',
  shiftAvailability: 'BOTH',
  aadhaarNumber: '',
  bankAccountNumber: '',
  ifscCode: '',
  bankName: '',
  email: '',
  openingBalance: '0.00',
  isActive: true,
};

export default function FarmersPage() {
  const { showToast } = useToast();
  const [farmers, setFarmers] = useState([]);
  const [villages, setVillages] = useState([]);
  const [summary, setSummary] = useState({});
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [villageFilter, setVillageFilter] = useState('ALL');
  const [shiftFilter, setShiftFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingFarmer, setEditingFarmer] = useState(null);
  const [form, setForm] = useState(EMPTY_FARMER);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadFarmers = async () => {
    setLoading(true);
    try {
      const res = await api.get('/farmers', {
        params: { search, village: villageFilter, availability: shiftFilter, status: statusFilter },
      });
      setFarmers(res.data?.data?.farmers || []);
      setVillages(res.data?.data?.villages || []);
      setSummary(res.data?.data?.summary || {});
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to load farmers', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFarmers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [villageFilter, shiftFilter, statusFilter]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    loadFarmers();
  };

  const openAddModal = () => {
    setEditingFarmer(null);
    setForm(EMPTY_FARMER);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (f) => {
    setEditingFarmer(f);
    setForm({
      firstName: f.first_name || '',
      lastName: f.last_name || '',
      farmerCode: f.farmer_code || '',
      mobileNumber: f.mobile_number || '',
      village: f.village || '',
      address: f.address || '',
      shiftAvailability: f.shift_availability || 'BOTH',
      aadhaarNumber: f.aadhaar_number || '',
      bankAccountNumber: f.bank_account_number || '',
      ifscCode: f.ifsc_code || '',
      bankName: f.bank_name || '',
      email: f.email || '',
      openingBalance: String(f.opening_balance ?? 0),
      isActive: Boolean(f.is_active),
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const payload = {
        ...form,
        openingBalance: Number(form.openingBalance || 0),
      };
      if (editingFarmer) {
        await api.put(`/farmers/${editingFarmer.id}`, payload);
        showToast('Farmer record updated successfully.');
      } else {
        await api.post('/farmers', payload);
        showToast('New buffalo farmer added successfully.');
      }
      setModalOpen(false);
      loadFarmers();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Unable to save farmer record.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await api.delete(`/farmers/${deleteTarget.id}`);
      showToast(res.data?.message || 'Farmer removed.');
      setDeleteTarget(null);
      loadFarmers();
    } catch (err) {
      showToast(err.response?.data?.message || 'Delete failed.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-ink">Buffalo Farmer Management</h2>
          <p className="text-sm text-muted">
            Register and manage village buffalo milk suppliers (managed centrally by the Milk Manager; no farmer logins).
          </p>
        </div>
        <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} onClick={openAddModal} className="btn-saffron">
          <Plus size={17} />
          Add Buffalo Farmer
        </motion.button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <div className="dairy-card p-4">
          <p className="text-xs font-semibold uppercase text-muted">Total Suppliers</p>
          <p className="mt-1 text-2xl font-bold text-ink">{summary.totalCount || 0}</p>
        </div>
        <div className="dairy-card p-4">
          <p className="text-xs font-semibold uppercase text-muted">Active Farmers</p>
          <p className="mt-1 text-2xl font-bold text-indiaGreen">{summary.activeCount || 0}</p>
        </div>
        <div className="dairy-card p-4">
          <p className="text-xs font-semibold uppercase text-muted">Total Milk Supplied</p>
          <p className="mt-1 text-2xl font-bold text-saffron-deep">{formatNumber(summary.totalLitres)} L</p>
        </div>
        <div className="dairy-card p-4">
          <p className="text-xs font-semibold uppercase text-muted">Pending Farmer Dues</p>
          <p className="mt-1 text-2xl font-bold text-ink">{formatCurrency(summary.totalPendingBalance)}</p>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <form onSubmit={handleSearchSubmit} className="dairy-card p-4 grid grid-cols-1 gap-3 md:grid-cols-12">
        <div className="relative md:col-span-5">
          <Search size={16} className="absolute left-3.5 top-3 text-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Farmer Code, Name, Mobile, or Village..."
            className="input-field pl-10"
          />
        </div>
        <div className="md:col-span-2">
          <select value={villageFilter} onChange={(e) => setVillageFilter(e.target.value)} className="input-field">
            <option value="ALL">All Villages</option>
            {villages.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-2">
          <select value={shiftFilter} onChange={(e) => setShiftFilter(e.target.value)} className="input-field">
            <option value="ALL">All Shifts</option>
            <option value="BOTH">Morning & Evening</option>
            <option value="MORNING">Morning Only</option>
            <option value="EVENING">Evening Only</option>
          </select>
        </div>
        <div className="md:col-span-2">
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-field">
            <option value="ALL">All Status</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>
        </div>
        <button type="submit" className="btn-green md:col-span-1">
          Search
        </button>
      </form>

      {/* Table */}
      {loading ? (
        <TableSkeleton rows={6} cols={7} />
      ) : farmers.length === 0 ? (
        <EmptyState
          image="/images/farmer-with-buffalo.jpg"
          title="No Buffalo Farmers Found"
          description="Add your village buffalo milk suppliers with unique farmer codes to start recording collections."
          action={
            <button type="button" onClick={openAddModal} className="btn-saffron">
              <Plus size={16} /> Register First Farmer
            </button>
          }
        />
      ) : (
        <div className="dairy-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-cream border-b border-line text-xs uppercase text-muted">
                <tr>
                  <th className="px-4 py-3">Farmer Code</th>
                  <th className="px-4 py-3">Farmer & Village</th>
                  <th className="px-4 py-3">Milk / Shift</th>
                  <th className="px-4 py-3 text-right">Milk Supplied</th>
                  <th className="px-4 py-3 text-right">Total Earnings</th>
                  <th className="px-4 py-3 text-right">Pending Balance</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {farmers.map((f) => (
                  <tr key={f.id} className="hover:bg-cream/60 transition-colors">
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1 rounded-lg border border-saffron-border bg-saffron-soft px-2.5 py-1 text-xs font-bold text-saffron-deep">
                        {f.farmer_code}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <Link to={`/farmers/${f.id}`} className="font-bold text-ink hover:text-saffron-deep">
                        {f.full_name}
                      </Link>
                      <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-muted">
                        <span className="inline-flex items-center gap-1">
                          <Phone size={11} /> {f.mobile_number}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin size={11} /> {f.village}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-block rounded-full bg-indiaGreen-soft px-2.5 py-0.5 text-[11px] font-semibold text-indiaGreen">
                        Buffalo • {f.shift_availability}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-medium">{formatNumber(f.total_litres)} L</td>
                    <td className="px-4 py-3 text-right font-semibold text-indiaGreen">
                      {formatCurrency(f.milk_earnings)}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-ink">
                      {formatCurrency(f.remaining_balance)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <Link
                          to={`/farmers/${f.id}`}
                          className="rounded-lg border border-line p-1.5 text-ink hover:bg-cream"
                          title="View Profile & History"
                        >
                          <Eye size={15} />
                        </Link>
                        <button
                          type="button"
                          onClick={() => openEditModal(f)}
                          className="rounded-lg border border-line p-1.5 text-saffron-deep hover:bg-saffron-soft"
                          title="Edit Farmer"
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(f)}
                          className="rounded-lg border border-line p-1.5 text-danger hover:bg-danger-soft"
                          title="Delete Farmer"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Farmer Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingFarmer ? `Edit Farmer (${editingFarmer.farmer_code})` : 'Register Buffalo Milk Farmer'}
        subtitle="Unique farmer code required. Milk type is fixed to Buffalo."
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <FormAlert message={formError} />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="label-text">Farmer Code *</label>
              <input
                type="text"
                required
                value={form.farmerCode}
                onChange={(e) => setForm({ ...form, farmerCode: e.target.value.toUpperCase() })}
                placeholder="e.g. FRM-107"
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">First Name *</label>
              <input
                type="text"
                required
                value={form.firstName}
                onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Last Name *</label>
              <input
                type="text"
                required
                value={form.lastName}
                onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                className="input-field"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="label-text">Mobile Number *</label>
              <input
                type="tel"
                required
                value={form.mobileNumber}
                onChange={(e) => setForm({ ...form, mobileNumber: e.target.value })}
                placeholder="10-digit mobile"
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Village *</label>
              <input
                type="text"
                required
                value={form.village}
                onChange={(e) => setForm({ ...form, village: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Milk Type</label>
              <input type="text" value="Buffalo" disabled className="input-field bg-cream font-semibold text-indiaGreen" />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="label-text">Morning / Evening Availability</label>
              <select
                value={form.shiftAvailability}
                onChange={(e) => setForm({ ...form, shiftAvailability: e.target.value })}
                className="input-field"
              >
                <option value="BOTH">Both (Morning & Evening)</option>
                <option value="MORNING">Morning Only</option>
                <option value="EVENING">Evening Only</option>
              </select>
            </div>
            <div>
              <label className="label-text">Opening Balance (₹)</label>
              <input
                type="number"
                step="0.01"
                value={form.openingBalance}
                onChange={(e) => setForm({ ...form, openingBalance: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Email (Optional)</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="input-field"
              />
            </div>
          </div>

          <div>
            <label className="label-text">Address</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="House / Ward / Faliya address"
              className="input-field"
            />
          </div>

          <div className="rounded-2xl border border-line bg-cream/60 p-4 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wide text-muted flex items-center gap-1.5">
              <Users size={14} /> Optional KYC & Bank Details (for UPI / Bank Transfers)
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="label-text">Aadhaar Number (12 digits)</label>
                <input
                  type="text"
                  maxLength={12}
                  value={form.aadhaarNumber}
                  onChange={(e) => setForm({ ...form, aadhaarNumber: e.target.value })}
                  placeholder="Optional"
                  className="input-field"
                />
              </div>
              <div>
                <label className="label-text">Bank Name</label>
                <input
                  type="text"
                  value={form.bankName}
                  onChange={(e) => setForm({ ...form, bankName: e.target.value })}
                  placeholder="e.g. State Bank of India"
                  className="input-field"
                />
              </div>
              <div>
                <label className="label-text">Bank Account Number</label>
                <input
                  type="text"
                  value={form.bankAccountNumber}
                  onChange={(e) => setForm({ ...form, bankAccountNumber: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="label-text">IFSC Code</label>
                <input
                  type="text"
                  value={form.ifscCode}
                  onChange={(e) => setForm({ ...form, ifscCode: e.target.value.toUpperCase() })}
                  className="input-field"
                />
              </div>
            </div>
          </div>

          {editingFarmer && (
            <label className="flex items-center gap-2 text-sm font-medium text-ink">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                className="h-4 w-4 accent-indiaGreen"
              />
              Farmer is currently active for milk collection
            </label>
          )}

          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-outline">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-saffron">
              {saving ? 'Saving...' : editingFarmer ? 'Update Farmer' : 'Save Farmer'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteConfirm}
        loading={deleting}
        title="Delete Buffalo Farmer"
        confirmLabel="Yes, Remove Farmer"
        message={
          deleteTarget
            ? `Are you sure you want to delete ${deleteTarget.full_name} (${deleteTarget.farmer_code})? If they have existing collections or payments, their historical ledger will be safely preserved.`
            : ''
        }
      />
    </div>
  );
}
