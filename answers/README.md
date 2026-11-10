# Answers

A live party game show for 2–12 players, like a quiz show where you actually play instead of pressing one of four buttons. One person hosts, everyone joins on their phone or computer with a 4-letter code, and every show runs the same lineup of mini-games: Draw the Line, Odd One Out, Niche, Keyboard Derby, Spelling Bee, Fair Split, Face Mash and Earworm. In the lobby the host can tap games to skip them; the order stays the same. The content changes every time.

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

### Scoring and comebacks

Points add up across the whole show; the podium at the end shows the totals. To give players who are behind a chance to catch up, **the last two games are worth more**: the second-to-last pays **×1.5** and the final game pays **×2**. The multiplier shows on the lineup in the lobby, on the game's intro card ("⚡ DOUBLE POINTS! ⚡"), at the top of the screen during play, on the standings ("next up… double points!") and on each player's score bubble. It follows whatever games the host has switched on.

### Game 1: Draw the Line

Everyone sees the start of a real chart, like U.S. gas prices since 1995, and draws where they think it goes. At the reveal, the real line draws itself first (with a glow so it stands out), then each player's guess fades in one at a time, yours last. Up to 1000 points, based on how far your line is from the real one on average: off by 5% of the chart's height scores 875, and off by 40% or more scores 0.

**Fact check:** once the real line has drawn, a card shows the real numbers and how much they changed (for example "1960: 20.3 → 2024: 28.6, up 41%"), one true fact about the chart, the source, and a "See the data" link to the source's own data page. Every number in `datasets.js` was checked against its source (EIA, NOAA, NASA GISS, NSIDC, Freddie Mac, the Census Bureau and Our World in Data), and London's daylight is calculated with NOAA's sunrise/sunset formula. Charts that couldn't be checked were removed.

### Game 2: Odd One Out

Everyone hunts in the **same crowd at the same moment**, and the first person to tap the odd one wins the round. 3 rounds:

1. **The Parade** (about 720 faces): 15 lanes drifting left and right
2. **The Swarm** (760 faces): everyone wandering, off one edge and back on the other
3. **The Whirlpool** (900 faces): rings orbiting the middle and in and out of the edges

The crowds are packed so tightly that faces pile on top of each other. The odd one sits in the middle of the pile, so other faces keep sliding over it and hiding it.

The odd one is a completely different face: different eyes, mouth and accessory. A small picture shows what everyone else looks like. A wrong tap freezes you for 1.5 seconds. When someone finds it, everyone's crowd stops with a ring around the odd one and "Ava found it! 2.4s". If nobody finds it in 25 seconds, it shows where it was. The round winner gets up to 330 points (faster is more). The crowd is the same size on every screen, so everyone really is looking at the same board.

### Game 3: Niche

Three questions, **one at a time**, like "Name a country in Asia" or "Name a U.S. president". Everyone answers the same question with something that fits but nobody else will think of. When everyone has locked in (or 30 seconds run out), the answers appear one by one, from the most common to the most niche, and the most obscure pick gets the "Most niche" tag. Then on to the next question.

- Every valid answer earns 40% of the question's points, and the more obscure it is the more it earns, up to 100%.
- Answers that more than one player gave are split between them.
- Answers are checked against full lists (all 54 African countries, all 118 elements and so on). Other spellings, plurals, full names ("Abraham Lincoln") and small typos are accepted. Made-up answers are rejected right away so you can try again. You can change your answer until time is up.

**Where "niche" comes from:** each list in `niche-prompts.js` is hand-ordered from the answer most people say first (China, California, Washington) to the deepest cut (Timor-Leste, Wyoming, Chester Arthur). That order is an educated guess, not a survey. As you play, the server counts what players actually answer (saved in `.niche-tally.json`). Once a question has about 20 answers on record, those real counts start to blend in. They can count for up to 70% of the score, so over time "niche" means what your group really doesn't say.

The final reveal shows all three questions side by side with everyone's answers and a few deep cuts nobody said.

## Look and feel

