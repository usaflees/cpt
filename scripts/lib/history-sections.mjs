// Month-by-month and peer-comparison sections built only from content/coin-stats.json (weekly daily-close data).
// Used by scripts/build-coin-pages.mjs for coin pages, sector hubs, the heatmap and the coin race page.
// Every figure is computed from the stored closes; nothing is estimated or written as prose filler. A section is
// left out when there isn't enough data for it (fewer than 3 coins or 3 complete months).
import { median } from "./median.mjs";
import { fold } from "./fold.mjs";

export function historySections(h) {
  const { byCap, stats, sectors, sectorOf, esc, usd, pctText, pctClass, longDate, shortName, nameSym, slug } = h;
  const monthName = ym => new Date(ym + "-01T00:00:00Z").toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
  const isStable = c => c.sectors.includes("Stable");
  const isNum = v => typeof v === "number" && Number.isFinite(v);
  const membersOf = x => byCap.filter(c => c.sectors.some(k => x.keys.includes(k)));
  const pill = v => `<span class="chg-pill ${pctClass(v)}">${pctText(v)}</span>`;
  // Months side by side: three strengths of colour, under 5%, 5 to 15%, and over 15%.
  const stepPill = v => `<span class="chg-pill ${pctClass(v)}${Math.abs(v) > 15 ? " s3" : Math.abs(v) >= 5 ? " s2" : ""}">${pctText(v)}</span>`;
  const coinLink = c => `<a href="/coin/${slug(c.sym)}/">${esc(c.sym)}</a>`;
  const changeOf = (c, month) => { const m = stats[c.sym]?.monthly?.find(x => x.month === month); return m && isNum(m.change) ? m.change : null; };
  // Complete calendar months with a monthly change for at least 3 coins, oldest first (at most the last 12).
  const months = (() => {
    const n = new Map();
    for (const c of byCap) for (const m of stats[c.sym]?.monthly || []) if (isNum(m.change)) n.set(m.month, (n.get(m.month) || 0) + 1);
    return [...n].filter(([, k]) => k >= 3).map(([m]) => m).sort().slice(-12);
  })();
  const asOf = byCap.map(c => stats[c.sym]?.asOf).filter(Boolean).sort().pop();
  const risky = byCap.filter(c => !isStable(c) && stats[c.sym]);

  // Per month: median change, how many rose, the biggest riser and faller, among `list`.
  function monthRows(list) {
    return months.map(month => {
      const moved = list.map(c => ({ c, v: changeOf(c, month) })).filter(x => x.v !== null).sort((a, b) => b.v - a.v);
      return moved.length >= 3 ? { month, n: moved.length, up: moved.filter(x => x.v > 0).length, med: median(moved.map(x => x.v)), best: moved[0], worst: moved[moved.length - 1] } : null;
    }).filter(Boolean);
  }

  // Coin pages: the coin's figures next to its main sector's median and the median of every non-stablecoin.
  function coinVsPeers(c) {
    const st = stats[c.sym], hub = sectorOf(c.sectors[0]);
    if (!st || !hub || isStable(c)) return "";
    const peers = membersOf(hub).filter(o => !isStable(o) && stats[o.sym]);
    if (peers.length < 3 || risky.length < 10) return "";
    const s = esc(c.sym), n = esc(shortName(c)), hn = esc(hub.name), one = esc(hub.noun.replace(/s$/, ""));
    const ups = o => { const ms = (stats[o.sym].monthly || []).filter(m => isNum(m.change)); return ms.length ? { up: ms.filter(m => m.change > 0).length, n: ms.length } : null; };
    const mine = ups(c);
    const share = u => Math.round((u.up / u.n) * 100);
    const medUp = list => median(list.map(o => ups(o)).filter(u => u && u.n >= 6).map(share));
    const metric = (label, key, fmt) => {
      const a = st[key], b = median(peers.map(o => stats[o.sym][key])), m = median(risky.map(o => stats[o.sym][key]));
      return isNum(a) ? `<tr><th scope="row" class="col-left">${label}</th><td>${fmt(a)}</td><td>${fmt(b)}</td><td>${fmt(m)}</td></tr>` : "";
    };
    const vol = v => (isNum(v) ? `${v.toFixed(1)}%` : "—");
    const fall = v => (isNum(v) ? `${Math.abs(v).toFixed(1)}%` : "—");
    const rows = [
      metric("30 days", "change30d", pill),
      metric("90 days", "change90d", pill),
      st.historyDays >= 365 ? metric("1 year", "change1y", pill) : "",
      metric("Volatility, 30 days", "volatility30d", vol),
      st.historyDays >= 365 ? metric("Largest fall, 1 year", "maxDrawdown1y", fall) : "",
      mine && mine.n >= 6 ? `<tr><th scope="row" class="col-left">Months up</th><td>${share(mine)}%</td><td>${(v => (isNum(v) ? `${v}%` : "—"))(medUp(peers))}</td><td>${(v => (isNum(v) ? `${v}%` : "—"))(medUp(risky))}</td></tr>` : ""
    ].join("\n          ");
    // One plain sentence on the year, with the dollar figure people ask for ("$1,000 a year ago").
    const lines = [];
    const p1y = median(peers.map(o => stats[o.sym].change1y)), m1y = median(risky.map(o => stats[o.sym].change1y));
    if (st.historyDays >= 365 && isNum(st.change1y) && isNum(p1y) && isNum(m1y)) {
      const verb = b => (st.change1y > b ? "did better than" : st.change1y < b ? "did worse than" : "matched");
      const vPeers = verb(p1y), vAll = verb(m1y);
      lines.push(`Over one year ${n} ${vPeers} the typical ${one}: ${pctText(st.change1y)} against a median of ${pctText(p1y)}. It ${vAll === vPeers ? "also " : ""}${vAll} the median of all ${risky.length} coins tracked here except stablecoins (${pctText(m1y)}).`);
      const worth = v => "$" + Math.round(1000 * (1 + v / 100)).toLocaleString("en-US");
      lines.push(`$1,000 of ${n} bought at the daily close one year earlier was worth about ${worth(st.change1y)} at the ${longDate(st.asOf)} close, before fees.`);
    }
    return `
    <section class="page-section" aria-labelledby="peers-h">
      <h2 id="peers-h">${s} vs other ${esc(hub.noun)}</h2>
      <div class="table-wrap" tabindex="0" role="group" aria-labelledby="peers-h">
        <table class="history-table peers-table">
          <caption class="sr-only">${n} next to the median ${one} and the median of all coins except stablecoins</caption>
          <thead><tr><th scope="col" class="col-left">Measure</th><th scope="col">${s}</th><th scope="col">${hn}</th><th scope="col">All coins</th></tr></thead>
          <tbody>
          ${rows}
          </tbody>
        </table>
      </div>
      <p class="disclaimer" style="margin-top:8px">Daily closes (UTC) to ${longDate(st.asOf)}.</p>
      ${fold({ id: "peers-said-h", icon: "report", title: "What this comparison says", body: `${lines.length ? `      <p class="prose">${lines.join(" ")}</p>\n` : ""}      <p class="disclaimer">${hn} and All coins show the middle value (the median) of the ${peers.length} coins on the <a href="/sector/${hub.slug}/">${hn} page</a> and of all ${risky.length} coins here except stablecoins. Volatility is scaled to a full year. "Months up" is the share of months that closed higher${mine && mine.n >= 6 ? ` (${s}: ${mine.up} of ${mine.n})` : ""}.</p>` })}
    </section>`;
  }

  // Sector hubs: month by month, the sector's median change, how many coins rose, and its best and worst coin.
  // A stablecoin hub shows each coin's month-end close instead, because the peg is the story there.
  function sectorMonths(x) {
    const members = membersOf(x).filter(c => stats[c.sym] && (x.keys.includes("Stable") || !isStable(c)));
    if (members.length >= 2 && members.every(isStable)) return stableMonths(x, members);
    const rows = monthRows(members.filter(c => !isStable(c)));
    if (rows.length < 3) return "";
    const name = esc(x.name);
    const upMonths = rows.filter(r => r.med > 0).length;
    const best = rows.slice().sort((a, b) => b.med - a.med)[0], worst = rows.slice().sort((a, b) => a.med - b.med)[0];
    const tr = r => `<tr><td class="col-left">${monthName(r.month)}</td><td>${stepPill(r.med)}</td><td class="hide-mobile">${r.up} of ${r.n}</td><td>${coinLink(r.best.c)} ${pill(r.best.v)}</td><td>${coinLink(r.worst.c)} ${pill(r.worst.v)}</td></tr>`;
    return `
    <section class="page-section" aria-labelledby="months-h">
      <h2 id="months-h">${name} month by month</h2>
      <p class="prose">The typical ${esc(x.noun.replace(/s$/, ""))} (the median) rose in ${upMonths} of the ${rows.length} complete months to ${monthName(rows[rows.length - 1].month)}. Its best month was ${monthName(best.month)} (${pctText(best.med)}) and its worst was ${monthName(worst.month)} (${pctText(worst.med)}).</p>
      <div class="table-wrap">
        <table class="history-table sector-months">
          <caption class="sr-only">Each month's median change among ${esc(x.noun)}, how many rose, and the best and worst one that month</caption>
          <thead><tr><th scope="col" class="col-left">Month</th><th scope="col">Median</th><th scope="col" class="hide-mobile">Rose</th><th scope="col">Best</th><th scope="col">Worst</th></tr></thead>
          <tbody>
          ${rows.slice().reverse().map(tr).join("\n          ")}
          </tbody>
        </table>
      </div>
      <p class="disclaimer" style="margin-top:8px">Each coin's change from one month-end daily close (UTC) to the next, for the coins on this page with data that month; stablecoins left out. Data as of ${longDate(asOf)}, updated weekly. The <a href="/heatmap/#sector-months-h">sector heatmap by month</a> puts every sector side by side.</p>
    </section>`;
  }

  function stableMonths(x, members) {
    const list = members.filter(c => (stats[c.sym].monthly || []).length >= 3).slice(0, 6);
    const ms = months.filter(m => list.filter(c => stats[c.sym].monthly.some(e => e.month === m)).length >= 2);
    if (list.length < 2 || ms.length < 3) return "";
    const close = (c, m) => stats[c.sym].monthly.find(e => e.month === m)?.close;
    const off = v => (isNum(v) ? Math.abs(v - 1) : null);
    // Widest month-end distance from $1.00 among these coins.
    let far = null;
    for (const c of list) for (const m of ms) { const v = close(c, m); if (isNum(v) && (!far || off(v) > off(far.v))) far = { c, m, v }; }
    const head = list.map(c => `<th scope="col">${esc(c.sym)}</th>`).join("");
    const rows = ms.slice().reverse().map(m => `<tr><td class="col-left">${monthName(m)}</td>${list.map(c => { const v = close(c, m); return `<td>${isNum(v) ? "$" + v.toFixed(4) : "—"}</td>`; }).join("")}</tr>`).join("\n          ");
    return `
    <section class="page-section" aria-labelledby="months-h">
      <h2 id="months-h">${esc(x.name)} month-end closes</h2>
      ${far ? `<p class="prose">Across the ${ms.length} complete months to ${monthName(ms[ms.length - 1])}, the month-end close furthest from $1.00 was ${esc(shortName(far.c))}'s $${far.v.toFixed(4)} at the end of ${monthName(far.m)}, ${(off(far.v) * 100).toFixed(2)}% off the peg.</p>` : ""}
      <div class="table-wrap">
        <table class="history-table sector-months">
          <caption class="sr-only">Month-end daily closing price in US dollars of each stablecoin on this page</caption>
          <thead><tr><th scope="col" class="col-left">Month</th>${head}</tr></thead>
          <tbody>
          ${rows}
          </tbody>
        </table>
      </div>
      <p class="disclaimer" style="margin-top:8px">Last daily close (UTC) of each month, to four decimals. Data as of ${longDate(asOf)}, updated weekly.</p>
    </section>`;
  }

  // Heatmap: every sector's median monthly change, side by side (stablecoins left out).
  function sectorHeat() {
    const hubs = sectors.map(x => ({ x, rows: new Map(monthRows(membersOf(x).filter(c => !isStable(c) && stats[c.sym])).map(r => [r.month, r])) })).filter(s => s.rows.size >= 3);
    if (hubs.length < 3 || months.length < 3) return "";
    // Months as rows (newest first) keep the table narrow enough for a phone; sectors as columns.
    const head = hubs.map(s => `<th scope="col"><a href="/sector/${s.x.slug}/">${esc(s.x.name)}</a></th>`).join("");
    const rows = months.slice().reverse().map(m => `<tr><th scope="row" class="col-left">${monthName(m)}</th>${hubs.map(s => { const r = s.rows.get(m); return `<td>${r ? stepPill(r.med) : "—"}</td>`; }).join("")}</tr>`).join("\n          ");
    // Which sector led most often.
    const lead = new Map();
    for (const m of months) {
      const top = hubs.filter(s => s.rows.get(m)).sort((a, b) => b.rows.get(m).med - a.rows.get(m).med)[0];
      if (top) lead.set(top, (lead.get(top) || 0) + 1);
    }
    const leader = [...lead].sort((a, b) => b[1] - a[1])[0];
    const all = monthRows(risky);
    const upAll = all.filter(r => r.med > 0).length;
    return `
    <section class="page-section" aria-labelledby="sector-months-h">
      <h2 id="sector-months-h">Sector heatmap by month</h2>
      <p class="prose">Each figure is the median change of the sector's coins that month, from one month-end daily close to the next. Across all ${risky.length} coins here except stablecoins, the median rose in ${upAll} of the ${all.length} complete months to ${monthName(all[all.length - 1].month)}.${leader ? ` ${esc(leader[0].x.name)} had the best median in ${leader[1]} of them.` : ""}</p>
      <div class="table-wrap">
        <table class="history-table sector-heat">
          <caption class="sr-only">Median monthly change of each sector's coins, newest month first</caption>
          <thead><tr><th scope="col" class="col-left">Month</th>${head}</tr></thead>
          <tbody>
          ${rows}
          </tbody>
        </table>
      </div>
      <p class="disclaimer" style="margin-top:8px">A coin listed in several sectors counts in each. Stablecoins are left out. Data as of ${longDate(asOf)}, updated weekly.</p>
    </section>`;
  }

  // Coin race: who won and lost each month, next to Bitcoin.
  function monthlyWinners() {
    const rows = monthRows(risky);
    if (rows.length < 3) return "";
    const btc = byCap.find(c => c.sym === "BTC");
    const wins = new Map();
    for (const r of rows) wins.set(r.best.c, (wins.get(r.best.c) || 0) + 1);
    const repeat = [...wins].filter(([, k]) => k >= 2).sort((a, b) => b[1] - a[1]);
    const btcBeat = btc ? rows.filter(r => { const v = changeOf(btc, r.month); return v !== null && v > r.med; }).length : 0;
    const tr = r => `<tr><td class="col-left">${monthName(r.month)}</td><td>${coinLink(r.best.c)} ${pill(r.best.v)}</td><td>${coinLink(r.worst.c)} ${pill(r.worst.v)}</td><td class="hide-mobile">${btc ? pill(changeOf(btc, r.month)) : "—"}</td><td class="hide-mobile">${pill(r.med)}</td></tr>`;
    const lines = [!repeat.length ? `Of the ${risky.length} coins tracked here, stablecoins aside, none won more than one of the ${rows.length} complete months to ${monthName(rows[rows.length - 1].month)}.` : `Over the ${rows.length} complete months to ${monthName(rows[rows.length - 1].month)}, ${repeat.map(([c, k]) => `${esc(nameSym(shortName(c), c.sym))} won ${k} times`).join(", ")}; every other month had a different winner.`];
    if (btc) lines.push(`Bitcoin beat the median coin in ${btcBeat} of those months.`);
    return `
    <section class="page-section" aria-labelledby="winners-h">
      <h2 id="winners-h">Monthly race winners</h2>
      <p class="prose">${lines.join(" ")}</p>
      <div class="table-wrap">
        <table class="history-table sector-months">
          <caption class="sr-only">The biggest riser and faller each month, stablecoins left out, with Bitcoin's change and the median coin's</caption>
          <thead><tr><th scope="col" class="col-left">Month</th><th scope="col">Winner</th><th scope="col">Last place</th><th scope="col" class="hide-mobile">BTC</th><th scope="col" class="hide-mobile">Median</th></tr></thead>
          <tbody>
          ${rows.slice().reverse().map(tr).join("\n          ")}
          </tbody>
        </table>
      </div>
      <p class="disclaimer" style="margin-top:8px">Each coin's change from one month-end daily close (UTC) to the next. Data as of ${longDate(asOf)}, updated weekly. Past months only; not a forecast.</p>
    </section>`;
  }

  return { coinVsPeers, sectorMonths, sectorHeat, monthlyWinners };
}
