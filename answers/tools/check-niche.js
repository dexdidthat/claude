// Checks every answer on the Niche lists against Wikipedia, with the same rules as the live check
// (niche-check.js), and gives each a fresh view count (the last 60 days):
//  - an answer whose page is clearly something else ("Donald Trump" under reality shows, "Willy Wonka &
//    the Chocolate Factory" under cereals) is taken off;
//  - an answer listed under the wrong page ("Death Note" counted with a little side page's views) gets
//    the views of the right one, found by trying the usual title endings ("Monster (manga)");
//  - answers that can't be found at all keep their old count.
// Wikipedia limits how fast you can ask, so requests are spaced out and cached: it can be stopped and
// run again, and it picks up where it left off.
//
//   node tools/check-niche.js <cache folder> [prompt ids…]      checks, and writes tools/niche-report.json
//   node tools/check-niche.js <cache folder> --write <views.tsv>  rewrites niche-prompts.js from the report
// views.tsv: a month of English Wikipedia page views, one "Title<TAB>views" line per page, boiled down from
// Wikimedia's free pageview_complete download (see README). The API only gives views for a few pages per
// request, so the download is far quicker.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const C = require('../niche-check');
const ROOT = path.join(__dirname, '..');
const CACHE = process.argv[2] || path.join(__dirname, '.niche-check-cache');
const REPORT = path.join(__dirname, 'niche-report.json');
const UA = 'AnswersPartyGame/1.0 (https://github.com/dexdidthat/claude)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(CACHE, { recursive: true });

let last = 0;
async function get(url) {
  const file = path.join(CACHE, crypto.createHash('sha1').update(url).digest('hex') + '.json');
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  for (let k = 0; k < 60; k++) {
    const wait = last + 1200 - Date.now();
    if (wait > 0) await sleep(wait);
    last = Date.now();
    const text = await new Promise(res => execFile('curl', ['-sS', '--compressed', '-m', '60', '-A', UA, url], { maxBuffer: 64 << 20 }, (e, o) => res(e ? '' : o)));
    if (text.startsWith('{')) {
      const json = JSON.parse(text);
      if (!json.error) { fs.writeFileSync(file, text); return json; }
    }
    await sleep(Math.min(30000, 2000 + 1500 * k)); // "too many requests": back off
  }
  throw new Error('Wikipedia kept saying it was busy');
}

// Look up many titles, 50 to a request; returns title asked → page (or null)
async function lookup(titles) {
  const out = new Map();
  for (let i = 0; i < titles.length; i += 50) {
    const part = titles.slice(i, i + 50);
    const { resolve } = C.readPages(await get(C.pagesQuery(part, false, false)));
    for (const t of part) out.set(t, resolve(t));
    process.stderr.write('.');
  }
  return out;
}

async function checkPrompt(p) {
  const labels = p.answers;
  // 1. Each answer as its own title
  const first = await lookup(labels);
  const res = {};
  const retry = [];
  for (const [i, l] of labels.entries()) {
    const page = first.get(l);
    if (page && C.fits(p.id, page)) res[l] = { keep: true, title: page.title };
    else retry.push(l);
  }
  // 2. The ones that didn't fit: with the usual title endings ("Monster (manga)", "Oasis (band)")
  const tails = (C.RULES[p.id].tail || []).map(t => ` (${t})`);
  const second = tails.length ? await lookup(retry.flatMap(l => tails.map(t => l + t))) : new Map();
  for (const l of retry) {
    const hits = tails.map(t => second.get(l + t)).filter(pg => pg && C.fits(p.id, pg));
    const page = first.get(l);
    if (hits.length) res[l] = { keep: true, title: hits[0].title };
    // A real page that's clearly something else: off the list. Not found at all: keep it, with its old count.
    else if (page && !page.missing && (page.description || page.disambiguation)) res[l] = { keep: false, title: page.title, why: page.disambiguation ? 'disambiguation' : page.description };
    else res[l] = { keep: true, title: null, unchecked: true };
  }
  return res;
}

(async () => {
  const PROMPTS = require(path.join(ROOT, 'niche-prompts.js'));
  const report = fs.existsSync(REPORT) ? JSON.parse(fs.readFileSync(REPORT, 'utf8')) : {};
  if (process.argv[3] === '--write') {
    const VIEWS = new Map();
    for (const line of fs.readFileSync(process.argv[4], 'utf8').split('\n')) { const tab = line.indexOf('\t'); if (tab > 0) VIEWS.set(line.slice(0, tab), Number(line.slice(tab + 1))); }
    const viewsOf = (r, old) => r.title ? VIEWS.get(r.title.replace(/ /g, '_')) || 0 : old;
    const out = PROMPTS.map(p => {
      const r = report[p.id];
      if (!r) return p;
      // Several list entries can turn out to be one page ("Hunter × Hunter" and "Hunter x Hunter"): keep one
      const seen = new Set();
      const kept = p.answers.map((a, i) => ({ a, r: r[a] ? { ...r[a], views: viewsOf(r[a], p.views[i]) } : { keep: true, views: p.views[i] } }))
        .filter(x => x.r.keep && !(x.r.title && seen.has(x.r.title)) && (x.r.title ? seen.add(x.r.title) : true))
        .sort((x, y) => y.r.views - x.r.views);
      const answers = kept.map(x => x.a), set = new Set(answers);
      const aliases = Object.fromEntries(Object.entries(p.aliases || {}).filter(([, a]) => set.has(a)));
      return { id: p.id, text: p.text, answers, views: kept.map(x => x.r.views), aliases };
    });
    const head = fs.readFileSync(path.join(ROOT, 'niche-prompts.js'), 'utf8').split('\n').filter(l => l.startsWith('//')).join('\n');
    fs.writeFileSync(path.join(ROOT, 'niche-prompts.js'), head + '\n// Checked by tools/check-niche.js on ' + new Date().toISOString().slice(0, 10) + ': every answer\'s page fits its question (niche-check.js); views are the last 60 days.\nmodule.exports = [\n' + out.map(p => '  ' + JSON.stringify(p)).join(',\n') + '\n];\n');
    for (const p of out) console.log(p.id.padEnd(12), PROMPTS.find(x => x.id === p.id).answers.length, '→', p.answers.length);
    return;
  }
  const only = process.argv.slice(3);
  for (const p of PROMPTS) {
    if (only.length && !only.includes(p.id)) continue;
    if (!C.RULES[p.id]) { console.log(p.id, 'has no rule'); continue; }
    process.stderr.write(`${p.id} (${p.answers.length}) `);
    report[p.id] = await checkPrompt(p);
    fs.writeFileSync(REPORT, JSON.stringify(report));
    const vals = Object.values(report[p.id]);
    console.log(`\n${p.id}: ${vals.filter(v => v.keep && !v.unchecked).length} fit, ${vals.filter(v => !v.keep).length} off, ${vals.filter(v => v.unchecked).length} not found`);
  }
})().catch(e => { console.error(e); process.exit(1); });
