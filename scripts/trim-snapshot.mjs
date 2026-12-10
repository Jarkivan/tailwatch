// Trims data/snapshot.json (full capture) into public/snapshot.json (browser-sized).
import { readFileSync, writeFileSync } from 'node:fs';
const snap = JSON.parse(readFileSync(new URL('../data/snapshot.json', import.meta.url), 'utf8'));
const e = snap.endpoints;
if (Array.isArray(e.markets_solana)) {
  e.markets_solana = e.markets_solana.map(c => ({
    id: c.id, symbol: c.symbol, name: c.name, image: c.image,
    current_price: c.current_price, market_cap: c.market_cap,
    market_cap_rank: c.market_cap_rank, total_volume: c.total_volume,
    price_change_percentage_24h: c.price_change_percentage_24h,
    price_change_percentage_1h_in_currency: c.price_change_percentage_1h_in_currency,
    price_change_percentage_7d_in_currency: c.price_change_percentage_7d_in_currency,
    price_change_percentage_30d_in_currency: c.price_change_percentage_30d_in_currency,
    ath_change_percentage: c.ath_change_percentage,
    circulating_supply: c.circulating_supply,
    sparkline_in_7d: c.sparkline_in_7d
      ? { price: c.sparkline_in_7d.price.filter((_, i) => i % 2 === 0) } : null,
  }));
}
if (Array.isArray(e.categories)) {
  const keep = new Set(['solana-meme-coins','meme-token','artificial-intelligence','depin',
    'real-world-assets-rwa','liquid-staking','gaming','solana-ecosystem']);
  e.categories = e.categories.filter(c => keep.has(c.id))
    .map(c => ({ id: c.id, name: c.name, market_cap: c.market_cap,
      market_cap_change_24h: c.market_cap_change_24h, volume_24h: c.volume_24h }));
}
delete e.trending_search; delete e.global;
writeFileSync(new URL('../public/snapshot.json', import.meta.url), JSON.stringify(snap));
console.log('wrote public/snapshot.json');
