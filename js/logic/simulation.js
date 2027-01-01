/* THE FLOWING WATER SIMULATION: a simple shallow-water model.
   No drawing here, so it can be tested without a browser. */
import { SIM_G, SIM_INFIL, SIM_N2, SIM_WET } from '../config.js';
import { clamp } from '../utils.js';

/*
   SHALLOW-WATER FLOOD SIMULATION
   A simple inertial shallow-water model (the idea behind LISFLOOD-FP): every face between two
   grid cells carries a flow q that speeds up when the water surface is higher on one side,
   and is slowed by friction. Depth changes by the flow in minus the flow out.
*/
export class FloodSim {
  constructor(bed, n, dxM) {
    this.n = n; this.dx = dxM; this.b = Float32Array.from(bed);
    const nn = n * n;
    this.d = new Float32Array(nn); this.qx = new Float32Array(nn); this.qy = new Float32Array(nn);
    this.eta = new Float32Array(nn); this.scale = new Float32Array(nn);
    this.sea = new Uint8Array(nn);
    this.drains = null; this.drained = 0;                 // which cells have drains, and how much they have taken (m3)
    for (let i = 0; i < nn; i++) this.sea[i] = bed[i] < 0 ? 1 : 0;       // below zero metres = sea, held at level 0
    this.reset();
  }
  reset() {
    this.d.fill(0); this.qx.fill(0); this.qy.fill(0);
    for (let i = 0; i < this.d.length; i++) if (this.sea[i]) this.d[i] = -this.b[i];
    this.t = 0; this.hmax = 0.5; this.count = 0; this.drained = 0;
  }
  suggestDt() { return Math.min(10, 0.7 * this.dx / Math.sqrt(SIM_G * Math.max(this.hmax, 0.5))); }
  step(dt, rainMs, src, srcQ, drainMs = 0) {
    const n = this.n, dx = this.dx, b = this.b, d = this.d, qx = this.qx, qy = this.qy, eta = this.eta, scale = this.scale, sea = this.sea;
    const nn = n * n, G = SIM_G, N2 = SIM_N2;
    for (let i = 0; i < nn; i++) eta[i] = b[i] + d[i];
    // 1. flow across every face
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const i = r * n + c;
        if (c < n - 1) {
          const j = i + 1, h = (eta[i] > eta[j] ? eta[i] : eta[j]) - (b[i] > b[j] ? b[i] : b[j]);
          if (h > 1e-3) {
            let q = qx[i];
            q = (q - G * h * dt * (eta[j] - eta[i]) / dx) / (1 + G * dt * N2 * Math.abs(q) / Math.pow(h, 7 / 3));
            const qm = 0.25 * dx * h / dt;
            qx[i] = q > qm ? qm : q < -qm ? -qm : q;
          } else qx[i] = 0;
        }
        if (r < n - 1) {
          const j = i + n, h = (eta[i] > eta[j] ? eta[i] : eta[j]) - (b[i] > b[j] ? b[i] : b[j]);
          if (h > 1e-3) {
            let q = qy[i];
            q = (q - G * h * dt * (eta[j] - eta[i]) / dx) / (1 + G * dt * N2 * Math.abs(q) / Math.pow(h, 7 / 3));
            const qm = 0.25 * dx * h / dt;
            qy[i] = q > qm ? qm : q < -qm ? -qm : q;
          } else qy[i] = 0;
        }
      }
    }
    // 2. a cell cannot give away more water than it has: shrink its outgoing flows if needed
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const i = r * n + c;
        let o = 0;
        if (c < n - 1 && qx[i] > 0) o += qx[i];
        if (c > 0 && qx[i - 1] < 0) o -= qx[i - 1];
        if (r < n - 1 && qy[i] > 0) o += qy[i];
        if (r > 0 && qy[i - n] < 0) o -= qy[i - n];
        const vol = o * dt / dx;
        scale[i] = vol > d[i] ? d[i] / vol : 1;
      }
    }
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const i = r * n + c;
        if (c < n - 1) qx[i] *= qx[i] > 0 ? scale[i] : scale[i + 1];
        if (r < n - 1) qy[i] *= qy[i] > 0 ? scale[i] : scale[i + n];
      }
    }
    // 3. update the water depth
    let hm = 0;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const i = r * n + c;
        let dd = 0;
        if (c < n - 1) dd -= qx[i];
        if (c > 0) dd += qx[i - 1];
        if (r < n - 1) dd -= qy[i];
        if (r > 0) dd += qy[i - n];
        let v = d[i] + dd * dt / dx;
        v += rainMs * dt;                                           // rain
        v -= v < SIM_INFIL * dt ? v : SIM_INFIL * dt;               // soaks into the ground
        if (drainMs > 0 && v > 0 && !sea[i] && (!this.drains || this.drains[i])) {      // drains: never more than they can carry, or than there is
          const take = Math.min(v, drainMs * dt); v -= take; this.drained += take * dx * dx;
        }
        if (r === 0 || c === 0 || r === n - 1 || c === n - 1) {     // water leaves freely over the map edge
          if (!sea[i] && v > 1e-3) v -= Math.min(v, dt / dx * 0.5 * v * Math.sqrt(G * v));
        }
        d[i] = v < 0 ? 0 : v;
        if (!sea[i] && v > hm) hm = v;
      }
    }
    // 4. the river pours into a few cells around the inflow point
    if (src >= 0 && srcQ > 0 && !sea[src]) {
      const sr = (src / n) | 0, sc = src % n, per = srcQ * dt / (dx * dx) / 9;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const rr = sr + dr, cc = sc + dc;
        if (rr >= 0 && rr < n && cc >= 0 && cc < n && !sea[rr * n + cc]) d[rr * n + cc] += per;
      }
    }
    for (let i = 0; i < nn; i++) if (sea[i]) d[i] = -b[i];          // the sea stays at level 0
    this.hmax = hm; this.t += dt; this.count++;
  }
  stats() {
    let maxD = 0, wet = 0;
    for (let i = 0; i < this.d.length; i++) if (!this.sea[i] && this.d[i] > SIM_WET) { wet++; if (this.d[i] > maxD) maxD = this.d[i]; }
    return { maxD, areaKm2: wet * this.dx * this.dx / 1e6 };
  }
}

// where the river enters: the highest valley floor on the map edge
export function autoSource(sim) {
  const n = sim.n, b = sim.b, ring = [];
  for (let c = 0; c < n; c++) ring.push([0, c]);
  for (let r = 1; r < n; r++) ring.push([r, n - 1]);
  for (let c = n - 2; c >= 0; c--) ring.push([n - 1, c]);
  for (let r = n - 2; r > 0; r--) ring.push([r, 0]);
  const val = ring.map(([r, c]) => b[r * n + c]);
  let best = -1, bestV = -Infinity, low = -1, lowV = Infinity;
  ring.forEach(([r, c], k) => {
    const v = val[k], i = r * n + c;
    if (sim.sea[i]) return;
    if (v < lowV) { lowV = v; low = i; }
    if (v <= val[(k + ring.length - 1) % ring.length] && v <= val[(k + 1) % ring.length] && v > bestV) { bestV = v; best = i; }
  });
  let i = best >= 0 ? best : low;
  if (i < 0) return -1;
  let r = (i / n) | 0, c = i % n;                                   // step a little way inside the map
  r = clamp(r + (r === 0 ? 2 : r === n - 1 ? -2 : 0), 0, n - 1);
  c = clamp(c + (c === 0 ? 2 : c === n - 1 ? -2 : 0), 0, n - 1);
  return r * n + c;
}
