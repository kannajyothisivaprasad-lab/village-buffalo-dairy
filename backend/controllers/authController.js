const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { query, withTransaction } = require('../config/db');
const { JWT_SECRET, setAuthCookies, clearAuthCookies } = require('../middleware/authMiddleware');
const { AppError } = require('../middleware/errorMiddleware');
const { logAudit } = require('../utils/audit');
const { getLocalDateISO } = require('../utils/dateUtils');

function formatAuthPayload(row) {
  return {
    user: {
      id: row.id,
      dairyId: row.dairy_id,
      fullName: row.full_name,
      mobileNumber: row.mobile_number,
      username: row.username,
      email: row.email,
      role: row.role,
    },
    dairy: {
      id: row.dairy_id,
      dairyName: row.dairy_name,
      registrationCode: row.registration_code,
      village: row.village,
      district: row.district,
      state: row.state,
      address: row.address,
      contactNumber: row.dairy_contact,
      logoUrl: row.logo_url || '/images/dairy-logo.jpg',
      receiptPrefix: row.receipt_prefix || 'RCP',
      receiptFooter: row.receipt_footer,
      defaultReceiptFormat: row.default_receipt_format || '80MM',
      showSnfOnReceipt: Boolean(row.show_snf_on_receipt),
      showCnfOnReceipt: Boolean(row.show_cnf_on_receipt),
      currencySymbol: row.currency_symbol || '₹',
    },
  };
}

async function fetchUserProfileById(userId) {
  const rows = await query(
    `SELECT u.id, u.dairy_id, u.full_name, u.mobile_number, u.username, u.email, u.role, u.is_active,
            d.dairy_name, d.registration_code, d.village, d.district, d.state, d.address,
            d.contact_number AS dairy_contact, d.logo_url, d.receipt_prefix, d.receipt_footer,
            d.default_receipt_format, d.show_snf_on_receipt, d.show_cnf_on_receipt, d.currency_symbol
     FROM users u
     INNER JOIN dairies d ON d.id = u.dairy_id
     WHERE u.id = ?
     LIMIT 1`,
    [userId]
  );
  return rows[0] || null;
}

exports.getRegistrationStatus = async (req, res) => {
  const rows = await query('SELECT COUNT(*) AS count FROM users');
  const managerCount = Number(rows[0]?.count || 0);
  res.json({
    success: true,
    data: {
      registrationOpen: managerCount === 0,
      managerExists: managerCount > 0,
    },
  });
};

