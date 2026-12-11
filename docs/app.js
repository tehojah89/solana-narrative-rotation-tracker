// Renders docs/data/data.json — every number on this page comes from that
// file, which is generated from the real CoinGecko API. Nothing here is
// invented or hard-coded.
const $ = (s) => document.querySelector(s);

const fmtUsd = (n, digits = 0) =>
  n == null ? "—" : "$" + Intl.NumberFormat("en-US", { maximumFractionDigits: digits }).format(n);
const fmtCompact = (n) => {
  if (n == null) return "—";
  if (n >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
  if (n >= 1e6) return "$" + (n / 1e6).toFixed(1) + "M";
  if (n >= 1e3) return "$" + (n / 1e3).toFixed(1) + "K";
  return "$" + n.toFixed(0);
};
const fmtPct = (n, sign = false) =>
  n == null ? "—" : (sign && n > 0 ? "+" : "") + n.toFixed(2) + "%";
const fmtPp = (n) => (n == null ? "—" : (n > 0 ? "+" : "") + n.toFixed(2) + " pp");
const cls = (n) => (n == null ? "" : n > 0 ? "up" : n < 0 ? "down" : "");

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

async function load() {
  const res = await fetch("data/data.json");
  if (!res.ok) throw new Error("data.json not found — run: node scripts/fetch-data.mjs");
  return res.json();
}

function renderKpis(d) {
  const topGainer = d.sectors.filter((s) => s.share_change_7d_pp != null)
    .sort((a, b) => b.share_change_7d_pp - a.share_change_7d_pp)[0];
  const topLoser = d.sectors.filter((s) => s.share_change_7d_pp != null)
    .sort((a, b) => a.share_change_7d_pp - b.share_change_7d_pp)[0];
  const totalChg = d.totals.change_7d_pct;
  $("#kpis").innerHTML = `
    <div class="kpi"><div class="label">Tracked market cap</div>
      <div class="value">${fmtCompact(d.totals.market_cap)}</div>
      <div class="detail"><span class="${cls(totalChg)}">${fmtPct(totalChg, true)} 7d</span> · ${d.coins.length} coins · ${d.sectors.length} sectors</div></div>
    <div class="kpi"><div class="label">Biggest share gainer (7d)</div>
      <div class="value">${esc(topGainer?.name ?? "—")}</div>
      <div class="detail"><span class="up">${fmtPp(topGainer?.share_change_7d_pp)}</span> of tracked cap</div></div>
    <div class="kpi"><div class="label">Biggest share loser (7d)</div>
      <div class="value">${esc(topLoser?.name ?? "—")}</div>
      <div class="detail"><span class="down">${fmtPp(topLoser?.share_change_7d_pp)}</span> of tracked cap</div></div>
    <div class="kpi"><div class="label">Largest sector</div>
      <div class="value">${esc(d.sectors[0]?.name ?? "—")}</div>
      <div class="detail">${d.sectors[0]?.share ?? "—"}% of tracked cap · top coin ${esc(d.sectors[0]?.top_coin ?? "—")}</div></div>`;
}

function renderSectors(d) {
  $("#sector-table tbody").innerHTML = d.sectors.map((s) => `
    <tr>
      <td><strong>${esc(s.name)}</strong> <span style="color:var(--muted);font-size:12px">· ${s.coins} coins</span></td>
      <td class="num">${fmtCompact(s.market_cap)}</td>
      <td class="num"><strong>${s.share ?? "—"}%</strong></td>
      <td class="num">${s.share_7d ?? "—"}%</td>
      <td class="num">${s.share_30d ?? "—"}%</td>
      <td class="num ${cls(s.share_change_7d_pp)}">${fmtPp(s.share_change_7d_pp)}</td>
      <td class="num ${cls(s.share_change_30d_pp)}">${fmtPp(s.share_change_30d_pp)}</td>
      <td class="num ${cls(s.change_7d)}">${fmtPct(s.change_7d, true)}</td>
    </tr>`).join("");
  const maxShare = Math.max(...d.sectors.map((s) => s.share || 0), 1);
  $("#share-bars").innerHTML = d.sectors.map((s) => `
    <div class="bar-row">
      <span>${esc(s.name)}</span>
      <div class="bar-track"><div class="bar-fill" style="width:${((s.share || 0) / maxShare) * 100}%"></div></div>
      <span class="pct">${s.share ?? "—"}%</span>
    </div>`).join("");
  // Ex-SOL view: recompute shares against the non-SOL tracked total.
  const l1 = d.sectors.find((s) => s.id === "l1");
  const exTotal = d.totals.market_cap - (l1?.market_cap || 0);
  const exTotal7 = d.totals.market_cap_7d - (l1?.market_cap_7d || 0);
  const exSectors = d.sectors
    .filter((s) => s.id !== "l1")
    .map((s) => ({
      ...s,
      exShare: exTotal ? Math.round((s.market_cap / exTotal) * 10000) / 100 : null,
      exShare7: exTotal7 ? Math.round((s.market_cap_7d / exTotal7) * 10000) / 100 : null,
    }))
    .sort((a, b) => (b.exShare || 0) - (a.exShare || 0));
  const maxEx = Math.max(...exSectors.map((s) => s.exShare || 0), 1);
  $("#share-bars-exsol").innerHTML = exSectors.map((s) => {
    const dpp = s.exShare != null && s.exShare7 != null ? Math.round((s.exShare - s.exShare7) * 100) / 100 : null;
    return `
    <div class="bar-row">
      <span>${esc(s.name)}</span>
      <div class="bar-track"><div class="bar-fill" style="width:${((s.exShare || 0) / maxEx) * 100}%"></div></div>
      <span class="pct">${s.exShare ?? "—"}% <span class="${cls(dpp)}" style="font-size:12px">(${dpp != null ? (dpp > 0 ? "+" : "") + dpp : "—"})</span></span>
    </div>`;
  }).join("");
}

function moverRow(c) {
  return `<li>
    <span class="who">${c.image ? `<img src="${esc(c.image)}" alt="">` : ""}<span><strong>${esc(c.name)}</strong> <span class="sym">${esc(c.symbol)} · ${esc(c.sector_name)}</span></span></span>
    <span class="chg ${cls(c.change_7d)}">${fmtPct(c.change_7d, true)}</span>
  </li>`;
}

function renderMovers(d) {
  $("#gainers").innerHTML = d.movers.gainers_7d.map(moverRow).join("") || "<li>No data</li>";
  $("#losers").innerHTML = d.movers.losers_7d.map(moverRow).join("") || "<li>No data</li>";
}

function renderNote(d) {
  $("#note-title").textContent = d.note.title;
  $("#note").innerHTML = d.note.paragraphs.map((p) => `<p>${esc(p)}</p>`).join("");
}

function poolTable(pools) {
  return `<div class="table-wrap"><table class="pool-table"><thead><tr>
    <th>Pool</th><th>DEX</th><th class="num">Price</th><th class="num">Market cap</th>
    <th class="num">Volume 24h</th><th class="num">24h</th><th class="num">Txns 24h</th>
  </tr></thead><tbody>${pools.map((p) => `
    <tr>
      <td><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.name)}</a></td>
      <td>${esc(p.dex)}</td>
      <td class="num">${fmtUsd(p.price_usd, 6)}</td>
      <td class="num">${fmtCompact(p.market_cap_usd)}</td>
      <td class="num">${fmtCompact(p.volume_24h_usd)}</td>
      <td class="num ${cls(p.price_change_24h)}">${fmtPct(p.price_change_24h, true)}</td>
      <td class="num">${p.txns_24h?.toLocaleString("en-US") ?? "—"}</td>
    </tr>`).join("")}</tbody></table></div>`;
}

