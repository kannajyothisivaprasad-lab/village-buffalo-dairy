const { query, withTransaction } = require('../config/db');
const { AppError } = require('../middleware/errorMiddleware');
const { resolveRateFromChart, calculateMilkAmount, round2 } = require('../utils/finance');
const { logAudit } = require('../utils/audit');
const { getLocalDateISO } = require('../utils/dateUtils');

async function getChartWithSteps(chartRow) {
  if (!chartRow) return null;
  const steps = await query(
    'SELECT * FROM rate_chart_steps WHERE rate_chart_id = ? ORDER BY fat_from ASC, id ASC',
    [chartRow.id]
  );
  return {
    ...chartRow,
    steps,
  };
}

exports.getRateCharts = async (req, res) => {
  const charts = await query(
    `SELECT * FROM rate_charts
     WHERE dairy_id = ?
     ORDER BY is_active DESC, effective_date DESC, id DESC`,
    [req.dairyId]
  );

  const chartsWithSteps = await Promise.all(charts.map(getChartWithSteps));
  const activeChart = chartsWithSteps.find((c) => c.is_active) || chartsWithSteps[0] || null;

  res.json({
    success: true,
    data: {
      activeChart,
      charts: chartsWithSteps,
    },
  });
};

exports.previewRateCalculation = async (req, res) => {
  const fat = Number(req.query.fat || 7.5);
  const snf = req.query.snf !== undefined && req.query.snf !== '' ? Number(req.query.snf) : null;
  const quantity = Number(req.query.quantity || 10);
  const customRate = req.query.rate !== undefined && req.query.rate !== '' ? Number(req.query.rate) : null;

  const activeRows = await query(
    `SELECT * FROM rate_charts
     WHERE dairy_id = ? AND is_active = 1
     ORDER BY effective_date DESC, id DESC
     LIMIT 1`,
    [req.dairyId]
  );
  const activeChart = activeRows[0] || null;
  const steps = activeChart
    ? await query('SELECT * FROM rate_chart_steps WHERE rate_chart_id = ? ORDER BY fat_from ASC', [
        activeChart.id,
      ])
    : [];

  const resolved = resolveRateFromChart(activeChart, steps, fat, snf);
  const effectiveRate = customRate !== null && customRate > 0 ? round2(customRate) : resolved.rate;
  const amount = calculateMilkAmount({
    rate: effectiveRate,
    fat,
    quantity,
    calculationMethod: resolved.calculationMethod,
    bonusPerLitre: resolved.bonusPerLitre,
    penaltyPerLitre: resolved.penaltyPerLitre,
  });

  res.json({
    success: true,
    data: {
      rateChartId: activeChart?.id || null,
      chartName: activeChart?.chart_name || 'Standard Formula',
      rate: effectiveRate,
      calculationMethod: resolved.calculationMethod,
      bonusPerLitre: resolved.bonusPerLitre,
      penaltyPerLitre: resolved.penaltyPerLitre,
      amount,
    },
  });
};

exports.createRateChart = async (req, res) => {
  const {
    chartName,
    calculationMethod = 'RATE_FAT_QTY_DIV_10',
    baseRate,
    minFat = 5.0,
    maxFat = 12.0,
    standardSnf = 9.0,
    snfBonusPerStep = 0,
    snfPenaltyPerStep = 0,
    highFatBonus = 0,
    highFatThreshold = 8.0,
    lowFatPenalty = 0,
    lowFatThreshold = 5.5,
    effectiveDate,
    isActive = true,
    notes = '',
    steps = [],
  } = req.body;

  const newChartId = await withTransaction(async (conn) => {
    if (isActive) {
      await conn.execute('UPDATE rate_charts SET is_active = 0 WHERE dairy_id = ?', [req.dairyId]);
    }

    const [ins] = await conn.execute(
      `INSERT INTO rate_charts (
        dairy_id, chart_name, milk_type, calculation_method, base_rate,
        min_fat, max_fat, standard_snf, snf_bonus_per_step, snf_penalty_per_step,
        high_fat_bonus, high_fat_threshold, low_fat_penalty, low_fat_threshold,
        effective_date, is_active, notes, created_by
      ) VALUES (?, ?, 'BUFFALO', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.dairyId,
        chartName.trim(),
        calculationMethod,
        round2(baseRate),
        round2(minFat),
        round2(maxFat),
        round2(standardSnf),
        round2(snfBonusPerStep),
        round2(snfPenaltyPerStep),
        round2(highFatBonus),
        round2(highFatThreshold),
        round2(lowFatPenalty),
        round2(lowFatThreshold),
        effectiveDate || getLocalDateISO(),
        isActive ? 1 : 0,
        notes ? notes.trim() : null,
        req.user.id,
      ]
    );

    const chartId = ins.insertId;

    if (Array.isArray(steps)) {
      for (const s of steps) {
        await conn.execute(
          `INSERT INTO rate_chart_steps (
            rate_chart_id, fat_from, fat_to, snf_from, snf_to, rate_value, bonus_amount, penalty_amount
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            chartId,
            round2(s.fatFrom ?? s.fat_from),
            round2(s.fatTo ?? s.fat_to),
            s.snfFrom !== undefined && s.snfFrom !== '' && s.snfFrom !== null ? round2(s.snfFrom) : null,
            s.snfTo !== undefined && s.snfTo !== '' && s.snfTo !== null ? round2(s.snfTo) : null,
            round2(s.rateValue ?? s.rate_value),
            round2(s.bonusAmount ?? s.bonus_amount ?? 0),
            round2(s.penaltyAmount ?? s.penalty_amount ?? 0),
          ]
        );
      }
    }

    await logAudit(
      {
        dairyId: req.dairyId,
        userId: req.user.id,
        action: 'RATE_CHART_CREATED',
        entityType: 'rate_chart',
        entityId: chartId,
        summary: `Created buffalo rate chart "${chartName.trim()}" (Base Rate ₹${round2(baseRate).toFixed(2)})`,
        ipAddress: req.ip,
      },
      conn
    );

    return chartId;
  });

  const [createdRow] = await query('SELECT * FROM rate_charts WHERE id = ?', [newChartId]);
  const fullChart = await getChartWithSteps(createdRow);

  res.status(201).json({
    success: true,
    message: 'Buffalo milk rate chart saved successfully.',
    data: fullChart,
  });
};

