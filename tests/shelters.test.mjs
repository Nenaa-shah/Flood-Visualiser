import test from 'node:test';
import assert from 'node:assert/strict';
import { state } from '../js/state.js';
import { BUILDING_SPOTS, SAMPLE_SHELTERS } from '../js/config.js';
import { isListedShelter, outlineArea, pathToShelter, placesFromArea, planEvacuation, scenarioPlan, timingTable, waterAt } from '../js/logic/shelters.js';
import { makeFrame, parseOsm } from '../js/logic/places.js';
import { useMap, useSampleMap } from './helpers.mjs';

// one straight road of 10 tiles, 50 m apart on a 1 km map
const N = 10, dry = () => Array(N).fill(false), flooded = (...i) => dry().map((_, k) => i.includes(k));
function road() {
  useMap([[0, 0], [0, 0]]);
  state.roadTiles = Array.from({ length: N }, (_, i) => ({ i, x: i * 0.5, z: 0, adj: [i - 1, i + 1].filter(k => k >= 0 && k < N) }));
}
const at = (i, people, id = i) => ({ id, x: i * 0.5, z: 0, people }), hall = (i, places, open = true) => ({ x: i * 0.5, z: 0, places, open });

test('people go to the nearest shelter', () => {
  road();
  const p = planEvacuation([at(2, 10)], [hall(0, 50), hall(9, 50)], dry());
  assert.deepEqual(p.groups[0].to.map(t => [t.shelter, t.people, Math.round(t.distM)]), [[0, 10, 100]]);
  assert.deepEqual(pathToShelter(p, p.groups[0], 0), [2, 1, 0]);
});
test('when the nearest is under water they go to the next one', () => {
  road();
  assert.equal(planEvacuation([at(2, 10)], [hall(0, 50, false), hall(9, 50)], dry()).groups[0].to[0].shelter, 1);
});
test('when the nearest road is flooded they go the other way', () => {
  road();
  assert.equal(planEvacuation([at(2, 10)], [hall(0, 50), hall(9, 50)], flooded(1)).groups[0].to[0].shelter, 1);
});
test('a full shelter sends the rest on to the next, and then turns people away', () => {
  road();
  const p = planEvacuation([at(2, 100)], [hall(0, 30), hall(9, 50)], dry());
  assert.deepEqual(p.used, [30, 50]);
  assert.deepEqual(p.total, { need: 100, reached: 80, full: 20, cut: 0, none: 0 });
});
test('the closest people are served first', () => {
  road();
  const p = planEvacuation([at(5, 10), at(1, 10)], [hall(0, 10)], dry());
  assert.deepEqual(p.groups.map(g => g.why), ['full', 'reached']);
});
test('cut off by water is told apart from having no shelter to go to', () => {
  road();
  assert.equal(planEvacuation([at(2, 7)], [hall(9, 50)], flooded(5)).total.cut, 7);
  assert.equal(planEvacuation([at(2, 7)], [hall(9, 50)], flooded(2)).total.cut, 7, 'its own road is flooded');
  assert.equal(planEvacuation([at(2, 7)], [hall(9, 50, false)], dry()).total.none, 7, 'no shelter is open');
  state.roadTiles[5].adj = []; state.roadTiles[4].adj = [3]; state.roadTiles[6].adj = [7];
  assert.equal(planEvacuation([at(2, 7)], [hall(9, 50)], dry()).total.none, 7, 'the roads never join');
});
test('cut off is still recognised when it is the second shelter that could be reached', () => {
  road();
  state.roadTiles[4].adj = [3]; state.roadTiles[5].adj = [6];                     // two separate roads: 0-4 and 5-9
  assert.equal(planEvacuation([at(0, 7)], [hall(9, 50), hall(3, 50)], flooded(1)).total.cut, 7);
});
test('too far from any road is not called cut off by water', () => {
  road();
  assert.equal(planEvacuation([{ id: 0, x: 0, z: 2.6, people: 7 }], [hall(3, 50)], dry()).total.none, 7);
});
test('nobody is cut off by water while every road is dry', () => {
  sampleWithRoad();
  for (const m of [25, 50, 75]) assert.equal(scenarioPlan(m, waterAt(0)).total.cut, 0);
});
test('no shelters or no roads does not break the plan', () => {
  road();
  assert.equal(planEvacuation([at(2, 7)], [], dry()).total.none, 7);
  state.roadTiles = [];
  assert.equal(planEvacuation([at(2, 7)], [hall(0, 9)], []).total.none, 7);
});
test('everybody is counted exactly once, and no shelter is overfilled', () => {
  road();
  const need = Array.from({ length: 10 }, (_, i) => at(i, 7.5 + i)), halls = [hall(0, 20), hall(4, 15), hall(9, 30, false)];
  const p = planEvacuation(need, halls, flooded(6)), t = p.total;
  assert.ok(Math.abs(t.reached + t.full + t.cut + t.none - t.need) < 1e-9);
  p.used.forEach((u, k) => assert.ok(u <= halls[k].places + 1e-9));
  assert.ok(Math.abs(p.used.reduce((a, b) => a + b) - t.reached) < 1e-9);
});

