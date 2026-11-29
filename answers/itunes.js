// Finds songs in Apple's iTunes catalog and fetches their 30-second previews.
// The server streams previews to players itself, so no title, link or video ever shows.
const fs = require('fs');
const path = require('path');
const CACHE_FILE = path.join(__dirname, '.song-cache.json');
const lookups = new Map(); // term → Promise<result | null>

// Remember lookups on disk: Apple only allows about 20 searches a minute.
let saved = {};
try { saved = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')); } catch {}
// song-index.json ships with the game: every song already looked up, so a fresh server (like a new Render
// deploy) never has to search Apple, which limits searches and often refuses cloud servers outright.
// Only the 30-second clips are downloaded at game time.
let shipped = {};
try { shipped = JSON.parse(fs.readFileSync(path.join(__dirname, 'song-index.json'), 'utf8')); } catch {}
for (const [k, v] of Object.entries({ ...shipped, ...saved })) if (v) lookups.set(k, Promise.resolve(v));
let saveTimer = null;
function remember(key, value) {
  saved[key] = value;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => fs.writeFile(CACHE_FILE, JSON.stringify(saved), () => {}), 1000);
}
const clips = new Map();   // previewUrl → Promise<Buffer>

function find(song) {
  const key = song.term + '|' + song.pick;
  if (!lookups.has(key)) {
    const url = 'https://itunes.apple.com/search?' + new URLSearchParams({ term: song.term, media: 'music', entity: 'song', limit: '15', country: 'US' });
    const p = fetch(url, { signal: AbortSignal.timeout(8000) })
      .then(r => (r.ok ? r.json() : Promise.reject(new Error('iTunes ' + r.status))))
      .then(d => {
        const pick = song.pick.toLowerCase().replace(/[’']/g, "'");
        const text = r => `${r.artistName} ${r.trackName}`.toLowerCase().replace(/[’']/g, "'");
        // Prefer the original recording over remixes, karaoke and tribute versions.
        const junk = r => /remix|karaoke|tribute|instrumental|cover|live|made famous|in the style|version|arr\.|quintet|orchestra|lullaby/i.test(`${r.artistName} ${r.trackName} ${r.collectionName}`) && !/remix|live/.test(pick) ? 1 : 0;
        const hit = (d.results || []).filter(r => r.previewUrl && text(r).includes(pick)).sort((x, y) => junk(x) - junk(y))[0];
        if (!hit) return null;
        return {
          previewUrl: hit.previewUrl,
          track: hit.trackName,
          artist: hit.artistName,
          album: hit.collectionName,
          artwork: (hit.artworkUrl100 || '').replace('100x100bb', '400x400bb'),
        };
      })
      .then(result => { if (result) remember(key, result); return result; })
      .catch(err => { lookups.delete(key); console.warn('Song lookup failed:', song.term, err.message); return null; });
    lookups.set(key, p);
  }
  return lookups.get(key);
}

function clip(previewUrl) {
  if (!clips.has(previewUrl)) {
    const get = () => fetch(previewUrl, { signal: AbortSignal.timeout(15000) }).then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('preview ' + r.status))));
    const p = get().catch(() => new Promise(r => setTimeout(r, 800)).then(get)) // one retry for a blip
      .then(b => Buffer.from(b))
      .catch(err => { clips.delete(previewUrl); throw err; });
    clips.set(previewUrl, p);
    // Keep memory in check: forget the oldest clips.
    if (clips.size > 60) clips.delete(clips.keys().next().value);
  }
  return clips.get(previewUrl);
}

module.exports = { find, clip };
