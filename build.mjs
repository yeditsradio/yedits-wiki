// Yedits Wiki static site generator: content/*.md -> dist/ (GitHub Pages ready).
// Usage: node build.mjs        BASE=/repo-name/ node build.mjs   (for a project-pages URL)
import fs from 'node:fs';
import path from 'node:path';
import { marked } from 'marked';

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const CONTENT = path.join(ROOT, 'content');
const OUT = path.join(ROOT, 'dist');
const BASE = process.env.BASE || '/';
const REPO = process.env.REPO || ''; // e.g. "yedits/wiki" -> Edit/History link to GitHub
const SITE = 'Yedits Wiki';

import { createWiki, parseFront, pageFrom, esc, slug, key, anchor, plain, WIDGETS, widgetSnippet, templateParams } from './src/wikitext.js';
const SITE_URL = process.env.SITE_URL || ''; // e.g. https://wiki.yedits.xyz -> absolute og:image
const fmtDate = (d) => (d ? new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '');

// ---------- load pages ----------
const pages = [];
// A bad edit must not take the whole wiki down: problems are reported and the page shows an error notice.
// STRICT=1 (check.mjs) turns them back into a failed build.
const problems = [];
const problem = (m) => { problems.push(m); console.warn('⚠ ' + m); };
const sources = new Map(); // file -> raw markdown (served to the editor)
for (const f of fs.readdirSync(CONTENT).filter((f) => f.endsWith('.md')).sort()) {
  const raw = fs.readFileSync(path.join(CONTENT, f), 'utf8');
  const { meta, body } = parseFront(raw);
  sources.set(f, raw);
  if (!meta.title) { problem(`${f}: missing title: line, page skipped`); continue; }
  pages.push(pageFrom(meta, body, f));
}
const navboxes = JSON.parse(fs.readFileSync(path.join(CONTENT, '_navboxes.json'), 'utf8'));
const mainData = JSON.parse(fs.readFileSync(path.join(CONTENT, '_main.json'), 'utf8'));
const yeboxes = JSON.parse(fs.readFileSync(path.join(CONTENT, '_yeboxes.json'), 'utf8'));

const slugs = new Set();
const titleKeys = new Set();
for (const p of [...pages]) {
  if (slugs.has(slug(p.title)) || titleKeys.has(key(p.title))) { problem(`${p.file}: another page already uses the title ${p.title}, page skipped`); pages.splice(pages.indexOf(p), 1); continue; }
  slugs.add(slug(p.title)); titleKeys.add(key(p.title));
}
for (const p of pages) p.aliases = p.aliases.filter((a) => { if (titleKeys.has(key(a))) { problem(`${p.file}: alias ${a} is already taken, ignored`); return false; } titleKeys.add(key(a)); return true; });

// community templates: a Template:Name page's body is the template; its own page shows docs + a live example
const templates = new Map();
for (const p of pages.filter((p) => p.title.startsWith('Template:'))) {
  const name = p.title.slice(9), usage = p.usage || `{{${name}}}`, params = templateParams(p.body);
  templates.set(key(name), { name, title: p.title, body: p.body, usage, params, description: p.description || '' });
  if (!p.categories.includes('Templates')) p.categories.push('Templates');
  p.body = `This is a **template**: a reusable widget anyone can put on a page with \`${usage}\`.${params.length ? ` Parameters: ${params.map((x) => `\`${x}\``).join(', ')}.` : ''} Edit this page to change it everywhere it is used.\n\n## Preview\n\n${usage}\n\n## Source\n\n\`\`\`\n${p.body.trim()}\n\`\`\`\n`;
}

const wanted = new Map(); // missing title -> Set(referrers)
const backlinks = new Map(); // title -> Set(referrers)
const outlinks = new Map(); // title -> Set(targets)
const files = new Map(); // static path -> Set(page titles)
const wiki = createWiki({
  BASE, marked, pages, yeboxes, navboxes, templates, editLinks: true,
  fileExists: (f) => fs.existsSync(path.join(ROOT, 'static', f)),
  onFile: (f, page) => { if (!files.has(f)) files.set(f, new Set()); if (page.file) files.get(f).add(page.title); },
  onLink: (from, t, p) => {
    if (!p) { if (!wanted.has(t)) wanted.set(t, new Set()); if (from.file) wanted.get(t).add(from.title); return; }
    if (!from.file || p === from) return;
    if (!backlinks.has(p.title)) backlinks.set(p.title, new Set()); backlinks.get(p.title).add(from.title);
    if (!outlinks.has(from.title)) outlinks.set(from.title, new Set()); outlinks.get(from.title).add(p.title);
  },
});
const { find, link, inline, renderNavbox, infobox, cover, card, wikiUrl, catUrl, editUrl, fileUrl } = wiki;

