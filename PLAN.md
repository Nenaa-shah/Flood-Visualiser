# Stage 26 build plan

**Goal:** the crafted model look in `DESIGN.md`. **Architecture:** edit `index.html` only; Three.js 0.160, no new dependencies.
**Constraint:** every existing control id, URL parameter and flood result stays identical to stage 25.

1. **Light and sky:** static shadow map (redrawn only when a map is built), hemisphere light, hazy sky, floor shadow, plinth, automatic quality drop.
2. **Land, buildings, trees, roads:** smooth land with contours and rock; soil layers; new roofs and day/night windows; road ribbon coloured from the existing `roadTiles`.
3. **Water and markers:** one shared water shader for both modes, depth from a ground-height texture, side walls at the block edge; risk outline, tint and badges drawn after the water.
4. **Panel:** scenarios, level and risk first; the rest in `<details>`; bottom sheet under 700 px.
5. **Checks:** stage 25 and 26 give identical scenario table, ranking, comparison table and CSV; no console errors.

## Review focus
- Flood results differ from stage 25 -> compare text output of both.
- Compare mode paints two states per frame -> outlines, badges, roads and side walls must match each half.
- Changing exaggeration or map -> shadows and badges rebuild.
- Real places with sea, dense buildings and thin roads -> load one.
- Phone width -> scene stays visible above the panel.
