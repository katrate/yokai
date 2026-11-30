import http from "node:http";

const PORT = process.env.PORT || 3000;
const BASE = "https://mangapark.cc";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "GET",
  "Content-Type": "application/json",
};

function mangaparkFetch(url, extraHeaders) {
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
  const re =
    /<a href="\/read\/([^"]+)\/en\/chapter-([0-9]+)" title="Chapter ([0-9]+): ([^"]*)">/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    const slug = m[1];
    const num = m[2];
    chapters.push({
      id: `${slug}/en/chapter-${num}`,
      chapterNumber: num,
      title: `Chapter ${num}: ${m[4].trim()}`,
      source: "mangapark",
    });
  }
  const total = (html.match(/data-total="([^"]+)"/)||[])[1] || "0";
  return { chapters, total };
}

function parsePages(html) {
  const urls = [];
  const re = /<img[^>]*src="(https?:\/\/[^"]+\.webp)"/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    const u = m[1];
    if (!u.includes("logo") && !u.includes("brand") && !u.includes("avatar") && !u.includes("icon")) {
      urls.push(u);
    }
  }
  return urls;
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
      const html = await mangaparkFetch(`${BASE}/search?q=${encodeURIComponent(q.trim())}`).then((r) => r.text());
      return makeJsonReply({ results: parseSearch(html) });
    } catch (err) {
      return errorReply(`Search error: ${err.message}`);
    }
  }

  if (mode === "chapters") {
    const slug = params.get("slug") || mangaSlug(params.get("title") || "");
    if (!slug) return makeJsonReply({ chapters: [], total: "0" });
    try {
      const html = await mangaparkFetch(
        `${BASE}/manga/${slug}/chapters?lang=EN&offset=0`,
        { "X-Requested-With": "XMLHttpRequest" }
      ).then((r) => r.text());
      const { chapters, total } = parseChapters(html);
      return makeJsonReply({ chapters, total });
    } catch (err) {
      return errorReply(`Chapters error: ${err.message}`);
    }
  }

  if (mode === "pages") {
    const slug = params.get("slug") || mangaSlug(params.get("title") || "");
    const chapter = params.get("chapter") || "1";
    if (!slug || !chapter) return makeJsonReply({ pages: [] });
    try {
      const html = await mangaparkFetch(`${BASE}/read/${slug}/en/chapter-${chapter}`).then((r) => r.text());
      return makeJsonReply({ pages: parsePages(html) });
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

  // Debug: return raw Mangapark HTML for a given mode+params (for troubleshooting)
  if (path === "/debug" && req.method === "GET") {
    const mode = url.searchParams.get("mode") || "search";
    const q = url.searchParams.get("q") || "one+piece";
    let targetUrl;
    if (mode === "search") targetUrl = `${BASE}/search?q=${encodeURIComponent(q)}`;
    else if (mode === "chapters") targetUrl = `${BASE}/manga/${encodeURIComponent(q)}/chapters?lang=EN&offset=0`;
    else if (mode === "pages") targetUrl = `${BASE}/read/${encodeURIComponent(q)}/en/chapter-${url.searchParams.get("chapter")||"1"}`;
    else targetUrl = `${BASE}/search?q=${encodeURIComponent(q)}`;
    try {
      const res2 = await mangaparkFetch(targetUrl, mode === "chapters" ? { "X-Requested-With": "XMLHttpRequest" } : {});
      const html = await res2.text();
      const isChallenge = html.includes("Just a moment") || html.includes("Attention Required");
      const snippet = html.slice(0, 500).replace(/</g, "\u003c");
      res.writeHead(200, { "Content-Type": "application/json", ...CORS_HEADERS });
      res.end(JSON.stringify({ ok: !isChallenge, isChallenge, status: res2.status, len: html.length, snippet }));
    } catch (err) {
      res.writeHead(500, { "Content-Type": "application/json", ...CORS_HEADERS });
      res.end(JSON.stringify({ error: err.message }));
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
