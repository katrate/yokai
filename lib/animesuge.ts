import axios from "axios";
import * as cheerio from "cheerio";

export const ANIMESUGE_BASE = "https://animesuge.at";

const client = axios.create({
  timeout: 10000,
  headers: {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    Referer: "https://animesuge.at/",
    "X-Requested-With": "XMLHttpRequest",
  },
});

export function cleanTitleSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

/** Known high-accuracy slug mappings for popular anime */
const SLUG_OVERRIDES: Record<string, string> = {
  "one piece": "one-piece",
  "naruto": "naruto",
  "naruto shippuden": "naruto-shippuden",
  "bleach": "bleach",
  "chainsaw man": "chainsaw-man",
  "jujutsu kaisen": "jujutsu-kaisen-tv",
  "solo leveling": "solo-leveling",
  "attack on titan": "shingeki-no-kyojin",
  "demon slayer": "kimetsu-no-yaiba",
  "hunter x hunter": "hunter-x-hunter-2011",
  "my hero academia": "boku-no-hero-academia",
};

/** Get direct AnimeSuge website watch URL */
export function getAnimeSugeUrl(title: string, slug?: string): string {
  const finalSlug = slug || SLUG_OVERRIDES[title.toLowerCase().trim()] || cleanTitleSlug(title);
  return `${ANIMESUGE_BASE}/anime/${finalSlug}`;
}

export interface ExtractedPlayer {
  playerUrl: string | null;
  watchUrl: string;
  animeSlug: string;
  animeId: string | null;
  episodeId: string | null;
  /** Total number of episodes AnimeSuge lists for this anime */
  episodeCount: number;
  servers: Array<{
    name: string;
    type: "sub" | "dub";
    url: string;
  }>;
}

