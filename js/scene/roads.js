/* Roads: tiles for the flood logic, and one smooth strip to look at. */
import * as THREE from 'three';
import { LAYER_RISK, ORDER, ROAD_FLOOD_COLOR } from '../config.js';
import { clamp, css } from '../utils.js';
import { state } from '../state.js';
import { getHeight } from '../logic/grid.js';

export const ROAD_FLOOD_OBJ = new THREE.Color(ROAD_FLOOD_COLOR);

export function buildRoads(group, polylines, roadWidth) {
  let total = 0;
  for (const pl of polylines) for (let i = 1; i < pl.length; i++) total += Math.hypot(pl[i][0] - pl[i - 1][0], pl[i][1] - pl[i - 1][1]);
  const spacing = Math.max(0.3, total / 1500);           // at most about 1500 tiles
  const tiles = [];
  polylines.forEach((pl, pi) => {
    let carry = 0, along = 0;
    for (let i = 1; i < pl.length; i++) {
      const [x0, z0] = pl[i - 1], [x1, z1] = pl[i];
      const segLen = Math.hypot(x1 - x0, z1 - z0);
      if (segLen < 1e-6) continue;
      const angle = Math.atan2(z1 - z0, x1 - x0);
      let d = carry;
      while (d < segLen) {
        const x = x0 + (x1 - x0) * d / segLen, z = z0 + (z1 - z0) * d / segLen;
        if (Math.abs(x) <= 5 && Math.abs(z) <= 5) tiles.push({ x, z, angle, ground: getHeight(x, z), floodsAtM: Infinity, pl: pi, s: along + d });
        d += spacing;
      }
      carry = d - segLen;
      along += segLen;
    }
  });
  // connect neighbouring road tiles so we can search for evacuation routes
  const cell = spacing * 1.6, bucket = new Map();
  tiles.forEach((t, i) => {
    t.i = i; t.adj = []; t.safe = false;
    t.exit = Math.max(Math.abs(t.x), Math.abs(t.z)) >= 4.3;          // leaves the map
    const key = Math.floor(t.x / cell) + ',' + Math.floor(t.z / cell);
    if (!bucket.has(key)) bucket.set(key, []);
    bucket.get(key).push(i);
  });
  tiles.forEach((t, i) => {
    const cx = Math.floor(t.x / cell), cz = Math.floor(t.z / cell);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      for (const j of bucket.get((cx + dx) + ',' + (cz + dz)) || []) {
        if (j > i && Math.hypot(tiles[j].x - t.x, tiles[j].z - t.z) <= cell) { t.adj.push(j); tiles[j].adj.push(i); }
      }
    }
  });
  return { tiles, ribbon: tiles.length ? roadRibbon(group, polylines, tiles, roadWidth) : null };
}
// one smooth strip per road, laid over the ground; every row of points remembers which road tile it belongs to
const ASPHALT = new THREE.Color(0x5b6166);

function roadRibbon(group, polylines, tiles, width) {
  const byLine = polylines.map(() => []);
  tiles.forEach((t, i) => byLine[t.pl].push(i));
  const total = polylines.reduce((a, pl) => a + pl.reduce((b, p, i) => i ? b + Math.hypot(p[0] - pl[i - 1][0], p[1] - pl[i - 1][1]) : 0, 0), 0);
  const step = Math.max(0.07, total / 9000), K = Math.max(1, Math.round(width / 0.08));
  const pos = [], uv = [], idx = [], rowTile = [];
  polylines.forEach((line, pi) => {
    const own = byLine[pi];
    if (!own.length) return;
    let pl = line, s0 = 0;
    if (state.currentCfg.kind === 'sample') {                     // the sample road runs on to the edge of the block
      const [a, b] = [line[0], line[line.length - 1]], out = ([x, z]) => { const k = 4.99 / Math.max(Math.abs(x), Math.abs(z)); return [x * k, z * k]; };
      pl = [out(a), ...line, out(b)]; s0 = -Math.hypot(pl[0][0] - a[0], pl[0][1] - a[1]);
    }
    const pts = [];                                         // evenly spaced points plus every bend
    let s = s0;
    for (let i = 1; i < pl.length; i++) {
      const [x0, z0] = pl[i - 1], [x1, z1] = pl[i], L = Math.hypot(x1 - x0, z1 - z0);
      if (L < 1e-6) continue;
      const m = Math.max(1, Math.ceil(L / step));
      for (let k = pts.length ? 1 : 0; k <= m; k++) pts.push([x0 + (x1 - x0) * k / m, z0 + (z1 - z0) * k / m, s + L * k / m]);
      s += L;
    }
    let near = 0, joined = false;
    pts.forEach(([x, z, d], i) => {
      if (Math.abs(x) > 4.995 || Math.abs(z) > 4.995) { joined = false; return; }
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, base = pos.length / 3;
      while (near < own.length - 1 && Math.abs(tiles[own[near + 1]].s - d) <= Math.abs(tiles[own[near]].s - d)) near++;
      rowTile.push(own[near]);
      for (let k = 0; k <= K; k++) {
        const o = (k / K - 0.5) * width, px = clamp(x + nx * o, -5, 5), pz = clamp(z + nz * o, -5, 5);
        pos.push(px, getHeight(px, pz) + 0.018, pz); uv.push(k / K, d / (width * 2.4));
        if (joined && k > 0) { const q = base + k, p = q - (K + 1); idx.push(p - 1, p, q,  p - 1, q, q - 1); }
      }
      joined = true;
    });
  });
  const n = pos.length / 3, geo = new THREE.BufferGeometry(), glow = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = css(ASPHALT.getHex()); x.fillRect(0, 0, 64, 128);
  x.fillStyle = '#d9d6cc'; x.fillRect(4, 0, 3, 128); x.fillRect(57, 0, 3, 128);
  if (width > 0.2) x.fillRect(30, 20, 4, 66);
  const map = new THREE.CanvasTexture(c); map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  mesh.receiveShadow = true;
  // the flooded stretches again, drawn after the water so they keep their colour
  glow.setAttribute('position', geo.attributes.position); glow.setIndex(geo.index);
  glow.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
  const over = new THREE.Mesh(glow, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  over.renderOrder = ORDER.risk; over.layers.set(LAYER_RISK);
  group.add(mesh, over);
  let last = '';
  return { map, paint(flooded) {
    const key = ROAD_FLOOD_OBJ.getHex() + flooded.map(f => f ? 1 : 0).join('');
    if (key === last) return;
    last = key;
    const col = geo.attributes.color, oc = glow.attributes.color, f = ROAD_FLOOD_OBJ;
    rowTile.forEach((t, r) => {
      for (let k = 0; k <= K; k++) {
        const i = r * (K + 1) + k;
        if (flooded[t]) { col.setXYZ(i, f.r / ASPHALT.r, f.g / ASPHALT.g, f.b / ASPHALT.b); oc.setXYZW(i, f.r, f.g, f.b, 0.6); }
        else { col.setXYZ(i, 1, 1, 1); oc.setXYZW(i, f.r, f.g, f.b, 0); }
      }
    });
    col.needsUpdate = oc.needsUpdate = true;
  } };
}
