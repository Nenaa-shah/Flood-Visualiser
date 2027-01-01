/* Comparing two situations side by side, and snapshots. */
import { $, clamp, esc, fmtPeople } from '../utils.js';
import { state } from '../state.js';
import { metresToWorld, worldToMetres } from '../logic/grid.js';
import { evaluate, evaluateSim, summarise } from '../logic/flood.js';
import { tlBase } from '../logic/storm.js';
import { camera, renderer, scene } from '../scene/stage.js';
import { syncSimVisual, uploadWetTexture } from '../scene/water.js';
import { updateFootprints } from '../scene/buildings.js';
import { paintEv, setWaterLevel, updateFlooding } from './flood-display.js';
import { clockText } from './timeline.js';
import { updateRoute } from './selection.js';

let snapId = 0;
export const cmp = { on: false, A: null, B: null, split: 0.5 };

export function stateList() {                                     // everything you can put on the left or right
  const list = [{ key: 'dry', name: 'Dry (no flood)', mode: 'level', levelM: tlBase() }];
  state.scenarios.forEach((sc, i) => list.push({ key: 's' + i, name: sc.name + ' (' + sc.label + ')', mode: 'level', levelM: sc.levelM }));
  state.snapshots.forEach(sn => list.push({ ...sn, key: 'p' + sn.id }));
  return list;
}

export function fillCompareMenus() {
  const list = stateList();
  for (const [id, fallback] of [['cmpA', 'dry'], ['cmpB', 's' + Math.min(1, state.scenarios.length - 1)]]) {
    const sel = $(id), want = [...sel.options].some(o => o.value === sel.value) ? sel.value : fallback;
    sel.innerHTML = list.map(st => '<option value="' + st.key + '">' + esc(st.name) + '</option>').join('');
    sel.value = list.some(st => st.key === want) ? want : fallback;
  }
  readCompareChoice();
}

export function readCompareChoice() {
  const list = stateList();
  cmp.A = list.find(st => st.key === $('cmpA').value) || list[0];
  cmp.B = list.find(st => st.key === $('cmpB').value) || list[list.length - 1];
  $('wipeA').textContent = 'A: ' + cmp.A.name; $('wipeB').textContent = 'B: ' + cmp.B.name;
  if (cmp.on) updateCompareTable();
}

function summariseState(st) {
  if (st.mode === 'sim') return summarise(evaluateSim(st.d, false));
  const keep = state.flowMode;
  if (st.flow != null) state.flowMode = st.flow;
  const ev = evaluate(metresToWorld(st.levelM), new Uint8Array(state.N * state.N));
  state.flowMode = keep;
  return summarise(ev);
}

function updateCompareTable() {
  const a = summariseState(cmp.A), b = summariseState(cmp.B);
  const row = (label, x, y, fmt = (v) => v) => '<tr><td>' + label + '</td><td>' + fmt(x) + '</td><td>' + fmt(y) + '</td></tr>';
  $('cmpTable').innerHTML = '<table><tr><th></th><th>A</th><th>B</th></tr>' +
    row('Buildings flooded', a.flooded, b.flooded) + row('Severe', a.counts[3], b.counts[3]) +
    row('Critical facilities', a.critical, b.critical) + row('People at risk', a.people, b.people, fmtPeople) +
    row('Road tiles flooded', a.road, b.road) + '</table>';
}

// show one stored situation on the scene (used only while comparing; the live state is restored afterwards)
function paintState(st) {
  const keep = { wl: state.waterLevel, sm: state.simMode, fm: state.flowMode };
  if (st.mode === 'level') {
    state.simMode = false; if (st.flow != null) state.flowMode = st.flow;
    state.waterLevel = metresToWorld(st.levelM);
    state.world.water.visible = true; state.world.simWater.mesh.visible = false; state.world.water.position.y = state.waterLevel;
    paintEv(evaluate(state.waterLevel, state.world.wetMask)); uploadWetTexture(); updateFootprints(true);
  } else {
    state.simMode = true;
    const live = state.world.sim.d; state.world.sim.d = st.d;
    syncSimVisual();
    state.world.water.visible = false; state.world.simWater.mesh.visible = true;
    paintEv(evaluateSim(st.d, false)); updateFootprints(true);
    state.world.sim.d = live;
  }
  state.waterLevel = keep.wl; state.simMode = keep.sm; state.flowMode = keep.fm;
}

