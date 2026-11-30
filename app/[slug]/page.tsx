import type { Metadata } from "next";
import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getAnimeBySlug } from "@/lib/anilist";

export const revalidate = 3600;

function stripHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&mdash;/g, "—")
    .replace(/&ndash;/g, "–")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function formatDate(date: { year: number | null; month: number | null; day: number | null } | null | undefined) {
  if (!date?.year) return "—";
  const month = date.month ? String(date.month).padStart(2, "0") : "";
  const day = date.day ? String(date.day).padStart(2, "0") : "";
  return [date.year, month, day].filter(Boolean).join("-");
}

function titleCase(value: string | null | undefined) {
  if (!value) return "—";
  return value
    .toLowerCase()
    .split("_")
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function Meta({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-gray-800/70 py-2 last:border-0">
      <dt className="text-[11px] uppercase tracking-wide text-gray-500 shrink-0">{label}</dt>
      <dd className="text-sm text-gray-200 text-right">{value}</dd>
    </div>
  );
}

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const anime = await getAnimeBySlug(params.slug);
  if (!anime) return { title: "Anime not found" };
  const title = anime.title.english || anime.title.romaji;
  return {
    title: `${title} | Yokai`,
    description: stripHtml(anime.description || "").slice(0, 160),
    openGraph: {
      title,
      description: stripHtml(anime.description || "").slice(0, 200),
      images: [{ url: anime.coverImage.large }],
      type: "video.tv_show",
    },
  };
}