function renderPools(d) {
  const el = $("#pools");
  if (!d.trending_pools || !d.trending_pools.length) {
    el.innerHTML = `<div class="empty-note">${esc(d.trending_pools_note || "No trending-pool data in this snapshot.")}</div>`;
  } else {
    el.innerHTML = poolTable(d.trending_pools);
  }
  const top = $("#top-pools");
  if (!d.top_pools || !d.top_pools.length) {
    top.innerHTML = `<div class="empty-note">${esc(d.top_pools_note || "No top-pool data in this snapshot.")}</div>`;
  } else {
    top.innerHTML = poolTable(d.top_pools);
  }
}

function renderCoins(d) {
  $("#coin-count").textContent = `${d.coins.length} tracked`;
  const rows = d.coins.slice().sort((a, b) => (b.market_cap || 0) - (a.market_cap || 0));
  $("#coin-table tbody").innerHTML = rows.map((c) => `
    <tr>
      <td><span class="coin-cell">${c.image ? `<img src="${esc(c.image)}" alt="">` : ""}<span><strong>${esc(c.name)}</strong> <span class="sym">${esc(c.symbol)}</span></span></span></td>
      <td><span class="sector-pill">${esc(c.sector_name)}</span></td>
      <td class="num">${fmtUsd(c.price, c.price != null && c.price < 1 ? 4 : 2)}</td>
      <td class="num">${fmtCompact(c.market_cap)}</td>
      <td class="num ${cls(c.change_24h)}">${fmtPct(c.change_24h, true)}</td>
      <td class="num ${cls(c.change_7d)}">${fmtPct(c.change_7d, true)}</td>
      <td class="num ${cls(c.change_30d)}">${fmtPct(c.change_30d, true)}</td>
      <td class="num">${fmtCompact(c.volume_24h)}</td>
    </tr>`).join("");
}

load().then((d) => {
  $("#updated").textContent = "Updated " + new Date(d.generated_at).toLocaleString("en-US", {
    month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
  renderKpis(d);
  renderSectors(d);
  renderMovers(d);
  renderNote(d);
  renderPools(d);
  renderCoins(d);
}).catch((e) => {
  document.querySelector("main").insertAdjacentHTML("afterbegin",
    `<div class="empty-note">Could not load data: ${esc(e.message)}</div>`);
});
