/* The scene, camera, sky and lights. These stay the same for every map. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { BASE_Y, LAYER_BADGE, LAYER_RISK } from '../config.js';

export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 1000);
camera.position.set(7.5, 6.5, 9.5);
camera.layers.enable(LAYER_BADGE);
 camera.layers.enable(LAYER_RISK);
export const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;                       // nothing that casts a shadow moves, so it is redrawn only when a map is built
document.body.appendChild(renderer.domElement);
export const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.5, 0);
controls.enableDamping = true;
controls.minDistance = 1.5;
controls.maxDistance = 40;
controls.maxPolarAngle = Math.PI / 2 - 0.03;
export const SKY_SUNNY = { top: new THREE.Color(0x6fa9cf), bottom: new THREE.Color(0xe9ecea) };
export const SKY_STORM = { top: new THREE.Color(0x3d4854), bottom: new THREE.Color(0x9aa5ad) };
const SUN_DIR = new THREE.Vector3(-5, 9, 5.5).normalize();
export const sky = new THREE.Mesh(
  new THREE.SphereGeometry(400, 32, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { uTop: { value: SKY_SUNNY.top.clone() }, uBottom: { value: SKY_SUNNY.bottom.clone() },
                uSunDir: { value: SUN_DIR }, uGlow: { value: 1 }, uStars: { value: 0 } },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uBottom;
      uniform vec3 uSunDir;
      uniform float uGlow, uStars;
      varying vec3 vDir;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      void main() {
        vec3 d = normalize(vDir);
        vec3 col = mix(uBottom, uTop, smoothstep(-0.02, 0.62, d.y));
        col *= 1.0 - 0.13 * smoothstep(0.0, -0.9, d.y);                    // the backdrop darkens gently towards the floor
        float s = max(dot(d, uSunDir), 0.0);
        col += vec3(1.0, 0.82, 0.55) * (pow(s, 6.0) * 0.12 + pow(s, 90.0) * 0.35) * uGlow;
        vec3 cell = floor(d * 110.0);
        float star = step(0.9965, hash(cell)) * smoothstep(0.42, 0.05, length(fract(d * 110.0) - 0.5));
        col += vec3(0.85, 0.9, 1.0) * star * uStars * smoothstep(0.02, 0.3, d.y);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`
  })
);
sky.renderOrder = -1;
sky.frustumCulled = false;
scene.add(sky);
export const SKY_NIGHT = { top: new THREE.Color(0x060a1c), bottom: new THREE.Color(0x232f4d) };
export const tmpTop = new THREE.Color(), tmpBottom = new THREE.Color(), tmpStorm = new THREE.Color();
export const SUN_DAY = new THREE.Color(0xfff0d8), SUN_NIGHT = new THREE.Color(0x9db2ff);
export const AMB_DAY = new THREE.Color(0xe6f0fa), AMB_NIGHT = new THREE.Color(0x7f92cc);
export const sun = new THREE.DirectionalLight(0xffffff, 2.5);
sun.position.copy(SUN_DIR).multiplyScalar(22);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = sun.shadow.camera.bottom = -9;
sun.shadow.camera.right = sun.shadow.camera.top = 9;
sun.shadow.camera.near = 1;
 sun.shadow.camera.far = 45;
sun.shadow.bias = -0.0004;
 sun.shadow.normalBias = 0.025;
 sun.shadow.radius = 4;
scene.add(sun);
export const ambient = new THREE.HemisphereLight(0xffffff, 0xb7a58c, 1.4);
scene.add(ambient);
// the model stands on a wooden plinth, and the backdrop catches its shadow
{
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(10.7, 0.2, 10.7), new THREE.MeshStandardMaterial({ color: 0x4a3a30, roughness: 0.7 }));
  plinth.position.y = BASE_Y - 0.1;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ color: 0x1c2733, opacity: 0.24 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = BASE_Y - 0.2;
  plinth.castShadow = plinth.receiveShadow = floor.receiveShadow = true;
  scene.add(plinth, floor);
}
// uniforms shared by both kinds of water
export const WATER = { uTime: { value: 0 }, uLight: { value: new THREE.Color(1, 1, 1) }, uSun: { value: 1 }, uRain: { value: 0 }, uDeepM: { value: 10 },
                uSunDir: { value: SUN_DIR }, uSkyTop: sky.material.uniforms.uTop, uSkyBottom: sky.material.uniforms.uBottom };