for (const p of pages) {
  try { Object.assign(p, wiki.render(p)); wiki.infobox(p); } catch (e) {
    problem(e.message);
    Object.assign(p, { image: '', infobox: null, toc: [], excerpt: '', html: `<div class="banner banner-warn"><span class="banner-icon"></span><div><b>This page has a mistake and can't be shown.</b> ${esc(e.message)}. <a href="${editUrl(p.title)}">Edit the page</a> to fix it.</div></div><pre><code>${esc(p.body)}</code></pre>` });
  }
}
if (problems.length && process.env.STRICT) { console.error(`${problems.length} problem(s), STRICT build failed`); process.exit(1); }

// ---------- page chrome ----------
const icon = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  dice: '<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
  bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  settings: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  home: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/>',
  more: '<circle cx="5" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="19" cy="12" r="1.4" fill="currentColor"/>',
};
const svg = (n) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icon[n]}</svg>`;

const SITE_NAV = [
  ['Main page', BASE], ['Recent changes', `${BASE}special/recent-changes/`], ['Random page', `${BASE}special/random/`],
  ['Create a page', `${BASE}special/edit/`], ['All pages', `${BASE}special/all-pages/`], ['Categories', `${BASE}special/categories/`], ['Files', `${BASE}special/files/`], ['Special pages', `${BASE}special/special-pages/`],
  ['About the wiki', wikiUrl('Yedits Wiki:About')], ['Manual of Style', wikiUrl('Yedits Wiki:Manual of Style')], ['Help: editing', wikiUrl('Help:Editing')],
];
const siteNav = `<nav class="site-nav" aria-label="Site"><div class="rail-label">Yedits Wiki</div>${SITE_NAV.map(([l, h]) => `<a href="${h}">${l}</a>`).join('')}
  <div class="rail-label">Yedits</div><a href="https://yedits.xyz" rel="noopener">yedits.xyz</a><a href="https://www.tiktok.com/@yeditsradio" rel="noopener">@yeditsradio on TikTok</a></nav>`;

function tocHtml(toc, title) {
  const items = [];
  for (const h of toc) {
    if (h.depth === 2) items.push({ ...h, kids: [] });
    else if (h.depth === 3 && items.length) items.at(-1).kids.push(h);
  }
  return `<nav class="toc" aria-label="Contents"><a class="toc-title" href="#top">${esc(title)}</a><ol>${items.map((h) => `<li${h.kids.length ? ' class="has-kids"' : ''}>${h.kids.length ? '<button class="toc-exp" aria-label="Expand"></button>' : ''}<a href="#${h.id}">${h.text}</a>${h.kids.length ? `<ol>${h.kids.map((k) => `<li><a href="#${k.id}">${k.text}</a></li>`).join('')}</ol>` : ''}</li>`).join('')}</ol></nav>`;
}

function shell({ title, body, rail, desc = '', bodyClass = '', effect = '', image = '', script = '', canonical = '' }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title === SITE ? SITE : `${title} - ${SITE}`)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="icon" href="${BASE}favicon.svg" type="image/svg+xml">${canonical && SITE_URL ? `<link rel="canonical" href="${SITE_URL}${canonical}">` : ''}
<meta property="og:site_name" content="${SITE}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="${bodyClass === 'is-article' ? 'article' : 'website'}">${image && SITE_URL ? `<meta property="og:image" content="${esc(SITE_URL + BASE + image)}">` : ''}<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">
<script>(function(){try{var s=JSON.parse(localStorage.getItem('yw-settings')||'{}');var d=document.documentElement;for(var k in s)d.dataset[k]=s[k];}catch(e){}})();window.YW_BASE=${JSON.stringify(BASE)};</script>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400&family=Source+Serif+4:opsz,wght@8..60,500..700&display=swap">
<link rel="stylesheet" href="${BASE}assets/style.css">
<script defer src="${BASE}assets/app.js"></script>${script ? `<script type="module" src="${BASE}assets/${script}"></script>` : ''}
</head>
<body class="${bodyClass}"${effect ? ` data-effect="${esc(effect)}"` : ''}>
<a class="skip" href="#content">Skip to content</a>
<aside class="rail-left" id="rail-left">
  <a class="wordmark" href="${BASE}">Yedits <small>Wiki</small></a>
  ${rail}
</aside>
<header class="topbar"><button class="icon-btn" data-act="drawer" aria-label="Menu">${svg('menu')}</button><a class="wordmark" href="${BASE}">Yedits <small>Wiki</small></a><button class="icon-btn" data-act="search" aria-label="Search">${svg('search')}</button></header>
<nav class="rail-right" aria-label="Tools">
  <button class="icon-btn" data-act="account" title="Account: sign in with Discord" aria-label="Account">${svg('user')}</button>
  <button class="icon-btn" data-act="search" title="Search  /" aria-label="Search">${svg('search')}</button>
  <a class="icon-btn" href="${BASE}" title="Main page" aria-label="Main page">${svg('home')}</a>
  <a class="icon-btn" href="${BASE}special/random/" title="Random page" aria-label="Random page">${svg('dice')}</a>
  <button class="icon-btn" data-act="saved" title="Saved pages" aria-label="Saved pages">${svg('bookmark')}</button>
  <button class="icon-btn" data-act="settings" title="Reading settings" aria-label="Reading settings">${svg('settings')}</button>
  <button class="icon-btn" data-act="theme" title="Toggle dark mode" aria-label="Toggle dark mode">${svg('moon')}</button>
</nav>
<main id="content">
${body}
<footer class="site-foot">Text is available under <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a> unless noted. ${SITE} is a fan project and is not affiliated with Kanye West or any label. · <a href="${wikiUrl('Yedits Wiki:About')}">About</a> · <a href="${wikiUrl('Yedits Wiki:Manual of Style')}">Manual of Style</a> · <a href="${wikiUrl('Yedits Wiki:Privacy')}">Privacy</a></footer>
</main>
<div id="layer"></div>
</body>
</html>`;
}

