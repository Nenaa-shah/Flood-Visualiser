/* Satellite photo or street map on the terrain. */
import * as THREE from 'three';
import { SURFACES } from '../config.js';
import { $, clamp } from '../utils.js';
import { state } from '../state.js';
import { worldToMetres } from '../logic/grid.js';
import { C_EARTH, makeFrame } from '../logic/places.js';
import { renderer } from '../scene/stage.js';
import { showMap } from './maps.js';

let surfaceToken = 0;

export function refreshCredits() { $('credits').innerHTML = (state.currentCfg ? state.currentCfg.credits : '') + (state.surfaceCredit ? ' ' + state.surfaceCredit : ''); }

function loadTileFrom(url) {
  return new Promise((resolve, reject) => {
    const img = new Image(); img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img); img.onerror = () => reject(new Error('tile failed')); img.src = url;
  });
}

async function buildSurfaceTexture(src) {
  const frame = makeFrame(state.currentCfg.lat, state.currentCfg.lon, state.currentCfg.widthM), half = frame.wm / 2;
  const toPx = (mx, my, z) => [(mx + C_EARTH / 2) / C_EARTH * 256 * 2 ** z, (C_EARTH / 2 - my) / C_EARTH * 256 * 2 ** z];
  let z = clamp(Math.ceil(Math.log2(1024 * C_EARTH / (256 * frame.wm))), 0, src.maxZ), r;
  for (;;) {
    const [x0, y0] = toPx(frame.cx - half, frame.cy + half, z), [x1, y1] = toPx(frame.cx + half, frame.cy - half, z);
    r = { x0, y0, x1, y1, tx0: Math.floor(x0 / 256), tx1: Math.floor(x1 / 256), ty0: Math.floor(y0 / 256), ty1: Math.floor(y1 / 256) };
    if ((r.tx1 - r.tx0 + 1) * (r.ty1 - r.ty0 + 1) <= 36 || z === 0) break;
    z--;
  }
  const jobs = [];
  for (let ty = r.ty0; ty <= r.ty1; ty++) for (let tx = r.tx0; tx <= r.tx1; tx++) jobs.push(loadTileFrom(src.url(z, tx, ty)).then(img => ({ img, tx, ty })));
  const results = await Promise.allSettled(jobs), ok = results.filter(x => x.status === 'fulfilled').map(x => x.value);
  if (!ok.length) throw new Error('the image service did not answer, or it blocks use inside web pages');
  const mosaic = document.createElement('canvas');
  mosaic.width = (r.tx1 - r.tx0 + 1) * 256; mosaic.height = (r.ty1 - r.ty0 + 1) * 256;
  const mctx = mosaic.getContext('2d');
  for (const t of ok) mctx.drawImage(t.img, (t.tx - r.tx0) * 256, (t.ty - r.ty0) * 256);
  const out = document.createElement('canvas'); out.width = out.height = 1024;
  out.getContext('2d').drawImage(mosaic, r.x0 - r.tx0 * 256, r.y0 - r.ty0 * 256, r.x1 - r.x0, r.y1 - r.y0, 0, 0, 1024, 1024);
  const tex = new THREE.CanvasTexture(out);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = renderer.capabilities.getMaxAnisotropy(); tex.needsUpdate = true;
  return { tex, missing: results.length - ok.length };
}

export async function applySurface(kind) {
  const token = ++surfaceToken, info = $('surfaceInfo');
  if (!state.world) return;
  const mat = state.world.terrain.material;
  const plain = (note) => {
    if (mat.map) { mat.map.dispose(); mat.map = null; }
    mat.vertexColors = true; mat.needsUpdate = true; state.surfaceCredit = ''; refreshCredits(); info.textContent = note || '';
  };
  if (kind === 'colours') { plain(''); return; }
  if (!state.currentCfg || state.currentCfg.kind !== 'place') { plain('Satellite and street views need a real place. Search a city first.'); return; }
  info.textContent = 'Loading imagery...';
  try {
    const { tex, missing } = await buildSurfaceTexture(SURFACES[kind]);
    if (token !== surfaceToken || !state.world || state.world.terrain.material !== mat) { tex.dispose(); return; }
    if (mat.map) mat.map.dispose();
    mat.map = tex; mat.vertexColors = false; mat.needsUpdate = true;
    state.surfaceCredit = SURFACES[kind].credit; refreshCredits();
    info.textContent = missing ? missing + ' image tiles were missing, so part of the ground is blank.' : '';
  } catch (err) {
    if (token !== surfaceToken) return;
    $('surface').value = 'colours';
    plain('Could not load the imagery: ' + err.message + '.');
  }
}
$('surface').addEventListener('change', (e) => applySurface(e.target.value));
$('trueSize').addEventListener('change', (e) => { state.trueSize = e.target.checked; if (state.currentCfg) showMap({ ...state.currentCfg }, worldToMetres(state.targetLevel)); });
