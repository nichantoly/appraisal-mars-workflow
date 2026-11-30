// v2.5 grid rules on the demo market: the appraiser's GLA and bedroom rules, line by line.
//   node tests/grid_rules_test.js
// Subject: 2,100 sf, 4 bedrooms, 2 full and 1 half bath (examples/subject.csv). Comps: tests/grid_rules_comps.csv.
// Rules: a GLA difference of 100 sf or less gets no GLA adjustment (hard line). Bedrooms are adjusted whenever the
// counts differ at 100 sf or less; further apart, only when they run opposite to GLA. Bath lines are always adjusted.
// The rules change grid lines only: every line they leave alone must carry the same amount and range with the rules
// switched off. Exit code 0 when every check passes.
const fs = require('fs');
const path = require('path');
const A = require(process.env.ENGINE || path.join(__dirname, '..', 'web', 'mars_analysis.js'));
const ex = f => fs.readFileSync(path.join(__dirname, '..', 'examples', f), 'utf8');
let bad = 0, checked = 0;
const fail = (...m) => { bad++; console.log('FAIL', ...m); };
const ok = (cond, ...m) => { checked++; if (!cond) fail(...m); };

const EXPECT = {   // [GLA line, bedroom line]: 'adj' = priced by the model, 'same' = no model difference, otherwise the exact status
  RULE01: ['adj', 'adj'],
  RULE02: ['adj', 'NOT ADJUSTED: comp is 160 sf bigger with 1 more bedroom; appraiser grid rule (GLA adjusted first; same-direction bedroom not adjusted separately)'],
  RULE03: ["NOT ADJUSTED: comp GLA is 50 sf smaller than the subject's; 100 sf or less gets no GLA adjustment", 'adj'],
  RULE04: ["NOT ADJUSTED: comp GLA is 80 sf bigger than the subject's; 100 sf or less gets no GLA adjustment", 'adj'],
  RULE05: ['adj', 'adj'],
  RULE06: ['adj', 'NOT ADJUSTED: comp is 200 sf smaller with 1 fewer bedroom; appraiser grid rule (GLA adjusted first; same-direction bedroom not adjusted separately)'],
  RULE07: ["NOT ADJUSTED: comp GLA is 100 sf smaller than the subject's; 100 sf or less gets no GLA adjustment", 'adj'],
  RULE08: ['adj', 'NOT ADJUSTED: comp is 101 sf bigger with 1 more bedroom; appraiser grid rule (GLA adjusted first; same-direction bedroom not adjusted separately)'],
  RULE09: ['same', 'adj'],
  RULE10: ['adj', 'NOT ADJUSTED: comp is 101 sf bigger with 2 more bedrooms; appraiser grid rule (GLA adjusted first; same-direction bedroom not adjusted separately)'],
  RULE11: ['adj', 'same'],
  RULE12: ['NOT EXTRACTABLE: comp value missing (never imputed)', 'adj']
};

