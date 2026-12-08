// Shared helpers for the wiki's server functions (Vercel /api/*, or dev.mjs locally).
// Sessions are signed cookies (HMAC), so there is no database. Pages and images live in the GitHub repo:
// saving commits there and Vercel rebuilds the site.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const env = process.env;
export const cfg = {
  site: (env.SITE_URL || 'http://localhost:4173').replace(/\/$/, ''),
  clientId: env.DISCORD_CLIENT_ID || '',
  clientSecret: env.DISCORD_CLIENT_SECRET || '',
  guildId: env.DISCORD_GUILD_ID || '',
  invite: env.DISCORD_INVITE || '',
  ghToken: env.GITHUB_TOKEN || '',
  repo: env.GITHUB_REPO || '',
  branch: env.GITHUB_BRANCH || 'main',
  // local test mode: only through dev.mjs on this computer, never on Vercel. Fake sign-in, saves write to disk.
  local: env.WIKI_LOCAL === '1' && !env.VERCEL,
};
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DAY = 864e5;

function secret() {
  if (env.SESSION_SECRET && env.SESSION_SECRET.length >= 32) return env.SESSION_SECRET;
  if (cfg.local) return 'local-dev-secret-not-for-production-use';
  throw new Error('SESSION_SECRET is not set (needs 32+ characters)');
}
const mac = (p) => crypto.createHmac('sha256', secret()).update(p).digest('base64url');
export const sign = (obj) => { const p = Buffer.from(JSON.stringify(obj)).toString('base64url'); return `${p}.${mac(p)}`; };
export function verify(tok) {
  const [p, s] = String(tok || '').split('.');
  if (!p || !s) return null;
  const want = mac(p);
  if (s.length !== want.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(want))) return null;
  try { const o = JSON.parse(Buffer.from(p, 'base64url').toString()); return o.exp > Date.now() ? o : null; } catch { return null; }
}

export const cookies = (req) => Object.fromEntries(String(req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).filter(([k]) => k).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
export function setCookie(res, name, value, maxAgeSec) {
  const c = `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${cfg.local ? '' : '; Secure'}`;
  const prev = res.getHeader('Set-Cookie');
  res.setHeader('Set-Cookie', [...(Array.isArray(prev) ? prev : prev ? [prev] : []), c]);
}
export const SESSION_DAYS = 7;
export const user = (req) => verify(cookies(req).yw_session);
export const startSession = (res, u) => setCookie(res, 'yw_session', sign({ ...u, exp: Date.now() + SESSION_DAYS * DAY }), SESSION_DAYS * 86400);

export function send(res, status, body, headers = {}) {
  res.statusCode = status;
  for (const [k, v] of Object.entries({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers })) res.setHeader(k, v);
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}
export const redirect = (res, to) => { res.statusCode = 302; res.setHeader('Location', to); res.setHeader('Cache-Control', 'no-store'); res.end(); };
export const query = (req) => Object.fromEntries(new URL(req.url, 'http://x').searchParams);
// only same-site relative paths, so ?next= can't send people elsewhere
export const safeNext = (n) => (typeof n === 'string' && /^\/(?!\/)[^\s\\]*$/.test(n) ? n : '/');

export async function readJson(req, limit = 6e6) {
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  let size = 0; const chunks = [];
  for await (const c of req) { size += c.length; if (size > limit) throw Object.assign(new Error('too large'), { status: 413 }); chunks.push(c); }
  return JSON.parse(Buffer.concat(chunks).toString() || '{}');
}
// writes must come from the wiki's own pages (cookies are SameSite=Lax; this closes the rest)
export function sameOrigin(req) {
  const o = req.headers.origin;
  if (cfg.local) return !o || /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(o);
  return o === cfg.site;
}
export const canSave = () => cfg.local || Boolean(cfg.ghToken && cfg.repo);

// ---------- repo files: GitHub contents API, or the local folder in test mode ----------
async function gh(p, opts = {}) {
  const r = await fetch(`https://api.github.com/repos/${cfg.repo}${p}`, {
    ...opts,
    headers: { Authorization: `Bearer ${cfg.ghToken}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'yedits-wiki', ...(opts.body ? { 'Content-Type': 'application/json' } : {}) },
  });
  if (r.status === 404) return null;
  if (!r.ok) throw Object.assign(new Error(`GitHub ${r.status}: ${(await r.text()).slice(0, 200)}`), { status: 502 });
  return r.json();
}
export async function getFile(p) {
  if (cfg.local) { const f = path.join(ROOT, p); return fs.existsSync(f) ? { sha: 'local', text: fs.readFileSync(f, 'utf8') } : null; }
  const j = await gh(`/contents/${p.split('/').map(encodeURIComponent).join('/')}?ref=${cfg.branch}`);
  return j && { sha: j.sha, text: Buffer.from(j.content, 'base64').toString('utf8') };
}
export async function putFile(p, buf, sha, message, author) {
  if (cfg.local) {
    const f = path.join(ROOT, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, buf);
    try { execFileSync('node', ['build.mjs'], { cwd: ROOT, stdio: 'ignore' }); } catch (e) { /* the build error surfaces when the page is opened */ }
    try { execFileSync('git', ['add', p], { cwd: ROOT }); execFileSync('git', ['-c', `user.name=${author.name}`, '-c', `user.email=${author.email}`, 'commit', '-q', '-m', message, '--', p], { cwd: ROOT }); } catch {}
    return { url: '' };
  }
  const j = await gh(`/contents/${p.split('/').map(encodeURIComponent).join('/')}`, { method: 'PUT', body: JSON.stringify({ message, content: Buffer.from(buf).toString('base64'), sha: sha || undefined, branch: cfg.branch, author }) });
  return { url: j?.commit?.html_url || '' };
}
export async function history(p, n = 30) {
  if (cfg.local) {
    try {
      const out = execFileSync('git', ['log', `-n${n}`, '--format=%H%x1f%an%x1f%aI%x1f%s', '--', p || 'content'], { cwd: ROOT, encoding: 'utf8' });
      return out.trim().split('\n').filter(Boolean).map((l) => { const [sha, author, date, msg] = l.split('\x1f'); return { sha, author, date, msg, url: '' }; });
    } catch { return []; }
  }
  const j = await gh(`/commits?sha=${cfg.branch}&per_page=${n}&path=${encodeURIComponent(p || 'content')}`);
  return (j || []).map((c) => ({ sha: c.sha, author: c.commit.author.name, date: c.commit.author.date, msg: c.commit.message.split('\n')[0], url: c.html_url }));
}
// the live site's page list (titles, aliases, files), to refuse a title another page already has
export async function siteData() {
  try {
    if (cfg.local) return JSON.parse(fs.readFileSync(path.join(ROOT, 'dist/wiki-data.json'), 'utf8'));
    const r = await fetch(`${cfg.site}/wiki-data.json`, { cache: 'no-store' });
    return r.ok ? r.json() : { pages: [] };
  } catch { return { pages: [] }; }
}
export const authorFor = (u) => ({ name: u.name, email: `discord-${u.id}@users.yedits-wiki.invalid` });

// handler wrapper: turns thrown errors into JSON
export const route = (fn) => async (req, res) => {
  try { await fn(req, res); } catch (e) { console.error(e); send(res, e.status || 500, { error: e.status ? e.message : 'Something went wrong on the server.' }); }
};
