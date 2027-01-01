/* The "Check against a real flood" section: Venice, November 2019. */
import { $, clamp, esc } from '../utils.js';
import { state } from '../state.js';
import { metresToWorld } from '../logic/grid.js';
import { makeFrame } from '../logic/places.js';
import { compareFlood, tideToMetres } from '../logic/past-flood.js';
import { VENICE_2019 as FLOOD } from '../data/venice-2019.js';
import { VENICE_STREETS } from '../data/venice-streets.js';
import { goToPlace } from './maps.js';
import { manualMode } from './timeline.js';

const REAL = '#2a78b8', MODEL = '#c2571a', W = 308, H = 170, L = 38, R = 8, T = 16, B = 22;
const px = (cm) => L + (cm - 90) / 110 * (W - L - R), py = (pct) => T + (1 - pct / 100) * (H - T - B);
const pct = (v) => Math.round(v) + '%';

const onVenice = () => state.currentCfg && state.currentCfg.kind === 'place' && state.currentCfg.widthKm === FLOOD.km &&
  Math.abs(state.currentCfg.lat - FLOOD.lat) < 1e-4 && Math.abs(state.currentCfg.lon - FLOOD.lon) < 1e-4;

function chart(c) {
  const line = (key, colour) => '<polyline fill="none" stroke="' + colour + '" stroke-width="2" stroke-linejoin="round" points="' +
    c.rows.map(r => px(r.cm).toFixed(1) + ',' + py(r[key]).toFixed(1)).join(' ') + '"/>';
  const grid = [0, 50, 100].map(v => '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + py(v) + '" y2="' + py(v) + '" stroke="#dfe3e2"/>' +
    '<text x="' + (L - 4) + '" y="' + (py(v) + 4) + '" text-anchor="end">' + v + '%</text>').join('');
  const xs = [100, 125, 150, 175, 200].map(v => '<text x="' + px(v) + '" y="' + (H - 6) + '" text-anchor="' + (v === 200 ? 'end' : 'middle') + '">' + v + (v === 200 ? ' cm' : '') + '</text>').join('');
  const p = px(FLOOD.peakCm);
  return '<svg id="pastChart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Share of Venice\'s streets under water at each tide level, real and in this model. The table below has every value.">' +
    grid + xs + '<line x1="' + p + '" x2="' + p + '" y1="' + T + '" y2="' + py(0) + '" stroke="#5b6872" stroke-dasharray="3 3"/>' +
    '<text x="' + (p - 4) + '" y="' + (T - 5) + '" text-anchor="middle">12 Nov 2019</text>' + line('real', REAL) + line('model', MODEL) +
    '<g id="pastHover" visibility="hidden"><line y1="' + T + '" y2="' + py(0) + '" stroke="#1d2b36"/>' +
    '<circle r="4" fill="' + REAL + '" stroke="#fbfaf7" stroke-width="2"/><circle r="4" fill="' + MODEL + '" stroke="#fbfaf7" stroke-width="2"/></g></svg>';
}

function wireHover(rows) {
  const svg = $('pastChart'), g = $('pastHover'), [line, a, b] = g.children;
  const hint = 'Point at the chart to read a value.';
  $('pastRead').textContent = hint;
  svg.onpointermove = svg.onpointerdown = (e) => {
    const box = svg.getBoundingClientRect(), cm = 90 + ((e.clientX - box.left) / box.width * W - L) / (W - L - R) * 110;
    const r = rows[clamp(Math.round((cm - 90) / 10), 0, rows.length - 1)], x = px(r.cm);
    line.setAttribute('x1', x); line.setAttribute('x2', x);
    a.setAttribute('cx', x); a.setAttribute('cy', py(r.real)); b.setAttribute('cx', x); b.setAttribute('cy', py(r.model));
    g.setAttribute('visibility', 'visible');
    $('pastRead').textContent = 'Tide ' + r.cm + ' cm: real ' + pct(r.real) + ', model ' + pct(r.model);
  };
  svg.onpointerleave = () => { g.setAttribute('visibility', 'hidden'); $('pastRead').textContent = hint; };
}

