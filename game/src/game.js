// The Last Lightkeeper — game logic.
// You are the last keeper of Veyra's nine beacons. Fog has swallowed the
// archipelago and the tide now decides which roads exist: causeways open at
// ebb and drown at flood, so every crossing is a choice between walking the
// stone roads and sailing the skiff. Relight a beacon and its island burns
// clear of fog — in the world, and on your chart.
import { ISLANDS, BEACONS, LANDMARKS, WARDENS, DOCKS, START, TIDE_PERIOD, DAY_PERIOD, SHARD_COUNT } from "./world-data.js";
import { heightAt, scatterOnLand, seededRandom } from "./terrain.js";
import { buildTerrainMesh, buildWaterMesh, buildStaticWorld } from "./build-world.js";
import { buildActorMeshes, drawKeeper, drawSkiff, drawWarden, makeWardenMesh } from "./actors.js";
import { Renderer, modelMatrix, IDENTITY } from "./renderer.js";
import { MeshBuilder, mixColor } from "./mesh-builder.js";
import { Hud } from "./hud.js";
import { SeaAudio } from "./audio.js";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const dist2d = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const yawForHeading = (heading) => Math.PI - heading;   // models face +z; heading 0 is north

const state = {
  mode: "title", time: 0, elapsed: 0, dayTime: 0.30, tidePhase: 0.18,
  lit: BEACONS.map(() => false), route: 0, shards: 0, shardsCollected: 0,
  lanternLevel: 1, sailLevel: 1, flares: 0, channel: 0, channelBeacon: -1,
  prompt: null, dialogue: null, toast: null, inBoat: false, hasSave: false,
  cameraHeading: START.heading, cameraPitch: 0.34, cameraDist: 21,
  player: { x: START.x, z: START.z, y: 0, vy: 0, heading: START.heading,
            health: 100, stamina: 100, stride: 0, speedNow: 0, grounded: true },
  boat: { x: DOCKS[0].x + Math.cos(DOCKS[0].angle) * 16, z: DOCKS[0].z + Math.sin(DOCKS[0].angle) * 16,
          y: 0, heading: -2.11, speed: 0, pitch: 0, roll: 0 },   // bow pointing out to sea
  wraiths: [], particles: [], keys: {}, flareCooldown: 0, hurtCooldown: 0,
  visitedLandmarks: new Set(), gullTimer: 8,
};
let renderer, hud, meshes, terrainMesh, waterMesh, staticMesh, shardMeshes;
const audio = new SeaAudio();
const wardens = WARDENS.map((w) => ({ ...w, y: heightAt(w.x, w.z), talked: false }));
const shards = scatterOnLand(SHARD_COUNT, 99, 2.6, 66, 0.9)
  .map((p) => ({ x: p.x, z: p.z, y: p.h + 1.6, taken: false }));
const clouds = [];
{
  const rand = seededRandom(4242);
  for (let i = 0; i < 42; i++) clouds.push({
    x: (rand() - 0.5) * 2600, z: (rand() - 0.5) * 2600,
    y: 235 + rand() * 120, s: 1.1 + rand() * 2.0, drift: 1.2 + rand() * 2.2,
  });
}
const windmillMark = LANDMARKS.find((l) => l.kind === "windmill");

function tideLevel() { return Math.sin(state.tidePhase * Math.PI * 2); }       // -1 ebb .. 1 flood
function waterY() { return 0.55 + tideLevel() * 1.55; }                        // causeway crown is ~1.15
function fogDensity() {
  const litCount = state.lit.filter(Boolean).length;
  return lerp(0.0026, 0.00055, litCount / 9);
}
function toast(text, seconds = 4.5) { state.toast = { text, until: state.time + seconds }; }

function saveGame() {
  try {
    localStorage.setItem("veyra-save", JSON.stringify({
      lit: state.lit, shards: state.shards, shardsCollected: state.shardsCollected,
      lanternLevel: state.lanternLevel, sailLevel: state.sailLevel,
      taken: shards.map((s) => s.taken), elapsed: state.elapsed,
    }));
  } catch { /* private mode: the watch simply is not saved */ }
}
function loadGame() {
  try {
    const raw = localStorage.getItem("veyra-save");
    if (!raw) return false;
    const save = JSON.parse(raw);
    state.lit = save.lit; state.shards = save.shards;
    state.shardsCollected = save.shardsCollected;
    state.lanternLevel = save.lanternLevel; state.sailLevel = save.sailLevel;
    state.elapsed = save.elapsed || 0;
    save.taken.forEach((t, i) => { if (shards[i]) shards[i].taken = t; });
    state.route = Math.max(0, state.lit.findIndex((l) => !l));
    return true;
  } catch { return false; }
}

