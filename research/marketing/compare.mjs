// Run from the repository root with Node 22+. Output is CSV on stdout.
// Fixed snapshot for the study, independent of subsequent changes to prices.js.
import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { PANEL } from '../../solar.js';
import { quote, reserveEstimate } from '../../scenarios.js';
import { solarWeights, applyBalance } from '../../energy-balance.js';

const climate = JSON.parse(readFileSync(new URL('../../data/nasa-power-climatology.json', import.meta.url)));
const lat = 47.2357;
const radiation = climate.cells['47.5,39.5'];
assert.equal(radiation.length, 12);
assert.equal(PANEL.kilowatts, 0.5);
assert.ok(Math.abs(reserveEstimate(5, 500, 8).hours - 8.1) < 1e-6);
const assumptions = { lat, tilt: 30, azimuth: 180, panel: PANEL, maxShare: 0.7,
  weights: solarWeights(lat), loss: 0.14 };

console.log('segment,kWh_month,shift,RUB_kWh,self_use_cap,kWp,RUB_investment,kWh_year,kWh_used,kWh_grid,kWh_surplus,RUB_saved_year,bill_cut_pct,simple_years');
function scenario(segment, consumption, shift, tariff, selfUse, price, powers) {
  const options = { ...assumptions, consumption, shift, tariff, selfUse };
  for (const power of powers) {
    const array = quote(radiation, options, price, power / PANEL.kilowatts);
    const { cost, annual, used, grid, surplus, saving, payback } = applyBalance(array, options);
    assert.ok(Math.abs(annual - used - surplus) < 1e-6);
    assert.ok(Math.abs(consumption * 12 - grid - used) < 1e-6);
    assert.ok(used >= 0 && used <= consumption * 12 * assumptions.maxShare + 1e-6);
    console.log([segment, consumption, shift || 'base', tariff, selfUse, power, cost,
      ...[annual, used, grid, surplus, saving].map(Math.round),
      (100 * used / (consumption * 12)).toFixed(1), payback?.toFixed(2) ?? ''].join(','));
  }
}
for (const demand of [300, 800]) {
  scenario('home', demand, '', 7, 0.60, 90000, [3, 5, 10]);
}
for (const shift of ['', 'day', 'weekday', 'round', 'night']) {
  scenario('business', 8000, shift, 12.5, 0.85, 50000, [30, 50, 100]);
}
for (const rate of [8, 10, 15]) {
  scenario('business', 8000, 'day', rate, 0.85, 50000, [50]);
}
scenario('home', 800, '', 7, 0.30, 90000, [5]);
