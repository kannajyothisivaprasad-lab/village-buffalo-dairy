import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CalendarRange, FileText, Printer } from 'lucide-react';
import api from '../../services/api';
import { useToast } from '../../hooks/useToast';
import {
  addDaysISO,
  formatCurrency,
  formatDisplayDate,
  formatNumber,
  getTodayISO,
} from '../../utils/formatters';
import EmptyState from '../../components/EmptyState';

export default function TenDaySummaryPage() {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [farmers, setFarmers] = useState([]);
  const [farmerId, setFarmerId] = useState(searchParams.get('farmerId') || '');
  const [farmerCodeInput, setFarmerCodeInput] = useState('');
  const [startDate, setStartDate] = useState(addDaysISO(getTodayISO(), -9));
  const [endDate, setEndDate] = useState(getTodayISO());
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.get('/farmers').then((res) => {
      const list = res.data?.data?.farmers || [];
      setFarmers(list);
      const paramId = searchParams.get('farmerId');
      const target = paramId ? list.find((f) => String(f.id) === String(paramId)) : list[0];
      if (target) {
        setFarmerId(String(target.id));
        setFarmerCodeInput(target.farmer_code);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchSummary = async (fId = farmerId, sDate = startDate, eDate = endDate) => {
    if (!fId) return;
    setLoading(true);
    try {
      const res = await api.get(`/reports/10-day/${fId}`, {
        params: { startDate: sDate, endDate: eDate },
      });
      setReport(res.data?.data || null);
    } catch (err) {
      showToast(err.response?.data?.message || 'Unable to compute 10-day summary.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (farmerId) {
      fetchSummary(farmerId, startDate, endDate);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [farmerId]);

  const handleStartDateChange = (newStart) => {
    setStartDate(newStart);
    if (newStart) {
      setEndDate(addDaysISO(newStart, 9));
    }
  };

  const handleCodeLookup = (val) => {
    const code = val.toUpperCase();
    setFarmerCodeInput(code);
    const match = farmers.find((f) => f.farmer_code.toUpperCase() === code.trim());
    if (match) {
      setFarmerId(String(match.id));
    }
  };

  const handleGenerateReceipt = async () => {
    if (!farmerId) return;
    try {
      const res = await api.post('/receipts', {
        receiptType: 'TEN_DAY',
        farmerId: Number(farmerId),
        startDate,
        endDate,
        layoutFormat: 'A5',
      });
      const recId = res.data?.data?.id;
      showToast('10-Day Combined Receipt generated.');
      navigate(`/receipts/10-day?receiptId=${recId}`);
    } catch (err) {
      showToast(err.response?.data?.message || 'Unable to generate 10-day receipt.', 'error');
    }
  };

  const s = report?.summary || {};

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-ink">10-Day Farmer Summary</h2>
          <p className="text-sm text-muted">
            Day-by-day buffalo milk summary from actual MySQL records. Missing dates strictly display zero without inserting fake entries.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => window.print()} className="btn-outline" disabled={!report}>
            <Printer size={16} /> Print Summary
          </button>
          <button type="button" onClick={handleGenerateReceipt} className="btn-green" disabled={!report}>
            <FileText size={16} /> Generate 10-Day Receipt
          </button>
        </div>
      </div>

      {/* Controls */}
      <div className="no-print dairy-card p-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end">
        <div className="lg:col-span-2">
          <label className="label-text">Select Buffalo Farmer</label>
          <select
            value={farmerId}
            onChange={(e) => {
              const id = e.target.value;
              setFarmerId(id);
              const f = farmers.find((x) => String(x.id) === String(id));
              setFarmerCodeInput(f ? f.farmer_code : '');
            }}
            className="input-field"
          >
            <option value="">-- Choose Farmer --</option>
            {farmers.map((f) => (
              <option key={f.id} value={f.id}>
                {f.farmer_code} — {f.full_name} ({f.village})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label-text">Farmer Code</label>
          <input
            type="text"
            value={farmerCodeInput}
            onChange={(e) => handleCodeLookup(e.target.value)}
            placeholder="e.g. FRM-101"
            className="input-field font-semibold"
          />
        </div>
        <div>
          <label className="label-text">Start Date (Auto +9 Days)</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => handleStartDateChange(e.target.value)}
            className="input-field"
          />
        </div>
        <div className="flex gap-2 items-end">
          <div className="flex-1">
            <label className="label-text">End Date</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="input-field"
            />
          </div>
          <button
            type="button"
            onClick={() => fetchSummary(farmerId, startDate, endDate)}
            className="btn-saffron"
          >
            Load
          </button>
        </div>
      </div>

      {!report && !loading ? (
        <EmptyState
          image="/images/indian-buffalo-portrait.jpg"
          title="Select a Farmer to View 10-Day Summary"
          description="Pick any registered buffalo farmer and date window to inspect morning & evening yields and weighted FAT."
        />
      ) : (
        report && (
          <div className="print-only-container space-y-6">
            {/* Summary Metrics Grid (All 10 Required Metrics) */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <div className="dairy-card p-3.5">
                <p className="text-[11px] font-semibold uppercase text-muted">Total Morning Litres</p>
                <p className="mt-1 text-lg font-bold text-saffron-deep">{formatNumber(s.totalMorningLitres)} L</p>
              </div>
              <div className="dairy-card p-3.5">
                <p className="text-[11px] font-semibold uppercase text-muted">Total Evening Litres</p>
                <p className="mt-1 text-lg font-bold text-indiaGreen">{formatNumber(s.totalEveningLitres)} L</p>
              </div>
              <div className="dairy-card p-3.5">
                <p className="text-[11px] font-semibold uppercase text-muted">Total Milk Supplied</p>
                <p className="mt-1 text-lg font-bold text-ink">{formatNumber(s.totalMilk)} L</p>
              </div>
              <div className="dairy-card p-3.5">
                <p className="text-[11px] font-semibold uppercase text-muted">Morning Amount</p>
                <p className="mt-1 text-lg font-bold text-ink">{formatCurrency(s.totalMorningAmount)}</p>
              </div>
              <div className="dairy-card p-3.5">
                <p className="text-[11px] font-semibold uppercase text-muted">Evening Amount</p>
                <p className="mt-1 text-lg font-bold text-ink">{formatCurrency(s.totalEveningAmount)}</p>
              </div>
              <div className="dairy-card p-3.5 border-indiaGreen-border bg-indiaGreen-soft/50">
                <p className="text-[11px] font-semibold uppercase text-indiaGreen">Total 10-Day Amount</p>
                <p className="mt-1 text-lg font-extrabold text-indiaGreen">{formatCurrency(s.totalTenDayAmount)}</p>
              </div>
              <div className="dairy-card p-3.5">
                <p className="text-[11px] font-semibold uppercase text-muted">Weighted Avg FAT</p>
                <p className="mt-1 text-lg font-bold text-ink">{formatNumber(s.weightedAverageFat)} %</p>
              </div>
              <div className="dairy-card p-3.5">
                <p className="text-[11px] font-semibold uppercase text-muted">Collection Days</p>
                <p className="mt-1 text-lg font-bold text-ink">
                  {s.totalCollectionDays} / {report.period?.totalCalendarDays} days
                </p>
              </div>
              <div className="dairy-card p-3.5">
                <p className="text-[11px] font-semibold uppercase text-muted">Total Entries</p>
                <p className="mt-1 text-lg font-bold text-ink">{s.totalCollectionEntries}</p>
              </div>
              <div className="dairy-card p-3.5">
                <p className="text-[11px] font-semibold uppercase text-muted">Average Daily Milk</p>
                <p className="mt-1 text-lg font-bold text-saffron-deep">{formatNumber(s.averageDailyMilk)} L/day</p>
              </div>
            </div>

            {/* Daily Breakdown Table */}
            <div className="dairy-card overflow-hidden">
              <div className="border-b border-line bg-cream/60 px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CalendarRange size={17} className="text-saffron-deep" />
                  <span className="font-bold text-ink">
                    {report.farmer.full_name} ({report.farmer.farmer_code})
                  </span>
                  <span className="text-xs text-muted">
                    • {formatDisplayDate(report.period.startDate)} to {formatDisplayDate(report.period.endDate)}
                  </span>
                </div>
                <span className="text-xs font-semibold text-indiaGreen">
                  Remaining Balance: {formatCurrency(s.remainingBalance)}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-cream border-b border-line text-[11px] uppercase text-muted">
                    <tr>
                      <th className="px-3 py-2.5">Date</th>
                      <th className="px-3 py-2.5 text-right">M. Qty</th>
                      <th className="px-3 py-2.5 text-right">M. FAT</th>
                      <th className="px-3 py-2.5 text-right">M. Rate</th>
                      <th className="px-3 py-2.5 text-right">M. Amt</th>
                      <th className="px-3 py-2.5 text-right">E. Qty</th>
                      <th className="px-3 py-2.5 text-right">E. FAT</th>
                      <th className="px-3 py-2.5 text-right">E. Rate</th>
                      <th className="px-3 py-2.5 text-right">E. Amt</th>
                      <th className="px-3 py-2.5 text-right">Daily Qty</th>
                      <th className="px-3 py-2.5 text-right">Daily Amt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {report.dailyRows.map((d) => {
                      const hasCollection = d.dailyTotalQuantity > 0;
                      return (
                        <tr key={d.date} className={hasCollection ? 'hover:bg-cream/50' : 'bg-cream/30 text-muted'}>
                          <td className="px-3 py-2.5 text-xs font-medium">{formatDisplayDate(d.date)}</td>
                          <td className="px-3 py-2.5 text-right">{formatNumber(d.morningQuantity)}</td>
                          <td className="px-3 py-2.5 text-right text-xs">{formatNumber(d.morningFat)}</td>
                          <td className="px-3 py-2.5 text-right text-xs">{formatNumber(d.morningRate)}</td>
                          <td className="px-3 py-2.5 text-right">{formatCurrency(d.morningAmount)}</td>
                          <td className="px-3 py-2.5 text-right">{formatNumber(d.eveningQuantity)}</td>
                          <td className="px-3 py-2.5 text-right text-xs">{formatNumber(d.eveningFat)}</td>
                          <td className="px-3 py-2.5 text-right text-xs">{formatNumber(d.eveningRate)}</td>
                          <td className="px-3 py-2.5 text-right">{formatCurrency(d.eveningAmount)}</td>
                          <td className="px-3 py-2.5 text-right font-semibold">{formatNumber(d.dailyTotalQuantity)}</td>
                          <td className="px-3 py-2.5 text-right font-bold text-indiaGreen">
                            {formatCurrency(d.dailyTotalAmount)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )
      )}
    </div>
  );
}
