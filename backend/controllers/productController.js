const { query, withTransaction } = require('../config/db');
const { AppError } = require('../middleware/errorMiddleware');
const { getLocalDateISO } = require('../utils/dateUtils');
const { logAudit } = require('../utils/audit');
const { round2 } = require('../utils/finance');

exports.listProducts = async (req, res) => {
  const { search = '', category = '', lowStockOnly = '' } = req.query;
  const where = ['dairy_id = ?', 'is_active = 1'];
  const params = [req.dairyId];

  if (search.trim()) {
    const like = `%${search.trim()}%`;
    where.push('(product_name LIKE ? OR product_code LIKE ?)');
    params.push(like, like);
  }
  if (category && category !== 'ALL') {
    where.push('category = ?');
    params.push(category);
  }
  if (lowStockOnly === 'true') {
    where.push('stock_quantity <= low_stock_threshold');
  }

  const products = await query(
    `SELECT *, (stock_quantity <= low_stock_threshold) AS is_low_stock
     FROM products
     WHERE ${where.join(' AND ')}
     ORDER BY product_name ASC`,
    params
  );

  const lowStockCount = products.filter((p) => Boolean(p.is_low_stock)).length;

  res.json({
    success: true,
    data: {
      products,
      summary: {
        totalProducts: products.length,
        lowStockCount,
        totalInventoryValue: round2(
          products.reduce((s, p) => s + Number(p.purchase_price) * Number(p.stock_quantity), 0)
        ),
      },
    },
  });
};

