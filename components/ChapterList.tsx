"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { getMangaEntry } from "@/lib/history";

interface Chapter {
  id: string;
  chapterNumber: string;
  title: string;
  source: "mangapark";
}

interface Props {
  mangaId: string;
  slug: string;
  chapters: Chapter[];
}

const PER_PAGE = 60;

export default function ChapterList({ mangaId, slug, chapters }: Props) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);

  const entry = useMemo(() => getMangaEntry(mangaId), [mangaId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return chapters;
    return chapters.filter(
      c => c.chapterNumber.toLowerCase().includes(q) || c.title.toLowerCase().includes(q)
    );
  }, [chapters, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const paged = filtered.slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE);

  const resumeHref = entry?.chapter
    ? `/manga/${slug}/read/${encodeURIComponent(entry.chapter.chapterNumber)}`
    : null;

  return (
    <div className="space-y-4">
      {resumeHref && (
        <Link
          href={resumeHref}
          className="inline-flex items-center gap-2 bg-pink-600 hover:bg-pink-500 text-white text-sm font-semibold px-4 py-2 rounded-lg transition"
        >
          Continue reading · Ch. {entry?.chapter?.chapterNumber}
        </Link>
      )}

      <div className="flex flex-col sm:flex-row gap-2 justify-between sm:items-center">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-500" />
          <input
            value={search}
            onChange={e => {
              setSearch(e.target.value);
              setPage(0);
            }}
            placeholder="Jump to chapter (e.g. 1, 100, 1100)..."
            className="w-full pl-9 pr-3 py-1.5 bg-[#161a2b] border border-gray-700 rounded-lg text-xs text-white placeholder-gray-500 focus:outline-none focus:border-pink-500"
          />
        </div>

        <div className="flex items-center gap-2 text-xs text-gray-400">
          <button
            onClick={() => setPage(p => Math.max(0, p - 1))}
            disabled={page === 0}
            className="px-2.5 py-1 rounded bg-gray-800 hover:bg-gray-700 disabled:opacity-30 text-white flex items-center gap-1"
          >
            <ChevronLeft className="w-3.5 h-3.5" /> Prev
          </button>
          <span>
            Page {page + 1} of {totalPages} ({filtered.length} chapters)
          </span>
          <button
            onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))}
            disabled={page >= totalPages - 1}
            className="px-2.5 py-1 rounded bg-gray-800 hover:bg-gray-700 disabled:opacity-30 text-white flex items-center gap-1"
          >
            Next <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-10 gap-1.5 max-h-[420px] overflow-y-auto pr-1">
        {paged.map(c => (
          <Link
            key={c.id}
            href={`/manga/${slug}/read/${encodeURIComponent(c.chapterNumber)}`}
            className="px-2 py-1.5 rounded-lg text-xs font-medium text-center truncate bg-[#161a2b] text-gray-300 hover:bg-pink-600 hover:text-white transition"
          >
            Ch. {c.chapterNumber}
          </Link>
        ))}
      </div>
    </div>
  );
}
