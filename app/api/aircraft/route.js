import { NextResponse } from 'next/server';
import { providerURL } from '@/lib/fly/provider-config.mjs';
import { TRAFFIC_CELL_DEG, trafficCell } from '@/lib/fly/traffic-cell.mjs';
import { providerGuard } from '../provider-guard.mjs';

const serveCell = providerGuard(60);

// Per-attempt upstream timeout. Keep short so a hung preferred source
// fails over inside the client's ~12s abort budget.
const ATTEMPT_TIMEOUT_MS = 3500;

// Cooldowns per source (module state — per server instance), by how often in a row it has refused or failed.
// adsb.fi answers again within six seconds of a 429: 45 s for the first one left a whole sky empty after a jump.
const COOLDOWN_RATE_MS = [6_000, 12_000, 24_000, 45_000];
const COOLDOWN_FAIL_MS = [15_000, 30_000, 60_000, 120_000];
// The feeds allow one question a second. Whoever comes sooner waits for his turn; nobody waits longer than TURN_MAX_MS.
const GAP_MS = 1_100;
const TURN_MAX_MS = 2_500;
// A feed that counts by the day (adsb.lol: 500) says how many are left. Its answers are shared for longer, it is not
// asked where an answer is younger than KNOWN_MS, and its last ones are kept for places nobody has an answer for.
const SHARE_COUNTED_MS = 8_000;
const KNOWN_MS = 20_000;
const RESERVE = 60;
// All feeds agree that nobody flies here: not asked again for a while. A feed that counts by the day is taken at its word for longer.
const EMPTY_MS = 15_000;
const NOBODY_MS = 5 * 60_000;

// Served when every feed rests or is down, with its age: the sky flies on from it for as long (TRAFFIC.quietMaxSec).
const STALE_MAX_MS = 300_000;
const CELLS_MAX = 500;

// Everybody in one cell shares an answer this long. Next's own fetch cache may not do it: it hands out what it has
// first, however old, and asks afterwards, so a cell last visited ten minutes ago threw every aircraft ten minutes back.
const SHARE_MS = 2_500;
// A feed whose own clock is this far behind is asked only when no other answers.
const LAG_MAX_MS = 60_000;
// A feed that wants a key now (401, 403) is left alone for a while.
const COOLDOWN_KEY_MS = 10 * 60_000;

/** For the browser: ask again every time. For a cache in front of us: three seconds. */
const FRESH = { 'Cache-Control': 'no-cache', 'CDN-Cache-Control': 'public, s-maxage=3, stale-while-revalidate=10' };

const cooldownUntil = new Map();
/** Feeds that want a key, until when: they cannot say anything, so nobody waits for their word. */
const lockedUntil = new Map();
/** When a counted feed last said "nobody", by cell. @type {Map<string, number>} */
const nobodyAt = new Map();
/** Refusals and failures in a row, by feed. */
const strikes = new Map();
/** When a feed may be asked next. */
const freeAt = new Map();
/** What is left of a day's allowance. @type {Map<string, { left: number, until: number }>} */
const allowance = new Map();
/** Cells where every feed said "nobody". @type {Map<string, { payload: object, ts: number, source: string }>} */
const lastEmpty = new Map();
/** @type {Map<string, { payload: object, ts: number, source: string }>} */
const lastGood = new Map();

/**
 * Keyless community readsb aggregators, always asked in this order: adsb.fi
 * counts by the second, adsb.lol by the day (500, December 2026), so it is
 * the reserve; airplanes.live wants a key now (403). Whoever hangs or fails
 * rests for longer each time, so a dead first one costs little.
 */
