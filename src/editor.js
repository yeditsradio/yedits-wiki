// In-browser page editor: toolbar, widget inserter, live preview (same renderer as the build),
// autosaved drafts, "show changes" diff, and saving: one click for signed-in Discord members (/api/save),
// or GitHub / a .md download when the wiki runs without its server.
import { marked } from './marked.esm.js';
import { createWiki, parseFront, pageFrom, WIDGETS, widgetSnippet, templateParams, readWidget, withExtra, widgetAt, splitBlocks, esc, anchor, key, slug, fileFor } from './wikitext.js';

const BASE = window.YW_BASE || '/';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const toast = (m) => window.YW?.toast(m);
const today = () => new Date().toISOString().slice(0, 10);

const data = await fetch(BASE + 'wiki-data.json').then((r) => r.json());
const me = window.YW?.me ? await window.YW.me() : null; // null = no server (static copy): GitHub/download publishing
const loginUrl = () => `${BASE}api/auth/login?next=${encodeURIComponent(location.pathname + location.search)}`;
const files = new Set(data.files);
const isImg = (f) => /\.(png|jpe?g|gif|webp|svg|avif)$/i.test(f);
const isAudio = (f) => /\.(mp3|ogg|wav|m4a|opus)$/i.test(f);
const findPage = (t) => data.pages.find((p) => key(p.title) === key(t) || p.aliases.some((a) => key(a) === key(t)));
const ta = $('#ed-src'), out = $('#ed-out'), err = $('.ed-err'), status = $('#ed-status');

// ---------- load the page (or start a new one) ----------
let title = new URLSearchParams(location.search).get('page')?.trim() || '';
const cur = title ? findPage(title) : null;
if (cur) title = cur.title;

// ---------- only YEDITS Discord members get the editor ----------
// Every way in (Edit, a red link, an empty Talk tab, "Create it") lands here, so this is the one gate.
// me === null is a static copy with no server: there the editor publishes through GitHub instead.
if (me && !(me.signedIn && me.member)) {
  const back = cur ? `<a href="${BASE}wiki/${slug(cur.title)}/">Back to ${esc(cur.title)}</a>` : title ? `<a href="${BASE}special/search/?q=${encodeURIComponent(title)}">Search the wiki for “${esc(title)}”</a>` : `<a href="${BASE}">Main page</a>`;
  const what = cur ? 'Only members of the YEDITS Discord can edit pages.' : title ? `There is no page called <b>${esc(title)}</b> yet. Members of the YEDITS Discord can create it.` : 'Members of the YEDITS Discord can create pages.';
  const act = !me.signedIn ? `<a class="btn-discord" href="${loginUrl()}">Sign in with Discord</a>`
    : `<p>You are signed in as <b>${esc(me.name)}</b>, but that account is not in the YEDITS Discord.${me.invite ? ' Join it, then sign out and in again.' : ''}</p>${me.invite ? `<a class="btn-discord" href="${esc(me.invite)}" rel="noopener">Join the YEDITS Discord</a>` : ''}`;
  document.title = `${cur ? cur.title : title || 'Create a page'} - Yedits Wiki`;
  $('#editor').innerHTML = `<div class="ed-gate"><h1>${esc(cur ? cur.title : title || 'Create a page')}</h1><p>${what}</p>${act}<p class="muted">${back}</p></div>`;
  await new Promise(() => {}); // ponytail: halts this module here (nothing else awaits it); split the file if the gate grows
}
// new-page layouts; comp, editor and era follow how yedits.xyz sorts things
const KINDS = {
  comp: { cat: 'Comps', ib: ['Era: Era name', 'Editor: Editor name', 'Type: Vanilla, Rework, Overhaul, Remix or Pre-Leak', 'Released: Month 20XX'], body: (t) => `**${t}** is a comp of the Era name era by Editor name.\n\n## Tracklist\n\n1. Song one\n2. Song two\n\n## About\n\nWrite here.\n\n## Listen\n\n{{Listen|kanye-west/era-folder/comp-name}}\n\n{{navbox|Eras}}\n` },
  editor: { cat: 'Editors', ib: ['Known for: Type of edits', 'Active since: 20XX', 'Main eras: Era name', 'TikTok: [@handle](https://www.tiktok.com/@handle)'], body: (t) => `**${t}** is an editor known for …\n\n## Comps\n\n- Comp name\n\n## Best edits\n\n- Song (Era): 1st Place\n` },
  era: { cat: 'Eras', ib: ['Album: Album name', 'Released: Unreleased or a date', 'Comps: 0'], body: (t) => `The **${t}** is …\n\n## Comps\n\n- Comp name\n\n## Best edits\n\n- Song by Editor name: 1st Place\n\n{{navbox|Eras}}\n` },
};
const kindOf = (t) => (/ era$/i.test(t) ? 'era' : '');
const skeleton = (t, kind = kindOf(t)) => {
  const k = KINDS[kind];
  const cat = t.startsWith('Talk:') ? 'Talk pages' : k ? k.cat : '';
  const ib = k ? `infobox_type: ${kind[0].toUpperCase() + kind.slice(1)}\ninfobox:\n${k.ib.map((l) => `  ${l}`).join('\n')}\n` : '';
  const body = t.startsWith('Talk:') ? `## New topic\n\nWrite your comment here.\n` : k ? k.body(t || 'Page title') : `**${t || 'Page title'}** is …\n\n## Section\n\nWrite here.\n`;
  return `---\ntitle: ${t}\ndescription: \ncategories: [${cat}]\ncreated: ${today()}\nupdated: ${today()}\nauthors: []\n${ib}---\n${body}`;
};
// the server's copy is fresher than the built one (which lags each rebuild by about a minute)
const fresh = me && cur ? await fetch(`${BASE}api/source?file=${encodeURIComponent(cur.file)}`).then((r) => (r.ok ? r.json() : null)).catch(() => null) : null;
let original = fresh?.text ?? (cur ? await fetch(`${BASE}source/${cur.file}`).then((r) => r.text()) : skeleton(title));
let base = cur ? original : null; // what the server should still have when we save; null = a new page
const draftKey = () => 'yw-draft:' + key(title || '(new)');
const draft = JSON.parse(localStorage.getItem(draftKey()) || 'null');

