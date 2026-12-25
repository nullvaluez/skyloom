import { basename, join } from 'node:path';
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
  const src = destinationById(id) && (STILLS[id]?.card ?? STILLS[id]?.day.src[1280]);
  if (!src) return new Response(null, { status: 404 });
  // Keep the static prefix visible to Next's file tracer. A dynamic path
  // directly under public/ copies the entire flight simulator into the function.
  const input = src.startsWith('/adventures/')
    ? join(process.cwd(), 'public/adventures', basename(src))
    : join(process.cwd(), 'public/stills', basename(src));
  const jpeg = await sharp(input).jpeg({ quality: 87 }).toBuffer();
  return new Response(jpeg, {
    headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=3600, s-maxage=86400' },
  });
}