// called whenever the map or the flood rules change
export function renderPastFlood() {
  const box = $('pastResult');
  if (!onVenice()) { box.innerHTML = ''; $('pastBtn').textContent = 'Run the Venice 2019 flood'; return; }
  $('pastBtn').textContent = 'Show the 189 cm peak';
  const frame = makeFrame(FLOOD.lat, FLOOD.lon, FLOOD.km * 1000);
  const c = compareFlood(FLOOD, VENICE_STREETS.map(([lat, lon]) => frame.toScene(lat, lon)));
  const key = (colour) => '<i style="background:' + colour + '"></i>';
  box.innerHTML =
    '<div class="pastScore"><div><b>' + FLOOD.realShare + '%</b>' + key(REAL) + 'of the historic centre really flooded</div>' +
    '<div><b>' + pct(c.peakModel) + '</b>' + key(MODEL) + 'of its streets flood in this model</div></div>' +
    '<p><b>The model gets this flood badly wrong.</b> The main cause is the height data. It comes from a scan of surfaces, which seems to include rooftops, so it puts a typical street at ' +
    c.modelMedianM.toFixed(1) + ' m. The real figure is about ' + c.realMedianM.toFixed(1) + ' m.</p>' +
    '<div class="pastKey"><span>' + key(REAL) + 'Real</span><span>' + key(MODEL) + 'This model</span></div>' +
    '<div class="muted">Share of streets under water at each tide level</div>' + chart(c) + '<div id="pastRead" class="muted"></div>' +
    '<p>Lowering the whole map by ' + c.tooHighM.toFixed(1) + ' m would not fix it: a 110 cm tide would then flood ' + pct(c.shifted110) + ' of streets, not 12%. It needs a survey of the ground itself.</p>' +
    '<details><summary>All values</summary><table><tr><th>Tide</th><th>Real</th><th>Model</th></tr>' +
    c.rows.map(r => '<tr><td>' + r.cm + ' cm</td><td>' + pct(r.real) + '</td><td>' + pct(r.model) + '</td></tr>').join('') + '</table></details>' +
    '<details><summary>How this was compared, and sources</summary>' +
    '<p>The model was checked at ' + VENICE_STREETS.length.toLocaleString('en-US') + ' points along the walkways of the six historic districts. The real percentages were worked out by the city from surveyed ground heights, not counted that night.</p>' +
    '<p>Venice measures tides from a mark 23 cm below the zero used for land heights, so 189 cm becomes ' + c.peakM.toFixed(2) + ' m here. The height data may use a slightly different zero, but the gap is far too big for that to explain.</p>' +
    '<ul style="margin:0;padding-left:18px">' + FLOOD.sources.map(([name, url]) => '<li><a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(name) + '</a></li>').join('') + '</ul></details>';
  wireHover(c.rows);
}

$('pastBtn').onclick = async () => {
  if (state.loading) return;
  $('pastInfo').textContent = '';
  if (!onVenice()) {
    $('pastBtn').disabled = true; $('pastInfo').textContent = 'Loading Venice. This can take up to half a minute.';
    try { await goToPlace(FLOOD.lat, FLOOD.lon, FLOOD.km, 'Venice'); } finally { $('pastBtn').disabled = false; }
    $('pastInfo').textContent = onVenice() ? '' : 'Venice could not be loaded. Check your internet connection and try again.';
    if (!onVenice()) return;
  }
  if ($('simOn').checked) $('simOn').click();                        // this check uses a water level, not the simulation
  if ($('cmpOn').checked) $('cmpOn').click();
  manualMode();
  state.targetLevel = metresToWorld(tideToMetres(FLOOD.peakCm, FLOOD.zeroOffsetCm));   // the water rises to the peak
};
