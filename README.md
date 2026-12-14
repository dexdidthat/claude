# Muscle Man

A mobile-friendly workout tracker with a 3D body scan, a coach that refreshes your exercises every 2 weeks, and progression that tells you when to go for a new max.

## What it does

A bold black-and-yellow "scoreboard" that's built to stay out of your way at the gym.

- **Sign-up is one screen.** Body weight, days a week (3–6) and lifting experience. The plan comes from the days (3: Full Body, 4: Upper/Lower, 5–6: Push/Pull/Legs) and every starting weight from body weight and experience, on the safe side. On an exercise's first workout, EASY jumps two weight steps and SHORT drops about 10%, so weights fit you after a session or two. Entering your bests is optional (You → Your bests).
- **Previews, no mystery.** Home lists today's whole workout (every exercise with its sets and weight × reps) right under START, and further down the next training day's (Tomorrow · Pull). Rest days and finished days show the next workout's list.
- **Home: one button.** Your day in big letters (PUSH, PULL, LEGS or REST), the PR you're closest to beating, your streak, level and week, and **START**. Rest days offer a one-tap cardio log.
- **During the workout: nothing to tap.** The whole workout is one list with each weight × reps and how long to rest, plus a running clock. Tapping an exercise is optional: it shows a looping stick-figure demo of the movement with a one-line form cue (every exercise in the app has its own; ones you add get a best guess), and lets you swap it (for today, or for good if your gym lacks the machine) or add or remove a set.
- **At the end: one check.** Everything starts as **HIT**. Tap an exercise to cycle it: **EASY** (goes up a weight step next time), **SHORT** (didn't get all the reps; holds the weight), **SKIP** (not done). Then **SAVE**.
- **Results.** **NEW PR** when you set one, XP and level, and what goes up next Push / Pull / Legs.
- **Fresh exercises.** Every 2 weeks (or every week, picked in You) the exercises around your main lifts swap to new variations, favouring ones you haven't done lately; main lifts stay so you keep adding weight. Home says when the next swap is, new exercises get a NEW tag, "Swap them now" in You does it on demand, and advanced moves (Nordic curls, sissy squats, Copenhagen planks) only rotate in for experienced lifters.
- **Fuel tab.** Calories and protein for today against targets worked out from body weight and goal (about 15 kcal per lb, plus 300 to build muscle or minus 500 to lose fat; 0.8–1 g protein per lb), editable in You → About you. One tap logs a gym staple in a normal portion; "Something else" takes calories and protein, and anything typed there becomes a one-tap chip next time. Shows today's list, the last 7 days and a protein streak. No photo AI, so nothing costs money.
- **Progress tab.** Level and XP, week streak, PRs, workouts, total lifted, a records board of your best lifts (estimated max and best set), a 12-week consistency grid, badges, cardio streak, body-weight tracking and a list of recent workouts (tap to see the sets or delete a mistake).
- **You tab.** Edit plan (split and training days), your bests (optional), about you, units, profiles, backup, the optional AI coach, and **Start over as a new user**, which erases everything here and on the Claude account (other devices follow on their next open).
- **Progression that protects you** (unchanged underneath): double progression with one weight step at most per session, holds and resets when you're stuck, pain handling, easing back in after time off, recovery weeks, assisted pull-ups until strict sets are realistic, and exercises around your main lifts that rotate every 2 weeks.
- **Practice run** under START: a full workout that saves nothing.
- **Saved to your Claude account** when opened inside Claude, so it survives reloads and follows you across devices; browser storage elsewhere. The AI key is never synced or backed up.

## Running it

No build step. The 3D scan is a JavaScript module, so serve the folder rather than opening the file directly:

```sh
python3 -m http.server 8000
```

### Install it as an app

Muscle Man is an installable web app: it gets its own icon, opens full screen and works with no signal once it has been opened once. Host the folder on any HTTPS address (GitHub Pages: Settings → Pages → deploy from a branch, root folder), then:

- **iPhone:** open the address in Safari → Share → **Add to Home Screen**.
- **Android:** open it in Chrome → menu → **Install app** (or Add to Home screen).

The first open asks for a passcode (each phone remembers it once entered). It's there to keep strangers who find the link out, not real security: only a hash of the code is in the files, so change it by replacing `PASS_HASH` in `app.js` with `sha256('muscle-man:' + newCode)`. Inside the Claude viewer no code is asked, since everyone there is already signed in.

Updates need no re-install: the app always loads the newest version when it has signal, and falls back to the saved copy offline.

On its own address the app saves to that phone's storage (**You → Backup & move devices** copies everything between phones). Inside the Claude viewer it saves to the signed-in person's Claude account instead (the artifact `db` capability under `data/users/<id>/`). The AI key is never synced or backed up.

## Files

- `index.html`: page shell and navigation
- `manifest.webmanifest`, `icons/`, `sw.js`: what makes it installable (name, icon, full screen) and lets it open offline
- `styles.css`: dark theme and layout
- `app.js`: state, splits, progression engine, coach blocks, muscle mapping, views and events
- `body3d.js`: the 3D body scan (Three.js)
- `assets/body.bin`: the body mesh with per-vertex muscle tags (4 mm detail, about 150k vertices), generated by `node tools/build-body.mjs` (set `BODY_H` for a coarser or finer grid). Hosts that only serve text can use `gzip -9 -n -c assets/body.bin | base64 -w0 > assets/body.gz.txt`; the page unpacks it in the browser
- `tools/build-body.mjs`: sculpts the figure from blended shapes and meshes it with surface nets
- `vendor/three.module.min.js`: Three.js r160 (MIT, see `vendor/three.LICENSE`)
- `vendor/anthropic-sdk.min.mjs`: the Anthropic TypeScript SDK 1.1.0 bundled for the browser (Apache-2.0, see `vendor/anthropic-sdk.LICENSE`); only loaded when the AI coach is on