function article(p) {
  const related = p.related.map((t) => find(t)).filter(Boolean);
  const back = [...(backlinks.get(p.title) || [])].sort();
  const more = [...new Set([...related.map((r) => r.title), ...back])].filter((t) => t !== p.title).slice(0, 6).map(find);
  const ns = p.title.includes(':') ? p.title.split(':')[0] : '';
  const isTalk = p.title.startsWith('Talk:');
  const subject = isTalk ? find(p.title.slice(5)) : p, talk = isTalk ? p : find(`Talk:${p.title}`);
  const talkTab = isTalk ? `<a class="tab" href="${subject ? wikiUrl(subject.title) : '#'}">Article</a><span class="tab on">Talk</span>` : `<span class="tab on">Article</span><a class="tab${talk ? '' : ' new'}" href="${talk ? wikiUrl(talk.title) : editUrl(`Talk:${p.title}`)}"${talk ? '' : ' title="Start the talk page"'}>Talk</a>`;
  const histHref = `${BASE}special/history/?page=${encodeURIComponent(p.title)}&file=${encodeURIComponent(p.file)}`;
  const body = `<article class="article" id="top" data-title="${esc(p.title)}">
<header class="art-head">
  <h1>${ns ? `<span class="ns">${esc(ns)}:</span>` : ''}${esc(ns ? p.title.slice(ns.length + 1) : p.title)}</h1>
  ${p.description ? `<p class="art-desc">${esc(p.description)}</p>` : ''}
  <p class="art-from">From ${SITE}, the Yedits community encyclopedia</p>
  <div class="tabs" role="toolbar">
    ${talkTab}
    <span class="tabs-gap"></span>
    <span class="tab on">Read</span><a class="tab" href="${editUrl(p.title)}">Edit</a><a class="tab" href="${histHref}">History</a>
    <button class="tab save-btn" data-act="save" aria-pressed="false">Save</button>
    <details class="tab-more"><summary class="tab" aria-label="More tools">${svg('more')}</summary><div class="menu">
      <a href="#backlinks">What links here (${back.length})</a><a href="${BASE}source/${p.file}">View source</a><button data-act="copy-link">Copy link</button><button data-act="cite">Cite this page</button><button onclick="print()">Printable version</button>
    </div></details>
  </div>
  ${related.length ? `<div class="chips">${related.map((r) => `<a class="chip" href="${wikiUrl(r.title)}"><b>${esc(r.title)}</b><span>${esc(r.description || '')}</span></a>`).join('')}</div>` : ''}
</header>
${p.ibHtml}
<div class="prose">${p.html}</div>
${p.nbHtml}
<div class="catlinks"><span>Categories:</span>${p.categories.map((c) => `<a href="${catUrl(c)}">${esc(c)}</a>`).join('')}</div>
${more.length ? `<section class="related"><h2>Related pages</h2><div class="cards">${more.map(card).join('')}</div></section>` : ''}
<details class="backlinks" id="backlinks"><summary>What links here · ${back.length} page${back.length === 1 ? '' : 's'}</summary><ul>${back.map((t) => `<li>${link(t, t, p)}</li>`).join('') || '<li>No pages link here yet.</li>'}</ul></details>
<p class="lastmod">This page was last edited on ${fmtDate(p.updated)}${p.authors.length ? ` by ${p.authors.map(esc).join(', ')}` : ''}.</p>
</article>`;
  return shell({ title: p.title, canonical: wikiUrl(p.title), desc: p.description || p.excerpt, rail: `<button class="rail-switch" data-act="rail-switch">${svg('menu')}<span>Site menu</span></button>${tocHtml(p.toc, p.title)}${siteNav.replace('class="site-nav"', 'class="site-nav alt" hidden')}`, body, bodyClass: 'is-article', effect: p.effect, image: p.image && !/^https?:/.test(p.image) ? p.image : '' });
}

