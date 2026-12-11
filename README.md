# 🦎 TailWatch — Solana Long-Tail Graduation & Survival Radar

**Live demo:** https://jarkivan.github.io/tailwatch/ · **Demo video (2:12):** https://youtu.be/961rVZ8Ax6E

**The long tail is where Solana attention rotates — and where most tokens quietly die.**
TailWatch tracks Solana-ecosystem tokens ranked below the top 100 and answers two questions
a price table can't:

1. **Which tokens are graduating?** A transparent Graduation Score (momentum, volume
   intensity, rank proximity, trend consistency) ranks ~165 long-tail tokens by how credibly
   they're climbing toward the top 500 — with risk flags (churn, spikes, micro-caps) attached.
2. **How brutal is the survival curve?** Live Solana DEX pool data shows what share of
   brand-new pools still hold real liquidity as they age. At capture time: only **5% of
   pools under 1 hour old held ≥ $10K reserve** (median reserve $1.4K), versus 100% of
   sampled pools older than 7 days (median $513.6K). Most launches die thin — TailWatch
   makes that visible, pool by pool, with Solscan links.

Plus: **narrative rotation** (which story — Solana memes, AI, DePIN, RWA… — is gaining
market share today), **DEX liquidity share**, and an auto-written **Daily Tail Note** you can
copy straight into a newsletter or X thread.

![Graduation Watch](docs/screenshots/01-graduation-watch.png)
![Pool Survival Curve + Narrative Rotation](docs/screenshots/02-survival-rotation.png)
![Daily Tail Note](docs/screenshots/03-daily-tail-note.png)
![Token detail drawer](docs/screenshots/04-token-drawer.png)

## Run it (30 seconds, zero dependencies)

```bash
node server.mjs
# → http://localhost:4173
```

That's it. No build step, no npm install. The page paints instantly from a bundled real
CoinGecko snapshot, then upgrades to live data in the background (watch the badge flip from
`◐ SNAPSHOT` to `● LIVE`). If live calls are rate-limited, any endpoint that fails keeps its
snapshot value — the demo never shows blank.

**With your own API key** (higher limits; Analyst plan unlocks more onchain depth):

```bash
cp .env.example .env   # paste COINGECKO_API_KEY, set COINGECKO_PLAN=demo|pro
node server.mjs        # key stays server-side; the browser only talks to /api/cg/*
```

On static hosting (no server), the app calls CoinGecko directly — keyless at low rate
limits, or paste a Demo/Analyst key in the in-app "API key" panel (stored only in your
browser's localStorage, sent only to CoinGecko).

Refresh the bundled snapshot any time: `npm run snapshot`. Run checks: `npm test`.

## How CoinGecko API is used

CoinGecko data is the product — every number on screen derives from these endpoints:

| Endpoint | What it drives |
|---|---|
| `GET /coins/markets?category=solana-ecosystem&sparkline=true&price_change_percentage=1h,24h,7d,30d` | The long-tail universe: prices, ranks, market caps, volumes, multi-window momentum, 7d sparklines → Graduation Score, breadth, KPIs |
| `GET /onchain/networks/solana/new_pools` | Brand-new Solana pools: reserve, volume, tx counts, DEX, creation time → survival curve |
| `GET /onchain/networks/solana/trending_pools` | Trending Solana pools → survival curve, most-active list, DEX share |
| `GET /coins/categories` | Narrative market caps + 24h change → rotation tracker |
| `GET /search/trending`, `GET /global` | Context |

Demo-plan keys use `x-cg-demo-api-key` against `api.coingecko.com`; Analyst/Pro keys use
`x-cg-pro-api-key` against `pro-api.coingecko.com`. **Data by CoinGecko API** is attributed
in the UI wherever data is shown, per the attribution guide. Scores, labels and the Daily
Tail Note are computed by TailWatch and are explicitly *not* CoinGecko fields.

## How Solana is used

- The token universe is CoinGecko's **Solana ecosystem** category, filtered to the long tail
  (rank > 100, excluding stablecoins, wrapped/bridged assets and liquid-staking tokens).
- All onchain data is **Solana mainnet** (network id `solana`): real pool addresses,
  base-token mint addresses and DEX venues (pump.fun, PumpSwap, Raydium, Orca, Meteora…),
  each pool linked to **Solscan** so any number can be verified onchain.

## Methodology

**Graduation Score (0–100)** — momentum 35 (tanh-scaled 7d + 30d change, so one +300%
spike can't dominate) · volume intensity 25 (log-scale volume/mcap, churn flagged above
1.0×) · rank proximity 20 (log distance from rank 100) · consistency 20 (up-day share and
sparkline smoothness). Full formula is in the app's Methodology section and in
`public/app.js` (`graduationScore`).

**Survival curve** — cross-sectional sample of the newest + trending Solana pools
(age vs reserve, "$10K alive line", per-age-bucket alive %). It is *not* a full cohort
study; with an Analyst key, CoinGecko's megafilter endpoint enables true launch-cohort
tracking — that's the roadmap, and the UI says so honestly.

## Built during Long Tail

Built fresh during the CoinGecko × Superteam **Long Tail** hackathon build window
(from 1 Dec 2026), for the **Analytics, Data & Media** track. No pre-existing codebase was
reused. AI tools assisted with development; the entry is owned by a real person.

## Roadmap

- True launch-cohort survival study via Analyst megafilter (7/30-day liquidity retention by launchpad)
- Graduation alerts (score crossings) via webhook/Telegram
- Embeddable live charts for writers (the Daily Tail Note as an embed)
- Holder-distribution and mint/freeze-authority risk overlay from token-info endpoints

## License

MIT. Not financial advice.
