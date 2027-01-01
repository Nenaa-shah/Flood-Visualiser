# How the flood logic works

A guide for explaining the project out loud. All numbers come from the sample map.

## The 30-second version

> The land is a grid of heights. For a given water level, I start at the edge of the map and let water spread to any neighbouring cell that is lower than the level. A building floods when water reaches the cell it stands on. Its risk is how much of its height is under water. There is also a second mode, a simulation, where rain and a river add water and it flows downhill over time.

## 1. Which land is under water?

File: `js/logic/flood.js`, function `computeWet`.

1. Look at every cell on the map edge. If it is lower than the water level, mark it wet and put it on a list.
2. Take a cell off the list. Check its four neighbours (up, down, left, right).
3. Mark each neighbour that is lower than the level and not wet yet, and put it on the list too.
4. Stop when the list is empty.

This is called a **flood fill**. Each cell is marked at most once, so it stays fast.

**Best example: House 3.** It sits in a bowl on the hillside, with its ground at 27.4 m.

| | Floods at |
|---|---|
| Simple rule, "everything below the level is wet" | 27.5 m |
| Flow mode, water has to get there | 53 m |

In heavy rain (50 m) House 3 stays dry although the water level is far above its floor, because the rim of the bowl is higher. In the extreme storm (75 m) the water spills over. **To demonstrate it:** choose Heavy rain, then switch Flow mode off under *Flood model*.

## 2. How bad is it for a building?

Same file, function `riskFromDepth`.

`share = water depth ÷ building height`

| Share under water | Risk |
|---|---|
| none | Safe |
| under 30 % | Minor |
| 30 % to under 70 % | Serious |
| 70 % or more | Severe |

**Example: the hospital in light rain.** Ground 23.7 m, water 25 m, so 1.3 m deep. It is 18 m tall: 1.3 ÷ 18 = 7 %, which is minor.

Everything is in real metres, so stretching the map with *Vertical exaggeration* never changes a rating.

## 3. How does a storm play out?

File: `js/logic/storm.js`, function `simulateRise`.

Think of a bath with the tap on and the plug slightly open. Each step, rain adds water and 6 % of it per hour runs off by itself. The water keeps rising after the heaviest rain, and falls once running off beats raining. Storm drains are extra: see section 7.

## 4. The flowing water simulation

File: `js/logic/simulation.js`, class `FloodSim`. Each cell stores its water depth. Every step:

1. **Flow.** Between two neighbours, water speeds up towards the lower *water surface*, and friction slows it down.
2. **Limit.** A cell cannot give away more water than it has.
3. **Update.** New depth = old depth + water in − water out + rain − soaking into the ground (3 mm an hour) − storm drains, if they are switched on.
4. **River.** The river adds its water at one spot.

It is a simple **shallow-water model**, based on the idea behind a research model called LISFLOOD-FP. The time step gets shorter as water gets deeper, because waves travel faster in deep water and must not skip over a cell.

## 5. Evacuation routes

File: `js/logic/routes.js`. The road is a chain of tiles.

