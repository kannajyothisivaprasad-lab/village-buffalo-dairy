const assert = require('assert');
const { calculateMilkAmount, resolveRateFromChart, round2 } = require('../utils/finance');

function run() {
  // 1. Prompt mandatory example: Rate = 90, FAT = 7.5, Quantity = 13 => 877.50
  const amt1 = calculateMilkAmount({ rate: 90, fat: 7.5, quantity: 13 });
  assert.strictEqual(amt1, 877.5, `Expected 877.5, got ${amt1}`);

  // 2. Rounding precision test (e.g. 91.25 * 7.35 * 11.45 / 10 = 767.9371875 -> 767.94)
  const amt2 = calculateMilkAmount({ rate: 91.25, fat: 7.35, quantity: 11.45 });
  assert.strictEqual(amt2, 767.94, `Expected 767.94, got ${amt2}`);

  // 3. Per-litre step mode with bonus and penalty
  const amt3 = calculateMilkAmount({
    rate: 65,
    fat: 7.0,
    quantity: 10,
    calculationMethod: 'PER_LITRE_STEP',
    bonusPerLitre: 2.5,
    penaltyPerLitre: 0.5,
  });
  assert.strictEqual(amt3, 670, `Expected 670, got ${amt3}`);

  // 4. Rate chart step resolution
  const chart = {
    base_rate: 90,
    calculation_method: 'RATE_FAT_QTY_DIV_10',
    high_fat_bonus: 1.0,
    high_fat_threshold: 8.0,
    low_fat_penalty: 0.5,
    low_fat_threshold: 5.5,
    standard_snf: 9.0,
    snf_bonus_per_step: 0,
    snf_penalty_per_step: 0,
  };
  const steps = [
    { fat_from: 5.0, fat_to: 6.99, snf_from: null, snf_to: null, rate_value: 88, bonus_amount: 0, penalty_amount: 0 },
    { fat_from: 7.0, fat_to: 8.99, snf_from: null, snf_to: null, rate_value: 92, bonus_amount: 0, penalty_amount: 0 },
  ];
  const resolved = resolveRateFromChart(chart, steps, 8.2, 9.0);
  assert.strictEqual(resolved.rate, 92);
  assert.strictEqual(resolved.bonusPerLitre, 1.0);
  assert.strictEqual(round2(0.1 + 0.2), 0.3);

  console.log('All finance & buffalo milk calculation unit tests PASSED!');
}

run();
