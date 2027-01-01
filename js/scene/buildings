/* Buildings, their windows, and the outline, tint and badge that show risk. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BUILDING_TYPES, LAYER_BADGE, LAYER_RISK, ORDER, RISK_LEVELS, SIM_WET } from '../config.js';
import { clamp, css, seededRandom } from '../utils.js';
import { state } from '../state.js';
import { cellOf, getHeight } from '../logic/grid.js';
import { riskFromDepth } from '../logic/flood.js';

export const WINDOW_MATERIAL = new THREE.MeshStandardMaterial({ color: 0x57707f, roughness: 0.25, emissive: 0xffcf78, emissiveIntensity: 0 });   // glass by day, lit at night
const ROOF_COLORS = { house: 0x66757f, shop: 0x3f8088, school: 0x4d678f, hospital: 0xeef1f2 };   // cool colours, so only risk is yellow, orange or red
// ---- how a flooded building stands out: a coloured outline, a tint and a badge, all drawn after the water ----
const noPick = () => {};
export const RISK_MATS = [null, 1, 2, 3].map(r => r && {
  outline: new THREE.MeshBasicMaterial({ side: THREE.BackSide, transparent: true }),
  tint: new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
  badge: new THREE.SpriteMaterial({ transparent: true, depthWrite: false }),
});

export function drawnSprite(draw) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export function updateRiskMaterials() {                          // follows the normal or the colour-blind-safe palette
  for (const r of [1, 2, 3]) {
    const hex = RISK_LEVELS[r].color, m = RISK_MATS[r];
    m.outline.color.setHex(hex); m.tint.color.setHex(hex); m.tint.emissive.setHex(hex); m.tint.emissiveIntensity = 0.25;
    if (m.badge.map) m.badge.map.dispose();
    m.badge.map = drawnSprite((x) => {                    // one, two or three waves, so the level never depends on colour alone
      x.beginPath(); x.arc(64, 64, 58, 0, 7); x.fillStyle = '#fff'; x.fill();
      x.beginPath(); x.arc(64, 64, 49, 0, 7); x.fillStyle = css(hex); x.fill();
      const c = new THREE.Color(hex), light = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
      x.strokeStyle = light > 0.25 ? '#1d2b36' : '#fff'; x.lineWidth = 10; x.lineCap = 'round';
      for (let k = 0; k < r; k++) {
        const y = 64 + (k - (r - 1) / 2) * 22; x.beginPath();
        for (let q = 0; q <= 24; q++) { const px = 36 + q * 56 / 24, py = y + Math.sin(q / 24 * Math.PI * 4) * 5; q ? x.lineTo(px, py) : x.moveTo(px, py); }
        x.stroke();
      }
    });
    m.badge.needsUpdate = true;
  }
}
updateRiskMaterials();
export const PIN_MATS = [1, 2, 3].map(k => new THREE.SpriteMaterial({ transparent: true, depthWrite: false, map: drawnSprite((x) => {     // numbered pins for the most vulnerable buildings
  x.fillStyle = '#fff'; x.beginPath(); x.arc(64, 50, 46, Math.PI * 0.85, Math.PI * 2.15); x.lineTo(64, 126); x.closePath(); x.fill();
  x.fillStyle = '#1d2b36'; x.beginPath(); x.arc(64, 50, 38, Math.PI * 0.85, Math.PI * 2.15); x.lineTo(64, 113); x.closePath(); x.fill();
  x.fillStyle = '#fff'; x.font = '700 48px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(k), 64, 52);
}) }));

function outlineMesh(meshes, t) {                          // one mesh: every part of the building, a little bigger, seen from inside
  const geos = meshes.map((m) => {
    m.updateMatrix();
    const src = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(), g = new THREE.BufferGeometry();
    g.setAttribute('position', src.attributes.position.clone()); src.dispose();
    g.computeBoundingBox();
    const c = g.boundingBox.getCenter(new THREE.Vector3()), d = g.boundingBox.getSize(new THREE.Vector3());
    g.translate(-c.x, -c.y, -c.z); g.scale(1 + 2 * t / Math.max(d.x, 1e-3), 1 + 2 * t / Math.max(d.y, 1e-3), 1 + 2 * t / Math.max(d.z, 1e-3)); g.translate(c.x, c.y, c.z);
    return g.applyMatrix4(m.matrix);
  });
  const mesh = new THREE.Mesh(mergeGeometries(geos, false), RISK_MATS[1].outline);
  geos.forEach(g => g.dispose());
  return mesh;
}

export function gableRoof(w, d, h) {                              // pitched roof with its ridge along z
  const g = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]), { depth: d, bevelEnabled: false });
  g.translate(0, 0, -d / 2);
  return g;
}

function prepareShape(spec) {                              // outline relative to its centre; small ones are enlarged unless true size is on
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, z] of spec.poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const D = Math.max(x1 - x0, z1 - z0, 1e-4), sc = state.trueSize ? 1 : clamp(0.14 / D, 1, 8);
  return { rel: spec.poly.map(([x, z]) => [(x - spec.x) * sc, (z - spec.z) * sc]), size: Math.max(D * sc, 0.02) };
}

function polyWindows(shape, height) {
  let a2 = 0; const r = shape.rel;
  for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a2 += p[0] * q[1] - q[0] * p[1]; }
  const sgn = a2 > 0 ? 1 : -1, ww = clamp(shape.size * 0.07, 0.007, 0.04), rows = clamp(Math.floor(height / (ww * 3.2)), 1, 6), mats = [];
  const dummy = new THREE.Object3D();
  for (let i = 0; i < r.length && mats.length < 200; i++) {
    const p = r[i], q = r[(i + 1) % r.length], dx = q[0] - p[0], dz = q[1] - p[1], L = Math.hypot(dx, dz);
    const cnt = Math.floor(L / (ww * 2.6));
    if (cnt < 1) continue;
    const nx = sgn * dz / L, nz = -sgn * dx / L;                       // outward normal of this wall
    for (let k = 0; k < cnt; k++) for (let row = 0; row < rows; row++) {
      if (((i * 7 + k * 13 + row * 5) % 4) === 0) continue;               // some windows stay dark
      const u = (k + 0.5) / cnt;
      dummy.position.set(p[0] + dx * u + nx * 0.004, (row + 1) / (rows + 1) * height, p[1] + dz * u + nz * 0.004);
      dummy.rotation.set(0, Math.atan2(nx, nz), 0); dummy.updateMatrix(); mats.push(dummy.matrix.clone());
      if (mats.length >= 200) break;
    }
  }
  const lit = new THREE.InstancedMesh(new THREE.BoxGeometry(ww, ww, 0.012), WINDOW_MATERIAL, Math.max(1, mats.length));
  mats.forEach((m, i) => lit.setMatrixAt(i, m));
  lit.count = mats.length;
  return lit;
}

export function createBuilding(spec, group) {
  const T = BUILDING_TYPES[spec.type];
  const shape = spec.poly && spec.poly.length >= 3 ? prepareShape(spec) : null;
  const size = shape ? shape.size : (spec.size ?? T.size);
  const height = Math.max(0.08, spec.heightM != null ? spec.heightM * state.WORLD_PER_M : T.height);
  const foundation = Math.max(0.1, size * 0.6);          // walls reach below the ground so slopes never show gaps

  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: T.color });
  let walls;
  if (shape) {                                           // the real outline, pushed up to the building's height
    const sh = new THREE.Shape(shape.rel.map(([px, pz]) => new THREE.Vector2(px, -pz)));
    const geo = new THREE.ExtrudeGeometry(sh, { depth: height + foundation, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2); geo.translate(0, -foundation, 0);
    walls = new THREE.Mesh(geo, [new THREE.MeshStandardMaterial({ color: ROOF_COLORS[spec.type] }), wallMat]);   // group 0 = roof, group 1 = walls
  } else {
    walls = new THREE.Mesh(new THREE.BoxGeometry(size, height + foundation, size), wallMat);
    walls.position.y = height / 2 - foundation / 2;
  }
  g.add(walls);

  const solid = [walls];
  const part = (geo, color, px, py, pz, ry = 0) => {
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
    solid.push(m);
    m.position.set(px, py, pz); m.rotation.y = ry; g.add(m);
  };
  let extra = size * 0.1;
  if (shape) {
    extra = 0.02;
    if (spec.type === 'hospital') {                      // red cross on the roof
      const cs = Math.min(size * 0.5, 0.2);
      part(new THREE.BoxGeometry(cs, 0.012, cs * 0.3), 0xd62828, 0, height + 0.01, 0);
      part(new THREE.BoxGeometry(cs * 0.3, 0.012, cs), 0xd62828, 0, height + 0.01, 0);
    }
  } else if (spec.type === 'house') {                    // pitched roof, chimney and door
    part(gableRoof(size * 1.2, size * 1.14, size * 0.5), ROOF_COLORS.house, 0, height, 0);
    part(new THREE.BoxGeometry(size * 0.13, size * 0.4, size * 0.13), 0xd8cdbd, size * 0.24, height + size * 0.36, -size * 0.2);
    part(new THREE.BoxGeometry(size * 0.17, size * 0.32, 0.016), 0x4d5f68, 0, size * 0.16, size / 2 + 0.004);
    extra = size * 0.56;
  } else if (spec.type === 'shop') {                     // flat roof with a rim and a striped awning
    part(new THREE.BoxGeometry(size * 1.06, size * 0.1, size * 1.06), ROOF_COLORS.shop, 0, height + size * 0.05, 0);
    part(new THREE.BoxGeometry(size * 0.9, size * 0.03, size * 0.9), 0xd5dcde, 0, height + size * 0.1, 0);
    for (let k = 0; k < 7; k++) part(new THREE.BoxGeometry(size * 0.94 / 7, size * 0.05, size * 0.24), k % 2 ? 0xffffff : ROOF_COLORS.shop, (k - 3) * size * 0.94 / 7, size * 0.42, size * 0.6);
    extra = size * 0.12;
  } else if (spec.type === 'school') {                   // pitched roof and a clock tower
    part(gableRoof(size * 1.12, size * 1.08, size * 0.3), ROOF_COLORS.school, 0, height, 0);
    part(new THREE.BoxGeometry(size * 0.28, size * 0.5, size * 0.28), T.color, 0, height + size * 0.25, size * 0.28);
    part(new THREE.ConeGeometry(size * 0.25, size * 0.24, 4), ROOF_COLORS.school, 0, height + size * 0.62, size * 0.28, Math.PI / 4);
    part(new THREE.CylinderGeometry(size * 0.08, size * 0.08, size * 0.02, 16).rotateX(Math.PI / 2), 0xffffff, 0, height + size * 0.38, size * 0.425);
    extra = size * 0.74;
  } else if (spec.type === 'hospital') {                 // stepped roof with a red cross
    part(new THREE.BoxGeometry(size * 1.05, size * 0.07, size * 1.05), 0xb9c4ca, 0, height + size * 0.035, 0);
    part(new THREE.BoxGeometry(size * 0.72, size * 0.2, size * 0.72), 0xffffff, 0, height + size * 0.17, 0);
    part(new THREE.BoxGeometry(size * 0.46, size * 0.05, size * 0.15), 0xd62828, 0, height + size * 0.29, 0);
    part(new THREE.BoxGeometry(size * 0.15, size * 0.05, size * 0.46), 0xd62828, 0, height + size * 0.29, 0);
    extra = size * 0.32;
  }

  // windows: small panes on all four walls, dark glass by day and lit at night
  let lit;
  if (shape) lit = polyWindows(shape, height);
  else {
  const cols = size > 0.5 ? 3 : 2, rows = clamp(Math.floor(height / (size * 0.6)), 1, 5);
  const ww = size * 0.13, wh = size * 0.13;
  lit = new THREE.InstancedMesh(new THREE.BoxGeometry(ww, wh, 0.012), WINDOW_MATERIAL, cols * rows * 4);
  const dummy = new THREE.Object3D();
  const rnd = seededRandom(Math.round(spec.x * 1000) * 7919 + Math.round(spec.z * 1000));
  let wn = 0;
  for (let side = 0; side < 4; side++) {
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      if (rnd() < 0.25) continue;                          // some windows stay dark
      const u = ((c + 1) / (cols + 1) - 0.5) * size, y = (r + 1) / (rows + 1) * height;
      const a = side * Math.PI / 2, off = size / 2 + 0.004;
      dummy.position.set(Math.sin(a) * off + Math.cos(a) * u, y, Math.cos(a) * off - Math.sin(a) * u);
      dummy.rotation.set(0, a, 0);
      dummy.updateMatrix();
      lit.setMatrixAt(wn++, dummy.matrix);
    }
  }
  lit.count = wn;
  }
  g.add(lit);

  for (const m of solid) { m.castShadow = true; m.receiveShadow = true; }
  const outline = outlineMesh(solid, clamp(size * 0.045, 0.008, 0.026));
  const tint = new THREE.Mesh(walls.geometry, RISK_MATS[1].tint);
  tint.position.copy(walls.position);
  const badge = new THREE.Sprite(RISK_MATS[1].badge), badgeSize = clamp(size * 0.6, 0.14, 0.36);
  badge.scale.setScalar(badgeSize); badge.position.y = height + extra + badgeSize * 0.7;
  outline.renderOrder = tint.renderOrder = ORDER.risk; badge.renderOrder = ORDER.badge;
  outline.layers.set(LAYER_BADGE); tint.layers.set(LAYER_RISK); badge.layers.set(LAYER_BADGE);
  for (const m of [outline, tint, badge]) { m.visible = false; m.raycast = noPick; g.add(m); }
  if (!shape) g.rotation.y = (Math.abs(Math.sin(spec.x * 12.9 + spec.z * 78.2)) - 0.5) * 0.7;      // houses do not all face the same way

  const ground = getHeight(spec.x, spec.z);
  g.position.set(spec.x, ground, spec.z);
  group.add(g);
  g.userData = { name: spec.name, type: spec.type, label: T.label, critical: T.critical, height, heightM: spec.heightM ?? T.defaultHeightM,
                 topY: ground + height + extra, baseColor: T.color, wallMat, x: spec.x, z: spec.z,
                 ground, floodsAtM: Infinity, outline, tint, badge, badgeSize,
                 people: (spec.people ?? T.residents) * (spec.weight ?? 1), weight: spec.weight ?? 1 };
  return g;
}

// every other building outline from OpenStreetMap, at true size, merged into one mesh; coloured by flood depth
export function buildFootprints(group, items) {
  const geos = [], meta = [], rand = seededRandom(99);
  let vtx = 0;
  for (const it of items) {
    if (!it.poly || it.poly.length < 3) continue;
    const shape = new THREE.Shape(it.poly.map(([x, z]) => new THREE.Vector2(x - it.x, -(z - it.z))));
    const h = Math.max(0.012, it.heightM * state.WORLD_PER_M), ground = getHeight(it.x, it.z);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: h + 0.03, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2); geo.translate(it.x, ground - 0.03, it.z);
    const n = geo.attributes.position.count, col = new Float32Array(n * 3), tone = 0.78 + rand() * 0.16;
    for (let i = 0; i < n; i++) { col[3 * i] = tone; col[3 * i + 1] = tone * 0.96; col[3 * i + 2] = tone * 0.9; }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geos.push(geo);
    meta.push({ start: vtx, count: n, x: it.x, z: it.z, ground, heightM: it.heightM, risk: 0, tone });
    vtx += n;
  }
  if (!geos.length) return null;
  const mesh = new THREE.Mesh(mergeGeometries(geos, false), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true }));
  geos.forEach(g => g.dispose());
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return { mesh, meta, dirty: false };
}
const tmpRiskColor = new THREE.Color();

export function updateFootprints(force) {
  const fp = state.world && state.world.footprints;
  if (!fp) return;
  const col = fp.mesh.geometry.attributes.color;
  let changed = false;
  for (const m of fp.meta) {
    const cell = cellOf(m.x, m.z);
    let depthM = 0;
    if (state.simMode) { const dm = state.world.sim.d[cell]; depthM = dm >= SIM_WET ? dm : 0; }
    else if (state.world.wetMask[cell] === 1 && state.waterLevel > m.ground) depthM = (state.waterLevel - m.ground) / state.WORLD_PER_M;
    const risk = riskFromDepth(depthM, m.heightM);
    if (risk === m.risk && !fp.dirty && !force) continue;
    m.risk = risk; changed = true;
    if (risk) tmpRiskColor.setHex(RISK_LEVELS[risk].color); else tmpRiskColor.setRGB(m.tone, m.tone * 0.96, m.tone * 0.9);
    for (let i = m.start; i < m.start + m.count; i++) col.setXYZ(i, tmpRiskColor.r, tmpRiskColor.g, tmpRiskColor.b);
  }
  fp.dirty = false;
  if (changed) col.needsUpdate = true;
}
