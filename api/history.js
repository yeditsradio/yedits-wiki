// GET /api/history?file=x.md -> recent edits to one page (or the whole wiki without ?file)
import { route, send, history, query } from './_lib.js';
export default route(async (req, res) => {
  const { file } = query(req);
  if (file && !/^[a-z0-9][a-z0-9-]*\.md$/.test(file)) return send(res, 400, { error: 'bad file name' });
  send(res, 200, { edits: await history(file ? `content/${file}` : 'content', file ? 50 : 40) }, { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=120' });
});