const SOURCES = [
  {
    name: 'adsb.fi',
    url: (lat, lon, dist) =>
      providerURL(process.env.SKYLOOM_ADSB_FI_URL || 'https://opendata.adsb.fi/api/v2/lat/{lat}/lon/{lon}/dist/{dist}',{lat,lon,dist}).toString(),
  },
  {
    name: 'adsb.lol',
    url: (lat, lon, dist) => providerURL(process.env.SKYLOOM_ADSB_LOL_URL || 'https://api.adsb.lol/v2/lat/{lat}/lon/{lon}/dist/{dist}',{lat,lon,dist}).toString(),
  },
  {
    name: 'airplanes.live',
    url: (lat, lon, dist) => providerURL(process.env.SKYLOOM_AIRPLANES_URL || 'https://api.airplanes.live/v2/point/{lat}/{lon}/{dist}',{lat,lon,dist}).toString(),
  },
];

function isRateLimited(status) {
  // 420 = "Enhance Your Calm" (adsb.lol); 429 = standard rate limit
  return status === 429 || status === 420;
}

/** A feed rests: longer each time, or as long as it asks for itself. */
function rest(name, table, response) {
  const n = strikes.get(name) ?? 0, asked = Number(response?.headers?.get?.('retry-after')) * 1000;
  strikes.set(name, n + 1);
  cooldownUntil.set(name, Date.now() + Math.max(table[Math.min(n, table.length - 1)], Math.min(asked || 0, 120_000)));
}

/** Keeps what a feed says about its day (x-ratelimit-remaining, -reset in seconds). */
function count(name, response) {
  const left = Number(response.headers.get('x-ratelimit-remaining') ?? NaN), reset = Number(response.headers.get('x-ratelimit-reset') ?? NaN);
  if (Number.isFinite(left)) allowance.set(name, { left, until: Date.now() + (Number.isFinite(reset) ? reset : 3600) * 1000 });
}
const counted = (name) => { const a = allowance.get(name); return a && a.until > Date.now() ? a : null; };
/** Whether a question to this feed is worth one of its day. */
function worthIt(name, known) {
  const day = counted(name);
  if (!day) return true;
  return known ? day.left >= RESERVE && Date.now() - known.ts > KNOWN_MS : day.left > 0;
}

/** Waits for this feed's turn; false when that would take too long. */
async function turn(name) {
  const now = Date.now(), at = Math.max(now, freeAt.get(name) ?? 0);
  if (at - now > TURN_MAX_MS) return false;
  freeAt.set(name, at + GAP_MS);
  if (at > now) await new Promise((ok) => setTimeout(ok, at - now));
  return true;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = ATTEMPT_TIMEOUT_MS) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
  }
}

function cacheKey(lat, lon, dist) {
  return `${lat}|${lon}|${dist}`;
}

/** The last good answer of this cell, or of a neighbour while it has none. */
function findStale(lat, lon, dist) {
  const exact = lastGood.get(cacheKey(lat, lon, dist));
  const now = Date.now();
  if (exact && now - exact.ts < STALE_MAX_MS) return exact;

  const qLat = Number(lat);
  const qLon = Number(lon);
  let best = null;
  let bestD = Infinity;
  for (const [key, entry] of lastGood) {
    if (now - entry.ts >= STALE_MAX_MS) continue;
    const [eLat, eLon, eDist] = key.split('|');
    if (eDist !== String(dist)) continue;
    const d = Math.hypot(Number(eLat) - qLat, Number(eLon) - qLon);
    if (d < bestD && d < TRAFFIC_CELL_DEG * 1.5) {
      bestD = d;
      best = entry;
    }
  }
  return best;
}

