const { query } = require('../config/db');
const { getAllFarmerBalances } = require('../services/balanceService');
const { getLocalDateISO, addDaysISO, enumerateDateRange } = require('../utils/dateUtils');
const { round2 } = require('../utils/finance');

exports.getDashboardSummary = async (req, res) => {
  const dairyId = req.dairyId;
  const today = req.query.date || getLocalDateISO();
  const chartStart = addDaysISO(today, -13);

  const [[farmerCounts]] = [
    await query(
      `SELECT COUNT(*) AS totalFarmers,
              SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS activeFarmers
       FROM farmers
       WHERE dairy_id = ? AND is_deleted = 0`,
      [dairyId]
    ),
  ];

  const [todayRows] = [
    await query(
      `SELECT
        COALESCE(SUM(quantity_litres), 0) AS todayLitres,
        COALESCE(SUM(total_amount), 0) AS todayAmount,
        COALESCE(SUM(CASE WHEN shift = 'MORNING' THEN quantity_litres ELSE 0 END), 0) AS morningLitres,
        COALESCE(SUM(CASE WHEN shift = 'EVENING' THEN quantity_litres ELSE 0 END), 0) AS eveningLitres,
        COALESCE(SUM(CASE WHEN shift = 'MORNING' THEN total_amount ELSE 0 END), 0) AS morningAmount,
        COALESCE(SUM(CASE WHEN shift = 'EVENING' THEN total_amount ELSE 0 END), 0) AS eveningAmount,
        COUNT(*) AS todayEntries,
        CASE WHEN SUM(quantity_litres) > 0
             THEN SUM(fat * quantity_litres) / SUM(quantity_litres)
             ELSE 0 END AS todayAvgFat
       FROM milk_collections
       WHERE dairy_id = ? AND collection_date = ?`,
      [dairyId, today]
    ),
  ];

  const [allTimeMilk] = [
    await query(
      `SELECT COALESCE(SUM(quantity_litres), 0) AS totalMilkLitres,
              COALESCE(SUM(total_amount), 0) AS totalMilkAmount,
              COUNT(*) AS totalCollections
       FROM milk_collections
       WHERE dairy_id = ?`,
      [dairyId]
    ),
  ];

  const [paymentTotals] = [
    await query(
      `SELECT COALESCE(SUM(amount), 0) AS totalPayments,
              COUNT(*) AS paymentCount
       FROM payments
       WHERE dairy_id = ?`,
      [dairyId]
    ),
  ];

  const balances = await getAllFarmerBalances(dairyId);
  const pendingFarmerPayments = round2(
    balances.reduce((acc, f) => acc + (f.remaining_balance > 0 ? f.remaining_balance : 0), 0)
  );

  // 14-day daily milk chart series
  const dailyChartRaw = await query(
    `SELECT collection_date,
            COALESCE(SUM(CASE WHEN shift = 'MORNING' THEN quantity_litres ELSE 0 END), 0) AS morningLitres,
            COALESCE(SUM(CASE WHEN shift = 'EVENING' THEN quantity_litres ELSE 0 END), 0) AS eveningLitres,
            COALESCE(SUM(quantity_litres), 0) AS totalLitres,
            COALESCE(SUM(total_amount), 0) AS totalAmount,
            CASE WHEN SUM(quantity_litres) > 0
                 THEN SUM(fat * quantity_litres) / SUM(quantity_litres)
                 ELSE 0 END AS avgFat
     FROM milk_collections
     WHERE dairy_id = ? AND collection_date BETWEEN ? AND ?
     GROUP BY collection_date
     ORDER BY collection_date ASC`,
    [dairyId, chartStart, today]
  );

  const chartMap = new Map(dailyChartRaw.map((r) => [r.collection_date, r]));
  const dailySeries = enumerateDateRange(chartStart, today).map((dateStr) => {
    const r = chartMap.get(dateStr);
    return {
      date: dateStr,
      label: dateStr.slice(5),
      morningLitres: round2(r?.morningLitres || 0),
      eveningLitres: round2(r?.eveningLitres || 0),
      totalLitres: round2(r?.totalLitres || 0),
      totalAmount: round2(r?.totalAmount || 0),
      avgFat: round2(r?.avgFat || 0),
    };
  });

  // Top 5 buffalo farmers over last 30 days
  const topFarmers = await query(
    `SELECT f.id, f.farmer_code, CONCAT(f.first_name, ' ', f.last_name) AS farmer_name, f.village,
            COALESCE(SUM(mc.quantity_litres), 0) AS totalLitres,
            COALESCE(SUM(mc.total_amount), 0) AS totalAmount,
            CASE WHEN SUM(mc.quantity_litres) > 0
                 THEN SUM(mc.fat * mc.quantity_litres) / SUM(mc.quantity_litres)
                 ELSE 0 END AS avgFat
     FROM farmers f
     INNER JOIN milk_collections mc ON mc.farmer_id = f.id
     WHERE f.dairy_id = ? AND f.is_deleted = 0 AND mc.collection_date >= ?
     GROUP BY f.id, f.farmer_code, f.first_name, f.last_name, f.village
     ORDER BY totalLitres DESC
     LIMIT 5`,
    [dairyId, addDaysISO(today, -30)]
  );

  // Recent collections
  const recentCollections = await query(
    `SELECT mc.id, mc.collection_date, mc.shift, mc.quantity_litres, mc.fat, mc.snf,
            mc.rate, mc.total_amount, f.farmer_code, CONCAT(f.first_name, ' ', f.last_name) AS farmer_name
     FROM milk_collections mc
     INNER JOIN farmers f ON f.id = mc.farmer_id
     WHERE mc.dairy_id = ?
     ORDER BY mc.collection_date DESC, mc.created_at DESC
     LIMIT 6`,
    [dairyId]
  );

  // Recent payments
  const recentPayments = await query(
    `SELECT p.id, p.payment_number, p.payment_date, p.payment_method, p.payment_type, p.amount,
            f.farmer_code, CONCAT(f.first_name, ' ', f.last_name) AS farmer_name
     FROM payments p
     INNER JOIN farmers f ON f.id = p.farmer_id
     WHERE p.dairy_id = ?
     ORDER BY p.payment_date DESC, p.created_at DESC
     LIMIT 5`,
    [dairyId]
  );

  // Low-stock cattle feed & products
  const lowStockProducts = await query(
    `SELECT id, product_code, product_name, category, unit, stock_quantity, low_stock_threshold
     FROM products
     WHERE dairy_id = ? AND is_active = 1 AND stock_quantity <= low_stock_threshold
     ORDER BY stock_quantity ASC
     LIMIT 6`,
    [dairyId]
  );

  const t = todayRows[0] || {};
  const a = allTimeMilk[0] || {};
  const p = paymentTotals[0] || {};

  res.json({
    success: true,
    data: {
      today,
      stats: {
        totalBuffaloFarmers: Number(farmerCounts?.activeFarmers || 0),
        allRegisteredFarmers: Number(farmerCounts?.totalFarmers || 0),
        todaysMilkCollection: round2(t.todayLitres || 0),
        totalMilkLitres: round2(a.totalMilkLitres || 0),
        morningMilkCollection: round2(t.morningLitres || 0),
        eveningMilkCollection: round2(t.eveningLitres || 0),
        todaysMorningAmount: round2(t.morningAmount || 0),
        todaysEveningAmount: round2(t.eveningAmount || 0),
        todaysMilkAmount: round2(t.todayAmount || 0),
        todaysAvgFat: round2(t.todayAvgFat || 0),
        todaysEntries: Number(t.todayEntries || 0),
        totalPayments: round2(p.totalPayments || 0),
        pendingFarmerPayments,
      },
      dailySeries,
      topFarmers: topFarmers.map((tf) => ({
        ...tf,
        totalLitres: round2(tf.totalLitres),
        totalAmount: round2(tf.totalAmount),
        avgFat: round2(tf.avgFat),
      })),
      recentCollections,
      recentPayments,
      lowStockProducts,
    },
  });
};
