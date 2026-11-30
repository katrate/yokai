import Link from "next/link";
import { notFound } from "next/navigation";
import WatchPlayer from "@/components/WatchPlayer";
import { getAnimeBySlug, getAnimeSeasons } from "@/lib/anilist";

export const revalidate = 3600;

export default async function WatchPage({
  params,
  searchParams,
}: {
  params: { slug: string; season: string; episode: string };
  searchParams: { mode?: string; server?: string };
}) {
  const anime = await getAnimeBySlug(params.slug);
  if (!anime) notFound();

  const found = await getAnimeSeasons(anime.id);
  const seasons = found.length > 0 ? found : [{ ...anime, seasonLabel: "Season 1" }];

  const requestedSeason = parseInt(params.season.replace(/^s/i, ""), 10) || 1;
  const seasonNo = Math.min(Math.max(1, requestedSeason), seasons.length);
  const episode = Math.max(1, parseInt(params.episode.replace(/^ep/i, ""), 10) || 1);
  const mode = searchParams.mode === "dub" ? "dub" : "sub";
  const server = searchParams.server === "hianimes" ? "hianimes" : searchParams.server === "animesuge" ? "animesuge" : undefined;

  return (
    <main className="min-h-screen bg-[#07090f] text-gray-100 font-sans">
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
        <WatchPlayer
          slug={params.slug}
          seasons={seasons}
          seasonNo={seasonNo}
          episode={episode}
          mode={mode}
          server={server}
        />
      </div>
    </main>
  );
}
