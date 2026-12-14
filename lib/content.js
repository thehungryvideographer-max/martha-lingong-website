/* Shared front-matter helpers: used by the Netlify build and the Netlify blog function. */
const fs = require("node:fs");

function cleanValue(value) {
  let v = String(value).trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
  if (v === "true") return true;
  if (v === "false") return false;
  return v;
}

function parseFrontMatter(raw) {
  const text = String(raw).replace(/\r\n?/g, "\n");
  const meta = {};
  let body = text;
  if (text.startsWith("---\n")) {
    const end = text.indexOf("\n---\n", 4);
    if (end > -1) {
      const front = text.slice(4, end);
      body = text.slice(end + 5).replace(/^\n+/, "");
      let key = null;
      for (const line of front.split("\n")) {
        const item = line.match(/^\s*-\s+(.*)$/);
        if (item && key) { (meta[key] = meta[key] || []).push(cleanValue(item[1])); continue; }
        const pair = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
        if (!pair) continue;
        key = pair[1];
        const value = pair[2].trim();
        if (!value) meta[key] = [];
        else if (value.startsWith("[") && value.endsWith("]"))
          meta[key] = value.slice(1, -1).split(",").map(cleanValue).filter(Boolean);
        else meta[key] = cleanValue(value);
      }
    }
  }
  return { meta, body };
}

function parseFile(file) { return parseFrontMatter(fs.readFileSync(file, "utf8")); }

function toMarkdown(article) {
  const q = (value) => JSON.stringify(String(value ?? ""));
  const date = String(article.date || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const tags = Array.isArray(article.tags) ? article.tags : [];
  return [
    "---",
    ...(article.id ? [`id: ${q(article.id)}`] : []),
    `title: ${q(article.title)}`,
    `slug: ${q(article.slug)}`,
    `date: ${date}`,
    `description: ${q(article.description || "")}`,
    "tags:",
    ...tags.map((tag) => `  - ${q(tag)}`),
    `draft: ${article.published === false}`,
    "---",
    "",
    String(article.body || "").trim(),
    ""
  ].join("\n");
}

function slugify(text) {
  return String(text || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "article";
}

function niceDate(value) {
  const d = new Date(String(value || "").slice(0, 10) + "T00:00:00Z");
  return isNaN(d) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

module.exports = { cleanValue, parseFrontMatter, parseFile, toMarkdown, slugify, niceDate };