export default async function AnimeInfoPage({ params }: { params: { slug: string } }) {
  const anime = await getAnimeBySlug(params.slug);
  if (!anime) notFound();

  const title = anime.title.english || anime.title.romaji;
  const studios = (anime.studios?.nodes || []).map(s => s.name).filter(Boolean);
  const description = stripHtml(anime.description || "");
  const paragraphs = description.split(/\n{2,}/).filter(Boolean);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "TVSeries",
    name: title,
    alternateName: anime.title.romaji,
    image: anime.coverImage.large,
    description: description.slice(0, 500),
    numberOfEpisodes: anime.episodes ?? undefined,
    genre: anime.genres,
    datePublished: anime.startDate?.year ? String(anime.startDate.year) : undefined,
  };

  return (
    <main className="min-h-screen bg-[#07090f] text-gray-100 font-sans">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <header className="border-b border-gray-800/80 bg-[#0c0e18]/90 backdrop-blur sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/" className="text-2xl font-black tracking-tight bg-gradient-to-r from-purple-400 via-pink-400 to-indigo-400 bg-clip-text text-transparent">
            YOKAI
          </Link>
          <Link href="/" className="text-sm text-gray-400 hover:text-white transition">
            ← Back to search
          </Link>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 py-6">
        <div className="relative rounded-2xl overflow-hidden border border-gray-800/80 bg-[#121524]">
          {anime.bannerImage ? (
            <div className="absolute inset-0">
              <img src={anime.bannerImage} alt="" className="w-full h-full object-cover opacity-30" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#121524] via-[#121524]/80 to-transparent" />
            </div>
          ) : null}

          <div className="relative p-5 sm:p-7 flex flex-col sm:flex-row gap-6">
            <Image
              src={anime.coverImage.large}
              alt={title}
              width={208}
              height={300}
              priority
              className="w-40 sm:w-52 h-auto rounded-xl border border-gray-700 shadow-2xl shrink-0 self-start object-cover"
            />

            <div className="flex-1 min-w-0">
              <h1 className="text-2xl sm:text-3xl font-bold text-white leading-tight">{title}</h1>
              {anime.title.romaji !== title && (
                <p className="text-sm text-gray-400 mt-1">{anime.title.romaji}</p>
              )}
              {anime.title.native && (
                <p className="text-sm text-gray-500 mt-0.5">{anime.title.native}</p>
              )}

              <div className="flex flex-wrap items-center gap-2 mt-4 text-xs">
                {anime.averageScore ? (
                  <span className="bg-yellow-950/60 text-yellow-300 border border-yellow-800/50 px-2.5 py-1 rounded-full font-semibold">
                    ★ {anime.averageScore}%
                  </span>
                ) : null}
                <span className="bg-purple-950/70 text-purple-300 border border-purple-800/50 px-2.5 py-1 rounded-full font-semibold">
                  {titleCase(anime.format)}
                </span>
                <span className="bg-emerald-950/60 text-emerald-300 border border-emerald-800/50 px-2.5 py-1 rounded-full font-semibold">
                  {titleCase(anime.status)}
                </span>
                {anime.episodes ? (
                  <span className="bg-gray-800/80 text-gray-300 border border-gray-700 px-2.5 py-1 rounded-full">
                    {anime.episodes} episodes
                  </span>
                ) : null}
                {anime.seasonYear ? (
                  <span className="bg-gray-800/80 text-gray-300 border border-gray-700 px-2.5 py-1 rounded-full">
                    {titleCase(anime.season)} {anime.seasonYear}
                  </span>
                ) : null}
              </div>

              {anime.genres.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {anime.genres.map(g => (
                    <span
                      key={g}
                      className="text-[11px] text-gray-400 bg-[#161a2b] border border-gray-700/70 px-2 py-0.5 rounded-full"
                    >
                      {g}
                    </span>
                  ))}
                </div>
              )}

              <div className="mt-6">
                <Link
                  href={`/${params.slug}/watch/s1/ep1`}
                  className="inline-flex items-center gap-2 bg-purple-600 hover:bg-purple-500 text-white font-semibold px-6 py-3 rounded-xl shadow-lg shadow-purple-900/30 transition"
                >
                  ▶ Play Now
                </Link>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">
          <section className="lg:col-span-2 bg-[#121524] rounded-2xl border border-gray-800/80 p-5">
            <h2 className="text-sm font-bold uppercase tracking-wider text-gray-400 mb-3">Synopsis</h2>
            {paragraphs.length > 0 ? (
              <div className="space-y-3 text-sm leading-relaxed text-gray-300">
                {paragraphs.map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </div>
            ) : (
              <p className="text-sm text-gray-500">No synopsis available.</p>
            )}
          </section>

          <section className="bg-[#121524] rounded-2xl border border-gray-800/80 p-5">
            <h2 className="text-sm font-bold uppercase tracking-wider text-gray-400 mb-2">Details</h2>
            <dl>
              <Meta label="Format" value={titleCase(anime.format)} />
              <Meta label="Status" value={titleCase(anime.status)} />
              <Meta label="Episodes" value={anime.episodes ?? "Unknown"} />
              <Meta label="Duration" value={anime.duration ? `${anime.duration} min` : "—"} />
              <Meta label="Aired" value={`${formatDate(anime.startDate)} → ${formatDate(anime.endDate)}`} />
              <Meta label="Season" value={anime.seasonYear ? `${titleCase(anime.season)} ${anime.seasonYear}` : "—"} />
              <Meta label="Source" value={titleCase(anime.source)} />
              <Meta label="Country" value={titleCase(anime.countryOfOrigin)} />
              <Meta label="Studios" value={studios.length ? studios.join(", ") : "—"} />
              <Meta label="Score" value={anime.averageScore ? `${anime.averageScore}%` : "—"} />
              <Meta label="Mean Score" value={anime.meanScore ? `${anime.meanScore}%` : "—"} />
              <Meta label="Popularity" value={anime.popularity ? anime.popularity.toLocaleString() : "—"} />
              <Meta label="Favourites" value={anime.favourites ? anime.favourites.toLocaleString() : "—"} />
              <Meta label="Genres" value={anime.genres.length ? anime.genres.join(", ") : "—"} />
              {anime.synonyms && anime.synonyms.length > 0 && (
                <Meta label="Synonyms" value={anime.synonyms.join(", ")} />
              )}
              <Meta label="AniList ID" value={anime.id} />
              <Meta label="MAL ID" value={anime.idMal ?? "—"} />
            </dl>
          </section>
        </div>
      </div>
    </main>
  );
}
