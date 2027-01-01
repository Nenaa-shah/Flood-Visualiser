/* How water is drawn: the rising level, the flowing water and the cut sides. */
import * as THREE from 'three';
import { ORDER } from '../config.js';
import { clamp } from '../utils.js';
import { state } from '../state.js';
import { metresToWorld } from '../logic/grid.js';
import { WATER } from './stage.js';
import { mapEdges } from './terrain.js';

// ---- the look of the water, shared by the rising water, the flowing water and the cut sides ----
const waterWave = `
  uniform float uTime;
  float wave(vec2 p) {
    return sin(p.x * 1.7 + uTime * 0.9) * 0.006 + sin(p.y * 2.3 + uTime * 1.2) * 0.004 + sin((p.x + p.y) * 4.1 + uTime * 1.7) * 0.002;
  }`;
const waterLook = `
  uniform float uTime, uSun, uRain, uDeepM;
  uniform vec3 uSunDir, uSkyTop, uSkyBottom, uLight;
  float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise2(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
  }
  float ripple(vec2 p) {
    return noise2(p * 3.1 + vec2(uTime * 0.22, uTime * 0.13)) * 0.6 + noise2(p * 7.3 - vec2(uTime * 0.31, -uTime * 0.24)) * 0.3
         + noise2(p * 17.0 + vec2(-uTime * 0.5, uTime * 0.4)) * 0.1;
  }
  float raindrops(vec2 p) {                              // spreading rings where rain hits the water
    vec2 q = p * 5.0, id = floor(q); float h = hash2(id), t = fract(uTime * (0.7 + h * 0.5) + h * 9.0);
    vec2 c = vec2(0.3 + 0.4 * hash2(id + 7.0), 0.3 + 0.4 * hash2(id + 13.0));
    return smoothstep(0.045, 0.0, abs(length(fract(q) - c) - t * 0.28)) * (1.0 - t) * step(h, 0.9);
  }
  vec3 bodyColor(float depthM) {
    float k = 1.0 - exp(-max(depthM, 0.0) / uDeepM * 2.4);
    return mix(vec3(0.27, 0.66, 0.70), vec3(0.018, 0.115, 0.23), k);
  }
  // shore = 0 at the waterline, 1 away from it
  vec4 shadeWater(vec3 wp, float depthM, float shore) {
    float e = 0.03, r0 = ripple(wp.xz);
    vec3 n = normalize(vec3((r0 - ripple(wp.xz + vec2(e, 0.0))) * 0.055 / e, 1.0, (r0 - ripple(wp.xz + vec2(0.0, e))) * 0.055 / e));
    vec3 v = normalize(cameraPosition - wp);
    if (v.y < 0.0) n = -n;
    float k = 1.0 - exp(-max(depthM, 0.0) / uDeepM * 2.4);
    float fres = 0.03 + 0.75 * pow(1.0 - max(dot(n, v), 0.0), 4.0);
    vec3 col = bodyColor(depthM) * (0.72 + 0.4 * max(dot(n, uSunDir), 0.0)) * uLight;
    vec3 refl = reflect(-v, n);
    col = mix(col, mix(uSkyBottom, uSkyTop, smoothstep(-0.02, 0.62, refl.y)), fres);
    float glint = pow(max(dot(n, normalize(uSunDir + v)), 0.0), 320.0) * uSun;
    float foam = smoothstep(0.55, 0.0, shore + (noise2(wp.xz * 13.0 + uTime * 0.25) - 0.5) * 0.45);
    float band = smoothstep(0.13, 0.0, abs(shore - 0.72 - 0.1 * sin(uTime * 0.8 + r0 * 6.0))) * 0.3 * step(shore, 0.99);
    foam = clamp(foam * 0.85 + band, 0.0, 1.0);
    col = mix(col, vec3(0.94, 0.97, 0.96) * uLight, foam) + vec3(1.0, 0.95, 0.85) * glint * 0.8;
    col += uLight * raindrops(wp.xz) * uRain * 0.14;
    return vec4(col, clamp(max(mix(0.45, 0.84, k), foam * 0.9) + fres * 0.35 + glint, 0.0, 1.0));
  }`;
