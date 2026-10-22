# PPL Tracker

A simple, mobile-friendly push / pull / legs workout tracker that tells you when it's time to go for a new weight.

## What it does

- **3D weekly body scan** on the home screen: a holographic figure in a T-pose that slowly spins non-stop over falling Matrix-style code. Every muscle is its own shape: grey if you haven't trained it this week, green once you have (brighter the closer you are to your weekly goal). Drag to give it an extra spin, or tap a muscle to see how many sessions and sets it's had and when your next chance to train it is. The goal adapts to your cycle: 6 training days means every muscle should be hit twice a week, 3–5 days means once.
- **Fits your schedule**: pick the days you can train. Miss a day and the rotation just picks up where you left off (Push → Pull → Legs).
- **Tells you what to lift**: every exercise has a rep range (e.g. 3 × 6–10). The app uses *double progression*:
  - Hit the top of the range on every set → **add weight** next time.
  - Stuck at the same weight for 3+ sessions but still hitting your minimum reps → **go for the next weight this week**.
  - Stuck for 3+ sessions and missing reps → **drop ~10% and build back up**, or swap to a variation.
  - Otherwise → keep the weight and beat last time's reps.
- **"Go for it this week"** list on the home screen showing every lift that's due for a jump.
- **Workout logging** with pre-filled target weights, a rest timer, and PR detection.
- **Progress**: estimated 1-rep max chart per lift, your top lifts, full history.
- **Customize your plan**: add, remove, reorder or swap exercises (with suggested alternatives), and change sets, reps and weight jumps.
- **Multiple profiles** on one device, a dark theme, lb or kg, and JSON backup/import.

## Running it

No build step. The 3D scan is a JavaScript module, so serve the folder rather than opening the file directly:

```sh
python3 -m http.server 8000
```

### Sharing with friends (free hosting)

Turn on **GitHub Pages** for this repo (Settings → Pages → deploy from branch, root folder). Everyone gets a link they can open on their phone and "Add to Home Screen".

Data is stored in each person's own browser (`localStorage`). Use **Me → Export backup** to save it or move it to another device.

## Files

- `index.html`: page shell and navigation
- `styles.css`: dark theme and layout
- `app.js`: state, progression engine, muscle mapping, views and event handling
- `body3d.js`: the 3D body scan (Three.js)
- `vendor/three.module.min.js`: Three.js r160 (MIT, see `vendor/three.LICENSE`)