function softUnavailable(lastStatus, stale) {
  if (stale) {
    return NextResponse.json(
      { ...stale.payload, stale: true, availability: 'delayed', error: 'serving_stale', ageMs: Date.now() - stale.ts },
      {
        status: 200,
        headers: {
          ...FRESH,
          'x-adsb-source': stale.source,
          'x-adsb-stale': '1',
        },
      }
    );
  }

  // Always 200 + empty so clients soft-fail (dead reckoning) instead of
  // React Query retry-storming 503/429 during a cooldown window.
  return NextResponse.json(
    {
      error: isRateLimited(lastStatus) ? 'rate_limited' : 'all upstream sources unavailable',
      ac: [],
      availability: 'unavailable', source: null, retrievedAt: Date.now(),
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store',
        'x-adsb-unavailable': String(lastStatus || 503),
      },
    }
  );
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const lat = searchParams.get('lat');
  const lon = searchParams.get('lon');
  const dist = searchParams.get('dist') || '250';

  if (!lat?.trim() || !lon?.trim()) {
    return NextResponse.json(
      { error: 'Missing required parameters: lat and lon' },
      { status: 400 }
    );
  }

  if (!Number.isFinite(+lat) || !Number.isFinite(+lon) || Math.abs(+lat) > 90 || Math.abs(+lon) > 180 ||
      !Number.isInteger(+dist) || +dist < 1 || +dist > 250) {
    return NextResponse.json({ error: 'Invalid coordinates or radius' }, { status: 400 });
  }
  const qLat = trafficCell(lat).toFixed(2);
  const qLon = trafficCell(lon).toFixed(2);
  const radius = String(Number(dist));
  const key = cacheKey(qLat, qLon, radius);
  return serveCell(request, key, () => loadTraffic(qLat, qLon, radius, key));
}

