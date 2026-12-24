// WebGL renderer: one flat-shaded program for the whole world, with distance
// fog, a sun, a lantern point-light and emissive "glow" vertices for lamps,
// windows and beacon flames. Water, sky, beams and particles get small
// dedicated programs so each reads the way it should at a glance.

const WORLD_VERT = `
attribute vec3 aPos; attribute vec3 aNor; attribute vec3 aCol; attribute float aGlow;
uniform mat4 uMVP; uniform mat4 uModel;
varying vec3 vCol; varying vec3 vNor; varying vec3 vWorld; varying float vGlow;
void main() {
  vec4 world = uModel * vec4(aPos, 1.0);
  vWorld = world.xyz;
  vNor = normalize(mat3(uModel) * aNor);
  vCol = aCol; vGlow = aGlow;
  gl_Position = uMVP * vec4(aPos, 1.0);
}`;
const WORLD_FRAG = `
precision mediump float;
varying vec3 vCol; varying vec3 vNor; varying vec3 vWorld; varying float vGlow;
uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uSkyCol; uniform vec3 uGroundCol;
uniform vec3 uFogCol; uniform float uFogDensity; uniform vec3 uCamPos;
uniform vec3 uLanternPos; uniform float uLanternRange; uniform float uAlpha;
void main() {
  vec3 n = normalize(vNor);
  float sun = max(dot(n, uSunDir), 0.0);
  vec3 hemi = mix(uGroundCol, uSkyCol, n.y * 0.5 + 0.5);
  vec3 col = vCol * (hemi + uSunCol * sun);
  float ld = distance(vWorld, uLanternPos);
  float lantern = clamp(1.0 - ld / uLanternRange, 0.0, 1.0);
  col += vCol * vec3(1.0, 0.72, 0.38) * lantern * lantern * 0.55;
  col += vCol * vGlow * 1.35;
  float dist = distance(vWorld, uCamPos);
  float fog = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
  col = mix(col, uFogCol, clamp(fog, 0.0, 1.0));
  gl_FragColor = vec4(col, uAlpha);
}`;

const SKY_VERT = `attribute vec2 aPos; varying vec2 vUv;
void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.999, 1.0); }`;
const SKY_FRAG = `
precision mediump float; varying vec2 vUv;
uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uSunTint; uniform vec2 uSunUv; uniform float uStars;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 col = mix(uHorizon, uTop, pow(clamp(vUv.y, 0.0, 1.0), 0.62));
  float d = distance(vUv * vec2(1.7, 1.0), uSunUv * vec2(1.7, 1.0));
  col += uSunTint * (pow(max(0.0, 1.0 - d), 18.0) * 0.85 + pow(max(0.0, 1.0 - d), 3.0) * 0.28);
  vec2 cell = floor(vUv * vec2(320.0, 180.0));
  float star = step(0.997, hash(cell)) * uStars * smoothstep(0.35, 0.9, vUv.y);
  col += vec3(star);
  gl_FragColor = vec4(col, 1.0);
}`;

const POINT_VERT = `
attribute vec3 aPos; attribute vec3 aCol; attribute float aSize;
uniform mat4 uMVP; varying vec3 vCol;
void main(){ vCol = aCol; vec4 mv = uMVP * vec4(aPos, 1.0);
  gl_PointSize = clamp(aSize * 300.0 / max(1.0, -mv.z), 1.0, 15.0); gl_Position = mv; }`;
const POINT_FRAG = `
precision mediump float; varying vec3 vCol;
void main(){ vec2 d = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.08, length(d));
  gl_FragColor = vec4(vCol, a); }`;

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src); gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
  return sh;
}
function program(gl, vert, frag) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vert));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, frag));
  gl.linkProgram(p);
  const uniforms = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); uniforms[info.name] = gl.getUniformLocation(p, info.name); }
  const attribs = {};
  const m = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES);
  for (let i = 0; i < m; i++) { const info = gl.getActiveAttrib(p, i); attribs[info.name] = gl.getAttribLocation(p, info.name); }
  return { p, uniforms, attribs };
}

