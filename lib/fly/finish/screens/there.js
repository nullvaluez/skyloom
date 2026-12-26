import { solarPosition } from '../../sun-model.js';
import { hoursAhead } from '../newyear/when.js';

/** What it is like at a place this minute, in words: its hour, what its sun does next, its sky. Pure but for weatherOf(). */
const DEG = 180 / Math.PI;
const MIN = 60e3;

/** The time of day at a place, in hours: 13.5 is half past one. */
export function hoursAt({ tz, lat, lon }, now = globalThis.window?.__flySunOverride ?? Date.now()) {
  const h = now / 36e5 + (Number.isFinite(lat) ? hoursAhead(lat, lon, now) : Number.isFinite(tz) ? tz : Math.round(lon / 15));
  return ((h % 24) + 24) % 24;
}
export const clockAt = (place, now) => { const m = Math.floor(hoursAt(place, now) * 60 + 1e-6); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

const height = ({ lat, lon }, t) => Math.asin(solarPosition(lon, lat, t).sinEl) * DEG;
/** Minutes until the sun of a place crosses the horizon, within the next `most`, or null. */
function crossing(place, t, most) {
  const up = height(place, t) > -0.8;
  for (let m = 1; m <= most; m++) if (height(place, t + m * MIN) > -0.8 !== up) return m;
  return null;
}
const span = (m) => (m < 1.5 ? 'a minute' : m < 90 ? `${m} minutes` : `${Math.round(m / 60)} hours`);

/** One word for its light: what the title says as well. */
export function lightWord(place, t) {
  const h = height(place, t), rising = height(place, t + 5 * MIN) > h;
  return h > 7 ? (h < 18 ? 'Low sun' : 'Day') : h > -0.8 ? (rising ? 'First light' : 'Golden hour') : h > -7 ? (rising ? 'Dawn' : 'Blue hour') : 'Night';
}

export function sunWords(place, t) {
  const up = height(place, t) > -0.8, m = crossing(place, t, 180);
  if (m != null) return up ? `the sun goes down in ${span(m)}` : `the sun comes up in ${span(m)}`;
  return up ? (height(place, t) < 20 ? 'the sun stands low' : 'the sun stands high') : 'it is night';
}

/** The sky as it is drawn (runtime.sky), in a word. A deck has gaps with light in them unless it rains out of it: that is not overcast to anybody who looks. */
export function drawnSky(sky) {
  const f = sky?.field;
  if (!f?.placed) return null;
  if (f.storm > 0.5) return 'Thunderstorms';
  if (f.snow > 0.05) return 'Snow';
  if (f.rain > 0.05) return 'Rain';
  if (f.deck > 0.83) return 'Overcast';
  if (f.deck > 0.35) return 'Broken cloud';
  if (f.mid > 0.55) return 'High cloud';
  return f.cover > 0.16 ? 'Scattered cloud' : f.cover > 0.06 ? 'A few clouds' : f.high > 0.6 ? 'Thin high cloud' : 'Clear sky';
}

export function skyWords(wx) {
  if (!wx?.found) return null;
  const c = wx.cloudCoverPct;
  const sky = wx.precip === 'snow' ? 'Snow' : wx.precip === 'rain' ? 'Rain' : Number.isFinite(wx.visM) && wx.visM < 1500 ? 'Fog' : !Number.isFinite(c) ? null : c < 12 ? 'Clear sky' : c < 40 ? 'Few clouds' : c < 75 ? 'Broken cloud' : 'Overcast';
  const knots = Number.isFinite(wx.windMps) ? Math.round(wx.windMps * 1.944) : null;
  return [sky, Number.isFinite(wx.tempC) && `${String(Math.round(wx.tempC)).replace('-', '−')} ${Math.round(wx.tempC) === 1 ? 'degree' : 'degrees'}`, knots >= 8 && `${knots} knots of wind`].filter(Boolean).join(', ') || null;
}

const asked = new Map();
/** The report for a place, asked once in ten minutes. Resolves to null when nobody knows. */
export function weatherOf({ lat, lon }) {
  const key = `${lat.toFixed(1)}/${lon.toFixed(1)}`, now = Date.now(), old = asked.get(key);
  if (old && now - old.at < 6e5) return old.wx;
  const wx = fetch(`/api/weather?lat=${lat}&lon=${lon}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  asked.set(key, { at: now, wx });
  return wx;
}
