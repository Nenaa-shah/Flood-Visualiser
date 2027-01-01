/* Downloads a real place: terrain tiles, OpenStreetMap data and place search. */
import { OVERPASS_URLS, PLACE_GRID, TILE_URL } from '../config.js';
import { clamp } from '../utils.js';
import { C_EARTH, makeFrame, parseOsm, placeScenarios } from '../logic/places.js';

function loadTileImage(z, x, y) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';                    // needed so the canvas can read the pixels
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('could not load terrain tile ' + z + '/' + x + '/' + y));
    img.src = TILE_URL(z, x, y);
  });
}

// Terrarium tiles store elevation in the colour of each pixel: (red * 256 + green + blue / 256) - 32768 metres
async function fetchTerrainGrid(frame, n) {
  const half = frame.wm / 2;
  const toPx = (mx, my, z) => [(mx + C_EARTH / 2) / C_EARTH * 256 * 2 ** z, (C_EARTH / 2 - my) / C_EARTH * 256 * 2 ** z];
  let z = clamp(Math.ceil(Math.log2(n * 1.5 * C_EARTH / (256 * frame.wm))), 0, 14);   // about 1.5 source pixels per grid step
  let range;
  for (;;) {
    const [x0, y0] = toPx(frame.cx - half, frame.cy + half, z), [x1, y1] = toPx(frame.cx + half, frame.cy - half, z);
    range = { tx0: Math.floor(x0 / 256), tx1: Math.floor(x1 / 256), ty0: Math.floor(y0 / 256), ty1: Math.floor(y1 / 256) };
    if ((range.tx1 - range.tx0 + 1) * (range.ty1 - range.ty0 + 1) <= 16 || z === 0) break;
    z--;
  }
  const { tx0, tx1, ty0, ty1 } = range;
  const tilesX = tx1 - tx0 + 1, tilesY = ty1 - ty0 + 1;

  const jobs = [];
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) jobs.push(loadTileImage(z, tx, ty).then(img => ({ img, tx, ty })));
  const tiles = await Promise.all(jobs);

  const W = tilesX * 256, H = tilesY * 256;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;
  for (const t of tiles) ctx.drawImage(t.img, (t.tx - tx0) * 256, (t.ty - ty0) * 256);
  const px = ctx.getImageData(0, 0, W, H).data;
  const mosaic = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) mosaic[i] = px[i * 4] * 256 + px[i * 4 + 1] + px[i * 4 + 2] / 256 - 32768;

  const at = (cx, cy) => mosaic[clamp(cy, 0, H - 1) * W + clamp(cx, 0, W - 1)];
  const grid = [];
  for (let r = 0; r < n; r++) {
    const row = [];
    for (let c = 0; c < n; c++) {
      const mx = frame.cx + (c / (n - 1) - 0.5) * frame.wm;
      const my = frame.cy + (0.5 - r / (n - 1)) * frame.wm;              // row 0 is the north edge
      const [gx, gy] = toPx(mx, my, z);
      const u = gx - tx0 * 256 - 0.5, v = gy - ty0 * 256 - 0.5;           // pixel centres are at +0.5
      const ix = Math.floor(u), iy = Math.floor(v), fx = u - ix, fy = v - iy;
      const top = at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx;
      const bot = at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx;
      row.push(Math.max(-5, top * (1 - fy) + bot * fy));                  // the sea floor is flattened to -5 m
    }
    grid.push(row);
  }
  return { grid, zoom: z, tiles: tiles.length };
}

export async function fetchWithTimeout(url, options, ms) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try { return await fetch(url, { ...options, signal: ctl.signal }); }
  finally { clearTimeout(timer); }
}