function simplePage(title, inner, desc = '') {
  return shell({ title, desc, rail: siteNav, body: `<article class="article plain-page" id="top"><header class="art-head"><h1>${title.includes(':') ? `<span class="ns">${esc(title.split(':')[0])}:</span>${esc(title.split(':').slice(1).join(':'))}` : esc(title)}</h1>${desc ? `<p class="art-desc">${esc(desc)}</p>` : ''}</header>${inner}</article>` });
}

// ---------- write ----------
fs.rmSync(OUT, { recursive: true, force: true });
const write = (rel, html) => { const f = path.join(OUT, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, html); };

// infobox + navbox links resolve before any page is written, so backlinks are complete
for (const p of pages) { p.ibHtml = infobox(p); p.nbHtml = (p.navboxes || []).map((n) => renderNavbox(n, p)).join(''); }
for (const p of pages) write(`wiki/${slug(p.title)}/index.html`, article(p));
// redirects for aliases
for (const p of pages) for (const a of p.aliases) if (!slugs.has(slug(a))) write(`wiki/${slug(a)}/index.html`, `<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${wikiUrl(p.title)}"><link rel="canonical" href="${wikiUrl(p.title)}"><p>Redirecting to <a href="${wikiUrl(p.title)}">${esc(p.title)}</a></p>`);

// categories
const cats = new Map();
for (const p of pages) for (const c of p.categories) { if (!cats.has(c)) cats.set(c, []); cats.get(c).push(p); }
for (const [c, list] of cats) {
  list.sort((a, b) => a.title.localeCompare(b.title));
  const groups = Object.entries(Object.groupBy(list, (p) => p.title[0].toUpperCase()));
  write(`category/${slug(c)}/index.html`, simplePage(`Category:${c}`, `<p class="muted">${list.length} page${list.length === 1 ? '' : 's'} in this category.</p><div class="cards">${list.map(card).join('')}</div><h2>Pages A–Z</h2><div class="az">${groups.map(([l, ps]) => `<div><h3>${l}</h3><ul>${ps.map((p) => `<li><a class="wl" data-page="${esc(p.title)}" href="${wikiUrl(p.title)}">${esc(p.title)}</a></li>`).join('')}</ul></div>`).join('')}</div>`, `Pages about ${c.toLowerCase()} on the Yedits Wiki.`));
}

const byUpdated = [...pages].sort((a, b) => (b.updated || '').localeCompare(a.updated || '') || a.title.localeCompare(b.title));
const byCreated = [...pages].sort((a, b) => (b.created || '').localeCompare(a.created || ''));
const rcList = (list) => `<ol class="rc">${list.map((p) => `<li><time>${fmtDate(p.updated)}</time><a class="wl" data-page="${esc(p.title)}" href="${wikiUrl(p.title)}">${esc(p.title)}</a><span class="rc-sum">${esc(p.summary || 'Edited')}</span><span class="rc-user">${esc(p.authors.at(-1) || '')}</span></li>`).join('')}</ol>`;

