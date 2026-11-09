# Answers

A live party game show for 2–12 players, like a quiz show where you actually play instead of pressing one of four buttons. One person hosts, everyone joins on their phone or computer with a 4-letter code, and every show runs the same lineup of five mini-games: Draw the Line, Odd One Out, Niche, Pineapple and Earworm. The content changes every time.

## Run it

Needs Node.js 18 or newer. There are no packages to install.

```
cd answers
npm start
```

Open http://localhost:3000, type your name and press **Host**. Friends type their name and the room code and press **Join**. Set `PORT` to use another port.

It's designed for a computer browser first, and it works on phones too.

Friends on the same Wi-Fi can join at `http://<your computer's local IP>:3000`. To play with people anywhere, deploy the folder to any Node host (Render, Railway, Fly.io and similar). Its start command is `npm start`.

## The show

Every game has the same format:

1. **Title card**: the mini-game's name and a one-line how-to, with a countdown.
2. **Play.**
3. **Reveal**: what happened and everyone's points for that game.
4. **Standings**: animated scoreboard bars showing who moved up.
5. Next mini-game, and after the last one a **podium** with confetti.

The host's phone gets a button at the bottom to skip the intro, end a game early or move on.

### Game 1: Draw the Line

Everyone sees the start of a real chart, like U.S. gas prices since 1995, and draws where they think it goes. The reveal shows every player's line in their color with the real line drawn on top. Up to 1000 points, based on how far your line is from the real one on average: off by 5% of the chart's height scores 875, and off by 40% or more scores 0.

### Game 2: Odd One Out

A huge crowd of identical, same-color blobs, and one of them is slightly different. Tap it as fast as you can. There are 3 waves, each with up to 25 seconds:

1. **The Parade** (about 130 blobs): lanes drifting left and right; the odd one has an extra detail (a leaf, bow, antenna or horns)
2. **The Swarm** (175 blobs): everyone wandering in their own direction, sliding off one edge and back on the other; the odd one has different eyes
3. **The Whirlpool** (215 blobs): rings orbiting the middle and in and out of the edges; the odd one has a different mouth

The crowd overlaps, and the odd one can be partly buried under others. Faster finds score more (about 1000 points for three instant finds), and a wrong tap freezes you for 1.5 seconds. Everyone gets the same crowds. The reveal shows each look-alike next to the odd one, plus everyone's times.

### Game 3: Niche

Three prompts like "Name a country in Asia" or "Name a U.S. president", side by side. Answer each with something that fits but nobody else will think of:

- Every valid answer earns 40% of the prompt's points, and the more obscure it is the more it earns, up to 100%.
- Answers that more than one player gave are split between them.
- Answers are checked against full lists (all 54 African countries, all 118 elements and so on). Other spellings, plurals, full names ("Abraham Lincoln") and small typos are accepted. Made-up answers are rejected right away so you can try again.

The reveal groups everyone's answers, flags the "only one!" picks and shows a few deep cuts nobody said. Prompts live in `niche-prompts.js`, ordered from most to least obvious.

### Game 4: Pineapple

