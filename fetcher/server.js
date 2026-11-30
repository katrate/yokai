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
  const re = /<a href="\/manga\/([^"]+)"[^>]*>(?:[^<]*)<img[^>]*src="([^"]+)"[^>]*alt="([^"]*)"/g;
  const seen = new Set();
  let m;
  while ((m = re.exec(html)) !== null) {
    const slug = m[1];
    const cover = m[2];
    const title = m[3].replace(/\s+cover$/i, "").trim();
    if (slug && title && !seen.has(slug)) {
      seen.add(slug);
      results.push({
        id: slug,
        slug,
        title,
        cover: cover.startsWith("http") ? cover : `https:${cover}`,
        source: "mangapark",
      });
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

function jsonResponse(data, status = 200) {
  const body = JSON.stringify(data);
  return new Response(body, {
    status,
    headers: { ...CORS_HEADERS, "Content-Length": String(Buffer.byteLength(body)) },
  });
}

function errorResponse(msg, status = 502) {
  return jsonResponse({ error: msg }, status);
}

async function handleFetch(params) {
  const mode = params.get("mode") || "search";

  if (mode === "search") {
    const q = params.get("q") || "";
    if (!q.trim()) return jsonResponse({ results: [] });
    try {
      const html = await mangaparkFetch(`${BASE}/search?q=${encodeURIComponent(q.trim())}`).then((r) => r.text());
      return jsonResponse({ results: parseSearch(html) });
    } catch (err) {
      return errorResponse(`Search error: ${err.message}`);
    }
  }

  if (mode === "chapters") {
    const slug = params.get("slug") || mangaSlug(params.get("title") || "");
    if (!slug) return jsonResponse({ chapters: [], total: "0" });
    try {
      const html = await mangaparkFetch(
        `${BASE}/manga/${slug}/chapters?lang=EN&offset=0`,
        { "X-Requested-With": "XMLHttpRequest" }
      ).then((r) => r.text());
      const { chapters, total } = parseChapters(html);
      return jsonResponse({ chapters, total });
    } catch (err) {
      return errorResponse(`Chapters error: ${err.message}`);
    }
  }

  if (mode === "pages") {
    const slug = params.get("slug") || mangaSlug(params.get("title") || "");
    const chapter = params.get("chapter") || "1";
    if (!slug || !chapter) return jsonResponse({ pages: [] });
    try {
      const html = await mangaparkFetch(`${BASE}/read/${slug}/en/chapter-${chapter}`).then((r) => r.text());
      return jsonResponse({ pages: parsePages(html) });
    } catch (err) {
      return errorResponse(`Pages error: ${err.message}`);
    }
  }

  return jsonResponse({ error: "Unknown mode" }, 400);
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

  // Main fetch endpoint
  if (path === "/fetch" && req.method === "GET") {
    try {
      const data = await handleFetch(url.searchParams);
      const body = JSON.stringify(data);
      res.writeHead(data.error ? 502 : 200, {
        ...CORS_HEADERS,
        "Content-Length": String(Buffer.byteLength(body)),
      });
      res.end(body);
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