const waterVertex = `
  ${waterWave}
  uniform float uN;
  varying vec3 vWorldPos;
  varying vec2 vUv;
  varying float vLevel;
  void main() {
    vUv = uv * ((uN - 1.0) / uN) + 0.5 / uN;      // line the mask up with the middle of each cell
    vec4 world = modelMatrix * vec4(position, 1.0);
    vLevel = world.y;
    world.y += wave(world.xz);
    vWorldPos = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;
const waterFragment = `
  ${waterLook}
  uniform sampler2D uWetMap, uGroundMap;
  uniform float uN, uPerM;
  varying vec3 vWorldPos;
  varying vec2 vUv;
  varying float vLevel;
  void main() {
    if (texture2D(uWetMap, vUv).r < 0.7) discard;               // no water here
    float px = 1.0 / uN, cell = 10.0 / (uN - 1.0);
    float g = texture2D(uGroundMap, vUv).r, depth = vLevel - g;
    vec2 slope = vec2(texture2D(uGroundMap, vUv + vec2(px, 0.0)).r - texture2D(uGroundMap, vUv - vec2(px, 0.0)).r,
                      texture2D(uGroundMap, vUv + vec2(0.0, px)).r - texture2D(uGroundMap, vUv - vec2(0.0, px)).r) / (2.0 * cell);
    float shoreDist = depth / max(length(slope), 0.08);         // about how far away the waterline is
    gl_FragColor = shadeWater(vWorldPos, depth / uPerM, clamp(shoreDist / 0.16, 0.0, 1.0));
    #include <colorspace_fragment>
  }`;

export function buildWater(group) {
  const wetMask = new Uint8Array(state.N * state.N);              // 1 = this grid cell has water
  const wetData = new Uint8Array(state.N * state.N);              // the same thing, arranged for the GPU
  const wetTex = new THREE.DataTexture(wetData, state.N, state.N, THREE.RedFormat, THREE.UnsignedByteType);
  const ground = new Uint16Array(state.N * state.N);              // ground height, so the shader knows how deep the water is
  for (let j = 0; j < state.N; j++) for (let i = 0; i < state.N; i++) ground[j * state.N + i] = THREE.DataUtils.toHalfFloat(metresToWorld(state.elev[(state.N - 1 - j) * state.N + i]));
  const groundTex = new THREE.DataTexture(ground, state.N, state.N, THREE.RedFormat, THREE.HalfFloatType);
  for (const t of [wetTex, groundTex]) {
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
  }
  WATER.uDeepM.value = clamp((state.MAX_ELEV_M - state.MIN_ELEV_M) * 0.25, 3, 14);

  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 10, 100, 100),
    new THREE.ShaderMaterial({
      vertexShader: waterVertex, fragmentShader: waterFragment,
      uniforms: { ...WATER, uN: { value: state.N }, uPerM: { value: state.WORLD_PER_M }, uWetMap: { value: wetTex }, uGroundMap: { value: groundTex } },
      transparent: true, side: THREE.DoubleSide, depthWrite: false,
    })
  );
  water.rotation.x = -Math.PI / 2;
  water.renderOrder = ORDER.water;
  group.add(water);
  return { water, wetMask, wetData, wetTex };
}

// the sides of the water where the block is cut, so you cannot look underneath it
export function buildWaterSides(group) {
  const edges = mapEdges(), n = 4 * (state.N - 1) * 6, geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  geo.setAttribute('aDepth', new THREE.BufferAttribute(new Float32Array(n), 1));       // metres below the surface
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    vertexShader: `
      ${waterWave}
      attribute float aDepth;
      varying float vDepth;
      void main() {
        vDepth = aDepth;
        vec3 p = position;
        if (aDepth <= 0.0) p.y += wave(p.xz);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      ${waterLook}
      varying float vDepth;
      void main() {
        float k = 1.0 - exp(-max(vDepth, 0.0) / uDeepM * 2.4);
        vec3 col = mix(bodyColor(vDepth) * 0.95, vec3(0.75, 0.92, 0.93), smoothstep(uDeepM * 0.035, 0.0, vDepth) * 0.6) * uLight;
        gl_FragColor = vec4(col, mix(0.62, 0.9, k));
        #include <colorspace_fragment>
      }`,
    uniforms: { ...WATER }, transparent: true, side: THREE.DoubleSide, depthWrite: false,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = ORDER.water;
  group.add(mesh);
  return { mesh, edges };
}

// surfaceAt(cell) gives the height of the water surface in scene units, or null where it is dry
function updateWaterSides(surfaceAt) {
  const { mesh, edges } = state.world.waterSides, pos = mesh.geometry.attributes.position, dep = mesh.geometry.attributes.aDepth;
  let v = 0;
  const put = (x, y, z, d) => { pos.setXYZ(v, x, y, z); dep.setX(v++, d); };
  const at = (k) => -5 + k * 10 / (state.N - 1);
  for (const edge of edges) for (let k = 1; k < state.N; k++) {
    let [ra, ca] = edge[k - 1], [rb, cb] = edge[k], sa = surfaceAt(ra * state.N + ca), sb = surfaceAt(rb * state.N + cb);
    if (sa == null && sb == null) continue;
    if (sa == null) { [ra, ca, rb, cb] = [rb, cb, ra, ca]; [sa, sb] = [sb, sa]; }        // start from the wet end
    const ga = metresToWorld(state.elev[ra * state.N + ca]); let gb = metresToWorld(state.elev[rb * state.N + cb]);
    let xb = at(cb), zb = at(rb); const xa = at(ca), za = at(ra);
    if (sb == null) {                                       // stop where the ground comes out of the water
      const f = gb > sa ? clamp((sa - ga) / (gb - ga), 0, 1) : 1;
      xb = xa + (xb - xa) * f; zb = za + (zb - za) * f; gb = ga + (gb - ga) * f; sb = sa;
    }
    const da = Math.max(0, sa - ga) / state.WORLD_PER_M, db = Math.max(0, sb - gb) / state.WORLD_PER_M;
    put(xa, sa, za, 0); put(xa, ga, za, da); put(xb, sb, zb, 0);
    put(xb, sb, zb, 0); put(xa, ga, za, da); put(xb, gb, zb, db);
  }
  mesh.geometry.setDrawRange(0, v);
  pos.needsUpdate = dep.needsUpdate = true;
}

export function uploadWetTexture() {
  const { wetMask, wetData, wetTex } = state.world;
  for (let j = 0; j < state.N; j++) {
    const srcRow = (state.N - 1 - j) * state.N;                 // texture row 0 is the south edge, data row 0 the north
    for (let i = 0; i < state.N; i++) {                   // reach one cell up the bank, so the ground itself cuts the waterline
      const k = srcRow + i;
      wetData[j * state.N + i] = wetMask[k] || (i > 0 && wetMask[k - 1]) || (i < state.N - 1 && wetMask[k + 1]) || wetMask[k - state.N] || wetMask[k + state.N] ? 255 : 0;
    }
  }
  wetTex.needsUpdate = true;
  updateWaterSides((k) => wetMask[k] && state.waterLevel > metresToWorld(state.elev[k]) ? state.waterLevel : null);
}
const simVertex = `
  ${waterWave}
  attribute float aDepth;
  varying float vDepth;
  varying vec3 vWorldPos;
  void main() {
    vDepth = aDepth;
    vec4 world = modelMatrix * vec4(position, 1.0);
    world.y += wave(world.xz) * clamp(aDepth, 0.0, 1.0);
    vWorldPos = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;
const simFragment = `
  ${waterLook}
  varying float vDepth;
  varying vec3 vWorldPos;
  void main() {
    if (vDepth < 0.04) discard;
    gl_FragColor = shadeWater(vWorldPos, vDepth * 1.6, 0.4 + 0.6 * smoothstep(0.04, 0.9, vDepth));
    gl_FragColor.a *= smoothstep(0.04, 0.35, vDepth);            // a thin film of water is nearly clear
    #include <colorspace_fragment>
  }`;

export function buildSimWater(group) {
  const geo = new THREE.PlaneGeometry(10, 10, state.N - 1, state.N - 1);
  geo.rotateX(-Math.PI / 2);
  const depth = new Float32Array(state.N * state.N);
  geo.setAttribute('aDepth', new THREE.BufferAttribute(depth, 1));
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    vertexShader: simVertex, fragmentShader: simFragment,
    uniforms: { ...WATER },
    transparent: true, side: THREE.DoubleSide, depthWrite: false,
  }));
  mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = ORDER.water;
  group.add(mesh);
  return { mesh, geo, depth };
}

