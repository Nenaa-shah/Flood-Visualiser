/* Camera presets, and keeping the model clear of the panel. */
import * as THREE from 'three';
import { $ } from '../utils.js';
import { state } from '../state.js';
import { getHeight, metresToWorld } from '../logic/grid.js';
import { camera, controls, renderer } from '../scene/stage.js';
import { stopWalk } from './walk.js';

function flyTo(pos, target) {
  state.camTween = { p0: camera.position.clone(), t0: controls.target.clone(), p1: new THREE.Vector3(...pos), t1: new THREE.Vector3(...target), k: 0 };
}

export function stepCamera(dt) {
  if (!state.camTween) return;
  state.camTween.k = Math.min(1, state.camTween.k + dt / 1.1);
  const e = state.camTween.k * state.camTween.k * (3 - 2 * state.camTween.k);              // ease in and out
  camera.position.lerpVectors(state.camTween.p0, state.camTween.p1, e);
  controls.target.lerpVectors(state.camTween.t0, state.camTween.t1, e);
  if (state.camTween.k >= 1) state.camTween = null;
}
for (const btn of document.querySelectorAll('[data-cam]')) {
  btn.onclick = () => {
    if (state.walking) stopWalk();
    const kind = btn.dataset.cam;
    if (kind === 'top') flyTo([0, 15 * Math.max(1, 1.2 / camera.aspect), 0.01], [0, 0, 0]);
    else if (kind === 'street') flyTo([0, getHeight(0, 4.3) + 0.55, 4.9], [0, getHeight(0, 0) + 0.45, 0]);
    else { const h = homeView(); flyTo(h.pos, h.target); }
  };
}
controls.addEventListener('start', () => { state.camTween = null; });          // grabbing the view cancels a glide

// keep the 3D view clear of the control panel: slide the picture right on wide screens, up on phones
function viewShift() {
  const open = !$('ui').classList.contains('closed'), phone = innerWidth <= 700;
  return { x: open && innerWidth > 900 ? 175 : 0, y: open && phone ? innerHeight * 0.22 : 0 };
}

function homeView() {                                     // far enough away for the whole model to fit
  const o = viewShift(), aspect = (innerWidth - 2 * o.x) / (innerHeight - 2 * o.y), k = Math.max(1.1, 1.5 / aspect) * (o.y ? 1.45 : 1);
  const tall = Math.max(0, metresToWorld(state.MAX_ELEV_M) - 3), f = k * (1 + tall * 0.09);      // step back for a stretched map
  return { pos: [7.2 * f, 5.6 * f, 9.1 * f], target: [0, 0.2 + tall * 0.35, 0] };
}

function updateLayout() {
  const o = viewShift();
  camera.aspect = innerWidth / innerHeight;
  if (o.x || o.y) camera.setViewOffset(innerWidth, innerHeight, -o.x, o.y, innerWidth, innerHeight);
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
$('panelToggle').onclick = () => {
  const closed = $('ui').classList.toggle('closed');
  $('panelToggle').textContent = closed ? 'Show' : 'Hide'; $('panelToggle').setAttribute('aria-expanded', String(!closed));
  updateLayout();
};
{ const h = homeView(); camera.position.set(...h.pos); controls.target.set(...h.target); }
updateLayout();
addEventListener('resize', updateLayout);
