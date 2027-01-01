import test from 'node:test';
import assert from 'node:assert/strict';
import { FloodSim, autoSource } from '../js/logic/simulation.js';
import { SIM_INFIL } from '../js/config.js';

const N = 11, DX = 50, mid = 5 * N + 5;
const volume = (s) => s.d.reduce((a, v) => a + v, 0) * DX * DX;
const bowl = () => { const b = new Float32Array(N * N).fill(20); for (let r = 1; r < N - 1; r++) for (let c = 1; c < N - 1; c++) b[r * N + c] = 0; return b; };
const run = (s, seconds, rain = 0, src = -1, q = 0) => { const end = s.t + seconds; while (s.t < end - 1e-6) s.step(Math.min(s.suggestDt(), end - s.t), rain, src, q); };

test('water spreads out flat in a closed bowl', () => {
  const s = new FloodSim(bowl(), N, DX);
  s.d[mid] = 81;                                         // a 81 m column over 81 cells of floor
  run(s, 6 * 3600);
  const floor = []; for (let r = 1; r < N - 1; r++) for (let c = 1; c < N - 1; c++) floor.push(s.d[r * N + c]);
  assert.ok(Math.max(...floor) - Math.min(...floor) < 0.02, 'level surface');
});
test('no water appears or vanishes, apart from what soaks into the ground', () => {
  const s = new FloodSim(bowl(), N, DX);
  s.d[mid] = 81;
  const before = volume(s);
  run(s, 3600);
  const lost = before - volume(s), mostSoak = SIM_INFIL * 3600 * N * N * DX * DX;
  assert.ok(lost >= -before * 1e-4 && lost <= mostSoak * 1.01, 'lost ' + lost);
});
test('rain deepens the water by rainfall minus soaking in', () => {
  const s = new FloodSim(new Float32Array(N * N), N, DX), rain = 50 / 1000 / 3600;
  s.step(60, rain, -1, 0);
  assert.ok(Math.abs(s.d[mid] - 60 * (rain - SIM_INFIL)) < 1e-7, 'got ' + s.d[mid]);
});
test('the river adds its flow times the elapsed time', () => {
  const s = new FloodSim(bowl(), N, DX);
  run(s, 1800, 0, mid, 100);
  assert.ok(Math.abs(volume(s) - 180000) / 180000 < 0.02, 'got ' + volume(s));
});
test('water runs downhill and depth is never negative', () => {
  const b = Float32Array.from({ length: N * N }, (_, i) => 30 - 2 * (i % N)), s = new FloodSim(b, N, DX);
  s.d[5 * N + 2] = 3;
  run(s, 600);
  const centre = s.d.reduce((a, v, i) => a + v * (i % N), 0) / Math.max(1e-9, s.d.reduce((a, v) => a + v, 0));
  assert.ok(centre > 4, 'moved to column ' + centre);
  assert.ok(s.d.every(v => v >= 0 && Number.isFinite(v)));
});
test('the sea stays at level zero', () => {
  const b = new Float32Array(N * N).fill(5); for (let r = 0; r < N; r++) b[r * N] = -4;
  const s = new FloodSim(b, N, DX);
  run(s, 1800, 100 / 1000 / 3600);
  assert.equal(s.d[0], 4);
});
test('the river enters at a valley on the map edge', () => {
  const b = Float32Array.from({ length: N * N }, (_, i) => 40 - ((i / N) | 0) + 5 * Math.abs(i % N - 5));   // a valley sloping south
  const i = autoSource(new FloodSim(b, N, DX));
  assert.deepEqual([(i / N) | 0, i % N], [2, 5]);
});
