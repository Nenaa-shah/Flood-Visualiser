/* Small helpers used everywhere. */

export const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
export const css = (hex) => '#' + hex.toString(16).padStart(6, '0');
export const chip = (hex) => '<span class="swatch" style="background:' + css(hex) + '"></span>';
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function seededRandom(seed) {                                    // same numbers every time for the same seed
  return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
                 t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

export function showFatal(html) {
  const box = document.createElement('div');
  box.id = 'error';
  box.innerHTML = '<div>' + html + '</div>';
  document.body.appendChild(box);
}

export function fmtPeople(n) {
  n = Math.round(n);
  const r = n >= 1000 ? Math.round(n / 100) * 100 : n >= 100 ? Math.round(n / 10) * 10 : n;
  return r.toLocaleString('en-US');
}

export function fmtDist(m) { return m >= 1000 ? (m / 1000).toFixed(1) + ' km' : Math.max(10, Math.round(m / 10) * 10) + ' m'; }

export function download(filename, text, mime) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const safeText = (s) => /^[=+\-@\t\r]/.test(String(s)) ? "'" + s : String(s);    // stops spreadsheets running names as formulas
export const csvCell = (v) => /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v);
// ---- real rainfall from Open-Meteo ----
const pad2 = (n) => String(n).padStart(2, '0');
export const isoDay = (d) => d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
