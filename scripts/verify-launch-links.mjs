// Run against an isolated production build with NEXT_PUBLIC_SITE_URL set.
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { DESTINATIONS } from '../lib/fly/destinations.js';

const root = process.env.FLY_URL;
assert.match(root, /^http:\/\/127\.0\.0\.1:\d+$/);
const get = pathname => fetch(root + pathname, { headers: { 'User-Agent': 'Twitterbot/1.0' } });
const xml = await (await get('/sitemap.xml')).text();
const robots = await (await get('/robots.txt')).text();
assert.ok(robots.includes('Disallow: /api/') && robots.includes('/sitemap.xml'));
assert.equal((xml.match(/<loc>/g) ?? []).length, DESTINATIONS.length + 1);

for (const { id, name } of DESTINATIONS) {
  const link = '/?fly=' + id;
  assert(xml.includes(link), 'Missing sitemap entry ' + id);
  const response = await get(link);
  assert.equal(response.status, 200);
  const head = (await response.text()).split('</head>')[0];
  const card = '/og/flight/' + id;
  assert(head.includes('content="Fly ' + name + ' · Skyloom"'), 'Title ' + id);
  for (const property of ['og:image', 'twitter:image']) {
    const tag = head.split('<meta ').find(s => s.startsWith('property="'+property+'"') || s.startsWith('name="'+property+'"'));
    assert(tag?.split('>')[0].includes(card+'"'), 'Wrong ' + property + ' for ' + id);
  }
  const photo = await get(card);
  assert.equal(photo.headers.get('content-type'), 'image/jpeg');
  const metadata = await sharp(Buffer.from(await photo.arrayBuffer())).metadata();
  assert.deepEqual([metadata.width,metadata.height],[1280,720]);
  console.log('PASS',id);
}
assert.equal((await get('/og/flight/unknown')).status,404);
assert((await (await get('/?fly=unknown')).text()).includes('/og/skyloom.jpg'));
console.log('PASS crawler cards, unknown destination fallback, robots and sitemap');
