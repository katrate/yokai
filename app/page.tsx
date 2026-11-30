"use client";

import React, { useState, useCallback, useEffect, useRef } from "react";
import Link from "next/link";
import { Search, Tv, BookOpen, Play, Loader2, ChevronLeft, ChevronRight } from "lucide-react";
import { animeSlug } from "@/lib/slug";
import { getContinueEntries } from "@/lib/history";
import type { ContinueAnimeEntry, ContinueMangaEntry } from "@/lib/history";

// ─── Types ───────────────────────────────────────────────────────────────────
interface AniListAnime {
  id: number;
  idMal?: number;
  title: { romaji: string; english: string | null; native: string | null; userPreferred: string };
  coverImage: { large: string; color: string | null };
  bannerImage: string | null;
  episodes: number | null;
  format: string;
  status: string;
  season: string | null;
  seasonYear: number | null;
  genres: string[];
  averageScore: number | null;
}

interface MangaResult {
  id: string;
  slug?: string;
  title: string;
  cover: string;
  author?: string;
  source: "mangapark";
}

// ─── Helpers ─────────────────────────────────────────────────────────────────
function animeWatchHref(entry: ContinueAnimeEntry) {
  const slug = entry.slug || animeSlug(entry.anime.title.english || entry.anime.title.romaji);
  const params = new URLSearchParams();
  if (entry.audioMode === "dub") params.set("mode", "dub");
  if (entry.server === "hianimes") params.set("server", "hianimes");
  const query = params.toString() ? `?${params.toString()}` : "";
  return `/${slug}/watch/s${entry.season || 1}/ep${entry.episode}${query}`;
}

function mangaResumeHref(entry: ContinueMangaEntry) {
  const slug = animeSlug(entry.manga.title);
  if (!entry.chapter) return `/manga/${slug}`;
  return `/manga/${slug}/read/${encodeURIComponent(entry.chapter.chapterNumber)}`;
}

function HistoryRow({ heading, children }: { heading: string; children: React.ReactNode }) {
  const scroller = useRef<HTMLDivElement>(null);
  const scroll = (dir: number) => {
    const el = scroller.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: "smooth" });
  };

  return (
    <section className="w-full text-left space-y-2">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-400">{heading}</h2>
        <div className="flex gap-1">
          <button
            onClick={() => scroll(-1)}
            aria-label="Scroll left"
            className="p-1.5 rounded-lg bg-[#121524] border border-gray-800 text-gray-400 hover:text-white hover:border-gray-700 transition"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            onClick={() => scroll(1)}
            aria-label="Scroll right"
            className="p-1.5 rounded-lg bg-[#121524] border border-gray-800 text-gray-400 hover:text-white hover:border-gray-700 transition"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
      <div
        ref={scroller}
        className="flex gap-3 overflow-x-auto snap-x scroll-smooth pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </div>
    </section>
  );
}

function CardSkeleton() {
  return (
    <div className="bg-[#121524] rounded-xl overflow-hidden border border-gray-800/80 animate-pulse">
      <div className="aspect-[3/4] bg-gray-800/70" />
      <div className="p-2.5 space-y-2">
        <div className="h-3 bg-gray-800 rounded w-4/5" />
        <div className="h-2.5 bg-gray-800 rounded w-1/2" />
      </div>
    </div>
  );
}

