// Release gate for the room-count lines (v2.4, unchanged in v2.5). Same 16 synthetic markets, subject and comps as coverage23.js.
// For bedrooms, full baths, half baths, garage and GLA it reports the median miss and range width against the
// true amounts, how many lines read $0 on a real difference, and how many SUPPORTED lines carry a half-sample
// range that reaches $0. It exits 1 if any gate below fails.
//   node bath_lines.js [halfSamples]        (run_coverage.sh builds the markets first)
const fs = require('fs'); const path = require('path');
const A = require(path.join(__dirname, '..', '..', 'web', 'mars_analysis.js'));
const REPS = path.join(__dirname, 'reps23');
const H = +(process.argv[2] || 200);
const subject = { gla: 2100, beds_ag: 4, fb_ag: 2, hb_ag: 1, garage: 2, carport: 0, pool: 0, lot_sf: 15000, year_built: 1995, levels: 2 };
const subjT = { gla: 95 * 2100, lot_sf: 60000, beds_ag: 24000, fb_ag: 28000, hb_ag: 7000, garage: 28000, carport: 0, pool: 0 };
const KEYS = ['beds_ag', 'fb_ag', 'hb_ag', 'garage', 'gla'];
const GATES = {   // v2.4 results were: full 20% miss and 76% width, half 11% miss, bedrooms 29% miss
  fb_ag: { maxMiss: 0.22, maxWidth: 0.85 }, hb_ag: { maxMiss: 0.15 }, beds_ag: { maxMiss: 0.32 }
};
(async () => {
  const acc = {}; KEYS.forEach(k => { acc[k] = { n: 0, inH: 0, miss: [], width: [], zeroAdj: 0, zeroRange: 0, sup: 0, supZero: 0 }; });
  let ratioOff = 0;
  for (let s = 101; s <= 116; s++) {
    const t = A.parseCSV(fs.readFileSync(path.join(REPS, `sales_${s}.csv`), 'utf8')); const sales = A.mapRows(t, A.autoMap(t.header));
    const truth = JSON.parse(fs.readFileSync(path.join(REPS, `truth_${s}.json`), 'utf8')); const T = Object.fromEntries(truth.rows.map(r => [r.mls, r]));
    const ok = sales.filter(r => !T[r.mls_id].lumped && !T[r.mls_id].abuse && !T[r.mls_id].typo && T[r.mls_id].stype === 'Standard' && r.sale_price < 5e6);
    const comps = [ok[7], ok[71], ok[150], ok[233]];
    // grid rules off (v2.5): the gate scores the model's amounts; the rules only blank grid lines (tests/grid_rules_test.js)
    const res = await A.run(sales, subject, comps, { effectiveDate: truth.eff, halfSamples: H, masterSeed: s, glaNoAdjustSf: null });
    // a half bath is priced at halfBathRatio x the full-bath rate, exactly
    if (res.bathrooms && res.bathrooms.pooled) {
      const sf = res.segments.find(x => x.feature === 'fb_ag' && x.inModel), sh = res.segments.find(x => x.feature === 'hb_ag' && x.inModel);
      if (sf && sh && Math.abs(sh.slope - res.bathrooms.ratio * sf.slope) > 0.01) { ratioOff++; console.log(`market ${s}: half-bath rate ${sh.slope} is not ${res.bathrooms.ratio} x full-bath rate ${sf.slope}`); }
    }
    for (const L of res.grid) {
      if (!KEYS.includes(L.key) || !isFinite(L.adj)) continue;
      const tv = subjT[L.key] - T[res.comps[L.comp].mls_id].parts[L.key];
      if (Math.abs(tv) < 0.5) continue;   // only lines where subject and comp truly differ
      const a = acc[L.key]; a.n++;
      a.miss.push(Math.abs(L.adj - tv) / Math.abs(tv));
      if (Math.abs(L.adj) < 0.5) a.zeroAdj++;
      if (isFinite(L.hsLo)) {
        if (tv >= L.hsLo - 0.5 && tv <= L.hsHi + 0.5) a.inH++;
        a.width.push((L.hsHi - L.hsLo) / Math.abs(tv));
        const reaches0 = L.hsLo <= 0.5 && L.hsHi >= -0.5;
        if (reaches0) a.zeroRange++;
        if (/^SUPPORTED($| \|)/.test(L.status)) { a.sup++; if (reaches0) a.supZero++; }
      }
    }
  }
  const med = v => { const q = v.slice().sort((x, y) => x - y); return q.length ? q[Math.floor(q.length / 2)] : NaN; };
  const fails = [];
  console.log(`engine v${A.VERSION}, ${H} half-samples, 16 markets`);
  for (const k of KEYS) {
    const a = acc[k], mm = med(a.miss), mw = med(a.width);
    console.log(`${k.padEnd(7)} lines ${String(a.n).padStart(3)} | truth in range ${a.inH}/${a.n} | median miss ${(100 * mm).toFixed(0)}% | median range width ${(100 * mw).toFixed(0)}% | ` +
      `$0 on a real difference ${a.zeroAdj} | range reaches $0 ${a.zeroRange} | SUPPORTED ${a.sup} (range reaches $0: ${a.supZero})`);
    if (a.supZero) fails.push(`${k}: ${a.supZero} SUPPORTED line(s) with a range that reaches $0`);
    if (['beds_ag', 'fb_ag', 'hb_ag'].includes(k) && a.zeroAdj) fails.push(`${k}: ${a.zeroAdj} line(s) at $0 on a real difference`);
    const g = GATES[k] || {};
    if (g.maxMiss && mm > g.maxMiss) fails.push(`${k}: median miss ${(100 * mm).toFixed(0)}% above ${(100 * g.maxMiss).toFixed(0)}%`);
    if (g.maxWidth && mw > g.maxWidth) fails.push(`${k}: median range width ${(100 * mw).toFixed(0)}% above ${(100 * g.maxWidth).toFixed(0)}%`);
  }
  if (ratioOff) fails.push(`${ratioOff} market(s) where the half-bath rate is not the set share of the full-bath rate`);
  console.log(fails.length ? 'GATE FAILED:\n  ' + fails.join('\n  ') : 'GATE PASSED');
  process.exit(fails.length ? 1 : 0);
})();
