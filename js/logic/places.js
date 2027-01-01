/* Map projection, and turning OpenStreetMap data into buildings and roads.
   No drawing here, so it can be tested without a browser. */
import { BUILDING_TYPES, MAX_BUILDING_SYMBOLS, PLACE_SCENARIOS } from '../config.js';
import { clamp, seededRandom } from '../utils.js';
import { isListedShelter, outlineArea, placesFromArea } from './shelters.js';

const R_EARTH = 6378137;
export const C_EARTH = 2 * Math.PI * R_EARTH;
const mercX = (lon) => R_EARTH * lon * Math.PI / 180;
const mercY = (lat) => R_EARTH * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360));
const invLon = (mx) => mx / R_EARTH * 180 / Math.PI;
const invLat = (my) => (2 * Math.atan(Math.exp(my / R_EARTH)) - Math.PI / 2) * 180 / Math.PI;

// a square area around a point, and how to convert latitude/longitude into scene units (-5..5)
export function makeFrame(lat0, lon0, widthM) {
  const cx = mercX(lon0), cy = mercY(lat0);
  const wm = widthM / Math.cos(lat0 * Math.PI / 180);          // width in web-mercator metres
  return {
    lat0, lon0, widthM, cx, cy, wm,
    toScene(lat, lon) { return [(mercX(lon) - cx) / wm * 10, -(mercY(lat) - cy) / wm * 10]; },
    bbox() { const h = wm / 2; return { south: invLat(cy - h), north: invLat(cy + h), west: invLon(cx - h), east: invLon(cx + h) }; },
  };
}

export function classify(tags) {
  const am = tags.amenity, bd = tags.building;
  if (am === 'hospital' || am === 'clinic' || bd === 'hospital') return 'hospital';
  if (['school', 'college', 'university', 'kindergarten'].includes(am) || ['school', 'kindergarten', 'university', 'college'].includes(bd)) return 'school';
  if (tags.shop || ['retail', 'commercial', 'supermarket', 'kiosk'].includes(bd)) return 'shop';
  return 'house';
}

export function heightMetres(tags, type) {
  const h = parseFloat(tags.height);
  if (h > 0) return clamp(h, 3, 100);
  const levels = parseFloat(tags['building:levels']);
  if (levels > 0) return clamp(levels * 3.2 + 1, 3, 100);
  return BUILDING_TYPES[type].defaultHeightM;
}

function peopleFor(type, tags) {
  const lv = parseFloat(tags['building:levels']);
  if (type === 'house') return lv >= 3 ? Math.round(lv * 6) : BUILDING_TYPES.house.residents;     // tall block = flats
  return BUILDING_TYPES[type].residents;
}

