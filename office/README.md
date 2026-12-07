# Sublevel B7

A 3D home for all the projects. You step into an elevator in a dark lobby, the doors close, it rides down to B7, and the doors open on an office floor where every project has a desk and a worker who never stops typing. Click a desk to walk over and read that project's file.

## Clocking in

The floor is locked. Before the elevator you stand at a timekeeper on the wall: drag your badge up to the reader (or tap it, or press Enter), it reads the badge, and then asks for your clock-in code. Get it right and the light goes green, it prints the time you clocked in, and the elevator is yours. Three wrong codes lock the reader for a while, and the lockout doubles each time after that.

The code is not a check in the page that someone could skip. Every project, link and screenshot is sealed in `vault.json` with AES-256, and the code is the key (PBKDF2-SHA256, 600,000 rounds). Without the code the site is an empty elevator: the page holds no project names, no links and no pictures. The code ignores capital letters and spaces at the ends.

- **Keep me clocked in on this device** saves the key in this browser, so after that the badge alone opens the door. Leave it off on any computer that isn't yours.
- **Clock out** (top right, once you're inside) forgets the saved key and sends you back to the door.
- Use a long code (four or more random words). Anyone can download `vault.json` and guess at it offline, so a short code can be found.

### After you change a project, or to change the code

`projects.js` and `shots/` are the source; the site only reads `vault.json`. After editing them, seal it again:

```
B7_CODE='your clock-in code' node office/tools/seal.mjs
```

Give a new code here to change it. Everyone, including you on other devices, then needs the new code once.

Never host `projects.js` or `shots/` with the site: they are the unsealed copy. The hosted site needs only `index.html`, `style.css`, `door.js`, `main.js`, `textures.js` and `vault.json`.

## Add a project

Add an entry to `projects.js`, then seal it again (above). A new worker sits down at the next desk with your colour on their tie, your project's name on the desk plaque and your project's lines scrolling on their monitor. There is always at least one empty desk; when the last one fills, a new pod of four appears.

Entries marked `draft: true` show a note that the text is still a placeholder. The YouTube Shorts Maker entry is still a draft: write its real description and add links.

### Real screenshots on the monitors

Put screenshots of a project in `shots/` and list them in that project's `shots`. The worker's monitor flips between the screenshots and the typing, the file shows them in a strip at the top, and when you're sitting at the desk the monitor runs through them one after another. Phone screenshots (tall) and wide game shots both fit. The first link in `links` is the project's open button, so point it at the live project (for example its claude.ai artifact link).

What's there now: Muscle Man's Home, Workouts and live-workout screens (taken from the current app) and six Party Night minigame cards (taken from the Party Night artifact).

## Getting around

- Drag to look around. Click the floor, or use WASD and the arrow keys, to walk.
- Click a desk to read its file. Previous and Next move between desks; Esc steps back.
- **Directory** lists every project and takes you straight to its desk.
- Link to a desk with its id: `office/#party-night` opens on that desk and skips the elevator, once you've clocked in.
- **Skip the elevator** on the first screen goes straight to the floor.

## Running it

No build step. Serve the folder (`python3 -m http.server` from the repo root, then open `/office/`). Three.js r160 and its post-processing add-ons load from jsDelivr. If the frame rate drops, the floor turns off ambient occlusion first, then lowers the resolution, then turns off bloom. All sound (elevator hum, doors, ding, keyboards) is made in the browser with Web Audio, so there are no audio files.

## Files

- `index.html`: the clock-in door, the first screen, the directory and the project file
- `door.js`: the badge reader, the code, and opening the vault
- `vault.json`: the sealed projects (what the site reads)
- `tools/seal.mjs`: seals `projects.js` and `shots/` into `vault.json`
- `style.css`: the interface
- `main.js`: the elevator, lobby, office, workers, monitors, sound, controls and the post-processing (ambient occlusion, bloom, film grade)
- `textures.js`: every surface texture (carpet tiles, plaster, ceiling tiles, laminate, cubicle fabric, CRT plastic, brushed steel, rubber, marble, walnut, cloth, hair), made from noise in the browser
- `shots/`: screenshots of the projects
- `projects.js`: the list of projects and your badge (edit this, then seal)
