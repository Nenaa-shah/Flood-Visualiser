import test from 'node:test';
import assert from 'node:assert/strict';
import { state } from '../js/state.js';
import { compareFlood, medianHeight, modelShare, readTable, tideForShare, tideToMetres } from '../js/logic/past-flood.js';
import { makeFrame } from '../js/logic/places.js';
import { VENICE_2019 } from '../js/data/venice-2019.js';
import { VENICE_STREETS } from '../js/data/venice-streets.js';
import { useMap } from './helpers.mjs';

const near = (a, b, d = 1e-6) => assert.ok(Math.abs(a - b) < d, a + ' is not ' + b);
// ground rises from 0 m in the west to 10 m in the east
const slope = () => useMap(Array.from({ length: 11 }, () => Array.from({ length: 11 }, (_, c) => c)), { maxM: 10 });
const line = Array.from({ length: 10 }, (_, i) => [-4.9 + i, 0]);                 // ten points, 1 m of height apart

test('a tide is turned into a land height by taking off the difference between the zeros', () => {
  near(tideToMetres(189, 23), 1.66);
});
test('the model share counts street points under water', () => {
  slope();
  near(modelShare(3, line), 30);
  near(modelShare(0, line), 0);
  near(modelShare(99, line), 100);
});
test('the model share follows flow mode: a sunken street behind a wall stays dry', () => {
  useMap([[9, 9, 9], [9, 0, 9], [9, 9, 9]]);
  near(modelShare(5, [[0, 0]]), 0);
  state.flowMode = false;
  near(modelShare(5, [[0, 0]]), 100);
});
test('the model share does not change with vertical exaggeration', () => {
  slope(); const a = modelShare(3.5, line);
  state.WORLD_PER_M *= 20; near(modelShare(3.5, line), a);
});
test('values between rows of the table are read off a straight line', () => {
  near(readTable([[100, 0], [110, 10]], 105), 5);
  near(tideForShare([[100, 0], [110, 10]], 5), 105);
  near(readTable([[100, 0], [110, 10]], 500), 10);
});
test('a map with the right street heights would match the real table', () => {
  // streets whose heights are spread exactly as the table says, so only the comparison itself is being tested
  const N = 301;                                                                  // 0 to 2 m, in steps under 1 cm
  useMap(Array.from({ length: N }, () => Array.from({ length: N }, (_, c) => c / (N - 1) * 2)), { maxM: 2 });
  const heightOf = (share) => tideToMetres(tideForShare(VENICE_2019.table, share), VENICE_2019.zeroOffsetCm);
  const pts = Array.from({ length: 1000 }, (_, i) => [-5 + heightOf((i + 0.5) / 10) / 2 * 10, 0]);
  for (const r of compareFlood(VENICE_2019, pts).rows.slice(1, 11)) near(r.model, r.real, 2);
});
test('a map that is too high is reported as too high', () => {
  slope();
  const c = compareFlood(VENICE_2019, [[0, 0]]);
  near(medianHeight([[0, 0]]), 5);
  near(c.tooHighM, 5 - c.realMedianM);
  assert.equal(c.peakModel, 0);
});
test('Venice data: the table only rises, and every street point is on the map', () => {
  VENICE_2019.table.forEach((r, i, t) => { if (i) assert.ok(r[0] > t[i - 1][0] && r[1] > t[i - 1][1]); });
  const f = makeFrame(VENICE_2019.lat, VENICE_2019.lon, VENICE_2019.km * 1000);
  assert.ok(VENICE_STREETS.length > 2000);
  for (const [lat, lon] of VENICE_STREETS) { const [x, z] = f.toScene(lat, lon); assert.ok(Math.abs(x) < 5 && Math.abs(z) < 5); }
});
