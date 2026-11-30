import { NextRequest, NextResponse } from "next/server";
import { extractSugeVideoPlayer, getAnimeSugeUrl } from "@/lib/animesuge";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const title = searchParams.get("title");
  const altTitle = searchParams.get("alt") || undefined;
  const episode = Number(searchParams.get("ep")) || 1;
  const mode = (searchParams.get("mode") as "sub" | "dub") || "sub";

  if (!title) {
    return NextResponse.json({ error: "Missing 'title' query param" }, { status: 400 });
  }

  try {
    const data = await extractSugeVideoPlayer(title, episode, mode, altTitle);

    return NextResponse.json(
      {
        playerUrl: data.playerUrl,
        watchUrl: data.watchUrl,
        animeSlug: data.animeSlug,
        episodeCount: data.episodeCount,
        servers: data.servers,
      },
      { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } }
    );
  } catch (err: any) {
    return NextResponse.json({
      playerUrl: null,
      watchUrl: getAnimeSugeUrl(title),
      episodeCount: 0,
      servers: [],
    });
  }
}