// --- Sky, sun and light through the day -------------------------------------
function skyPalette() {
  const t = state.dayTime;                       // 0 dawn, 0.25 noon, 0.5 dusk, 0.75 midnight
  const sunAngle = t * Math.PI * 2;
  const sunH = Math.sin(sunAngle);               // -1..1
  const day = clamp(sunH * 1.6 + 0.25, 0, 1);
  const golden = clamp(1 - Math.abs(sunH) * 3.2, 0, 1);
  const top = mixColor(mixColor([0.03, 0.06, 0.16], [0.20, 0.46, 0.78], day), [0.30, 0.34, 0.62], golden * 0.55);
  const horizon = mixColor(mixColor([0.10, 0.14, 0.26], [0.74, 0.84, 0.90], day), [0.99, 0.62, 0.34], golden * 0.85);
  const fog = mixColor(horizon, [0.82, 0.86, 0.88], 0.35);
  return {
    top, horizon, fog, day, golden,
    sunDir: [Math.cos(sunAngle) * 0.75, Math.max(sunH, -0.25), 0.38],
    sunCol: mixColor([0.10, 0.14, 0.30], [1.05, 0.95, 0.80], day).map((v, i) =>
      v + golden * [0.45, 0.10, -0.18][i]),
    skyCol: mixColor([0.10, 0.13, 0.24], [0.42, 0.52, 0.62], day),
    groundCol: mixColor([0.05, 0.07, 0.10], [0.30, 0.34, 0.26], day),
    stars: clamp(-sunH * 1.8, 0, 1),
    sunUv: [0.5 + Math.cos(sunAngle) * 0.42, 0.42 + sunH * 0.42],
    sunTint: mixColor([0.2, 0.25, 0.45], [1.0, 0.72, 0.38], golden),
  };
}

// --- Particles ---------------------------------------------------------------
function spawnParticles(x, y, z, count, color, speed, life, size, up = 2.2) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.random() * speed;
    state.particles.push({
      x, y, z, vx: Math.cos(a) * r, vz: Math.sin(a) * r,
      vy: Math.random() * up, life: life * (0.55 + Math.random() * 0.7),
      maxLife: life, color, size: size * (0.7 + Math.random() * 0.7),
    });
  }
  if (state.particles.length > 900) state.particles.splice(0, state.particles.length - 900);
}
function updateParticles(dt) {
  for (const p of state.particles) {
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    p.vy -= dt * 1.1; p.vx *= 0.985; p.vz *= 0.985;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

// --- Wraiths: fog that hunts the keeper near unlit beacons -------------------
function spawnWraithsAround(x, z, count) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, r = 26 + Math.random() * 30;
    state.wraiths.push({ x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, y: 0,
      heading: 0, health: 3, phase: Math.random() * 9, stun: 0 });
  }
}
function updateWraiths(dt) {
  const p = state.player;
  for (const w of state.wraiths) {
    w.phase += dt;
    const d = dist2d(w, p);
    const lanternRange = 20 + state.lanternLevel * 7;
    if (w.stun > 0) { w.stun -= dt; }
    else if (d > lanternRange * 0.55) {
      const speed = d > 90 ? 13.5 : 8.6;
      w.x += ((p.x - w.x) / (d || 1)) * speed * dt;
      w.z += ((p.z - w.z) / (d || 1)) * speed * dt;
    } else {  // held at bay by the lantern, circling
      const a = Math.atan2(w.x - p.x, w.z - p.z) + dt * 0.55;
      w.x = p.x + Math.sin(a) * lanternRange * 0.62;
      w.z = p.z + Math.cos(a) * lanternRange * 0.62;
    }
    w.heading = Math.atan2(p.x - w.x, -(p.z - w.z));
    w.y = Math.max(heightAt(w.x, w.z), waterY()) + 0.6 + Math.sin(w.phase * 2.1) * 0.5;
    if (d < 3.4 && state.hurtCooldown <= 0 && !state.inBoat) {
      p.health -= 9; state.hurtCooldown = 1.1; audio.hurt();
      spawnParticles(p.x, p.y + 1.6, p.z, 14, [0.95, 0.45, 0.30], 3.4, 0.7, 2.4);
      toast("The fog bites — flare your lantern with F", 3);
      if (p.health <= 0) respawnAtLastBeacon();
    }
  }
  state.wraiths = state.wraiths.filter((w) => w.health > 0 && dist2d(w, p) < 420);
}
function respawnAtLastBeacon() {
  const litIdx = state.lit.map((l, i) => (l ? i : -1)).filter((i) => i >= 0);
  const home = litIdx.length ? BEACONS[litIdx[litIdx.length - 1]] : { x: START.x, z: START.z };
  state.player.x = home.x + 12; state.player.z = home.z + 10;
  state.player.health = 100; state.wraiths = []; state.channel = 0;
  toast("You wake by the last lit beacon. The fog keeps the rest.", 5);
}
function lanternFlare() {
  if (state.flareCooldown > 0 || state.inBoat) return;
  state.flareCooldown = 2.6; state.flares++;
  audio.flare();
  const p = state.player, range = 34 + state.lanternLevel * 8;
  spawnParticles(p.x, p.y + 2.2, p.z, 70, [1.0, 0.78, 0.40], 17, 0.85, 3.0, 3.4);
  for (const w of state.wraiths) {
    if (dist2d(w, p) < range) {
      w.health--; w.stun = 2.4;
      const d = dist2d(w, p) || 1;
      w.x += ((w.x - p.x) / d) * 17; w.z += ((w.z - p.z) / d) * 17;
      spawnParticles(w.x, w.y + 2.4, w.z, 22, [0.55, 0.60, 0.85], 5, 0.9, 3.0);
    }
  }
}

