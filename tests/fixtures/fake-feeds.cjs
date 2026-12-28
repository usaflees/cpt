// Stand-in price feeds for browser tests (not a test itself): no live exchange is contacted.
// feeds(context) answers the exchanges' sockets and REST calls; the returned object sends made-up ticks:
//   f.BN('BTC', price, change%, { vol, range: [low, high] })   likewise f.CB and f.KR; vol is 24 h volume in USD.
// { snapshot: { BTC: [price, change%, vol], … } } answers Binance's start-up price call; { socketDelay: ms } makes every
// socket open that much later. asked holds what the page sent on its sockets, as [exchange, text].
const json = body => ({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
async function feeds(context, { snapshot = {}, socketDelay = 0 } = {}) {
  const socks = {}, asked = []; const open = (price, chg) => price / (1 + chg / 100);
  await context.route(/data-api\.binance\.vision|api\.exchange\.coinbase\.com|api\.kraken\.com/, r => {
    const u = new URL(r.request().url()); const syms = u.searchParams.get('symbols');
    if (!/ticker\/24hr/.test(u.pathname) || !syms) return r.fulfill({ ...json({}), status: 503 });
    r.fulfill(json(JSON.parse(syms).map(s => [s, snapshot[s.slice(0, -4)]]).filter(x => x[1]).map(([symbol, [p, chg, vol]]) => ({
      symbol, lastPrice: String(p), openPrice: String(open(p, chg)), highPrice: String(Math.max(p, open(p, chg)) * 1.001), lowPrice: String(Math.min(p, open(p, chg)) * 0.999), quoteVolume: String(vol), closeTime: Date.now() + 864e5
    }))));
  });
  await context.routeWebSocket(/data-stream\.binance\.vision|ws-feed\.exchange\.coinbase\.com|ws\.kraken\.com/, async ws => {
    const ex = /binance/.test(ws.url()) ? 'BN' : /coinbase/.test(ws.url()) ? 'CB' : 'KR';
    ws.onMessage(m => asked.push([ex, String(m)]));
    if (socketDelay) await new Promise(r => setTimeout(r, socketDelay));
    socks[ex] = ws;
  });
  const send = (ex, m) => { if (!socks[ex]) throw new Error(`${ex} socket never opened`); socks[ex].send(JSON.stringify(m)); };
  const tick = build => (sym, p, chg, { vol = 1e8, range = [p * 0.9, p * 1.1] } = {}) => build(sym, p, chg, vol, range);
  return {
    socks, asked,
    BN: tick((s, p, chg, vol, [l, h]) => send('BN', { data: { s: s + 'USDT', c: String(p), o: String(open(p, chg)), h: String(h), l: String(l), q: String(vol) } })),
    CB: tick((s, p, chg, vol, [l, h]) => send('CB', { type: 'ticker', product_id: s + '-USD', price: String(p), open_24h: String(open(p, chg)), high_24h: String(h), low_24h: String(l), volume_24h: String(vol / p) })),
    KR: tick((s, p, chg, vol, [l, h]) => send('KR', { channel: 'ticker', data: [{ symbol: s + '/USD', last: p, change_pct: chg, high: h, low: l, volume: vol / p, vwap: p }] }))
  };
}
module.exports = { feeds };
