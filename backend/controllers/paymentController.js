const { query, withTransaction } = require('../config/db');
const { AppError } = require('../middleware/errorMiddleware');
const { getAllFarmerBalances, getFarmerBalance } = require('../services/balanceService');
const { makeReferenceNumber, getLocalDateISO } = require('../utils/dateUtils');
const { logAudit } = require('../utils/audit');
const { round2 } = require('../utils/finance');

exports.listPayments = async (req, res) => {
  const { farmerId = '', method = '', startDate = '', endDate = '', search = '' } = req.query;
  const where = ['p.dairy_id = ?'];
  const params = [req.dairyId];

  if (farmerId) {
    where.push('p.farmer_id = ?');
    params.push(Number(farmerId));
  }
  if (method && method !== 'ALL') {
    where.push('p.payment_method = ?');
    params.push(method.toUpperCase());
  }
  if (startDate && endDate) {
    where.push('p.payment_date BETWEEN ? AND ?');
    params.push(startDate, endDate);
  }
  if (search.trim()) {
    const like = `%${search.trim()}%`;
    where.push(
      '(p.payment_number LIKE ? OR p.transaction_reference LIKE ? OR f.farmer_code LIKE ? OR f.first_name LIKE ? OR f.last_name LIKE ?)'
    );
    params.push(like, like, like, like, like);
  }

  const payments = await query(
    `SELECT p.*, f.farmer_code, f.mobile_number, f.village,
            CONCAT(f.first_name, ' ', f.last_name) AS farmer_name,
            u.full_name AS manager_name
     FROM payments p
     INNER JOIN farmers f ON f.id = p.farmer_id
     LEFT JOIN users u ON u.id = p.recorded_by
     WHERE ${where.join(' AND ')}
     ORDER BY p.payment_date DESC, p.created_at DESC
     LIMIT 200`,
    params
  );

  const totalPaid = round2(payments.reduce((s, p) => s + Number(p.amount || 0), 0));

  res.json({
    success: true,
    data: {
      payments,
      summary: {
        count: payments.length,
        totalPaid,
      },
    },
  });
};

exports.getFarmerBalances = async (req, res) => {
  const balances = await getAllFarmerBalances(req.dairyId);
  const totalPending = round2(
    balances.reduce((s, b) => s + (b.remaining_balance > 0 ? b.remaining_balance : 0), 0)
  );
  const totalMilkEarnings = round2(balances.reduce((s, b) => s + b.milk_earnings, 0));
  const totalPaid = round2(balances.reduce((s, b) => s + b.total_paid, 0));

  res.json({
    success: true,
    data: {
      balances,
      summary: {
        totalFarmers: balances.length,
        pendingFarmersCount: balances.filter((b) => b.remaining_balance > 0).length,
        totalPending,
        totalMilkEarnings,
        totalPaid,
      },
    },
  });
};