// --- Relighting a beacon ------------------------------------------------------
function relightBeacon(index) {
  state.lit[index] = true; state.channel = 0; state.channelBeacon = -1;
  const beacon = BEACONS[index];
  audio.bell();
  spawnParticles(beacon.x, beacon.lampY, beacon.z, 130, [1.0, 0.78, 0.40], 9, 2.6, 3.6, 7);
  spawnParticles(beacon.x, beacon.lampY, beacon.z, 60, [0.55, 0.95, 0.90], 14, 2.0, 2.6, 4);
  for (const w of state.wraiths) if (dist2d(w, beacon) < 130) w.health = 0;
  const litCount = state.lit.filter(Boolean).length;
  toast(`${beacon.name} burns again — ${litCount} / 9 beacons lit`, 6);
  const next = state.lit.findIndex((l) => !l);
  if (next >= 0) state.route = next;
  saveGame();
  if (litCount === 9) { state.mode = "won"; state.dayTime = 0.015; }
}

// --- Movement -----------------------------------------------------------------
function updatePlayer(dt) {
  const p = state.player, keys = state.keys;
  if (state.inBoat) return updateBoat(dt);
  let ix = 0, iz = 0;
  if (keys.KeyW || keys.ArrowUp) iz += 1;
  if (keys.KeyS || keys.ArrowDown) iz -= 1;
  if (keys.KeyA || keys.ArrowLeft) ix -= 1;
  if (keys.KeyD || keys.ArrowRight) ix += 1;
  const ground = heightAt(p.x, p.z);
  const depth = waterY() - ground;
  const swimming = depth > 1.55;
  const wading = depth > 0.45;
  let speed = swimming ? 4.6 : wading ? 6.4 : 11.5;
  const sprinting = (keys.ShiftLeft || keys.ShiftRight) && p.stamina > 1 && iz > 0 && !swimming;
  if (sprinting) { speed *= 1.62; p.stamina = Math.max(0, p.stamina - dt * 17); }
  else p.stamina = Math.min(100, p.stamina + dt * (swimming ? 6 : 13));
  if (ix || iz) {
    const moveHeading = state.cameraHeading + Math.atan2(ix, iz);
    let dh = moveHeading - p.heading;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    p.heading += clamp(dh, -dt * 9, dt * 9);
    const nx = p.x + Math.sin(moveHeading) * speed * dt;
    const nz = p.z - Math.cos(moveHeading) * speed * dt;
    const nh = heightAt(nx, nz);
    if (nh - ground < 3.4 || !p.grounded) { p.x = nx; p.z = nz; }   // no climbing cliffs
    p.speedNow = speed;
    p.stride += dt * speed * 1.32;
    if (wading && Math.random() < dt * 7) {
      spawnParticles(p.x, waterY() + 0.25, p.z, 3, [0.75, 0.92, 0.95], 1.7, 0.55, 2.0, 2.6);
      if (Math.random() < 0.3) audio.splash();
    }
  } else p.speedNow = 0;
  // Vertical: jump, gravity, swim at the surface.
  const floorY = Math.max(heightAt(p.x, p.z), swimming ? waterY() - 0.85 : -50);
  if ((keys.Space) && p.grounded && !swimming) { p.vy = 9.4; p.grounded = false; }
  p.vy -= dt * 24;
  p.y += p.vy * dt;
  if (p.y <= floorY) { p.y = floorY; p.vy = 0; p.grounded = true; }
  else if (p.y > floorY + 0.05) p.grounded = false;
  p.x = clamp(p.x, -920, 920); p.z = clamp(p.z, -920, 920);
}

