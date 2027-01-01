/* Running the flowing water simulation, and its controls. */
import { TL_HOURS } from '../config.js';
import { $, clamp } from '../utils.js';
import { state } from '../state.js';
import { cellOf } from '../logic/grid.js';
import { rainAtT, riverQ } from '../logic/storm.js';
import { drainRate } from '../logic/drainage.js';
import { camera, renderer } from '../scene/stage.js';
import { syncSimVisual } from '../scene/water.js';
import { placeSourceMarker, setWaterLevel, updateFlooding } from './flood-display.js';
import { updateTimelineText } from './timeline.js';
import { pointer, raycaster } from './selection.js';

let simFrame = 0, placingSource = false;

export function resetSim() {
  if (!state.world || !state.world.sim) return;
  state.world.sim.reset();
  state.simPeak = new Float32Array(state.buildings.length);
  state.simTarget = 0; state.tlT = 0; state.tlPlaying = false;
  $('tlPlay').innerHTML = '&#9654; Play'; $('tlSlider').value = '0';
  if (state.simMode) { syncSimVisual(); updateFlooding(); if (state.tl) updateTimelineText(); }
}

export function applySimMode() {
  if (!state.world) return;
  state.world.water.visible = !state.simMode;
  state.world.simWater.mesh.visible = state.simMode;
  if (state.world.srcMarker) state.world.srcMarker.visible = state.simMode && state.simSrc >= 0;
  $('simBox').style.display = state.simMode ? 'block' : 'none';
  $('level').disabled = state.simMode;
  $('simStats').innerHTML = '';
  state.tlMode = false;
  if (state.simMode) $('secTimeline').open = $('secModel').open = true;      // that is where you press Play
  if (state.simMode) { state.rainTarget = 0; state.stormTarget = 0; resetSim(); }
  else { state.simPeak = new Float32Array(state.buildings.length); setWaterLevel(state.waterLevel); }
}

export function stepSimMode(dt) {
  if (!state.tl || !state.world.sim) return;
  const sim = state.world.sim, END = TL_HOURS * 3600;
  if (state.tlPlaying) state.simTarget = Math.min(END, state.simTarget + dt * state.tlSpeed * 3600);
  let moved = false;
  if (sim.t < state.simTarget) {
    const t0 = performance.now(), budget = state.tlPlaying ? 9 : 30;
    while (sim.t < state.simTarget && performance.now() - t0 < budget) {
      const hr = Math.min(TL_HOURS - 1, Math.floor(sim.t / 3600));
      sim.step(Math.min(sim.suggestDt(), state.simTarget - sim.t + 1e-6), state.tl.series[hr] * state.simRainMul / 1000 / 3600, state.simSrc, riverQ(sim.t), drainRate() / 1000 / 3600);
      moved = true;
    }
    if (state.tlPlaying && sim.t < state.simTarget - 120) state.simTarget = sim.t;   // the computer cannot keep up: run slower instead of skipping
  }
  if (state.tlPlaying && sim.t >= END - 1) { state.tlPlaying = false; $('tlPlay').innerHTML = '&#9654; Replay'; }
  state.tlT = sim.t / 3600;
  if (moved) { syncSimVisual(); if (state.tlPlaying) $('tlSlider').value = String(state.tlT); }
  const i = clamp(rainAtT(Math.min(state.tlT, TL_HOURS - 1e-6)) * state.simRainMul / 10, 0, 1);
  state.rainTarget = i * 3600; state.stormTarget = i > 0.02 ? 0.25 + 0.75 * i : 0;
  if (moved && (++simFrame % 4 === 0 || !state.tlPlaying)) {
    updateFlooding();
    const st = sim.stats();
    const gone = state.drains.on ? '<br>Carried away by drains so far: <b>' + Math.round(sim.drained / 1000).toLocaleString('en-US') + ' thousand m&sup3;</b>' : '';
    $('simStats').innerHTML = 'Flowing water: deepest <b>' + st.maxD.toFixed(1) + ' m</b>, flooded land <b>' + st.areaKm2.toFixed(1) +
      ' km&sup2;</b>, river now <b>' + riverQ(sim.t).toFixed(0) + ' m&sup3;/s</b>.' +
      (sim.t < state.simTarget - 1 && !state.tlPlaying ? ' Catching up...' : '') + gone;
  }
  if (moved) updateTimelineText();
}
// ---- flood model controls ----
$('simOn').addEventListener('change', (e) => { state.simMode = e.target.checked; applySimMode(); });
$('simQ').addEventListener('input', (e) => { state.simQ = parseFloat(e.target.value); $('simQText').innerHTML = state.simQ + ' m&sup3;/s'; resetSim(); });
$('simRain').addEventListener('input', (e) => { state.simRainMul = parseFloat(e.target.value); $('simRainText').textContent = state.simRainMul + 'x'; resetSim(); });
$('srcBtn').onclick = () => {
  placingSource = !placingSource;
  $('srcBtn').textContent = placingSource ? 'Click the terrain...' : 'Move river inflow';
};
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!placingSource || !state.downAt || Math.hypot(e.clientX - state.downAt[0], e.clientY - state.downAt[1]) > 5) return;
  pointer.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObject(state.world.terrain)[0];
  if (!hit) return;
  state.simSrc = cellOf(hit.point.x, hit.point.z);
  placingSource = false; $('srcBtn').textContent = 'Move river inflow';
  placeSourceMarker(); resetSim();
});