export function syncSimVisual() {
  const { geo, depth } = state.world.simWater, pos = geo.attributes.position.array, sim = state.world.sim;
  const WET = 0.04, POND = 0.5;                             // thin sheets on a slope simply fade out; deeper water meets the bank level
  for (let i = 0; i < state.N * state.N; i++) {
    let top = sim.b[i] + sim.d[i], d = sim.d[i];
    if (d < WET) {                                          // dry: carry a neighbour's water level into the bank for a clean waterline
      const c = i % state.N; let near = -Infinity;
      if (c > 0 && sim.d[i - 1] >= POND) near = Math.max(near, sim.b[i - 1] + sim.d[i - 1]);
      if (c < state.N - 1 && sim.d[i + 1] >= POND) near = Math.max(near, sim.b[i + 1] + sim.d[i + 1]);
      if (i >= state.N && sim.d[i - state.N] >= POND) near = Math.max(near, sim.b[i - state.N] + sim.d[i - state.N]);
      if (i < state.N * (state.N - 1) && sim.d[i + state.N] >= POND) near = Math.max(near, sim.b[i + state.N] + sim.d[i + state.N]);
      if (near > -Infinity && near < sim.b[i]) { top = Math.max(near, sim.b[i] - 3); d = top - sim.b[i]; }
    }
    pos[3 * i + 1] = (top - state.MIN_ELEV_M) * state.WORLD_PER_M + 0.004; depth[i] = d;
  }
  updateWaterSides((k) => sim.d[k] >= WET ? (sim.b[k] + sim.d[k] - state.MIN_ELEV_M) * state.WORLD_PER_M + 0.004 : null);
  geo.attributes.position.needsUpdate = true; geo.attributes.aDepth.needsUpdate = true;
}