/** Search AnimeSuge for exact anime slug and anime ID */
export async function resolveAnime(title: string): Promise<{ slug: string; animeId: string | null }> {
  const normalized = title.toLowerCase().trim();
  if (SLUG_OVERRIDES[normalized]) {
    const slug = SLUG_OVERRIDES[normalized];
    try {
      const pageRes = await client.get(`${ANIMESUGE_BASE}/anime/${slug}`);
      const $ = cheerio.load(pageRes.data);
      const animeId = $(".watch-wrap").attr("data-id") || $("[data-id]").first().attr("data-id") || null;
      if (animeId) return { slug, animeId };
    } catch {
      // fallback to search
    }
  }

  // First try direct slug
  const directSlug = cleanTitleSlug(title);
  try {
    const pageRes = await client.get(`${ANIMESUGE_BASE}/anime/${directSlug}`);
    if (pageRes.status === 200) {
      const $ = cheerio.load(pageRes.data);
      const animeId = $(".watch-wrap").attr("data-id") || $("[data-id]").first().attr("data-id") || null;
      if (animeId) return { slug: directSlug, animeId };
    }
  } catch {
    // try filter search
  }

  // Filter search
  try {
    const searchRes = await client.get(`${ANIMESUGE_BASE}/filter?keyword=${encodeURIComponent(title)}`);
    const $ = cheerio.load(searchRes.data);

    let bestSlug = "";
    let exactSlug = "";

    $('a[href*="/anime/"]').each((_, el) => {
      const href = $(el).attr("href") || "";
      const text = $(el).attr("title") || $(el).text().trim();
      const match = href.match(/\/anime\/([^\/\?#]+)/);
      if (match && match[1]) {
        const slug = match[1];
        if (text.toLowerCase() === normalized || slug === directSlug) {
          exactSlug = slug;
          return false; // break
        }
        if (!bestSlug && text.toLowerCase().includes(normalized)) {
          bestSlug = slug;
        } else if (!bestSlug) {
          bestSlug = slug;
        }
      }
    });

    const finalSlug = exactSlug || bestSlug || directSlug;
    const pageRes = await client.get(`${ANIMESUGE_BASE}/anime/${finalSlug}`);
    const $anime = cheerio.load(pageRes.data);
    const animeId = $anime(".watch-wrap").attr("data-id") || $anime("[data-id]").first().attr("data-id") || null;

    return { slug: finalSlug, animeId };
  } catch (err: any) {
    console.warn("AnimeSuge resolution error:", err.message);
    return { slug: directSlug, animeId: null };
  }
}

/** Extract the PURE video player iframe embed from AnimeSuge.at */
export async function extractSugeVideoPlayer(
  title: string,
  episode: number = 1,
  mode: "sub" | "dub" = "sub",
  altTitle?: string
): Promise<ExtractedPlayer> {
  let { slug, animeId } = await resolveAnime(title);

  // English titles often miss on AnimeSuge; retry with the romaji title
  if (!animeId && altTitle && altTitle.trim() && altTitle.trim().toLowerCase() !== title.trim().toLowerCase()) {
    const alt = await resolveAnime(altTitle);
    if (alt.animeId) {
      slug = alt.slug;
      animeId = alt.animeId;
    }
  }

  const watchUrl = `${ANIMESUGE_BASE}/anime/${slug}`;

  if (!animeId) {
    return {
      playerUrl: null,
      watchUrl,
      animeSlug: slug,
      animeId: null,
      episodeId: null,
      episodeCount: 0,
      servers: [],
    };
  }

  try {
    // 1. Fetch episode list
    const epRes = await client.get(`${ANIMESUGE_BASE}/api/animesuge/episode/list?id=${animeId}`);
    const epData = epRes.data;
    if (!epData || !epData.result) {
      throw new Error(`Failed to load episodes for anime ${animeId}`);
    }

    const $ep = cheerio.load(epData.result);
    const epItems = $ep("[data-num], [data-number]");
    let targetEpId: string | null = null;

    // AnimeSuge stores the label in data-num ("Episode 12"); older markup
    // used data-number. Parse the number out of whichever is present.
    const epNumber = (el: any): number => {
      const raw =
        $ep(el).attr("data-num") ||
        $ep(el).attr("data-number") ||
        $ep(el).attr("title") ||
        "";
      const match = String(raw).match(/(\d+(?:\.\d+)?)/);
      return match ? parseFloat(match[1]) : NaN;
    };

    let episodeCount = 0;
    epItems.each((_, el) => {
      const n = epNumber(el);
      if (!Number.isFinite(n)) return;
      if (n > episodeCount) episodeCount = n;
      if (targetEpId === null && Math.abs(n - episode) < 0.001) {
        targetEpId = $ep(el).attr("data-id") || null;
      }
    });
    if (episodeCount === 0) episodeCount = epItems.length;

    if (!targetEpId) {
      targetEpId = epItems.first().attr("data-id") || null;
    }

    if (!targetEpId) {
      return {
        playerUrl: null,
        watchUrl,
        animeSlug: slug,
        animeId,
        episodeId: null,
        episodeCount,
        servers: [],
      };
    }

    // 2. Fetch server list for episode
    const serverRes = await client.get(`${ANIMESUGE_BASE}/api/animesuge/server/list?id=${targetEpId}`);
    const serverData = serverRes.data;
    if (!serverData || !serverData.result) {
      throw new Error(`Failed to load servers for episode ${targetEpId}`);
    }

    const $s = cheerio.load(serverData.result);
    const servers: Array<{ name: string; type: "sub" | "dub"; url: string }> = [];

    $s(".server-item").each((_, el) => {
      const serverType = ($s(el).attr("data-type") || "sub") as "sub" | "dub";
      const linkBase64 = $s(el).attr("data-link");
      const serverName = $s(el).text().trim() || "HD-1";

      if (linkBase64) {
        try {
          const decoded = Buffer.from(linkBase64, "base64").toString("utf8");
          servers.push({
            name: serverName,
            type: serverType,
            url: decoded,
          });
        } catch {}
      }
    });

    // Match preferred audio mode
    const matching = servers.filter((s) => s.type === mode);
    const chosen = matching.length > 0 ? matching[0] : servers[0];

    return {
      playerUrl: chosen?.url || null,
      watchUrl,
      animeSlug: slug,
      animeId,
      episodeId: targetEpId,
      episodeCount,
      servers,
    };
  } catch (err: any) {
    console.warn("Error extracting video player from AnimeSuge.at:", err.message);
    return {
      playerUrl: null,
      watchUrl,
      animeSlug: slug,
      animeId,
      episodeId: null,
      episodeCount: 0,
      servers: [],
    };
  }
}
