/* Storm drains: they carry away a limited amount of rain an hour, and less when they are blocked.
   No drawing here, so it can be tested without a browser. */
import { DRAIN_REACH_M, TL_HOURS } from '../config.js';
import { clamp } from '../utils.js';
import { state } from '../state.js';
import { cellXZ } from './grid.js';
import { buildTimeline } from './storm.js';

// how much rain the drains can take right now, in mm an hour
export const drainRate = (d = state.drains) => d.on ? d.capacity * (1 - clamp(d.blocked, 0, 100) / 100) : 0;

// what the drains cannot take, and for how many hours they are full
export function overflow(series, rate) {
  let mm = 0, hours = 0;
  for (let h = 0; h < TL_HOURS; h++) if (series[h] > rate) { mm += series[h] - rate; hours++; }
  return { mm, hours };
}

// the highest water level of a scenario's storm with these drains
export function peakLevel(sc, rate) {
  const plain = sc.noDrainM ?? sc.levelM;
  if (rate <= 0) return plain;
  const tl = buildTimeline(sc, rate);
  return Math.min(plain, tl.base + tl.peak);
}

// Scenario levels are the flood without drains. This lowers them to what is left once the drains have done their work,
// so the buttons, tables, shelters and reports all agree.
export function applyDrainage() {
  const rate = drainRate();
  for (const sc of state.scenarios) {
    sc.noDrainM ??= sc.levelM; sc.plainLabel ??= sc.label;
    sc.levelM = peakLevel(sc, rate);
    const above = state.currentCfg.refLevelM;
    sc.label = !state.drains.on ? sc.plainLabel
      : Math.round(sc.mm) + ' mm, ' + (above != null ? '+' + (sc.levelM - above).toFixed(1) : sc.levelM.toFixed(1)) + ' m with drains';
  }
}

// cells with drains: within reach of a building or a road. Open country has none
export function drainedCells() {
  const reach = DRAIN_REACH_M / state.AREA_WIDTH_M * 10, out = new Uint8Array(state.N * state.N), step = 10 / (state.N - 1), R = Math.ceil(reach / step);
  const mark = (x, z) => {
    const c0 = Math.round((x + 5) / step), r0 = Math.round((z + 5) / step);
    for (let r = Math.max(0, r0 - R); r <= Math.min(state.N - 1, r0 + R); r++) for (let c = Math.max(0, c0 - R); c <= Math.min(state.N - 1, c0 + R); c++) {
      const [cx, cz] = cellXZ(r * state.N + c);
      if (Math.hypot(cx - x, cz - z) <= Math.max(reach, step * 0.71)) out[r * state.N + c] = 1;
    }
  };
  state.buildings.forEach(b => mark(b.userData.x, b.userData.z));
  state.roadTiles.forEach(t => mark(t.x, t.z));
  return out;
}
