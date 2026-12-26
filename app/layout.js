import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import { FAST_START_ACTIVE } from '@/lib/fly/launch-pass';
import { FIRST_PAINT } from '@/lib/fly/finish/screens/first-paint';
import { FIRST_EARTH, FIRST_FALL } from '@/lib/fly/finish/arrival/first-fall';
import { FINISH_ARRIVAL, FLIGHT_PLAN } from '@/lib/fly/fly-constants';
import { DESTINATIONS } from '@/lib/fly/destinations';
import { hoursOf } from '@/lib/fly/stills-manifest.mjs';
import { solarPosition } from '@/lib/fly/sun-model';
import { selectTitleSpot } from '@/lib/fly/title-start';

// The initial document is static. Preload the same stop the client will pick
// before hydration, without embedding saves or any live data in the HTML.
function preloadTitle(data, solar, choose) {
  const query = new URLSearchParams(location.search);
  let enabled = data.enabled;
  for (const token of query.getAll('flags').join(',').toUpperCase().split(',')) {
    if (token.trim() === 'FAST_START') enabled = true;
    if (token.trim() === '-FAST_START') enabled = false;
  }
  if (!(window.__flyFastStartOverride?.enabled ?? enabled) || window.__flyTitleBypass) return;
  if (['at','watch','fly','journey','captureTitle'].some(k => query.has(k))) return;
  // The fall to Earth stands in its place (lib/fly/finish/arrival/first-fall.js; the same test as in first-paint.js).
  const asked = query.getAll('flags').join(',').toUpperCase().split(',');
  if (data.falls && window.__flyFinishArrivalOverride?.enabled !== false && window.__flyFinishScreensOverride?.enabled !== false && !asked.includes('-FINISH_ARRIVAL') && !asked.includes('-FINISH_SCREENS')
    && !/^(low|medium)$/.test(localStorage.getItem('fly-quality-tier')) && !matchMedia('(pointer: coarse)').matches) return;
  const pin = query.get('sunUtc');
  const time = pin && (/^\d+$/.test(pin) ? Number(pin) : Date.parse(pin));
  const now = window.__flySunOverride ?? (Number.isFinite(time) ? time : Date.now());
  const elevation = d => Math.asin(solar(d.lon, d.lat, now).sinEl) * 180 / Math.PI;
  let saved;
  try { saved = JSON.parse(localStorage.getItem(data.key)); } catch { /* No saved flight. */ }
  const id = saved?.dest?.id ?? saved?.dest;
  const place = saved?.v === 1 ? data.stops.find(d => d.id === id) : choose(data.stops, data.cfg, 'satellite', elevation);
  if (!place?.shots.length) return;
  const el = elevation(place);
  const image = place.shots.reduce((best, s) => Math.abs(el - best.sun) <= Math.abs(el - s.sun) ? best : s);
  const link = document.createElement('link');
  link.rel = 'preload';
  link.as = 'image';
  link.fetchPriority = 'high';
  link.type = 'image/avif';
  link.imageSrcset = image.widths.map(w => image.base + w + '.avif ' + w + 'w').join(', ');
  link.imageSizes = image.widths.includes(3840) ? 'max(100vw, 356vh)' : '100vw';
  document.head.appendChild(link);
  const style = document.createElement('style');
  style.textContent = '.launch-screen .loading-photo{background-image:image-set(url(' + image.base +
    '1280.avif) type("image/avif"),url(' + image.base + '1280.webp) type("image/webp"))!important}' +
    '.launch-screen .loading-source{display:none}.launch-screen .map-source-list::after{content:' +
    JSON.stringify(place.name + ' · ' + data.credits[image.credit]) + '}';
  document.head.appendChild(style);
}

