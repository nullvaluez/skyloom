// Never publish a development host or derive a canonical URL from a request.
const configured = process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL && 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL);
export const siteOrigin = /^https?:\/\//.test(configured ?? '') ? new URL(configured).origin : null;
