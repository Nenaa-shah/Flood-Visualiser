// Builds small maps for the tests, with the same shape of data the app uses.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { state } from '../js/state.js';
import { BUILDING_SPOTS, BUILDING_TYPES, SAMPLE_SCENARIOS } from '../js/config.js';
import { getHeight } from '../js/logic/grid.js';

export function useMap(rows, { widthM = 1000, minM = 0, maxM = 100, exaggeration = 1 } = {}) {
  Object.assign(state, {
    N: rows.length, data: rows, elev: Float32Array.from(rows.flat()), AREA_WIDTH_M: widthM, MIN_ELEV_M: minM, MAX_ELEV_M: maxM,
    WORLD_PER_M: 10 / widthM * exaggeration, flowMode: true, simMode: false, buildings: [], roadTiles: [], scenarios: [], lastRFlooded: [], currentCfg: {},
  });
}
export function building(x, z, heightM, extra = {}) {
  return { userData: { x, z, ground: getHeight(x, z), heightM, people: 4, critical: false, floodsAtM: Infinity, ...extra } };
}
// reads the 8-bit sample heightmap without a browser
function readPng(file) {
  const b = fs.readFileSync(file), parts = [];
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20), type = b[25], ch = { 0: 1, 2: 3, 4: 2, 6: 4 }[type];
  if (b[24] !== 8 || !ch || b[28]) throw new Error('test helper only reads plain 8-bit PNGs');
  for (let p = 8; p < b.length;) { const len = b.readUInt32BE(p); if (b.toString('latin1', p + 4, p + 8) === 'IDAT') parts.push(b.subarray(p + 8, p + 8 + len)); p += len + 12; }
  const raw = zlib.inflateSync(Buffer.concat(parts)), stride = w * ch, out = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < stride; x++) {
    const a = x >= ch ? out[y * stride + x - ch] : 0, up = y ? out[(y - 1) * stride + x] : 0, c = x >= ch && y ? out[(y - 1) * stride + x - ch] : 0;
    const p = a + up - c, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c);
    const guess = [0, a, up, (a + up) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? up : c][raw[y * (stride + 1)]];
    out[y * stride + x] = raw[y * (stride + 1) + 1 + x] + guess;
  }
  return Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => out[y * stride + x * ch]));
}
export function useSampleMap(exaggeration = 15) {
  const px = readPng(new URL('../heightmap.png', import.meta.url));
  useMap(px.map(r => r.map(v => v / 255 * 90)), { widthM: 5000, maxM: 90, exaggeration });
  state.currentCfg = { scanStepM: 0.5 };
  state.scenarios = SAMPLE_SCENARIOS;
  state.buildings = BUILDING_SPOTS.map(([type, x, z]) => {
    const T = BUILDING_TYPES[type];
    return building(x, z, T.defaultHeightM, { type, people: T.residents, critical: T.critical });
  });
}
