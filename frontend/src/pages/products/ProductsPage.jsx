import { useEffect, useState } from 'react';
import { Package, Plus, ShoppingBag, AlertTriangle, Pencil, CheckCircle2 } from 'lucide-react';
import api from '../../services/api';
import { useToast } from '../../hooks/useToast';
import { formatCurrency, formatDisplayDate, formatNumber, getTodayISO } from '../../utils/formatters';
import Modal from '../../components/Modal';
import FormAlert from '../../components/FormAlert';

const EMPTY_PRODUCT = {
  productName: '',
  productCode: '',
  category: 'Cattle Feed',
  unit: 'bag',
  purchasePrice: '',
  sellingPrice: '',
  stockQuantity: '0',
  lowStockThreshold: '5',
  description: '',
};

export default function ProductsPage() {
  const { showToast } = useToast();

  const [products, setProducts] = useState([]);
  const [summary, setSummary] = useState({});
  const [sales, setSales] = useState([]);
  const [salesSummary, setSalesSummary] = useState({});
  const [farmers, setFarmers] = useState([]);

  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [productForm, setProductForm] = useState(EMPTY_PRODUCT);
  const [productError, setProductError] = useState('');

  const [saleForm, setSaleForm] = useState({
    productId: '',
    farmerId: '',
    customerName: '',
    saleDate: getTodayISO(),
    quantity: '1',
    unitPrice: '',
    paymentStatus: 'CREDIT',
    paidAmount: '0',
    notes: '',
  });
  const [saleError, setSaleError] = useState('');
  const [savingSale, setSavingSale] = useState(false);

  const loadAll = async () => {
    const [pRes, sRes, fRes] = await Promise.all([
      api.get('/products'),
      api.get('/products/sales'),
      api.get('/farmers'),
    ]);
    const pList = pRes.data?.data?.products || [];
    setProducts(pList);
    setSummary(pRes.data?.data?.summary || {});
    setSales(sRes.data?.data?.sales || []);
    setSalesSummary(sRes.data?.data?.summary || {});
    setFarmers(fRes.data?.data?.farmers || []);

    if (pList.length > 0 && !saleForm.productId) {
      setSaleForm((prev) => ({
        ...prev,
        productId: String(pList[0].id),
        unitPrice: String(pList[0].selling_price),
      }));
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openAddProduct = () => {
    setEditingProduct(null);
    setProductForm(EMPTY_PRODUCT);
    setProductError('');
    setProductModalOpen(true);
  };

  const openEditProduct = (p) => {
    setEditingProduct(p);
    setProductForm({
      productName: p.product_name,
      productCode: p.product_code,
      category: p.category,
      unit: p.unit,
      purchasePrice: String(p.purchase_price),
      sellingPrice: String(p.selling_price),
      stockQuantity: String(p.stock_quantity),
      lowStockThreshold: String(p.low_stock_threshold),
      description: p.description || '',
    });
    setProductError('');
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    setProductError('');
    try {
      const payload = {
        ...productForm,
        purchasePrice: Number(productForm.purchasePrice),
        sellingPrice: Number(productForm.sellingPrice),
        stockQuantity: Number(productForm.stockQuantity),
        lowStockThreshold: Number(productForm.lowStockThreshold),
      };
      if (editingProduct) {
        await api.put(`/products/${editingProduct.id}`, payload);
        showToast('Product inventory updated.');
      } else {
        await api.post('/products', payload);
        showToast('New cattle feed / product added.');
      }
      setProductModalOpen(false);
      loadAll();
    } catch (err) {
      setProductError(err.response?.data?.message || 'Unable to save product.');
    }
  };

  const handleRecordSale = async (e) => {
    e.preventDefault();
    setSaleError('');
    setSavingSale(true);
    try {
      await api.post('/products/sales', {
        productId: Number(saleForm.productId),
        farmerId: saleForm.farmerId ? Number(saleForm.farmerId) : null,
        customerName: saleForm.customerName,
        saleDate: saleForm.saleDate,
        quantity: Number(saleForm.quantity),
        unitPrice: saleForm.unitPrice ? Number(saleForm.unitPrice) : undefined,
        paymentStatus: saleForm.paymentStatus,
        paidAmount: saleForm.paymentStatus === 'PARTIAL' ? Number(saleForm.paidAmount || 0) : undefined,
        notes: saleForm.notes,
      });
      showToast('Product sale recorded and stock updated.');
      setSaleForm((p) => ({ ...p, quantity: '1', notes: '', paidAmount: '0' }));
      loadAll();
    } catch (err) {
      setSaleError(err.response?.data?.message || 'Unable to record sale.');
    } finally {
      setSavingSale(false);
    }
  };

  const handleMarkSalePaid = async (sale) => {
    try {
      await api.put(`/products/sales/${sale.id}/payment`, {
        paidAmount: Number(sale.total_amount),
        paymentStatus: 'PAID',
      });
      showToast('Sale marked as PAID.');
      loadAll();
    } catch {
      showToast('Failed to update sale payment.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-ink">Product & Cattle Feed Management</h2>
          <p className="text-sm text-muted">
            Manage buffalo cattle feed, mineral mixtures, dairy products, low-stock alerts, and farmer credit sales.
          </p>
        </div>
        <button type="button" onClick={openAddProduct} className="btn-saffron">
          <Plus size={16} /> Add Feed / Product
        </button>
      </div>

      {/* Showcase Strip */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="dairy-card p-4 lg:col-span-8 grid grid-cols-2 gap-4 sm:grid-cols-4 items-center">
          <div>
            <p className="text-xs font-semibold uppercase text-muted">Total Products</p>
            <p className="mt-1 text-2xl font-bold text-ink">{summary.totalProducts || 0}</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase text-muted">Low Stock Items</p>
            <p className="mt-1 text-2xl font-bold text-danger">{summary.lowStockCount || 0}</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase text-muted">Inventory Value</p>
            <p className="mt-1 text-xl font-bold text-indiaGreen">{formatCurrency(summary.totalInventoryValue)}</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase text-muted">Sales Revenue</p>
            <p className="mt-1 text-xl font-bold text-saffron-deep">{formatCurrency(salesSummary.totalSalesAmount)}</p>
          </div>
        </div>
        <div className="dairy-card overflow-hidden lg:col-span-4 grid grid-cols-2">
          <img src="/images/buffalo-feeding.jpg" alt="Buffalo Feeding" className="h-28 w-full object-cover" />
          <img src="/images/buffalo-milk-products.jpg" alt="Buffalo Products" className="h-28 w-full object-cover" />
        </div>
      </div>

      {/* Inventory + Record Sale */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="dairy-card p-5 lg:col-span-7 space-y-3">
          <div className="flex items-center gap-2">
            <Package size={18} className="text-saffron-deep" />
            <h3 className="text-base font-bold text-ink">Product & Cattle Feed Inventory</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-cream border-b border-line text-[11px] uppercase text-muted">
                <tr>
                  <th className="px-3 py-2.5">Code / Item</th>
                  <th className="px-3 py-2.5 text-right">Purchase</th>
                  <th className="px-3 py-2.5 text-right">Selling</th>
                  <th className="px-3 py-2.5 text-right">Stock</th>
                  <th className="px-3 py-2.5 text-right">Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {products.map((p) => (
                  <tr key={p.id} className="hover:bg-cream/50">
                    <td className="px-3 py-2.5">
                      <p className="font-bold text-ink">{p.product_name}</p>
                      <p className="text-[11px] text-muted">
                        {p.product_code} • {p.category}
                      </p>
                    </td>
                    <td className="px-3 py-2.5 text-right text-muted">{formatCurrency(p.purchase_price)}</td>
                    <td className="px-3 py-2.5 text-right font-bold text-indiaGreen">
                      {formatCurrency(p.selling_price)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-bold ${
                          p.is_low_stock
                            ? 'bg-danger-soft text-danger border border-danger-border'
                            : 'bg-indiaGreen-soft text-indiaGreen'
                        }`}
                      >
                        {Boolean(p.is_low_stock) && <AlertTriangle size={11} />}
                        {formatNumber(p.stock_quantity)} {p.unit}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => openEditProduct(p)}
                        className="rounded-lg border border-line p-1.5 text-saffron-deep hover:bg-saffron-soft"
                      >
                        <Pencil size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Record Product Sale Form */}
        <form onSubmit={handleRecordSale} className="dairy-card p-5 lg:col-span-5 space-y-3.5">
          <div className="flex items-center gap-2 border-b border-line pb-2.5">
            <ShoppingBag size={18} className="text-indiaGreen" />
            <h3 className="text-base font-bold text-ink">Record Feed / Product Sale</h3>
          </div>
          <FormAlert message={saleError} />

          <div>
            <label className="label-text">Product *</label>
            <select
              required
              value={saleForm.productId}
              onChange={(e) => {
                const pid = e.target.value;
                const prod = products.find((x) => String(x.id) === String(pid));
                setSaleForm((p) => ({
                  ...p,
                  productId: pid,
                  unitPrice: prod ? String(prod.selling_price) : p.unitPrice,
                }));
              }}
              className="input-field"
            >
              <option value="">-- Select Product --</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.product_name} (Stock: {formatNumber(p.stock_quantity)} {p.unit})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label-text">Farmer (Optional)</label>
              <select
                value={saleForm.farmerId}
                onChange={(e) => setSaleForm({ ...saleForm, farmerId: e.target.value })}
                className="input-field"
              >
                <option value="">Walk-in Customer</option>
                {farmers.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.farmer_code} — {f.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Sale Date *</label>
              <input
                type="date"
                required
                value={saleForm.saleDate}
                onChange={(e) => setSaleForm({ ...saleForm, saleDate: e.target.value })}
                className="input-field"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="label-text">Quantity *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={saleForm.quantity}
                onChange={(e) => setSaleForm({ ...saleForm, quantity: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Unit Price (₹)</label>
              <input
                type="number"
                step="0.01"
                required
                value={saleForm.unitPrice}
                onChange={(e) => setSaleForm({ ...saleForm, unitPrice: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Payment Status</label>
              <select
                value={saleForm.paymentStatus}
                onChange={(e) => setSaleForm({ ...saleForm, paymentStatus: e.target.value })}
                className="input-field"
              >
                <option value="CREDIT">Credit (Deduct Bill)</option>
                <option value="PAID">Paid Cash</option>
                <option value="PARTIAL">Partial</option>
                <option value="PENDING">Pending</option>
              </select>
            </div>
          </div>

          {saleForm.paymentStatus === 'PARTIAL' && (
            <div>
              <label className="label-text">Paid Amount Now (₹)</label>
              <input
                type="number"
                step="0.01"
                value={saleForm.paidAmount}
                onChange={(e) => setSaleForm({ ...saleForm, paidAmount: e.target.value })}
                className="input-field"
              />
            </div>
          )}

          <div className="rounded-xl bg-saffron-soft border border-saffron-border px-3.5 py-2.5 flex justify-between items-center text-sm font-bold">
            <span className="text-saffron-deep">Sale Total:</span>
            <span className="text-ink">
              {formatCurrency(Number(saleForm.quantity || 0) * Number(saleForm.unitPrice || 0))}
            </span>
          </div>

          <button type="submit" disabled={savingSale} className="btn-green w-full">
            <CheckCircle2 size={16} />
            {savingSale ? 'Recording Sale...' : 'Save Sale & Update Stock'}
          </button>
        </form>
      </div>

      {/* Product Sales Report Table */}
      <div className="dairy-card p-5 space-y-3">
        <h3 className="text-base font-bold text-ink">Product & Cattle Feed Sales Report</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-cream border-b border-line text-xs uppercase text-muted">
              <tr>
                <th className="px-3 py-2.5">Date</th>
                <th className="px-3 py-2.5">Product</th>
                <th className="px-3 py-2.5">Farmer / Customer</th>
                <th className="px-3 py-2.5 text-right">Qty</th>
                <th className="px-3 py-2.5 text-right">Total</th>
                <th className="px-3 py-2.5 text-right">Paid</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {sales.map((s) => (
                <tr key={s.id} className="hover:bg-cream/50">
                  <td className="px-3 py-2.5 text-xs text-muted">{formatDisplayDate(s.sale_date)}</td>
                  <td className="px-3 py-2.5 font-semibold text-ink">{s.product_name}</td>
                  <td className="px-3 py-2.5 text-xs">
                    {s.farmer_name ? `${s.farmer_name} (${s.farmer_code})` : s.customer_name || 'Walk-in'}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {formatNumber(s.quantity)} {s.unit}
                  </td>
                  <td className="px-3 py-2.5 text-right font-bold">{formatCurrency(s.total_amount)}</td>
                  <td className="px-3 py-2.5 text-right text-indiaGreen">{formatCurrency(s.paid_amount)}</td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        s.payment_status === 'PAID'
                          ? 'bg-indiaGreen-soft text-indiaGreen'
                          : 'bg-saffron-soft text-saffron-deep'
                      }`}
                    >
                      {s.payment_status}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {s.payment_status !== 'PAID' && (
                      <button
                        type="button"
                        onClick={() => handleMarkSalePaid(s)}
                        className="btn-outline px-2.5 py-1 text-xs"
                      >
                        Mark Paid
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {sales.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-xs text-muted">
                    No product or cattle feed sales recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Product Modal */}
      <Modal
        open={productModalOpen}
        onClose={() => setProductModalOpen(false)}
        title={editingProduct ? `Edit Product (${editingProduct.product_code})` : 'Add Cattle Feed / Dairy Product'}
      >
        <form onSubmit={handleSaveProduct} className="space-y-4">
          <FormAlert message={productError} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="label-text">Product Code *</label>
              <input
                type="text"
                required
                value={productForm.productCode}
                onChange={(e) => setProductForm({ ...productForm, productCode: e.target.value.toUpperCase() })}
                placeholder="e.g. FEED-502"
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Product Name *</label>
              <input
                type="text"
                required
                value={productForm.productName}
                onChange={(e) => setProductForm({ ...productForm, productName: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Category</label>
              <select
                value={productForm.category}
                onChange={(e) => setProductForm({ ...productForm, category: e.target.value })}
                className="input-field"
              >
                <option value="Cattle Feed">Cattle Feed</option>
                <option value="Supplements">Supplements</option>
                <option value="Milk Products">Milk Products</option>
                <option value="Equipment">Equipment</option>
              </select>
            </div>
            <div>
              <label className="label-text">Unit</label>
              <input
                type="text"
                required
                value={productForm.unit}
                onChange={(e) => setProductForm({ ...productForm, unit: e.target.value })}
                placeholder="bag / kg / bottle"
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Purchase Price (₹) *</label>
              <input
                type="number"
                step="0.01"
                required
                value={productForm.purchasePrice}
                onChange={(e) => setProductForm({ ...productForm, purchasePrice: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Selling Price (₹) *</label>
              <input
                type="number"
                step="0.01"
                required
                value={productForm.sellingPrice}
                onChange={(e) => setProductForm({ ...productForm, sellingPrice: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Stock Quantity *</label>
              <input
                type="number"
                step="0.01"
                required
                value={productForm.stockQuantity}
                onChange={(e) => setProductForm({ ...productForm, stockQuantity: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Low Stock Alert Threshold</label>
              <input
                type="number"
                step="0.01"
                value={productForm.lowStockThreshold}
                onChange={(e) => setProductForm({ ...productForm, lowStockThreshold: e.target.value })}
                className="input-field"
              />
            </div>
          </div>
          <div>
            <label className="label-text">Description</label>
            <input
              type="text"
              value={productForm.description}
              onChange={(e) => setProductForm({ ...productForm, description: e.target.value })}
              className="input-field"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setProductModalOpen(false)} className="btn-outline">
              Cancel
            </button>
            <button type="submit" className="btn-saffron">
              Save Product
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
