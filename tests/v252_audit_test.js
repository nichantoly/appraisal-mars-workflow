// Regression tests for v2.5.2 audit fixes and townhouse end-unit detection.
//   node tests/v252_audit_test.js
const fs = require('fs');
const path = require('path');
const A = require(path.join(__dirname, '..', 'web', 'mars_analysis.js'));

const root = path.join(__dirname, '..');
const ex = f => fs.readFileSync(path.join(root, 'examples', f), 'utf8');
let bad = 0, checked = 0;
const ok = (cond, ...m) => { checked++; if (!cond) { bad++; console.log('FAIL', ...m); } };

(async () => {
  const ts = A.parseCSV(ex('sales.csv'));
  const sales = A.mapRows(ts, A.autoMap(ts.header));
  const tj = A.parseCSV(ex('subject.csv'));
  const raw = {}; tj.header.forEach((h, i) => { raw[h] = tj.rows[0][i]; });
  const subject = Object.assign(A.mapRows(tj, A.autoMap(tj.header))[0], raw);
  const comps = ['DEMO200008'].map(id => sales.find(r => r.mls_id === id));

  // 1. Disabling listing weights (countWeightCut: 1e9, lumpedWeight: 1) disables ALL listing weights
  const rOff = await A.run(sales, subject, comps, {
    effectiveDate: raw.effective_date, halfSamples: 0,
    countWeightCut: 1e9, lumpedWeight: 1, clipForSelection: false
  });
  ok(rOff.weights.nListing === 0, 'listing weights fully off when lumpedWeight=1', rOff.weights.nListing);

  // 2. lot_sf <= 0 becomes NaN in mapRows (excluded on SFR, never crashes log1p)
  const badLotCsv = 'MLS Number,Lot Size SqFt,Lot Size Acres\nA,0,\nB,-50000,\nC,0,0.25\nD,12000,\n';
  const badLotRows = A.mapRows(A.parseCSV(badLotCsv), A.autoMap(A.parseCSV(badLotCsv).header));
  ok(isNaN(badLotRows[0].lot_sf), 'lot_sf=0 with blank acres -> NaN', badLotRows[0].lot_sf);
  ok(isNaN(badLotRows[1].lot_sf), 'negative lot_sf -> NaN', badLotRows[1].lot_sf);
  ok(badLotRows[2].lot_sf === 10890, 'lot_sf=0 falls back to lot_ac', badLotRows[2].lot_sf);
  ok(badLotRows[3].lot_sf === 12000, 'positive lot_sf kept', badLotRows[3].lot_sf);

  // Also test direct run() with pre-mapped lot_sf <= 0 (excluded cleanly, never throws)
  const salesNeg = sales.map((r, i) => i === 0 ? Object.assign({}, r, { lot_sf: -50000 }) : i === 1 ? Object.assign({}, r, { lot_sf: 0 }) : r);
  const rNeg = await A.run(salesNeg, subject, comps, { effectiveDate: raw.effective_date, halfSamples: 0 });
  ok(rNeg.data.exclusions.filter(e => e.reason === 'impossible site size').length === 2, 'impossible site size excluded', rNeg.data.exclusions.filter(e => e.reason === 'impossible site size').length);

  // 3. Basement Type broader finished regex
  const bCsv = 'MLS Number,Basement Type,Below Grade Finished SQFT\n1,Finished,\n2,Walkout - Finished,\n3,Fully Finished,\n4,Unfinished,\n5,Not Finished,\n6,Non-Finished,\n';
  const bRows = A.mapRows(A.parseCSV(bCsv), A.autoMap(A.parseCSV(bCsv).header));
  ok(bRows[0].fin_bsmt === 1, 'Finished -> 1');
  ok(bRows[1].fin_bsmt === 1, 'Walkout - Finished -> 1');
  ok(bRows[2].fin_bsmt === 1, 'Fully Finished -> 1');
  ok(bRows[3].fin_bsmt === 0, 'Unfinished -> 0');
  ok(bRows[4].fin_bsmt === 0, 'Not Finished -> 0');
  ok(bRows[5].fin_bsmt === 0, 'Non-Finished -> 0');

  // 4. Townhouse & Semi-Detached/Duplex End Unit detection (End/Corner/Twin/Semi-Detached/Duplex -> 1; Interior -> 0; Detached -> NaN)
  const thCsv = 'MLS Number,Structure Type\n1,End of Row/Townhouse\n2,Interior Row/Townhouse\n3,Detached\n4,Corner Townhouse\n5,Middle Unit\n6,\n7,Twin/Semi-Detached\n8,Semi-Detached\n9,Duplex\n10,Half Duplex\n';
  const thRows = A.mapRows(A.parseCSV(thCsv), A.autoMap(A.parseCSV(thCsv).header));
  ok(thRows[0].end_unit === 1, 'End of Row/Townhouse -> 1');
  ok(thRows[1].end_unit === 0, 'Interior Row/Townhouse -> 0');
  ok(isNaN(thRows[2].end_unit), 'Detached -> NaN');
  ok(thRows[3].end_unit === 1, 'Corner Townhouse -> 1');
  ok(thRows[4].end_unit === 0, 'Middle Unit -> 0');
  ok(isNaN(thRows[5].end_unit), 'Blank Structure Type -> NaN');
  ok(thRows[6].end_unit === 1, 'Twin/Semi-Detached -> 1');
  ok(thRows[7].end_unit === 1, 'Semi-Detached -> 1');
  ok(thRows[8].end_unit === 1, 'Duplex -> 1');
  ok(thRows[9].end_unit === 1, 'Half Duplex -> 1');

  // 5. End-to-end townhouse run: end_unit auto-added, priced, positive (~$18k true premium)
  const thSales = sales.map((r, i) => {
    const eu = i % 3 === 0 ? 1 : 0;
    return Object.assign({}, r, { end_unit: eu, sale_price: r.sale_price + eu * 18000 });
  });
  const thSubj = Object.assign({}, subject, { end_unit: 1 });
  const thComps = [thSales.find(r => r.end_unit === 0 && r.sale_price > 1000 && r.sale_date <= A.dayNum(raw.effective_date))];
  const rTh = await A.run(thSales, thSubj, thComps, { effectiveDate: raw.effective_date, halfSamples: 40 });
  ok(rTh.features.includes('end_unit'), 'townhouse run auto-includes end_unit', rTh.features);
  const euLine = rTh.grid.find(L => L.key === 'end_unit');
  ok(euLine && isFinite(euLine.adj) && euLine.adj > 8000 && euLine.adj < 30000, 'end_unit priced near true +$18k', euLine && euLine.adj);

  // 6. SFR run (no end_unit values) must NOT include end_unit or add a "Not in this file: End unit" note
  ok(!rOff.features.includes('end_unit'), 'SFR run excludes end_unit');
  ok(!rOff.notes.some(n => /End unit/i.test(n)), 'SFR run emits no End unit note');

  // 7. No status ever prints legacy "SUPPORTED, SIZE VARIABLE"
  const rFull = await A.run(sales, subject, comps, { effectiveDate: raw.effective_date, halfSamples: 40 });
  ok(!rFull.grid.some(L => /SUPPORTED, SIZE VARIABLE/.test(L.status)), 'no legacy SUPPORTED, SIZE VARIABLE status');

  // 8. Detached export with 3 stray mislabeled townhouse rows must NOT trigger end_unit or drop detached sales
  const straySales = sales.map((r, i) => i < 3 ? Object.assign({}, r, { end_unit: 1, structure_type: 'End of Row/Townhouse' }) : Object.assign({}, r, { structure_type: 'Detached' }));
  ok(A.detectPropertyType(straySales) === 'detached', 'stray townhouse rows in detached pull stay detached', A.detectPropertyType(straySales));
  const rStray = await A.run(straySales, subject, comps, { effectiveDate: raw.effective_date, halfSamples: 0 });
  ok(!rStray.features.includes('end_unit'), 'detached pull with stray townhouse rows omits end_unit');
  ok(rStray.data.nMarket === rOff.data.nMarket, 'zero detached sales dropped for unknown end_unit', rStray.data.nMarket, rOff.data.nMarket);

  // 9. Condo export: lot_sf=0, stray building lot_sf, stray end_unit, and fin_bsmt=1/ll_blank=1 are ALL omitted from cleaning, weights, and model
  const condoSales = sales.map((r, i) => Object.assign({}, r, {
    structure_type: i === 0 ? 'End of Row/Townhouse' : 'Unit/Flat/Apartment',
    end_unit: i === 0 ? 1 : NaN,
    lot_sf: i < 2 ? 45000 : 0,
    carport: NaN,
    pool: 0,
    levels: NaN,
    fin_bsmt: 1,
    ll_blank: 1
  }));
  ok(A.detectPropertyType(condoSales) === 'condo', 'condo pull auto-detected', A.detectPropertyType(condoSales));
  const condoSubj = { gla: 1500, beds_ag: 2, fb_ag: 2, hb_ag: 0, garage: 1, year_built: 2005 };
  const condoComps = [condoSales.find(r => r.sale_price > 1000 && r.sale_date <= A.dayNum(raw.effective_date))];
  const rCondo = await A.run(condoSales, condoSubj, condoComps, { effectiveDate: raw.effective_date, halfSamples: 0 });
  ok(rCondo.settings.propertyType === 'condo', 'condo propertyType recorded');
  ok(!rCondo.features.includes('lot_sf') && !rCondo.features.includes('end_unit') && !rCondo.features.includes('carport') && !rCondo.features.includes('pool'), 'condo omits lot_sf/end_unit/carport/pool', rCondo.features);
  ok(!rCondo.controls.includes('fin_bsmt') && !rCondo.controls.includes('levels'), 'condo omits fin_bsmt/levels controls', rCondo.controls);
  ok(rCondo.data.exclusions.filter(e => /site|end unit|basement|levels/i.test(e.reason)).length === 0, 'condo drops zero rows for site/end_unit/basement/levels');
  ok(!rCondo.weights.listing.some(w => /basement/i.test(w.reasons)), 'condo applies zero lumped-basement listing weights');

  // 10. Explicit propertyType: 'detached' override forces end_unit off even on townhouse data
  const rForceDet = await A.run(thSales, subject, comps, { effectiveDate: raw.effective_date, halfSamples: 0, propertyType: 'detached' });
  ok(!rForceDet.features.includes('end_unit'), 'explicit propertyType=detached omits end_unit');

  console.log(bad ? `${bad} FAILED of ${checked} checks` : `v2.5.2/v2.5.3 audit tests: all ${checked} checks pass`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
