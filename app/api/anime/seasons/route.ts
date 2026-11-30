import { NextRequest, NextResponse } from "next/server";
import { getAnimeSeasons } from "@/lib/anilist";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const id = Number(searchParams.get("id"));

  if (!id || !Number.isFinite(id)) {
    return NextResponse.json({ error: "Missing or invalid 'id' query param" }, { status: 400 });
  }

  try {
    const seasons = await getAnimeSeasons(id);
    return NextResponse.json(
      { seasons },
      { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } }
    );
  } catch (err: any) {
    return NextResponse.json({ seasons: [], error: err.message || "Failed to load seasons" }, { status: 500 });
  }
}
