/* Martha Mburli Lingong — site server with a private blog publishing area.
   Zero dependencies: uses only Node.js built-in modules. */
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { exec } = require("node:child_process");
const store = require("./lib/store");
const md = require("./lib/markdown");

const ROOT = store.ROOT;
const config = store.loadConfig();
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "0.0.0.0";
const SITE_URL = (process.env.SITE_URL || `http://localhost:${PORT}`).replace(/\/$/, "");
const COOKIE = "ml_session";
const MAX_BODY = 1024 * 1024; // 1 MB

const MIME = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png",
  ".gif": "image/gif", ".webp": "image/webp", ".ico": "image/x-icon",
  ".woff": "font/woff", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8"
};

function send(res, status, body, contentType, extra = {}) {
  res.writeHead(status, {
    "Content-Type": contentType || "text/plain; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Content-Security-Policy": "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
    ...extra
  });
  res.end(body);
}
const sendJson = (res, status, obj, extra) =>
  send(res, status, JSON.stringify(obj), "application/json; charset=utf-8", extra);
const redirect = (res, location) => {
  res.writeHead(302, { Location: location, "Cache-Control": "no-store" });
  res.end();
};

function parseCookies(header) {
  const out = {};
  for (const part of String(header || "").split(";")) {
    const i = part.indexOf("=");
    if (i > -1) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function isAuthed(req) { return store.validSession(parseCookies(req.headers.cookie)[COOKIE]); }
function clientIp(req) { return req.socket.remoteAddress || "unknown"; }

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) { reject(new Error("Body too large")); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}
async function jsonBody(req) {
  const raw = await readBody(req);
  try { return JSON.parse(raw || "{}"); } catch { throw new Error("Invalid JSON"); }
}

const failedLogins = new Map();
function loginBlocked(ip) {
  const rec = failedLogins.get(ip);
  if (!rec) return false;
  if (rec.until < Date.now()) { failedLogins.delete(ip); return false; }
  return rec.count >= 6;
}
function noteFailedLogin(ip) {
  const rec = failedLogins.get(ip) || { count: 0, until: Date.now() + 10 * 60 * 1000 };
  rec.count++;
  failedLogins.set(ip, rec);
}

function niceDate(value) {
  const d = new Date(value);
  if (isNaN(d)) return "";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/* ---------------- Page layouts ---------------- */
function layout({ title, description, content, active = "Journal", head = "" }) {
  const navItems = [
    ["index.html", "Home"], ["about.html", "About"], ["research.html", "Research"],
    ["activism.html", "Activism"], ["media.html", "Media"], ["blog.html", "Journal"],
    ["contact.html", "Contact"]
  ];
  const nav = navItems.map(([href, label]) =>
    `<li><a href="/${href}"${label === active ? ' aria-current="page"' : ""}>${label}</a></li>`).join("");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${md.escapeHtml(title)}</title>
<meta name="description" content="${md.escapeHtml(description || "")}">
<link rel="icon" type="image/svg+xml" href="/assets/img/favicon.svg">
<link rel="stylesheet" href="/assets/css/style.css">
${head}
</head>
<body>
<a class="skip-link" href="#main">Skip to main content</a>
<header class="site-header"><div class="container header-inner">
<a class="brand" href="/index.html" aria-label="Martha Mburli Lingong — home"><span class="brand-mark" aria-hidden="true">ML</span><span class="brand-text"><span class="name">Martha Lingong</span><span class="role">Scholar • Peace Advocate</span></span></a>
<nav class="site-nav" aria-label="Primary navigation"><ul>${nav}</ul></nav>
</div></header>
<main id="main">${content}</main>
<footer class="site-footer"><div class="container">
<div class="footer-grid"><div><h3>Martha Mburli Lingong</h3><p>Scholar, educator and advocate for peace — using language and education as tools of transformation.</p></div>
<div><h3>Explore</h3><ul class="footer-list"><li><a href="/about.html">About</a></li><li><a href="/research.html">Research</a></li><li><a href="/activism.html">Activism</a></li><li><a href="/media.html">Media &amp; Speaking</a></li><li><a href="/blog.html">Journal</a></li></ul></div>
<div><h3>Connect</h3><ul class="footer-list"><li><a href="mailto:lingongmartha@gmail.com">lingongmartha@gmail.com</a></li><li><a href="https://www.derby.ac.uk/staff/martha-mburli-lingong/" target="_blank" rel="noopener">University of Derby profile</a></li><li><a href="https://orcid.org/0009000718158980" target="_blank" rel="noopener">ORCID</a></li><li><a href="https://www.linkedin.com/in/martha-lingong-1b158519a" target="_blank" rel="noopener">LinkedIn</a></li></ul></div></div>
<div class="footer-bottom"><span>&copy; ${new Date().getFullYear()} Martha Mburli Lingong. All rights reserved.</span><span>Derby, United Kingdom</span></div>
</div></footer>
<script src="/assets/js/main.js"></script>
</body>
</html>`;
}

function blogListPage() {
  const articles = store.loadArticles().filter((a) => a.published)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const cards = articles.length ? articles.map((a) => `
    <article class="card" style="margin-bottom:1.25rem;">
      <p class="meta" style="font-size:0.78rem;text-transform:uppercase;letter-spacing:0.12em;color:var(--terracotta);font-weight:800;margin-bottom:0.5rem;">${md.escapeHtml(niceDate(a.createdAt))}</p>
      <h2 style="font-size:1.7rem;margin-bottom:0.5rem;"><a href="/blog/${encodeURIComponent(a.slug)}" style="text-decoration:none;color:inherit;">${md.escapeHtml(a.title)}</a></h2>
      ${a.excerpt ? `<p>${md.escapeHtml(a.excerpt)}</p>` : ""}
      ${(a.tags || []).length ? `<ul class="tags">${a.tags.map((t) => `<li class="tag">${md.escapeHtml(t)}</li>`).join("")}</ul>` : ""}
      <p style="margin-top:1rem;margin-bottom:0;"><a class="btn btn-outline" href="/blog/${encodeURIComponent(a.slug)}">Read article</a></p>
    </article>`).join("") : "<p>No articles have been published yet. Please check back soon.</p>";

  return layout({
    title: "The Journal — Martha Mburli Lingong",
    description: "Reflections on language, peacebuilding, mentorship and community by Martha Mburli Lingong.",
    content: `<section class="page-hero"><div class="container">
        <p class="crumbs"><a href="/index.html">Home</a> / Journal</p>
        <span class="eyebrow" style="color:var(--gold-light);">Notes &amp; news</span>
        <h1>The Journal</h1>
        <p>Short reflections from the research, the classroom and the field — on words, young people and the slow work of building peace.</p>
      </div></section>
      <section class="section section-white"><div class="container narrow">${cards}</div></section>`
  });
}

function articlePage(article) {
  const tags = (article.tags || []).length
    ? `<ul class="tags" style="margin-top:2rem;">${article.tags.map((t) => `<li class="tag">${md.escapeHtml(t)}</li>`).join("")}</ul>` : "";
  return layout({
    title: `${article.title} — Martha Mburli Lingong`,
    description: article.excerpt || "",
    content: `<section class="page-hero"><div class="container">
        <p class="crumbs"><a href="/index.html">Home</a> / <a href="/blog.html">Journal</a> / Article</p>
        <span class="eyebrow" style="color:var(--gold-light);">${md.escapeHtml(niceDate(article.createdAt))}</span>
        <h1>${md.escapeHtml(article.title)}</h1>
        ${article.excerpt ? `<p>${md.escapeHtml(article.excerpt)}</p>` : ""}
      </div></section>
      <section class="section section-white"><div class="container narrow">
        <article class="article-body">${md.render(article.body)}</article>
        ${tags}
        <p style="margin-top:2.5rem;"><a class="btn btn-outline" href="/blog.html">← Back to the Journal</a></p>
      </div></section>`,
    head: `<style>.article-body h2{margin-top:1.8rem;color:var(--green-800)}.article-body h3{margin-top:1.4rem}.article-body blockquote{border-left:4px solid var(--gold);padding-left:1.25rem;font-style:italic;color:var(--muted)}.article-body pre{background:var(--green-900);color:var(--cream);padding:1rem;border-radius:10px;overflow:auto}.article-body img{border-radius:10px;margin:1rem 0}.article-body a{color:var(--green-700)}</style>`
  });
}

function feedXml() {
  const items = store.loadArticles().filter((a) => a.published)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .map((a) => `    <item><title>${md.escapeHtml(a.title)}</title><link>${SITE_URL}/blog/${encodeURIComponent(a.slug)}</link><guid>${SITE_URL}/blog/${encodeURIComponent(a.slug)}</guid><pubDate>${new Date(a.createdAt).toUTCString()}</pubDate><description>${md.escapeHtml(a.excerpt || "")}</description></item>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>The Journal — Martha Mburli Lingong</title><link>${SITE_URL}/blog.html</link><description>Reflections by Martha Mburli Lingong.</description>
${items}
</channel></rss>`;
}

/* ---------------- Static files ---------------- */
function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === "/" || rel === "") rel = "/index.html";
  const resolved = path.resolve(ROOT, "." + rel);
  if (resolved !== ROOT && !resolved.startsWith(ROOT + path.sep)) return send(res, 403, "Forbidden");

  const base = path.basename(resolved).toLowerCase();
  const ext = path.extname(resolved).toLowerCase();
  if (base.startsWith(".") || !MIME[ext]) return send(res, 404, "Not found");
  const relative = path.relative(ROOT, resolved).replace(/\\/g, "/");
  if (/^(data|lib)\//.test(relative) || ["server.js", "set-password.js", "start.bat", "change-password.bat", "readme.md"].includes(base)) {
    return send(res, 404, "Not found");
  }
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) return send(res, 404, "Not found");
  send(res, 200, fs.readFileSync(resolved), MIME[ext], {
    "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=3600"
  });
}

/* ---------------- API ---------------- */
async function handleApi(req, res, pathname) {
  const method = req.method;

  if (pathname === "/api/login" && method === "POST") {
    const ip = clientIp(req);
    if (loginBlocked(ip)) return sendJson(res, 429, { error: "Too many attempts. Try again in 10 minutes." });
    let body;
    try { body = await jsonBody(req); } catch { return sendJson(res, 400, { error: "Invalid request" }); }
    if (!store.checkPassword(config, body.password || "")) {
      noteFailedLogin(ip);
      return sendJson(res, 401, { error: "Incorrect password." });
    }
    failedLogins.delete(ip);
    const token = store.createSession();
    const secure = process.env.NODE_ENV === "production" || req.headers["x-forwarded-proto"] === "https";
    return sendJson(res, 200, { ok: true }, {
      "Set-Cookie": `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400${secure ? "; Secure" : ""}`
    });
  }

  if (pathname === "/api/logout" && method === "POST") {
    const token = parseCookies(req.headers.cookie)[COOKIE];
    if (token) store.clearSessions();
    return sendJson(res, 200, { ok: true }, { "Set-Cookie": `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0` });
  }

  if (!isAuthed(req)) return sendJson(res, 401, { error: "Please log in." });

  if (pathname === "/api/articles" && method === "GET") {
    return sendJson(res, 200, store.loadArticles().sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)));
  }

  if (pathname === "/api/articles" && method === "POST") {
    let body;
    try { body = await jsonBody(req); } catch { return sendJson(res, 400, { error: "Invalid request" }); }
    const title = String(body.title || "").trim().slice(0, 140);
    const articleBody = String(body.body || "").trim();
    if (!title || !articleBody) return sendJson(res, 400, { error: "A title and body are required." });
    const articles = store.loadArticles();
    const base = store.slugify(body.slug || title);
    const now = new Date().toISOString();
    const article = {
      id: crypto.randomUUID(), slug: store.uniqueSlug(articles, base), title,
      excerpt: String(body.excerpt || "").trim().slice(0, 240) || articleBody.replace(/\s+/g, " ").slice(0, 180),
      tags: Array.isArray(body.tags) ? body.tags : String(body.tags || "").split(",").map((t) => t.trim()).filter(Boolean),
      published: Boolean(body.published), body: articleBody, createdAt: now, updatedAt: now
    };
    articles.push(article); store.saveArticles(articles);
    return sendJson(res, 201, article);
  }

  const match = pathname.match(/^\/api\/articles\/([^/]+)$/);
  if (match) {
    const id = decodeURIComponent(match[1]);
    const articles = store.loadArticles();
    const index = articles.findIndex((a) => a.id === id);
    if (index === -1) return sendJson(res, 404, { error: "Article not found." });

    if (method === "PUT") {
      let body;
      try { body = await jsonBody(req); } catch { return sendJson(res, 400, { error: "Invalid request" }); }
      const title = String(body.title || "").trim().slice(0, 140);
      const articleBody = String(body.body || "").trim();
      if (!title || !articleBody) return sendJson(res, 400, { error: "A title and body are required." });
      const current = articles[index];
      articles[index] = {
        ...current, title, body: articleBody,
        slug: store.uniqueSlug(articles, store.slugify(body.slug || title), id),
        excerpt: String(body.excerpt || "").trim().slice(0, 240) || articleBody.replace(/\s+/g, " ").slice(0, 180),
        tags: Array.isArray(body.tags) ? body.tags : String(body.tags || "").split(",").map((t) => t.trim()).filter(Boolean),
        published: Boolean(body.published), updatedAt: new Date().toISOString()
      };
      store.saveArticles(articles);
      return sendJson(res, 200, articles[index]);
    }
    if (method === "DELETE") {
      articles.splice(index, 1); store.saveArticles(articles);
      return sendJson(res, 200, { ok: true });
    }
  }

  if (pathname === "/api/preview" && method === "POST") {
    let body;
    try { body = await jsonBody(req); } catch { return sendJson(res, 400, { error: "Invalid request" }); }
    return sendJson(res, 200, { html: md.render(body.body || "") });
  }

  if (pathname === "/api/change-password" && method === "POST") {
    let body;
    try { body = await jsonBody(req); } catch { return sendJson(res, 400, { error: "Invalid request" }); }
    if (!store.checkPassword(config, body.current || "")) return sendJson(res, 401, { error: "Current password is incorrect." });
    const next = String(body.next || "");
    if (next.length < 8) return sendJson(res, 400, { error: "Use at least 8 characters." });
    if (process.env.BLOG_PASSWORD) return sendJson(res, 400, { error: "Password is set by the BLOG_PASSWORD environment variable. Change it there." });
    store.setPassword(config, next);
    try { fs.unlinkSync(store.FIRST_PASSWORD_PATH); } catch {}
    store.clearSessions();
    return sendJson(res, 200, { ok: true }, { "Set-Cookie": `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0` });
  }

  return sendJson(res, 404, { error: "Unknown endpoint" });
}

/* ---------------- Router ---------------- */
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    const pathname = url.pathname.replace(/\/$/, "") || "/";

    if (pathname.startsWith("/api/")) return await handleApi(req, res, pathname);

    if (pathname === "/blog" || pathname === "/blog.html") {
      return send(res, 200, blogListPage(), "text/html; charset=utf-8", { "Cache-Control": "no-cache" });
    }
    const articleMatch = pathname.match(/^\/blog\/([^/]+)$/);
    if (articleMatch) {
      const slug = decodeURIComponent(articleMatch[1]);
      const article = store.loadArticles().find((a) => a.slug === slug && a.published);
      if (!article) return send(res, 404, layout({ title: "Article not found", content: `<section class="section"><div class="container narrow"><h1>Article not found</h1><p><a href="/blog.html">Back to the Journal</a></p></div></section>` }), "text/html; charset=utf-8");
      return send(res, 200, articlePage(article), "text/html; charset=utf-8", { "Cache-Control": "no-cache" });
    }
    if (pathname === "/feed.xml") return send(res, 200, feedXml(), "application/rss+xml; charset=utf-8");

    if (pathname === "/admin") {
      if (!isAuthed(req)) return redirect(res, "/login");
      return serveStatic(req, res, "/admin.html");
    }
    if (pathname === "/login" || pathname === "/admin.html") {
      if (pathname === "/admin.html" && !isAuthed(req)) return redirect(res, "/login");
      return serveStatic(req, res, pathname === "/login" ? "/login.html" : "/admin.html");
    }

    return serveStatic(req, res, pathname);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) send(res, 500, "Server error");
  }
});

server.listen(PORT, HOST, () => {
  console.log(`\n  Martha Lingong website: http://localhost:${PORT}`);
  console.log("  Private blog admin:     http://localhost:" + PORT + "/login");
  console.log("  Press Ctrl+C to stop.\n");
  if (process.env.OPEN_BROWSER === "1") {
    exec(`start "" http://localhost:${PORT}`);
  }
});