Swipe across each of 3 lumpy, tilted pineapples to cut it exactly in half (the leaves don't count). The halves slide apart and show their split, like 48.7% / 51.3%. A 50/50 cut gets full points, 45/55 gets 70% and 40/60 gets 40%. The server recalculates every cut from the swipe itself, so scores can't be faked. The reveal shows everyone's cuts across each pineapple in their color.

## Title screen prototypes

Three directions for the opening screen are at `/prototypes/` while the server is running:

- **Showtime** (`/prototypes/showtime.html`): a TV game-show stage with curtains, spotlights, a marquee sign with chasing bulbs and an LED ticker
- **Sticker Party** (`/prototypes/sticker.html`): bright and bubbly, with chunky hopping letters and cartoon stickers
- **Neon Arcade** (`/prototypes/arcade.html`): a synthwave sunset, a moving neon grid and "press start"

They use Google Fonts, so they need an internet connection to look right.

### Game 5: Earworm

A song starts playing for everyone at the same moment, and you type who it belongs to as fast as you can:

- **WWE entrance themes:** "Whose entrance theme is this?" (Big Show, The Undertaker, Stone Cold, John Cena and more)
- **Pop hits:** "Who sings this?" (The Weeknd, Taylor Swift, Beyoncé, Michael Jackson and more)
- **TV themes:** "What show is this theme from?" (Friends, Fresh Prince, SpongeBob, Stranger Things and more)

Each show plays 5 songs, mixed across categories, for up to 20 seconds each. A correct guess scores up to 150 points (faster scores more), and the first correct player gets a +50 bonus. Nicknames, full names and small typos count ("big show", "Paul Wight", "the undertaker", "jon cena"). Wrong guesses just say "Nope" and you can keep trying. When everyone has it, or time runs out, the record flips to the album art and the answer. The host's button skips the current song.

**Where the music comes from:** each song is a free 30-second preview from Apple's iTunes catalog, the same previews music stores play. The server finds the song, downloads the preview and streams it to players from its own address, so no title, link or video ever shows on screen. Apple allows about 20 searches a minute, so the server keeps spare songs in reserve, skips any that won't load, and remembers lookups in `.song-cache.json` (not committed).

The server needs to reach `itunes.apple.com`, `audio-ssl.itunes.apple.com` and the album-art host `is*-ssl.mzstatic.com`. Normal hosting allows that. Behind a corporate proxy, start Node with `NODE_USE_ENV_PROXY=1`. Songs are listed in `songs.js`: add one with its category, the answer, a search term and a bit of text that must appear in the right recording's artist or title.

## Look and feel

The site uses the **Sticker Party** style: cream dotted paper, thick ink outlines with hard shadows, and colorful hand-made stickers. Bold text, titles and buttons use **Lilita One**, and all other text uses the handwritten **Patrick Hand**. Both load from Google Fonts.

### 3D

Every player is a 3D blob character in their own color. Their eyes, mouth and hat (party hat, bow, antenna, leaf or horns) come from their player ID, so everyone looks different. They're drawn with Three.js (`public/vendor/`, MIT license) in a toon style with ink outlines to match the stickers:

- **Lobby:** everyone stands on a round stage with chasing lights. New players drop in, everyone bobs, blinks and follows your mouse, and clicking a character makes it jump and spin.
- **Game intros:** a 3D prop for each game: a pencil drawing a chart, a crowd of blobs with one odd one, a spinning gem and sparkles, and a pineapple getting chopped.
- **Standings:** 3D columns grow from each player's old score to their new one, with the player standing on top.
- **Final:** a 1-2-3 podium with the winner bouncing and 3D confetti.

If a browser can't do 3D, those screens fall back to the flat versions.

### Full-screen games

During play there are no boxes. Each game fills the screen under a small floating heads-up display (the game name and a countdown ring), and a tray along the bottom shows every player's avatar with a speech bubble: what they're doing, ✓ when they're done, and their points at the reveal. Niche prompts are taped-up sticky notes, Odd One Out's field takes the shape of your window, and results show as player cards instead of tables.

It opens in the light style, and the sun/moon button switches to a dark version that remembers your choice. The other two title screen ideas are still at `/prototypes/`.

## Adding to it

- **Charts** for Draw the Line live in `datasets.js`. The built-in values are rounded from the listed public sources. Check them before relying on them for anything other than a game.
- **Mini-games**: each one is an entry in `MODES` in `server.js` (setup, what players see, what they send, scoring) plus a file in `public/js/` that registers in `A.modes`. The order of the show is `LINEUP` in `server.js`.

## Settings for testing

- `ANSWERS_LINEUP=tune` (or any comma-separated list of `drawline,oddone,niche,slice,tune`) runs only those games.
- `ANSWERS_DEBUG=1` puts Earworm answers into the live data so automated tests can type them. Never use it for a real game.

## Files

- `server.js`: rooms, the show's flow, timers, mini-game rules and scoring, using Server-Sent Events for live updates
- `datasets.js`: charts for Draw the Line
- `public/index.html`, `public/style.css`: all screens and both themes
- `public/js/app.js`: connection, lobby, intros, standings and podium
- `public/js/drawline.js`, `public/js/oddone.js`, `public/js/niche.js`, `public/js/slice.js`: the mini-games
- `public/js/shared/pineapple.js`: pineapple shapes and cut maths, used by both the browser and the server
- `niche-prompts.js`: prompts and answer lists for Niche
- `songs.js`, `itunes.js`: Earworm's songs, and finding and streaming their previews
- `public/js/tune.js`: Earworm's screen, audio and visualizer
- `public/prototypes/`: title screen prototypes
- `public/js/boot.js`: title screen, menu and buttons
- `public/js/stage3d.js`: the 3D characters and scenes (lobby, intros, standings, podium)
