// Builds niche-prompts.js from tools/niche-sources.js using Wikipedia.
//  1. Collect every answer: the pages in each category (and its sub-categories) or the entries of a list page.
//  2. Look up how many people read each page over the last 60 days.
//  3. Save the answers from most read to least read. The game turns that into how niche an answer is.
// Wikipedia limits how fast you can ask, so requests are spaced out, retried, and cached on disk:
// a second run only fetches what's missing.
//
//   NODE_USE_ENV_PROXY=1 node tools/build-niche.js <cache folder> <views file, or - to only collect lists> [prompt ids…]
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const SOURCES = require('./niche-sources');
const OUT = path.join(__dirname, '..', 'niche-prompts.js');
const CACHE = process.argv[2] || path.join(__dirname, '.niche-cache');
const VIEWS_FILE = process.argv[3] && process.argv[3] !== '-' ? process.argv[3] : null; // '-' = only collect the lists
const ONLY = process.argv.slice(4);
const UA = 'AnswersPartyGame/1.0 (offline list build; low volume)';
const MAX_ANSWERS = 2500;
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(CACHE, { recursive: true });

let last = 0;
async function api(params) {
  const qs = new URLSearchParams({ format: 'json', formatversion: '2', ...params }).toString();
  const file = path.join(CACHE, crypto.createHash('sha1').update(qs).digest('hex') + '.json');
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  for (let attempt = 1; attempt <= 25; attempt++) {
    const wait = last + 1500 - Date.now();
    if (wait > 0) await sleep(wait);
    last = Date.now();
    let text = '';
    try {
      // curl gets through Wikipedia's shared rate limit far more often than Node's fetch does here
      text = await new Promise(resolve => execFile('curl', ['-sS', '--compressed', '-m', '60', '-A', UA, 'https://en.wikipedia.org/w/api.php?' + qs], { maxBuffer: 64 << 20 }, (err, out) => resolve(err ? '' : out)));
      if (text.startsWith('{')) {
        const json = JSON.parse(text);
        if (!json.error) { fs.writeFileSync(file, text); return json; }
        if (json.error.code !== 'ratelimited' && json.error.code !== 'maxlag') throw new Error(json.error.info);
      }
    } catch (e) { if (!/JSON/.test(e.message)) throw e; }
    // The limit is shared with other users of the same network, so it comes and goes: retry soon
    await sleep(Math.min(20000, 1500 * attempt));
  }
  throw new Error('Wikipedia kept saying it was busy');
}

async function catTitles(cat, depth, skip, seen = new Set()) {
  if (seen.has(cat)) return [];
  seen.add(cat);
  const out = [];
  let cont = {};
  do {
    const j = await api({ action: 'query', list: 'categorymembers', cmtitle: 'Category:' + cat, cmtype: 'page|subcat', cmnamespace: '0|14', cmlimit: '500', ...cont });
    for (const m of j.query.categorymembers) {
      if (m.ns === 0) { if (!skip || !skip.test(m.title)) out.push(m.title); }
      else if (depth > 0) {
        const sub = m.title.slice(9);
        if (skip && skip.test(sub)) continue;
        out.push(...await catTitles(sub, depth - 1, skip, seen));
      }
    }
    cont = j.continue ? { cmcontinue: j.continue.cmcontinue } : null;
  } while (cont);
  return out;
}

// A list page: the first link in each table row or bullet
async function listTitles(page) {
  const j = await api({ action: 'parse', page, prop: 'wikitext' });
  const text = j.parse.wikitext;
  const out = [];
  const firstLink = chunk => {
    // [[Link]] or {{sortname|First|Last|optional link}}, whichever comes first
    for (const m of chunk.matchAll(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]|\{\{[Ss]ortname\|([^|}]+)\|([^|}]+)(?:\|([^|}]*))?[^}]*\}\}/g)) {
      const t = (m[1] || (m[4] && m[4].trim() && !/nolink/i.test(m[4]) ? m[4] : m[2] + ' ' + m[3])).trim();
      if (/^(File|Image|Category|wikt|Wiktionary):/i.test(t)) continue;
      return t.charAt(0).toUpperCase() + t.slice(1);
    }
    return null;
  };
  for (const row of text.split(/\n\|-[^\n]*/).slice(1)) { const t = firstLink(row.split('\n').filter(l => /^[|!]/.test(l)).slice(0, 2).join('\n')); if (t) out.push(t); }
  for (const line of text.split('\n')) if (/^\*+\s*(?:'{2,3})?(?:\[\[|\{\{[Ss]ortname)/.test(line)) { const t = firstLink(line); if (t) out.push(t); }
  return out;
}

// Monthly page views come from Wikimedia's free monthly download (pageview_complete, "user" file),
// boiled down to one "Title<TAB>views" line per English Wikipedia page (see README). Looking up tens of
// thousands of pages one by one through the API would take hours. Titles from list pages may be
// redirects, so those get resolved through the API first. Returns title asked → { title, perDay }.
let VIEWS = null;
function loadViews(file) {
  VIEWS = new Map();
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const tab = line.indexOf('\t');
    if (tab > 0) VIEWS.set(line.slice(0, tab), Number(line.slice(tab + 1)));
  }
}
async function views(titles, resolve) {
  const canon = new Map(titles.map(t => [t, t]));
  if (resolve) {
    for (let i = 0; i < titles.length; i += 50) {
      const j = await api({ action: 'query', redirects: '1', titles: titles.slice(i, i + 50).join('|') });
      const step = new Map([...(j.query.normalized || []), ...(j.query.redirects || [])].map(n => [n.from, n.to]));
      const missing = new Set((j.query.pages || []).filter(p => p.missing).map(p => p.title));
      for (const t of titles.slice(i, i + 50)) { let c = t; for (let k = 0; k < 3 && step.has(c); k++) c = step.get(c); canon.set(t, missing.has(c) ? null : c); }
    }
  }
  const out = new Map();
  if (!VIEWS) return out;
  for (const [t, c] of canon) if (c) out.set(t, { title: c, perDay: (VIEWS.get(c.replace(/ /g, '_')) || 0) / 30 });
  return out;
}