exports.createProduct = async (req, res) => {
  const {
    productName,
    productCode,
    category = 'Cattle Feed',
    unit = 'bag',
    purchasePrice,
    sellingPrice,
    stockQuantity = 0,
    lowStockThreshold = 5,
    description = '',
  } = req.body;

  const cleanCode = productCode.trim().toUpperCase();

  const created = await withTransaction(async (conn) => {
    const [dup] = await conn.execute(
      'SELECT id FROM products WHERE dairy_id = ? AND UPPER(product_code) = ? LIMIT 1',
      [req.dairyId, cleanCode]
    );
    if (dup.length) {
      throw new AppError(`Product code "${cleanCode}" already exists.`, 409);
    }

    const [ins] = await conn.execute(
      `INSERT INTO products (
        dairy_id, product_code, product_name, category, unit,
        purchase_price, selling_price, stock_quantity, low_stock_threshold, description
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.dairyId,
        cleanCode,
        productName.trim(),
        category.trim(),
        unit.trim(),
        round2(purchasePrice),
        round2(sellingPrice),
        round2(stockQuantity),
        round2(lowStockThreshold),
        description ? description.trim() : null,
      ]
    );

    await logAudit(
      {
        dairyId: req.dairyId,
        userId: req.user.id,
        action: 'PRODUCT_CREATED',
        entityType: 'product',
        entityId: ins.insertId,
        summary: `Added product "${productName.trim()}" (${cleanCode})`,
        ipAddress: req.ip,
      },
      conn
    );

    const [rows] = await conn.execute('SELECT * FROM products WHERE id = ?', [ins.insertId]);
    return rows[0];
  });

  res.status(201).json({
    success: true,
    message: 'Product added to inventory successfully.',
    data: created,
  });
};

exports.updateProduct = async (req, res) => {
  const productId = Number(req.params.id);
  const {
    productName,
    productCode,
    category,
    unit,
    purchasePrice,
    sellingPrice,
    stockQuantity,
    lowStockThreshold,
    description,
  } = req.body;

  const updated = await withTransaction(async (conn) => {
    const [rows] = await conn.execute(
      'SELECT * FROM products WHERE id = ? AND dairy_id = ? AND is_active = 1 FOR UPDATE',
      [productId, req.dairyId]
    );
    if (!rows.length) {
      throw new AppError('Product not found.', 404);
    }
    const existing = rows[0];
    const nextCode = productCode ? productCode.trim().toUpperCase() : existing.product_code;

    const [dup] = await conn.execute(
      'SELECT id FROM products WHERE dairy_id = ? AND UPPER(product_code) = ? AND id <> ? LIMIT 1',
      [req.dairyId, nextCode, productId]
    );
    if (dup.length) {
      throw new AppError(`Product code "${nextCode}" already belongs to another item.`, 409);
    }

    await conn.execute(
      `UPDATE products
       SET product_code = ?, product_name = ?, category = ?, unit = ?,
           purchase_price = ?, selling_price = ?, stock_quantity = ?,
           low_stock_threshold = ?, description = ?
       WHERE id = ? AND dairy_id = ?`,
      [
        nextCode,
        productName !== undefined ? productName.trim() : existing.product_name,
        category !== undefined ? category.trim() : existing.category,
        unit !== undefined ? unit.trim() : existing.unit,
        purchasePrice !== undefined ? round2(purchasePrice) : existing.purchase_price,
        sellingPrice !== undefined ? round2(sellingPrice) : existing.selling_price,
        stockQuantity !== undefined ? round2(stockQuantity) : existing.stock_quantity,
        lowStockThreshold !== undefined ? round2(lowStockThreshold) : existing.low_stock_threshold,
        description !== undefined ? (description ? description.trim() : null) : existing.description,
        productId,
        req.dairyId,
      ]
    );

    await logAudit(
      {
        dairyId: req.dairyId,
        userId: req.user.id,
        action: 'PRODUCT_UPDATED',
        entityType: 'product',
        entityId: productId,
        summary: `Updated product "${productName || existing.product_name}" (Stock: ${stockQuantity ?? existing.stock_quantity})`,
        ipAddress: req.ip,
      },
      conn
    );

    const [out] = await conn.execute('SELECT * FROM products WHERE id = ?', [productId]);
    return out[0];
  });

  res.json({
    success: true,
    message: 'Product updated successfully.',
    data: updated,
  });
};

exports.deleteProduct = async (req, res) => {
  const productId = Number(req.params.id);
  await query('UPDATE products SET is_active = 0 WHERE id = ? AND dairy_id = ?', [
    productId,
    req.dairyId,
  ]);
  await logAudit({
    dairyId: req.dairyId,
    userId: req.user.id,
    action: 'PRODUCT_DELETED',
    entityType: 'product',
    entityId: productId,
    summary: `Archived product #${productId}`,
    ipAddress: req.ip,
  });
  res.json({ success: true, message: 'Product removed from active catalog.' });
};

exports.listProductSales = async (req, res) => {
  const { startDate = '', endDate = '', farmerId = '', paymentStatus = '', search = '' } = req.query;
  const where = ['ps.dairy_id = ?'];
  const params = [req.dairyId];

  if (startDate && endDate) {
    where.push('ps.sale_date BETWEEN ? AND ?');
    params.push(startDate, endDate);
  }
  if (farmerId) {
    where.push('ps.farmer_id = ?');
    params.push(Number(farmerId));
  }
  if (paymentStatus && paymentStatus !== 'ALL') {
    where.push('ps.payment_status = ?');
    params.push(paymentStatus.toUpperCase());
  }
  if (search.trim()) {
    const like = `%${search.trim()}%`;
    where.push('(p.product_name LIKE ? OR p.product_code LIKE ? OR ps.customer_name LIKE ? OR f.farmer_code LIKE ?)');
    params.push(like, like, like, like);
  }

  const sales = await query(
    `SELECT ps.*, p.product_name, p.product_code, p.unit,
            f.farmer_code, CONCAT(f.first_name, ' ', f.last_name) AS farmer_name
     FROM product_sales ps
     INNER JOIN products p ON p.id = ps.product_id
     LEFT JOIN farmers f ON f.id = ps.farmer_id
     WHERE ${where.join(' AND ')}
     ORDER BY ps.sale_date DESC, ps.created_at DESC
     LIMIT 200`,
    params
  );

  const totalSalesAmount = round2(sales.reduce((s, r) => s + Number(r.total_amount || 0), 0));
  const totalCollected = round2(sales.reduce((s, r) => s + Number(r.paid_amount || 0), 0));
  const totalPending = round2(totalSalesAmount - totalCollected);

  res.json({
    success: true,
    data: {
      sales,
      summary: {
        count: sales.length,
        totalSalesAmount,
        totalCollected,
        totalPending,
      },
    },
  });
};

exports.createProductSale = async (req, res) => {
  const {
    productId,
    farmerId = null,
    customerName = '',
    saleDate,
    quantity,
    unitPrice,
    paymentStatus = 'PAID',
    paidAmount,
    notes = '',
  } = req.body;

  const qtyVal = round2(quantity);
  if (qtyVal <= 0) {
    throw new AppError('Sale quantity must be greater than zero.', 422);
  }

  const sale = await withTransaction(async (conn) => {
    const [prodRows] = await conn.execute(
      'SELECT * FROM products WHERE id = ? AND dairy_id = ? AND is_active = 1 FOR UPDATE',
      [Number(productId), req.dairyId]
    );
    if (!prodRows.length) {
      throw new AppError('Product not found.', 404);
    }
    const product = prodRows[0];

    if (Number(product.stock_quantity) < qtyVal) {
      throw new AppError(
        `Insufficient stock for ${product.product_name}. Available: ${product.stock_quantity} ${product.unit}.`,
        400
      );
    }

    let resolvedCustomerName = customerName ? customerName.trim() : null;
    if (farmerId) {
      const [fRows] = await conn.execute(
        'SELECT id, first_name, last_name FROM farmers WHERE id = ? AND dairy_id = ? AND is_deleted = 0',
        [Number(farmerId), req.dairyId]
      );
      if (!fRows.length) {
        throw new AppError('Selected farmer not found.', 404);
      }
      if (!resolvedCustomerName) {
        resolvedCustomerName = `${fRows[0].first_name} ${fRows[0].last_name}`.trim();
      }
    }

    const priceVal = unitPrice !== undefined && Number(unitPrice) > 0 ? round2(unitPrice) : round2(product.selling_price);
    const totalAmount = round2(priceVal * qtyVal);
    const cleanStatus = String(paymentStatus || 'PAID').toUpperCase();

    let paidVal = 0;
    if (cleanStatus === 'PAID') {
      paidVal = totalAmount;
    } else if (cleanStatus === 'PARTIAL') {
      paidVal = Math.min(totalAmount, Math.max(0, round2(paidAmount || 0)));
    } else {
      paidVal = 0;
    }

    const nextStock = round2(Number(product.stock_quantity) - qtyVal);
    await conn.execute('UPDATE products SET stock_quantity = ? WHERE id = ?', [nextStock, product.id]);

    const [ins] = await conn.execute(
      `INSERT INTO product_sales (
        dairy_id, product_id, farmer_id, customer_name, sale_date, quantity,
        unit_price, total_amount, paid_amount, payment_status, notes, recorded_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.dairyId,
        product.id,
        farmerId ? Number(farmerId) : null,
        resolvedCustomerName,
        saleDate || getLocalDateISO(),
        qtyVal,
        priceVal,
        totalAmount,
        paidVal,
        cleanStatus,
        notes ? notes.trim() : null,
        req.user.id,
      ]
    );

    await logAudit(
      {
        dairyId: req.dairyId,
        userId: req.user.id,
        action: 'PRODUCT_SALE_RECORDED',
        entityType: 'product_sale',
        entityId: ins.insertId,
        summary: `Sold ${qtyVal} ${product.unit} of ${product.product_name} (₹${totalAmount.toFixed(2)}, ${cleanStatus})`,
        ipAddress: req.ip,
      },
      conn
    );

    const [rows] = await conn.execute(
      `SELECT ps.*, p.product_name, p.product_code, p.unit
       FROM product_sales ps INNER JOIN products p ON p.id = ps.product_id
       WHERE ps.id = ?`,
      [ins.insertId]
    );
    return rows[0];
  });

  res.status(201).json({
    success: true,
    message: 'Product sale recorded and stock updated.',
    data: sale,
  });
};

exports.updateSalePayment = async (req, res) => {
  const saleId = Number(req.params.saleId);
  const { paidAmount, paymentStatus } = req.body;

  const updated = await withTransaction(async (conn) => {
    const [rows] = await conn.execute(
      'SELECT * FROM product_sales WHERE id = ? AND dairy_id = ? FOR UPDATE',
      [saleId, req.dairyId]
    );
    if (!rows.length) {
      throw new AppError('Product sale record not found.', 404);
    }
    const existing = rows[0];
    const total = round2(existing.total_amount);
    const nextPaid = Math.min(total, Math.max(0, round2(paidAmount ?? total)));
    const nextStatus =
      paymentStatus || (nextPaid >= total ? 'PAID' : nextPaid > 0 ? 'PARTIAL' : 'PENDING');

    await conn.execute(
      'UPDATE product_sales SET paid_amount = ?, payment_status = ? WHERE id = ?',
      [nextPaid, nextStatus, saleId]
    );

    await logAudit(
      {
        dairyId: req.dairyId,
        userId: req.user.id,
        action: 'PRODUCT_SALE_PAYMENT_UPDATED',
        entityType: 'product_sale',
        entityId: saleId,
        summary: `Updated sale #${saleId} payment to ₹${nextPaid.toFixed(2)} (${nextStatus})`,
        ipAddress: req.ip,
      },
      conn
    );

    const [out] = await conn.execute('SELECT * FROM product_sales WHERE id = ?', [saleId]);
    return out[0];
  });

  res.json({
    success: true,
    message: 'Product sale payment status updated.',
    data: updated,
  });
};
