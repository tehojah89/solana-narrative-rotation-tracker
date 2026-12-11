// Fetches real CoinGecko data and builds docs/data/data.json for the dashboard.
//
// Usage:
//   node scripts/fetch-data.mjs            # free Demo API, no key needed
//   COINGECKO_API_KEY=xxx node scripts/fetch-data.mjs
//                                          # Demo API key (higher limits; also
//                                          # enables the on-chain trending pools
//                                          # endpoint if your plan allows it)
//   COINGECKO_PRO_API_KEY=xxx node scripts/fetch-data.mjs
//                                          # Pro / Analyst key — uses the Pro
//                                          # host (pro-api.coingecko.com) and
//                                          # unlocks the on-chain endpoints
//                                          # (trending pools + pools megafilter)
//
// API keys are read from environment variables ONLY. Never put a key in a
// file, in the repo, or in a log. The script works with or without a key;
// without one, the on-chain pool sections are skipped (those endpoints
// require an API key) and everything else still works.
//
// Rate limits: the free Demo API allows roughly 5-15 calls/minute, so this
// script sleeps 6s between calls and retries 429s with backoff. With a Pro
// key (500 RPM) the sleep drops to 0.5s, so a full run takes ~1 minute.
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SECTORS, ALL_COIN_IDS, COIN_BY_ID } from "./config.mjs";

const DEMO_KEY = process.env.COINGECKO_API_KEY || "";
const PRO_KEY = process.env.COINGECKO_PRO_API_KEY || "";
// Pro keys must use the Pro host; Demo keys use the public host.
const BASE = PRO_KEY ? "https://pro-api.coingecko.com/api/v3" : "https://api.coingecko.com/api/v3";
const CALL_DELAY_MS = PRO_KEY ? 500 : 6000;
const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "docs", "data");
const OUT_FILE = join(OUT_DIR, "data.json");

const headers = { Accept: "application/json" };
if (PRO_KEY) headers["x-cg-pro-api-key"] = PRO_KEY;
else if (DEMO_KEY) headers["x-cg-demo-api-key"] = DEMO_KEY;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function cg(path, { retries = 3 } = {}) {
  const url = `${BASE}${path}`;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const res = await fetch(url, { headers });
    if (res.ok) return res.json();
    if (res.status === 429 && attempt < retries) {
      const wait = 60_000 * (attempt + 1);
      console.log(`  429 on ${path} — waiting ${wait / 1000}s…`);
      await sleep(wait);
      continue;
    }
    const body = await res.text().catch(() => "");
    const err = new Error(`CoinGecko ${res.status} on ${path}: ${body.slice(0, 200)}`);
    err.status = res.status;
    throw err;
  }
}

const fmtUsd = (n) =>
  n == null ? null : "$" + Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(n);
const pct = (n) => (n == null || !isFinite(n) ? null : Math.round(n * 100) / 100);
const pp = (n) => (n == null || !isFinite(n) ? null : Math.round(n * 100) / 100);

// Closest market-cap point at or before a target timestamp.
function mcapAt(points, targetTs) {
  let best = null;
  for (const [ts, mcap] of points) {
    if (ts <= targetTs) best = mcap;
    else break;
  }
  return best;
}

// Normalise one on-chain pool record (trending pools & megafilter share
// the same attributes shape) into the flat form the dashboard renders.
function normalizePool(p) {
  const a = p.attributes || {};
  return {
    name: a.name ?? null,
    pool_address: p.id,
    dex: p.relationships?.dex?.data?.id ?? null,
    price_usd: a.base_token_price_usd ? Number(a.base_token_price_usd) : null,
    market_cap_usd: a.market_cap_usd ? Number(a.market_cap_usd) : null,
    fdv_usd: a.fdv_usd ? Number(a.fdv_usd) : null,
    volume_24h_usd: a.volume_usd?.h24 ? Number(a.volume_usd.h24) : null,
    price_change_24h: a.price_change_percentage?.h24 ? Number(a.price_change_percentage.h24) : null,
    txns_24h: (a.transactions?.h24?.buys ?? 0) + (a.transactions?.h24?.sells ?? 0) || null,
    url: `https://www.geckoterminal.com/solana/pools/${p.id}`,
  };
}

