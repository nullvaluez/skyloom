import { NextResponse } from 'next/server';
import { providerURL, observationTime } from '@/lib/fly/provider-config.mjs';
import { providerGuard } from '../provider-guard.mjs';
import { thunders } from '@/lib/fly/finish/sky/weather.js';

const serveCell = providerGuard(24);

/**
 * Round 16 "Living World" — keyless CURRENT-WEATHER proxy.
 *
 * The sky in Fly mode was static: one cumulus deck, no visibility, no wind,
 * no rain, anywhere on Earth. This route answers "what is it actually doing
 * over the player right now" so the deck, the atmosphere and the precipitation
 * layer can be REAL.
 *
 * NO API KEYS (hard project rule). Two keyless sources, house failover pattern
 * (see app/api/aircraft/[hex]/info/route.js), both verified live 2026-07-24:
 *
 *   1. open-meteo — global, no key, everything we need in one `current` block.
 *      GET https://api.open-meteo.com/v1/forecast?latitude=..&longitude=..
 *          &current=temperature_2m,cloud_cover,wind_speed_10m,
 *                   wind_direction_10m,precipitation,snowfall,visibility,
 *                   weather_code&wind_speed_unit=ms&timezone=UTC
 *      hit 200 { current: { cloud_cover: 90 (%), wind_speed_10m: 4.1 (m/s),
 *                 wind_direction_10m: 137 (° FROM), precipitation: 0 (mm),
 *                 snowfall: 0 (cm), visibility: 49100 (m), weather_code: 3,
 *                 temperature_2m: 25.1 } }
 *      Licensed CC-BY 4.0 → it is a `kind:'data'` entry in lib/fly/assets.js.
 *
 *   2. aviationweather.gov METAR — US-centric but AUTHORITATIVE where it has
 *      stations (it is what a real pilot reads), and a genuinely independent
 *      failure domain.
 *      GET https://aviationweather.gov/api/data/metar?format=json&bbox=…
 *      hit 200 [ { icaoId, cover:'FEW', clouds:[{cover,base}], visib:'10+',
 *                  wdir, wspd (kt), temp, rawOb, lat, lon, name } … ]
 *      ⚠ `visib` is polymorphic: a number, "10+", or "1 1/2" — and "10+" is a
 *        REPORTING CEILING, not a measurement, so it must not read as haze
 *        (that is what the `visPlus` flag is for).
 *      ⚠ the array can be EMPTY over open ocean / outside the US — an empty
 *        array is a legitimate miss, not a failure: do not cool the source.
 *
 * THE ROUTE NEVER FABRICATES WEATHER. A total miss is `{ found: false }` with
 * HTTP 200 and the client renders the byte-identical no-weather baseline. It
 * never throws (React Query would retry-storm) and never returns a non-200.
 *
 * Requests are snapped to a 0.25° cell (both the memo key AND the coordinates
 * sent upstream) so a whole flight inside ~25 km is one upstream call, and so
 * we are a good citizen of two free services.
 */

// = WEATHER.cellDeg. Hard-coded rather than imported: this is a server
// boundary and the client already snaps its query key to the same grid, so
// the second snap is idempotent — not worth pulling the constants module in.
const CELL_DEG = 0.25;

const ATTEMPT_TIMEOUT_MS = 4500;
const COOLDOWN_FAIL_MS = 30_000;

// Current conditions are published every 10-15 minutes upstream.
const MEMO_HIT_MS = 10 * 60 * 1000;
const MEMO_MISS_MS = 2 * 60 * 1000;
// While nobody answers, the last report of a place stands in for so long: weather changes by the hour, not by the refusal.
const KEEP_MS = 60 * 60 * 1000;
// What stands in, and "nothing found because somebody failed", is asked again this soon.
const AGAIN_S = 30;
const MEMO_MAX = 500;