async function fetchOsm(frame) {
  const b = frame.bbox();
  const query =
    '[out:json][timeout:25][bbox:' + [b.south, b.west, b.north, b.east].map(v => v.toFixed(6)).join(',') + '];\n' +
    'nwr["amenity"~"^(hospital|clinic|school|college|university|kindergarten)$"];\nout tags center 250;\n' +
    'nwr["emergency"="evacuation_centre"];\nout tags geom 50;\nnwr["amenity"="emergency_shelter"];\nout tags geom 50;\n' +
    'way["building"]["name"~"shelter|evacuation",i];\nout tags geom 50;\n' +
    'way["building"];\nout tags geom 1200;\n' +
    'way["highway"~"^(motorway|trunk|primary|secondary|tertiary)$"];\nout tags geom 500;';
  let lastErr = new Error('no server answered');
  for (const url of OVERPASS_URLS) {
    try {
      const res = await fetchWithTimeout(url, { method: 'POST', body: 'data=' + encodeURIComponent(query) }, 35000);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const json = await res.json();
      return json.elements || [];
    } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

export async function geocode(query) {                      // turns a place name into coordinates (Nominatim, OpenStreetMap)
  const url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=' + encodeURIComponent(query);
  const res = await fetchWithTimeout(url, { headers: { 'Accept': 'application/json' } }, 15000);
  if (!res.ok) throw new Error('search service answered HTTP ' + res.status);
  const list = await res.json();
  if (!Array.isArray(list) || !list.length) return null;
  const lat = parseFloat(list[0].lat), lon = parseFloat(list[0].lon);
  if (!isFinite(lat) || !isFinite(lon)) return null;
  return { lat, lon, label: String(list[0].display_name || query).split(',').slice(0, 2).join(',').trim() };
}

export async function loadPlace(lat, lon, widthKm, setStatus, label) {
  const frame = makeFrame(lat, lon, widthKm * 1000);
  setStatus('Fetching terrain tiles and OpenStreetMap data...', '');
  const [terrain, osm] = await Promise.allSettled([fetchTerrainGrid(frame, PLACE_GRID), fetchOsm(frame)]);
  if (terrain.status !== 'fulfilled') throw new Error('Terrain data could not be loaded (' + terrain.reason.message + ')');

  const grid = terrain.value.grid;
  let lo = Infinity, hi = -Infinity;
  for (const row of grid) for (const v of row) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const minM = Math.floor(lo), maxM = Math.max(Math.ceil(hi), minM + 5);

  // choose a vertical stretch so the land is readable, without making buildings absurdly tall
  const unitsPerM = 10 / frame.widthM;
  const exaggeration = clamp(2.7 / ((maxM - minM) * unitsPerM), 1, Math.max(1, Math.min(20, 0.05 / unitsPerM)));

  let shelters = [], specs = [], roads = [], context = [], osmNote = '', osmTotal = 0;
  if (osm.status === 'fulfilled') {
    const parsed = parseOsm(osm.value, frame);
    specs = parsed.specs; shelters = parsed.shelters; roads = parsed.roads; osmTotal = parsed.total; context = parsed.context;
    if (!specs.length) osmNote = 'No buildings found in OpenStreetMap for this area.';
  } else {
    osmNote = 'Buildings and roads could not be loaded (' + osm.reason.message + '). Showing terrain only. Try again in a minute.';
  }

  const baseM = Math.max(lo, 0);                         // sea level if the area reaches it, otherwise the lowest ground
  const cfg = {
    kind: 'place', name: (label ? label + ' ' : 'Place ') + '(' + lat.toFixed(4) + ', ' + lon.toFixed(4) + ', ' + widthKm + ' km wide)',
    lat, lon, widthKm, widthM: frame.widthM, minM, maxM, exaggeration, data: grid,
    buildingSpecs: specs, shelters, context, roads, roadWidth: 0.12, trees: false,
    scenarios: placeScenarios(baseM, maxM), refLevelM: baseM, refName: lo < 0 ? 'sea level' : 'the lowest ground',
    scenarioNote: 'Scenarios here are assumed water-level rises, not calculated from rainfall.',
    credits: (label ? 'Place search: Nominatim / &copy; OpenStreetMap contributors. ' : '') + 'Elevation: Terrain Tiles on AWS Open Data (<a href="https://registry.opendata.aws/terrain-tiles" target="_blank" rel="noopener">registry.opendata.aws/terrain-tiles</a>). ' +
             'Buildings and roads: &copy; OpenStreetMap contributors.',
  };
  const summary = 'Loaded ' + widthKm + ' km area. Elevation ' + lo.toFixed(0) + ' to ' + hi.toFixed(0) + ' m, ' +
    specs.length + ' buildings drawn (' + osmTotal + ' found), ' + roads.length + ' road segments.';
  return { cfg, summary, osmNote };
}
