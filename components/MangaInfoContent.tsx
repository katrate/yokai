"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import ChapterList from "@/components/ChapterList";
import { fetchMangaSearchClient, fetchMangaChaptersClient } from "@/lib/manga-client";

// Chapters received from the server page — we don't import the server lib here.
interface Chapter {
  id: string;
  chapterNumber: string | null;
  title: string | null;
  source: string;
}

interface MangaInfoContentProps {
  slug: string;
}

function chapterValue(number: string | null | undefined): number {
  const value = parseFloat(String(number ?? ""));
  return Number.isFinite(value) ? value : NaN;
}

export default function MangaInfoContent({ slug }: MangaInfoContentProps) {
  // Manga metadata + chapters fetched from the user's browser (bypasses
  // Cloudflare). WeebCentral is the only source.
  const [manga, setManga] = useState<{
    id: string;
    title: string;
    cover: string | null;
    author?: string | null;
    source: "mangapark";
  } | null>(null);
  const [clientChapters, setClientChapters] = useState<Chapter[]>([]);

  const clientChaptersRef = useRef(clientChapters);
  useEffect(() => { clientChaptersRef.current = clientChapters; }, [clientChapters]);

  // 1) Search manga metadata from user's browser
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

  // 2) If we have manga but no chapters, fetch chapters from user's browser
  useEffect(() => {
    if (!manga || clientChapters.length > 0) return;
    let cancelled = false;
    ;(async () => {
      const client = await fetchMangaChaptersClient(manga.id);
      if (!cancelled && client.chapters.length > 0) setClientChapters(client.chapters);
    })();
    return () => { cancelled = true; };
  }, [manga]);

  const loaded = manga != null;

  if (!loaded) {
    return (
      <main className="min-h-screen bg-[#07090f] text-gray-100 flex items-center justify-center">
        <div className="text-center space-y-4">
          <div className="w-10 h-10 border-2 border-pink-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-gray-400">Finding this manga…</p>
        </div>
      </main>
    );
  }

  // Filter out chapters with no chapterNumber (null/undefined) — they
  // can't be linked to and ChapterList expects string chapterNumber
  const readableChapters = clientChapters.filter(c => c.chapterNumber != null);
  const sortedChapters: Chapter[] = [...readableChapters]
    .map((c): Chapter => ({ ...c, chapterNumber: c.chapterNumber! }))
    .sort((a, b) => chapterValue(a.chapterNumber) - chapterValue(b.chapterNumber));

  const firstChapter = sortedChapters[0];

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Book",
    name: manga.title,
    image: manga.cover || undefined,
    author: manga.author ? { "@type": "Person", name: manga.author } : undefined,
    numberOfPages: undefined,
    bookFormat: "https://schema.org/EBook",
    url: `https://yokai-lemon.vercel.app/manga/${slug}`,
  };

  return (
    <main className="min-h-screen bg-[#07090f] text-gray-100 font-sans">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <header className="border-b border-gray-800/80 bg-[#0c0e18]/90 backdrop-blur sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <img
              src="/yokai-brand.jpg"
              alt="Yokai"
              width={180}
              height={48}
              className="h-10 w-auto object-contain"
            />
          </Link>
          <Link href="/" className="text-sm text-gray-400 hover:text-white transition">
            ← Back to search
          </Link>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        <div className="bg-[#121524] rounded-2xl border border-gray-800/80 p-5 sm:p-6 flex flex-col sm:flex-row gap-6">
          {manga.cover ? (
            <Image
              src={manga.cover}
              alt={manga.title}
              width={208}
              height={300}
              unoptimized
              className="w-40 sm:w-52 h-auto rounded-xl border border-gray-700 shadow-2xl object-cover self-start"
              priority
            />
          ) : (
            <div className="w-40 sm:w-52 aspect-[2/3] rounded-xl border border-gray-700 bg-gray-900" />
          )}

          <div className="flex-1 min-w-0">
            <h1 className="text-2xl sm:text-3xl font-bold text-white leading-tight">
              {manga.title}
            </h1>
            {manga.author && (
              <p className="text-sm text-gray-400 mt-1">by {manga.author}</p>
            )}
            <div className="flex flex-wrap gap-2 mt-3 text-xs">
              <span className="bg-pink-950/70 text-pink-300 border border-pink-800/50 px-2.5 py-1 rounded-full font-semibold">
                MangaPark
              </span>
              {readableChapters.length > 0 && (
                <span className="bg-gray-800/80 text-gray-300 border border-gray-700 px-2.5 py-1 rounded-full">
                  {readableChapters.length} chapters
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 mt-6">
              {firstChapter && (
                <Link
                  href={`/manga/${slug}/read/${encodeURIComponent(firstChapter.chapterNumber ?? "")}`}
                  className="inline-flex items-center gap-2 bg-pink-600 hover:bg-pink-500 text-white font-semibold px-6 py-3 rounded-xl shadow-lg shadow-pink-900/30 transition"
                >
                  ▶ Start reading
                </Link>
              )}
              {readableChapters.length > 0 && (
                <span className="text-xs text-gray-500">
                  Latest: Ch. {readableChapters[readableChapters.length - 1].chapterNumber}
                </span>
              )}
            </div>
          </div>
        </div>

        <section className="bg-[#121524] rounded-2xl border border-gray-800/80 p-5">
          <h2 className="text-sm font-bold uppercase tracking-wider text-gray-400 mb-3">Chapters</h2>
          {readableChapters.length > 0 ? (
            <ChapterList mangaId={manga.id} slug={slug} chapters={readableChapters as any} />
          ) : (
            <p className="text-sm text-gray-500">
              No readable chapters are available from this source yet.
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