function updateBoat(dt) {
  const boat = state.boat, keys = state.keys;
  const wind = Math.sin(state.time * 0.05) * 0.7 + 0.8;             // a living breeze
  const maxSpeed = (15 + state.sailLevel * 2.6) * wind;
  if (keys.KeyW || keys.ArrowUp) boat.speed = Math.min(maxSpeed, boat.speed + dt * 6.5);
  else if (keys.KeyS || keys.ArrowDown) boat.speed = Math.max(-4.5, boat.speed - dt * 8);
  else boat.speed *= Math.pow(0.55, dt);
  const steer = (keys.KeyA || keys.ArrowLeft ? -1 : 0) + (keys.KeyD || keys.ArrowRight ? 1 : 0);
  boat.heading += steer * dt * (0.55 + Math.abs(boat.speed) * 0.028) * Math.sign(boat.speed || 1);
  boat.roll = lerp(boat.roll, -steer * 0.13 - boat.speed * 0.004, dt * 3);
  const nx = boat.x + Math.sin(boat.heading) * boat.speed * dt;
  const nz = boat.z - Math.cos(boat.heading) * boat.speed * dt;
  if (heightAt(nx, nz) < waterY() - 0.85) { boat.x = nx; boat.z = nz; }
  else { boat.speed *= 0.35; toast("Shoals — the skiff scrapes bottom. Back off with S.", 2.6); }
  boat.y = waterY() - 0.25;
  boat.pitch = clamp(-boat.speed * 0.004, -0.06, 0.03);
  const p = state.player;
  p.x = boat.x - Math.sin(boat.heading) * 2.6;
  p.z = boat.z + Math.cos(boat.heading) * 2.6;
  p.y = boat.y + 0.95; p.heading = boat.heading; p.speedNow = Math.abs(boat.speed);
  if (Math.abs(boat.speed) > 5 && Math.random() < dt * 22)
    spawnParticles(boat.x - Math.sin(boat.heading) * 4.6, waterY() + 0.3,
      boat.z + Math.cos(boat.heading) * 4.6, 2, [0.82, 0.94, 0.96], 1.5, 1.1, 2.6, 1.2);
}

// --- Interaction --------------------------------------------------------------
function nearestInteractable() {
  const p = state.player;
  if (state.inBoat) {
    const dock = DOCKS.find((d) => dist2d(state.boat, d) < 34);
    const shore = heightAt(p.x + Math.sin(p.heading) * 9, p.z - Math.cos(p.heading) * 9);
    if (dock || shore > waterY() + 0.2) return { kind: "leaveBoat", label: "E — step ashore" };
    return null;
  }
  for (let i = 0; i < BEACONS.length; i++) {
    if (!state.lit[i] && dist2d(p, BEACONS[i]) < 17)
      return { kind: "beacon", index: i, label: `Hold E — relight ${BEACONS[i].name}` };
  }
  if (dist2d(p, state.boat) < 15) return { kind: "boardBoat", label: "E — board the skiff and sail" };
  for (const warden of wardens)
    if (dist2d(p, warden) < 11) return { kind: "warden", warden, label: `E — speak with ${warden.name}` };
  for (const mark of LANDMARKS) {
    if (mark.kind !== "shrine" || dist2d(p, mark) > 13) continue;
    const cost = state.lanternLevel * 4;
    return { kind: "shrine", mark, cost,
      label: state.shards >= cost
        ? `E — offer ${cost} tide-shards: widen the lantern (level ${state.lanternLevel + 1})`
        : `${mark.name} — ${cost} tide-shards widen your lantern (you carry ${state.shards})` };
  }
  return null;
}
function doInteract(target) {
  if (!target) return;
  if (target.kind === "boardBoat") {
    state.inBoat = true; state.dialogue = null;
    toast("W sail · S slow · A/D steer · E step ashore at a dock or beach", 5);
  } else if (target.kind === "leaveBoat") {
    state.inBoat = false;
    const p = state.player;
    p.x += Math.sin(p.heading) * 8; p.z -= Math.cos(p.heading) * 8;
    p.y = Math.max(heightAt(p.x, p.z), waterY());
    state.boat.speed = 0;
  } else if (target.kind === "warden") {
    state.dialogue = { name: target.warden.name, line: target.warden.line };
    if (!target.warden.talked) {
      target.warden.talked = true; state.shards += 2;
      toast(`${target.warden.name} gives you 2 tide-shards`, 4);
      audio.chime();
    }
  } else if (target.kind === "shrine" && state.shards >= target.cost) {
    state.shards -= target.cost; state.lanternLevel++;
    audio.bell();
    spawnParticles(state.player.x, state.player.y + 2.4, state.player.z, 60, [0.55, 0.95, 0.90], 6, 1.6, 3, 5);
    toast(`Your lantern widens — level ${state.lanternLevel}. Wraiths keep further off.`, 5);
    saveGame();
  }
}

