import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { IndianRupee, Wallet, CheckCircle2, Printer, Search } from 'lucide-react';
import api from '../../services/api';
import { useToast } from '../../hooks/useToast';
import { formatCurrency, formatDisplayDate, getTodayISO } from '../../utils/formatters';
import Modal from '../../components/Modal';
import FormAlert from '../../components/FormAlert';
import EmptyState from '../../components/EmptyState';

export default function PaymentsPage() {
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const [balances, setBalances] = useState([]);
  const [balanceSummary, setBalanceSummary] = useState({});
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState('ALL');

  const [form, setForm] = useState({
    farmerId: searchParams.get('farmerId') || '',
    paymentDate: getTodayISO(),
    paymentMethod: 'CASH',
    paymentType: 'PARTIAL',
    amount: '',
    otherCharges: '0',
    transactionReference: '',
    notes: '',
  });
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [receiptModal, setReceiptModal] = useState(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [balRes, payRes] = await Promise.all([
        api.get('/payments/balances'),
        api.get('/payments', { params: { method: methodFilter, search } }),
      ]);
      const bList = balRes.data?.data?.balances || [];
      setBalances(bList);
      setBalanceSummary(balRes.data?.data?.summary || {});
      setPayments(payRes.data?.data?.payments || []);

      if (!form.farmerId && bList.length > 0) {
        setForm((p) => ({ ...p, farmerId: String(bList[0].id) }));
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to load payments', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [methodFilter]);

  const selectedFarmerBalance = useMemo(() => {
    return balances.find((b) => String(b.id) === String(form.farmerId)) || null;
  }, [balances, form.farmerId]);

  const handlePayFull = () => {
    if (!selectedFarmerBalance) return;
    const due = Math.max(0, Number(selectedFarmerBalance.remaining_balance || 0) + Number(form.otherCharges || 0));
    setForm((p) => ({ ...p, paymentType: 'FULL', amount: due.toFixed(2) }));
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      const res = await api.post('/payments', {
        farmerId: Number(form.farmerId),
        paymentDate: form.paymentDate,
        paymentMethod: form.paymentMethod,
        paymentType: form.paymentType,
        amount: Number(form.amount),
        otherCharges: Number(form.otherCharges || 0),
        transactionReference: form.transactionReference,
        notes: form.notes,
      });
      showToast(`Payment ${res.data?.data?.payment_number} recorded successfully.`);
      setForm((p) => ({ ...p, amount: '', otherCharges: '0', transactionReference: '', notes: '' }));
      await loadAll();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Payment transaction failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const openPaymentReceipt = async (paymentId) => {
    try {
      const res = await api.get(`/payments/${paymentId}`);
      setReceiptModal(res.data?.data || null);
    } catch {
      showToast('Unable to load payment receipt.', 'error');
    }
  };

  const previewRemaining = useMemo(() => {
    if (!selectedFarmerBalance) return 0;
    return (
      Number(selectedFarmerBalance.remaining_balance || 0) +
      Number(form.otherCharges || 0) -
      Number(form.amount || 0)
    );
  }, [selectedFarmerBalance, form.otherCharges, form.amount]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-ink">Payments & Farmer Balances</h2>
        <p className="text-sm text-muted">
          Settle farmer milk dues via Cash, UPI, or Bank Transfer inside ACID MySQL transactions.
        </p>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <div className="dairy-card p-4">
          <p className="text-xs font-semibold uppercase text-muted">Total Milk Earnings</p>
          <p className="mt-1 text-2xl font-bold text-ink">{formatCurrency(balanceSummary.totalMilkEarnings)}</p>
        </div>
        <div className="dairy-card p-4">
          <p className="text-xs font-semibold uppercase text-muted">Total Payments Paid</p>
          <p className="mt-1 text-2xl font-bold text-indiaGreen">{formatCurrency(balanceSummary.totalPaid)}</p>
        </div>
        <div className="dairy-card p-4 border-saffron-border bg-saffron-soft/40">
          <p className="text-xs font-semibold uppercase text-saffron-deep">Pending Balance</p>
          <p className="mt-1 text-2xl font-extrabold text-saffron-deep">
            {formatCurrency(balanceSummary.totalPending)}
          </p>
        </div>
        <div className="dairy-card p-4">
          <p className="text-xs font-semibold uppercase text-muted">Farmers With Dues</p>
          <p className="mt-1 text-2xl font-bold text-ink">{balanceSummary.pendingFarmersCount || 0}</p>
        </div>
      </div>

      {/* Record Payment + Pending Farmer Balances */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form onSubmit={handleRecordPayment} className="dairy-card p-6 lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between border-b border-line pb-3">
            <div className="flex items-center gap-2">
              <Wallet size={18} className="text-indiaGreen" />
              <h3 className="text-base font-bold text-ink">Record Farmer Payout</h3>
            </div>
            <button type="button" onClick={handlePayFull} className="btn-outline px-2.5 py-1 text-xs">
              Fill Full Balance
            </button>
          </div>

          <FormAlert message={formError} />

          <div>
            <label className="label-text">Select Buffalo Farmer *</label>
            <select
              required
              value={form.farmerId}
              onChange={(e) => setForm({ ...form, farmerId: e.target.value })}
              className="input-field"
            >
              <option value="">-- Choose Farmer --</option>
              {balances.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.farmer_code} — {b.full_name} (Due: {formatCurrency(b.remaining_balance)})
                </option>
              ))}
            </select>
          </div>

          {selectedFarmerBalance && (
            <div className="rounded-xl border border-line bg-cream/70 p-3 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-muted">Current Pending Balance:</span>
                <span className="font-bold text-saffron-deep">
                  {formatCurrency(selectedFarmerBalance.remaining_balance)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Projected Remaining Balance:</span>
                <span className="font-bold text-indiaGreen">{formatCurrency(previewRemaining)}</span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label-text">Payment Date *</label>
              <input
                type="date"
                required
                value={form.paymentDate}
                onChange={(e) => setForm({ ...form, paymentDate: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Payment Method *</label>
              <select
                value={form.paymentMethod}
                onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                className="input-field"
              >
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="BANK_TRANSFER">Bank Transfer</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="label-text">Payment Type</label>
              <select
                value={form.paymentType}
                onChange={(e) => setForm({ ...form, paymentType: e.target.value })}
                className="input-field"
              >
                <option value="FULL">Full</option>
                <option value="PARTIAL">Partial</option>
                <option value="ADVANCE">Advance</option>
              </select>
            </div>
            <div>
              <label className="label-text">Amount (₹) *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                placeholder="0.00"
                className="input-field font-bold"
              />
            </div>
            <div>
              <label className="label-text">Other Charges (+)</label>
              <input
                type="number"
                step="0.01"
                value={form.otherCharges}
                onChange={(e) => setForm({ ...form, otherCharges: e.target.value })}
                className="input-field"
              />
            </div>
          </div>

          <div>
            <label className="label-text">Transaction Reference (UPI / UTR / Voucher)</label>
            <input
              type="text"
              value={form.transactionReference}
              onChange={(e) => setForm({ ...form, transactionReference: e.target.value })}
              placeholder="Optional reference number"
              className="input-field"
            />
          </div>

          <div>
            <label className="label-text">Notes</label>
            <input
              type="text"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="e.g. 10-day cycle settlement"
              className="input-field"
            />
          </div>

          <button type="submit" disabled={submitting} className="btn-green w-full">
            <CheckCircle2 size={17} />
            {submitting ? 'Processing Payment...' : 'Save Payment Transaction'}
          </button>
        </form>

        {/* Pending Balance Report */}
        <div className="dairy-card p-5 lg:col-span-7 flex flex-col">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-ink">Farmer Pending Balance Report</h3>
              <p className="text-xs text-muted">
                Balance = Opening + Milk Amounts + Other Charges - Credit Feed - Payments
              </p>
            </div>
          </div>
          <div className="overflow-x-auto flex-1 max-h-[440px] overflow-y-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="sticky top-0 bg-cream border-b border-line text-[11px] uppercase text-muted">
                <tr>
                  <th className="px-3 py-2.5">Farmer</th>
                  <th className="px-3 py-2.5 text-right">Milk Earned</th>
                  <th className="px-3 py-2.5 text-right">Feed Credit</th>
                  <th className="px-3 py-2.5 text-right">Paid</th>
                  <th className="px-3 py-2.5 text-right">Pending Due</th>
                  <th className="px-3 py-2.5 text-right">Quick Pay</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {balances.map((b) => (
                  <tr key={b.id} className="hover:bg-cream/60">
                    <td className="px-3 py-2.5">
                      <p className="font-semibold text-ink">{b.full_name}</p>
                      <p className="text-[11px] text-muted">{b.farmer_code} • {b.village}</p>
                    </td>
                    <td className="px-3 py-2.5 text-right">{formatCurrency(b.milk_earnings)}</td>
                    <td className="px-3 py-2.5 text-right text-muted">{formatCurrency(b.product_credit_due)}</td>
                    <td className="px-3 py-2.5 text-right text-indiaGreen">{formatCurrency(b.total_paid)}</td>
                    <td className="px-3 py-2.5 text-right font-bold text-saffron-deep">
                      {formatCurrency(b.remaining_balance)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setForm((p) => ({
                            ...p,
                            farmerId: String(b.id),
                            paymentType: 'FULL',
                            amount: Math.max(0, b.remaining_balance).toFixed(2),
                          }))
                        }
                        className="btn-outline px-2.5 py-1 text-xs"
                      >
                        Select
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Payment History */}
      <div className="dairy-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-bold text-ink">Farmer Payment History</h3>
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-3 text-muted" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search receipt / ref / farmer..."
                className="input-field pl-8 py-2 text-xs"
              />
            </div>
            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
              className="input-field py-2 text-xs w-auto"
            >
              <option value="ALL">All Methods</option>
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="BANK_TRANSFER">Bank Transfer</option>
            </select>
            <button type="button" onClick={loadAll} className="btn-saffron py-2 text-xs">
              Filter
            </button>
          </div>
        </div>

        {!loading && payments.length === 0 ? (
          <EmptyState
            image="/images/indian-buffalo-portrait.jpg"
            title="No Payment History Yet"
            description="Record Cash, UPI, or Bank Transfer payouts using the form above."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-cream border-b border-line text-xs uppercase text-muted">
                <tr>
                  <th className="px-3 py-2.5">Payment No</th>
                  <th className="px-3 py-2.5">Date</th>
                  <th className="px-3 py-2.5">Farmer</th>
                  <th className="px-3 py-2.5">Method</th>
                  <th className="px-3 py-2.5">Reference</th>
                  <th className="px-3 py-2.5 text-right">Amount Paid</th>
                  <th className="px-3 py-2.5 text-right">Remaining Bal</th>
                  <th className="px-3 py-2.5 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-cream/50">
                    <td className="px-3 py-2.5 font-bold text-ink">{p.payment_number}</td>
                    <td className="px-3 py-2.5 text-xs text-muted">{formatDisplayDate(p.payment_date)}</td>
                    <td className="px-3 py-2.5">
                      <span className="font-semibold text-ink">{p.farmer_name}</span>{' '}
                      <span className="text-xs text-muted">({p.farmer_code})</span>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="rounded-full bg-saffron-soft px-2.5 py-0.5 text-[11px] font-bold text-saffron-deep">
                        {p.payment_method}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-muted">{p.transaction_reference || '—'}</td>
                    <td className="px-3 py-2.5 text-right font-bold text-indiaGreen">
                      {formatCurrency(p.amount)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold">{formatCurrency(p.remaining_balance)}</td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => openPaymentReceipt(p.id)}
                        className="btn-outline px-2.5 py-1 text-xs"
                      >
                        <IndianRupee size={12} /> Slip
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Printable Payment Receipt Modal */}
      <Modal
        open={Boolean(receiptModal)}
        onClose={() => setReceiptModal(null)}
        title="Farmer Payment Receipt"
        maxWidth="max-w-md"
      >
        {receiptModal && (
          <div className="space-y-4">
            <div className="print-only-container rounded-2xl border border-line bg-white p-5 space-y-3 text-sm">
              <div className="text-center border-b border-dashed border-line pb-3">
                <h4 className="font-extrabold text-ink">{receiptModal.dairy_name}</h4>
                <p className="text-xs text-muted">
                  {receiptModal.dairy_village}, {receiptModal.dairy_district} • {receiptModal.dairy_contact}
                </p>
                <p className="mt-1 text-xs font-bold text-indiaGreen">PAYMENT VOUCHER: {receiptModal.payment_number}</p>
              </div>
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted">Payment Date:</span>
                  <span className="font-semibold">{formatDisplayDate(receiptModal.payment_date)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Farmer:</span>
                  <span className="font-bold">
                    {receiptModal.farmer_name} ({receiptModal.farmer_code})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Payment Method:</span>
                  <span className="font-semibold">{receiptModal.payment_method} ({receiptModal.payment_type})</span>
                </div>
                {receiptModal.transaction_reference && (
                  <div className="flex justify-between">
                    <span className="text-muted">Reference:</span>
                    <span className="font-medium">{receiptModal.transaction_reference}</span>
                  </div>
                )}
                <div className="flex justify-between pt-2 border-t border-line">
                  <span className="text-muted">Previous Balance:</span>
                  <span>{formatCurrency(receiptModal.previous_balance)}</span>
                </div>
                <div className="flex justify-between text-base font-extrabold text-indiaGreen">
                  <span>Amount Paid:</span>
                  <span>{formatCurrency(receiptModal.amount)}</span>
                </div>
                <div className="flex justify-between font-bold text-ink">
                  <span>Remaining Balance:</span>
                  <span>{formatCurrency(receiptModal.remaining_balance)}</span>
                </div>
              </div>
              <p className="pt-2 text-center text-[11px] text-muted">
                Authorized by {receiptModal.manager_name || 'Milk Manager'}
              </p>
            </div>
            <div className="no-print flex justify-end gap-2">
              <button type="button" onClick={() => window.print()} className="btn-saffron">
                <Printer size={15} /> Print Slip
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
