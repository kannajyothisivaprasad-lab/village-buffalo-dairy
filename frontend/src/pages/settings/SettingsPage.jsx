import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Settings, Upload, ShieldCheck, SlidersHorizontal, Save, History } from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import FormAlert from '../../components/FormAlert';

export default function SettingsPage() {
  const { updateSessionData } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState('DAIRY');
  const [form, setForm] = useState({
    dairyName: '',
    registrationCode: '',
    village: '',
    district: '',
    state: '',
    address: '',
    contactNumber: '',
    email: '',
    logoUrl: '/images/dairy-logo.jpg',
    receiptPrefix: 'RCP',
    receiptFooter: '',
    defaultReceiptFormat: '80MM',
    showSnfOnReceipt: true,
    showCnfOnReceipt: true,
    financialYearStart: '',
    financialYearEnd: '',
    currencySymbol: '₹',
  });
  const [auditLogs, setAuditLogs] = useState([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const loadSettings = async () => {
    const [sRes, aRes] = await Promise.all([api.get('/settings'), api.get('/settings/audit-logs')]);
    const d = sRes.data?.data;
    if (d) {
      setForm({
        dairyName: d.dairy_name || '',
        registrationCode: d.registration_code || '',
        village: d.village || '',
        district: d.district || '',
        state: d.state || '',
        address: d.address || '',
        contactNumber: d.contact_number || '',
        email: d.email || '',
        logoUrl: d.logo_url || '/images/dairy-logo.jpg',
        receiptPrefix: d.receipt_prefix || 'RCP',
        receiptFooter: d.receipt_footer || '',
        defaultReceiptFormat: d.default_receipt_format || '80MM',
        showSnfOnReceipt: Boolean(d.show_snf_on_receipt),
        showCnfOnReceipt: Boolean(d.show_cnf_on_receipt),
        financialYearStart: d.financial_year_start || '',
        financialYearEnd: d.financial_year_end || '',
        currencySymbol: d.currency_symbol || '₹',
      });
    }
    setAuditLogs(aRes.data?.data || []);
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const res = await api.put('/settings', form);
      const updated = res.data?.data;
      if (updated) {
        updateSessionData({
          dairy: {
            id: updated.id,
            dairyName: updated.dairy_name,
            registrationCode: updated.registration_code,
            village: updated.village,
            district: updated.district,
            state: updated.state,
            address: updated.address,
            contactNumber: updated.contact_number,
            logoUrl: updated.logo_url,
            receiptPrefix: updated.receipt_prefix,
            receiptFooter: updated.receipt_footer,
            defaultReceiptFormat: updated.default_receipt_format,
            showSnfOnReceipt: Boolean(updated.show_snf_on_receipt),
            showCnfOnReceipt: Boolean(updated.show_cnf_on_receipt),
            currencySymbol: updated.currency_symbol,
          },
        });
      }
      showToast('Dairy settings updated successfully.');
      loadSettings();
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to save dairy settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    try {
      const fd = new FormData();
      fd.append('logo', file);
      const res = await api.post('/settings/logo', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const logoUrl = res.data?.data?.logoUrl;
      if (logoUrl) {
        setForm((p) => ({ ...p, logoUrl }));
        updateSessionData({ dairy: { logoUrl } });
        showToast('Dairy logo uploaded.');
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to upload logo.', 'error');
    } finally {
      setUploadingLogo(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-ink">Dairy Settings & Security Logs</h2>
          <p className="text-sm text-muted">
            Configure dairy branding, registration details, receipt formatting, financial year, and inspect audit trails.
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/rates" className="btn-outline">
            <SlidersHorizontal size={16} /> Rate Chart Settings
          </Link>
        </div>
      </div>

      {/* Tabs */}
      <div className="inline-flex rounded-2xl border border-line bg-white p-1.5 shadow-soft">
        <button
          type="button"
          onClick={() => setTab('DAIRY')}
          className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
            tab === 'DAIRY' ? 'bg-saffron text-white' : 'text-muted hover:text-ink'
          }`}
        >
          <Settings size={14} /> Dairy & Receipt Settings
        </button>
        <button
          type="button"
          onClick={() => setTab('AUDIT')}
          className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
            tab === 'AUDIT' ? 'bg-indiaGreen text-white' : 'text-muted hover:text-ink'
          }`}
        >
          <History size={14} /> Manager Audit Logs ({auditLogs.length})
        </button>
      </div>

      {tab === 'DAIRY' ? (
        <form onSubmit={handleSave} className="dairy-card p-6 space-y-6">
          <FormAlert message={error} />

          {/* Dairy Logo Upload */}
          <div className="flex flex-wrap items-center gap-5 rounded-2xl border border-line bg-cream/60 p-4">
            <img
              src={form.logoUrl || '/images/dairy-logo.jpg'}
              alt="Dairy Logo"
              className="h-20 w-20 rounded-2xl border border-line bg-white object-cover"
            />
            <div className="space-y-2">
              <p className="text-sm font-bold text-ink">Dairy Logo & Seal</p>
              <p className="text-xs text-muted">Appears on the sidebar, Daily 80mm/A5 receipts, 10-Day receipts, and Bills.</p>
              <label className="btn-outline inline-flex cursor-pointer text-xs py-2">
                <Upload size={14} />
                {uploadingLogo ? 'Uploading...' : 'Upload Custom Logo (PNG/JPG)'}
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleLogoUpload} className="hidden" />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="label-text">Dairy Name *</label>
              <input
                type="text"
                required
                value={form.dairyName}
                onChange={(e) => setForm({ ...form, dairyName: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Registration Code</label>
              <input
                type="text"
                value={form.registrationCode}
                onChange={(e) => setForm({ ...form, registrationCode: e.target.value })}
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
              <label className="label-text">District *</label>
              <input
                type="text"
                required
                value={form.district}
                onChange={(e) => setForm({ ...form, district: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">State *</label>
              <input
                type="text"
                required
                value={form.state}
                onChange={(e) => setForm({ ...form, state: e.target.value })}
                className="input-field"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="label-text">Address</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Contact Number *</label>
              <input
                type="tel"
                required
                value={form.contactNumber}
                onChange={(e) => setForm({ ...form, contactNumber: e.target.value })}
                className="input-field"
              />
            </div>
          </div>

          {/* Receipt & Financial Year Settings */}
          <div className="border-t border-line pt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="label-text">Receipt Prefix</label>
              <input
                type="text"
                value={form.receiptPrefix}
                onChange={(e) => setForm({ ...form, receiptPrefix: e.target.value.toUpperCase() })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Default Receipt Format</label>
              <select
                value={form.defaultReceiptFormat}
                onChange={(e) => setForm({ ...form, defaultReceiptFormat: e.target.value })}
                className="input-field"
              >
                <option value="80MM">80mm Thermal Roll</option>
                <option value="A5">A5 Printable Sheet</option>
              </select>
            </div>
            <div>
              <label className="label-text">Currency Symbol</label>
              <input
                type="text"
                value={form.currencySymbol}
                onChange={(e) => setForm({ ...form, currencySymbol: e.target.value })}
                className="input-field"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="label-text">Receipt Footer Message</label>
              <input
                type="text"
                value={form.receiptFooter}
                onChange={(e) => setForm({ ...form, receiptFooter: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Financial Year Start</label>
              <input
                type="date"
                value={form.financialYearStart}
                onChange={(e) => setForm({ ...form, financialYearStart: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Financial Year End</label>
              <input
                type="date"
                value={form.financialYearEnd}
                onChange={(e) => setForm({ ...form, financialYearEnd: e.target.value })}
                className="input-field"
              />
            </div>
            <div className="flex flex-col justify-center gap-2 pt-2">
              <label className="flex items-center gap-2 text-xs font-semibold text-ink">
                <input
                  type="checkbox"
                  checked={form.showSnfOnReceipt}
                  onChange={(e) => setForm({ ...form, showSnfOnReceipt: e.target.checked })}
                  className="h-4 w-4 accent-indiaGreen"
                />
                Show SNF on Receipts
              </label>
              <label className="flex items-center gap-2 text-xs font-semibold text-ink">
                <input
                  type="checkbox"
                  checked={form.showCnfOnReceipt}
                  onChange={(e) => setForm({ ...form, showCnfOnReceipt: e.target.checked })}
                  className="h-4 w-4 accent-indiaGreen"
                />
                Show CNF on Receipts
              </label>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button type="submit" disabled={saving} className="btn-green px-6">
              <Save size={16} />
              {saving ? 'Saving Settings...' : 'Save Dairy Settings'}
            </button>
          </div>
        </form>
      ) : (
        <div className="dairy-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck size={18} className="text-indiaGreen" />
            <h3 className="text-base font-bold text-ink">Milk Manager Audit Trail</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-cream border-b border-line text-[11px] uppercase text-muted">
                <tr>
                  <th className="px-3 py-2.5">Timestamp</th>
                  <th className="px-3 py-2.5">Action</th>
                  <th className="px-3 py-2.5">Manager</th>
                  <th className="px-3 py-2.5">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-cream/50">
                    <td className="px-3 py-2.5 text-xs text-muted whitespace-nowrap">{log.created_at}</td>
                    <td className="px-3 py-2.5">
                      <span className="rounded-lg bg-saffron-soft px-2 py-0.5 text-[11px] font-bold text-saffron-deep">
                        {log.action}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-xs font-semibold">{log.manager_name || 'System'}</td>
                    <td className="px-3 py-2.5 text-xs text-ink">{log.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
