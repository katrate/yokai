"use client";

const CACHE_TTL = 24 * 60 * 60 * 1000; // 24h
const PAGES_CACHE_TTL = 1 * 60 * 60 * 1000; // 1h

function cacheKey(prefix: string, query: string): string {
  const safe = query
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `yokai_manga:${prefix}:${safe}`;
}

function isFresh(timestamp: number, ttl = CACHE_TTL): boolean {
  return Date.now() - timestamp < ttl;
}

/** Base URL of the Mangapark fetcher (Render). Set NEXT_PUBLIC_MANGA_FETCHER_URL.
 * Falls back to empty when not configured — manga features disabled. */
export function getFetcherBase(): string | null {
  if (typeof window === "undefined") return null;
  return (window as any).__MANGA_FETCHER_URL || null;
}

/** Fetch manga search via the Render fetcher (CORS-enabled, Mangapark behind Cloudflare). */
export async function fetchMangaSearchClient(
  query: string
): Promise<
  Array<{
    id: string;
    slug?: string;
    title: string;
    cover: string;
    author?: string;
    source: "mangapark";
  }>
> {
  if (typeof window === "undefined") return [];

  const fetcherBase = getFetcherBase();
  if (!fetcherBase) return [];

  const key = cacheKey("search", query);
  const cached = localStorage.getItem(key);
  if (cached) {
    try {
      const { ts, data } = JSON.parse(cached);
      if (isFresh(ts)) return data as any;
    } catch {}
  }

  try {
    const res = await fetch(`${fetcherBase}/fetch?mode=search&q=${encodeURIComponent(query)}`, {
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error(`Mangapark search ${res.status}`);
    const json = await res.json();
    const results = (json.results || []) as any[];
    if (results.length) {
      try {
        localStorage.setItem(key, JSON.stringify({ ts: Date.now(), data: results }));
      } catch {}
    }
    return results;
  } catch (e) {
    console.warn("Mangapark search client error:", e);
    return [];
  }
}

/** Fetch chapter list via the Render fetcher. Returns { chapters, total }. */
export async function fetchMangaChaptersClient(
  mangaId: string
): Promise<{
  chapters: Array<{
    id: string;
    chapterNumber: string;
    title: string;
    source: "mangapark";
  }>;
  total: number;
}> {
  if (typeof window === "undefined") return { chapters: [], total: 0 };

  const fetcherBase = getFetcherBase();
  if (!fetcherBase) return { chapters: [], total: 0 };

  const key = cacheKey("chapters", mangaId);
  const cached = localStorage.getItem(key);
  if (cached) {
    try {
      const parsed = JSON.parse(cached);
      if (parsed && typeof parsed.ts === "number" && isFresh(parsed.ts)) {
        if (Array.isArray(parsed.data)) {
          return { chapters: parsed.data as any, total: parsed.data.length };
        }
        return parsed.data as any;
      }
    } catch {}
  }

  try {
    const res = await fetch(`${fetcherBase}/fetch?mode=chapters&slug=${encodeURIComponent(mangaId)}`, {
      signal: AbortSignal.timeout(60000),
    });
    if (!res.ok) throw new Error(`Mangapark chapters ${res.status}`);
    const json = await res.json();
    const chapters = (json.chapters || []) as any[];
    const total = typeof json.total === "number" ? json.total : chapters.length;
    if (chapters.length) {
      try {
        localStorage.setItem(key, JSON.stringify({ ts: Date.now(), data: { chapters, total } }));
      } catch {}
    }
    return { chapters, total };
  } catch (e) {
    console.warn("Mangapark chapters client error:", e);
    return { chapters: [], total: 0 };
  }
}

/** Fetch chapter page image URLs via the Render fetcher.
 * Returns image URLs (on saita1a.imgeu2.lol) — browser loads them in <img> directly. */
export async function fetchMangaPagesClient(
  chapterId: string
): Promise<string[]> {
  if (typeof window === "undefined") return [];

  const fetcherBase = getFetcherBase();
  if (!fetcherBase) return [];

  const key = cacheKey("pages", chapterId);
  const cached = localStorage.getItem(key);
  if (cached) {
    try {
      const { ts, data } = JSON.parse(cached);
      if (isFresh(ts, PAGES_CACHE_TTL)) return data as string[];
    } catch {}
  }

  // chapterId is "slug/en/chapter-N"
  const parts = chapterId.split("/en/chapter-");
  const slug = parts[0];
  const chapterNum = parts[1] || "1";

  try {
    const res = await fetch(`${fetcherBase}/fetch?mode=pages&slug=${encodeURIComponent(slug)}&chapter=${encodeURIComponent(chapterNum)}`, {
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`Mangapark pages ${res.status}`);
    const json = await res.json();
    const pages = (json.pages || []) as string[];
    if (pages.length) {
      try {
        localStorage.setItem(key, JSON.stringify({ ts: Date.now(), data: pages }));
      } catch {}
    }
    return pages;
  } catch (e) {
    console.warn("Mangapark pages client error:", e);
    return [];
  }
}