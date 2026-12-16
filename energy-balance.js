// Representative solar hours, not telemetry. Preserve NASA monthly totals and
// the existing self-use/coverage limits. No sale or shifting through storage.
export const SHIFTS = new Map([
  ['weekday', 'По будням, 08–18'],
  ['day', 'Ежедневно, 08–18'],
  ['night', 'Ежедневно, 22–06'],
  ['round', 'Круглосуточно']
]);

const rad = Math.PI / 180;
const middle = [17, 46, 75, 105, 135, 162, 198, 228, 258, 288, 318, 344];
const total = values => values.reduce((a, b) => a + b, 0);

// Use the positive horizontal incidence as a proxy for the intraday shape.
// Orientation and losses are already reflected in each month's production.
export function solarWeights(lat) {
  const phi = lat * rad;
  return middle.map(day => {
    const dec = 23.45 * rad * Math.sin(2 * Math.PI * (284 + day) / 365);
    const weights = Array.from({ length: 24 }, (_, hour) => {
      const angle = (hour + 0.5 - 12) * Math.PI / 12;
      return Math.max(0, Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(angle));
    });
    const sum = total(weights);
    return weights.map(w => sum ? w / sum : 0);
  });
}

export function balance(monthly, { consumption, selfUse, maxShare, shift, weights }) {
  const profile = SHIFTS.has(shift);
  const fraction = shift === 'weekday' ? 5 / 7 : 1;
  const hours = shift === 'round' ? 24 : shift === 'night' ? 8 : 10;
  const load = consumption / hours;
  const direct = monthly.map((production, m) => {
    const limit = Math.min(production * selfUse, consumption * maxShare);
    if (!profile) return limit;
    let overlap = 0;
    for (let hour = 0; hour < 24; hour++) {
      const working = shift === 'round' || (shift === 'night'
        ? hour >= 22 || hour < 6
        : hour >= 8 && hour < 18);
      if (working) overlap += Math.min(production * weights[m][hour] * fraction, load);
    }
    return Math.min(overlap, limit);
  });
  const used = total(direct);
  return { direct, used, grid: consumption * 12 - used, surplus: total(monthly) - used };
}

export function applyBalance(quote, inputs) {
  const flows = balance(quote.monthly, inputs);
  const saving = flows.used * inputs.tariff;
  return { ...quote, ...flows, grossSaving: saving, saving, payback: saving > 0 ? quote.cost / saving : null };
}
