/* Scenario buttons, water level slider and view switches. */
import { PALETTES, RISK_LEVELS } from '../config.js';
import { $, chip } from '../utils.js';
import { state } from '../state.js';
import { metresToWorld } from '../logic/grid.js';
import { updateRiskMaterials } from '../scene/buildings.js';
import { ROAD_FLOOD_OBJ } from '../scene/roads.js';
import { refreshAnalysis, setWaterLevel, updateFlooding } from './flood-display.js';
import { resetSim } from './flow-mode.js';
import { fillStormMenu, manualMode, setTimeline } from './timeline.js';
import { fillCompareMenus } from './compare.js';

export function markScenario() {                                // highlight the scenario the water is heading for
  [...$('scenarios').children].forEach((btn, i) => {
    if (!state.scenarios[i]) return;
    btn.setAttribute('aria-pressed', String(state.simMode ? state.tlIndex === i : !state.tlMode && Math.abs(state.targetLevel - metresToWorld(state.scenarios[i].levelM)) < 1e-6 && (!state.drains.on || state.lastScenario === i)));
  });
}

export function renderScenarioButtons() {
  const box = $('scenarios');
  box.innerHTML = '';
  for (const [si, sc] of state.scenarios.entries()) {
    const btn = document.createElement('button');
    btn.textContent = sc.name;
    btn.onclick = () => { if (state.simMode) { setTimeline(si); return; } manualMode(); state.lastScenario = si; state.targetLevel = metresToWorld(sc.levelM); state.rainTarget = sc.drops; state.stormTarget = sc.storm; markScenario(); };
    box.appendChild(btn);
  }
  const reset = document.createElement('button');
  reset.textContent = 'Reset water'; reset.className = 'reset';
  reset.onclick = () => { if (state.simMode) { resetSim(); return; } manualMode(); state.lastScenario = -1; state.targetLevel = 0; state.rainTarget = 0; state.stormTarget = 0; markScenario(); };
  box.appendChild(reset);
  fillStormMenu();
  fillCompareMenus();
}

function renderLegend() {
  $('legend').innerHTML = 'Risk = share of the real building height under water (sample buildings are drawn larger than life): ' +
    chip(RISK_LEVELS[1].color) + 'minor under 30 %, ' + chip(RISK_LEVELS[2].color) + 'serious 30 to 70 %, ' +
    chip(RISK_LEVELS[3].color) + 'severe 70 % or more.';
}

function applyPalette(safe) {
  const p = safe ? PALETTES.safe : PALETTES.normal;
  p.risk.forEach((hex, i) => { RISK_LEVELS[i + 1].color = hex; });
  updateRiskMaterials();
  if (state.world && state.world.footprints) state.world.footprints.dirty = true;
  ROAD_FLOOD_OBJ.setHex(p.roadFlood);
  state.cbMode = safe;
  renderLegend();
  if (state.world) updateFlooding();
}
$('cb').addEventListener('change', (e) => applyPalette(e.target.checked));
$('night').addEventListener('change', (e) => {
  state.night = e.target.checked; state.nightTarget = state.night ? 1 : 0;
});
$('level').addEventListener('input', (e) => {
  manualMode(); state.lastScenario = -1;
  state.targetLevel = parseFloat(e.target.value);             // dragging the slider takes over from a scenario
  state.rainTarget = 0; state.stormTarget = 0;
  setWaterLevel(state.targetLevel);
});
$('flow').addEventListener('change', (e) => { state.flowMode = e.target.checked; refreshAnalysis(); });
renderLegend();