// A thunderstorm is seen from sixty kilometres off, so eight places round the player's own, near and far by turns, are asked whether it thunders there: one request for
// all, three fields, kept a quarter of an hour, and by cells twice as wide as the weather's. What they say stands on the horizon as a cloud
// (lib/fly/finish/sky/storm.js); a miss is an empty list and the answer never waits long for it.
const RING = Array.from({ length: 8 }, (_, i) => [i % 2 ? 70 : 28, (i * Math.PI) / 4 + 0.2]);
const RING_CELL_DEG = 0.5, RING_TIMEOUT_MS = 1800, RING_HIT_MS = 15 * 60 * 1000;
const rings = new Map();

// Contact-bearing UA — the R15 planespotters lesson (a bare UA is how you
// discover a 403 six months later). Public repo URL, no personal details.
const USER_AGENT = 'SkyTracker/1.0 (+https://github.com/nullvaluez/skyloom)';

const SM_TO_M = 1609.344;
const KT_TO_MPS = 0.514444;

/** @type {Map<string, { data: object, ts: number, ttl: number }>} */
const memo = new Map();
const cooldownUntil = new Map();

const num = (v) => (Number.isFinite(v) ? v : null);
const snap = (v) => Math.round(v / CELL_DEG) * CELL_DEG;

// METAR sky-cover token → an equivalent cloud-cover percentage (the midpoint
// of each octa band, which is exactly how a human reads them).
const COVER_PCT = {
  CLR: 0, SKC: 0, CAVOK: 0, NSC: 0, NCD: 0,
  FEW: 20, SCT: 45, BKN: 75, OVC: 100, OVX: 100, VV: 100,
};

// METAR present-weather tokens. Checked against wxString (or the pre-RMK part
// of rawOb) — the remark section is full of false friends.
const SNOW_RE = /(^|\s)[-+]?(VC)?(SH|TS|FZ|BL|DR)?(SN|SG|IC|PL)\b/;
const RAIN_RE = /(^|\s)[-+]?(VC)?(SH|TS|FZ)?(RA|DZ|GR|GS|UP)\b/;

// METAR carries intensity, not a rate. These are the conventional readings of
// the -/none/+ prefixes as mm in a 15-minute window (open-meteo's unit), used
// ONLY to drive precipitation density — never reported as a measurement.
const INTENSITY_MM = { light: 0.4, moderate: 1.2, heavy: 3 };

