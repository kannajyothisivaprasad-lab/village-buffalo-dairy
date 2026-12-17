const { query, withTransaction } = require('../config/db');
const { AppError } = require('../middleware/errorMiddleware');
const { buildTenDaySummaryData } = require('./reportController');
const { makeReferenceNumber, getLocalDateISO, addDaysISO } = require('../utils/dateUtils');
const { logAudit } = require('../utils/audit');
const { round2 } = require('../utils/finance');

exports.listReceipts = async (req, res) => {
  const { receiptType = '', date = '', farmerId = '', search = '' } = req.query;
  const where = ['r.dairy_id = ?'];
  const params = [req.dairyId];

  if (receiptType && receiptType !== 'ALL') {
    where.push('r.receipt_type = ?');
    params.push(receiptType.toUpperCase());
  }
  if (date) {
    where.push('r.receipt_date = ?');
    params.push(date);
  }
  if (farmerId) {
    where.push('r.farmer_id = ?');
    params.push(Number(farmerId));
  }
  if (search.trim()) {
    const like = `%${search.trim()}%`;
    where.push('(r.receipt_number LIKE ? OR f.farmer_code LIKE ? OR f.first_name LIKE ? OR f.last_name LIKE ?)');
    params.push(like, like, like, like);
  }

  const receipts = await query(
    `SELECT r.*, f.farmer_code, f.mobile_number AS farmer_mobile,
            CONCAT(f.first_name, ' ', f.last_name) AS farmer_name,
            u.full_name AS manager_name
     FROM receipts r
     INNER JOIN farmers f ON f.id = r.farmer_id
     LEFT JOIN users u ON u.id = r.issued_by
     WHERE ${where.join(' AND ')}
     ORDER BY r.receipt_date DESC, r.created_at DESC
     LIMIT 200`,
    params
  );

  res.json({ success: true, data: receipts });
};

exports.createReceipt = async (req, res) => {
  const {
    receiptType = 'DAILY',
    collectionId,
    farmerId,
    startDate,
    endDate,
    layoutFormat,
  } = req.body;

  const cleanType = String(receiptType).toUpperCase();
  const cleanFormat = String(layoutFormat || req.user.default_receipt_format || '80MM').toUpperCase();

  if (cleanType === 'DAILY') {
    if (!collectionId) {
      throw new AppError('Collection ID is required to generate a daily receipt.', 422);
    }

    const receipt = await withTransaction(async (conn) => {
      const [existing] = await conn.execute(
        `SELECT r.*, f.farmer_code, f.mobile_number AS farmer_mobile,
                CONCAT(f.first_name, ' ', f.last_name) AS farmer_name
         FROM receipts r
         INNER JOIN farmers f ON f.id = r.farmer_id
         WHERE r.dairy_id = ? AND r.collection_id = ? AND r.receipt_type = 'DAILY'
         LIMIT 1`,
        [req.dairyId, Number(collectionId)]
      );

      if (existing.length) {
        return existing[0];
      }

      const [colRows] = await conn.execute(
        `SELECT mc.*, f.farmer_code, f.mobile_number AS farmer_mobile,
                CONCAT(f.first_name, ' ', f.last_name) AS farmer_name
         FROM milk_collections mc
         INNER JOIN farmers f ON f.id = mc.farmer_id
         WHERE mc.id = ? AND mc.dairy_id = ?
         LIMIT 1`,
        [Number(collectionId), req.dairyId]
      );
      if (!colRows.length) {
        throw new AppError('Milk collection entry not found.', 404);
      }
      const col = colRows[0];
      const receiptNumber = makeReferenceNumber(req.user.receipt_prefix || 'RCP');

      const [ins] = await conn.execute(
        `INSERT INTO receipts (
          dairy_id, farmer_id, collection_id, receipt_number, receipt_type, layout_format,
          receipt_date, shift, quantity_litres, fat, snf, cnf, rate, total_amount, issued_by
        ) VALUES (?, ?, ?, ?, 'DAILY', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          req.dairyId,
          col.farmer_id,
          col.id,
          receiptNumber,
          cleanFormat,
          col.collection_date,
          col.shift,
          col.quantity_litres,
          col.fat,
          col.snf,
          col.cnf,
          col.rate,
          col.total_amount,
          req.user.id,
        ]
      );

      await logAudit(
        {
          dairyId: req.dairyId,
          userId: req.user.id,
          action: 'DAILY_RECEIPT_GENERATED',
          entityType: 'receipt',
          entityId: ins.insertId,
          summary: `Generated daily receipt ${receiptNumber} for ${col.farmer_code} (${col.shift})`,
          ipAddress: req.ip,
        },
        conn
      );

      const [created] = await conn.execute('SELECT * FROM receipts WHERE id = ?', [ins.insertId]);
      return created[0];
    });

    return res.status(201).json({
      success: true,
      message: 'Daily buffalo milk receipt ready.',
      data: receipt,
    });
  }

  if (cleanType === 'TEN_DAY') {
    if (!farmerId) {
      throw new AppError('Farmer ID is required for a 10-day combined receipt.', 422);
    }

    const today = getLocalDateISO();
    const sDate = startDate || addDaysISO(today, -9);
    const eDate = endDate || addDaysISO(sDate, 9);
    const summaryData = await buildTenDaySummaryData(req.dairyId, Number(farmerId), sDate, eDate);
    const receiptNumber = makeReferenceNumber(`${req.user.receipt_prefix || 'RCP'}10D`);

    const receiptId = await withTransaction(async (conn) => {
      const [ins] = await conn.execute(
        `INSERT INTO receipts (
          dairy_id, farmer_id, receipt_number, receipt_type, layout_format,
          receipt_date, period_start, period_end, shift, quantity_litres, fat,
          total_amount, previous_balance, payments_received, remaining_balance,
          snapshot_json, issued_by
        ) VALUES (?, ?, ?, 'TEN_DAY', ?, ?, ?, ?, 'COMBINED', ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          req.dairyId,
          Number(farmerId),
          receiptNumber,
          cleanFormat === '80MM' ? 'A5' : cleanFormat,
          eDate,
          sDate,
          eDate,
          round2(summaryData.summary.totalMilk),
          round2(summaryData.summary.weightedAverageFat),
          round2(summaryData.summary.totalTenDayAmount),
          round2(summaryData.summary.previousBalance),
          round2(summaryData.summary.paymentsReceived),
          round2(summaryData.summary.remainingBalance),
          JSON.stringify(summaryData),
          req.user.id,
        ]
      );

      await logAudit(
        {
          dairyId: req.dairyId,
          userId: req.user.id,
          action: 'TEN_DAY_RECEIPT_GENERATED',
          entityType: 'receipt',
          entityId: ins.insertId,
          summary: `Generated 10-Day Combined Receipt ${receiptNumber} for ${summaryData.farmer.farmer_code} (${sDate} to ${eDate})`,
          ipAddress: req.ip,
        },
        conn
      );

      return ins.insertId;
    });

    const [created] = await query('SELECT * FROM receipts WHERE id = ?', [receiptId]);
    return res.status(201).json({
      success: true,
      message: '10-Day combined farmer receipt generated.',
      data: created,
    });
  }

  throw new AppError('Unsupported receipt type.', 422);
};