(async () => {
  const ts = A.parseCSV(ex('sales.csv')); const sales = A.mapRows(ts, A.autoMap(ts.header));
  const tj = A.parseCSV(ex('subject.csv')); const raw = {}; tj.header.forEach((h, i) => { raw[h] = tj.rows[0][i]; });
  const subject = Object.assign(A.mapRows(tj, A.autoMap(tj.header))[0], raw);
  const tc = A.parseCSV(fs.readFileSync(path.join(__dirname, 'grid_rules_comps.csv'), 'utf8'));
  const comps = A.mapRows(tc, A.autoMap(tc.header));
  const cfg = JSON.parse(ex('cfg.json'));
  const base = { effectiveDate: raw.effective_date, poolRanges: {}, fhfa: { label: cfg.fhfa.label, values: cfg.fhfa.values } };
  Object.keys(cfg.pool_ranges).forEach(f => { base.poolRanges[f] = cfg.pool_ranges[f].map(v => v === null ? NaN : v); });

  const on = await A.run(sales, subject, comps, Object.assign({}, base));
  const off = await A.run(sales, subject, comps, Object.assign({}, base, { glaNoAdjustSf: null }));
  const line = (res, id, key) => { const ci = res.comps.findIndex(c => c.mls_id === id); return res.grid.find(L => L.comp === ci && L.key === key); };
  const isModel = s => /^(SUPPORTED|DIRECTIONAL|UNSTABLE|DIRECTION NOT RESOLVED)/.test(s);

  ok(on.version === '2.5.3', 'engine version', on.version);
  ok(on.gridRules.on === true && on.gridRules.glaNoAdjustSf === 100 && on.gridRules.bedroomGlaRule === true, 'grid rules on by default', JSON.stringify(on.gridRules));
  ok(off.gridRules.on === false, 'grid rules off with glaNoAdjustSf null', JSON.stringify(off.gridRules));
  ok(on.notes.some(t => /^Grid rules: a GLA difference of 100 sf or less gets no GLA adjustment\./.test(t)), 'grid rules run note');
  ok(!off.notes.some(t => /^Grid rules/.test(t)), 'no grid rules note when off');
  ok(on.localVal === undefined && !('glaBand' in A.DEFAULTS), 'GLA local validation removed');

  Object.keys(EXPECT).forEach(id => {
    ['gla', 'beds_ag'].forEach((key, k) => {
      const want = EXPECT[id][k], L = line(on, id, key);
      if (!L) { fail(id, key, 'no line'); return; }
      if (want === 'adj') ok(isModel(L.status), id, key, 'should be priced by the model, got:', L.status);
      else if (want === 'same') ok(/^NO MODEL DIFFERENCE/.test(L.status) && L.adj === 0, id, key, 'should be no model difference, got:', L.status);
      else ok(L.status === want, id, key, '\n   want:', want, '\n    got:', L.status);
      if (/^NOT ADJUSTED/.test(L.status)) ok(!isFinite(L.adj) && !isFinite(L.hsLo) && !L.review, id, key, 'a NOT ADJUSTED line has no model amount, range or flag', L.adj, L.hsLo, L.review);
    });
  });
  // baths are never touched; nothing but GLA and bedrooms is ever NOT ADJUSTED
  on.grid.forEach(L => { if (/^NOT ADJUSTED/.test(L.status)) ok(L.key === 'gla' || L.key === 'beds_ag', 'NOT ADJUSTED on', L.key, L.status); });
  on.grid.filter(L => L.key === 'fb_ag' || L.key === 'hb_ag').forEach(L => ok(!/^NOT ADJUSTED/.test(L.status), 'bath line touched', L.key, L.status));
  ok(on.grid.filter(L => /^NOT ADJUSTED/.test(L.status)).length === 7, 'NOT ADJUSTED count', on.grid.filter(L => /^NOT ADJUSTED/.test(L.status)).length);
  ok(!off.grid.some(L => /^NOT ADJUSTED/.test(L.status)), 'rules off: no NOT ADJUSTED line');
  // the rules never change the model: every other line is identical with the rules off
  ok(on.model.k === off.model.k && on.model.rsq === off.model.rsq && on.model.cvrsq === off.model.cvrsq, 'model changed by the rules');
  on.grid.forEach(L => {
    const M = off.grid.find(x => x.comp === L.comp && x.key === L.key);
    if (/^NOT ADJUSTED/.test(L.status)) { ok(isFinite(M.adj), 'rules off: the line gets its model amount back', L.key, M.status); return; }
    const same = (a, b) => (!isFinite(a) && !isFinite(b)) || Math.abs(a - b) < 1e-9;
    ok(same(L.adj, M.adj) && same(L.hsLo, M.hsLo) && same(L.hsHi, M.hsHi) && L.status === M.status && (L.review || '') === (M.review || ''), 'line changed by the rules', L.comp, L.key, L.adj, M.adj, L.status, M.status);
  });
  console.log(bad ? bad + ' FAILED of ' + checked + ' checks' : 'grid rules: all ' + checked + ' checks pass');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