$('#ed-title').textContent = title || 'New page';
document.title = `Editing ${title || 'a new page'} - Yedits Wiki`;
if (!cur && !title.startsWith('Talk:')) { // a new page: pick its layout
  if (!title) { $('.ed-new').hidden = false; $('#ed-newtitle').addEventListener('input', (e) => { const t = e.target.value; ta.value = ta.value.replace(/^title:.*$/m, `title: ${t}`).replace(/^\*\*[^*\n]*\*\* is/m, `**${t}** is`); schedule(); }); }
  const kind = $('#ed-kind'); kind.closest('.ed-new').hidden = false; kind.value = kindOf(title);
  let was = kind.value;
  kind.addEventListener('change', () => {
    const t = $('#ed-newtitle').value || title;
    if (ta.value !== skeleton(t, was) && !confirm('Replace what you have written with the new layout?')) { kind.value = was; return; }
    was = kind.value; setSrc(0, ta.value.length, skeleton(t, was));
  });
}
ta.value = draft && draft.src !== original ? draft.src : original;
status.innerHTML = draft && draft.src !== original
  ? `Restored your unsaved draft from ${new Date(draft.at).toLocaleString('en-GB')}. <button class="linkish" data-ed="discard">Discard it</button>`
  : cur ? `Editing <a href="${BASE}wiki/${slug(cur.title)}/">${esc(cur.title)}</a>. Your work is saved in this browser as you type.` : 'This page does not exist yet. Write it and publish it.';
if (me && !me.signedIn) status.insertAdjacentHTML('beforeend', ` <a href="${loginUrl()}">Sign in with Discord</a> to save.`);
else if (me && !me.member) status.insertAdjacentHTML('beforeend', ` Only members of the Yedits Discord can save.${me.invite ? ` <a href="${esc(me.invite)}" rel="noopener">Join it</a>, then sign in again.` : ''}`);

