const { query, withTransaction } = require('../config/db');
const { AppError } = require('../middleware/errorMiddleware');
const { logAudit } = require('../utils/audit');

exports.getSettings = async (req, res) => {
  const rows = await query('SELECT * FROM dairies WHERE id = ? LIMIT 1', [req.dairyId]);
  if (!rows.length) {
    throw new AppError('Dairy configuration not found.', 404);
  }
  res.json({ success: true, data: rows[0] });
};

exports.updateSettings = async (req, res) => {
  const {
    dairyName,
    registrationCode,
    village,
    district,
    state,
    address,
    contactNumber,
    email,
    logoUrl,
    receiptPrefix,
    receiptFooter,
    defaultReceiptFormat,
    showSnfOnReceipt,
    showCnfOnReceipt,
    financialYearStart,
    financialYearEnd,
    currencySymbol,
  } = req.body;

  const updated = await withTransaction(async (conn) => {
    const [existingRows] = await conn.execute('SELECT * FROM dairies WHERE id = ? FOR UPDATE', [req.dairyId]);
    if (!existingRows.length) {
      throw new AppError('Dairy record not found.', 404);
    }
    const existing = existingRows[0];

    await conn.execute(
      `UPDATE dairies
       SET dairy_name = ?, registration_code = ?, village = ?, district = ?, state = ?,
           address = ?, contact_number = ?, email = ?, logo_url = ?, receipt_prefix = ?,
           receipt_footer = ?, default_receipt_format = ?, show_snf_on_receipt = ?,
           show_cnf_on_receipt = ?, financial_year_start = ?, financial_year_end = ?,
           currency_symbol = ?
       WHERE id = ?`,
      [
        dairyName ? dairyName.trim() : existing.dairy_name,
        registrationCode !== undefined ? (registrationCode.trim() || null) : existing.registration_code,
        village ? village.trim() : existing.village,
        district ? district.trim() : existing.district,
        state ? state.trim() : existing.state,
        address !== undefined ? (address.trim() || null) : existing.address,
        contactNumber ? contactNumber.trim() : existing.contact_number,
        email !== undefined ? (email.trim() ? email.trim().toLowerCase() : null) : existing.email,
        logoUrl || existing.logo_url,
        receiptPrefix ? receiptPrefix.trim().toUpperCase() : existing.receipt_prefix,
        receiptFooter !== undefined ? receiptFooter.trim() : existing.receipt_footer,
        defaultReceiptFormat || existing.default_receipt_format,
        showSnfOnReceipt !== undefined ? (showSnfOnReceipt ? 1 : 0) : existing.show_snf_on_receipt,
        showCnfOnReceipt !== undefined ? (showCnfOnReceipt ? 1 : 0) : existing.show_cnf_on_receipt,
        financialYearStart || existing.financial_year_start,
        financialYearEnd || existing.financial_year_end,
        currencySymbol || existing.currency_symbol,
        req.dairyId,
      ]
    );

    await logAudit(
      {
        dairyId: req.dairyId,
        userId: req.user.id,
        action: 'DAIRY_SETTINGS_UPDATED',
        entityType: 'dairy',
        entityId: req.dairyId,
        summary: `Updated dairy settings for "${dairyName || existing.dairy_name}"`,
        ipAddress: req.ip,
      },
      conn
    );

    const [rows] = await conn.execute('SELECT * FROM dairies WHERE id = ?', [req.dairyId]);
    return rows[0];
  });

  res.json({
    success: true,
    message: 'Dairy settings updated successfully.',
    data: updated,
  });
};

exports.uploadLogo = async (req, res) => {
  if (!req.file) {
    throw new AppError('Please select a valid image file (PNG, JPG, or WEBP).', 422);
  }
  const logoUrl = `/uploads/${req.file.filename}`;
  await query('UPDATE dairies SET logo_url = ? WHERE id = ?', [logoUrl, req.dairyId]);

  await logAudit({
    dairyId: req.dairyId,
    userId: req.user.id,
    action: 'DAIRY_LOGO_UPDATED',
    entityType: 'dairy',
    entityId: req.dairyId,
    summary: `Uploaded new dairy logo (${req.file.filename})`,
    ipAddress: req.ip,
  });

  res.json({
    success: true,
    message: 'Dairy logo uploaded successfully.',
    data: { logoUrl },
  });
};

exports.getAuditLogs = async (req, res) => {
  const parsed = Number(req.query.limit || 50);
  const safeLimit = Number.isFinite(parsed) ? Math.min(200, Math.max(10, Math.floor(parsed))) : 50;
  const logs = await query(
    `SELECT al.*, u.full_name AS manager_name, u.username
     FROM audit_logs al
     LEFT JOIN users u ON u.id = al.user_id
     WHERE al.dairy_id = ?
     ORDER BY al.created_at DESC
     LIMIT ${safeLimit}`,
    [req.dairyId]
  );

  res.json({ success: true, data: logs });
};
