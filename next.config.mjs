import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import { configureDevWorkerAssets } from './lib/build/dev-worker-assets.mjs';

// TRUE EARTH: device reports name the exact build they measured.
function buildSha() {
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return '';
  }
}
// HORIZON FILL: the stand-in bundle cache must never read another build's
// bundles. The sha alone does not change for uncommitted edits, so a dirty
// tree adds the time this config was loaded (each build or dev-server start).
function buildStamp() {
  const sha = process.env.NEXT_PUBLIC_BUILD_SHA || buildSha();
  try {
    const dirty = execSync('git status --porcelain', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() !== '';
    return dirty ? `${sha}-${Date.now().toString(36)}` : sha;
  } catch {
    return sha;
  }
}
/** @type {import('next').NextConfig} */
const nextConfig = {
  // Isolate review builds from a running local server's generated files.
  distDir: process.env.FLY_BUILD_DIR || '.next',
  outputFileTracingRoot: fileURLToPath(new URL('.', import.meta.url)),
  // Keep the normal Turbopack path free of custom webpack configuration.
  // Next sets TURBOPACK before loading this file, including its default bundler.
  ...((process.env.FLY_BUILD_DIR || !process.env.TURBOPACK) ? {
    webpack(config, context) {
      // Node 25's incremental webpack WASM hash path fails on this workstation.
      if (process.env.FLY_BUILD_DIR) config.cache = false;
      return configureDevWorkerAssets(config, context);
    },
  } : {}),
  // A profile build names its functions by file and line (scripts/finish/pace.cjs).
  productionBrowserSourceMaps: process.env.FLY_SOURCE_MAPS === '1',
  reactStrictMode: true,
  env: { NEXT_PUBLIC_BUILD_SHA: process.env.NEXT_PUBLIC_BUILD_SHA || buildSha(), NEXT_PUBLIC_BUILD_STAMP: process.env.NEXT_PUBLIC_BUILD_STAMP || buildStamp() },

  // Required for the three.js ecosystem (Fly mode). Do NOT enable
  // experimental.cacheComponents — it breaks R3F canvas re-init on
  // back/forward navigation (pmndrs/react-three-fiber#3595).
  // R24 A (W1a): three-tile was removed from the dependency list — it is
  // VENDORED at lib/fly/vendor/three-tile/ (app source, transpiled anyway).
  transpilePackages: ['three', 'three-stdlib'],

  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'cdn.planespotters.net',
        pathname: '/photos/**',
      },
      {
        protocol: 'https',
        hostname: '*.planespotters.net',
        pathname: '/**',
      },
    ],
    formats: ['image/avif', 'image/webp'],
  },

  experimental: {
    optimizePackageImports: ['lucide-react'],
  },

  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'Permissions-Policy',
            value: 'geolocation=(self)',
          },
        ],
      },
      {
        // These two answer with map data that never changes and say so
        // themselves; a rule here would replace their year with 3 seconds.
        source: '/api/:path((?!land-cover|city-height).*)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, s-maxage=3, stale-while-revalidate=10',
          },
        ],
      },
      // SHIP PASS RL-8 (OFFLINE_SHELL): the worker script itself is never
      // cached by HTTP, so a new version (or the kill switch) reaches
      // returning players on their next visit.
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
      {
        source: '/models/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        // Images whose name ends with their content hash; pack.json, models and the two of the Earth map revalidate.
        source: '/finish/:path(.+-[0-9a-f]{8}\\.webp)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/hdri/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
