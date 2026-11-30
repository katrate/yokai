"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Volume2 } from "lucide-react";
import { animeSlug } from "@/lib/slug";
import { getPreferredServer, saveAnimeProgress, savePreferredServer } from "@/lib/history";

type PlayerServer = "animesuge" | "hianimes";

export interface WatchSeason {
  id: number;
  idMal?: number;
  title: { romaji: string; english: string | null; native?: string | null; userPreferred?: string };
  coverImage: { large: string };
  bannerImage?: string | null;
  episodes: number | null;
  duration?: number | null;
  format?: string;
  status?: string;
  season?: string | null;
  seasonYear?: number | null;
  genres?: string[];
  averageScore?: number | null;
  seasonLabel: string;
}

interface Props {
  slug: string;
  seasons: WatchSeason[];
  seasonNo: number;
  episode: number;
  mode: "sub" | "dub";
  server?: PlayerServer;
}

const EPISODES_PER_PAGE = 100;

/** Stream URLs already resolved this page view, so fallback/preload cost one request */
const streamCache = new Map<string, string>();

export default function WatchPlayer({ slug, seasons, seasonNo: initialSeason, episode: initialEpisode, mode: initialMode, server: initialServer }: Props) {
  const [seasonNo, setSeasonNo] = useState(initialSeason);
  const [episode, setEpisode] = useState(initialEpisode);
  const [mode, setMode] = useState<"sub" | "dub">(initialMode);
  const [server, setServer] = useState<PlayerServer>(initialServer ?? "animesuge");
  const [playerUrl, setPlayerUrl] = useState("");
  const [episodeCount, setEpisodeCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [epPage, setEpPage] = useState(0);

  // Tracks watch time to mark an episode complete so Continue advances to the next one
  const watchedSeconds = useRef(0);
  const markedComplete = useRef(false);

  const safeSeasonNo = Math.min(Math.max(1, seasonNo), Math.max(1, seasons.length));
  const anime = seasons[safeSeasonNo - 1] || seasons[0];
  const titleStr = anime ? (anime.title.english || anime.title.romaji) : "";

  const episodeTotal = anime
    ? anime.episodes && anime.episodes > 0
      ? anime.episodes
      : episodeCount > 0
        ? episodeCount
        : Math.min(2000, Math.max(episode + 12, 100))
    : 100;
  const epPageCount = Math.max(1, Math.ceil(episodeTotal / EPISODES_PER_PAGE));

  // Restore the last working server unless the URL pins one
  useEffect(() => {
    if (initialServer) return;
    const preferred = getPreferredServer();
    if (preferred) setServer(preferred);
  }, [initialServer]);

  // Keep the address bar shareable: /slug/watch/s2/ep5?mode=dub&server=hianimes
  useEffect(() => {
    const params = new URLSearchParams();
    if (mode === "dub") params.set("mode", "dub");
    if (server === "hianimes") params.set("server", "hianimes");
    const qs = params.toString() ? `?${params.toString()}` : "";
    window.history.replaceState(null, "", `/${slug}/watch/s${safeSeasonNo}/ep${episode}${qs}`);
  }, [slug, safeSeasonNo, episode, mode, server]);

  // Load the stream, falling back to the other source automatically
  useEffect(() => {
    if (!anime) return;
    let cancelled = false;
    setLoading(true);

    const altStr = anime.title.romaji && anime.title.romaji !== titleStr
      ? `&alt=${encodeURIComponent(anime.title.romaji)}`
      : "";
    const malStr = anime.idMal ? `&mal=${anime.idMal}` : "";
    const params = `title=${encodeURIComponent(titleStr)}&ep=${episode}&mode=${mode}${malStr}${altStr}`;
    const order: PlayerServer[] = server === "hianimes" ? ["hianimes", "animesuge"] : ["animesuge", "hianimes"];

    const load = async () => {
      for (const candidate of order) {
        const key = `${candidate}|${anime.id}|${episode}|${mode}`;
        const cached = streamCache.get(key);
        if (cached) {
          if (cancelled) return;
          setPlayerUrl(cached);
          setLoading(false);
          if (candidate !== server) setServer(candidate);
          savePreferredServer(candidate);
          return;
        }

        try {
          const endpoint = candidate === "hianimes" ? "/api/anime/hianimes" : "/api/anime/suge";
          const res = await fetch(`${endpoint}?${params}`);
          const data = await res.json();
          if (cancelled) return;
          if (data.episodeCount) setEpisodeCount(data.episodeCount);
          if (data.playerUrl) {
            streamCache.set(key, data.playerUrl);
            setPlayerUrl(data.playerUrl);
            setLoading(false);
            if (candidate !== server) setServer(candidate);
            savePreferredServer(candidate);
            return;
          }
        } catch {
          if (cancelled) return;
        }
      }

      if (!cancelled) {
        setPlayerUrl("");
        setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
    // anime identity changes with the season number
  }, [anime?.id, episode, mode, server]);

  // Preload the next episode's stream so bumping forward is instant
  useEffect(() => {
    if (!anime || !playerUrl) return;
    const nextEp = episode + 1;
    if (nextEp > episodeTotal) return;

    const key = `${server}|${anime.id}|${nextEp}|${mode}`;
    if (streamCache.has(key)) return;

    const timer = window.setTimeout(() => {
      const altStr = anime.title.romaji && anime.title.romaji !== titleStr
        ? `&alt=${encodeURIComponent(anime.title.romaji)}`
        : "";
      const malStr = anime.idMal ? `&mal=${anime.idMal}` : "";
      const endpoint = server === "hianimes" ? "/api/anime/hianimes" : "/api/anime/suge";
      fetch(`${endpoint}?title=${encodeURIComponent(titleStr)}&ep=${nextEp}&mode=${mode}${malStr}${altStr}`)
        .then(r => r.json())
        .then(data => {
          if (data.playerUrl) streamCache.set(key, data.playerUrl);
        })
        .catch(() => {});
    }, 3000);

    return () => window.clearTimeout(timer);
  }, [anime?.id, playerUrl, episode, episodeTotal, mode, server]);

  // Arrow keys move between episodes
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (e.key === "ArrowLeft") setEpisode(ep => Math.max(1, ep - 1));
      if (e.key === "ArrowRight") setEpisode(ep => Math.min(episodeTotal, ep + 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [episodeTotal]);

  // Remember progress for the continue section
  useEffect(() => {
    if (!anime) return;
    saveAnimeProgress(
      {
        id: anime.id,
        title: anime.title,
        coverImage: anime.coverImage,
        episodes: anime.episodes ?? null,
        format: anime.format || "TV",
        status: anime.status || "FINISHED",
        season: anime.season ?? null,
        seasonYear: anime.seasonYear ?? null,
        genres: anime.genres,
        averageScore: anime.averageScore ?? null,
      },
      episode,
      mode,
      { slug, season: safeSeasonNo, server }
    );
  }, [anime?.id, episode, mode, slug, safeSeasonNo, server]);

  useEffect(() => {
    setEpPage(Math.floor((episode - 1) / EPISODES_PER_PAGE));
  }, [episode]);

  useEffect(() => {
    watchedSeconds.current = 0;
    markedComplete.current = false;
  }, [episode, anime?.id]);

  // Completion heuristic: once ~90% of the episode duration has been spent on
  // this page with the stream loaded, record the NEXT episode as reached.
  useEffect(() => {
    if (!anime || !playerUrl || loading) return;
    const durationSeconds = Math.max(5, anime.duration || 24) * 60;
    const threshold = durationSeconds * 0.9;

    const id = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      watchedSeconds.current += 15;
      if (markedComplete.current || watchedSeconds.current < threshold) return;
      markedComplete.current = true;

      const nextEpisode = Math.min(episode + 1, episodeTotal);
      if (nextEpisode <= episode) return;
      saveAnimeProgress(
        {
          id: anime.id,
          title: anime.title,
          coverImage: anime.coverImage,
          episodes: anime.episodes ?? null,
          format: anime.format || "TV",
          status: anime.status || "FINISHED",
          season: anime.season ?? null,
          seasonYear: anime.seasonYear ?? null,
          genres: anime.genres,
          averageScore: anime.averageScore ?? null,
        },
        nextEpisode,
        mode,
        { slug, season: safeSeasonNo, server }
      );
    }, 15000);

    return () => window.clearInterval(id);
  }, [anime?.id, playerUrl, loading, episode, episodeTotal, mode, slug, safeSeasonNo, server]);

  const changeSeason = (n: number) => {
    if (n < 1 || n > seasons.length || n === safeSeasonNo) return;
    setSeasonNo(n);
    setEpisode(1);
    setEpisodeCount(0);
    setPlayerUrl("");
  };

  const changeServer = (next: PlayerServer) => {
    if (next === server) return;
    setServer(next);
    setEpisodeCount(0);
    setPlayerUrl("");
    savePreferredServer(next);
  };

  if (!anime) {
    return (
      <div className="max-w-3xl mx-auto py-20 text-center text-gray-400">
        <p>No episodes found for this anime.</p>
        <Link href="/" className="inline-block mt-4 text-purple-400 hover:underline">← Back to home</Link>
      </div>
    );
  }

  return (
    <div className="bg-[#121524] rounded-2xl border border-gray-800/80 shadow-2xl overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 p-5 border-b border-gray-800 bg-[#0d0f1a]">
        <div className="flex gap-4">
          <img src={anime.coverImage.large} alt="" className="w-14 h-20 object-cover rounded-lg border border-gray-700 shrink-0" />
          <div>
            <h1 className="text-lg font-bold text-white line-clamp-1">{titleStr}</h1>
            <p className="text-xs text-gray-400 mt-1">
              {anime.seasonLabel}
              {anime.seasonYear ? ` · ${anime.seasonYear}` : ""}
              {anime.episodes ? ` · ${anime.episodes} episodes` : ""}
            </p>
            <Link href={`/${animeSlug(titleStr)}`} className="inline-block text-xs text-gray-400 hover:text-white mt-2 transition">
              View details
            </Link>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex bg-[#161a2b] p-1 rounded-xl border border-gray-700 text-xs">
            <span className="px-2 py-1 text-[10px] uppercase font-bold text-gray-500 self-center">Server</span>
            <button
              onClick={() => changeServer("animesuge")}
              className={`px-2.5 py-1 rounded-lg font-semibold transition ${
                server === "animesuge" ? "bg-cyan-600 text-white shadow" : "text-gray-400 hover:text-white"
              }`}
            >
              AnimeSuge
            </button>
            <button
              onClick={() => changeServer("hianimes")}
              className={`px-2.5 py-1 rounded-lg font-semibold transition ${
                server === "hianimes" ? "bg-cyan-600 text-white shadow" : "text-gray-400 hover:text-white"
              }`}
            >
              HiAnimes
            </button>
          </div>

          <Link href="/" className="text-xs text-gray-400 hover:text-white bg-gray-800 px-3 py-1.5 rounded-lg">
            ← Home
          </Link>
        </div>
      </div>

      {/* Controls */}
      <div className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#0a0c16] border-b border-gray-800">
        <div>
          <label className="block text-[10px] font-semibold text-gray-400 uppercase tracking-wide mb-1 flex items-center gap-1">
            <Volume2 className="w-3 h-3 text-indigo-400" /> Audio Language
          </label>
          <div className="flex rounded-lg overflow-hidden border border-gray-700 text-xs">
            <button
              onClick={() => setMode("sub")}
              className={`flex-1 py-1.5 font-bold transition ${
                mode === "sub" ? "bg-indigo-600 text-white shadow" : "bg-[#161a2b] text-gray-400 hover:text-white"
              }`}
            >
              Japanese (SUB)
            </button>
            <button
              onClick={() => setMode("dub")}
              className={`flex-1 py-1.5 font-bold transition ${
                mode === "dub" ? "bg-indigo-600 text-white shadow" : "bg-[#161a2b] text-gray-400 hover:text-white"
              }`}
            >
              English (DUB)
            </button>
          </div>
        </div>

        <div>
          <label className="block text-[10px] font-semibold text-gray-500 uppercase tracking-wide mb-1">Season</label>
          <div className="flex items-stretch gap-1">
            <button
              onClick={() => changeSeason(safeSeasonNo - 1)}
              disabled={safeSeasonNo <= 1}
              aria-label="Previous season"
              className="px-2 rounded-lg bg-[#161a2b] border border-gray-700 text-gray-300 hover:bg-gray-700 disabled:opacity-30"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <select
              value={safeSeasonNo}
              onChange={e => changeSeason(+e.target.value)}
              className="flex-1 min-w-0 bg-[#161a2b] border border-gray-700 rounded-lg px-2 py-1.5 text-xs text-white"
            >
              {seasons.map((s, i) => (
                <option key={s.id} value={i + 1}>
                  {s.seasonLabel} — {s.title.english || s.title.romaji}
                </option>
              ))}
            </select>
            <button
              onClick={() => changeSeason(safeSeasonNo + 1)}
              disabled={safeSeasonNo >= seasons.length}
              aria-label="Next season"
              className="px-2 rounded-lg bg-[#161a2b] border border-gray-700 text-gray-300 hover:bg-gray-700 disabled:opacity-30"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-[10px] text-gray-500 mt-1">
            {seasons.length > 1 ? `Season ${safeSeasonNo} of ${seasons.length}` : "Season 1 of 1"}
          </p>
        </div>

        <div>
          <label className="block text-[10px] font-semibold text-gray-500 uppercase tracking-wide mb-1">Episode</label>
          <div className="flex items-stretch gap-1">
            <button
              onClick={() => setEpisode(ep => Math.max(1, ep - 1))}
              disabled={episode <= 1}
              aria-label="Previous episode"
              className="px-2 rounded-lg bg-[#161a2b] border border-gray-700 text-gray-300 hover:bg-gray-700 disabled:opacity-30"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <select
              value={episode}
              onChange={e => setEpisode(+e.target.value || 1)}
              className="flex-1 min-w-0 bg-[#161a2b] border border-gray-700 rounded-lg px-2 py-1.5 text-xs text-white"
            >
              {Array.from({ length: episodeTotal }, (_, i) => i + 1).map(ep => (
                <option key={ep} value={ep}>Episode {ep}</option>
              ))}
            </select>
            <button
              onClick={() => setEpisode(ep => Math.min(episodeTotal, ep + 1))}
              disabled={episode >= episodeTotal}
              aria-label="Next episode"
              className="px-2 rounded-lg bg-[#161a2b] border border-gray-700 text-gray-300 hover:bg-gray-700 disabled:opacity-30"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-[10px] text-gray-500 mt-1">
            {anime.episodes || episodeCount > 0 ? `of ${episodeTotal} episodes` : "loading episode list…"}
          </p>
        </div>
      </div>

      {/* Player */}
      <div className="relative bg-black" style={{ minHeight: "560px", height: "70vh" }}>
        {loading ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-center p-8 bg-gradient-to-br from-[#121524] to-[#0a0c16] animate-pulse">
            <div className="w-12 h-12 rounded-full bg-gray-800" />
            <p className="text-sm font-semibold text-gray-300">Loading stream for Episode {episode}…</p>
            <p className="text-xs text-gray-500">Trying {server === "hianimes" ? "HiAnimes" : "AnimeSuge"} with automatic fallback</p>
          </div>
        ) : playerUrl ? (
          <iframe
            key={`${anime.id}-${episode}-${mode}-${playerUrl}`}
            src={playerUrl}
            className="w-full h-full border-0"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
          />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-center p-8">
            <p className="text-sm font-semibold text-gray-300">Stream unavailable for this episode.</p>
            <p className="text-xs text-gray-500">Try another server, episode or audio language.</p>
          </div>
        )}
      </div>

      {/* Episode grid */}
      {episodeTotal > 1 && (
        <div className="p-4 border-t border-gray-800 bg-[#0a0c16]">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
            <p className="text-xs text-gray-500 font-semibold uppercase tracking-wide">
              Episodes {epPage * EPISODES_PER_PAGE + 1}–{Math.min(episodeTotal, (epPage + 1) * EPISODES_PER_PAGE)} of {episodeTotal}
            </p>
            <div className="flex items-center gap-2 text-xs text-gray-400">
              <button
                onClick={() => setEpPage(p => Math.max(0, p - 1))}
                disabled={epPage === 0}
                className="px-2.5 py-1 rounded bg-gray-800 hover:bg-gray-700 disabled:opacity-30 text-white flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Prev
              </button>
              <span>Page {epPage + 1} of {epPageCount}</span>
              <button
                onClick={() => setEpPage(p => Math.min(epPageCount - 1, p + 1))}
                disabled={epPage >= epPageCount - 1}
                className="px-2.5 py-1 rounded bg-gray-800 hover:bg-gray-700 disabled:opacity-30 text-white flex items-center gap-1"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
            {Array.from(
              { length: Math.min(EPISODES_PER_PAGE, episodeTotal - epPage * EPISODES_PER_PAGE) },
              (_, i) => epPage * EPISODES_PER_PAGE + i + 1
            ).map(ep => (
              <button
                key={ep}
                onClick={() => setEpisode(ep)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition ${
                  episode === ep
                    ? "bg-cyan-600 text-white font-bold ring-2 ring-cyan-400"
                    : "bg-[#161a2b] text-gray-400 hover:bg-gray-700 hover:text-white"
                }`}
              >
                {ep}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
