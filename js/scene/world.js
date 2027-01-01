/* Builds one map into the scene, and clears the previous one. */
import * as THREE from 'three';
import { LAYER_BADGE, ORDER } from '../config.js';
import { $ } from '../utils.js';
import { state } from '../state.js';
import { metresToWorld } from '../logic/grid.js';
import { FloodSim, autoSource } from '../logic/simulation.js';
import { applyDrainage, drainedCells } from '../logic/drainage.js';
import { renderer, scene } from './stage.js';
import { buildTerrain } from './terrain.js';
import { buildSimWater, buildWater, buildWaterSides } from './water.js';
import { PIN_MATS, buildFootprints, createBuilding } from './buildings.js';
import { buildRoads } from './roads.js';
import { buildTrees } from './trees.js';
import { buildShelters } from './shelters.js';
import { placeSourceMarker, refreshAnalysis } from '../ui/flood-display.js';
import { applySimMode } from '../ui/flow-mode.js';
import { setTimeline } from '../ui/timeline.js';
import { renderScenarioButtons } from '../ui/panel.js';
import { applySurface, refreshCredits } from '../ui/surface.js';
import { cmp } from '../ui/compare.js';

let EXAGGERATION = 15, world_footprints = null;

function disposeTree(root) {
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of mats) {
      if (m.uniforms) for (const u of Object.values(m.uniforms)) if (u.value && u.value.isTexture) u.value.dispose();
      m.dispose();
    }
    if (o.isInstancedMesh) o.dispose();
  });
}

export function buildWorld(cfg) {
  if (cmp.on) { cmp.on = false; $('cmpOn').checked = false; $('cmpBox').style.display = 'none'; for (const id of ['wipe', 'wipeA', 'wipeB']) $(id).style.display = 'none'; renderer.setScissorTest(false); }
  state.snapshots = [];
  state.selected = null; state.tlMode = false; state.tlPlaying = false;
  if (state.world) { scene.remove(state.world.group); disposeTree(state.world.group); }
  state.currentCfg = cfg;

  state.AREA_WIDTH_M = cfg.widthM; state.MIN_ELEV_M = cfg.minM; state.MAX_ELEV_M = cfg.maxM; EXAGGERATION = cfg.exaggeration;
  state.WORLD_PER_M = 10 / state.AREA_WIDTH_M * EXAGGERATION;
  state.data = cfg.data; state.N = state.data.length;
  state.elev = new Float32Array(state.N * state.N);
  for (let r = 0; r < state.N; r++) for (let c = 0; c < state.N; c++) state.elev[r * state.N + c] = state.data[r][c];

  const group = new THREE.Group();
  scene.add(group);
  const terrainMesh = buildTerrain(group);
  const w = buildWater(group), waterSides = buildWaterSides(group);

  state.buildings = cfg.buildingSpecs.map(spec => createBuilding(spec, group));
  state.CRITICAL_TOTAL = state.buildings.filter(b => b.userData.critical).length;
  const roads = buildRoads(group, cfg.roads, cfg.roadWidth);
  state.roadTiles = roads.tiles;
  state.shelters = cfg.shelters || []; state.shelterPlan = null;
  const shelterSigns = buildShelters(group);
  if (cfg.trees) buildTrees(group);

  const markers = PIN_MATS.map((mat) => {                 // numbered pins above the most vulnerable buildings
    const m = new THREE.Sprite(mat);
    m.center.set(0.5, 0); m.visible = false; m.renderOrder = ORDER.badge; m.layers.set(LAYER_BADGE);
    group.add(m);
    return m;
  });

  if (cfg.context && cfg.context.length) world_footprints = buildFootprints(group, cfg.context); else world_footprints = null;
  const routeMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0x19d36b }), state.roadTiles.length + 120);
  routeMesh.count = 0; routeMesh.frustumCulled = false; routeMesh.renderOrder = ORDER.route;
  group.add(routeMesh);
  state.TOTAL_PEOPLE = state.buildings.reduce((a, b) => a + b.userData.people, 0);

  const simWater = buildSimWater(group);
  const sim = new FloodSim(state.elev, state.N, state.AREA_WIDTH_M / (state.N - 1));
  const srcMarker = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.35, 10), new THREE.MeshStandardMaterial({ color: 0x1e90ff, emissive: 0x0a3a80 }));
  srcMarker.rotation.x = Math.PI; srcMarker.visible = false; group.add(srcMarker);
  state.simSrc = autoSource(sim);

  state.world = { group, footprints: world_footprints, terrain: terrainMesh, sim, simWater, srcMarker, water: w.water, wetMask: w.wetMask, wetData: w.wetData, wetTex: w.wetTex,
            roads: roads.ribbon, waterSides, markers, shelterSigns, name: cfg.name, routeMesh };
  state.scenarios = cfg.scenarios; applyDrainage();
  sim.drains = drainedCells();
  renderer.shadowMap.needsUpdate = true;

  const slider = $('level');
  slider.max = metresToWorld(state.MAX_ELEV_M);
  slider.step = slider.max / 200;
  $('exag').value = String(Math.round(EXAGGERATION));
  $('exagText').textContent = Math.round(EXAGGERATION) + 'x';
  state.surfaceCredit = ''; refreshCredits();
  $('scenarioNote').textContent = cfg.scenarioNote || '';
  renderScenarioButtons();
  refreshAnalysis();
  setTimeline(Math.min(1, state.scenarios.length - 1));
  const wKm = state.AREA_WIDTH_M / 1000, defQ = Math.max(50, Math.round(20 * wKm * wKm / 50) * 50);
  state.simQ = defQ; $('simQ').max = String(defQ * 4); $('simQ').step = String(Math.max(5, Math.round(defQ / 20))); $('simQ').value = String(state.simQ);
  $('simQText').innerHTML = state.simQ + ' m&sup3;/s';
  placeSourceMarker();
  applySimMode();
  applySurface($('surface').value);
}
