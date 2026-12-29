# Flood Risk Visualiser: every stage

This project was built one step at a time. Each stage below links to the code as it was in that commit.

| Stage | Commit | What it adds |
|---|---|---|
| 1 | [`d1557f3`](https://github.com/Nenaa-shah/Flood-Visualiser/tree/d1557f3) | A spinning cube: scene, camera, renderer, animation loop |
| 2 | [`b357d1e`](https://github.com/Nenaa-shah/Flood-Visualiser/tree/b357d1e) | A wireframe grid with sine-wave hills: vertices and triangles |
| 3 | [`b3fbe2c`](https://github.com/Nenaa-shah/Flood-Visualiser/tree/b3fbe2c) | Terrain from a grid of heights, with lights and shading |
| 4 | [`f85a84a`](https://github.com/Nenaa-shah/Flood-Visualiser/tree/f85a84a) | Height colours and mouse controls (OrbitControls) |
| 5 | [`beecaa8`](https://github.com/Nenaa-shah/Flood-Visualiser/tree/beecaa8) | Buildings and a road placed on the terrain |
| 6 | [`940632d`](https://github.com/Nenaa-shah/Flood-Visualiser/tree/940632d) | A see-through water plane and a water-level slider |
| 7 | [`b8f7938`](https://github.com/Nenaa-shah/Flood-Visualiser/tree/b8f7938) | Buildings and road tiles turn red when flooded |
| 8 | [`9c0ed87`](https://github.com/Nenaa-shah/Flood-Visualiser/tree/9c0ed87) | Rainfall scenarios, a comparison table and a vulnerable-buildings list |
| 9 | [`a418a92`](https://github.com/Nenaa-shah/Flood-Visualiser/tree/a418a92) | Wavy water drawn with a custom shader |
| 10 | [`ebb2bef`](https://github.com/Nenaa-shah/Flood-Visualiser/tree/ebb2bef) | Terrain loaded from a heightmap image; the app moves to `index.html` |
| 11 | [`9e96986`](https://github.com/Nenaa-shah/Flood-Visualiser/tree/9e96986) | Elevations in real-world metres, with scale settings |
| 12 | [`898f580`](https://github.com/Nenaa-shah/Flood-Visualiser/tree/898f580) | Building types, risk levels and critical facilities |
| 13 | [`a09df22`](https://github.com/Nenaa-shah/Flood-Visualiser/tree/a09df22) | Flow mode: water must reach a place from the map edge |
| 14 | [`9286d17`](https://github.com/Nenaa-shah/Flood-Visualiser/tree/9286d17) | Solid terrain sides, coloured land, building details and trees |
| 15 | [`6f1d04a`](https://github.com/Nenaa-shah/Flood-Visualiser/tree/6f1d04a) | Storm sky and falling rain |
| 16 | [`186f03e`](https://github.com/Nenaa-shah/Flood-Visualiser/tree/186f03e) | README and screenshot |
| 17 | [`93945a3`](https://github.com/Nenaa-shah/Flood-Visualiser/tree/93945a3) | CSV download and printable HTML report |
| 18 | [`2948a3d`](https://github.com/Nenaa-shah/Flood-Visualiser/tree/2948a3d) | Live demo link and GitHub Pages steps in the README |
| 19 | [`d905cf8`](https://github.com/Nenaa-shah/Flood-Visualiser/tree/d905cf8) | Real places: load any area by latitude and longitude, using real elevation and OpenStreetMap data |
| 20 | [`dfb08a6`](https://github.com/Nenaa-shah/Flood-Visualiser/tree/dfb08a6) | City name search, night view, colour-blind-safe colours and camera presets |
| 21 | [`419c144`](https://github.com/Nenaa-shah/Flood-Visualiser/tree/419c144) | Walk mode, storm timeline, real rainfall data, evacuation routes and people estimates |
| 22 | [`8ed5937`](https://github.com/Nenaa-shah/Flood-Visualiser/tree/8ed5937) | Pick an area on a map, and a flowing-water simulation with a river inflow |
| 23 | [`d0c1aa8`](https://github.com/Nenaa-shah/Flood-Visualiser/tree/d0c1aa8) | Satellite and street map surfaces, more real buildings and a true-size option |
| 24 | [`41d0ea2`](https://github.com/Nenaa-shah/Flood-Visualiser/tree/41d0ea2) | Compare two situations, save snapshots and pictures, and copy a share link |

The latest version on the `main` branch is the finished project.

## How to run an earlier stage

1. Open the stage's commit link and download the code file.
2. **Stages 1 to 9:** the code is a single file named after the stage, such as `spinning cube`. Add `.html` to the end of the name and open it in a browser.
3. **Stage 10 onwards:** keep `index.html` and `heightmap.png` in the same folder and serve it with VS Code Live Server or `python3 -m http.server`.

You need an internet connection for every stage.
