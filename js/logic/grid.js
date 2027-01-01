/* Converting between metres, scene units and grid cells. No drawing here, so it can be tested without a browser. */
import { clamp } from '../utils.js';
import { state } from '../state.js';

export const metresToWorld = (m) => (m - state.MIN_ELEV_M) * state.WORLD_PER_M;       // scene units are not metres, so we convert
export const worldToMetres = (y) => y / state.WORLD_PER_M + state.MIN_ELEV_M;

// ground height (scene units) at any x, z, blending the four nearest points
export function getHeight(x, z) {
  const gx = clamp((x + 5) / 10 * (state.N - 1), 0, state.N - 1);
  const gz = clamp((z + 5) / 10 * (state.N - 1), 0, state.N - 1);
  const x0 = Math.floor(gx), z0 = Math.floor(gz);
  const x1 = Math.min(x0 + 1, state.N - 1), z1 = Math.min(z0 + 1, state.N - 1);
  const fx = gx - x0, fz = gz - z0;
  const top = state.data[z0][x0] + (state.data[z0][x1] - state.data[z0][x0]) * fx;
  const bottom = state.data[z1][x0] + (state.data[z1][x1] - state.data[z1][x0]) * fx;
  return metresToWorld(top + (bottom - top) * fz);
}

export function cellOf(x, z) {                // which grid cell is under this x, z
  const c = clamp(Math.round((x + 5) / 10 * (state.N - 1)), 0, state.N - 1);
  const r = clamp(Math.round((z + 5) / 10 * (state.N - 1)), 0, state.N - 1);
  return r * state.N + c;
}
export const cellXZ = (i) => [-5 + (i % state.N) * 10 / (state.N - 1), -5 + ((i / state.N) | 0) * 10 / (state.N - 1)];
