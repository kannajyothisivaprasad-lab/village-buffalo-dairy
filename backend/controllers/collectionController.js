const { query, withTransaction } = require('../config/db');
const { AppError } = require('../middleware/errorMiddleware');
const { calculateMilkAmount, resolveRateFromChart, round2 } = require('../utils/finance');
const { makeReferenceNumber } = require('../utils/dateUtils');
const { logAudit } = require('../utils/audit');

exports.listCollections = async (req, res) => {
  const { date = '', startDate = '', endDate = '', shift = '', farmerId = '', search = '' } = req.query;

  const where = ['mc.dairy_id = ?'];
  const params = [req.dairyId];

  if (date) {
    where.push('mc.collection_date = ?');
    params.push(date);
  } else if (startDate && endDate) {
    where.push('mc.collection_date BETWEEN ? AND ?');
    params.push(startDate, endDate);
  }

  if (shift && shift !== 'ALL') {
    where.push('mc.shift = ?');
    params.push(shift.toUpperCase());
  }

  if (farmerId) {
    where.push('mc.farmer_id = ?');
    params.push(Number(farmerId));
  }

  if (search.trim()) {
    const like = `%${search.trim()}%`;
    where.push('(f.farmer_code LIKE ? OR f.first_name LIKE ? OR f.last_name LIKE ? OR f.mobile_number LIKE ?)');
    params.push(like, like, like, like);
  }

  const rows = await query(
    `SELECT mc.*, f.farmer_code, f.first_name, f.last_name, f.mobile_number, f.village,
            CONCAT(f.first_name, ' ', f.last_name) AS farmer_name
     FROM milk_collections mc
     INNER JOIN farmers f ON f.id = mc.farmer_id
     WHERE ${where.join(' AND ')}
     ORDER BY mc.collection_date DESC, mc.shift ASC, mc.created_at DESC`,
    params
  );

  const totalEntries = rows.length;
  const totalLitres = round2(rows.reduce((s, r) => s + Number(r.quantity_litres || 0), 0));
  const totalAmount = round2(rows.reduce((s, r) => s + Number(r.total_amount || 0), 0));
  const weightedFatSum = rows.reduce((s, r) => s + Number(r.fat || 0) * Number(r.quantity_litres || 0), 0);
  const avgFat = totalLitres > 0 ? round2(weightedFatSum / totalLitres) : 0;
  const morningLitres = round2(
    rows.filter((r) => r.shift === 'MORNING').reduce((s, r) => s + Number(r.quantity_litres || 0), 0)
  );
  const eveningLitres = round2(
    rows.filter((r) => r.shift === 'EVENING').reduce((s, r) => s + Number(r.quantity_litres || 0), 0)
  );

  res.json({
    success: true,
    data: {
      collections: rows,
      summary: {
        totalEntries,
        totalLitres,
        avgFat,
        totalAmount,
        morningLitres,
        eveningLitres,
      },
    },
  });
};

exports.getCollectionById = async (req, res) => {
  const id = Number(req.params.id);
  const rows = await query(
    `SELECT mc.*, f.farmer_code, f.first_name, f.last_name, f.mobile_number, f.village,
            CONCAT(f.first_name, ' ', f.last_name) AS farmer_name
     FROM milk_collections mc
     INNER JOIN farmers f ON f.id = mc.farmer_id
     WHERE mc.id = ? AND mc.dairy_id = ?
     LIMIT 1`,
    [id, req.dairyId]
  );

  if (!rows.length) {
    throw new AppError('Milk collection record not found.', 404);
  }

  res.json({ success: true, data: rows[0] });
};