function updateWorld(dt) {
  state.time += dt;
  if (state.mode === "play" || state.mode === "map") state.elapsed += dt;
  state.dayTime = (state.dayTime + dt / DAY_PERIOD) % 1;
  state.tidePhase = (state.tidePhase + dt / TIDE_PERIOD) % 1;
  state.flareCooldown = Math.max(0, state.flareCooldown - dt);
  state.hurtCooldown = Math.max(0, state.hurtCooldown - dt);
  for (const cloud of clouds) {
    cloud.x += cloud.drift * dt;
    if (cloud.x > 1500) cloud.x = -1500;
  }
  if (state.mode !== "play") { updateParticles(dt); return; }

  updatePlayer(dt);
  updateWraiths(dt);
  updateParticles(dt);

  // Beacon channel: hold E at the brazier while wraiths gather.
  const target = nearestInteractable();
  state.prompt = target ? target.label : null;
  if (target && target.kind === "beacon" && state.keys.KeyE) {
    if (state.channelBeacon !== target.index) {
      state.channelBeacon = target.index; state.channel = 0;
      spawnWraithsAround(BEACONS[target.index].x, BEACONS[target.index].z, 3 + state.lit.filter(Boolean).length);
      toast("The fog notices. Hold E and keep them off with F.", 4);
    }
    state.channel += dt / 4.2;
    const beacon = BEACONS[target.index];
    if (Math.random() < dt * 30)
      spawnParticles(beacon.x, beacon.lampY - 6 + state.channel * 6, beacon.z, 2,
        [1.0, 0.78, 0.40], 2.2, 1.1, 2.8, 5);
    if (state.channel >= 1) relightBeacon(target.index);
  } else if (state.channel > 0) {
    state.channel = Math.max(0, state.channel - dt / 2.5);
    if (state.channel === 0) state.channelBeacon = -1;
  }

  // Ambient wraiths near unlit beacons after dark.
  const dark = skyPalette().day < 0.35;
  if (dark && state.wraiths.length < 4 && Math.random() < dt * 0.05) {
    const unlit = BEACONS.filter((b, i) => !state.lit[i] && dist2d(state.player, b) < 240);
    if (unlit.length) spawnWraithsAround(state.player.x, state.player.z, 1);
  }
  // Shards, landmarks, gulls.
  for (const shard of shards) {
    if (!shard.taken && dist2d(state.player, shard) < 4.2 && Math.abs(state.player.y - shard.y) < 6) {
      shard.taken = true; state.shards++; state.shardsCollected++;
      audio.chime();
      spawnParticles(shard.x, shard.y, shard.z, 26, [0.55, 0.95, 0.90], 3.4, 1.0, 2.8, 4);
      toast(`Tide-shard found — ${state.shardsCollected} / ${SHARD_COUNT}`, 3.2);
      saveGame();
    }
  }
  for (const mark of LANDMARKS) {
    if (!state.visitedLandmarks.has(mark.name) && dist2d(state.player, mark) < 42) {
      state.visitedLandmarks.add(mark.name);
      toast(mark.name, 3.6);
    }
  }
  state.gullTimer -= dt;
  if (state.gullTimer < 0) { state.gullTimer = 9 + Math.random() * 16; audio.gull(); }
  state.player.health = Math.min(100, state.player.health + dt * 1.1);
}

