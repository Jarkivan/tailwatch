// Smoke test: syntax, snapshot integrity, server + proxy behaviour.
import { execSync, spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
let fail = 0;
const check = (name, ok, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${extra}`); if (!ok) fail++; };

execSync('node --check public/app.js && node --check server.mjs');
check('JS syntax', true);

const snap = JSON.parse(readFileSync('public/snapshot.json', 'utf8'));
check('snapshot has captured_at', Boolean(snap.captured_at), snap.captured_at);
const markets = snap.endpoints.markets_solana || [];
check('snapshot markets rows', markets.length >= 200, `(${markets.length})`);
const lt = markets.filter(c => c.market_cap_rank > 100 && c.market_cap > 0);
check('long-tail universe non-trivial', lt.length >= 100, `(${lt.length} rank>100)`);
const pools = ['new_pools_solana', 'trending_pools_solana']
  .flatMap(k => (snap.endpoints[k] && snap.endpoints[k].data) || []);
check('snapshot Solana pools', pools.length >= 20, `(${pools.length})`);
check('pools carry reserve + dex + mint', pools.every(p =>
  p.attributes && p.attributes.reserve_in_usd !== undefined &&
  p.relationships && p.relationships.dex && p.relationships.base_token));
check('categories present', (snap.endpoints.categories || []).length >= 5);
const html = readFileSync('public/index.html', 'utf8');
check('CoinGecko attribution in UI', /Data by/.test(html) && /CoinGecko API/.test(html));
check('no API key material in repo files',
  !/CG-[A-Za-z0-9]{16,}/.test(html + readFileSync('public/app.js', 'utf8') +
    readFileSync('server.mjs', 'utf8') + readFileSync('.env.example', 'utf8')));

const srv = spawn('node', ['server.mjs'], { env: { ...process.env, PORT: '4179' } });
await new Promise(r => setTimeout(r, 900));
try {
  const home = await (await fetch('http://localhost:4179/')).text();
  check('server serves index', home.includes('TailWatch'));
  const health = await (await fetch('http://localhost:4179/api/health')).json();
  check('health endpoint', health.ok === true, JSON.stringify(health));
  const snapRes = await fetch('http://localhost:4179/snapshot.json');
  check('snapshot served', snapRes.ok);
  const ping = await fetch('http://localhost:4179/api/cg/ping');
  check('proxy reaches CoinGecko (keyless)', ping.ok, `(HTTP ${ping.status})`);
  const traversal = await fetch('http://localhost:4179/../server.mjs');
  check('path traversal blocked', traversal.status === 403 || traversal.status === 404);
} finally { srv.kill(); }
console.log(fail ? `\n${fail} FAILURES` : '\nALL PASS');
process.exit(fail ? 1 : 0);
