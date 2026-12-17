import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Printer, FileDown, Share2, Plus, RotateCcw } from 'lucide-react';
import api from '../../services/api';
import { useToast } from '../../hooks/useToast';
import {
  addDaysISO,
  exportTenDayReceiptPDF,
  formatCurrency,
  formatDisplayDate,
  formatNumber,
  getTodayISO,
} from '../../utils/formatters';
import EmptyState from '../../components/EmptyState';

export default function TenDayReceiptsPage() {
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const [farmers, setFarmers] = useState([]);
  const [receipts, setReceipts] = useState([]);
  const [selectedReceipt, setSelectedReceipt] = useState(null);

  const [genForm, setGenForm] = useState({
    farmerId: '',
    startDate: addDaysISO(getTodayISO(), -9),
    endDate: getTodayISO(),
  });
  const [generating, setGenerating] = useState(false);

  const openReceiptDetail = async (id) => {
    const res = await api.get(`/receipts/${id}`);
    setSelectedReceipt(res.data?.data || null);
  };

  const loadAll = async () => {
    const [fRes, rRes] = await Promise.all([
      api.get('/farmers'),
      api.get('/receipts', { params: { receiptType: 'TEN_DAY' } }),
    ]);
    const fList = fRes.data?.data?.farmers || [];
    setFarmers(fList);
    if (fList.length > 0 && !genForm.farmerId) {
      setGenForm((p) => ({ ...p, farmerId: String(fList[0].id) }));
    }
    const rList = rRes.data?.data || [];
    setReceipts(rList);

    const paramId = searchParams.get('receiptId');
    if (paramId) {
      await openReceiptDetail(paramId);
    } else if (rList.length > 0 && !selectedReceipt) {
      await openReceiptDetail(rList[0].id);
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!genForm.farmerId) return;
    setGenerating(true);
    try {
      const res = await api.post('/receipts', {
        receiptType: 'TEN_DAY',
        farmerId: Number(genForm.farmerId),
        startDate: genForm.startDate,
        endDate: genForm.endDate,
        layoutFormat: 'A5',
      });
      const rec = res.data?.data;
      showToast(`10-Day Combined Receipt ${rec.receipt_number} generated.`);
      await loadAll();
      if (rec?.id) await openReceiptDetail(rec.id);
    } catch (err) {
      showToast(err.response?.data?.message || 'Unable to generate 10-day receipt.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handlePrint = async () => {
    if (!selectedReceipt) return;
    try {
      await api.post(`/receipts/${selectedReceipt.id}/reprint`);
      await openReceiptDetail(selectedReceipt.id);
    } catch {
      // allow print
    }
    window.print();
  };

  const handleShare = async () => {
    if (!selectedReceipt?.snapshot) return;
    const snap = selectedReceipt.snapshot;
    const text = `${selectedReceipt.dairy_name}\n10-Day Receipt: ${selectedReceipt.receipt_number}\nFarmer: ${snap.farmer.full_name} (${snap.farmer.farmer_code})\nPeriod: ${formatDisplayDate(snap.period.startDate)} to ${formatDisplayDate(snap.period.endDate)}\nTotal Milk: ${formatNumber(snap.summary.totalMilk)} L\n10-Day Milk Amount: ${formatCurrency(snap.summary.totalTenDayAmount)}\nRemaining Balance: ${formatCurrency(snap.summary.remainingBalance)}`;

    if (navigator.share) {
      try {
        await navigator.share({ title: selectedReceipt.receipt_number, text });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      showToast('10-Day receipt summary copied to clipboard for WhatsApp / SMS sharing.');
    } catch {
      showToast('Share summary ready.', 'info');
    }
  };

  const snap = selectedReceipt?.snapshot;

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-ink">10-Day Combined Farmer Receipts</h2>
          <p className="text-sm text-muted">
            Printable consolidated 10-day statement showing daily shifts, previous balance, payments, and remaining dues.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={handleShare} disabled={!snap} className="btn-outline">
            <Share2 size={16} /> Share
          </button>
          <button type="button" onClick={handlePrint} disabled={!snap} className="btn-saffron">
            <Printer size={16} /> Print / Reprint
          </button>
          <button
            type="button"
            onClick={() => exportTenDayReceiptPDF(selectedReceipt)}
            disabled={!snap}
            className="btn-green"
          >
            <FileDown size={16} /> Download PDF
          </button>
        </div>
      </div>

      {/* Generate Form */}
      <form onSubmit={handleGenerate} className="no-print dairy-card p-4 grid grid-cols-1 gap-3 sm:grid-cols-4 items-end">
        <div>
          <label className="label-text">Select Farmer</label>
          <select
            required
            value={genForm.farmerId}
            onChange={(e) => setGenForm({ ...genForm, farmerId: e.target.value })}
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
        <div>
          <label className="label-text">Start Date</label>
          <input
            type="date"
            required
            value={genForm.startDate}
            onChange={(e) =>
              setGenForm({ ...genForm, startDate: e.target.value, endDate: addDaysISO(e.target.value, 9) })
            }
            className="input-field"
          />
        </div>
        <div>
          <label className="label-text">End Date</label>
          <input
            type="date"
            required
            value={genForm.endDate}
            onChange={(e) => setGenForm({ ...genForm, endDate: e.target.value })}
            className="input-field"
          />
        </div>
        <button type="submit" disabled={generating} className="btn-green">
          <Plus size={16} />
          {generating ? 'Generating...' : 'Generate 10-Day Receipt'}
        </button>
      </form>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Saved 10-Day Receipts */}
        <div className="no-print dairy-card p-4 lg:col-span-4 space-y-3">
          <h3 className="text-sm font-bold text-ink">Generated 10-Day Receipts ({receipts.length})</h3>
          <div className="max-h-[540px] overflow-y-auto space-y-2">
            {receipts.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => openReceiptDetail(r.id)}
                className={`w-full text-left rounded-xl border p-3 transition-colors ${
                  selectedReceipt?.id === r.id
                    ? 'border-indiaGreen bg-indiaGreen-soft/50'
                    : 'border-line bg-white hover:bg-cream'
                }`}
              >
                <div className="flex justify-between text-xs font-bold text-ink">
                  <span>{r.receipt_number}</span>
                  <span className="text-indiaGreen">{formatCurrency(r.total_amount)}</span>
                </div>
                <p className="mt-1 text-xs font-semibold text-ink">
                  {r.farmer_name} ({r.farmer_code})
                </p>
                <p className="mt-0.5 text-[11px] text-muted">
                  {formatDisplayDate(r.period_start)} to {formatDisplayDate(r.period_end)} • {formatNumber(r.quantity_litres)}L
                </p>
              </button>
            ))}
            {receipts.length === 0 && (
              <p className="py-6 text-center text-xs text-muted">No 10-day combined receipts yet.</p>
            )}
          </div>
        </div>

        {/* Printable Combined Receipt */}
        <div className="lg:col-span-8">
          {!snap ? (
            <EmptyState
              image="/images/village-dairy-hero.jpg"
              title="Generate or Select a 10-Day Combined Receipt"
              description="Create a printable 10-day settlement slip for any buffalo farmer using the form above."
            />
          ) : (
            <div className="print-only-container dairy-card overflow-hidden bg-white">
              <div className="tricolor-hairline h-1.5 w-full" />
              <div className="p-6 space-y-5">
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
                  <div className="flex items-center gap-3.5">
                    <img
                      src={selectedReceipt.logo_url || '/images/dairy-logo.jpg'}
                      alt="Dairy Logo"
                      className="h-14 w-14 rounded-2xl border border-line object-cover"
                    />
                    <div>
                      <h3 className="text-xl font-extrabold text-ink">{selectedReceipt.dairy_name}</h3>
                      <p className="text-xs text-muted">
                        Village: {selectedReceipt.dairy_village} • District: {selectedReceipt.dairy_district}
                      </p>
                      <p className="text-xs text-muted">Contact: {selectedReceipt.dairy_contact}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="rounded-full bg-saffron-soft border border-saffron-border px-3 py-1 text-xs font-bold text-saffron-deep">
                      10-Day Combined Receipt
                    </span>
                    <p className="mt-1.5 text-sm font-bold text-ink">{selectedReceipt.receipt_number}</p>
                    <p className="text-[11px] text-muted inline-flex items-center gap-1">
                      <RotateCcw size={10} /> Reprints: {selectedReceipt.reprint_count || 0}
                    </p>
                  </div>
                </div>

                {/* Farmer & Period */}
                <div className="grid grid-cols-2 gap-3 rounded-2xl border border-line bg-cream/60 p-4 text-xs sm:grid-cols-4">
                  <div>
                    <p className="text-muted">Farmer Name</p>
                    <p className="font-bold text-ink">{snap.farmer.full_name}</p>
                  </div>
                  <div>
                    <p className="text-muted">Farmer Code</p>
                    <p className="font-bold text-saffron-deep">{snap.farmer.farmer_code}</p>
                  </div>
                  <div>
                    <p className="text-muted">Mobile Number</p>
                    <p className="font-bold text-ink">{snap.farmer.mobile_number}</p>
                  </div>
                  <div>
                    <p className="text-muted">Selected Period</p>
                    <p className="font-bold text-indiaGreen">
                      {formatDisplayDate(snap.period.startDate)} – {formatDisplayDate(snap.period.endDate)}
                    </p>
                  </div>
                </div>

                {/* Daily Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="bg-cream border-b border-line text-[11px] uppercase text-muted">
                      <tr>
                        <th className="px-3 py-2">Date</th>
                        <th className="px-3 py-2 text-right">Morning (L)</th>
                        <th className="px-3 py-2 text-right">Morning Amt</th>
                        <th className="px-3 py-2 text-right">Evening (L)</th>
                        <th className="px-3 py-2 text-right">Evening Amt</th>
                        <th className="px-3 py-2 text-right">Daily Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {snap.dailyRows.map((d) => (
                        <tr key={d.date}>
                          <td className="px-3 py-2 text-xs">{formatDisplayDate(d.date)}</td>
                          <td className="px-3 py-2 text-right">{formatNumber(d.morningQuantity)}</td>
                          <td className="px-3 py-2 text-right">{formatCurrency(d.morningAmount)}</td>
                          <td className="px-3 py-2 text-right">{formatNumber(d.eveningQuantity)}</td>
                          <td className="px-3 py-2 text-right">{formatCurrency(d.eveningAmount)}</td>
                          <td className="px-3 py-2 text-right font-bold text-indiaGreen">
                            {formatCurrency(d.dailyTotalAmount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Final Settlement Summary */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-2xl border border-line bg-cream/50 p-4 space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-muted">Total Morning Litres</span>
                      <span className="font-bold">{formatNumber(snap.summary.totalMorningLitres)} L</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">Total Evening Litres</span>
                      <span className="font-bold">{formatNumber(snap.summary.totalEveningLitres)} L</span>
                    </div>
                    <div className="flex justify-between border-t border-line pt-2 text-sm">
                      <span className="font-bold text-ink">Total Milk Supplied</span>
                      <span className="font-extrabold text-saffron-deep">{formatNumber(snap.summary.totalMilk)} L</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">Morning Milk Amount</span>
                      <span className="font-semibold">{formatCurrency(snap.summary.totalMorningAmount)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">Evening Milk Amount</span>
                      <span className="font-semibold">{formatCurrency(snap.summary.totalEveningAmount)}</span>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-indiaGreen-border bg-indiaGreen-soft/50 p-4 space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-muted">Total 10-Day Milk Amount</span>
                      <span className="font-bold text-ink">{formatCurrency(snap.summary.totalTenDayAmount)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">Previous Balance</span>
                      <span className="font-semibold text-ink">{formatCurrency(snap.summary.previousBalance)}</span>
                    </div>
                    {snap.summary.periodProductAmount > 0 && (
                      <div className="flex justify-between">
                        <span className="text-muted">Cattle Feed Credit (-)</span>
                        <span className="font-semibold text-danger">
                          -{formatCurrency(snap.summary.periodProductAmount)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-muted">Payments Received (-)</span>
                      <span className="font-semibold text-ink">-{formatCurrency(snap.summary.paymentsReceived)}</span>
                    </div>
                    <div className="flex justify-between border-t border-indiaGreen-border pt-2 text-base">
                      <span className="font-extrabold text-indiaGreen">Remaining Balance</span>
                      <span className="font-extrabold text-indiaGreen">
                        {formatCurrency(snap.summary.remainingBalance)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex justify-between items-center border-t border-line pt-3 text-xs text-muted">
                  <span>Manager: {selectedReceipt.manager_name || 'Milk Manager'}</span>
                  <span>{selectedReceipt.receipt_footer}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
