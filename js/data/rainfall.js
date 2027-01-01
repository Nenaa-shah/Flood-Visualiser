/* Real rainfall from Open-Meteo. */
import { RAIN_ARCHIVE_URL, RAIN_FORECAST_URL, REAL_G, TL_DRAIN, TL_HOURS } from '../config.js';
import { $, clamp, isoDay } from '../utils.js';
import { state } from '../state.js';
import { buildTimeline, tlBase } from '../logic/storm.js';
import { applyDrainage } from '../logic/drainage.js';
import { fetchWithTimeout } from './load-place.js';
import { refreshAnalysis } from '../ui/flood-display.js';
import { setTimeline } from '../ui/timeline.js';
import { renderScenarioButtons } from '../ui/panel.js';
import { refreshCredits } from '../ui/surface.js';

{
  const latest = new Date(Date.now() - 7 * 864e5);       // the archive runs about 5 days behind
  $('rainDate').max = isoDay(latest);
}
$('rainSrc').addEventListener('change', (e) => { $('rainDate').style.display = e.target.value === 'past' ? 'block' : 'none'; });

async function fetchRain(lat, lon, source, date) {
  let url;
  if (source === 'forecast') {
    url = RAIN_FORECAST_URL + '?latitude=' + lat.toFixed(4) + '&longitude=' + lon.toFixed(4) + '&hourly=precipitation&forecast_days=7&timezone=auto';
  } else {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('pick a date first');
    const end = isoDay(new Date(new Date(date + 'T00:00:00Z').getTime() + 864e5));
    url = RAIN_ARCHIVE_URL + '?latitude=' + lat.toFixed(4) + '&longitude=' + lon.toFixed(4) + '&start_date=' + date + '&end_date=' + end + '&hourly=precipitation&timezone=auto';
  }
  const res = await fetchWithTimeout(url, {}, 20000);
  let json = null;
  try { json = await res.json(); } catch (e) { /* handled below */ }
  if (!res.ok || !json || json.error) throw new Error((json && json.reason) || 'HTTP ' + res.status);
  const times = json.hourly && json.hourly.time, pr = json.hourly && json.hourly.precipitation;
  if (!Array.isArray(times) || !Array.isArray(pr) || !times.length) throw new Error('no rainfall data came back');
  const series = pr.map(v => (typeof v === 'number' && v > 0) ? v : 0);
  let best = 0, bestSum = -1;                              // wettest 48-hour window
  for (let st = 0; st + TL_HOURS <= series.length; st++) {
    let sum = 0; for (let k = 0; k < TL_HOURS; k++) sum += series[st + k];
    if (sum > bestSum) { bestSum = sum; best = st; }
  }
  const w = series.slice(best, best + TL_HOURS), tt = times.slice(best, best + TL_HOURS);
  while (w.length < TL_HOURS) { w.push(0); tt.push(tt[tt.length - 1]); }
  return { series: w, times: tt };
}

function addRealScenario(data, source) {
  const probe = buildTimeline({ series: data.series });
  const levelM = clamp(probe.base + probe.peak, state.MIN_ELEV_M, state.MAX_ELEV_M);
  const peakRate = Math.max(...data.series);
  const sc = { name: source === 'forecast' ? 'Real forecast' : 'Real storm', real: true, series: data.series, times: data.times,
               levelM, mm: probe.total, label: probe.total.toFixed(0) + ' mm in 48 h',
               storm: clamp(0.25 + peakRate / 14, 0.25, 1), drops: clamp(peakRate / 10, 0, 1) * 3600 };
  state.currentCfg.scenarios = state.currentCfg.scenarios.filter(x => !x.real).concat(sc);
  state.scenarios = state.currentCfg.scenarios; applyDrainage();
  if (!/Open-Meteo/.test(state.currentCfg.credits)) state.currentCfg.credits += ' Rainfall: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a> (CC BY 4.0).';
  refreshCredits();
  renderScenarioButtons();
  refreshAnalysis();
  setTimeline(state.scenarios.length - 1);
  return sc;
}
$('rainBtn').onclick = async () => {
  const st = $('rainStatus');
  if (!state.currentCfg || state.currentCfg.kind !== 'place') { st.className = 'bad'; st.textContent = 'Load a real place first (open Place and search a city). Rain data needs a location.'; return; }
  const source = $('rainSrc').value;
  $('rainBtn').disabled = true; st.className = 'muted'; st.textContent = 'Fetching rainfall...';
  try {
    const data = await fetchRain(state.currentCfg.lat, state.currentCfg.lon, source, $('rainDate').value);
    const sc = addRealScenario(data, source);
    st.className = sc.mm < 1 ? 'warn' : 'muted';
    st.textContent = (sc.mm < 1 ? 'Almost no rain in this window (' + sc.mm.toFixed(1) + ' mm), so nothing floods. ' : '') +
      'Added "' + sc.name + '": ' + sc.mm.toFixed(0) + ' mm in 48 h, water peaks at +' + (sc.levelM - tlBase()).toFixed(1) +
      ' m' + (state.drains.on ? ' with the drains you set' : '') + '. Press Play. Model assumption: each mm of rain raises the water ' + REAL_G + ' m, and ' + Math.round(TL_DRAIN * 100) + ' % of it runs off every hour.';
  } catch (err) {
    st.className = 'bad'; st.textContent = 'Could not get rainfall: ' + err.message + '.';
  } finally { $('rainBtn').disabled = false; }
};
