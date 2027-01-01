/* CSV and HTML report downloads. */
import { RISK_LEVELS } from '../config.js';
import { $, csvCell, download, esc, safeText } from '../utils.js';
import { state } from '../state.js';
import { metresToWorld, worldToMetres } from '../logic/grid.js';
import { evaluate, summarise } from '../logic/flood.js';
import { camera, renderer, scene } from '../scene/stage.js';

function scenarioEvaluations() {
  return state.scenarios.map(sc => evaluate(metresToWorld(sc.levelM), new Uint8Array(state.N * state.N)));
}

function buildCsv() {
  const evs = scenarioEvaluations();
  const now = evaluate(state.waterLevel, new Uint8Array(state.N * state.N));
  const nowM = worldToMetres(state.waterLevel).toFixed(1);
  const rows = [[
    'Building', 'Type', 'Critical', 'Ground elevation (m)', 'Floods at water level (m)',
    ...state.scenarios.map(sc => sc.name + ' (' + sc.levelM.toFixed(1) + ' m) risk'), 'Current water level ' + nowM + ' m risk',
    ...(state.simMode ? ['Simulated peak depth (m)'] : []),
  ]];
  state.buildings.forEach((b, i) => {
    const u = b.userData;
    rows.push([
      safeText(u.name), u.label, u.critical ? 'yes' : 'no', worldToMetres(u.ground).toFixed(1),
      u.floodsAtM === Infinity ? 'never' : u.floodsAtM.toFixed(1),
      ...evs.map(ev => RISK_LEVELS[ev.bRisk[i]].name), RISK_LEVELS[now.bRisk[i]].name,
      ...(state.simMode ? [(state.simPeak[i] || 0).toFixed(2)] : []),
    ]);
  });
  return rows.map(r => r.map(csvCell).join(',')).join('\n');
}

function buildReport() {
  renderer.render(scene, camera);                                   // draw once so the screenshot is fresh
  const shot = renderer.domElement.toDataURL('image/jpeg', 0.85);
  const evs = scenarioEvaluations();
  const nowEv = evaluate(state.waterLevel, new Uint8Array(state.N * state.N));
  const now = summarise(nowEv);
  const nowM = worldToMetres(state.waterLevel).toFixed(1);

  const scenRows = state.scenarios.map((sc, i) => {
    const s = summarise(evs[i]);
    return '<tr><td>' + esc(sc.name) + '</td><td>' + esc(sc.label) + '</td><td>' + sc.levelM.toFixed(1) + ' m</td><td>' +
      s.flooded + ' / ' + state.buildings.length + '</td><td>' + s.counts[3] + '</td><td>' + s.critical + ' / ' + state.CRITICAL_TOTAL +
      '</td><td>' + s.road + ' / ' + state.roadTiles.length + '</td></tr>';
  }).join('');

  const ranked = state.buildings.map((b, i) => ({ b, i })).sort((p, q) => p.b.userData.floodsAtM - q.b.userData.floodsAtM);
  const bRows = ranked.map(({ b, i }) => {
    const u = b.userData;
    return '<tr><td>' + esc(u.name) + (u.critical ? ' (critical)' : '') + '</td><td>' + worldToMetres(u.ground).toFixed(1) +
      ' m</td><td>' + (u.floodsAtM === Infinity ? 'never' : u.floodsAtM.toFixed(1) + ' m') + '</td>' +
      evs.map(ev => '<td>' + RISK_LEVELS[ev.bRisk[i]].name + '</td>').join('') + '</tr>';
  }).join('');

  const place = state.currentCfg.kind === 'place'
    ? '<p>Area: <b>' + esc(state.currentCfg.name) + '</b>. Elevation data: Terrain Tiles on AWS Open Data. Buildings and roads: &copy; OpenStreetMap contributors.</p>'
    : '<p>Area: <b>sample map</b> (generated terrain).</p>';

  return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Flood risk report</title><style>' +
    'body{font-family:system-ui,sans-serif;max-width:900px;margin:24px auto;padding:0 16px;color:#222;line-height:1.45}' +
    'table{border-collapse:collapse;width:100%;margin:8px 0 18px;font-size:14px}th,td{border:1px solid #ccd;padding:5px 8px;text-align:left}' +
    'th{background:#eef1f8}img{max-width:100%;border:1px solid #ccd;border-radius:6px}.note{background:#fff7e0;padding:10px 12px;border-radius:6px}' +
    '@media print{.note{border:1px solid #999}}</style></' + 'head><body>' +
    '<h1>Flood risk report</h1><p>Generated ' + esc(new Date().toLocaleString()) + '. Flow mode: <b>' + (state.flowMode ? 'on' : 'off') + '</b>.</p>' + place +
    '<h2>View at ' + nowM + ' m water level</h2><img src="' + shot + '" alt="3D view of the flooded area">' +
    '<p>At this level <b>' + now.flooded + ' of ' + state.buildings.length + '</b> buildings are flooded (' + now.counts[3] + ' severe), ' +
    '<b>' + now.critical + ' of ' + state.CRITICAL_TOTAL + '</b> critical facilities are affected and <b>' + now.road + ' of ' + state.roadTiles.length +
    '</b> road tiles are under water.</p>' +
    '<h2>Scenario comparison</h2><table><tr><th>Scenario</th><th>Assumption</th><th>Water level</th><th>Buildings flooded</th>' +
    '<th>Severe</th><th>Critical facilities</th><th>Road tiles</th></tr>' + scenRows + '</table>' +
    '<h2>Buildings, most vulnerable first</h2><table><tr><th>Building</th><th>Ground</th><th>Floods at</th>' +
    state.scenarios.map(sc => '<th>' + esc(sc.name) + '</th>').join('') + '</tr>' + bRows + '</table>' +
    '<h2>How risk is rated</h2><p>A building is flooded when water reaches the ground at its centre. Risk is the share of its real height, in metres, under water: ' +
    'minor under 30 %, serious 30 to 70 %, severe 70 % or more.</p>' +
    '<div class="note"><b>Limitations.</b> This is a learning project. Scenario water levels are assumptions, not forecasts. ' +
    (state.drains.on ? 'Storm levels include drains that carry ' + state.drains.capacity + ' mm of rain an hour and are ' + state.drains.blocked + '% blocked (an assumption). ' : 'Storm drains are not included. ') +
    'Water does not flow over time, and soil, embankments and buildings are not modelled. Elevation data is coarse, ' +
    'and OpenStreetMap coverage varies by place. Do not use it for real decisions.</div>' +
    '</' + 'body></' + 'html>';   // split on purpose: Live Server inserts its own script at the first closing body tag it finds, even inside a string
}
$('csvBtn').onclick = () => download('flood-risk.csv', buildCsv(), 'text/csv');
$('reportBtn').onclick = () => download('flood-risk-report.html', buildReport(), 'text/html');
