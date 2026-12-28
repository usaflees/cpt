// Part of the QA suite (see tests/README.md). Price at any moment, list mode (assets/pricelist.js) in the Time
// Machine box on coin pages. First the line reader in Node, in New York time: dates, times, offsets, amounts, a time
// skipped by the spring clock change ("—") and one repeated in the autumn (marked). Then /coin/btc/ in a browser set
// to New York, with the exchanges' answers replaced by fixed ones: 10 mixed lines give prices or "—" with a reason,
// the CSV downloads with one row per line, nothing is fetched before Look up, no sideways scroll at 375 px.
// Usage: node tests/pricelist.cjs [base-url]
process.env.TZ = 'America/New_York';
const fs = require('node:fs'); const vm = require('node:vm'); const path = require('node:path');
const issues = []; const check = (ok, msg) => { if (!ok) issues.push(msg); };
const ctx = { self: {}, window: {}, document: { getElementById: () => null }, Date, Intl }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../assets/pricelist.js'), 'utf8'), ctx);
const { parseLine, toCsv } = ctx.self.cptPriceList;
const U = (...a) => Date.UTC(...a);
const cases = [
  ['2025-11-27', 'local', { t: U(2025, 10, 27), kind: 'day', amount: null }],
  ['2025-11-27, 0.5', 'local', { t: U(2025, 10, 27), kind: 'day', amount: 0.5 }],
  ['2025-11-27 14:32', 'utc', { t: U(2025, 10, 27, 14, 32), kind: 'minute' }],
  ['2025-11-27 09:32', 'local', { t: U(2025, 10, 27, 14, 32), kind: 'minute' }], // EST, UTC−5
  ['2025-07-04 09:32:45 1,250.5', 'local', { t: U(2025, 6, 4, 13, 32), kind: 'minute', amount: 1250.5 }], // EDT, UTC−4
  ['2025-11-27T14:32:05Z', 'local', { t: U(2025, 10, 27, 14, 32), kind: 'minute' }], // Z wins over the zone setting
  ['2025-11-27T15:32+01:00', 'local', { t: U(2025, 10, 27, 14, 32), kind: 'minute' }],
  ['2025/3/9 01:59', 'local', { t: U(2025, 2, 9, 6, 59), kind: 'minute' }], // the minute before clocks went forward
  ['2025-03-09 03:00', 'local', { t: U(2025, 2, 9, 7, 0), kind: 'minute' }], // the minute after (EDT)
  ['2025-11-02 01:30', 'local', { t: U(2025, 10, 2, 5, 30), kind: 'minute', note: /clocks went back/ }], // first 1:30 (EDT)
];
for (const [line, zone, want] of cases) {
  const r = parseLine(line, zone);
  const bad = r.err || r.t !== want.t || r.kind !== want.kind || ('amount' in want && r.amount !== want.amount) || (want.note ? !want.note.test(r.note) : r.note);
  check(!bad, `"${line}" (${zone}): got ${JSON.stringify(r)}, want t=${new Date(want.t).toISOString()}`);
}
const bads = [['2025-03-09 02:30', /went forward/], ['2025-02-30', /doesn't exist/], ['2025-11-27 24:10', /doesn't exist/], ['yesterday', /can't read/],
  ['2025-11-27 14:32; 0,5', /can't read/], ['2025-11-27, $500', /not dollars/], ['2025-11-27 1432', /comma/], ['2025-11-27 9.30', /comma/], ['2025-11-27 14:32 +2400', /offset/]];
for (const [line, why] of bads) {
  const r = parseLine(line, 'local'); check(r.err && why.test(r.err), `"${line}": ${JSON.stringify(r)}`);
}
check(toCsv([['a,b', 'say "hi"', 3]]) === '"a,b","say ""hi""",3\r\n', 'CSV quoting');
process.env.TZ = 'Australia/Lord_Howe'; // clocks go back 30 minutes there
const lh = parseLine('2025-04-06 01:45', 'local'); check(/clocks went back/.test(lh.note || ''), `Lord Howe repeated time not marked: ${JSON.stringify(lh)}`);
process.env.TZ = 'America/New_York';
check(parseLine('2025-11-27, 1,250.5', 'local').amount === 1250.5, 'thousands comma');
console.log(`line reader: ${cases.length + bads.length + 2} lines checked`);

const { chromium } = require('playwright');
const B = process.argv[2] || 'http://localhost:8788';
const MIN = 60e3, DAY = 86400e3;
const recent = new Date(Math.floor((Date.now() - 2 * 3600e3) / MIN) * MIN); // two hours ago: inside Kraken's minute window
let calls = 0; const asked = [];
async function stub(c) {
  // Every exchange answers 100 + the candle's UTC day of the month (so a row shows which candle it got); Coinbase has
  // no trades on 2025-06-15 and Binance doesn't answer on 2025-06-16.
  await c.route('https://data-api.binance.vision/api/v3/klines**', r => {
    const u = new URL(r.request().url()); const iv = u.searchParams.get('interval'); if (!['1m', '1d'].includes(iv) || +u.searchParams.get('limit') !== 1) return r.continue();
    calls++; const t = +u.searchParams.get('startTime'); asked.push(['BN', iv, t]);
    if (new Date(t).toISOString().startsWith('2025-06-16')) return r.fulfill({ status: 503, body: '' });
    const p = String(100 + new Date(t).getUTCDate());
    r.fulfill({ contentType: 'application/json', body: JSON.stringify([[t, p, p, p, p, '1', t + 1, '0', 5]]) });
  });
  await c.route('https://api.exchange.coinbase.com/products/**', r => {
    const u = new URL(r.request().url()); const g = u.searchParams.get('granularity'); if (!u.pathname.endsWith('/candles') || !['60', '86400'].includes(g) || !u.searchParams.get('end')) return r.continue();
    const t = Date.parse(u.searchParams.get('start')); if (+g === 86400 && Date.parse(u.searchParams.get('end')) - t !== DAY) return r.continue(); // the Time Machine's own range
    calls++; asked.push(['CB', g, t]);
    check(u.pathname === '/products/BTC-USD/candles', `Coinbase asked ${u.pathname}`);
    const p = 100 + new Date(t).getUTCDate();
    r.fulfill({ contentType: 'application/json', body: JSON.stringify(new Date(t).toISOString().startsWith('2025-06-15') ? [] : [[t / 1000, p, p, p, p, 1]]) });
  });
  await c.route('https://api.kraken.com/0/public/OHLC**', r => {
    const u = new URL(r.request().url()); const iv = u.searchParams.get('interval'); if (!['1', '1440'].includes(iv)) return r.continue();
    // Kraken sends its newest 720 candles in one answer; the box should ask once per interval.
    calls++; asked.push(['KR', iv]);
    check(u.searchParams.get('pair') === 'XBTUSD', `Kraken asked ${u.search}`);
    const step = +iv * MIN, last = Math.floor(Date.now() / step) * step;
    const rows = Array.from({ length: 720 }, (_, i) => { const t = last - (719 - i) * step, p = String(100 + new Date(t).getUTCDate()); return [t / 1000, p, p, p, p, p, '1', 3]; });
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ error: [], result: { XXBTZUSD: rows, last: last / 1000 } }) });
  });
}
const rowsOf = p => p.$$eval('#plistOut tbody tr', l => l.map(r => Array.from(r.children, x => x.textContent.trim())));
async function lookUp(p, text, ex, zone) {
  await p.fill('#plistLines', text); await p.selectOption('#plistEx', ex); await p.selectOption('#plistZone', zone);
  await p.click('#plistForm button[type=submit]');
  await p.waitForSelector('#plistOut table', { timeout: 20000 }).catch(() => issues.push(`${ex}: no result table`));
  return rowsOf(p);
}