exports.createCollection = async (req, res) => {
  const {
    collectionDate,
    farmerId,
    farmerCode,
    shift,
    quantityLitres,
    fat,
    snf,
    cnf,
    rate,
    notes,
    generateReceipt = false,
  } = req.body;

  const cleanShift = String(shift || '').toUpperCase();

  const result = await withTransaction(async (conn) => {
    let farmerRow = null;
    if (farmerId) {
      const [fRows] = await conn.execute(
        'SELECT * FROM farmers WHERE id = ? AND dairy_id = ? AND is_deleted = 0 LIMIT 1',
        [Number(farmerId), req.dairyId]
      );
      farmerRow = fRows[0];
    } else if (farmerCode) {
      const [fRows] = await conn.execute(
        'SELECT * FROM farmers WHERE UPPER(farmer_code) = UPPER(?) AND dairy_id = ? AND is_deleted = 0 LIMIT 1',
        [farmerCode.trim(), req.dairyId]
      );
      farmerRow = fRows[0];
    }

    if (!farmerRow) {
      throw new AppError('Buffalo farmer not found. Please check the Farmer Code.', 404);
    }

    if (!farmerRow.is_active) {
      throw new AppError('Selected farmer is currently inactive.', 400);
    }

    // Check duplicate farmer + date + shift
    const [dupRows] = await conn.execute(
      `SELECT id FROM milk_collections
       WHERE dairy_id = ? AND farmer_id = ? AND collection_date = ? AND shift = ?
       LIMIT 1`,
      [req.dairyId, farmerRow.id, collectionDate, cleanShift]
    );
    if (dupRows.length) {
      throw new AppError(
        `Milk collection already exists for ${farmerRow.farmer_code} on ${collectionDate} (${cleanShift}). Use the Authorized Correction workflow to update it.`,
        409,
        { existingCollectionId: dupRows[0].id }
      );
    }

    // Load active rate chart
    const [chartRows] = await conn.execute(
      `SELECT * FROM rate_charts
       WHERE dairy_id = ? AND is_active = 1
       ORDER BY effective_date DESC, id DESC
       LIMIT 1`,
      [req.dairyId]
    );
    const activeChart = chartRows[0] || null;
    const [steps] = activeChart
      ? await conn.execute('SELECT * FROM rate_chart_steps WHERE rate_chart_id = ? ORDER BY fat_from ASC', [
          activeChart.id,
        ])
      : [[]];

    const resolved = resolveRateFromChart(activeChart, steps, fat, snf);
    const appliedRate = rate !== undefined && rate !== null && Number(rate) > 0 ? round2(rate) : resolved.rate;
    const qtyVal = round2(quantityLitres);
    const fatVal = round2(fat);
    const snfVal = snf !== undefined && snf !== null && snf !== '' ? round2(snf) : null;
    const cnfVal = cnf !== undefined && cnf !== null && cnf !== '' ? round2(cnf) : null;

    // Backend authoritative amount calculation (never trust client total_amount)
    const computedAmount = calculateMilkAmount({
      rate: appliedRate,
      fat: fatVal,
      quantity: qtyVal,
      calculationMethod: resolved.calculationMethod,
      bonusPerLitre: resolved.bonusPerLitre,
      penaltyPerLitre: resolved.penaltyPerLitre,
    });

    const [ins] = await conn.execute(
      `INSERT INTO milk_collections (
        dairy_id, farmer_id, rate_chart_id, collection_date, shift, milk_type,
        quantity_litres, fat, snf, cnf, rate, calculation_method, total_amount, notes, recorded_by
      ) VALUES (?, ?, ?, ?, ?, 'BUFFALO', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.dairyId,
        farmerRow.id,
        activeChart ? activeChart.id : null,
        collectionDate,
        cleanShift,
        qtyVal,
        fatVal,
        snfVal,
        cnfVal,
        appliedRate,
        resolved.calculationMethod,
        computedAmount,
        notes ? notes.trim() : null,
        req.user.id,
      ]
    );

    const collectionId = ins.insertId;
    let receiptId = null;
    let receiptNumber = null;

    if (generateReceipt) {
      receiptNumber = makeReferenceNumber(req.user.receipt_prefix || 'RCP');
      const [recIns] = await conn.execute(
        `INSERT INTO receipts (
          dairy_id, farmer_id, collection_id, receipt_number, receipt_type, layout_format,
          receipt_date, shift, quantity_litres, fat, snf, cnf, rate, total_amount, issued_by
        ) VALUES (?, ?, ?, ?, 'DAILY', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          req.dairyId,
          farmerRow.id,
          collectionId,
          receiptNumber,
          req.user.default_receipt_format || '80MM',
          collectionDate,
          cleanShift,
          qtyVal,
          fatVal,
          snfVal,
          cnfVal,
          appliedRate,
          computedAmount,
          req.user.id,
        ]
      );
      receiptId = recIns.insertId;
    }

    await logAudit(
      {
        dairyId: req.dairyId,
        userId: req.user.id,
        action: 'COLLECTION_RECORDED',
        entityType: 'milk_collection',
        entityId: collectionId,
        summary: `Recorded ${cleanShift} buffalo milk for ${farmerRow.farmer_code}: ${qtyVal}L @ FAT ${fatVal}% = ₹${computedAmount.toFixed(2)}`,
        ipAddress: req.ip,
      },
      conn
    );

    const [createdRows] = await conn.execute(
      `SELECT mc.*, f.farmer_code, CONCAT(f.first_name, ' ', f.last_name) AS farmer_name
       FROM milk_collections mc
       INNER JOIN farmers f ON f.id = mc.farmer_id
       WHERE mc.id = ?`,
      [collectionId]
    );

    return {
      collection: createdRows[0],
      receiptId,
      receiptNumber,
    };
  });

  res.status(201).json({
    success: true,
    message: 'Buffalo milk collection saved successfully.',
    data: result,
  });
};

