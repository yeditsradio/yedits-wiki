// POST /api/upload {name, data(base64)} -> commits static/images/uploads/<name>. PNG, JPEG, GIF, WebP only (no SVG: it can carry scripts).
import { route, send, user, readJson, sameOrigin, canSave, getFile, putFile, authorFor } from './_lib.js';

const MAX = 3 * 1024 * 1024; // the request body limit on Vercel is ~4.5 MB, and base64 adds a third
const KINDS = [['png', (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))], ['jpg', (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff], ['gif', (b) => b.subarray(0, 4).toString() === 'GIF8'], ['webp', (b) => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP']];

export default route(async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
  if (!sameOrigin(req)) return send(res, 403, { error: 'Uploads must come from the wiki itself.' });
  const u = user(req);
  if (!u) return send(res, 401, { error: 'Sign in with Discord to upload.' });
  if (!u.member) return send(res, 403, { error: 'Only members of the Yedits Discord can upload.' });
  if (!canSave()) return send(res, 503, { error: 'Uploading is not set up on this copy of the wiki yet.' });
  const { name, data } = await readJson(req);
  const buf = Buffer.from(String(data || ''), 'base64');
  if (!buf.length || buf.length > MAX) return send(res, 400, { error: 'Images can be up to 3 MB.' });
  const kind = KINDS.find(([, test]) => test(buf))?.[0];
  if (!kind) return send(res, 400, { error: 'Only PNG, JPG, GIF and WebP images can be uploaded.' });
  const stem = String(name || 'image').replace(/\.[^.]*$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'image';
  let file = `images/uploads/${stem}.${kind}`;
  for (let i = 2; await getFile(`static/${file}`); i++) file = `images/uploads/${stem}-${i}.${kind}`;
  await putFile(`static/${file}`, buf, null, `Upload ${file}\n\nUploaded on the wiki by ${u.name} (Discord ${u.id})`, authorFor(u));
  send(res, 200, { ok: true, file });
});
