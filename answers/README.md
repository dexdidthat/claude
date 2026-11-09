# Answers

A live party game show for 2–12 players, like a quiz show where you actually play instead of pressing one of four buttons. One person hosts, everyone joins on their phone or computer with a 4-letter code, and every show runs the same lineup of mini-games. The content changes every time.

## Run it

Needs Node.js 18 or newer. There are no packages to install.

```
cd answers
npm start
```

Open http://localhost:3000, tap the title screen, type your name and press **Host a game**. Friends join with the code or the invite link. Set `PORT` to use another port.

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

A crowd of identical, same-color blobs, and one is slightly different. Tap it as fast as you can. There are 3 waves, each with up to 20 seconds:

1. A still grid, where one blob has an extra detail (a leaf, bow, antenna or horns)
2. Rows sliding past in opposite directions, where one blob has different eyes
3. Everyone bouncing around, where one blob has a different mouth

Faster finds score more (about 1000 points for three instant finds). A wrong tap freezes you for 1.5 seconds. Everyone gets the same crowds, and on phones the field is turned on its side so the blobs stay big. The reveal shows each wave's look-alike next to the odd one, plus everyone's times.

## Light and dark

The site starts in dark mode. The sun/moon button switches themes and remembers your choice.

## Adding to it

- **Charts** for Draw the Line live in `datasets.js`. The built-in values are rounded from the listed public sources. Check them before relying on them for anything other than a game.
- **Mini-games**: each one is an entry in `MODES` in `server.js` (setup, what players see, what they send, scoring) plus a file in `public/js/` that registers in `A.modes`. The order of the show is `LINEUP` in `server.js`.

## Files

- `server.js`: rooms, the show's flow, timers, mini-game rules and scoring, using Server-Sent Events for live updates
- `datasets.js`: charts for Draw the Line
- `public/index.html`, `public/style.css`: all screens and both themes
- `public/js/app.js`: connection, lobby, intros, standings and podium
- `public/js/drawline.js`, `public/js/oddone.js`: the mini-games
- `public/js/boot.js`: title screen, menu and buttons
