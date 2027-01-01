/* The Shelters section: who can reach one, which are full, and why leaving early matters. */
import { SHELTER_COLOR, SHELTER_DEFAULT_PLACES, SHELTER_M2_PER_PERSON, SIM_WET } from '../config.js';
import { $, css, esc, fmtDist, fmtPeople } from '../utils.js';
import { state } from '../state.js';
import { worldToMetres } from '../logic/grid.js';
import { simDepthAt } from '../logic/flood.js';
import { scenarioPlan, timingTable, waterAt } from '../logic/shelters.js';
import { updateRoute } from './selection.js';

const PARTS = [['reached', css(SHELTER_COLOR), 'Reach a shelter'], ['full', '#2a93d5', 'Turned away, shelters full'],
  ['cut', '#7a3e9d', 'Cut off by flooded roads'], ['none', '#9aa3a7', 'No mapped road to an open shelter']];
let lastKey = '', lastEv = null, chosen = 1;

const scenario = () => state.scenarios[Math.min(chosen, state.scenarios.length - 1)];
const startM = () => state.currentCfg.refLevelM ?? state.MIN_ELEV_M;
const allOff = () => !$('useSchools').checked;
// schools can be switched off as shelters: they then count as closed, and lose their sign
const isOff = (s) => s.kind === 'possible' && allOff();
const withOff = (wet) => wet.map((w, k) => w || isOff(state.shelters[k]));

// called after every change of water; does the work only when something it depends on has changed
export function updateShelters(ev) {
  if (ev) lastEv = ev;
  if (!state.world || !lastEv || !state.scenarios.length) return;
  const sc = scenario(), wetNow = state.simMode
    ? state.shelters.map(s => simDepthAt(s.x, s.z) >= SIM_WET) : waterAt(worldToMetres(state.waterLevel)).shelterWet;
  const bits = (a) => a.map(v => v ? 1 : 0).join('');
  const key = [sc.levelM, bits(lastEv.rFlooded), bits(lastEv.bRisk), bits(wetNow), allOff()].join('|');
  if (key !== lastKey) {
    lastKey = key;
    state.shelterPlan = scenarioPlan(sc.levelM, { ...lastEv, shelterWet: withOff(wetNow) });
    state.shelterPlan.shelters.forEach((s, k) => { s.off = isOff(s); s.wetNow = wetNow[k]; });
    renderNow();
  }
  state.world.shelterSigns.paint(state.shelterPlan.shelters, $('showSigns').checked);
}

// called when the map, the scenarios or the flood rules change
export function refreshShelters() {
  const sel = $('shelterPlan');
  chosen = Math.min(chosen, state.scenarios.length - 1);
  sel.innerHTML = state.scenarios.map((s, i) => '<option value="' + i + '"' + (i === chosen ? ' selected' : '') + '>' + esc(s.name) + '</option>').join('');
  const real = state.currentCfg.kind === 'place', schools = state.shelters.some(s => s.kind === 'possible');
  $('schoolsRow').style.display = schools ? '' : 'none';
  $('shelterNote').innerHTML = !real
    ? 'Both shelters, and how many people fit in them, are made up for this sample map.'
    : '<b>Not official advice.</b> ' + (state.shelters.some(s => s.kind === 'listed') ? '"Listed" means OpenStreetMap calls it an emergency shelter. ' : '') +
      (schools ? 'The other schools are only a guess: nobody has confirmed they are shelters. ' : '') +
      'Places are estimated from the floor area (' + SHELTER_M2_PER_PERSON + ' m&sup2; each), or set to ' + SHELTER_DEFAULT_PLACES + ' when the outline is not mapped. ' +
      'The height data can be metres out, so a shelter shown as dry may not be.';
  lastKey = ''; lastEv = null;                        // the next flood update works everything out again
  renderTiming();
}

