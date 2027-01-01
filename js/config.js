/* Settings: data sources, scenarios, building types, colours and model constants. Change these to adapt the app. */

export const SAMPLE_URL = 'heightmap.png';
export const SAMPLE_GRID = 64;
export const PLACE_GRID = 96;                 // grid points per side when a real place is loaded
export const MAX_BUILDING_SYMBOLS = 120;      // how many buildings from OpenStreetMap to show
// free, keyless data sources that browsers may call directly
export const TILE_URL = (z, x, y) => 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/' + z + '/' + x + '/' + y + '.png';
export const RAIN_FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
export const RAIN_ARCHIVE_URL = 'https://archive-api.open-meteo.com/v1/archive';
// storm timeline model (all assumptions): water rises by REAL_G metres per mm of rain, and a share TL_DRAIN of it runs off by itself every hour
export const TL_HOURS = 48, TL_STEP = 0.25, REAL_G = 0.05, TL_DRAIN = 0.06;
export const SIM_G = 9.81, SIM_N2 = 0.03 * 0.03, SIM_INFIL = 3 / 1000 / 3600, SIM_WET = 0.1;   // gravity, Manning roughness squared, infiltration (m/s), depth counted as flooded (m)
export const OVERPASS_URLS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
// Made-up scenarios for the sample map (levels are absolute elevations in metres)
export const SAMPLE_SCENARIOS = [
  { name: 'Light rain',    label: '50 mm, 25 m',  levelM: 25, mm: 50,  storm: 0.4,  drops: 600  },
  { name: 'Heavy rain',    label: '150 mm, 50 m', levelM: 50, mm: 150, storm: 0.75, drops: 1800 },
  { name: 'Extreme storm', label: '300 mm, 75 m', levelM: 75, mm: 300, storm: 1.0,  drops: 3600 },
];
// For a real place the scenarios are assumed rises above the lowest ground (or sea level)
export const PLACE_SCENARIOS = [
  { name: 'Light rain',    rise: 2,  mm: 60,  storm: 0.4,  drops: 600  },
  { name: 'Heavy rain',    rise: 5,  mm: 150, storm: 0.75, drops: 1800 },
  { name: 'Extreme storm', rise: 10, mm: 300, storm: 1.0,  drops: 3600 },
];
export const BUILDING_TYPES = {
  house:    { label: 'House',    size: 0.50, height: 0.50, placeSize: 0.16, defaultHeightM: 7,  color: 0xf3eadb, critical: false, residents: 4 },
  shop:     { label: 'Shop',     size: 0.60, height: 0.55, placeSize: 0.20, defaultHeightM: 6,  color: 0xe2e9ec, critical: false, residents: 5 },
  school:   { label: 'School',   size: 0.90, height: 0.60, placeSize: 0.28, defaultHeightM: 10, color: 0xf0e8d2, critical: true,  residents: 200 },
  hospital: { label: 'Hospital', size: 0.80, height: 0.80, placeSize: 0.30, defaultHeightM: 18, color: 0xffffff, critical: true,  residents: 250 },
};
// [type, x, z] in scene units, the map spans -5..5 in both directions (sample map only)
export const BUILDING_SPOTS = [
  ['hospital',  0.3, -0.9],
  ['school',   -1.8,  2.2],
  ['house',     0.4, -3.0],
  ['house',    -0.8,  0.6],
  ['house',     3.0, -2.0],   // sits in a bowl on the hillside
  ['shop',      1.0,  3.4],
  ['house',     0.2,  1.4],
  ['house',     3.8,  2.5],
  ['shop',     -2.4, -0.5],
  ['house',    -4.0, -3.0],   // high ground
];
// Made-up shelters for the sample map: [name, x, z, how many people fit]
export const SAMPLE_SHELTERS = [
  ['Hill hall',    -2.7, -3.6, 150],   // high ground, dry in every scenario
  ['Village hall',  1.9,  1.1, 200],   // floods in the extreme storm
];
// How many people fit in a real building: ground-floor area divided by 3.5 square metres each (the Sphere minimum for
// emergency shelter). Used only as an estimate. When the outline is not mapped, a default is assumed.
export const SHELTER_M2_PER_PERSON = 3.5, SHELTER_DEFAULT_PLACES = 300, SHELTER_MAX_PLACES = 1000;
export const SHELTER_COLOR = 0x00843d;        // the green of emergency exit signs
// Storm drains. 18 mm an hour is what England's current surface water flood maps assume for built-up areas (earlier maps used 12).
export const DRAIN_CAPACITY = 18, DRAIN_REACH_M = 250;      // and how far from a road or building there are drains (an assumption)
// Risk = share of the building's height that is under water
export const RISK_LEVELS = [
  { name: 'Safe' },
  { name: 'Minor',   color: 0xffd23f },   // under 30 %
  { name: 'Serious', color: 0xff8c1a },   // 30 to 70 %
  { name: 'Severe',  color: 0xe02424 },   // 70 % or more
];
// colour-blind-safe set: differs in lightness as well as hue (yellow, pink, dark purple)
export const PALETTES = {
  normal: { risk: [0xffd23f, 0xff8c1a, 0xe02424], roadFlood: 0xff5a36 },
  safe:   { risk: [0xf0e442, 0xcc79a7, 0x4b0092], roadFlood: 0xe69f00 },
};
export const RISK_SPLIT = [0.3, 0.7];
export const ROAD_FLOOD_COLOR = 0xff5a36;
export const BASE_Y = -0.5;
// what draws on top of what: water first, then risk colours, so the water never tints them
export const ORDER = { water: 1, risk: 2, rain: 3, badge: 4, route: 5 };
export const LAYER_BADGE = 1, LAYER_RISK = 2;   // badges and outlines are hidden in walk mode; neither layer reacts to clicks
export const LEAFLET_CSS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
export const LEAFLET_JS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
export const MAX_ACCESS = 2.5;                                // a building must be within this many scene units of a mapped road
export const SURFACES = {
  satellite: { url: (z, x, y) => 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/' + z + '/' + y + '/' + x,
               maxZ: 18, credit: 'Imagery: Esri, Maxar, Earthstar Geographics, and the GIS User Community.' },
  street:    { url: (z, x, y) => 'https://tile.openstreetmap.org/' + z + '/' + x + '/' + y + '.png',
               maxZ: 18, credit: 'Map: &copy; OpenStreetMap contributors.' },
};