// Column-major 4x4 helpers, just what the camera needs.
export function perspective(fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2), nf = 1 / (near - far);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
}
export function lookAt(eye, target, up = [0, 1, 0]) {
  const zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
  const zl = Math.hypot(zx, zy, zz) || 1, z = [zx / zl, zy / zl, zz / zl];
  const x = norm(cross(up, z)), y = cross(z, x);
  return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0,
          -dot(x, eye), -dot(y, eye), -dot(z, eye), 1];
}
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function norm(a) { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
export function multiply(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
    for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}
export function modelMatrix(x, y, z, yaw = 0, scale = 1, pitch = 0, roll = 0) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const rotY = [cy, 0, -sy, 0, 0, 1, 0, 0, sy, 0, cy, 0, 0, 0, 0, 1];
  const rotX = [1, 0, 0, 0, 0, cp, sp, 0, 0, -sp, cp, 0, 0, 0, 0, 1];
  const rotZ = [cr, sr, 0, 0, -sr, cr, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const m = multiply(rotY, multiply(rotX, rotZ));
  for (let i = 0; i < 12; i++) m[i] *= scale;
  m[12] = x; m[13] = y; m[14] = z;
  return m;
}
export const IDENTITY = [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];

export class Renderer {
  constructor(canvas) {
    this.gl = canvas.getContext("webgl", { antialias: true, preserveDrawingBuffer: true });
    if (!this.gl) throw new Error("WebGL is not available in this browser.");
    const gl = this.gl;
    this.world = program(gl, WORLD_VERT, WORLD_FRAG);
    this.sky = program(gl, SKY_VERT, SKY_FRAG);
    this.points = program(gl, POINT_VERT, POINT_FRAG);
    this.skyQuad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyQuad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.pointBuffers = { pos: gl.createBuffer(), col: gl.createBuffer(), size: gl.createBuffer() };
    this.light = {
      sunDir: [0.4, 0.8, 0.3], sunCol: [1, 0.9, 0.75], skyCol: [0.45, 0.55, 0.65],
      groundCol: [0.3, 0.32, 0.26], fogCol: [0.75, 0.82, 0.86], fogDensity: 0.0016,
      camPos: [0, 0, 0], lanternPos: [0, -100, 0], lanternRange: 46,
    };
    this.viewProj = IDENTITY;
  }
  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const w = Math.floor(innerWidth * dpr), h = Math.floor(innerHeight * dpr);
    if (this.gl.canvas.width !== w || this.gl.canvas.height !== h) {
      this.gl.canvas.width = w; this.gl.canvas.height = h;
    }
    this.gl.viewport(0, 0, w, h);
    return w / h;
  }
  setCamera(eye, target, fovY = 1.05) {
    const aspect = this.resize();
    this.viewProj = multiply(perspective(fovY, aspect, 0.3, 4200), lookAt(eye, target));
    this.light.camPos = eye;
    this.eye = eye; this.target = target;
  }
  drawSky(top, horizon, sunTint, sunUv, stars) {
    const gl = this.gl, s = this.sky;
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    gl.useProgram(s.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyQuad);
    gl.enableVertexAttribArray(s.attribs.aPos);
    gl.vertexAttribPointer(s.attribs.aPos, 2, gl.FLOAT, false, 0, 0);
    gl.uniform3fv(s.uniforms.uTop, top);
    gl.uniform3fv(s.uniforms.uHorizon, horizon);
    gl.uniform3fv(s.uniforms.uSunTint, sunTint);
    gl.uniform2fv(s.uniforms.uSunUv, sunUv);
    gl.uniform1f(s.uniforms.uStars, stars);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.depthMask(true); gl.enable(gl.DEPTH_TEST);
  }
  beginWorld() {
    const gl = this.gl, w = this.world, L = this.light;
    gl.useProgram(w.p);
    gl.uniform3fv(w.uniforms.uSunDir, L.sunDir);
    gl.uniform3fv(w.uniforms.uSunCol, L.sunCol);
    gl.uniform3fv(w.uniforms.uSkyCol, L.skyCol);
    gl.uniform3fv(w.uniforms.uGroundCol, L.groundCol);
    gl.uniform3fv(w.uniforms.uFogCol, L.fogCol);
    gl.uniform1f(w.uniforms.uFogDensity, L.fogDensity);
    gl.uniform3fv(w.uniforms.uCamPos, L.camPos);
    gl.uniform3fv(w.uniforms.uLanternPos, L.lanternPos);
    gl.uniform1f(w.uniforms.uLanternRange, L.lanternRange);
    gl.uniform1f(w.uniforms.uAlpha, 1);
  }
  drawMesh(mesh, model = IDENTITY, alpha = 1) {
    const gl = this.gl, w = this.world;
    gl.uniformMatrix4fv(w.uniforms.uModel, false, model);
    gl.uniformMatrix4fv(w.uniforms.uMVP, false, multiply(this.viewProj, model));
    gl.uniform1f(w.uniforms.uAlpha, alpha);
    const bind = (attr, part) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, part.buf);
      gl.enableVertexAttribArray(attr);
      gl.vertexAttribPointer(attr, part.size, gl.FLOAT, false, 0, 0);
    };
    bind(w.attribs.aPos, mesh.pos); bind(w.attribs.aNor, mesh.nor);
    bind(w.attribs.aCol, mesh.col); bind(w.attribs.aGlow, mesh.glow);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  }
  drawParticles(list) {
    if (!list.length) return;
    const gl = this.gl, p = this.points;
    const pos = new Float32Array(list.length * 3), col = new Float32Array(list.length * 3);
    const size = new Float32Array(list.length);
    list.forEach((pt, i) => {
      pos.set([pt.x, pt.y, pt.z], i * 3);
      col.set(pt.color, i * 3);
      size[i] = pt.size;
    });
    gl.useProgram(p.p);
    gl.uniformMatrix4fv(p.uniforms.uMVP, false, this.viewProj);
    const bind = (attr, buf, data, n) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(attr);
      gl.vertexAttribPointer(attr, n, gl.FLOAT, false, 0, 0);
    };
    bind(p.attribs.aPos, this.pointBuffers.pos, pos, 3);
    bind(p.attribs.aCol, this.pointBuffers.col, col, 3);
    bind(p.attribs.aSize, this.pointBuffers.size, size, 1);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.drawArrays(gl.POINTS, 0, list.length);
    gl.depthMask(true); gl.disable(gl.BLEND);
  }
}
