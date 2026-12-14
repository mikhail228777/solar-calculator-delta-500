import assert from 'node:assert/strict';
import test from 'node:test';
import { quote, reserveEstimate } from '../scenarios.js';
import { panelSpec } from '../solar.js';

test('Reserve accounts for inverter losses and depth of discharge once each', () => {
  const lighting = reserveEstimate(5, 350, 8);
  assert.equal(lighting.required, 3.5);
  assert.equal(lighting.hours.toFixed(1), '11.6');
  assert.equal(lighting.enough, true);
  const pump = reserveEstimate(5, 1000, 8);
  assert.equal(pump.enough, false);
  assert.equal(pump.required, 9.9);
  assert.equal(reserveEstimate(15, 1000, 8).required, pump.required);
  assert.equal(reserveEstimate(5, 1000, 4).enough, true);
  assert.equal(reserveEstimate(5, 0, 4), null);
});

test('Comparison scales cost and energy with module power and caps savings at eligible consumption', () => {
  const site = Object.freeze({ lat: 47.2, tilt: 30, azimuth: 180, panel: panelSpec(450, 1762, 1134),
    tariff: 7, selfUse: 0.9, consumption: 100, maxShare: 0.7 });
  const a = quote(Array(12).fill(4), site, 90000, 10);
  const b = quote(Array(12).fill(4), site, 90000, 20);
  assert.equal(a.cost, 405000);
  assert.equal(b.cost, 810000);
  assert.equal(b.annual, 2 * a.annual);
  assert.equal(a.saving, 12 * 70 * 7);
  assert.equal(a.saving, b.saving);
  assert.equal(b.payback, 2 * a.payback);
});
