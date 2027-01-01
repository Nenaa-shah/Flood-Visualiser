/* The storm timeline: play a storm hour by hour. */
import { TL_HOURS, TL_STEP } from '../config.js';
import { $, clamp, esc } from '../utils.js';
import { state } from '../state.js';
import { metresToWorld } from '../logic/grid.js';
import { buildTimeline, levelAtT, rainAtT, rainSoFar } from '../logic/storm.js';
import { drainRate } from '../logic/drainage.js';
import { setWaterLevel } from './flood-display.js';
import { resetSim } from './flow-mode.js';
import { renderDrains } from './drains.js';

let lastTlLevel = -1;

export function clockText(t) {
  if (state.tl.sc.times) {
    const d = new Date(state.tl.sc.times[0]);
    if (!isNaN(d)) { d.setMinutes(d.getMinutes() + Math.round(t * 60)); return d.toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); }
  }
  const hh = Math.floor(t % 24), mm = Math.floor((t % 1) * 60);
  return 'Day ' + (Math.floor(t / 24) + 1) + ', ' + String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
}

function drawGraph() {
  const cv = $('graph'), ctx = cv.getContext('2d'), W = cv.width, H = cv.height;
  ctx.clearRect(0, 0, W, H);
  if (!state.tl) return;
  const padL = 6, padB = 22, plotW = W - padL - 6, plotH = H - padB - 8, x = (t) => padL + t / TL_HOURS * plotW;
  ctx.fillStyle = '#7fb0bd';                                              // rainfall bars
  const bw = plotW / TL_HOURS;
  const rate = state.drains.on ? drainRate() / (state.simMode ? state.simRainMul || 1 : 1) : 0, top = Math.max(state.tl.maxRain, rate), barH = (v) => v / top * plotH * 0.95;
  state.tl.series.forEach((v, h) => {
    const bh = barH(v), over = state.drains.on ? barH(Math.max(0, v - rate)) : 0, w = Math.max(1, bw - 2);
    ctx.fillRect(x(h) + 1, 8 + plotH - bh + over, w, bh - over);
    if (over > 0) { ctx.fillStyle = '#7a3e9d'; ctx.fillRect(x(h) + 1, 8 + plotH - bh, w, over); ctx.fillStyle = '#7fb0bd'; }       // rain the drains cannot take
  });
  if (state.drains.on) { const y = 8 + plotH - barH(rate); ctx.strokeStyle = '#7a3e9d'; ctx.lineWidth = 2; ctx.setLineDash([8, 6]); ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + plotW, y); ctx.stroke(); ctx.setLineDash([]); }
  ctx.strokeStyle = state.simMode ? '#17697a' : '#1d2b36'; ctx.lineWidth = 3; ctx.beginPath();        // water level line, or the river flow in the simulation
  const maxRise = Math.max(state.tl.peak, 0.5);
  if (state.simMode) state.tl.lag.forEach((v, i) => { const f = 0.1 + 0.9 * clamp(v / 6, 0, 3), px = x(i * TL_STEP), py = 8 + plotH - f / 3.7 * plotH * 0.95; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
  else state.tl.rise.forEach((v, i) => { const px = x(i * TL_STEP), py = 8 + plotH - v / maxRise * plotH * 0.95; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
  ctx.stroke();
  ctx.strokeStyle = '#c2571a'; ctx.lineWidth = 1.5; ctx.beginPath();         // time cursor
  ctx.moveTo(x(state.tlT), 4); ctx.lineTo(x(state.tlT), 8 + plotH); ctx.stroke();
  ctx.fillStyle = '#556'; ctx.font = '20px system-ui, sans-serif';
  for (const h of [0, 12, 24, 36, 48]) ctx.fillText(h + 'h', clamp(x(h) - 10, 0, W - 34), H - 4);
  ctx.fillStyle = '#7fb0bd'; ctx.fillRect(W - 250, 12, 14, 14); ctx.fillStyle = '#334'; ctx.fillText('rain (mm/h)', W - 230, 25);
  ctx.fillStyle = state.simMode ? '#17697a' : '#1d2b36'; ctx.fillRect(W - 250, 34, 14, 14); ctx.fillStyle = '#334'; ctx.fillText(state.simMode ? 'river inflow' : 'water rise', W - 230, 47);
  if (state.drains.on) { ctx.fillStyle = '#7a3e9d'; ctx.fillRect(W - 250, 56, 14, 14); ctx.fillStyle = '#334'; ctx.fillText('more than drains take', W - 230, 69); }
}

export function updateTimelineText() {
  if (!state.tl) return;
  if (state.simMode) {
    $('clock').textContent = clockText(state.tlT);
    $('tlInfo').textContent = 'Rain now ' + (rainAtT(Math.min(state.tlT, TL_HOURS - 1e-6)) * state.simRainMul).toFixed(1) + ' mm/h, so far ' + (rainSoFar(state.tlT) * state.simRainMul).toFixed(0) + ' mm.' + drainText(rainAtT(Math.min(state.tlT, TL_HOURS - 1e-6)) * state.simRainMul);
    drawGraph(); return;
  }
  const rise = levelAtT(state.tlT) - state.tl.base;
  $('clock').textContent = clockText(state.tlT);
  $('tlInfo').textContent = 'Rain now ' + rainAtT(state.tlT).toFixed(1) + ' mm/h, so far ' + rainSoFar(state.tlT).toFixed(0) + ' of ' + state.tl.total.toFixed(0) +
    ' mm. Water ' + (rise >= 0 ? '+' : '') + rise.toFixed(1) + ' m (peak +' + state.tl.peak.toFixed(1) + ' m).' + drainText(rainAtT(state.tlT));
  drawGraph();
}

export function setTimeline(idx) {
  if (!state.scenarios.length) { state.tl = null; return; }
  state.tlIndex = clamp(idx, 0, state.scenarios.length - 1);
  state.tl = buildTimeline(state.scenarios[state.tlIndex], drainRate());
  state.tlT = 0;
  $('tlStorm').value = String(state.tlIndex);
  $('tlSlider').value = '0';
  $('tlPlay').innerHTML = '&#9654; Play';
  if (state.simMode && state.world) resetSim(); else updateTimelineText();
  renderDrains();
}

// the drains changed: same storm, same hour, new water
export function refreshTimeline() {
  if (!state.tl) return;
  state.tl = buildTimeline(state.scenarios[state.tlIndex], drainRate());
  if (state.tlMode) stepTimeline(0); else updateTimelineText();
}

// what the drains are doing right now
function drainText(rain) {
  if (!state.drains.on) return '';
  const rate = drainRate();
  return rain > rate ? ' Drains full: ' + (rain - rate).toFixed(1) + ' mm/h cannot get in.' : rate > 0 ? ' Drains ' + Math.round(rain / rate * 100) + '% full.' : '';
}

export function fillStormMenu() {
  const sel = $('tlStorm');
  sel.innerHTML = state.scenarios.map((sc, i) => '<option value="' + i + '">' + esc(sc.name) + ' (' + esc(sc.label) + ')</option>').join('');
  sel.value = String(clamp(state.tlIndex, 0, Math.max(0, state.scenarios.length - 1)));
}

function simSeek(t) {
  if (!state.tl || !state.world.sim) return;
  const target = clamp(t, 0, TL_HOURS) * 3600;
  if (target < state.world.sim.t - 1) resetSim();                 // going back in time means starting the simulation again
  state.simTarget = target; state.tlPlaying = false;
}

export function manualMode() {                                   // the person took over: stop the storm timeline
  state.tlMode = false; state.tlPlaying = false;
  $('tlPlay').innerHTML = '&#9654; Play';
}

export function seek(t) { if (state.simMode) { simSeek(t); return; } if (!state.tl) return; state.tlT = clamp(t, 0, TL_HOURS); state.tlMode = true; stepTimeline(0); }

export function stepTimeline(dt) {                               // returns true while the timeline is driving the water
  if (!state.tlMode || !state.tl || !state.world) return false;
  if (state.tlPlaying) {
    state.tlT += dt * state.tlSpeed;
    if (state.tlT >= TL_HOURS) { state.tlT = TL_HOURS; state.tlPlaying = false; $('tlPlay').innerHTML = '&#9654; Replay'; }
    $('tlSlider').value = String(state.tlT);
  }
  const lvl = metresToWorld(levelAtT(state.tlT));
  state.targetLevel = lvl;
  if (Math.abs(lvl - state.waterLevel) > 1e-4 || lastTlLevel < 0) setWaterLevel(lvl);
  lastTlLevel = lvl;
  const i = clamp(rainAtT(state.tlT) / 10, 0, 1);
  state.rainTarget = i * 3600;
  state.stormTarget = i > 0.02 ? 0.25 + 0.75 * i : 0;
  updateTimelineText();
  return true;
}
$('tlStorm').addEventListener('change', (e) => { const was = state.tlPlaying; setTimeline(parseInt(e.target.value, 10)); if (was) { state.tlMode = true; state.tlPlaying = true; } });
$('tlSpeed').addEventListener('change', (e) => { state.tlSpeed = parseFloat(e.target.value); });
$('tlSlider').addEventListener('input', (e) => { state.tlPlaying = false; $('tlPlay').innerHTML = '&#9654; Play'; seek(parseFloat(e.target.value)); });
$('tlPlay').onclick = () => {
  if (!state.tl) return;
  if (state.simMode) {
    if (state.tlPlaying) { state.tlPlaying = false; $('tlPlay').innerHTML = '&#9654; Play'; return; }
    if (state.world.sim.t >= TL_HOURS * 3600 - 1) resetSim();
    state.tlPlaying = true; state.simTarget = state.world.sim.t; $('tlPlay').innerHTML = '&#10074;&#10074; Pause';
    return;
  }
  if (state.tlPlaying) { state.tlPlaying = false; $('tlPlay').innerHTML = '&#9654; Play'; return; }
  if (state.tlT >= TL_HOURS) state.tlT = 0;
  state.tlMode = true; state.tlPlaying = true; lastTlLevel = -1;
  $('tlPlay').innerHTML = '&#10074;&#10074; Pause';
};
state.tlSpeed = parseFloat($('tlSpeed').value);
