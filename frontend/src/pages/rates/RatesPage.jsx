import { useEffect, useState } from 'react';
import { Plus, SlidersHorizontal, CheckCircle2, Trash2, Calculator } from 'lucide-react';
import api from '../../services/api';
import { useToast } from '../../hooks/useToast';
import { formatCurrency, formatDisplayDate, formatNumber, getTodayISO } from '../../utils/formatters';
import Modal from '../../components/Modal';
import FormAlert from '../../components/FormAlert';

const DEFAULT_CHART_FORM = {
  chartName: '',
  calculationMethod: 'RATE_FAT_QTY_DIV_10',
  baseRate: '90.00',
  minFat: '5.00',
  maxFat: '12.00',
  standardSnf: '9.00',
  snfBonusPerStep: '0.00',
  snfPenaltyPerStep: '0.00',
  highFatBonus: '0.00',
  highFatThreshold: '8.50',
  lowFatPenalty: '0.00',
  lowFatThreshold: '5.50',
  effectiveDate: getTodayISO(),
  isActive: true,
  notes: '',
  steps: [
    { fatFrom: '5.00', fatTo: '5.99', snfFrom: '8.20', snfTo: '9.50', rateValue: '86.00', bonusAmount: '0.00', penaltyAmount: '0.00' },
    { fatFrom: '6.00', fatTo: '6.99', snfFrom: '8.50', snfTo: '9.80', rateValue: '88.00', bonusAmount: '0.00', penaltyAmount: '0.00' },
    { fatFrom: '7.00', fatTo: '7.99', snfFrom: '8.50', snfTo: '10.00', rateValue: '90.00', bonusAmount: '0.00', penaltyAmount: '0.00' },
    { fatFrom: '8.00', fatTo: '11.50', snfFrom: '8.80', snfTo: '10.50', rateValue: '92.00', bonusAmount: '0.00', penaltyAmount: '0.00' },
  ],
};

