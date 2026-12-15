import test from 'node:test';
import assert from 'node:assert/strict';
import {snapshot} from '../house-profile.js';

test('Power balances at every hour with or without a grid connection', () => {
  for (const isolated of [false,true]) {
    for (let h=0; h<24; h++) {
      const {pv, load, bat, grid, charging} = snapshot(h, isolated);
      assert.equal(pv + grid + (charging ? -bat : bat), load);
      assert.ok([pv, load, bat, grid].every(value => value >= 0));
      if (isolated) {
        assert.equal(grid, 0);
        assert.equal(load, 4);
      }
    }
  }
});

test('Excess daylight generation charges the battery, night-time demand draws from it', () => {
  assert.deepEqual(snapshot(13, false), {pv:45, load:16, bat:29, grid:0, charging:true});
  assert.deepEqual(snapshot(22, false), {pv:0, load:12, bat:8, grid:4, charging:false});
  assert.deepEqual(snapshot(22, true), {pv:0, load:4, bat:4, grid:0, charging:false});
});
