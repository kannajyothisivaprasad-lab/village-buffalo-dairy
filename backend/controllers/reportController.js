const { query } = require('../config/db');
const { AppError } = require('../middleware/errorMiddleware');
const { getFarmerBalance } = require('../services/balanceService');
const { getLocalDateISO, addDaysISO, enumerateDateRange } = require('../utils/dateUtils');
const { round2 } = require('../utils/finance');

exports.getDailyReport = async (req, res) => {
  const { date = '', startDate = '', endDate = '', farmerId = '', shift = 'ALL', search = '' } = req.query;

  const where = ['mc.dairy_id = ?'];
  const params = [req.dairyId];

  if (date) {
    where.push('mc.collection_date = ?');
    params.push(date);
  } else if (startDate && endDate) {
    where.push('mc.collection_date BETWEEN ? AND ?');
    params.push(startDate, endDate);
  } else {
    const today = getLocalDateISO();
    where.push('mc.collection_date = ?');
    params.push(today);
  }

  if (farmerId) {
    where.push('mc.farmer_id = ?');
    params.push(Number(farmerId));
  }

  if (search.trim()) {
    const like = `%${search.trim()}%`;
    where.push('(f.farmer_code LIKE ? OR f.first_name LIKE ? OR f.last_name LIKE ? OR f.village LIKE ?)');
    params.push(like, like, like, like);
  }

  const rawRows = await query(
    `SELECT mc.collection_date,
            f.id AS farmer_id,
            f.farmer_code,
            CONCAT(f.first_name, ' ', f.last_name) AS farmer_name,
            f.village,
            COALESCE(SUM(CASE WHEN mc.shift = 'MORNING' THEN mc.quantity_litres ELSE 0 END), 0) AS morning_litres,
            COALESCE(MAX(CASE WHEN mc.shift = 'MORNING' THEN mc.fat ELSE NULL END), 0) AS morning_fat,
            COALESCE(SUM(CASE WHEN mc.shift = 'MORNING' THEN mc.total_amount ELSE 0 END), 0) AS morning_amount,
            COALESCE(SUM(CASE WHEN mc.shift = 'EVENING' THEN mc.quantity_litres ELSE 0 END), 0) AS evening_litres,
            COALESCE(MAX(CASE WHEN mc.shift = 'EVENING' THEN mc.fat ELSE NULL END), 0) AS evening_fat,
            COALESCE(SUM(CASE WHEN mc.shift = 'EVENING' THEN mc.total_amount ELSE 0 END), 0) AS evening_amount,
            COALESCE(SUM(mc.quantity_litres), 0) AS total_litres,
            COALESCE(SUM(mc.total_amount), 0) AS total_amount
     FROM milk_collections mc
     INNER JOIN farmers f ON f.id = mc.farmer_id
     WHERE ${where.join(' AND ')}
     GROUP BY mc.collection_date, f.id, f.farmer_code, f.first_name, f.last_name, f.village
     ORDER BY mc.collection_date DESC, f.farmer_code ASC`,
    params
  );

  let rows = rawRows.map((r) => ({
    collection_date: r.collection_date,
    farmer_id: r.farmer_id,
    farmer_code: r.farmer_code,
    farmer_name: r.farmer_name,
    village: r.village,
    morning_litres: round2(r.morning_litres),
    morning_fat: round2(r.morning_fat),
    morning_amount: round2(r.morning_amount),
    evening_litres: round2(r.evening_litres),
    evening_fat: round2(r.evening_fat),
    evening_amount: round2(r.evening_amount),
    total_litres: round2(r.total_litres),
    total_amount: round2(r.total_amount),
  }));

  const upperShift = String(shift || 'ALL').toUpperCase();
  if (upperShift === 'MORNING') {
    rows = rows
      .filter((r) => r.morning_litres > 0)
      .map((r) => ({
        ...r,
        evening_litres: 0,
        evening_fat: 0,
        evening_amount: 0,
        total_litres: r.morning_litres,
        total_amount: r.morning_amount,
      }));
  } else if (upperShift === 'EVENING') {
    rows = rows
      .filter((r) => r.evening_litres > 0)
      .map((r) => ({
        ...r,
        morning_litres: 0,
        morning_fat: 0,
        morning_amount: 0,
        total_litres: r.evening_litres,
        total_amount: r.evening_amount,
      }));
  }

  const summary = {
    rowCount: rows.length,
    totalMorningLitres: round2(rows.reduce((s, r) => s + r.morning_litres, 0)),
    totalMorningAmount: round2(rows.reduce((s, r) => s + r.morning_amount, 0)),
    totalEveningLitres: round2(rows.reduce((s, r) => s + r.evening_litres, 0)),
    totalEveningAmount: round2(rows.reduce((s, r) => s + r.evening_amount, 0)),
    totalLitres: round2(rows.reduce((s, r) => s + r.total_litres, 0)),
    totalAmount: round2(rows.reduce((s, r) => s + r.total_amount, 0)),
  };

  res.json({
    success: true,
    data: {
      rows,
      summary,
    },
  });
};

