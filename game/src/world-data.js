// The archipelago of Veyra: seven islands, nine beacons, twenty-four named landmarks.
// Every number the HUD and the map print comes from these tables, so the world the
// player crosses is exactly the world the map draws.

export const WORLD_SIZE = 1900;          // metres, square, centred on (0, 0)
export const TIDE_PERIOD = 260;          // seconds for one full flood-and-ebb cycle
export const DAY_PERIOD = 720;           // seconds from one dawn to the next

// x, z: centre. r: shoreline radius. h: peak height. hue: the island's grass tint.
export const ISLANDS = [
  { name: "Lantern Harbor", x: -430, z: 420, r: 208, h: 34, tint: [0.36, 0.62, 0.34], biome: "harbor" },
  { name: "Brinewood",      x: -60,  z: 470, r: 188, h: 42, tint: [0.24, 0.55, 0.30], biome: "pine" },
  { name: "The Salt Steps", x: 360,  z: 430, r: 178, h: 52, tint: [0.55, 0.62, 0.36], biome: "terraces" },
  { name: "Fogmother Isle", x: -470, z: -40, r: 198, h: 60, tint: [0.30, 0.52, 0.38], biome: "mist" },
  { name: "Cinderfall",     x: 40,   z: -30, r: 208, h: 86, tint: [0.52, 0.44, 0.30], biome: "volcano" },
  { name: "Gullspire",      x: 470,  z: -70, r: 174, h: 68, tint: [0.40, 0.60, 0.42], biome: "cliffs" },
  { name: "The Drowned Crown", x: -40, z: -520, r: 228, h: 50, tint: [0.34, 0.56, 0.44], biome: "ruins" },
];

// The nine beacons. Relighting one burns the fog back around its island and
// draws that island onto the chart. Order is suggested, never forced.
export const BEACONS = [
  { name: "Harborlight",   island: 0, dx: -95, dz: 115 },
  { name: "Brinewood Pyre", island: 1, dx: 30,  dz: -60 },
  { name: "Stepwatch",     island: 2, dx: -40,  dz: 90 },
  { name: "Fogmother's Eye", island: 3, dx: 60, dz: 40 },
  { name: "Cinderfall Crown", island: 4, dx: 0, dz: -10 },
  { name: "Gullspire Beacon", island: 5, dx: 70, dz: -50 },
  { name: "Crown of Tides", island: 6, dx: -90, dz: -70 },
  { name: "The Ninth Bell", island: 6, dx: 130, dz: 60 },
  { name: "First Light",   island: 0, dx: 110,  dz: -95 },
].map((b) => ({ ...b, x: ISLANDS[b.island].x + b.dx, z: ISLANDS[b.island].z + b.dz }));

// Causeways: stone roads the tide covers and uncovers. Walking one at flood
// tide is slow, deep water; at ebb it is the fastest route on foot.
export const CAUSEWAYS = [
  { from: [0, 1], name: "The Ebb Road" },
  { from: [1, 2], name: "Salt Causeway" },
  { from: [0, 3], name: "Fogmother's Causeway" },
  { from: [1, 4], name: "Cinder Causeway" },
  { from: [2, 5], name: "Gull Causeway" },
  { from: [3, 4], name: "The Ashen Crossing" },
  { from: [4, 5], name: "Spire Causeway" },
  { from: [4, 6], name: "The Drowning Road" },
  { from: [3, 6], name: "Crown Causeway" },
  { from: [5, 6], name: "The Long Ebb" },
].map((c) => {
  const a = ISLANDS[c.from[0]], b = ISLANDS[c.from[1]];
  const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
  return { ...c, ax: a.x + (dx / d) * a.r * 0.55, az: a.z + (dz / d) * a.r * 0.55,
           bx: b.x - (dx / d) * b.r * 0.55, bz: b.z - (dz / d) * b.r * 0.55 };
});

