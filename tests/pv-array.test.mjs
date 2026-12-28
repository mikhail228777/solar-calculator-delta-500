import test from 'node:test';
import assert from 'node:assert/strict';
import {projection, renderPanels, scenes} from '../pv-array.js';
import {layout} from '../hero-array.js';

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

test('Hero shows ten equal modules on one slope, clear of ridge and eaves', () => {
  const {size:[w,h],cell,places} = layout;
  assert.equal(places.length,10);
  // Roof face of the model plate, clockwise from the left end of the ridge.
  const face = [[633,27],[1686,176],[1476,448],[411,258]];
  const glass = [[717,91],[1461,202],[1346,345],[597,219]];
  for (const point of glass) {
    face.forEach((start,i) => {
      const end = face[(i+1)%4];
      const length = Math.hypot(end[0]-start[0],end[1]-start[1]);
      assert.ok(cross(start,end,point)/length > 20);
    });
  }
  const left = Math.min(...places.map(p => p[0]))*w/100;
  const right = Math.max(...places.map(p => p[0]+cell[0]))*w/100;
  assert.ok(Math.abs(left-597)<8 && Math.abs(right-1461)<12, left+' '+right);
  assert.ok(Math.min(...places.map(p => p[1]))*h/100 > 80);
});
