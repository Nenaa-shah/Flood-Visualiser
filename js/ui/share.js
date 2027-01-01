/* Saving a picture and the share link. */
import { $, clamp } from '../utils.js';
import { state } from '../state.js';
import { metresToWorld, worldToMetres } from '../logic/grid.js';
import { camera, renderer, scene } from '../scene/stage.js';
import { setWaterLevel } from './flood-display.js';
import { manualMode } from './timeline.js';
import { setDrains } from './drains.js';
import { cmp, fillCompareMenus, readCompareChoice, renderCompare, restoreLive, setCompare, stateList } from './compare.js';

// ---- picture ----
function savePicture() {
  if (!state.world) return;
  if (cmp.on) renderCompare(); else renderer.render(scene, camera);
  const src = renderer.domElement, pr = src.width / innerWidth;
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(src, 0, 0);
  const label = (text, x, y, align) => {
    ctx.font = (13 * pr) + 'px system-ui, sans-serif';
    const w = ctx.measureText(text).width + 16 * pr;
    const left = align === 'right' ? x - w : x;
    ctx.fillStyle = 'rgba(29,43,54,0.82)'; ctx.fillRect(left, y, w, 24 * pr);
    ctx.fillStyle = '#fff'; ctx.fillText(text, left + 8 * pr, y + 17 * pr);
  };
  if (cmp.on) {
    const x = cmp.split * c.width;
    ctx.fillStyle = '#fff'; ctx.fillRect(x - pr, 0, 2 * pr, c.height);
    label('A: ' + cmp.A.name, x - 8 * pr, 10 * pr, 'right'); label('B: ' + cmp.B.name, x + 8 * pr, 10 * pr, 'left');
  }
  const tmp = document.createElement('div'); tmp.innerHTML = (state.currentCfg.credits || '') + (state.surfaceCredit ? ' ' + state.surfaceCredit : '');
  label(state.currentCfg.name + '. ' + tmp.textContent.trim() + ' Learning project, not a flood forecast.', 10 * pr, c.height - 34 * pr, 'left');
  c.toBlob((blob) => {
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = 'flood-view.png'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');
  if (cmp.on === false) restoreLive();
}
$('pngBtn').onclick = savePicture;

// ---- share link ----
export function shareUrl() {
  const u = new URL(location.href); u.search = ''; u.hash = '';
  const p = u.searchParams;
  if (state.currentCfg && state.currentCfg.kind === 'place') { p.set('lat', state.currentCfg.lat.toFixed(4)); p.set('lon', state.currentCfg.lon.toFixed(4)); p.set('km', String(state.currentCfg.widthKm)); }
  if ($('surface').value !== 'colours') p.set('surface', $('surface').value);
  if (state.night) p.set('night', '1');
  if (state.cbMode) p.set('cb', '1');
  if (state.drains.on) { p.set('drains', String(state.drains.capacity)); p.set('blocked', String(state.drains.blocked)); }
  if (state.simMode) p.set('sim', '1'); else if (!cmp.on && state.waterLevel > 0) p.set('lvl', worldToMetres(state.waterLevel).toFixed(1));
  if (cmp.on && !String(cmp.A.key).startsWith('p') && !String(cmp.B.key).startsWith('p')) { p.set('A', cmp.A.key); p.set('B', cmp.B.key); p.set('split', String(Math.round(cmp.split * 100))); }
  return u.toString();
}
$('shareBtn').onclick = async () => {
  const url = shareUrl(), box = $('shareUrl'), info = $('shareInfo');
  box.style.display = 'block'; box.value = url; box.select();
  try { await navigator.clipboard.writeText(url); info.textContent = 'Link copied.'; }
  catch (e) { info.textContent = 'Copy the link above. (Your browser did not allow automatic copying.)'; }
  info.textContent += ' It reopens this place and view for anyone who can open this page. Saved snapshots are not included.';
};

export function applyShareParams(p) {
  if (p.get('night') === '1') { $('night').checked = true; $('night').dispatchEvent(new Event('change')); }
  if (p.get('cb') === '1') { $('cb').checked = true; $('cb').dispatchEvent(new Event('change')); }
  if (p.has('drains')) { const n = (k, hi, d) => { const v = parseInt(p.get(k), 10); return isFinite(v) ? clamp(v, 0, hi) : d; }; setDrains({ on: true, capacity: n('drains', 50, 18), blocked: n('blocked', 100, 0) }); }
  if (p.get('sim') === '1') { $('simOn').checked = true; $('simOn').dispatchEvent(new Event('change')); }
  else if (p.has('lvl')) { const m = parseFloat(p.get('lvl')); if (isFinite(m)) { manualMode(); state.targetLevel = metresToWorld(clamp(m, state.MIN_ELEV_M, state.MAX_ELEV_M)); setWaterLevel(state.targetLevel); } }
  if (p.has('A') && p.has('B')) {
    fillCompareMenus();
    const keys = stateList().map(st => st.key);
    if (keys.includes(p.get('A'))) $('cmpA').value = p.get('A');
    if (keys.includes(p.get('B'))) $('cmpB').value = p.get('B');
    cmp.split = clamp((parseInt(p.get('split'), 10) || 50) / 100, 0.03, 0.97);
    readCompareChoice(); setCompare(true);
  }
}