// jump to a section: ?page=X#sec=anchor
const sec = location.hash.match(/^#sec=(.+)$/)?.[1];
if (sec) {
  const ls = ta.value.split('\n'); const i = ls.findIndex((l) => /^##\s/.test(l) && anchor(marked.parseInline(l.replace(/^#+\s*/, ''))) === sec);
  if (i >= 0) { const pos = ls.slice(0, i).join('\n').length + 1; requestAnimationFrame(() => { ta.focus(); ta.setSelectionRange(pos + ls[i].length + 1, pos + ls[i].length + 1); ta.scrollTop = i * parseFloat(getComputedStyle(ta).lineHeight) - 40; }); }
}

// ---------- live preview ----------
function wikiFor(page, extraTemplates = []) {
  const templates = new Map([...data.templates, ...extraTemplates].map((t) => [key(t.name), t]));
  const pages = data.pages.filter((p) => p !== cur && key(p.title) !== key(page.title)).map((p) => ({ ...p, categories: [...p.categories] })).concat(page);
  return createWiki({ BASE, marked, pages, yeboxes: data.yeboxes, navboxes: data.navboxes, templates, fileExists: (f) => files.has(f) });
}
// marks: render each top-level block after a marker, so simple editing can map what you click back to its source
function renderSrc(src, marks = false) {
  const { meta, body: raw } = parseFront(src);
  const at = src.length - raw.length;
  const blocks = marks && !String(meta.title || title).startsWith('Template:') ? splitBlocks(raw).map((b) => ({ start: b.start + at, end: b.end + at })) : null;
  const body = blocks ? blocks.map((b, i) => `@@VB${i}@@\n\n${src.slice(b.start, b.end)}`).join('\n\n') : raw;
  const page = pageFrom(meta, body, cur?.file || fileFor(meta.title || title || 'new'));
  page.title ||= title || 'Untitled';
  let extra = [];
  if (page.title.startsWith('Template:')) { // preview a template through its usage line
    const name = page.title.slice(9);
    extra = [{ name, body: page.body }]; page.body = page.usage || `{{${name}}}`;
  }
  const wiki = wikiFor(page, extra);
  const r = wiki.render(page);
  if (blocks) r.html = r.html.replace(/<p>@@VB(\d+)@@<\/p>/g, '<i class="vb" data-vbm="$1" hidden></i>').replace(/@@VB\d+@@/g, '');
  return { page, blocks, html: `<header class="art-head"><h1>${esc(page.title)}</h1>${page.description ? `<p class="art-desc">${esc(page.description)}</p>` : ''}</header>${wiki.infobox(page)}<div class="prose">${r.html}</div>${(page.navboxes || []).map((n) => wiki.renderNavbox(n, page)).join('')}${page.categories.length ? `<div class="catlinks"><span>Categories:</span>${page.categories.map((c) => `<a href="${wiki.catUrl(c)}">${esc(c)}</a>`).join('')}</div>` : ''}` };
}
let timer, blocks = null, lastPage = null;
function saveDraft() {
  localStorage.setItem(draftKey(), JSON.stringify({ src: ta.value, at: Date.now() }));
  if (ta.value === original) localStorage.removeItem(draftKey());
}
function draw() {
  clearTimeout(timer); saveDraft();
  if (editing) return; // the block being edited is already in sync; redraw when it closes
  try {
    const r = renderSrc(ta.value, simple);
    out.innerHTML = r.html; blocks = r.blocks; lastPage = r.page; err.hidden = true;
    if (simple) tagBlocks();
    window.YW?.init(out);
  } catch (e) { err.textContent = `This would stop the build: ${e.message.replace(/^[^:]+\.md: /, '')}${simple ? ' Turn off simple editing to fix it in the source.' : ''}`; err.hidden = false; }
}
function schedule() { clearTimeout(timer); timer = setTimeout(draw, 200); }
ta.addEventListener('input', schedule);
schedule();

// ---------- text helpers (execCommand keeps the textarea's undo history) ----------
function insert(text, s0 = text.length, s1 = s0) {
  if (simple) { // into the text being edited, else as a new block after the selected one
    if (editing?.kind === 'src') { editing.el.focus(); editing.el.setRangeText(text, editing.el.selectionStart, editing.el.selectionEnd, 'end'); return syncEdit(); }
    if (editing) { editing.el.focus(); return document.execCommand('insertText', false, text); }
    return addBlock(text);
  }
  ta.focus(); const at = ta.selectionStart;
  if (!document.execCommand('insertText', false, text)) { ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, 'end'); schedule(); }
  ta.setSelectionRange(at + s0, at + s1);
}
const selected = () => ta.value.slice(ta.selectionStart, ta.selectionEnd);
function wrap(a, b, ph) { const t = selected() || ph; insert(a + t + b, a.length, a.length + t.length); }
function insertBlock(text) {
  if (simple) return addBlock(text);
  ta.setSelectionRange(ta.selectionEnd, ta.selectionEnd); // never overwrite a selection with a block
  const before = ta.value.slice(0, ta.selectionStart);
  const pre = !before || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
  const after = ta.value.slice(ta.selectionEnd);
  insert(`${pre}${text}${after.startsWith('\n\n') ? '' : after.startsWith('\n') ? '\n' : '\n\n'}`);
}

// ---------- dialogs ----------
function modal(html, cls = '') {
  $('.ed-modal-wrap')?.remove();
  document.body.insertAdjacentHTML('beforeend', `<div class="ed-modal-wrap scrim"><div class="ed-modal ${cls}" role="dialog" aria-modal="true">${html}<button class="lb-btn ed-x" aria-label="Close">×</button></div></div>`);
  const w = $('.ed-modal-wrap'); const close = () => { w.remove(); (editing?.el || (simple ? null : ta))?.focus(); };
  w.addEventListener('click', (e) => { if (e.target === w || e.target.closest('.ed-x')) close(); });
  w.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  return { el: $('.ed-modal', w), close };
}
const cats = [...new Set(data.pages.flatMap((p) => p.categories))].sort();
document.body.insertAdjacentHTML('beforeend', `<datalist id="dl-pages">${data.pages.map((p) => `<option value="${esc(p.title)}">`).join('')}</datalist><datalist id="dl-cats">${cats.map((c) => `<option value="${esc(c)}">`).join('')}</datalist>`);

function linkDialog() {
  const range = simple && editing && editing.kind !== 'src' && getSelection().rangeCount ? getSelection().getRangeAt(0).cloneRange() : null;
  const m = modal(`<h3>Link to a page</h3><label>Page <input id="lk-t" list="dl-pages" value="${esc(range ? range.toString() : selected())}" placeholder="Start typing a title"></label><label>Text shown (optional) <input id="lk-l"></label><p class="muted" id="lk-note"></p><div class="ed-actions"><button class="ed-primary" id="lk-go">Insert link</button></div>`);
  const t = $('#lk-t', m.el), note = $('#lk-note', m.el);
  const check = () => { note.textContent = !t.value.trim() ? '' : findPage(t.value) ? '✓ This page exists.' : 'This page does not exist yet. The link will show red until someone writes it.'; };
  t.addEventListener('input', check); check(); t.focus();
  $('#lk-go', m.el).addEventListener('click', () => {
    const l = $('#lk-l', m.el).value.trim(), p = t.value.trim(); m.close(); if (!p) return;
    if (simple && editing && editing.kind !== 'src') {
      if (range) { getSelection().removeAllRanges(); getSelection().addRange(range); }
      document.execCommand('insertHTML', false, `<a class="wl" data-${findPage(p) ? 'page' : 'new'}="${esc(p)}" href="#">${esc(l || range?.toString() || p)}</a>`);
    } else insert(`[[${p}${l ? '|' + l : ''}]]`);
  });
}

function imageDialog() {
  const imgs = data.files.filter(isImg);
  const up = me?.member && me.saving ? `<label class="ed-up">Upload images <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" multiple></label> PNG, JPG, GIF or WebP, up to 3 MB each. New uploads appear on the live site after the next rebuild (about a minute).`
    : me && !me.signedIn ? `<a href="${loginUrl()}">Sign in with Discord</a> to upload your own.`
    : data.repo ? `<a href="https://github.com/${data.repo}/upload/main/static/images" target="_blank" rel="noopener">Upload a new image on GitHub</a>, then reload this page.` : 'To add a new image, put it in <code>static/images/</code> and rebuild.';
  const m = modal(`<h3>Insert images</h3><p class="muted">Pick one or more. They go in as a gallery; add a caption after the <code>|</code>. ${up}</p><div class="pick">${imgs.map((f) => `<button data-f="${esc(f)}" aria-pressed="false"><img loading="lazy" src="${BASE}${esc(f)}" alt=""><span>${esc(f.split('/').pop())}</span></button>`).join('')}</div><div class="ed-actions"><button class="ed-primary" id="im-go">Insert gallery</button></div>`, 'wide');
  $('.pick', m.el).addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); });
  $('.ed-up input', m.el)?.addEventListener('change', async (e) => {
    for (const f of e.target.files) {
      if (f.size > 3 * 1024 * 1024) { toast(`${f.name} is over 3 MB`); continue; }
      toast(`Uploading ${f.name}…`);
      const b64 = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.readAsDataURL(f); });
      const r = await fetch(`${BASE}api/upload`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: f.name, data: b64 }) }).catch(() => null);
      const j = (await r?.json().catch(() => null)) || {};
      if (!r?.ok) { toast(j.error || 'Upload failed'); continue; }
      data.files.push(j.file); files.add(j.file);
      $('.pick', m.el).insertAdjacentHTML('afterbegin', `<button data-f="${esc(j.file)}" aria-pressed="true"><img src="${URL.createObjectURL(f)}" alt=""><span>${esc(j.file.split('/').pop())}</span></button>`);
      toast(`Uploaded ${j.file.split('/').pop()}`);
    }
  });
  $('#im-go', m.el).addEventListener('click', () => { const sel = $$('.pick [aria-pressed="true"]', m.el).map((b) => `${b.dataset.f} | `); m.close(); if (sel.length) insertBlock(`:::gallery\n${sel.join('\n')}\n:::`); });
}

const CHARS = '— – … “ ” ‘ ’ « » × ÷ ± ° · • → ← ↑ ↓ ★ ☆ ♪ ♫ ♥ ✓ ✗ © ® ™ € £ ¥ é è ê ë á à ä ö ü ñ ç ß æ ø'.split(' ');
function charsDialog() {
  const m = modal(`<h3>Special characters</h3><div class="chars">${CHARS.map((c) => `<button>${c}</button>`).join('')}</div>`);
  $('.chars', m.el).addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { m.close(); insert(b.textContent); } });
}

