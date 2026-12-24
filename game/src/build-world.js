// Builds every static mesh in Veyra once at load: terrain, villages, pines,
// docks, causeway stones, landmark silhouettes and the nine beacon towers.
import { ISLANDS, BEACONS, LANDMARKS, DOCKS, CAUSEWAYS, WORLD_SIZE } from "./world-data.js";
import { heightAt, slopeAt, fbm, scatterOnLand, seededRandom } from "./terrain.js";
import { MeshBuilder, mixColor, scaleColor } from "./mesh-builder.js";

const SAND = [0.87, 0.76, 0.55], ROCK = [0.48, 0.47, 0.50], SNOW = [0.95, 0.96, 0.98];
const SEABED = [0.16, 0.38, 0.40], PINE = [0.13, 0.38, 0.24], TRUNK = [0.36, 0.24, 0.16];
const STONE = [0.62, 0.60, 0.58], TIMBER = [0.45, 0.31, 0.20];

function terrainColor(x, z, h, slope) {
  if (h < 0.4) return mixColor(SEABED, SAND, Math.max(0, (h + 6) / 6.4));
  let nearest = ISLANDS[0], best = 1e9;
  for (const isle of ISLANDS) {
    const d = Math.hypot(x - isle.x, z - isle.z);
    if (d < best) { best = d; nearest = isle; }
  }
  const patch = fbm(x * 0.02, z * 0.02, 3);
  let col = mixColor(scaleColor(nearest.tint, 0.88), scaleColor(nearest.tint, 1.22), patch);
  if (nearest.biome === "volcano" && h > 34) col = mixColor(col, [0.30, 0.26, 0.26], Math.min(1, (h - 34) / 40));
  if (nearest.biome === "terraces") col = mixColor(col, [0.78, 0.72, 0.45], (Math.floor(h / 4) % 2) * 0.35);
  col = mixColor(SAND, col, Math.min(1, Math.max(0, (h - 1.2) / 3.5)));
  col = mixColor(col, ROCK, Math.min(1, Math.max(0, (slope - 0.95) / 0.85)));
  col = mixColor(col, SNOW, Math.min(1, Math.max(0, (h - 60) / 24)));
  return col;
}

export function buildTerrainMesh(gl) {
  const N = 244, half = WORLD_SIZE / 2, step = WORLD_SIZE / N;
  const b = new MeshBuilder();
  const heights = [];
  for (let j = 0; j <= N; j++) {
    heights.push([]);
    for (let i = 0; i <= N; i++) heights[j].push(heightAt(-half + i * step, -half + j * step));
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = -half + i * step, z = -half + j * step;
    const corners = [
      [x, heights[j][i], z], [x + step, heights[j][i + 1], z],
      [x + step, heights[j + 1][i + 1], z + step], [x, heights[j + 1][i], z + step],
    ];
    const hMid = corners.reduce((s, c) => s + c[1], 0) / 4;
    const col = terrainColor(x + step / 2, z + step / 2, hMid, slopeAt(x + step / 2, z + step / 2));
    const jitter = 0.96 + fbm(x * 0.09, z * 0.09, 2) * 0.09;
    b.quad(corners[0], corners[3], corners[2], corners[1], scaleColor(col, jitter));
  }
  return b.upload(gl);
}

export function buildWaterMesh(gl) {
  // A gently faceted sea; the game slides it up and down with the tide.
  const b = new MeshBuilder(), N = 46, half = WORLD_SIZE * 0.72, step = (half * 2) / N;
  const rand = seededRandom(77);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = -half + i * step, z = -half + j * step;
    const lift = () => (rand() - 0.5) * 0.09;
    const c = mixColor([0.03, 0.27, 0.40], [0.07, 0.45, 0.52], fbm(x * 0.008, z * 0.008, 3));
    b.quad([x, lift(), z], [x, lift(), z + step], [x + step, lift(), z + step], [x + step, lift(), z], c);
  }
  return b.upload(gl);
}