// --- Rendering ------------------------------------------------------------------
function render() {
  const palette = skyPalette();
  const p = state.player;
  const focus = state.inBoat
    ? [state.boat.x, state.boat.y + 3.4, state.boat.z]
    : [p.x, p.y + 2.6, p.z];
  const dist = state.mode === "title" ? 64 : state.cameraDist;
  const pitch = state.mode === "title" ? 0.30 : state.cameraPitch;
  const heading = state.mode === "title"
    ? START.heading + Math.sin(state.time * 0.05) * 0.5 : state.cameraHeading;
  const eye = [
    focus[0] - Math.sin(heading) * Math.cos(pitch) * dist,
    focus[1] + Math.sin(pitch) * dist,
    focus[2] + Math.cos(heading) * Math.cos(pitch) * dist,
  ];
  eye[1] = Math.max(eye[1], heightAt(eye[0], eye[2]) + 2.4, waterY() + 2.0);
  renderer.setCamera(eye, focus);
  renderer.drawSky(palette.top, palette.horizon, palette.sunTint, palette.sunUv, palette.stars);
  const gl = renderer.gl;
  gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
  renderer.light = {
    sunDir: palette.sunDir, sunCol: palette.sunCol, skyCol: palette.skyCol,
    groundCol: palette.groundCol, fogCol: palette.fog, fogDensity: fogDensity(),
    camPos: eye, lanternPos: [p.x, p.y + 2.2, p.z],
    lanternRange: 22 + state.lanternLevel * 6,
  };
  renderer.beginWorld();
  renderer.drawMesh(terrainMesh, IDENTITY);
  renderer.drawMesh(staticMesh, IDENTITY);
  // Sea, sliding with the tide.
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  renderer.drawMesh(waterMesh, modelMatrix(0, waterY(), 0), 0.86);
  gl.disable(gl.BLEND);
  // Windmill and clouds.
  const wmY = heightAt(windmillMark.x, windmillMark.z);
  renderer.drawMesh(meshes.windmill, modelMatrix(windmillMark.x, wmY, windmillMark.z, 0.6));
  const bladeAngle = state.time * 0.55;
  const bladeModel = modelMatrix(
    windmillMark.x + Math.sin(0.6) * 4.3, wmY + 15.5, windmillMark.z + Math.cos(0.6) * 4.3,
    Math.PI - 0.6, 1, 0, bladeAngle);
  renderer.drawMesh(meshes.windmillBlades, bladeModel);
  for (const cloud of clouds) {
    if (Math.hypot(cloud.x - eye[0], cloud.z - eye[2]) > 1900) continue;
    renderer.drawMesh(meshes.cloud, modelMatrix(cloud.x, cloud.y, cloud.z, cloud.x * 0.01, cloud.s), 0.55);
  }
  // Beacons: flame and rotating beam once lit; a cold lamp before.
  BEACONS.forEach((beacon, i) => {
    if (state.lit[i]) {
      const pulse = 1 + Math.sin(state.time * 3.1 + i * 1.7) * 0.10;
      renderer.drawMesh(meshes.beaconFlame,
        modelMatrix(beacon.x, beacon.lampY, beacon.z, state.time * 0.8, pulse));
      const beamAngle = state.time * 0.22 + i * 1.31;
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.depthMask(false);
      renderer.drawMesh(meshes.beaconBeam,
        modelMatrix(beacon.x, beacon.lampY, beacon.z, Math.PI / 2 - beamAngle), 0.055);
      renderer.drawMesh(meshes.beaconBeam,
        modelMatrix(beacon.x, beacon.lampY, beacon.z, Math.PI / 2 - beamAngle - Math.PI), 0.055);
      gl.depthMask(true); gl.disable(gl.BLEND);
      if (Math.random() < 0.35)
        spawnParticles(beacon.x, beacon.lampY + 2, beacon.z, 1, [1.0, 0.80, 0.42], 1.4, 2.2, 2.4, 3.2);
    }
  });
  // Shards bobbing over the land.
  shards.forEach((shard, i) => {
    if (shard.taken || dist2d(p, shard) > 520) return;
    renderer.drawMesh(meshes.shard, modelMatrix(
      shard.x, shard.y + Math.sin(state.time * 2 + i) * 0.35, shard.z, state.time * 1.6 + i));
  });
  // Wardens turn to face the keeper.
  for (const warden of wardens) {
    if (dist2d(p, warden) > 620) continue;
    const face = Math.atan2(p.x - warden.x, -(p.z - warden.z));
    drawWarden(renderer, meshes, warden, state.time, yawForHeading(face));
  }
  for (const wraith of state.wraiths)
    renderer.drawMesh(meshes.wraith, modelMatrix(wraith.x, wraith.y, wraith.z,
      yawForHeading(wraith.heading), 1.28 + Math.sin(wraith.phase * 3) * 0.07), 0.96);
  drawSkiff(renderer, meshes, state.boat, state.time);
  const swing = clamp(p.speedNow / 11, 0, 1.5);
  const lanternPos = drawKeeper(renderer, meshes, p.x, p.y, p.z,
    yawForHeading(p.heading), p.stride, state.inBoat ? 0 : swing, Math.sin(state.time * 2.2) * 0.12);
  renderer.light.lanternPos = lanternPos;
  // Fireflies over lit land at dusk, spray and sparks from the particle pool.
  const particles = state.particles.map((pt) => ({
    x: pt.x, y: pt.y, z: pt.z, size: pt.size * clamp(pt.life / pt.maxLife, 0, 1),
    color: pt.color,
  }));
  if (palette.day < 0.55) {
    const rand = seededRandom(7);
    for (let i = 0; i < 26; i++) {
      const a = rand() * Math.PI * 2, r = 14 + rand() * 90;
      particles.push({
        x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r,
        y: p.y + 1.4 + Math.sin(state.time * 1.7 + i * 2.4) * 1.3 + rand() * 3,
        size: 0.65, color: [0.95, 0.85, 0.45],
      });
    }
  }
  renderer.drawParticles(particles);
  hud.resize();
  hud.draw({
    ...state, tideLevel: tideLevel(), cameraHeading: heading,
  });
}

