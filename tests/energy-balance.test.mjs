import test from 'node:test';
import assert from 'node:assert/strict';
import { applyBalance, balance, solarWeights, SHIFTS } from '../energy-balance.js';
import { calculateSolar } from '../solar.js';

const inputs = { consumption: 800, lat: 47.2, selfUse: .85, maxShare: .7, weights: solarWeights(47.2),
  tariff: 12.5, panels: 10, cost: 250000, tilt: 30, azimuth: 180, loss: .14 };
const monthly = Array(12).fill(550);

test('Missing and unsupported profiles preserve the original estimate', () => {
  const q = { ...calculateSolar(Array(12).fill(4), inputs), cost: inputs.cost };
  for (const shift of [null, 'season', 'unknown']) {
    const updated = applyBalance(q, { ...inputs, shift });
    for (const field of ['used', 'saving', 'grossSaving', 'payback', 'annual']) assert.equal(updated[field], q[field]);
  }
});

test('For one site and bill, day use displaces more grid energy than night use', () => {
  const calc = shift => balance(monthly, { ...inputs, shift });
  assert.ok(calc('day').grid < calc('round').grid);
  assert.ok(calc('round').grid < calc('night').grid);
  assert.ok(calc('weekday').grid > calc('day').grid);
  assert.equal(applyBalance({ monthly: Array(12).fill(0) }, inputs).payback, null);
});

test('Balance closes at zero, typical and extreme loads and respects both limits', () => {
  for (const shift of [...SHIFTS.keys(), null]) {
    for (const consumption of [0, 1, 200, 1e6]) {
      for (const output of [0, 1, 500, 1e6]) {
        const { grid, surplus, used, direct } = balance(Array(12).fill(output), { ...inputs, consumption, shift });
        assert.ok(Math.abs(grid + used - consumption * 12) < 1e-7);
        assert.ok(Math.abs(used + surplus - output * 12) < 1e-7);
        assert.ok(grid >= 0 && surplus >= 0);
        assert.ok(direct.every(x => x >= 0 && x <= Math.min(output * .85, consumption * .7)));
      }
    }
  }
  assert.ok(solarWeights(90).flat().every(Number.isFinite));
});