function pineTree(b, x, h, z, s, rand) {
  b.cylinder(x, h - 0.4, z, 0.32 * s, h + 2.4 * s, 0.2 * s, TRUNK, 6);
  const tiers = 3;
  for (let i = 0; i < tiers; i++) {
    const y0 = h + (1.6 + i * 1.9) * s, r = (2.6 - i * 0.72) * s;
    b.cylinder(x, y0, z, r, y0 + 3.1 * s, 0.05, scaleColor(PINE, 0.85 + rand() * 0.45), 8, 0, rand() * 3);
  }
}
function roundTree(b, x, h, z, s, rand) {
  b.cylinder(x, h - 0.4, z, 0.4 * s, h + 3.4 * s, 0.22 * s, TRUNK, 7);
  const leaf = mixColor([0.30, 0.58, 0.26], [0.72, 0.55, 0.22], rand() * 0.55);
  b.gem(x, h + 5.2 * s, z, 2.7 * s, leaf, 0, 0.95);
  b.gem(x + 1.6 * s, h + 4.1 * s, z + 0.8 * s, 1.8 * s, scaleColor(leaf, 1.12), 0, 0.95);
  b.gem(x - 1.5 * s, h + 4.4 * s, z - 0.7 * s, 1.6 * s, scaleColor(leaf, 0.9), 0, 0.95);
}
function house(b, x, h, z, yaw, rand) {
  const w = 4.6 + rand() * 2.4, d = 4 + rand() * 2, wallH = 3.4 + rand() * 1.6;
  const wall = mixColor([0.97, 0.91, 0.79], [0.88, 0.72, 0.56], rand());
  const roof = mixColor([0.78, 0.36, 0.24], [0.38, 0.50, 0.62], rand());
  b.box(x, h + wallH / 2 - 0.3, z, w / 2, wallH / 2, d / 2, wall, yaw);
  b.prism(x, h + wallH - 0.3, z, w / 2 + 0.55, 2.1 + rand(), d / 2 + 0.55, roof, yaw);
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const front = (lx, lz) => [x + lx * c - lz * s, z + lx * s + lz * c];
  let [dx, dz] = front(0, d / 2 + 0.06);
  b.box(dx, h + 1.35, dz, 0.62, 1.35, 0.09, TIMBER, yaw);                       // door
  for (const lx of [-w / 4, w / 4]) {
    const [wx, wz] = front(lx, d / 2 + 0.06);
    b.box(wx, h + 2.2, wz, 0.55, 0.62, 0.09, [1.0, 0.78, 0.42], yaw, 0.85);     // lit window
  }
  const [cx, cz] = front(w / 3, 0);
  b.box(cx, h + wallH + 1.5, cz, 0.42, 1.3, 0.42, STONE, yaw);                  // chimney
}
function marketStall(b, x, h, z, yaw, rand) {
  const cloth = [[0.85, 0.35, 0.25], [0.25, 0.55, 0.65], [0.90, 0.70, 0.30], [0.55, 0.40, 0.75]][Math.floor(rand() * 4)];
  b.box(x, h + 0.8, z, 2.2, 0.8, 1.3, TIMBER, yaw);
  for (const [lx, lz] of [[-2, -1.1], [2, -1.1], [-2, 1.1], [2, 1.1]]) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    b.cylinder(x + lx * c - lz * s, h, z + lx * s + lz * c, 0.12, h + 3.4, 0.12, TIMBER, 5);
  }
  b.prism(x, h + 3.2, z, 2.7, 1.15, 1.8, cloth, yaw);
  for (let i = 0; i < 5; i++) {
    const c = Math.cos(yaw), s = Math.sin(yaw), lx = -1.6 + i * 0.8;
    b.gem(x + lx * c, h + 1.85, z + lx * s, 0.34, mixColor([0.95, 0.55, 0.20], [0.65, 0.85, 0.35], rand()), 0.15, 0.9);
  }
}
function beaconTower(b, beacon) {
  const h = heightAt(beacon.x, beacon.z);
  const bands = [[0.92, 0.88, 0.80], [0.72, 0.30, 0.22]];
  b.cylinder(beacon.x, h - 1, beacon.z, 5.4, h + 2, 4.6, STONE, 10);
  for (let i = 0; i < 5; i++) {
    const y0 = h + 2 + i * 4.4;
    b.cylinder(beacon.x, y0, beacon.z, 4.3 - i * 0.42, y0 + 4.4, 3.9 - i * 0.42, bands[i % 2], 10);
  }
  const top = h + 24;
  b.cylinder(beacon.x, top, beacon.z, 3.1, top + 1.1, 3.1, TIMBER, 10);          // gallery
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    b.box(beacon.x + Math.cos(a) * 2.9, top + 2.1, beacon.z + Math.sin(a) * 2.9, 0.13, 1.0, 0.13, TIMBER);
  }
  b.cylinder(beacon.x, top + 4.6, beacon.z, 2.6, top + 8.4, 0.15, [0.25, 0.30, 0.38], 10);  // cap
  beacon.baseY = h; beacon.lampY = top + 2.9;
  // A brazier at the foot: the place the keeper stands to relight it.
  b.cylinder(beacon.x + 8, heightAt(beacon.x + 8, beacon.z + 6), beacon.z + 6, 1.5, heightAt(beacon.x + 8, beacon.z + 6) + 1.6, 1.1, STONE, 8);
}

