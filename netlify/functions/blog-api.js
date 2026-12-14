/* Netlify Function: password login + article publishing to the site owner's GitHub repo.
   Martha only needs her blog password. The GitHub token stays on Netlify, never in the browser. */
const crypto = require("node:crypto");
const { parseFrontMatter, toMarkdown, slugify } = require("../../lib/content");
const { render } = require("../../lib/markdown");

const PASSWORD = process.env.BLOG_PASSWORD || "";
const SECRET = process.env.SESSION_SECRET || "";
const TOKEN = process.env.GITHUB_TOKEN || "";
const REPO = process.env.GITHUB_REPO || "";
const BRANCH = process.env.GITHUB_BRANCH || "main";
const COOKIE = "ml_session";
const CONTENT_PATH = "content/blog";

function json(status, data, extra = {}) {
  return {
    statusCode: status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...extra
    },
    body: JSON.stringify(data)
  };
}

function header(headers, name) {
  const key = Object.keys(headers || {}).find((k) => k.toLowerCase() === String(name).toLowerCase());
  return key ? headers[key] : "";
}

function cookies(headerValue) {
  const out = {};
  for (const part of String(headerValue || "").split(";")) {
    const i = part.indexOf("=");
    if (i > -1) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function configError() {
  const missing = [];
  if (!PASSWORD) missing.push("BLOG_PASSWORD");
  if (!SECRET) missing.push("SESSION_SECRET");
  if (!TOKEN) missing.push("GITHUB_TOKEN");
  if (!REPO) missing.push("GITHUB_REPO");
  return missing.length ? "Missing Netlify environment variables: " + missing.join(", ") : "";
}

function sign(payload) { return crypto.createHmac("sha256", SECRET).update(payload).digest("base64url"); }
function makeToken() {
  const payload = Buffer.from(JSON.stringify({ exp: Date.now() + 24 * 60 * 60 * 1000 })).toString("base64url");
  return payload + "." + sign(payload);
}
function validToken(token) {
  const [payload, signature] = String(token || "").split(".");
  if (!payload || !signature) return false;
  const expected = sign(payload);
  if (signature.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return false;
  try { return JSON.parse(Buffer.from(payload, "base64url").toString()).exp > Date.now(); }
  catch { return false; }
}
function same(a, b) {
  const x = Buffer.from(String(a || "")), y = Buffer.from(String(b || ""));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
const cookieValue = (token, maxAge) =>
  `${COOKIE}=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${maxAge}`;

function routePath(event) {
  const raw = String(event.rawUrl || "");
  const direct = raw.match(/\/\/[^/]+(\/api\/[^?]*)/);
  let path;
  if (direct) path = direct[1];
  else {
    path = String(event.path || "");
    const marker = path.indexOf("/blog-api");
    if (marker > -1) path = path.slice(marker + "/blog-api".length);
    if (!path.startsWith("/api")) path = "/api" + (path.startsWith("/") ? path : "/" + path);
  }
  try { path = decodeURIComponent(path); } catch {}
  return path.replace(/\/$/, "") || "/";
}

/* ---------- GitHub content store ---------- */
async function github(endpoint, options = {}) {
  const response = await fetch(`https://api.github.com/repos/${REPO}${endpoint}`, {
    method: options.method || "GET",
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "martha-lingong-blog",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(options.body ? { "Content-Type": "application/json" } : {})
    },
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const text = await response.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  if (!response.ok) throw new Error((data && data.message) || "GitHub request failed (" + response.status + ")");
  return data;
}

async function listFiles() {
  const files = await github(`/contents/${CONTENT_PATH}?ref=${encodeURIComponent(BRANCH)}`);
  return Array.isArray(files) ? files.filter((f) => /\.(md|markdown)$/i.test(f.name)) : [];
}

function decodeContent(file) {
  return Buffer.from(String(file.content || "").replace(/\s/g, ""), "base64").toString("utf8");
}

async function readArticles() {
  const files = await listFiles();
  return Promise.all(files.map(async (file) => {
    const full = await github(`/contents/${CONTENT_PATH}/${encodeURIComponent(file.name)}?ref=${encodeURIComponent(BRANCH)}`);
    const { meta, body } = parseFrontMatter(decodeContent(full));
    const slug = slugify(meta.slug || file.name.replace(/^\d{4}-\d{2}-\d{2}-/, "").replace(/\.(md|markdown)$/i, ""));
    return {
      id: String(meta.id || slug),
      slug,
      title: String(meta.title || slug),
      date: String(meta.date || ""),
      description: String(meta.description || ""),
      tags: Array.isArray(meta.tags) ? meta.tags : (meta.tags ? [meta.tags] : []),
      published: meta.draft !== true,
      body,
      file: { name: full.name, sha: full.sha }
    };
  }));
}

function fileName(article) {
  const date = String(article.date || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const slug = slugify(article.slug || article.title);
  return `${date}-${slug}.md`;
}

async function writeFile(name, content, message, sha) {
  const payload = {
    message,
    content: Buffer.from(content, "utf8").toString("base64"),
    branch: BRANCH
  };
  if (sha) payload.sha = sha;
  return github(`/contents/${CONTENT_PATH}/${encodeURIComponent(name)}`, { method: "PUT", body: payload });
}

async function deleteFile(name, sha, message) {
  return github(`/contents/${CONTENT_PATH}/${encodeURIComponent(name)}`, {
    method: "DELETE", body: { message, sha, branch: BRANCH }
  });
}

/* ---------- Handler ---------- */
exports.handler = async (event) => {
  try {
    const problem = configError();
    if (problem) return json(500, { error: problem });

    const path = routePath(event);
    const method = String(event.httpMethod || "GET").toUpperCase();
    let input = {};
    if (event.body) { try { input = JSON.parse(event.body); } catch { return json(400, { error: "Invalid JSON" }); } }

    if (path === "/api/login" && method === "POST") {
      if (!same(PASSWORD, input.password)) return json(401, { error: "Incorrect password." });
      return json(200, { ok: true }, { "Set-Cookie": cookieValue(makeToken(), 86400) });
    }
    if (path === "/api/logout" && method === "POST") {
      return json(200, { ok: true }, { "Set-Cookie": cookieValue("", 0) });
    }
    if (path === "/api/change-password" && method === "POST") {
      return json(400, { error: "The password is set by your site administrator in Netlify (BLOG_PASSWORD)." });
    }

    const token = cookies(header(event.headers, "cookie"))[COOKIE];
    if (!validToken(token)) return json(401, { error: "Please log in." });

    if (path === "/api/preview" && method === "POST") {
      return json(200, { html: render(input.body || "") });
    }

    const articles = await readArticles();

    if (path === "/api/articles" && method === "GET") {
      return json(200, articles.map(({ file, ...a }) => a));
    }

    if (path === "/api/articles" && method === "POST") {
      const title = String(input.title || "").trim().slice(0, 140);
      const body = String(input.body || "").trim();
      if (!title || !body) return json(400, { error: "A title and body are required." });
      const article = {
        id: crypto.randomUUID(),
        title, body,
        slug: slugify(input.slug || title),
        date: String(input.date || new Date().toISOString().slice(0, 10)).slice(0, 10),
        description: String(input.description || input.excerpt || "").slice(0, 240),
        tags: Array.isArray(input.tags) ? input.tags : String(input.tags || "").split(",").map((t) => t.trim()).filter(Boolean),
        published: Boolean(input.published)
      };
      const name = fileName(article);
      if (articles.some((a) => a.file.name === name)) return json(409, { error: "An article with that address already exists." });
      await writeFile(name, toMarkdown(article), `Add article: ${article.title}`);
      return json(201, article);
    }

    const itemMatch = path.match(/^\/api\/articles\/([^/]+)$/);
    if (itemMatch) {
      const id = decodeURIComponent(itemMatch[1]);
      const current = articles.find((a) => a.id === id || a.slug === id);
      if (!current) return json(404, { error: "Article not found." });

      if (method === "PUT") {
        const title = String(input.title || "").trim().slice(0, 140);
        const body = String(input.body || "").trim();
        if (!title || !body) return json(400, { error: "A title and body are required." });
        const updated = {
          ...current,
          title, body,
          slug: slugify(input.slug || title),
          date: String(input.date || current.date || new Date().toISOString().slice(0, 10)).slice(0, 10),
          description: String(input.description || input.excerpt || "").slice(0, 240),
          tags: Array.isArray(input.tags) ? input.tags : String(input.tags || "").split(",").map((t) => t.trim()).filter(Boolean),
          published: Boolean(input.published)
        };
        const newName = fileName(updated);
        if (newName !== current.file.name && articles.some((a) => a.file.name === newName))
          return json(409, { error: "An article with that address already exists." });
        const markdown = toMarkdown({ ...updated, id: current.id });
        if (newName !== current.file.name) {
          await writeFile(newName, markdown, `Update article: ${updated.title}`);
          await deleteFile(current.file.name, current.file.sha, `Remove old file: ${updated.title}`);
        } else {
          await writeFile(newName, markdown, `Update article: ${updated.title}`, current.file.sha);
        }
        return json(200, updated);
      }

      if (method === "DELETE") {
        await deleteFile(current.file.name, current.file.sha, `Delete article: ${current.title}`);
        return json(200, { ok: true });
      }
    }

    return json(404, { error: "Unknown endpoint" });
  } catch (error) {
    return json(500, { error: error.message || "Server error" });
  }
};