export function parseOsm(elements, frame) {
  const crit = [], plain = [], roads = [], listed = [], seen = new Set(), polyById = new Map();
  for (const el of elements) {                              // building outlines, in scene units
    if (el.type === 'way' && el.tags && el.tags.building && Array.isArray(el.geometry) && el.geometry.length >= 4) {
      const pts = el.geometry.map(p => frame.toScene(p.lat, p.lon));
      if (pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop();
      if (pts.length >= 3) polyById.set(el.type + el.id, pts);
    }
  }
  for (const el of elements) {
    const tags = el.tags || {};
    if (el.type === 'way' && tags.highway && Array.isArray(el.geometry)) {
      roads.push(el.geometry.map(p => frame.toScene(p.lat, p.lon)));
      continue;
    }
    let c = el.type === 'node' ? { lat: el.lat, lon: el.lon } : el.center;
    if (!c && Array.isArray(el.geometry) && el.geometry.length) {
      c = { lat: el.geometry.reduce((a, p) => a + p.lat, 0) / el.geometry.length, lon: el.geometry.reduce((a, p) => a + p.lon, 0) / el.geometry.length };
    }
    if (!c || typeof c.lat !== 'number' || typeof c.lon !== 'number') continue;
    const key = el.type + el.id;
    if (seen.has(key)) continue;
    seen.add(key);
    let [x, z] = frame.toScene(c.lat, c.lon);
    const poly = polyById.get(key) || null;
    if (poly) { x = poly.reduce((a, p) => a + p[0], 0) / poly.length; z = poly.reduce((a, p) => a + p[1], 0) / poly.length; }
    if (Math.abs(x) > 4.85 || Math.abs(z) > 4.85) continue;
    if (isListedShelter(tags)) {
      listed.push({ kind: 'listed', x, z, name: (tags.name || 'Evacuation centre').trim().slice(0, 40), places: placesFromArea(poly ? outlineArea(poly, frame.widthM / 10) : 0) });
      if (!tags.building && classify(tags) === 'house') continue;      // a point on the map, not a building
    }
    const type = classify(tags);
    const item = { type, x, z, tags, poly, heightM: heightMetres(tags, type), size: BUILDING_TYPES[type].placeSize, people: peopleFor(type, tags),
                   name: typeof tags.name === 'string' && tags.name.trim() ? tags.name.trim().slice(0, 40) : '' };
    (BUILDING_TYPES[type].critical ? crit : plain).push(item);
  }

  const chosen = [];
  const tooClose = (it, d) => chosen.some(o => Math.hypot(o.x - it.x, o.z - it.z) < d);
  for (const it of crit) if (chosen.length < 40 && !tooClose(it, 0.15)) chosen.push(it);   // schools and hospitals first
  const rand = seededRandom(7);
  for (let i = plain.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [plain[i], plain[j]] = [plain[j], plain[i]]; }
  for (const it of plain) {
    if (chosen.length >= MAX_BUILDING_SYMBOLS) break;
    if (!tooClose(it, 0.2)) chosen.push(it);
  }

  // each drawn ordinary building stands for plain.length / (number drawn) buildings, so people totals cover the whole area
  const drawnPlain = chosen.filter(it => !BUILDING_TYPES[it.type].critical).length;
  const weight = drawnPlain ? Math.max(1, plain.length / drawnPlain) : 1;
  const chosenSet = new Set(chosen);
  const context = [...crit, ...plain].filter(it => it.poly && !chosenSet.has(it)).slice(0, 1200)
    .map(it => ({ poly: it.poly, x: it.x, z: it.z, heightM: it.heightM }));           // every other outline, drawn at true size
  const counts = {};
  const specs = chosen.map(it => {
    counts[it.type] = (counts[it.type] || 0) + 1;
    return { type: it.type, x: it.x, z: it.z, size: it.size, heightM: it.heightM, people: it.people, poly: it.poly,
             weight: BUILDING_TYPES[it.type].critical ? 1 : weight,
             name: it.name || BUILDING_TYPES[it.type].label + ' ' + counts[it.type] };
  });
  // schools may be used as shelters, but the map does not say so: they are only "possible"
  const shelters = [...listed];
  specs.forEach((sp, i) => {
    const same = listed.find(l => Math.hypot(l.x - sp.x, l.z - sp.z) < 0.05);
    if (same) { same.building = i; return; }
    if (sp.type !== 'school') return;
    if (/^kindergarten$/.test(chosen[i].tags.amenity || chosen[i].tags.building || '')) return;     // too small
    shelters.push({ kind: 'possible', x: sp.x, z: sp.z, name: sp.name, places: placesFromArea(sp.poly ? outlineArea(sp.poly, frame.widthM / 10) : 0), building: i });
  });
  return { specs, shelters, roads, context, total: crit.length + plain.length };
}

export function parseCoordinates(text) {
  const m = String(text).match(/^\s*(-?\d+(?:\.\d+)?)\s*°?\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*°?\s*$/);
  if (!m) return null;
  const lat = parseFloat(m[1]), lon = parseFloat(m[2]);
  if (!(Math.abs(lat) <= 80) || !(Math.abs(lon) <= 180)) return null;
  return { lat, lon };
}

export function placeScenarios(baseM, maxM) {
  return PLACE_SCENARIOS.map(s => {
    const levelM = Math.min(baseM + s.rise, maxM);
    return { name: s.name, storm: s.storm, drops: s.drops, mm: s.mm, levelM, label: '+' + s.rise + ' m rise' };
  });
}