// Twenty-four landmarks: the silhouettes that pull the player across the water.
export const LANDMARKS = [
  { name: "Harborlight Lighthouse", island: 0, dx: -95, dz: 115, kind: "lighthouse" },
  { name: "Tidemarket", island: 0, dx: -30, dz: 60, kind: "market" },
  { name: "The Beached Leviathan", island: 0, dx: 95, dz: 105, kind: "bones" },
  { name: "Windmill of the Ebb", island: 1, dx: -90, dz: 40, kind: "windmill" },
  { name: "Brinewood Shrine", island: 1, dx: 80, dz: 90, kind: "shrine" },
  { name: "The Hollow Pine", island: 1, dx: -20, dz: -140, kind: "greatTree" },
  { name: "Salt Terraces", island: 2, dx: 60, dz: -40, kind: "terraces" },
  { name: "Stepwatch Tower", island: 2, dx: -40, dz: 90, kind: "tower" },
  { name: "The Singing Arch", island: 2, dx: 105, dz: 85, kind: "arch" },
  { name: "Fogmother's Eye", island: 3, dx: 60, dz: 40, kind: "tower" },
  { name: "Standing Stones of Vey", island: 3, dx: -110, dz: -60, kind: "stones" },
  { name: "The Sunken Chapel", island: 3, dx: 30, dz: -125, kind: "ruin" },
  { name: "Cinderfall Caldera", island: 4, dx: 0, dz: -10, kind: "volcano" },
  { name: "Ashen Watchtower", island: 4, dx: -140, dz: 90, kind: "tower" },
  { name: "The Obsidian Gate", island: 4, dx: 120, dz: 45, kind: "arch" },
  { name: "Ember Shrine", island: 4, dx: 75, dz: -105, kind: "shrine" },
  { name: "Gullspire Cliffs", island: 5, dx: 70, dz: -50, kind: "tower" },
  { name: "The Rope Bridge", island: 5, dx: -120, dz: 30, kind: "bridge" },
  { name: "Gullmarket Roost", island: 5, dx: 20, dz: 120, kind: "market" },
  { name: "Crown of Tides", island: 6, dx: -90, dz: -70, kind: "ruin" },
  { name: "The Ninth Bell", island: 6, dx: 130, dz: 60, kind: "bell" },
  { name: "Drowned Colonnade", island: 6, dx: -20, dz: 140, kind: "ruin" },
  { name: "First Light Shrine", island: 0, dx: 110, dz: -95, kind: "shrine" },
  { name: "The Chartmaker's Hut", island: 1, dx: 130, dz: -30, kind: "hut" },
].map((l) => ({ ...l, x: ISLANDS[l.island].x + l.dx, z: ISLANDS[l.island].z + l.dz }));

// Twelve wardens keep the islands. Each one knows one true thing about a route.
export const WARDENS = [
  { name: "Maren the Harborwarden", island: 0, dx: -60, dz: 95, robe: [0.75, 0.35, 0.22],
    line: "Nine beacons, keeper. Light them and the fog lets go of us. Take my skiff — the tide decides the roads now." },
  { name: "Old Pell", island: 0, dx: 40, dz: 20, robe: [0.30, 0.45, 0.65],
    line: "The Ebb Road east floods first. Cross it at low water or sail. Watching the tide gauge is half the craft." },
  { name: "Sister Brine", island: 1, dx: 70, dz: 80, robe: [0.25, 0.60, 0.45],
    line: "Shrines trade tide-shards for a wider lantern. A wide lantern is a road through the fog-wraiths." },
  { name: "Tomas the Chartmaker", island: 1, dx: 125, dz: -25, robe: [0.65, 0.55, 0.30],
    line: "Your chart only knows what the beacons have burned clear. Light one, and its island draws itself." },
  { name: "Ilsa of the Steps", island: 2, dx: 50, dz: -30, robe: [0.80, 0.65, 0.35],
    line: "Salt pans shine at dawn. Follow the shine up to Stepwatch — the wraiths hate the glare." },
  { name: "The Fogmother's Daughter", island: 3, dx: 45, dz: 20, robe: [0.45, 0.40, 0.70],
    line: "Mother's Eye sees furthest. Light it and half the archipelago remembers its own shape." },
  { name: "Brother Ash", island: 4, dx: 85, dz: -120, robe: [0.55, 0.25, 0.20],
    line: "Cinderfall's crown is the highest fire. The climb is ash and spite, but the view pays for both." },
  { name: "Captain Gull", island: 5, dx: 15, dz: 110, robe: [0.85, 0.80, 0.70],
    line: "Wind at your back, skiff flies. Wind in your teeth, row the causeway at ebb like the rest of us." },
  { name: "Warden of the Crown", island: 6, dx: -70, dz: -50, robe: [0.35, 0.35, 0.45],
    line: "The Crown drowned once. The Ninth Bell rings under water on flood tide — hear it, and turn back." },
  { name: "Little Wren", island: 2, dx: -20, dz: 60, robe: [0.90, 0.50, 0.60],
    line: "I hid tide-shards where the gulls nest. Shiny places, keeper. Look up, not down." },
  { name: "Hob the Ferryman", island: 3, dx: -90, dz: -40, robe: [0.40, 0.55, 0.35],
    line: "No fare for the lightkeeper. But mind: wraiths gather thickest round a beacon about to wake." },
  { name: "The Last Cartographer", island: 6, dx: 110, dz: 40, robe: [0.60, 0.45, 0.75],
    line: "When the ninth fire catches, dawn comes back to Veyra. I have kept the chart blank for that morning." },
].map((w) => ({ ...w, x: ISLANDS[w.island].x + w.dx, z: ISLANDS[w.island].z + w.dz }));

// Docks: where the skiff can be boarded or left, one per island shore.
export const DOCKS = ISLANDS.map((isle, i) => {
  const a = [2.6, 3.4, 3.9, 0.6, 2.9, 3.6, 1.2][i];
  return { island: i, x: isle.x + Math.cos(a) * isle.r * 0.92, z: isle.z + Math.sin(a) * isle.r * 0.92, angle: a };
});

export const SHARD_COUNT = 36;   // tide-shards hidden across the archipelago
export const START = { x: ISLANDS[0].x - 40, z: ISLANDS[0].z + 110, heading: -0.7 };
