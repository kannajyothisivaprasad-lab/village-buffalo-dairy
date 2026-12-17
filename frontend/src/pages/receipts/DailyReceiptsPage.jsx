import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Printer, FileDown, RotateCcw, Plus } from 'lucide-react';
import api from '../../services/api';
import { useToast } from '../../hooks/useToast';
import { exportDailyReceiptPDF, formatCurrency, formatDisplayDate, formatNumber } from '../../utils/formatters';
import EmptyState from '../../components/EmptyState';

export default function DailyReceiptsPage() {
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const [receipts, setReceipts] = useState([]);
  const [collectionsWithoutReceipt, setCollectionsWithoutReceipt] = useState([]);
  const [selectedReceipt, setSelectedReceipt] = useState(null);
  const [layoutMode, setLayoutMode] = useState('80MM');
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const [recRes, colRes] = await Promise.all([
        api.get('/receipts', { params: { receiptType: 'DAILY' } }),
        api.get('/collections'),
      ]);
      const recList = recRes.data?.data || [];
      setReceipts(recList);

      const issuedColIds = new Set(recList.map((r) => r.collection_id));
      const cols = (colRes.data?.data?.collections || []).filter((c) => !issuedColIds.has(c.id));
      setCollectionsWithoutReceipt(cols.slice(0, 20));

      const targetId = searchParams.get('receiptId');
      if (targetId) {
        await openReceiptDetail(targetId);
      } else if (recList.length > 0 && !selectedReceipt) {
        await openReceiptDetail(recList[0].id);
      }
    } finally {
      setLoading(false);
    }
  };

  const openReceiptDetail = async (id) => {
    const res = await api.get(`/receipts/${id}`);
    const detail = res.data?.data || null;
    setSelectedReceipt(detail);
    if (detail?.layout_format) {
      setLayoutMode(detail.layout_format);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGenerateFromCollection = async (collectionId) => {
    try {
      const res = await api.post('/receipts', {
        receiptType: 'DAILY',
        collectionId,
        layoutFormat: layoutMode,
      });
      const rec = res.data?.data;
      showToast(`Daily receipt ${rec.receipt_number} issued.`);
      await loadData();
      if (rec?.id) await openReceiptDetail(rec.id);
    } catch (err) {
      showToast(err.response?.data?.message || 'Unable to generate receipt.', 'error');
    }
  };

  const handlePrint = async () => {
    if (!selectedReceipt) return;
    try {
      await api.post(`/receipts/${selectedReceipt.id}/reprint`);
      await openReceiptDetail(selectedReceipt.id);
    } catch {
      // still allow browser print
    }
    window.print();
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-ink">Daily Morning & Evening Receipts</h2>
          <p className="text-sm text-muted">
            Generate, print, reprint, and download PDF receipts in 80mm thermal or A5 sheet format.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-line bg-white p-1">
            {['80MM', 'A5'].map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setLayoutMode(fmt)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                  layoutMode === fmt ? 'bg-saffron text-white' : 'text-muted hover:text-ink'
                }`}
              >
                {fmt === '80MM' ? '80mm Thermal' : 'A5 Sheet'}
              </button>
            ))}
          </div>
          <button type="button" onClick={handlePrint} disabled={!selectedReceipt} className="btn-saffron">
            <Printer size={16} /> Print / Reprint
          </button>
          <button
            type="button"
            onClick={() => exportDailyReceiptPDF({ ...selectedReceipt, layout_format: layoutMode })}
            disabled={!selectedReceipt}
            className="btn-green"
          >
            <FileDown size={16} /> PDF Receipt
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left List */}
        <div className="no-print space-y-5 lg:col-span-5">
          {collectionsWithoutReceipt.length > 0 && (
            <div className="dairy-card p-4 space-y-2.5">
              <p className="text-xs font-bold uppercase text-saffron-deep">
                Pending Collections Without Receipt
              </p>
              <div className="max-h-44 overflow-y-auto space-y-2">
                {collectionsWithoutReceipt.map((c) => (
                  <div key={c.id} className="flex items-center justify-between rounded-xl border border-line bg-cream/60 px-3 py-2 text-xs">
                    <div>
                      <p className="font-bold text-ink">
                        {c.farmer_code} • {c.farmer_name}
                      </p>
                      <p className="text-muted">
                        {formatDisplayDate(c.collection_date)} • {c.shift} • {formatNumber(c.quantity_litres)}L
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleGenerateFromCollection(c.id)}
                      className="btn-green px-2.5 py-1 text-xs"
                    >
                      <Plus size={13} /> Issue
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="dairy-card p-4 space-y-3">
            <h3 className="text-sm font-bold text-ink">Issued Daily Receipts ({receipts.length})</h3>
            <div className="max-h-[460px] overflow-y-auto space-y-2">
              {receipts.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => openReceiptDetail(r.id)}
                  className={`w-full text-left rounded-xl border p-3 transition-colors ${
                    selectedReceipt?.id === r.id
                      ? 'border-saffron bg-saffron-soft/60'
                      : 'border-line bg-white hover:bg-cream'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-ink">{r.receipt_number}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        r.shift === 'MORNING'
                          ? 'bg-saffron-soft text-saffron-deep'
                          : 'bg-indiaGreen-soft text-indiaGreen'
                      }`}
                    >
                      {r.shift}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-semibold text-ink">
                    {r.farmer_name} ({r.farmer_code})
                  </p>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-muted">
                    <span>{formatDisplayDate(r.receipt_date)} • {formatNumber(r.quantity_litres)}L</span>
                    <span className="font-bold text-indiaGreen">{formatCurrency(r.total_amount)}</span>
                  </div>
                </button>
              ))}
              {!loading && receipts.length === 0 && (
                <p className="py-6 text-center text-xs text-muted">No daily receipts issued yet.</p>
              )}
            </div>
          </div>
        </div>

        {/* Right Preview / Printable Receipt */}
        <div className="lg:col-span-7 flex justify-center">
          {!selectedReceipt ? (
            <EmptyState
              image="/images/milk-cans-pouring.jpg"
              title="Select or Issue a Daily Receipt"
              description="Choose a collection entry or issued receipt on the left to preview thermal 80mm or A5 layout."
            />
          ) : (
            <div
              className={`print-only-container dairy-card overflow-hidden bg-white ${
                layoutMode === '80MM' ? 'thermal-80mm w-full max-w-[340px]' : 'a5-sheet w-full max-w-[580px]'
              }`}
            >
              <div className="tricolor-hairline h-1.5 w-full" />
              <div className="p-5 sm:p-6 space-y-4">
                {/* Dairy Header */}
                <div className="text-center border-b border-dashed border-line pb-3">
                  <img
                    src={selectedReceipt.logo_url || '/images/dairy-logo.jpg'}
                    alt="Dairy Logo"
                    className="mx-auto mb-2 h-14 w-14 rounded-2xl border border-line object-cover"
                  />
                  <h3 className="text-base font-extrabold text-ink">{selectedReceipt.dairy_name}</h3>
                  <p className="text-xs text-muted">
                    {selectedReceipt.dairy_address || `${selectedReceipt.dairy_village}, ${selectedReceipt.dairy_district}`}
                  </p>
                  <p className="text-xs text-muted">Ph: {selectedReceipt.dairy_contact}</p>
                </div>

                {/* Meta */}
                <div className="flex items-center justify-between text-xs border-b border-dashed border-line pb-2.5">
                  <div>
                    <p className="text-muted">Receipt No</p>
                    <p className="font-bold text-ink">{selectedReceipt.receipt_number}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-muted">Date & Shift</p>
                    <p className="font-bold text-saffron-deep">
                      {formatDisplayDate(selectedReceipt.receipt_date)} • {selectedReceipt.shift}
                    </p>
                  </div>
                </div>

                {/* Farmer Details */}
                <div className="rounded-xl border border-line bg-cream/60 p-3 text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="text-muted">Farmer Name:</span>
                    <span className="font-bold text-ink">{selectedReceipt.farmer_name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted">Farmer Code:</span>
                    <span className="font-bold text-saffron-deep">{selectedReceipt.farmer_code}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted">Mobile:</span>
                    <span className="font-medium text-ink">{selectedReceipt.farmer_mobile}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted">Milk Type:</span>
                    <span className="font-bold text-indiaGreen">Buffalo</span>
                  </div>
                </div>

                {/* Measurements */}
                <div className="space-y-1.5 text-sm border-b border-dashed border-line pb-3">
                  <div className="flex justify-between">
                    <span className="text-muted">Quantity</span>
                    <span className="font-bold text-ink">{formatNumber(selectedReceipt.quantity_litres)} Litres</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted">FAT %</span>
                    <span className="font-bold text-ink">{formatNumber(selectedReceipt.fat)} %</span>
                  </div>
                  {Boolean(selectedReceipt.show_snf_on_receipt) && selectedReceipt.snf !== null && (
                    <div className="flex justify-between text-xs">
                      <span className="text-muted">SNF %</span>
                      <span className="font-semibold text-ink">{formatNumber(selectedReceipt.snf)} %</span>
                    </div>
                  )}
                  {Boolean(selectedReceipt.show_cnf_on_receipt) && selectedReceipt.cnf !== null && (
                    <div className="flex justify-between text-xs">
                      <span className="text-muted">CNF %</span>
                      <span className="font-semibold text-ink">{formatNumber(selectedReceipt.cnf)} %</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-muted">Rate</span>
                    <span className="font-semibold text-ink">{formatCurrency(selectedReceipt.rate)}</span>
                  </div>
                </div>

                {/* Total */}
                <div className="rounded-2xl border border-indiaGreen-border bg-indiaGreen-soft p-3.5 flex items-center justify-between">
                  <span className="text-sm font-bold text-indiaGreen">TOTAL AMOUNT</span>
                  <span className="text-2xl font-extrabold text-indiaGreen">
                    {formatCurrency(selectedReceipt.total_amount)}
                  </span>
                </div>

                {/* Footer */}
                <div className="text-center text-[11px] text-muted space-y-1 pt-1">
                  <p>Authorized By: <strong className="text-ink">{selectedReceipt.manager_name}</strong></p>
                  <p>{selectedReceipt.receipt_footer}</p>
                  <p className="inline-flex items-center gap-1 text-[10px]">
                    <RotateCcw size={10} /> Reprints: {selectedReceipt.reprint_count || 0}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
