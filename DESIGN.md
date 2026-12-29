# Stage 26: crafted model visuals

**Why:** the app works, but risk colours turn purple under water, nothing casts a shadow, water has no depth, roads look like loose steps, and the key controls are below the fold.

**Goal:** a polished tabletop-model look that explains flood risk at a glance.
**Not changing:** flood calculations, results, data sources, existing features and control ids. One page, no build step. Stage 25's app stays as it is.

## Approaches
- **Crafted model (chosen):** clean shapes and soft light. Fits the cut-out block and keeps risk colours clear.
- Realistic: more dramatic, but simple buildings look out of place and risk colours are harder to read.
- Scene only: leaves the panel three screens tall.

## Design
- **Light:** soft shadows, warm sun, hazy horizon, moodier storm and night.
- **Water:** colour by depth, fine ripples, soft shore foam, solid sides at the block edge. Same look for flowing water.
- **Land:** richer height colours, rocky steep slopes, soil layers on the cut sides.
- **Buildings and roads:** daytime windows, neater roofs, varied trees, continuous roads that follow the ground. Flooded buildings get a bright outline and marker visible through water.
- **Panel:** scenarios, water level and current risk first; the rest in fold-out sections. Works on phones.
- **Slower devices:** shadows and pixel density drop automatically.

## Added afterwards
- **Risk ratings use real metres.** Before, stretching the map changed the ratings. This is the one place stage 26's results differ from stage 25: severity only, not which buildings flood.
