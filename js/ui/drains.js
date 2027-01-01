/* The Drainage section: how much the drains can carry, how blocked they are, and what difference that makes. */
import { $, clamp, esc, fmtPeople } from '../utils.js';
import { state } from '../state.js';
import { metresToWorld } from '../logic/grid.js';
import { evaluate, summarise } from '../logic/flood.js';
import { applyDrainage, drainRate, overflow, peakLevel } from '../logic/drainage.js';
import { refreshAnalysis } from './flood-display.js';
import { renderScenarioButtons } from './panel.js';
import { refreshTimeline } from './timeline.js';

const fmtRate = (v) => (Math.round(v * 10) / 10) + ' mm';

function controls() {
  const d = state.drains;
  $('drainOn').checked = d.on; $('drainBox').style.display = d.on ? 'block' : 'none';
  $('drainCap').value = String(d.capacity); $('drainCapText').textContent = d.capacity + ' mm of rain an hour';
  $('drainBlock').value = String(d.blocked); $('drainBlockText').textContent = d.blocked + '%';
}

// called when the map, the storms or the drains change
export function renderDrains() {
  controls();
  if (!state.drains.on || !state.tl) { $('drainResult').innerHTML = ''; return; }
  const d = state.drains, now = drainRate(), wet = new Uint8Array(state.N * state.N);
  const cell = (sc, rate) => {
    const m = peakLevel(sc, rate), s = summarise(evaluate(metresToWorld(m), wet)), base = state.currentCfg.refLevelM;
    return '<td><b>' + s.flooded + '</b><br><span class="muted">' + (base != null ? '+' + (m - base).toFixed(1) : m.toFixed(1)) + ' m</span></td>';
  };
  const sc = state.tl.sc, over = overflow(state.tl.series, now), total = state.tl.total;
  const people = (rate) => summarise(evaluate(metresToWorld(peakLevel(sc, rate)), wet)).people;
  $('drainResult').innerHTML =
    '<p>In <b>' + esc(sc.name) + '</b>, the heaviest hour brings ' + fmtRate(Math.max(...state.tl.series)) + '. ' +
    (over.hours ? 'The drains are full for <b>' + over.hours + (over.hours === 1 ? ' hour' : ' hours') + '</b>, and ' + over.mm.toFixed(0) + ' of ' + total.toFixed(0) + ' mm cannot get in.' : 'The drains can take all of it.') +
    ' People at risk: ' + fmtPeople(people(0)) + ' with no drains, <b>' + fmtPeople(people(now)) + '</b> with these.</p>' +
    '<h3>Buildings flooded, and highest water</h3><table><tr><th>Storm</th><th>No drains</th><th>Clean drains</th><th>' + d.blocked + '% blocked</th></tr>' +
    state.scenarios.map(s => '<tr><td>' + esc(s.name) + '</td>' + cell(s, 0) + cell(s, d.capacity) + cell(s, now) + '</tr>').join('') + '</table>';
}

// the drains changed: work out every scenario again, and move the water to match if it was following one
function change() {
  if (!state.world) { controls(); return; }
  const sc = state.scenarios[state.lastScenario];
  const follows = !state.tlMode && !state.simMode && sc && Math.abs(state.targetLevel - metresToWorld(sc.levelM)) < 1e-6;
  applyDrainage();
  renderScenarioButtons();
  if (follows) state.targetLevel = metresToWorld(clamp(sc.levelM, state.MIN_ELEV_M, state.MAX_ELEV_M));
  refreshTimeline();
  refreshAnalysis();
}

export function setDrains(d) { Object.assign(state.drains, d); change(); }

$('drainOn').addEventListener('change', (e) => setDrains({ on: e.target.checked }));
$('drainCap').addEventListener('input', (e) => setDrains({ capacity: parseInt(e.target.value, 10) }));
$('drainBlock').addEventListener('input', (e) => setDrains({ blocked: parseInt(e.target.value, 10) }));
controls();
