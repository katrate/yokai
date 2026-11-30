"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import MangaReader from "@/components/MangaReader";
import {
  fetchMangaChaptersClient,
  fetchMangaPagesClient,
  fetchMangaSearchClient,
} from "@/lib/manga-client";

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

function chapterValue(number: string | undefined | null): number {
  const value = parseFloat(String(number ?? ""));
  return Number.isFinite(value) ? value : 0;
}

export default function MangaReaderClient({
  slug,
  requestedChapter,
}: {
  slug: string;
  requestedChapter: string;
}) {
  const [manga, setManga] = useState<MangaInfo | null>(null);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [pages, setPages] = useState<string[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(-1);
  const [ready, setReady] = useState(false);
  const [totalChapters, setTotalChapters] = useState(0);


  // 1) Search manga from user's browser
  useEffect(() => {
    let cancelled = false;
    ;(async () => {
      const results = await fetchMangaSearchClient(slug);
      if (!cancelled && results.length > 0) {
        setManga(results[0]);
      }
    })();
    return () => { cancelled = true; };
  }, [slug]);

  // 2) Fetch chapters when manga is found
  useEffect(() => {
    if (!manga) return;
    let cancelled = false;
    ;(async () => {
      const client = await fetchMangaChaptersClient(manga.id);
      if (!cancelled && client.chapters.length > 0) {
        setChapters(client.chapters);
        setTotalChapters(client.total);
      }
    })();
    return () => { cancelled = true; };
  }, [manga]);

  // 3) Find requested chapter index
  useEffect(() => {
    if (chapters.length === 0) return;
    const requested = decodeURIComponent(requestedChapter);
    let index = chapters.findIndex(c => c.chapterNumber === requested);
    if (index === -1 && Number.isFinite(chapterValue(requested))) {
      const value = chapterValue(requested);
      index = chapters.findIndex(c => chapterValue(c.chapterNumber) === value);
    }
    if (index !== -1) {
      setCurrentIndex(index);
    }
  }, [chapters, requestedChapter]);

  // 4) Fetch page images from user's browser (parallel with manga search)
  useEffect(() => {
    if (!requestedChapter) return;
    const chapterId = `${slug}/en/chapter-${requestedChapter}`;
    let cancelled = false;
    ;(async () => {
      const client = await fetchMangaPagesClient(chapterId);
      if (!cancelled && client.length > 0) {
        setPages(client);
        setReady(true);
      }
    })();
    return () => { cancelled = true; };
  }, [slug, requestedChapter]);

  const chapter = currentIndex >= 0 && chapters[currentIndex]
    ? chapters[currentIndex]
    : {
        id: `${slug}/en/chapter-${requestedChapter}`,
        chapterNumber: requestedChapter,
        title: `Chapter ${requestedChapter}`,
        source: "mangapark",
      };
  const prevVal = chapterValue(requestedChapter) > 1 ? chapterValue(requestedChapter) - 1 : 0;
  const nextVal = chapterValue(requestedChapter) + 1;
  const prevChapter = (currentIndex > 0 && chapters[currentIndex - 1])
    || prevVal > 0
      ? {
          id: `${slug}/en/chapter-${String(prevVal)}`,
          chapterNumber: String(prevVal),
          title: `Chapter ${String(prevVal)}`,
          source: "mangapark",
        }
      : null;
  const nextChapter = (currentIndex < chapters.length - 1 && chapters[currentIndex + 1])
    || nextVal > 0
      ? {
          id: `${slug}/en/chapter-${String(nextVal)}`,
          chapterNumber: String(nextVal),
          title: `Chapter ${String(nextVal)}`,
          source: "mangapark",
        }
      : null;

  if (!manga) {
    return (
      <div className="py-20 text-center text-sm text-gray-400">
        <div className="w-10 h-10 border-2 border-pink-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
        Finding this manga…
      </div>
    );
  }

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
            ← Prev
          </Link>
          <span className="font-bold text-pink-400 truncate max-w-[40vw]">
            {chapter.title || `Chapter ${chapter.chapterNumber}`}
          </span>
          <span className="text-gray-500 shrink-0">
            {chapterValue(requestedChapter)}/{totalChapters || chapters.length}
          </span>
          <Link
            href={nextChapter ? `/manga/${slug}/read/${encodeURIComponent(nextChapter.chapterNumber)}` : "#"}
            className={`px-2 py-1 rounded bg-gray-800 text-white font-semibold flex items-center gap-1 ${
              nextChapter ? "hover:bg-gray-700" : "opacity-30 pointer-events-none"
            }`}
          >
            Next →
          </Link>
        </div>

        <div className="flex items-center gap-2">
          <Link href={`/manga/${slug}`} className="px-2.5 py-1 rounded bg-[#161a2b] border border-gray-700 text-gray-300 hover:text-white text-xs">
            All chapters
          </Link>
        </div>
      </div>

      {/* Pages */}
      {!ready || pages.length === 0 ? (
        <div className="py-20 text-center text-sm text-gray-400">
          <div className="w-10 h-10 border-2 border-pink-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          Loading pages…
        </div>
      ) : (
        <MangaReader
          manga={{ id: manga.id, title: manga.title, cover: manga.cover, source: "mangapark" }}
          slug={slug}
          chapter={{
            id: chapter.id,
            chapterNumber: chapter.chapterNumber,
            title: chapter.title,
            source: "mangapark",
          }}
          pages={pages}
          prevChapter={prevChapter ? {
            id: prevChapter.id,
            chapterNumber: prevChapter.chapterNumber,
            title: prevChapter.title,
            source: "mangapark",
          } : null}
          nextChapter={nextChapter ? {
            id: nextChapter.id,
            chapterNumber: nextChapter.chapterNumber,
            title: nextChapter.title,
            source: "mangapark",
          } : null}
          totalChapters={totalChapters || chapters.length}
          chapterIndex={currentIndex >= 0 ? currentIndex : chapterValue(requestedChapter) - 1}
        />
      )}

      {/* Footer */}
      <div className="flex items-center justify-between py-4">
        <Link
          href={prevChapter ? `/manga/${slug}/read/${encodeURIComponent(prevChapter.chapterNumber)}` : "#"}
          className={`px-4 py-2 rounded-xl bg-gray-800 text-white font-semibold flex items-center gap-1.5 ${
            prevChapter ? "hover:bg-gray-700" : "opacity-30 pointer-events-none"
          }`}
        >
          ← Previous chapter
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
          Next chapter →
        </Link>
      </div>
    </div>
  );
}
