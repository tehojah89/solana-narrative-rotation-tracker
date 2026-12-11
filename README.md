# Solana Narrative Rotation Tracker

Which Solana sectors are gaining or losing mindshare — measured by **market-cap share**, week on week, from real [CoinGecko](https://www.coingecko.com/) data.

Built for the Superteam Earn track **"Long Tail: Analytics, Data & Media with CoinGecko Data"** (CoinGecko hackathon, deadline 15 Dec 2026).

**Live demo:** https://tehojah89.github.io/solana-narrative-rotation-tracker/

## What it does

- Tracks **28 curated Solana-native coins in 7 sectors** (Solana L1, DeFi, Meme, AI Agents, DePIN, Gaming, RWA) and shows each sector's share of total tracked market cap — now, 7 days ago, and 30 days ago.
- **Rotation = change in share (percentage points).** A sector can gain share in a down week if it falls less than the rest — that's the signal this dashboard is built to surface.
- Top 7-day gainers and losers per coin, a deterministic auto-written weekly note (template text filled only with computed numbers — nothing invented), and trending Solana DEX pools from CoinGecko's on-chain API.
- Every number on the page comes from `docs/data/data.json`, generated from the live CoinGecko API. No prices, market caps or pool data are fabricated.

## Screenshots

![Sector overview](docs/screenshots/sectors-overview.png)

![Sector share excluding SOL](docs/screenshots/ex-sol-section.png)

![Pools panels](docs/screenshots/pools-panels.png)

## Quick start

```bash
git clone https://github.com/tehojah89/solana-narrative-rotation-tracker.git
cd solana-narrative-rotation-tracker
# No dependencies to install — plain Node.js 18+ is enough.
npm run fetch     # fetch fresh CoinGecko data -> docs/data/data.json (~3-4 min, free tier)
npm run serve     # serve the dashboard locally at http://localhost:8080
```

Open http://localhost:8080 — the dashboard renders from `docs/data/data.json`.

## Setup

1. **Node.js 18+** (uses the built-in `fetch`; no npm packages needed).
2. **(Optional) CoinGecko API key.** The data script works without one on the free Demo API. With a key you get higher rate limits, and the on-chain trending-pools endpoint becomes available (it rejects keyless requests).
   ```bash
   cp .env.example .env   # then put your key in .env — never commit it
   # or export it directly:
   COINGECKO_API_KEY=your_demo_key npm run fetch
   COINGECKO_PRO_API_KEY=your_pro_key npm run fetch   # Pro / Analyst plan
   ```
   The free Analyst API key for this hackathon is requested via the form linked on the listing page (closes 12 Dec 2026, 23:59 UTC).
3. **Re-run `npm run fetch`** whenever you want fresh data. The script sleeps between calls to respect the free tier (~10 calls/min) and retries 429s with backoff. A full run takes ~3–4 minutes.

## How CoinGecko API is used

| Endpoint | Purpose |
|---|---|
| `GET /coins/markets?ids=…&price_change_percentage=24h,7d,30d` | Live snapshot: price, market cap, 24h/7d/30d changes, volume for all 28 curated coins (1 call). |
| `GET /coins/{id}/market_chart?days=30&interval=daily` | 30-day daily market-cap history per coin — the source of the 7d/30d sector shares (28 calls). |
| `GET /onchain/networks/solana/trending_pools` | Trending DEX pools on the Solana network (requires an API key; skipped cleanly without one). |
| `GET /onchain/pools/megafilter?networks=solana` | **Pro/Analyst exclusive.** Top Solana pools by 24h volume (min. $100k) — the "where is on-chain attention actually trading" view. Only runs when `COINGECKO_PRO_API_KEY` is set. |

With a Pro/Analyst key the script talks to the Pro host (`pro-api.coingecko.com`) with the `x-cg-pro-api-key` header; without one it falls back to the public Demo host. Keys are read from environment variables only and are never written to any file or committed — see `.env.example` for the placeholder format.

Sector share = sector market cap ÷ total tracked market cap, computed at "now", ~7 days ago, and ~30 days ago from the daily history. The weekly note is generated from those computed values with fixed templates — no LLM, no invented numbers.

Why a curated list instead of CoinGecko's `solana-ecosystem` category? That category is dominated by stablecoins (USDT, USDC, USDe…) and wrapped assets (WBTC, cbBTC…), which would drown out the sector rotation this tracker is about. The list lives in `scripts/config.mjs` and every ID was verified against the live API.

## How Solana is used

Solana is the core of the project, three ways:

1. **The universe is Solana-native.** All 28 tracked coins are Solana ecosystem assets, grouped into Solana narrative sectors (DeFi, Meme, AI Agents, DePIN, Gaming, RWA) plus SOL itself as the base-asset yardstick.
2. **On-chain data.** The trending-pools section pulls live Solana DEX activity from CoinGecko's on-chain API (`/onchain/networks/solana/trending_pools`) — real pools, prices, volumes and 24h changes on the Solana network.
3. **The question it answers is a Solana question:** when capital rotates *within* Solana, which narrative is it rotating into?

## Project structure

```
scripts/
  config.mjs          curated coin list + sector definitions
  fetch-data.mjs      fetches CoinGecko data -> docs/data/data.json
docs/
  index.html          dashboard
  app.js              renders data.json (no hard-coded numbers)
  styles.css
  data/data.json      generated data (re-run the fetch script to refresh)
```

## Deploy

The site is a static site in `docs/` — GitHub Pages serves it directly (Settings → Pages → Deploy from branch → `main`, folder `/docs`).

## Attribution

Data by [CoinGecko](https://www.coingecko.com/). This project is not affiliated with CoinGecko or Superteam.

## License

MIT — see [LICENSE](LICENSE).