write('special/all-pages/index.html', simplePage('Special:AllPages', `<ul class="cols">${[...pages].sort((a, b) => a.title.localeCompare(b.title)).map((p) => `<li><a class="wl" data-page="${esc(p.title)}" href="${wikiUrl(p.title)}">${esc(p.title)}</a></li>`).join('')}</ul>`, `Every page on the wiki (${pages.length}).`));
write('special/categories/index.html', simplePage('Special:Categories', `<ul class="cols">${[...cats].sort().map(([c, l]) => `<li><a href="${catUrl(c)}">${esc(c)}</a> <span class="muted">(${l.length})</span></li>`).join('')}</ul>`, 'All categories.'));
write('special/recent-changes/index.html', simplePage('Special:RecentChanges', `<div data-history>${rcList(byUpdated)}</div>`, 'The latest edits across the wiki, newest first.'));
write('special/history/index.html', simplePage('Special:History', `<h2 data-page-title></h2><div data-history><p class="muted">The edit history loads from the wiki's server${REPO ? `, or see it on <a href="https://github.com/${REPO}/commits/main/content">GitHub</a>` : ''}.</p></div>`, 'Every saved edit to one page, newest first.'));
write('special/wanted-pages/index.html', simplePage('Special:WantedPages', `<p>These pages are linked from articles but don't exist yet (they show as <a class="wl new">red links</a>). Writing one is the easiest way to help.</p><ol class="wanted">${[...wanted].sort((a, b) => b[1].size - a[1].size).map(([t, from]) => `<li id="${anchor(t)}"><b>${esc(t)}</b> <span class="muted">· linked from ${[...from].map((f) => `<a href="${wikiUrl(f)}">${esc(f)}</a>`).join(', ')}</span></li>`).join('')}</ol>`, 'Red links waiting for an article.'));
write('special/random/index.html', simplePage('Special:Random', '<p>Picking a random page…</p><script>addEventListener("DOMContentLoaded",()=>YW.random())</script>'));
write('special/search/index.html', simplePage('Special:Search', '<form class="search-page" action=""><input name="q" type="search" placeholder="Search the Yedits Wiki" autofocus></form><div id="search-results"></div>'));
for (const [f, used] of files) {
  const users = [...used].sort();
  write(`file/${slug(path.basename(f))}/index.html`, simplePage(`File:${path.basename(f)}`, `<figure class="file-full"><button class="g-thumb" data-full="${BASE}${esc(f)}"><img src="${BASE}${esc(f)}" alt=""></button></figure><table class="file-meta"><tr><th>Path</th><td><code>static/${esc(f)}</code></td></tr><tr><th>Size</th><td>${(fs.statSync(path.join(ROOT, 'static', f)).size / 1024).toFixed(1)} KB</td></tr><tr><th>Original</th><td><a href="${BASE}${esc(f)}">Open full file</a></td></tr></table><h2>File usage</h2><ul class="plain-list">${users.map((t) => `<li><a class="wl" data-page="${esc(t)}" href="${wikiUrl(t)}">${esc(t)}</a></li>`).join('') || '<li>Not used on any page.</li>'}</ul>`, 'An image on the Yedits Wiki.'));
}
write('special/files/index.html', simplePage('Special:Files', `<p class="muted">${files.size} files. To upload one, add it to <code>static/images/</code> (on GitHub: <i>Add file → Upload files</i>), then use it in a <a href="${wikiUrl('Help:Editing', 'images-and-galleries')}">gallery</a>.</p><div class="gallery">${[...files].sort().map(([f, used]) => `<figure class="g-item"><a class="g-thumb" href="${fileUrl(f)}"><img loading="lazy" src="${BASE}${esc(f)}" alt=""></a><figcaption><a href="${fileUrl(f)}">${esc(path.basename(f))}</a><br><span class="muted">${used.size} page${used.size === 1 ? '' : 's'}</span></figcaption></figure>`).join('')}</div>`, 'Every image used on the wiki.'));

