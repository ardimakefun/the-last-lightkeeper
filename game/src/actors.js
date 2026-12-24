// The moving cast: the lightkeeper, the skiff, twelve wardens, fog-wraiths,
// the windmill and the clouds. Each is a few cached parts posed by matrices,
// so a stride, a sail and a rotating beam all read in a still frame.
import { MeshBuilder } from "./mesh-builder.js";
import { modelMatrix } from "./renderer.js";

function part(build) { const b = new MeshBuilder(); build(b); return b; }

export function buildActorMeshes(gl) {
  const meshes = {};
  const add = (name, builder) => { meshes[name] = builder.upload(gl); };

  // Lightkeeper: oilskin coat, hood, swinging lantern arm, striding legs.
  add("keeperTorso", part((b) => {
    b.cylinder(0, 0.85, 0, 0.46, 1.95, 0.34, [0.88, 0.55, 0.16], 8);            // coat
    b.box(0, 1.32, 0, 0.47, 0.10, 0.40, [0.35, 0.22, 0.14]);                    // belt
    b.box(0, 1.78, -0.42, 0.34, 0.42, 0.16, [0.30, 0.42, 0.50]);                // pack
    b.gem(0, 2.28, 0, 0.34, [0.94, 0.76, 0.60], 0, 1.05);                       // head
    b.cylinder(0, 2.30, 0, 0.46, 2.86, 0.10, [0.75, 0.42, 0.12], 8);            // hood
    b.cylinder(0, 2.02, 0, 0.50, 2.16, 0.50, [0.98, 0.82, 0.45], 8, 0.35);      // scarf glow trim
  }));
  add("keeperLeg", part((b) => {
    b.box(0, -0.42, 0, 0.17, 0.46, 0.20, [0.25, 0.28, 0.36]);
    b.box(0, -0.92, 0.10, 0.18, 0.11, 0.30, [0.16, 0.12, 0.10]);                // boot
  }));
  add("keeperArm", part((b) => {
    b.cylinder(0, -0.78, 0, 0.14, 0.05, 0.17, [0.82, 0.50, 0.15], 6);
    b.gem(0, -0.88, 0, 0.15, [0.94, 0.76, 0.60], 0, 1);
  }));
  add("lantern", part((b) => {
    b.box(0, 0, 0, 0.20, 0.27, 0.20, [0.22, 0.20, 0.24]);
    b.gem(0, 0, 0, 0.20, [1.0, 0.78, 0.38], 1.6, 1.25);
    b.cylinder(0, 0.30, 0, 0.05, 0.52, 0.05, [0.22, 0.20, 0.24], 5);
  }));

  // Skiff: planked hull, mast, patched sail, stern lantern, crates.
  add("skiffHull", part((b) => {
    const hull = [0.52, 0.34, 0.20];
    b.box(0, 0.45, 0, 1.35, 0.45, 4.4, hull);
    b.prism(0, 0.45, 5.1, 1.30, 0.95, 1.15, hull);                              // bow
    b.box(0, 0.95, -4.2, 1.30, 0.55, 0.35, [0.62, 0.42, 0.26]);                 // stern
    b.box(0, 0.92, 0, 1.42, 0.10, 4.5, [0.70, 0.50, 0.30]);                     // gunwale
    for (const z of [-2.6, 0.4, 2.8]) b.box(0, 0.78, z, 1.18, 0.12, 0.55, [0.78, 0.60, 0.38]);
    b.box(-0.6, 1.25, -3.4, 0.55, 0.45, 0.55, [0.66, 0.48, 0.30]);
    b.cylinder(0.62, 1.0, -3.3, 0.42, 1.95, 0.36, [0.55, 0.38, 0.24], 8);       // barrel
    b.cylinder(0, 0.8, 1.5, 0.16, 8.6, 0.11, [0.42, 0.29, 0.18], 7);            // mast
    b.box(0, 8.35, 0.2, 0.10, 0.10, 2.6, [0.42, 0.29, 0.18]);                   // boom top
    b.gem(0, 2.5, -4.55, 0.34, [1.0, 0.78, 0.40], 1.4, 1.2);                    // stern lamp
  }));
  add("skiffSail", part((b) => {
    const cloth = [0.96, 0.90, 0.78], patch = [0.78, 0.34, 0.24];
    b.quad([0.06, 8.2, 1.45], [0.06, 2.1, 1.45], [0.06, 2.1, -2.9], [0.06, 8.2, -1.1], cloth);
    b.quad([-0.06, 8.2, -1.1], [-0.06, 2.1, -2.9], [-0.06, 2.1, 1.45], [-0.06, 8.2, 1.45], [0.88, 0.82, 0.70]);
    b.quad([0.10, 5.6, -0.4], [0.10, 3.6, -0.4], [0.10, 3.6, -2.0], [0.10, 5.6, -1.7], patch);
    b.triangle([0, 8.75, 1.5], [0, 8.05, 1.5], [0, 8.4, 3.6], [0.85, 0.35, 0.22]);  // pennant
  }));

  // Warden: long robe, hood, staff with a shard.
  add("wardenBody", part((b) => {
    b.cylinder(0, 0, 0, 0.62, 1.55, 0.34, [1, 1, 1], 9);                        // tinted per warden via scale? robe below
    b.gem(0, 1.98, 0, 0.33, [0.94, 0.76, 0.60], 0, 1.05);
    b.cylinder(0, 2.0, 0, 0.45, 2.62, 0.09, [0.92, 0.92, 0.92], 8);
  }));
  add("wardenStaff", part((b) => {
    b.cylinder(0, 0, 0, 0.07, 2.7, 0.07, [0.40, 0.28, 0.18], 6);
    b.gem(0, 2.95, 0, 0.30, [0.55, 0.95, 0.90], 1.2, 1.5);
  }));

  // Fog-wraith: a tattered cone of dark mist with two ember eyes.
  add("wraith", part((b) => {
    b.cylinder(0, 0, 0, 1.05, 3.1, 0.42, [0.10, 0.11, 0.18], 9);
    b.cylinder(0, 2.4, 0, 0.72, 4.15, 0.12, [0.14, 0.15, 0.24], 9);
    b.gem(-0.24, 3.35, 0.52, 0.13, [1.0, 0.45, 0.20], 1.8, 1);
    b.gem(0.24, 3.35, 0.52, 0.13, [1.0, 0.45, 0.20], 1.8, 1);
    for (const side of [-1, 1])
      b.cylinder(side * 0.85, 1.15, 0.25, 0.16, 2.5, 0.30, [0.10, 0.11, 0.18], 6);
  }));

  // Beacon flame and its long rotating beam.
  add("beaconFlame", part((b) => {
    b.gem(0, 0, 0, 1.55, [1.0, 0.72, 0.30], 1.9, 1.35);
    b.gem(0, 0.4, 0, 0.95, [1.0, 0.92, 0.62], 2.2, 1.4);
  }));
  add("beaconBeam", part((b) => {
    const col = [1.0, 0.80, 0.42];
    const sides = 10, len = 270;
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2, a1 = ((i + 1) / sides) * Math.PI * 2;
      b.quad([0, Math.cos(a0) * 1.6, Math.sin(a0) * 1.6],
             [0, Math.cos(a1) * 1.6, Math.sin(a1) * 1.6],
             [len, Math.cos(a1) * 10, Math.sin(a1) * 10],
             [len, Math.cos(a0) * 10, Math.sin(a0) * 10], col, 0.55);
    }
  }));

  // Windmill tower and blades; clouds as flattened merged puffs.
  add("windmill", part((b) => {
    b.cylinder(0, -1, 0, 4.6, 17, 3.2, [0.90, 0.84, 0.72], 10);
    b.cylinder(0, 17, 0, 3.9, 22.5, 0.2, [0.55, 0.30, 0.20], 10);
    b.box(0, 2.2, 4.1, 1.0, 2.2, 0.25, [0.40, 0.27, 0.17]);
    b.box(0, 10.5, 3.65, 0.8, 0.95, 0.22, [1.0, 0.78, 0.42], 0, 0.85);
  }));
  add("windmillBlades", part((b) => {
    // Each blade is a spar plus a sail cloth, rotated in the blade plane.
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      const dx = Math.cos(a), dy = Math.sin(a), px = -dy, py = dx;
      const at = (along, side, z) => [dx * along + px * side, dy * along + py * side, z];
      b.quad(at(0.8, -0.30, 0), at(12.6, -0.30, 0), at(12.6, 0.30, 0), at(0.8, 0.30, 0), [0.45, 0.32, 0.20]);
      b.quad(at(4.6, 0.35, 0.12), at(12.2, 0.35, 0.12), at(12.2, 2.75, 0.12), at(4.6, 2.75, 0.12), [0.94, 0.89, 0.78]);
      b.quad(at(12.2, 2.75, -0.12), at(12.2, 0.35, -0.12), at(4.6, 0.35, -0.12), at(4.6, 2.75, -0.12), [0.86, 0.80, 0.68]);
    }
    b.gem(0, 0, 0.3, 0.85, [0.40, 0.28, 0.18], 0, 0.8);
  }));
  add("cloud", part((b) => {
    const c = [0.98, 0.97, 0.96];
    b.gem(0, 0, 0, 16, c, 0.12, 0.34);
    b.gem(15, -1.5, 4, 11, c, 0.12, 0.34);
    b.gem(-15, -2, -3, 12, c, 0.12, 0.34);
    b.gem(5, 3.5, -5, 10, [1, 1, 1], 0.16, 0.36);
  }));
  add("shard", part((b) => {
    b.gem(0, 0, 0, 0.55, [0.45, 0.95, 0.92], 1.5, 1.9);
    b.gem(0, 0, 0, 0.30, [0.85, 1.0, 0.98], 1.8, 1.9);
  }));
  return meshes;
}