async function main() {
  const now = Date.now();
  const ts7d = now - 7 * 24 * 3600 * 1000;
  const ts30d = now - 30 * 24 * 3600 * 1000;
  console.log(`Fetching CoinGecko data at ${new Date(now).toISOString()} (key: ${PRO_KEY ? "pro" : DEMO_KEY ? "demo" : "none"})`);

  // 1) Current snapshot for all curated coins (one call).
  console.log("1/4 markets snapshot…");
  const ids = ALL_COIN_IDS.join(",");
  const markets = await cg(
    `/coins/markets?vs_currency=usd&ids=${encodeURIComponent(ids)}&order=market_cap_desc&per_page=250&page=1&price_change_percentage=24h,7d,30d`
  );
  const byId = Object.fromEntries(markets.map((m) => [m.id, m]));
  const resolved = markets.map((m) => m.id);
  const missing = ALL_COIN_IDS.filter((id) => !byId[id]);
  if (missing.length) console.log(`  ⚠ not resolved by /coins/markets: ${missing.join(", ")}`);

  // 2) 30-day market-cap history per coin (one call per coin, rate-limited).
  console.log(`2/4 market_chart history for ${resolved.length} coins…`);
  const history = {};
  let historyOk = 0;
  for (const [i, id] of resolved.entries()) {
    try {
      const chart = await cg(`/coins/${id}/market_chart?vs_currency=usd&days=30&interval=daily`);
      history[id] = chart.market_caps || [];
      historyOk++;
    } catch (e) {
      console.log(`  ⚠ history failed for ${id}: ${e.message.slice(0, 120)}`);
      history[id] = [];
    }
    if (i < resolved.length - 1) await sleep(CALL_DELAY_MS); // rate-limit safe
  }
  console.log(`  history ok for ${historyOk}/${resolved.length} coins`);

  // 3) Per-coin rows + sector aggregates.
  const coins = resolved.map((id) => {
    const m = byId[id];
    const meta = COIN_BY_ID[id];
    const mcapNow =
      m.market_cap ?? (m.current_price && m.circulating_supply ? m.current_price * m.circulating_supply : null);
    const pts = history[id] || [];
    const mcap7 = pts.length ? mcapAt(pts, ts7d) : null;
    const mcap30 = pts.length ? pts[0]?.[1] ?? null : null;
    return {
      id,
      symbol: meta.symbol,
      name: meta.name,
      sector: meta.sector,
      sector_name: meta.sectorName,
      image: m.image,
      price: m.current_price,
      market_cap: mcapNow,
      market_cap_7d: mcap7,
      market_cap_30d: mcap30,
      change_24h: pct(m.price_change_percentage_24h),
      change_7d: pct(m.price_change_percentage_7d_in_currency),
      change_30d: pct(m.price_change_percentage_30d_in_currency),
      volume_24h: m.total_volume,
    };
  });

  const totalNow = coins.reduce((s, c) => s + (c.market_cap || 0), 0);
  const total7 = coins.reduce((s, c) => s + (c.market_cap_7d || 0), 0);
  const total30 = coins.reduce((s, c) => s + (c.market_cap_30d || 0), 0);

  const sectors = SECTORS.map((s) => {
    const members = coins.filter((c) => c.sector === s.id);
    const mcap = members.reduce((x, c) => x + (c.market_cap || 0), 0);
    const mcap7 = members.reduce((x, c) => x + (c.market_cap_7d || 0), 0);
    const mcap30 = members.reduce((x, c) => x + (c.market_cap_30d || 0), 0);
    const share = totalNow ? (mcap / totalNow) * 100 : null;
    const share7 = total7 ? (mcap7 / total7) * 100 : null;
    const share30 = total30 ? (mcap30 / total30) * 100 : null;
    return {
      id: s.id,
      name: s.name,
      blurb: s.blurb,
      coins: members.length,
      market_cap: mcap,
      market_cap_7d: mcap7,
      market_cap_30d: mcap30,
      share: pct(share),
      share_7d: pct(share7),
      share_30d: pct(share30),
      share_change_7d_pp: share != null && share7 != null ? pp(share - share7) : null,
      share_change_30d_pp: share != null && share30 != null ? pp(share - share30) : null,
      change_7d: mcap7 ? pct(((mcap - mcap7) / mcap7) * 100) : null,
      change_30d: mcap30 ? pct(((mcap - mcap30) / mcap30) * 100) : null,
      top_coin: members.slice().sort((a, b) => (b.market_cap || 0) - (a.market_cap || 0))[0]?.symbol ?? null,
    };
  }).sort((a, b) => b.share - a.share);

  const with7d = coins.filter((c) => c.change_7d != null);
  const gainers = with7d.slice().sort((a, b) => b.change_7d - a.change_7d).slice(0, 5);
  const losers = with7d.slice().sort((a, b) => a.change_7d - b.change_7d).slice(0, 5);

  // 4) Trending Solana DEX pools (on-chain; requires an API key).
  //    Skipped cleanly when no key is set or the plan does not allow it.
  console.log("3/4 trending Solana pools…");
  let trendingPools = null;
  let poolsNote = null;
  if (PRO_KEY || DEMO_KEY) {
    try {
      const pools = await cg("/onchain/networks/solana/trending_pools?include=base_token,quote_token,dex&page=1");
      trendingPools = (pools.data || []).slice(0, 10).map(normalizePool);
      console.log(`  ${trendingPools.length} trending pools`);
    } catch (e) {
      poolsNote = `Trending pools unavailable (${e.status === 401 || e.status === 403 ? "endpoint needs a paid CoinGecko API plan" : "API error"}). Re-run with a Pro/Analyst key to include them.`;
      console.log(`  ⚠ ${poolsNote}`);
    }
  } else {
    poolsNote = "Trending pools need a CoinGecko API key — re-run with COINGECKO_API_KEY or COINGECKO_PRO_API_KEY set to include them.";
    console.log(`  (skipped: no API key)`);
  }

  // 4b) Top Solana pools by 24h volume (on-chain megafilter — Pro/Analyst
  //     exclusive endpoint; the free Demo API does not offer it).
  console.log("3b/4 top Solana pools by volume (megafilter)…");
  let topPools = null;
  let topPoolsNote = null;
  if (PRO_KEY) {
    try {
      const res = await cg("/onchain/pools/megafilter?networks=solana&min_h24_volume_usd=100000&page=1");
      topPools = (res.data || [])
        .map(normalizePool)
        .filter((p) => p.volume_24h_usd != null)
        .sort((a, b) => b.volume_24h_usd - a.volume_24h_usd)
        .slice(0, 10);
      console.log(`  ${topPools.length} top pools by 24h volume`);
    } catch (e) {
      topPoolsNote = `Top pools unavailable (${e.status === 401 || e.status === 403 ? "megafilter needs a Pro/Analyst plan" : "API error"}).`;
      console.log(`  ⚠ ${topPoolsNote}`);
    }
  } else {
    topPoolsNote = "Top pools by volume use the CoinGecko on-chain megafilter, a Pro/Analyst exclusive — re-run with COINGECKO_PRO_API_KEY set to include them.";
    console.log(`  (skipped: needs a Pro/Analyst key)`);
  }

  // 5) Deterministic weekly note — template text filled ONLY with computed numbers.
  const topGainer = sectors
    .filter((s) => s.share_change_7d_pp != null)
    .sort((a, b) => b.share_change_7d_pp - a.share_change_7d_pp)[0];
  const topLoser = sectors
    .filter((s) => s.share_change_7d_pp != null)
    .sort((a, b) => a.share_change_7d_pp - b.share_change_7d_pp)[0];
  const totalChange7 = total7 ? pct(((totalNow - total7) / total7) * 100) : null;
  const dateStr = new Date(now).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const paragraphs = [];
  if (topGainer && topLoser) {
    paragraphs.push(
      `This week, ${topGainer.name} gained the most mindshare on Solana, rising ${topGainer.share_change_7d_pp >= 0 ? "+" : ""}${topGainer.share_change_7d_pp} percentage points of tracked market cap (from ${topGainer.share_7d}% to ${topGainer.share}%). ${topLoser.name} lost the most, down ${Math.abs(topLoser.share_change_7d_pp)} pp (from ${topLoser.share_7d}% to ${topLoser.share}%).`
    );
  }
  if (totalChange7 != null) {
    paragraphs.push(
      `The ${coins.length} tracked Solana-native assets are worth ${fmtUsd(totalNow)} in total, ${totalChange7 >= 0 ? "up" : "down"} ${Math.abs(totalChange7)}% over the past 7 days. Solana itself (SOL) still dominates at ${sectors.find((s) => s.id === "l1")?.share ?? "—"}% of the tracked universe.`
    );
  }
  if (gainers[0] && losers[0]) {
    paragraphs.push(
      `Biggest 7-day mover: ${gainers[0].name} (${gainers[0].symbol}) at ${gainers[0].change_7d >= 0 ? "+" : ""}${gainers[0].change_7d}%. Weakest: ${losers[0].name} (${losers[0].symbol}) at ${losers[0].change_7d}%.`
    );
  }
  const meme = sectors.find((s) => s.id === "meme");
  if (meme) {
    paragraphs.push(
      `Meme coins now account for ${meme.share}% of tracked Solana market cap, versus ${meme.share_30d}% a month ago (${meme.share_change_30d_pp >= 0 ? "+" : ""}${meme.share_change_30d_pp} pp).`
    );
  }
  paragraphs.push(
    "Rotation is measured as each sector's share of total tracked market cap, so a sector can gain share even in a down week if it falls less than the rest. Stablecoins and wrapped/bridged assets are excluded by design."
  );

  const data = {
    generated_at: new Date(now).toISOString(),
    generated_at_label: dateStr,
    source: PRO_KEY
      ? "CoinGecko Pro API (pro-api.coingecko.com/api/v3)"
      : "CoinGecko API (api.coingecko.com/api/v3)",
    attribution: "Data by CoinGecko",
    coverage: {
      coins_requested: ALL_COIN_IDS.length,
      coins_resolved: resolved.length,
      coins_with_history: historyOk,
      missing_ids: missing,
    },
    totals: {
      market_cap: totalNow,
      market_cap_7d: total7,
      market_cap_30d: total30,
      change_7d_pct: totalChange7,
    },
    sectors,
    coins,
    movers: { gainers_7d: gainers, losers_7d: losers },
    trending_pools: trendingPools,
    trending_pools_note: poolsNote,
    top_pools: topPools,
    top_pools_note: topPoolsNote,
    note: { title: `Weekly rotation note — ${dateStr}`, paragraphs },
  };

  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(OUT_FILE, JSON.stringify(data, null, 2));
  console.log(`4/4 wrote ${OUT_FILE}`);
  console.log(`Total tracked mcap: ${fmtUsd(totalNow)} (${coins.length} coins, ${sectors.length} sectors)`);
}

main().catch((e) => {
  console.error("FAILED:", e.message);
  process.exit(1);
});
