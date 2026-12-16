import assert from 'node:assert/strict';
import test from 'node:test';
import { project, readForecast, horizons } from '../forecast.js';
import { applyBalance, solarWeights, SHIFTS } from '../energy-balance.js';

const q = { monthly: Array(12).fill(100), cost: 10000, annual: 1200 };
const inputs = { selfUse: .6, maxShare: .7, consumption: 200, tariff: 10, weights: solarWeights(47.2) };
const fixed = { wear: 0, growth: 0, service: 200, reserve: 5000 };

test('All four horizons subtract the station and backup once and annual service each year', () => {
  const rows = project(q, inputs, fixed);
  for (const y of horizons) {
    const row = rows[y - 1];
    assert.equal(row.year, y);
    assert.equal(row.gross, 7200 * y);
    assert.equal(row.net, 7000 * y - 10000);
    assert.equal(row.backup, row.net - 5000);
  }
  assert.equal(project(q, inputs, { ...fixed, reserve: null })[0].backup, null);
});

test('Year one matches each shift and degradation is applied before the monthly cap', () => {
  for (const shift of [...SHIFTS.keys(), '']) {
    const site = { ...inputs, shift };
    const plan = project(q, site, { ...fixed, wear: 50, growth: 10 });
    assert.equal(plan[0].saving, applyBalance(q, site).saving);
    assert.equal(plan[1].tariff, 11);
  }
  const plan = project(q, { ...inputs, consumption: 40 }, { ...fixed, wear: 50 });
  assert.equal(plan[0].saving, plan[1].saving);
  assert.equal(plan[2].saving, 1800);
});

test('Inputs distinguish missing prices from zero and reject invalid ranges', () => {
  const read = text => readForecast(new URLSearchParams(text));
  assert.deepEqual(read('wear=0&reserve=0&growth=-2.5&service=20'), { wear: 0, growth: -2.5, service: 20, reserve: 0 });
  assert.deepEqual(read('reserve=&growth=Infinity&wear=101&service=-20'), read(''));
  assert.equal(project(q, inputs, { ...fixed, growth: -100 })[1].saving, 0);
});
