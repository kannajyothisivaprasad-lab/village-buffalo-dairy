const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { query } = require('../config/db');

const JWT_SECRET = process.env.JWT_SECRET || 'svbmd_dev_jwt_secret_change_in_production';
const TOKEN_COOKIE_NAME = 'svb_token';
const CSRF_COOKIE_NAME = 'svb_csrf';

function generateCsrfToken() {
  return crypto.randomBytes(24).toString('hex');
}

function setAuthCookies(res, token, rememberMe = false) {
  const isProd = process.env.NODE_ENV === 'production';
  const csrfToken = generateCsrfToken();
  const maxAgeMs = rememberMe ? 30 * 24 * 60 * 60 * 1000 : 12 * 60 * 60 * 1000;

  res.cookie(TOKEN_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    maxAge: maxAgeMs,
    path: '/',
  });

  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    sameSite: 'lax',
    secure: isProd,
    maxAge: maxAgeMs,
    path: '/',
  });

  return csrfToken;
}

function clearAuthCookies(res) {
  res.clearCookie(TOKEN_COOKIE_NAME, { path: '/' });
  res.clearCookie(CSRF_COOKIE_NAME, { path: '/' });
}

async function authenticateManager(req, res, next) {
  try {
    let token = null;
    let usedCookieAuth = false;

    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else if (req.cookies && req.cookies[TOKEN_COOKIE_NAME]) {
      token = req.cookies[TOKEN_COOKIE_NAME];
      usedCookieAuth = true;
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Please log in as the authorized Milk Manager.',
      });
    }

    // CSRF protection for cookie-authenticated state-changing requests
    const csrfEnabled = String(process.env.CSRF_ENABLED || 'true') === 'true';
    const unsafeMethods = ['POST', 'PUT', 'PATCH', 'DELETE'];
    if (csrfEnabled && usedCookieAuth && unsafeMethods.includes(req.method.toUpperCase())) {
      const cookieCsrf = req.cookies[CSRF_COOKIE_NAME];
      const headerCsrf = req.headers['x-csrf-token'] || req.headers['x-xsrf-token'];
      if (!cookieCsrf || !headerCsrf || cookieCsrf !== headerCsrf) {
        return res.status(403).json({
          success: false,
          message: 'Invalid or missing CSRF token.',
        });
      }
    }

    const decoded = jwt.verify(token, JWT_SECRET);
    const rows = await query(
      `SELECT u.id, u.dairy_id, u.full_name, u.mobile_number, u.username, u.email, u.role, u.is_active,
              d.dairy_name, d.registration_code, d.village, d.district, d.state, d.address,
              d.contact_number AS dairy_contact, d.logo_url, d.receipt_prefix, d.receipt_footer,
              d.default_receipt_format, d.show_snf_on_receipt, d.show_cnf_on_receipt, d.currency_symbol
       FROM users u
       INNER JOIN dairies d ON d.id = u.dairy_id
       WHERE u.id = ? AND u.is_active = 1 AND u.role = 'MILK_MANAGER'
       LIMIT 1`,
      [decoded.userId]
    );

    if (!rows.length) {
      return res.status(401).json({
        success: false,
        message: 'Manager account is inactive or no longer exists.',
      });
    }

    req.user = rows[0];
    req.dairyId = rows[0].dairy_id;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError' || err.name === 'JsonWebTokenError') {
      return res.status(401).json({
        success: false,
        message: 'Session expired or invalid token. Please log in again.',
      });
    }
    next(err);
  }
}

module.exports = {
  JWT_SECRET,
  TOKEN_COOKIE_NAME,
  CSRF_COOKIE_NAME,
  setAuthCookies,
  clearAuthCookies,
  authenticateManager,
};
