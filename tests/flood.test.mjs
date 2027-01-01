import test from 'node:test';
import assert from 'node:assert/strict';
import { state } from '../js/state.js';
import { metresToWorld } from '../js/logic/grid.js';
import { computeThresholds, computeWet, evaluate, evaluateSim, riskFromDepth, summarise } from '../js/logic/flood.js';
import { building, useMap, useSampleMap } from './helpers.mjs';

const wetMap = (levelM, flow) => [...computeWet(levelM, flow, new Uint8Array(state.N ** 2))];
// a bowl (2 m) behind a rim (10 m), on land that is 5 m at the edge
const BOWL = [
  [5, 5, 5, 5, 5],
  [5, 10, 10, 10, 5],
  [5, 10, 2, 10, 5],
  [5, 10, 10, 10, 5],
  [5, 5, 5, 5, 5],
];

test('flow mode: a bowl stays dry until the water passes its rim', () => {
  useMap(BOWL);
  assert.equal(wetMap(8, true)[12], 0, 'below the rim');
  assert.equal(wetMap(8, true)[0], 1, 'the edge floods');
  assert.equal(wetMap(11, true)[12], 1, 'above the rim');
});
test('simple mode: everything below the level is wet, the bowl included', () => {
  useMap(BOWL);
  assert.equal(wetMap(3, false)[12], 1);
  assert.equal(wetMap(3, false).reduce((a, b) => a + b), 1);
});
test('flow mode: water does not squeeze through a diagonal gap', () => {
  useMap([[1, 9, 9], [9, 1, 9], [9, 9, 9]]);
  assert.deepEqual(wetMap(5, true), [1, 0, 0, 0, 0, 0, 0, 0, 0]);
});
test('land exactly at the water level is dry', () => {
  useMap([[5, 5], [5, 5]]);
  assert.deepEqual(wetMap(5, true), [0, 0, 0, 0]);
});
test('more water never floods less land', () => {
  useSampleMap();
  let last = 0;
  for (let m = 0; m <= 90; m += 3) { const n = wetMap(m, true).reduce((a, b) => a + b, 0); assert.ok(n >= last); last = n; }
});

test('risk levels change at 30 % and 70 % of the building height', () => {
  assert.deepEqual([-1, 0, 0.1, 2.9, 3, 6.9, 7, 50].map(d => riskFromDepth(d, 10)), [0, 0, 1, 1, 2, 2, 3, 3]);
});
test('ratings are the same at every vertical exaggeration', () => {
  const at = (x) => { useSampleMap(x); return state.scenarios.map(s => evaluate(metresToWorld(s.levelM), new Uint8Array(state.N ** 2)).bRisk); };
  const normal = at(15);
  for (const x of [1, 5, 40]) assert.deepEqual(at(x), normal, x + 'x');
});
test('the sample scenarios give the numbers shown in the app', () => {
  useSampleMap();
  const got = state.scenarios.map(s => summarise(evaluate(metresToWorld(s.levelM), new Uint8Array(state.N ** 2))));
  assert.deepEqual(got.map(s => [s.flooded, s.counts[3], s.critical]), [[4, 3, 1], [7, 7, 2], [9, 8, 2]]);
});
test('a building floods at the rim of its bowl, not at its own ground level', () => {
  useMap(BOWL, { maxM: 20 });
  state.currentCfg = { scanStepM: 0.5 };
  state.buildings = [building(0, 0, 7)];
  state.flowMode = false; computeThresholds();
  assert.equal(state.buildings[0].userData.floodsAtM, 2.5);
  state.flowMode = true; computeThresholds();
  assert.equal(state.buildings[0].userData.floodsAtM, 10.5);
});
test('people and critical buildings are counted only when flooded', () => {
  useMap([[0, 0], [50, 50]]);
  state.buildings = [building(-5, -5, 10, { people: 200, critical: true }), building(5, 5, 10, { people: 9, critical: true })];
  const s = summarise(evaluate(metresToWorld(5), new Uint8Array(4)));
  assert.deepEqual([s.flooded, s.people, s.critical, s.counts[2]], [1, 200, 1, 1]);
});
test('simulation: a film under 10 cm does not count as flooded', () => {
  useMap([[0, 0], [0, 0]]);
  state.buildings = [building(-5, -5, 7), building(5, 5, 7)]; state.simPeak = new Float32Array(2);
  assert.deepEqual(evaluateSim(Float32Array.from([0.05, 0, 0, 5])).bRisk, [0, 3]);
});
