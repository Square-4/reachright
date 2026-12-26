// Local server: the Vite app plus the same /api function that runs on Vercel. `--prod` serves the built app.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { POST } from '../api/agent.js';
import './load-env.js';
const port = +(process.env.PORT || 5178), prod = process.argv.includes('--prod');
const vite = prod ? null : await (await import('vite')).createServer({ server: { middlewareMode: true }, appType: 'spa' });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json' };
http.createServer(async (req, res) => {
  if (req.url === '/api/agent') {
    if (req.method !== 'POST') { res.writeHead(405).end(); return; }
    const chunks = []; for await (const c of req) chunks.push(c);
    const r = await POST(new Request(`http://localhost${req.url}`, { method: 'POST', body: Buffer.concat(chunks), headers: { 'Content-Type': 'application/json' } }));
    res.writeHead(r.status, Object.fromEntries(r.headers));
    for await (const c of r.body) res.write(c);
    res.end(); return;
  }
  if (vite) return vite.middlewares(req, res);
  const root = path.resolve('dist'), f = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  const file = f.startsWith(root) && fs.existsSync(f) && fs.statSync(f).isFile() ? f : path.join(root, 'index.html');
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res);
}).listen(port, () => console.log(`ReachRight on http://localhost:${port}`));
