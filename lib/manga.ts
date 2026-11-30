import axios from "axios";
import * as cheerio from "cheerio";
import { titleSimilarity } from "./anilist";
import { getSiteUrl } from "./site";

export interface MangaItem {
  id: string;
  slug?: string;
  title: string;
  cover: string;
  author?: string;
  latestChapter?: string;
  source: "weebcentral";
  originalUrl?: string;
}

export interface ChapterItem {
  id: string;
  chapterNumber: string;
  title: string;
  source: "weebcentral";
  volume?: string;
}

export interface PageSet {
  pages: string[];
  chapterId: string;
  source: "weebcentral";
}

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

/** Search on WeebCentral (Full chapter counts, no takedowns for major manga) */
async function searchWeebCentral(query: string): Promise<MangaItem[]> {
  const results: MangaItem[] = [];
  try {
    const sUrl = `https://weebcentral.com/search/data?text=${encodeURIComponent(query)}&sort=Best+Match&order=Ascending&official=Any&display_mode=Full+Display`;
    const res = await axios.get(sUrl, {
      headers: { "User-Agent": UA },
      timeout: 8000,
    });

    const $ = cheerio.load(res.data);
    $("article").each((_, el) => {
      const parentA = $(el).closest('a[href*="/series/"]');
      const childA = $(el).find('a[href*="/series/"]');
      const a = parentA.length ? parentA : childA;
      const href = a.attr("href");
      if (!href) return;

      const img = $(el).find("img");
      const cover = img.attr("src") || "";
      const alt = img.attr("alt") || "";
      const title = alt.replace(/\s+cover$/i, "").trim();

      const parts = href.split("/series/")[1]?.split("/") || [];
      const id = parts[0];
      const slug = parts[1] || "";

      if (id && title && !results.some((r) => r.id === id)) {
        results.push({
          id,
          slug,
          title,
          cover,
          source: "weebcentral",
          originalUrl: href,
        });
      }
    });
  } catch (err: any) {
    console.warn("WeebCentral search error:", err.message);
  }
  return results;
}


/** Search manga on WeebCentral only. */
export async function searchManga(query: string): Promise<MangaItem[]> {
  return searchWeebCentral(query);
}

/** Resolve a manga from a title slug used in URLs, e.g. "one-piece" */
export async function getMangaBySlug(slug: string): Promise<MangaItem | null> {
  const decoded = decodeURIComponent(slug).trim();
  const query = decoded.replace(/-+/g, " ").trim();
  if (!query) return null;

  const results = await searchManga(query);
  if (results.length === 0) return null;

  let best = results[0];
  let bestScore = -1;
  for (const item of results) {
    const score = titleSimilarity(decoded, item.title);
    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }
  return best;
}

/** Get ALL chapters for a manga from WeebCentral. */
export async function getChapters(mangaId: string, _source: string = "weebcentral"): Promise<ChapterItem[]> {
  // WeebCentral chapter scraper (has all chapters: One Piece 1-1200, Naruto 1-700, etc.)
  try {
    const chUrl = `https://weebcentral.com/series/${mangaId}/full-chapter-list`;
    const res = await axios.get(chUrl, {
      headers: { "User-Agent": UA },
      timeout: 10000,
    });

    const $ = cheerio.load(res.data);
    const chapters: ChapterItem[] = [];

    $('a[href*="/chapters/"]').each((_, el) => {
      const href = $(el).attr("href") || "";
      const chapId = href.split("/chapters/")[1]?.split("?")[0];
      const chapText =
        $(el).find("span.grow > span").first().text().trim() ||
        $(el).text().trim().split("\n")[0];

      const numMatch = chapText.match(/Chapter\s+([\d\.]+)/i);
      const chapterNumber = numMatch ? numMatch[1] : chapText.replace(/^[^\d]*/, "");

      if (chapId) {
        chapters.push({
          id: chapId,
          chapterNumber: chapterNumber || chapText,
          title: chapText,
          source: "weebcentral",
        });
      }
    });

    return chapters.reverse();
  } catch (err: any) {
    console.error("WeebCentral Chapter fetch error:", err.message);
    throw new Error(`Failed to fetch chapters: ${err.message}`);
  }
}

/** Get page image URLs for a chapter from WeebCentral. */
export async function getPages(chapterId: string, _source: string = "weebcentral"): Promise<string[]> {
  try {
    const imgUrl = `https://weebcentral.com/chapters/${chapterId}/images?is_prev=False`;
    const res = await axios.get(imgUrl, {
      headers: { "User-Agent": UA },
      timeout: 10000,
    });

    const $ = cheerio.load(res.data);
    const pages: string[] = [];

    $("img").each((_, el) => {
      const src = $(el).attr("src") || $(el).attr("data-src");
      if (src && !src.includes("brand.png") && !src.includes("avatar") && !src.includes("icon")) {
        pages.push(src);
      }
    });

    if (pages.length === 0) {
      throw new Error("No images found in chapter");
    }

    return pages;
  } catch (err: any) {
    console.error("WeebCentral Pages fetch error:", err.message);
    throw new Error(`Failed to fetch chapter pages: ${err.message}`);
  }
}
