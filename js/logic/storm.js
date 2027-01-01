/* How a storm unfolds hour by hour: rain, water level and river flow.
   No drawing here, so it can be tested without a browser. */
import { REAL_G, TL_DRAIN, TL_HOURS, TL_STEP } from '../config.js';
import { clamp } from '../utils.js';
import { state } from '../state.js';

export const tlBase = () => (state.currentCfg && state.currentCfg.refLevelM != null) ? state.currentCfg.refLevelM : state.MIN_ELEV_M;

export function gaussSeries(totalMm) {                         // a made-up storm: rain builds up, peaks around hour 14, fades
  const raw = []; let sum = 0;
  for (let h = 0; h < TL_HOURS; h++) { const v = Math.exp(-0.5 * ((h + 0.5 - 14) / 4.5) ** 2); raw.push(v); sum += v; }
  return raw.map(v => v / sum * totalMm);
}

// water rise (m above the base level) over time: rain fills it up; drains (a fixed number of mm an hour) and natural run-off empty it
export function simulateRise(series, g, drainMm = 0) {
  const n = Math.round(TL_HOURS / TL_STEP), out = new Float32Array(n + 1), sub = 5, dt = TL_STEP / sub;
  let L = 0;
  for (let i = 0; i < n; i++) {
    out[i] = L;
    for (let k = 0; k < sub; k++) {
      const hr = Math.min(TL_HOURS - 1, Math.floor(i * TL_STEP + k * dt));
      L = Math.max(0, L + (g * (series[hr] - drainMm) - TL_DRAIN * L) * dt);
    }
  }
  out[n] = L;
  return out;
}

export function buildTimeline(sc, drainMm = 0) {
  const series = sc.series || gaussSeries(sc.mm || 100), base = tlBase();
  let g = REAL_G;
  if (!sc.series) { const unit = simulateRise(series, 1), pk = Math.max(...unit) || 1; g = Math.max(0, (sc.noDrainM ?? sc.levelM) - base) / pk; }
  const rise = simulateRise(series, g, drainMm);          // the storm is matched to its level without drains, then the drains are added
  const lag = new Float32Array(Math.round(TL_HOURS / TL_STEP) + 1);          // delayed rain: how a river responds
  let rr = 0;
  for (let i = 0; i < lag.length - 1; i++) { lag[i] = rr; rr += (series[Math.min(TL_HOURS - 1, Math.floor(i * TL_STEP))] - rr) * (1 - Math.exp(-TL_STEP / 6)); }
  lag[lag.length - 1] = rr;
  return { sc, series, rise, lag, base, peak: Math.max(...rise), maxRain: Math.max(5, ...series), total: series.reduce((a, v) => a + v, 0) };
}
export const levelAtT = (t) => {
  const f = clamp(t / TL_STEP, 0, state.tl.rise.length - 1), i = Math.floor(f), j = Math.min(i + 1, state.tl.rise.length - 1);
  return clamp(state.tl.base + state.tl.rise[i] + (state.tl.rise[j] - state.tl.rise[i]) * (f - i), state.MIN_ELEV_M, state.MAX_ELEV_M);
};
export const rainAtT = (t) => state.tl.series[Math.min(TL_HOURS - 1, Math.floor(t))];
export const rainSoFar = (t) => { let a = 0; for (let h = 0; h < Math.floor(t); h++) a += state.tl.series[h]; return a + (state.tl.series[Math.min(TL_HOURS - 1, Math.floor(t))] || 0) * (t - Math.floor(t)); };

export function riverQ(tSec) {                                     // river flow follows the rain, with a delay (a few hours of catchment lag)
  const f = clamp(tSec / 3600 / TL_STEP, 0, state.tl.lag.length - 1), i = Math.floor(f), j = Math.min(i + 1, state.tl.lag.length - 1);
  const lag = state.tl.lag[i] + (state.tl.lag[j] - state.tl.lag[i]) * (f - i);
  return state.simQ * (0.1 + 0.9 * clamp(lag / 6, 0, 3));
}
