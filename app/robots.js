import { siteOrigin } from './site-origin';

export default function robots() {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/dev/'] },
    sitemap: siteOrigin ? siteOrigin + '/sitemap.xml' : undefined,
  };
}