// ─── Main Component ──────────────────────────────────────────────────────────
export default function Home() {
  const [tab, setTab] = useState<"anime" | "manga">("anime");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  const [animeResults, setAnimeResults] = useState<AniListAnime[]>([]);
  const [mangaResults, setMangaResults] = useState<MangaResult[]>([]);

  // Continue watching / reading (localStorage)
  const [continueAnime, setContinueAnime] = useState<ContinueAnimeEntry[]>([]);
  const [continueManga, setContinueManga] = useState<ContinueMangaEntry[]>([]);

  const refreshContinue = useCallback(() => {
    const entries = getContinueEntries();
    setContinueAnime(entries.filter((e): e is ContinueAnimeEntry => e.type === "anime"));
    setContinueManga(entries.filter((e): e is ContinueMangaEntry => e.type === "manga"));
  }, []);

  useEffect(() => {
    refreshContinue();
  }, [refreshContinue]);

  // ─── Search ────────────────────────────────────────────────────────────────
  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    setHasSearched(true);
    if (tab === "anime") {
      try {
        const res = await fetch(`/api/anime/search?q=${encodeURIComponent(query)}`).then(r => r.json());
        setAnimeResults(res.results || []);
      } catch (err) {
        console.error(err);
      }
    } else {
      try {
        const fetcherBase = (typeof window !== "undefined" ? (window as any).__MANGA_FETCHER_URL : null) || "";
        if (!fetcherBase) {
          setMangaResults([]);
        } else {
          const res = await fetch(`${fetcherBase}/fetch?mode=search&q=${encodeURIComponent(query)}`).then(r => r.json());
          setMangaResults(res.results || []);
        }
      } catch (err) {
        console.error(err);
      }
    }
    setLoading(false);
  };

  const switchTab = (next: "anime" | "manga") => {
    setTab(next);
    setQuery("");
    setHasSearched(false);
    if (next === "anime") setMangaResults([]);
    else setAnimeResults([]);
  };

  const isHome = animeResults.length === 0 && mangaResults.length === 0;
  const results = tab === "anime" ? animeResults : mangaResults;

  return (
    <main className="min-h-screen bg-[#07090f] text-gray-100 flex flex-col font-sans selection:bg-purple-600 selection:text-white">
      {/* Top Navbar */}
      <header className="border-b border-gray-800/80 bg-[#0c0e18]/90 backdrop-blur sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3 group">
            <img
              src="/yokai-brand.jpg"
              alt="Yokai"
              width={180}
              height={48}
              className="h-10 w-auto object-contain group-hover:opacity-90 transition"
            />
          </Link>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 py-6 w-full flex-1 space-y-6">

        {/* ════════════ HOME / SEARCH ════════════ */}
        {isHome && (
          <section className="w-full max-w-5xl mx-auto flex flex-col items-center text-center gap-7 pt-6 sm:pt-14 pb-2">
            <div className="space-y-3">
              <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white">
                Yokai
              </h1>
              <p className="text-sm text-gray-500">Read manga and watch anime.</p>
            </div>

            <div className="flex bg-[#121524] p-1 rounded-xl border border-gray-800">
              <button
                onClick={() => switchTab("anime")}
                className={`flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold transition ${
                  tab === "anime"
                    ? "bg-purple-600 text-white shadow-lg shadow-purple-900/30"
                    : "text-gray-400 hover:text-white hover:bg-gray-800/50"
                }`}
              >
                <Tv className="w-4 h-4" /> Anime
              </button>
              <button
                onClick={() => switchTab("manga")}
                className={`flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold transition ${
                  tab === "manga"
                    ? "bg-pink-600 text-white shadow-lg shadow-pink-900/30"
                    : "text-gray-400 hover:text-white hover:bg-gray-800/50"
                }`}
              >
                <BookOpen className="w-4 h-4" /> Manga
              </button>
            </div>

            <form onSubmit={handleSearch} className="w-full max-w-2xl">
              <div className="relative">
                <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
                <input
                  type="text"
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  placeholder={tab === "anime" ? "SEARCH ANIME" : "SEARCH MANGA"}
                  className="w-full pl-14 pr-32 py-5 bg-[#121524] border border-gray-800 rounded-2xl text-base sm:text-lg text-white tracking-wide placeholder-gray-500 focus:outline-none focus:border-purple-500 transition shadow-xl"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-semibold text-sm transition disabled:opacity-50 flex items-center gap-2"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Search"}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Compact search bar when browsing results */}
        {!isHome && (
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="flex bg-[#121524] p-1 rounded-xl border border-gray-800 self-start">
              <button
                onClick={() => switchTab("anime")}
                className={`flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold transition ${
                  tab === "anime"
                    ? "bg-purple-600 text-white shadow-lg shadow-purple-900/30"
                    : "text-gray-400 hover:text-white hover:bg-gray-800/50"
                }`}
              >
                <Tv className="w-4 h-4" /> Anime
              </button>
              <button
                onClick={() => switchTab("manga")}
                className={`flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold transition ${
                  tab === "manga"
                    ? "bg-pink-600 text-white shadow-lg shadow-pink-900/30"
                    : "text-gray-400 hover:text-white hover:bg-gray-800/50"
                }`}
              >
                <BookOpen className="w-4 h-4" /> Manga
              </button>
            </div>

            <form onSubmit={handleSearch} className="flex-1 max-w-xl flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                <input
                  type="text"
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  placeholder={tab === "anime" ? "SEARCH ANIME" : "SEARCH MANGA"}
                  className="w-full pl-10 pr-4 py-2 bg-[#121524] border border-gray-800 rounded-xl text-sm text-white placeholder-gray-500 focus:outline-none focus:border-purple-500 transition"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className={`px-5 py-2 font-semibold text-sm rounded-xl transition flex items-center gap-2 ${
                  tab === "anime"
                    ? "bg-purple-600 hover:bg-purple-500 text-white"
                    : "bg-pink-600 hover:bg-pink-500 text-white"
                } disabled:opacity-50`}
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Search"}
              </button>
            </form>
          </div>
        )}

        {/* ════════════ CONTINUE WATCHING (ANIME TAB) ════════════ */}
        {isHome && tab === "anime" && continueAnime.length > 0 && (
          <div className="bg-[#0c0e18]/60 border border-gray-800/60 rounded-2xl p-4">
            <HistoryRow heading="Continue watching">
              {continueAnime.map(entry => (
                <Link
                  key={entry.key}
                  href={animeWatchHref(entry)}
                  className="snap-start shrink-0 w-32 sm:w-36 group"
                >
                  <div className="relative aspect-[3/4] rounded-xl overflow-hidden border border-gray-800 bg-gray-900">
                    <img
                      src={entry.anime.coverImage.large}
                      alt=""
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <span className="absolute bottom-1.5 right-1.5 bg-black/80 text-cyan-300 text-[10px] font-bold px-1.5 py-0.5 rounded">
                      EP {entry.episode}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-gray-200 mt-2 line-clamp-2 leading-tight">
                    {entry.anime.title.english || entry.anime.title.romaji}
                  </p>
                  <p className="text-[10px] text-gray-500 mt-0.5">
                    {entry.season ? `S${entry.season} · ` : ""}{entry.audioMode.toUpperCase()}
                  </p>
                </Link>
              ))}
            </HistoryRow>
          </div>
        )}

        {/* ════════════ CONTINUE READING (MANGA TAB) ════════════ */}
        {isHome && tab === "manga" && continueManga.length > 0 && (
          <div className="bg-[#0c0e18]/60 border border-gray-800/60 rounded-2xl p-4">
            <HistoryRow heading="Continue reading">
              {continueManga.map(entry => (
                <Link
                  key={entry.key}
                  href={mangaResumeHref(entry)}
                  className="snap-start shrink-0 w-32 sm:w-36 group"
                >
                  <div className="relative aspect-[3/4] rounded-xl overflow-hidden border border-gray-800 bg-gray-900">
                    {entry.manga.cover ? (
                      <img
                        src={entry.manga.cover}
                        alt=""
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-gray-600 text-xs">No Cover</div>
                    )}
                    {entry.chapter && (
                      <span className="absolute bottom-1.5 right-1.5 bg-black/80 text-pink-300 text-[10px] font-bold px-1.5 py-0.5 rounded">
                        Ch. {entry.chapter.chapterNumber}
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-semibold text-gray-200 mt-2 line-clamp-2 leading-tight">
                    {entry.manga.title}
                  </p>
                  <p className="text-[10px] text-gray-500 mt-0.5">
                    {entry.chapter ? `Reading${entry.page ? ` · p.${entry.page + 1}` : ""}` : "Reading"}
                  </p>
                </Link>
              ))}
            </HistoryRow>
          </div>
        )}

        {/* ════════════ RESULTS ════════════ */}
        <div className="space-y-3">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
            {tab === "anime" ? "Anime results" : "Manga results"}
          </p>

          {loading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
              {Array.from({ length: 12 }, (_, i) => (
                <CardSkeleton key={i} />
              ))}
            </div>
          ) : results.length === 0 && hasSearched ? (
            <div className="py-16 text-center space-y-2">
              <p className="text-sm font-semibold text-gray-300">No results found.</p>
              <p className="text-xs text-gray-500">
                Check the spelling or try a shorter title — close matches are searched automatically.
              </p>
            </div>
          ) : tab === "anime" ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
              {animeResults.map(anime => (
                <Link
                  key={anime.id}
                  href={`/${animeSlug(anime.title.english || anime.title.romaji)}`}
                  className="group bg-[#121524] rounded-xl overflow-hidden border border-gray-800/80 hover:border-purple-500/70 hover:shadow-lg hover:shadow-purple-900/20 transition-all"
                >
                  <div className="relative aspect-[3/4] overflow-hidden bg-gray-900">
                    <img
                      src={anime.coverImage.large}
                      alt={anime.title.romaji}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    {anime.averageScore && (
                      <div className="absolute top-2 right-2 bg-black/70 text-yellow-400 text-[10px] font-bold px-1.5 py-0.5 rounded">
                        ★ {anime.averageScore}%
                      </div>
                    )}
                    <div className="absolute inset-0 bg-purple-600/0 group-hover:bg-purple-600/10 transition flex items-center justify-center">
                      <Play className="w-10 h-10 text-white opacity-0 group-hover:opacity-100 transition fill-white drop-shadow-lg" />
                    </div>
                  </div>
                  <div className="p-2.5">
                    <h4 className="text-xs font-semibold text-white line-clamp-2 leading-tight">
                      {anime.title.english || anime.title.romaji}
                    </h4>
                    <p className="text-[10px] text-gray-500 mt-1">
                      {anime.format} · {anime.episodes ? `${anime.episodes} ep` : "Airing"}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
              {mangaResults.map(manga => (
                <Link
                  key={manga.id}
                  href={`/manga/${animeSlug(manga.title)}`}
                  className="group bg-[#121524] rounded-xl overflow-hidden border border-gray-800/80 hover:border-pink-500/70 hover:shadow-lg hover:shadow-pink-900/20 transition-all"
                >
                  <div className="relative aspect-[3/4] overflow-hidden bg-gray-900">
                    {manga.cover ? (
                      <img
                        src={manga.cover}
                        alt={manga.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-gray-600">No Cover</div>
                    )}
                  </div>
                  <div className="p-2.5">
                    <h4 className="text-xs font-semibold text-white line-clamp-2 leading-tight">
                      {manga.title}
                    </h4>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

      </div>
    </main>
  );
}
