/* Starts the app and runs the animation loop. */
import * as THREE from 'three';
import { $, clamp } from './utils.js';
import { state } from './state.js';
import { getHeight, metresToWorld, worldToMetres } from './logic/grid.js';
import { WATER, camera, controls, renderer, scene, sun } from './scene/stage.js';
import { stepWeather } from './scene/weather.js';
import { stepWater } from './ui/flood-display.js';
import { applySimMode, stepSimMode } from './ui/flow-mode.js';
import { seek, stepTimeline } from './ui/timeline.js';
import { stepCamera } from './ui/views.js';
import { goToPlace, goToSample } from './ui/maps.js';
import { buildingAt, updateRoute, updateTip } from './ui/selection.js';
import { updateWalk } from './ui/walk.js';
import { cmp, renderCompare } from './ui/compare.js';
import { applyShareParams, shareUrl } from './ui/share.js';
// these files only connect their buttons to the rest of the app
import './data/rainfall.js';
import './ui/panel.js';
import './ui/map-picker.js';
import './ui/surface.js';
import './ui/report.js';

let slowSum = 0, slowN = 0, saving = 0;
if (new URLSearchParams(location.search).get('debug') === '1') {       // used by automated tests
  window.floodApp = { get buildings() { return state.buildings; }, get roadTiles() { return state.roadTiles; }, get data() { return state.data; },
                      get cfg() { return state.currentCfg; }, pick: (x, y) => { const b = buildingAt(x, y); state.selected = b; updateRoute(); return b && b.userData.name; },
                      get route() { return state.route; }, get tl() { return state.tl; }, seek, stepTimeline, get walking() { return state.walking; }, get cmp() { return cmp; }, get snapshots() { return state.snapshots; }, shareUrl, get footprintCount() { return state.world.footprints ? state.world.footprints.meta.length : 0; }, get sim() { return state.world.sim; }, get simSrc() { return state.simSrc; }, setSim: (on) => { $('simOn').checked = on; state.simMode = on; applySimMode(); }, get peak() { return state.simPeak; },
                      screenOf: (i) => { const u = state.buildings[i].userData; const v = new THREE.Vector3(u.x, u.ground + u.height / 2, u.z).project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }, metresToWorld, worldToMetres, getHeight };
}

function watchSpeed(raw) {
  if (saving > 1 || document.hidden || state.loading || state.simMode || raw > 0.25) return;       // the simulation is slow for other reasons
  slowSum += raw;
  if (++slowN < 90) return;
  if (slowSum / slowN > 1 / 28) {
    if (++saving === 1) renderer.setPixelRatio(1); else sun.castShadow = false;
  }
  slowSum = slowN = 0;
}
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const raw = clock.getDelta(), dt = Math.min(raw, 0.05);
  if (!state.world) return;
  watchSpeed(raw);
  WATER.uTime.value = clock.elapsedTime;
  if (!cmp.on) { if (state.simMode) stepSimMode(dt); else if (!stepTimeline(dt)) stepWater(); }
  stepWeather(dt);
  if (state.walking) updateWalk(dt); else { stepCamera(dt); controls.update(); }
  updateTip();
  if (cmp.on) renderCompare(); else renderer.render(scene, camera);
});
// start: either a place from the address (?lat=..&lon=..&km=..) or the sample map
const params = new URLSearchParams(location.search);
await goToSample();
if (params.get('surface') === 'satellite' || params.get('surface') === 'street') $('surface').value = params.get('surface');
if (params.has('lat') && params.has('lon')) {
  const lat = parseFloat(params.get('lat')), lon = parseFloat(params.get('lon'));
  const km = clamp(parseInt(params.get('km'), 10) || 5, 1, 20);
  if (![...$('widthKm').options].some(o => parseInt(o.value, 10) === km)) {
    const o = document.createElement('option'); o.value = String(km); o.textContent = km + ' km'; $('widthKm').appendChild(o);
  }
  if (Math.abs(lat) <= 80 && Math.abs(lon) <= 180) {
    $('coords').value = lat + ', ' + lon;
    $('widthKm').value = String(km);
    await goToPlace(lat, lon, km);
  }
}
applyShareParams(params);
