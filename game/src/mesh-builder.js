// A tiny flat-shaded geometry builder. Everything in Veyra — towers, pines,
// hulls, wardens — is boxes, cones, cylinders and prisms pushed into one
// buffer per batch, so the whole static world draws in a handful of calls.

export class MeshBuilder {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.glow = []; }
  get vertexCount() { return this.pos.length / 3; }

  triangle(a, b, c, color, glow = 0) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    for (const p of [a, b, c]) {
      this.pos.push(p[0], p[1], p[2]);
      this.nor.push(nx, ny, nz);
      this.col.push(color[0], color[1], color[2]);
      this.glow.push(glow);
    }
  }
  quad(a, b, c, d, color, glow = 0) { this.triangle(a, b, c, color, glow); this.triangle(a, c, d, color, glow); }

  // Axis-aligned or yaw-rotated box centred at (x, y, z), sizes are half-extents.
  box(x, y, z, hx, hy, hz, color, yaw = 0, glow = 0) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const corner = (lx, ly, lz) => [x + lx * c - lz * s, y + ly, z + lx * s + lz * c];
    const p = [
      corner(-hx, -hy, -hz), corner(hx, -hy, -hz), corner(hx, -hy, hz), corner(-hx, -hy, hz),
      corner(-hx, hy, -hz), corner(hx, hy, -hz), corner(hx, hy, hz), corner(-hx, hy, hz),
    ];
    const shade = (f) => [color[0] * f, color[1] * f, color[2] * f];
    this.quad(p[4], p[5], p[6], p[7], shade(1.08), glow);            // top
    this.quad(p[1], p[0], p[3], p[2], shade(0.55), glow);            // bottom
    this.quad(p[0], p[1], p[5], p[4], shade(0.88), glow);
    this.quad(p[1], p[2], p[6], p[5], shade(0.78), glow);
    this.quad(p[2], p[3], p[7], p[6], shade(0.94), glow);
    this.quad(p[3], p[0], p[4], p[7], shade(0.70), glow);
  }

  // Tapered cylinder / cone between two heights, `sides` flat facets.
  cylinder(x, y0, z, r0, y1, r1, color, sides = 8, glow = 0, yaw = 0) {
    for (let i = 0; i < sides; i++) {
      const a0 = yaw + (i / sides) * Math.PI * 2, a1 = yaw + ((i + 1) / sides) * Math.PI * 2;
      const f = 0.82 + 0.18 * Math.cos(a0 + 0.7);
      const tint = [color[0] * f, color[1] * f, color[2] * f];
      this.quad(
        [x + Math.cos(a0) * r0, y0, z + Math.sin(a0) * r0],
        [x + Math.cos(a1) * r0, y0, z + Math.sin(a1) * r0],
        [x + Math.cos(a1) * r1, y1, z + Math.sin(a1) * r1],
        [x + Math.cos(a0) * r1, y1, z + Math.sin(a0) * r1], tint, glow);
    }
    if (r1 > 0.01) {  // cap
      for (let i = 0; i < sides; i++) {
        const a0 = yaw + (i / sides) * Math.PI * 2, a1 = yaw + ((i + 1) / sides) * Math.PI * 2;
        this.triangle([x, y1, z],
          [x + Math.cos(a1) * r1, y1, z + Math.sin(a1) * r1],
          [x + Math.cos(a0) * r1, y1, z + Math.sin(a0) * r1],
          [color[0] * 1.1, color[1] * 1.1, color[2] * 1.1], glow);
      }
    }
  }

  // Roof prism: ridge along local X.
  prism(x, y, z, hx, hy, hz, color, yaw = 0, glow = 0) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const p = (lx, ly, lz) => [x + lx * c - lz * s, y + ly, z + lx * s + lz * c];
    const shade = (f) => [color[0] * f, color[1] * f, color[2] * f];
    this.quad(p(-hx, 0, -hz), p(hx, 0, -hz), p(hx, hy, 0), p(-hx, hy, 0), shade(0.9), glow);
    this.quad(p(hx, 0, hz), p(-hx, 0, hz), p(-hx, hy, 0), p(hx, hy, 0), shade(1.05), glow);
    this.triangle(p(-hx, 0, hz), p(-hx, 0, -hz), p(-hx, hy, 0), shade(0.75), glow);
    this.triangle(p(hx, 0, -hz), p(hx, 0, hz), p(hx, hy, 0), shade(0.8), glow);
  }

  // Octahedron gem / lamp / shard.
  gem(x, y, z, r, color, glow = 1, stretch = 1.6) {
    const top = [x, y + r * stretch, z], bot = [x, y - r * stretch, z];
    const ring = [[x + r, y, z], [x, y, z + r], [x - r, y, z], [x, y, z - r]];
    for (let i = 0; i < 4; i++) {
      const a = ring[i], b = ring[(i + 1) % 4];
      this.triangle(top, b, a, color, glow);
      this.triangle(bot, a, b, [color[0] * 0.7, color[1] * 0.7, color[2] * 0.7], glow);
    }
  }

  upload(gl) {
    const make = (data, size) => {
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      return { buf, size };
    };
    return {
      count: this.vertexCount,
      pos: make(this.pos, 3), nor: make(this.nor, 3),
      col: make(this.col, 3), glow: make(this.glow, 1),
    };
  }
}

export function mixColor(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
export function scaleColor(a, f) { return [a[0] * f, a[1] * f, a[2] * f]; }
