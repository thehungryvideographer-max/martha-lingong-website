/* Light Markdown renderer — escapes all text before formatting, so articles cannot inject HTML. */

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[c]);
}

function safeUrl(url) {
  // The markdown text was escaped before this runs, so the URL is already safe to embed.
  const u = String(url).trim();
  if (/^(https?:\/\/|mailto:)/i.test(u)) return u;
  if (u.startsWith("/") && !u.startsWith("//")) return u;
  return "#";
}

function inline(text) {
  const tokens = [];
  let out = escapeHtml(text);

  // Inline code first, kept as a token so formatting doesn't touch it.
  out = out.replace(/`([^`]+)`/g, (_, code) => {
    const key = `\u0000CODE${tokens.length}\u0000`;
    tokens.push(`<code>${code}</code>`);
    return key;
  });

  // Images: ![alt](url)
  out = out.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, url) =>
    `<img src="${safeUrl(url)}" alt="${alt}" loading="lazy">`);

  // Links: [text](url)
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) =>
    `<a href="${safeUrl(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`);

  // Bold, strikethrough, italic.
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/~~([^~]+)~~/g, "<del>$1</del>");
  out = out.replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>");
  out = out.replace(/(^|[^_])_([^_]+)_/g, "$1<em>$2</em>");

  out = out.replace(/\u0000CODE(\d+)\u0000/g, (_, i) => tokens[Number(i)]);
  return out;
}

function render(markdown) {
  const source = String(markdown || "").replace(/\r\n?/g, "\n");
  const lines = source.split("\n");
  const html = [];
  const codeTokens = [];

  // Pull fenced code blocks out of the flow first.
  const normalized = [];
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*```/.test(lines[i])) {
      const lang = lines[i].replace(/^\s*```\s*/, "").trim();
      const buf = [];
      i++;
      while (i < lines.length && !/^\s*```/.test(lines[i])) { buf.push(lines[i]); i++; }
      const key = `\u0000FENCE${codeTokens.length}\u0000`;
      codeTokens.push(`<pre><code class="language-${escapeHtml(lang)}">${escapeHtml(buf.join("\n"))}</code></pre>`);
      normalized.push(key);
    } else {
      normalized.push(lines[i]);
    }
  }

  let paragraph = [];
  let list = null; // { type: 'ul'|'ol', items: [] }
  let quote = [];

  const flushParagraph = () => {
    if (paragraph.length) { html.push(`<p>${inline(paragraph.join("<br>"))}</p>`); paragraph = []; }
  };
  const flushList = () => {
    if (list) {
      html.push(`<${list.type}>${list.items.map((x) => `<li>${inline(x)}</li>`).join("")}</${list.type}>`);
      list = null;
    }
  };
  const flushQuote = () => {
    if (quote.length) { html.push(`<blockquote><p>${inline(quote.join("<br>"))}</p></blockquote>`); quote = []; }
  };
  const flushAll = () => { flushParagraph(); flushList(); flushQuote(); };

  for (const line of normalized) {
    if (/^\u0000FENCE\d+\u0000$/.test(line)) {
      flushAll();
      html.push(codeTokens[Number(line.match(/\d+/)[0])]);
      continue;
    }
    const fenceText = line.trim();
    if (!fenceText) { flushAll(); continue; }

    const heading = fenceText.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      flushAll();
      const level = heading[1].length;
      html.push(`<h${level}>${inline(heading[2])}</h${level}>`);
      continue;
    }
    if (/^(---+|\*\*\*+)$/.test(fenceText)) { flushAll(); html.push("<hr>"); continue; }

    const unordered = fenceText.match(/^[-*]\s+(.+)$/);
    if (unordered) {
      flushParagraph(); flushQuote();
      if (!list || list.type !== "ul") { flushList(); list = { type: "ul", items: [] }; }
      list.items.push(unordered[1]);
      continue;
    }
    const ordered = fenceText.match(/^\d+\.\s+(.+)$/);
    if (ordered) {
      flushParagraph(); flushQuote();
      if (!list || list.type !== "ol") { flushList(); list = { type: "ol", items: [] }; }
      list.items.push(ordered[1]);
      continue;
    }
    const quoted = fenceText.match(/^>\s?(.*)$/);
    if (quoted) {
      flushParagraph(); flushList();
      quote.push(quoted[1]);
      continue;
    }
    flushList(); flushQuote();
    paragraph.push(fenceText);
  }
  flushAll();
  return html.join("\n");
}

module.exports = { render, escapeHtml };
