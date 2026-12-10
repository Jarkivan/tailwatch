'use strict';
/* TailWatch — Solana long-tail graduation & survival radar.
   Data: CoinGecko API (market + onchain Solana). Scores computed locally. */

const $ = s => document.querySelector(s);
const fmt$ = (v, d = 2) => v == null || isNaN(v) ? '—' :
  '$' + Number(v).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
const fmtBig = v => {
  if (v == null || isNaN(v)) return '—';
  const a = Math.abs(v);
  if (a >= 1e9) return '$' + (v / 1e9).toFixed(2) + 'B';
  if (a >= 1e6) return '$' + (v / 1e6).toFixed(1) + 'M';
  if (a >= 1e3) return '$' + (v / 1e3).toFixed(1) + 'K';
  return fmt$(v);
};
const fmtPct = v => v == null || isNaN(v) ? '—' :
  `<span class="${v >= 0 ? 'pos' : 'neg'}">${v >= 0 ? '+' : ''}${v.toFixed(1)}%</span>`;
const median = arr => {
  const a = arr.filter(x => x != null && !isNaN(x)).sort((x, y) => x - y);
  return a.length ? a[Math.floor(a.length / 2)] : null;
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- data layer ---------- */
const ENDPOINTS = {
  markets_solana: '/coins/markets?vs_currency=usd&category=solana-ecosystem&order=market_cap_desc&per_page=250&page=1&sparkline=true&price_change_percentage=1h,24h,7d,30d',
  categories: '/coins/categories',
  trending_pools_solana: '/onchain/networks/solana/trending_pools',
  new_pools_solana: '/onchain/networks/solana/new_pools',
  trending_search: '/search/trending',
  global: '/global',
};

function apiConfig() {
  const key = localStorage.getItem('tw_cg_key') || '';
  const plan = localStorage.getItem('tw_cg_plan') || 'demo';
  return { key, plan };
}

async function fetchLive() {
  const { key, plan } = apiConfig();
  // Prefer the local server proxy when present (key stays server-side via .env).
  let useProxy = false;
  try {
    const h = await fetch('/api/health', { signal: AbortSignal.timeout(1500) });
    useProxy = h.ok;
  } catch { /* static hosting: call CoinGecko directly */ }

  const base = useProxy ? '/api/cg'
    : (key && plan === 'pro' ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3');
  const headers = (!useProxy && key)
    ? (plan === 'pro' ? { 'x-cg-pro-api-key': key } : { 'x-cg-demo-api-key': key }) : {};

  const endpoints = {};
  let okCount = 0;
  for (const [name, path] of Object.entries(ENDPOINTS)) {
    try {
      const res = await fetch(base + path, { headers, signal: AbortSignal.timeout(20000) });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      endpoints[name] = await res.json();
      okCount++;
    } catch (e) {
      console.warn('[TailWatch] live fetch failed:', name, e.message);
      endpoints[name] = null;
    }
    await new Promise(r => setTimeout(r, 350)); // be kind to keyless rate limits
  }
  if (!endpoints.markets_solana) throw new Error('markets endpoint unavailable');
  return { captured_at: new Date().toISOString(), source: 'live CoinGecko API', endpoints, okCount };
}

async function loadSnapshot() {
  const res = await fetch('snapshot.json');
  if (!res.ok) throw new Error('snapshot missing');
  return res.json();
}

function setBadge(live, data, note = '') {
  const badge = $('#dataBadge');
  const when = new Date(data.captured_at).toLocaleString('en-GB',
    { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  badge.textContent = live ? `● LIVE · CoinGecko API · ${when}${note}`
    : `◐ SNAPSHOT · ${when} · refreshing live…`;
  badge.className = 'badge ' + (live ? 'badge-live' : 'badge-snapshot');
  $('#footMeta').textContent =
    `Data source: ${data.source} · captured ${data.captured_at} · ` +
    (live ? 'fetched just now; any endpoint that failed live keeps its snapshot value.'
          : 'bundled real snapshot (scripts/fetch-snapshot.mjs); live refresh in progress or unavailable.');
}

/* ---------- universe & scoring ---------- */
const EXCLUDE_SYMBOLS = new Set(['usdt','usdc','usds','pyusd','usdg','dai','fdusd','usde','susde',
  'wbtc','cbbtc','wsol','sol','msol','jitosol','bnsol','jupsol','hSOL'.toLowerCase(),'syrupusdc','usdc.e']);
const EXCLUDE_NAME = /wrapped|bridged|liquid stak|staked sol|usd coin|tether/i;
const EXCLUDE_SYMBOL_RE = /usd|eurc|gbp|jpy|aud/; // stablecoin-like tickers (reUSD, syrupUSDC, ...)

function longTailUniverse(markets) {
  return (markets || []).filter(c =>
    c.market_cap_rank != null && c.market_cap_rank > 100 &&
    !EXCLUDE_SYMBOLS.has((c.symbol || '').toLowerCase()) &&
    !EXCLUDE_SYMBOL_RE.test((c.symbol || '').toLowerCase()) &&
    !EXCLUDE_NAME.test(c.name || '') &&
    c.market_cap > 0);
}

function consistencyScore(spark) {
  const p = spark && spark.price;
  if (!p || p.length < 24) return 8; // neutral-low when no sparkline
  const step = Math.max(1, Math.floor(p.length / 7));
  const daily = [];
  for (let i = 0; i < p.length; i += step) daily.push(p[i]);
  daily.push(p[p.length - 1]);
  let up = 0;
  for (let i = 1; i < daily.length; i++) if (daily[i] > daily[i - 1]) up++;
  const upShare = up / Math.max(1, daily.length - 1);
  const rets = [];
  for (let i = 1; i < p.length; i++) if (p[i - 1] > 0) rets.push(Math.log(p[i] / p[i - 1]));
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
  const sd = Math.sqrt(rets.reduce((a, b) => a + (b - mean) ** 2, 0) / rets.length) || 0.001;
  const smoothness = Math.max(0, 1 - Math.min(1, sd / 0.03)); // hourly vol >3% = rough
  return Math.round((upShare * 0.65 + smoothness * 0.35) * 20);
}

function graduationScore(c) {
  const m7 = c.price_change_percentage_7d_in_currency ?? 0;
  const m30 = c.price_change_percentage_30d_in_currency ?? 0;
  const momentum = 20 * (0.5 + 0.5 * Math.tanh(m7 / 45)) + 15 * (0.5 + 0.5 * Math.tanh(m30 / 90));
  const ratio = c.total_volume && c.market_cap ? c.total_volume / c.market_cap : 0;
  // log-scale: 0.001 -> 0, 0.01 -> ~8, 0.1 -> ~17, 0.5+ -> 25
  const volume = Math.max(0, Math.min(25, (Math.log10(ratio + 1e-6) + 3) / 2.7 * 25));
  const rank = c.market_cap_rank;
  const proximity = Math.max(0, Math.min(20, 20 * (1 - Math.log10(rank / 100) / Math.log10(30))));
  const consistency = consistencyScore(c.sparkline_in_7d);
  return {
    total: Math.round(momentum + volume + proximity + consistency),
    momentum: Math.round(momentum), volume: Math.round(volume),
    proximity: Math.round(proximity), consistency, ratio,
  };
}

function signals(c, s) {
  const tags = [];
  if (c.market_cap_rank <= 250) tags.push(['near top-100', 'tag-good']);
  else if (c.market_cap_rank <= 500) tags.push(['graduating zone', 'tag-good']);
  if ((c.price_change_percentage_7d_in_currency ?? 0) > 25) tags.push(['7d breakout', 'tag-hot']);
  if (s.ratio > 0.35 && s.ratio <= 1) tags.push(['heavy turnover', 'tag-hot']);
  if (s.ratio > 1) tags.push(['churn risk', 'tag-risk']);
  if (Math.abs(c.price_change_percentage_24h ?? 0) > 40) tags.push(['24h spike', 'tag-risk']);
  if (c.market_cap < 5e6) tags.push(['micro-cap', 'tag-risk']);
  if (c.ath_change_percentage != null && c.ath_change_percentage < -92) tags.push(['deep below ATH', '']);
  if (s.consistency >= 15) tags.push(['steady climb', 'tag-good']);
  return tags.slice(0, 3);
}

/* ---------- rendering ---------- */
let STATE = { coins: [], pools: [], categories: [], data: null };

function renderKpis() {
  const coins = STATE.coins, pools = STATE.pools;
  const green = coins.filter(c => (c.price_change_percentage_24h ?? 0) > 0).length;
  const breadth = coins.length ? Math.round(green / coins.length * 100) : 0;
  const ltMcap = coins.reduce((a, c) => a + (c.market_cap || 0), 0);
  const medChg = median(coins.map(c => c.price_change_percentage_24h));
  const newPools = pools.filter(p => p.ageH < 24);
  const medReserve = median(newPools.map(p => p.reserve));
  const alive = pools.filter(p => p.reserve >= 10000).length;
  const kpis = [
    ['Long-tail tokens tracked', coins.length, 'Solana ecosystem, rank > 100'],
    ['Combined long-tail mcap', fmtBig(ltMcap), 'excl. stables / wrapped / LSTs'],
    ['Breadth (24h)', breadth + '% green', `median token ${medChg == null ? '—' : (medChg >= 0 ? '+' : '') + medChg.toFixed(1) + '%'}`],
    ['New pools sampled (<24h)', newPools.length, 'CoinGecko onchain, Solana'],
    ['Median new-pool reserve', fmtBig(medReserve), 'liquidity at birth is thin'],
    ['Pools with ≥$10K reserve', pools.length ? Math.round(alive / pools.length * 100) + '%' : '—',
      `${alive} of ${pools.length} sampled pools`],
  ];
  $('#kpis').innerHTML = kpis.map(([l, v, d]) =>
    `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div><div class="d">${d}</div></div>`).join('');
}

function sparkline(canvas, prices, up) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width = canvas.clientWidth * 2 || 180;
  const h = canvas.height = (canvas.clientHeight || 34) * 2;
  if (!prices || prices.length < 2) return;
  const min = Math.min(...prices), max = Math.max(...prices), range = max - min || 1;
  ctx.beginPath();
  prices.forEach((p, i) => {
    const x = i / (prices.length - 1) * (w - 4) + 2;
    const y = h - 4 - (p - min) / range * (h - 8);
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  });
  ctx.strokeStyle = up ? '#14f195' : '#ff5c6c';
  ctx.lineWidth = 2.4; ctx.stroke();
}

function renderTable() {
  const q = $('#searchBox').value.trim().toLowerCase();
  const band = $('#bandFilter').value;
  const sort = $('#sortSelect').value;
  let rows = STATE.coins.filter(c => {
    if (q && !(c.name + ' ' + c.symbol).toLowerCase().includes(q)) return false;
    const r = c.market_cap_rank;
    if (band === '101-250') return r <= 250;
    if (band === '251-500') return r > 250 && r <= 500;
    if (band === '501-1000') return r > 500 && r <= 1000;
    if (band === '1000+') return r > 1000;
    return true;
  });
  const by = {
    score: (a, b) => b._score.total - a._score.total,
    momentum: (a, b) => (b.price_change_percentage_7d_in_currency ?? -1e9) - (a.price_change_percentage_7d_in_currency ?? -1e9),
    volume: (a, b) => (b.total_volume || 0) - (a.total_volume || 0),
    mcap: (a, b) => (b.market_cap || 0) - (a.market_cap || 0),
    rank: (a, b) => a.market_cap_rank - b.market_cap_rank,
  }[sort];
  rows.sort(by);
  const shown = rows.slice(0, 60);
  $('#gradTable tbody').innerHTML = shown.map((c, i) => {
    const s = c._score;
    const price = c.current_price < 0.01 ? fmt$(c.current_price, 6) : fmt$(c.current_price, c.current_price < 1 ? 4 : 2);
    return `<tr data-id="${esc(c.id)}">
      <td>${i + 1}</td>
      <td><div class="tok">${c.image ? `<img src="${esc(c.image)}" alt="" onerror="this.remove()">` : ''}
        <div><div>${esc(c.name)}</div><div class="sym">${esc(c.symbol)}</div></div></div></td>
      <td>#${c.market_cap_rank}</td><td>${price}</td>
      <td>${fmtPct(c.price_change_percentage_24h)}</td>
      <td>${fmtPct(c.price_change_percentage_7d_in_currency)}</td>
      <td>${fmtPct(c.price_change_percentage_30d_in_currency)}</td>
      <td>${fmtBig(c.market_cap)}</td>
      <td>${s.ratio.toFixed(2)}×</td>
      <td><canvas class="spark" style="width:90px;height:34px" data-spark="${esc(c.id)}"></canvas></td>
      <td><span class="score">${s.total}</span><div class="scorebar"><i style="width:${s.total}%"></i></div></td>
      <td>${signals(c, s).map(([t, cls]) => `<span class="tag ${cls}">${t}</span>`).join('')}</td>
    </tr>`;
  }).join('') || '<tr><td colspan="12">No tokens match this filter.</td></tr>';
  $('#gradNote').textContent =
    `Showing ${shown.length} of ${rows.length} long-tail tokens · universe ${STATE.coins.length} · ` +
    'click a row for the score breakdown. Data by CoinGecko API.';
  shown.forEach(c => {
    const cv = document.querySelector(`canvas[data-spark="${CSS.escape(c.id)}"]`);
    if (cv) sparkline(cv, c.sparkline_in_7d && c.sparkline_in_7d.price,
      (c.price_change_percentage_7d_in_currency ?? 0) >= 0);
  });
  document.querySelectorAll('#gradTable tbody tr[data-id]').forEach(tr =>
    tr.addEventListener('click', () => openDrawer(tr.dataset.id)));
}

function openDrawer(id) {
  const c = STATE.coins.find(x => x.id === id);
  if (!c) return;
  const s = c._score;
  const row = (l, v) => `<div class="stat-row"><span>${l}</span><strong>${v}</strong></div>`;
  $('#drawerBody').innerHTML = `
    <h3>${esc(c.name)} <span class="sym" style="color:var(--muted)">${esc((c.symbol || '').toUpperCase())}</span></h3>
    <p class="sub">Rank #${c.market_cap_rank} · Graduation Score <strong style="color:var(--text)">${s.total}/100</strong>
       (computed by TailWatch, not a CoinGecko field)</p>
    <canvas class="big-spark" id="drawerSpark"></canvas>
    <div class="stat-rows">
      ${row('Price', fmt$(c.current_price, c.current_price < 1 ? 6 : 2))}
      ${row('Market cap', fmtBig(c.market_cap))}
      ${row('24h volume', fmtBig(c.total_volume))}
      ${row('Volume / mcap', s.ratio.toFixed(2) + '×')}
      ${row('24h / 7d / 30d', [c.price_change_percentage_24h, c.price_change_percentage_7d_in_currency,
        c.price_change_percentage_30d_in_currency].map(v => v == null ? '—' : (v >= 0 ? '+' : '') + v.toFixed(1) + '%').join(' · '))}
      ${row('From ATH', c.ath_change_percentage == null ? '—' : c.ath_change_percentage.toFixed(1) + '%')}
      ${row('Circulating supply', c.circulating_supply ? Number(c.circulating_supply).toLocaleString('en-US', { maximumFractionDigits: 0 }) : '—')}
    </div>
    <h4>Score breakdown</h4>
    <div class="stat-rows">
      ${row('Momentum (35)', s.momentum)}${row('Volume intensity (25)', s.volume)}
      ${row('Rank proximity (20)', s.proximity)}${row('Consistency (20)', s.consistency)}
    </div>
    <p style="margin-top:16px">
      <a href="https://www.coingecko.com/en/coins/${esc(c.id)}" target="_blank" rel="noopener">View on CoinGecko ↗</a>
    </p>
    <p class="foot-note">Data by CoinGecko API. Not financial advice.</p>`;
  $('#drawer').classList.remove('hidden');
  sparkline($('#drawerSpark'), c.sparkline_in_7d && c.sparkline_in_7d.price,
    (c.price_change_percentage_7d_in_currency ?? 0) >= 0);
}

/* ---------- pools: survival + DEX ---------- */
function parsePools(data) {
  const seen = new Map();
  const now = Date.now();
  for (const key of ['new_pools_solana', 'trending_pools_solana']) {
    const list = data.endpoints[key] && data.endpoints[key].data;
    if (!Array.isArray(list)) continue;
    for (const p of list) {
      const a = p.attributes || {};
      const addr = a.address;
      if (!addr || seen.has(addr)) continue;
      const created = a.pool_created_at ? Date.parse(a.pool_created_at) : null;
      seen.set(addr, {
        address: addr,
        name: a.name || 'unknown pool',
        dex: (p.relationships && p.relationships.dex && p.relationships.dex.data.id) || 'unknown',
        mint: ((p.relationships && p.relationships.base_token &&
          p.relationships.base_token.data.id) || '').replace(/^solana_/, ''),
        reserve: parseFloat(a.reserve_in_usd) || 0,
        vol24: parseFloat(a.volume_usd && a.volume_usd.h24) || 0,
        fdv: parseFloat(a.fdv_usd) || null,
        tx24: a.transactions && a.transactions.h24
          ? (a.transactions.h24.buys || 0) + (a.transactions.h24.sells || 0) : null,
        traders24: a.transactions && a.transactions.h24 ? a.transactions.h24.unique_traders : null,
        ageH: created ? Math.max(0.02, (now - created) / 3.6e6) : null,
        source: key === 'new_pools_solana' ? 'new' : 'trending',
      });
    }
  }
  return [...seen.values()].filter(p => p.ageH != null);
}

function renderSurvival() {
  const pools = STATE.pools;
  const cv = $('#survivalChart');
  const ctx = cv.getContext('2d');
  const W = cv.width = cv.clientWidth * 2, H = cv.height = 560;
  ctx.clearRect(0, 0, W, H);
  if (!pools.length) { ctx.fillStyle = '#93a4b5'; ctx.font = '26px sans-serif';
    ctx.fillText('Pool data unavailable in this snapshot.', 20, 60); return; }
  const padL = 110, padR = 30, padT = 30, padB = 70;
  const xMin = Math.log10(0.05), xMax = Math.log10(Math.max(48, ...pools.map(p => p.ageH)) * 1.3);
  const yMin = 1, yMax = Math.max(6, Math.ceil(Math.log10(Math.max(...pools.map(p => p.reserve), 10))));
  const X = ageH => padL + (Math.log10(Math.max(ageH, 0.05)) - xMin) / (xMax - xMin) * (W - padL - padR);
  const Y = reserve => H - padB - (Math.log10(Math.max(reserve, 10)) - yMin) / (yMax - yMin) * (H - padT - padB);
  ctx.font = '22px sans-serif';
  // $10K survival line
  ctx.strokeStyle = 'rgba(255,180,84,.7)'; ctx.setLineDash([8, 8]); ctx.beginPath();
  ctx.moveTo(padL, Y(10000)); ctx.lineTo(W - padR, Y(10000)); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = '#ffb454'; ctx.fillText('$10K reserve — “alive” line', padL + 8, Y(10000) - 10);
  // axes
  ctx.fillStyle = '#93a4b5'; ctx.strokeStyle = '#1f2a38';
  for (let e = yMin; e <= yMax; e++) {
    const y = Y(10 ** e);
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
    ctx.fillText(fmtBig(10 ** e), 8, y + 7);
  }
  [[0.25, '15m'], [1, '1h'], [6, '6h'], [24, '1d'], [168, '7d'], [720, '30d']].forEach(([h, label]) => {
    if (Math.log10(h) < xMin || Math.log10(h) > xMax) return;
    ctx.fillText(label, X(h) - 14, H - 26);
  });
  ctx.fillText('pool age →', W - 190, H - 26);
  // dots
  for (const p of pools) {
    ctx.beginPath();
    ctx.arc(X(p.ageH), Y(p.reserve), p.source === 'trending' ? 9 : 7, 0, Math.PI * 2);
    ctx.fillStyle = p.reserve >= 10000 ? 'rgba(20,241,149,.85)' : 'rgba(255,92,108,.8)';
    ctx.fill();
  }
  ctx.fillStyle = '#93a4b5';
  ctx.fillText('● reserve ≥ $10K', padL + 8, padT + 4);
  ctx.fillStyle = '#ff5c6c';
  ctx.fillText('● reserve < $10K', padL + 300, padT + 4);

  const buckets = [[0, 1, '<1h'], [1, 6, '1–6h'], [6, 24, '6–24h'], [24, 168, '1–7d'], [168, 1e9, '>7d']];
  const rows = buckets.map(([lo, hi, label]) => {
    const inB = pools.filter(p => p.ageH >= lo && p.ageH < hi);
    if (!inB.length) return null;
    const alive = inB.filter(p => p.reserve >= 10000).length;
    return `<div class="stat-row"><span>Age ${label} · ${inB.length} pools</span>
      <strong>${Math.round(alive / inB.length * 100)}% alive · median reserve ${fmtBig(median(inB.map(p => p.reserve)))}</strong></div>`;
  }).filter(Boolean).join('');
  const top = [...pools].sort((a, b) => b.vol24 - a.vol24).slice(0, 5);
  $('#survivalStats').innerHTML = `<div class="stat-rows">${rows}</div>
    <h4 style="margin:16px 0 4px">Most active sampled pools (24h volume)</h4>
    <div class="stat-rows">${top.map(p => `<div class="stat-row">
      <span><a class="pool-link" href="https://solscan.io/account/${esc(p.address)}" target="_blank" rel="noopener">${esc(p.name)}</a>
      · ${esc(p.dex)} · ${p.ageH < 24 ? p.ageH.toFixed(1) + 'h' : (p.ageH / 24).toFixed(1) + 'd'} old</span>
      <strong>${fmtBig(p.vol24)} vol · ${fmtBig(p.reserve)} reserve</strong></div>`).join('')}</div>`;
}

function renderDex() {
  const byDex = new Map();
  for (const p of STATE.pools) {
    const d = byDex.get(p.dex) || { count: 0, reserve: 0 };
    d.count++; d.reserve += p.reserve; byDex.set(p.dex, d);
  }
  const total = STATE.pools.length || 1;
  const rows = [...byDex.entries()].sort((a, b) => b[1].count - a[1].count).slice(0, 7);
  $('#dexBars').innerHTML = rows.map(([dex, d]) => {
    const pct = Math.round(d.count / total * 100);
    return `<div class="bar-row"><span>${esc(dex)}</span>
      <div class="bar-track"><div class="bar-fill" style="left:0;width:${pct}%;
        background:linear-gradient(90deg,var(--accent2),var(--accent))"></div></div>
      <span class="bar-val">${d.count} pools · ${fmtBig(d.reserve)}</span></div>`;
  }).join('') || '<p class="sub">No pool data.</p>';
}

/* ---------- narrative rotation ---------- */
const NARRATIVES = [
  ['solana-meme-coins', 'Solana meme coins'], ['meme-token', 'Memes (all chains)'],
  ['artificial-intelligence', 'AI'], ['depin', 'DePIN'],
  ['real-world-assets-rwa', 'RWA'], ['liquid-staking', 'Liquid staking'],
  ['gaming', 'Gaming'],
];
function renderRotation() {
  const cats = new Map((STATE.categories || []).map(c => [c.id, c]));
  const rows = NARRATIVES.map(([id, label]) => ({ label, c: cats.get(id) }))
    .filter(r => r.c && r.c.market_cap > 0);
  if (!rows.length) { $('#rotationBars').innerHTML = '<p class="sub">Category data unavailable.</p>'; return; }
  const maxAbs = Math.max(...rows.map(r => Math.abs(r.c.market_cap_change_24h || 0)), 1);
  $('#rotationBars').innerHTML = rows
    .sort((a, b) => (b.c.market_cap_change_24h || 0) - (a.c.market_cap_change_24h || 0))
    .map(({ label, c }) => {
      const chg = c.market_cap_change_24h || 0;
      const w = Math.abs(chg) / maxAbs * 50;
      const left = chg >= 0 ? 50 : 50 - w;
      return `<div class="bar-row"><span>${label}</span>
        <div class="bar-track">
          <div style="position:absolute;left:50%;top:0;bottom:0;width:1px;background:var(--line)"></div>
          <div class="bar-fill" style="left:${left}%;width:${w}%;
            background:${chg >= 0 ? 'var(--accent)' : 'var(--red)'}"></div>
        </div>
        <span class="bar-val">${chg >= 0 ? '+' : ''}${chg.toFixed(2)}% · ${fmtBig(c.market_cap)}</span></div>`;
    }).join('') +
    '<p class="foot-note">Category market caps via CoinGecko <code>/coins/categories</code>. Data by CoinGecko API.</p>';
}

/* ---------- daily note ---------- */
function buildNote() {
  const coins = [...STATE.coins].sort((a, b) => b._score.total - a._score.total);
  const pools = STATE.pools;
  const date = new Date(STATE.data.captured_at).toLocaleDateString('en-GB',
    { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const green = coins.filter(c => (c.price_change_percentage_24h ?? 0) > 0).length;
  const breadth = coins.length ? Math.round(green / coins.length * 100) : 0;
  const top3 = coins.slice(0, 3);
  const breakouts = coins.filter(c => (c.price_change_percentage_7d_in_currency ?? 0) > 25)
    .sort((a, b) => b.price_change_percentage_7d_in_currency - a.price_change_percentage_7d_in_currency).slice(0, 3);
  const newPools = pools.filter(p => p.ageH < 24);
  const aliveNew = newPools.filter(p => p.reserve >= 10000).length;
  const cats = new Map((STATE.categories || []).map(c => [c.id, c]));
  const rotation = NARRATIVES.map(([id, label]) => ({ label, c: cats.get(id) }))
    .filter(r => r.c && r.c.market_cap > 0)
    .sort((a, b) => (b.c.market_cap_change_24h || 0) - (a.c.market_cap_change_24h || 0));
  const leader = rotation[0], laggard = rotation[rotation.length - 1];
  const pct = (v) => v == null ? '—' : (v >= 0 ? '+' : '') + v.toFixed(1) + '%';
  const lines = [
    `🦎 THE DAILY TAIL — Solana long tail, ${date}`,
    ``,
    `Breadth: ${breadth}% of ${coins.length} tracked Solana long-tail tokens (rank >100) are green in 24h. ` +
      (breadth >= 55 ? 'Risk appetite is alive in the tail.' :
       breadth <= 40 ? 'The tail is bleeding — majors are carrying the tape.' : 'A split tape: stock-picking beats beta here.'),
    ``,
    `🎓 Graduation watch (score = momentum + volume + rank proximity + consistency):`,
    ...top3.map((c, i) => `${i + 1}. ${c.name} (${(c.symbol || '').toUpperCase()}, #${c.market_cap_rank}) — ` +
      `score ${c._score.total}/100, ${pct(c.price_change_percentage_7d_in_currency)} in 7d, ` +
      `${c._score.ratio.toFixed(2)}× volume/mcap, ${fmtBig(c.market_cap)} mcap.`),
    ``,
    breakouts.length
      ? `🚀 7d breakouts: ${breakouts.map(c => `${(c.symbol || '').toUpperCase()} ${pct(c.price_change_percentage_7d_in_currency)}`).join(' · ')}.`
      : `🚀 No 7d breakouts above +25% in the tail today — momentum is dormant.`,
    ``,
    `💀 Survival check: of ${newPools.length} sampled Solana pools under 24h old, ` +
      `${aliveNew} (${newPools.length ? Math.round(aliveNew / newPools.length * 100) : 0}%) still hold ≥$10K reserve. ` +
      `Median new-pool reserve: ${fmtBig(median(newPools.map(p => p.reserve)))}. Most launches die thin — size accordingly.`,
    ``,
    leader && laggard
      ? `🔄 Narrative rotation (24h mcap): ${leader.label} leads at ${pct(leader.c.market_cap_change_24h)}; ` +
        `${laggard.label} lags at ${pct(laggard.c.market_cap_change_24h)}.`
      : '',
    ``,
    `Data by CoinGecko API · Scores by TailWatch · Not financial advice.`,
  ].filter(l => l !== '');
  return lines.join('\n');
}

function renderNote() { $('#dailyNote').textContent = buildNote(); }

/* ---------- boot & events ---------- */
function applyData(data) {
  STATE.data = data;
  STATE.coins = longTailUniverse(data.endpoints.markets_solana)
    .map(c => ({ ...c, _score: graduationScore(c) }));
  STATE.pools = parsePools(data);
  STATE.categories = data.endpoints.categories || [];
  renderKpis(); renderTable(); renderSurvival(); renderDex(); renderRotation(); renderNote();
}

let SNAPSHOT = null;
async function refreshLive() {
  try {
    const live = await fetchLive();
    // Merge: live endpoints win; failed ones keep snapshot values so nothing blanks.
    const merged = { captured_at: live.captured_at, source: 'live CoinGecko API',
      endpoints: { ...(SNAPSHOT ? SNAPSHOT.endpoints : {}) } };
    let partial = false;
    for (const [k, v] of Object.entries(live.endpoints)) {
      if (v) merged.endpoints[k] = v; else partial = true;
    }
    applyData(merged);
    setBadge(true, merged, partial ? ' · partial' : '');
  } catch (e) {
    console.warn('[TailWatch] live refresh unavailable, keeping snapshot:', e.message);
    if (SNAPSHOT) {
      const badge = $('#dataBadge');
      badge.textContent = badge.textContent.replace('refreshing live…', 'live unavailable, showing snapshot');
    }
  }
}

async function init() {
  // Instant first paint from the bundled real snapshot, then upgrade to live.
  try {
    SNAPSHOT = await loadSnapshot();
    applyData(SNAPSHOT);
    setBadge(false, SNAPSHOT);
  } catch (e) { console.warn('[TailWatch] no snapshot:', e.message); }
  await refreshLive();
}

$('#refreshBtn').addEventListener('click', () => refreshLive());
['searchBox', 'bandFilter', 'sortSelect'].forEach(id =>
  $('#' + id).addEventListener('input', renderTable));
$('#drawerClose').addEventListener('click', () => $('#drawer').classList.add('hidden'));
$('#settingsBtn').addEventListener('click', () => {
  const { key, plan } = apiConfig();
  $('#keyInput').value = key; $('#keyPlan').value = plan;
  $('#settingsPanel').classList.toggle('hidden');
});
$('#keySave').addEventListener('click', () => {
  localStorage.setItem('tw_cg_key', $('#keyInput').value.trim());
  localStorage.setItem('tw_cg_plan', $('#keyPlan').value);
  $('#settingsPanel').classList.add('hidden');
  refreshLive();
});
$('#keyClear').addEventListener('click', () => {
  localStorage.removeItem('tw_cg_key');
  $('#keyInput').value = '';
});
async function copyText(text, btn) {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    document.execCommand('copy'); ta.remove();
  }
  const old = btn.textContent; btn.textContent = '✓ Copied';
  setTimeout(() => btn.textContent = old, 1600);
}
$('#copyNote').addEventListener('click', e => copyText($('#dailyNote').textContent, e.target));
$('#copyThread').addEventListener('click', e => {
  const paras = $('#dailyNote').textContent.split(/\n\n+/).filter(Boolean);
  copyText(paras.map((p, i) => `${i + 1}/${paras.length} ${p}`).join('\n\n'), e.target);
});
window.addEventListener('resize', () => { renderSurvival(); });

init().catch(err => {
  $('#dataBadge').textContent = 'failed to load data';
  console.error(err);
});
