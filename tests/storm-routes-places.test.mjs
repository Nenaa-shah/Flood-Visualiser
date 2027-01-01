import test from 'node:test';
import assert from 'node:assert/strict';
import { state } from '../js/state.js';
import { TL_DRAIN } from '../js/config.js';
import { buildTimeline, gaussSeries, simulateRise } from '../js/logic/storm.js';
import { dryRoute, staticEvac } from '../js/logic/routes.js';
import { heightMetres, parseCoordinates } from '../js/logic/places.js';
import { building, useMap } from './helpers.mjs';

test('a made-up storm adds up to its total and peaks around hour 14', () => {
  const s = gaussSeries(150);
  assert.ok(Math.abs(s.reduce((a, v) => a + v, 0) - 150) < 1e-6);
  assert.ok([13, 14].includes(s.indexOf(Math.max(...s))));
});
test('a scenario storm peaks at exactly the scenario level', () => {
  useMap([[0, 0], [0, 0]]);
  const t = buildTimeline({ mm: 150, levelM: 50 });
  assert.ok(Math.abs(t.base + t.peak - 50) < 1e-3);
});
test('after the rain stops, water drains by the set share per hour', () => {
  const rain = Array(48).fill(0); rain[0] = 10;
  const L = simulateRise(rain, 0.05);
  assert.ok(Math.abs(L[4 * 11] / L[4 * 10] - Math.exp(-TL_DRAIN)) < 1e-3);
});

// a straight road from the building to the map edge
function road(n = 10) {
  useMap([[0, 0], [0, 0]]);
  state.roadTiles = Array.from({ length: n }, (_, i) => ({ i, x: i * 0.5, z: 0, exit: i === n - 1, safe: false, floodsAtM: 10 + i, adj: [i - 1, i + 1].filter(k => k >= 0 && k < n) }));
  state.lastRFlooded = Array(n).fill(false);
  state.buildings = [building(0, 0.1, 7)];
}
test('evacuation: a dry road leads to the map edge', () => {
  road();
  const r = dryRoute(staticEvac(state.buildings[0]));
  assert.equal(r.path.length, 10);
  assert.equal(r.toEdge, true);
  assert.ok(Math.abs(r.lenM - 450) < 1e-6);                 // 4.5 scene units on a 1 km map
});
test('evacuation: one flooded tile cuts off the only road', () => {
  road();
  state.lastRFlooded[4] = true;
  assert.equal(dryRoute(staticEvac(state.buildings[0])), null);
});
test('evacuation: the last way out is cut when the lowest tile on it floods', () => {
  road();
  state.roadTiles[6].floodsAtM = 3;
  assert.equal(staticEvac(state.buildings[0]).B, 3);
});

test('coordinates are read, and impossible ones refused', () => {
  const c = parseCoordinates('13.0827, 80.2707');
  assert.deepEqual([c.lat, c.lon], [13.0827, 80.2707]);
  for (const bad of ['95, 10', '10, 200', 'Mumbai', '']) assert.equal(parseCoordinates(bad), null, bad);
});
test('building height: mapped height, then storeys, then a typical height', () => {
  assert.equal(heightMetres({ height: '12.5' }, 'house'), 12.5);
  assert.equal(heightMetres({ 'building:levels': '4' }, 'house') > 10, true);
  assert.equal(heightMetres({}, 'house'), 7);
});