function sampleWithRoad() {
  useSampleMap();
  const tiles = []; for (let d = 0; d < 9 * Math.SQRT2; d += 0.3) tiles.push({ x: -4.5 + d / Math.SQRT2, z: -4.5 + d / Math.SQRT2 });
  state.roadTiles = tiles.map((t, i) => ({ ...t, i, adj: [i - 1, i + 1].filter(k => k >= 0 && k < tiles.length) }));
  state.roadTiles.forEach(t => { t.ground = 0; });
  state.shelters = SAMPLE_SHELTERS.map(([name, x, z, places]) => ({ name, x, z, places }));
}
test('sample map: the hill hall is always dry, the village hall is lost in the extreme storm', () => {
  sampleWithRoad();
  assert.deepEqual([25, 50, 75].map(m => waterAt(m).shelterWet), [[false, false], [false, false], [false, true]]);
  const plan = scenarioPlan(75, waterAt(0));
  assert.deepEqual(plan.shelters.map(s => s.open), [true, false]);
  assert.equal(plan.used[1], 0);
});
test('leaving later never helps more people reach a shelter', () => {
  sampleWithRoad();
  for (const m of [25, 50, 75]) { const t = timingTable(m, 0).map(r => r.reached); assert.ok(t[0] >= t[1] && t[1] >= t[2], m + ' m: ' + t); }
});
test('sample shelters do not stand on another building', () => {
  for (const [, x, z] of SAMPLE_SHELTERS) for (const [, bx, bz] of BUILDING_SPOTS) assert.ok(Math.hypot(x - bx, z - bz) > 0.9);
});

test('bus stops and picnic huts are not emergency shelters', () => {
  assert.equal(isListedShelter({ amenity: 'shelter', shelter_type: 'public_transport' }), false);
  assert.equal(isListedShelter({ highway: 'residential', name: 'Cyclone Shelter Road' }), false);
  assert.equal(isListedShelter({ building: 'hospital', name: 'Emergency Centre' }), false);
  assert.equal(isListedShelter({ emergency: 'evacuation_centre' }), true);
  assert.equal(isListedShelter({ building: 'yes', name: 'GPS cum cyclone Shelter' }), true);
});
test('places are worked out from the floor area, within limits', () => {
  near(outlineArea([[0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1]], 500), 2500);
  assert.equal(placesFromArea(700), 200);
  assert.equal(placesFromArea(1e6), 1000);
  assert.equal(placesFromArea(0), 300);
});
test('a school that is a listed evacuation centre keeps its building, and appears once', () => {
  const p = parseOsm([{ type: 'way', id: 1, center: { lat: 20, lon: 90 }, tags: { amenity: 'school', emergency: 'evacuation_centre', name: 'School' } }], makeFrame(20, 90, 5000));
  assert.deepEqual(p.specs.map(s => s.type), ['school']);
  assert.deepEqual(p.shelters.map(s => [s.kind, s.building]), [['listed', 0]]);
});
function near(a, b) { assert.ok(Math.abs(a - b) < 1e-6, a + ' is not ' + b); }
test('real places: schools are only possible shelters, listed ones are not drawn as houses', () => {
  const f = makeFrame(20, 90, 5000), box = (lat, lon) => [[0, 0], [0, 3e-4], [3e-4, 3e-4], [3e-4, 0], [0, 0]].map(([a, b]) => ({ lat: lat + a, lon: lon + b }));
  const p = parseOsm([
    { type: 'node', id: 1, lat: 20.001, lon: 90.001, tags: { emergency: 'evacuation_centre', name: 'Centre' } },
    { type: 'way', id: 2, geometry: box(20.005, 90.005), tags: { building: 'school', name: 'High School' } },
    { type: 'node', id: 3, lat: 20.01, lon: 90.01, tags: { amenity: 'kindergarten' } },
    { type: 'way', id: 4, geometry: box(19.99, 89.99), tags: { building: 'school', name: 'Primary School cum Cyclone Shelter' } },
  ], f);
  assert.deepEqual(p.shelters.map(s => [s.kind, s.name]), [['listed', 'Centre'], ['listed', 'Primary School cum Cyclone Shelter'], ['possible', 'High School']]);
  assert.equal(p.specs.length, 3);
  assert.ok(p.shelters[2].places > 200 && p.shelters[2].places < 400);
});
