import { useEffect, useState } from 'react';
import { Printer, FileDown, FileSpreadsheet, Search } from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import {
  exportDailyReportExcel,
  exportDailyReportPDF,
  formatCurrency,
  formatDisplayDate,
  formatNumber,
  getTodayISO,
} from '../../utils/formatters';
import EmptyState from '../../components/EmptyState';

export default function DailyReportPage() {
  const { dairy } = useAuth();
  const { showToast } = useToast();

  const [farmers, setFarmers] = useState([]);
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState({});
  const [loading, setLoading] = useState(true);

  const [filters, setFilters] = useState({
    date: getTodayISO(),
    startDate: '',
    endDate: '',
    farmerId: '',
    shift: 'ALL',
    search: '',
  });

  const loadReport = async (f = filters) => {
    setLoading(true);
    try {
      const res = await api.get('/reports/daily', {
        params: {
          date: f.startDate && f.endDate ? undefined : f.date || undefined,
          startDate: f.startDate || undefined,
          endDate: f.endDate || undefined,
          farmerId: f.farmerId || undefined,
          shift: f.shift,
          search: f.search || undefined,
        },
      });
      setRows(res.data?.data?.rows || []);
      setSummary(res.data?.data?.summary || {});
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to load daily report', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    api.get('/farmers').then((res) => setFarmers(res.data?.data?.farmers || []));
    loadReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleReset = () => {
    const clean = { date: getTodayISO(), startDate: '', endDate: '', farmerId: '', shift: 'ALL', search: '' };
    setFilters(clean);
    loadReport(clean);
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-ink">Daily Farmer-Wise Collection Report</h2>
          <p className="text-sm text-muted">
            Side-by-side Morning and Evening buffalo milk totals calculated from MySQL collection records.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => window.print()} className="btn-outline">
            <Printer size={16} /> Print
          </button>
          <button
            type="button"
            onClick={() =>
              exportDailyReportPDF({
                dairy,
                rows,
                summary,
                subtitle: filters.date ? formatDisplayDate(filters.date) : `${filters.startDate} to ${filters.endDate}`,
              })
            }
            disabled={rows.length === 0}
            className="btn-saffron"
          >
            <FileDown size={16} /> PDF Export
          </button>
          <button
            type="button"
            onClick={() => exportDailyReportExcel({ rows, summary })}
            disabled={rows.length === 0}
            className="btn-green"
          >
            <FileSpreadsheet size={16} /> Excel Export
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="no-print dairy-card p-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6 items-end">
        <div>
          <label className="label-text">Single Date</label>
          <input
            type="date"
            value={filters.date}
            onChange={(e) => setFilters({ ...filters, date: e.target.value, startDate: '', endDate: '' })}
            className="input-field"
          />
        </div>
        <div>
          <label className="label-text">Or From Date</label>
          <input
            type="date"
            value={filters.startDate}
            onChange={(e) => setFilters({ ...filters, startDate: e.target.value, date: '' })}
            className="input-field"
          />
        </div>
        <div>
          <label className="label-text">To Date</label>
          <input
            type="date"
            value={filters.endDate}
            onChange={(e) => setFilters({ ...filters, endDate: e.target.value, date: '' })}
            className="input-field"
          />
        </div>
        <div>
          <label className="label-text">Farmer</label>
          <select
            value={filters.farmerId}
            onChange={(e) => setFilters({ ...filters, farmerId: e.target.value })}
            className="input-field"
          >
            <option value="">All Farmers</option>
            {farmers.map((f) => (
              <option key={f.id} value={f.id}>
                {f.farmer_code} — {f.full_name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label-text">Shift</label>
          <select
            value={filters.shift}
            onChange={(e) => setFilters({ ...filters, shift: e.target.value })}
            className="input-field"
          >
            <option value="ALL">Morning & Evening</option>
            <option value="MORNING">Morning Only</option>
            <option value="EVENING">Evening Only</option>
          </select>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => loadReport(filters)} className="btn-saffron flex-1">
            Filter
          </button>
          <button type="button" onClick={handleReset} className="btn-outline">
            Today
          </button>
        </div>
        <div className="sm:col-span-2 lg:col-span-6 relative">
          <Search size={15} className="absolute left-3.5 top-3 text-muted" />
          <input
            type="text"
            value={filters.search}
            onChange={(e) => setFilters({ ...filters, search: e.target.value })}
            placeholder="Quick search farmer code, name, or village..."
            className="input-field pl-9"
          />
        </div>
      </div>

      {/* Print Header */}
      <div className="print-only-container dairy-card overflow-hidden">
        <div className="border-b border-line bg-cream/60 px-6 py-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-bold text-ink">{dairy?.dairyName} — Daily Buffalo Milk Report</h3>
            <p className="text-xs text-muted">
              {dairy?.village}, {dairy?.district} • {rows.length} Farmer-Day Entries
            </p>
          </div>
          <div className="flex gap-6 text-right">
            <div>
              <p className="text-[11px] uppercase text-muted">Total Litres</p>
              <p className="text-base font-bold text-saffron-deep">{formatNumber(summary.totalLitres)} L</p>
            </div>
            <div>
              <p className="text-[11px] uppercase text-muted">Total Amount</p>
              <p className="text-base font-bold text-indiaGreen">{formatCurrency(summary.totalAmount)}</p>
            </div>
          </div>
        </div>

        {!loading && rows.length === 0 ? (
          <div className="p-6">
            <EmptyState
              image="/images/milk-testing-equipment.jpg"
              title="No Daily Report Rows"
              description="Try switching to a date range or recording buffalo milk entries for today."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-cream border-b border-line text-[11px] uppercase text-muted">
                <tr>
                  <th className="px-3 py-3">Date</th>
                  <th className="px-3 py-3">Code</th>
                  <th className="px-3 py-3">Farmer Name</th>
                  <th className="px-3 py-3 text-right">M. Litres</th>
                  <th className="px-3 py-3 text-right">M. FAT</th>
                  <th className="px-3 py-3 text-right">M. Amount</th>
                  <th className="px-3 py-3 text-right">E. Litres</th>
                  <th className="px-3 py-3 text-right">E. FAT</th>
                  <th className="px-3 py-3 text-right">E. Amount</th>
                  <th className="px-3 py-3 text-right">Total L</th>
                  <th className="px-3 py-3 text-right">Total Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((r, idx) => (
                  <tr key={`${r.collection_date}-${r.farmer_id}-${idx}`} className="hover:bg-cream/50">
                    <td className="px-3 py-2.5 text-xs text-muted">{formatDisplayDate(r.collection_date)}</td>
                    <td className="px-3 py-2.5 font-semibold text-saffron-deep">{r.farmer_code}</td>
                    <td className="px-3 py-2.5 font-semibold text-ink">{r.farmer_name}</td>
                    <td className="px-3 py-2.5 text-right">{formatNumber(r.morning_litres)}</td>
                    <td className="px-3 py-2.5 text-right text-xs">{formatNumber(r.morning_fat)}%</td>
                    <td className="px-3 py-2.5 text-right">{formatCurrency(r.morning_amount)}</td>
                    <td className="px-3 py-2.5 text-right">{formatNumber(r.evening_litres)}</td>
                    <td className="px-3 py-2.5 text-right text-xs">{formatNumber(r.evening_fat)}%</td>
                    <td className="px-3 py-2.5 text-right">{formatCurrency(r.evening_amount)}</td>
                    <td className="px-3 py-2.5 text-right font-bold">{formatNumber(r.total_litres)}</td>
                    <td className="px-3 py-2.5 text-right font-bold text-indiaGreen">
                      {formatCurrency(r.total_amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-saffron-soft/70 border-t-2 border-saffron-border font-bold text-ink">
                <tr>
                  <td colSpan={3} className="px-3 py-3 text-xs uppercase">
                    Grand Totals ({summary.rowCount || 0} rows)
                  </td>
                  <td className="px-3 py-3 text-right">{formatNumber(summary.totalMorningLitres)}</td>
                  <td className="px-3 py-3" />
                  <td className="px-3 py-3 text-right">{formatCurrency(summary.totalMorningAmount)}</td>
                  <td className="px-3 py-3 text-right">{formatNumber(summary.totalEveningLitres)}</td>
                  <td className="px-3 py-3" />
                  <td className="px-3 py-3 text-right">{formatCurrency(summary.totalEveningAmount)}</td>
                  <td className="px-3 py-3 text-right">{formatNumber(summary.totalLitres)} L</td>
                  <td className="px-3 py-3 text-right text-indiaGreen">{formatCurrency(summary.totalAmount)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
