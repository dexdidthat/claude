# Sublevel B7

A 3D home for all the projects. You step into an elevator in a dark lobby, the doors close, it rides down to B7, and the doors open on an office floor where every project has a desk and a worker who never stops typing. Click a desk to walk over and read that project's file.

## Add a project

Add an entry to `projects.js`. A new worker sits down at the next desk with your colour on their tie, your project's name on the desk plaque and your project's lines scrolling on their monitor. There is always at least one empty desk; when the last one fills, a new pod of four appears.

Entries marked `draft: true` show a note that the text is still a placeholder. The Daily Game, Trading Bots and YouTube Shorts Maker entries are drafts: write their real descriptions and add links.

## Getting around

- Drag to look around. Click the floor, or use WASD and the arrow keys, to walk.
- Click a desk to read its file. Previous and Next move between desks; Esc steps back.
- **Directory** lists every project and takes you straight to its desk.
- Link to a desk with its id: `office/#trading-bots` opens on that desk and skips the elevator.
- **Skip the elevator** on the first screen goes straight to the floor.

## Running it

No build step. Serve the folder (`python3 -m http.server` from the repo root, then open `/office/`). Three.js r160 loads from jsDelivr. All sound (elevator hum, doors, ding, keyboards) is made in the browser with Web Audio, so there are no audio files.

## Files

- `index.html`: the first screen, the badge, the directory and the project file
- `style.css`: the interface
- `main.js`: the elevator, lobby, office, workers, monitors, sound and controls
- `projects.js`: the list of projects (the only file you need to edit)
