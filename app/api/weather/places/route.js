import { DESTINATIONS } from '@/lib/fly/destinations';
import { providerURL } from '@/lib/fly/provider-config.mjs';
import { providerGuard } from '../../provider-guard.mjs';

/**
 * The sky over every featured place in one answer, so that the title opens where something can be seen
 * (lib/fly/finish/screens/good-view.js). Same keyless source as ../route.js; a miss is an empty list, never an error.
 */
const serve = providerGuard(12);
const KEEP_MS = 10 * 60 * 1000;
const RETRY_MS = 60 * 1000;
const LIST = DESTINATIONS;
const FIELDS = 'cloud_cover_low,cloud_cover_mid,cloud_cover_high,visibility,precipitation,weather_code,wind_speed_10m,wind_direction_10m';
let memo = { until: 0, body: null };

async function ask() {
  const at = (key) => LIST.map((d) => d[key].toFixed(2)).join(',');
  const url = providerURL(`${process.env.SKYLOOM_WEATHER_URL || 'https://api.open-meteo.com/v1/forecast'}?latitude=${at('lat')}&longitude=${at('lon')}&current=${FIELDS}&wind_speed_unit=ms&timezone=UTC`);
  if (process.env.SKYLOOM_WEATHER_KEY) url.searchParams.set('apikey', process.env.SKYLOOM_WEATHER_KEY);
  const answer = await fetch(url, { signal: AbortSignal.timeout(4000), cache: 'no-store' });
  if (!answer.ok) throw new Error(`weather ${answer.status}`);
  const list = await answer.json();
  return Object.fromEntries([list].flat().map(({ current: c }, i) => [LIST[i]?.id, c && { low: c.cloud_cover_low, mid: c.cloud_cover_mid, high: c.cloud_cover_high, visM: c.visibility, rainMm: c.precipitation, code: c.weather_code, windMps: c.wind_speed_10m, windDeg: c.wind_direction_10m }]).filter(([id, c]) => id && c));
}

export async function GET(request) {
  return serve(request, 'places', async () => {
    if (Date.now() > memo.until) {
      const places = await ask().catch(() => null);
      memo = { until: Date.now() + (places ? KEEP_MS : RETRY_MS), body: { places: places ?? memo.body?.places ?? {} } };
    }
    return Response.json(memo.body, { headers: { 'Cache-Control': 'public, max-age=300' } });
  });
}