const label = t => (/^Monsters, Inc\.$/.test(t) ? t : t.replace(/\s*\([^)]*\)$/, '').replace(/,? (Inc\.|Ltd\.|LLC|Corporation|Corp\.)$/, '').trim()); // a movie, not a company
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/['\u2019]/g, '')
  .replace(/&/g, ' and ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^the /, '');

(async () => {
  if (VIEWS_FILE) loadViews(VIEWS_FILE);
  const old = fs.existsSync(OUT) ? require(OUT) : [];
  const result = [];
  for (const src of SOURCES) {
    if (ONLY.length && !ONLY.includes(src.id)) { const o = old.find(p => p.id === src.id); if (o) result.push(o); continue; }
    process.stderr.write(`${src.id}: collecting… `);
    let titles = src.titles ? src.titles.slice() : [];
    for (const s of src.sources || []) {
      try { titles.push(...(s.cat ? await catTitles(s.cat, s.depth || 0, src.skip) : await listTitles(s.list))); }
      catch (e) { process.stderr.write(`[${s.cat || s.list}: ${e.message}] `); }
    }
    titles = [...new Set(titles)].filter(t => !/^List of|^Lists of|\(disambiguation\)$|^Index of/.test(t) && !(src.skip && src.skip.test(t)));
    process.stderr.write(`${titles.length} pages; views… `);
    const v = await views(titles, !!(src.titles || (src.sources || []).some(x => x.list)));
    if (!VIEWS_FILE) { process.stderr.write('collected\n'); continue; }
    // One entry per article (redirects collapse), then one per label (keep the most read)
    const byTitle = new Map();
    for (const t of titles) { const f = v.get(t); if (f && !byTitle.has(f.title)) byTitle.set(f.title, f.perDay); }
    const entries = [...byTitle].map(([title, perDay]) => ({ title, label: label(title), perDay }))
      .filter(e => !(src.skip && (src.skip.test(e.title) || src.skip.test(e.label)))) // redirects can land on a skipped page
      .sort((a, b) => b.perDay - a.perDay);
    const seenLabel = new Set(), list = [];
    for (const e of entries) { const k = norm(e.label); if (!k || seenLabel.has(k)) continue; seenLabel.add(k); list.push(e); }
    const kept = list.slice(0, MAX_ANSWERS);
    // Other ways to type an answer. An alias that fits several answers goes to the most read one only if it's far ahead.
    const exact = new Set(kept.map(e => norm(e.label)));
    const cands = new Map();
    const add = (key, e) => { key = norm(key); if (key.length < 3 || exact.has(key)) return; if (!cands.has(key)) cands.set(key, []); if (!cands.get(key).includes(e)) cands.get(key).push(e); };
    for (const e of kept) {
      const l = e.label;
      if (l.includes(': ')) { add(l.split(': ').slice(1).join(': '), e); add(l.split(': ')[0], e); }
      if (/^(Marvel's|Tom Clancy's|Sid Meier's|Disney's|Disney) /.test(l)) add(l.replace(/^\S+'s |^Disney /, ''), e);
      if (src.people || src.dropFirst) { const w = l.split(' '); if (w.length > 1) { add(w.slice(1).join(' '), e); if (src.people) add(w[w.length - 1], e); } }
      if (src.people) { const w = l.split(' '); if (w.length > 1) add(w[0], e); }
      // Brands and titles: the start of the name also counts ("Sonic" for Sonic Drive-In, "Cyberpunk" for Cyberpunk 2077)
      if (!src.people) { const w = l.replace(/: .*/, '').split(' '); for (let k = 1; k < w.length; k++) { if (w.slice(0, k).join(' ').length >= 4) add(w.slice(0, k).join(' '), e); if (w.slice(k).join(' ').length >= 6) add(w.slice(k).join(' '), e); } }
    }
    const aliases = {};
    for (const [key, list2] of cands) {
      const s = list2.slice().sort((a, b) => b.perDay - a.perDay);
      if (s.length === 1 || s[0].perDay >= 4 * s[1].perDay) aliases[key] = s[0].label;
    }
    const byAny = new Map(kept.flatMap(e => [[e.title, e.label], [e.label, e.label]]));
    for (const [k, target] of Object.entries(src.aliases || {})) { const l = byAny.get(target); if (l) aliases[norm(k)] = l; }
    result.push({ id: src.id, text: src.text, answers: kept.map(e => e.label), views: kept.map(e => Math.round(e.perDay * 30)), aliases });
    process.stderr.write(`${kept.length} answers, ${Object.keys(aliases).length} aliases\n`);
  }
  if (!VIEWS_FILE) return;
  const today = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(OUT, `// Generated by tools/build-niche.js on ${today} from tools/niche-sources.js. Don't edit by hand.\n` +
    `// answers: from Wikipedia categories and lists, most read first. views: English Wikipedia page views in one month (Wikimedia's pageview_complete download).\n` +
    `// aliases: other ways people type an answer.\nmodule.exports = [\n` + result.map(p => '  ' + JSON.stringify(p)).join(',\n') + '\n];\n');
  console.log(`${result.length} prompts written to niche-prompts.js`);
})().catch(e => { console.error(e); process.exit(1); });