export function buildStaticWorld(gl) {
  const b = new MeshBuilder();
  const rand = seededRandom(20261224);

  // Forests and rocks.
  for (const p of scatterOnLand(950, 11, 2.2, 62)) {
    const s = 0.85 + p.rand * 1.15;
    if (ISLANDS[p.island].biome === "pine" || p.h > 26 || p.rand < 0.55) pineTree(b, p.x, p.h, p.z, s, rand);
    else roundTree(b, p.x, p.h, p.z, s, rand);
  }
  for (const p of scatterOnLand(240, 23, 0.6, 90, 1.4)) {
    const s = 0.8 + p.rand * 3.2;
    b.gem(p.x, p.h + s * 0.32, p.z, s, scaleColor(ROCK, 0.8 + p.rand * 0.45), 0, 0.72);
  }
  // Villages clustered round each market / harbor landmark, plus lone huts.
  for (const mark of LANDMARKS.filter((l) => l.kind === "market")) {
    for (let i = 0; i < 11; i++) {
      const a = rand() * Math.PI * 2, r = 16 + rand() * 46;
      const x = mark.x + Math.cos(a) * r, z = mark.z + Math.sin(a) * r, h = heightAt(x, z);
      if (h > 1.6 && slopeAt(x, z) < 0.7) house(b, x, h, z, rand() * Math.PI, rand);
    }
    for (let i = 0; i < 6; i++) {
      const a = rand() * Math.PI * 2, r = 7 + rand() * 13;
      const x = mark.x + Math.cos(a) * r, z = mark.z + Math.sin(a) * r, h = heightAt(x, z);
      if (h > 1.4) marketStall(b, x, h, z, rand() * Math.PI, rand);
    }
  }
  for (const p of scatterOnLand(46, 37, 2.4, 44, 0.55)) house(b, p.x, p.h, p.z, rand() * Math.PI, rand);

  // Docks with lantern posts, crates and barrels.
  for (const dock of DOCKS) {
    const dirX = Math.cos(dock.angle), dirZ = Math.sin(dock.angle);
    for (let i = 0; i < 9; i++) {
      const x = dock.x + dirX * i * 2.1, z = dock.z + dirZ * i * 2.1;
      b.box(x, 1.55, z, 1.05, 0.16, 2.3, scaleColor(TIMBER, 0.9 + rand() * 0.25), -dock.angle);
      if (i % 3 === 0) for (const side of [-2.1, 2.1])
        b.cylinder(x - dirZ * side, -2.5, z + dirX * side, 0.28, 2.1, 0.28, TRUNK, 6);
    }
    const lx = dock.x + dirX * 15, lz = dock.z + dirZ * 15;
    b.cylinder(lx, 1.6, lz, 0.16, 6.4, 0.16, TIMBER, 6);
    b.gem(lx, 6.9, lz, 0.55, [1.0, 0.76, 0.40], 1, 1.15);
    for (let i = 0; i < 4; i++)
      b.box(dock.x + (rand() - 0.5) * 9, heightAt(dock.x, dock.z) + 0.8, dock.z + (rand() - 0.5) * 9,
        0.85, 0.85, 0.85, scaleColor(TIMBER, 0.85 + rand() * 0.4), rand() * 3);
  }

  // Causeway edge stones and tide gauges: the route, readable from the water.
  for (const road of CAUSEWAYS) {
    const dx = road.bx - road.ax, dz = road.bz - road.az, len = Math.hypot(dx, dz);
    const steps = Math.floor(len / 17);
    for (let i = 1; i < steps; i++) {
      const t = i / steps, x = road.ax + dx * t, z = road.az + dz * t;
      const px = -dz / len, pz = dx / len;
      for (const side of [-6.5, 6.5]) {
        const sx = x + px * side, sz = z + pz * side;
        b.box(sx, heightAt(sx, sz) + 1.15, sz, 0.55, 1.5, 0.55, STONE, rand() * 0.4);
        if (i % 4 === 0) b.gem(sx, heightAt(sx, sz) + 3.0, sz, 0.4, [0.55, 0.95, 0.90], 0.9, 1.2);
      }
    }
  }

  // Landmark silhouettes.
  for (const mark of LANDMARKS) {
    const h = heightAt(mark.x, mark.z);
    if (mark.kind === "arch") {
      for (const side of [-9, 9]) b.box(mark.x + side, h + 8, mark.z, 2.4, 9, 2.4, scaleColor(ROCK, 1.08), 0.2);
      b.box(mark.x, h + 17.6, mark.z, 12.4, 2.2, 2.8, scaleColor(ROCK, 1.15), 0.2);
      b.gem(mark.x, h + 21.5, mark.z, 1.1, [0.55, 0.95, 0.90], 1, 1.5);
    } else if (mark.kind === "stones") {
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2, x = mark.x + Math.cos(a) * 15, z = mark.z + Math.sin(a) * 15;
        b.box(x, heightAt(x, z) + 4.4, z, 1.7, 5.2, 1.1, scaleColor(ROCK, 0.95), a);
      }
    } else if (mark.kind === "ruin") {
      for (let i = 0; i < 7; i++) {
        const x = mark.x + (i - 3) * 7.5, broken = i === 2 || i === 5;
        b.cylinder(x, h, mark.z, 1.5, h + (broken ? 6 : 15), 1.35, [0.84, 0.80, 0.72], 9);
      }
      b.box(mark.x, h + 16, mark.z, 26, 1.5, 3.4, [0.84, 0.80, 0.72]);
      b.box(mark.x, h + 0.8, mark.z + 9, 24, 0.8, 2.2, STONE);
    } else if (mark.kind === "shrine") {
      b.cylinder(mark.x, h, mark.z, 4.6, h + 1.2, 4.2, STONE, 9);
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + 0.4;
        b.box(mark.x + Math.cos(a) * 3.6, h + 3.4, mark.z + Math.sin(a) * 3.6, 0.5, 3.4, 0.5, TIMBER);
      }
      b.cylinder(mark.x, h + 6.6, mark.z, 5.4, h + 10.4, 0.2, [0.30, 0.55, 0.55], 9);
      b.gem(mark.x, h + 3.4, mark.z, 1.05, [0.55, 0.95, 0.90], 1, 1.7);
    } else if (mark.kind === "bones") {
      for (let i = 0; i < 8; i++) {
        const x = mark.x + (i - 3.5) * 6.5, tall = 13 - Math.abs(i - 3.5) * 1.7;
        b.box(x, h + tall / 2, mark.z - 5, 0.55, tall / 2, 0.55, [0.93, 0.90, 0.82], 0);
        b.box(x, h + tall / 2, mark.z + 5, 0.55, tall / 2, 0.55, [0.93, 0.90, 0.82], 0);
        b.box(x, h + tall, mark.z, 0.55, 0.55, 5.4, [0.93, 0.90, 0.82]);
      }
      b.gem(mark.x + 34, h + 3.4, mark.z, 5.2, [0.93, 0.90, 0.82], 0, 0.62);
    } else if (mark.kind === "greatTree") {
      b.cylinder(mark.x, h - 1, mark.z, 3.4, h + 22, 1.7, TRUNK, 9);
      b.gem(mark.x, h + 30, mark.z, 13, [0.24, 0.52, 0.28], 0, 0.82);
      b.gem(mark.x + 10, h + 24, mark.z + 5, 8.5, [0.30, 0.58, 0.30], 0, 0.82);
      b.gem(mark.x - 10, h + 25, mark.z - 4, 8, [0.20, 0.46, 0.26], 0, 0.82);
      for (let i = 0; i < 14; i++) {
        const a = rand() * Math.PI * 2;
        b.gem(mark.x + Math.cos(a) * 11, h + 23 + rand() * 9, mark.z + Math.sin(a) * 11, 0.5, [1.0, 0.80, 0.42], 1, 1.1);
      }
    } else if (mark.kind === "bell") {
      for (const side of [-6, 6]) b.box(mark.x + side, h + 8, mark.z, 1.3, 9, 1.3, TIMBER);
      b.box(mark.x, h + 17.4, mark.z, 8.6, 1.2, 1.6, TIMBER);
      b.cylinder(mark.x, h + 8.5, mark.z, 3.6, h + 15.5, 1.7, [0.85, 0.66, 0.28], 12, 0.25);
      b.gem(mark.x, h + 7.6, mark.z, 1.0, [0.95, 0.78, 0.35], 0.7, 1.1);
    } else if (mark.kind === "terraces") {
      for (let i = 0; i < 6; i++)
        b.box(mark.x, h + i * 1.7 - 4, mark.z + i * 8.5, 30 - i * 3.4, 0.85, 4.4,
          mixColor([0.55, 0.75, 0.55], [0.95, 0.90, 0.75], i / 6));
    } else if (mark.kind === "bridge") {
      for (let i = 0; i < 16; i++) {
        const t = i / 15, x = mark.x + (t - 0.5) * 74, y = h + 12 - Math.sin(t * Math.PI) * -4 - 4;
        b.box(x, y, mark.z, 2.5, 0.35, 2.6, TIMBER);
        if (i % 2 === 0) b.box(x, y + 1.6, mark.z - 2.5, 0.14, 1.6, 0.14, TIMBER);
      }
    } else if (mark.kind === "hut") {
      house(b, mark.x, h, mark.z, 0.7, rand);
      b.cylinder(mark.x + 9, h, mark.z + 4, 0.18, h + 11, 0.18, TIMBER, 6);
      b.triangle([mark.x + 9, h + 11, mark.z + 4], [mark.x + 9, h + 7.6, mark.z + 4],
        [mark.x + 14.5, h + 9.4, mark.z + 4], [0.90, 0.85, 0.72]);
    }
    // lighthouse / tower / volcano / windmill silhouettes are beacon towers,
    // the caldera terrain itself, or the animated windmill drawn by the game.
  }

  for (const beacon of BEACONS) beaconTower(b, beacon);

  // Distant sea-stacks on the horizon, so no view is ever empty water.
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + rand() * 0.2;
    const r = 1150 + rand() * 420, x = Math.cos(a) * r, z = Math.sin(a) * r;
    b.cylinder(x, -6, z, 90 + rand() * 130, 34 + rand() * 72, 10, [0.20, 0.33, 0.43], 7, 0, rand() * 3);
  }
  return b.upload(gl);
}
