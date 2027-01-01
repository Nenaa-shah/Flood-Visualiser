/* Switching between the sample map and real places. */
import { SAMPLE_URL } from '../config.js';
import { $, clamp, esc, showFatal } from '../utils.js';
import { state } from '../state.js';
import { metresToWorld, worldToMetres } from '../logic/grid.js';
import { parseCoordinates } from '../logic/places.js';
import { buildWorld } from '../scene/world.js';
import { sampleConfig } from '../data/sample-map.js';
import { geocode, loadPlace } from '../data/load-place.js';
import { setWaterLevel } from './flood-display.js';

// switching map or changing the stretch rebuilds the scene but keeps the water level in metres
export function showMap(cfg, keepLevelM) {
  if (keepLevelM == null) state.lastScenario = -1;
  buildWorld(cfg);
  const level = keepLevelM == null ? 0 : metresToWorld(clamp(keepLevelM, state.MIN_ELEV_M, state.MAX_ELEV_M));
  state.targetLevel = level;
  setWaterLevel(level);
}
$('exag').addEventListener('input', (e) => {
  if (!state.currentCfg) return;
  const keep = worldToMetres(state.targetLevel);
  showMap({ ...state.currentCfg, exaggeration: parseFloat(e.target.value) }, keep);
});
const placeStatus = $('placeStatus');

function setStatus(text, cls) { placeStatus.className = cls || 'muted'; placeStatus.textContent = text; }

export async function goToSample() {
  if (state.loading) return;
  state.loading = true;
  try {
    showMap(await sampleConfig(), null);
    setStatus('Showing the sample map.', 'muted');
    history.replaceState(null, '', location.pathname);
  } catch (err) {
    showFatal('<b>Could not load ' + SAMPLE_URL + '.</b><br><br>Open this page through a web server (VS Code Live Server or GitHub Pages) ' +
              'and keep ' + SAMPLE_URL + ' in the same folder as index.html.<br><br><span style="color:#888;font-size:13px">' + esc(err) + '</span>');
    throw err;
  } finally { state.loading = false; }
}

export async function goToPlace(lat, lon, widthKm, label) {
  if (state.loading) return;
  state.loading = true;
  $('loadPlace').disabled = true; $('loadSample').disabled = true;
  try {
    const { cfg, summary, osmNote } = await loadPlace(lat, lon, widthKm, setStatus, label);
    showMap(cfg, null);
    setStatus(summary + (osmNote ? ' ' + osmNote : ''), osmNote ? 'warn' : 'muted');
    history.replaceState(null, '', '?lat=' + lat + '&lon=' + lon + '&km=' + widthKm);
  } catch (err) {
    setStatus('Could not load that place: ' + err.message + '. The previous map is still shown.', 'bad');
  } finally {
    state.loading = false;
    $('loadPlace').disabled = false; $('loadSample').disabled = false;
  }
}
$('loadPlace').onclick = async () => {
  const text = $('coords').value.trim();
  const km = parseInt($('widthKm').value, 10);
  if (!text) { setStatus('Type a city name or "latitude, longitude".', 'bad'); return; }
  const c = parseCoordinates(text);
  if (c) { goToPlace(c.lat, c.lon, km); return; }
  if (/^[-+\d.,;\s°]+$/.test(text)) { setStatus('Coordinates must look like 13.0827, 80.2707 (latitude within 80 degrees).', 'bad'); return; }
  $('loadPlace').disabled = true;
  setStatus('Searching for "' + text + '"...', '');
  try {
    const hit = await geocode(text);
    if (!hit) { setStatus('No place found for "' + text + '". Try adding the country, or type coordinates.', 'bad'); return; }
    if (Math.abs(hit.lat) > 80) { setStatus('That place is too close to the poles for this map.', 'bad'); return; }
    $('coords').value = hit.lat.toFixed(4) + ', ' + hit.lon.toFixed(4);
    $('loadPlace').disabled = false;
    await goToPlace(hit.lat, hit.lon, km, hit.label);
  } catch (err) {
    setStatus('Place search failed: ' + err.message + '. You can still type coordinates.', 'bad');
  } finally { $('loadPlace').disabled = false; }
};
for (const a of document.querySelectorAll('a.ex')) a.onclick = (e) => { e.preventDefault(); $('coords').value = a.textContent; $('loadPlace').click(); };
$('coords').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('loadPlace').click(); });
$('loadSample').onclick = goToSample;
