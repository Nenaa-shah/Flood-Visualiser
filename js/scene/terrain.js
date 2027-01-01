/* The land: height colours, contour lines and the soil layers on the cut sides. */
import * as THREE from 'three';
import { BASE_Y } from '../config.js';
import { clamp } from '../utils.js';
import { state } from '../state.js';
import { metresToWorld } from '../logic/grid.js';

const COLOR_STOPS = [[0, 0x5f9f5c], [0.3, 0x93b566], [0.55, 0xc9b67c], [0.8, 0xb89a76], [1, 0xe4ddd0]]
  .map(([t, hex]) => [t, new THREE.Color(hex)]);

function terrainColor(t, out) {
  for (let i = 1; i < COLOR_STOPS.length; i++) {
    if (t <= COLOR_STOPS[i][0]) {
      const [t0, c0] = COLOR_STOPS[i - 1], [t1, c1] = COLOR_STOPS[i];
      return out.copy(c0).lerp(c1, (t - t0) / (t1 - t0));
    }
  }
  return out.copy(COLOR_STOPS[COLOR_STOPS.length - 1][1]);
}
const ROCK = new THREE.Color(0x94826f), SEABED = new THREE.Color(0xb9ae8c);
const SOIL = [0x54402f, 0x8b6444, 0xab7f55, 0x8c7762, 0x6c625b].map(hex => new THREE.Color(hex));

function contourStep(rangeM) {                            // a round number of metres that gives about ten lines
  const raw = Math.max(rangeM, 1) / 10, p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map(k => k * p).find(v => v >= raw * 0.99) || raw;
}

export function buildTerrain(group) {
  const geometry = new THREE.PlaneGeometry(10, 10, state.N - 1, state.N - 1);
  geometry.rotateX(-Math.PI / 2);
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, metresToWorld(state.elev[i]));
  geometry.computeVertexNormals();

  const colors = [], tmp = new THREE.Color(), nor = geometry.attributes.normal;
  const rocky = clamp((state.MAX_ELEV_M - state.MIN_ELEV_M - 20) / 40, 0, 1) * 0.85;               // flat places have no cliffs, only small steps in the data
  for (let i = 0; i < pos.count; i++) {
    terrainColor((state.elev[i] - state.MIN_ELEV_M) / (state.MAX_ELEV_M - state.MIN_ELEV_M), tmp);
    if (state.elev[i] < 0) tmp.lerp(SEABED, 0.8);
    tmp.lerp(ROCK, THREE.MathUtils.smoothstep(1 - nor.getY(i), 0.2, 0.5) * rocky);      // steep ground shows rock
    colors.push(tmp.r, tmp.g, tmp.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  const uStep = { value: contourStep(state.MAX_ELEV_M - state.MIN_ELEV_M) }, uPerM = { value: state.WORLD_PER_M }, uMinM = { value: state.MIN_ELEV_M };
  material.onBeforeCompile = (sh) => {                    // thin contour lines, only on the height colours (not on photos or maps)
    Object.assign(sh.uniforms, { uStep, uPerM, uMinM });
    sh.vertexShader = 'uniform float uPerM, uMinM;\nvarying float vElev;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vElev = position.y / uPerM + uMinM;');
    sh.fragmentShader = 'uniform float uStep;\nvarying float vElev;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        #ifdef USE_COLOR
          float cl = vElev / uStep, cw = max(fwidth(cl), 1e-5);
          float ln = 1.0 - smoothstep(0.4, 1.5, abs(fract(cl - 0.5) - 0.5) / cw);
          diffuseColor.rgb *= 1.0 - 0.2 * ln * (1.0 - smoothstep(0.15, 0.45, cw));
        #endif`);
  };
  const terrainMesh = new THREE.Mesh(geometry, material);
  terrainMesh.castShadow = terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // skirt: four walls showing soil layers, from the terrain edge down to a flat base, plus a bottom
  const skirtMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  const cuts = (top, k) => {                              // heights of the layer boundaries at one edge point
    const lip = Math.min(0.07, (top - BASE_Y) * 0.15), rest = top - lip - BASE_Y, w = Math.sin(k * 0.21) * 0.02 + Math.sin(k * 0.083 + 2) * 0.03;
    return [top, top - lip, ...[0.74 + w, 0.45 + w * 0.8, 0.2 - w * 0.5, 0].map(f => BASE_Y + rest * f)];
  };
  const addWall = (edge) => {
    const p = [], col = [], idx = [];
    for (let band = 0; band < SOIL.length; band++) {
      edge.forEach(([r, c], k) => {
        const x = -5 + c * 10 / (state.N - 1), z = -5 + r * 10 / (state.N - 1), y = cuts(metresToWorld(state.elev[r * state.N + c]), (r + c) * 63 / (state.N - 1)), a = p.length / 3;
        p.push(x, y[band], z,  x, y[band + 1], z);
        for (let q = 0; q < 2; q++) col.push(SOIL[band].r, SOIL[band].g, SOIL[band].b);
        if (k > 0) idx.push(a - 2, a - 1, a,  a - 1, a + 1, a);
      });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const wall = new THREE.Mesh(g, skirtMaterial);
    wall.castShadow = wall.receiveShadow = true;
    group.add(wall);
  };
  for (const edge of mapEdges()) addWall(edge);
  return terrainMesh;
}

// the four sides of the map as lists of [row, column], each running so that its wall faces outwards
export function mapEdges() {
  const range = [...Array(state.N).keys()], back = [...range].reverse();
  return [back.map(c => [0, c]), range.map(c => [state.N - 1, c]), range.map(r => [r, 0]), back.map(r => [r, state.N - 1])];
}
