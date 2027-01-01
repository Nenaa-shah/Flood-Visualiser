/* Walk mode (first person). */
import * as THREE from 'three';
import { LAYER_BADGE, SIM_WET } from '../config.js';
import { $, clamp, esc } from '../utils.js';
import { state } from '../state.js';
import { cellOf, getHeight, worldToMetres } from '../logic/grid.js';
import { simDepthAt } from '../logic/flood.js';
import { camera, controls, renderer } from '../scene/stage.js';
import { clockText } from './timeline.js';
import { updateRoute } from './selection.js';

let walkYaw = 0, walkPitch = 0, savedView = null;
const walkPos = new THREE.Vector3(), keys = new Set(), EYE = 0.16;

function startWalk() {
  savedView = { p: camera.position.clone(), t: controls.target.clone() };
  let x = 0, z = 4.3, yaw = 0;
  if (state.selected) {                                                    // start in front of the selected building, facing it
    const u = state.selected.userData, dx = camera.position.x - u.x, dz = camera.position.z - u.z, l = Math.hypot(dx, dz) || 1;
    x = clamp(u.x + dx / l * 0.7, -4.9, 4.9); z = clamp(u.z + dz / l * 0.7, -4.9, 4.9);
    yaw = Math.atan2(-(u.x - x), -(u.z - z));
  }
  walkPos.set(x, 0, z); walkYaw = yaw; walkPitch = -0.05;
  state.camTween = null; controls.enabled = false; camera.rotation.order = 'YXZ'; camera.near = 0.05; camera.updateProjectionMatrix(); camera.layers.disable(LAYER_BADGE);
  state.walking = true; $('walkBtn').textContent = 'Exit walk mode'; $('walkHud').style.display = 'block';
  updateRoute();
}

export function stopWalk() {
  state.walking = false; keys.clear();
  controls.enabled = true; camera.rotation.order = 'XYZ'; camera.near = 0.1; camera.updateProjectionMatrix(); camera.layers.enable(LAYER_BADGE);
  camera.position.copy(savedView.p); controls.target.copy(savedView.t); controls.update();
  $('walkBtn').textContent = 'Walk mode'; $('walkHud').style.display = 'none';
  updateRoute();
}

export function updateWalk(dt) {
  const fwd = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
  const side = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
  const speed = (keys.has('shift') ? 3 : 1.3) * dt, sy = Math.sin(walkYaw), cy = Math.cos(walkYaw);
  walkPos.x = clamp(walkPos.x + (-sy * fwd + cy * side) * speed, -4.9, 4.9);
  walkPos.z = clamp(walkPos.z + (-cy * fwd - sy * side) * speed, -4.9, 4.9);
  const ground = getHeight(walkPos.x, walkPos.z);
  let wet, surface, depth;
  if (state.simMode) { const dm = simDepthAt(walkPos.x, walkPos.z); wet = dm >= SIM_WET; depth = wet ? dm : 0; surface = ground + depth * state.WORLD_PER_M; }
  else { wet = state.world.wetMask[cellOf(walkPos.x, walkPos.z)] === 1 && state.waterLevel > ground; surface = wet ? state.waterLevel : ground; depth = wet ? (state.waterLevel - ground) / state.WORLD_PER_M : 0; }
  camera.position.set(walkPos.x, surface + EYE, walkPos.z);       // when flooded you float on the surface
  camera.rotation.set(walkPitch, walkYaw, 0);
  const hud = $('walkHud');
  hud.className = depth >= 1 ? 'danger' : '';
  hud.innerHTML = (depth >= 1 ? '<b>DANGER</b> ' : '') + 'Water here: <b>' + depth.toFixed(1) + ' m</b> deep &middot; ground ' + worldToMetres(ground).toFixed(0) + ' m' +
    (state.tlMode && state.tl ? ' &middot; ' + esc(clockText(state.tlT)) : '') +
    '<br><span style="opacity:.75">W A S D or arrows to move, Shift to run, drag to look, Esc to leave</span><button id="walkExit">Exit</button>';
  const ex = $('walkExit'); if (ex) ex.onclick = () => stopWalk();
}
$('walkBtn').onclick = () => state.walking ? stopWalk() : startWalk();
renderer.domElement.addEventListener('pointermove', (e) => {
  if (!state.walking || !(e.buttons & 1)) return;
  walkYaw -= (e.movementX || 0) * 0.005;
  walkPitch = clamp(walkPitch - (e.movementY || 0) * 0.005, -1.2, 1.2);
});
addEventListener('keydown', (e) => {
  if (!state.walking || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
  const k = e.key.toLowerCase();
  if (k === 'escape') { stopWalk(); return; }
  if (['w', 'a', 's', 'd', 'shift', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { keys.add(k); e.preventDefault(); }
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());
