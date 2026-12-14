# Martha Mburli Lingong — website + private journal

A responsive portfolio site with a password-protected writing area. The public site is static and deploys to **Netlify** from a **GitHub** repository. Articles are Markdown files in that repo; a Netlify Function handles login and writes articles to GitHub using a token that stays on Netlify.

**Roles:** you manage GitHub and Netlify with your account. Martha only opens the site, logs in with a password, writes and publishes. She does not need a GitHub account.

## How it works

1. Netlify builds `public/` from `node build.js` — the build script turns `content/blog/*.md` into `blog.html` and one page per article.
2. Martha visits `/login` and enters the password stored in Netlify's `BLOG_PASSWORD` environment variable.
3. `/admin` lets her write a title and body (light Markdown), add tags, and tick **Publish**.
4. A Netlify Function (`netlify/functions/blog-api.js`) commits the article as a Markdown file to `content/blog/` in your GitHub repo.
5. GitHub push triggers a Netlify rebuild; the new article appears on the public Journal automatically.

## Deploy to Netlify (step-by-step)

Full detail is in `DEPLOYMENT.md`. Short version:

1. Create a GitHub repo named e.g. `martha-lingong-website` and upload all these files (except `public/` and `data/` — see `.gitignore`).
2. In GitHub: **Settings → Developer settings → Personal access tokens → Tokens (classic) → Generate new token**, tick **`repo`** (or a fine-grained token with Contents: read/write for that repo), and copy the token.
3. In Netlify: **Add new site → Import an existing project → GitHub** → select the repo.
4. Build settings: command `node build.js`, publish directory `public`, functions directory `netlify/functions`.
5. Add environment variables in **Site configuration → Environment variables**:

| Variable | Value |
|---|---|
| `BLOG_PASSWORD` | Martha's login password (strong, unique) |
| `SESSION_SECRET` | A long random string, e.g. output of `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `GITHUB_TOKEN` | The personal access token from step 2 |
| `GITHUB_REPO` | `your-username/martha-lingong-website` |
| `GITHUB_BRANCH` | `main` (or your default branch) |
| `SITE_URL` | `https://your-site.netlify.app` (used in the RSS feed) |

6. Deploy. Give Martha `https://your-site.netlify.app/login` and the password.

To change her password later, edit `BLOG_PASSWORD` in Netlify and trigger a redeploy.

## Writing articles

- `/admin` → title, body, optional tags/summary, **Publish** checkbox, **Save article**.
- Live preview shows the rendered article before saving.
- **Your articles** below the editor: Edit, Publish/Unpublish, Delete.
- Unchecked publish = draft (`draft: true` in the Markdown); the build skips drafts.
- Formatting: `# Heading`, `## Subheading`, `**bold**`, `*italic*`, `[text](url)`, `![alt](url)`, `- list`, `> quote`, ``` `code` ```, `---`.
- All article text is escaped before rendering.

## Running locally (optional)

Double-click `start.bat` → `http://localhost:3000`. This runs the original local Node server with its own `data/articles.json` login system (password in `data/FIRST_PASSWORD.txt`). It is independent of the Netlify/GitHub blog — useful for previewing the site, but don't mix the two content stores.

To preview the Netlify build locally: `node build.js` and open files in `public/` (or serve `public/` with any static server).

## Where things are stored

- `content/blog/*.md` — published articles and drafts (GitHub). This is the live content for the deployed site.
- `data/` — only used by the local Node server; ignored by Git. Delete `data/FIRST_PASSWORD.txt` before uploading.
- `public/` — generated output; ignored by Git, rebuilt by Netlify.
- `netlify/functions/blog-api.js` — login and GitHub publishing function.

## Security notes

- Martha's password lives only in Netlify's encrypted environment variables — never in the repo or browser code.
- The GitHub token is used only inside the Netlify Function; it is never sent to the browser.
- Login cookie: signed, httpOnly, Secure, SameSite=Strict, 24-hour expiry.
- Use a strong password and enable HTTPS (Netlify provides it by default).
- Don't commit `data/FIRST_PASSWORD.txt` or `data/config.json`.

## Before public launch

- Confirm photo usage rights for `assets/img/martha-portrait.jpg`.
- Review the Nkambe outreach wording (2024 bomb blast mention) for privacy.
- Test `/login` and a draft→publish cycle with Martha's actual password before announcing the site.

## Files

Public pages: `index.html`, `about.html`, `research.html`, `activism.html`, `media.html`, `blog.html` (generated), `contact.html`, `login.html`, `admin.html`.
Build: `build.js`, `netlify.toml`, `package.json`, `lib/content.js`, `lib/layout.js`, `lib/markdown.js`.
Function: `netlify/functions/blog-api.js`.
Content: `content/blog/*.md`.
Local-only/legacy: `server.js`, `lib/store.js`, `data/`, `start.bat`, `change-password.bat`, `set-password.js`.

Site content came from the supplied `Dr. Lingong martha.docx` plan plus verified information from her University of Derby profile, #defyhatenow and Open Dreams.
