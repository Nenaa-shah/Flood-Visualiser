/* Evacuation routes over the road tiles.
   No drawing here, so it can be tested without a browser. */
import { MAX_ACCESS } from '../config.js';
import { state } from '../state.js';

class Heap {                                           // small binary min-heap of [key, value]
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  push(k, v) {
    const a = this.a; a.push([k, v]); let i = a.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; }
  }
  pop() {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) {
      a[0] = last; let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1; let m = i;
        if (l < a.length && a[l][0] < a[m][0]) m = l;
        if (r < a.length && a[r][0] < a[m][0]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]]; i = m;
      }
    }
    return top;
  }
}

// the closest road tile to a point, and how far away it is (scene units)
export function nearestRoad(p) {
  const best = { access: -1, dist: Infinity };
  state.roadTiles.forEach((t, i) => { const d = Math.hypot(t.x - p.x, t.z - p.z); if (d < best.dist) { best.dist = d; best.access = i; } });
  return best;
}

// shortest distance (scene units) from one road tile to every other, never crossing a blocked tile (Dijkstra's algorithm)
export function roadDistances(from, blocked) {
  const n = state.roadTiles.length, dist = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), h = new Heap();
  if (from < 0 || blocked[from]) return { dist, prev };
  dist[from] = 0; h.push(0, from);
  while (h.size) {
    const [d, i] = h.pop();
    if (d > dist[i]) continue;
    const t = state.roadTiles[i];
    for (const j of t.adj) {
      if (blocked[j]) continue;
      const nd = d + Math.hypot(state.roadTiles[j].x - t.x, state.roadTiles[j].z - t.z);
      if (nd < dist[j]) { dist[j] = nd; prev[j] = i; h.push(nd, j); }
    }
  }
  return { dist, prev };
}

// facts that only change when the map or flood thresholds change: nearest road, and the water level that cuts the best route
export function staticEvac(b) {
  const u = b.userData;
  if (u.evac) return u.evac;
  const ev = { access: -1, dist: Infinity, distM: Infinity, B: -Infinity };
  state.roadTiles.forEach((t, i) => { const d = Math.hypot(t.x - u.x, t.z - u.z); if (d < ev.dist) { ev.dist = d; ev.access = i; } });
  ev.distM = ev.dist * state.AREA_WIDTH_M / 10;
  if (ev.access >= 0 && ev.dist <= MAX_ACCESS) {
    // "widest path": the route whose lowest road tile floods last. B is the water level at which the last way out is cut.
    const val = new Float64Array(state.roadTiles.length).fill(-Infinity), h = new Heap();
    val[ev.access] = state.roadTiles[ev.access].floodsAtM; h.push(-val[ev.access], ev.access);
    while (h.size) {
      const [k, i] = h.pop(), v = -k;
      if (v < val[i]) continue;
      const t = state.roadTiles[i];
      if (t.exit || t.safe) { ev.B = v; break; }
      for (const j of t.adj) { const nv = Math.min(v, state.roadTiles[j].floodsAtM); if (nv > val[j]) { val[j] = nv; h.push(-nv, j); } }
    }
  }
  u.evac = ev;
  return ev;
}

// the shortest way out that avoids every road tile that is under water right now
export function dryRoute(ev) {
  const n = state.roadTiles.length, dist = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), h = new Heap();
  if (state.lastRFlooded[ev.access]) return null;
  dist[ev.access] = 0; h.push(0, ev.access);
  while (h.size) {
    const [d, i] = h.pop();
    if (d > dist[i]) continue;
    const t = state.roadTiles[i];
    if (t.exit || t.safe) {
      const path = []; for (let k = i; k >= 0; k = prev[k]) path.push(k);
      return { path: path.reverse(), lenM: d * state.AREA_WIDTH_M / 10, toEdge: t.exit };
    }
    for (const j of t.adj) {
      if (state.lastRFlooded[j]) continue;
      const nd = d + Math.hypot(state.roadTiles[j].x - t.x, state.roadTiles[j].z - t.z);
      if (nd < dist[j]) { dist[j] = nd; prev[j] = i; h.push(nd, j); }
    }
  }
  return null;
}
