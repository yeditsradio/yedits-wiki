# Yedits Wiki

Static community wiki for Yedits. Wiki features and structure modelled on a MediaWiki fan wiki; reader UI modelled on Wikiwand. Builds to plain HTML for GitHub Pages.

```
npm i            # one dependency: marked
npm run build    # content/*.md -> dist/
npm run check    # build + assert nothing rendered wrong
npm run serve    # build, then http://localhost:4173
```

For a GitHub project-pages URL build with `BASE=/<repo>/ node build.mjs`. Set `REPO=owner/name` to make the Edit/History tabs open GitHub.

## Content

All text is placeholder. The one example article, `content/yedits.md` (the **Yedits** page), uses every widget and block so you can see and copy each one. The other files in `content/` are the wiki's own pages (About, Manual of Style, Help:Editing) and one community template. The earlier example pages are parked in `_old-examples/` (not built); delete that folder once you don't need it.

Sound widgets (`{{audio}}`, a yebox `song=`, the infobox `theme_song`) take one file or several (`a.mp3, b.mp3`); with several, one is picked at random on each page load. All sounds loop.

## Layout

- `content/*.md`: one page per file. Front matter sets the title, infobox, categories, aliases (redirects), related chips, `dyk:` and `onthisday:` lines for the main page. See `content/help-editing.md` for the syntax.
- `content/_navboxes.json`: navboxes. `content/_main.json`: main-page news, missions, extra portals.
- `src/style.css`, `src/app.js`: reader UI (settings, search, hover previews, TOC, saved pages). Copied to `dist/assets/`.
- `build.mjs`: the generator. Unknown templates, duplicate titles and URL clashes fail the build.

## Editing

`/special/edit/?page=Title` is the editor: toolbar, **+ Widget** dialog (form + live preview for every widget), live page preview, autosaved drafts, "Show changes" diff, section editing, red links and Talk tabs that open it. The preview uses the same renderer as the build (`src/wikitext.js`), so anything that would break the build shows as an error before publishing. Publishing opens GitHub when `REPO` is set (new pages prefilled; existing pages copied to the clipboard), otherwise downloads the `.md`.

Community templates: any `Template:Name` page; `{{{1}}}`, `{{{name|default}}}`, `{{#if:x|then|else}}`.

## Feature map (soyjakwiki extensions / Wikiwand → here)

- WikiEditor/CodeMirror/VisualEditor → editor + widget dialog · CharInsert → Ω · TemplateData → Special:Templates
- Cite → `<ref>` footnotes · TabberNeue → `:::tabs` · RandomSelection → `:::random` · Poem → `:::poem` · AJAX Poll → `:::poll` (device-local)
- DynamicPageList → `{{pagelist}}` · InputBox → `{{createbox}}` · YouTube / TimedMediaHandler → `{{youtube}}`, `{{tiktok}}`, `{{video}}`, `{{audio}}`
- ParserFunctions → `#if` in templates · MultimediaViewer → lightbox · Popups → hover previews · ContributionScores → leaderboard · CiteThisPage → Cite
- MediaWiki core: talk pages, redirects (aliases), What links here, Special:SpecialPages, Statistics, Orphaned/Dead-end/Uncategorized/Short/Most-linked reports
- Wikiwand: TOC rail, reader settings (theme, fonts, width, size, links, cover), related chips, saved pages, search; its AI tools stand in as `:::timeline` and `:::faq`
- Skipped on purpose (need a server or accounts): CheckUser, AbuseFilter, Moderation, Echo notifications, OATHAuth, Scribunto/Lua, Kartographer, Math, shared poll tallies, uploads from the editor, language switcher

## Not built yet

Accounts and one-click saving (planned: GitHub sign-in or Discord), real page history inside the wiki (GitHub commits for now), shared poll results, deployment, domain.
