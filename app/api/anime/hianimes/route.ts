import { NextRequest, NextResponse } from "next/server";
import { extractHianimePlayer } from "@/lib/hianimes";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const title = searchParams.get("title");
  const altTitle = searchParams.get("alt") || undefined;
  const mal = Number(searchParams.get("mal")) || undefined;
  const episode = Number(searchParams.get("ep")) || 1;
  const mode = (searchParams.get("mode") as "sub" | "dub") || "sub";

  if (!title) {
    return NextResponse.json({ error: "Missing 'title' query param" }, { status: 400 });
  }

  try {
    const data = await extractHianimePlayer(title, episode, mode, mal, altTitle);
    return NextResponse.json(data, {
      headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" },
    });
  } catch {
    return NextResponse.json({
      playerUrl: null,
      watchUrl: null,
      episodeCount: 0,
      serverName: "HiAnimes",
    });
  }
}
