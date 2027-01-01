/* Shows the current flood: colours the scene and fills in the risk panel. */
import { RISK_LEVELS } from '../config.js';
import { $, chip, clamp, css, esc, fmtPeople } from '../utils.js';
import { state } from '../state.js';
import { cellXZ, getHeight, metresToWorld, worldToMetres } from '../logic/grid.js';
import { computeThresholds, evaluate, evaluateSim, summarise } from '../logic/flood.js';
import { uploadWetTexture } from '../scene/water.js';
import { RISK_MATS, updateFootprints } from '../scene/buildings.js';
import { markScenario } from './panel.js';
import { updateRoute } from './selection.js';
import { renderPastFlood } from './past-flood.js';
import { refreshShelters, updateShelters } from './shelters.js';
import { renderDrains } from './drains.js';

export function placeSourceMarker() {
  if (!state.world || !state.world.srcMarker) return;
  const m = state.world.srcMarker;
  if (state.simSrc < 0) { m.visible = false; $('srcInfo').textContent = 'no suitable spot found'; return; }
  const [x, z] = cellXZ(state.simSrc);
  m.position.set(x, getHeight(x, z) + 0.45, z);
  m.visible = state.simMode;
  $('srcInfo').textContent = '(blue cone)';
}

export function paintEv(ev) {                                    // colour the buildings and roads for one flood state
  state.buildings.forEach((b, i) => {
    const r = ev.bRisk[i];
    const u = b.userData;
    u.wallMat.color.setHex(r ? RISK_LEVELS[r].color : u.baseColor);
    for (const k of ['outline', 'tint', 'badge']) { u[k].visible = r > 0; if (r) u[k].material = RISK_MATS[r][k]; }
  });
  for (const m of state.world.markers) {                        // a pin sits above the risk badge when there is one
    const b = m.userData.building;
    if (b) m.position.y = b.userData.topY + (b.userData.badge.visible ? b.userData.badgeSize * 1.25 : 0.05);
  }
  if (state.world.roads) state.world.roads.paint(ev.rFlooded);
}

export function updateFlooding() {
  const ev = state.simMode ? evaluateSim() : evaluate(state.waterLevel, state.world.wetMask);
  paintEv(ev);
  if (!state.simMode) uploadWetTexture();
  updateFootprints();

  const s = summarise(ev);
  const share = (k) => (state.buildings.length ? s.counts[k] / state.buildings.length * 100 : 0) + '%';
  $('stats').innerHTML =
    '<div class="riskHead"><b>' + s.flooded + '</b> of ' + state.buildings.length + ' buildings flooded</div>' +
    '<div class="riskBar">' + [3, 2, 1].map(k => '<i style="width:' + share(k) + ';background:' + css(RISK_LEVELS[k].color) + '"></i>').join('') + '</div>' +
    '<div class="riskKey">' + [3, 2, 1].map(k => '<span>' + chip(RISK_LEVELS[k].color) + RISK_LEVELS[k].name + ' <b>' + s.counts[k] + '</b></span>').join('') + '</div>' +
    '<div class="facts"><div><b>' + s.critical + ' / ' + state.CRITICAL_TOTAL + '</b><span>schools and hospitals flooded</span></div>' +
    '<div><b>' + s.road + ' / ' + state.roadTiles.length + '</b><span>road tiles flooded</span></div>' +
    '<div><b>~' + fmtPeople(s.people) + '</b><span>of ' + fmtPeople(state.TOTAL_PEOPLE) + ' people at risk</span></div></div>';
  markScenario();
  state.lastRFlooded = ev.rFlooded;
  updateShelters(ev);
  updateRoute();
}

export function setWaterLevel(h) {
  state.waterLevel = h;
  state.world.water.position.y = h;
  $('level').value = h;
  const m = worldToMetres(h);
  $('levelText').textContent = m.toFixed(1) + ' m';
  $('refText').textContent = state.currentCfg && state.currentCfg.refLevelM != null
    ? '(' + (m >= state.currentCfg.refLevelM ? '+' : '') + (m - state.currentCfg.refLevelM).toFixed(1) + ' m above ' + state.currentCfg.refName + ')'
    : 'above sea level';
  updateFlooding();
}

export function stepWater() {
  const diff = state.targetLevel - state.waterLevel;
  if (Math.abs(diff) > 0.002) setWaterLevel(state.waterLevel + diff * 0.04);
  else if (diff !== 0) setWaterLevel(state.targetLevel);
}

export function refreshAnalysis() {
  computeThresholds();

  const tmp = new Uint8Array(state.N * state.N);
  const evs = state.scenarios.map(sc => evaluate(metresToWorld(sc.levelM), tmp));
  let rows = '';
  state.scenarios.forEach((sc, i) => {
    const s = summarise(evs[i]);
    rows += '<tr><td>' + esc(sc.name) + '<br><span class="muted">' + esc(sc.label) + '</span></td>' +
      '<td>' + s.flooded + '/' + state.buildings.length + '</td><td>' + s.counts[3] + '</td>' +
      '<td>' + s.critical + '/' + state.CRITICAL_TOTAL + '</td><td>' + s.road + '/' + state.roadTiles.length + '</td><td>' + fmtPeople(s.people) + '</td></tr>';
  });
  $('compare').innerHTML =
    '<table><tr><th>Scenario</th><th>Flooded</th><th>Severe</th><th>Critical</th><th>Road</th><th>People</th></tr>' + rows + '</table>';

  const ranked = state.buildings.map((b, i) => ({ b, i })).sort((p, q) => p.b.userData.floodsAtM - q.b.userData.floodsAtM);
  let html = '<ol>';
  for (const { b, i } of ranked.slice(0, 5)) {
    const u = b.userData;
    const first = state.scenarios.findIndex((sc, k) => evs[k].bRisk[i] > 0);
    html += '<li><b>' + esc(u.name) + '</b> ' + (u.critical ? '<span class="tag">critical</span> ' : '') +
      '<br><span class="muted">' + (u.floodsAtM === Infinity ? 'does not flood on this map'
        : 'floods at ' + u.floodsAtM.toFixed(1) + ' m' + (first >= 0 ? ', first in ' + esc(state.scenarios[first].name) : ', above all scenarios')) +
      ' &middot; about ' + fmtPeople(u.people) + ' people</span></li>';
  }
  $('vulnerable').innerHTML = state.buildings.length ? html + '</ol>' : '<span class="muted">No buildings on this map.</span>';
  state.world.markers.forEach((m, i) => {
    const r = ranked[i];
    m.visible = !!r && r.b.userData.floodsAtM !== Infinity;
    m.userData.building = m.visible ? r.b : null;
    if (m.visible) { const u = r.b.userData; m.position.set(u.x, u.topY, u.z); m.scale.setScalar(clamp(u.badgeSize * 1.25, 0.24, 0.42)); }
  });
  renderPastFlood();
  refreshShelters();
  renderDrains();

  updateFlooding();
}