exports.register = async (req, res) => {
  const {
    dairyName,
    fullName,
    mobileNumber,
    username,
    email,
    password,
    confirmPassword,
    village,
    district,
    state,
    registrationCode,
    address,
  } = req.body;

  if (password !== confirmPassword) {
    throw new AppError('Password and Confirm Password do not match.', 422);
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const cleanFullName = fullName.trim();
  const cleanUsername = username.trim().toLowerCase();
  const cleanEmail = email.trim().toLowerCase();
  const cleanMobile = mobileNumber.trim();
  const cleanDairyName = dairyName && dairyName.trim() ? dairyName.trim() : `${cleanFullName} Buffalo Dairy`;
  const cleanVillage = village && village.trim() ? village.trim() : 'Village Centre';
  const cleanDistrict = district && district.trim() ? district.trim() : 'District';
  const cleanState = state && state.trim() ? state.trim() : 'India';
  const cleanRegCode = registrationCode && registrationCode.trim() ? registrationCode.trim() : null;
  const cleanAddress =
    address && address.trim() ? address.trim() : `${cleanVillage}, ${cleanDistrict}, ${cleanState}`;

  let created;
  const lockName = `svbmd_reg_${process.env.DB_NAME || 'village_buffalo_dairy'}`;
  try {
    created = await withTransaction(async (conn) => {
      await conn.execute('SELECT GET_LOCK(?, 5) AS acquired', [lockName]);
      try {
        const [[userCount]] = await conn.execute('SELECT COUNT(*) AS count FROM users FOR UPDATE');
        if (Number(userCount.count) > 0) {
          throw new AppError(
            'Public registration is permanently locked. An authorized Milk Manager account already exists.',
            403
          );
        }

        const [dairyRes] = await conn.execute(
          `INSERT INTO dairies (
            dairy_name, registration_code, village, district, state, address,
            contact_number, email, logo_url, receipt_prefix, financial_year_start, financial_year_end
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, '/images/dairy-logo.jpg', 'RCP', ?, ?)`,
          [
            cleanDairyName,
            cleanRegCode,
            cleanVillage,
            cleanDistrict,
            cleanState,
            cleanAddress,
            cleanMobile,
            cleanEmail,
            `${new Date().getFullYear()}-04-01`,
            `${new Date().getFullYear() + 1}-03-31`,
          ]
        );

        const dairyId = dairyRes.insertId;

        const [userRes] = await conn.execute(
          `INSERT INTO users (
            dairy_id, full_name, mobile_number, username, email, password_hash, role, is_active
          ) VALUES (?, ?, ?, ?, ?, ?, 'MILK_MANAGER', 1)`,
          [dairyId, cleanFullName, cleanMobile, cleanUsername, cleanEmail, passwordHash]
        );
        const userId = userRes.insertId;

        // Initialize default buffalo milk rate chart
        const [chartRes] = await conn.execute(
          `INSERT INTO rate_charts (
            dairy_id, chart_name, milk_type, calculation_method, base_rate,
            min_fat, max_fat, standard_snf, effective_date, is_active, notes, created_by
          ) VALUES (?, 'Default Buffalo FAT Rate Chart', 'BUFFALO', 'RATE_FAT_QTY_DIV_10', 90.00, 5.00, 12.00, 9.00, ?, 1, 'Initial buffalo milk rate chart: Amount = Rate × FAT × Quantity ÷ 10', ?)`,
          [dairyId, getLocalDateISO(), userId]
        );

        const defaultSteps = [
          [5.0, 5.99, 86.0],
          [6.0, 6.99, 88.0],
          [7.0, 7.99, 90.0],
          [8.0, 8.99, 92.0],
          [9.0, 12.0, 94.0],
        ];
        for (const [fatFrom, fatTo, rateValue] of defaultSteps) {
          await conn.execute(
            `INSERT INTO rate_chart_steps (rate_chart_id, fat_from, fat_to, rate_value)
             VALUES (?, ?, ?, ?)`,
            [chartRes.insertId, fatFrom, fatTo, rateValue]
          );
        }

        await logAudit(
          {
            dairyId,
            userId,
            action: 'MANAGER_REGISTERED',
            entityType: 'user',
            entityId: userId,
            summary: `Initial Milk Manager "${cleanFullName}" registered. Public registration locked.`,
            ipAddress: req.ip,
          },
          conn
        );

        return { userId, dairyId };
      } finally {
        await conn.execute('SELECT RELEASE_LOCK(?)', [lockName]).catch(() => {});
      }
    });
  } catch (err) {
    if (err && (err.code === 'ER_DUP_ENTRY' || err.code === 'ER_LOCK_DEADLOCK')) {
      if (err.code === 'ER_LOCK_DEADLOCK' || String(err.message).includes('uq_users_single_manager')) {
        throw new AppError(
          'Public registration is permanently locked. Only one Milk Manager account is permitted.',
          403
        );
      }
      throw new AppError('Username, mobile number, or email is already registered.', 409);
    }
    throw err;
  }

  // Registration does NOT auto-login: user must sign in via Login Page after registration
  res.status(201).json({
    success: true,
    message: 'Milk Manager registered successfully! Registration is now locked. Please sign in to continue.',
    data: {
      registrationLocked: true,
      userId: created.userId,
      username: cleanUsername,
    },
  });
};

exports.login = async (req, res) => {
  const { username, password, rememberMe = false } = req.body;
  const identifier = String(username || '').trim();

  const rows = await query(
    `SELECT u.*, d.dairy_name, d.registration_code, d.village, d.district, d.state, d.address,
            d.contact_number AS dairy_contact, d.logo_url, d.receipt_prefix, d.receipt_footer,
            d.default_receipt_format, d.show_snf_on_receipt, d.show_cnf_on_receipt, d.currency_symbol
     FROM users u
     INNER JOIN dairies d ON d.id = u.dairy_id
     WHERE (LOWER(u.username) = LOWER(?) OR u.mobile_number = ?) AND u.role = 'MILK_MANAGER'
     LIMIT 1`,
    [identifier, identifier]
  );

  if (!rows.length) {
    await logAudit({
      action: 'LOGIN_FAILED',
      entityType: 'auth',
      summary: `Failed login attempt for identifier "${identifier}"`,
      ipAddress: req.ip,
    });
    throw new AppError('Invalid Milk Manager username/mobile or password.', 401);
  }

  const userRow = rows[0];
  if (!userRow.is_active) {
    throw new AppError('This Milk Manager account is currently inactive.', 403);
  }

  const isValidPassword = await bcrypt.compare(password, userRow.password_hash);
  if (!isValidPassword) {
    await logAudit({
      dairyId: userRow.dairy_id,
      userId: userRow.id,
      action: 'LOGIN_FAILED',
      entityType: 'auth',
      summary: `Incorrect password entered for manager "${userRow.username}"`,
      ipAddress: req.ip,
    });
    throw new AppError('Invalid Milk Manager username/mobile or password.', 401);
  }

  await query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [userRow.id]);

  await logAudit({
    dairyId: userRow.dairy_id,
    userId: userRow.id,
    action: 'MANAGER_LOGIN',
    entityType: 'user',
    entityId: userRow.id,
    summary: `Milk Manager "${userRow.full_name}" signed in`,
    ipAddress: req.ip,
  });

  const expiresIn = rememberMe ? '30d' : process.env.JWT_EXPIRES_IN || '12h';
  const token = jwt.sign(
    { userId: userRow.id, dairyId: userRow.dairy_id, role: 'MILK_MANAGER' },
    JWT_SECRET,
    { expiresIn }
  );
  const csrfToken = setAuthCookies(res, token, Boolean(rememberMe));

  res.json({
    success: true,
    message: 'Signed in successfully.',
    data: {
      ...formatAuthPayload(userRow),
      token,
      csrfToken,
    },
  });
};

