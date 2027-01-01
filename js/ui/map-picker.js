/* The "Pick on map" window. Leaflet is only downloaded when you open it. */
import { LEAFLET_CSS, LEAFLET_JS } from '../config.js';
import { $, clamp } from '../utils.js';
import { state } from '../state.js';
import { makeFrame, parseCoordinates } from '../logic/places.js';
import { geocode } from '../data/load-place.js';
import { goToPlace } from './maps.js';

let leafletReady = null;
const pick = { map: null, marker: null, rect: null, lat: null, lon: null };

function loadLeaflet() {
  if (window.L) return Promise.resolve();
  if (!leafletReady) leafletReady = new Promise((resolve, reject) => {
    const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = LEAFLET_CSS; document.head.appendChild(link);
    const sc = document.createElement('script'); sc.src = LEAFLET_JS;
    sc.onload = resolve;
    sc.onerror = () => { leafletReady = null; reject(new Error('the map library could not be downloaded')); };
    document.head.appendChild(sc);
  });
  return leafletReady;
}

function drawPick() {
  if (pick.lat == null) return;
  const km = parseInt($('pickWidth').value, 10);
  $('pickWidthText').textContent = km + ' km';
  const b = makeFrame(pick.lat, pick.lon, km * 1000).bbox(), bounds = [[b.south, b.west], [b.north, b.east]];
  if (!pick.rect) pick.rect = L.rectangle(bounds, { color: '#d6471f', weight: 2, fillOpacity: 0.12 }).addTo(pick.map);
  else pick.rect.setBounds(bounds);
  if (!pick.marker) {
    pick.marker = L.marker([pick.lat, pick.lon], { draggable: true }).addTo(pick.map);
    pick.marker.on('dragend', () => { const p = pick.marker.getLatLng(); setPin(p.lat, p.lng); });
  } else pick.marker.setLatLng([pick.lat, pick.lon]);
  $('pickInfo').textContent = pick.lat.toFixed(4) + ', ' + pick.lon.toFixed(4) + ' (' + km + ' km wide)';
  $('pickInfo').className = '';
  $('pickUse').disabled = false;
}

function setPin(lat, lon) {
  if (Math.abs(lat) > 80) { $('pickInfo').textContent = 'Too close to the poles for this map. Pick somewhere else.'; $('pickInfo').className = 'bad'; return; }
  pick.lat = lat; pick.lon = ((lon + 540) % 360) - 180;                  // keep the longitude in -180..180 when the map is dragged around the world
  drawPick();
}

async function openPicker() {
  $('mapModal').style.display = 'block';
  try { await loadLeaflet(); }
  catch (err) { $('pickInfo').textContent = 'Could not open the map: ' + err.message + '. Type coordinates or a city instead.'; $('pickInfo').className = 'bad'; return; }
  if (!pick.map) {
    pick.map = L.map('pickMap', { worldCopyJump: true }).setView([20, 10], 2);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '&copy; OpenStreetMap contributors' }).addTo(pick.map);
    pick.map.on('click', (e) => setPin(e.latlng.lat, e.latlng.lng));
  }
  const c = parseCoordinates($('coords').value) || (state.currentCfg && state.currentCfg.kind === 'place' ? { lat: state.currentCfg.lat, lon: state.currentCfg.lon } : null);
  if (c) {
    const km = parseInt($('widthKm').value, 10) || 5;
    $('pickWidth').value = String(clamp(km, 1, 20));
    pick.map.setView([c.lat, c.lon], km <= 5 ? 12 : km <= 10 ? 11 : 10);
    setPin(c.lat, c.lon);
  }
  setTimeout(() => pick.map.invalidateSize(), 50);
}

function closePicker() { $('mapModal').style.display = 'none'; }
$('pickBtn').onclick = openPicker;
$('pickCancel').onclick = closePicker;
$('pickWidth').addEventListener('input', drawPick);
$('pickUse').onclick = () => {
  if (pick.lat == null) return;
  const km = parseInt($('pickWidth').value, 10), sel = $('widthKm');
  if (![...sel.options].some(o => parseInt(o.value, 10) === km)) {          // add a custom width such as 7 km to the menu
    const o = document.createElement('option'); o.value = String(km); o.textContent = km + ' km';
    const after = [...sel.options].find(x => parseInt(x.value, 10) > km);
    sel.insertBefore(o, after || null);
  }
  sel.value = String(km);
  $('coords').value = pick.lat.toFixed(4) + ', ' + pick.lon.toFixed(4);
  closePicker();
  goToPlace(pick.lat, pick.lon, km);
};

async function pickSearch() {
  const text = $('pickSearch').value.trim();
  if (!text || !pick.map) return;
  $('pickInfo').textContent = 'Searching...'; $('pickInfo').className = 'muted';
  try {
    const hit = await geocode(text);
    if (!hit) { $('pickInfo').textContent = 'No place found for "' + text + '".'; $('pickInfo').className = 'bad'; return; }
    pick.map.setView([hit.lat, hit.lon], 12);
    setPin(hit.lat, hit.lon);
  } catch (err) { $('pickInfo').textContent = 'Search failed: ' + err.message; $('pickInfo').className = 'bad'; }
}
$('pickSearchBtn').onclick = pickSearch;
$('pickSearch').addEventListener('keydown', (e) => { if (e.key === 'Enter') pickSearch(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('mapModal').style.display === 'block') closePicker(); });
