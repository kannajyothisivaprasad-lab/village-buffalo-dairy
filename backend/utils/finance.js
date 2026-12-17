/**
 * Exact decimal arithmetic helpers for Indian Dairy currency & milk calculations.
 * Uses scaled BigInt integer rounding so floating-point precision drift never occurs.
 */

function toScaledInt(value, scale = 2) {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) {
    throw new Error(`Invalid numeric value: ${value}`);
  }
  const factor = 10 ** scale;
  return Math.round(num * factor);
}

function round2(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + (num >= 0 ? 1e-9 : -1e-9)) * 100) / 100;
}

function formatINR(value) {
  return `₹${round2(value).toFixed(2)}`;
}

/**
 * Compute buffalo milk amount using exact formula or optional per-litre step method.
 * Default required formula: Amount = Rate * FAT * Quantity / 10
 */
function calculateMilkAmount({
  rate,
  fat,
  quantity,
  calculationMethod = 'RATE_FAT_QTY_DIV_10',
  bonusPerLitre = 0,
  penaltyPerLitre = 0,
}) {
  const rateCents = BigInt(toScaledInt(rate, 2)); // 10^2
  const fatHundredths = BigInt(toScaledInt(fat, 2)); // 10^2
  const qtyHundredths = BigInt(toScaledInt(quantity, 2)); // 10^2

  let basePaise;
  if (calculationMethod === 'PER_LITRE_STEP') {
    // Rate per litre * Quantity (rateCents * qtyHundredths / 100)
    const raw = rateCents * qtyHundredths;
    basePaise = (raw + 50n) / 100n;
  } else {
    // Rate * FAT * Quantity / 10 => (rateCents * fatHundredths * qtyHundredths) / 100000
    const raw = rateCents * fatHundredths * qtyHundredths;
    basePaise = (raw + 50000n) / 100000n;
  }

  const adjPerLitreCents = BigInt(toScaledInt(bonusPerLitre, 2) - toScaledInt(penaltyPerLitre, 2));
  const adjRaw = adjPerLitreCents * qtyHundredths;
  const adjPaise = adjRaw >= 0n ? (adjRaw + 50n) / 100n : -((-adjRaw + 50n) / 100n);

  const totalPaise = basePaise + adjPaise;
  const safePaise = totalPaise < 0n ? 0n : totalPaise;
  return Number(safePaise) / 100;
}

/**
 * Determine applicable rate and adjustments from an active rate chart + steps.
 */
function resolveRateFromChart(chart, steps = [], fat, snf = null) {
  if (!chart) {
    return {
      rate: 90.0,
      calculationMethod: 'RATE_FAT_QTY_DIV_10',
      bonusPerLitre: 0,
      penaltyPerLitre: 0,
    };
  }

  const fatNum = Number(fat);
  const snfNum = snf !== null && snf !== undefined && snf !== '' ? Number(snf) : null;

  let resolvedRate = Number(chart.base_rate || 90.0);
  let bonusPerLitre = 0;
  let penaltyPerLitre = 0;

  if (Array.isArray(steps) && steps.length > 0) {
    const matchedStep = steps.find((step) => {
      const fatMatch = fatNum >= Number(step.fat_from) && fatNum <= Number(step.fat_to);
      if (!fatMatch) return false;
      if (snfNum !== null && step.snf_from !== null && step.snf_to !== null) {
        return snfNum >= Number(step.snf_from) && snfNum <= Number(step.snf_to);
      }
      return true;
    });

    if (matchedStep) {
      resolvedRate = Number(matchedStep.rate_value);
      bonusPerLitre += Number(matchedStep.bonus_amount || 0);
      penaltyPerLitre += Number(matchedStep.penalty_amount || 0);
    }
  }

  if (Number(chart.high_fat_bonus || 0) > 0 && fatNum >= Number(chart.high_fat_threshold || 8.0)) {
    bonusPerLitre += Number(chart.high_fat_bonus);
  }

  if (Number(chart.low_fat_penalty || 0) > 0 && fatNum < Number(chart.low_fat_threshold || 5.5)) {
    penaltyPerLitre += Number(chart.low_fat_penalty);
  }

  if (snfNum !== null && Number(chart.standard_snf || 0) > 0) {
    const diffSteps = Math.round((snfNum - Number(chart.standard_snf)) * 10); // per 0.1 SNF
    if (diffSteps > 0 && Number(chart.snf_bonus_per_step || 0) > 0) {
      bonusPerLitre += diffSteps * Number(chart.snf_bonus_per_step);
    } else if (diffSteps < 0 && Number(chart.snf_penalty_per_step || 0) > 0) {
      penaltyPerLitre += Math.abs(diffSteps) * Number(chart.snf_penalty_per_step);
    }
  }

  return {
    rate: round2(resolvedRate),
    calculationMethod: chart.calculation_method || 'RATE_FAT_QTY_DIV_10',
    bonusPerLitre: round2(bonusPerLitre),
    penaltyPerLitre: round2(penaltyPerLitre),
  };
}

module.exports = {
  round2,
  formatINR,
  calculateMilkAmount,
  resolveRateFromChart,
};