export function renderCompare() {
  const W = innerWidth, H = innerHeight, x = Math.round(cmp.split * W);
  renderer.setScissorTest(true);
  renderer.setViewport(0, 0, W, H);
  renderer.setScissor(0, 0, x, H); paintState(cmp.A); renderer.render(scene, camera);
  renderer.setScissor(x, 0, W - x, H); paintState(cmp.B); renderer.render(scene, camera);
  renderer.setScissorTest(false);
}

function placeWipe() {
  const x = cmp.split * innerWidth;
  $('wipe').style.left = x + 'px';
  $('wipeA').style.left = Math.max(10, x - 14 - $('wipeA').offsetWidth) + 'px';
  $('wipeB').style.left = Math.min(innerWidth - $('wipeB').offsetWidth - 10, x + 14) + 'px';
  $('cmpSplit').value = String(Math.round(cmp.split * 100));
}

export function restoreLive() {
  if (!state.world) return;
  if (state.simMode) { syncSimVisual(); state.world.water.visible = false; state.world.simWater.mesh.visible = true; updateFlooding(); }
  else { state.world.water.visible = true; state.world.simWater.mesh.visible = false; setWaterLevel(state.waterLevel); }
  updateRoute();
}

export function setCompare(on) {
  if (on && !state.world) return;
  cmp.on = on;
  $('cmpOn').checked = on;
  $('cmpBox').style.display = on ? 'block' : 'none';
  if (on) $('secCompare').open = true;
  for (const id of ['wipe', 'wipeA', 'wipeB']) $(id).style.display = on ? 'block' : 'none';
  if (on) {
    state.tlPlaying = false; $('tlPlay').innerHTML = '&#9654; Play'; state.rainTarget = 0; state.stormTarget = 0; state.selected = null; $('tip').style.display = 'none';
    fillCompareMenus(); updateCompareTable(); placeWipe();
  } else { renderer.setScissorTest(false); restoreLive(); }
}
$('cmpOn').addEventListener('change', (e) => setCompare(e.target.checked));
$('cmpA').addEventListener('change', readCompareChoice);
$('cmpB').addEventListener('change', readCompareChoice);
$('cmpSplit').addEventListener('input', (e) => { cmp.split = parseInt(e.target.value, 10) / 100; placeWipe(); });
{
  let dragging = false;
  $('wipe').addEventListener('pointerdown', (e) => { dragging = true; $('wipe').setPointerCapture(e.pointerId); e.preventDefault(); });
  $('wipe').addEventListener('pointermove', (e) => { if (dragging) { cmp.split = clamp(e.clientX / innerWidth, 0.03, 0.97); placeWipe(); } });
  $('wipe').addEventListener('pointerup', () => { dragging = false; });
  addEventListener('resize', () => { if (cmp.on) placeWipe(); });
}
$('snapBtn').onclick = () => {
  if (!state.world) return;
  const name = ($('snapName').value.trim() || (state.simMode ? 'Flow sim ' + clockText(state.tlT) : 'Water ' + worldToMetres(state.waterLevel).toFixed(1) + ' m')).slice(0, 40);
  const snap = state.simMode ? { mode: 'sim', d: Float32Array.from(state.world.sim.d), t: state.world.sim.t } : { mode: 'level', levelM: worldToMetres(state.waterLevel), flow: state.flowMode };
  snap.id = ++snapId; snap.name = name;
  state.snapshots.push(snap); if (state.snapshots.length > 6) state.snapshots.shift();
  $('snapName').value = '';
  fillCompareMenus();
  $('cmpB').value = 'p' + snap.id; readCompareChoice();
  $('shareInfo').textContent = 'Saved "' + name + '". Switch on Compare to see it next to another situation.';
};
