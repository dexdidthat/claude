# PPL Tracker

A simple, mobile-friendly push / pull / legs workout tracker that tells you when it's time to go for a new weight.

## What it does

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
- **Diet**: calorie and macro targets (Mifflin-St Jeor) for cutting, maintaining or building, plus a quick daily protein and calorie tracker.
- **Multiple profiles** on one device, light and dark mode, lb or kg, and JSON backup/import.

## Running it

No build step and no dependencies. Open `index.html` in a browser, or serve the folder:

```sh
python3 -m http.server 8000
```

### Sharing with friends (free hosting)

Turn on **GitHub Pages** for this repo (Settings → Pages → deploy from branch, root folder). Everyone gets a link they can open on their phone and "Add to Home Screen".

Data is stored in each person's own browser (`localStorage`). Use **Me → Export backup** to save it or move it to another device.

## Files

- `index.html`: page shell and navigation
- `styles.css`: theme (auto light/dark) and layout
- `app.js`: state, progression engine, views and event handling
