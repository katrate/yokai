export interface ContinueAnimeData {
  id: number;
  title: { romaji: string; english: string | null; native?: string | null; userPreferred?: string };
  coverImage: { large: string; color?: string | null };
  bannerImage?: string | null;
  episodes: number | null;
  format: string;
  status: string;
  season?: string | null;
  seasonYear?: number | null;
  genres?: string[];
  averageScore?: number | null;
}

export interface ContinueChapter {
  id: string;
  chapterNumber: string;
  title: string;
  source: "mangapark";
}

export interface ContinueMangaData {
  id: string;
  title: string;
  cover: string;
  source: "mangapark";
  author?: string;
}

export interface ContinueAnimeEntry {
  key: string;
  type: "anime";
  anime: ContinueAnimeData;
  episode: number;
  audioMode: "sub" | "dub";
  slug?: string;
  season?: number;
  server?: "animesuge" | "hianimes";
  updatedAt: number;
}

export interface ContinueMangaEntry {
  key: string;
  type: "manga";
  manga: ContinueMangaData;
  chapter: ContinueChapter | null;
  page?: number;
  updatedAt: number;
}

export type ContinueEntry = ContinueAnimeEntry | ContinueMangaEntry;

export type PlayerServer = "animesuge" | "hianimes";

const STORAGE_KEY = "yokai:continue";
const SERVER_KEY = "yokai:server";
const PAGE_KEY = "yokai:manga-page";
const MAX_ENTRIES = 24;

function readAll(): ContinueEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ContinueEntry[]) : [];
  } catch {
    return [];
  }
}

function writeAll(entries: ContinueEntry[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_ENTRIES)));
  } catch {
    // Storage full or unavailable — progress tracking is best-effort
  }
}

function upsert(entry: ContinueEntry) {
  const rest = readAll().filter(e => e.key !== entry.key);
  writeAll([entry, ...rest]);
}

function chapterValue(number: string | undefined | null): number {
  const value = parseFloat(String(number ?? ""));
  return Number.isFinite(value) ? value : 0;
}

export function getContinueEntries(): ContinueEntry[] {
  return readAll().sort((a, b) => b.updatedAt - a.updatedAt);
}

export function getAnimeEntry(id: number): ContinueAnimeEntry | null {
  const entry = readAll().find(e => e.key === `anime:${id}`);
  return entry?.type === "anime" ? entry : null;
}

export function getMangaEntry(id: string): ContinueMangaEntry | null {
  const entry = readAll().find(e => e.key === `manga:${id}`);
  return entry?.type === "manga" ? entry : null;
}

/**
 * Progress is monotonic: the continue entry always keeps the furthest episode
 * reached, so re-watching an earlier episode never moves it backwards.
 */
export function saveAnimeProgress(
  anime: ContinueAnimeData,
  episode: number,
  audioMode: "sub" | "dub",
  meta?: { slug?: string; season?: number; server?: PlayerServer }
) {
  const existing = readAll().find(e => e.key === `anime:${anime.id}`);
  const previous = existing?.type === "anime" ? existing : null;
  const keepPrevious = Boolean(previous && previous.episode > episode);
  const maxEpisode = Math.max(previous?.episode ?? 0, episode);

  upsert({
    key: `anime:${anime.id}`,
    type: "anime",
    anime,
    episode: maxEpisode,
    audioMode: keepPrevious ? previous!.audioMode : audioMode,
    slug: keepPrevious ? previous!.slug : meta?.slug,
    season: keepPrevious ? previous!.season : meta?.season,
    server: keepPrevious ? previous!.server : meta?.server,
    updatedAt: Date.now(),
  });
}

/** Same monotonic rule for manga: keep the highest chapter number reached */
export function saveMangaProgress(manga: ContinueMangaData, chapter: ContinueChapter | null, page = 0) {
  if (!chapter) return;

  const existingEntry = readAll().find(e => e.key === `manga:${manga.id}`);
  const existing = existingEntry?.type === "manga" ? existingEntry : null;
  const currentChapter = existing?.chapter ?? null;
  const keepPrevious =
    currentChapter && chapterValue(currentChapter.chapterNumber) > chapterValue(chapter.chapterNumber);
  const sameChapter = currentChapter && currentChapter.chapterNumber === chapter.chapterNumber;

  upsert({
    key: `manga:${manga.id}`,
    type: "manga",
    manga,
    chapter: keepPrevious ? currentChapter : chapter,
    page: keepPrevious ? existing?.page ?? 0 : sameChapter ? page : 0,
    updatedAt: Date.now(),
  });
}

export function saveChapterComplete(manga: ContinueMangaData, nextChapter: ContinueChapter) {
  saveMangaProgress(manga, nextChapter, 0);
}

function pageKey(mangaId: string, chapterId: string) {
  return `${PAGE_KEY}:${mangaId}:${chapterId}`;
}

export function getMangaPage(mangaId: string, chapterId: string): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = window.localStorage.getItem(pageKey(mangaId, chapterId));
    const value = raw ? parseInt(raw, 10) : 0;
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

export function saveMangaPage(mangaId: string, chapterId: string, page: number) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(pageKey(mangaId, chapterId), String(page));
  } catch {
    // best-effort
  }
}

export function getPreferredServer(): PlayerServer | null {
  if (typeof window === "undefined") return null;
  try {
    const value = window.localStorage.getItem(SERVER_KEY);
    return value === "hianimes" || value === "animesuge" ? value : null;
  } catch {
    return null;
  }
}

export function savePreferredServer(server: PlayerServer) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SERVER_KEY, server);
  } catch {
    // best-effort
  }
}

export function getMangaReadingMode(): "vertical" | "paged" {
  if (typeof window === "undefined") return "vertical";
  try {
    return window.localStorage.getItem("yokai:reader-mode") === "paged" ? "paged" : "vertical";
  } catch {
    return "vertical";
  }
}

export function saveMangaReadingMode(mode: "vertical" | "paged") {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem("yokai:reader-mode", mode);
  } catch {
    // best-effort
  }
}
