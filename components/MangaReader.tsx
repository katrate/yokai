"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Maximize2, Rows3 } from "lucide-react";
import {
  getMangaEntry,
  getMangaPage,
  getMangaReadingMode,
  saveChapterComplete,
  saveMangaPage,
  saveMangaProgress,
  saveMangaReadingMode,
} from "@/lib/history";

interface Chapter {
  id: string;
  chapterNumber: string;
  title: string;
  source: "mangapark";
}

interface MangaInfo {
  id: string;
  title: string;
  cover: string;
  source: "mangapark";
}

interface Props {
  manga: MangaInfo;
  slug: string;
  chapter: Chapter;
  pages: string[];
  prevChapter: Chapter | null;
  nextChapter: Chapter | null;
  totalChapters: number;
  chapterIndex: number;
}

function chapterValue(number: string | undefined | null): number {
  const value = parseFloat(String(number ?? ""));
  return Number.isFinite(value) ? value : 0;
}

export default function MangaReader({
  manga,
  slug,
  chapter,
  pages,
  prevChapter,
  nextChapter,
  totalChapters,
  chapterIndex,
}: Props) {
  const [mode, setMode] = useState<"vertical" | "paged">("vertical");
  const [zoom, setZoom] = useState(100);
  const [page, setPage] = useState(0);
  const [ready, setReady] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const completedRef = useRef(false);

  // Restore reading mode, zoom preference and last page of this chapter
  useEffect(() => {
    setMode(getMangaReadingMode());
    const saved = getMangaPage(manga.id, chapter.id);
    setPage(saved);
    setReady(true);
  }, [manga.id, chapter.id]);

  // When pages load from the client fetch in the background, reset progress
  useEffect(() => {
    if (pages.length === 0) return;
    const saved = getMangaPage(manga.id, chapter.id);
    if (saved !== undefined && saved < pages.length) setPage(saved);
  }, [pages.length, manga.id, chapter.id]);

  // When pages are still being fetched from the client, skip progress record
  // until they arrive so we don't save a zero-length page as "current"
  const recordProgress = useCallback(
    (nextPage: number) => {
      if (pages.length === 0) return;
      saveMangaPage(manga.id, chapter.id, nextPage);
      const entry = getMangaEntry(manga.id);
      const isAhead =
        entry?.chapter && chapterValue(entry.chapter.chapterNumber) > chapterValue(chapter.chapterNumber);
      if (!isAhead) saveMangaProgress(manga, chapter, nextPage);
    },
    [manga, chapter, pages.length]
  );

  useEffect(() => {
    if (!ready) return;
    recordProgress(page);
  }, [page, ready, recordProgress]);

  // Keyboard page navigation (paged mode)
  useEffect(() => {
    if (mode !== "paged") return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (e.key === "ArrowLeft") setPage(p => Math.max(0, p - 1));
      if (e.key === "ArrowRight") setPage(p => Math.min(pages.length - 1, p + 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, pages.length]);

  const completeChapter = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    if (nextChapter) saveChapterComplete(manga, nextChapter);
  }, [manga, nextChapter]);

  // Vertical mode: reaching the bottom counts as finishing the chapter
  useEffect(() => {
    if (mode !== "vertical" || !ready || pages.length === 0) return;
    const sentinel = endRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      entries => {
        if (entries[0]?.isIntersecting) completeChapter();
      },
      { rootMargin: "0px 0px -25% 0px" }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [mode, ready, pages.length, completeChapter]);

  const goNextPage = () => {
    if (page < pages.length - 1) {
      setPage(p => p + 1);
    } else {
      completeChapter();
      if (nextChapter) window.location.href = `/manga/${slug}/read/${encodeURIComponent(nextChapter.chapterNumber)}`;
    }
  };

  const widthStyle = useMemo(() => {
    if (zoom === 100) return { maxWidth: "48rem" };
    return { maxWidth: `${48 * (zoom / 100)}rem` };
  }, [zoom]);

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0d0f1a] border border-gray-800 rounded-xl px-4 py-2.5 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <Link
            href={prevChapter ? `/manga/${slug}/read/${encodeURIComponent(prevChapter.chapterNumber)}` : "#"}
            className={`px-2 py-1 rounded bg-gray-800 text-white font-semibold flex items-center gap-1 ${
              prevChapter ? "hover:bg-gray-700" : "opacity-30 pointer-events-none"
            }`}
          >
            <ChevronLeft className="w-3.5 h-3.5" /> Prev
          </Link>
          <span className="font-bold text-pink-400 truncate max-w-[40vw]">
            {chapter.title || `Chapter ${chapter.chapterNumber}`}
          </span>
          <span className="text-gray-500 shrink-0">
            {chapterIndex + 1}/{totalChapters}
          </span>
          <Link
            href={nextChapter ? `/manga/${slug}/read/${encodeURIComponent(nextChapter.chapterNumber)}` : "#"}
            className={`px-2 py-1 rounded bg-gray-800 text-white font-semibold flex items-center gap-1 ${
              nextChapter ? "hover:bg-gray-700" : "opacity-30 pointer-events-none"
            }`}
          >
            Next <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              const next = mode === "vertical" ? "paged" : "vertical";
              setMode(next);
              saveMangaReadingMode(next);
            }}
            className="px-2.5 py-1 rounded bg-[#161a2b] border border-gray-700 text-gray-300 hover:text-white flex items-center gap-1"
          >
            {mode === "vertical" ? <Maximize2 className="w-3.5 h-3.5" /> : <Rows3 className="w-3.5 h-3.5" />}
            {mode === "vertical" ? "Paged" : "Webtoon"}
          </button>

          <div className="flex items-center gap-1">
            <button
              onClick={() => setZoom(z => Math.max(60, z - 20))}
              className="px-2 py-1 rounded bg-[#161a2b] border border-gray-700 text-gray-300 hover:text-white"
              aria-label="Zoom out"
            >
              −
            </button>
            <span className="text-gray-400 w-10 text-center">{zoom}%</span>
            <button
              onClick={() => setZoom(z => Math.min(200, z + 20))}
              className="px-2 py-1 rounded bg-[#161a2b] border border-gray-700 text-gray-300 hover:text-white"
              aria-label="Zoom in"
            >
              +
            </button>
          </div>

          {mode === "paged" && pages.length > 0 && (
            <span className="text-gray-400">
              {page + 1} / {pages.length}
            </span>
          )}
        </div>
      </div>

      {/* Pages */}
      {pages.length === 0 ? (
        <div className="py-20 text-center text-sm text-gray-400">
          Fetching pages…
        </div>
      ) : (
        <div className="flex flex-col gap-0.5">
          {pages.map((src, i) => (
            <img
              key={i}
              src={src}
              alt={`Page ${i + 1}`}
              className="w-full h-auto max-w-[48rem] mx-auto bg-black rounded-xl"
              draggable={false}
            />
          ))}
          <div ref={endRef} />
        </div>
      )}

      {/* Footer */}
      <div className="flex items-center justify-between py-4">
        <Link
          href={prevChapter ? `/manga/${slug}/read/${encodeURIComponent(prevChapter.chapterNumber)}` : "#"}
          className={`px-4 py-2 rounded-xl bg-gray-800 text-white font-semibold flex items-center gap-1.5 ${
            prevChapter ? "hover:bg-gray-700" : "opacity-30 pointer-events-none"
          }`}
        >
          <ChevronLeft className="w-4 h-4" /> Previous chapter
        </Link>
        <Link href={`/manga/${slug}`} className="text-xs text-gray-500 hover:text-white">
          All chapters
        </Link>
        <Link
          href={nextChapter ? `/manga/${slug}/read/${encodeURIComponent(nextChapter.chapterNumber)}` : "#"}
          className={`px-4 py-2 rounded-xl bg-pink-600 text-white font-semibold flex items-center gap-1.5 ${
            nextChapter ? "hover:bg-pink-500" : "opacity-30 pointer-events-none"
          }`}
        >
          Next chapter <ChevronRight className="w-4 h-4" />
        </Link>
      </div>
    </div>
  );
}