The site uses the **After Hours** style, built for a night in with friends: dark by default (there's still a light theme), calm surfaces with thin borders and soft shadows, one gold accent, and no tilted stickers. Titles and buttons use **Bricolage Grotesque** and everything else uses **Inter**. Both load from Google Fonts. The 3D lobby stage is dark with a gold rim and marquee bulbs, and the podium is gold, silver and bronze.

The Spelling Bee announcer uses the most natural British man's voice the browser has. Microsoft Edge's "Natural" voices (Ryan, Thomas) sound the most human, then macOS's Daniel or Arthur, then Chrome's "Google UK English Male".

### 3D characters you design yourself

Every player is a **Noodle**: a tall rubber-hose cartoon character with noodle arms, white gloves and skinny legs, drawn with Three.js (`public/vendor/`, MIT license) in a toon style with ink outlines.

**Make it yours:** while everyone waits in the lobby, a panel on the left lets each player customise their blob. Every option button shows a picture of *your* blob wearing it, with face options shown close up:

- 🎨 **Color**: 12 colours, one per player (taken colours are greyed out)
- 🫧 **Build**: round (regular), tall (lanky), squishy (short and stocky), bean (curvy)
- 👀 **Eyes**: big, dots, happy, sleepy, angry, wink, googly, cyclops, hearts, stars
- 👄 **Mouth**: smile, grin, open, shocked, smirk, tongue out, meh
- 🦷 **Teeth**: none, buck teeth, gap tooth, braces, gold tooth, fangs, snaggle tooth
- 🎩 **Hat**: party hat, cap, crown, top hat, beanie, cowboy, chef, viking, propeller (it spins), headphones, halo (it floats), flower, antenna, bow, horns, leaf
- 🕶️ **Face**: specs, shades, star glasses, monocle, eyepatch, mustache, big blush
- 👟 **Shoes**: bare feet, sneakers, boots

There's also a 🎲 "Surprise me" button. Changes show up on the 3D stage for everyone instantly, and your Noodle does a little hop each time. Noodles sway, wave now and then, and throw both arms up when they jump or win. Your Noodle gets a pink ring on the stage and the camera leans toward it. Your look and colour are saved in your browser and come with you to the next game. They appear everywhere: the player tray, the race track, standings and the podium. The server only accepts real options (`public/js/shared/looks.js` lists them all).

**Other 3D scenes:**

- **Lobby:** everyone stands on a round stage with chasing lights, bobs, blinks and follows your mouse; click a character to make it jump and spin.
- **Game intros:** a 3D prop for each game: a pencil drawing a chart, a crowd of blobs with one odd one, a spinning gem, a keyboard with a checkered flag, a rocking balance scale, and a spinning record.
- **Standings:** 3D columns grow from each player's old score to their new one, with the player standing on top.
- **Final:** a 1-2-3 podium with the winner bouncing and 3D confetti.

If a browser can't do 3D, those screens fall back to flat versions.

### Full-screen games

During play there are no boxes. Each game fills the screen under a small floating heads-up display (the game name and a countdown ring), and a tray along the bottom shows every player's avatar with a speech bubble: what they're doing, ✓ when they're done, and their points at the reveal. Niche shows one big question at a time, Odd One Out's field takes the shape of your window, and results show as player cards instead of tables.

It opens in the light style, and the sun/moon button switches to a dark version that remembers your choice. The other two title screen ideas are still at `/prototypes/`.

## Adding to it

- **Charts** for Draw the Line live in `datasets.js`. Each has a `source`, a `link` to the data and a checked `fact`; check any new chart against its source before adding it.
- **Mini-games**: each one is an entry in `MODES` in `server.js` (setup, what players see, what they send, scoring) plus a file in `public/js/` that registers in `A.modes`. The order of the show is `LINEUP` in `server.js`.

## Practice mode (one device, computer players)

`node tools/build-practice.js` builds `practice/dist`: the same game with its server running inside the page, so it works as a plain static page (for example a Claude artifact). You play against three computer players (Robo Rita, Beep Boop Bob and Captain Byte, from sharp to sloppy) who play every game through the real rules.

- Games: Draw the Line, Odd One Out, Niche, Keyboard Derby, Spelling Bee, Fair Split and Face Mash. Earworm is left out because a static page can't fetch the song previews.
- Face Mash uses the photos of the week the page was built, built into the page. Rebuild to get the next week's faces.
- Files: `practice/shim.js` (the in-page server and request handling), `practice/bots.js` (the computer players), `tools/build-practice.js` (the build).

## Settings for testing

- `ANSWERS_LINEUP=tune` (or any comma-separated list of `drawline,oddone,niche,typerace,spell,slice,faces,tune`) runs only those games.
- `ANSWERS_DEBUG=1` puts Earworm and Face Mash answers into the live data so automated tests can type them. Never use it for a real game.

## Files

- `server.js`: rooms, the show's flow, timers, mini-game rules and scoring, using Server-Sent Events for live updates
- `datasets.js`: charts for Draw the Line
- `public/index.html`, `public/style.css`: all screens and both themes
- `public/js/app.js`: connection, lobby, intros, standings and podium
- `public/js/drawline.js`, `public/js/oddone.js`, `public/js/niche.js`, `public/js/slice.js`: the mini-games
- `public/js/shared/objects.js`: Fair Split's objects and weighing maths, used by both the browser and the server
- `public/js/shared/draw-objects.js`: drawing the objects, the cutting mat and the balance scale
- `niche-prompts.js`: prompts and answer lists for Niche
- `songs.js`, `itunes.js`: Earworm's songs, and finding and streaming their previews
- `public/js/tune.js`: Earworm's screen, audio and visualizer
- `passages.js`, `public/js/typerace.js`: Keyboard Derby's passages and race screen
- `spelling-words.js`, `public/js/spell.js`: the Spelling Bee's words and screen
- `people.js`, `wiki.js`, `public/js/faces.js`: Face Mash's people, photo fetching and the face blending
- `public/prototypes/`: title screen prototypes
- `public/js/boot.js`: title screen, menu and buttons
- `public/js/stage3d.js`: the 3D characters and scenes (lobby, intros, standings, podium)
- `public/js/customize.js`, `public/js/shared/looks.js`: the lobby's "Make it yours" panel and the list of every character option
