const bcrypt = require('bcryptjs');
const dotenv = require('dotenv');
const path = require('path');
const { withTransaction, query, pool } = require('../config/db');
const { calculateMilkAmount } = require('../utils/finance');
const { runMigrations } = require('../migrations/migrate');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

function formatDateOffset(daysAgo) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

async function seedDatabase({ force = false } = {}) {
  await runMigrations();

  const existingUsers = await query('SELECT COUNT(*) AS count FROM users');
  if (existingUsers[0].count > 0 && !force) {
    console.log('Database already contains manager/dairy data. Pass --force to re-seed.');
    return;
  }

  const seedPassword = process.env.SEED_MANAGER_PASSWORD || 'DairyManager@2026';
  const passwordHash = await bcrypt.hash(seedPassword, 12);

  await withTransaction(async (conn) => {
    if (force) {
      await conn.execute('SET FOREIGN_KEY_CHECKS = 0');
      const tables = [
        'audit_logs',
        'product_sales',
        'products',
        'receipts',
        'payments',
        'bills',
        'milk_collections',
        'rate_chart_steps',
        'rate_charts',
        'farmers',
        'users',
        'dairies',
      ];
      for (const t of tables) {
        await conn.execute(`TRUNCATE TABLE \`${t}\``);
      }
      await conn.execute('SET FOREIGN_KEY_CHECKS = 1');
    }

    // 1. Insert Dairy
    const [dairyRes] = await conn.execute(
      `INSERT INTO dairies (
        dairy_name, registration_code, village, district, state, address,
        contact_number, email, logo_url, receipt_prefix, receipt_footer,
        default_receipt_format, show_snf_on_receipt, show_cnf_on_receipt,
        financial_year_start, financial_year_end, currency_symbol
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        'Gramin Murrah Buffalo Dairy Centre',
        'GMBDC-GJ-2026',
        'Kheda',
        'Anand',
        'Gujarat',
        'Near Gram Panchayat Bhavan, Main Dairy Road, Kheda',
        '9876543210',
        'manager@graminbuffalodairy.in',
        '/images/dairy-logo.jpg',
        'GMB',
        'Pure Village Buffalo Milk • Fair Digital FAT Testing',
        '80MM',
        1,
        1,
        '2026-04-01',
        '2027-03-31',
        '₹',
      ]
    );
    const dairyId = dairyRes.insertId;

    // 2. Insert Authorized Milk Manager
    const [userRes] = await conn.execute(
      `INSERT INTO users (
        dairy_id, full_name, mobile_number, username, email, password_hash, role, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, 'MILK_MANAGER', 1)`,
      [
        dairyId,
        'Rameshbhai Patel',
        '9876543210',
        'ramesh.patel',
        'ramesh.patel@graminbuffalodairy.in',
        passwordHash,
      ]
    );
    const managerId = userRes.insertId;

    // 3. Insert Rate Chart + Steps
    const effectiveDate = formatDateOffset(30);
    const [chartRes] = await conn.execute(
      `INSERT INTO rate_charts (
        dairy_id, chart_name, milk_type, calculation_method, base_rate,
        min_fat, max_fat, standard_snf, snf_bonus_per_step, snf_penalty_per_step,
        high_fat_bonus, high_fat_threshold, low_fat_penalty, low_fat_threshold,
        effective_date, is_active, notes, created_by
      ) VALUES (?, ?, 'BUFFALO', 'RATE_FAT_QTY_DIV_10', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      [
        dairyId,
        'Standard Buffalo FAT Formula (Winter 2026)',
        90.0,
        5.0,
        11.0,
        9.0,
        0.0,
        0.0,
        0.0,
        8.5,
        0.0,
        5.5,
        effectiveDate,
        'Standard village buffalo milk rate: Amount = Rate × FAT × Quantity ÷ 10',
        managerId,
      ]
    );
    const rateChartId = chartRes.insertId;

    const steps = [
      [5.0, 5.99, 8.2, 9.5, 86.0, 0.0, 0.0],
      [6.0, 6.99, 8.5, 9.8, 88.0, 0.0, 0.0],
      [7.0, 7.99, 8.5, 10.0, 90.0, 0.0, 0.0],
      [8.0, 8.99, 8.8, 10.2, 92.0, 0.0, 0.0],
      [9.0, 11.5, 9.0, 10.5, 94.0, 0.0, 0.0],
    ];
    for (const s of steps) {
      await conn.execute(
        `INSERT INTO rate_chart_steps (
          rate_chart_id, fat_from, fat_to, snf_from, snf_to, rate_value, bonus_amount, penalty_amount
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [rateChartId, ...s]
      );
    }

    // 4. Insert 6 Buffalo Farmers
    const farmersSeed = [
      ['FRM-101', 'Mahesh', 'Chaudhary', '9825011101', 'Kheda', 'Plot 12, East Faliya, Kheda', 'BOTH', '412355667788', '30192837461', 'SBIN0001234', 'State Bank of India', 450.0],
      ['FRM-102', 'Suresh', 'Parmar', '9825011102', 'Kheda', 'Near Hanuman Mandir, Kheda', 'BOTH', '512355667799', '30192837462', 'BARB0KHEDAX', 'Bank of Baroda', 0.0],
      ['FRM-103', 'Savita', 'Solanki', '9825011103', 'Vansol', 'Main Road, Vansol', 'BOTH', '612355667711', '30192837463', 'SBIN0001234', 'State Bank of India', 220.0],
      ['FRM-104', 'Kantibhai', 'Vaghela', '9825011104', 'Dabhan', 'Patel Chowk, Dabhan', 'MORNING', '712355667722', '30192837464', 'HDFC0000412', 'HDFC Bank', 0.0],
      ['FRM-105', 'Bhavna', 'Rathod', '9825011105', 'Kheda', 'Bazar Street, Kheda', 'BOTH', null, null, null, null, 180.0],
      ['FRM-106', 'Harish', 'Jadeja', '9825011106', 'Vansol', 'North Farm Lane, Vansol', 'EVENING', null, '99102938471', 'ICIC0000811', 'ICICI Bank', 0.0],
    ];

    const farmerIds = [];
    for (const f of farmersSeed) {
      const [fRes] = await conn.execute(
        `INSERT INTO farmers (
          dairy_id, farmer_code, first_name, last_name, mobile_number, village, address,
          milk_type, shift_availability, aadhaar_number, bank_account_number, ifsc_code, bank_name,
          opening_balance
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'BUFFALO', ?, ?, ?, ?, ?, ?)`,
        [dairyId, ...f]
      );
      farmerIds.push({ id: fRes.insertId, code: f[0], shiftPref: f[6] });
    }

    // 5. Insert 10 days of realistic Buffalo Milk Collections (daysAgo 9 down to 0 = today)
    const sampleProfiles = [
      { morningQty: 13.0, morningFat: 7.5, eveningQty: 11.5, eveningFat: 7.8, rate: 90.0 },
      { morningQty: 18.5, morningFat: 7.2, eveningQty: 16.0, eveningFat: 7.6, rate: 90.0 },
      { morningQty: 9.5, morningFat: 8.1, eveningQty: 8.5, eveningFat: 8.3, rate: 92.0 },
      { morningQty: 14.2, morningFat: 6.8, eveningQty: 0, eveningFat: 0, rate: 88.0 },
      { morningQty: 11.0, morningFat: 7.9, eveningQty: 10.2, eveningFat: 8.0, rate: 90.0 },
      { morningQty: 0, morningFat: 0, eveningQty: 12.4, eveningFat: 7.4, rate: 90.0 },
    ];

    let firstCollectionId = null;
    const collectionAmountsByFarmer = new Map();

    for (let dayOffset = 9; dayOffset >= 0; dayOffset--) {
      const cDate = formatDateOffset(dayOffset);
      for (let i = 0; i < farmerIds.length; i++) {
        const f = farmerIds[i];
        const prof = sampleProfiles[i];
        // Leave dayOffset === 3 missing for farmer 2 (Savita) to demonstrate authentic 0-day handling
        if (i === 2 && dayOffset === 3) continue;

        if (prof.morningQty > 0 && (f.shiftPref === 'BOTH' || f.shiftPref === 'MORNING')) {
          const qty = Number((prof.morningQty + ((dayOffset + i) % 3) * 0.4).toFixed(2));
          const fat = Number((prof.morningFat + (dayOffset % 2) * 0.1).toFixed(2));
          const snf = Number((8.8 + (i % 3) * 0.15).toFixed(2));
          const cnf = Number((8.5 + (i % 2) * 0.1).toFixed(2));
          const rate = fat >= 8.0 ? 92.0 : fat >= 7.0 ? 90.0 : 88.0;
          const amount = calculateMilkAmount({ rate, fat, quantity: qty });
          const [cRes] = await conn.execute(
            `INSERT INTO milk_collections (
              dairy_id, farmer_id, rate_chart_id, collection_date, shift, milk_type,
              quantity_litres, fat, snf, cnf, rate, calculation_method, total_amount, recorded_by
            ) VALUES (?, ?, ?, ?, 'MORNING', 'BUFFALO', ?, ?, ?, ?, ?, 'RATE_FAT_QTY_DIV_10', ?, ?)`,
            [dairyId, f.id, rateChartId, cDate, qty, fat, snf, cnf, rate, amount, managerId]
          );
          if (!firstCollectionId) firstCollectionId = cRes.insertId;
          collectionAmountsByFarmer.set(f.id, (collectionAmountsByFarmer.get(f.id) || 0) + amount);
        }

        if (prof.eveningQty > 0 && (f.shiftPref === 'BOTH' || f.shiftPref === 'EVENING')) {
          const qty = Number((prof.eveningQty + ((dayOffset + i) % 3) * 0.3).toFixed(2));
          const fat = Number((prof.eveningFat + (dayOffset % 2) * 0.1).toFixed(2));
          const snf = Number((8.9 + (i % 3) * 0.1).toFixed(2));
          const rate = fat >= 8.0 ? 92.0 : fat >= 7.0 ? 90.0 : 88.0;
          const amount = calculateMilkAmount({ rate, fat, quantity: qty });
          await conn.execute(
            `INSERT INTO milk_collections (
              dairy_id, farmer_id, rate_chart_id, collection_date, shift, milk_type,
              quantity_litres, fat, snf, cnf, rate, calculation_method, total_amount, recorded_by
            ) VALUES (?, ?, ?, ?, 'EVENING', 'BUFFALO', ?, ?, ?, NULL, ?, 'RATE_FAT_QTY_DIV_10', ?, ?)`,
            [dairyId, f.id, rateChartId, cDate, qty, fat, snf, rate, amount, managerId]
          );
          collectionAmountsByFarmer.set(f.id, (collectionAmountsByFarmer.get(f.id) || 0) + amount);
        }
      }
    }

    // 6. Insert Products & Cattle Feed Inventory
    const productsSeed = [
      ['FEED-501', 'Amuldan Bypass Buffalo Feed (50 kg)', 'Cattle Feed', 'bag', 1120.0, 1250.0, 28, 6, 'High-protein balanced cattle feed for lactating buffaloes'],
      ['MIN-202', 'Chelated Mineral Mixture (5 kg)', 'Supplements', 'pack', 420.0, 520.0, 14, 5, 'Improves buffalo milk FAT and fertility'],
      ['CA-303', 'Liquid Calcium Gold Tonic (1 L)', 'Supplements', 'bottle', 190.0, 245.0, 4, 5, 'Supports udder health and daily milk yield'],
      ['KHL-404', 'Pure Cottonseed Oilcake Khali (40 kg)', 'Cattle Feed', 'bag', 1350.0, 1480.0, 16, 4, 'Natural energy & FAT booster cake'],
      ['GHE-505', 'Desi Murrah Buffalo Ghee (1 kg)', 'Milk Products', 'jar', 680.0, 820.0, 9, 3, 'Traditional bilona village buffalo ghee'],
    ];

    const productIds = [];
    for (const p of productsSeed) {
      const [pRes] = await conn.execute(
        `INSERT INTO products (
          dairy_id, product_code, product_name, category, unit,
          purchase_price, selling_price, stock_quantity, low_stock_threshold, description
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [dairyId, ...p]
      );
      productIds.push({ id: pRes.insertId, price: p[5] });
    }

    // 7. Insert Product Sales (1 paid, 1 credit linked to FRM-101)
    await conn.execute(
      `INSERT INTO product_sales (
        dairy_id, product_id, farmer_id, customer_name, sale_date, quantity,
        unit_price, total_amount, paid_amount, payment_status, notes, recorded_by
      ) VALUES
      (?, ?, ?, 'Mahesh Chaudhary', ?, 1, 1250.00, 1250.00, 0.00, 'CREDIT', 'Deduct from 10-day buffalo milk bill', ?),
      (?, ?, ?, 'Suresh Parmar', ?, 2, 520.00, 1040.00, 1040.00, 'PAID', 'Cash paid at counter', ?)`,
      [
        dairyId, productIds[0].id, farmerIds[0].id, formatDateOffset(2), managerId,
        dairyId, productIds[1].id, farmerIds[1].id, formatDateOffset(1), managerId,
      ]
    );

    // 8. Insert Sample Payments
    const f1Earned = collectionAmountsByFarmer.get(farmerIds[0].id) || 0;
    const f1Prev = 450.0 + f1Earned - 1250.0;
    const f1Pay = 8000.0;
    await conn.execute(
      `INSERT INTO payments (
        dairy_id, farmer_id, payment_number, payment_date, payment_method, payment_type,
        amount, other_charges, previous_balance, remaining_balance, transaction_reference, notes, recorded_by
      ) VALUES (?, ?, ?, ?, 'UPI', 'PARTIAL', ?, 0.00, ?, ?, ?, ?, ?)`,
      [
        dairyId,
        farmerIds[0].id,
        'PAY-2026-0001',
        formatDateOffset(1),
        f1Pay,
        Number(f1Prev.toFixed(2)),
        Number((f1Prev - f1Pay).toFixed(2)),
        'UPI-634918273610',
        'Mid-cycle UPI payout for buffalo milk',
        managerId,
      ]
    );

    const f2Earned = collectionAmountsByFarmer.get(farmerIds[1].id) || 0;
    const f2Pay = 10000.0;
    await conn.execute(
      `INSERT INTO payments (
        dairy_id, farmer_id, payment_number, payment_date, payment_method, payment_type,
        amount, other_charges, previous_balance, remaining_balance, transaction_reference, notes, recorded_by
      ) VALUES (?, ?, ?, ?, 'BANK_TRANSFER', 'PARTIAL', ?, 0.00, ?, ?, ?, ?, ?)`,
      [
        dairyId,
        farmerIds[1].id,
        'PAY-2026-0002',
        formatDateOffset(0),
        f2Pay,
        Number(f2Earned.toFixed(2)),
        Number((f2Earned - f2Pay).toFixed(2)),
        'NEFT-BOB-88471920',
        'Direct bank settlement',
        managerId,
      ]
    );

    // 9. Insert Sample Bill
    await conn.execute(
      `INSERT INTO bills (
        dairy_id, farmer_id, bill_number, billing_period, period_start, period_end,
        total_milk_litres, milk_amount, product_amount, other_charges,
        previous_balance, payments_received, remaining_balance, status, notes, generated_by
      ) VALUES (?, ?, ?, 'TEN_DAY', ?, ?, ?, ?, ?, 0.00, ?, ?, ?, 'PARTIAL', ?, ?)`,
      [
        dairyId,
        farmerIds[0].id,
        'BILL-2026-0001',
        formatDateOffset(9),
        formatDateOffset(0),
        245.0,
        Number(f1Earned.toFixed(2)),
        1250.0,
        450.0,
        f1Pay,
        Number((450.0 + f1Earned - 1250.0 - f1Pay).toFixed(2)),
        '10-day combined settlement statement',
        managerId,
      ]
    );

    // 10. Insert Sample Daily Receipt
    if (firstCollectionId) {
      const [colRows] = await conn.execute('SELECT * FROM milk_collections WHERE id = ?', [firstCollectionId]);
      const col = colRows[0];
      await conn.execute(
        `INSERT INTO receipts (
          dairy_id, farmer_id, collection_id, receipt_number, receipt_type, layout_format,
          receipt_date, shift, quantity_litres, fat, snf, cnf, rate, total_amount, issued_by
        ) VALUES (?, ?, ?, 'GMB-2026-0001', 'DAILY', '80MM', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          dairyId,
          col.farmer_id,
          col.id,
          col.collection_date,
          col.shift,
          col.quantity_litres,
          col.fat,
          col.snf,
          col.cnf,
          col.rate,
          col.total_amount,
          managerId,
        ]
      );
    }

    // 11. Audit Log
    await conn.execute(
      `INSERT INTO audit_logs (dairy_id, user_id, action, entity_type, entity_id, summary)
       VALUES (?, ?, 'SEED_INITIALIZED', 'dairy', ?, 'Seeded sample village buffalo dairy data for demonstration')`,
      [dairyId, managerId, dairyId]
    );

    console.log('Seed completed successfully!');
    console.log(`Demo Manager Username: ramesh.patel | Password: ${seedPassword}`);
  });
}

if (require.main === module) {
  const force = process.argv.includes('--force');
  seedDatabase({ force })
    .then(async () => {
      await pool.end();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('Seed failed:', err);
      await pool.end();
      process.exit(1);
    });
}

module.exports = { seedDatabase };
