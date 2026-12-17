const { pool } = require('../config/db');
const { round2 } = require('../utils/finance');

/**
 * Compute exact ledger balance for a farmer inside a dairy.
 * If beforeDate is supplied (YYYY-MM-DD), calculates historical balance strictly BEFORE that date.
 * Formula:
 *   Remaining Balance = Opening Balance + Milk Amounts + Other Charges - Credit Product Charges - Payments
 */
async function getFarmerBalance(dairyId, farmerId, conn = null, beforeDate = null) {
  const executor = conn || pool;

  const [farmerRows] = await executor.execute(
    `SELECT id, farmer_code, first_name, last_name, mobile_number, opening_balance
     FROM farmers
     WHERE id = ? AND dairy_id = ? AND is_deleted = 0
     LIMIT 1`,
    [farmerId, dairyId]
  );

  if (!farmerRows.length) return null;
  const farmer = farmerRows[0];

  const dateColFilter = beforeDate ? 'AND collection_date < ?' : '';
  const datePayFilter = beforeDate ? 'AND payment_date < ?' : '';
  const dateSaleFilter = beforeDate ? 'AND sale_date < ?' : '';

  const colParams = beforeDate ? [dairyId, farmerId, beforeDate] : [dairyId, farmerId];
  const payParams = beforeDate ? [dairyId, farmerId, beforeDate] : [dairyId, farmerId];
  const saleParams = beforeDate ? [dairyId, farmerId, beforeDate] : [dairyId, farmerId];

  const [[milkAgg]] = await executor.execute(
    `SELECT COALESCE(SUM(quantity_litres), 0) AS total_litres,
            COALESCE(SUM(total_amount), 0) AS milk_earnings,
            COUNT(*) AS entry_count
     FROM milk_collections
     WHERE dairy_id = ? AND farmer_id = ? ${dateColFilter}`,
    colParams
  );

  const [[payAgg]] = await executor.execute(
    `SELECT COALESCE(SUM(amount), 0) AS total_paid,
            COALESCE(SUM(other_charges), 0) AS other_charges
     FROM payments
     WHERE dairy_id = ? AND farmer_id = ? ${datePayFilter}`,
    payParams
  );

  const [[saleAgg]] = await executor.execute(
    `SELECT COALESCE(SUM(total_amount - paid_amount), 0) AS product_credit_due,
            COALESCE(SUM(total_amount), 0) AS total_product_amount
     FROM product_sales
     WHERE dairy_id = ? AND farmer_id = ? ${dateSaleFilter}`,
    saleParams
  );

  const openingBalance = round2(farmer.opening_balance);
  const milkEarnings = round2(milkAgg.milk_earnings);
  const otherCharges = round2(payAgg.other_charges);
  const productCreditDue = round2(saleAgg.product_credit_due);
  const totalPaid = round2(payAgg.total_paid);

  const remainingBalance = round2(
    openingBalance + milkEarnings + otherCharges - productCreditDue - totalPaid
  );

  return {
    farmerId: farmer.id,
    farmerCode: farmer.farmer_code,
    farmerName: `${farmer.first_name} ${farmer.last_name}`.trim(),
    mobileNumber: farmer.mobile_number,
    openingBalance,
    totalLitres: round2(milkAgg.total_litres),
    entryCount: Number(milkAgg.entry_count || 0),
    milkEarnings,
    otherCharges,
    productCreditDue,
    totalProductAmount: round2(saleAgg.total_product_amount),
    totalPaid,
    remainingBalance,
  };
}

/**
 * Compute balances for all active farmers in a dairy cleanly in batched SQL queries.
 */
async function getAllFarmerBalances(dairyId, conn = null) {
  const executor = conn || pool;
  const [rows] = await executor.execute(
    `SELECT f.id, f.farmer_code, f.first_name, f.last_name, f.mobile_number, f.village,
            f.shift_availability, f.bank_name, f.bank_account_number, f.ifsc_code,
            f.opening_balance, f.is_active,
            COALESCE(mc.total_litres, 0) AS total_litres,
            COALESCE(mc.milk_earnings, 0) AS milk_earnings,
            COALESCE(mc.entry_count, 0) AS entry_count,
            COALESCE(pm.total_paid, 0) AS total_paid,
            COALESCE(pm.other_charges, 0) AS other_charges,
            COALESCE(ps.product_credit_due, 0) AS product_credit_due
     FROM farmers f
     LEFT JOIN (
       SELECT farmer_id,
              SUM(quantity_litres) AS total_litres,
              SUM(total_amount) AS milk_earnings,
              COUNT(*) AS entry_count
       FROM milk_collections
       WHERE dairy_id = ?
       GROUP BY farmer_id
     ) mc ON mc.farmer_id = f.id
     LEFT JOIN (
       SELECT farmer_id,
              SUM(amount) AS total_paid,
              SUM(other_charges) AS other_charges
       FROM payments
       WHERE dairy_id = ?
       GROUP BY farmer_id
     ) pm ON pm.farmer_id = f.id
     LEFT JOIN (
       SELECT farmer_id,
              SUM(total_amount - paid_amount) AS product_credit_due
       FROM product_sales
       WHERE dairy_id = ? AND farmer_id IS NOT NULL
       GROUP BY farmer_id
     ) ps ON ps.farmer_id = f.id
     WHERE f.dairy_id = ? AND f.is_deleted = 0
     ORDER BY f.farmer_code ASC`,
    [dairyId, dairyId, dairyId, dairyId]
  );

  return rows.map((r) => {
    const openingBalance = round2(r.opening_balance);
    const milkEarnings = round2(r.milk_earnings);
    const otherCharges = round2(r.other_charges);
    const productCreditDue = round2(r.product_credit_due);
    const totalPaid = round2(r.total_paid);
    const remainingBalance = round2(
      openingBalance + milkEarnings + otherCharges - productCreditDue - totalPaid
    );

    return {
      ...r,
      full_name: `${r.first_name} ${r.last_name}`.trim(),
      opening_balance: openingBalance,
      total_litres: round2(r.total_litres),
      milk_earnings: milkEarnings,
      other_charges: otherCharges,
      product_credit_due: productCreditDue,
      total_paid: totalPaid,
      remaining_balance: remainingBalance,
    };
  });
}

module.exports = {
  getFarmerBalance,
  getAllFarmerBalances,
};
