const { query, withTransaction } = require('../config/db');
const { AppError } = require('../middleware/errorMiddleware');
const { getFarmerBalance } = require('../services/balanceService');
const { makeReferenceNumber, getLocalDateISO, addDaysISO } = require('../utils/dateUtils');
const { logAudit } = require('../utils/audit');
const { round2 } = require('../utils/finance');

exports.listBills = async (req, res) => {
  const { billingPeriod = '', farmerId = '', status = '', search = '' } = req.query;
  const where = ['b.dairy_id = ?'];
  const params = [req.dairyId];

  if (billingPeriod && billingPeriod !== 'ALL') {
    where.push('b.billing_period = ?');
    params.push(billingPeriod.toUpperCase());
  }
  if (farmerId) {
    where.push('b.farmer_id = ?');
    params.push(Number(farmerId));
  }
  if (status && status !== 'ALL') {
    where.push('b.status = ?');
    params.push(status.toUpperCase());
  }
  if (search.trim()) {
    const like = `%${search.trim()}%`;
    where.push('(b.bill_number LIKE ? OR f.farmer_code LIKE ? OR f.first_name LIKE ? OR f.last_name LIKE ?)');
    params.push(like, like, like, like);
  }

  const bills = await query(
    `SELECT b.*, f.farmer_code, f.mobile_number, f.village,
            CONCAT(f.first_name, ' ', f.last_name) AS farmer_name,
            u.full_name AS manager_name
     FROM bills b
     INNER JOIN farmers f ON f.id = b.farmer_id
     LEFT JOIN users u ON u.id = b.generated_by
     WHERE ${where.join(' AND ')}
     ORDER BY b.created_at DESC
     LIMIT 200`,
    params
  );

  res.json({ success: true, data: bills });
};