write('favicon.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="4" fill="#141413"/><text x="16" y="24" text-anchor="middle" font-family="Georgia, serif" font-size="23" font-weight="700" fill="#fbfaf7">Y</text></svg>');
write('robots.txt', `User-agent: *\nDisallow: ${BASE}special/edit/\nDisallow: ${BASE}api/\n${SITE_URL ? `Sitemap: ${SITE_URL}${BASE}sitemap.xml\n` : ''}`);
if (SITE_URL) write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[{ u: BASE, d: '' }, ...pages.map((p) => ({ u: wikiUrl(p.title), d: p.updated || '' }))].map((x) => `<url><loc>${esc(SITE_URL + x.u)}</loc>${/^\d{4}-\d\d-\d\d$/.test(x.d) ? `<lastmod>${x.d}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`);
write('404.html', simplePage('Page not found', `<p>There is currently no page with this name. <a href="${BASE}special/search/">Search the wiki</a> or see <a href="${BASE}special/wanted-pages/">wanted pages</a>.</p>`));

// main page
const featured = pages.filter((p) => p.featured);
const authors = {};
for (const p of pages) for (const a of p.authors) authors[a] = (authors[a] || 0) + 1;
const leaders = Object.entries(authors).sort((a, b) => b[1] - a[1]).slice(0, 5);
const dyk = pages.flatMap((p) => (p.dyk || []).map((d) => ({ d, p })));
const otd = pages.flatMap((p) => (p.onthisday || []).map((s) => { const [md, ...rest] = s.split('|'); return { md: md.trim(), text: inline(rest.join('|').trim(), p), page: p.title, u: wikiUrl(p.title) }; }));
const fp = featured[0];
const articles = pages.filter((p) => !/^(Template|Talk|User|Help|Yedits Wiki):/.test(p.title));
const MAIN = { title: 'Main Page', categories: [] };
const portalHref = (x) => (x.href.startsWith('http') ? x.href : find(x.href) ? wikiUrl(find(x.href).title) : editUrl(x.href));

const mainBody = `<div class="home" id="top">
<section class="hero">
  <h1>Yedits Wiki</h1>
  <p>The Yedits community encyclopedia · <b>${articles.length}</b> ${articles.length === 1 ? 'article' : 'articles'} so far</p>
  <p class="tagline" data-taglines='${esc(JSON.stringify(mainData.taglines))}'>“${esc(mainData.taglines[0])}”</p>
  <button class="hero-search" data-act="search">${svg('search')}<span>Search the wiki…</span><kbd>/</kbd></button>
  <p class="late"><a href="${wikiUrl('Yedits Wiki:About')}">About the wiki</a> · <a href="${BASE}special/random/">Random article</a> · <a href="${BASE}special/all-pages/">All pages</a></p>
  <form class="createbox hero-create" action="${BASE}special/edit/"><input name="page" placeholder="Start a new page: type its title" required aria-label="New page title"><button>Create</button></form>
</section>
<div class="banner banner-example home-banner"><span class="banner-icon"></span><div><b>Prototype.</b> ${esc(mainData.welcome)}</div></div>
<div class="grid">
  <section class="box featured span2"><h2 class="box-h">Featured article${fp ? ' <button class="win-x" data-act="win-close" aria-expanded="true">Hide</button>' : ''}</h2>${fp ? `<div class="win"><div class="win-body"><div class="win-head">${cover(fp, 'feat-cover')}<div><h3><a href="${wikiUrl(fp.title)}">${esc(fp.title)}</a></h3><p class="muted">${esc(fp.description || '')}</p><a class="more" href="${wikiUrl(fp.title)}">Open article →</a></div></div><div class="prose">${fp.html.replace(/<h2 id="[^"]*"><button[^>]*><\/button>/g, '<h2>').replace(/ id="[^"]*"/g, '')}</div></div></div>` : ''}</section>
  <section class="box"><h2 class="box-h">Did you know…</h2><ul class="dyk">${dyk.slice(0, 5).map(({ d }) => `<li>${inline(d, MAIN)}</li>`).join('')}</ul></section>
  <section class="box daily"><h2 class="box-h">The Daily Ye</h2><div id="daily" data-daily='${esc(JSON.stringify(mainData.daily.map((d) => ({ title: d.title, html: inline(d.text, MAIN), color: find(d.page)?.color || '#333', u: find(d.page) ? wikiUrl(find(d.page).title) : '' }))))}'></div></section>
  <section class="box"><h2 class="box-h">Yedits news</h2><ul class="news">${mainData.news.map((n) => `<li><time>${esc(n.date)}</time>${inline(n.text, MAIN)}</li>`).join('')}</ul></section>
  <section class="box"><h2 class="box-h">On this day…</h2><div id="otd" data-otd='${esc(JSON.stringify(otd))}'><ul class="otd">${otd.slice(0, 4).map((o) => `<li><b>${o.md}</b> ${o.text}</li>`).join('')}</ul></div></section>
  <section class="box span3"><h2 class="box-h">Portals</h2><div class="portals">${mainData.portals.map((x) => `<a class="portal${x.color ? '' : ' ghost'}" href="${portalHref(x)}"${x.color ? ` style="--c:${esc(x.color)}"` : ''}><b>${esc(x.label)}</b></a>`).join('')}</div></section>
  <section class="box"><h2 class="box-h">Recent changes</h2>${rcList(byUpdated.slice(0, 6))}<a class="more" href="${BASE}special/recent-changes/">All recent changes →</a></section>
  <section class="box"><h2 class="box-h">Community missions</h2>${mainData.missions.map((m, i) => `<div class="post"><div class="post-h"><b>${esc(m.by || 'Wiki staff')}</b> <span>Mission No.${String(i + 1).padStart(4, '0')}</span> <time class="countdown" data-ends="${esc(m.ends)}">ends ${esc(m.ends)}</time></div><div>${inline(m.text, MAIN)}</div></div>`).join('')}${[...wanted.keys()].slice(0, 2).map((t) => `<div class="post"><div class="post-h"><b>Wanted pages bot</b> <span>red link</span></div>Write <a class="wl new" href="${BASE}special/wanted-pages/#${anchor(t)}">${esc(t)}</a></div>`).join('')}<a class="more" href="${BASE}special/wanted-pages/">All wanted pages →</a></section>
  <section class="box"><h2 class="box-h">Contribution leaderboard <span class="muted">· example data</span></h2><table class="board sortable"><thead><tr><th data-sort="n">Rank</th><th data-sort="s">Editor</th><th data-sort="n">Pages</th></tr></thead><tbody>${leaders.map(([a, n], i) => `<tr><td>${i + 1}</td><td>${esc(a)}</td><td>${n}</td></tr>`).join('')}</tbody></table></section>
</div>
</div>`;
write('index.html', shell({ title: SITE, canonical: BASE, desc: mainData.tagline, rail: siteNav, body: mainBody, bodyClass: 'is-home', effect: mainData.effect }));

// ---------- maintenance reports + special pages ----------
const words = (p) => plain(p.body).split(' ').filter(Boolean).length;
const plink = (t) => `<a class="wl" data-page="${esc(t)}" href="${wikiUrl(t)}">${esc(t)}</a>`;
const REPORTS = [
  ['orphaned-pages', 'Special:OrphanedPages', 'Articles no other page links to. Link them from somewhere.', articles.filter((p) => !backlinks.has(p.title) && !p.featured).map((p) => [p.title, ''])],
  ['dead-end-pages', 'Special:DeadEndPages', 'Pages that link to no other page.', articles.filter((p) => !outlinks.has(p.title)).map((p) => [p.title, ''])],
  ['uncategorized-pages', 'Special:UncategorizedPages', 'Pages without a category.', pages.filter((p) => !p.categories.length).map((p) => [p.title, ''])],
  ['short-pages', 'Special:ShortPages', 'Shortest articles first. Good candidates to expand.', [...articles].sort((a, b) => words(a) - words(b)).slice(0, 25).map((p) => [p.title, `${words(p)} words`])],
  ['most-linked-pages', 'Special:MostLinkedPages', 'Pages with the most incoming links.', [...backlinks].sort((a, b) => b[1].size - a[1].size).slice(0, 25).map(([t, s]) => [t, `${s.size} link${s.size === 1 ? '' : 's'}`])],
];
for (const [sl, title, desc, list] of REPORTS) write(`special/${sl}/index.html`, simplePage(title, `<ol class="report">${list.map(([t, n]) => `<li>${plink(t)}${n ? ` <span class="muted">(${n})</span>` : ''}</li>`).join('') || '<li class="muted">Nothing here. Nice.</li>'}</ol>`, desc));

const totalWords = articles.reduce((n, p) => n + words(p), 0);
write('special/statistics/index.html', simplePage('Special:Statistics', `<table class="file-meta stats">${[
  ['Articles', articles.length], ['All pages (incl. help, user, talk, templates)', pages.length], ['Words in articles', totalWords.toLocaleString('en')],
  ['Categories', cats.size], ['Files', files.size], ['Community templates', templates.size], ['Built-in widgets', WIDGETS.length],
  ['Wanted pages (red links)', wanted.size], ['Editors credited', Object.keys(authors).length],
].map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('')}</table>`, 'Numbers about the wiki.'));

// Special:Templates: every widget with its syntax and a live example (the TemplateData of this wiki)
const NO_DEMO = new Set(['youtube', 'tiktok', 'video', 'effect', 'navbox', 'reflist', 'ref']);
const demo = (md) => { try { return wiki.render({ title: 'Special:Templates', body: md, categories: [], file: '' }).html; } catch (e) { return `<p class="muted">${esc(e.message)}</p>`; } };
const exVals = (w) => Object.fromEntries(w.fields.map((f) => [f.k, f.ex]));
const groups = Object.groupBy(WIDGETS, (w) => w.group);
write('special/templates/index.html', simplePage('Special:Templates', `<p>Every widget you can put on a page. In the editor, <b>+ Widget</b> fills these in for you. Make your own by creating a page called <code>Template:Name</code>; it shows up here and in the editor.</p>${Object.entries(groups).map(([g, ws]) => `<h2 id="${anchor(g)}">${esc(g)}</h2><div class="tpl-list">${ws.map((w) => { const snip = widgetSnippet(w, exVals(w)); return `<div class="tpl" id="w-${w.id}"><div class="tpl-h"><b>${esc(w.label || w.id)}</b><span class="muted">${esc(w.desc)}</span></div><pre><code>${esc(snip)}</code></pre>${NO_DEMO.has(w.id) ? '' : `<div class="tpl-demo prose">${demo(snip)}</div>`}</div>`; }).join('')}</div>`).join('')}<h2 id="community-templates">Community templates</h2><div class="tpl-list">${[...templates.values()].map((t) => `<div class="tpl"><div class="tpl-h"><b>${plink(t.title)}</b><span class="muted">${esc(t.description)}</span></div><pre><code>${esc(t.usage)}</code></pre><div class="tpl-demo prose">${demo(t.usage)}</div></div>`).join('') || '<p class="muted">None yet.</p>'}</div>`, 'Widgets and templates for pages.'));

const SPECIALS = [
  ['Lists', [['All pages', 'all-pages'], ['Categories', 'categories'], ['Files', 'files'], ['Recent changes', 'recent-changes'], ['Random page', 'random']]],
  ['Editing', [['Create a page', 'edit'], ['Templates and widgets', 'templates'], ['Wanted pages', 'wanted-pages']]],
  ['Maintenance reports', REPORTS.map(([sl, t]) => [t.replace('Special:', '').replace(/([a-z])([A-Z])/g, '$1 $2'), sl])],
  ['Wiki', [['Statistics', 'statistics'], ['Search', 'search']]],
];
write('special/special-pages/index.html', simplePage('Special:SpecialPages', SPECIALS.map(([g, list]) => `<h2>${g}</h2><ul class="cols">${list.map(([l, sl]) => `<li><a href="${BASE}special/${sl}/">${l}</a></li>`).join('')}</ul>`).join(''), 'Pages the wiki builds by itself.'));

// editor: renders with the same src/wikitext.js in the browser
write('special/edit/index.html', shell({ title: 'Editing', desc: 'Edit a Yedits Wiki page', rail: siteNav, bodyClass: 'is-editor', script: 'editor.js', body: `<div class="editor" id="editor">
<header class="ed-head"><h1><span class="ns">Editing:</span><span id="ed-title">…</span></h1><p class="art-desc" id="ed-status">Loading the editor…</p>
<label class="ed-new" hidden>Title of the new page <input id="ed-newtitle" placeholder="e.g. Yeezus comp"></label></header>
<div class="ed-bar" role="toolbar" aria-label="Formatting">
<label class="ed-simple" title="Click the page itself to change it"><input type="checkbox" id="ed-simple"> Simple editing</label><span class="ed-sep"></span>
<button data-ed="bold" title="Bold (Ctrl+B)"><b>B</b></button><button data-ed="italic" title="Italic (Ctrl+I)"><i>I</i></button><button data-ed="link" title="Link to a page (Ctrl+K)">Link</button><button data-ed="para" data-only="simple" title="Add a paragraph">+ Text</button><button data-ed="h2" title="Section heading">H2</button><button data-ed="list" title="Bulleted list">• List</button><button data-ed="image" title="Insert images">Image</button><button data-ed="ref" data-only="source" title="Footnote">Ref</button><button data-ed="chars" title="Special characters">Ω</button><button data-ed="editwidget" data-only="source" title="Put the cursor in a widget and change it with its form">Edit widget</button><button data-ed="page" title="Title, description, picture, categories and quick facts">Page details</button><button data-ed="widget" class="ed-primary" title="Insert a widget">+ Widget</button>
<span class="grow"></span><button data-ed="undo" data-only="simple" title="Undo (Ctrl+Z)">Undo</button><div class="seg" id="ed-view" role="group" aria-label="Layout"><button data-view="split" class="on">Split</button><button data-view="source">Source</button><button data-view="preview">Preview</button></div></div>
<p class="ed-hint" data-only="simple">Click any text to type into it. Click a banner or widget to change it with its form, and the title or quick facts box for the page details. Anything else opens its text in place.</p>
<div class="ed-panes" data-view="split"><textarea id="ed-src" spellcheck="true" aria-label="Page source"></textarea><div class="ed-prev"><div class="ed-err" role="alert" hidden></div><article class="article ed-article"><div id="ed-out"></div></article></div></div>
<div class="ed-foot"><input id="ed-sum" placeholder="Edit summary: what did you change?" aria-label="Edit summary"><button data-ed="diff">Show changes</button><button data-ed="discard">Discard draft</button><button data-ed="publish" class="ed-primary">Save…</button></div>
</div>` }));

// data for the editor: page list, widgets' option lists, community templates, every static file
const walkFiles = (d, rel = '') => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walkFiles(path.join(d, e.name), `${rel}${e.name}/`) : [`${rel}${e.name}`]));
write('wiki-data.json', JSON.stringify({
  repo: REPO,
  pages: pages.map((p) => ({ title: p.title, aliases: p.aliases, categories: p.categories, description: p.description || '', file: p.file, image: p.image || '', color: p.color || '', cover_text: p.cover_text || '' })),
  yeboxes, navboxes, templates: [...templates.values()],
  files: fs.existsSync(path.join(ROOT, 'static')) ? walkFiles(path.join(ROOT, 'static')) : [],
}));
for (const [f, raw] of sources) write(`source/${f}`, raw);

// search / preview index
write('pages.json', JSON.stringify(pages.map((p) => ({ t: p.title, u: wikiUrl(p.title), d: p.description || '', x: p.excerpt, c: p.color || '', i: p.image || '', ct: p.cover_text || '', a: p.aliases, s: plain(Object.values(p.infobox || {}).join(' · ') + ' · ' + p.body).slice(0, 4000) }))));

fs.cpSync(path.join(ROOT, 'src'), path.join(OUT, 'assets'), { recursive: true });
fs.copyFileSync(path.join(ROOT, 'node_modules/marked/lib/marked.esm.js'), path.join(OUT, 'assets/marked.esm.js'));
if (fs.existsSync(path.join(ROOT, 'static'))) fs.cpSync(path.join(ROOT, 'static'), OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, '.nojekyll'), '');
console.log(`built ${pages.length} pages, ${cats.size} categories, ${wanted.size} wanted → ${path.relative(ROOT, OUT)}/`);
