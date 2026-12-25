import LaunchHome from '@/components/title/LaunchHome';
import { FIRST_PAINT } from '@/lib/fly/finish/screens/first-paint';
import { destinationById } from '@/lib/fly/destinations';
import { siteOrigin } from './site-origin';

export async function generateMetadata({ searchParams }) {
  const { fly } = await searchParams;
  const dest = destinationById(fly);
  if (!dest) return {};

  const title = 'Fly ' + dest.name + ' · Skyloom';
  const description = dest.region + ' · ' + dest.blurb;
  const image = {
    url: '/og/flight/' + dest.id,
    type: 'image/jpeg',
    width: 1280,
    height: 720,
    alt: 'An aerial view of ' + dest.name + ' in Skyloom',
  };
  const url = '/?fly=' + dest.id;
  return {
    title, description,
    ...(siteOrigin ? { alternates: { canonical: siteOrigin + url } } : {}),
    openGraph: { title, description, url, type: 'website', siteName: 'Skyloom', images: [image] },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  };
}

export default function Page() {
  return <><script dangerouslySetInnerHTML={{ __html: FIRST_PAINT }} /><LaunchHome /></>;
}