- **Way out now:** the shortest path to the map edge or safe ground that uses no flooded tile (Dijkstra's algorithm).
- **When the last way out is cut:** a route is only as good as its lowest tile, so it finds the route whose lowest tile floods last.

## 6. Shelters

File: `js/logic/shelters.js`, function `planEvacuation`. In the app: *Shelters*.

The question is: **if everyone whose building will flood left right now, who would reach a shelter?**

1. Pick a scenario. Everyone in a building that floods in it needs a place.
2. A shelter only counts if it stays dry in that scenario.
3. From each shelter, find the shortest dry road to everywhere (Dijkstra's algorithm again).
4. Take the closest building and shelter first and fill the places, then the next closest, until each shelter is full.

Everyone ends up in one of four groups: they reach a shelter, the shelters are full, flooded roads cut them off, or no mapped road leads to an open shelter.

**Best example: leaving early, in heavy rain.**

| People leave | Reach a shelter (of about 470) |
|---|---|
| Before the water rises | about 270 |
| When it is halfway up (25 m) | about 22 |
| At its highest (50 m) | about 9 |

The shelters are just as dry and just as empty in all three rows. Only the roads change. The other 200 people are at the school, which is too far from the only mapped road.

**To demonstrate it:** open *Shelters*, keep Heavy rain, and drag the water level up slowly. Then plan for the Extreme storm: the village hall floods, its sign turns grey, and the hill hall has room for only 150.

**What to be careful about:**

- On the sample map both halls and their sizes are made up.
- In real places, "listed" shelters come from OpenStreetMap, which has very few. Other schools are only possible shelters.
- The number of places is an estimate: ground-floor area divided by 3.5 m² a person (the Sphere minimum for emergency shelter), or 300 if the outline is not mapped.
- It assumes everyone leaves at once and can travel. There is no traffic, walking speed or time.
- Nearest first is simple and fair, but it is not always the plan that saves the most people.

## 7. Drainage

File: `js/logic/drainage.js`. In the app: *Drainage*. It starts switched off.

A drain can only carry so much rain an hour. Rain up to that amount disappears down the drain. Anything more stays on the surface and adds to the flood.

`what the drains take = capacity × (1 − share blocked)`

**Best example: heavy rain, 150 mm in total.** The heaviest hour brings 13.2 mm.

| Drains (18 mm an hour when clean) | They can take | Highest water | Buildings flooded |
|---|---|---|---|
| None | 0 mm | 50 m | 7 |
| 75 % blocked | 4.5 mm | 26.8 m | 4 |
| 50 % blocked | 9 mm | 9.5 m | 0 |
| Clean | 18 mm | 0 m | 0 |

**The point to make:** how hard it rains in one hour matters more than how much falls in total. The extreme storm reaches 26.5 mm in its heaviest hour, so even clean drains are full for 8 hours.

**To demonstrate it:** open *Drainage*, tick *Add storm drains*, and drag *Blocked* from 0 to 100 %. In the *Storm timeline* graph, the purple part of each bar is rain that cannot get in.

**Where the numbers come from:** 18 mm an hour is the default that [England's surface water flood maps](https://www.gov.uk/government/publications/flood-risk-maps-for-surface-water-how-to-use-the-map/risk-of-flooding-from-surface-water-understanding-and-using-the-map) use for built-up land, with 13 to 25 where local facts are known. The blocked share is yours to choose.

**What to be careful about:**

- The scenario level (50 m for heavy rain) is the flood *without* drains. The app works out the storm for that level first, then adds the drains.
- It probably makes drains look too good. Drained water vanishes, but real drains empty into a river, and when the river is high they back up.
- The storm rain is spread over a day or more. A real cloudburst drops much more in one hour, and drains cope far worse.
- There is no map of pipes. Every drain is equally big and equally blocked. In the simulation, only land within 250 m of a road or building has drains, which is my assumption.
- Drains do nothing about the sea, so they do not change the Venice check.

## 8. Checking it against a real flood

File: `js/logic/past-flood.js`. In the app: *Check against a real flood*.

On 12 November 2019 the sea at Venice rose to 189 cm. The app sets its water to that level and counts how many street points go under.

| | Under water at the peak |
|---|---|
| Real, historic centre | 85 to 87 % |
| This model, streets of the historic centre | about 11 % |

**The model gets it badly wrong, and the reason is the useful part.** The free height data comes from a scan of surfaces, which seems to include rooftops. It puts a typical Venice street at about 4.5 m. The real height is about 1.1 m, so the model's streets stand above a flood that really covered them.

**Can't you just lower the map?** No. Lowering it by 3.4 m gets the typical street right, but then a small 110 cm tide floods 42 % of streets instead of 12 %. The heights are not only too high, they are also too spread out. The fix is better data: a survey of the ground itself.

**What to be careful about when you say this:**

- The real percentages were worked out by the city from surveyed ground heights. Nobody counted wet streets that night.
- Venice measures tides from an old mark 23 cm below the zero used for land heights, so 189 cm becomes 1.66 m in the app.
- An early report gave the peak as 187 cm. The later figure is 189 cm.
- This checks one flood, in one very flat city, using the water level mode. It says nothing about the simulation. Errors of 3 m matter less where the land is hilly.

## Questions you may be asked

**Why start at the edge of the map?** The water in this model comes from outside, like a rising river or sea. The simulation covers rain falling on the land itself.

**What is the difference between the two modes?** The first asks "if water stood at this level, what would be wet?" and has no time in it. The second asks "where does the water go, hour by hour?"

**Is it accurate?** No, and it does not claim to be. The scenario levels and the link between rain and water level are assumptions. I checked it against the Venice flood of 2019: it floods about 11 % of streets where 85 to 87 % of the centre really flooded, mainly because the free height data is about 3 m too high there. See section 8.

**What are its biggest weaknesses?** The height data, as Venice shows. Also, buildings do not block water, each is checked at its centre only, there is no map of pipes and there are no flood walls, and cells are about 80 m wide on the sample map.

**Why 30 % and 70 %?** I chose them as clear cut-offs. They are not an official standard. Real damage estimates use measured depth-damage curves.

**How do you know the code is right?** 65 automatic tests check it against cases with known answers. For example, water in a closed bowl must settle flat, and none may appear or vanish except what soaks in. Tests show the code does what I meant, not that it predicts real floods.

## Practise

Try these without looking, then check in the app:

1. The school's ground is at 38.4 m and it is 10 m tall. What is its risk at 45 m?
2. Why does turning Flow mode off never make *fewer* buildings flood?
3. Which line in `computeWet` stops the fill from going round for ever?
4. Drains carry 20 mm an hour and are 40 % blocked. It rains 15 mm in an hour. How much cannot get in?

<details><summary>Answers</summary>

1. 45 − 38.4 = 6.6 m deep, 66 % of its height: serious.
2. Every cell flow mode marks is below the level, so the simple rule marks it as well, plus any cut-off bowls.
3. `if (!out[i] && ...)`: a cell that is already wet is never added again.
4. They can take 20 × 0.6 = 12 mm, so 3 mm stays on the surface.
</details>
