// GET /api/source?file=x.md -> the page's current text (fresher than the built copy, which lags a rebuild)
import { route, send, getFile, query } from './_lib.js';
export default route(async (req, res) => {
  const { file } = query(req);
  if (!/^[a-z0-9][a-z0-9-]*\.md$/.test(file || '')) return send(res, 400, { error: 'bad file name' });
  const f = await getFile(`content/${file}`);
  send(res, f ? 200 : 404, f ? { text: f.text } : { error: 'not found' });
});
