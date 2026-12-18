import { join } from 'node:path';
import sharp from 'sharp';
import { DESTINATIONS, destinationById } from '@/lib/fly/destinations';
import { STILLS } from '@/lib/fly/stills-manifest.mjs';

export const dynamic = 'force-static';
export const dynamicParams = false;

export function generateStaticParams() {
  return DESTINATIONS.map(({ id }) => ({ id }));
}

export async function GET(_request, { params }) {
  const { id } = await params;
  const src = destinationById(id) && STILLS[id]?.day.src[1280];
  if (!src) return new Response(null, { status: 404 });
  // Keep the in-game attribution strip and encode once at build time.
  const jpeg = await sharp(join(process.cwd(), 'public', src)).jpeg({ quality: 87 }).toBuffer();
  return new Response(jpeg, {
    headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=3600, s-maxage=86400' },
  });
}
