# Muscle Man

A mobile-friendly workout tracker with a 3D body scan, a coach that refreshes your exercises every 2 weeks, and progression that tells you when to go for a new max.

## What it does

- **Home is where you start**: on a training day the 3D figure turns to the side you're training and the camera moves in on today's muscles, which glow while the rest of the body dims (Pull shows the back and arms, Push the chest and shoulders, Legs the legs). Underneath is one button: **Start Pull**. Tap a glowing muscle to see today's exercises for it, with Start right there. During a workout Home shows **Resume**; once you're done it shows what's next; on rest days the body spins with your weekly coverage (grey = not hit, green = trained) and one button logs your usual cardio. Tap the ring under the feet for the full muscle coverage list.
- **Any split, your days**: Push / Pull / Legs, Upper / Lower, Full Body, Arnold or a body-part split. At sign-up you tap exactly which weekdays you train (quick picks for 3–6 days), so your rest days land where your schedule needs them; change them any time in Workouts → Edit plan or Profile → About you. Miss a day and the rotation just picks up where you left off.
- **2-week coach blocks**: your main lifts stay fixed so you keep adding weight to them. Every 2 weeks the accessory exercises around them rotate to fresh variations of the same movement, favouring ones you haven't done lately, adding a set for muscles that were missed, and alternating heavier and higher-rep blocks. Lock any exercise to keep it.
  - The **built-in coach** runs on the device and is free.
  - The optional **AI coach** uses Claude (`claude-opus-5-5`, via the official Anthropic SDK) with the person's own API key to plan each block. It only chooses from valid alternatives, and the built-in coach takes over if the call fails.
- **No typing during workouts**: enter your bests once (bench, overhead press, row, squat, RDL, pull-ups), or mark any of them **Not sure** and they're estimated conservatively from your body weight and experience (new / some / experienced). Fewer than 5 strict pull-ups? The plan uses **assisted pull-ups** instead: full sets of 6–10 on the machine, taking help off as you get stronger, until it tells you you're ready for strict sets. Every exercise's starting weight is worked out from those, then each set just asks **✓ Got it** or **✗ Missed** (tap the reps you got). New exercises ask "too light / just right / too heavy?" after the first set and fix the rest.
- **One-tap review**: there's no rating after every exercise. How each one went is read from your taps (every rep hit = good, +1 rep beyond the target = easy, missed reps = hard) and you move straight on. Miss a set by 3+ reps and the rest of that exercise drops one weight step. When you finish, one "How was today?" check (Too easy / About right / Too hard, About right preselected) tunes next time, with an optional per-exercise override, and the summary shows what goes up next time.
- **Progression that protects you**:
  - Hit the top of your rep range (or say it felt easy) → one weight jump next time, never more.
  - Felt hard or missed reps → hold the weight and own it; stuck for 3 sessions → back off 10% and build again.
  - "Something hurt" → stop that exercise, go 20% lighter next time; hurts twice in three sessions → swap it and get it checked.
  - 2+ weeks away → ease back in at 80–90%; lots of hard sets in a week → a 10% lighter recovery session.
  - With the AI coach on, Claude plans the next workout in the background after you finish, always clamped to these safe limits.
- **Workouts tab**: your week as an **orbit** of seven days around today's workout: done days light up (🏆 for PRs), skipped days are flagged, rest days are dashed and today pulses. Tap any day to see what you did, what's planned, log a missed day, or get rest-day tips. The coach block, plan editing, starting strength and the live workout all live here too.
- **Fits each person's week**: rest one day or four, the plan adapts. Weekly sets per muscle are kept in a sensible range (fewer training days means more sets per session), recovery weeks come round more often the fewer rest days you take (every 5 weeks at 6+ days, 6 at 4–5, 8 at 3 or fewer), and the AI coach sees your schedule and how recently each muscle was trained.
- **Profile that shows off your progress**:
  - Your picture: upload a photo (shrunk to a tiny square on the device) or pick one of 12 goofy built-in characters.
  - Level and rank (Rookie → Iron → Bronze → Silver → Gold → Platinum → Diamond → Legend) from XP earned by workouts, sets, PRs and streaks.
  - Current and best week streak, total workouts, PRs, and total weight lifted with a fun comparison ("≈ 2 blue whales").
  - Trophy case of your best lifts (estimated max, best set, how much it's gone up) with your latest PR in the spotlight, plus your big-3 total.
  - 12 badges with progress bars for the locked ones, and a 12-week consistency heat grid.
  - Body-weight tracking: weigh-ins, a trend chart with an optional goal line, a 7-day average, 30-day change and a weekly rate judged against your goal. Settings live in tidy collapsible sections.
- **Cardio, any day**: a tap-only cardio log on the Workouts screen and inside a live workout. Pick the type (incline walk, run, bike, stairs, elliptical, rower), tap the minutes and log it. It remembers your usual so daily cardio is one tap, works on rest days, and tracks a day streak and weekly minutes on your profile. It's kept separate from lifting, so it never changes your weights.
- **Practice run**: under Start on Home. It runs a full workout (sets, calibration, finish and summary) behind a "nothing will be saved" banner, then throws it all away: no workout logged, no PRs, next weights unchanged. Notes and cardio are switched off during practice.
- **History & charts** (in Workouts): estimated 1-rep max chart per lift, top lifts and full history.
- **Multiple profiles** on one device, lb or kg, and JSON backup/import (the API key is never included in backups).

## Running it

No build step. The 3D scan is a JavaScript module, so serve the folder rather than opening the file directly:

```sh
python3 -m http.server 8000
```

### Sharing with friends (free hosting)

Turn on **GitHub Pages** for this repo (Settings → Pages → deploy from branch, root folder). Everyone gets a link they can open on their phone and "Add to Home Screen".

Inside the Claude viewer, each signed-in person's profile is saved to a private store on their own Claude account (the artifact `db` capability under `data/users/<id>/`), so it survives reloads and follows them across devices; browser storage is a fast local copy. Anywhere else (e.g. GitHub Pages) data lives in the browser only. **Profile → Backup & move devices** copies or restores everything as text. The AI key is never synced or backed up.

## Files

- `index.html`: page shell and navigation
- `styles.css`: dark theme and layout
- `app.js`: state, splits, progression engine, coach blocks, muscle mapping, views and events
- `body3d.js`: the 3D body scan (Three.js)
- `assets/body.bin`: the body mesh with per-vertex muscle tags (4 mm detail, about 150k vertices), generated by `node tools/build-body.mjs` (set `BODY_H` for a coarser or finer grid). Hosts that only serve text can use `gzip -9 -n -c assets/body.bin | base64 -w0 > assets/body.gz.txt`; the page unpacks it in the browser
- `tools/build-body.mjs`: sculpts the figure from blended shapes and meshes it with surface nets
- `vendor/three.module.min.js`: Three.js r160 (MIT, see `vendor/three.LICENSE`)
- `vendor/anthropic-sdk.min.mjs`: the Anthropic TypeScript SDK 1.1.0 bundled for the browser (Apache-2.0, see `vendor/anthropic-sdk.LICENSE`); only loaded when the AI coach is on
