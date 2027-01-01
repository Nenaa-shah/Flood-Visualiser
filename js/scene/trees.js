/* Trees, decoration for the sample map only. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seededRandom } from '../utils.js';
import { state } from '../state.js';
import { getHeight, worldToMetres } from '../logic/grid.js';

export function buildTrees(group) {                              // decoration for the sample map only
  const rand = seededRandom(12345);
  const cone = (r, h, y) => new THREE.ConeGeometry(r, h, 9).translate(0, y, 0).toNonIndexed();
  const ball = (r, x, y, z) => new THREE.IcosahedronGeometry(r, 1).translate(x, y, z);
  const kinds = [
    { crown: mergeGeometries([cone(0.17, 0.26, 0.27), cone(0.135, 0.24, 0.41), cone(0.09, 0.2, 0.55)]), colors: [0x3f7a58, 0x4b8a5f, 0x376b52] },
    { crown: mergeGeometries([ball(0.15, 0, 0.36, 0), ball(0.11, 0.09, 0.29, 0.04), ball(0.1, -0.08, 0.3, -0.05)]), colors: [0x79a654, 0x8fb35c, 0x669a55] },
  ];
  const MAX_TREES = 150, trunkGeo = new THREE.CylinderGeometry(0.022, 0.034, 0.24, 6).translate(0, 0.1, 0);
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x7a5a40, roughness: 1 }), MAX_TREES);
  const crowns = kinds.map(k => new THREE.InstancedMesh(k.crown, new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.95 }), MAX_TREES));
  const m4 = new THREE.Matrix4(), rot = new THREE.Matrix4(), col = new THREE.Color(), used = [0, 0];
  let placed = 0;
  for (let tries = 0; tries < 3000 && placed < MAX_TREES; tries++) {
    const x = (rand() - 0.5) * 9.4, z = (rand() - 0.5) * 9.4;
    const g = getHeight(x, z);
    if (worldToMetres(g) > 70) continue;
    if (Math.abs(x - z) / Math.SQRT2 < 0.45) continue;
    if (state.buildings.some(b => Math.hypot(b.userData.x - x, b.userData.z - z) < 0.75)) continue;
    if (state.shelters.some(h => Math.hypot(h.x - x, h.z - z) < 0.75)) continue;
    const s = 0.75 + rand() * 0.55, k = rand() < 0.3 + worldToMetres(g) / 110 ? 0 : 1;       // more conifers higher up
    m4.makeScale(s, s * (0.9 + rand() * 0.25), s).setPosition(x, g, z).multiply(rot.makeRotationY(rand() * 6.28));
    trunks.setMatrixAt(placed++, m4);
    crowns[k].setMatrixAt(used[k], m4);
    crowns[k].setColorAt(used[k]++, col.setHex(kinds[k].colors[Math.floor(rand() * 3)]));
  }
  trunks.count = placed; crowns.forEach((c, k) => { c.count = used[k]; });
  for (const m of [trunks, ...crowns]) { m.castShadow = true; m.receiveShadow = true; }
  group.add(trunks, ...crowns);
}
