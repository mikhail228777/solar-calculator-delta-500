import test from 'node:test';
import assert from 'node:assert/strict';
import {projection, renderPanels, scenes} from '../pv-array.js';

const cross = ([x,y],[a,b],[u,v]) => (a-x)*(v-y)-(b-y)*(u-x);

test('Projected rows and columns are straight and meet the specified corners', () => {
  for (const [name,{corners,cols,rows}] of Object.entries(scenes)) {
    const at = projection(corners);
    const points = [at(0,0),at(1,0),at(1,1),at(0,1)];
    points.forEach(([x,y],i) => {
      const [a,b] = corners[i];
      assert.ok(Math.hypot(x-a,y-b)<1e-6,name);
    });
    for (let i=0; i<=cols; i++) {
      for (let j=0; j<=rows; j++) {
        const u = i/cols, v = j/rows;
        assert.ok(Math.abs(cross(at(u,0),at(u,1),at(u,v)))<1e-6,name);
        assert.ok(Math.abs(cross(at(0,v),at(1,v),at(u,v)))<1e-6,name);
      }
    }
    const svg = renderPanels(name);
    assert.doesNotMatch(svg,/NaN|Infinity|undefined/);
    assert.equal(svg.match(/class="pv-module"/g).length,cols*rows);
  }
});

test('Both photos keep the full 5 × 2 installation inside the hip roof', () => {
  const roofs = {
    wide:[[649,409],[1069,219],[1456,170],[1698,313]],
    tall:[[54,815],[436,654],[638,664],[1039,850]]
  };
  for (const [name,roof] of Object.entries(roofs)) {
    const {cols,rows,corners,depth} = scenes[name];
    assert.deepEqual([cols,rows],[5,2]);
    for (const [x,y] of corners) {
      roof.forEach((start,i) => {
        const end = roof[(i+1)%roof.length];
        const length = Math.hypot(end[0]-start[0],end[1]-start[1]);
        assert.ok(cross(start,end,[x,y])/length>depth*2,name);
      });
    }
  }
});

test('Hero uses the same ten modules on one face, clear of the hip and eaves', () => {
  const {corners,cols,rows,depth} = scenes.cover;
  assert.deepEqual([cols,rows], [5,2]);
  const face = [[454,353],[934,209],[1270,193],[1641,312]];
  for (const point of corners) {
    face.forEach((start,i) => {
      const end = face[(i+1)%face.length];
      const length = Math.hypot(end[0]-start[0],end[1]-start[1]);
      assert.ok(cross(start,end,point)/length > depth*2);
    });
  }
});
