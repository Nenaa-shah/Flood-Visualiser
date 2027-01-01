import test from 'node:test';
import assert from 'node:assert/strict';
import { state } from '../js/state.js';
import { SAMPLE_SCENARIOS } from '../js/config.js';
import { applyDrainage, drainRate, drainedCells, overflow, peakLevel } from '../js/logic/drainage.js';
import { buildTimeline, gaussSeries, simulateRise } from '../js/logic/storm.js';
import { FloodSim } from '../js/logic/simulation.js';
import { building, useMap, useSampleMap } from './helpers.mjs';

const near = (a, b, d = 1e-6) => assert.ok(Math.abs(a - b) < d, a + ' is not ' + b);
const sample = (drains) => { useSampleMap(); state.scenarios = SAMPLE_SCENARIOS.map(s => ({ ...s })); state.drains = { on: true, capacity: 18, blocked: 0, ...drains }; };

test('blocked drains carry less, and switched-off drains carry nothing', () => {
  near(drainRate({ on: true, capacity: 20, blocked: 25 }), 15);
  near(drainRate({ on: true, capacity: 20, blocked: 100 }), 0);
  near(drainRate({ on: false, capacity: 20, blocked: 0 }), 0);
});
test('rain up to the capacity goes down the drain, the rest does not', () => {
  const s = Array(48).fill(0); s[3] = 10; s[4] = 25; s[5] = 18;
  assert.deepEqual(overflow(s, 18), { mm: 7, hours: 1 });
  assert.deepEqual(overflow(s, 0), { mm: 53, hours: 3 });
});
test('steady rain below the capacity causes no rise, rain above it does', () => {
  near(Math.max(...simulateRise(Array(48).fill(10), 0.05, 10)), 0);
  assert.ok(Math.max(...simulateRise(Array(48).fill(11), 0.05, 10)) > 0.1);
});
test('drains never make the water level negative', () => {
  assert.ok(simulateRise(gaussSeries(150), 0.3, 50).every(v => v >= 0));
});
test('without drains every scenario keeps its level and label', () => {
  sample({ on: false }); applyDrainage();
  assert.deepEqual(state.scenarios.map(s => [s.levelM, s.label]), SAMPLE_SCENARIOS.map(s => [s.levelM, s.label]));
});
test('fully blocked drains are the same as no drains', () => {
  sample({ blocked: 100 }); applyDrainage();
  assert.deepEqual(state.scenarios.map(s => s.levelM), [25, 50, 75]);
});
test('bigger drains never raise the water, and more blockage never lowers it', () => {
  sample();
  for (const sc of state.scenarios) {
    let last = Infinity;
    for (let r = 0; r <= 40; r += 2) { const m = peakLevel(sc, r); assert.ok(m <= last + 1e-9); last = m; }
  }
});
test('changing the drains back and forth does not wear the scenario down', () => {
  sample(); applyDrainage(); applyDrainage();
  const once = state.scenarios.map(s => s.levelM);
  state.drains.blocked = 60; applyDrainage(); state.drains.blocked = 0; applyDrainage();
  assert.deepEqual(state.scenarios.map(s => s.levelM), once);
  state.drains.on = false; applyDrainage();
  assert.deepEqual(state.scenarios.map(s => s.levelM), [25, 50, 75]);
});
test('sample map: clean drains cope with heavy rain but not with the extreme storm', () => {
  sample(); applyDrainage();
  const [light, heavy, extreme] = state.scenarios.map(s => s.levelM);
  near(light, 0); near(heavy, 0);
  assert.ok(extreme > 5 && extreme < 75, 'extreme ' + extreme);
});
test('the timeline peaks at the level shown for the scenario', () => {
  sample({ blocked: 50 }); applyDrainage();
  for (const sc of state.scenarios) { const t = buildTimeline(sc, drainRate()); near(t.base + t.peak, sc.levelM, 1e-3); }
});

test('simulation: drains take exactly their capacity from deep water, and report it', () => {
  const s = new FloodSim(new Float32Array(25), 5, 50);
  s.b.fill(20); for (const i of [6, 7, 8, 11, 12, 13, 16, 17, 18]) { s.b[i] = 0; s.d[i] = 1; }
  const a = new FloodSim(s.b, 5, 50); a.d.set(s.d);
  s.step(10, 0, -1, 0, 0.001); a.step(10, 0, -1, 0);
  const lost = a.d.reduce((x, v) => x + v, 0) - s.d.reduce((x, v) => x + v, 0);
  near(lost, 9 * 0.01, 1e-5); near(s.drained, 9 * 0.01 * 2500, 0.05);
});
test('simulation: no drains outside built-up cells, and never more than there is', () => {
  const s = new FloodSim(new Float32Array(25), 5, 50);
  s.drains = new Uint8Array(25); s.drains[12] = 1; s.d.fill(0.001);
  s.step(1, 0, -1, 0, 1);
  near(s.d[12], 0); assert.ok(s.d[6] > 0.0005);
});
test('drains exist near buildings and roads only', () => {
  useMap(Array.from({ length: 41 }, () => Array(41).fill(0)), { widthM: 5000 });
  state.buildings = [building(0, 0, 7)];
  const d = drainedCells();
  assert.equal(d[20 * 41 + 20], 1); assert.equal(d[20 * 41 + 22], 1); assert.equal(d[20 * 41 + 23], 0); assert.equal(d[0], 0);
});
