const { query, withTransaction } = require('../config/db');
const { AppError } = require('../middleware/errorMiddleware');
const { getAllFarmerBalances, getFarmerBalance } = require('../services/balanceService');
const { logAudit } = require('../utils/audit');
const { round2 } = require('../utils/finance');

exports.listFarmers = async (req, res) => {
  const { search = '', village = '', availability = '', status = '' } = req.query;
  let farmers = await getAllFarmerBalances(req.dairyId);

  if (search.trim()) {
    const q = search.trim().toLowerCase();
    farmers = farmers.filter(
      (f) =>
        f.farmer_code.toLowerCase().includes(q) ||
        f.full_name.toLowerCase().includes(q) ||
        f.mobile_number.toLowerCase().includes(q) ||
        f.village.toLowerCase().includes(q)
    );
  }
  if (village && village !== 'ALL') {
    farmers = farmers.filter((f) => f.village.toLowerCase() === village.toLowerCase());
  }
  if (availability && availability !== 'ALL') {
    farmers = farmers.filter((f) => f.shift_availability === availability);
  }
  if (status === 'ACTIVE') {
    farmers = farmers.filter((f) => Boolean(f.is_active));
  } else if (status === 'INACTIVE') {
    farmers = farmers.filter((f) => !f.is_active);
  }

  const villages = [...new Set(farmers.map((f) => f.village))].sort();

  res.json({
    success: true,
    data: {
      farmers,
      villages,
      summary: {
        totalCount: farmers.length,
        activeCount: farmers.filter((f) => f.is_active).length,
        totalLitres: round2(farmers.reduce((s, f) => s + f.total_litres, 0)),
        totalPendingBalance: round2(
          farmers.reduce((s, f) => s + (f.remaining_balance > 0 ? f.remaining_balance : 0), 0)
        ),
      },
    },
  });
};

exports.lookupFarmerByCode = async (req, res) => {
  const code = String(req.params.code || '').trim();
  const rows = await query(
    `SELECT id, farmer_code, first_name, last_name, mobile_number, village,
            milk_type, shift_availability, is_active
     FROM farmers
     WHERE dairy_id = ? AND UPPER(farmer_code) = UPPER(?) AND is_deleted = 0
     LIMIT 1`,
    [req.dairyId, code]
  );

  if (!rows.length) {
    throw new AppError(`No buffalo farmer found with code "${code}".`, 404);
  }

  const f = rows[0];
  res.json({
    success: true,
    data: {
      ...f,
      full_name: `${f.first_name} ${f.last_name}`.trim(),
    },
  });
};

exports.getFarmerById = async (req, res) => {
  const farmerId = Number(req.params.id);
  const rows = await query(
    `SELECT * FROM farmers WHERE id = ? AND dairy_id = ? AND is_deleted = 0 LIMIT 1`,
    [farmerId, req.dairyId]
  );

  if (!rows.length) {
    throw new AppError('Farmer record not found.', 404);
  }

  const farmer = rows[0];
  const balance = await getFarmerBalance(req.dairyId, farmerId);

  const collections = await query(
    `SELECT id, collection_date, shift, milk_type, quantity_litres, fat, snf, cnf,
            rate, total_amount, is_corrected, correction_reason, created_at
     FROM milk_collections
     WHERE dairy_id = ? AND farmer_id = ?
     ORDER BY collection_date DESC, shift ASC
     LIMIT 100`,
    [req.dairyId, farmerId]
  );

  const payments = await query(
    `SELECT id, payment_number, payment_date, payment_method, payment_type,
            amount, other_charges, previous_balance, remaining_balance,
            transaction_reference, notes, created_at
     FROM payments
     WHERE dairy_id = ? AND farmer_id = ?
     ORDER BY payment_date DESC, created_at DESC
     LIMIT 100`,
    [req.dairyId, farmerId]
  );

  const productSales = await query(
    `SELECT ps.id, ps.sale_date, ps.quantity, ps.unit_price, ps.total_amount,
            ps.paid_amount, ps.payment_status, p.product_name, p.product_code, p.unit
     FROM product_sales ps
     INNER JOIN products p ON p.id = ps.product_id
     WHERE ps.dairy_id = ? AND ps.farmer_id = ?
     ORDER BY ps.sale_date DESC, ps.created_at DESC
     LIMIT 50`,
    [req.dairyId, farmerId]
  );

  res.json({
    success: true,
    data: {
      farmer: {
        ...farmer,
        full_name: `${farmer.first_name} ${farmer.last_name}`.trim(),
      },
      summary: balance,
      collections,
      payments,
      productSales,
    },
  });
};

