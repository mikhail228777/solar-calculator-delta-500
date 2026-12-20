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

import { durationLabel, remainingReserve, billOptions, smallerOption } from '../scenarios.js';

test('Reserve display does not turn 69.4 hours into three full days', () => {
  assert.equal(durationLabel(reserveEstimate(30, 350, 8).hours), '2 сут. 21 ч');
  assert.equal(durationLabel(reserveEstimate(15, 350, 8).hours), '1 сут. 10 ч');
  assert.equal(durationLabel(24), '1 сут.');
  assert.equal(durationLabel(23.999), '23 ч 59 мин');
  assert.equal(durationLabel(0), '—');
  assert.equal(durationLabel(.25), '15 мин');
  assert.equal(remainingReserve(4, 3), .25);
  assert.equal(remainingReserve(4, 5), 0);
  assert.equal(remainingReserve(0, 0), null);
});

test('A small bill suggests the cheaper station without changing the user selection', () => {
  const inputs = {tariff:7,price:90000,consumption:100,maxShare:.7,selfUse:.6};
  const items = billOptions([3,5,10], Array(12).fill(100), inputs);
  assert.equal(items[2].saving,5880);
  assert.equal(smallerOption(items,items[2]).kw,3);
  assert.equal(smallerOption(items,items[0]),null);
  const large = billOptions([3,5,10],Array(12).fill(100),{...inputs,consumption:3000});
  assert.equal(smallerOption(large,large[2]),null);
});

test('Business example is capped month by month like the solar model', () => {
  const climate = Array.from({length:12},(_,i)=>1+i/2);
  const site = {lat:47, tilt:45, azimuth:180, tariff:12.5, selfUse:.85, maxShare:.7,
    consumption:4000, panel:panelSpec(500,1961,1134)};
  const unit = quote(climate,site,50000,2).monthly;
  const [offer] = billOptions([50],unit,{...site,price:50000});
  assert.ok(Math.abs(offer.saving - quote(climate,site,50000,100).saving) < .001);
  assert.ok(offer.monthly.every(n => n<=35000));
  assert.equal(offer.cost,2500000);
});
