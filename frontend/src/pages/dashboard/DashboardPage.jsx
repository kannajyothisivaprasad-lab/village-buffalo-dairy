import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Users,
  Milk,
  Sunrise,
  Sunset,
  IndianRupee,
  Wallet,
  Clock,
  Droplets,
  Plus,
  FileSpreadsheet,
  CalendarRange,
  AlertTriangle,
  ArrowUpRight,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import api from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import { formatCurrency, formatDisplayDate, formatNumber } from '../../utils/formatters';
import StatCard from '../../components/StatCard';
import { CardSkeleton } from '../../components/SkeletonLoader';

export default function DashboardPage() {
  const { dairy } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const res = await api.get('/dashboard/summary');
      setData(res.data?.data || null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="h-44 rounded-3xl bg-white border border-line animate-pulse" />
        <CardSkeleton count={8} />
      </div>
    );
  }

  const stats = data?.stats || {};
  const series = data?.dailySeries || [];

  return (
    <div className="space-y-6">
      {/* Dairy Welcome Banner */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative overflow-hidden rounded-3xl border border-line bg-white shadow-card"
      >
        <div className="grid lg:grid-cols-12">
          <div className="p-6 sm:p-8 lg:col-span-8 flex flex-col justify-between">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-indiaGreen-border bg-indiaGreen-soft px-3 py-1 text-xs font-semibold text-indiaGreen">
                <Droplets size={14} />
                100% Pure Village Buffalo Milk Collection Centre
              </div>
              <h2 className="mt-3 text-2xl font-bold text-ink sm:text-3xl">
                {dairy?.dairyName}
              </h2>
              <p className="mt-1.5 max-w-2xl text-sm text-muted">
                Live operational overview for {dairy?.village}, {dairy?.district}. All figures reflect verified MySQL collection, rate, feed, and farmer payout records.
              </p>
            </div>

            <div className="mt-6 flex flex-wrap gap-2.5">
              <Link to="/collections" className="btn-saffron">
                <Plus size={16} />
                Record Milk Collection
              </Link>
              <Link to="/farmers" className="btn-green">
                <Users size={16} />
                Manage Farmers
              </Link>
              <Link to="/reports/daily" className="btn-outline">
                <FileSpreadsheet size={16} />
                Daily Report
              </Link>
              <Link to="/reports/10-day" className="btn-outline">
                <CalendarRange size={16} />
                10-Day Summary
              </Link>
            </div>
          </div>

          <div className="relative h-48 lg:h-auto lg:col-span-4">
            <img
              src="/images/village-dairy-hero.jpg"
              alt="Village Buffalo Milk Collection"
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-ink/70 via-ink/15 to-transparent flex items-end p-4">
              <div className="rounded-xl bg-white/95 px-3.5 py-2 text-xs font-semibold text-ink shadow-sm">
                Today&apos;s Avg Buffalo FAT:{' '}
                <span className="text-indiaGreen font-bold">{formatNumber(stats.todaysAvgFat)}%</span>
              </div>
            </div>
          </div>
        </div>
      </motion.section>

      {/* 8 Dashboard Statistics Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          index={0}
          title="Total Buffalo Farmers"
          value={stats.totalBuffaloFarmers}
          subtitle={`${stats.allRegisteredFarmers || 0} registered suppliers`}
          icon={Users}
          accent="green"
        />
        <StatCard
          index={1}
          title="Today's Milk Collection"
          value={stats.todaysMilkCollection}
          decimals={2}
          suffix=" L"
          subtitle={`${stats.todaysEntries || 0} shift entries today`}
          icon={Milk}
          accent="saffron"
        />
        <StatCard
          index={2}
          title="Total Milk Litres"
          value={stats.totalMilkLitres}
          decimals={2}
          suffix=" L"
          subtitle="Cumulative buffalo milk collected"
          icon={Droplets}
          accent="green"
        />
        <StatCard
          index={3}
          title="Morning Milk Collection"
          value={stats.morningMilkCollection}
          decimals={2}
          suffix=" L"
          subtitle={`Value: ${formatCurrency(stats.todaysMorningAmount)}`}
          icon={Sunrise}
          accent="saffron"
        />
        <StatCard
          index={4}
          title="Evening Milk Collection"
          value={stats.eveningMilkCollection}
          decimals={2}
          suffix=" L"
          subtitle={`Value: ${formatCurrency(stats.todaysEveningAmount)}`}
          icon={Sunset}
          accent="saffron"
        />
        <StatCard
          index={5}
          title="Today's Milk Amount"
          value={stats.todaysMilkAmount}
          decimals={2}
          prefix="₹"
          subtitle="Verified backend rate calculation"
          icon={IndianRupee}
          accent="green"
        />
        <StatCard
          index={6}
          title="Total Payments"
          value={stats.totalPayments}
          decimals={2}
          prefix="₹"
          subtitle="Paid to buffalo farmers"
          icon={Wallet}
          accent="green"
        />
        <StatCard
          index={7}
          title="Pending Farmer Payments"
          value={stats.pendingFarmerPayments}
          decimals={2}
          prefix="₹"
          subtitle="Net balance payable across farmers"
          icon={Clock}
          accent={stats.pendingFarmerPayments > 0 ? 'saffron' : 'green'}
        />
      </section>

      {/* Recharts Analytics */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="dairy-card p-5 lg:col-span-7"
        >
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-ink">14-Day Morning vs Evening Collection</h3>
              <p className="text-xs text-muted">Daily buffalo milk volume in litres</p>
            </div>
            <span className="rounded-full bg-saffron-soft px-3 py-1 text-xs font-semibold text-saffron-deep">
              Litres / Shift
            </span>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={series}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E8E8E8" />
                <XAxis dataKey="label" tick={{ fill: '#737373', fontSize: 11 }} />
                <YAxis tick={{ fill: '#737373', fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    borderColor: '#E8E8E8',
                    backgroundColor: '#FFFFFF',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="morningLitres" name="Morning (L)" fill="#FF9933" radius={[6, 6, 0, 0]} />
                <Bar dataKey="eveningLitres" name="Evening (L)" fill="#138808" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="dairy-card p-5 lg:col-span-5"
        >
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-ink">Daily Milk Amount Trend</h3>
              <p className="text-xs text-muted">Total daily farmer earnings (₹)</p>
            </div>
            <span className="rounded-full bg-indiaGreen-soft px-3 py-1 text-xs font-semibold text-indiaGreen">
              INR Trend
            </span>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series}>
                <defs>
                  <linearGradient id="greenFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#138808" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#138808" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E8E8E8" />
                <XAxis dataKey="label" tick={{ fill: '#737373', fontSize: 11 }} />
                <YAxis tick={{ fill: '#737373', fontSize: 11 }} />
                <Tooltip
                  formatter={(value) => formatCurrency(value)}
                  contentStyle={{
                    borderRadius: '12px',
                    borderColor: '#E8E8E8',
                    backgroundColor: '#FFFFFF',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="totalAmount"
                  name="Milk Value (₹)"
                  stroke="#138808"
                  strokeWidth={2.5}
                  fill="url(#greenFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </motion.div>
      </section>

      {/* Bottom Panels: Recent Collections, Top Farmers, Low-Stock Feed */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="dairy-card p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-ink">Recent Buffalo Milk Collections</h3>
              <p className="text-xs text-muted">Latest morning & evening weigh-in records</p>
            </div>
            <Link to="/collections" className="inline-flex items-center gap-1 text-xs font-semibold text-saffron-deep hover:underline">
              View All <ArrowUpRight size={14} />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs uppercase text-muted">
                  <th className="py-2.5 pr-3">Date</th>
                  <th className="py-2.5 pr-3">Farmer</th>
                  <th className="py-2.5 pr-3">Shift</th>
                  <th className="py-2.5 pr-3 text-right">Litres</th>
                  <th className="py-2.5 pr-3 text-right">FAT</th>
                  <th className="py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {(data?.recentCollections || []).map((c) => (
                  <tr key={c.id} className="hover:bg-cream/60">
                    <td className="py-2.5 pr-3 text-xs text-muted">{formatDisplayDate(c.collection_date)}</td>
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold text-ink">{c.farmer_name}</p>
                      <p className="text-[11px] text-muted">{c.farmer_code}</p>
                    </td>
                    <td className="py-2.5 pr-3">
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
                    <td className="py-2.5 pr-3 text-right font-medium">{formatNumber(c.quantity_litres)} L</td>
                    <td className="py-2.5 pr-3 text-right">{formatNumber(c.fat)}%</td>
                    <td className="py-2.5 text-right font-bold text-indiaGreen">{formatCurrency(c.total_amount)}</td>
                  </tr>
                ))}
                {(data?.recentCollections || []).length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-xs text-muted">
                      No collections recorded yet. Record your first morning/evening buffalo milk entry!
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-6 lg:col-span-5">
          {/* Top Farmers */}
          <div className="dairy-card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold text-ink">Top Buffalo Milk Suppliers (30d)</h3>
              <Link to="/farmers" className="text-xs font-semibold text-indiaGreen hover:underline">
                Directory
              </Link>
            </div>
            <div className="space-y-2.5">
              {(data?.topFarmers || []).map((tf, idx) => (
                <Link
                  key={tf.id}
                  to={`/farmers/${tf.id}`}
                  className="flex items-center justify-between rounded-xl border border-line bg-cream/40 px-3.5 py-2.5 transition-colors hover:bg-saffron-soft/40"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-saffron-soft text-xs font-bold text-saffron-deep">
                      #{idx + 1}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-ink">{tf.farmer_name}</p>
                      <p className="text-[11px] text-muted">{tf.farmer_code} • Avg FAT {formatNumber(tf.avgFat)}%</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-indiaGreen">{formatNumber(tf.totalLitres)} L</p>
                    <p className="text-[11px] text-muted">{formatCurrency(tf.totalAmount)}</p>
                  </div>
                </Link>
              ))}
              {(data?.topFarmers || []).length === 0 && (
                <p className="py-3 text-center text-xs text-muted">Top suppliers appear once collections are saved.</p>
              )}
            </div>
          </div>

          {/* Low Stock Feed Alerts */}
          <div className="dairy-card p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle size={16} className="text-saffron-deep" />
                <h3 className="text-base font-bold text-ink">Cattle Feed Low-Stock Alerts</h3>
              </div>
              <Link to="/products" className="text-xs font-semibold text-saffron-deep hover:underline">
                Inventory
              </Link>
            </div>
            <div className="space-y-2">
              {(data?.lowStockProducts || []).map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-xl border border-danger-border bg-danger-soft/60 px-3.5 py-2"
                >
                  <div>
                    <p className="text-xs font-bold text-ink">{p.product_name}</p>
                    <p className="text-[11px] text-muted">{p.product_code} • Min: {formatNumber(p.low_stock_threshold)} {p.unit}</p>
                  </div>
                  <span className="rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-danger border border-danger-border">
                    {formatNumber(p.stock_quantity)} {p.unit}
                  </span>
                </div>
              ))}
              {(data?.lowStockProducts || []).length === 0 && (
                <p className="rounded-xl bg-indiaGreen-soft px-3.5 py-2.5 text-xs font-medium text-indiaGreen">
                  All cattle feed and dairy products are adequately stocked.
                </p>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
