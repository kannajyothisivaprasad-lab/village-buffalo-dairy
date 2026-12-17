import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Phone, MapPin, Landmark, CalendarRange, IndianRupee } from 'lucide-react';
import api from '../../services/api';
import { formatCurrency, formatDisplayDate, formatNumber } from '../../utils/formatters';
import { CardSkeleton } from '../../components/SkeletonLoader';

export default function FarmerProfilePage() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .get(`/farmers/${id}`)
      .then((res) => setData(res.data?.data || null))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <CardSkeleton count={4} />;
  if (!data) return <div className="dairy-card p-6 text-sm text-danger">Farmer profile not found.</div>;

  const { farmer, summary, collections, payments, productSales } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/farmers" className="btn-outline">
          <ArrowLeft size={16} /> Back to Farmers
        </Link>
        <div className="flex flex-wrap gap-2">
          <Link to={`/reports/10-day?farmerId=${farmer.id}`} className="btn-green">
            <CalendarRange size={16} /> 10-Day Summary
          </Link>
          <Link to={`/payments?farmerId=${farmer.id}`} className="btn-saffron">
            <IndianRupee size={16} /> Record Payment
          </Link>
        </div>
      </div>

      {/* Farmer Profile Header Card */}
      <div className="dairy-card p-6 grid gap-6 md:grid-cols-12">
        <div className="md:col-span-7 space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="rounded-lg bg-saffron-soft border border-saffron-border px-3 py-1 text-xs font-bold text-saffron-deep">
              {farmer.farmer_code}
            </span>
            <span className="rounded-full bg-indiaGreen-soft px-3 py-1 text-xs font-semibold text-indiaGreen">
              Buffalo Milk • {farmer.shift_availability}
            </span>
          </div>
          <h2 className="text-2xl font-bold text-ink">{farmer.full_name}</h2>
          <div className="flex flex-wrap gap-4 text-sm text-muted">
            <span className="inline-flex items-center gap-1.5">
              <Phone size={15} className="text-saffron-deep" /> {farmer.mobile_number}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin size={15} className="text-indiaGreen" /> {farmer.village}
              {farmer.address ? ` — ${farmer.address}` : ''}
            </span>
          </div>
          {(farmer.bank_name || farmer.bank_account_number) && (
            <div className="pt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
              <Landmark size={14} />
              <span>
                {farmer.bank_name || 'Bank'} • A/C: {farmer.bank_account_number || '—'} • IFSC:{' '}
                {farmer.ifsc_code || '—'}
              </span>
            </div>
          )}
        </div>

        <div className="md:col-span-5 grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-line bg-cream p-3.5">
            <p className="text-[11px] font-semibold uppercase text-muted">Total Milk Supplied</p>
            <p className="mt-1 text-lg font-bold text-ink">{formatNumber(summary.totalLitres)} L</p>
          </div>
          <div className="rounded-2xl border border-line bg-cream p-3.5">
            <p className="text-[11px] font-semibold uppercase text-muted">Total Milk Earnings</p>
            <p className="mt-1 text-lg font-bold text-indiaGreen">{formatCurrency(summary.milkEarnings)}</p>
          </div>
          <div className="rounded-2xl border border-line bg-cream p-3.5">
            <p className="text-[11px] font-semibold uppercase text-muted">Payments Received</p>
            <p className="mt-1 text-lg font-bold text-ink">{formatCurrency(summary.totalPaid)}</p>
          </div>
          <div className="rounded-2xl border border-saffron-border bg-saffron-soft p-3.5">
            <p className="text-[11px] font-semibold uppercase text-saffron-deep">Pending Balance</p>
            <p className="mt-1 text-lg font-bold text-saffron-deep">{formatCurrency(summary.remainingBalance)}</p>
          </div>
        </div>
      </div>

      {/* Collection & Payment History */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="dairy-card p-5 lg:col-span-7">
          <h3 className="mb-3 text-base font-bold text-ink">Milk Collection History</h3>
          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-cream border-b border-line text-xs uppercase text-muted">
                <tr>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Shift</th>
                  <th className="px-3 py-2 text-right">Litres</th>
                  <th className="px-3 py-2 text-right">FAT</th>
                  <th className="px-3 py-2 text-right">Rate</th>
                  <th className="px-3 py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {collections.map((c) => (
                  <tr key={c.id} className="hover:bg-cream/50">
                    <td className="px-3 py-2 text-xs">{formatDisplayDate(c.collection_date)}</td>
                    <td className="px-3 py-2 text-xs font-semibold">{c.shift}</td>
                    <td className="px-3 py-2 text-right">{formatNumber(c.quantity_litres)}</td>
                    <td className="px-3 py-2 text-right">{formatNumber(c.fat)}%</td>
                    <td className="px-3 py-2 text-right">{formatCurrency(c.rate)}</td>
                    <td className="px-3 py-2 text-right font-bold text-indiaGreen">
                      {formatCurrency(c.total_amount)}
                    </td>
                  </tr>
                ))}
                {collections.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-xs text-muted">
                      No milk collections recorded for this farmer yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-6 lg:col-span-5">
          <div className="dairy-card p-5">
            <h3 className="mb-3 text-base font-bold text-ink">Payment History</h3>
            <div className="space-y-2.5 max-h-60 overflow-y-auto">
              {payments.map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded-xl border border-line bg-cream/50 px-3.5 py-2.5">
                  <div>
                    <p className="text-xs font-bold text-ink">{p.payment_number}</p>
                    <p className="text-[11px] text-muted">
                      {formatDisplayDate(p.payment_date)} • {p.payment_method} ({p.payment_type})
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-indiaGreen">{formatCurrency(p.amount)}</p>
                    <p className="text-[11px] text-muted">Bal: {formatCurrency(p.remaining_balance)}</p>
                  </div>
                </div>
              ))}
              {payments.length === 0 && (
                <p className="py-4 text-center text-xs text-muted">No payments recorded yet.</p>
              )}
            </div>
          </div>

          <div className="dairy-card p-5">
            <h3 className="mb-3 text-base font-bold text-ink">Cattle Feed / Product Purchases</h3>
            <div className="space-y-2 max-h-52 overflow-y-auto">
              {productSales.map((s) => (
                <div key={s.id} className="flex items-center justify-between rounded-xl border border-line px-3 py-2 text-xs">
                  <div>
                    <p className="font-semibold text-ink">{s.product_name}</p>
                    <p className="text-muted">
                      {formatDisplayDate(s.sale_date)} • {formatNumber(s.quantity)} {s.unit}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-ink">{formatCurrency(s.total_amount)}</p>
                    <span className="text-[10px] font-semibold uppercase text-saffron-deep">
                      {s.payment_status}
                    </span>
                  </div>
                </div>
              ))}
              {productSales.length === 0 && (
                <p className="py-3 text-center text-xs text-muted">No product purchases recorded.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
