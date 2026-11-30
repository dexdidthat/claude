// Niche: is an answer really one? Every question has a rule that a Wikipedia page must pass: its short
// description (and, for a few questions, its categories) must say it's the right kind of thing.
// Used two ways:
//  - live, when a player types something that isn't on the question's list (server.js), so a right
//    answer is never turned away just because the list missed it;
//  - offline, to check every answer already on the lists and give it a fresh view count
//    (tools/check-niche.js).
// The same page views decide how niche an answer is, whether it came from the list or a live check.

const STATES = 'Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming|District of Columbia';

// desc: the page's short description must match (or one of its categories must match cat).
// need: categories it must have as well (checked live only: offline the lists already come from them).
// not: a description that rules it out even if desc matches. tail: title endings Wikipedia uses for it.
const SCREEN = /character|episode|season \d|actor|actress|voice actor|director|producer|soundtrack|album|\bsongs?\b|single by|novel by|book by/i;
const RULES = {
  games: { desc: /game|visual novel|interactive (movie|fiction|film)|simulator|expansion pack|downloadable content|franchise/i, need: /PlayStation 5 games|Xbox Series X and Series S games|Nintendo Switch (2 )?games/i, not: /character|console|company|developer|publisher|engine|film\b|novel by|tv series|television series/i, tail: ['video game'] },
  franchises: { desc: /game|franchise|metaseries/i, not: /character|company|developer|publisher|console|letter of|film\b(?!.*game)|board game|card game|tour\b/i, tail: ['franchise', 'video game series', 'series'] },
  rappers: { loose: /rapper|\brap\b|hip[- ]hop|musician|singer|record producer|\bdj\b|songwriter|entertainer|musical artist|recording artist/i, desc: /rapper|hip[- ]hop|\bmc\b|emcee|drill|trap (musician|artist)|grime/i, not: /album|\bsongs?\b|record label|film|group\b.*album/i, tail: ['rapper', 'musician'] },
  popsingers: { loose: /singer|musician|songwriter|entertainer|rapper|musical artist|recording artist/i, desc: /singer|vocalist|pop (star|musician|artist)|recording artist|songwriter|entertainer|musician/i, not: /album|\bsongs?\b|single by|band\b|tour\b/i, tail: ['singer', 'musician'] },
  wrestlers: { desc: /wrestl|luchador/i, not: /promotion|event|championship|title\b|pay-per-view|tag team match/i, tail: ['wrestler'] },
  fastfood: { desc: /restaurant|fast[- ]?food|food chain|\bchain\b|dining|franchise|coffee|pizz|burger|diner|steakhouse|bakery|bakeries|baked goods|caf[eé]|doughnut|donut|sandwich|chicken|taco|food (service|company)|eatery|convenience store|ice cream|frozen|yogurt|custard|dessert|smoothie|juice|bubble tea|\btea\b|pancake|waffle|bagel|pretzel|wings?\b|barbecue|bbq/i, not: /dish\b|recipe|businessman|businesswoman|businessperson|restaurateur|chef\b|founder|hotel|casino|resort|stadium|arena|airline|private equity|investment|episode|catchphrase|\bindex\b|shooting|massacre|film\b|actor|actress|surname|character|racing|rivalry|dinner theat|playhouse/i, tail: ['restaurant', 'restaurant chain', 'company'] },
  candy: { desc: /confection|candy|candies|chocolate|sweets?\b|lollipop|\bgum\b|lozenge|malted milk|fruit snack|taffy|jawbreaker|gobstopper|toffee|caramel|licorice|liquorice|\bmints?\b|marshmallow|fudge|nougat|gumm|jelly bean|bonbon|praline|brittle/i, not: /film|\bsongs?\b|company founder|person/i, tail: ['confectionery', 'chocolate bar', 'candy', 'chocolate'] },
  cereal: { desc: /cereal|granola|muesli|porridge|breakfast|\boats?\b|flakes|krispies|puffs|\bo's\b/i, not: /company|corporation|conglomerate|film|character|mascot|businessman|businesswoman|grain crop|plant species/i, tail: ['cereal', 'breakfast cereal'] },
  soda: { desc: /soft drink|soda|\bcola\b|carbonated|beverage|drink|lemonade|root beer|ginger ale|energy drink|tonic|sparkling/i, not: /alcoholic|beer\b|wine|cocktail|liquor|whisk|company founder|\bsongs?\b|film/i, tail: ['soft drink', 'drink', 'beverage'] },
  carbrands: { desc: /automo|car (manufacturer|maker|company|brand|marque)|carmaker|automaker|vehicle manufacturer|marque|motor (company|corporation)|motors\b|sports cars?|luxury (car|vehicle)|electric vehicles?|manufacturer of (cars|automobiles|vehicles)/i, not: /model|racing team|engine\b|person|founder/i, tail: ['automobile', 'company', 'marque', 'automaker'] },
  carmodels: { desc: /\bcars?\b|automobile|sedan|saloon|hatchback|coup[eé]|\bsuv\b|sport utility|pickup|truck|minivan|\bvan\b|crossover|roadster|supercar|hypercar|convertible|station wagon|estate car|vehicle/i, not: /manufacturer|company|automaker|brand|marque|racing (team|series)|race\b|engine\b|platform|video game|film|\bsongs?\b|band/i, tail: ['automobile', 'car'] },
  sitcoms: { loose: /TV series|television (series|programme|program|show)|programme|\bprogram\b|\bshow\b|sitcom|comedy|miniseries/i, cat: /sitcom|comedy television series|comedy-drama television|comedy web series|comedy streaming/i, desc: /sitcom|situation(al)? comedy|comedy(-drama)? (television |tv |web |streaming )?(series|show|programme)|television comedy|comedy series|mockumentary/i, not: SCREEN, tail: ['TV series', 'American TV series', 'British TV series'] },
  cartoons: { loose: /animated|cartoon|TV series|television series/i, cat: /animated television series|animated series|cartoon|animated web series/i, desc: /animated|cartoon|animation/i, not: /film\b|movie|studio|company|character|episode/i, also: /series|show|programme|sitcom|shorts|serial/i, tail: ['TV series', 'animated series', 'American TV series'] },
  animated: { loose: /film|movie/i, cat: /animated (feature )?films|animated comedy films|computer-animated films|stop-motion animated films/i, desc: /animat/i, also: /film|movie|feature/i, not: /series\b|studio|company|character|short film series/i, tail: ['film'] },
  superheroes: { desc: /superhero|superheroine|comic|fictional character|vigilante|marvel|\bdc\b|mutant/i, not: /film\b|television|series\b|actor|actress|video game|supervillain|villain|comic book (series|title)|publisher|company|writer|artist/i, tail: ['character', 'comics', 'Marvel Comics', 'DC Comics'] },
  villains: { desc: /villain|comic|fictional character|marvel|\bdc\b|antagonist|mutant/i, not: /film\b|television|series\b|actor|actress|video game|publisher|company|writer|artist/i, tail: ['character', 'comics', 'Marvel Comics', 'DC Comics'] },
  netflix: { loose: /series|film|show|documentar|special|programme|program\b|movie/i, desc: /series|film|show|documentar|special|programme|movie|docuseries|miniseries|anime/i, need: /Netflix/i, not: /character|episode|actor|actress|company/i, tail: ['TV series', 'film', 'miniseries'] },
  anime: { loose: /\bfilm\b|franchise|animated|season|television series|TV series|web novel|webtoon|webcomic|manhwa|novel series|game\b|games\b|multimedia|mixed-media|media project|\bONA\b/i, cat: /\banime\b|\bmanga\b/i, desc: /anime|manga|light novel|visual novel|japanese animat|donghua|original net animation|\bOVA\b/i, not: /character|episode|voice act|seiyu|studio|company|manga(ka| artist)|illustrator|artist|writer|author|composer|singer|band|\bsongs?\b|soundtrack|album|magazine|publisher|convention|term\b|genre|style|technique|fandom/i, tail: ['manga', 'TV series', 'anime', 'novel series', 'film', 'franchise'] },
  reality: { loose: /TV series|television (series|programme|program|show)|programme|\bprogram\b|\bshow\b|sitcom|comedy|miniseries/i, cat: /reality television|reality competition|reality web|game shows?\b|dating (shows|television)|talent shows/i, desc: /reality|competition\b|game show|dating (show|series)|talent show|cooking (show|competition)|makeover|docu-?soap|docuseries/i, not: /personality|actor|actress|singer|businessman|businesswoman|politician|president|model\b|rapper|contestant|host\b|presenter|judge\b|chef\b|season \d|series \d|episode/i, tail: ['TV series', 'American TV series', 'franchise'] },
  boardgames: { desc: /game|chess variant|board/i, not: /video game|sport\b|television|film|character|card game\b|playing cards|tournament|championship|\bplayer\b|designer|company|publisher|brand\b|warship|comic/i, tail: ['game', 'board game'] },
  bands: { loose: /music|rock|punk|metal|pop|indie|grunge|folk|blues|supergroup/i, desc: /\bband\b|supergroup|rock group|musical group|\bgroup\b|\bduo\b|\btrio\b|quartet|quintet|ensemble/i, not: /album|\bsongs?\b|single|member\b|musician|singer|guitarist|drummer|bassist|tribute|ethnic|company|record label/i, tail: ['band', 'American band', 'English band'] },
  country: { loose: /singer|musician|songwriter|entertainer|fiddler|guitarist|musical artist|recording artist/i, desc: /country/i, also: /singer|musician|artist|songwriter|vocalist|music|entertainer|fiddler|guitarist/i, not: /album|\bsongs?\b|single by|award|band\b|group\b|duo\b/i, tail: ['singer', 'musician'] },
  nba: { loose: /athlete|player/i, desc: /basketball/i, not: /^(?!.*\b(player|athlete)\b).*\b(executive|owner|commentator|announcer|referee)\b|\bteam\b|\bleague\b|season|arena|\bgame\b|draft|hall of fame|mayor|politician/i, tail: ['basketball'] },
  dogs: { desc: /\bdogs?\b|breed/i, not: /fictional|character|film|cat breed|horse|cattle|\bsheep\b|\bpig\b|\bgoat\b|chicken|rabbit|\bsongs?\b|band|individual/i, tail: ['dog', 'dog breed'] },
  cocktails: { loose: /wine|beer|\bale\b|\bshot\b|liquor|liqueur|alcohol|cider|spirit|punch|drink/i, desc: /cocktail|mixed drink|drink|beverage|punch|liqueur|highball|shooter/i, not: /\bsongs?\b|film|album|band|soft drink|energy drink|company/i, tail: ['cocktail', 'drink'] },
  states: { desc: /state of the United States|U\.S\. state|state in the/i, tail: ['state', 'U.S. state'] },
  countries: { desc: /country|nation|sovereign|kingdom|republic|island state|city-state|microstate|principality/i, not: /\bcity\b(?!-state)|capital|music|singer|band|\bsongs?\b|film|county|province|region of|territory of/i, tail: ['country'] },
  nfl: { desc: /american football|football player|gridiron|quarterback|linebacker|running back|wide receiver|tight end|offensive|defensive|cornerback|safety|kicker|punter|NFL/i, not: /^(?!.*\b(player|athlete|quarterback|back|receiver|end|linebacker|lineman|cornerback|safety|kicker|punter)\b).*\b(executive|owner|commentator|announcer|referee)\b|\bteam\b|stadium|season|\bgame\b|\bleague\b/i, tail: ['American football', 'quarterback', 'running back', 'wide receiver', 'linebacker'] },
  soccer: { desc: /footballer|soccer|association football|football (player|manager)|goalkeeper|midfielder|striker|defender|forward/i, not: /american football|\bclub\b|\bteam\b|stadium|season|\bleague\b|tournament|^(?!.*\b(footballer|player)\b).*\b(referee|commentator|executive|owner)\b/i, tail: ['footballer', 'soccer', 'footballer, born'] },
  disney: { loose: /\bfilm\b|movie/i, desc: /animat/i, need: /Disney|Pixar/i, not: /series\b|short\b|character|studio|company/i, tail: ['film', 'Disney film'] },
  horror: { loose: /film|movie/i, cat: /horror films|slasher films|horror film/i, desc: /horror/i, also: /film|movie/i, not: /series\b|novel|video game|character|franchise|genre|director|actor|actress/i, tail: ['film'] },
  fruit: { loose: /species|genus|plant|variety|cultivar|\btree\b|palm|class of|herb|shrub|vine/i, desc: /fruit|berry|berries|citrus|melon|drupe|\bpome\b/i, cat: /fruit|berries|citrus|melons/i, not: /company|brand|film|\bsongs?\b|band|fly\b|bat\b/i, tail: ['fruit', 'plant'] },
  vegetables: { loose: /species|genus|plant|variety|cultivar|\btree\b|palm|class of|herb|shrub|vine/i, desc: /vegetable|tuber|legume|leaf|root|squash|gourd|cabbage|onion|\bbeans?\b|\bpeas?\b|pepper|cultivar|brassica/i, cat: /vegetables|edible plants|leaf vegetables|root vegetables/i, not: /company|brand|film|\bsongs?\b|band/i, tail: ['vegetable', 'plant'] },
  uscities: { desc: new RegExp(`(city|town|township|village|borough|municipality|place|community|capital|county seat|CDP)\\b.*\\b(United States|U\\.S\\.|US\\b|Puerto Rico|${STATES})`, 'i'), not: /^county\b(?! seat)|^(a )?neighbou?rhood|^district of\b|^office\b|statistical/i, tail: [] },
  presidents: { desc: /president of the United States|U\.S\. president/i, tail: [] },
  beer: { desc: /beer|brewery|brewing|lager|\bale\b|pilsner|stout|porter|\bipa\b|brewer|brand of/i, not: /\bsongs?\b|film|band|person|founder/i, tail: ['beer', 'brewery'] },
  broadway: { loose: /opera|play\b|revue|theat|broadway|stage|show\b/i, desc: /musical|rock opera|operetta|revue|stage show/i, not: /^\d{4} (\S+ )*(film|novel|album)\b|\bfilm by|album|soundtrack|\bactor|actress|composer|lyricist|instrument|genre/i, tail: ['musical'] },
  dinosaurs: { loose: /extinct|fossil|genus|reptile|archosaur|spinosaur|dromaeosaur|pterosaur|pterodactyl/i, desc: /dinosaur|sauropod|theropod|ornithopod|ceratops|hadrosaur|ankylosaur|stegosaur|pachycephalosaur|ornithischian|saurischian|tyrannosaur|raptor/i, not: /film|character|toy|band|\bsongs?\b|video game|mammal|therapsid|synapsid|bird\b|birds\b(?!.*dinosaur)/i, tail: ['dinosaur'] },
  sports: { loose: /sport|game|activity|race\b|racing|competition|fitness|wrestling|climbing|skating|swimming|jumping|throwing|championship|bowling|boat|athletic/i, desc: /sport|athletic|martial art|racing|discipline|game played|team game|ball game|motorsport/i, not: /\bteam (based|that|of|from|in)\b|team$|\bleague\b|\bclub\b|video game|player\b|tournament|season\b|stadium|venue|governing body|federation|association\b(?! football)|company|brand|person/i, tail: ['sport'] },
  cheese: { desc: /cheese/i, not: /company|film|\bsongs?\b|band|person/i, tail: ['cheese'] },
  instruments: { loose: /saxophone|clarinet|trumpet|trombone|tuba|piano|organ|bell\b|whistle|pipes?\b|drum|guitar|harmonica|concertina|accordion|xylophone|marimba|cymbal|dulcimer|lute|zither|flute|oboe|bassoon|horn\b|\bbow\b|conch|harp|fiddle|violin|viola|cello|percussion|wind instrument|string instrument|musical/i, desc: /instrument|percussion|aerophone|chordophone|idiophone|membranophone|electrophone|\bdrum|\bflute|\bhorn\b|guitar|\blute\b|zither|\bharp\b|\borgan\b|synthesizer|keyboard/i, not: /album|\bsongs?\b|\bband\b|\bplayer\b|musician|composer|company|manufacturer|\bbrand\b|\bpiece\b|vocal style|installation|battleship|naval|vehicle/i, tail: ['instrument', 'musical instrument'] },
  comedians: { loose: /actor|actress|writer|entertainer|performer|television host|podcaster|impressionist/i, desc: /comedian|comedy|comic\b|humorist|satirist|comedienne/i, not: /film|series|show\b|album|special|club|festival|troupe|group\b/i, tail: ['comedian'] },
  youtubers: { desc: /youtuber|youtube|internet personality|streamer|content creator|vlogger|v-?tuber|influencer|online (personality|creator|video)|web (series|personality)|twitch|gamer|let's play/i, not: /company|network\b|channel network|web series|television series/i, tail: ['YouTuber'] },
};

const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/['’]/g, '')
  .replace(/&/g, ' and ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^the /, '');
const label = t => t.replace(/\s*\([^)]*\)$/, '').replace(/,? (Inc\.|Ltd\.|LLC|Corporation|Corp\.)$/, '').trim();
const SMALL = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'vs', 'with', 'no', 'ga', 'wa', 'wo', 'de']);
const titleCase = s => s.split(' ').map((w, i) => i && SMALL.has(w.toLowerCase()) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

// The page titles worth trying for something typed: as typed, capitalised a few ways, with the usual endings
function titlesFor(id, text) {
  const t = String(text || '').trim().replace(/\s+/g, ' ').slice(0, 80);
  if (!t) return [];
  const bases = [...new Set([t, t.charAt(0).toUpperCase() + t.slice(1), titleCase(t.toLowerCase()), titleCase(t), t.toUpperCase().length <= 5 ? t.toUpperCase() : t])];
  const tails = (RULES[id] && RULES[id].tail) || [];
  const out = [];
  for (const b of bases) { out.push(b); for (const tail of tails) out.push(`${b} (${tail})`); }
  return [...new Set(out)].slice(0, 50);
}

// Does this page count as an answer? page: { title, description, categories: [names], disambiguation }
function fits(id, page) {
  const r = RULES[id];
  if (!r || !page || page.missing || page.disambiguation) return false;
  const d = page.description || '';
  if (/^(topics referred to by the same term|disambiguation|wikimedia (list|disambiguation))/i.test(d)) return false;
  const cats = (page.categories || []).join(' | ');
  if (/^List of|^Lists of/.test(page.title)) return false;
  if (r.need && page.categories && !r.need.test(cats)) return false;
  let ok = !!d && r.desc.test(d) && (!r.also || r.also.test(d));
  if (!ok && r.cat && page.categories) ok = r.cat.test(cats);
  if (!ok && !d && page.categories && r.desc.test(cats)) ok = true; // no description: fall back on the categories
  // "Breakfast cereal made by the Quaker Oats Company" is a cereal, not a company: only what it is counts
  if (ok && r.not && r.not.test(d.replace(/,? (made|produced|manufactured|owned|created|published|developed|distributed|marketed|sold|founded|run|operated) by .*$/i, ''))) ok = false;
  return ok;
}

// One Wikipedia request: pages by title (following redirects) with what fits() needs and 60 days of views
function pagesQuery(titles, withCats, withViews = true) {
  const p = { action: 'query', format: 'json', formatversion: '2', redirects: '1', origin: '*', prop: 'description|pageprops' + (withViews ? '|pageviews' : '') + (withCats ? '|categories' : ''), ppprop: 'disambiguation', pvipdays: '60', titles: titles.join('|') };
  if (withCats) Object.assign(p, { cllimit: 'max', clshow: '!hidden' });
  return 'https://en.wikipedia.org/w/api.php?' + new URLSearchParams(p);
}
function searchQuery(text, withCats) {
  const p = { action: 'query', format: 'json', formatversion: '2', redirects: '1', origin: '*', generator: 'search', gsrsearch: text, gsrlimit: '6', gsrnamespace: '0', prop: 'description|pageviews|pageprops' + (withCats ? '|categories' : ''), ppprop: 'disambiguation', pvipdays: '60' };
  if (withCats) Object.assign(p, { cllimit: 'max', clshow: '!hidden' });
  return 'https://en.wikipedia.org/w/api.php?' + new URLSearchParams(p);
}

// Turn the API's answer into simple pages, and a map from every title asked (or a redirect) to its page
function readPages(json) {
  const q = (json && json.query) || {};
  const step = new Map([...(q.normalized || []), ...(q.redirects || [])].map(n => [n.from, n.to]));
  const pages = (q.pages || []).map(p => ({
    title: p.title, missing: !!p.missing || !!p.invalid, index: p.index,
    description: p.description || '',
    disambiguation: !!(p.pageprops && 'disambiguation' in p.pageprops),
    categories: p.categories ? p.categories.map(c => c.title.replace(/^Category:/, '')) : undefined,
    // A month's views: the last 60 days, halved (days not counted yet are left out)
    views: p.pageviews ? Math.round(Object.values(p.pageviews).reduce((s, v) => s + (v || 0), 0) * 30 / Math.max(1, Object.values(p.pageviews).filter(v => v != null).length)) : 0,
  }));
  const byTitle = new Map(pages.map(p => [p.title, p]));
  const resolve = t => { let c = t; for (let k = 0; k < 4 && step.has(c); k++) c = step.get(c); return byTitle.get(c) || null; };
  return { pages, resolve };
}

// Typed text close enough to a page's name? (a typo or two on longer names, or just the part before a colon)
function closeTo(text, title) {
  const a = norm(text), b = norm(label(title));
  if (!a || !b) return false;
  if (a === b || a.replace(/ /g, '') === b.replace(/ /g, '')) return true;
  const head = norm(label(title).split(/: | - /)[0]);
  if (a === head && a.length >= 4) return true;
  if (a.length < 6) return false;
  const allowed = a.length >= 10 ? 2 : 1;
  if (Math.abs(a.length - b.length) > allowed) return false;
  return dist(a, b) <= allowed;
}
function dist(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}

// Wikipedia hands out views and categories for only some pages per answer and says "continue" for the
// rest: keep asking until everything's in, merging as it comes
async function getAll(get, url) {
  let json = await get(url);
  const merged = json;
  const pages = new Map(((json.query && json.query.pages) || []).map(p => [p.title, p]));
  for (let k = 0; json.continue && k < 20; k++) {
    const next = url + '&' + new URLSearchParams(Object.fromEntries(Object.entries(json.continue).map(([a, b]) => [a, String(b)])));
    json = await get(next);
    for (const p of (json.query && json.query.pages) || []) {
      const have = pages.get(p.title);
      if (!have) { pages.set(p.title, p); merged.query.pages.push(p); continue; }
      if (p.pageviews) have.pageviews = Object.assign(have.pageviews || {}, p.pageviews);
      if (p.categories) have.categories = (have.categories || []).concat(p.categories);
    }
  }
  return merged;
}

// The live check. get(url) → parsed JSON (or throws). Returns { label, title, views } or null.
async function check(id, text, get) {
  if (!RULES[id]) return null;
  const titles = titlesFor(id, text);
  if (!titles.length) return null;
  const best = list => list.filter(p => fits(id, p)).sort((a, b) => b.views - a.views)[0] || null;
  // 1. The title as typed (or a redirect to it), plus the usual endings
  const { resolve } = readPages(await getAll(get, pagesQuery(titles, true)));
  const direct = best([...new Set(titles.map(resolve).filter(Boolean))]);
  if (direct) return { label: label(direct.title), title: direct.title, views: direct.views };
  // 2. A search, for typos and other spellings: only a result whose name is close to what was typed
  const found = readPages(await getAll(get, searchQuery(text, true))).pages.filter(p => closeTo(text, p.title));
  const hit = best(found);
  return hit ? { label: label(hit.title), title: hit.title, views: hit.views } : null;
}

// The lists were built from Wikipedia's own categories ("American rappers"), so a listed person whose
// description just says "musician" stays on: the offline check uses each rule's loose test for them.
function fitsListed(id, page) {
  if (fits(id, page)) return true;
  const r = RULES[id], d = (page && page.description) || '';
  return !!(r && r.loose && !page.missing && !page.disambiguation && r.loose.test(d) && !(r.not && r.not.test(d)));
}

module.exports = { RULES, fits, fitsListed, check, titlesFor, pagesQuery, readPages, getAll, label, norm };
