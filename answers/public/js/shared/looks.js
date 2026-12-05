// Every way a player's blob can be customised, shared by the browser (the customise panel,
// the 3D models) and the server (which only accepts these values).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Looks = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // Bright colours that read on both the light and the dark theme. Each player has their own.
  const COLORS = ['#ff5a5f', '#2ec4b6', '#4d8bff', '#ffb627', '#b56cff', '#ff7ac6', '#5cd65c', '#ff8c42', '#00b4d8', '#c9a227', '#f15bb5', '#8fd3a5'];

  // [value, label] pairs, in the order they appear in the panel.
  const OPTIONS = {
    shape: [['round', 'Round'], ['tall', 'Tall'], ['squish', 'Squishy'], ['bean', 'Bean']],
    eyes: [['big', 'Big'], ['dots', 'Dots'], ['happy', 'Happy'], ['sleepy', 'Sleepy'], ['angry', 'Angry'], ['wink', 'Wink'], ['googly', 'Googly'], ['cyclops', 'Cyclops'], ['hearts', 'Hearts'], ['stars', 'Stars']],
    mouth: [['smile', 'Smile'], ['grin', 'Grin'], ['open', 'Open'], ['shocked', 'Shocked'], ['smirk', 'Smirk'], ['tongue', 'Tongue out'], ['flat', 'Meh']],
    teeth: [['none', 'None'], ['buck', 'Buck teeth'], ['gap', 'Gap tooth'], ['braces', 'Braces'], ['gold', 'Gold tooth'], ['fangs', 'Fangs'], ['snaggle', 'Snaggle']],
    hat: [['none', 'None'], ['party', 'Party hat'], ['cap', 'Cap'], ['crown', 'Crown'], ['tophat', 'Top hat'], ['beanie', 'Beanie'], ['cowboy', 'Cowboy'], ['chef', 'Chef'], ['viking', 'Viking'], ['propeller', 'Propeller'], ['headphones', 'Headphones'], ['halo', 'Halo'], ['flower', 'Flower'], ['antenna', 'Antenna'], ['bow', 'Bow'], ['horns', 'Horns'], ['leaf', 'Leaf']],
    face: [['none', 'None'], ['specs', 'Specs'], ['shades', 'Shades'], ['starglasses', 'Star glasses'], ['monocle', 'Monocle'], ['eyepatch', 'Eyepatch'], ['mustache', 'Mustache'], ['blush', 'Big blush']],
    shoes: [['bare', 'Bare feet'], ['sneakers', 'Sneakers'], ['boots', 'Boots']],
    build: [['normal', 'Normal'], ['chubby', 'Chubby'], ['buff', 'Buff'], ['twig', 'Twiggy'], ['chonk', 'Big chonk'], ['stubby', 'Stubby'], ['lanky', 'Lanky'], ['pear', 'Pear']],
  };
  const KEYS = Object.keys(OPTIONS);

  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  // A random look (used until a player picks their own, and by the 🎲 button).
  function random(seed) {
    let a = typeof seed === 'number' ? seed : hash(String(seed));
    const r = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const pick = (list, plain = 0) => (r() < plain ? list[0][0] : list[Math.floor(r() * list.length)][0]);
    return {
      shape: pick(OPTIONS.shape, 0.5),
      eyes: pick(OPTIONS.eyes),
      mouth: pick(OPTIONS.mouth),
      teeth: pick(OPTIONS.teeth, 0.6),
      hat: pick(OPTIONS.hat, 0.2),
      face: pick(OPTIONS.face, 0.6),
      shoes: pick(OPTIONS.shoes, 0.4),
      build: pick(OPTIONS.build, 0.45), // (last, so older looks keep the rest of their random picks)
    };
  }

  // Keep only known values; anything missing comes from the player's default random look.
  function clean(look, seed) {
    const base = random(seed || 'x');
    const out = {};
    for (const k of KEYS) {
      const v = look && look[k];
      out[k] = OPTIONS[k].some(o => o[0] === v) ? v : base[k];
    }
    return out;
  }

  return { COLORS, OPTIONS, KEYS, random, clean };
});