// Pose helpers. `stride` is the walk-cycle phase; speed scales its swing.
export function drawKeeper(r, m, x, y, z, heading, stride, swing, lanternSwing) {
  const bob = Math.abs(Math.sin(stride)) * 0.14 * swing;
  r.drawMesh(m.keeperTorso, modelMatrix(x, y + bob, z, heading));
  const legSwing = Math.sin(stride) * 0.75 * swing;
  for (const [side, phase] of [[-0.24, legSwing], [0.24, -legSwing]]) {
    const lx = x + Math.cos(heading) * side, lz = z - Math.sin(heading) * side;
    r.drawMesh(m.keeperLeg, modelMatrix(lx, y + 0.98 + bob, lz, heading, 1, phase));
  }
  const armSwing = Math.sin(stride) * 0.55 * swing;
  const ax = x - Math.cos(heading) * 0.52, az = z + Math.sin(heading) * 0.52;
  r.drawMesh(m.keeperArm, modelMatrix(ax, y + 1.88 + bob, az, heading, 1, -armSwing));
  const bx = x + Math.cos(heading) * 0.55, bz = z - Math.sin(heading) * 0.55;
  r.drawMesh(m.keeperArm, modelMatrix(bx, y + 1.88 + bob, bz, heading, 1, armSwing * 0.5 - 0.35));
  const lx = bx + Math.sin(heading) * Math.sin(armSwing * 0.5 - 0.35 + lanternSwing) * 0.95;
  const lz = bz + Math.cos(heading) * Math.sin(armSwing * 0.5 - 0.35 + lanternSwing) * 0.95;
  const ly = y + 1.88 + bob - Math.cos(armSwing * 0.5 - 0.35 + lanternSwing) * 0.95;
  r.drawMesh(m.lantern, modelMatrix(lx, ly - 0.35, lz, heading));
  return [lx, ly - 0.35, lz];
}

