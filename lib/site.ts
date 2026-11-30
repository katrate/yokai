const FALLBACK = "http://localhost:3000";

/**
 * Public origin of the site. Uses an explicit override in production, otherwise
 * Vercel's system URLs, so sitemap/robots/metadata never point at localhost
 * once deployed.
 */
export function getSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/$/, "");

  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  if (vercel) return `https://${vercel.replace(/\/$/, "")}`;

  return FALLBACK;
}
