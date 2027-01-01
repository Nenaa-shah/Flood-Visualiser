# 3D Flood Risk Visualiser

An interactive 3D scene that shows how flooding could affect an area. Raise the water, run rainfall scenarios, and see which buildings and roads go under and which locations are most vulnerable. Built with plain JavaScript and [Three.js](https://threejs.org/), with no build step.

![Heavy rain scenario with flooded buildings highlighted](screenshot.png)

**Live demo:** https://YOUR-USERNAME.github.io/YOUR-REPO/ (replace after you publish it, see [Deploy](#deploy-on-github-pages))

## What it does

- **Terrain from a heightmap image.** A grayscale picture becomes a 3D landscape, scaled to real metres.
- **Rising water.** Drag the slider, or press a scenario button and the water eases up to that level.
- **Flow mode.** Water has to reach a place from the map edge. A low bowl behind a ridge stays dry until the water spills over its rim. Turn flow mode off to see the simple "everything below the level floods" version.
- **Building types and risk levels.** Houses, shops, schools and hospitals. Schools and hospitals count as critical facilities. Each flooded building is rated minor, serious or severe by how much of its height is under water.
- **Roads.** The road is a chain of small tiles, and each tile floods separately.
- **Scenario comparison.** A table compares light rain, heavy rain and an extreme storm side by side.
- **Vulnerable locations.** The lowest-lying buildings are ranked, and numbered pins mark the top three.
- **Risk you can see.** Flooded buildings get a coloured outline and a badge with one, two or three waves, drawn on top of the water so they stay readable.
- **Visuals.** A tabletop-model look: soft shadows, contour lines, soil layers, roads that follow the ground, water coloured by depth, and storm and night lighting. Slower computers automatically get fewer pixels, then no shadows.
- **Shelters.** Shows who can reach a shelter by dry road, which shelters fill up or flood, and why leaving early matters.
- **Drainage.** Add storm drains with a limited capacity, block them, and see how much worse each storm gets.
- **Check against a real flood.** Compares the model with the Venice flood of November 2019.
- **Reports.** Download a CSV, or an HTML report with a screenshot that you can print to PDF.

## Run it locally

The page loads an image file, so it must be served over HTTP. Opening `index.html` by double-clicking will not work.

- **VS Code:** install the *Live Server* extension, then right-click `index.html` and choose *Open with Live Server*.
- **Or with Python:** run `python3 serve.py` in this folder and open http://localhost:8000. (Plain `python3 -m http.server` can drop files, because the app asks for about 40 at once.)

You need an internet connection, because Three.js is loaded from a CDN.

## Use your own map

1. Make a square grayscale heightmap (white is high, black is low). [Tangram Heightmapper](https://tangrams.github.io/heightmapper/) can export one from real elevation data.
2. Save it next to `index.html` and set `SAMPLE_URL` and `SAMPLE_GRID` (points per side) in `js/config.js`.
3. In `js/data/sample-map.js`, set the lowest and highest elevation, `widthM` (how wide the map is in metres), `exaggeration` and the road.
4. Edit `BUILDING_SPOTS` and `SAMPLE_SCENARIOS` in `js/config.js`.

Or skip all that: open **Place** in the app and search for a real city.

## How it works

| Part | Idea |
|---|---|
| Terrain | A flat grid of triangles. Each vertex is moved up by the height from the image, then coloured by elevation. |
| Water | A flat plane with a vertex shader (waves) and a fragment shader (ripples, glints, shore foam). One small texture says where water is, another holds the ground height, so the shader knows the depth. The flowing water uses the same look. |
| Shadows | Nothing that casts a shadow moves, so the shadow map is drawn once per map instead of every frame. |
| Flooding | (See [FLOOD-LOGIC.md](FLOOD-LOGIC.md) for the full explanation.) A flood fill starts at map-edge cells below the water level and spreads to lower neighbours. |
| Risk | Share of a building's real height, in metres, under water: under 30 % minor, 30 to 70 % serious, 70 % or more severe. Vertical exaggeration only changes how the map is drawn, never the rating. Sample buildings use typical heights (`defaultHeightM`) and are drawn larger than life. |
| Units | The scene has its own units. `metresToWorld` and `worldToMetres` convert, so everything you read is in metres. |

## Limitations

- This is a learning project, not a flood forecast. **Do not use it for real decisions.**
- Checked against the Venice flood of 2019, it does badly: about 11 % of streets flood, when 85 to 87 % of the centre really did. The free height data is about 3 m too high there.
- The sample terrain is generated, and the link between rainfall and water level is an assumption.
- Storm drains are one capacity and one blocked share for the whole map, and the water they take vanishes. Real drains back up when the river is high. Individual pipes, flood walls and buildings that block water are not modelled.
- Shelters on the sample map are made up. In real places, schools are only possible shelters and the number of places is an estimate.
- A building is checked at its centre point only.
- The sample heightmap is 8-bit, so it has only 256 height steps.

## Project files

```
index.html        the page
serve.py          starts the app on your computer
css/style.css     how the panel looks
js/config.js      settings you may want to change
js/state.js       everything that changes while the app runs
js/main.js        starts the app and runs the animation
js/logic/         the flood logic: no drawing, covered by tests
js/scene/         the 3D model: land, water, buildings, roads, weather
js/data/          the sample map, real places and real rainfall
js/ui/            the panel, timeline, walk mode, comparing and reports
tests/            automatic tests
FLOOD-LOGIC.md    how the flood logic works, in plain words
```

## Tests

You need [Node.js](https://nodejs.org/) 22 or newer. There is nothing to install.

```bash
npm test
```

The tests check the flood fill, risk ratings, water simulation, storms, evacuation routes, shelters, drainage, place data and the Venice comparison against known answers.

## Deploy on GitHub Pages

1. Put everything in this folder at the top level of your repository (or note the folder name, which becomes part of the URL).
2. On GitHub, open **Settings**, then **Pages**.
3. Under **Build and deployment**, set **Source** to *Deploy from a branch*, choose your `main` branch and the `/ (root)` folder, then **Save**.
4. After a minute or two the site is live at `https://YOUR-USERNAME.github.io/YOUR-REPO/`. Put that link at the top of this README.

## Ideas for next

- Surveyed ground heights for one city, to repeat the Venice check with better data
- Drains that back up when the river is high

## Credits

Built with [Three.js](https://threejs.org/). Heightmap tips use [Tangram Heightmapper](https://tangrams.github.io/heightmapper/).
