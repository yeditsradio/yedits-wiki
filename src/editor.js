// In-browser page editor: toolbar, widget inserter, live preview (same renderer as the build),
// autosaved drafts, "show changes" diff, and saving: one click for signed-in Discord members (/api/save),
// or GitHub / a .md download when the wiki runs without its server.
import { marked } from './marked.esm.js';
import { createWiki, parseFront, pageFrom, WIDGETS, widgetSnippet, templateParams, esc, anchor, key, slug, fileFor } from './wikitext.js';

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
const skeleton = (t) => `---\ntitle: ${t}\ndescription: \ncategories: [${t.startsWith('Talk:') ? 'Talk pages' : ''}]\ncreated: ${today()}\nupdated: ${today()}\nauthors: []\n---\n${t.startsWith('Talk:') ? `## New topic\n\nWrite your comment here.\n` : `**${t || 'Page title'}** is …\n\n## Section\n\nWrite here.\n`}`;
// the server's copy is fresher than the built one (which lags each rebuild by about a minute)
const fresh = me && cur ? await fetch(`${BASE}api/source?file=${encodeURIComponent(cur.file)}`).then((r) => (r.ok ? r.json() : null)).catch(() => null) : null;
let original = fresh?.text ?? (cur ? await fetch(`${BASE}source/${cur.file}`).then((r) => r.text()) : skeleton(title));
let base = cur ? original : null; // what the server should still have when we save; null = a new page
const draftKey = () => 'yw-draft:' + key(title || '(new)');
const draft = JSON.parse(localStorage.getItem(draftKey()) || 'null');

$('#ed-title').textContent = title || 'New page';
document.title = `Editing ${title || 'a new page'} - Yedits Wiki`;
if (!title) { $('.ed-new').hidden = false; $('#ed-newtitle').addEventListener('input', (e) => { const t = e.target.value; ta.value = ta.value.replace(/^title:.*$/m, `title: ${t}`).replace(/^\*\*[^*\n]*\*\* is/m, `**${t}** is`); schedule(); }); }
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
function renderSrc(src) {
  const { meta, body } = parseFront(src);
  const page = pageFrom(meta, body, cur?.file || fileFor(meta.title || title || 'new'));
  page.title ||= title || 'Untitled';
  let extra = [];
  if (page.title.startsWith('Template:')) { // preview a template through its usage line
    const name = page.title.slice(9);
    extra = [{ name, body: page.body }]; page.body = page.usage || `{{${name}}}`;
  }
  const wiki = wikiFor(page, extra);
  const r = wiki.render(page);
  return { page, html: `<header class="art-head"><h1>${esc(page.title)}</h1>${page.description ? `<p class="art-desc">${esc(page.description)}</p>` : ''}</header>${wiki.infobox(page)}<div class="prose">${r.html}</div>${(page.navboxes || []).map((n) => wiki.renderNavbox(n, page)).join('')}${page.categories.length ? `<div class="catlinks"><span>Categories:</span>${page.categories.map((c) => `<a href="${wiki.catUrl(c)}">${esc(c)}</a>`).join('')}</div>` : ''}` };
}
let timer;
function schedule() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    localStorage.setItem(draftKey(), JSON.stringify({ src: ta.value, at: Date.now() }));
    if (ta.value === original) localStorage.removeItem(draftKey());
    try { out.innerHTML = renderSrc(ta.value).html; err.hidden = true; window.YW?.init(out); }
    catch (e) { err.textContent = `This would stop the build: ${e.message.replace(/^[^:]+\.md: /, '')}`; err.hidden = false; }
  }, 200);
}
ta.addEventListener('input', schedule);
schedule();

// ---------- text helpers (execCommand keeps the textarea's undo history) ----------
function insert(text, s0 = text.length, s1 = s0) {
  ta.focus(); const at = ta.selectionStart;
  if (!document.execCommand('insertText', false, text)) { ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, 'end'); schedule(); }
  ta.setSelectionRange(at + s0, at + s1);
}
const selected = () => ta.value.slice(ta.selectionStart, ta.selectionEnd);
function wrap(a, b, ph) { const t = selected() || ph; insert(a + t + b, a.length, a.length + t.length); }
function insertBlock(text) {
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
  const w = $('.ed-modal-wrap'); const close = () => { w.remove(); ta.focus(); };
  w.addEventListener('click', (e) => { if (e.target === w || e.target.closest('.ed-x')) close(); });
  w.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  return { el: $('.ed-modal', w), close };
}
const cats = [...new Set(data.pages.flatMap((p) => p.categories))].sort();
document.body.insertAdjacentHTML('beforeend', `<datalist id="dl-pages">${data.pages.map((p) => `<option value="${esc(p.title)}">`).join('')}</datalist><datalist id="dl-cats">${cats.map((c) => `<option value="${esc(c)}">`).join('')}</datalist>`);

