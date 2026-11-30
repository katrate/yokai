import type { MetadataRoute } from "next";
import { animeSlug } from "@/lib/slug";
import { getSiteUrl } from "@/lib/site";

const BASE = getSiteUrl();

export const revalidate = 86400;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [
    { url: BASE, lastModified: new Date(), changeFrequency: "daily", priority: 1 },
  ];

  try {
    const res = await fetch("https://graphql.anilist.co", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        query: `
          query {
            Page(page: 1, perPage: 100) {
              media(type: ANIME, sort: POPULARITY_DESC) {
                title { romaji english }
              }
            }
          }
        `,
      }),
      cache: "no-store",
    });

    if (res.ok) {
      const data = await res.json();
      const media: Array<{ title: { romaji: string; english: string | null } }> =
        data?.data?.Page?.media || [];
      const seen = new Set<string>();
      for (const item of media) {
        const slug = animeSlug(item.title.english || item.title.romaji);
        if (!slug || seen.has(slug)) continue;
        seen.add(slug);
        entries.push({
          url: `${BASE}/${slug}`,
          changeFrequency: "weekly",
          priority: 0.8,
        });
      }
    }
  } catch {
    // Sitemap still works with just the home page
  }

  return entries;
}