exports.logout = async (req, res) => {
  if (req.user) {
    await logAudit({
      dairyId: req.dairyId,
      userId: req.user.id,
      action: 'MANAGER_LOGOUT',
      entityType: 'user',
      entityId: req.user.id,
      summary: `Milk Manager "${req.user.full_name}" logged out`,
      ipAddress: req.ip,
    });
  }
  clearAuthCookies(res);
  res.json({
    success: true,
    message: 'Logged out successfully.',
  });
};

exports.getMe = async (req, res) => {
  const csrfToken = req.cookies?.svb_csrf || null;
  res.json({
    success: true,
    data: {
      ...formatAuthPayload(req.user),
      csrfToken,
    },
  });
};

exports.updateProfile = async (req, res) => {
  const { fullName, mobileNumber, email, currentPassword, newPassword } = req.body;

  await withTransaction(async (conn) => {
    const [rows] = await conn.execute('SELECT * FROM users WHERE id = ? FOR UPDATE', [req.user.id]);
    if (!rows.length) {
      throw new AppError('Manager account not found.', 404);
    }
    const existing = rows[0];

    let nextPasswordHash = existing.password_hash;
    if (newPassword) {
      if (!currentPassword) {
        throw new AppError('Current password is required to set a new password.', 422);
      }
      const matches = await bcrypt.compare(currentPassword, existing.password_hash);
      if (!matches) {
        throw new AppError('Current password is incorrect.', 400);
      }
      nextPasswordHash = await bcrypt.hash(newPassword, 12);
    }

    const cleanEmail = email && email.trim() ? email.trim().toLowerCase() : null;

    await conn.execute(
      `UPDATE users
       SET full_name = ?, mobile_number = ?, email = ?, password_hash = ?
       WHERE id = ?`,
      [fullName.trim(), mobileNumber.trim(), cleanEmail, nextPasswordHash, req.user.id]
    );

    await logAudit(
      {
        dairyId: req.dairyId,
        userId: req.user.id,
        action: 'PROFILE_UPDATED',
        entityType: 'user',
        entityId: req.user.id,
        summary: `Updated manager profile for "${fullName.trim()}"`,
        ipAddress: req.ip,
      },
      conn
    );
  });

  const updatedRow = await fetchUserProfileById(req.user.id);
  res.json({
    success: true,
    message: 'Manager profile updated successfully.',
    data: formatAuthPayload(updatedRow),
  });
};
