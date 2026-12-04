import http from "node:http";

const PORT = process.env.PORT || 3000;
const BASE = "https://mangapark.cc";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const SCRAPFLY_KEY = process.env.SCRAPFLY_KEY;

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "GET",
  "Content-Type": "application/json",
};

/** Fetch a URL via ScrapFly (residential proxy, bypasses Cloudflare).
 * Falls back to direct fetch if SCRAPFLY_KEY is not set. */
async function scrape(url, extraHeaders) {
  if (SCRAPFLY_KEY) {
    const params = new URLSearchParams({
      key: SCRAPFLY_KEY,
      url,
      proxy_pool: "public_datacenter_pool",
      country: "US",
    });
    if (extraHeaders) {
      for (const [k, v] of Object.entries(extraHeaders)) {
        params.append(`headers[${k}]`, v);
      }
    }
    const res = await fetch(`https://api.scrapfly.io/scrape?${params}`, {
      signal: AbortSignal.timeout(30000),
    });
    const data = await res.json();
    const result = data.result;
    if (result && result.content && result.success) {
      const body = result.content;
      const ct = result.content_type || "text/html";
      return new Response(body, { status: result.status_code || 200, headers: { "Content-Type": ct } });
    }
    if (result && result.error) {
      const err = result.error;
      throw new Error(`ScrapFly ${err.code || "error"}: ${err.message || JSON.stringify(err)}`);
    }
    throw new Error(`ScrapFly unexpected response: ${JSON.stringify(data).slice(0, 200)}`);
  }
  // Direct fetch fallback (will be Cloudflare-blocked from datacenter IPs)
  return fetch(url, {
    headers: { Accept: "text/html", "User-Agent": UA, ...extraHeaders },
    signal: AbortSignal.timeout(20000),
  });
}

function parseSearch(html) {
  const results = [];
  const seen = new Set();

  // Find each manga link and its cover img.
  // Structure: <a href="/manga/SLUG" ... title="TITLE"><div><img src="COVER" alt="TITLE" ...></div></a>
  const linkRe = /<a\b[^>]*href="\/manga\/([^"]+)"[^>]*title="([^"]+)"[^>]*>/gi;
  let m;
  while ((m = linkRe.exec(html)) !== null) {
    const slug = m[1];
    const title = m[2].replace(/\s+cover$/i, "").trim();
    if (!slug || !title || seen.has(slug)) continue;

    // Look for the first <img src="..."> within ~2500 chars after the link
    const after = html.slice(m.index, m.index + 2500);
    const imgSrcRe = /<img\b[^>]*\bsrc="([^"]+\.(?:jpg|jpeg|png|webp))"/i;
    const imgMatch = imgSrcRe.exec(after);
    if (imgMatch) {
      seen.add(slug);
      let cover = imgMatch[1];
      if (!cover.startsWith("http")) cover = `https:${cover}`;
      results.push({ id: slug, slug, title, cover, source: "mangapark" });
    }
  }
  return results;
}

function parseChapters(html) {
  const chapters = [];
  // <a href="/read/SLUG/en/chapter-N" title="Chapter N"> ... Chapter N: Title ...
  const re =
    /<a\b[^>]*href="\/read\/([^"]+)\/en\/chapter-([0-9]+)"[^>]*title="Chapter ([0-9]+)"[^>]*>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const slug = m[1];
    const num = m[2];
    // Extract title from text content after the <a> tag: "Chapter N: Title"
    const after = html.slice(m.index, m.index + 400);
    const titleMatch = after.match(/Chapter\s+${num}:\s*([^<]+)/);
    const title = titleMatch ? `Chapter ${num}: ${titleMatch[1].trim()}` : `Chapter ${num}`;
    chapters.push({
      id: `${slug}/en/chapter-${num}`,
      chapterNumber: num,
      title,
      source: "mangapark",
    });
  }
  const total = (html.match(/data-total="([^"]+)"/)||[])[1] || "0";
  return { chapters, total };
}