let timingHtml = '';
function renderTiming() {
  const sc = scenario();
  if (!sc || !state.shelters.length || !state.buildings.length) { timingHtml = ''; return; }
  const keep = state.shelters;
  state.shelters = keep.filter(s => !isOff(s));
  const rows = timingTable(sc.levelM, startM());
  state.shelters = keep;
  timingHtml = '<h3>When people leave</h3><table><tr><th>Water level</th><th>Reach a shelter</th><th>Cut off</th></tr>' +
    rows.map((r, i) => '<tr><td>' + ['Before it rises', 'Halfway up', 'At its highest'][i] + ' <span class="muted">(' + r.levelM.toFixed(1) + ' m)</span></td><td>' + fmtPeople(r.reached) + '</td><td>' + fmtPeople(r.cut) + '</td></tr>').join('') + '</table>';
}

function renderNow() {
  const box = $('shelterResult'), p = state.shelterPlan, t = p.total;
  if (!state.shelters.length) { box.innerHTML = '<p>No emergency shelters or schools are mapped here.</p>'; return; }
  if (!t.need) { box.innerHTML = '<p>No buildings flood in this scenario, so nobody needs a shelter.</p>' + list(p); return; }
  box.innerHTML = '<div class="riskHead" style="margin-top:8px"><b>' + fmtPeople(t.reached) + '</b> of ' + fmtPeople(t.need) + ' people reach a shelter</div>' +
    '<div class="riskBar">' + PARTS.map(([k, c]) => '<i style="width:' + (t[k] / t.need * 100) + '%;background:' + c + '"></i>').join('') + '</div>' +
    '<div class="riskKey">' + PARTS.map(([k, c, name]) => '<span><i class="swatch" style="background:' + c + '"></i>' + name + ' <b>' + fmtPeople(t[k]) + '</b></span>').join('') + '</div>' +
    timingHtml + list(p);
}

function list(p) {
  const rows = p.shelters.map((s, k) => ({ s, used: p.used[k] })).filter(r => !r.s.off).sort((a, b) => b.used - a.used || b.s.open - a.s.open || (b.s.kind === 'listed') - (a.s.kind === 'listed'));
  if (!rows.length) return '';
  const status = ({ s, used }) => s.wetNow ? 'under water' : s.lost ? 'floods in this scenario' : used >= s.places - 0.5 ? 'full (' + fmtPeople(s.places) + ')' : fmtPeople(used) + ' of ' + fmtPeople(s.places) + ' places';
  return '<h3>Shelters</h3><div id="shelterList">' + rows.map(r => '<div class="shelterRow"><div><span>' + esc(r.s.name) + (r.s.kind === 'listed' ? ' <span class="tag listed">listed</span>' : '') +
    '</span><span class="muted">' + status(r) + '</span></div><div class="riskBar"><i style="width:' + (r.s.open ? r.used / r.s.places * 100 : 0) + '%;background:' + css(SHELTER_COLOR) + '"></i></div></div>').join('') + '</div>';
}

export const groupOf = (index) => state.shelterPlan && state.shelterPlan.groups.find(g => g.id === index);

// the lines about shelter in a building's label
export function shelterHtml(index) {
  const own = state.shelters.find(s => s.building === index && !isOff(s));
  let h = own ? '<br>Possible shelter, room for about ' + fmtPeople(own.places) + ' (estimate)' : '';
  const g = groupOf(index);
  if (!g || !state.shelters.length) return h;
  h += '<br><b>Shelter:</b> ';
  if (g.to.length) {
    h += (g.to.length > 1 ? '<br>' : '') + g.to.map(t => esc(state.shelters[t.shelter].name) + ', ' + fmtDist(t.distM) + ' by dry road' + (g.to.length > 1 || g.left > 0.5 ? ' (' + fmtPeople(t.people) + ' people)' : '')).join('<br>');
    return g.left > 0.5 ? h + '<br><span style="color:#ffd27a">No room for the other ' + fmtPeople(g.left) + '</span>' : h;
  }
  return h + (g.why === 'full' ? '<span style="color:#ffd27a">all within reach are full</span>' : g.why === 'cut' ? '<span style="color:#ff9d9d">cut off by flooded roads</span>' : 'no mapped road to an open one');
}

$('shelterPlan').addEventListener('change', (e) => { chosen = parseInt(e.target.value, 10); renderTiming(); updateShelters(); updateRoute(); });
$('useSchools').addEventListener('change', () => { renderTiming(); updateShelters(); updateRoute(); });
$('showSigns').addEventListener('change', () => updateShelters());
