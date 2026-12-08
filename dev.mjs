// Local test server: serves dist/ and runs the /api functions the way Vercel would.
//   node dev.mjs            -> test mode: "Sign in" logs you in as LocalTester, saves write to content/ and git-commit
//   WIKI_LOCAL=0 node dev.mjs -> real mode, using the env vars in .env.local (Discord + GitHub)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

if (fs.existsSync('.env.local')) for (const l of fs.readFileSync('.env.local', 'utf8').split('\n')) { const m = l.match(/^\s*([A-Z_]+)\s*=\s*"?(.*?)"?\s*$/); if (m && !(m[1] in process.env)) process.env[m[1]] = m[2]; }
process.env.WIKI_LOCAL ??= '1';
const PORT = +process.env.PORT || 4173;
process.env.SITE_URL ??= `http://localhost:${PORT}`;
const DIST = path.resolve('dist');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.md': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.txt': 'text/plain' };

http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  if (pathname.startsWith('/api/')) {
    const f = path.resolve('api', pathname.slice(5).replace(/\/$/, '') + '.js');
    if (!f.startsWith(path.resolve('api') + path.sep) || path.basename(f).startsWith('_') || !fs.existsSync(f)) { res.statusCode = 404; return res.end('{"error":"no such api"}'); }
    return (await import(`${f}?t=${fs.statSync(f).mtimeMs}`)).default(req, res);
  }
  let f = path.join(DIST, decodeURIComponent(pathname));
  if (!f.startsWith(DIST)) { res.statusCode = 403; return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.statusCode = 404; f = path.join(DIST, '404.html'); if (!fs.existsSync(f)) return res.end('Not found'); }
  res.setHeader('Content-Type', TYPES[path.extname(f)] || 'application/octet-stream');
  res.setHeader('Cache-Control', 'no-cache');
  fs.createReadStream(f).pipe(res);
}).listen(PORT, '127.0.0.1', () => console.log(`wiki on http://localhost:${PORT}  (${process.env.WIKI_LOCAL === '1' ? 'local test mode: fake sign-in, saves go to content/' : 'real Discord + GitHub'})`));