function linkDialog() {
  const m = modal(`<h3>Link to a page</h3><label>Page <input id="lk-t" list="dl-pages" value="${esc(selected())}" placeholder="Start typing a title"></label><label>Text shown (optional) <input id="lk-l"></label><p class="muted" id="lk-note"></p><div class="ed-actions"><button class="ed-primary" id="lk-go">Insert link</button></div>`);
  const t = $('#lk-t', m.el), note = $('#lk-note', m.el);
  const check = () => { note.textContent = !t.value.trim() ? '' : findPage(t.value) ? '✓ This page exists.' : 'This page does not exist yet. The link will show red until someone writes it.'; };
  t.addEventListener('input', check); check(); t.focus();
  $('#lk-go', m.el).addEventListener('click', () => { const l = $('#lk-l', m.el).value.trim(); m.close(); if (t.value.trim()) insert(`[[${t.value.trim()}${l ? '|' + l : ''}]]`); });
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
function fieldHtml(f) {
  const id = `wf-${f.k}`, lab = `<span>${esc(f.label)}</span>`;
  if (f.type === 'select') return `<label>${lab}<select id="${id}">${optList(f.opts).map((o) => `<option${o === f.ex ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
  if (f.type === 'color') return `<label class="row">${lab}<input type="color" id="${id}" value="${esc(f.ex || '#555555')}"></label>`;
  if (f.type === 'audio') { const ex = String(f.ex).split(',').map((x) => x.trim()); return `<label>${lab}<select id="${id}" multiple size="4">${data.files.filter(isAudio).map((a) => `<option${ex.includes(a) ? ' selected' : ''}>${esc(a)}</option>`).join('')}</select><small class="muted">Pick several (Ctrl/⌘-click) and one plays at random on each visit.</small></label>`; }
  if (f.type === 'images') return `<label>${lab}<textarea id="${id}" rows="4">${esc(f.ex)}</textarea></label><div class="pick mini">${data.files.filter(isImg).map((i) => `<button type="button" data-add="${esc(i)}" title="Add ${esc(i)}"><img loading="lazy" src="${BASE}${esc(i)}" alt=""></button>`).join('')}</div>`;
  if (f.type === 'textarea' || String(f.ex).includes('\n')) return `<label>${lab}<textarea id="${id}" rows="4">${esc(f.ex)}</textarea></label>`;
  const list = f.type === 'page' ? ' list="dl-pages"' : f.type === 'cat' ? ' list="dl-cats"' : '';
  return `<label>${lab}<input id="${id}" value="${esc(f.ex)}"${list}></label>`;
}
function widgetDialog() {
  const community = data.templates.map((t) => ({ id: t.name, group: 'Community templates', desc: t.description || `Template:${t.name}`, fields: templateParams(t.body).map((k) => ({ k, label: k, ex: '' })) }));
  const all = [...WIDGETS, ...community];
  const groups = Object.groupBy(all, (w) => w.group);
  const m = modal(`<div class="wd"><aside><input type="search" placeholder="Filter widgets" aria-label="Filter widgets"><nav>${Object.entries(groups).map(([g, ws]) => `<h5>${esc(g)}</h5>${ws.map((w) => `<button data-w="${esc(w.id)}" data-s="${esc((w.id + ' ' + (w.label || '') + ' ' + w.desc + ' ' + g).toLowerCase())}">${esc(w.label || w.id)}</button>`).join('')}`).join('')}</nav></aside><section class="wd-form"><p class="muted">Pick a widget on the left. You fill in the boxes and see the result before inserting it.</p></section></div>`, 'wide tall');
  const form = $('.wd-form', m.el);
  $('aside input', m.el).addEventListener('input', (e) => { const q = e.target.value.toLowerCase(); $$('nav button', m.el).forEach((b) => (b.hidden = !b.dataset.s.includes(q))); });
  $('aside input', m.el).focus();
  $('nav', m.el).addEventListener('click', (e) => {
    const b = e.target.closest('button[data-w]'); if (!b) return;
    $$('nav button', m.el).forEach((x) => x.classList.toggle('on', x === b)); $('.wd', m.el).classList.add('picked');
    const w = all.find((x) => x.id === b.dataset.w);
    form.innerHTML = `<button class="wd-back" type="button">← All widgets</button><h3>${esc(w.label || w.id)}</h3><p class="muted">${esc(w.desc)}</p><div class="wd-fields">${w.fields.map(fieldHtml).join('') || '<p class="muted">No settings. Just insert it.</p>'}</div><h5>Code</h5><pre class="wd-code"></pre><h5>Preview</h5><div class="wd-prev prose"></div><div class="ed-actions"><button class="ed-primary" id="wd-go">Insert</button></div>`;
    const val = (el) => (el.multiple ? [...el.selectedOptions].map((o) => o.value).join(', ') : el.value.trim());
    const vals = () => Object.fromEntries(w.fields.map((f) => [f.k, val($(`#wf-${CSS.escape(f.k)}`, form))]));
    const draw = () => {
      const snip = widgetSnippet(w, vals());
      $('.wd-code', form).textContent = snip;
      try { const { html } = renderSrc(`---\ntitle: Widget preview\n---\n${snip}`); $('.wd-prev', form).innerHTML = html.replace(/^<header[\s\S]*?<\/header>/, ''); window.YW?.init($('.wd-prev', form)); }
      catch (e2) { $('.wd-prev', form).innerHTML = `<p class="ed-err">${esc(e2.message.replace(/^[^:]+: /, ''))}</p>`; }
    };
    $('.wd-back', form).addEventListener('click', () => $('.wd', m.el).classList.remove('picked'));
    form.oninput = draw;
    form.onclick = (e2) => { const a = e2.target.closest('[data-add]'); if (a) { const t = $('textarea', form); t.value = (t.value.trim() ? t.value.trim() + '\n' : '') + `${a.dataset.add} | `; draw(); } };
    $('#wd-go', form).addEventListener('click', () => { const snip = widgetSnippet(w, vals()); m.close(); w.block || /^\{\{(gigastub|notastub|stub|example|unverified|cleanup|disambig|yebox|quote|navbox|says|youtube|tiktok|video|pagelist|createbox|reflist|main|about)\b/.test(snip) ? insertBlock(snip) : insert(snip); });
    draw();
  });
}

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
const ACT = {
  bold: () => wrap('**', '**', 'bold text'),
  italic: () => wrap('*', '*', 'italic text'),
  h2: () => insertBlock(`## ${selected() || 'New section'}`),
  list: () => insertBlock((selected() || 'First item\nSecond item').split('\n').map((l) => `- ${l.replace(/^[-*]\s*/, '')}`).join('\n')),
  link: linkDialog, image: imageDialog, chars: charsDialog, widget: widgetDialog,
  ref: () => wrap('<ref>', '</ref>', 'Where this comes from (a link or post)'),
  diff: diffDialog, publish: publishDialog,
  discard: () => { if (!confirm('Throw away your changes and go back to the published version?')) return; localStorage.removeItem(draftKey()); ta.value = original; schedule(); status.textContent = 'Draft discarded.'; },
};
document.addEventListener('click', (e) => { const b = e.target.closest('[data-ed]'); if (b && ACT[b.dataset.ed]) { e.preventDefault(); ACT[b.dataset.ed](); } });
if (matchMedia('(max-width: 640px)').matches) { $('.ed-panes').dataset.view = 'source'; $$('#ed-view button').forEach((x) => x.classList.toggle('on', x.dataset.view === 'source')); }
$('#ed-view').addEventListener('click', (e) => { const b = e.target.closest('[data-view]'); if (!b) return; $('.ed-panes').dataset.view = b.dataset.view; $$('#ed-view button').forEach((x) => x.classList.toggle('on', x === b)); });
ta.addEventListener('keydown', (e) => {
  const mod = e.metaKey || e.ctrlKey; if (!mod) return;
  const k = { b: 'bold', i: 'italic', k: 'link', s: 'publish' }[e.key.toLowerCase()];
  if (k) { e.preventDefault(); ACT[k](); }
});
