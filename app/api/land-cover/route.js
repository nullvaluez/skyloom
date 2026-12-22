import { createLandCoverService } from '@/lib/fly/land-cover-source.mjs';
import { landCoverURL, parseLandCoverQuery } from '@/lib/fly/land-cover-tiles.js';
import { providerGuard } from '../provider-guard.mjs';

// WILD_COVER: a 4 x 4 block of ESA WorldCover tiles, resampled from the public
// AWS copy. The answer never changes, so the CDN keeps it for good and only the
// first visitor to a place waits for the source.
export const runtime = 'nodejs';
export const maxDuration = 10;

const guard = providerGuard(240), load = createLandCoverService();

export async function GET(request) {
  const block = parseLandCoverQuery(new URL(request.url).search);
  if (!block) return new Response(null, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  return guard(request, landCoverURL(block.z, block.bx, block.by), () => load(block));
}