function parsePages(html) {
  const urls = [];

  // Mangapark serves reader pages in two shapes:
  // 1) <img src="...webp"> for each page (older chapters / shell)
  // 2) <link rel="preload" as="image" href="...jpg"> for each page (newer
  //    chapters, JS-rendered; images are .jpg not .webp, one per page)
  //    plus sometimes an <img src=".../0001.jpg"> for the first page.
  // We collect both and dedupe by URL so whichever shape the page uses,
  // we get every page image.

  // img src= ...webp (legacy)
  const webpRe = /<img[^>]*\bsrc="(https?:\/\/[^"]+\.webp)"/g;
  let m;
  while ((m = webpRe.exec(html)) !== null) {
    const u = m[1];
    if (!u.includes("logo") && !u.includes("brand") && !u.includes("avatar") && !u.includes("icon")) {
      urls.push(u);
    }
  }

  // preload link href=...jpg (newer chapters: one per page, .jpg, not .webp)
  const preloadRe = /<link\b[^>]*rel="preload"[^>]*as="image"[^>]*href="(https?:\/\/[^"]+\.jpg)"/g;
  while ((m = preloadRe.exec(html)) !== null) {
    const u = m[1];
    if (!u.includes("logo") && !u.includes("brand") && !u.includes("avatar") && !u.includes("icon")) {
      urls.push(u);
    }
  }

  // also catch <img src=".../0001.jpg"> style chapter pages (jpg, not webp)
  // that aren't already covered by the preload list.
  const imgJpgRe = /<img[^>]*\bsrc="(https?:\/\/[^"]+\/[0-9]+\.jpg)"/g;
  while ((m = imgJpgRe.exec(html)) !== null) {
    const u = m[1];
    if (!u.includes("logo") && !u.includes("brand") && !u.includes("avatar") && !u.includes("icon")) {
      urls.push(u);
    }
  }

  // dedupe, preserve order of first appearance
  const seen = new Set();
  const out = [];
  for (const u of urls) {
    if (!seen.has(u)) {
      seen.add(u);
      out.push(u);
    }
  }
  return out;
}

