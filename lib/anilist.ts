import { animeSlug } from "./slug";

export interface AniListMedia {
  id: number;
  idMal?: number;
  title: {
    romaji: string;
    english: string | null;
    native: string | null;
    userPreferred: string;
  };
  coverImage: {
    large: string;
    medium: string;
    color: string | null;
  };
  bannerImage: string | null;
  format: string;
  episodes: number | null;
  status: string;
  season: string | null;
  seasonYear: number | null;
  genres: string[];
  averageScore: number | null;
  description: string | null;
  meanScore?: number | null;
  duration?: number | null;
  source?: string | null;
  countryOfOrigin?: string | null;
  popularity?: number | null;
  favourites?: number | null;
  synonyms?: string[];
  startDate?: { year: number | null; month: number | null; day: number | null } | null;
  endDate?: { year: number | null; month: number | null; day: number | null } | null;
  studios?: { nodes: Array<{ name: string }> } | null;
}

const ANILIST_ENDPOINT = "https://graphql.anilist.co";

function normalizeTitle(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const curr = [i];
    for (let j = 1; j <= n; j++) {
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
    prev = curr;
  }
  return prev[n];
}

/** Similarity in [0,1] between a search query and a title (typo tolerant) */
export function titleSimilarity(query: string, candidate: string): number {
  const q = normalizeTitle(query);
  const c = normalizeTitle(candidate);
  if (!q || !c) return 0;
  if (q === c) return 1;
  if (c.includes(q) || q.includes(c)) return 0.9;
  return 1 - editDistance(q, c) / Math.max(q.length, c.length);
}

async function fetchAniList<T>(query: string, variables: Record<string, unknown>): Promise<T | null> {
  try {
    const res = await fetch(ANILIST_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ query, variables }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return (data?.data ?? null) as T | null;
  } catch {
    return null;
  }
}

async function fetchPopularAnime(limit = 50): Promise<AniListMedia[]> {
  const data = await fetchAniList<{ Page: { media: AniListMedia[] } }>(
    `query ($perPage: Int) {
      Page(page: 1, perPage: $perPage) {
        media(type: ANIME, sort: POPULARITY_DESC) {
          ${MEDIA_FIELDS}
          synonyms
        }
      }
    }`,
    { perPage: limit }
  );
  return data?.Page?.media || [];
}

/** Fall back to fuzzy matching over popular titles when a search is misspelled */
async function fuzzyAnimeMatches(query: string, existing: AniListMedia[]): Promise<AniListMedia[]> {
  const popular = await fetchPopularAnime(50);
  const scored = popular
    .map(media => {
      const titles = [
        media.title.romaji,
        media.title.english,
        media.title.userPreferred,
        ...(media.synonyms || []),
      ].filter(Boolean) as string[];
      const score = Math.max(0, ...titles.map(t => titleSimilarity(query, t)));
      return { media, score };
    })
    .filter(x => x.score >= 0.55)
    .sort((a, b) => b.score - a.score);

  const seen = new Set(existing.map(m => m.id));
  const merged = [...existing];
  for (const { media } of scored) {
    if (seen.has(media.id)) continue;
    seen.add(media.id);
    merged.push(media);
    if (merged.length >= 20) break;
  }
  return merged;
}

/** Best-guess correction of a misspelled title, used by other sources (manga) */
export async function suggestAnimeTitle(query: string): Promise<string | null> {
  const popular = await fetchPopularAnime(50);
  let best: { title: string; score: number } | null = null;
  for (const media of popular) {
    const titles = [media.title.english, media.title.romaji].filter(Boolean) as string[];
    for (const title of titles) {
      const score = titleSimilarity(query, title);
      if (!best || score > best.score) best = { title, score };
    }
  }
  return best && best.score >= 0.72 ? best.title : null;
}

const MEDIA_FIELDS = `
  id
  idMal
  title {
    romaji
    english
    native
    userPreferred
  }
  coverImage {
    large
    medium
    color
  }
  bannerImage
  format
  episodes
  duration
  status
  season
  seasonYear
  genres
  averageScore
  description
`;

/** Relation types that connect entries of the same anime franchise */
const SEASON_RELATIONS = new Set(["PREQUEL", "SEQUEL"]);
/** Formats that count as a watchable "season" (movies/specials are skipped) */
const SEASON_FORMATS = new Set(["TV", "TV_SHORT", "ONA"]);

export interface AnimeSeason extends AniListMedia {
  seasonLabel: string;
}

