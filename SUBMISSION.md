# Submission copy — Long Tail, Analytics, Data & Media track

Listing: https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data
Deadline: 15 Dec 2026, 23:59 UTC

## Project name
TailWatch — Solana Long-Tail Graduation & Survival Radar

## One-line pitch
Which Solana long-tail tokens are graduating toward the top 500, and how long do new
Solana pools actually survive? TailWatch answers both, live, from CoinGecko market +
onchain data — and writes the daily brief for you.

## Description (~200 words)
Solana's long tail is where attention rotates fastest — and where most tokens quietly die.
Price tables don't tell you which sub-top-500 tokens are credibly graduating, or how brutal
liquidity survival is for new launches. TailWatch does.

It tracks ~165 Solana-ecosystem tokens ranked below the top 100 (stablecoins, wrapped and
liquid-staking assets excluded) and ranks them by a transparent Graduation Score: tanh-scaled
7d/30d momentum, log-scale volume intensity, rank proximity and sparkline consistency — with
risk flags for churn, spikes and micro-caps, and a per-token score breakdown.

On the onchain side, it plots live Solana DEX pools (newest + trending) as a survival curve:
pool age versus liquidity reserve. At capture, only 5% of pools under an hour old held
≥$10K reserve (median $1.4K) versus 100% of sampled pools older than 7 days (median
$513.6K) — every pool linked to Solscan for verification.

Narrative rotation and DEX liquidity-share views show where attention and liquidity are
moving today, and an auto-written Daily Tail Note turns the numbers into a shareable brief
for newsletters and X threads. Zero-dependency, runs from the README in 30 seconds, paints
instantly from a bundled real snapshot and upgrades to live CoinGecko data — never blank.

## Role of the CoinGecko API (form field)
CoinGecko API is the entire data layer. /coins/markets (solana-ecosystem category, sparklines,
1h/24h/7d/30d change) drives the Graduation Score, breadth and KPIs.
/onchain/networks/solana/new_pools and trending_pools drive the pool survival curve,
most-active pools and DEX share. /coins/categories drives narrative rotation. Data is
attributed ("Data by CoinGecko API") wherever shown; scores are computed by TailWatch and
labeled as such. Works keyless, with Demo keys, and with Analyst/Pro keys (server-side proxy
keeps the key out of the browser).

## How Solana is used (form field)
The universe is the Solana ecosystem itself (CoinGecko solana-ecosystem category, long-tail
filtered). All onchain data is Solana mainnet (network id "solana"): real pool addresses,
base-token mints and DEX venues (pump.fun, PumpSwap, Raydium, Orca, Meteora), each linked to
Solscan for onchain verification.

## Tech stack
Vanilla JS + canvas charts, zero dependencies, no build step. Zero-dependency Node server
(static hosting + CoinGecko proxy with 2-min cache, key from .env). Also deployable as a pure
static site. Snapshot capture/trim scripts + smoke tests included.

## Track fit
Analytics, Data & Media: a dashboard + auto-generated daily brief people read and share.
Original insight (graduation scoring + pool survival), accurate and verifiable (Solscan
links, honest cross-sectional caveat), shareable output (Daily Tail Note / X thread export).

## Demo video script (≤3 min)
1. (0:00) Hook: "5% of new Solana pools hold $10K after an hour. Which tokens beat those
   odds?" Show KPI strip + LIVE badge.
2. (0:30) Graduation Watch: sort/filter, open top token drawer, explain score breakdown + risk flags.
3. (1:15) Survival curve: age vs reserve scatter, $10K alive line, bucket stats, click a
   pool → Solscan.
4. (1:50) Narrative rotation + DEX share: where attention/liquidity is moving.
5. (2:15) Daily Tail Note: copy as X thread — the shareable output.
6. (2:40) Close: zero-dep, runs from README, snapshot→live, roadmap (megafilter cohort study).

## Checklist vs listing requirements
- [x] Working build, runs from README (`node server.mjs`)
- [x] Public GitHub repo — TO DO: create + push (parent/user)
- [ ] Live app / demo link — TO DO: deploy static `public/` (Vercel/Netlify/GitHub Pages) or node host
- [ ] Demo video ≤3 min (YouTube/Loom/X, link-viewable) — script above; TO RECORD
- [x] README: setup steps, .env.example (no real keys), "How CoinGecko API is used",
      "How Solana is used", 4 screenshots, built-from-1-Dec note
- [x] CoinGecko attribution wherever data is shown
- [x] No API keys committed (verified by smoke test)
- [ ] Form fields: project name, CoinGecko API role, Solana use, team X names, country
- [ ] Build-in-public post on X tagging @coingecko_api + @superteam (recommended)
