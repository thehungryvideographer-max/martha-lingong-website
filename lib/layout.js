/* Shared public-page shell, used by the local server and the Netlify build script.
   `prefix` is "" for root pages, "../../" for /blog/<slug>/ pages, "/" when served by server.js. */
function layout({ title, description = "", content, active = "Journal", head = "", prefix = "" }) {
  const navItems = [
    ["index.html", "Home"], ["about.html", "About"], ["research.html", "Research"],
    ["activism.html", "Activism"], ["media.html", "Media"], ["blog.html", "Journal"],
    ["contact.html", "Contact"]
  ];
  const nav = navItems.map(([href, label]) =>
    `<li><a href="${prefix}${href}"${label === active ? ' aria-current="page"' : ""}>${label}</a></li>`).join("");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
<meta name="description" content="${escape(description)}">
<link rel="icon" type="image/svg+xml" href="${prefix}assets/img/favicon.svg">
<link rel="stylesheet" href="${prefix}assets/css/style.css">
${head}
</head>
<body>
<a class="skip-link" href="#main">Skip to main content</a>
<header class="site-header"><div class="container header-inner">
<a class="brand" href="${prefix}index.html" aria-label="Martha Mburli Lingong — home"><span class="brand-mark" aria-hidden="true">ML</span><span class="brand-text"><span class="name">Martha Lingong</span><span class="role">Scholar • Peace Advocate</span></span></a>
<nav class="site-nav" aria-label="Primary navigation"><ul>${nav}</ul></nav>
</div></header>
<main id="main">${content}</main>
<footer class="site-footer"><div class="container">
<div class="footer-grid"><div><h3>Martha Mburli Lingong</h3><p>Scholar, educator and advocate for peace — using language and education as tools of transformation.</p></div>
<div><h3>Explore</h3><ul class="footer-list"><li><a href="${prefix}about.html">About</a></li><li><a href="${prefix}research.html">Research</a></li><li><a href="${prefix}activism.html">Activism</a></li><li><a href="${prefix}media.html">Media &amp; Speaking</a></li><li><a href="${prefix}blog.html">Journal</a></li></ul></div>
<div><h3>Connect</h3><ul class="footer-list"><li><a href="mailto:M.Lingong@derby.ac.uk">M.Lingong@derby.ac.uk</a></li><li><a href="https://www.derby.ac.uk/staff/martha-mburli-lingong/" target="_blank" rel="noopener">University of Derby profile</a></li><li><a href="https://orcid.org/0009000718158980" target="_blank" rel="noopener">ORCID</a></li><li><a href="https://www.linkedin.com/in/martha-lingong-1b158519a" target="_blank" rel="noopener">LinkedIn</a></li></ul></div></div>
<div class="footer-bottom"><span>&copy; ${new Date().getFullYear()} Martha Mburli Lingong. All rights reserved.</span><span>Derby, United Kingdom</span></div>
</div></footer>
<script src="${prefix}assets/js/main.js"></script>
</body>
</html>`;
}

function escape(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[c]);
}

module.exports = { layout, escape };
