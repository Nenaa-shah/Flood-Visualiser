# 3D Flood Risk Visualiser

An interactive 3D map that shows how flooding could affect an area. Search for a real place or use the sample map, raise the water, run storms, and see which buildings and roads go under. Built with plain JavaScript and [Three.js](https://threejs.org/), with no build step.

**Live demo:** https://nenaa-shah.github.io/Flood-Visualiser/

![Flood Risk Visualiser with flooded buildings highlighted](screenshot.png)

## Features

**Places and views**
- Load a place by city name, latitude and longitude, or by picking an area on a map (or use the sample map).
- Show the terrain as height colours, a satellite photo or a street map.
- Night view, colour-blind-safe colours, camera presets and a first-person walk mode.

**Flooding**
- Set the water level with a slider or choose Light rain, Heavy rain or Extreme storm.
- Flow mode: water has to reach a place from the map edge, so a low area behind a ridge stays dry until the water spills over.
- Flowing water simulation: rain and a river feed water that runs downhill, pools and spreads over time.
- Storm timeline that plays a storm hour by hour, using sample storms or real rainfall (forecast or a past date).

**Risk**
- Buildings are rated minor, serious or severe. Schools and hospitals count as critical facilities.
- Estimates of people at risk and a list of the most vulnerable buildings.
- Click a building to see its risk, people and evacuation route.

**Compare and report**
- Compare two situations with a sliding divider, and save snapshots.
- Save a picture, copy a share link, or download a CSV or HTML report.

## How to use it

1. Open the live demo.
2. Search for a city (for example *Mumbai* or *Chennai*), or stay on the sample map.
3. Move the water level slider or pick a scenario.
4. Click a building for details.

Drag to orbit, scroll to zoom and right-drag to pan. In walk mode, use W A S D or the arrow keys, Shift to run and Esc to leave.

## Run it locally

The app loads an image file, so it must be served over HTTP. Double-clicking `index.html` will not work.

- **VS Code:** install *Live Server*, right-click `index.html` and choose *Open with Live Server*.
- **Python:** run `python3 -m http.server` in this folder and open http://localhost:8000.

You need an internet connection.

## How it works

| Part | Idea |
|---|---|
| Terrain | A grid of triangles whose vertices are raised using elevation data. |
| Flow mode | A flood fill starts at the map edge and spreads to lower neighbouring cells. |
| Simulation | A simplified shallow-water model moves water between grid cells. |
| Risk | Share of a building's height under water: under 30% minor, 30 to 70% serious, 70% or more severe. |
| Storm timeline | Each mm of rain raises the water 0.05 m, and 6% of the rise drains away each hour. |

## Data sources

No API keys are needed.

| Data | Source |
|---|---|
| Elevation | [Terrain Tiles on AWS Open Data](https://registry.opendata.aws/terrain-tiles) |
| Buildings and roads | [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, through the Overpass API |
| City search | Nominatim (OpenStreetMap) |
| Rainfall | [Open-Meteo](https://open-meteo.com/) (CC BY 4.0) |
| Satellite imagery | Esri World Imagery |
| Map picker | [Leaflet](https://leafletjs.com/) with OpenStreetMap tiles |

## Limitations

- This is a learning project. **Do not use it for real flood or evacuation decisions.**
- Scenario water levels and the rainfall-to-water-level rule are assumptions, not forecasts.
- People numbers are rough estimates based on building type.
- Drainage systems and flood defences are not modelled in detail.
- Results depend on how complete and accurate the map and elevation data are.

## Project files

```
index.html       the whole app
heightmap.png    sample elevation map
screenshot.png   image used in this README
STAGES.md        how the project was built, step by step
```