function mangaSlug(title) {
  return title
    .toLowerCase()
    .replace(/[^\w\s-]+/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function makeJsonReply(data, status = 200) {
  const body = JSON.stringify(data);
  return { status, body, headers: { ...CORS_HEADERS, "Content-Length": String(Buffer.byteLength(body)) } };
}

function errorReply(msg, status = 502) {
  return makeJsonReply({ error: msg }, status);
}

async function handleFetch(params) {
  const mode = params.get("mode") || "search";

  if (mode === "search") {
    const q = params.get("q") || "";
    if (!q.trim()) return makeJsonReply({ results: [] });
    try {
      const res = await scrape(`${BASE}/search?q=${encodeURIComponent(q.trim())}`);
      const html = await res.text();
      return makeJsonReply({ results: parseSearch(html) });
    } catch (err) {
      return errorReply(`Search error: ${err.message}`);
    }
  }

  if (mode === "chapters") {
    const slug = params.get("slug") || mangaSlug(params.get("title") || "");
    if (!slug) return makeJsonReply({ chapters: [], total: "0" });
    const offset = parseInt(params.get("offset") || "0", 10);
    const perPage = 196;
    try {
      // Fetch the first page to determine total chapter count.
      const firstUrl = `${BASE}/manga/${slug}/chapters?lang=EN&offset=0`;
      const firstRes = await scrape(
        firstUrl,
        { "X-Requested-With": "XMLHttpRequest", Accept: "text/html" }
      );
      const firstHtml = await firstRes.text();
      const { chapters: firstChapters, total } = parseChapters(firstHtml);

      // Merge all pages until we have every chapter. Deduplicate by id so
      // that a chapter appearing on more than one pagination page is kept once.
      const seen = new Set(firstChapters.map(c => c.id));
      const allChapters = [...firstChapters];
      let cursor = perPage;
      while (cursor < Number(total)) {
        try {
          const pageRes = await scrape(
            `${BASE}/manga/${slug}/chapters?lang=EN&offset=${cursor}`,
            { "X-Requested-With": "XMLHttpRequest", Accept: "text/html" }
          );
          const pageHtml = await pageRes.text();
          const { chapters: pageChapters } = parseChapters(pageHtml);
          for (const c of pageChapters) {
            if (!seen.has(c.id)) {
              seen.add(c.id);
              allChapters.push(c);
            }
          }
        } catch (pageErr) {
          console.warn(`Mangapark chapters page offset=${cursor} failed: ${pageErr.message}`);
        }
        cursor += perPage;
      }

      return makeJsonReply({ chapters: allChapters, total });
    } catch (err) {
      return errorReply(`Chapters error: ${err.message}`);
    }
  }

  if (mode === "pages") {
    const slug = params.get("slug") || mangaSlug(params.get("title") || "");
    const chapter = params.get("chapter") || "1";
    if (!slug || !chapter) return makeJsonReply({ pages: [] });
    const chapterId = `${slug}/en/chapter-${chapter}`;
    try {
      const res = await scrape(`${BASE}/read/${chapterId}`);
      const html = await res.text();
      const urls = parsePages(html);
      if (!urls.length) {
        // Mangapark sometimes returns the page shell without images on the
        // first scrape (JS-rendered or rate-limited). Retry once; if still
        // empty, return whatever we got so the client shows an empty state.
        try {
          const res2 = await scrape(`${BASE}/read/${chapterId}`);
          const html2 = await res2.text();
          const urls2 = parsePages(html2);
          if (urls2.length) return makeJsonReply({ pages: urls2 });
        } catch {}
      }
      return makeJsonReply({ pages: urls });
    } catch (err) {
      return errorReply(`Pages error: ${err.message}`);
    }
  }

  return makeJsonReply({ error: "Unknown mode" }, 400);
}

function parseBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", (c) => (body += c));
    request.on("end", () => resolve(body));
    request.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  // CORS preflight
  if (req.method === "OPTIONS") {
    res.writeHead(204, CORS_HEADERS);
    res.end();
    return;
  }

  const url = new URL(req.url, `http://${req.headers.host}`);
  const path = url.pathname;

  // Health / ping
  if (path === "/health" || path === "/") {
    res.writeHead(200, { "Content-Type": "text/plain" });
    res.end("ok");
    return;
  }

  // Image proxy: fetch an image from Mangapark's CDN and serve it to the browser
  // (the CDN is not Cloudflare-blocked like the main site)
  if (path.startsWith("/img/")) {
    const imageUrl = decodeURIComponent(path.slice(5));
    if (!imageUrl) {
      res.writeHead(400, { "Content-Type": "application/json", ...CORS_HEADERS });
      res.end(JSON.stringify({ error: "No image URL" }));
      return;
    }
    try {
      const imgRes = await fetch(imageUrl, {
        headers: { "User-Agent": UA },
        signal: AbortSignal.timeout(20000),
      });
      if (!imgRes.ok) {
        res.writeHead(imgRes.status, { "Content-Type": "text/plain" });
        res.end(`Image fetch failed: ${imgRes.status}`);
        return;
      }
      const imgBuf = await imgRes.arrayBuffer();
      const ct = imgRes.headers.get("content-type") || "image/webp";
      res.writeHead(200, {
        "Content-Type": ct,
        "Content-Length": String(imgBuf.byteLength),
        "Cache-Control": "public, max-age=3600",
        "Access-Control-Allow-Origin": "*",
      });
      res.end(Buffer.from(imgBuf));
    } catch (err) {
      res.writeHead(502, { "Content-Type": "text/plain" });
      res.end(`Image proxy error: ${err.message}`);
    }
    return;
  }



  // Main fetch endpoint
  if (path === "/fetch" && req.method === "GET") {
    try {
      const reply = await handleFetch(url.searchParams);
      res.writeHead(reply.status, reply.headers);
      res.end(reply.body);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Internal error";
      const body = JSON.stringify({ error: msg });
      res.writeHead(500, { ...CORS_HEADERS, "Content-Length": String(Buffer.byteLength(body)) });
      res.end(body);
    }
    return;
  }

  res.writeHead(404, { "Content-Type": "application/json", ...CORS_HEADERS });
  res.end(JSON.stringify({ error: "Not found" }));
});

server.listen(PORT, () => {
  console.log(`Mangapark fetcher listening on :${PORT}`);
});