export function drawSkiff(r, m, boat, time) {
  const bob = Math.sin(time * 1.3 + boat.x * 0.02) * 0.14;
  const model = modelMatrix(boat.x, boat.y + bob, boat.z, boat.heading, 1,
    Math.sin(time * 0.9) * 0.02 + boat.pitch, boat.roll + Math.sin(time * 1.1) * 0.025);
  r.drawMesh(m.skiffHull, model);
  r.drawMesh(m.skiffSail, model);
}

export function drawWarden(r, m, warden, time, faceHeading) {
  const bob = Math.sin(time * 1.6 + warden.x) * 0.05;
  // Robe colour rides on the white body mesh through a tinted second draw is
  // wasteful; instead the robe is drawn from a per-warden cached mesh.
  r.drawMesh(warden.mesh, modelMatrix(warden.x, warden.y + bob, warden.z, faceHeading));
  const sx = warden.x + Math.cos(faceHeading) * 0.72, sz = warden.z - Math.sin(faceHeading) * 0.72;
  r.drawMesh(m.wardenStaff, modelMatrix(sx, warden.y, sz, faceHeading, 1, 0.06));
}

export function makeWardenMesh(gl, robe) {
  const b = new MeshBuilder();
  b.cylinder(0, 0, 0, 0.62, 1.55, 0.34, robe, 9);
  b.cylinder(0, 1.45, 0, 0.40, 1.95, 0.34, robe, 9);
  b.gem(0, 2.18, 0, 0.33, [0.94, 0.76, 0.60], 0, 1.05);
  b.cylinder(0, 2.20, 0, 0.46, 2.84, 0.09, [robe[0] * 0.75, robe[1] * 0.75, robe[2] * 0.75], 8);
  b.box(0, 1.30, 0.36, 0.30, 0.42, 0.10, [0.96, 0.88, 0.70]);       // sash
  return b.upload(gl);
}
