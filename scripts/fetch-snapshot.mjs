// Captures a real CoinGecko API snapshot used as offline/rate-limit fallback.
// Usage: COINGECKO_API_KEY=... node scripts/fetch-snapshot.mjs   (key optional)
import { writeFileSync } from 'node:fs';
const key = process.env.COINGECKO_API_KEY || '';
const pro = process.env.COINGECKO_PLAN === 'pro';
const base = pro && key ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3';
const headers = key ? (pro ? { 'x-cg-pro-api-key': key } : { 'x-cg-demo-api-key': key }) : {};
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(path) {
  const res = await fetch(base + path, { headers });
  if (!res.ok) throw new Error(`${path} -> HTTP ${res.status}`);
  return res.json();
}
const out = { captured_at: new Date().toISOString(), source: 'CoinGecko API (' + base + ')', endpoints: {} };
const jobs = [
  ['markets_solana', '/coins/markets?vs_currency=usd&category=solana-ecosystem&order=market_cap_desc&per_page=250&page=1&sparkline=true&price_change_percentage=1h,24h,7d,30d'],
  ['categories', '/coins/categories'],
  ['trending_pools_solana', '/onchain/networks/solana/trending_pools?include=base_token,dex'],
  ['new_pools_solana', '/onchain/networks/solana/new_pools?include=base_token,dex'],
  ['trending_search', '/search/trending'],
  ['global', '/global'],
];
for (const [name, path] of jobs) {
  try { out.endpoints[name] = await get(path); console.log('ok', name); }
  catch (e) { console.error('FAIL', name, e.message); out.endpoints[name] = null; }
  await sleep(2500); // stay friendly to keyless rate limits
}
writeFileSync(new URL('../data/snapshot.json', import.meta.url), JSON.stringify(out));
console.log('wrote data/snapshot.json', out.captured_at);
