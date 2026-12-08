// POST /api/save {file, text, base, summary}  -> commits content/<file> as the signed-in Discord member.
// base = the text the editor started from (null for a new page); a mismatch means someone saved in between.
import { route, send, user, readJson, sameOrigin, canSave, getFile, putFile, authorFor, siteData } from './_lib.js';

const today = () => new Date().toISOString().slice(0, 10);
const front = (text) => text.match(/^---\n([\s\S]*?)\n---/);
function setLine(text, k, v) {
  const m = front(text); const re = new RegExp(`^${k}:.*$`, 'm');
  const f = re.test(m[1]) ? m[1].replace(re, `${k}: ${v}`) : `${m[1]}\n${k}: ${v}`;
  return text.replace(m[0], `---\n${f}\n---`);
}

export default route(async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
  if (!sameOrigin(req)) return send(res, 403, { error: 'Edits must come from the wiki itself.' });
  const u = user(req);
  if (!u) return send(res, 401, { error: 'Sign in with Discord to save.' });
  if (!u.member) return send(res, 403, { error: 'Only members of the Yedits Discord can edit.' });
  if (!canSave()) return send(res, 503, { error: 'Saving is not set up on this copy of the wiki yet.' });

  const body = await readJson(req, 4e5);
  const { file, base = null, summary = '' } = body;
  let { text } = body;
  if (!/^[a-z0-9][a-z0-9-]{0,80}\.md$/.test(file || '')) return send(res, 400, { error: 'Bad file name.' });
  if (typeof text !== 'string' || text.length > 2e5) return send(res, 400, { error: 'The page is empty or too long.' });
  text = text.replace(/\r\n/g, '\n');
  const m = front(text); const title = m && (m[1].match(/^title:\s*(.+)$/m) || [])[1]?.trim();
  if (!title) return send(res, 400, { error: 'The page needs a title: line in its header.' });
  if (/^special:/i.test(title)) return send(res, 400, { error: 'Special: pages are made by the wiki itself.' });

  const k = (t) => String(t).trim().replace(/_/g, ' ').toLowerCase();
  const clash = (await siteData()).pages.find((p) => p.file !== file && [p.title, ...(p.aliases || [])].some((t) => k(t) === k(title)));
  if (clash) return send(res, 409, { error: `The title "${title}" is already used by the page "${clash.title}".` });

  const path = `content/${file}`;
  const cur = await getFile(path);
  if (base === null && cur) return send(res, 409, { error: 'A page with this file name already exists.', current: cur.text });
  if (base !== null && (!cur || cur.text !== String(base).replace(/\r\n/g, '\n'))) return send(res, 409, { error: 'Someone saved this page after you opened it.', current: cur?.text ?? '' });

  // trusted values set here, not by the browser: date, editor credit, signatures
  const name = u.name.replace(/[[\]|,:\n]/g, '').trim() || `user${u.id}`;
  text = setLine(text, 'updated', today());
  if (summary) text = setLine(text, 'summary', String(summary).replace(/\n/g, ' ').slice(0, 200));
  const authors = ((front(text)[1].match(/^authors:\s*\[(.*)\]$/m) || [])[1] || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!authors.includes(name)) text = setLine(text, 'authors', `[${[...authors, name].join(', ')}]`);
  text = text.replace(/~~~~/g, `— [[User:${name}|${name}]], ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`);

  const msg = `${cur ? 'Edit' : 'Create'} ${title}${summary ? `: ${String(summary).slice(0, 120)}` : ''}\n\nSaved on the wiki by ${name} (Discord ${u.id})`;
  const out = await putFile(path, Buffer.from(text), cur?.sha, msg, authorFor({ ...u, name }));
  send(res, 200, { ok: true, text, commit: out.url });
});
