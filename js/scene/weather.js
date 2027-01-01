/* Falling rain, and how storm and night change the light. */
import * as THREE from 'three';
import { ORDER } from '../config.js';
import { clamp } from '../utils.js';
import { state } from '../state.js';
import { cellOf, getHeight } from '../logic/grid.js';
import {
  AMB_DAY, AMB_NIGHT, SKY_NIGHT, SKY_STORM, SKY_SUNNY, SUN_DAY, SUN_NIGHT, WATER, ambient, scene, sky, sun,
  tmpBottom, tmpStorm, tmpTop,
} from './stage.js';
import { WINDOW_MATERIAL } from './buildings.js';

let nightT = 0, rainCount = 0, storm = 0;
const MAX_DROPS = 4000, RAIN_TOP = 7;
const dropX = new Float32Array(MAX_DROPS), dropY = new Float32Array(MAX_DROPS), dropZ = new Float32Array(MAX_DROPS);

function resetDrop(i, anyHeight) {
  dropX[i] = (Math.random() - 0.5) * 9.9;
  dropZ[i] = (Math.random() - 0.5) * 9.9;
  dropY[i] = anyHeight ? Math.random() * RAIN_TOP : RAIN_TOP;
}
for (let i = 0; i < MAX_DROPS; i++) resetDrop(i, true);
const rainPos = new Float32Array(MAX_DROPS * 6);
const rainGeo = new THREE.BufferGeometry();
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
rainGeo.setDrawRange(0, 0);
const rain = new THREE.LineSegments(
  rainGeo,
  new THREE.LineBasicMaterial({ color: 0xdcebf7, transparent: true, opacity: 0.5, depthWrite: false })
);
rain.frustumCulled = false;
rain.visible = false;
rain.renderOrder = ORDER.rain;
scene.add(rain);

export function stepWeather(dt) {
  storm += (state.stormTarget - storm) * Math.min(1, dt * 1.5);
  nightT += (state.nightTarget - nightT) * Math.min(1, dt * 2.5);
  const dark = 1 - 0.7 * nightT;                                          // storm clouds are darker at night
  tmpTop.lerpColors(SKY_SUNNY.top, SKY_NIGHT.top, nightT).lerp(tmpStorm.copy(SKY_STORM.top).multiplyScalar(dark), storm);
  tmpBottom.lerpColors(SKY_SUNNY.bottom, SKY_NIGHT.bottom, nightT).lerp(tmpStorm.copy(SKY_STORM.bottom).multiplyScalar(dark), storm);
  sky.material.uniforms.uTop.value.copy(tmpTop);
  sky.material.uniforms.uBottom.value.copy(tmpBottom);
  sky.material.uniforms.uGlow.value = (1 - storm) * (1 - nightT);
  sky.material.uniforms.uStars.value = nightT * (1 - storm);
  sun.intensity = (2.5 - 1.3 * storm) * (1 - nightT) + (0.75 - 0.35 * storm) * nightT;
  sun.color.lerpColors(SUN_DAY, SUN_NIGHT, nightT);
  ambient.intensity = (1.4 - 0.1 * storm) * (1 - nightT) + 0.62 * nightT;
  ambient.color.lerpColors(AMB_DAY, AMB_NIGHT, nightT);
  WINDOW_MATERIAL.emissiveIntensity = Math.max(nightT, storm * 0.35);              // lights come on at night, and a little in a storm
  WATER.uSun.value = (1 - 0.85 * storm) * (1 - 0.6 * nightT);
  WATER.uRain.value = clamp(rainCount / 1500, 0, 1);
  const day = (1 - 0.3 * storm) * (1 - nightT);
  WATER.uLight.value.setRGB(day + 0.17 * nightT, day + 0.22 * nightT, day + 0.36 * nightT);

  rainCount += (state.rainTarget - rainCount) * Math.min(1, dt * 2);
  const n = Math.min(MAX_DROPS, Math.round(rainCount));
  rain.visible = n > 5;
  if (!rain.visible) return;
  for (let i = 0; i < n; i++) {
    dropY[i] -= 10 * dt;
    let floorY = getHeight(dropX[i], dropZ[i]);                            // raindrops stop at the ground or the water
    if (!state.simMode && state.waterLevel > floorY && state.world.wetMask[cellOf(dropX[i], dropZ[i])]) floorY = state.waterLevel;
    if (dropY[i] < floorY) resetDrop(i, false);
    const k = i * 6;
    rainPos[k] = dropX[i];            rainPos[k + 1] = dropY[i];          rainPos[k + 2] = dropZ[i];
    rainPos[k + 3] = dropX[i] + 0.03; rainPos[k + 4] = dropY[i] + 0.35;   rainPos[k + 5] = dropZ[i];
  }
  rainGeo.attributes.position.needsUpdate = true;
  rainGeo.setDrawRange(0, n * 2);
}
