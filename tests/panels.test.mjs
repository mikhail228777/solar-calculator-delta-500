import assert from 'node:assert/strict';
import test from 'node:test';
import { layoutPanels, manualShape } from '../geometry.js';
import { PANEL, calculateSolar, panelSpec } from '../solar.js';

const location = { lat: 47.2357, lng: 39.7015 };
const spec = panelSpec(450, 1762, 1134);
const roof = manualShape('rect', location, 12, 7);
const site = { lat: location.lat, tilt: 30, azimuth: 180 };

test('Existing estimates retain their dimensions when no module is supplied', () => {
  const params = { ...site, roof: 'pitched' };
  const initial = layoutPanels(roof, params);
  assert.deepEqual(initial, layoutPanels(roof, { ...params, panel: PANEL }));
  assert.equal(initial.count, 30);
  assert.equal(layoutPanels(roof, { ...params, panel: spec }).count, 36);
});

test('Panel dimensions control layout for all roof types, independent of wattage', () => {
  for (const [kind, type] of [['rect', 'pitched'], ['tri', 'pitched'], ['trap', 'pitched'], ['rect', 'flat']]) {
    const shape = manualShape(kind, location, 12, 7);
    const layout = panel => layoutPanels(shape, { ...site, roof: type, panel });
    const compact = layout(spec);
    assert.deepEqual(compact, layout(panelSpec(430, 1134, 1762)));
    assert.ok(compact.count > layout(panelSpec(600, 2400, 1300)).count);
    assert.equal(compact.panels.length, compact.count);
    assert.throws(() => layout({ long: 0, short: 1 }), RangeError);
  }
});

test('Equal installed power produces equal annual output with different module counts', () => {
  const calculate = (panels, panel) => calculateSolar(Array(12).fill(4), {
    ...site, panels, panel, cost: 405000, tariff: 7, consumption: 500, maxShare: 0.7
  });
  const a = calculate(9, PANEL);
  const b = calculate(10, spec);
  assert.equal(a.power, 4.5);
  assert.equal(a.annual, b.annual);
  assert.equal(a.saving, b.saving);
  assert.equal(a.payback, b.payback);
  assert.notEqual(a.panelArea, b.panelArea);
});

test('Limiting preview polygons keeps capacity, orientation and row order intact', () => {
  for (const [kind, type] of [['rect', 'pitched'], ['tri', 'pitched'], ['trap', 'pitched'], ['rect', 'flat']]) {
    const shape = manualShape(kind, location, 48, 21);
    const options = { ...site, roof: type };
    const full = layoutPanels(shape, options);
    const limited = layoutPanels(shape, { ...options, drawLimit: 5 });
    assert.ok(full.count > 5);
    assert.deepEqual(limited, { ...full, panels: full.panels.slice(0, 5) });
    const large = layoutPanels(manualShape(kind, location, 500, 500), { ...options, drawLimit: 3000 });
    assert.equal(large.panels.length, 3000);
    assert.ok(large.count > 3000);
  }
});
