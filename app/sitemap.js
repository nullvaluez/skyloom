import { DESTINATIONS } from '@/lib/fly/destinations';
import { siteOrigin } from './site-origin';

export default function sitemap() {
  if (!siteOrigin) return [];
  return [
    { url: siteOrigin + '/' },
    ...DESTINATIONS.map(d => ({ url: siteOrigin + '/?fly=' + encodeURIComponent(d.id) })),
  ];
}