// --- Input ----------------------------------------------------------------------
function bindInput() {
  addEventListener("keydown", (e) => {
    if (["Space", "ArrowUp", "ArrowDown", "Tab"].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    state.keys[e.code] = true;
    audio.start();
    if (state.mode === "title" && (e.code === "Enter" || e.code === "Space")) {
      state.mode = "play";
      toast("Maren waits by the harbor. Your skiff is at the dock.", 6);
    } else if (state.mode === "won" && e.code === "Enter") state.mode = "play";
    else if (e.code === "KeyM") state.mode = state.mode === "map" ? "play" : "map";
    else if (e.code === "Escape" && state.mode === "map") state.mode = "play";
    else if (e.code === "Tab") {
      state.route = (state.route + 1) % BEACONS.length;
      toast(`Route set: ${BEACONS[state.route].name}`, 2.6);
    } else if (e.code === "KeyF" && state.mode === "play") lanternFlare();
    else if (e.code === "KeyE" && state.mode === "play") {
      const target = nearestInteractable();
      if (target && target.kind !== "beacon") doInteract(target);
    } else if (e.code === "KeyR") {
      state.cameraHeading = state.player.heading;
    } else if (e.code === "KeyN") toast(audio.toggleMute() ? "Sound off" : "Sound on", 2);
  });
  addEventListener("keyup", (e) => { state.keys[e.code] = false; });
  let dragging = false, lastX = 0, lastY = 0;
  const canvas = document.getElementById("gl");
  canvas.addEventListener("pointerdown", (e) => {
    dragging = true; lastX = e.clientX; lastY = e.clientY; audio.start();
    if (state.mode === "title") { state.mode = "play"; }
    if (state.mode === "map" && hud.mapGeometry) {
      const { x0, y0, size } = hud.mapGeometry;
      BEACONS.forEach((beacon, i) => {
        const bx = x0 + (beacon.x / 1900 + 0.5) * size;
        const by = y0 + (beacon.z / 1900 + 0.5) * size;
        if (Math.hypot(e.clientX - bx, e.clientY - by) < 26) {
          state.route = i; toast(`Route set: ${beacon.name}`, 2.6);
        }
      });
    }
  });
  addEventListener("pointerup", () => { dragging = false; });
  addEventListener("pointermove", (e) => {
    if (!dragging || state.mode === "map") return;
    state.cameraHeading += (e.clientX - lastX) * 0.0052;
    state.cameraPitch = clamp(state.cameraPitch + (e.clientY - lastY) * 0.004, 0.06, 1.15);
    lastX = e.clientX; lastY = e.clientY;
  });
  addEventListener("wheel", (e) => {
    state.cameraDist = clamp(state.cameraDist + Math.sign(e.deltaY) * 3.2, 13, 58);
  }, { passive: true });
}

// --- Screenshot staging (?shot=cover|sail|map|night) ---------------------------
// Real renders of the game's own code, staged at honest moments of play:
// the harbor at dawn, sailing the channel, the chart mid-journey, and a
// beacon relight defended against the fog.
function stageShot(name) {
  state.mode = "play";
  const p = state.player;
  if (name === "cover") {
    state.lit = [true, true, false, false, false, false, false, false, true];
    state.route = 3; state.shards = 7; state.shardsCollected = 11;
    state.dayTime = 0.055; state.tidePhase = 0.62;
    p.x = -482; p.z = 518; p.y = heightAt(p.x, p.z); p.heading = -1.95; p.speedNow = 8;
    state.cameraHeading = -1.95; state.cameraPitch = 0.24; state.cameraDist = 23;
    state.boat.x = DOCKS[0].x + Math.cos(DOCKS[0].angle) * 17;
    state.boat.z = DOCKS[0].z + Math.sin(DOCKS[0].angle) * 17;
    state.boat.y = waterY() - 0.25; state.boat.heading = 2.4;
    toast("Harborlight burns again — 3 / 9 beacons lit", 60);
  } else if (name === "sail") {
    state.lit = [true, true, true, false, false, false, false, false, true];
    state.route = 3; state.shards = 9; state.shardsCollected = 17;
    state.dayTime = 0.488; state.tidePhase = 0.30;
    state.inBoat = true;
    state.boat.x = -238; state.boat.z = 202; state.boat.heading = -0.70; state.boat.speed = 13;
    state.boat.y = waterY() - 0.25;
    p.x = state.boat.x - Math.sin(-0.70) * 2.6; p.z = state.boat.z + Math.cos(-0.70) * 2.6;
    p.y = state.boat.y + 0.95; p.heading = -0.70;
    state.cameraHeading = -0.70; state.cameraPitch = 0.23; state.cameraDist = 31;
    toast("Flood tide — the causeways are drowned. Sail.", 60);
  } else if (name === "map") {
    state.lit = [true, true, true, true, false, false, false, false, true];
    state.route = 4; state.shards = 12; state.shardsCollected = 21;
    state.dayTime = 0.20; state.tidePhase = 0.78;
    p.x = -140; p.z = 250; p.y = heightAt(p.x, p.z); p.heading = 0.9;
    state.cameraHeading = 0.9; state.cameraPitch = 0.34; state.cameraDist = 30;
    state.mode = "map";
  } else if (name === "night") {
    state.lit = [true, true, true, false, false, false, false, false, true];
    state.route = 3; state.shards = 5; state.shardsCollected = 19;
    state.dayTime = 0.72; state.tidePhase = 0.12;
    const beacon = BEACONS[3];
    p.x = beacon.x + 13; p.z = beacon.z + 11; p.y = heightAt(p.x, p.z);
    p.heading = Math.atan2(beacon.x - p.x, -(beacon.z - p.z)); p.speedNow = 0;
    state.cameraHeading = p.heading + 0.30; state.cameraPitch = 0.34; state.cameraDist = 45;
    state.channel = 0.62; state.channelBeacon = 3;
    state.prompt = `Hold E — relight ${beacon.name}`;
    spawnWraithsAround(beacon.x, beacon.z, 5);
    state.wraiths.forEach((w, i) => {
      const a = p.heading + (i - 2) * 0.42;
      w.x = p.x + Math.sin(a) * (17 + (i % 2) * 7);
      w.z = p.z - Math.cos(a) * (17 + (i % 2) * 7);
      w.y = Math.max(heightAt(w.x, w.z), waterY()) + 0.8;
      w.heading = Math.atan2(p.x - w.x, -(p.z - w.z));
    });
    spawnParticles(p.x, p.y + 2.4, p.z, 46, [1.0, 0.78, 0.40], 12, 1.4, 3.2, 3);
    toast("The fog notices. Hold E and keep them off with F.", 60);
  }
  state.time = 120;                       // beams, clouds and flames mid-motion
  for (let i = 0; i < 90; i++) updateParticles(1 / 30);
}

// --- Boot -----------------------------------------------------------------------
function boot() {
  renderer = new Renderer(document.getElementById("gl"));
  hud = new Hud(document.getElementById("hud"));
  const gl = renderer.gl;
  terrainMesh = buildTerrainMesh(gl);
  waterMesh = buildWaterMesh(gl);
  staticMesh = buildStaticWorld(gl);       // also sets each beacon's lamp height
  meshes = buildActorMeshes(gl);
  for (const warden of wardens) warden.mesh = makeWardenMesh(gl, warden.robe);
  state.player.y = heightAt(state.player.x, state.player.z);
  state.boat.y = waterY() - 0.25;
  state.hasSave = loadGame();
  bindInput();
  const shot = new URLSearchParams(location.search).get("shot");
  if (shot) stageShot(shot);
  if (new URLSearchParams(location.search).has("autotest")) runAutotest();
  let last = performance.now();
  const frame = (now) => {
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    if (!shot) updateWorld(dt);
    else { state.time += dt; updateParticles(dt); }
    render();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  window.__veyra = { state, BEACONS, ISLANDS, heightAt, waterY, relightBeacon, nearestInteractable };
}

// Scripted playtest (?autotest=1): drives the real update loop through a
// crossing, a sailing leg, a shard, a warden and a beacon relight, then
// writes the verdict into the page for a headless browser to read.
function runAutotest() {
  const results = [];
  const check = (name, ok) => results.push(`${ok ? "PASS" : "FAIL"} ${name}`);
  state.mode = "play";
  const step = (seconds) => { for (let t = 0; t < seconds; t += 1 / 30) updateWorld(1 / 30); };
  // Walk north for four seconds.
  const startX = state.player.x, startZ = state.player.z;
  state.cameraHeading = 0; state.keys.KeyW = true; step(4); state.keys.KeyW = false;
  check("keeper walks on foot", Math.hypot(state.player.x - startX, state.player.z - startZ) > 18);
  // Board the skiff and sail.
  state.player.x = state.boat.x + 4; state.player.z = state.boat.z;
  doInteract({ kind: "boardBoat" });
  const boatStart = { ...state.boat };
  state.keys.KeyW = true; step(9); state.keys.KeyW = false;
  check("skiff sails under way", state.inBoat && Math.hypot(state.boat.x - boatStart.x, state.boat.z - boatStart.z) > 40);
  doInteract({ kind: "leaveBoat" });
  check("keeper steps ashore", !state.inBoat);
  // Talk to Maren, collect her shards.
  const maren = wardens[0];
  state.player.x = maren.x + 3; state.player.z = maren.z; state.player.y = maren.y;
  const before = state.shards;
  doInteract(nearestInteractable());
  check("warden dialogue and gift", !!state.dialogue && state.shards === before + 2);
  // Relight Harborlight by holding E at its brazier.
  const beacon = BEACONS[0];
  state.player.x = beacon.x + 9; state.player.z = beacon.z + 7;
  state.player.y = heightAt(state.player.x, state.player.z);
  state.keys.KeyE = true; step(6); state.keys.KeyE = false;
  check("beacon relights and route advances", state.lit[0] && state.route === 1);
  check("wraiths gathered then burned away", state.wraiths.every((w) => dist2d(w, beacon) > 130));
  // Tide actually moves the sea across the causeway crown.
  state.tidePhase = 0.25; const flood = waterY();
  state.tidePhase = 0.75; const ebb = waterY();
  check("tide floods and ebbs the causeways", flood > 1.6 && ebb < 0.7);
  check("world scale", ISLANDS.length === 7 && BEACONS.length === 9 && LANDMARKS.length === 24 && shards.length === SHARD_COUNT);
  const el = document.getElementById("status");
  el.textContent = "AUTOTEST " + results.join(" | ");
  document.title = el.textContent;
}

boot();
