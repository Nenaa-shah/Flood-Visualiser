/* Shelters: where they are, how many people fit, and who can get there by dry road.
   No drawing here, so it can be tested without a browser. */
import { MAX_ACCESS, SHELTER_DEFAULT_PLACES, SHELTER_M2_PER_PERSON, SHELTER_MAX_PLACES } from '../config.js';
import { clamp } from '../utils.js';
import { state } from '../state.js';
import { getHeight, metresToWorld } from './grid.js';
import { evaluate, isFlooded } from './flood.js';
import { nearestRoad, roadDistances } from './routes.js';

// is this OpenStreetMap object labelled as an emergency shelter? Its ordinary "shelter" label is left out: that is mostly bus stops
export function isListedShelter(tags) {
  return tags.emergency === 'evacuation_centre' || tags.amenity === 'emergency_shelter' ||
    (!!(tags.building || tags.amenity) && /\b(cyclone|flood|storm|emergency|evacuation) shelter\b|\bevacuation cent(re|er)\b/i.test(tags.name || ''));
}

// how many people fit, from the ground-floor area. An estimate: nobody has confirmed it
export function placesFromArea(areaM2) {
  if (!(areaM2 > 0)) return SHELTER_DEFAULT_PLACES;
  return clamp(Math.round(areaM2 / SHELTER_M2_PER_PERSON / 10) * 10, 10, SHELTER_MAX_PLACES);
}
export function outlineArea(poly, metresPerUnit) {
  let a = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) a += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1];
  return Math.abs(a) / 2 * metresPerUnit ** 2;
}

// Sends everyone in "need" to the nearest open shelter they can reach by dry road, until it is full.
//  need:     [{ id, x, z, people }]      shelters: [{ x, z, places, open }]      roadFlooded: one true/false per road tile
//  The closest building and shelter pair is served first, then the next closest, and so on.
export function planEvacuation(need, shelters, roadFlooded) {
  const M = state.AREA_WIDTH_M / 10;
  const links = shelters.map(s => {
    const a = nearestRoad(s);
    if (!s.open || a.access < 0 || a.dist > MAX_ACCESS) return null;
    return { a, now: roadDistances(a.access, roadFlooded) };
  });
  let ifDry = null;                                    // worked out only when somebody cannot get through
  const wouldReach = (tile) => {
    ifDry ??= links.filter(Boolean).map(l => roadDistances(l.a.access, []).dist);
    return ifDry.some(dist => dist[tile] < Infinity);
  };
  const left = shelters.map(s => s.places), used = shelters.map(() => 0), pairs = [];
  const groups = need.map((g, i) => {
    const a = nearestRoad(g), onRoad = a.access >= 0 && a.dist <= MAX_ACCESS, out = { id: g.id, people: g.people, access: onRoad ? a.access : -1, to: [], left: g.people, nearest: null };
    links.forEach((l, k) => {
      if (!l || !onRoad) return;
      const d = l.now.dist[a.access];
      if (d === Infinity) return;
      const distM = (d + a.dist + l.a.dist) * M;
      pairs.push({ i, k, distM });
      if (!out.nearest || distM < out.nearest.distM) out.nearest = { shelter: k, distM };
    });
    return out;
  });
  pairs.sort((p, q) => p.distM - q.distM);
  for (const { i, k, distM } of pairs) {
    const n = Math.min(groups[i].left, left[k]);
    if (n <= 0) continue;
    groups[i].left -= n; left[k] -= n; used[k] += n;
    groups[i].to.push({ shelter: k, people: n, distM });
  }
  const total = { need: 0, reached: 0, full: 0, cut: 0, none: 0 };
  for (const g of groups) {
    total.need += g.people; total.reached += g.people - g.left;
    if (g.left <= 0) { g.why = 'reached'; continue; }
    if (g.nearest) g.why = 'full';                                    // there is a way, but no room left
    else g.why = g.access >= 0 && wouldReach(g.access) ? 'cut' : 'none';     // would it work if every road were dry?
    total[g.why] += g.left;
  }
  return { groups, used, total, links };
}

// the road tiles from a building's road to a shelter
export function pathToShelter(plan, group, k) {
  const { prev } = plan.links[k].now, path = [];
  for (let i = group.access; i >= 0; i = prev[i]) path.push(i);
  return path;
}

const wetAt = (s, level, wet) => isFlooded(s.x, s.z, getHeight(s.x, s.z), level, wet);

// The plan for one scenario: everyone whose building will flood in it leaves now, over the roads that are dry now.
// Only shelters that stay dry in that scenario count.
//  now: { rFlooded, bRisk, shelterWet } describes the water at the moment people leave
export function scenarioPlan(levelM, now) {
  const wet = new Uint8Array(state.N * state.N), level = metresToWorld(levelM), peak = evaluate(level, wet);
  const need = [];
  state.buildings.forEach((b, i) => {
    if (peak.bRisk[i] > 0 || now.bRisk[i] > 0) need.push({ id: i, x: b.userData.x, z: b.userData.z, people: b.userData.people });
  });
  const shelters = state.shelters.map((s, k) => ({ ...s, lost: wetAt(s, level, wet), open: !wetAt(s, level, wet) && !now.shelterWet[k] }));
  return { ...planEvacuation(need, shelters, now.rFlooded), shelters };
}

export function waterAt(levelM) {
  const wet = new Uint8Array(state.N * state.N), level = metresToWorld(levelM), ev = evaluate(level, wet);
  return { ...ev, shelterWet: state.shelters.map(s => wetAt(s, level, wet)) };
}

// how much does leaving early help? The same plan, started before the water rises, halfway up, and at the peak
export function timingTable(levelM, startM) {
  return [0, 0.5, 1].map(f => { const m = startM + (levelM - startM) * f; return { levelM: m, ...scenarioPlan(levelM, waterAt(m)).total }; });
}