async function loadTraffic(qLat, qLon, dist, key) {

  const now = Date.now();
  const shared = lastGood.get(key);
  if (shared && now - shared.ts < (counted(shared.source) ? SHARE_COUNTED_MS : SHARE_MS)) return NextResponse.json(shared.payload, { headers: { ...FRESH, 'x-adsb-source': shared.source } });
  const nobody = lastEmpty.get(key);
  if (nobody && now - nobody.ts < EMPTY_MS) return NextResponse.json(nobody.payload, { headers: { ...FRESH, 'x-adsb-source': nobody.source, 'x-adsb-empty': 'all-sources' } });
  let lastStatus = 0;
  let attempted = 0;
  // First source that answered 200 with a valid but EMPTY aircraft list. Held
  // rather than returned so the rest of the rotation gets a chance to disagree
  // — see the ac.length === 0 branch below.
  /** @type {{ payload: object, source: string } | null} */
  let emptyCandidate = null;
  /** The least late of the feeds that lag. @type {{ payload: object, source: string, lag: number } | null} */
  let late = null;
  /** How many feeds could say anything at all about this cell. */
  let asleep = 0;
  const known = findStale(qLat, qLon, dist);

  for (const source of SOURCES) {
    if ((lockedUntil.get(source.name) ?? 0) > Date.now()) continue;
    if (counted(source.name) && Date.now() - (nobodyAt.get(key) ?? -Infinity) < NOBODY_MS) continue;
    if ((cooldownUntil.get(source.name) ?? 0) > Date.now() || !worthIt(source.name, known) || !(await turn(source.name))) { asleep += 1; continue; }
    attempted += 1;
    try {
      const upstreamUrl = source.url(qLat, qLon, dist);
      const response = await fetchWithTimeout(upstreamUrl, { cache: 'no-store' });
      count(source.name, response);

      if (!response.ok) {
        lastStatus = response.status;
        if (response.status === 401 || response.status === 403) lockedUntil.set(source.name, Date.now() + COOLDOWN_KEY_MS);
        else rest(source.name, isRateLimited(response.status) ? COOLDOWN_RATE_MS : COOLDOWN_FAIL_MS, response);
        console.warn(`ADS-B source ${source.name} ${response.status} — failing over`);
        continue;
      }

      const data = await response.json();
      // Normalize shapes: adsb.fi serves the list as `aircraft` (and `now`
      // in epoch seconds — the client worker normalizes s/ms defensively).
      const ac = Array.isArray(data.ac)
        ? data.ac
        : Array.isArray(data.aircraft)
          ? data.aircraft
          : null;
      if (!ac) {
        rest(source.name, COOLDOWN_FAIL_MS);
        console.warn(`ADS-B source ${source.name} returned no aircraft array — failing over`);
        continue;
      }
      strikes.delete(source.name);

      const payload = { ...data, ac, aircraft: undefined, source: source.name, retrievedAt: Date.now(), availability: 'live' };

      // A WELL-FORMED EMPTY ANSWER IS NOT A HEALTHY ANSWER. A degraded
      // aggregator whose spatial index has fallen over still answers 200 with
      // `{"ac":[],"msg":"No error","total":0}` — syntactically perfect, and
      // indistinguishable from real airspace by every check above. Observed
      // live: adsb.lol served 0 rows for Manhattan/LAX/Tokyo/Sydney at dist
      // 250 while adsb.fi and airplanes.live served ~1050 for the same point
      // (its non-geographic /v2/mil was still fine — the index, not the host).
      //
      // Accepting that as success is a TOTAL live-traffic kill, not a
      // degradation: the client engine's stale ladder only ever ages tracks
      // out, so a run of empty batches deletes every aircraft in the sky
      // (measured 281 -> 253 -> 0).
      //
      // So an empty result is held as a CANDIDATE and the rotation continues.
      // Only if every source agrees the cell is empty do we return it — over
      // genuinely quiet airspace (mid-ocean, small hours) that is the honest
      // answer, and it costs one extra upstream call per poll cell there.
      // Deliberately NOT a cooldown: an empty cell is not misbehaviour, and
      // cooling every source over quiet airspace would strand the rotation.
      if (ac.length === 0) {
        if (!emptyCandidate) emptyCandidate = { payload, source: source.name };
        if (counted(source.name)) { nobodyAt.delete(key); nobodyAt.set(key, Date.now()); if (nobodyAt.size > CELLS_MAX) nobodyAt.delete(nobodyAt.keys().next().value); }
        console.warn(`ADS-B source ${source.name} returned 0 aircraft — trying next source`);
        continue;
      }

      const stamp = data.now < 1e11 ? data.now * 1000 : data.now, lag = Date.now() - stamp;
      if (lag > LAG_MAX_MS) {
        if (!late || lag < late.lag) late = { payload: { ...payload, availability: 'delayed' }, source: source.name, lag };
        console.warn(`ADS-B source ${source.name} is ${Math.round(lag / 1000)} s behind — trying next source`);
        continue;
      }

      // Only NON-EMPTY payloads become last-good. Caching an empty one would
      // poison the stale path, which exists to hold the last real frame
      // through an outage.
      lastGood.delete(key);
      lastGood.set(key, { payload, ts: Date.now(), source: source.name });

      // Nobody gets an answer older than STALE_MAX_MS, so nobody keeps one. A map holds its keys in the order they came.
      for (const [cell, entry] of lastGood) {
        if (lastGood.size <= CELLS_MAX && Date.now() - entry.ts < STALE_MAX_MS) break;
        lastGood.delete(cell);
      }

      return NextResponse.json(payload, {
        headers: {
          ...FRESH,
          'x-adsb-source': source.name,
        },
      });
    } catch (error) {
      lastStatus = error.name === 'AbortError' ? 504 : 502;
      rest(source.name, COOLDOWN_FAIL_MS);
      console.warn(`ADS-B source ${source.name} ${error.name ?? 'error'} — failing over`);
    }
  }

  if (late) return NextResponse.json(late.payload, { headers: { ...FRESH, 'x-adsb-source': late.source } });

  // Every feed that could be asked agreed that the cell is empty. That is a
  // real answer. It is kept only when no feed was asleep: one that is empty
  // because it is broken must not speak for the others.
  if (emptyCandidate) {
    if (known && asleep) return softUnavailable(lastStatus, known); // somebody flew here a minute ago
    if (!asleep) { lastEmpty.set(key, { ...emptyCandidate, ts: Date.now() }); if (lastEmpty.size > 80) lastEmpty.delete(lastEmpty.keys().next().value); }
    return NextResponse.json(emptyCandidate.payload, {
      headers: {
        ...FRESH,
        'x-adsb-source': emptyCandidate.source,
        'x-adsb-empty': 'all-sources',
      },
    });
  }

  // Nothing attempted ⇒ every source still cooling. Prefer stale over 503.
  if (attempted === 0) {
    console.warn('ADS-B all sources cooling — serving stale/empty');
  }

  return softUnavailable(lastStatus, known);
}
