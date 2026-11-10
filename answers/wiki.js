// Fetches famous people's freely licensed Wikipedia photos (and their credit lines) for Face Mash.
// Lookups are batched (50 people per request) and remembered on disk; photos stay in memory.
const fs = require('fs');
const path = require('path');

const UA = 'AnswersPartyGame/1.0 (https://github.com/dexdidthat/claude)';
const CACHE_FILE = path.join(__dirname, '.face-cache.json');
const WIDTH = 500; // Wikimedia only serves certain thumbnail widths; 500 is one of them
const WEEK = 7 * 86400000;

let saved = {};
try { saved = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')); } catch {}
const photos = new Map();
let saveTimer = null;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => fs.writeFile(CACHE_FILE, JSON.stringify(saved), () => {}), 500);
}

// Wikimedia asks for gentle traffic: one request at a time, a pause between them,
// and backing off when it says "too many requests".
let queue = Promise.resolve();
const sleep = ms => new Promise(r => setTimeout(r, ms));
function get(url, as = 'json') {
  const run = async () => {
    for (let attempt = 0; ; attempt++) {
      const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000) });
      if (r.ok) { const out = await r[as](); await sleep(250); return out; }
      if ((r.status === 429 || r.status >= 500) && attempt < 5) {
        const wait = Number(r.headers.get('retry-after')) * 1000 || 2000 * 2 ** attempt;
        await sleep(Math.min(wait, 30000));
        continue;
      }
      throw new Error(r.status + ' ' + url);
    }
  };
  const p = queue.then(run, run);
  queue = p.catch(() => {});
  return p;
}
const stripHtml = s => String(s || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
const api = (host, params) => get(`https://${host}/w/api.php?` + new URLSearchParams({ format: 'json', formatversion: '2', ...params }));

// Look up a batch of people (≤ 50) in two requests: their lead photos, then the photos' credits.
async function lookupBatch(people) {
  const titles = people.map(p => p.wiki.replace(/_/g, ' '));
  const res = await api('en.wikipedia.org', { action: 'query', prop: 'pageimages', piprop: 'original', redirects: '1', titles: titles.join('|') });
  // Follow normalisation and redirects back to the title we asked for
  const back = new Map(titles.map(t => [t, t]));
  for (const n of res.query.normalized || []) back.set(n.to, back.get(n.from) || n.from);
  for (const n of res.query.redirects || []) back.set(n.to, back.get(n.from) || n.from);
  const found = new Map(); // asked title → { file, url }
  for (const page of res.query.pages || []) {
    const src = page.original && page.original.source;
    const m = src && /upload\.wikimedia\.org\/wikipedia\/commons\/(\w)\/(\w\w)\/([^?]+)/.exec(src);
    if (!m) continue; // no photo, or not a free Commons photo
    const [, a, ab, file] = m;
    const url = page.original.width > WIDTH
      ? `https://upload.wikimedia.org/wikipedia/commons/thumb/${a}/${ab}/${file}/${WIDTH}px-${file}${/\.(svg|tiff?)$/i.test(file) ? '.png' : ''}`
      : src.split('?')[0];
    found.set(back.get(page.title) || page.title, { file: decodeURIComponent(file).replace(/_/g, ' '), url });
  }
  const credits = new Map();
  if (found.size) {
    const info = await api('commons.wikimedia.org', { action: 'query', prop: 'imageinfo', iiprop: 'extmetadata', titles: [...found.values()].map(f => 'File:' + f.file).join('|') });
    const back2 = new Map();
    for (const n of info.query.normalized || []) back2.set(n.to, n.from);
    for (const page of info.query.pages || []) {
      const meta = page.imageinfo && page.imageinfo[0] && page.imageinfo[0].extmetadata;
      if (!meta) continue;
      const artist = stripHtml(meta.Artist && meta.Artist.value).slice(0, 80);
      const lic = stripHtml(meta.LicenseShortName && meta.LicenseShortName.value);
      credits.set(back2.get(page.title) || page.title, [artist, lic].filter(Boolean).join(', '));
    }
  }
  const now = Date.now();
  people.forEach((p, i) => {
    const f = found.get(titles[i]);
    const credit = f && credits.get('File:' + f.file);
    saved[p.wiki] = f ? { url: f.url, credit: (credit ? credit + ' · ' : '') + 'Wikimedia Commons', at: now } : { none: true, at: now };
  });
  persist();
}

// Make sure everyone in the list has a (fresh) lookup. Lookups are redone weekly in case photos change.
let loading = null;
function lookupAll(people) {
  const stale = people.filter(p => !saved[p.wiki] || Date.now() - saved[p.wiki].at > WEEK);
  if (!stale.length) return Promise.resolve();
  const run = async () => {
    for (let i = 0; i < stale.length; i += 50) await lookupBatch(stale.slice(i, i + 50));
  };
  loading = (loading || Promise.resolve()).then(run, run).catch(err => console.warn('Face lookups failed:', err.message));
  return loading;
}

// { url, credit } for a person, or null if they have no free photo.
async function find(person) {
  if (!saved[person.wiki]) await lookupAll([person]);
  const s = saved[person.wiki];
  return s && !s.none ? { url: s.url, credit: s.credit } : null;
}
const ready = person => !!(saved[person.wiki] && !saved[person.wiki].none && photos.has(saved[person.wiki].url));

function photo(url) {
  if (!photos.has(url)) {
    const p = get(url, 'arrayBuffer')
      .then(b => ({ buf: Buffer.from(b), type: /\.png$/i.test(url) ? 'image/png' : /\.webp$/i.test(url) ? 'image/webp' : 'image/jpeg' }))
      .catch(err => { photos.delete(url); throw err; });
    photos.set(url, p);
    if (photos.size > 120) photos.delete(photos.keys().next().value);
  }
  return photos.get(url);
}

module.exports = { find, photo, lookupAll, ready };
