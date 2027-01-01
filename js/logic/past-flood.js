/* Compares the model with a flood that really happened.
   No drawing here, so it can be tested without a browser. */
import { state } from '../state.js';
import { getHeight, metresToWorld, worldToMetres } from './grid.js';
import { computeWet, isFlooded } from './flood.js';

// Venice measures tides from its own zero mark, which is lower than the zero used for land heights
export const tideToMetres = (tideCm, zeroOffsetCm) => (tideCm - zeroOffsetCm) / 100;

// share of the street points (scene x, z) that the model puts under water at this level, in percent
export function modelShare(levelM, points) {
  const wet = computeWet(levelM, state.flowMode, new Uint8Array(state.N * state.N)), level = metresToWorld(levelM);
  let n = 0;
  for (const [x, z] of points) if (isFlooded(x, z, getHeight(x, z), level, wet)) n++;
  return points.length ? n / points.length * 100 : 0;
}

export function medianHeight(points) {
  const h = points.map(([x, z]) => worldToMetres(getHeight(x, z))).sort((a, b) => a - b);
  return h[h.length >> 1];
}

// reads a value off a table of [tide in cm, percent], drawing a straight line between rows
export function readTable(table, x) {
  if (x <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    const [x1, y1] = table[i], [x0, y0] = table[i - 1];
    if (x <= x1) return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
  }
  return table[table.length - 1][1];
}
// the other way round: at which tide is this percentage flooded?
export const tideForShare = (table, share) => readTable(table.map(([x, y]) => [y, x]), share);

export function compareFlood(flood, points) {
  const at = (cm, extraM = 0) => modelShare(tideToMetres(cm, flood.zeroOffsetCm) + extraM, points);
  const rows = flood.table.map(([cm, real]) => ({ cm, real, model: at(cm) }));
  const realMedianM = tideToMetres(tideForShare(flood.table, 50), flood.zeroOffsetCm), modelMedianM = medianHeight(points);
  const tooHighM = modelMedianM - realMedianM;
  return {
    rows, realMedianM, modelMedianM, tooHighM,
    peakM: tideToMetres(flood.peakCm, flood.zeroOffsetCm), peakModel: at(flood.peakCm),
    shifted110: at(110, tooHighM),                    // would lowering the whole map by one amount fix it?
  };
}
