# Yedits Wiki

Static community wiki for Yedits. Wiki features and structure modelled on a MediaWiki fan wiki; reader UI modelled on Wikiwand. Builds to plain HTML; on Vercel a few small server functions add Discord sign-in and in-browser saving.

```
npm i            # one dependency: marked
npm run build    # content/*.md -> dist/
npm run check    # build + assert nothing rendered wrong
npm run dev      # build, then http://localhost:4173 in test mode (fake sign-in, saves commit locally)
```

UI changes follow [DESIGN.md](DESIGN.md): the visual rules, the AI-look patterns to avoid, and a prompt to give an AI before it edits the UI.

## Content

All text is placeholder. The one example article, `content/yedits.md` (the **Yedits** page), uses every widget and block so you can see and copy each one. The other files in `content/` are the wiki's own pages (About, Manual of Style, Help:Editing) and one community template. The earlier example pages are parked in `_old-examples/` (not built); delete that folder once you don't need it.

`{{audio}}` plays one song. A yebox `song=` can list several (`a.mp3, b.mp3`); one is picked at random on each page load, as the page's theme song. All sounds loop.

## Layout

- `content/*.md`: one page per file. Front matter sets the title, infobox, categories, aliases (redirects), related chips, `dyk:` and `onthisday:` lines for the main page. See `content/help-editing.md` for the syntax.
- `content/_navboxes.json`: navboxes. `content/_main.json`: main-page news, missions, extra portals.
- `src/style.css`, `src/app.js`: reader UI (settings, search, hover previews, TOC, saved pages). Copied to `dist/assets/`.
- `build.mjs`: the generator. A page with a mistake (unknown template, missing image, duplicate title) is published with an error notice instead of failing the whole site; `STRICT=1` (used by `npm run check`) fails instead.
- `api/`: Vercel server functions (sign-in, save, upload, history). `dev.mjs` runs them locally.

## Editing

`/special/edit/?page=Title` is the editor: toolbar, **+ Widget** dialog (form + live preview for every widget), live page preview, **Simple editing** (click the page to type into it; widgets and presets open their form, prefilled), **Edit widget** for the widget under the cursor, a **Page details** form for the front matter, autosaved drafts, "Show changes" diff, section editing, red links and Talk tabs that open it. The preview uses the same renderer as the build (`src/wikitext.js`), so a mistake shows as an error before saving. Signed-in Discord members save with one click; without the server (a plain static copy) the editor falls back to GitHub links (`REPO=owner/name`) or a `.md` download.

Community templates: any `Template:Name` page; `{{{1}}}`, `{{{name|default}}}`, `{{#if:x|then|else}}`.

## Feature map (soyjakwiki extensions / Wikiwand → here)

- WikiEditor/CodeMirror/VisualEditor → editor + widget dialog · CharInsert → Ω · TemplateData → Special:Templates
- Cite → `<ref>` footnotes · TabberNeue → `:::tabs` · RandomSelection → `:::random` · Poem → `:::poem` · AJAX Poll → `:::poll` (device-local)
- DynamicPageList → `{{pagelist}}` · InputBox → `{{createbox}}` · YouTube / TimedMediaHandler → `{{youtube}}`, `{{tiktok}}`, `{{video}}`, `{{audio}}`
- ParserFunctions → `#if` in templates · MultimediaViewer → lightbox · Popups → hover previews · ContributionScores → leaderboard · CiteThisPage → Cite
- MediaWiki core: talk pages, redirects (aliases), What links here, Special:SpecialPages, Statistics, Orphaned/Dead-end/Uncategorized/Short/Most-linked reports
- Wikiwand: TOC rail, reader settings (theme, fonts, width, size, links, cover), related chips, saved pages, search; its AI tools stand in as `:::timeline` and `:::faq`
- Skipped on purpose (need a server or accounts): CheckUser, AbuseFilter, Moderation, Echo notifications, OATHAuth, Scribunto/Lua, Kartographer, Math, shared poll tallies, language switcher

## Accounts and saving

Anyone can read. Editing needs a Discord sign-in, and only members of the Yedits Discord server can save.

- `api/auth/*`: Discord OAuth (scopes `identify guilds`). Membership is checked at sign-in against `DISCORD_GUILD_ID`; the session is a signed, HttpOnly cookie for 7 days. No database.
- `api/save`: commits `content/<page>.md` to the GitHub repo with a fine-grained token, credited to the Discord name. Vercel rebuilds on each commit, so edits are live in about a minute. Stale edits get a conflict screen; duplicate titles are refused; `~~~~` becomes a signature.
- `api/upload`: PNG/JPG/GIF/WebP up to 3 MB, checked by file signature (no SVG: it can carry scripts), into `static/images/uploads/`.
- `api/history`: page and wiki history from the commit log.
- Safety: page source can only use a short list of HTML tags and attributes; `javascript:`/`data:` links and CSS `url()` are stripped. `npm run check` tests this with hostile input.

Environment variables (Vercel → Settings → Environment Variables):

| Name | What |
|---|---|
| `SITE_URL` | `https://<your-site>` with no trailing slash |
| `SESSION_SECRET` | 32+ random characters (`openssl rand -base64 48`) |
| `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` | from the Discord Developer Portal app (redirect URL: `SITE_URL/api/auth/callback`) |
| `DISCORD_GUILD_ID` | the Yedits server's ID |
| `DISCORD_INVITE` | optional invite link shown to non-members |
| `GITHUB_TOKEN` | fine-grained token: this repo only, Contents read and write |
| `GITHUB_REPO` | `owner/name` |
| `GITHUB_BRANCH` | optional, default `main` |

## Not built yet

Shared poll results, notifications, page protection or blocking (anyone in the Discord can edit anything; revert through the GitHub history), domain.
