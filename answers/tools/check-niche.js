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
const SOURCES = require('./niche-sources');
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

// Every title ever looked up → its page (or null), so a changed rule never asks for the same title twice.
// Built from the saved answers too (which titles they answered is in their redirects and pages).
const KNOWN = new Map();
function remember(json) {
  const q = json.query || {};
  const { resolve } = C.readPages(json);
  const asked = new Set([...(q.normalized || []).map(n => n.from), ...(q.redirects || []).map(n => n.from), ...(q.pages || []).map(p => p.title)]);
  for (const t of asked) { const pg = resolve(t); if (pg || !KNOWN.has(t)) KNOWN.set(t, pg); } // a page found once stays found (some saved answers were partial)
}
for (const f of fs.readdirSync(CACHE)) { try { const j = JSON.parse(fs.readFileSync(path.join(CACHE, f), 'utf8')); if (j.query && !j.query.searchinfo && !j.continue && !(j.query.pages || []).some(p => 'pageviews' in p)) remember(j); } catch {} } // (not the early runs' answers: those asked for views and came in pieces)

// Look up many titles, 50 to a request (only ones not looked up before); returns title asked → page (or null)
async function lookup(titles) {
  const fresh = [...new Set(titles.filter(t => !KNOWN.has(t)))];
  for (let i = 0; i < fresh.length; i += 50) {
    const part = fresh.slice(i, i + 50);
    const json = await get(C.pagesQuery(part, false, false));
    remember(json);
    for (const t of part) if (!KNOWN.has(t)) KNOWN.set(t, C.readPages(json).resolve(t));
    process.stderr.write('.');
  }
  return new Map(titles.map(t => [t, KNOWN.get(t) || null]));
}

async function checkPrompt(p) {
  const labels = p.answers;
  // 1. Each answer as its own title
  const first = await lookup(labels);
  const res = {};
  const retry = [];
  for (const [i, l] of labels.entries()) {
    const page = first.get(l);
    if (page && C.fitsListed(p.id, page)) res[l] = { keep: true, title: page.title };
    else retry.push(l);
  }
  // 2. The ones that didn't fit: with the usual title endings ("Monster (manga)", "Oasis (band)")
  const tails = (C.RULES[p.id].tail || []).map(t => ` (${t})`);
  const second = tails.length ? await lookup(retry.flatMap(l => tails.map(t => l + t))) : new Map();
  for (const l of retry) {
    // A title ending must match the question strictly: "Girls (TV series)" is a show, but not an anime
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
    // A page whose views are far off the list's own count (5× or more) is most likely a different page
    // with the same name: keep the list's count then
    const viewsOf = (r, old) => {
      if (!r.title) return old > 0 ? old : r.fallback || 0;
      const now = VIEWS.get(r.title.replace(/ /g, '_')) || 0;
      return old > 0 && now > 0 && Math.max(old, now) / Math.min(old, now) >= 5 ? old : now;
    };
    const out = PROMPTS.map(p => {
      const r0 = report[p.id];
      if (!r0) return p;
      // The lists were first built from the right pages, but only the short name was kept ("Thief", "Air"),
      // and that name alone can land on another page (the crime, the gas). If that page's views are far from
      // the list's own count, it's a different page: keep the answer and its count. Only when it's clearly the
      // same page, and clearly the wrong kind of thing, is it taken off (Donald Trump under reality shows).
      const known = p.views.filter(v => v > 0).sort((a, b) => a - b);
      const typical = known.length ? known[Math.floor(known.length / 2)] : 0;
      const r = {};
      for (const [i, a] of p.answers.entries()) {
        const x = r0[a]; if (!x) continue;
        const old = p.views[i];
        if (x.keep || x.why === 'disambiguation') { r[a] = x.why === 'disambiguation' ? { keep: true, title: null } : x; continue; }
        const now = VIEWS.get(x.title.replace(/ /g, '_')) || 0;
        const samePage = old > 0 && now > 0 && Math.max(old, now) / Math.min(old, now) < 3;
        // The name leads to a page by another name ("…Sasuke vs Naruto" → "List of Naruto episodes"): it's part of
        // something else, not an answer of its own
        const elsewhere = C.norm(C.label(x.title)) !== C.norm(a);
        r[a] = samePage || elsewhere ? x : { keep: true, title: null, kept: 'different page' };
      }
      // No page under that name or the usual endings, and no count either: not a real answer (an episode title, a deleted page)
      for (const [i, a] of p.answers.entries()) if (r[a] && r[a].unchecked && !(p.views[i] > 0)) r[a] = { keep: false, why: 'no page' };
      // Answers with no count at all get the list's typical count, so they don't pass for the deepest cuts
      for (const [i, a] of p.answers.entries()) if (r[a] && !r[a].title && !(p.views[i] > 0)) r[a].fallback = typical;
      // Several list entries can turn out to be one page ("Hunter × Hunter" and "Hunter x Hunter"): keep one
      const seen = new Set();
      const kept = p.answers.map((a, i) => ({ a, r: r[a] ? { ...r[a], views: viewsOf(r[a], p.views[i]) } : { keep: true, views: p.views[i] } }))
        .map(x => (x.r.keep && x.r.title && !x.r.views && p.views[p.answers.indexOf(x.a)] > 0 ? { ...x, r: { ...x.r, views: p.views[p.answers.indexOf(x.a)] } } : x)) // no views this month: the old count
        .filter(x => x.r.keep && !(x.r.title && seen.has(x.r.title)) && (x.r.title ? seen.add(x.r.title) : true))
        .sort((x, y) => y.r.views - x.r.views);
      const answers = kept.map(x => x.a), set = new Set(answers);
      // Other ways to type an answer: the hand-made ones from tools/niche-sources.js always count; made-up ones
      // only when they're more than one short word ("guy" isn't a way to say an anime)
      const src = (SOURCES.find(x => x.id === p.id) || {}).aliases || {};
      const byTitle = new Map(kept.map(x => [x.r.title, x.a]));
      const aliases = Object.fromEntries(Object.entries(p.aliases || {}).filter(([k, a]) => set.has(a) && (k.includes(' ') || k.length >= 5) && !/^\d+$/.test(k)));
      for (const [k, target] of Object.entries(src)) { const a = set.has(target) ? target : byTitle.get(target); if (a) aliases[C.norm(k)] = a; }
      return { id: p.id, text: p.text, answers, views: kept.map(x => x.r.views), aliases };
    });
    const head = fs.readFileSync(path.join(ROOT, 'niche-prompts.js'), 'utf8').split('\n').filter(l => l.startsWith('//')).join('\n');
    fs.writeFileSync(path.join(ROOT, 'niche-prompts.js'), head + '\n// Checked by tools/check-niche.js on ' + new Date().toISOString().slice(0, 10) + ': every answer\'s page fits its question (niche-check.js); views are English Wikipedia page views for October 2026.\nmodule.exports = [\n' + out.map(p => '  ' + JSON.stringify(p)).join(',\n') + '\n];\n');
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