exports.createFarmer = async (req, res) => {
  const {
    firstName,
    lastName,
    farmerCode,
    mobileNumber,
    village,
    address,
    shiftAvailability,
    aadhaarNumber,
    bankAccountNumber,
    ifscCode,
    bankName,
    email,
    openingBalance = 0,
  } = req.body;

  const cleanCode = farmerCode.trim().toUpperCase();

  const createdFarmer = await withTransaction(async (conn) => {
    const [existing] = await conn.execute(
      `SELECT id, is_deleted FROM farmers WHERE dairy_id = ? AND UPPER(farmer_code) = ? LIMIT 1`,
      [req.dairyId, cleanCode]
    );
    if (existing.length) {
      throw new AppError(
        `Farmer code "${cleanCode}" is already assigned. Duplicate farmer codes are not allowed.`,
        409
      );
    }

    const [ins] = await conn.execute(
      `INSERT INTO farmers (
        dairy_id, farmer_code, first_name, last_name, mobile_number, village, address,
        milk_type, shift_availability, aadhaar_number, bank_account_number, ifsc_code,
        bank_name, email, opening_balance
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'BUFFALO', ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.dairyId,
        cleanCode,
        firstName.trim(),
        lastName.trim(),
        mobileNumber.trim(),
        village.trim(),
        address ? address.trim() : null,
        shiftAvailability || 'BOTH',
        aadhaarNumber ? aadhaarNumber.trim() : null,
        bankAccountNumber ? bankAccountNumber.trim() : null,
        ifscCode ? ifscCode.trim().toUpperCase() : null,
        bankName ? bankName.trim() : null,
        email ? email.trim().toLowerCase() : null,
        round2(openingBalance),
      ]
    );

    const [rows] = await conn.execute('SELECT * FROM farmers WHERE id = ?', [ins.insertId]);

    await logAudit(
      {
        dairyId: req.dairyId,
        userId: req.user.id,
        action: 'FARMER_CREATED',
        entityType: 'farmer',
        entityId: ins.insertId,
        summary: `Added buffalo farmer ${firstName.trim()} ${lastName.trim()} (${cleanCode})`,
        ipAddress: req.ip,
      },
      conn
    );

    return rows[0];
  });

  res.status(201).json({
    success: true,
    message: 'Buffalo farmer registered successfully.',
    data: {
      ...createdFarmer,
      full_name: `${createdFarmer.first_name} ${createdFarmer.last_name}`.trim(),
    },
  });
};

exports.updateFarmer = async (req, res) => {
  const farmerId = Number(req.params.id);
  const {
    firstName,
    lastName,
    farmerCode,
    mobileNumber,
    village,
    address,
    shiftAvailability,
    aadhaarNumber,
    bankAccountNumber,
    ifscCode,
    bankName,
    email,
    openingBalance,
    isActive,
  } = req.body;

  const cleanCode = farmerCode.trim().toUpperCase();

  const updated = await withTransaction(async (conn) => {
    const [existingRows] = await conn.execute(
      'SELECT * FROM farmers WHERE id = ? AND dairy_id = ? AND is_deleted = 0 FOR UPDATE',
      [farmerId, req.dairyId]
    );
    if (!existingRows.length) {
      throw new AppError('Farmer not found.', 404);
    }

    const [dupCode] = await conn.execute(
      'SELECT id FROM farmers WHERE dairy_id = ? AND UPPER(farmer_code) = ? AND id <> ? LIMIT 1',
      [req.dairyId, cleanCode, farmerId]
    );
    if (dupCode.length) {
      throw new AppError(`Farmer code "${cleanCode}" already belongs to another farmer.`, 409);
    }

    await conn.execute(
      `UPDATE farmers
       SET farmer_code = ?, first_name = ?, last_name = ?, mobile_number = ?, village = ?,
           address = ?, shift_availability = ?, aadhaar_number = ?, bank_account_number = ?,
           ifsc_code = ?, bank_name = ?, email = ?, opening_balance = ?, is_active = ?
       WHERE id = ? AND dairy_id = ?`,
      [
        cleanCode,
        firstName.trim(),
        lastName.trim(),
        mobileNumber.trim(),
        village.trim(),
        address ? address.trim() : null,
        shiftAvailability || existingRows[0].shift_availability,
        aadhaarNumber ? aadhaarNumber.trim() : null,
        bankAccountNumber ? bankAccountNumber.trim() : null,
        ifscCode ? ifscCode.trim().toUpperCase() : null,
        bankName ? bankName.trim() : null,
        email ? email.trim().toLowerCase() : null,
        openingBalance !== undefined ? round2(openingBalance) : existingRows[0].opening_balance,
        isActive !== undefined ? (isActive ? 1 : 0) : existingRows[0].is_active,
        farmerId,
        req.dairyId,
      ]
    );

    const [rows] = await conn.execute('SELECT * FROM farmers WHERE id = ?', [farmerId]);

    await logAudit(
      {
        dairyId: req.dairyId,
        userId: req.user.id,
        action: 'FARMER_UPDATED',
        entityType: 'farmer',
        entityId: farmerId,
        summary: `Updated farmer ${firstName.trim()} ${lastName.trim()} (${cleanCode})`,
        ipAddress: req.ip,
      },
      conn
    );

    return rows[0];
  });

  res.json({
    success: true,
    message: 'Farmer details updated successfully.',
    data: {
      ...updated,
      full_name: `${updated.first_name} ${updated.last_name}`.trim(),
    },
  });
};

exports.deleteFarmer = async (req, res) => {
  const farmerId = Number(req.params.id);

  const outcome = await withTransaction(async (conn) => {
    const [rows] = await conn.execute(
      'SELECT * FROM farmers WHERE id = ? AND dairy_id = ? AND is_deleted = 0 FOR UPDATE',
      [farmerId, req.dairyId]
    );
    if (!rows.length) {
      throw new AppError('Farmer not found.', 404);
    }
    const farmer = rows[0];

    const [[colCount]] = await conn.execute(
      'SELECT COUNT(*) AS count FROM milk_collections WHERE farmer_id = ?',
      [farmerId]
    );
    const [[payCount]] = await conn.execute(
      'SELECT COUNT(*) AS count FROM payments WHERE farmer_id = ?',
      [farmerId]
    );
    const [[billCount]] = await conn.execute(
      'SELECT COUNT(*) AS count FROM bills WHERE farmer_id = ?',
      [farmerId]
    );
    const [[saleCount]] = await conn.execute(
      'SELECT COUNT(*) AS count FROM product_sales WHERE farmer_id = ?',
      [farmerId]
    );

    const hasHistory =
      Number(colCount.count) + Number(payCount.count) + Number(billCount.count) + Number(saleCount.count) > 0;

    if (hasHistory) {
      await conn.execute(
        'UPDATE farmers SET is_deleted = 1, is_active = 0, deleted_at = NOW() WHERE id = ?',
        [farmerId]
      );
    } else {
      await conn.execute('DELETE FROM farmers WHERE id = ?', [farmerId]);
    }

    await logAudit(
      {
        dairyId: req.dairyId,
        userId: req.user.id,
        action: 'FARMER_DELETED',
        entityType: 'farmer',
        entityId: farmerId,
        summary: `Removed farmer ${farmer.first_name} ${farmer.last_name} (${farmer.farmer_code}) [${hasHistory ? 'archived' : 'deleted'}]`,
        ipAddress: req.ip,
      },
      conn
    );

    return { archived: hasHistory };
  });

  res.json({
    success: true,
    message: outcome.archived
      ? 'Farmer archived from active list (financial & collection history preserved).'
      : 'Farmer deleted successfully.',
  });
};