function haversineKm(aLat, aLon, bLat, bLon) {
  const R = 6371;
  const dLat = ((bLat - aLat) * Math.PI) / 180;
  const dLon = ((bLon - aLon) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((aLat * Math.PI) / 180) * Math.cos((bLat * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}

/** METAR `visib`: number (SM) | "10+" | "1 1/2" | "1/2SM" → { visM, visPlus }. */
function parseVisib(v) {
  if (v == null) return { visM: null, visPlus: false };
  if (typeof v === 'number') return { visM: Number.isFinite(v) ? v * SM_TO_M : null, visPlus: false };
  const raw = String(v).toUpperCase().replace(/SM/g, '').trim();
  if (!raw) return { visM: null, visPlus: false };
  const visPlus = raw.endsWith('+');
  const core = (visPlus ? raw.slice(0, -1) : raw).trim();
  let sm = 0;
  let any = false;
  for (const part of core.split(/\s+/)) {
    if (!part) continue;
    if (part.includes('/')) {
      const [n, d] = part.split('/').map(Number);
      if (Number.isFinite(n) && Number.isFinite(d) && d !== 0) {
        sm += n / d;
        any = true;
      }
    } else {
      const n = Number(part);
      if (Number.isFinite(n)) {
        sm += n;
        any = true;
      }
    }
  }
  return { visM: any ? sm * SM_TO_M : null, visPlus };
}

/** Present-weather string → { precip, precipMm }. */
function parsePresentWeather(wxString, rawOb) {
  let s = wxString ? String(wxString) : '';
  if (!s && rawOb) s = String(rawOb).split(' RMK')[0];
  s = s.toUpperCase();
  if (!s) return { precip: 'none', precipMm: 0 };
  const snow = SNOW_RE.test(s);
  const rain = !snow && RAIN_RE.test(s);
  if (!snow && !rain) return { precip: 'none', precipMm: 0 };
  const token = (snow ? SNOW_RE : RAIN_RE).exec(s)?.[0] ?? '';
  const mm = token.includes('+')
    ? INTENSITY_MM.heavy
    : token.includes('-')
      ? INTENSITY_MM.light
      : INTENSITY_MM.moderate;
  return { precip: snow ? 'snow' : 'rain', precipMm: mm };
}

/** Relative humidity from air and dew point (Magnus), for a station that reports both. */
function humidityPct(tempC, dewC) {
  if (!Number.isFinite(tempC) || !Number.isFinite(dewC)) return null;
  const e = (t) => Math.exp((17.625 * t) / (243.04 + t));
  return Math.round(Math.min(100, (100 * e(dewC)) / e(tempC)));
}

/** Rain over the last hours (mm), or null when the feed has none of them. */
function recentRainMm(hours) {
  const known = Array.isArray(hours) ? hours.filter(Number.isFinite) : [];
  return known.length ? Math.round(known.reduce((sum, mm) => sum + mm, 0) * 10) / 10 : null;
}

// WMO codes that mean frozen precipitation (open-meteo weather_code).
const WMO_SNOW = new Set([71, 73, 75, 77, 85, 86, 56, 57, 66, 67]);

const SOURCES = [
  {
    name: 'open-meteo',
    url: (lat, lon) => {
      const url=providerURL((process.env.SKYLOOM_WEATHER_URL || 'https://api.open-meteo.com/v1/forecast')+`?latitude=${lat}&longitude=${lon}` +
      '&current=temperature_2m,cloud_cover,wind_speed_10m,wind_direction_10m,' +
      'precipitation,snowfall,visibility,weather_code,relative_humidity_2m,cloud_cover_low,cloud_cover_mid,cloud_cover_high,cape,snow_depth&hourly=precipitation&past_hours=6&forecast_hours=1&wind_speed_unit=ms&timezone=UTC');
      if(process.env.SKYLOOM_WEATHER_KEY)url.searchParams.set('apikey',process.env.SKYLOOM_WEATHER_KEY);
      return url.toString();
    },
    normalize: (data) => {
      const c = data?.current;
      if (!c || typeof c !== 'object' || !Number.isFinite(c.cloud_cover)) return null;
      const snowCm = Number.isFinite(c.snowfall) ? c.snowfall : 0;
      const rainMm = Number.isFinite(c.precipitation) ? c.precipitation : 0;
      const code = Number.isFinite(c.weather_code) ? c.weather_code : null;
      let precip = 'none';
      let precipMm = 0;
      if (snowCm > 0) {
        // `precipitation` already carries the liquid equivalent of the snow;
        // the snowfall depth is only the KIND tie-break (density comes from mm).
        precip = 'snow';
        precipMm = Math.max(rainMm, snowCm);
      } else if (rainMm > 0) {
        precip = code != null && WMO_SNOW.has(code) ? 'snow' : 'rain';
        precipMm = rainMm;
      }
      return {
        observedAt: observationTime(c.time),
        cloudCoverPct: c.cloud_cover,
        windMps: num(c.wind_speed_10m),
        windDirDeg: num(c.wind_direction_10m),
        visM: num(c.visibility),
        visPlus: false,
        precip,
        precipMm,
        tempC: num(c.temperature_2m),
        humidityPct: num(c.relative_humidity_2m),
        low: num(c.cloud_cover_low), mid: num(c.cloud_cover_mid), high: num(c.cloud_cover_high), // percent, by height
        cape: num(c.cape), code: num(c.weather_code), baseM: null,
        wetMm: recentRainMm(data.hourly?.precipitation),
        // Snow on the ground (m), and where that was asked: height above the sea (m), latitude, longitude.
        snowM: num(c.snow_depth), groundM: num(data.elevation), snowAt: [num(data.latitude), num(data.longitude)],
        metarRaw: null,
        station: null,
      };
    },
  },
  {
    name: 'metar',
    url: (lat, lon) => {
      const minLat = Math.max(-90, lat - 0.8).toFixed(2);
      const maxLat = Math.min(90, lat + 0.8).toFixed(2);
      const minLon = (lon - 1.1).toFixed(2);
      const maxLon = (lon + 1.1).toFixed(2);
      return (
        (process.env.SKYLOOM_METAR_URL || 'https://aviationweather.gov/api/data/metar')+'?format=json' +
        `&bbox=${minLat},${minLon},${maxLat},${maxLon}`
      );
    },
    normalize: (data, lat, lon) => {
      if (!Array.isArray(data) || data.length === 0) return null;
      // Nearest station wins — a bbox over a metro area returns a dozen.
      let best = null;
      let bestKm = Infinity;
      for (const m of data) {
        if (!m || !Number.isFinite(m.lat) || !Number.isFinite(m.lon)) continue;
        const km = haversineKm(lat, lon, m.lat, m.lon);
        if (km < bestKm) {
          bestKm = km;
          best = m;
        }
      }
      if (!best) return null;

      // Max layer wins (a BKN deck under a FEW layer is a BKN sky).
      let cover = null, baseM = null;
      const layers = Array.isArray(best.clouds) ? best.clouds : [], at = [null, null, null];
      for (const l of layers) {
        const pct = COVER_PCT[String(l?.cover ?? '').toUpperCase()];
        if (pct != null && (cover == null || pct > cover)) cover = pct;
        // A station gives each layer's base in feet above itself: low cloud is under 2,000 m, high above 6,000.
        const m = Number.isFinite(l?.base) ? l.base * 0.3048 : null;
        if (pct == null || m == null) continue;
        const i = m < 2000 ? 0 : m < 6000 ? 1 : 2;
        at[i] = Math.max(at[i] ?? 0, pct);
        if (i === 0 && pct >= 20 && (baseM == null || m < baseM)) baseM = Math.round(m);
      }
      if (cover == null) {
        const pct = COVER_PCT[String(best.cover ?? '').toUpperCase()];
        if (pct != null) cover = pct;
      }
      if (cover == null) return null; // no sky condition = not a usable report

      const { visM, visPlus } = parseVisib(best.visib);
      const { precip, precipMm } = parsePresentWeather(best.wxString, best.rawOb);
      return {
        observedAt: observationTime(best.obsTime ?? best.reportTime),
        cloudCoverPct: cover,
        windMps: Number.isFinite(best.wspd) ? best.wspd * KT_TO_MPS : null,
        // 'VRB' (variable) is a string — no usable direction.
        windDirDeg: Number.isFinite(best.wdir) ? best.wdir : null,
        visM,
        visPlus,
        precip,
        precipMm,
        tempC: num(best.temp),
        humidityPct: humidityPct(best.temp, best.dewp),
        ...(at.some((v) => v != null) ? { low: at[0] ?? 0, mid: at[1] ?? 0, high: at[2] ?? 0 } : {}),
        cape: null, code: /(^|\s)[-+]?(VC)?TS/.test(String(best.wxString ?? '')) ? 95 : null, baseM,
        wetMm: null, // a METAR reports what falls now, not what fell
        metarRaw: best.rawOb ? String(best.rawOb) : null,
        station: best.icaoId ? String(best.icaoId) : null,
      };
    },
  },
];

/**
 * FIXED order, deliberately not sticky-preference: open-meteo has global
 * coverage, so a METAR-shaped gap (mid-ocean, outside the US) must not demote
 * it. The cooldown map covers the only case that matters — a source actually
 * being down.
 */
function orderedSources() {
  return SOURCES;
}

/** The places of the ring round a cell, [lat, lon]. */
function ringOf(lat, lon) {
  const wide = 111.2 * Math.max(0.05, Math.cos((lat * Math.PI) / 180));
  return RING.map(([km, way]) => [Math.max(-89.9, Math.min(89.9, lat + (km / 111.2) * Math.cos(way))), ((lon + (km / wide) * Math.sin(way) + 540) % 360) - 180]);
}

/** Where it thunders round about: { storms: [{ lat, lon, force 0..1 }], late: nobody has answered just now }. Never throws. */
async function stormsRound(cLat, cLon) {
  const snapped = (v) => Math.round(v / RING_CELL_DEG) * RING_CELL_DEG, lat = snapped(cLat), lon = snapped(cLon), key = `${lat},${lon}`, kept = rings.get(key);
  if (kept && Date.now() < kept.until) return kept;
  let storms = null;
  if ((cooldownUntil.get('ring') ?? 0) <= Date.now()) {
    try {
      const list = ringOf(lat, lon), at = (i) => list.map((p) => p[i].toFixed(2)).join(',');
      const url = providerURL((process.env.SKYLOOM_WEATHER_URL || 'https://api.open-meteo.com/v1/forecast') + `?latitude=${at(0)}&longitude=${at(1)}&current=weather_code,precipitation,cape&timezone=UTC`);
      if (process.env.SKYLOOM_WEATHER_KEY) url.searchParams.set('apikey', process.env.SKYLOOM_WEATHER_KEY);
      const response = await fetchWithTimeout(url.toString(), { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' }, cache: 'no-store' }, RING_TIMEOUT_MS);
      if (!response.data) throw new Error(String(response.status));
      storms = [response.data].flat().slice(0, RING.length).flatMap((p, i) => {
        const force = thunders({ code: p?.current?.weather_code, precipMm: p?.current?.precipitation, cape: p?.current?.cape });
        return force > 0 ? [{ lat: num(p.latitude) ?? list[i][0], lon: num(p.longitude) ?? list[i][1], force: Math.round(force * 100) / 100 }] : [];
      });
    } catch (error) {
      cooldownUntil.set('ring', Date.now() + COOLDOWN_FAIL_MS);
      console.warn(`weather ring ${error?.name ?? 'error'}`);
    }
  }
  rings.set(key, { storms: storms ?? kept?.storms ?? [], late: !storms, until: Date.now() + (storms ? RING_HIT_MS : MEMO_MISS_MS) });
  if (rings.size > MEMO_MAX) rings.delete(rings.keys().next().value);
  return rings.get(key);
}

/** { ok, status, data: the JSON or null }. The body is read here, under the same clock: one that never ends would hold up everybody over the same place. */
async function fetchWithTimeout(url, options = {}, timeoutMs = ATTEMPT_TIMEOUT_MS) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    const data = response.ok ? await response.json().catch((error) => { if (controller.signal.aborted) throw error; return null; }) : null;
    return { ok: response.ok, status: response.status, data };
  } finally {
    clearTimeout(timeoutId);
  }
}

function memoGet(key) {
  const hit = memo.get(key);
  if (!hit) return null;
  return Date.now() - hit.ts > hit.ttl ? null : hit.data;
}

/** The last report of this place, if there is one from within the hour. */
function lastReport(key) {
  const hit = memo.get(key);
  return hit?.data.found && Date.now() - hit.ts < KEEP_MS ? hit.data : null;
}

/** Whether a report holds for the full time: one that could not say whether it thunders round about is asked again as soon as a miss. */
const whole = (data) => data.found && !data.stormsLate;

function memoSet(key, data) {
  memo.set(key, { data, ts: Date.now(), ttl: whole(data) ? MEMO_HIT_MS : MEMO_MISS_MS });
  if (memo.size > MEMO_MAX) {
    const oldest = [...memo.entries()].sort((a, b) => a[1].ts - b[1].ts);
    for (let i = 0; i < oldest.length - Math.floor(MEMO_MAX * 0.75); i++) {
      memo.delete(oldest[i][0]);
    }
  }
}

function respond(data, cached, maxAge = whole(data) ? 600 : 120) {
  const ageMs=data.observedAt==null?null:Math.max(0,Date.now()-data.observedAt);
  return NextResponse.json({...data,availability:!data.found?'unavailable':ageMs==null||ageMs>90*60*1000?'delayed':'live',ageMs}, {
    headers: {
      // The browser asks every time; the cache in front of us answers for everybody over the same place.
      'Cache-Control': 'no-cache',
      'CDN-Cache-Control': `public, s-maxage=${maxAge}, stale-while-revalidate=${maxAge}`,
      'x-weather-source': data.source || 'none',
      'x-weather-cache': cached ? 'HIT' : 'MISS',
    },
  });
}

/** GET /api/weather?lat=..&lon.. — normalized current conditions (never throws). */
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const rawLat = searchParams.get('lat');
  const rawLon = searchParams.get('lon');
  // `Number(null)` is 0 — a MISSING parameter must not become Null Island and
  // come back as real weather (the R13 null-island boot-sun bug, same shape).
  const lat = rawLat == null || rawLat.trim() === '' ? NaN : Number(rawLat);
  const lon = rawLon == null || rawLon.trim() === '' ? NaN : Number(rawLon);

  // Junk coordinates never reach an upstream — same graceful shape.
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return NextResponse.json(
      { found: false, cell: null },
      { headers: { 'Cache-Control': 'public, s-maxage=600' } }
    );
  }

  const cLat = snap(lat);
  const cLon = snap(lon);
  const key = `${cLat.toFixed(2)},${cLon.toFixed(2)}`;
  return serveCell(request, key, () => loadWeather(cLat, cLon, key));
}

async function loadWeather(cLat, cLon, key) {
  const cached = memoGet(key);
  if (cached) return respond(cached, true);

  // Round about it is asked at the same time, for nothing: whatever becomes of that question, the report of the place itself stands.
  const now = Date.now(), round = stormsRound(cLat, cLon).catch(() => ({ storms: [], late: true }));
  let failed = 0;

  for (const source of orderedSources()) {
    if ((cooldownUntil.get(source.name) ?? 0) > now) { failed += 1; continue; }
    try {
      const response = await fetchWithTimeout(source.url(cLat, cLon), {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
        cache: 'no-store', // the memo above keeps ten minutes; Next's own cache would show the last visit's sky first
      });

      if (!response.ok) {
        failed += 1;
        cooldownUntil.set(source.name, Date.now() + COOLDOWN_FAIL_MS);
        console.warn(`weather ${source.name} ${response.status} — failing over`);
        continue;
      }

      const rec = source.normalize(response.data, cLat, cLon);
      if (!rec) continue; // legitimate no-data (empty bbox) — next source, no cooldown

      const { storms, late } = await round;
      const data = {
        found: true,
        retrievedAt: Date.now(),
        source: source.name,
        cell: { lat: cLat, lon: cLon },
        ...rec,
        storms, stormsLate: late,
      };
      memoSet(key, data);
      return respond(data, false);
    } catch (error) {
      failed += 1;
      cooldownUntil.set(source.name, Date.now() + COOLDOWN_FAIL_MS);
      console.warn(`weather ${source.name} ${error?.name ?? 'error'} — failing over`);
    }
  }

  // Somebody refused: what was true here a while ago is nearer to the sky than nothing.
  const last = failed ? lastReport(key) : null;
  if (last) return respond(last, true, AGAIN_S);

  // A real miss (open ocean, both sources thin) is worth a short negative
  // memo; a refusal is not — retry as soon as they are back.
  const miss = { found: false, source: null, retrievedAt: Date.now(), observedAt: null, cell: { lat: cLat, lon: cLon } };
  if (!failed) memoSet(key, miss);
  return respond(miss, false, failed ? AGAIN_S : undefined);
}