(async () => {
  const br = await chromium.launch();
  const c = await br.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: 'America/New_York', acceptDownloads: true });
  await stub(c);
  const p = await c.newPage();
  p.on('pageerror', e => issues.push(`pageerror: ${e.message}`));
  await p.goto(`${B}/coin/btc/`); await p.waitForTimeout(1500);
  check(calls === 0, `${calls} request(s) before Look up`);
  check(!(await p.isVisible('#plistLines')), 'list panel open before the visitor opens it');
  check(/America\/New_York/.test(await p.textContent('#plistZone')), 'zone label does not name the time zone');
  await p.click('#plist > summary');

  // Ten mixed lines, Coinbase, New York time.
  const ten = ['2025-11-27, 2', '2025-11-27 09:32', '2025-11-27T14:32:05Z 0.5', '2025-03-09 02:30', '2025-06-15', 'not a date',
    '2025-02-30', new Date(Date.now() + DAY).toISOString().slice(0, 10), '2014-12-31', '2025-07-04 09:32'].join('\n');
  let rows = await lookUp(p, ten, 'CB', 'local');
  check(rows.length === 10, `10 lines gave ${rows.length} rows`);
  const want = [[/2025-11-27 \(UTC day\)/, '$127.00', '$254.00'], [/2025-11-27 14:32 UTC/, '$127.00', '—'], [/2025-11-27 14:32 UTC/, '$127.00', '$63.50'],
    [/^—$/, '—', '—', /went forward/], [/2025-06-15/, '—', '—', /no Coinbase BTC trades/], [/^—$/, '—', '—', /can't read/], [/^—$/, '—', '—', /doesn't exist/],
    [/UTC day/, '—', '—', /hasn't closed/], [/2014-12-31/, '—', '—', /January 2015/], [/2025-07-04 13:32 UTC/, '$104.00', '—']];
  want.forEach(([time, price, value, note], i) => {
    const r = rows[i] || [];
    check(time.test(r[1] || '') && r[2] === price && r[3] === value && (note ? note.test(r[4]) && /^—/.test(r[4]) : !/^—/.test(r[4] || '')), `line ${i + 1}: ${JSON.stringify(r)}`);
  });
  check(/^4 of 10 lines priced from Coinbase \(BTC-USD\)/.test(await p.textContent('#plistOut .tm-line')), 'count line wrong');
  check(asked.filter(a => a[0] === 'CB' && a[1] === '60' && a[2] === Date.UTC(2025, 10, 27, 14, 32)).length === 1, 'the same minute was fetched twice (no reuse)');

  // The CSV: a header and one row per line, opens as plain comma-separated text.
  check(await p.isVisible('#plistCsv'), 'no Download CSV button');
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }), p.click('#plistCsv')]).catch(() => [null]);
  if (!dl) issues.push('no download');
  else {
    check(dl.suggestedFilename() === 'btc-prices-coinbase.csv', `file name ${dl.suggestedFilename()}`);
    const csv = fs.readFileSync(await dl.path(), 'utf8').trim().split(/\r\n/);
    check(csv.length === 11 && csv[0].startsWith('line,time_utc,exchange,pair,candle,open,high,low,close,amount,value_usd'), `CSV head ${csv[0]} (${csv.length} lines)`);
    check(csv[1] === '"2025-11-27, 2",2025-11-27T00:00:00.000Z,Coinbase,BTC-USD,1d,127,127,127,127,2,254,', `CSV row 1 ${csv[1]}`);
  }

  // Binance in UTC: a failed answer says so; Kraken: a minute past its 12 hours says so, a recent one is priced.
  rows = await lookUp(p, '2025-06-16 10:00\n2025-11-27 09:32', 'BN', 'utc');
  check(/didn't answer/.test(rows[0]?.[4] || '') && rows[1]?.[2] === '$127.00' && /09:32 UTC/.test(rows[1]?.[1] || ''), `Binance rows ${JSON.stringify(rows)}`);
  const rec = recent.toISOString().slice(0, 16) + 'Z';
  const rec2 = new Date(recent - 5 * MIN).toISOString().slice(0, 16) + 'Z';
  const krBefore = asked.filter(a => a[0] === 'KR').length;
  rows = await lookUp(p, `2025-11-27 09:32\n${rec}\n${rec2}`, 'KR', 'local');
  check(/12 hours/.test(rows[0]?.[4] || '') && rows[1]?.[2] === `$${100 + recent.getUTCDate()}.00` && /^\$/.test(rows[2]?.[2] || ''), `Kraken rows ${JSON.stringify(rows)}`);
  check(asked.filter(a => a[0] === 'KR').length - krBefore === 1, 'Kraken asked more than once for two recent minutes');

  const m = await br.newContext({ viewport: { width: 375, height: 812 }, timezoneId: 'America/New_York' });
  await stub(m);
  const mp = await m.newPage();
  await mp.goto(`${B}/coin/btc/`); await mp.click('#plist > summary');
  await lookUp(mp, ten, 'CB', 'local');
  check(await mp.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0, 'sideways scroll at 375 px with the list table');
  console.log(`pricelist: ${issues.length ? 'ISSUES (' + issues.length + ')\n' + issues.join('\n') : 'line reader, 10 mixed lines, CSV, three exchanges and phone width checked'}`);
  process.exitCode = issues.length ? 1 : 0; await br.close();
})().catch(e => { console.error(e); process.exit(1); }); // exit: an open browser would keep a failed check running
