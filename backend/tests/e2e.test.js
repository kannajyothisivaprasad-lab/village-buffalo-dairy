/**
 * End-to-End API + MySQL Integration Verification Script
 * Verifies:
 * 1. Fresh DB registration flow (6 fields -> 201 without auto-login)
 * 2. Simultaneous registration race protection + registration lockout (403)
 * 3. Invalid login rejection (401)
 * 4. Valid login (200 + JWT + httpOnly cookie) & protected route guard (401 -> 200)
 * 5. Farmer CRUD, exact milk formula (90 * 7.5 * 13 / 10 = 877.50), 10-day summary, payments, bills
 */
const assert = require('assert');
const http = require('http');
const app = require('../app');
const { pool, query } = require('../config/db');

function requestJson(baseUrl, method, path, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, baseUrl);
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request(
      url,
      {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}),
          ...headers,
        },
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          let parsed = null;
          try {
            parsed = JSON.parse(data);
          } catch {
            parsed = data;
          }
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: parsed,
          });
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function runE2E() {
  const server = app.listen(0);
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Health & CORS check (simulate Vite port 5174 Origin)
    const health = await requestJson(baseUrl, 'GET', '/api/health', null, {
      Origin: 'http://localhost:5174',
    });
    assert.strictEqual(health.status, 200, `Health check failed: ${JSON.stringify(health.body)}`);
    assert.strictEqual(health.body.database, 'connected');
    assert.strictEqual(health.headers['access-control-allow-origin'], 'http://localhost:5174');

    // 2. Protected route must reject unauthenticated requests
    const unauthDash = await requestJson(baseUrl, 'GET', '/api/dashboard/summary');
    assert.strictEqual(unauthDash.status, 401, 'Unauthenticated dashboard access must return 401');

    // 3. Registration status & registration-first flow
    const status1 = await requestJson(baseUrl, 'GET', '/api/auth/registration-status');
    assert.strictEqual(status1.status, 200);

    let loginUsername;
    let loginPassword;

    if (status1.body.data.registrationOpen) {
      // Simultaneous race condition test: two concurrent registrations -> exactly one 201 and one 403
      const payloadA = {
        fullName: 'E2E Milk Manager',
        mobileNumber: '9876500001',
        email: 'e2e.manager@dairy.in',
        username: 'e2e.manager',
        password: 'TestPassword@123',
        confirmPassword: 'TestPassword@123',
      };
      const payloadB = {
        fullName: 'Second Simultaneous Manager',
        mobileNumber: '9876500002',
        email: 'second@dairy.in',
        username: 'second.manager',
        password: 'TestPassword@123',
        confirmPassword: 'TestPassword@123',
      };
      const [rA, rB] = await Promise.all([
        requestJson(baseUrl, 'POST', '/api/auth/register', payloadA),
        requestJson(baseUrl, 'POST', '/api/auth/register', payloadB),
      ]);
      const statuses = [rA.status, rB.status].sort();
      assert.deepStrictEqual(statuses, [201, 403], `Concurrent registration statuses: ${statuses}`);
      const winner = rA.status === 201 ? rA : rB;
      assert.strictEqual(winner.body.data.registrationLocked, true);
      assert.strictEqual(winner.body.data.token, undefined, 'Register must not auto-issue auth token');
      loginUsername = winner.body.data.username;
      loginPassword = 'TestPassword@123';
    } else {
      const [existingUser] = await query('SELECT username FROM users LIMIT 1');
      loginUsername = process.env.E2E_USERNAME || existingUser.username;
      loginPassword = process.env.E2E_PASSWORD || process.env.SEED_MANAGER_PASSWORD || 'DairyManager@2026';
    }

    // Verify registration is now locked in MySQL
    const statusAfter = await requestJson(baseUrl, 'GET', '/api/auth/registration-status');
    assert.strictEqual(statusAfter.body.data.registrationOpen, false);

    // Verify direct POST /api/auth/register is blocked with 403
    const regBlocked = await requestJson(baseUrl, 'POST', '/api/auth/register', {
      fullName: 'Intruder',
      mobileNumber: '9876500003',
      email: 'intruder@dairy.in',
      username: 'intruder',
      password: 'TestPassword@123',
      confirmPassword: 'TestPassword@123',
    });
    assert.strictEqual(regBlocked.status, 403, `Locked register must return 403, got ${regBlocked.status}`);

    // 4. Reject invalid password login
    const badLogin = await requestJson(baseUrl, 'POST', '/api/auth/login', {
      username: loginUsername,
      password: 'WrongPassword@999',
    });
    assert.strictEqual(badLogin.status, 401, 'Wrong password must return 401');

    // 5. Valid login with Origin header + rememberMe
    const login = await requestJson(
      baseUrl,
      'POST',
      '/api/auth/login',
      {
        username: loginUsername,
        password: loginPassword,
        rememberMe: true,
      },
      { Origin: 'http://127.0.0.1:5173' }
    );
    assert.strictEqual(login.status, 200, `Login failed: ${JSON.stringify(login.body)}`);
    assert.strictEqual(login.headers['access-control-allow-origin'], 'http://127.0.0.1:5173');
    const authToken = login.body.data.token;
    const csrfToken = login.body.data.csrfToken;
    const cookieHeader = (login.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ');
    assert.ok(cookieHeader.includes('svb_token='), 'Expected httpOnly JWT cookie');

    // Confirm CSRF enforcement on cookie auth
    const csrfFail = await requestJson(
      baseUrl,
      'POST',
      '/api/farmers',
      { firstName: 'A', lastName: 'B', farmerCode: 'CSRF-1', mobileNumber: '9876500099', village: 'Kheda' },
      { Cookie: cookieHeader }
    );
    assert.strictEqual(csrfFail.status, 403, 'Cookie POST without CSRF token must return 403');

    const authHeaders = {
      Authorization: `Bearer ${authToken}`,
      'X-CSRF-Token': csrfToken,
      Cookie: cookieHeader,
    };

    // 6. Farmer CRUD + Collection Formula + 10-Day Summary + Payment + Bill
    const uniqueCode = `E2E-${Date.now().toString().slice(-5)}`;
    const fCreate = await requestJson(
      baseUrl,
      'POST',
      '/api/farmers',
      {
        firstName: 'Mohan',
        lastName: 'Ahir',
        farmerCode: uniqueCode,
        mobileNumber: '9825099881',
        village: 'Kheda',
        shiftAvailability: 'BOTH',
        openingBalance: 100,
      },
      authHeaders
    );
    assert.strictEqual(fCreate.status, 201, `Create farmer failed: ${JSON.stringify(fCreate.body)}`);
    const farmerId = fCreate.body.data.id;

    const today = new Date().toISOString().slice(0, 10);
    const colRes = await requestJson(
      baseUrl,
      'POST',
      '/api/collections',
      {
        collectionDate: today,
        farmerId,
        shift: 'MORNING',
        quantityLitres: 13,
        fat: 7.5,
        rate: 90,
        totalAmount: 999999,
        generateReceipt: true,
      },
      authHeaders
    );
    assert.strictEqual(colRes.status, 201);
    assert.strictEqual(Number(colRes.body.data.collection.total_amount), 877.5);

    const tenDay = await requestJson(baseUrl, 'GET', `/api/reports/10-day/${farmerId}`, null, authHeaders);
    assert.strictEqual(tenDay.status, 200);
    assert.strictEqual(tenDay.body.data.dailyRows.length, 10);

    const payRes = await requestJson(
      baseUrl,
      'POST',
      '/api/payments',
      {
        farmerId,
        paymentDate: today,
        paymentMethod: 'UPI',
        paymentType: 'PARTIAL',
        amount: 377.5,
        transactionReference: 'UPI-E2E-01',
      },
      authHeaders
    );
    assert.strictEqual(payRes.status, 201);
    assert.strictEqual(Number(payRes.body.data.remaining_balance), 600);

    const billRes = await requestJson(
      baseUrl,
      'POST',
      '/api/bills',
      {
        farmerId,
        billingPeriod: 'DAILY',
        periodStart: today,
        periodEnd: today,
      },
      authHeaders
    );
    assert.strictEqual(billRes.status, 201);
    assert.strictEqual(Number(billRes.body.data[0].remaining_balance), 600);

    const dashRes = await requestJson(baseUrl, 'GET', '/api/dashboard/summary', null, authHeaders);
    assert.strictEqual(dashRes.status, 200);
    assert.ok(dashRes.body.data.stats.totalBuffaloFarmers >= 1);

    console.log('ALL E2E API + MySQL TRANSACTION TESTS PASSED!');
  } finally {
    server.close();
    await pool.end();
  }
}

if (require.main === module) {
  runE2E().catch((err) => {
    console.error('E2E test failed:', err);
    process.exit(1);
  });
}

module.exports = { runE2E };
