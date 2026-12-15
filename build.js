/* Netlify build: turn the Markdown articles in content/blog into a static Journal.
   Zero dependencies. Run: node build.js  → output in public/ */
const fs = require("node:fs");
const path = require("node:path");
const { layout, escape } = require("./lib/layout");
const { render } = require("./lib/markdown");
const { parseFile, slugify, niceDate } = require("./lib/content");

const ROOT = __dirname;
const OUT = path.join(ROOT, "public");
const CONTENT = path.join(ROOT, "content", "blog");
const SITE_URL = (process.env.SITE_URL || "https://YOUR-SITE.netlify.app").replace(/\/$/, "");

const STATIC_PAGES = ["index.html", "about.html", "research.html", "activism.html", "media.html", "contact.html", "login.html", "admin.html"];

function collectPosts() {
  if (!fs.existsSync(CONTENT)) return [];
  return fs.readdirSync(CONTENT).filter((f) => /\.(md|markdown)$/i.test(f)).map((file) => {
    const { meta, body } = parseFile(path.join(CONTENT, file));
    const fromFile = file.replace(/\.(md|markdown)$/i, "").replace(/^\d{4}-\d{2}-\d{2}-/, "");
    return {
      title: String(meta.title || fromFile),
      slug: slugify(meta.slug || fromFile),
      date: String(meta.date || ""),
      description: String(meta.description || ""),
      tags: Array.isArray(meta.tags) ? meta.tags : (meta.tags ? [meta.tags] : []),
      body,
      draft: meta.draft === true || meta.published === false,
      file
    };
  }).filter((post) => !post.draft)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

function blogListPage(posts) {
  const cards = posts.length ? posts.map((p) => `
    <article class="card" style="margin-bottom:1.25rem;">
      <p style="font-size:0.78rem;text-transform:uppercase;letter-spacing:0.12em;color:var(--terracotta);font-weight:800;margin-bottom:0.5rem;">${escape(niceDate(p.date))}</p>
      <h2 style="font-size:1.7rem;margin-bottom:0.5rem;"><a href="blog/${encodeURIComponent(p.slug)}/" style="text-decoration:none;color:inherit;">${escape(p.title)}</a></h2>
      ${p.description ? `<p>${escape(p.description)}</p>` : ""}
      ${p.tags.length ? `<ul class="tags">${p.tags.map((t) => `<li class="tag">${escape(t)}</li>`).join("")}</ul>` : ""}
      <p style="margin-top:1rem;margin-bottom:0;"><a class="btn btn-outline" href="blog/${encodeURIComponent(p.slug)}/">Read article</a></p>
    </article>`).join("") : "<p>No articles have been published yet. Please check back soon.</p>";

  return layout({
    title: "The Journal — Martha Mburli Lingong",
    description: "Reflections on language, peacebuilding, mentorship and community by Martha Mburli Lingong.",
    content: `<section class="page-hero"><div class="container">
        <p class="crumbs"><a href="index.html">Home</a> / Journal</p>
        <span class="eyebrow" style="color:var(--gold-light);">Notes &amp; news</span>
        <h1>The Journal</h1>
        <p>Short reflections from the research, the classroom and the field — on words, young people and the slow work of building peace.</p>
      </div></section>
      <section class="section section-white"><div class="container narrow">${cards}</div></section>`
  });
}

function articlePage(post) {
  const tags = post.tags.length
    ? `<ul class="tags" style="margin-top:2rem;">${post.tags.map((t) => `<li class="tag">${escape(t)}</li>`).join("")}</ul>` : "";
  return layout({
    title: `${post.title} — Martha Mburli Lingong`,
    description: post.description,
    prefix: "../../",
    content: `<section class="page-hero"><div class="container">
        <p class="crumbs"><a href="../../index.html">Home</a> / <a href="../../blog.html">Journal</a> / Article</p>
        <span class="eyebrow" style="color:var(--gold-light);">${escape(niceDate(post.date))}</span>
        <h1>${escape(post.title)}</h1>
        ${post.description ? `<p>${escape(post.description)}</p>` : ""}
      </div></section>
      <section class="section section-white"><div class="container narrow">
        <article class="article-body">${render(post.body)}</article>
        ${tags}
        <p style="margin-top:2.5rem;"><a class="btn btn-outline" href="../../blog.html">← Back to the Journal</a></p>
      </div></section>`,
    head: `<style>.article-body h2{margin-top:1.8rem;color:var(--green-800)}.article-body h3{margin-top:1.4rem}.article-body blockquote{border-left:4px solid var(--gold);padding-left:1.25rem;font-style:italic;color:var(--muted)}.article-body pre{background:var(--green-900);color:var(--cream);padding:1rem;border-radius:10px;overflow:auto}.article-body img{border-radius:10px;margin:1rem 0}.article-body a{color:var(--green-700)}</style>`
  });
}

function feedXml(posts) {
  const items = posts.map((p) => `    <item><title>${escape(p.title)}</title><link>${SITE_URL}/blog/${encodeURIComponent(p.slug)}/</link><guid>${SITE_URL}/blog/${encodeURIComponent(p.slug)}/</guid><pubDate>${new Date(String(p.date).slice(0, 10) + "T00:00:00Z").toUTCString()}</pubDate><description>${escape(p.description)}</description></item>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>The Journal — Martha Mburli Lingong</title><link>${SITE_URL}/blog.html</link><description>Reflections by Martha Mburli Lingong.</description>\n${items}\n</channel></rss>`;
}

function sitemapXml(posts) {
  const publicPages = ["/", "/about.html", "/research.html", "/activism.html", "/media.html", "/blog.html", "/contact.html"];
  const entries = [
    ...publicPages.map((p) => `  <url><loc>${escape(SITE_URL + p)}</loc></url>`),
    ...posts.map((p) => `  <url><loc>${escape(`${SITE_URL}/blog/${encodeURIComponent(p.slug)}/`)}</loc><lastmod>${escape(String(p.date).slice(0, 10))}</lastmod></url>`)
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join("\n")}\n</urlset>`;
}

function robotsTxt() {
  return [
    "User-agent: *",
    "Allow: /",
    "Disallow: /admin.html",
    "Disallow: /login",
    "Disallow: /login.html",
    "Disallow: /api/",
    "Disallow: /.netlify/",
    "",
    `Sitemap: ${SITE_URL}/sitemap.xml`,
    ""
  ].join("\n");
}

function write(rel, content) {
  const target = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
for (const page of STATIC_PAGES) {
  if (fs.existsSync(path.join(ROOT, page))) fs.copyFileSync(path.join(ROOT, page), path.join(OUT, page));
}
if (fs.existsSync(path.join(ROOT, "assets")))
  fs.cpSync(path.join(ROOT, "assets"), path.join(OUT, "assets"), { recursive: true });
const posts = collectPosts();
write("blog.html", blogListPage(posts));
write("feed.xml", feedXml(posts));
write("sitemap.xml", sitemapXml(posts));
write("robots.txt", robotsTxt());
for (const post of posts) write(`blog/${post.slug}/index.html`, articlePage(post));

console.log(`Built ${posts.length} article(s) into public/ — run Netlify with publish directory "public".`);
