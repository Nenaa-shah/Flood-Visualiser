/* The sample map that comes with the app. */
import { BUILDING_SPOTS, BUILDING_TYPES, SAMPLE_GRID, SAMPLE_SCENARIOS, SAMPLE_SHELTERS, SAMPLE_URL } from '../config.js';

async function loadHeightmap(url, size, minM, maxM) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, size, size);
  const px = ctx.getImageData(0, 0, size, size).data;
  const grid = [];
  for (let r = 0; r < size; r++) {
    const row = [];
    for (let c = 0; c < size; c++) row.push(minM + px[(r * size + c) * 4] / 255 * (maxM - minM));
    grid.push(row);
  }
  return grid;
}

export async function sampleConfig() {
  const grid = await loadHeightmap(SAMPLE_URL, SAMPLE_GRID, 0, 90);
  const total = {}, count = {};
  for (const [t] of BUILDING_SPOTS) total[t] = (total[t] || 0) + 1;
  const specs = BUILDING_SPOTS.map(([type, x, z]) => {
    count[type] = (count[type] || 0) + 1;
    return { type, x, z, name: BUILDING_TYPES[type].label + (total[type] > 1 ? ' ' + count[type] : '') };
  });
  return {
    kind: 'sample', name: 'Sample map', widthM: 5000, minM: 0, maxM: 90, exaggeration: 15, data: grid,
    buildingSpecs: specs, shelters: SAMPLE_SHELTERS.map(([name, x, z, places]) => ({ kind: 'sample', name, x, z, places })), roads: [[[-4.5, -4.5], [4.5, 4.5]]], roadWidth: 0.35, trees: true,
    scenarios: SAMPLE_SCENARIOS.map(s => ({ ...s })), refLevelM: null, scanStepM: 0.5,
    scenarioNote: 'Sample scenarios are made up for learning.', credits: '',
  };
}
