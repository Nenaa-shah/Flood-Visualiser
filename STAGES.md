# Flood Risk Visualiser: every stage

Each folder is a complete, runnable version of the project at that stage. Later folders contain everything the earlier ones do, plus one new idea.

| Stage | Folder | What it adds |
|---|---|---|
| 1 | `01-spinning-cube` | A spinning cube: scene, camera, renderer, animation loop |
| 2 | `02-bumpy-terrain` | A wireframe grid with sine-wave hills: vertices and triangles |
| 3 | `03-elevation-and-lighting` | Terrain from an 8x8 array of heights, with lights and shading |
| 4 | `04-colours-and-orbit-controls` | Height colours and mouse controls (OrbitControls, import map) |
| 5 | `05-buildings-and-roads` | Buildings and a road placed on the terrain (getHeight) |
| 6 | `06-rising-water` | A see-through water plane and a water-level slider |
| 7 | `07-flooded-highlights` | Buildings and road tiles turn red when flooded, with counters |
| 8 | `08-scenarios-and-vulnerable` | Rainfall scenario buttons, a comparison table, a vulnerable-buildings list |
| 9 | `09-shader-water` | Wavy water with a custom shader (waves, light, glints, fresnel) |
| 10 | `10-heightmap-image` | Terrain loaded from a 64x64 heightmap image |
| 11 | `11-real-world-units` | Elevations in metres, scale settings, water level shown in metres |
| 12 | `12-building-types-and-risk` | House/shop/school/hospital, depth-based risk levels, critical facilities |
| 13 | `13-flow-mode` | Connected flooding: water must reach a place from the map edge |
| 14 | `14-solid-terrain-and-scenery` | Terrain skirt, building roofs and details, trees, tri-colour land |
| 15 | `15-rain-and-sky` | Storm sky that darkens, falling rain that scales with the scenario |
| 16 | `16-readme` | Same app, plus README.md and a screenshot |
| 17 | `17-github-pages` | README now includes deploy steps for a live demo |
| 18 | `18-export-report` | CSV download and a printable HTML report: the finished project |

## How to run a stage

1. Open the stage's folder in VS Code (**File, Open Folder**).
2. Right-click `index.html` and choose **Open with Live Server**.

Each page loads Three.js from the internet, so you need to be online. Stages 10 and up also load `heightmap.png`, so they must be served (Live Server or GitHub Pages), not opened by double-clicking.

## Notes

- Stages 1 to 9 use a hand-typed 8 by 8 grid of heights. Stages 10 and 11 read it from the original sample heightmap.
- Stages 12 and up use a new sample heightmap (it adds a bowl on the hillside, which is what makes flow mode in stage 13 interesting) and 10 buildings of four types.
- Stage 12 shows the simple model, where water rises evenly everywhere. Stage 13 adds flow mode. Compare the two to see the difference.
- Stage 16 is the same app as stage 15, plus a README and screenshot. Stage 17 adds deploy steps to the README (no code change). Stage 18 adds the CSV and report export.
- Comments in the later files are numbered sections, so you can compare stage N with stage N+1 and find exactly what changed.
