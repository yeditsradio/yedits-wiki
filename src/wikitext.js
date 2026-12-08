// Wikitext -> HTML. Shared by build.mjs (Node) and the editor's live preview (src/editor.js),
// so a preview looks exactly like the published page and fails on the same mistakes.

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const slug = (t) => t.trim().replace(/&/g, 'and').replace(/:/g, '-').replace(/\s+/g, '_').replace(/[^\w\-().]/g, '');
export const key = (t) => t.trim().replace(/_/g, ' ').toLowerCase();
export const anchor = (s) => s.toLowerCase().replace(/<[^>]+>/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '');
export const unent = (s) => s.replace(/&(#39|quot|amp|lt|gt);/g, (_, e) => ({ '#39': "'", quot: '"', amp: '&', lt: '<', gt: '>' }[e]));
export const plain = (md) => md.replace(/\{\{[^}]*\}\}/g, '').replace(/\[\[([^\]|]+\|)?([^\]]+)\]\]/g, '$2').replace(/[*_`>#]/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\s+/g, ' ').trim();
export const fileFor = (title) => slug(title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.md';
const strip = (s) => plain(String(s).replace(/<[^>]+>/g, ''));

// ---------- safety: anyone in the Discord can edit, so user-written HTML is allowlisted ----------
const TAGS = new Set('a abbr b big blockquote br center code del details div em font h1 h2 h3 h4 h5 h6 hr i ins kbd li mark ol p pre q ref s small span strike strong sub summary sup table tbody td tfoot th thead tr tt u ul'.split(' '));
const decode = (s) => unent(String(s)).replace(/&#x([0-9a-f]+);?/gi, (_, h) => String.fromCodePoint(parseInt(h, 16) || 32)).replace(/&#(\d+);?/g, (_, d) => String.fromCodePoint(+d || 32));
// allowlist: http(s)/mailto, a path/anchor/query, or relative with no scheme-ish `:`/`&` before the first / ? #
const badUrl = (u) => { const x = decode(u).replace(/[\s\x00-\x1f]+/g, ''); return !/^(https?:|mailto:|[/#?.]|$)/i.test(x) && /[:&]/.test(x.split(/[/?#]/)[0]); };
const okStyle = (s) => !/url\s*\(|expression|javascript|@import|behavior|binding|[<>\\]/i.test(decode(s));
const ATTR_RE = /([a-zA-Z_:][\w:.-]*)\s*(?:=\s*("[^"]*"|'[^']*'|[^\s"'=<>`]+))?/g;
// User text -> only allowlisted tags, each rebuilt from parsed parts with safe attributes; any other `<` becomes text.
export function clean(s) {
  return String(s ?? '').replace(/<!--[\s\S]*?-->/g, '').replace(/<(\/?)([a-zA-Z][\w-]*)([^<>]*)>|</g, (m, close, tag, attrs = '') => {
    if (!tag || !TAGS.has(tag.toLowerCase())) return m.replace(/</g, '&lt;');
    tag = tag.toLowerCase();
    if (close) return `</${tag}>`;
    let out = '';
    for (const [, n, raw = ''] of attrs.matchAll(ATTR_RE)) {
      const name = n.toLowerCase(), v = raw.replace(/^["']|["']$/g, '');
      if (name === 'class' || name === 'title' || (name === 'style' && okStyle(v)) || (name === 'href' && tag === 'a' && /^(https?:|mailto:|\/|#)/i.test(decode(v).trim())) || ((name === 'colspan' || name === 'rowspan') && /^\d{1,2}$/.test(v)) || (name === 'color' && tag === 'font')) out += ` ${name}="${esc(decode(v))}"`;
      else if (name === 'open' && tag === 'details') out += ' open';
    }
    return `<${tag}${out}${/\/\s*$/.test(attrs) ? ' /' : ''}>`;
  });
}
// Final HTML -> no javascript:/data:/vbscript: in link or media URLs (Markdown links can produce them)
export const safeUrls = (html) => html.replace(/(\s(?:href|src|action|data-full|data-src)=")([^"]*)"/gi, (m, a, u) => (badUrl(u) ? `${a}#"` : m));
// colours go into style attributes: only real colour values
export const col = (c, d = '#6b6b6b') => (/^(#[0-9a-f]{3,8}|[a-z]{3,20}|(rgb|hsl)a?\([\d\s.,%deg/]+\))$/i.test(String(c || '').trim()) ? String(c).trim() : d);
const LINK_RE = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\](\w*)/g;

// Front matter: `key: value`, `key: [a, b]`, indented `  Key: value` lines build an object,
// repeated `dyk:` / `onthisday:` lines build arrays.
const LIST_KEYS = new Set(['dyk', 'onthisday']);
export function parseFront(src) {
  const m = src.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) return { meta: {}, body: src };
  const meta = {};
  let obj = null;
  for (const line of m[1].split('\n')) {
    if (!line.trim()) continue;
    const kv = line.match(/^(\s*)([^:]+):\s*(.*)$/);
    if (!kv) continue;
    const [, indent, k, raw] = kv;
    if (indent && obj) { obj[k.trim()] = raw.trim(); continue; }
    let v = raw.trim();
    if (v === '') { obj = meta[k] = {}; continue; }
    obj = null;
    if (/^\[.*\]$/.test(v)) v = v.slice(1, -1).split(',').map((x) => x.trim()).filter(Boolean);
    else if (v === 'true' || v === 'false') v = v === 'true';
    if (LIST_KEYS.has(k)) (meta[k] ||= []).push(v);
    else meta[k] = v;
  }
  for (const k in meta) if (meta[k] && typeof meta[k] === 'object' && !Array.isArray(meta[k]) && !Object.keys(meta[k]).length) meta[k] = '';
  return { meta, body: src.slice(m[0].length) };
}
export const pageFrom = (meta, body, file = '') => ({ ...meta, ...(meta.color ? { color: col(meta.color) } : {}), file, body, categories: [...(meta.categories || [])], related: meta.related || [], authors: meta.authors || [], aliases: meta.aliases || [] });

const BANNERS = {
  stub: ['stub', 'This article is a stub.', 'You can help the Yedits Wiki by expanding it.', 'Stubs'],
  example: ['example', 'This is an example page.', 'It shows the layout and templates; the text is placeholder until the community writes the real article.', 'Example pages'],
  unverified: ['warn', 'This article needs sources.', 'Claims here have not been checked. Add a link to a post, comp or message that backs them up.', 'Pages needing sources'],
  cleanup: ['warn', 'This article needs cleanup.', '', 'Pages needing cleanup'],
  disambig: ['example', 'This is a disambiguation page.', 'It lists pages that share a name. If a link sent you here, point that link straight at the right page.', 'Disambiguation pages'],
};

// Widget catalogue: drives the editor's "Insert widget" dialog and Special:Templates.
// Field k: digits = positional arg, otherwise key=value. ex = example value for docs.
const F = (k, label, ex = '', type = 'text', opts, ph = '') => ({ k, label, ex, type, opts, ph });
// preset text can be replaced; blank keeps the standard wording (shown as the placeholder)
const own = (k, label, std) => F(k, `${label} (blank keeps the standard text)`, '', 'text', null, std);
const banner = (id, desc) => ({ id, group: 'Notices', desc, fields: [own('title', 'Heading', BANNERS[id][1]), own('1', 'Text', BANNERS[id][2])] });
const GIGA = ['This article is a GIGASTUB.', 'It is barely an article. The Yedits Wiki needs you to expand it, urgently.'];
const NOTASTUB = 'This page is <b>not</b> a stub. This is all there is to know about this subject.';
const lines = (v) => String(v || '').split('\n').map((l) => l.trim()).filter(Boolean);
export const WIDGETS = [
  banner('stub', 'Stub banner. Adds the page to Stubs.'),
  { id: 'gigastub', group: 'Notices', desc: 'The big, loud stub banner.', fields: [own('title', 'Heading', GIGA[0]), own('1', 'Text', GIGA[1])] },
  { id: 'notastub', group: 'Notices', desc: '"This page is not a stub" line.', fields: [own('1', 'Text', NOTASTUB.replace(/<\/?b>/g, ''))] },
  banner('example', 'Marks placeholder text.'),
  banner('unverified', '"Needs sources" banner.'),
  banner('cleanup', '"Needs cleanup" banner.'),
  banner('disambig', 'Disambiguation page notice.'),
  { id: 'main', group: 'Notices', desc: '"Main article:" hatnote.', fields: [F('1', 'Page', 'Yedits', 'page')] },
  { id: 'about', group: 'Notices', desc: '"This article is about…" hatnote.', fields: [F('1', 'This page is about', 'the placeholder topic'), F('2', 'For', 'something else'), F('3', 'see page', 'Help:Editing', 'page')] },
  { id: 'yebox', group: 'Banners', label: 'Yebox (preset)', desc: 'Image banner from a preset in content/_yeboxes.json.', fields: [F('1', 'Preset', 'goated', 'select', 'yeboxes'), F('title', 'Title (blank keeps the preset’s)'), F('sub', 'Subtitle (blank keeps the preset’s)'), F('song', 'Song(s), optional: one plays at random', '', 'audio')] },
  { id: 'yebox-custom', name: 'yebox', group: 'Banners', label: 'Yebox (custom)', desc: 'Your own image banner, with a play button if a song is set.', fields: [F('title', 'Title', 'Placeholder banner title'), F('sub', 'Subtitle', 'Placeholder subtitle'), F('from', 'Colour from', '#8c3b2a', 'color'), F('to', 'Colour to', '#3a1a12', 'color'), F('song', 'Song(s), optional: one plays at random', '', 'audio')] },
  { id: 'userbox', group: 'Banners', desc: 'Userbox for user pages.', fields: [F('1', 'Code', 'YE'), F('2', 'Text', 'This user is a placeholder.'), F('3', 'Colour', '#8c3b2a', 'color')] },
  { id: 'audio', group: 'Music & media', desc: 'Music square: a small looping play button for one song.', fields: [F('1', 'Song', 'audio/placeholder-1.mp3', 'audio'), F('2', 'Label', 'Placeholder track')] },
  { id: 'gallery', group: 'Music & media', block: true, desc: 'Image grid with a full-screen viewer.', fields: [F('items', 'One image per line: file | caption', 'images/placeholder/1.svg | Placeholder caption\nimages/placeholder/2.svg | Placeholder caption', 'images')], snip: (v) => `:::gallery\n${lines(v.items).join('\n')}\n:::` },
  { id: 'youtube', group: 'Music & media', desc: 'YouTube video (privacy-enhanced embed).', fields: [F('1', 'Video URL or ID', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ')] },
  { id: 'tiktok', group: 'Music & media', desc: 'TikTok video embed.', fields: [F('1', 'Video URL or ID', 'https://www.tiktok.com/@account/video/7300000000000000000')] },
  { id: 'video', group: 'Music & media', desc: 'Video file from static/ (MP4 or WebM).', fields: [F('1', 'Video file', 'videos/clip.mp4')] },
  { id: 'rainbow', group: 'Text effects', desc: 'Rainbow text.', fields: [F('1', 'Text', 'rainbow text')] },
  { id: 'glow', group: 'Text effects', desc: 'Glowing text.', fields: [F('1', 'Text', 'glowing text'), F('2', 'Glow colour', '#ffd84a', 'color')] },
  { id: 'shake', group: 'Text effects', desc: 'Shaking text.', fields: [F('1', 'Text', 'shaking text')] },
  { id: 'spoiler', group: 'Text effects', desc: 'Blurred until clicked.', fields: [F('1', 'Text', 'placeholder spoiler')] },
  { id: 'color', group: 'Text effects', desc: 'Coloured text.', fields: [F('1', 'Text', 'coloured text'), F('2', 'Colour', '#8c3b2a', 'color')] },
  { id: 'tooltip', group: 'Text effects', desc: 'Hover note.', fields: [F('1', 'Text', 'hover me'), F('2', 'Tip', 'placeholder note')] },
  { id: 'greentext', group: 'Text effects', desc: '>greentext', fields: [F('1', 'Text', 'placeholder line')] },
  { id: 'says', group: 'Text effects', desc: 'Greentext line with an avatar.', fields: [F('1', 'Name', 'Anon'), F('2', 'Text', 'placeholder comment'), F('color', 'Avatar colour', '#6b6b6b', 'color')] },
  { id: 'ref', group: 'Layout', label: 'Footnote', desc: 'Numbered footnote. The list appears under References.', fields: [F('text', 'Source', 'Placeholder source: a link or post.')], snip: (v) => `<ref>${v.text || ''}</ref>` },
  { id: 'reflist', group: 'Layout', desc: 'Put the footnote list here instead of at the end.', fields: [] },
  { id: 'quote', group: 'Layout', desc: 'Pull quote.', fields: [F('1', 'Quote', 'Placeholder quote.'), F('2', 'Who', 'Placeholder Person')] },
  { id: 'quotes', group: 'Layout', block: true, label: 'Quote rotator', desc: 'Quotes that rotate with prev/next buttons.', fields: [F('items', 'One per line: quote — who', 'Placeholder quote one — Anon\nPlaceholder quote two — Placeholder Person')], snip: (v) => `:::quotes\n${lines(v.items).map((l) => '> ' + l.replace(/^>\s*/, '')).join('\n')}\n:::` },
  { id: 'tabs', group: 'Layout', block: true, desc: 'Tabbed panels.', fields: [F('items', 'Tab names, one per line', 'Tab one\nTab two')], snip: (v) => `:::tabs\n${lines(v.items).map((t) => `::tab ${t}\nContent for ${t}.\n`).join('')}:::` },
  { id: 'timeline', group: 'Layout', block: true, desc: 'Vertical timeline.', fields: [F('items', 'One per line: date | event', '20XX | Placeholder event\n20XX | Another placeholder event')], snip: (v) => `:::timeline\n${lines(v.items).join('\n')}\n:::` },
  { id: 'faq', group: 'Layout', block: true, label: 'Questions', desc: 'Expandable questions and answers.', fields: [F('items', 'One per line: question | answer', 'Placeholder question? | Placeholder answer.')], snip: (v) => `:::faq\n${lines(v.items).join('\n')}\n:::` },
  { id: 'poem', group: 'Layout', block: true, desc: 'Keeps your line breaks (lyrics, poems).', fields: [F('items', 'Text', 'line one\nline two', 'textarea')], snip: (v) => `:::poem\n${v.items || ''}\n:::` },
  { id: 'random', group: 'Layout', block: true, label: 'Random pick', desc: 'Shows one of several variants at random on each visit.', fields: [F('items', 'Variants, one per line', 'Placeholder fact A\nPlaceholder fact B')], snip: (v) => `:::random\n${lines(v.items).join('\n---\n')}\n:::` },
  { id: 'poll', group: 'Layout', block: true, desc: 'Poll. Each vote is remembered on the voter’s own device; there is no shared tally.', fields: [F('q', 'Question', 'Placeholder question?'), F('items', 'Options, one per line', 'Option one\nOption two')], snip: (v) => `:::poll ${v.q || 'Question?'}\n${lines(v.items).join('\n')}\n:::` },
  { id: 'pagelist', group: 'Lists', desc: 'Automatic list of pages in a category.', fields: [F('1', 'Category', 'Yedits Wiki', 'cat'), F('limit', 'Max pages', '4'), F('style', 'Style (list or cards)', 'list', 'select', ['list', 'cards'])] },
  { id: 'createbox', group: 'Lists', desc: 'A box readers can type a title into to start a new page.', fields: [own('hint', 'Hint in the box', 'Title of the new page'), own('button', 'Button', 'Create page')] },
  { id: 'navbox', group: 'Lists', desc: 'Navigation box at the bottom of the page.', fields: [F('1', 'Navbox', 'Yedits', 'select', 'navboxes')] },
  { id: 'effect', group: 'Page', desc: 'Page-wide effect. Readers can turn effects off.', fields: [F('1', 'Effect', 'snow', 'select', ['snow', 'crt'])] },
];
export function widgetSnippet(w, v) {
  if (w.snip) return w.snip(v);
  const parts = [w.name || w.id];
  const pos = w.fields.filter((f) => /^\d+$/.test(f.k)).map((f) => v[f.k] ?? '');
  while (pos.length && !pos.at(-1)) pos.pop();
  parts.push(...pos, ...w.fields.filter((f) => !/^\d+$/.test(f.k) && v[f.k]).map((f) => `${f.k}=${v[f.k]}`));
  return `{{${parts.join('|')}}}`;
}
// Editor support. Top-level blocks of a page body as [{start, end}] offsets: blank lines separate them,
// except inside ``` / ::: fences or an unclosed {{ }}; a line that is a single block widget is its own block.
export const BLOCK_TPL = /^\{\{\s*(gigastub|notastub|stub|example|unverified|cleanup|disambig|yebox|quote|navbox|says|youtube|tiktok|video|pagelist|createbox|reflist|main|about|effect|userbox)\b/i;
const depthOf = (s) => (s.match(/\{\{/g) || []).length - (s.match(/\}\}/g) || []).length;
export function splitBlocks(body) {
  const out = []; let cur = null, fence = '', depth = 0, pos = 0;
  const flush = () => { if (cur) out.push(cur); cur = null; };
  for (const line of body.split('\n')) {
    const t = line.trim(), free = !fence && depth === 0;
    const solo = free && BLOCK_TPL.test(t) && t.endsWith('}}') && depthOf(t) === 0;
    if (free && (!t || solo)) flush();
    if (t) { cur ||= { start: pos }; cur.end = pos + line.length; }
    if (fence) { if (t === fence) fence = ''; }
    else if (t.startsWith('```')) fence = '```';
    else if (/^:::\w/.test(t)) fence = ':::';
    else depth = Math.max(0, depth + depthOf(line));
    if (solo) flush();
    pos += line.length + 1;
  }
  flush();
  return out;
}
// the innermost {{widget}} or :::block::: around a cursor position, as {start, end}
export function widgetAt(text, pos) {
  const stack = []; let best = null;
  for (let i = 0; i < text.length - 1; i++) {
    const two = text.slice(i, i + 2);
    if (two === '{{') { stack.push(i); i++; }
    else if (two === '}}' && stack.length) { const s = stack.pop(); if (s <= pos && pos <= i + 2 && (!best || s > best.start)) best = { start: s, end: i + 2 }; i++; }
  }
  if (best) return best;
  for (const m of text.matchAll(/^:::\w[^\n]*\n[\s\S]*?^:::$/gm)) if (pos >= m.index && pos <= m.index + m[0].length) return { start: m.index, end: m.index + m[0].length };
  return null;
}
// split on | outside nested {{ }} and [[ ]]
const topSplit = (s) => { const out = ['']; let d = 0; for (let i = 0; i < s.length; i++) { const two = s.slice(i, i + 2); if (two === '{{' || two === '[[') { d++; out[out.length - 1] += two; i++; } else if ((two === '}}' || two === ']]') && d) { d--; out[out.length - 1] += two; i++; } else if (s[i] === '|' && !d) out.push(''); else out[out.length - 1] += s[i]; } return out; };
const wholeTpl = (s) => { let d = 0; for (let i = 0; i < s.length - 1; i++) { const two = s.slice(i, i + 2); if (two === '{{') { d++; i++; } else if (two === '}}') { d--; i++; if (!d && i < s.length - 1) return false; } } return d === 0; };
// Widget source back into its form: { w, vals, extra } (extra = parameters the form has no box for, kept as they are), or null.
export function readWidget(src, { yeboxes = {}, community = [] } = {}) {
  const s = src.trim();
  const blk = s.match(/^:::(\w+)(?:[ \t]+([^\n]*))?\n([\s\S]*?)\n?:::$/);
  if (blk) {
    const [, id, arg = '', inner] = blk; const w = WIDGETS.find((x) => x.id === id && x.snip);
    if (!w || id === 'tabs') return null;
    if (id === 'random') { const vs = inner.split(/^---$/m).map((v) => v.trim()); return vs.some((v) => v.includes('\n')) ? null : { w, vals: { items: vs.join('\n') }, extra: [] }; }
    if (id === 'quotes') return { w, vals: { items: lines(inner).map((l) => l.replace(/^>\s*/, '')).join('\n') }, extra: [] };
    return { w, vals: { items: inner, q: arg.trim() }, extra: [] };
  }
  if (!/^\{\{[\s\S]*\}\}$/.test(s) || !wholeTpl(s)) return null;
  const parts = topSplit(s.slice(2, -2)); const name = parts.shift().trim(); const lname = name.toLowerCase();
  const args = [], named = {};
  for (const a of parts) { const kv = a.match(/^\s*([a-z_]+)\s*=([\s\S]*)$/); if (kv) named[kv[1]] = kv[2].trim(); else args.push(a.trim()); }
  let w;
  if (lname === 'yebox' && !(args[0] && yeboxes[args[0]])) { w = WIDGETS.find((x) => x.id === 'yebox-custom'); if (args[0]) { named.title ??= args[0]; args.shift(); } }
  else w = WIDGETS.find((x) => !x.snip && (x.name || x.id) === lname) || community.find((x) => key(x.id) === lname);
  if (!w) return null;
  const vals = {}, pos = w.fields.filter((f) => /^\d+$/.test(f.k)).length;
  for (const f of w.fields) vals[f.k] = (/^\d+$/.test(f.k) ? args[f.k - 1] : named[f.k]) ?? '';
  const extra = [...args.slice(pos), ...Object.entries(named).filter(([k]) => !w.fields.some((f) => f.k === k)).map(([k, v]) => `${k}=${v}`)];
  return { w, vals, extra };
}
export const withExtra = (snip, extra = []) => (extra.length && snip.endsWith('}}') ? `${snip.slice(0, -2)}|${extra.join('|')}}}` : snip);
// parameters a user template reads: {{{1}}}, {{{name|default}}}
export const templateParams = (body) => [...new Set([...body.matchAll(/\{\{\{([^{}|]+)/g)].map((m) => m[1].trim()))];

/**
 * ctx: { BASE, marked, pages, yeboxes, navboxes, templates: Map(key -> {title, body}),
 *        fileExists(path) -> bool, onLink?(from, title, page|null), onFile?(path, page), editLinks? }
 */
export function createWiki(ctx) {
  const { BASE, marked } = ctx;
  const byKey = new Map();
  for (const p of ctx.pages) for (const t of [p.title, ...(p.aliases || [])]) {
    if (byKey.has(key(t))) throw new Error(`duplicate title/alias: ${t}`);
    byKey.set(key(t), p);
  }
  const find = (t) => byKey.get(key(t));
  const wikiUrl = (t, hash = '') => `${BASE}wiki/${slug(t)}/${hash ? '#' + hash : ''}`;
  const catUrl = (c) => `${BASE}category/${slug(c)}/`;
  const editUrl = (t, sec = '') => `${BASE}special/edit/?page=${encodeURIComponent(t)}${sec ? '#sec=' + sec : ''}`;
  const fileUrl = (f) => `${BASE}file/${slug(f.split('/').pop())}/`;
  const src = (f) => (/^https?:/.test(f) ? f : BASE + f.replace(/^\//, ''));

  function link(target, label, from) {
    const [t, hash = ''] = target.split('#');
    if (/^special:/i.test(t)) return `<a href="${BASE}special/${t.slice(8).trim().replace(/([a-z])([A-Z])/g, '$1-$2').replace(/\s+/g, '-').toLowerCase()}/">${esc(label)}</a>`;
    const p = t ? find(t) : from;
    ctx.onLink?.(from, t, t ? p : from);
    if (!p) return `<a class="wl new" data-new="${esc(t)}" href="${editUrl(t)}" title="${esc(t)} (page does not exist; click to create it)">${esc(label)}</a>`;
    return `<a class="wl" data-page="${esc(p.title)}" href="${wikiUrl(p.title, hash && anchor(hash))}">${esc(label)}</a>`;
  }
  const links = (s, from) => s.replace(LINK_RE, (_, t, l, tail) => link(t.trim(), (l || t).trim() + tail, from));
  const inline = (s, from) => safeUrls(marked.parseInline(links(clean(s), from)));
  const addCat = (page, c) => { if (!page.categories.includes(c)) page.categories.push(c); };

  // "music square": inline play button; app.js plays it through the one shared player dock.
  // A banner's song= may list several ("a.mp3, b.mp3"): app.js picks one at random on each page load.
  // A music square takes one song.
  const songs = (f) => (Array.isArray(f) ? f : String(f || '').split(',')).map((x) => x.trim()).filter(Boolean);
  function sq(file, label = '', cover = '', page = {}, shuffle = false) {
    const list = songs(file);
    if (!list.length) throw new Error(`${page.file || page.title || ''}: a sound widget needs at least one audio file`);
    if (list.length > 1 && !shuffle) throw new Error(`${page.file || page.title || ''}: a music square takes one song; to shuffle several, give a banner song=`);
    for (const f of list) if (!/^https?:/.test(f) && !ctx.fileExists(f)) throw new Error(`${page.file || page.title || ''}: audio not found: static/${f}`);
    const urls = list.map(src);
    return `<button class="sq" data-src="${esc(urls[0])}"${urls.length > 1 ? ` data-srcs="${esc(JSON.stringify(urls))}"` : ''} data-label="${esc(label)}" data-cover="${esc(cover)}" aria-label="Play ${esc(label || 'audio')}"><span class="sq-ico"></span></button>`;
  }

  function useFile(f, page) {
    if (/^https?:/.test(f)) return f;
    if (!ctx.fileExists(f)) throw new Error(`${page.file || page.title}: image not found: static/${f}`);
    ctx.onFile?.(f, page);
    return BASE + f;
  }

  function yebox(o, page) {
    const btn = o.song ? sq(o.song, o.song_title || strip(o.title), o.from, page, true) : '';
    if (o.category) addCat(page, o.category);
    return `\n\n<div class="yebox" style="--a:${esc(col(o.from, '#333'))};--b:${esc(col(o.to, '#111'))}">${o.image ? `<div class="yb-img"><img src="${esc(src(o.image))}" alt=""></div>` : ''}<div class="yb-text"><b>${o.title}</b>${o.sub ? `<span>${o.sub}</span>` : ''}</div>${btn}</div>\n\n`;
  }

  const cover = (p, cls = 'cover') => p.image
    ? `<div class="${cls}"><img src="${esc(src(p.image))}" alt=""></div>`
    : `<div class="${cls} gen" style="--c:${esc(p.color || '#6b6b6b')}"><span>${esc(p.cover_text || p.title.replace(/ era$/, ''))}</span></div>`;
  const card = (p) => `<a class="card" href="${wikiUrl(p.title)}">${cover(p, 'card-cover')}<div class="card-body"><b>${esc(p.title)}</b><span>${esc(p.description || '')}</span></div></a>`;

  function template(name, rawArgs, page) {
    name = name.trim().toLowerCase();
    if (name.startsWith('#if:')) return name.slice(4).trim() ? (rawArgs[0] ?? '').trim() : (rawArgs[1] ?? '').trim();
    const args = [], named = {};
    for (const a of rawArgs.map((x) => x.trim())) { const m = a.match(/^\s*([a-z_]+)\s*=([\s\S]*)$/); if (m) named[m[1]] = m[2].trim(); else args.push(a); }
    const block = (html) => `\n\n${html}\n\n`;
    switch (name) {
      case 'gigastub': addCat(page, 'Stubs'); return block(`<div class="gigastub"><div class="gs-big">STUB</div><div><b>${named.title || GIGA[0]}</b><span>${args[0] || GIGA[1]}</span></div></div>`);
      case 'notastub': return block(`<p class="notastub"><span class="ns-ico">✓</span><i>${args[0] || NOTASTUB}</i></p>`);
      case 'yebox':
        if (args[0] && ctx.yeboxes[args[0]]) return yebox({ ...ctx.yeboxes[args[0]], ...named }, page);
        if (!named.title && !args[0]) throw new Error(`${page.file || page.title}: {{yebox}} needs a preset or title=`);
        return yebox({ title: args[0], ...named }, page);
      case 'audio': return sq(args[0], args[1] || '', named.color || page.color || '', page) + (args[1] ? ` <span class="sq-label">${args[1]}</span>` : '');
      case 'youtube': {
        const id = (String(args[0]).match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([\w-]{11})/) || [])[1] || args[0];
        if (!/^[\w-]{11}$/.test(id || '')) throw new Error(`${page.file || page.title}: {{youtube}} needs a video URL or 11-character ID`);
        return block(`<div class="embed"><iframe src="https://www.youtube-nocookie.com/embed/${id}" title="YouTube video" loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>`);
      }
      case 'tiktok': {
        const id = (String(args[0]).match(/video\/(\d+)/) || [])[1] || args[0];
        if (!/^\d{8,25}$/.test(id || '')) throw new Error(`${page.file || page.title}: {{tiktok}} needs a video URL or numeric ID`);
        return block(`<div class="embed tiktok"><iframe src="https://www.tiktok.com/player/v1/${id}" title="TikTok video" loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>`);
      }
      case 'video':
        if (!/^https?:/.test(args[0]) && !ctx.fileExists(args[0])) throw new Error(`${page.file || page.title}: video not found: static/${args[0]}`);
        return block(`<video class="video" controls preload="metadata" src="${esc(src(args[0]))}"></video>`);
      case 'rainbow': return `<span class="fx-rainbow">${args[0]}</span>`;
      case 'glow': return `<span class="fx-glow" style="--g:${esc(col(args[1], '#ffd84a'))}">${args[0]}</span>`;
      case 'shake': return `<span class="fx-shake">${[...String(args[0]).replace(/<[^>]+>/g, '')].map((c) => `<i>${c === ' ' ? '&nbsp;' : esc(c)}</i>`).join('')}</span>`;
      case 'spoiler': return `<span class="fx-spoiler" tabindex="0" title="Click to reveal">${args[0]}</span>`;
      case 'color': return `<span style="color:${esc(col(args[1], 'inherit'))}">${args[0]}</span>`;
      case 'tooltip': return `<span class="fx-tip" tabindex="0" data-tip="${esc(args[1] || '')}">${args[0]}</span>`;
      case 'greentext': return `<span class="greentext">&gt;${String(args[0]).replace(/^(&gt;|>)/, '')}</span>`;
      case 'says': return block(`<div class="says"><span class="av" style="--c:${esc(col(named.color))}">${esc((args[0] || '?')[0].toUpperCase())}</span><span><b>${esc(args[0])}</b> <span class="greentext">&gt;${(args[1] || '').replace(/^(&gt;|>)/, '')}</span></span></div>`);
      case 'effect': page.effect = args[0]; return '';
      case 'userbox': return `<div class="userbox" style="--c:${esc(col(args[2], '#555'))}"><b>${esc(args[0])}</b><span>${args[1] || ''}</span></div>`;
      case 'about': return `\n<div class="hatnote">This article is about ${args[0]}. For ${args[1]}, see ${link(args[2], args[2], page)}.</div>\n`;
      case 'main': return `\n<div class="hatnote">Main article: ${link(args[0], args[0], page)}</div>\n`;
      case 'quote': return `\n<figure class="quotebox"><blockquote>${args[0]}</blockquote>${args[1] ? `<figcaption>${args[1]}</figcaption>` : ''}</figure>\n`;
      case 'reflist': return '\n\n@@REFLIST@@\n\n';
      case 'createbox': return block(`<form class="createbox" action="${BASE}special/edit/"><input name="page" placeholder="${esc(strip(named.hint || 'Title of the new page'))}" required aria-label="New page title"><button>${named.button || 'Create page'}</button></form>`);
      case 'pagelist': {
        // ponytail: sees front-matter categories plus any added by pages rendered earlier; banner-added ones on later pages are missed
        const list = ctx.pages.filter((p) => p.categories.includes(args[0]) && p !== page).sort((a, b) => a.title.localeCompare(b.title)).slice(0, +named.limit || 50);
        if (named.style === 'cards') return block(`<div class="cards">${list.map(card).join('')}</div>`);
        return block(`<ul class="pagelist">${list.map((p) => `<li>${link(p.title, p.title, page)}${p.description ? ` <span class="muted">: ${esc(p.description)}</span>` : ''}</li>`).join('') || '<li class="muted">No pages in this category yet.</li>'}</ul>`);
      }
      case 'navbox':
        if (!ctx.navboxes[args[0]]) throw new Error(`${page.file || page.title}: unknown navbox ${args[0]}`);
        page.navboxes = [...(page.navboxes || []), args[0]];
        return '';
    }
    if (BANNERS[name]) {
      const [kind, head, text, cat] = BANNERS[name];
      addCat(page, cat);
      return `\n\n<div class="banner banner-${kind}"><span class="banner-icon"></span><div><b>${named.title || head}</b> ${args[0] || text}</div></div>\n`;
    }
    // community templates: Template:Name pages, with {{{1}}} / {{{name|default}}} parameters
    const ut = ctx.templates?.get(key(name));
    if (ut) return links(clean(ut.body.trim().replace(/\{\{\{([^{}|]+)(?:\|([^{}]*))?\}\}\}/g, (_, k, d) => { k = k.trim(); return (/^\d+$/.test(k) ? args[k - 1] : named[k]) ?? d ?? ''; })), page); // clean after filling in: an argument can't break out of an attribute
    throw new Error(`${page.file || page.title}: unknown template {{${name}}}`);
  }

  function gallery(inner, page) {
    const items = lines(inner).map((l) => {
      const [f, ...cap] = l.split('|'); const caption = cap.join('|').trim(); const file = f.trim();
      const s = useFile(file, page); const alt = esc(strip(caption));
      return `<figure class="g-item"><button class="g-thumb" data-full="${esc(s)}" data-file="${esc(/^https?:/.test(file) ? '' : fileUrl(file))}" aria-label="View ${alt || 'image'}"><img loading="lazy" src="${esc(s)}" alt="${alt}"></button>${caption ? `<figcaption>${marked.parseInline(caption)}</figcaption>` : ''}</figure>`;
    });
    return `\n\n<div class="gallery">${items.join('')}</div>\n\n`;
  }
  // :::name [arg]\n ... \n:::  blocks, in this order (tabs last so they can hold the others)
  const BLOCKS = {
    gallery: (inner, page) => gallery(inner, page),
    poem: (inner) => `\n\n<div class="poem">${inner.trim().split('\n').map((l) => marked.parseInline(l)).join('<br>')}</div>\n\n`,
    timeline: (inner) => `\n\n<ol class="timeline">${lines(inner).map((l) => { const [d, ...t] = l.split('|'); return `<li><time>${esc(d.trim())}</time><div>${marked.parseInline(t.join('|').trim())}</div></li>`; }).join('')}</ol>\n\n`,
    faq: (inner) => `\n\n<div class="faq">${lines(inner).map((l) => { const [q, ...a] = l.split('|'); return `<details><summary>${marked.parseInline(q.trim())}</summary><div>${marked.parseInline(a.join('|').trim())}</div></details>`; }).join('')}</div>\n\n`,
    random: (inner) => `\n<div class="rand">\n\n${inner.split(/^---$/m).map((v) => `<div class="rand-item">\n\n${v.trim()}\n\n</div>`).join('\n\n')}\n\n</div>\n`,
    poll: (inner, page, q) => `\n\n<form class="poll" data-poll="${esc(slug(page.title) + ':' + anchor(q || 'poll'))}"><b>${marked.parseInline(q || 'Poll')}</b>${lines(inner).map((o, i) => `<button type="button" data-i="${i}">${marked.parseInline(o.replace(/^[-*]\s*/, ''))}</button>`).join('')}<small class="poll-note">Your vote is remembered on this device.</small></form>\n\n`,
    quotes: (inner) => `\n<figure class="qrot">${inner.split('\n').filter((l) => l.startsWith('>')).map((l) => { const [q, who] = l.slice(1).split(/\s+—\s+/); return `<div class="q"><blockquote>${marked.parseInline(q.trim())}</blockquote>${who ? `<figcaption>${marked.parseInline(who.trim())}</figcaption>` : ''}</div>`; }).join('')}<div class="qnav"><button data-q="-1">‹ Previous quote</button><span></span><button data-q="1">Next quote ›</button></div></figure>\n`,
    tabs: (inner) => `\n<div class="tabbox">\n\n${inner.split(/^::tab\s+/m).filter((t) => t.trim()).map((t) => { const [label, ...rest] = t.split('\n'); return `<div class="tabpanel" data-tab="${esc(label.trim())}">\n\n${rest.join('\n')}\n\n</div>`; }).join('\n\n')}\n\n</div>\n`,
  };

  function render(page) {
    if (page.image && !/^https?:/.test(page.image)) useFile(page.image, page);
    // protect code from link/template expansion (and table pipes)
    const code = [];
    const stash = (html) => `@@CODE${code.push(html) - 1}@@`;
    let md = links(clean(page.body
      .replace(/^```[^\n]*\n([\s\S]*?)^```$/gm, (_, c) => stash(`<pre><code>${esc(c)}</code></pre>`))
      .replace(/`([^`\n]+)`/g, (_, c) => stash(`<code>${esc(c)}</code>`))), page);
    for (const [name, fn] of Object.entries(BLOCKS)) md = md.replace(new RegExp(`^:::${name}(?:[ \\t]+([^\\n]*))?\\n([\\s\\S]*?)^:::$`, 'gm'), (_, arg, inner) => fn(inner, page, arg?.trim()));
    // templates: innermost first, so {{spoiler|{{rainbow|x}}}} works
    for (let n = 0; /\{\{[^{}]+\}\}/.test(md); n++) {
      if (n > 40) throw new Error(`${page.file || page.title}: templates nest too deep (a template that calls itself?)`);
      md = md.replace(/\{\{([^{}]+)\}\}/g, (_, inner) => { const [nm, ...a] = inner.split('|'); return template(nm, a, page); });
    }
    // footnotes: <ref>source</ref> -> [n], listed under References (or wherever {{reflist}} sits)
    const refs = [];
    md = md.replace(/<ref>([\s\S]*?)<\/ref>/g, (_, t) => { const n = refs.push(t.trim()); return `<sup class="ref" id="ref-${n}"><a href="#cite-${n}" data-tip="${esc(strip(t))}">[${n}]</a></sup>`; });
    if (refs.length && !md.includes('@@REFLIST@@')) md += '\n\n## References\n\n@@REFLIST@@\n';

    const toc = [];
    const renderer = new marked.Renderer();
    renderer.heading = function ({ tokens, depth }) {
      const text = this.parser.parseInline(tokens);
      const id = anchor(text);
      if (depth <= 3) toc.push({ depth, text: text.replace(/<[^>]+>/g, ''), id });
      return `<h${depth} id="${id}">${text}</h${depth}>\n`;
    };
    const refList = `<ol class="refs">${refs.map((t, i) => `<li id="cite-${i + 1}"><a href="#ref-${i + 1}" aria-label="Back to text">↑</a> ${marked.parseInline(t)}</li>`).join('')}</ol>`;
    let html = marked.parse(md, { renderer }).replace(/<p>(@@CODE\d+@@)<\/p>/g, '$1').replace(/@@CODE(\d+)@@/g, (_, i) => code[i]).replace(/<p>@@REFLIST@@<\/p>|@@REFLIST@@/, refList);

    // wrap each h2 and its content in a collapsible section
    const parts = html.split(/(?=<h2 id=)/);
    const lead = parts.shift();
    html = `<div class="lead">${lead}</div>` + parts.map((s) => {
      const [, id, text, rest] = s.match(/^<h2 id="([^"]*)">([\s\S]*?)<\/h2>\n?([\s\S]*)$/);
      return `<section class="sec" id="sec-${id}"><h2 id="${id}"><button class="sec-toggle" aria-label="Collapse section" aria-expanded="true"></button>${text}${ctx.editLinks && page.file ? `<a class="sec-edit" href="${editUrl(page.title, id)}" aria-label="Edit section: ${esc(unent(text.replace(/<[^>]+>/g, '')))}">edit</a>` : ''}</h2><div class="sec-body">${rest}</div></section>`;
    }).join('');
    const firstPara = ((lead.match(/<p>([\s\S]*?)<\/p>/) || [])[1] || '').replace(/<sup class="ref"[\s\S]*?<\/sup>/g, '');
    html = safeUrls(html);
    return { html, toc, excerpt: plain(unent(firstPara.replace(/<[^>]+>/g, ''))).slice(0, 320) };
  }

  function renderNavbox(name, page) {
    const nb = ctx.navboxes[name];
    const rows = nb.groups.map(([g, items]) => `<tr><th>${esc(g)}</th><td>${items.map((t) => (key(t) === key(page.title) ? `<b>${esc(t)}</b>` : link(t, t, page))).join('<span class="dot"> · </span>')}</td></tr>`).join('');
    return `<details class="navbox" open${nb.color ? ` style="--nb:${esc(nb.color)}"` : ''}><summary><span class="vte">v · t · e</span>${esc(nb.title)}</summary><table>${rows}</table></details>`;
  }

  function infobox(p) {
    if (!p.infobox) return '';
    const rows = Object.entries(p.infobox).map(([k, v]) => `<tr><th>${esc(k)}</th><td>${inline(String(v), p)}</td></tr>`).join('');
    const sum = Object.values(p.infobox).slice(0, 2).map((v) => plain(v)).join(', ');
    return `<aside class="infobox" style="--c:${esc(p.color || '#6b6b6b')}">${cover(p, 'ib-cover')}<details open><summary><b>Quick facts</b> <span class="ib-sum">${esc(p.infobox_type || '')}${p.infobox_type && sum ? ' · ' : ''}${esc(sum)}</span></summary><table>${rows}</table></details></aside>`;
  }

  return { find, link, inline, render, renderNavbox, infobox, cover, card, sq, wikiUrl, catUrl, editUrl, fileUrl };
}
