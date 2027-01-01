/* Clicking a building: its label and evacuation route. */
import * as THREE from 'three';
import { MAX_ACCESS, RISK_LEVELS, SIM_WET } from '../config.js';
import { $, chip, esc, fmtDist, fmtPeople } from '../utils.js';
import { state } from '../state.js';
import { getHeight, worldToMetres } from '../logic/grid.js';
import { riskOf, simDepthAt, simRiskFromDepth } from '../logic/flood.js';
import { dryRoute, staticEvac } from '../logic/routes.js';
import { camera, renderer } from '../scene/stage.js';
import { cmp } from './compare.js';
import { pathToShelter } from '../logic/shelters.js';
import { groupOf, shelterHtml } from './shelters.js';

export function updateRoute() {
  if (!state.world) return;
  const mesh = state.world.routeMesh;
  mesh.count = 0; state.route = null; mesh.visible = !state.walking;      // the dots are too big at eye level
  if (!state.selected || !state.buildings.includes(state.selected)) return;
  const u = state.selected.userData, ev = staticEvac(state.selected);
  if (ev.access < 0 || ev.dist > MAX_ACCESS) { state.route = { state: 'noroad', ev }; return; }
  const dr = dryRoute(ev);
  state.route = dr ? { state: 'ok', ev, ...dr } : { state: 'cut', ev };
  const dummy = new THREE.Object3D(), top = Math.max(state.waterLevel, 0);
  let n = 0;
  const dot = (x, z) => {
    if (n >= mesh.instanceMatrix.count) return;
    dummy.position.set(x, Math.max(getHeight(x, z), state.waterLevel) + 0.12, z);
    dummy.updateMatrix(); mesh.setMatrixAt(n++, dummy.matrix);
  };
  const walk = (from, to) => { const steps = Math.max(1, Math.round(Math.hypot(to.x - from.x, to.z - from.z) / 0.14)); for (let k = 0; k <= steps; k++) dot(from.x + (to.x - from.x) * k / steps, from.z + (to.z - from.z) * k / steps); };
  walk(u, state.roadTiles[ev.access]);                                  // from the door to the road
  const g = groupOf(state.buildings.indexOf(state.selected)), goal = g && g.nearest ? (g.to[0] || g.nearest).shelter : -1;
  if (goal >= 0) {                                                      // show the way to a shelter if there is one, otherwise the way out
    const path = pathToShelter(state.shelterPlan, g, goal);
    for (const i of path) dot(state.roadTiles[i].x, state.roadTiles[i].z);
    walk(state.roadTiles[path[path.length - 1]], state.shelters[goal]);
  } else if (dr) for (const i of dr.path) dot(state.roadTiles[i].x, state.roadTiles[i].z);
  mesh.material.color.setHex(dr || goal >= 0 ? (state.cbMode ? 0xffffff : 0x19d36b) : 0xe02424);
  mesh.count = n; mesh.instanceMatrix.needsUpdate = true;
}

function evacHtml(b) {
  if (!state.route) return '';
  const u = b.userData, ev = state.route.ev;
  let h = '<br><b>Evacuation:</b> ';
  if (state.route.state === 'noroad') return h + 'no major road mapped nearby' + (ev.access >= 0 ? ' (nearest ' + fmtDist(ev.distM) + ')' : '');
  const road = state.roadTiles[ev.access];
  if (state.route.state === 'ok') h += 'dry route of ' + fmtDist(state.route.lenM + ev.distM) + ' to ' + (state.route.toEdge ? 'the map edge' : 'high ground');
  else h += '<span style="color:#ff9d9d"><b>cut off</b>, the roads around it are flooded</span>';
  if (state.simMode) return h;
  h += '<br>Nearest road floods at ' + (road.floodsAtM === Infinity ? 'no level on this map' : road.floodsAtM.toFixed(1) + ' m');
  if (ev.B === -Infinity) h += '<br><span style="color:#ff9d9d">No way out on the mapped roads</span>';
  else if (ev.B === Infinity) h += '<br>Route never cut off on this map';
  else {
    const sc = state.scenarios.find(s => s.levelM >= ev.B);
    h += '<br>Last way out is cut at ' + ev.B.toFixed(1) + ' m' + (sc ? ' (' + esc(sc.name) + ')' : '');
  }
  if (road.floodsAtM < u.floodsAtM) h += '<br><span style="color:#ffd27a">&#9888; Its road floods before the building does</span>';
  return h;
}
// click or tap a building to see its name; a drag (orbiting) does not count as a click
export const raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2();

export function buildingAt(clientX, clientY) {
  if (!state.world) return null;
  pointer.set(clientX / innerWidth * 2 - 1, -(clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(state.buildings, true)[0];
  if (!hit) return null;
  let o = hit.object;
  while (o && !state.buildings.includes(o)) o = o.parent;
  return o;
}

function tipHtml(b) {
  const u = b.userData, dNow = state.simMode ? simDepthAt(u.x, u.z) : 0, r = state.simMode ? simRiskFromDepth(dNow, u) : riskOf(b, state.waterLevel, state.world.wetMask);
  const idx = state.buildings.indexOf(b);
  const when = state.simMode ? 'water here ' + (dNow < SIM_WET ? 'none' : dNow.toFixed(1) + ' m') + ', peak ' + (state.simPeak[idx] || 0).toFixed(1) + ' m'
    : u.floodsAtM === Infinity ? 'never floods on this map' : 'floods at ' + u.floodsAtM.toFixed(1) + ' m';
  return '<b>' + esc(u.name) + '</b>' + (u.critical ? ' <span class="tag">critical</span>' : '') +
    '<br>' + esc(u.label) + ', ground ' + worldToMetres(u.ground).toFixed(1) + ' m' +
    '<br>' + when + ' &middot; Now: <b>' + (r ? chip(RISK_LEVELS[r].color) + RISK_LEVELS[r].name : 'Safe') + '</b>' +
    '<br>About <b>' + fmtPeople(u.people) + '</b> people' + (u.weight > 1.5 ? ' (stands for ~' + Math.round(u.weight) + ' similar buildings)' : '') +
    evacHtml(b) + shelterHtml(idx);
}

export function updateTip() {
  const tip = $('tip');
  if (cmp.on) { tip.style.display = 'none'; return; }
  if (!state.selected || !state.buildings.includes(state.selected)) { state.selected = null; tip.style.display = 'none'; return; }
  const p = new THREE.Vector3(state.selected.userData.x, state.selected.userData.topY + 0.1 + (state.selected.userData.badge.visible ? state.selected.userData.badgeSize * 1.2 : 0), state.selected.userData.z).project(camera);
  if (p.z > 1) { tip.style.display = 'none'; return; }
  tip.innerHTML = tipHtml(state.selected);
  tip.style.display = 'block';
  tip.style.left = ((p.x + 1) / 2 * innerWidth) + 'px';
  tip.style.top = ((1 - p.y) / 2 * innerHeight - 6) + 'px';
}
renderer.domElement.addEventListener('pointerdown', (e) => { state.downAt = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!state.downAt || Math.hypot(e.clientX - state.downAt[0], e.clientY - state.downAt[1]) > 5) return;
  const b = buildingAt(e.clientX, e.clientY);
  state.selected = b === state.selected ? null : b;
  updateRoute();
});
renderer.domElement.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse' && e.buttons === 0) renderer.domElement.style.cursor = buildingAt(e.clientX, e.clientY) ? 'pointer' : '';
});