// ---------- widget inserter ----------
const optList = (o) => (o === 'yeboxes' ? Object.keys(data.yeboxes) : o === 'navboxes' ? Object.keys(data.navboxes) : o || []);
function fieldHtml(f, editing = false) {
  const id = `wf-${f.k}`, lab = `<span>${esc(f.label)}</span>`, ph = f.ph ? ` placeholder="${esc(f.ph)}"` : '';
  if (f.type === 'select') { const os = optList(f.opts); return `<label>${lab}<select id="${id}">${(f.ex && !os.includes(f.ex) ? [f.ex, ...os] : os).map((o) => `<option${o === f.ex ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`; }
  // editing: an unset or named colour stays as it was unless you pick a new one
  if (f.type === 'color') return `<label class="row">${lab}<input type="color" id="${id}" value="${esc(/^#[0-9a-f]{6}$/i.test(f.ex) ? f.ex : '#555555')}"${editing ? ` data-keep="${esc(f.ex)}"` : ''}></label>`;
  if (f.type === 'audio') { const ex = String(f.ex).split(',').map((x) => x.trim()); return `<label>${lab}<select id="${id}" multiple size="4">${data.files.filter(isAudio).map((a) => `<option${ex.includes(a) ? ' selected' : ''}>${esc(a)}</option>`).join('')}</select><small class="muted">Pick several (Ctrl/⌘-click) and one plays at random on each visit.</small></label>`; }
  if (f.type === 'images') return `<label>${lab}<textarea id="${id}" rows="4">${esc(f.ex)}</textarea></label><div class="pick mini">${data.files.filter(isImg).map((i) => `<button type="button" data-add="${esc(i)}" title="Add ${esc(i)}"><img loading="lazy" src="${BASE}${esc(i)}" alt=""></button>`).join('')}</div>`;
  if (f.type === 'textarea' || String(f.ex).includes('\n')) return `<label>${lab}<textarea id="${id}" rows="4"${ph}>${esc(f.ex)}</textarea></label>`;
  const list = f.type === 'page' ? ' list="dl-pages"' : f.type === 'cat' ? ' list="dl-cats"' : '';
  return `<label>${lab}<input id="${id}" value="${esc(f.ex)}"${list}${ph}></label>`;
}
const community = data.templates.map((t) => ({ id: t.name, group: 'Community templates', desc: t.description || `Template:${t.name}`, fields: templateParams(t.body).map((k) => ({ k, label: k, ex: '' })) }));
const readW = (src) => readWidget(src, { yeboxes: data.yeboxes, community });
// edit = { w, vals, extra, done(snippet | null to remove) }: open the widget's form filled in
function widgetForm(m, form, w, edit) {
  form.innerHTML = `${edit ? '' : '<button class="wd-back" type="button">← All widgets</button>'}<h3>${edit ? 'Edit: ' : ''}${esc(w.label || w.id)}</h3><p class="muted">${esc(w.desc)}</p><div class="wd-fields">${w.fields.map((f) => fieldHtml(edit ? { ...f, ex: edit.vals[f.k] ?? '' } : f, !!edit)).join('') || '<p class="muted">No settings.</p>'}</div><h5>Code</h5><pre class="wd-code"></pre><h5>Preview</h5><div class="wd-prev prose"></div><div class="ed-actions">${edit ? '<button id="wd-del">Remove it</button><button class="ed-primary" id="wd-go">Update</button>' : '<button class="ed-primary" id="wd-go">Insert</button>'}</div>`;
  const val = (el) => (el.dataset.keep !== undefined ? el.dataset.keep : el.multiple ? [...el.selectedOptions].map((o) => o.value).join(', ') : el.value.trim());
  const vals = () => Object.fromEntries(w.fields.map((f) => [f.k, val($(`#wf-${CSS.escape(f.k)}`, form))]));
  const snip = () => withExtra(widgetSnippet(w, vals()), edit?.extra);
  const draw = () => {
    $('.wd-code', form).textContent = snip();
    try { const { html } = renderSrc(`---\ntitle: Widget preview\n---\n${snip()}`); $('.wd-prev', form).innerHTML = html.replace(/^<header[\s\S]*?<\/header>/, ''); window.YW?.init($('.wd-prev', form)); }
    catch (e2) { $('.wd-prev', form).innerHTML = `<p class="ed-err">${esc(e2.message.replace(/^[^:]+: /, ''))}</p>`; }
  };
  $('.wd-back', form)?.addEventListener('click', () => $('.wd', m.el).classList.remove('picked'));
  form.oninput = (e2) => { delete e2.target.dataset.keep; draw(); };
  form.onclick = (e2) => { const a = e2.target.closest('[data-add]'); if (a) { const t = $('textarea', form); t.value = (t.value.trim() ? t.value.trim() + '\n' : '') + `${a.dataset.add} | `; draw(); } };
  $('#wd-go', form).addEventListener('click', () => {
    const s = snip(); m.close();
    if (edit) return edit.done(s);
    w.block || /^\{\{(gigastub|notastub|stub|example|unverified|cleanup|disambig|yebox|quote|navbox|says|youtube|tiktok|video|pagelist|createbox|reflist|main|about)\b/.test(s) ? insertBlock(s) : insert(s);
  });
  $('#wd-del', form)?.addEventListener('click', () => { m.close(); edit.done(null); });
  draw();
}
function editWidget(src, done) {
  const r = readW(src);
  if (!r) return false;
  const m = modal('<section class="wd-form"></section>', 'wide');
  widgetForm(m, $('.wd-form', m.el), r.w, { ...r, done });
  return true;
}
function widgetDialog() {
  const all = [...WIDGETS, ...community];
  const groups = Object.groupBy(all, (w) => w.group);
  const m = modal(`<div class="wd"><aside><input type="search" placeholder="Filter widgets" aria-label="Filter widgets"><nav>${Object.entries(groups).map(([g, ws]) => `<h5>${esc(g)}</h5>${ws.map((w) => `<button data-w="${esc(w.id)}" data-s="${esc((w.id + ' ' + (w.label || '') + ' ' + w.desc + ' ' + g).toLowerCase())}">${esc(w.label || w.id)}</button>`).join('')}`).join('')}</nav></aside><section class="wd-form"><p class="muted">Pick a widget on the left. You fill in the boxes and see the result before inserting it.</p></section></div>`, 'wide tall');
  const form = $('.wd-form', m.el);
  $('aside input', m.el).addEventListener('input', (e) => { const q = e.target.value.toLowerCase(); $$('nav button', m.el).forEach((b) => (b.hidden = !b.dataset.s.includes(q))); });
  $('aside input', m.el).focus();
  $('nav', m.el).addEventListener('click', (e) => {
    const b = e.target.closest('button[data-w]'); if (!b) return;
    $$('nav button', m.el).forEach((x) => x.classList.toggle('on', x === b)); $('.wd', m.el).classList.add('picked');
    widgetForm(m, form, all.find((x) => x.id === b.dataset.w));
  });
}
// source mode: edit the widget the cursor is in
function editWidgetAtCursor(t = ta) {
  const r = widgetAt(t.value, t.selectionStart);
  if (!r) return toast('Put the cursor inside a {{widget}} first');
  const ok = editWidget(t.value.slice(r.start, r.end), (s) => {
    t.focus(); t.setSelectionRange(r.start, r.end);
    if (!document.execCommand('insertText', false, s ?? '')) t.setRangeText(s ?? '', r.start, r.end, 'end');
    t === ta ? schedule() : syncEdit();
  });
  if (!ok) toast('This one has no form (tabs, or a random pick with several lines): change its text directly.');
}

// ---------- page details: title, description, picture, colour, categories, quick facts ----------
function setFrontLines(src, k, lines) { // replace `k:` (and its indented lines) with `lines`; [] removes it
  const m = src.match(/^---\n([\s\S]*?)\n---/); if (!m) return src;
  const fl = m[1].split('\n'); let i = fl.findIndex((l) => l.startsWith(k + ':')); let n = 0;
  if (i >= 0) { n = 1; while (i + n < fl.length && /^\s+\S/.test(fl[i + n])) n++; } else i = fl.length;
  fl.splice(i, n, ...lines);
  return src.replace(m[0], `---\n${fl.join('\n')}\n---`);
}
function pageDialog() {
  const { meta } = parseFront(ta.value);
  const ib = meta.infobox && typeof meta.infobox === 'object' ? Object.entries(meta.infobox).map(([k, v]) => `${k}: ${v}`).join('\n') : '';
  const cats0 = (meta.categories || []).join(', ');
  const m = modal(`<h3>Page details</h3>
<label><span>Title</span><input id="pd-title" value="${esc(meta.title || title)}"></label>
<label><span>One-line description</span><input id="pd-desc" value="${esc(meta.description || '')}"></label>
<label><span>Categories, separated by commas</span><input id="pd-cats" value="${esc(cats0)}"></label>
<label><span>Picture</span><select id="pd-img"><option value="">None: a coloured tile with the title</option>${data.files.filter(isImg).map((f) => `<option${f === meta.image ? ' selected' : ''}>${esc(f)}</option>`).join('')}</select></label>
<label class="row"><span>Colour</span><input type="color" id="pd-color" value="${esc(/^#[0-9a-f]{6}$/i.test(meta.color || '') ? meta.color : '#6b6b6b')}"></label>
<label><span>Quick facts box, one per line as Label: value (leave empty for no box)</span><textarea id="pd-ib" rows="6" placeholder="Type: Placeholder value">${esc(ib)}</textarea></label>
<div class="ed-actions"><button class="ed-primary" id="pd-go">Apply</button></div>`, 'wide');
  let colorTouched = false; $('#pd-color', m.el).addEventListener('input', () => (colorTouched = true));
  $('#pd-go', m.el).addEventListener('click', () => {
    const v = (id) => $(id, m.el).value.trim();
    if (!v('#pd-title')) return toast('A page needs a title');
    let s = ta.value;
    const set = (k, val, was) => { if (val !== was) s = setFrontLines(s, k, val ? [`${k}: ${val}`] : []); };
    set('title', v('#pd-title'), meta.title || title);
    set('description', v('#pd-desc'), meta.description || '');
    if (v('#pd-cats') !== cats0) s = setFrontLines(s, 'categories', [`categories: [${v('#pd-cats').split(',').map((c) => c.trim()).filter(Boolean).join(', ')}]`]);
    set('image', v('#pd-img'), meta.image || '');
    if (colorTouched) set('color', v('#pd-color'), meta.color || '');
    if (v('#pd-ib') !== ib) { const rows = v('#pd-ib').split('\n').map((l) => l.match(/^([^:]+):\s*(.*)$/)).filter(Boolean); s = setFrontLines(s, 'infobox', rows.length ? ['infobox:', ...rows.map((r) => `  ${r[1].trim()}: ${r[2].trim()}`)] : []); }
    m.close();
    if (s !== ta.value) setSrc(0, ta.value.length, s);
  });
}

// ---------- simple editing: click the page to change it ----------
// Plain paragraphs, headings, lists and quotes are typed into directly; widgets open their form;
// anything else opens a small text box in place. Every change goes straight into the page source.
let simple = false, editing = null, sel = null;
const undo = [];
const pushUndo = () => { if (undo.at(-1) !== ta.value) undo.push(ta.value); if (undo.length > 100) undo.shift(); };
function setSrc(s, e, text) { pushUndo(); ta.setRangeText(text, s, e, 'end'); simple ? draw() : schedule(); }
function tagBlocks() {
  let cur = -1;
  for (const el of $$('.prose .lead > *, .prose .sec > h2, .prose .sec-body > *', out)) {
    if (el.matches('i.vb')) cur = +el.dataset.vbm; else if (cur >= 0) el.dataset.vb = cur;
  }
  $$('.sec-toggle', out).forEach((b) => b.remove());
}
// what a block's source is, if it can be typed into directly
const textKind = (t) => {
  if (/\{\{|<|!\[|\[\[[^\]]*(#|special:)|^\s/im.test(t)) return null;
  const ls = t.split('\n');
  if (ls.length === 1 && /^#{2,6} /.test(t)) return 'h';
  if (ls.every((l) => /^[-*+] /.test(l))) return 'ul';
  if (ls.every((l) => /^\d+[.)] /.test(l))) return 'ol';
  if (ls.every((l) => /^> ?/.test(l))) return 'quote';
  if (ls.every((l) => !/^(#|[-*+] |\d+[.)] |>|\||:::|```|---|===|\*\*\*)/.test(l))) return 'p';
  return null;
};
const TAG = { h: /^H[2-6]$/, ul: /^UL$/, ol: /^OL$/, quote: /^BLOCKQUOTE$/, p: /^P$/ };
// edited HTML -> wikitext
function inlineMd(node) {
  let s = '';
  for (const n of node.childNodes) {
    if (n.nodeType === 3) { s += n.data.replace(/[*`\\]/g, '\\$&'); continue; }
    if (n.nodeType !== 1) continue;
    const t = n.tagName, inner = inlineMd(n), [, a, mid, b] = inner.match(/^(\s*)([\s\S]*?)(\s*)$/);
    if (t === 'B' || t === 'STRONG') s += mid ? `${a}**${mid}**${b}` : inner;
    else if (t === 'I' || t === 'EM') s += mid ? `${a}*${mid}*${b}` : inner;
    else if (t === 'CODE') s += '`' + n.textContent + '`';
    else if (t === 'BR') s += '\n';
    else if (t === 'A') {
      const p = n.dataset.page || n.dataset.new, txt = n.textContent;
      s += p ? (key(p) === key(txt) ? `[[${txt}]]` : `[[${p}|${txt}]]`) : n.getAttribute('href') && n.getAttribute('href') !== '#' ? `[${inner}](${n.getAttribute('href')})` : inner;
    } else if (t === 'DIV' || t === 'P') s += (s && !s.endsWith('\n') ? '\n' : '') + inner;
    else s += inner;
  }
  return s;
}
function toMd(el, kind) {
  const one = (x) => inlineMd(x).replace(/\s*\n\s*/g, ' ').trim();
  if (kind === 'h') { const c = el.cloneNode(true); $$('button, .sec-edit', c).forEach((x) => x.remove()); return `${'#'.repeat(+el.tagName[1])} ${one(c)}`; }
  if (kind === 'ul' || kind === 'ol') return $$(':scope > li', el).map(one).filter(Boolean).map((l, i) => `${kind === 'ul' ? '-' : `${i + 1}.`} ${l}`).join('\n');
  if (kind === 'quote') return ($$(':scope > p', el).length ? $$(':scope > p', el) : [el]).map(one).filter(Boolean).map((l) => `> ${l}`).join('\n>\n');
  return inlineMd(el).trim().replace(/^(#|>|[-+] |\d+[.)] )/, '\\$1');
}
function syncEdit() {
  if (!editing) return;
  const md = editing.kind === 'src' ? editing.el.value : toMd(editing.el, editing.kind);
  ta.setRangeText(md, editing.start, editing.end); editing.end = editing.start + md.length; saveDraft();
}
function bar(i) {
  const b = document.createElement('div'); b.className = 'vb-bar'; b.setAttribute('contenteditable', 'false');
  b.innerHTML = `${editing?.kind === 'src' ? '<button data-vb-act="widget">Edit the widget at the cursor</button>' : ''}<button data-vb-act="up"${i ? '' : ' disabled'}>Move up</button><button data-vb-act="down"${i < blocks.length - 1 ? '' : ' disabled'}>Move down</button><button data-vb-act="del">Delete</button><span class="grow"></span><button data-vb-act="done" class="ed-primary">Done</button>`;
  return b;
}
function endEdit() {
  if (!editing) return;
  const ed = editing; syncEdit(); editing = null; sel = ed.i;
  draw();
}
function editBlock(i, e, selectAll = false) {
  endEdit();
  const b = blocks?.[i]; if (!b) return;
  const text = ta.value.slice(b.start, b.end), els = $$(`[data-vb="${i}"]`, out), kind = textKind(text);
  sel = i;
  if (kind && els.length === 1 && TAG[kind].test(els[0].tagName)) {
    pushUndo();
    const el = els[0];
    editing = { i, el, kind, start: b.start, end: b.end };
    el.contentEditable = 'true'; el.classList.add('vb-on'); el.after(bar(i));
    $$('.sec-toggle', el).forEach((x) => x.remove());
    el.focus();
    const r = e && (document.caretRangeFromPoint?.(e.clientX, e.clientY) || (() => { const p = document.caretPositionFromPoint?.(e.clientX, e.clientY); if (!p) return null; const x = document.createRange(); x.setStart(p.offsetNode, p.offset); return x; })());
    if (selectAll) getSelection().selectAllChildren(el);
    else if (r && el.contains(r.startContainer)) { getSelection().removeAllRanges(); getSelection().addRange(r); }
    return;
  }
  const done = (s) => (s === null ? deleteBlock(i) : setSrc(b.start, b.end, s));
  if (editWidget(text, done)) return;
  // anything else: its source, in place
  pushUndo();
  const box = document.createElement('div'); box.className = 'vb-src';
  box.innerHTML = '<textarea spellcheck="true" aria-label="Source of this part of the page"></textarea>';
  const t = $('textarea', box); t.value = text;
  editing = { i, el: t, kind: 'src', start: b.start, end: b.end };
  box.append(bar(i));
  (els[0] || out).before(box); els.forEach((x) => (x.hidden = true));
  const fit = () => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 4 + 'px'; };
  t.addEventListener('input', () => { fit(); syncEdit(); }); fit(); t.focus();
}
function deleteBlock(i) {
  const b = blocks[i], next = blocks[i + 1], prev = blocks[i - 1];
  const [s, e] = next ? [b.start, next.start] : prev ? [prev.end, b.end] : [b.start, b.end];
  sel = prev ? i - 1 : null; setSrc(s, e, '');
}
function moveBlock(i, d) {
  const j = i + d; if (j < 0 || j >= blocks.length) return;
  const [a, c] = d < 0 ? [blocks[j], blocks[i]] : [blocks[i], blocks[j]];
  const txt = (x) => ta.value.slice(x.start, x.end);
  setSrc(a.start, c.end, txt(c) + ta.value.slice(a.end, c.start) + txt(a)); sel = j;
}
function addBlock(text, edit = false) {
  endEdit();
  const at = sel !== null && blocks?.[sel] ? blocks[sel].end : ta.value.replace(/\s+$/, '').length;
  const before = ta.value.slice(0, at), after = ta.value.slice(at);
  const pre = before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
  setSrc(at, at, pre + text + (after.startsWith('\n\n') ? '' : after.startsWith('\n') || !after ? '\n' : '\n\n'));
  const i = blocks?.findIndex((b) => b.start === at + pre.length) ?? -1;
  if (i >= 0) { sel = i; if (edit) editBlock(i, null, true); $(`[data-vb="${i}"]`, out)?.scrollIntoView({ block: 'nearest' }); }
}
function navboxSource(nb) { // a navbox shows at the bottom: find its {{navbox|name}} line
  const name = lastPage?.navboxes?.[$$('.navbox', out).indexOf(nb)];
  return blocks?.findIndex((b) => new RegExp(`^\\{\\{\\s*navbox\\s*\\|\\s*${name?.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\}\\}$`, 'i').test(ta.value.slice(b.start, b.end).trim())) ?? -1;
}
out.addEventListener('click', (e) => {
  if (!simple || !e.isTrusted) return; // widgets click themselves while setting up (tabs pick their first tab)
  const a = e.target.closest('a'); if (a) e.preventDefault();
  if (e.target.closest('.vb-bar, .vb-src, [contenteditable="true"], .sq')) return;
  e.stopPropagation(); // the page's own handlers (picture viewer, gallery) stay out of simple editing
  if (e.target.closest('.art-head, .infobox, .catlinks')) { endEdit(); return pageDialog(); }
  const nb = e.target.closest('.navbox');
  if (nb) { e.preventDefault(); const i = navboxSource(nb); return i >= 0 ? editBlock(i) : toast('This navbox comes from the page settings.'); }
  const el = e.target.closest('[data-vb]'); if (!el) return endEdit();
  e.preventDefault();
  // closing an edit that emptied its block removes that block, which shifts the ones after it
  const k = +el.dataset.vb;
  editBlock(editing && k > editing.i && !ta.value.slice(editing.start, editing.end).trim() ? k - 1 : k, e);
});
out.addEventListener('mousedown', (e) => { if (e.target.closest('[data-vb-act]')) e.preventDefault(); });
out.addEventListener('click', (e) => {
  const b = e.target.closest('[data-vb-act]'); if (!b || !editing) return;
  const i = editing.i;
  ({ done: endEdit, del: () => { endEdit(); deleteBlock(i); }, up: () => { endEdit(); moveBlock(i, -1); }, down: () => { endEdit(); moveBlock(i, 1); }, widget: () => editWidgetAtCursor(editing.el) })[b.dataset.vbAct]?.();
});
out.addEventListener('input', (e) => { if (editing && e.target === editing.el && editing.kind !== 'src') syncEdit(); });
// clicking outside the page closes the edit; clicks on the page are handled above
document.addEventListener('mousedown', (e) => {
  if (!simple || !editing || out.contains(e.target) || e.target.closest('.vb-src, .ed-bar, .ed-foot, .ed-modal-wrap')) return;
  endEdit();
});
out.addEventListener('keydown', (e) => {
  if (!editing || e.target !== editing.el) return;
  if (e.key === 'Escape') { e.preventDefault(); endEdit(); }
  else if (e.key === 'Enter' && !e.shiftKey && (editing.kind === 'h' || editing.kind === 'p')) { e.preventDefault(); const k = editing.kind; endEdit(); if (k === 'p') addBlock('New paragraph.', true); }
});
out.addEventListener('paste', (e) => { // plain text only: pasted formatting would not survive the trip back to wikitext
  if (!editing || editing.kind === 'src' || e.target.closest?.('[contenteditable="true"]') !== editing.el) return;
  e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain').replace(/\s*\n\s*/g, ' '));
});
function setSimple(on) {
  if (on && title.startsWith('Template:')) { $('#ed-simple').checked = false; return toast('Templates are edited in the source.'); }
  endEdit(); simple = on; sel = null;
  localStorage.setItem('yw-simple', on ? '1' : '');
  $('.editor').classList.toggle('simple', on);
  const panes = $('.ed-panes');
  if (on) { panes.dataset.before = panes.dataset.view; panes.dataset.view = 'preview'; } else panes.dataset.view = panes.dataset.before || 'split';
  $$('#ed-view button').forEach((x) => x.classList.toggle('on', x.dataset.view === panes.dataset.view));
  draw();
}
$('#ed-simple').addEventListener('change', (e) => setSimple(e.target.checked));
$('.ed-bar').addEventListener('mousedown', (e) => { if (simple && e.target.closest('button')) e.preventDefault(); }); // keep the text you are editing focused


// ---------- show changes ----------
function diff(a, b) {
  a = a.split('\n'); b = b.split('\n');
  const n = a.length, m = b.length, L = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const rows = []; let i = 0, j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) { rows.push([' ', a[i]]); i++; j++; }
    else if (j < m && (i >= n || L[i][j + 1] >= L[i + 1][j])) rows.push(['+', b[j++]]);
    else rows.push(['-', a[i++]]);
  }
  // keep 2 lines of context around each change
  const keep = rows.map((r, k) => rows.slice(Math.max(0, k - 2), k + 3).some((x) => x[0] !== ' '));
  return rows.map((r, k) => (keep[k] ? `<div class="d${r[0] === '+' ? 'a' : r[0] === '-' ? 'd' : 'c'}"><i>${r[0]}</i>${esc(r[1]) || ' '}</div>` : keep[k - 1] ? '<div class="dgap">⋯</div>' : '')).join('');
}
function diffDialog() {
  const d = diff(original, ta.value);
  modal(`<h3>Your changes</h3>${ta.value === original ? '<p class="muted">No changes yet.</p>' : `<div class="diff">${d}</div>`}`, 'wide');
}

// ---------- publish ----------
function setFront(src, k, v) {
  const m = src.match(/^---\n([\s\S]*?)\n---/); if (!m) return src;
  const re = new RegExp(`^${k}:.*$`, 'm');
  const front = re.test(m[1]) ? m[1].replace(re, `${k}: ${v}`) : `${m[1]}\n${k}: ${v}`;
  return src.replace(m[0], `---\n${front}\n---`);
}
function saveDialog(page, file, sum) {
  if (!me.signedIn) return modal(`<h3>Sign in to save</h3><p>Members of the Yedits Discord can edit. Your draft stays in this browser while you sign in.</p><div class="ed-actions"><a class="btn-discord" href="${loginUrl()}">Sign in with Discord</a></div>`);
  if (!me.member) return modal(`<h3>Only Yedits Discord members can save</h3><p>You are signed in as <b>${esc(me.name)}</b>, but that account is not in the Yedits Discord.${me.invite ? ' Join it, then sign out and in again.' : ''}</p>${me.invite ? `<div class="ed-actions"><a class="btn-discord" href="${esc(me.invite)}" rel="noopener">Join the Yedits Discord</a></div>` : ''}`);
  if (!me.saving) return modal('<h3>Saving is not set up yet</h3><p>The wiki is missing its GitHub connection, so edits cannot be stored. Tell whoever runs the wiki.</p>');
  const m = modal(`<h3>Save “${esc(page.title)}”</h3><p>${base === null ? 'This creates the page' : 'Your edit goes live'} for everyone in about a minute${sum ? `, with the summary “${esc(sum)}”` : ''}. It is credited to <b>${esc(me.name)}</b>.</p><div class="ed-conflict"></div><p class="muted" id="sv-msg" role="status"></p><div class="ed-actions"><button class="ed-primary" id="sv-go">${base === null ? 'Create page' : 'Save changes'}</button></div>`, 'wide');
  const go = $('#sv-go', m.el), msg = $('#sv-msg', m.el);
  go.addEventListener('click', async () => {
    go.disabled = true; msg.textContent = 'Saving…';
    const r = await fetch(`${BASE}api/save`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ file, text: ta.value, base, summary: sum }) }).catch(() => null);
    const j = (await r?.json().catch(() => null)) || {};
    go.disabled = false;
    if (r?.ok) {
      localStorage.removeItem(draftKey()); original = base = ta.value = j.text; schedule(); m.close();
      status.innerHTML = `Saved. <a href="${BASE}wiki/${slug(page.title)}/">View the page</a>: the live site shows the edit in about a minute.`;
      $('#ed-sum').value = ''; toast('Saved');
      return;
    }
    msg.textContent = j.error || 'Could not reach the server. Your draft is still saved in this browser.';
    if (r?.status === 409 && typeof j.current === 'string') { // edit conflict: show what changed and let them decide
      $('.ed-conflict', m.el).innerHTML = `<p>Lines with <b>−</b> are the saved version, <b>+</b> are yours. Check you are not removing their changes, then save again to replace it with yours.</p><div class="diff">${diff(j.current, ta.value)}</div>`;
      base = j.current; go.textContent = 'Replace with my version';
    }
    if (r?.status === 401) { me.signedIn = false; msg.innerHTML = `Your sign-in ran out. <a href="${loginUrl()}">Sign in again</a>; your draft stays here.`; }
  });
}
function publishDialog() {
  if (me) {
    const sum = $('#ed-sum').value.trim();
    let page; try { page = renderSrc(ta.value).page; } catch (e) { toast('Fix the error shown above the preview first'); return; }
    if (!page.title || page.title === 'Untitled') { toast('Give the page a title first'); return; }
    return saveDialog(page, cur?.file || fileFor(page.title), sum);
  }
  let final = setFront(ta.value, 'updated', today());
  const sum = $('#ed-sum').value.trim(); if (sum) final = setFront(final, 'summary', sum.replace(/\n/g, ' '));
  let page; try { page = renderSrc(final).page; } catch (e) { toast('Fix the error shown above the preview first'); return; }
  if (!page.title || page.title === 'Untitled') { toast('Give the page a title first'); return; }
  const file = cur?.file || fileFor(page.title);
  const repo = data.repo;
  const gh = repo ? (cur
    ? `<a class="ed-primary btnlike" data-copy href="https://github.com/${repo}/edit/main/content/${file}" target="_blank" rel="noopener">Copy and open GitHub</a><p class="muted">Your text is copied. On GitHub, select everything in the file, paste, then <b>Commit changes</b>.</p>`
    : `<a class="ed-primary btnlike" data-clear href="https://github.com/${repo}/new/main/content?filename=${encodeURIComponent(file)}&value=${encodeURIComponent(final)}" target="_blank" rel="noopener">Open on GitHub</a><p class="muted">GitHub opens with the new page filled in. Press <b>Commit changes</b>.</p>`)
    : '<p class="muted">This copy of the wiki is not connected to GitHub yet, so publishing means downloading the file and adding it to <code>content/</code>. Once it lives in a GitHub repo, this button sends the edit there instead. One-click saving comes with accounts.</p>';
  const m = modal(`<h3>Publish “${esc(page.title)}”</h3><p>Saved as <code>content/${esc(file)}</code>${sum ? ` with the summary “${esc(sum)}”` : ''}.</p>${gh}<div class="ed-actions"><button id="pb-dl">Download .md</button><button id="pb-copy">Copy text</button></div>`);
  const done = () => { localStorage.removeItem(draftKey()); };
  $('[data-copy]', m.el)?.addEventListener('click', () => { navigator.clipboard.writeText(final); done(); });
  $('[data-clear]', m.el)?.addEventListener('click', done);
  $('#pb-copy', m.el).addEventListener('click', () => navigator.clipboard.writeText(final).then(() => toast('Copied')));
  $('#pb-dl', m.el).addEventListener('click', () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([final], { type: 'text/markdown' })); a.download = file; a.click(); URL.revokeObjectURL(a.href); done(); toast(`Downloaded ${file}`); });
}

// ---------- toolbar ----------
const inText = (fn) => () => (editing && editing.kind !== 'src' ? fn() : toast('Click into some text on the page first'));
const ACT = {
  bold: () => (simple ? inText(() => document.execCommand('bold'))() : wrap('**', '**', 'bold text')),
  italic: () => (simple ? inText(() => document.execCommand('italic'))() : wrap('*', '*', 'italic text')),
  h2: () => (simple ? addBlock('## New section', true) : insertBlock(`## ${selected() || 'New section'}`)),
  list: () => (simple ? addBlock('- First item\n- Second item', true) : insertBlock((selected() || 'First item\nSecond item').split('\n').map((l) => `- ${l.replace(/^[-*]\s*/, '')}`).join('\n'))),
  para: () => addBlock('New paragraph.', true),
  link: linkDialog, image: imageDialog, widget: widgetDialog, page: pageDialog,
  chars: () => (simple && !editing ? toast('Click into some text on the page first') : charsDialog()),
  editwidget: () => editWidgetAtCursor(),
  undo: () => { editing = null; const v = undo.pop(); if (v === undefined) return toast('Nothing to undo'); ta.value = v; sel = null; draw(); },
  ref: () => wrap('<ref>', '</ref>', 'Where this comes from (a link or post)'),
  diff: diffDialog, publish: publishDialog,
  discard: () => { if (!confirm('Throw away your changes and go back to the published version?')) return; editing = null; localStorage.removeItem(draftKey()); ta.value = original; draw(); status.textContent = 'Draft discarded.'; },
};
document.addEventListener('click', (e) => { const b = e.target.closest('[data-ed]'); if (b && ACT[b.dataset.ed]) { e.preventDefault(); ACT[b.dataset.ed](); } });
if (matchMedia('(max-width: 640px)').matches) { $('.ed-panes').dataset.view = 'source'; $$('#ed-view button').forEach((x) => x.classList.toggle('on', x.dataset.view === 'source')); }
$('#ed-view').addEventListener('click', (e) => { const b = e.target.closest('[data-view]'); if (!b) return; $('.ed-panes').dataset.view = b.dataset.view; $$('#ed-view button').forEach((x) => x.classList.toggle('on', x === b)); });
document.addEventListener('keydown', (e) => {
  const mod = e.metaKey || e.ctrlKey; if (!mod) return;
  const inSrc = e.target === ta, inRich = simple && editing && editing.kind !== 'src' && e.target === editing.el;
  if (e.key.toLowerCase() === 'z' && !e.shiftKey && simple && !editing && !e.target.closest?.('input, textarea')) { e.preventDefault(); return ACT.undo(); }
  if (!inSrc && !inRich && e.key.toLowerCase() !== 's') return;
  const k = { b: 'bold', i: 'italic', k: 'link', s: 'publish' }[e.key.toLowerCase()];
  if (k) { e.preventDefault(); ACT[k](); }
});
if (localStorage.getItem('yw-simple')) { $('#ed-simple').checked = true; setSimple(true); }