exports.getReceiptById = async (req, res) => {
  const id = Number(req.params.id);
  const rows = await query(
    `SELECT r.*, f.farmer_code, f.first_name, f.last_name, f.mobile_number AS farmer_mobile,
            f.village AS farmer_village, f.milk_type,
            d.dairy_name, d.registration_code, d.village AS dairy_village, d.district AS dairy_district,
            d.state AS dairy_state, d.address AS dairy_address, d.contact_number AS dairy_contact,
            d.logo_url, d.receipt_footer, d.show_snf_on_receipt, d.show_cnf_on_receipt, d.currency_symbol,
            u.full_name AS manager_name
     FROM receipts r
     INNER JOIN farmers f ON f.id = r.farmer_id
     INNER JOIN dairies d ON d.id = r.dairy_id
     LEFT JOIN users u ON u.id = r.issued_by
     WHERE r.id = ? AND r.dairy_id = ?
     LIMIT 1`,
    [id, req.dairyId]
  );

  if (!rows.length) {
    throw new AppError('Receipt not found.', 404);
  }

  const row = rows[0];
  let snapshot = null;
  if (row.snapshot_json) {
    snapshot = typeof row.snapshot_json === 'string' ? JSON.parse(row.snapshot_json) : row.snapshot_json;
  } else if (row.receipt_type === 'TEN_DAY' && row.period_start && row.period_end) {
    snapshot = await buildTenDaySummaryData(req.dairyId, row.farmer_id, row.period_start, row.period_end);
  }

  res.json({
    success: true,
    data: {
      ...row,
      farmer_name: `${row.first_name} ${row.last_name}`.trim(),
      snapshot,
    },
  });
};

exports.reprintReceipt = async (req, res) => {
  const id = Number(req.params.id);
  const rows = await query('SELECT id, receipt_number FROM receipts WHERE id = ? AND dairy_id = ? LIMIT 1', [
    id,
    req.dairyId,
  ]);
  if (!rows.length) {
    throw new AppError('Receipt not found.', 404);
  }

  await query(
    'UPDATE receipts SET reprint_count = reprint_count + 1, last_printed_at = NOW() WHERE id = ?',
    [id]
  );

  await logAudit({
    dairyId: req.dairyId,
    userId: req.user.id,
    action: 'RECEIPT_REPRINTED',
    entityType: 'receipt',
    entityId: id,
    summary: `Printed / reprinted receipt ${rows[0].receipt_number}`,
    ipAddress: req.ip,
  });

  const [updated] = await query('SELECT reprint_count, last_printed_at FROM receipts WHERE id = ?', [id]);
  res.json({
    success: true,
    message: 'Receipt print counter updated.',
    data: updated,
  });
};
