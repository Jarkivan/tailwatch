// Zero-dependency server: serves public/ and proxies CoinGecko API calls so the
// API key (from .env / environment) never reaches the browser.
// Usage: cp .env.example .env  (add your key)  &&  node server.mjs
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('./public', import.meta.url));
if (existsSync(new URL('./.env', import.meta.url))) {
  for (const line of readFileSync(new URL('./.env', import.meta.url), 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
const KEY = process.env.COINGECKO_API_KEY || '';
const PLAN = (process.env.COINGECKO_PLAN || 'demo').toLowerCase();
const BASE = KEY && PLAN === 'pro'
  ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3';
const PORT = process.env.PORT || 4173;
const cache = new Map(); // path -> {at, body, status}
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.md': 'text/markdown' };

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ ok: true, keyConfigured: Boolean(KEY), plan: PLAN }));
  }
  if (url.pathname.startsWith('/api/cg/')) {
    const path = url.pathname.slice('/api/cg'.length) + url.search;
    const hit = cache.get(path);
    if (hit && Date.now() - hit.at < 120_000) { // 2-min cache: kind to rate limits
      res.writeHead(hit.status, { 'content-type': 'application/json' });
      return res.end(hit.body);
    }
    try {
      const headers = KEY
        ? (PLAN === 'pro' ? { 'x-cg-pro-api-key': KEY } : { 'x-cg-demo-api-key': KEY }) : {};
      const upstream = await fetch(BASE + path, { headers });
      const body = await upstream.text();
      if (upstream.ok) cache.set(path, { at: Date.now(), body, status: upstream.status });
      res.writeHead(upstream.status, { 'content-type': 'application/json' });
      return res.end(body);
    } catch (e) {
      res.writeHead(502, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ error: 'upstream fetch failed', detail: e.message }));
    }
  }
  const file = normalize(join(root, url.pathname === '/' ? 'index.html' : url.pathname));
  if (!file.startsWith(root)) { res.writeHead(403); return res.end('forbidden'); }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404); res.end('not found'); }
}).listen(PORT, () => console.log(
  `TailWatch on http://localhost:${PORT}  (CoinGecko key: ${KEY ? PLAN + ' plan configured' : 'none — keyless + snapshot fallback'})`));