exports.generateBills = async (req, res) => {
  const {
    farmerId = null,
    billingPeriod = 'TEN_DAY',
    periodStart,
    periodEnd,
    otherCharges = 0,
    notes = '',
  } = req.body;

  const cleanPeriod = String(billingPeriod).toUpperCase();
  const today = getLocalDateISO();

  let start = periodStart;
  let end = periodEnd;
  if (!start || !end) {
    if (cleanPeriod === 'DAILY') {
      start = today;
      end = today;
    } else if (cleanPeriod === 'MONTHLY') {
      start = `${today.slice(0, 7)}-01`;
      end = today;
    } else {
      start = addDaysISO(today, -9);
      end = today;
    }
  }

  if (end < start) {
    throw new AppError('Billing period end date cannot be before start date.', 422);
  }

  const createdBills = await withTransaction(async (conn) => {
    let targetFarmers = [];
    if (farmerId) {
      const [rows] = await conn.execute(
        'SELECT * FROM farmers WHERE id = ? AND dairy_id = ? AND is_deleted = 0',
        [Number(farmerId), req.dairyId]
      );
      if (!rows.length) {
        throw new AppError('Farmer not found for bill generation.', 404);
      }
      targetFarmers = rows;
    } else {
      const [rows] = await conn.execute(
        'SELECT * FROM farmers WHERE dairy_id = ? AND is_deleted = 0 AND is_active = 1 ORDER BY farmer_code ASC',
        [req.dairyId]
      );
      targetFarmers = rows;
    }

    const generated = [];

    for (const farmer of targetFarmers) {
      const beforeBal = await getFarmerBalance(req.dairyId, farmer.id, conn, start);
      const previousBalance = round2(beforeBal?.remainingBalance || 0);

      const [[milkAgg]] = await conn.execute(
        `SELECT COALESCE(SUM(quantity_litres), 0) AS totalLitres,
                COALESCE(SUM(total_amount), 0) AS milkAmount
         FROM milk_collections
         WHERE dairy_id = ? AND farmer_id = ? AND collection_date BETWEEN ? AND ?`,
        [req.dairyId, farmer.id, start, end]
      );

      const [[prodAgg]] = await conn.execute(
        `SELECT COALESCE(SUM(total_amount - paid_amount), 0) AS productAmount
         FROM product_sales
         WHERE dairy_id = ? AND farmer_id = ? AND sale_date BETWEEN ? AND ?`,
        [req.dairyId, farmer.id, start, end]
      );

      const [[payAgg]] = await conn.execute(
        `SELECT COALESCE(SUM(amount), 0) AS paymentsReceived,
                COALESCE(SUM(other_charges), 0) AS payOtherCharges
         FROM payments
         WHERE dairy_id = ? AND farmer_id = ? AND payment_date BETWEEN ? AND ?`,
        [req.dairyId, farmer.id, start, end]
      );

      const totalMilkLitres = round2(milkAgg.totalLitres);
      const milkAmount = round2(milkAgg.milkAmount);
      const productAmount = round2(prodAgg.productAmount);
      const paymentsReceived = round2(payAgg.paymentsReceived);
      const chargesVal = round2(Number(otherCharges || 0) + Number(payAgg.payOtherCharges || 0));

      // Skip batch bill generation for farmers with zero activity and zero balance
      if (
        !farmerId &&
        totalMilkLitres === 0 &&
        milkAmount === 0 &&
        productAmount === 0 &&
        previousBalance === 0 &&
        paymentsReceived === 0
      ) {
        continue;
      }

      const remainingBalance = round2(
        previousBalance + milkAmount + chargesVal - productAmount - paymentsReceived
      );
      const status =
        remainingBalance <= 0 && (milkAmount > 0 || previousBalance > 0)
          ? 'PAID'
          : paymentsReceived > 0
            ? 'PARTIAL'
            : 'GENERATED';

      const billNumber = makeReferenceNumber('BILL');

      const [ins] = await conn.execute(
        `INSERT INTO bills (
          dairy_id, farmer_id, bill_number, billing_period, period_start, period_end,
          total_milk_litres, milk_amount, product_amount, other_charges,
          previous_balance, payments_received, remaining_balance, status, notes, generated_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          req.dairyId,
          farmer.id,
          billNumber,
          cleanPeriod,
          start,
          end,
          totalMilkLitres,
          milkAmount,
          productAmount,
          chargesVal,
          previousBalance,
          paymentsReceived,
          remainingBalance,
          status,
          notes ? notes.trim() : null,
          req.user.id,
        ]
      );

      const [createdRows] = await conn.execute(
        `SELECT b.*, f.farmer_code, CONCAT(f.first_name, ' ', f.last_name) AS farmer_name
         FROM bills b INNER JOIN farmers f ON f.id = b.farmer_id WHERE b.id = ?`,
        [ins.insertId]
      );
      generated.push(createdRows[0]);
    }

    await logAudit(
      {
        dairyId: req.dairyId,
        userId: req.user.id,
        action: 'BILLS_GENERATED',
        entityType: 'bill',
        summary: `Generated ${generated.length} ${cleanPeriod} bill(s) for period ${start} to ${end}`,
        ipAddress: req.ip,
      },
      conn
    );

    return generated;
  });

  res.status(201).json({
    success: true,
    message: `Generated ${createdBills.length} bill(s) successfully.`,
    data: createdBills,
  });
};

exports.getBillById = async (req, res) => {
  const id = Number(req.params.id);
  const rows = await query(
    `SELECT b.*, f.farmer_code, f.first_name, f.last_name, f.mobile_number, f.village, f.address,
            CONCAT(f.first_name, ' ', f.last_name) AS farmer_name,
            d.dairy_name, d.registration_code, d.village AS dairy_village, d.district AS dairy_district,
            d.state AS dairy_state, d.contact_number AS dairy_contact, d.logo_url, d.currency_symbol,
            u.full_name AS manager_name
     FROM bills b
     INNER JOIN farmers f ON f.id = b.farmer_id
     INNER JOIN dairies d ON d.id = b.dairy_id
     LEFT JOIN users u ON u.id = b.generated_by
     WHERE b.id = ? AND b.dairy_id = ?
     LIMIT 1`,
    [id, req.dairyId]
  );

  if (!rows.length) {
    throw new AppError('Bill not found.', 404);
  }
  const bill = rows[0];

  const collections = await query(
    `SELECT collection_date, shift, quantity_litres, fat, snf, rate, total_amount
     FROM milk_collections
     WHERE dairy_id = ? AND farmer_id = ? AND collection_date BETWEEN ? AND ?
     ORDER BY collection_date ASC, shift ASC`,
    [req.dairyId, bill.farmer_id, bill.period_start, bill.period_end]
  );

  const productSales = await query(
    `SELECT ps.sale_date, ps.quantity, ps.unit_price, ps.total_amount, ps.paid_amount, ps.payment_status,
            p.product_name, p.product_code, p.unit
     FROM product_sales ps
     INNER JOIN products p ON p.id = ps.product_id
     WHERE ps.dairy_id = ? AND ps.farmer_id = ? AND ps.sale_date BETWEEN ? AND ?
     ORDER BY ps.sale_date ASC`,
    [req.dairyId, bill.farmer_id, bill.period_start, bill.period_end]
  );

  res.json({
    success: true,
    data: {
      bill,
      collections,
      productSales,
    },
  });
};
