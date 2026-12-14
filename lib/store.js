/* Local JSON storage for the blog: config, sessions and articles. No external database. */
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const ROOT = path.join(__dirname, "..");
const DATA_DIR = path.join(ROOT, "data");
const CONFIG_PATH = path.join(DATA_DIR, "config.json");
const ARTICLES_PATH = path.join(DATA_DIR, "articles.json");
const FIRST_PASSWORD_PATH = path.join(DATA_DIR, "FIRST_PASSWORD.txt");

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), salt, 64).toString("hex");
}

function makeConfig() {
  const password = crypto.randomBytes(9).toString("base64url");
  const salt = crypto.randomBytes(16).toString("hex");
  const config = {
    salt,
    passwordHash: hashPassword(password, salt),
    sessionSecret: crypto.randomBytes(32).toString("hex"),
    siteTitle: "The Journal"
  };
  return { config, password };
}

function loadConfig() {
  ensureDataDir();
  let config;
  if (fs.existsSync(CONFIG_PATH)) {
    config = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
  } else {
    const made = makeConfig();
    config = made.config;
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2) + "\n", { mode: 0o600 });
    const message = [
      "Your blog admin password is below. Change it from the admin page (or with change-password.bat).",
      "",
      "Password: " + made.password,
      "",
      "Delete this file once you have saved the password.",
      ""
    ].join("\n");
    fs.writeFileSync(FIRST_PASSWORD_PATH, message, { mode: 0o600 });
    console.log("\n  First-time setup: blog password = " + made.password);
    console.log("  Saved in data/FIRST_PASSWORD.txt — change it after logging in.\n");
  }

  // A password set through the environment takes precedence (useful when deployed).
  if (process.env.BLOG_PASSWORD) {
    const salt = crypto.randomBytes(16).toString("hex");
    config.salt = salt;
    config.passwordHash = hashPassword(process.env.BLOG_PASSWORD, salt);
  }
  return config;
}

function checkPassword(config, candidate) {
  const expected = Buffer.from(config.passwordHash, "hex");
  const actual = Buffer.from(hashPassword(candidate, config.salt), "hex");
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

function setPassword(config, candidate) {
  config.salt = crypto.randomBytes(16).toString("hex");
  config.passwordHash = hashPassword(candidate, config.salt);
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2) + "\n", { mode: 0o600 });
}

