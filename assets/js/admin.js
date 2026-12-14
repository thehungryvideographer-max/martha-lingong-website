/* Private writing area: article editor, list and password change */
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const form = $("editor-form");
  const title = $("title");
  const slug = $("slug");
  const tags = $("tags");
  const excerpt = $("excerpt");
  const body = $("body");
  const published = $("published");
  const status = $("editor-status");
  const preview = $("preview");
  const previewState = $("preview-state");
  const list = $("article-list");
  const count = $("article-count");

  let editingId = null;
  let articles = [];
  let previewTimer = null;

  async function api(url, options = {}) {
    const response = await fetch(url, {
      credentials: "same-origin",
      ...options,
      headers: { "Content-Type": "application/json", ...(options.headers || {}) }
    });
    if (response.status === 401) { window.location.href = "/login"; throw new Error("Unauthorized"); }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Request failed");
    return data;
  }

  function resetEditor(message) {
    editingId = null;
    form.reset();
    status.textContent = message || "";
    preview.innerHTML = '<p style="color:var(--muted);">Your article will appear here as you write.</p>';
    previewState.textContent = "Draft";
  }

  function setStatus(message, isError) {
    status.textContent = message;
    status.style.color = isError ? "var(--terracotta)" : "var(--green-700)";
  }

  function formatDate(value) {
    const d = new Date(value);
    return isNaN(d) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  }

  function renderList() {
    list.textContent = "";
    count.textContent = articles.length ? `${articles.length} article${articles.length === 1 ? "" : "s"}` : "";
    if (!articles.length) {
      const p = document.createElement("p");
      p.textContent = "No articles yet. Write your first one above.";
      list.appendChild(p);
      return;
    }
    for (const article of articles) {
      const row = document.createElement("article");
      row.className = "article-row";

      const main = document.createElement("div");
      main.className = "article-row-main";
      const h3 = document.createElement("h3");
      h3.textContent = article.title;
      const meta = document.createElement("div");
      meta.className = "row-meta";
      meta.appendChild(document.createTextNode(formatDate(article.updatedAt)));
      const chip = document.createElement("span");
      chip.className = "status-chip " + (article.published ? "status-live" : "status-draft");
      chip.textContent = article.published ? "Published" : "Draft";
      meta.appendChild(chip);
      main.appendChild(h3);
      main.appendChild(meta);

      const actions = document.createElement("div");
      actions.className = "article-actions";
      const make = (label, cls, action) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn btn-small " + cls;
        btn.textContent = label;
        btn.dataset.action = action;
        btn.dataset.id = article.id;
        actions.appendChild(btn);
      };
      make("Edit", "btn-outline", "edit");
      make(article.published ? "Unpublish" : "Publish", "btn-outline", "toggle");
      make("Delete", "btn-danger", "delete");

      row.appendChild(main);
      row.appendChild(actions);
      list.appendChild(row);
    }
  }

  async function loadArticles() {
    try {
      articles = await api("/api/articles");
      renderList();
    } catch (e) {
      list.textContent = "Could not load articles: " + e.message;
    }
  }

  function insertMarkup(kind) {
    const start = body.selectionStart;
    const end = body.selectionEnd;
    const selected = body.value.slice(start, end);
    let before = "", after = "", fallback = "";

    switch (kind) {
      case "bold": before = "**"; after = "**"; fallback = "bold text"; break;
      case "italic": before = "*"; after = "*"; fallback = "italic text"; break;
      case "link": before = "["; after = "](https://)"; fallback = "link text"; break;
      case "heading": before = "## "; fallback = "Heading"; break;
      case "subheading": before = "### "; fallback = "Subheading"; break;
      case "list": before = "- "; fallback = "list item"; break;
      case "quote": before = "> "; fallback = "Quote"; break;
      case "line": before = "\n---\n"; fallback = ""; break;
    }
    const text = selected || fallback;
    body.value = body.value.slice(0, start) + before + text + after + body.value.slice(end);
    const caret = start + before.length + text.length;
    body.focus();
    body.setSelectionRange(caret, caret);
    schedulePreview();
  }

  function schedulePreview() {
    previewState.textContent = published.checked ? "Published" : "Draft";
    clearTimeout(previewTimer);
    previewTimer = setTimeout(async () => {
      try {
        const data = await api("/api/preview", { method: "POST", body: JSON.stringify({ body: body.value }) });
        preview.innerHTML = data.html || "<p>Nothing to preview yet.</p>";
      } catch { /* preview is non-critical */ }
    }, 350);
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = {
      title: title.value.trim(), slug: slug.value.trim(), tags: tags.value.trim(),
      excerpt: excerpt.value.trim(), body: body.value.trim(), published: published.checked
    };
    if (!payload.title || !payload.body) { setStatus("A title and body are required.", true); return; }
    const button = $("save-button");
    button.disabled = true;
    try {
      const saved = editingId
        ? await api("/api/articles/" + encodeURIComponent(editingId), { method: "PUT", body: JSON.stringify(payload) })
        : await api("/api/articles", { method: "POST", body: JSON.stringify(payload) });
      setStatus(saved.published ? "Published — it is now live on the Journal." : "Saved as a draft.", false);
      resetEditor();
      await loadArticles();
    } catch (e) {
      setStatus("Could not save: " + e.message, true);
    } finally {
      button.disabled = false;
    }
  });

  $("reset-button").addEventListener("click", () => resetEditor("Ready for a new article."));
  $("refresh-button").addEventListener("click", loadArticles);
  published.addEventListener("change", schedulePreview);
  body.addEventListener("input", schedulePreview);
  title.addEventListener("input", () => {
    if (!editingId && !slug.dataset.touched) slug.value = "";
  });
  slug.addEventListener("input", () => { slug.dataset.touched = "1"; });

  document.querySelectorAll(".toolbar button").forEach((btn) => {
    btn.addEventListener("click", () => insertMarkup(btn.dataset.md));
  });

  list.addEventListener("click", async (event) => {
    const btn = event.target.closest("button[data-action]");
    if (!btn) return;
    const article = articles.find((a) => a.id === btn.dataset.id);
    if (!article) return;

    if (btn.dataset.action === "edit") {
      editingId = article.id;
      title.value = article.title;
      slug.value = article.slug;
      slug.dataset.touched = "1";
      tags.value = (article.tags || []).join(", ");
      excerpt.value = article.excerpt || "";
      body.value = article.body || "";
      published.checked = article.published;
      setStatus("Editing “" + article.title + "”. Save to update it.", false);
      window.scrollTo({ top: 0, behavior: "smooth" });
      schedulePreview();
      return;
    }

    if (btn.dataset.action === "toggle") {
      try {
        await api("/api/articles/" + encodeURIComponent(article.id), {
          method: "PUT",
          body: JSON.stringify({
            title: article.title, slug: article.slug, tags: article.tags,
            excerpt: article.excerpt, body: article.body, published: !article.published
          })
        });
        await loadArticles();
      } catch (e) { setStatus("Could not update: " + e.message, true); }
      return;
    }

    if (btn.dataset.action === "delete") {
      if (!window.confirm("Delete “" + article.title + "”? This cannot be undone.")) return;
      try {
        await api("/api/articles/" + encodeURIComponent(article.id), { method: "DELETE" });
        if (editingId === article.id) resetEditor("Article deleted.");
        await loadArticles();
      } catch (e) { setStatus("Could not delete: " + e.message, true); }
    }
  });

  $("logout-button").addEventListener("click", async () => {
    try { await api("/api/logout", { method: "POST" }); } catch {}
    window.location.href = "/login";
  });

  $("password-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const current = $("current-password").value;
    const next = $("new-password").value;
    const confirm = $("confirm-password").value;
    const statusEl = $("password-status");
    if (next !== confirm) { statusEl.textContent = "New passwords do not match."; return; }
    try {
      await api("/api/change-password", { method: "POST", body: JSON.stringify({ current, next }) });
      statusEl.textContent = "Password changed. Signing you out…";
      setTimeout(() => { window.location.href = "/login"; }, 1400);
    } catch (e) {
      statusEl.textContent = e.message;
    }
  });

  loadArticles();
})();
