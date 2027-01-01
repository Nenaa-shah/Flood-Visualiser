/* Everything that changes while the app runs, in one plain object.
   Files read and write it as state.name, so it is always clear what is shared. */
export const state = {
  // the current map
  AREA_WIDTH_M: 5000,
  MIN_ELEV_M: 0,
  MAX_ELEV_M: 90,
  WORLD_PER_M: 0.03,
  data: [],
  elev: new Float32Array(1),
  N: 1,
  buildings: [],
  roadTiles: [],
  shelters: [],
  scenarios: [],
  CRITICAL_TOTAL: 0,
  currentCfg: null,
  TOTAL_PEOPLE: 0,
  tlMode: false,
  tlPlaying: false,
  world: null,

  // how things are shown
  trueSize: false,
  night: false,
  nightTarget: 0,

  // the flood right now (levels are in scene units)
  flowMode: true,
  waterLevel: 0,
  targetLevel: 0,
  lastScenario: -1,                                     // the scenario button the water is following, or -1
  rainTarget: 0,
  stormTarget: 0,
  lastRFlooded: [],

  // storm drains: capacity in mm of rain an hour, blocked in percent
  drains: { on: false, capacity: 18, blocked: 0 },

  // the flowing water simulation
  simMode: false,
  simQ: 500,
  simRainMul: 1,
  simTarget: 0,
  simPeak: new Float32Array(0),
  simSrc: -1,

  // what the person is doing
  camTween: null,
  loading: false,
  route: null,
  shelterPlan: null,
  selected: null,
  downAt: null,
  cbMode: false,

  // the storm timeline
  tl: null,
  tlT: 0,
  tlIndex: 1,
  tlSpeed: 2,
  walking: false,
  surfaceCredit: '',
  snapshots: [],
};
