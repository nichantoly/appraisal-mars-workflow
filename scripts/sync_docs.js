#!/usr/bin/env node
// Sync web/mars_engine.js and web/mars_analysis.js into docs/index.html.
//   node scripts/sync_docs.js          -> updates docs/index.html in place
//   node scripts/sync_docs.js --check  -> exits 1 if docs/index.html is out of sync
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const htmlPath = path.join(root, 'docs', 'index.html');
const engPath = path.join(root, 'web', 'mars_engine.js');
const anaPath = path.join(root, 'web', 'mars_analysis.js');

const checkOnly = process.argv.includes('--check');
const eol = (s) => (s.includes('\r\n') ? '\r\n' : '\n');
const norm = (s) => s.replace(/\r\n/g, '\n').trim();

const html = fs.readFileSync(htmlPath, 'utf8');
const lineSep = eol(html);
const eng = norm(fs.readFileSync(engPath, 'utf8'));
const ana = norm(fs.readFileSync(anaPath, 'utf8'));

function replaceBlock(src, id, body) {
  const re = new RegExp(`(<script id="${id}">)([\\s\\S]*?)(<\\/script>)`);
  const m = src.match(re);
  if (!m) throw new Error(`Missing <script id="${id}"> block in docs/index.html`);
  const current = norm(m[2]);
  const updated = src.replace(re, () => `${m[1]}${lineSep}${body.replace(/\n/g, lineSep)}${lineSep}${lineSep}${m[3]}`);
  return { same: current === body, html: updated };
}

const r1 = replaceBlock(html, 'mars-engine', eng);
const r2 = replaceBlock(r1.html, 'mars-analysis', ana);

if (checkOnly) {
  if (r1.same && r2.same) {
    console.log('OK: docs/index.html inline scripts match web/mars_engine.js and web/mars_analysis.js');
    process.exit(0);
  }
  console.error(`OUT OF SYNC: mars-engine=${r1.same ? 'ok' : 'DIFF'}, mars-analysis=${r2.same ? 'ok' : 'DIFF'}`);
  console.error('Run: node scripts/sync_docs.js');
  process.exit(1);
}

fs.writeFileSync(htmlPath, r2.html, 'utf8');
console.log('Synced web/mars_engine.js and web/mars_analysis.js into docs/index.html');