function titleScript() {
  const credits = [...new Set(DESTINATIONS.flatMap(d => hoursOf(d.id).map(s => s.credit)))];
  const source = still => ({
    sun: Math.round(still.sunElDeg * 100) / 100,
    credit: credits.indexOf(still.credit),
    base: still.avif[640].replace(/640\.avif$/, ''),
    widths: Object.keys(still.avif).map(Number),
  });
  const data = {
    enabled: FAST_START_ACTIVE.enabled, falls: FINISH_ARRIVAL.enabled, credits,
    key: FLIGHT_PLAN.lastSetupKey, cfg: FLIGHT_PLAN.titleSpot,
    stops: DESTINATIONS.map(({ id, name, lat, lon }) => ({ id, name, lat, lon, shots: hoursOf(id).filter(s => s.avif).map(source) })),
  };
  return '(' + preloadTitle.toString() + ')(' + JSON.stringify(data).replace(/</g,'\\u003c') + ',' + solarPosition.toString() + ',' + selectTitleSpot.toString() + ')';
}

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// SHIP PASS RL-5: share metadata. Absolute URLs come from NEXT_PUBLIC_SITE_URL
// (the owner sets the domain). With it unset, Next falls back at BUILD time:
// the Vercel production URL on Vercel, otherwise http://localhost:3000 (the
// page is prerendered), so a self-hosted build must set it. Measured in the
// venue: an unset build bakes localhost:3000 into og:image. The legacy
// shadowadsb.app domain is gone, and the copy leads
// with the real Earth (PLAYER_SURFACE: one look). The card is an in-game
// capture (public/og/README.md).
const SITE_URL = /^https?:\/\//.test(process.env.NEXT_PUBLIC_SITE_URL || "") ? process.env.NEXT_PUBLIC_SITE_URL : null;
const SHARE_DESCRIPTION = "Fly the real Earth: satellite imagery and terrain of the whole planet, live air traffic, airports to watch, guided journeys and free flight over famous places.";
const SHARE_IMAGE = { url: "/og/skyloom.jpg", width: 1200, height: 630, alt: "A Skyloom flight over the Grand Canyon, from the game's own renderer" };

export const metadata = {
  ...(SITE_URL ? { metadataBase: new URL(SITE_URL) } : {}),
  title: "Skyloom - Fly the living Earth",
  description: "Fly the real Earth: satellite imagery and terrain of the whole planet, live air traffic from real flights, airports to watch, guided journeys, takeoffs and landings, free flight over famous places, and a logbook of every plane you spot.",
  keywords: ["Skyloom", "flying game", "flight game", "flight simulator", "satellite", "ADS-B", "aviation", "3D", "exploration"],
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Skyloom",
  },
  formatDetection: {
    telephone: false,
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "/",
    title: "Skyloom - Fly the living Earth",
    description: SHARE_DESCRIPTION,
    siteName: "Skyloom",
    images: [SHARE_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: "Skyloom - Fly the living Earth",
    description: SHARE_DESCRIPTION,
    images: [SHARE_IMAGE.url],
  },
  icons: {
    icon: [
      { url: "/logo.webp" },
      { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/logo.webp" },
      { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
    ],
  },
};

export const viewport = {
  themeColor: "#09090b",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className="dark">
      <head>
        <script dangerouslySetInnerHTML={{ __html: titleScript() }} />
        {/* PWA meta tags */}
        <meta name="application-name" content="Skyloom" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="Skyloom" />
        <link rel="apple-touch-icon" href="/logo.webp" />
        
        {/* Splash screens for iOS */}
        <link
          rel="apple-touch-startup-image"
          href="/splash/apple-splash-2048-2732.png"
          media="(device-width: 1024px) and (device-height: 1366px)"
        />
        <link
          rel="apple-touch-startup-image"
          href="/splash/apple-splash-1170-2532.png"
          media="(device-width: 390px) and (device-height: 844px)"
        />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        {/* In front of the page itself, whose words come in a later piece of the stream: the first picture stands with the first bytes. The second script puts the live one over it, beside the body. */}
        <script dangerouslySetInnerHTML={{ __html: FIRST_PAINT }} />
        <div id="sk-first" aria-hidden="true" suppressHydrationWarning dangerouslySetInnerHTML={{ __html: FIRST_EARTH }} />
        <script dangerouslySetInnerHTML={{ __html: FIRST_FALL }} />
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  );
}