exports.updateRateChart = async (req, res) => {
  const chartId = Number(req.params.id);
  const {
    chartName,
    calculationMethod,
    baseRate,
    minFat,
    maxFat,
    standardSnf,
    snfBonusPerStep,
    snfPenaltyPerStep,
    highFatBonus,
    highFatThreshold,
    lowFatPenalty,
    lowFatThreshold,
    effectiveDate,
    isActive,
    notes,
    steps,
  } = req.body;

  await withTransaction(async (conn) => {
    const [existingRows] = await conn.execute(
      'SELECT * FROM rate_charts WHERE id = ? AND dairy_id = ? FOR UPDATE',
      [chartId, req.dairyId]
    );
    if (!existingRows.length) {
      throw new AppError('Rate chart not found.', 404);
    }
    const existing = existingRows[0];

    const nextActive = isActive !== undefined ? Boolean(isActive) : Boolean(existing.is_active);
    if (nextActive) {
      await conn.execute('UPDATE rate_charts SET is_active = 0 WHERE dairy_id = ? AND id <> ?', [
        req.dairyId,
        chartId,
      ]);
    }

    await conn.execute(
      `UPDATE rate_charts
       SET chart_name = ?, calculation_method = ?, base_rate = ?, min_fat = ?, max_fat = ?,
           standard_snf = ?, snf_bonus_per_step = ?, snf_penalty_per_step = ?,
           high_fat_bonus = ?, high_fat_threshold = ?, low_fat_penalty = ?, low_fat_threshold = ?,
           effective_date = ?, is_active = ?, notes = ?
       WHERE id = ? AND dairy_id = ?`,
      [
        chartName !== undefined ? chartName.trim() : existing.chart_name,
        calculationMethod || existing.calculation_method,
        baseRate !== undefined ? round2(baseRate) : existing.base_rate,
        minFat !== undefined ? round2(minFat) : existing.min_fat,
        maxFat !== undefined ? round2(maxFat) : existing.max_fat,
        standardSnf !== undefined ? round2(standardSnf) : existing.standard_snf,
        snfBonusPerStep !== undefined ? round2(snfBonusPerStep) : existing.snf_bonus_per_step,
        snfPenaltyPerStep !== undefined ? round2(snfPenaltyPerStep) : existing.snf_penalty_per_step,
        highFatBonus !== undefined ? round2(highFatBonus) : existing.high_fat_bonus,
        highFatThreshold !== undefined ? round2(highFatThreshold) : existing.high_fat_threshold,
        lowFatPenalty !== undefined ? round2(lowFatPenalty) : existing.low_fat_penalty,
        lowFatThreshold !== undefined ? round2(lowFatThreshold) : existing.low_fat_threshold,
        effectiveDate || existing.effective_date,
        nextActive ? 1 : 0,
        notes !== undefined ? (notes ? notes.trim() : null) : existing.notes,
        chartId,
        req.dairyId,
      ]
    );

    if (Array.isArray(steps)) {
      await conn.execute('DELETE FROM rate_chart_steps WHERE rate_chart_id = ?', [chartId]);
      for (const s of steps) {
        await conn.execute(
          `INSERT INTO rate_chart_steps (
            rate_chart_id, fat_from, fat_to, snf_from, snf_to, rate_value, bonus_amount, penalty_amount
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            chartId,
            round2(s.fatFrom ?? s.fat_from),
            round2(s.fatTo ?? s.fat_to),
            s.snfFrom !== undefined && s.snfFrom !== '' && s.snfFrom !== null ? round2(s.snfFrom) : null,
            s.snfTo !== undefined && s.snfTo !== '' && s.snfTo !== null ? round2(s.snfTo) : null,
            round2(s.rateValue ?? s.rate_value),
            round2(s.bonusAmount ?? s.bonus_amount ?? 0),
            round2(s.penaltyAmount ?? s.penalty_amount ?? 0),
          ]
        );
      }
    }

    await logAudit(
      {
        dairyId: req.dairyId,
        userId: req.user.id,
        action: 'RATE_CHART_UPDATED',
        entityType: 'rate_chart',
        entityId: chartId,
        summary: `Updated buffalo rate chart "${chartName || existing.chart_name}"`,
        ipAddress: req.ip,
      },
      conn
    );
  });

  const [updatedRow] = await query('SELECT * FROM rate_charts WHERE id = ?', [chartId]);
  const fullChart = await getChartWithSteps(updatedRow);

  res.json({
    success: true,
    message: 'Rate chart updated successfully.',
    data: fullChart,
  });
};
