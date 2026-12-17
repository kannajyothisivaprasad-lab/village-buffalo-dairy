import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Milk,
  Sunrise,
  Sunset,
  Calculator,
  Receipt,
  Pencil,
  Trash2,
  Search,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import api from '../../services/api';
import { useToast } from '../../hooks/useToast';
import {
  calculateMilkAmountPreview,
  formatCurrency,
  formatDisplayDate,
  formatNumber,
  getTodayISO,
} from '../../utils/formatters';
import Modal from '../../components/Modal';
import ConfirmModal from '../../components/ConfirmModal';
import EmptyState from '../../components/EmptyState';
import FormAlert from '../../components/FormAlert';

export default function CollectionsPage() {
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [collections, setCollections] = useState([]);
  const [summary, setSummary] = useState({});
  const [farmers, setFarmers] = useState([]);
  const [activeChart, setActiveChart] = useState(null);
  const [loading, setLoading] = useState(true);

  const [filters, setFilters] = useState({
    date: getTodayISO(),
    shift: 'ALL',
    search: '',
  });

  // Entry Form State
  const [entry, setEntry] = useState({
    collectionDate: getTodayISO(),
    farmerCode: '',
    farmerId: '',
    farmerName: '',
    shift: new Date().getHours() < 14 ? 'MORNING' : 'EVENING',
    quantityLitres: '',
    fat: '',
    snf: '',
    cnf: '',
    rate: '90',
    notes: '',
    generateReceipt: true,
  });
  const [rateMeta, setRateMeta] = useState({
    calculationMethod: 'RATE_FAT_QTY_DIV_10',
    bonusPerLitre: 0,
    penaltyPerLitre: 0,
  });
  const [rateTouched, setRateTouched] = useState(false);
  const [entryError, setEntryError] = useState('');
  const [conflictId, setConflictId] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Authorized Correction Modal
  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadMeta = async () => {
    const [fRes, rRes] = await Promise.all([api.get('/farmers'), api.get('/rates')]);
    const activeFarmers = (fRes.data?.data?.farmers || []).filter((f) => f.is_active);
    setFarmers(activeFarmers);
    const chart = rRes.data?.data?.activeChart || null;
    setActiveChart(chart);
    if (chart) {
      setRateMeta((m) => ({
        ...m,
        calculationMethod: chart.calculation_method || 'RATE_FAT_QTY_DIV_10',
      }));
      if (!rateTouched) {
        setEntry((prev) => ({ ...prev, rate: String(chart.base_rate || 90) }));
      }
    }
  };

  const loadCollections = async (customFilters = filters) => {
    setLoading(true);
    try {
      const res = await api.get('/collections', {
        params: {
          date: customFilters.date || undefined,
          shift: customFilters.shift,
          search: customFilters.search,
        },
      });
      setCollections(res.data?.data?.collections || []);
      setSummary(res.data?.data?.summary || {});
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to load milk collections', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMeta();
    loadCollections();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-resolve rate from active chart when FAT or SNF changes
  useEffect(() => {
    if (!entry.fat || Number(entry.fat) <= 0) return;
    const timer = setTimeout(async () => {
      try {
        const res = await api.get('/rates/preview', {
          params: {
            fat: entry.fat,
            snf: entry.snf || undefined,
            quantity: entry.quantityLitres || 10,
          },
        });
        const d = res.data?.data;
        if (d) {
          setRateMeta({
            calculationMethod: d.calculationMethod,
            bonusPerLitre: d.bonusPerLitre,
            penaltyPerLitre: d.penaltyPerLitre,
          });
          if (!rateTouched) {
            setEntry((prev) => ({ ...prev, rate: String(d.rate) }));
          }
        }
      } catch {
        // fallback cleanly
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [entry.fat, entry.snf, entry.quantityLitres, rateTouched]);

  const liveAmountPreview = useMemo(() => {
    return calculateMilkAmountPreview({
      rate: entry.rate,
      fat: entry.fat,
      quantity: entry.quantityLitres,
      calculationMethod: rateMeta.calculationMethod,
      bonusPerLitre: rateMeta.bonusPerLitre,
      penaltyPerLitre: rateMeta.penaltyPerLitre,
    });
  }, [entry.rate, entry.fat, entry.quantityLitres, rateMeta]);

  const handleCodeChange = async (rawCode) => {
    const code = rawCode.toUpperCase();
    const localMatch = farmers.find((f) => f.farmer_code.toUpperCase() === code.trim());
    if (localMatch) {
      setEntry((prev) => ({
        ...prev,
        farmerCode: code,
        farmerId: String(localMatch.id),
        farmerName: localMatch.full_name,
      }));
      return;
    }
    setEntry((prev) => ({ ...prev, farmerCode: code, farmerId: '', farmerName: '' }));
  };

  const handleFarmerSelect = (farmerId) => {
    const f = farmers.find((item) => String(item.id) === String(farmerId));
    if (f) {
      setEntry((prev) => ({
        ...prev,
        farmerId: String(f.id),
        farmerCode: f.farmer_code,
        farmerName: f.full_name,
      }));
    } else {
      setEntry((prev) => ({ ...prev, farmerId: '', farmerCode: '', farmerName: '' }));
    }
  };

  const handleCreateCollection = async (e) => {
    e.preventDefault();
    setEntryError('');
    setConflictId(null);

    if (!entry.farmerId && !entry.farmerCode.trim()) {
      setEntryError('Please select a buffalo farmer or enter a valid Farmer Code.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post('/collections', {
        collectionDate: entry.collectionDate,
        farmerId: entry.farmerId ? Number(entry.farmerId) : undefined,
        farmerCode: entry.farmerCode.trim(),
        shift: entry.shift,
        quantityLitres: Number(entry.quantityLitres),
        fat: Number(entry.fat),
        snf: entry.snf !== '' ? Number(entry.snf) : null,
        cnf: entry.cnf !== '' ? Number(entry.cnf) : null,
        rate: Number(entry.rate),
        notes: entry.notes,
        generateReceipt: entry.generateReceipt,
      });

      const created = res.data?.data;
      showToast(
        created?.receiptNumber
          ? `Milk collection saved! Receipt ${created.receiptNumber} generated.`
          : 'Buffalo milk collection saved in MySQL.'
      );

      setRateTouched(false);
      setEntry((prev) => ({
        ...prev,
        farmerCode: '',
        farmerId: '',
        farmerName: '',
        quantityLitres: '',
        fat: '',
        snf: '',
        cnf: '',
        notes: '',
        rate: String(activeChart?.base_rate || 90),
      }));
      loadCollections(filters);
    } catch (err) {
      const msg = err.response?.data?.message || 'Unable to save milk collection.';
      setEntryError(msg);
      const existingId = err.response?.data?.details?.existingCollectionId;
      if (existingId) {
        setConflictId(existingId);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const openCorrectionById = async (id) => {
    try {
      const res = await api.get(`/collections/${id}`);
      const c = res.data?.data;
      if (c) {
        openEditModal(c);
      }
    } catch {
      showToast('Unable to load collection for correction.', 'error');
    }
  };

  const openEditModal = (c) => {
    setEditTarget(c);
    setEditForm({
      collectionDate: c.collection_date,
      shift: c.shift,
      quantityLitres: String(c.quantity_litres),
      fat: String(c.fat),
      snf: c.snf ?? '',
      cnf: c.cnf ?? '',
      rate: String(c.rate),
      correctionReason: '',
      notes: c.notes || '',
    });
    setEditError('');
  };

  const handleSaveCorrection = async (e) => {
    e.preventDefault();
    if (!editTarget) return;
    setEditError('');
    setSavingEdit(true);
    try {
      await api.put(`/collections/${editTarget.id}`, {
        ...editForm,
        quantityLitres: Number(editForm.quantityLitres),
        fat: Number(editForm.fat),
        snf: editForm.snf !== '' ? Number(editForm.snf) : null,
        cnf: editForm.cnf !== '' ? Number(editForm.cnf) : null,
        rate: Number(editForm.rate),
      });
      showToast('Collection corrected and recalculated on backend.');
      setEditTarget(null);
      setConflictId(null);
      setEntryError('');
      loadCollections();
    } catch (err) {
      setEditError(err.response?.data?.message || 'Correction failed.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleOpenDailyReceipt = async (collectionId) => {
    try {
      const res = await api.post('/receipts', { receiptType: 'DAILY', collectionId });
      const receiptId = res.data?.data?.id;
      if (receiptId) {
        navigate(`/receipts/daily?receiptId=${receiptId}`);
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Unable to generate receipt.', 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/collections/${deleteTarget.id}`);
      showToast('Milk collection deleted.');
      setDeleteTarget(null);
      loadCollections();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to delete entry.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-ink">Buffalo Milk Collection</h2>
          <p className="text-sm text-muted">
            Record Morning & Evening buffalo milk weigh-ins with real-time FAT rate calculation and backend verification.
          </p>
        </div>
        {activeChart && (
          <div className="rounded-xl border border-indiaGreen-border bg-indiaGreen-soft px-3.5 py-2 text-xs font-semibold text-indiaGreen">
            Active Rate Chart: {activeChart.chart_name} (Base ₹{formatNumber(activeChart.base_rate)})
          </div>
        )}
      </div>

      {/* Collection Entry Panel */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="dairy-card overflow-hidden"
      >
        <div className="grid lg:grid-cols-12">
          <form onSubmit={handleCreateCollection} className="p-5 sm:p-6 lg:col-span-8 space-y-4">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-saffron-soft text-saffron-deep">
                  <Milk size={18} />
                </span>
                <div>
                  <h3 className="text-base font-bold text-ink">New Buffalo Milk Collection Entry</h3>
                  <p className="text-xs text-muted">Formula: Amount = Rate × FAT × Quantity ÷ 10</p>
                </div>
              </div>
              <span className="rounded-full bg-cream border border-line px-3 py-1 text-xs font-bold text-ink">
                Milk Type: Buffalo
              </span>
            </div>

            <FormAlert message={entryError} />
            {conflictId && (
              <div className="flex items-center justify-between rounded-xl border border-saffron-border bg-saffron-soft px-4 py-2.5 text-xs">
                <span className="flex items-center gap-2 font-medium text-saffron-deep">
                  <AlertTriangle size={15} /> Need to update the existing shift record?
                </span>
                <button
                  type="button"
                  onClick={() => openCorrectionById(conflictId)}
                  className="btn-saffron px-3 py-1.5 text-xs"
                >
                  Open Authorized Correction
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="label-text">Collection Date *</label>
                <input
                  type="date"
                  required
                  value={entry.collectionDate}
                  onChange={(e) => setEntry({ ...entry, collectionDate: e.target.value })}
                  className="input-field"
                />
              </div>

              <div>
                <label className="label-text">Milk Shift *</label>
                <div className="grid grid-cols-2 gap-2">
                  {['MORNING', 'EVENING'].map((shiftOpt) => (
                    <button
                      key={shiftOpt}
                      type="button"
                      onClick={() => setEntry({ ...entry, shift: shiftOpt })}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-bold transition-colors ${
                        entry.shift === shiftOpt
                          ? shiftOpt === 'MORNING'
                            ? 'border-saffron bg-saffron text-white'
                            : 'border-indiaGreen bg-indiaGreen text-white'
                          : 'border-line bg-white text-ink hover:bg-cream'
                      }`}
                    >
                      {shiftOpt === 'MORNING' ? <Sunrise size={14} /> : <Sunset size={14} />}
                      {shiftOpt}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="label-text">Quick Farmer Select</label>
                <select
                  value={entry.farmerId}
                  onChange={(e) => handleFarmerSelect(e.target.value)}
                  className="input-field"
                >
                  <option value="">-- Choose Farmer --</option>
                  {farmers.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.farmer_code} — {f.full_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="label-text">Farmer Code *</label>
                <input
                  type="text"
                  required
                  value={entry.farmerCode}
                  onChange={(e) => handleCodeChange(e.target.value)}
                  placeholder="Type Farmer Code e.g. FRM-101"
                  className="input-field font-semibold"
                />
              </div>
              <div>
                <label className="label-text">Retrieved Farmer Name</label>
                <input
                  type="text"
                  readOnly
                  value={entry.farmerName || 'Auto-filled from Farmer Code'}
                  className={`input-field bg-cream ${
                    entry.farmerName ? 'font-bold text-indiaGreen' : 'text-muted'
                  }`}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
              <div>
                <label className="label-text">Quantity (Litres) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={entry.quantityLitres}
                  onChange={(e) => setEntry({ ...entry, quantityLitres: e.target.value })}
                  placeholder="13.00"
                  className="input-field font-semibold"
                />
              </div>
              <div>
                <label className="label-text">FAT (%) *</label>
                <input
                  type="number"
                  step="0.1"
                  min="1"
                  max="15"
                  required
                  value={entry.fat}
                  onChange={(e) => setEntry({ ...entry, fat: e.target.value })}
                  placeholder="7.5"
                  className="input-field font-semibold"
                />
              </div>
              <div>
                <label className="label-text">SNF (Optional)</label>
                <input
                  type="number"
                  step="0.01"
                  value={entry.snf}
                  onChange={(e) => setEntry({ ...entry, snf: e.target.value })}
                  placeholder="9.0"
                  className="input-field"
                />
              </div>
              <div>
                <label className="label-text">CNF (Optional)</label>
                <input
                  type="number"
                  step="0.01"
                  value={entry.cnf}
                  onChange={(e) => setEntry({ ...entry, cnf: e.target.value })}
                  placeholder="Optional"
                  className="input-field"
                />
              </div>
              <div>
                <label className="label-text">Rate (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={entry.rate}
                  onChange={(e) => {
                    setRateTouched(true);
                    setEntry({ ...entry, rate: e.target.value });
                  }}
                  className="input-field font-semibold"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="flex items-center gap-2 text-xs font-medium text-ink">
                <input
                  type="checkbox"
                  checked={entry.generateReceipt}
                  onChange={(e) => setEntry({ ...entry, generateReceipt: e.target.checked })}
                  className="h-4 w-4 accent-indiaGreen"
                />
                Automatically generate Daily Receipt upon saving
              </label>

              <motion.button
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.99 }}
                type="submit"
                disabled={submitting}
                className="btn-green px-6"
              >
                <CheckCircle2 size={17} />
                {submitting ? 'Saving Collection...' : 'Save Milk Collection'}
              </motion.button>
            </div>
          </form>

          {/* Live Calculation Preview Panel */}
          <div className="border-t lg:border-t-0 lg:border-l border-line bg-cream/70 p-5 sm:p-6 lg:col-span-4 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold text-ink">
                <Calculator size={17} className="text-saffron-deep" />
                Live Amount Calculation
              </div>

              <div className="rounded-2xl border border-indiaGreen-border bg-white p-4 shadow-soft">
                <p className="text-xs font-semibold uppercase text-muted">Total Payable Preview</p>
                <p className="mt-1 text-3xl font-extrabold text-indiaGreen">
                  {formatCurrency(liveAmountPreview)}
                </p>
                <div className="mt-3 border-t border-line pt-2.5 text-xs text-muted space-y-1">
                  <p>
                    Method:{' '}
                    <span className="font-semibold text-ink">
                      {rateMeta.calculationMethod === 'PER_LITRE_STEP'
                        ? 'Rate × Quantity'
                        : 'Rate × FAT × Quantity ÷ 10'}
                    </span>
                  </p>
                  {rateMeta.calculationMethod !== 'PER_LITRE_STEP' && (
                    <p className="font-mono text-[11px] text-saffron-deep">
                      {entry.rate || 0} × {entry.fat || 0} × {entry.quantityLitres || 0} ÷ 10 ={' '}
                      {formatCurrency(liveAmountPreview)}
                    </p>
                  )}
                  {(rateMeta.bonusPerLitre > 0 || rateMeta.penaltyPerLitre > 0) && (
                    <p className="text-[11px] text-ink">
                      Bonus: +₹{formatNumber(rateMeta.bonusPerLitre)}/L • Penalty: -₹
                      {formatNumber(rateMeta.penaltyPerLitre)}/L
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-white">
              <img
                src="/images/milk-testing-equipment.jpg"
                alt="Digital Milk FAT Analyzer"
                className="h-32 w-full object-cover"
              />
              <p className="px-3 py-2 text-[11px] text-muted">
                Backend verifies & recalculates DECIMAL precision on save. Duplicate entries per shift are blocked.
              </p>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Collection Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="dairy-card p-3.5">
          <p className="text-[11px] font-semibold uppercase text-muted">Total Entries</p>
          <p className="mt-1 text-xl font-bold text-ink">{summary.totalEntries || 0}</p>
        </div>
        <div className="dairy-card p-3.5">
          <p className="text-[11px] font-semibold uppercase text-muted">Total Litres</p>
          <p className="mt-1 text-xl font-bold text-saffron-deep">{formatNumber(summary.totalLitres)} L</p>
        </div>
        <div className="dairy-card p-3.5">
          <p className="text-[11px] font-semibold uppercase text-muted">Average FAT</p>
          <p className="mt-1 text-xl font-bold text-ink">{formatNumber(summary.avgFat)} %</p>
        </div>
        <div className="dairy-card p-3.5">
          <p className="text-[11px] font-semibold uppercase text-muted">Total Amount</p>
          <p className="mt-1 text-xl font-bold text-indiaGreen">{formatCurrency(summary.totalAmount)}</p>
        </div>
        <div className="dairy-card p-3.5">
          <p className="text-[11px] font-semibold uppercase text-muted">Morning Milk</p>
          <p className="mt-1 text-xl font-bold text-ink">{formatNumber(summary.morningLitres)} L</p>
        </div>
        <div className="dairy-card p-3.5">
          <p className="text-[11px] font-semibold uppercase text-muted">Evening Milk</p>
          <p className="mt-1 text-xl font-bold text-ink">{formatNumber(summary.eveningLitres)} L</p>
        </div>
      </div>

      {/* Filters & Collection Table */}
      <div className="dairy-card p-4 flex flex-wrap items-end gap-3">
        <div>
          <label className="label-text">Filter Date (Clear for All)</label>
          <input
            type="date"
            value={filters.date}
            onChange={(e) => {
              const next = { ...filters, date: e.target.value };
              setFilters(next);
              loadCollections(next);
            }}
            className="input-field"
          />
        </div>
        <div>
          <label className="label-text">Shift</label>
          <select
            value={filters.shift}
            onChange={(e) => {
              const next = { ...filters, shift: e.target.value };
              setFilters(next);
              loadCollections(next);
            }}
            className="input-field"
          >
            <option value="ALL">All Shifts</option>
            <option value="MORNING">Morning</option>
            <option value="EVENING">Evening</option>
          </select>
        </div>
        <div className="flex-1 min-w-[200px]">
          <label className="label-text">Search Farmer</label>
          <div className="relative">
            <Search size={15} className="absolute left-3.5 top-3 text-muted" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
              placeholder="Code, Name or Mobile..."
              className="input-field pl-9"
            />
          </div>
        </div>
        <button type="button" onClick={() => loadCollections(filters)} className="btn-saffron">
          Apply
        </button>
        <button
          type="button"
          onClick={() => {
            const reset = { date: '', shift: 'ALL', search: '' };
            setFilters(reset);
            loadCollections(reset);
          }}
          className="btn-outline"
        >
          Show All Dates
        </button>
      </div>

      {!loading && collections.length === 0 ? (
        <EmptyState
          image="/images/milk-cans-pouring.jpg"
          title="No Milk Collections for Selected Filter"
          description="Use the form above to record morning or evening buffalo milk entries, or click 'Show All Dates'."
        />
      ) : (
        <div className="dairy-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-cream border-b border-line text-xs uppercase text-muted">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Farmer</th>
                  <th className="px-4 py-3">Shift</th>
                  <th className="px-4 py-3 text-right">Qty (L)</th>
                  <th className="px-4 py-3 text-right">FAT %</th>
                  <th className="px-4 py-3 text-right">SNF / CNF</th>
                  <th className="px-4 py-3 text-right">Rate</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {collections.map((c) => (
                  <tr key={c.id} className="hover:bg-cream/60">
                    <td className="px-4 py-3 text-xs text-muted">
                      {formatDisplayDate(c.collection_date)}
                      {Boolean(c.is_corrected) && (
                        <span className="ml-1.5 rounded bg-saffron-soft px-1.5 py-0.5 text-[10px] font-bold text-saffron-deep">
                          Corrected
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-ink">{c.farmer_name}</p>
                      <p className="text-xs text-muted">{c.farmer_code}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          c.shift === 'MORNING'
                            ? 'bg-saffron-soft text-saffron-deep'
                            : 'bg-indiaGreen-soft text-indiaGreen'
                        }`}
                      >
                        {c.shift}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">{formatNumber(c.quantity_litres)}</td>
                    <td className="px-4 py-3 text-right">{formatNumber(c.fat)}</td>
                    <td className="px-4 py-3 text-right text-xs text-muted">
                      {c.snf !== null ? formatNumber(c.snf) : '—'} / {c.cnf !== null ? formatNumber(c.cnf) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right">{formatCurrency(c.rate)}</td>
                    <td className="px-4 py-3 text-right font-bold text-indiaGreen">
                      {formatCurrency(c.total_amount)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenDailyReceipt(c.id)}
                          className="rounded-lg border border-line p-1.5 text-indiaGreen hover:bg-indiaGreen-soft"
                          title="View / Print Daily Receipt"
                        >
                          <Receipt size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(c)}
                          className="rounded-lg border border-line p-1.5 text-saffron-deep hover:bg-saffron-soft"
                          title="Authorized Correction"
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(c)}
                          className="rounded-lg border border-line p-1.5 text-danger hover:bg-danger-soft"
                          title="Delete Entry"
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

      {/* Authorized Correction Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={`Authorized Collection Correction (${editTarget?.farmer_code || ''})`}
        subtitle="Changes are logged in audit_logs and recalculated on backend."
      >
        <form onSubmit={handleSaveCorrection} className="space-y-4">
          <FormAlert message={editError} />
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label-text">Date</label>
              <input
                type="date"
                required
                value={editForm.collectionDate || ''}
                onChange={(e) => setEditForm({ ...editForm, collectionDate: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Shift</label>
              <select
                value={editForm.shift || 'MORNING'}
                onChange={(e) => setEditForm({ ...editForm, shift: e.target.value })}
                className="input-field"
              >
                <option value="MORNING">MORNING</option>
                <option value="EVENING">EVENING</option>
              </select>
            </div>
            <div>
              <label className="label-text">Quantity (Litres)</label>
              <input
                type="number"
                step="0.01"
                required
                value={editForm.quantityLitres || ''}
                onChange={(e) => setEditForm({ ...editForm, quantityLitres: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">FAT (%)</label>
              <input
                type="number"
                step="0.1"
                required
                value={editForm.fat || ''}
                onChange={(e) => setEditForm({ ...editForm, fat: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">SNF (Optional)</label>
              <input
                type="number"
                step="0.01"
                value={editForm.snf ?? ''}
                onChange={(e) => setEditForm({ ...editForm, snf: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Rate (₹)</label>
              <input
                type="number"
                step="0.01"
                required
                value={editForm.rate || ''}
                onChange={(e) => setEditForm({ ...editForm, rate: e.target.value })}
                className="input-field"
              />
            </div>
          </div>

          <div className="rounded-xl border border-indiaGreen-border bg-indiaGreen-soft p-3 text-sm font-bold text-indiaGreen">
            Recalculated Preview:{' '}
            {formatCurrency(
              calculateMilkAmountPreview({
                rate: editForm.rate,
                fat: editForm.fat,
                quantity: editForm.quantityLitres,
              })
            )}
          </div>

          <div>
            <label className="label-text">Authorized Correction Reason *</label>
            <input
              type="text"
              required
              value={editForm.correctionReason || ''}
              onChange={(e) => setEditForm({ ...editForm, correctionReason: e.target.value })}
              placeholder="e.g. Digital analyzer re-test FAT reading"
              className="input-field"
            />
          </div>

          <div className="flex justify-end gap-2.5">
            <button type="button" onClick={() => setEditTarget(null)} className="btn-outline">
              Cancel
            </button>
            <button type="submit" disabled={savingEdit} className="btn-saffron">
              {savingEdit ? 'Updating...' : 'Apply Authorized Correction'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Milk Collection"
        confirmLabel="Delete Entry"
        message={
          deleteTarget
            ? `Delete ${deleteTarget.shift} milk collection for ${deleteTarget.farmer_name} (${formatNumber(deleteTarget.quantity_litres)}L) on ${formatDisplayDate(deleteTarget.collection_date)}?`
            : ''
        }
      />
    </div>
  );
}
