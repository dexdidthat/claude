# Draw the Line

A party game for 2–12 people. Everyone sees the start of a real chart, like "U.S. gas prices since 1995", and draws where they think the line goes. When everyone has locked in (or time runs out), the real line draws itself over everyone's guesses and each player gets a score.

## Run it

Needs Node.js 18 or newer. There are no packages to install.

```
cd draw-the-line
npm start
```

Open http://localhost:3000, type your name and press **Create a room**. Friends join with the 4-letter code or the link from **Copy link**. Set `PORT` to use another port.

Friends on the same Wi-Fi can join at `http://<your computer's local IP>:3000`. To play with people anywhere, deploy the folder to any Node host (Render, Railway, Fly.io and similar). Its start command is `npm start`.

## How a game works

1. The host picks how many charts (3–10) and how long everyone has to draw (30–90 seconds).
2. Each round shows the first few points of a real chart. Drag across the shaded area to draw the rest.
3. Press **Lock in my line**. If time runs out, whatever you've drawn is sent automatically.
4. The reveal shows every player's line in their color, the real line on top, and each player's score.
5. After the last chart, everyone sees the final standings and the host can start another game.

## Scoring

Each chart is worth up to 100 points, based on how far your line is from the real one on average, measured as a share of the chart's height. Being off by 5% on average scores 88, and being off by 40% or more scores 0.

## Adding charts

Charts live in `datasets.js`. Each one needs a title, question, unit, source, the x values (years, or months with `labels`), the real y values, how many points to show at the start (`reveal`) and the y-axis range. The answer isn't sent to players until the reveal, so nobody can find it in the browser's dev tools.

The built-in values are rounded from the listed public sources. Check them before relying on them for anything other than a game.

## Files

- `server.js`: rooms, rounds, timers and scoring, using Server-Sent Events for live updates
- `datasets.js`: the charts
- `public/`: the page, drawing and chart code, and styles
