// Analytic terrain: the same height function builds the mesh, grounds the
// player, floats the skiff and colours the chart, so map and world agree.
import { ISLANDS, CAUSEWAYS } from "./world-data.js";

function hashNoise(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function valueNoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return hashNoise(xi, zi) * (1 - u) * (1 - v) + hashNoise(xi + 1, zi) * u * (1 - v)
       + hashNoise(xi, zi + 1) * (1 - u) * v + hashNoise(xi + 1, zi + 1) * u * v;
}
export function fbm(x, z, octaves = 4) {
  let sum = 0, amp = 0.5, f = 1;
  for (let i = 0; i < octaves; i++) { sum += amp * valueNoise(x * f, z * f); amp *= 0.5; f *= 2.03; }
  return sum;
}

function distanceToSegment(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

// Height of the land (or seabed) at a point. Causeways are raised stone roads
// sitting just above ebb tide and just below flood tide.
export function heightAt(x, z) {
  let h = -14 + fbm(x * 0.004 + 9, z * 0.004 + 3, 3) * 6;      // seabed
  for (const isle of ISLANDS) {
    const d = Math.hypot(x - isle.x, z - isle.z) / isle.r;
    if (d > 1.45) continue;
    const dome = Math.max(0, 1 - d * d);
    const ridge = 0.55 + fbm(x * 0.006 + isle.x, z * 0.006 + isle.z, 4) * 0.9;
    const peak = isle.h * Math.pow(dome, 1.35) * ridge;
    const shelf = 3.2 * Math.max(0, 1 - d) ** 2;
    h = Math.max(h, peak + shelf - 2.5);
  }
  for (const road of CAUSEWAYS) {
    const d = distanceToSegment(x, z, road.ax, road.az, road.bx, road.bz);
    if (d < 26) {
      const crown = 1.15 - (d / 26) ** 2 * 2.6;
      h = Math.max(h, crown + fbm(x * 0.05, z * 0.05, 2) * 0.35);
    }
  }
  return h;
}

export function slopeAt(x, z) {
  const e = 3;
  const dx = heightAt(x + e, z) - heightAt(x - e, z);
  const dz = heightAt(x, z + e) - heightAt(x, z - e);
  return Math.hypot(dx, dz) / (2 * e);
}

// Deterministic scatter: trees, rocks and shards land in the same place on
// every visit, and never in the sea or on a causeway.
export function seededRandom(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export function scatterOnLand(count, seed, minH, maxH, maxSlope = 0.85) {
  const rand = seededRandom(seed);
  const points = [];
  let guard = count * 40;
  while (points.length < count && guard-- > 0) {
    const isle = ISLANDS[Math.floor(rand() * ISLANDS.length)];
    const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * isle.r * 0.94;
    const x = isle.x + Math.cos(a) * r, z = isle.z + Math.sin(a) * r;
    const h = heightAt(x, z);
    if (h < minH || h > maxH || slopeAt(x, z) > maxSlope) continue;
    points.push({ x, z, h, island: ISLANDS.indexOf(isle), rand: rand() });
  }
  return points;
}