exports.updateCollection = async (req, res) => {
  const collectionId = Number(req.params.id);
  const {
    collectionDate,
    shift,
    quantityLitres,
    fat,
    snf,
    cnf,
    rate,
    correctionReason,
    notes,
  } = req.body;

  if (!correctionReason || !correctionReason.trim()) {
    throw new AppError('Authorized correction reason is required to modify an existing milk collection.', 422);
  }

  const updated = await withTransaction(async (conn) => {
    const [existingRows] = await conn.execute(
      'SELECT * FROM milk_collections WHERE id = ? AND dairy_id = ? FOR UPDATE',
      [collectionId, req.dairyId]
    );
    if (!existingRows.length) {
      throw new AppError('Milk collection record not found.', 404);
    }
    const existing = existingRows[0];

    const nextDate = collectionDate || existing.collection_date;
    const nextShift = shift ? String(shift).toUpperCase() : existing.shift;
    const qtyVal = quantityLitres !== undefined ? round2(quantityLitres) : round2(existing.quantity_litres);
    const fatVal = fat !== undefined ? round2(fat) : round2(existing.fat);
    const snfVal = snf !== undefined ? (snf === '' || snf === null ? null : round2(snf)) : existing.snf;
    const cnfVal = cnf !== undefined ? (cnf === '' || cnf === null ? null : round2(cnf)) : existing.cnf;
    const rateVal = rate !== undefined ? round2(rate) : round2(existing.rate);

    const [dupCheck] = await conn.execute(
      `SELECT id FROM milk_collections
       WHERE dairy_id = ? AND farmer_id = ? AND collection_date = ? AND shift = ? AND id <> ?
       LIMIT 1`,
      [req.dairyId, existing.farmer_id, nextDate, nextShift, collectionId]
    );
    if (dupCheck.length) {
      throw new AppError('Another collection record already exists for this farmer, date, and shift.', 409);
    }

    const computedAmount = calculateMilkAmount({
      rate: rateVal,
      fat: fatVal,
      quantity: qtyVal,
      calculationMethod: existing.calculation_method || 'RATE_FAT_QTY_DIV_10',
    });

    await conn.execute(
      `UPDATE milk_collections
       SET collection_date = ?, shift = ?, quantity_litres = ?, fat = ?, snf = ?, cnf = ?,
           rate = ?, total_amount = ?, is_corrected = 1, correction_reason = ?, notes = ?
       WHERE id = ? AND dairy_id = ?`,
      [
        nextDate,
        nextShift,
        qtyVal,
        fatVal,
        snfVal,
        cnfVal,
        rateVal,
        computedAmount,
        correctionReason.trim(),
        notes !== undefined ? (notes ? notes.trim() : null) : existing.notes,
        collectionId,
        req.dairyId,
      ]
    );

    await logAudit(
      {
        dairyId: req.dairyId,
        userId: req.user.id,
        action: 'COLLECTION_CORRECTED',
        entityType: 'milk_collection',
        entityId: collectionId,
        summary: `Authorized correction on collection #${collectionId}: ${qtyVal}L @ FAT ${fatVal}% = ₹${computedAmount.toFixed(2)} (${correctionReason.trim()})`,
        details: { previousAmount: existing.total_amount, newAmount: computedAmount, reason: correctionReason.trim() },
        ipAddress: req.ip,
      },
      conn
    );

    const [rows] = await conn.execute(
      `SELECT mc.*, f.farmer_code, CONCAT(f.first_name, ' ', f.last_name) AS farmer_name
       FROM milk_collections mc
       INNER JOIN farmers f ON f.id = mc.farmer_id
       WHERE mc.id = ?`,
      [collectionId]
    );
    return rows[0];
  });

  res.json({
    success: true,
    message: 'Milk collection corrected and recalculated successfully.',
    data: updated,
  });
};

exports.deleteCollection = async (req, res) => {
  const collectionId = Number(req.params.id);

  await withTransaction(async (conn) => {
    const [rows] = await conn.execute(
      'SELECT * FROM milk_collections WHERE id = ? AND dairy_id = ? FOR UPDATE',
      [collectionId, req.dairyId]
    );
    if (!rows.length) {
      throw new AppError('Milk collection record not found.', 404);
    }
    const existing = rows[0];

    await conn.execute('DELETE FROM milk_collections WHERE id = ? AND dairy_id = ?', [collectionId, req.dairyId]);

    await logAudit(
      {
        dairyId: req.dairyId,
        userId: req.user.id,
        action: 'COLLECTION_DELETED',
        entityType: 'milk_collection',
        entityId: collectionId,
        summary: `Deleted ${existing.shift} collection on ${existing.collection_date} (${existing.quantity_litres}L, ₹${existing.total_amount})`,
        ipAddress: req.ip,
      },
      conn
    );
  });

  res.json({
    success: true,
    message: 'Milk collection entry deleted successfully.',
  });
};