const seedArticles = [
  {
    id: "seed-language-peacebuilding",
    slug: "why-language-matters-in-peacebuilding",
    title: "Why Language Matters in Peacebuilding",
    excerpt: "We often treat language as a neutral vessel for ideas. It isn't — every choice carries a judgement about who belongs.",
    tags: ["Research", "Peacebuilding"],
    published: true,
    createdAt: "2026-01-15T09:00:00.000Z",
    updatedAt: "2026-01-15T09:00:00.000Z",
    body: "We often treat language as a neutral vessel for ideas. It isn't. Every choice — which name to use for a group, which headline to lead with, which voice to quote — carries a judgement about who belongs and whose account counts.\n\nIn multilingual societies, that power is amplified. A phrase that reassures in one language can wound in another. My research begins here: with the everyday rhetorical decisions that shape how people understand conflict, and whether those decisions make reconciliation more or less possible.\n\nIf words can widen a divide, they can also build a bridge across it. That is the wager behind my work."
  },
  {
    id: "seed-nkambe-tour",
    slug: "returning-to-nkambe-lessons-from-a-school-tour",
    title: "Returning to Nkambe: Lessons from a School Tour",
    excerpt: "In June I returned to Nkambe — this time as a mentor, speaking about scholarships, careers and leadership.",
    tags: ["Outreach", "Mentorship"],
    published: true,
    createdAt: "2026-06-28T09:00:00.000Z",
    updatedAt: "2026-06-28T09:00:00.000Z",
    body: "In June I returned to Nkambe — the place where I went to school, where GBHS Nkambe first taught me to love language — this time as a mentor. Across institutions including GBHS Nkambe and St. Rita's College, we spoke about scholarships, career planning and leadership.\n\nSome of the students I met were survivors of the 2024 bomb blast. Their questions were practical and brave: how do you get into university, what does a career in computer engineering look like, how do you keep going? I answered as honestly as I could, and reminded them that returning to my own alma mater still moves me. It is easy to talk about opportunity from a distance. It means something different sitting in the same classrooms."
  },
  {
    id: "seed-women-occupy",
    slug: "women-should-occupy-any-space-that-is-occupiable",
    title: "Women Should Occupy Any Space That Is Occupiable",
    excerpt: "In politics, business, religion, the classroom and the home — the woman fits. What needs to change is the mindset.",
    tags: ["Women's rights"],
    published: true,
    createdAt: "2022-03-14T09:00:00.000Z",
    updatedAt: "2026-01-20T09:00:00.000Z",
    body: "In politics, the woman fits. In business, the woman fits. In religion, the woman fits. In the classroom, the woman fits. On the farm, in the kitchen, at home, in any office — the woman fits.\n\nWhat needs to change is not women's capability but society's mindset about women: the stigmatization, the intimidation, the frustration so many endure. Women are great contributors and amazing catalysts to peacebuilding. They should be fully involved, represented, and given equal opportunity in all domains of society — their voices heard and considered, their actions given a chance and applauded.\n\n> Read the original interview with [#defyhatenow](https://oldsite.defyhatenow.org/martha-lingong/)"
  },
  {
    id: "seed-cameroonian-press",
    slug: "what-the-cameroonian-press-teaches-us-about-conflict",
    title: "What the Cameroonian Press Teaches Us About Conflict",
    excerpt: "Conflict is rarely reported in abstractions — it is reported through word choice, framing and language.",
    tags: ["Research", "Media"],
    published: true,
    createdAt: "2026-02-10T09:00:00.000Z",
    updatedAt: "2026-02-10T09:00:00.000Z",
    body: "Reading the Cameroonian press closely is an education in the mechanics of division. Conflict is rarely reported in abstractions; it is reported through word choice, framing, the selection of sources, and the languages in which a story is told.\n\nMy doctoral work looks for the rhetorical techniques that move reporting in one direction or the other. The goal is not to tell journalists what to write, but to make the consequences of their choices visible — and to identify the practices that already contribute to mediation and peace."
  },
  {
    id: "seed-open-dreams",
    slug: "mentoring-the-next-generation-reflections-from-open-dreams",
    title: "Mentoring the Next Generation: Reflections from Open Dreams",
    excerpt: "What does a young person actually need in order to seize an opportunity? Usually more than information.",
    tags: ["Mentorship"],
    published: true,
    createdAt: "2026-03-05T09:00:00.000Z",
    updatedAt: "2026-03-05T09:00:00.000Z",
    body: "As a Senior Program Facilitator with Open Dreams, I spend a lot of time on a question that sounds simple: what does a young person actually need in order to seize an opportunity?\n\nUsually the answer is not only information about scholarships. It is someone who believes the application is worth writing, who helps turn a vague ambition into a plan, and who stays long enough to see the plan through. Mentorship is patient work — and it is among the most practical forms of peacebuilding I know."
  }
];

function loadArticles() {
  ensureDataDir();
  if (!fs.existsSync(ARTICLES_PATH)) {
    fs.writeFileSync(ARTICLES_PATH, JSON.stringify(seedArticles, null, 2) + "\n");
  }
  return JSON.parse(fs.readFileSync(ARTICLES_PATH, "utf8"));
}

function saveArticles(articles) {
  const temp = ARTICLES_PATH + ".tmp";
  fs.writeFileSync(temp, JSON.stringify(articles, null, 2) + "\n");
  fs.renameSync(temp, ARTICLES_PATH);
}

function slugify(title) {
  return String(title || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "article";
}

function uniqueSlug(articles, base, exceptId) {
  let slug = base;
  let n = 2;
  while (articles.some((a) => a.slug === slug && a.id !== exceptId)) slug = `${base}-${n++}`;
  return slug;
}

const sessions = new Map(); // token -> expiry timestamp
const SESSION_MS = 24 * 60 * 60 * 1000;

function createSession() {
  const token = crypto.randomBytes(32).toString("hex");
  sessions.set(token, Date.now() + SESSION_MS);
  return token;
}
function validSession(token) {
  if (!token) return false;
  const expiry = sessions.get(token);
  if (!expiry) return false;
  if (expiry < Date.now()) { sessions.delete(token); return false; }
  return true;
}
function clearSessions() { sessions.clear(); }

module.exports = {
  ROOT, CONFIG_PATH, FIRST_PASSWORD_PATH,
  loadConfig, checkPassword, setPassword,
  loadArticles, saveArticles, slugify, uniqueSlug,
  createSession, validSession, clearSessions
};
