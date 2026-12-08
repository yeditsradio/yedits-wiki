// Smoke check: build, then assert every page rendered cleanly.  node check.mjs
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import assert from 'node:assert/strict';

execSync('node build.mjs', { stdio: 'inherit', env: { ...process.env, STRICT: '1' } });
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]));
const html = walk('dist').filter((f) => f.endsWith('.html'));
for (const f of html) {
  const s = fs.readFileSync(f, 'utf8').replace(/<script[\s\S]*?<\/script>|<pre>[\s\S]*?<\/pre>|<code>[\s\S]*?<\/code>|data-[a-z]+='[^']*'/g, '');
  assert(!/\[\[|\]\]/.test(s), `${f}: unrendered [[link]]`);
  assert(!/\{\{|\}\}/.test(s), `${f}: unrendered {{template}}`);
  assert(!/@@CODE\d+@@/.test(s), `${f}: code placeholder leaked`);
  assert(!/&amp;(#39|quot|amp);/.test(s), `${f}: double-escaped entity`);
}
const pages = JSON.parse(fs.readFileSync('dist/pages.json', 'utf8'));
for (const p of pages) assert(fs.existsSync(`dist${p.u}index.html`), `missing ${p.u}`);
const read = (f) => fs.readFileSync(f, 'utf8');
const ex = read('dist/wiki/Yedits/index.html');
const count = (re) => (ex.match(re) || []).length;
assert(ex.includes('class="infobox"'), 'infobox');
assert(read('dist/wiki/Example_page/index.html').includes('/wiki/Yedits/'), 'alias redirect');
assert.equal(count(/class="g-item"/g), 6, 'gallery');
assert(ex.includes('Edit by <a class="wl" data-page="User:PlaceholderEditor"') || ex.includes('Edit by <a class="wl new"'), 'community template expands with links and #if');
assert(ex.includes('id="cite-1"') && ex.includes('href="#cite-1"'), 'footnotes');
for (const cls of ['timeline', 'faq', 'poem', 'rand', 'poll', 'qrot', 'tabbox', 'embed', 'embed tiktok', 'video', 'pagelist|cards', 'createbox', 'gigastub', 'notastub', 'userbox', 'says', 'fx-rainbow', 'fx-glow', 'fx-shake', 'fx-spoiler', 'fx-tip', 'greentext', 'quotebox', 'hatnote', 'yebox', 'navbox', 'sec-edit', 'banner banner-warn'])
  assert(new RegExp(`class="(${cls})"`).test(ex), `example page is missing .${cls}`);
assert(/data-srcs="\[/.test(ex), 'multi-song sound widget');
assert(!ex.includes('data-effect='), 'example page has no page effect');
assert(read('dist/wiki/Yedits/index.html').includes('/special/edit/?page=Talk%3AYedits'), 'missing talk page links to editor');
assert(fs.existsSync('dist/file/cover.svg/index.html'), 'file page');
for (const f of ['special/edit/index.html', 'special/templates/index.html', 'special/special-pages/index.html', 'special/statistics/index.html', 'special/orphaned-pages/index.html', 'assets/marked.esm.js', 'assets/wikitext.js', 'assets/editor.js', 'source/yedits.md', 'videos/placeholder.mp4']) assert(fs.existsSync(`dist/${f}`), `missing dist/${f}`);
const data = JSON.parse(read('dist/wiki-data.json'));
assert(data.templates.some((t) => t.name === 'Edit credit') && data.files.includes('images/placeholder/1.svg'), 'editor data');
console.log(`ok: ${html.length} html files, ${pages.length} pages`);

// XSS: anyone in the Discord can edit, so hostile page source must render inert
{
  const { marked } = await import('marked');
  const { createWiki, pageFrom, parseFront } = await import('./src/wikitext.js');
  const evil = `---
title: Evil
color: red;background:url(//x.test/t)
infobox:
  Bad: <img src=x onerror=alert(1)>
---
<script>alert(1)</script><img src=x onerror=alert(2)><iframe src="//x.test"></iframe>
<a href="javascript:alert(3)">a</a> <a href="&#106;avascript:alert(4)">b</a> <span onclick="alert(5)" style="color:red">ok</span>
<div style="background:url(//x.test/t)">s</div> <svg onload=alert(6)> <span title="x>" onmouseover=alert(7)>t</span>

[c](javascript:alert(8)) ![d](javascript:alert(9)) [e](JaVaScRiPt&colon;alert(10))
{{color|x|red;background:url(//x.test)}} {{Bad|<img src=x onerror=alert(11)>}} {{Href|x" onmouseover="alert(16)}} {{Href1|x' onmouseover='alert(17)}}
<ref>[f](javascript:alert(12))</ref>`;
  const { meta, body } = parseFront(evil);
  const p = pageFrom(meta, body, 'evil.md');
  const templates = new Map([['bad', { body: '<b onclick="alert(13)">{{{1}}}</b>' }], ['href', { body: '<a href="https://yedits.xyz/{{{1}}}">l</a>' }], ['href1', { body: "<a href='https://yedits.xyz/{{{1}}}'>l</a>" }]]);
  const w = createWiki({ BASE: '/', marked, pages: [p], yeboxes: {}, navboxes: {}, templates, fileExists: () => true });
  const out = w.render(p).html + w.infobox(p) + w.inline('<img src=x onerror=alert(14)> [g](javascript:alert(15))', p);
  const tags = (out.match(/<[a-z][^<>]*>/gi) || []).join('\n'); // real tags only; escaped text can say anything
  assert(out.includes('<a href="#">c</a>') && out.includes('<a href="#">g</a>'), `markdown links rendered then defused:\n${out}`);
  for (const bad of [/<script/i, /<img[^>]*onerror/i, /<iframe/i, /<svg/i, /\son\w+=/i, /href="\s*(javascript|&#)/i, /src="\s*javascript/i, /url\(/i, /<b onclick/])
    assert(!bad.test(tags), `XSS got through: ${bad} in\n${tags}`);
  assert(out.includes('<span style="color:red">ok</span>') && p.color === '#6b6b6b', 'safe HTML and colours still work');
  assert(read('dist/wiki/Yedits/index.html').includes('<span class="userbox" style="--c:#2d5a3d">'), 'template styles survive');
}
console.log('ok: xss');

// editor: every widget's form reads back what it wrote, and a page splits into blocks that cover its body
{
  const { WIDGETS, widgetSnippet, readWidget, withExtra, splitBlocks, widgetAt, parseFront } = await import('./src/wikitext.js');
  const yeboxes = JSON.parse(read('content/_yeboxes.json'));
  for (const w of WIDGETS.filter((x) => x.id !== 'ref' && x.id !== 'tabs')) {
    const snip = widgetSnippet(w, Object.fromEntries(w.fields.map((f) => [f.k, f.ex])));
    const r = readWidget(snip, { yeboxes });
    assert.equal(r && withExtra(widgetSnippet(r.w, r.vals), r.extra), snip, `widget form round trip: ${w.id}`);
  }
  const r = readWidget('{{yebox|leak|title=T|category=Kept}}', { yeboxes });
  assert(r.w.id === 'yebox' && r.vals.title === 'T' && r.extra.join() === 'category=Kept', 'preset yebox keeps unknown parameters');
  const { body } = parseFront(read('content/yedits.md'));
  const bl = splitBlocks(body);
  assert(bl.every((b, i) => b.end > b.start && (!i || b.start > bl[i - 1].end)) && body.slice(bl.at(-1).end).trim() === '', 'blocks are ordered and cover the body');
  assert(bl.some((b) => body.slice(b.start, b.end) === '{{yebox|construction}}'), 'a banner line is its own block');
  const t = ':::tabs\n::tab A\n{{stub}}\n:::';
  assert.deepEqual(widgetAt(t, t.indexOf('stub')), { start: t.indexOf('{{'), end: t.indexOf('}}') + 2 }, 'cursor picks the innermost widget');
}
console.log('ok: editor');
