import { useEffect, useState } from 'react';
import { FileCheck2, Printer, FileDown, Plus } from 'lucide-react';
import api from '../../services/api';
import { useToast } from '../../hooks/useToast';
import {
  addDaysISO,
  exportBillPDF,
  formatCurrency,
  formatDisplayDate,
  formatNumber,
  getTodayISO,
} from '../../utils/formatters';
import EmptyState from '../../components/EmptyState';

export default function BillsPage() {
  const { showToast } = useToast();

  const [farmers, setFarmers] = useState([]);
  const [bills, setBills] = useState([]);
  const [selectedBillDetail, setSelectedBillDetail] = useState(null);
  const [loading, setLoading] = useState(true);

  const [genForm, setGenForm] = useState({
    farmerId: '',
    billingPeriod: 'TEN_DAY',
    periodStart: addDaysISO(getTodayISO(), -9),
    periodEnd: getTodayISO(),
    otherCharges: '0',
    notes: '',
  });
  const [generating, setGenerating] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [fRes, bRes] = await Promise.all([api.get('/farmers'), api.get('/bills')]);
      setFarmers(fRes.data?.data?.farmers || []);
      const bList = bRes.data?.data || [];
      setBills(bList);
      if (bList.length > 0 && !selectedBillDetail) {
        await openBill(bList[0].id);
      }
    } finally {
      setLoading(false);
    }
  };

  const openBill = async (id) => {
    const res = await api.get(`/bills/${id}`);
    setSelectedBillDetail(res.data?.data || null);
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePeriodChange = (period) => {
    const today = getTodayISO();
    let start = today;
    if (period === 'TEN_DAY') start = addDaysISO(today, -9);
    if (period === 'MONTHLY') start = `${today.slice(0, 7)}-01`;
    setGenForm((p) => ({ ...p, billingPeriod: period, periodStart: start, periodEnd: today }));
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    setGenerating(true);
    try {
      const res = await api.post('/bills', {
        farmerId: genForm.farmerId ? Number(genForm.farmerId) : null,
        billingPeriod: genForm.billingPeriod,
        periodStart: genForm.periodStart,
        periodEnd: genForm.periodEnd,
        otherCharges: Number(genForm.otherCharges || 0),
        notes: genForm.notes,
      });
      const created = res.data?.data || [];
      showToast(`Generated ${created.length} bill(s) successfully.`);
      await loadAll();
      if (created[0]?.id) {
        await openBill(created[0].id);
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Bill generation failed.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-ink">Dairy Bills & Billing</h2>
          <p className="text-sm text-muted">
            Generate Daily, 10-Day, or Monthly farmer settlement bills combining milk payouts, cattle feed purchases, and payments.
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => window.print()} disabled={!selectedBillDetail} className="btn-outline">
            <Printer size={16} /> Print Bill
          </button>
          <button
            type="button"
            onClick={() => exportBillPDF(selectedBillDetail)}
            disabled={!selectedBillDetail}
            className="btn-green"
          >
            <FileDown size={16} /> Download PDF
          </button>
        </div>
      </div>

      {/* Generate Bill Form */}
      <form onSubmit={handleGenerate} className="no-print dairy-card p-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6 items-end">
        <div>
          <label className="label-text">Billing Period</label>
          <select
            value={genForm.billingPeriod}
            onChange={(e) => handlePeriodChange(e.target.value)}
            className="input-field"
          >
            <option value="DAILY">Daily</option>
            <option value="TEN_DAY">10-Day Cycle</option>
            <option value="MONTHLY">Monthly</option>
          </select>
        </div>
        <div>
          <label className="label-text">Farmer (Blank = All Active)</label>
          <select
            value={genForm.farmerId}
            onChange={(e) => setGenForm({ ...genForm, farmerId: e.target.value })}
            className="input-field"
          >
            <option value="">All Active Farmers</option>
            {farmers.map((f) => (
              <option key={f.id} value={f.id}>
                {f.farmer_code} — {f.full_name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label-text">Period Start</label>
          <input
            type="date"
            required
            value={genForm.periodStart}
            onChange={(e) => setGenForm({ ...genForm, periodStart: e.target.value })}
            className="input-field"
          />
        </div>
        <div>
          <label className="label-text">Period End</label>
          <input
            type="date"
            required
            value={genForm.periodEnd}
            onChange={(e) => setGenForm({ ...genForm, periodEnd: e.target.value })}
            className="input-field"
          />
        </div>
        <div>
          <label className="label-text">Bonus / Other (+)</label>
          <input
            type="number"
            step="0.01"
            value={genForm.otherCharges}
            onChange={(e) => setGenForm({ ...genForm, otherCharges: e.target.value })}
            className="input-field"
          />
        </div>
        <button type="submit" disabled={generating} className="btn-saffron">
          <Plus size={16} />
          {generating ? 'Generating...' : 'Generate Bill'}
        </button>
      </form>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Bills List */}
        <div className="no-print dairy-card p-4 lg:col-span-5 space-y-3">
          <h3 className="text-sm font-bold text-ink">Generated Bills ({bills.length})</h3>
          <div className="max-h-[520px] overflow-y-auto space-y-2">
            {bills.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => openBill(b.id)}
                className={`w-full text-left rounded-xl border p-3 transition-colors ${
                  selectedBillDetail?.bill?.id === b.id
                    ? 'border-saffron bg-saffron-soft/60'
                    : 'border-line bg-white hover:bg-cream'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-ink">{b.bill_number}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      b.status === 'PAID'
                        ? 'bg-indiaGreen-soft text-indiaGreen'
                        : 'bg-saffron-soft text-saffron-deep'
                    }`}
                  >
                    {b.billing_period} • {b.status}
                  </span>
                </div>
                <p className="mt-1 text-xs font-semibold text-ink">
                  {b.farmer_name} ({b.farmer_code})
                </p>
                <div className="mt-1 flex justify-between text-[11px] text-muted">
                  <span>
                    {formatDisplayDate(b.period_start)} to {formatDisplayDate(b.period_end)}
                  </span>
                  <span className="font-bold text-indiaGreen">{formatCurrency(b.remaining_balance)}</span>
                </div>
              </button>
            ))}
            {!loading && bills.length === 0 && (
              <p className="py-6 text-center text-xs text-muted">No bills generated yet.</p>
            )}
          </div>
        </div>

        {/* Selected Printable Bill */}
        <div className="lg:col-span-7">
          {!selectedBillDetail ? (
            <EmptyState
              image="/images/milk-testing-equipment.jpg"
              title="Select or Generate a Farmer Bill"
              description="Generate Daily, 10-Day, or Monthly bills to view full settlement breakdowns and download PDFs."
            />
          ) : (
            <div className="print-only-container dairy-card overflow-hidden bg-white">
              <div className="tricolor-hairline h-1.5 w-full" />
              <div className="p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
                  <div className="flex items-center gap-3">
                    <img
                      src={selectedBillDetail.bill.logo_url || '/images/dairy-logo.jpg'}
                      alt="Logo"
                      className="h-12 w-12 rounded-xl border border-line object-cover"
                    />
                    <div>
                      <h3 className="text-lg font-extrabold text-ink">{selectedBillDetail.bill.dairy_name}</h3>
                      <p className="text-xs text-muted">
                        {selectedBillDetail.bill.dairy_village}, {selectedBillDetail.bill.dairy_district} • Ph:{' '}
                        {selectedBillDetail.bill.dairy_contact}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="inline-flex items-center gap-1 rounded-full bg-indiaGreen-soft px-3 py-1 text-xs font-bold text-indiaGreen">
                      <FileCheck2 size={13} /> {selectedBillDetail.bill.billing_period} BILL
                    </span>
                    <p className="mt-1 text-sm font-bold text-ink">{selectedBillDetail.bill.bill_number}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 rounded-2xl border border-line bg-cream/60 p-4 text-xs sm:grid-cols-3">
                  <div>
                    <p className="text-muted">Farmer Name</p>
                    <p className="font-bold text-ink">{selectedBillDetail.bill.farmer_name}</p>
                  </div>
                  <div>
                    <p className="text-muted">Farmer Code</p>
                    <p className="font-bold text-saffron-deep">{selectedBillDetail.bill.farmer_code}</p>
                  </div>
                  <div>
                    <p className="text-muted">Billing Period</p>
                    <p className="font-bold text-ink">
                      {formatDisplayDate(selectedBillDetail.bill.period_start)} –{' '}
                      {formatDisplayDate(selectedBillDetail.bill.period_end)}
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-line overflow-hidden">
                  <table className="w-full text-sm">
                    <tbody className="divide-y divide-line">
                      <tr>
                        <td className="px-4 py-2.5 text-muted">Previous Balance</td>
                        <td className="px-4 py-2.5 text-right font-semibold">
                          {formatCurrency(selectedBillDetail.bill.previous_balance)}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 text-muted">
                          Buffalo Milk Amount ({formatNumber(selectedBillDetail.bill.total_milk_litres)} L)
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold text-indiaGreen">
                          +{formatCurrency(selectedBillDetail.bill.milk_amount)}
                        </td>
                      </tr>
                      {Number(selectedBillDetail.bill.other_charges) > 0 && (
                        <tr>
                          <td className="px-4 py-2.5 text-muted">Other Charges / Bonus</td>
                          <td className="px-4 py-2.5 text-right font-semibold">
                            +{formatCurrency(selectedBillDetail.bill.other_charges)}
                          </td>
                        </tr>
                      )}
                      <tr>
                        <td className="px-4 py-2.5 text-muted">Product / Cattle Feed Credit Amount</td>
                        <td className="px-4 py-2.5 text-right font-semibold text-danger">
                          -{formatCurrency(selectedBillDetail.bill.product_amount)}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 text-muted">Payments Received</td>
                        <td className="px-4 py-2.5 text-right font-semibold">
                          -{formatCurrency(selectedBillDetail.bill.payments_received)}
                        </td>
                      </tr>
                      <tr className="bg-indiaGreen-soft">
                        <td className="px-4 py-3 font-extrabold text-indiaGreen">Remaining Payable Balance</td>
                        <td className="px-4 py-3 text-right text-lg font-extrabold text-indiaGreen">
                          {formatCurrency(selectedBillDetail.bill.remaining_balance)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {selectedBillDetail.collections?.length > 0 && (
                  <div>
                    <p className="mb-2 text-xs font-bold uppercase text-muted">Period Milk Collection Entries</p>
                    <div className="max-h-56 overflow-y-auto rounded-xl border border-line">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-cream border-b border-line text-muted">
                          <tr>
                            <th className="px-3 py-2">Date</th>
                            <th className="px-3 py-2">Shift</th>
                            <th className="px-3 py-2 text-right">Litres</th>
                            <th className="px-3 py-2 text-right">FAT</th>
                            <th className="px-3 py-2 text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                          {selectedBillDetail.collections.map((c, i) => (
                            <tr key={i}>
                              <td className="px-3 py-1.5">{formatDisplayDate(c.collection_date)}</td>
                              <td className="px-3 py-1.5">{c.shift}</td>
                              <td className="px-3 py-1.5 text-right">{formatNumber(c.quantity_litres)}</td>
                              <td className="px-3 py-1.5 text-right">{formatNumber(c.fat)}%</td>
                              <td className="px-3 py-1.5 text-right font-semibold">
                                {formatCurrency(c.total_amount)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