async function buildTenDaySummaryData(dairyId, farmerId, startDate, endDate) {
  const farmerRows = await query(
    `SELECT id, farmer_code, first_name, last_name, mobile_number, village, address, shift_availability
     FROM farmers
     WHERE id = ? AND dairy_id = ? AND is_deleted = 0
     LIMIT 1`,
    [farmerId, dairyId]
  );

  if (!farmerRows.length) {
    throw new AppError('Farmer not found for 10-day summary.', 404);
  }
  const farmer = farmerRows[0];

  const today = getLocalDateISO();
  const effectiveStart = startDate || (endDate ? addDaysISO(endDate, -9) : addDaysISO(today, -9));
  const effectiveEnd = endDate || addDaysISO(effectiveStart, 9);

  if (effectiveEnd < effectiveStart) {
    throw new AppError('End Date cannot be earlier than Start Date.', 422);
  }

  const collections = await query(
    `SELECT id, collection_date, shift, quantity_litres, fat, snf, cnf, rate, total_amount
     FROM milk_collections
     WHERE dairy_id = ? AND farmer_id = ? AND collection_date BETWEEN ? AND ?
     ORDER BY collection_date ASC, shift ASC`,
    [dairyId, farmerId, effectiveStart, effectiveEnd]
  );

  const byDate = new Map();
  for (const c of collections) {
    if (!byDate.has(c.collection_date)) {
      byDate.set(c.collection_date, { morning: null, evening: null });
    }
    const bucket = byDate.get(c.collection_date);
    if (c.shift === 'MORNING') bucket.morning = c;
    if (c.shift === 'EVENING') bucket.evening = c;
  }

  const calendarDates = enumerateDateRange(effectiveStart, effectiveEnd);
  let totalMorningLitres = 0;
  let totalEveningLitres = 0;
  let totalMorningAmount = 0;
  let totalEveningAmount = 0;
  let weightedFatProduct = 0;
  let totalCollectionDays = 0;

  const dailyRows = calendarDates.map((dateStr) => {
    const entry = byDate.get(dateStr) || {};
    const m = entry.morning;
    const e = entry.evening;

    const mQty = round2(m?.quantity_litres || 0);
    const mFat = round2(m?.fat || 0);
    const mRate = round2(m?.rate || 0);
    const mAmt = round2(m?.total_amount || 0);

    const eQty = round2(e?.quantity_litres || 0);
    const eFat = round2(e?.fat || 0);
    const eRate = round2(e?.rate || 0);
    const eAmt = round2(e?.total_amount || 0);

    const dayQty = round2(mQty + eQty);
    const dayAmt = round2(mAmt + eAmt);

    totalMorningLitres += mQty;
    totalEveningLitres += eQty;
    totalMorningAmount += mAmt;
    totalEveningAmount += eAmt;
    weightedFatProduct += mFat * mQty + eFat * eQty;
    if (dayQty > 0) totalCollectionDays += 1;

    return {
      date: dateStr,
      morningQuantity: mQty,
      morningFat: mFat,
      morningRate: mRate,
      morningAmount: mAmt,
      eveningQuantity: eQty,
      eveningFat: eFat,
      eveningRate: eRate,
      eveningAmount: eAmt,
      dailyTotalQuantity: dayQty,
      dailyTotalAmount: dayAmt,
    };
  });

  const totalMilk = round2(totalMorningLitres + totalEveningLitres);
  const totalTenDayAmount = round2(totalMorningAmount + totalEveningAmount);
  const weightedAverageFat = totalMilk > 0 ? round2(weightedFatProduct / totalMilk) : 0;
  const totalCollectionEntries = collections.length;
  const averageDailyMilk = totalCollectionDays > 0 ? round2(totalMilk / totalCollectionDays) : 0;

  // Balance figures strictly anchored to period boundaries
  const beforeBalanceInfo = await getFarmerBalance(dairyId, farmerId, null, effectiveStart);
  const previousBalance = round2(beforeBalanceInfo?.remainingBalance || 0);

  const [[periodPay]] = [
    await query(
      `SELECT COALESCE(SUM(amount), 0) AS paymentsReceived,
              COALESCE(SUM(other_charges), 0) AS periodOtherCharges
       FROM payments
       WHERE dairy_id = ? AND farmer_id = ? AND payment_date BETWEEN ? AND ?`,
      [dairyId, farmerId, effectiveStart, effectiveEnd]
    ),
  ];

  const [[periodProd]] = [
    await query(
      `SELECT COALESCE(SUM(total_amount - paid_amount), 0) AS periodProductCredit,
              COALESCE(SUM(total_amount), 0) AS periodProductTotal
       FROM product_sales
       WHERE dairy_id = ? AND farmer_id = ? AND sale_date BETWEEN ? AND ?`,
      [dairyId, farmerId, effectiveStart, effectiveEnd]
    ),
  ];

  const paymentsReceived = round2(periodPay?.paymentsReceived || 0);
  const periodOtherCharges = round2(periodPay?.periodOtherCharges || 0);
  const periodProductAmount = round2(periodProd?.periodProductCredit || 0);
  const remainingBalance = round2(
    previousBalance + totalTenDayAmount + periodOtherCharges - periodProductAmount - paymentsReceived
  );

  return {
    farmer: {
      ...farmer,
      full_name: `${farmer.first_name} ${farmer.last_name}`.trim(),
    },
    period: {
      startDate: effectiveStart,
      endDate: effectiveEnd,
      totalCalendarDays: dailyRows.length,
    },
    dailyRows,
    summary: {
      totalMorningLitres: round2(totalMorningLitres),
      totalEveningLitres: round2(totalEveningLitres),
      totalMilk,
      totalMorningAmount: round2(totalMorningAmount),
      totalEveningAmount: round2(totalEveningAmount),
      totalTenDayAmount,
      weightedAverageFat,
      totalCollectionDays,
      totalCollectionEntries,
      averageDailyMilk,
      previousBalance,
      periodOtherCharges,
      periodProductAmount,
      paymentsReceived,
      remainingBalance,
    },
  };
}

exports.getTenDaySummary = async (req, res) => {
  const farmerId = Number(req.params.farmerId);
  const { startDate = '', endDate = '' } = req.query;
  const data = await buildTenDaySummaryData(req.dairyId, farmerId, startDate, endDate);
  res.json({ success: true, data });
};

exports.buildTenDaySummaryData = buildTenDaySummaryData;