export async function searchAnime(query: string, page = 1, perPage = 20): Promise<{ results: AniListMedia[]; hasNextPage: boolean }> {
  const gqlQuery = `
    query ($search: String, $page: Int, $perPage: Int) {
      Page(page: $page, perPage: $perPage) {
        pageInfo {
          hasNextPage
          total
        }
        media(search: $search, type: ANIME, sort: POPULARITY_DESC) {
          id
          idMal
          title {
            romaji
            english
            native
            userPreferred
          }
          coverImage {
            large
            medium
            color
          }
          bannerImage
          format
          episodes
          duration
          status
          season
          seasonYear
          genres
          averageScore
          description
        }
      }
    }
  `;

  const res = await fetch(ANILIST_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      query: gqlQuery,
      variables: { search: query, page, perPage },
    }),
  });

  if (!res.ok) {
    throw new Error(`AniList API failed with status ${res.status}`);
  }

  const data = await res.json();
  const pageData = data?.data?.Page;
  const results: AniListMedia[] = pageData?.media || [];
  const hasNextPage = Boolean(pageData?.pageInfo?.hasNextPage);

  // If the query found little or nothing, try fuzzy matches on popular titles
  if (results.length < 3 && page === 1) {
    const fuzzy = await fuzzyAnimeMatches(query, results);
    if (fuzzy.length > results.length) return { results: fuzzy, hasNextPage };
  }

  return { results, hasNextPage };
}

/**
 * Build the season list for an anime franchise by walking AniList's
 * PREQUEL/SEQUEL relation graph breadth-first, then sorting chronologically.
 */
export async function getAnimeSeasons(rootId: number): Promise<AnimeSeason[]> {
  const found = new Map<number, AniListMedia>();
  let frontier: number[] = [rootId];

  // Franchises are usually a linear PREQUEL/SEQUEL chain, so allow enough levels
  for (let depth = 0; depth < 10 && frontier.length > 0; depth++) {
    const batch = Array.from(new Set(frontier)).filter((id) => !found.has(id)).slice(0, 12);
    if (batch.length === 0) break;

    const aliases = batch
      .map(
        (id, i) =>
          `s${i}: Media(id: ${id}, type: ANIME) { ${MEDIA_FIELDS} relations { edges { relationType node { id format episodes } } } }`
      )
      .join("\n");

    let payload: any;
    try {
      const res = await fetch(ANILIST_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ query: `query { ${aliases} }` }),
      });
      if (!res.ok) break;
      payload = await res.json();
    } catch {
      break;
    }

    const next: number[] = [];
    batch.forEach((id, i) => {
      const media = payload?.data?.[`s${i}`];
      if (!media) return;
      const { relations, ...rest } = media;
      found.set(id, rest as AniListMedia);
      for (const edge of relations?.edges || []) {
        const node = edge?.node;
        if (!node?.id) continue;
        if (found.has(node.id) || next.includes(node.id)) continue;
        if (!SEASON_RELATIONS.has(edge.relationType)) continue;
        if (!SEASON_FORMATS.has(node.format)) continue;
        // Skip one-shot spin-offs (e.g. One Piece -> MONSTERS ONA) that are
        // linked as sequels but are not part of the series' season run
        if (node.format === "ONA" && node.episodes === 1) continue;
        next.push(node.id);
      }
    });

    frontier = next;
  }

  const ordered = Array.from(found.values())
    .sort((a, b) => (a.seasonYear ?? 9999) - (b.seasonYear ?? 9999) || a.id - b.id)
    .slice(0, 25);

  return ordered.map((media, idx) => ({ ...media, seasonLabel: `Season ${idx + 1}` }));
}

/** Resolve an anime from a title slug used in URLs, e.g. "attack-on-titan" */
export async function getAnimeBySlug(slug: string): Promise<AniListMedia | null> {
  const decoded = decodeURIComponent(slug).trim();
  const query = decoded.replace(/-+/g, " ").trim();
  if (!query) return null;

  const { results } = await searchAnime(query, 1, 20);
  if (!results.length) return null;

  let best = results[0];
  let bestScore = -1;
  for (const media of results) {
    const titles = [media.title.romaji, media.title.english, media.title.userPreferred].filter(Boolean) as string[];
    const score = Math.max(0, ...titles.map(t => titleSimilarity(decoded, animeSlug(t))));
    if (score > bestScore) {
      bestScore = score;
      best = media;
    }
  }
  return best;
}

export async function getAnimeById(id: number): Promise<AniListMedia | null> {
  const gqlQuery = `
    query ($id: Int) {
      Media(id: $id, type: ANIME) {
        id
        idMal
        title {
          romaji
          english
          native
          userPreferred
        }
        synonyms
        coverImage {
          large
          medium
          color
        }
        bannerImage
        format
        episodes
        duration
        status
        season
        seasonYear
        startDate { year month day }
        endDate { year month day }
        source
        countryOfOrigin
        genres
        averageScore
        meanScore
        popularity
        favourites
        studios(isMain: true) { nodes { name } }
        description
      }
    }
  `;

  const res = await fetch(ANILIST_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      query: gqlQuery,
      variables: { id },
    }),
  });

  if (!res.ok) return null;
  const data = await res.json();
  return data?.data?.Media || null;
}