exports.createPayment = async (req, res) => {
  const {
    farmerId,
    billId = null,
    paymentDate,
    paymentMethod,
    paymentType = 'PARTIAL',
    amount,
    otherCharges = 0,
    transactionReference = '',
    notes = '',
  } = req.body;

  const payAmount = round2(amount);
  const chargesVal = round2(otherCharges);

  if (payAmount <= 0) {
    throw new AppError('Payment amount must be greater than ₹0.00.', 422);
  }

  const createdPayment = await withTransaction(async (conn) => {
    // Lock farmer row to serialize concurrent payments for the same farmer
    const [farmerRows] = await conn.execute(
      `SELECT id, farmer_code, first_name, last_name
       FROM farmers
       WHERE id = ? AND dairy_id = ? AND is_deleted = 0
       FOR UPDATE`,
      [Number(farmerId), req.dairyId]
    );
    if (!farmerRows.length) {
      throw new AppError('Buffalo farmer not found.', 404);
    }
    const farmer = farmerRows[0];

    const balanceBefore = await getFarmerBalance(req.dairyId, farmer.id, conn);
    const previousBalance = round2(balanceBefore.remainingBalance);

    // Formula: Remaining Balance = Previous Balance + New Milk Amounts + Other Charges - Payments
    // (where previousBalance already incorporates opening + milk amounts - prior payments/credits)
    const remainingBalance = round2(previousBalance + chargesVal - payAmount);

    const paymentNumber = makeReferenceNumber('PAY');
    const cleanMethod = String(paymentMethod || 'CASH').toUpperCase();
    const cleanType =
      paymentType && ['FULL', 'PARTIAL', 'ADVANCE'].includes(String(paymentType).toUpperCase())
        ? String(paymentType).toUpperCase()
        : remainingBalance <= 0
          ? 'FULL'
          : 'PARTIAL';

    const [ins] = await conn.execute(
      `INSERT INTO payments (
        dairy_id, farmer_id, bill_id, payment_number, payment_date, payment_method,
        payment_type, amount, other_charges, previous_balance, remaining_balance,
        transaction_reference, notes, recorded_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.dairyId,
        farmer.id,
        billId ? Number(billId) : null,
        paymentNumber,
        paymentDate || getLocalDateISO(),
        cleanMethod,
        cleanType,
        payAmount,
        chargesVal,
        previousBalance,
        remainingBalance,
        transactionReference ? transactionReference.trim() : null,
        notes ? notes.trim() : null,
        req.user.id,
      ]
    );

    if (billId) {
      const [billRows] = await conn.execute(
        'SELECT * FROM bills WHERE id = ? AND dairy_id = ? FOR UPDATE',
        [Number(billId), req.dairyId]
      );
      if (billRows.length) {
        const bill = billRows[0];
        const nextReceived = round2(Number(bill.payments_received) + payAmount);
        const nextBillRem = round2(
          Number(bill.previous_balance) +
            Number(bill.milk_amount) +
            Number(bill.other_charges) -
            Number(bill.product_amount) -
            nextReceived
        );
        const nextStatus = nextBillRem <= 0 ? 'PAID' : 'PARTIAL';
        await conn.execute(
          'UPDATE bills SET payments_received = ?, remaining_balance = ?, status = ? WHERE id = ?',
          [nextReceived, nextBillRem, nextStatus, bill.id]
        );
      }
    }

    await logAudit(
      {
        dairyId: req.dairyId,
        userId: req.user.id,
        action: 'PAYMENT_RECORDED',
        entityType: 'payment',
        entityId: ins.insertId,
        summary: `Paid ₹${payAmount.toFixed(2)} via ${cleanMethod} to ${farmer.farmer_code} (${paymentNumber})`,
        details: { previousBalance, otherCharges: chargesVal, amount: payAmount, remainingBalance },
        ipAddress: req.ip,
      },
      conn
    );

    const [rows] = await conn.execute(
      `SELECT p.*, f.farmer_code, f.mobile_number, f.village,
              CONCAT(f.first_name, ' ', f.last_name) AS farmer_name
       FROM payments p
       INNER JOIN farmers f ON f.id = p.farmer_id
       WHERE p.id = ?`,
      [ins.insertId]
    );

    return rows[0];
  });

  res.status(201).json({
    success: true,
    message: 'Payment recorded successfully in MySQL.',
    data: createdPayment,
  });
};

exports.getPaymentById = async (req, res) => {
  const id = Number(req.params.id);
  const rows = await query(
    `SELECT p.*, f.farmer_code, f.mobile_number, f.village, f.bank_name, f.bank_account_number,
            CONCAT(f.first_name, ' ', f.last_name) AS farmer_name,
            d.dairy_name, d.registration_code, d.village AS dairy_village, d.district AS dairy_district,
            d.contact_number AS dairy_contact, d.logo_url,
            u.full_name AS manager_name
     FROM payments p
     INNER JOIN farmers f ON f.id = p.farmer_id
     INNER JOIN dairies d ON d.id = p.dairy_id
     LEFT JOIN users u ON u.id = p.recorded_by
     WHERE p.id = ? AND p.dairy_id = ?
     LIMIT 1`,
    [id, req.dairyId]
  );

  if (!rows.length) {
    throw new AppError('Payment record not found.', 404);
  }

  res.json({ success: true, data: rows[0] });
};