export default function RatesPage() {
  const { showToast } = useToast();
  const [activeChart, setActiveChart] = useState(null);
  const [charts, setCharts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [previewInputs, setPreviewInputs] = useState({ fat: '7.5', snf: '9.0', quantity: '13' });
  const [previewResult, setPreviewResult] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingChart, setEditingChart] = useState(null);
  const [form, setForm] = useState(DEFAULT_CHART_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadCharts = async () => {
    setLoading(true);
    try {
      const res = await api.get('/rates');
      setActiveChart(res.data?.data?.activeChart || null);
      setCharts(res.data?.data?.charts || []);
    } finally {
      setLoading(false);
    }
  };

  const runPreview = async (inputs = previewInputs) => {
    try {
      const res = await api.get('/rates/preview', { params: inputs });
      setPreviewResult(res.data?.data || null);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadCharts();
    runPreview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openNewModal = () => {
    setEditingChart(null);
    setForm(DEFAULT_CHART_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (chart) => {
    setEditingChart(chart);
    setForm({
      chartName: chart.chart_name,
      calculationMethod: chart.calculation_method,
      baseRate: String(chart.base_rate),
      minFat: String(chart.min_fat),
      maxFat: String(chart.max_fat),
      standardSnf: String(chart.standard_snf),
      snfBonusPerStep: String(chart.snf_bonus_per_step || 0),
      snfPenaltyPerStep: String(chart.snf_penalty_per_step || 0),
      highFatBonus: String(chart.high_fat_bonus || 0),
      highFatThreshold: String(chart.high_fat_threshold || 8.0),
      lowFatPenalty: String(chart.low_fat_penalty || 0),
      lowFatThreshold: String(chart.low_fat_threshold || 5.5),
      effectiveDate: chart.effective_date,
      isActive: Boolean(chart.is_active),
      notes: chart.notes || '',
      steps: (chart.steps || []).map((s) => ({
        fatFrom: String(s.fat_from),
        fatTo: String(s.fat_to),
        snfFrom: s.snf_from ?? '',
        snfTo: s.snf_to ?? '',
        rateValue: String(s.rate_value),
        bonusAmount: String(s.bonus_amount || 0),
        penaltyAmount: String(s.penalty_amount || 0),
      })),
    });
    setFormError('');
    setModalOpen(true);
  };

  const addStepRow = () => {
    setForm((prev) => ({
      ...prev,
      steps: [
        ...prev.steps,
        { fatFrom: '8.00', fatTo: '9.00', snfFrom: '', snfTo: '', rateValue: prev.baseRate, bonusAmount: '0', penaltyAmount: '0' },
      ],
    }));
  };

  const updateStepRow = (idx, key, value) => {
    setForm((prev) => ({
      ...prev,
      steps: prev.steps.map((s, i) => (i === idx ? { ...s, [key]: value } : s)),
    }));
  };

  const removeStepRow = (idx) => {
    setForm((prev) => ({
      ...prev,
      steps: prev.steps.filter((_, i) => i !== idx),
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const payload = {
        ...form,
        baseRate: Number(form.baseRate),
        minFat: Number(form.minFat),
        maxFat: Number(form.maxFat),
        standardSnf: Number(form.standardSnf),
        snfBonusPerStep: Number(form.snfBonusPerStep || 0),
        snfPenaltyPerStep: Number(form.snfPenaltyPerStep || 0),
        highFatBonus: Number(form.highFatBonus || 0),
        highFatThreshold: Number(form.highFatThreshold || 8),
        lowFatPenalty: Number(form.lowFatPenalty || 0),
        lowFatThreshold: Number(form.lowFatThreshold || 5.5),
        steps: form.steps.map((s) => ({
          fatFrom: Number(s.fatFrom),
          fatTo: Number(s.fatTo),
          snfFrom: s.snfFrom !== '' ? Number(s.snfFrom) : null,
          snfTo: s.snfTo !== '' ? Number(s.snfTo) : null,
          rateValue: Number(s.rateValue),
          bonusAmount: Number(s.bonusAmount || 0),
          penaltyAmount: Number(s.penaltyAmount || 0),
        })),
      };

      if (editingChart) {
        await api.put(`/rates/${editingChart.id}`, payload);
        showToast('Rate chart updated successfully.');
      } else {
        await api.post('/rates', payload);
        showToast('New buffalo milk rate chart created.');
      }
      setModalOpen(false);
      await loadCharts();
      await runPreview();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Unable to save rate chart.');
    } finally {
      setSaving(false);
    }
  };

  const handleActivateChart = async (chart) => {
    try {
      await api.put(`/rates/${chart.id}`, { isActive: true });
      showToast(`Activated "${chart.chart_name}".`);
      await loadCharts();
      await runPreview();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to activate chart.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-ink">Buffalo Milk Rate Chart</h2>
          <p className="text-sm text-muted">
            Configure FAT steps, optional SNF adjustments, bonuses, penalties, and effective dates. Only the Milk Manager can edit rates.
          </p>
        </div>
        <button type="button" onClick={openNewModal} className="btn-saffron">
          <Plus size={17} /> Create New Rate Chart
        </button>
      </div>

      {/* Active Rate Chart + Live Calculator */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="dairy-card p-6 lg:col-span-7 space-y-4">
          {loading ? (
            <p className="text-sm text-muted">Loading active rate chart...</p>
          ) : activeChart ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-indiaGreen-soft px-3 py-1 text-xs font-bold text-indiaGreen">
                    <CheckCircle2 size={13} /> Active Rate Chart
                  </span>
                  <h3 className="mt-2 text-xl font-bold text-ink">{activeChart.chart_name}</h3>
                  <p className="text-xs text-muted">
                    Effective Date: {formatDisplayDate(activeChart.effective_date)} • Method:{' '}
                    {activeChart.calculation_method === 'PER_LITRE_STEP'
                      ? 'Per-Litre Flat Step'
                      : 'Rate × FAT × Quantity ÷ 10'}
                  </p>
                </div>
                <button type="button" onClick={() => openEditModal(activeChart)} className="btn-outline text-xs">
                  <SlidersHorizontal size={14} /> Edit Active Chart
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-line bg-cream p-3">
                  <p className="text-[11px] font-semibold uppercase text-muted">Base Rate</p>
                  <p className="mt-1 text-lg font-bold text-indiaGreen">{formatCurrency(activeChart.base_rate)}</p>
                </div>
                <div className="rounded-xl border border-line bg-cream p-3">
                  <p className="text-[11px] font-semibold uppercase text-muted">FAT Range</p>
                  <p className="mt-1 text-lg font-bold text-ink">
                    {formatNumber(activeChart.min_fat, 1)}–{formatNumber(activeChart.max_fat, 1)}%
                  </p>
                </div>
                <div className="rounded-xl border border-line bg-cream p-3">
                  <p className="text-[11px] font-semibold uppercase text-muted">High-FAT Bonus</p>
                  <p className="mt-1 text-lg font-bold text-saffron-deep">
                    +{formatCurrency(activeChart.high_fat_bonus)}/L
                  </p>
                </div>
                <div className="rounded-xl border border-line bg-cream p-3">
                  <p className="text-[11px] font-semibold uppercase text-muted">Low-FAT Penalty</p>
                  <p className="mt-1 text-lg font-bold text-danger">
                    -{formatCurrency(activeChart.low_fat_penalty)}/L
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-cream border-b border-line text-xs uppercase text-muted">
                    <tr>
                      <th className="px-3 py-2">FAT From</th>
                      <th className="px-3 py-2">FAT To</th>
                      <th className="px-3 py-2">SNF Range</th>
                      <th className="px-3 py-2 text-right">Rate (₹)</th>
                      <th className="px-3 py-2 text-right">Bonus / Penalty</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {(activeChart.steps || []).map((s) => (
                      <tr key={s.id}>
                        <td className="px-3 py-2 font-medium">{formatNumber(s.fat_from)}%</td>
                        <td className="px-3 py-2 font-medium">{formatNumber(s.fat_to)}%</td>
                        <td className="px-3 py-2 text-xs text-muted">
                          {s.snf_from !== null ? `${formatNumber(s.snf_from)}–${formatNumber(s.snf_to)}%` : 'Any'}
                        </td>
                        <td className="px-3 py-2 text-right font-bold text-indiaGreen">
                          {formatCurrency(s.rate_value)}
                        </td>
                        <td className="px-3 py-2 text-right text-xs">
                          +{formatNumber(s.bonus_amount)} / -{formatNumber(s.penalty_amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <p className="text-sm text-muted">No rate chart configured yet.</p>
          )}
        </div>

        {/* Live Rate Chart Preview Calculator */}
        <div className="dairy-card p-6 lg:col-span-5 space-y-4">
          <div className="flex items-center gap-2">
            <Calculator size={18} className="text-saffron-deep" />
            <h3 className="text-base font-bold text-ink">Rate Chart Preview Calculator</h3>
          </div>
          <p className="text-xs text-muted">
            Test any Buffalo FAT %, optional SNF %, and Quantity to verify the rate and exact payout.
          </p>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="label-text">FAT %</label>
              <input
                type="number"
                step="0.1"
                value={previewInputs.fat}
                onChange={(e) => {
                  const next = { ...previewInputs, fat: e.target.value };
                  setPreviewInputs(next);
                  runPreview(next);
                }}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">SNF %</label>
              <input
                type="number"
                step="0.1"
                value={previewInputs.snf}
                onChange={(e) => {
                  const next = { ...previewInputs, snf: e.target.value };
                  setPreviewInputs(next);
                  runPreview(next);
                }}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Litres</label>
              <input
                type="number"
                step="0.1"
                value={previewInputs.quantity}
                onChange={(e) => {
                  const next = { ...previewInputs, quantity: e.target.value };
                  setPreviewInputs(next);
                  runPreview(next);
                }}
                className="input-field"
              />
            </div>
          </div>

          {previewResult && (
            <div className="rounded-2xl border border-saffron-border bg-saffron-soft/60 p-4 space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-muted">Applied Rate:</span>
                <span className="font-bold text-ink">{formatCurrency(previewResult.rate)}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-muted">Formula:</span>
                <span className="font-semibold text-ink">
                  {previewResult.calculationMethod === 'PER_LITRE_STEP'
                    ? 'Rate × Quantity'
                    : 'Rate × FAT × Quantity ÷ 10'}
                </span>
              </div>
              <div className="border-t border-saffron-border pt-2 flex justify-between items-center">
                <span className="text-sm font-bold text-ink">Calculated Milk Amount</span>
                <span className="text-2xl font-extrabold text-indiaGreen">
                  {formatCurrency(previewResult.amount)}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Historical Rate Charts */}
      <div className="dairy-card p-6">
        <h3 className="mb-3 text-base font-bold text-ink">Historical & Configured Rate Charts</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-cream border-b border-line text-xs uppercase text-muted">
              <tr>
                <th className="px-3 py-2.5">Chart Name</th>
                <th className="px-3 py-2.5">Effective Date</th>
                <th className="px-3 py-2.5">Method</th>
                <th className="px-3 py-2.5 text-right">Base Rate</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {charts.map((c) => (
                <tr key={c.id} className="hover:bg-cream/60">
                  <td className="px-3 py-2.5 font-semibold text-ink">{c.chart_name}</td>
                  <td className="px-3 py-2.5 text-xs text-muted">{formatDisplayDate(c.effective_date)}</td>
                  <td className="px-3 py-2.5 text-xs">{c.calculation_method}</td>
                  <td className="px-3 py-2.5 text-right font-bold">{formatCurrency(c.base_rate)}</td>
                  <td className="px-3 py-2.5">
                    {c.is_active ? (
                      <span className="rounded-full bg-indiaGreen-soft px-2.5 py-0.5 text-[11px] font-bold text-indiaGreen">
                        Active
                      </span>
                    ) : (
                      <span className="rounded-full bg-cream px-2.5 py-0.5 text-[11px] font-medium text-muted">
                        Historical
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right space-x-2">
                    {!c.is_active && (
                      <button
                        type="button"
                        onClick={() => handleActivateChart(c)}
                        className="btn-green px-2.5 py-1 text-xs"
                      >
                        Activate
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditModal(c)}
                      className="btn-outline px-2.5 py-1 text-xs"
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Rate Chart Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingChart ? 'Update Buffalo Rate Chart' : 'Create New Buffalo Rate Chart'}
        maxWidth="max-w-4xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <FormAlert message={formError} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="label-text">Rate Chart Name *</label>
              <input
                type="text"
                required
                value={form.chartName}
                onChange={(e) => setForm({ ...form, chartName: e.target.value })}
                placeholder="e.g. Winter 2026 Buffalo FAT Slab"
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Effective Date *</label>
              <input
                type="date"
                required
                value={form.effectiveDate}
                onChange={(e) => setForm({ ...form, effectiveDate: e.target.value })}
                className="input-field"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <label className="label-text">Base Rate (₹) *</label>
              <input
                type="number"
                step="0.01"
                required
                value={form.baseRate}
                onChange={(e) => setForm({ ...form, baseRate: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Calculation Method</label>
              <select
                value={form.calculationMethod}
                onChange={(e) => setForm({ ...form, calculationMethod: e.target.value })}
                className="input-field"
              >
                <option value="RATE_FAT_QTY_DIV_10">Rate × FAT × Qty ÷ 10</option>
                <option value="PER_LITRE_STEP">Per Litre Step Rate</option>
              </select>
            </div>
            <div>
              <label className="label-text">High-FAT Bonus (₹/L)</label>
              <input
                type="number"
                step="0.01"
                value={form.highFatBonus}
                onChange={(e) => setForm({ ...form, highFatBonus: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Low-FAT Penalty (₹/L)</label>
              <input
                type="number"
                step="0.01"
                value={form.lowFatPenalty}
                onChange={(e) => setForm({ ...form, lowFatPenalty: e.target.value })}
                className="input-field"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-line bg-cream/60 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase text-ink">FAT & Optional SNF Rate Steps</p>
              <button type="button" onClick={addStepRow} className="btn-outline px-3 py-1 text-xs">
                <Plus size={14} /> Add Step
              </button>
            </div>
            <div className="space-y-2">
              {form.steps.map((s, idx) => (
                <div key={idx} className="grid grid-cols-2 gap-2 sm:grid-cols-6 items-center">
                  <input
                    type="number"
                    step="0.01"
                    placeholder="FAT From"
                    value={s.fatFrom}
                    onChange={(e) => updateStepRow(idx, 'fatFrom', e.target.value)}
                    className="input-field py-2 text-xs"
                  />
                  <input
                    type="number"
                    step="0.01"
                    placeholder="FAT To"
                    value={s.fatTo}
                    onChange={(e) => updateStepRow(idx, 'fatTo', e.target.value)}
                    className="input-field py-2 text-xs"
                  />
                  <input
                    type="number"
                    step="0.01"
                    placeholder="SNF From"
                    value={s.snfFrom}
                    onChange={(e) => updateStepRow(idx, 'snfFrom', e.target.value)}
                    className="input-field py-2 text-xs"
                  />
                  <input
                    type="number"
                    step="0.01"
                    placeholder="SNF To"
                    value={s.snfTo}
                    onChange={(e) => updateStepRow(idx, 'snfTo', e.target.value)}
                    className="input-field py-2 text-xs"
                  />
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Rate ₹"
                    value={s.rateValue}
                    onChange={(e) => updateStepRow(idx, 'rateValue', e.target.value)}
                    className="input-field py-2 text-xs font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => removeStepRow(idx)}
                    className="rounded-xl border border-line bg-white p-2 text-danger hover:bg-danger-soft justify-self-start"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm font-medium text-ink">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
              className="h-4 w-4 accent-indiaGreen"
            />
            Set as Active Rate Chart immediately
          </label>

          <div className="flex justify-end gap-2.5">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-outline">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-saffron">
              {saving ? 'Saving...' : 'Save Rate Chart'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
