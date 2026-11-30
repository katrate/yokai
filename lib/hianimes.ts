import { titleSimilarity } from "./anilist";

const SEARCH_API = "https://animehot.cc/api/search";
const PLAYER_BASE = "https://zokoanime.video/stream/mal";
const SITE_BASE = "https://hianimes.se";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

interface HiaSearchResult {
  mal_id?: number | string | null;
  English?: string | null;
  Japanese?: string | null;
  title?: string | null;
  slug?: string | null;
  slugs?: string[] | null;
  totalEpisodes?: number | null;
  totalSubbed?: number | null;
  totalDubbed?: number | null;
}

export interface HianimePlayer {
  playerUrl: string | null;
  watchUrl: string | null;
  episodeCount: number;
  serverName: string;
}

async function searchHianime(title: string): Promise<HiaSearchResult[]> {
  try {
    const res = await fetch(SEARCH_API, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "User-Agent": UA,
      },
      body: JSON.stringify({ title }),
      cache: "no-store",
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function pickResult(list: HiaSearchResult[], title: string, idMal?: number | null): HiaSearchResult | null {
  if (idMal) {
    const exact = list.find(r => Number(r.mal_id) === Number(idMal));
    if (exact) return exact;
  }

  let best: HiaSearchResult | null = null;
  let bestScore = 0;
  for (const item of list) {
    const titles = [item.English, item.Japanese, item.title].filter(Boolean) as string[];
    const score = Math.max(0, ...titles.map(t => titleSimilarity(title, t)));
    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }
  return bestScore >= 0.55 ? best : null;
}

/** Resolve an episode's HiAnimes player URL for the given anime title / MAL id */
export async function extractHianimePlayer(
  title: string,
  episode = 1,
  mode: "sub" | "dub" = "sub",
  idMal?: number | null,
  altTitle?: string
): Promise<HianimePlayer> {
  let list = await searchHianime(title);
  let pick = pickResult(list, title, idMal);

  if (!pick && altTitle && altTitle.trim() && altTitle.trim().toLowerCase() !== title.trim().toLowerCase()) {
    list = await searchHianime(altTitle);
    pick = pickResult(list, altTitle, idMal);
  }

  if (!pick) {
    return { playerUrl: null, watchUrl: null, episodeCount: 0, serverName: "HiAnimes" };
  }

  const total = Number(pick.totalEpisodes) || Number(pick.totalSubbed) || 0;
  const malId = Number(pick.mal_id) || (idMal ? Number(idMal) : 0);
  const ep = total > 0 ? Math.min(Math.max(1, episode), total) : Math.max(1, episode);
  const slug = pick.slugs?.[10] || pick.slug || pick.slugs?.[0];

  return {
    playerUrl: malId ? `${PLAYER_BASE}/${malId}/${ep}/${mode}` : null,
    watchUrl: slug ? `${SITE_BASE}/watch/${slug}` : null,
    episodeCount: total,
    serverName: "HiAnimes",
  };
}
