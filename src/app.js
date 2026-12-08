// Yedits Wiki reader: settings, search, hover previews, TOC, saved pages. No dependencies.
(() => {
  const BASE = window.YW_BASE || '/';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const layer = () => $('#layer');
  let pagesP;
  const pages = () => (pagesP ||= fetch(BASE + 'pages.json').then((r) => r.json()).then((ps) => ps.map((p) => ({ ...p, sl: p.s.toLowerCase() }))));
  const toast = (msg) => { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.append(t); setTimeout(() => t.remove(), 1800); };
  const cover = (p, cls) => p.i ? `<div class="${cls}"><img src="${esc(p.i.startsWith('http') ? p.i : BASE + p.i)}" alt=""></div>` : `<div class="${cls} gen" style="--c:${esc(p.c || '#6b6b6b')}"><span>${esc(p.ct || p.t.replace(/ era$/, ''))}</span></div>`;

  // ---------- settings ----------
  const DEFAULTS = { theme: 'light', hfont: 'serif', bfont: 'sans', width: 'm', size: 'm', links: 'underline', cover: 'show', fx: 'on' };
  const load = () => { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem('yw-settings') || '{}') }; } catch { return { ...DEFAULTS }; } };
  function set(k, v) {
    const s = load(); s[k] = v;
    localStorage.setItem('yw-settings', JSON.stringify(s));
    document.documentElement.dataset[k] = v;
  }
  const OPTIONS = [
    ['Theme', 'theme', [['light', 'Light'], ['sepia', 'Sepia'], ['dark', 'Dark'], ['auto', 'Auto']]],
    ['Heading font', 'hfont', [['serif', 'Serif'], ['sans', 'Sans']]],
    ['Body font', 'bfont', [['sans', 'Sans'], ['serif', 'Serif']]],
    ['Article width', 'width', [['s', 'S'], ['m', 'M'], ['l', 'L']]],
    ['Font size', 'size', [['s', 'S'], ['m', 'M'], ['l', 'L']]],
    ['Links style', 'links', [['underline', 'Underline'], ['color', 'Color']]],
    ['Cover images', 'cover', [['show', 'Show'], ['hide', 'Hide']]],
    ['Page effects', 'fx', [['on', 'On'], ['off', 'Off']]],
  ];
  function settingsPop() {
    const s = load();
    return `<div class="pop" role="dialog" aria-label="Reading settings">${OPTIONS.map(([label, k, opts]) => `<div class="row"><h5>${label}</h5><div class="seg">${opts.map(([v, l]) => `<button data-k="${k}" data-v="${v}" class="${s[k] === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>`).join('')}<button class="reset" data-reset>Reset to defaults</button></div>`;
  }

  // ---------- popovers ----------
  let openBtn = null;
  function closePop() { $('.pop')?.remove(); openBtn?.setAttribute('aria-expanded', 'false'); openBtn = null; }
  function togglePop(btn, html, bind) {
    const same = openBtn === btn; closePop(); if (same) return;
    layer().insertAdjacentHTML('beforeend', html);
    openBtn = btn; btn.setAttribute('aria-expanded', 'true');
    bind?.($('.pop'));
  }
  document.addEventListener('click', (e) => { if (openBtn && !e.target.closest('.pop, [data-act]')) closePop(); });

  // ---------- saved pages ----------
  const saved = () => JSON.parse(localStorage.getItem('yw-saved') || '[]');
  function syncSave() {
    const t = $('.article')?.dataset.title; const b = $('.save-btn'); if (!t || !b) return;
    b.setAttribute('aria-pressed', saved().some((x) => x.t === t)); b.textContent = b.getAttribute('aria-pressed') === 'true' ? 'Saved' : 'Save';
  }

  // ---------- search ----------
  function score(p, q) {
    const t = p.t.toLowerCase();
    if (t === q) return 100;
    if (t.startsWith(q)) return 80;
    if (p.a.some((a) => a.toLowerCase().startsWith(q))) return 70;
    if (t.includes(q)) return 60;
    if (p.d.toLowerCase().includes(q)) return 40;
    if (p.sl.includes(q)) return 20;
    return 0;
  }
  async function search(q, limit = 8) {
    q = q.trim().toLowerCase(); if (!q) return [];
    return (await pages()).map((p) => [score(p, q), p]).filter(([s]) => s).sort((a, b) => b[0] - a[0] || a[1].t.localeCompare(b[1].t)).slice(0, limit).map(([, p]) => p);
  }
  function openSearch() {
    closePop();
    layer().insertAdjacentHTML('beforeend', `<div class="scrim"><div class="searchbox" role="dialog" aria-label="Search"><input type="search" placeholder="Search the Yedits Wiki" aria-label="Search"><div class="sres"></div></div></div>`);
    const scrim = $('.scrim'), input = $('input', scrim), res = $('.sres', scrim);
    let sel = 0, list = [];
    const close = () => scrim.remove();
    const draw = async () => {
      const q = input.value; list = await search(q); sel = 0;
      res.innerHTML = q.trim() ? (list.map((p, i) => `<a href="${p.u}" class="${i === sel ? 'sel' : ''}">${cover(p, 'card-cover')}<span><b>${esc(p.t)}</b><small>${esc(p.d)}</small></span></a>`).join('') || `<div class="empty">No page called “${esc(q)}”. <a href="${BASE}special/edit/?page=${encodeURIComponent(q.trim())}">Create it</a></div>`) + `<a class="full" href="${BASE}special/search/?q=${encodeURIComponent(q)}">Search full text for “${esc(q)}” →</a>` : '';
    };
    input.addEventListener('input', draw);
    input.addEventListener('keydown', (e) => {
      const links = $$('a:not(.full)', res);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + links.length) % Math.max(links.length, 1); links.forEach((a, i) => a.classList.toggle('sel', i === sel)); }
      if (e.key === 'Enter') { e.preventDefault(); location.href = links[sel]?.href || `${BASE}special/search/?q=${encodeURIComponent(input.value)}`; }
      if (e.key === 'Escape') close();
    });
    scrim.addEventListener('click', (e) => { if (e.target === scrim) close(); });
    input.focus();
  }
  async function searchPage() {
    const box = $('#search-results'); if (!box) return;
    const q = new URLSearchParams(location.search).get('q') || '';
    $('.search-page input').value = q; if (!q) return;
    const hits = await search(q, 50); const ql = q.toLowerCase();
    box.innerHTML = `<p class="muted">${hits.length} result${hits.length === 1 ? '' : 's'} for “${esc(q)}”</p>` + hits.map((p) => {
      const i = p.sl.indexOf(ql); const snip = i < 0 ? p.d : '…' + p.s.slice(Math.max(0, i - 70), i + 110) + '…';
      return `<div class="sr"><a href="${p.u}">${esc(p.t)}</a><p>${esc(snip).replace(new RegExp(ql.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), (m) => `<mark>${m}</mark>`)}</p></div>`;
    }).join('');
  }

  // ---------- hover previews ----------
  let card, showT, hideT;
  function hidePreview() { clearTimeout(showT); hideT = setTimeout(() => card?.classList.remove('show'), 180); }
  document.addEventListener('mouseover', (e) => {
    const a = e.target.closest('a.wl[data-page]');
    if (e.target.closest('.preview')) { clearTimeout(hideT); return; }
    if (!a || matchMedia('(hover: none)').matches) return;
    clearTimeout(hideT); clearTimeout(showT);
    showT = setTimeout(async () => {
      const p = (await pages()).find((x) => x.t === a.dataset.page); if (!p) return;
      if (!card) { card = document.createElement('div'); card.className = 'preview'; document.body.append(card); card.addEventListener('mouseleave', hidePreview); }
      card.innerHTML = `${cover(p, 'card-cover')}<div><h4>${esc(p.t)}</h4><div class="pd">${esc(p.d)}</div><p>${esc(p.x)}</p></div><div class="pf"><a href="${p.u}">Open article</a></div>`;
      const r = a.getBoundingClientRect(); const w = 380;
      const left = Math.min(Math.max(12, r.left + r.width / 2 - w / 2), innerWidth - w - 12);
      const below = r.bottom + 230 < innerHeight;
      card.style.left = left + 'px'; card.style.top = (below ? r.bottom + 8 : r.top - card.offsetHeight - 8) + 'px';
      card.classList.add('show');
      if (!below) card.style.top = (r.top - card.offsetHeight - 8) + 'px';
    }, 350);
  });
  document.addEventListener('mouseout', (e) => { if (e.target.closest('a.wl[data-page]')) hidePreview(); });

  // ---------- TOC + sections ----------
  function toc() {
    const links = $$('.toc a[href^="#"]:not(.toc-title)'); if (!links.length) return;
    $$('.toc-exp').forEach((b) => b.addEventListener('click', () => b.parentElement.classList.toggle('open')));
    const map = new Map(links.map((a) => [decodeURIComponent(a.hash.slice(1)), a]));
    const heads = [...map.keys()].map((id) => document.getElementById(id)).filter(Boolean);
    const spy = () => {
      let cur = heads[0];
      for (const h of heads) if (h.getBoundingClientRect().top < 120) cur = h;
      links.forEach((a) => a.classList.remove('active'));
      const a = map.get(cur.id); a.classList.add('active');
      $$('.toc li.has-kids').forEach((li) => li.classList.toggle('open', li.contains(a) || li.classList.contains('pinned')));
    };
    addEventListener('scroll', spy, { passive: true }); spy();
  }
  function sections(root = document) {
    $$('.sec-toggle', root).forEach((b) => b.addEventListener('click', () => { const s = b.closest('.sec'); s.classList.toggle('closed'); b.setAttribute('aria-expanded', !s.classList.contains('closed')); }));
    // opening a link to a section inside a collapsed one re-opens it
    if (root === document) addEventListener('hashchange', () => document.getElementById(location.hash.slice(1))?.closest('.sec')?.classList.remove('closed'));
  }

  // ---------- main page: on this day ----------
  function onThisDay() {
    const el = $('#otd'); if (!el) return;
    const all = JSON.parse(el.dataset.otd); if (!all.length) return;
    const now = new Date(); const md = (d) => String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const today = md(now);
    const sorted = [...all].sort((a, b) => a.md.localeCompare(b.md));
    const upcoming = [...sorted.filter((o) => o.md >= today), ...sorted.filter((o) => o.md < today)].slice(0, 4);
    const label = (m) => new Date(`2000-${m}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    el.innerHTML = `<ul class="otd">${upcoming.map((o) => `<li><b>${o.md === today ? 'Today' : label(o.md)}</b> ${o.text} <a class="wl" data-page="${esc(o.page)}" href="${o.u}">→</a></li>`).join('')}</ul>`;
  }

  // ---------- actions ----------
  const ACTS = {
    search: openSearch,
    settings: (b) => togglePop(b, settingsPop(), (pop) => pop.addEventListener('click', (e) => {
      const o = e.target.closest('[data-k]');
      if (o) { set(o.dataset.k, o.dataset.v); if (o.dataset.k === 'fx') { $('.snow')?.remove(); effects(); } $$(`[data-k="${o.dataset.k}"]`, pop).forEach((x) => x.classList.toggle('on', x === o)); }
      if (e.target.closest('[data-reset]')) { localStorage.removeItem('yw-settings'); for (const k in DEFAULTS) document.documentElement.dataset[k] = DEFAULTS[k]; closePop(); }
    })),
    theme: () => { const dark = load().theme === 'dark' || (load().theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches); set('theme', dark ? 'light' : 'dark'); },
    saved: (b) => { const s = saved(); togglePop(b, `<div class="pop"><h5>Saved pages</h5>${s.length ? `<ul>${s.map((x) => `<li><a href="${x.u}">${esc(x.t)}</a></li>`).join('')}</ul>` : '<p class="muted">Nothing saved yet. Use “Save” on any article to keep it here (stored in this browser).</p>'}</div>`); },
    save: () => {
      const t = $('.article').dataset.title; let s = saved();
      s = s.some((x) => x.t === t) ? s.filter((x) => x.t !== t) : [{ t, u: location.pathname }, ...s];
      localStorage.setItem('yw-saved', JSON.stringify(s)); syncSave(); toast(s.some((x) => x.t === t) ? 'Saved to this browser' : 'Removed from saved');
    },
    'win-close': () => { $('.win').hidden = true; $('.win-closed').hidden = false; },
    'win-open': () => { $('.win').hidden = false; $('.win-closed').hidden = true; },
    account: async (b) => {
      const m = await me();
      if (!m) return toast('Sign-in works once the wiki is online. Reading is open to everyone.');
      const next = encodeURIComponent(location.pathname + location.search);
      togglePop(b, m.signedIn
        ? `<div class="pop acct"><div class="acct-who">${m.avatar ? `<img src="${esc(m.avatar)}" alt="">` : ''}<b>${esc(m.name)}</b></div><p class="muted">${m.member ? 'You can edit any page. Edits go live in about a minute.' : 'You are signed in, but only members of the Yedits Discord can edit.'}</p>${!m.member && m.invite ? `<a class="btn-discord" href="${esc(m.invite)}" rel="noopener">Join the Yedits Discord</a><p class="muted">Then sign out and in again.</p>` : ''}<a class="acct-out" href="${BASE}api/auth/logout?next=${next}">Sign out</a></div>`
        : `<div class="pop acct"><h5>Yedits Wiki account</h5><p class="muted">Anyone can read. Members of the Yedits Discord can edit.</p><a class="btn-discord" href="${BASE}api/auth/login?next=${next}">Sign in with Discord</a></div>`);
    },
    'copy-link': () => navigator.clipboard.writeText(location.href.split('#')[0]).then(() => toast('Link copied')),
    cite: () => { const t = $('.article').dataset.title; navigator.clipboard.writeText(`“${t}.” Yedits Wiki. ${location.href.split('#')[0]} (accessed ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}).`).then(() => toast('Citation copied')); },
    drawer: () => $('#rail-left').classList.toggle('open'),
    'rail-switch': (b) => { const toc = $('.toc'), nav = $('.site-nav.alt'); const showNav = nav.hidden; nav.hidden = !showNav; toc.hidden = showNav; $('span', b).textContent = showNav ? 'Contents' : 'Site menu'; },
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b || !ACTS[b.dataset.act]) return;
    e.preventDefault(); ACTS[b.dataset.act](b);
  });
  // phone drawer: a link inside or a tap outside closes it
  document.addEventListener('click', (e) => { const rl = $('#rail-left'); if (!rl.classList.contains('open') || e.target.closest('[data-act="drawer"]')) return; if (e.target.closest('#rail-left a') || !e.target.closest('#rail-left')) rl.classList.remove('open'); });
  document.addEventListener('keydown', (e) => {
    if ((e.key === '/' || (e.key === 'k' && (e.metaKey || e.ctrlKey))) && !e.target.closest('input, textarea')) { e.preventDefault(); openSearch(); }
    if (e.key === 'Escape') { closePop(); $('.scrim')?.remove(); }
  });


  // ---------- music square + now-playing dock (one player for the whole page) ----------
  const audio = new Audio(); audio.preload = 'none'; audio.loop = true; // sound widgets always loop
  let dock, cur = '';
  const squares = () => $$(`.sq[data-src="${CSS.escape(cur)}"]`);
  function ensureDock() {
    if (dock) return dock;
    dock = document.createElement('div'); dock.className = 'dock'; dock.setAttribute('role', 'region'); dock.setAttribute('aria-label', 'Now playing');
    dock.innerHTML = '<div class="dock-disc"></div><div class="dock-t"><b></b><small>Now playing · loops</small></div><button class="sq" data-dock aria-label="Play or pause"><span class="sq-ico"></span></button><button class="x" data-dock-x aria-label="Close player">×</button>';
    document.body.append(dock);
    dock.querySelector('[data-dock]').addEventListener('click', () => (audio.paused ? audio.play() : audio.pause()));
    dock.querySelector('[data-dock-x]').addEventListener('click', () => { audio.pause(); dock.classList.remove('show'); });
    return dock;
  }
  function sync() {
    const playing = !audio.paused;
    $$('.sq').forEach((b) => { const mine = b.dataset.src === cur || b.hasAttribute('data-dock'); b.classList.toggle('playing', mine && playing); b.setAttribute('aria-pressed', mine && playing); });
    dock?.classList.toggle('playing', playing);
  }
  function play(btn) {
    const src = btn.dataset.src;
    if (src === cur) { audio.paused ? audio.play() : audio.pause(); return; }
    cur = src; audio.src = src; audio.play().catch(() => toast('Could not play this file'));
    const d = ensureDock(); d.style.setProperty('--c', btn.dataset.cover || '#555'); $('b', d).textContent = btn.dataset.label || 'Audio';
    requestAnimationFrame(() => d.classList.add('show'));
  }
  ['play', 'pause', 'ended'].forEach((ev) => audio.addEventListener(ev, sync));
  document.addEventListener('click', (e) => { const b = e.target.closest('.sq[data-src]'); if (b) { e.preventDefault(); play(b); } });

  // ---------- widgets ----------
  function widgets(root = document) {
    // more than 2 yeboxes in a row: fold the rest behind [Expand]
    $$('.yebox', root).filter((b) => !b.previousElementSibling?.classList.contains('yebox')).forEach((first) => {
      const run = [first]; let n = first.nextElementSibling;
      while (n?.classList.contains('yebox')) { run.push(n); n = n.nextElementSibling; }
      if (run.length <= 2) return;
      run.slice(2).forEach((b) => b.classList.add('yb-hidden'));
      const more = document.createElement('button'); more.className = 'yb-more'; more.textContent = `[Expand · ${run.length - 2} more]`;
      more.addEventListener('click', () => { run.forEach((b) => b.classList.remove('yb-hidden')); more.remove(); });
      run[1].after(more);
    });
    // tabs
    $$('.tabbox', root).forEach((box) => {
      const panels = $$(':scope > .tabpanel', box); if (!panels.length) return;
      const bar = document.createElement('div'); bar.className = 'tabbar'; bar.setAttribute('role', 'tablist');
      panels.forEach((p, i) => { const b = document.createElement('button'); b.textContent = p.dataset.tab; b.setAttribute('role', 'tab'); b.addEventListener('click', () => { panels.forEach((x, k) => x.classList.toggle('on', k === i)); $$('button', bar).forEach((x, k) => x.classList.toggle('on', k === i)); }); bar.append(b); });
      box.prepend(bar); box.classList.add('js'); bar.firstChild.click();
    });
    // quote rotator: random start, prev/next
    $$('.qrot', root).forEach((f) => {
      const qs = $$('.q', f); let i = Math.floor(Math.random() * qs.length);
      const show = () => { qs.forEach((q, k) => q.classList.toggle('on', k === i)); $('.qnav span', f).textContent = `${i + 1} / ${qs.length}`; };
      $$('[data-q]', f).forEach((b) => b.addEventListener('click', () => { i = (i + +b.dataset.q + qs.length) % qs.length; show(); }));
      f.classList.add('js'); show();
    });
    $$('.fx-spoiler', root).forEach((s) => s.addEventListener('click', () => s.classList.toggle('on')));
    // sound widgets with several songs: pick one per page load
    $$('.sq[data-srcs]', root).forEach((b) => { const l = JSON.parse(b.dataset.srcs); b.dataset.src = l[Math.floor(Math.random() * l.length)]; });
    // :::random shows one variant per visit
    $$('.rand', root).forEach((r) => { const items = $$(':scope > .rand-item', r); items[Math.floor(Math.random() * items.length)]?.classList.add('on'); });
    // :::poll: no server yet, so the vote is kept in this browser
    $$('.poll', root).forEach((f) => {
      const k = 'yw-poll:' + f.dataset.poll, mark = () => { const v = localStorage.getItem(k); $$('button', f).forEach((b) => b.classList.toggle('on', b.dataset.i === v)); f.classList.toggle('voted', v !== null); };
      f.addEventListener('click', (e) => { const b = e.target.closest('button[data-i]'); if (!b) return; localStorage.setItem(k, b.dataset.i); mark(); toast('Vote saved on this device'); });
      mark();
    });
    // main page: tagline, daily pick, mission countdowns, sortable tables
    const tl = $('[data-taglines]'); if (tl) { const t = JSON.parse(tl.dataset.taglines); tl.textContent = `“${t[Math.floor(Math.random() * t.length)]}”`; }
    const daily = $('#daily'); if (daily) {
      const list = JSON.parse(daily.dataset.daily); const day = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0)) / 864e5);
      const d = list[day % list.length];
      daily.innerHTML = `<a class="daily-tile" href="${d.u}" style="--c:${esc(d.color)}">${esc(d.title)}</a><p>${d.html}</p>`;
    }
    $$('.countdown').forEach((c) => { const days = Math.ceil((new Date(c.dataset.ends + 'T23:59:59') - Date.now()) / 864e5); c.textContent = days < 0 ? 'ended' : days === 0 ? 'ends today' : `ends in ${days} day${days === 1 ? '' : 's'}`; });
    $$('table.sortable', root).forEach((t) => $$('th', t).forEach((th, col) => th.addEventListener('click', () => {
      const asc = th.dataset.dir !== 'asc'; th.dataset.dir = asc ? 'asc' : 'desc';
      const rows = $$('tbody tr', t); const val = (r) => r.children[col].textContent.trim();
      rows.sort((a, b) => (th.dataset.sort === 'n' ? val(a) - val(b) : val(a).localeCompare(val(b))) * (asc ? 1 : -1)).forEach((r) => r.parentNode.append(r));
    })));
  }

  // ---------- page effects ----------
  function effects() {
    const fx = document.body.dataset.effect;
    if (fx !== 'snow' || load().fx === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = document.createElement('div'); box.className = 'snow'; box.setAttribute('aria-hidden', 'true');
    box.innerHTML = Array.from({ length: 40 }, () => { const s = 2 + Math.random() * 4; return `<i style="left:${Math.random() * 100}%;width:${s}px;height:${s}px;opacity:${0.4 + Math.random() * 0.5};--dx:${(Math.random() - 0.5) * 120}px;animation-duration:${8 + Math.random() * 10}s;animation-delay:-${Math.random() * 18}s"></i>`; }).join('');
    document.body.append(box);
  }

  // ---------- lightbox: gallery images, infobox images, file pages ----------
  function lightbox(list, i) {
    const lb = document.createElement('div'); lb.className = 'lightbox'; lb.setAttribute('role', 'dialog'); lb.setAttribute('aria-label', 'Image viewer');
    const draw = () => {
      const it = list[i];
      lb.innerHTML = `<img src="${esc(it.src)}" alt="${esc(it.alt)}"><div class="lb-cap">${it.cap || ''}<span class="lb-meta">${list.length > 1 ? `${i + 1} / ${list.length}` : ''}${it.file ? `${list.length > 1 ? ' · ' : ''}<a href="${esc(it.file)}">File details</a>` : ''}</span></div><button class="lb-btn lb-close" aria-label="Close">×</button>${list.length > 1 ? '<button class="lb-btn lb-prev" aria-label="Previous">‹</button><button class="lb-btn lb-next" aria-label="Next">›</button>' : ''}`;
    };
    const go = (d) => { i = (i + d + list.length) % list.length; draw(); };
    const close = () => { lb.remove(); removeEventListener('keydown', key); };
    const key = (e) => { if (e.key === 'Escape') close(); if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); };
    lb.addEventListener('click', (e) => { if (e.target.closest('.lb-close') || e.target === lb) close(); else if (e.target.closest('.lb-prev')) go(-1); else if (e.target.closest('.lb-next')) go(1); });
    addEventListener('keydown', key); draw(); document.body.append(lb); $('.lb-close', lb).focus();
  }
  document.addEventListener('click', (e) => {
    const t = e.target.closest('button.g-thumb, .ib-cover img'); if (!t) return;
    e.preventDefault();
    if (t.matches('.ib-cover img')) return lightbox([{ src: t.src, alt: '', cap: esc($('.art-head h1')?.textContent || '') }], 0);
    const thumbs = $$('button.g-thumb', t.closest('.gallery') || t.parentElement);
    lightbox(thumbs.map((b) => ({ src: b.dataset.full, alt: $('img', b).alt, cap: b.closest('figure')?.querySelector('figcaption')?.innerHTML || '', file: b.dataset.file })), thumbs.indexOf(t));
  });

  // live edit history from the server (/api/history). Without it (static hosting) the built list stays.
  async function history() {
    const el = $('[data-history]'); if (!el) return;
    const q = new URLSearchParams(location.search), file = el.dataset.file || q.get('file') || '';
    if (q.get('page')) $$('[data-page-title]').forEach((x) => (x.textContent = q.get('page')));
    const r = await fetch(`${BASE}api/history${file ? `?file=${encodeURIComponent(file)}` : ''}`).catch(() => null);
    const j = r?.ok && /json/.test(r.headers.get('content-type') || '') ? await r.json().catch(() => null) : null;
    if (!j) return;
    const idx = file ? [] : await pages();
    const day = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    el.innerHTML = j.edits.length ? `<ol class="rc hist">${j.edits.map((c) => {
      const m = c.msg.match(/^(Edit|Create) (.+?)(?:: (.*))?$/);
      const pg = m && !file && idx.find((p) => p.t === m[2].trim());
      const what = m && !file ? (pg ? `<a href="${pg.u}">${esc(pg.t)}</a>` : `<b>${esc(m[2])}</b>`) : '';
      return `<li><time>${day(c.date)}</time>${what}<span class="rc-sum">${esc(m ? (m[3] || (m[1] === 'Create' ? 'Created the page' : 'Edited')) : c.msg)}</span><span class="rc-user">by ${esc(c.author)}${c.url ? ` · <a href="${esc(c.url)}" rel="noopener">changes</a>` : ''}</span></li>`;
    }).join('')}</ol>` : '<p class="muted">No edits yet.</p>';
  }
  let meP;
  const me = () => (meP ||= fetch(`${BASE}api/me`).then((r) => (r.ok && /json/.test(r.headers.get('content-type') || '') ? r.json() : null)).catch(() => null));
  history();

  window.YW = { me, toast, init: (root) => { widgets(root); sections(root); }, random: async () => { const p = await pages(); location.replace(p[Math.floor(Math.random() * p.length)].u); } };
  toc(); sections(); syncSave(); onThisDay(); searchPage(); widgets(); effects();
})();
