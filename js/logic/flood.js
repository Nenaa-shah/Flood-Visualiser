/* THE FLOOD LOGIC: which cells are under water, and how badly each building is affected.
   No drawing here, so it can be tested without a browser. */
import { RISK_SPLIT, SIM_WET } from '../config.js';
import { state } from '../state.js';
import { cellOf, metresToWorld, worldToMetres } from './grid.js';

// Which grid cells have water at this level (in metres)?
//  flow mode: water starts at the map edge and spreads to neighbours that are lower than the level
//  simple mode: every cell lower than the level is wet, even a bowl that water could not reach
export function computeWet(levelM, flow, out) {
  out.fill(0);
  if (!flow) {
    for (let i = 0; i < state.N * state.N; i++) out[i] = state.elev[i] < levelM ? 1 : 0;
    return out;
  }
  const stack = new Int32Array(state.N * state.N);
  let sp = 0;
  const push = (i) => { if (!out[i] && state.elev[i] < levelM) { out[i] = 1; stack[sp++] = i; } };
  for (let k = 0; k < state.N; k++) { push(k); push((state.N - 1) * state.N + k); push(k * state.N); push(k * state.N + state.N - 1); }
  while (sp) {
    const i = stack[--sp], r = (i / state.N) | 0, c = i % state.N;
    if (r > 0) push(i - state.N);
    if (r < state.N - 1) push(i + state.N);
    if (c > 0) push(i - 1);
    if (c < state.N - 1) push(i + 1);
  }
  return out;
}
export const isFlooded = (x, z, ground, level, wet) => wet[cellOf(x, z)] === 1 && level > ground;

// both in real metres, so stretching the map (vertical exaggeration) never changes a rating
export function riskFromDepth(depthM, heightM) {
  if (depthM <= 0) return 0;
  const share = depthM / heightM;
  return share < RISK_SPLIT[0] ? 1 : share < RISK_SPLIT[1] ? 2 : 3;
}

export function riskOf(b, level, wet) {
  const u = b.userData;
  if (!isFlooded(u.x, u.z, u.ground, level, wet)) return 0;
  return riskFromDepth((level - u.ground) / state.WORLD_PER_M, u.heightM);
}

export function evaluate(level, wet) {
  computeWet(worldToMetres(level), state.flowMode, wet);
  return {
    bRisk: state.buildings.map(b => riskOf(b, level, wet)),
    rFlooded: state.roadTiles.map(t => isFlooded(t.x, t.z, t.ground, level, wet)),
  };
}

export function summarise(ev) {
  const counts = [0, 0, 0, 0];
  let critical = 0, people = 0;
  ev.bRisk.forEach((r, i) => { counts[r]++; if (r > 0) { people += state.buildings[i].userData.people; if (state.buildings[i].userData.critical) critical++; } });
  return { counts, flooded: counts[1] + counts[2] + counts[3], critical, people, road: ev.rFlooded.filter(Boolean).length };
}
export const simDepthAt = (x, z) => state.world.sim.d[cellOf(x, z)];

export function simRiskFromDepth(dm, u) {
  if (dm < SIM_WET) return 0;
  return riskFromDepth(dm, u.heightM);
}

export function evaluateSim(depths, track = true) {
  const d = depths || state.world.sim.d;
  const bRisk = state.buildings.map((b, i) => {
    const u = b.userData, dm = d[cellOf(u.x, u.z)];
    if (track && state.simPeak[i] < dm) state.simPeak[i] = dm;
    return simRiskFromDepth(dm, u);
  });
  return { bRisk, rFlooded: state.roadTiles.map(t => d[cellOf(t.x, t.z)] > SIM_WET) };
}

// the lowest water level (in metres) at which each building floods, found by scanning upwards
export function computeThresholds() {
  const tmp = new Uint8Array(state.N * state.N);
  state.buildings.forEach(b => { b.userData.floodsAtM = Infinity; delete b.userData.evac; });
  state.roadTiles.forEach(t => { t.floodsAtM = Infinity; });
  const step = state.currentCfg.scanStepM ?? Math.max(0.05, (state.MAX_ELEV_M - state.MIN_ELEV_M) / 200);
  for (let m = state.MIN_ELEV_M; m <= state.MAX_ELEV_M + step; m += step) {
    computeWet(m, state.flowMode, tmp);
    const level = metresToWorld(m);
    for (const b of state.buildings) {
      const u = b.userData;
      if (u.floodsAtM === Infinity && isFlooded(u.x, u.z, u.ground, level, tmp)) u.floodsAtM = m;
    }
    for (const t of state.roadTiles) if (t.floodsAtM === Infinity && isFlooded(t.x, t.z, t.ground, level, tmp)) t.floodsAtM = m;
  }
  const maxScenario = Math.max(...state.scenarios.map(sc => sc.levelM), -Infinity);
  state.roadTiles.forEach(t => { t.safe = t.floodsAtM > maxScenario; });          // road stays dry in every scenario
}
