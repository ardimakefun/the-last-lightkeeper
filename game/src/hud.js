// The chart and the heads-up display. The map is painted from the same
// height function as the terrain, so a coastline on the chart is the
// coastline under the skiff. Unlit islands stay fogged on the chart until
// their beacon burns the fog away — the map itself is the progress bar.
import { ISLANDS, BEACONS, LANDMARKS, CAUSEWAYS, WORLD_SIZE } from "./world-data.js";
import { heightAt } from "./terrain.js";

const INK = "#f3e9d2", DIM = "#cdbfa3", PANEL = "rgba(16, 26, 34, 0.88)";
const GOLD = "#f2b950", TEAL = "#63e2d4", RED = "#e86a5a";

export function buildChartCanvas() {
  const S = 720, canvas = document.createElement("canvas");
  canvas.width = canvas.height = S;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(S, S);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const x = (i / S - 0.5) * WORLD_SIZE, z = (j / S - 0.5) * WORLD_SIZE;
    const h = heightAt(x, z);
    let r, g, b;
    if (h < 0.2) { const d = Math.min(1, -h / 16); r = 24 - d * 10; g = 74 - d * 30; b = 92 - d * 34; }
    else if (h < 2.2) { r = 222; g = 196; b = 142; }
    else if (h < 30) { const t = h / 30; r = 66 + t * 34; g = 132 - t * 18; b = 72; }
    else if (h < 58) { r = 112; g = 116; b = 92; }
    else { r = 240; g = 242; b = 246; }
    const o = (j * S + i) * 4;
    img.data[o] = r; img.data[o + 1] = g; img.data[o + 2] = b; img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  // Causeways drawn as pale stone roads over the water.
  ctx.strokeStyle = "rgba(238, 226, 196, 0.95)"; ctx.lineWidth = 3; ctx.lineCap = "round";
  for (const road of CAUSEWAYS) {
    ctx.beginPath();
    ctx.moveTo((road.ax / WORLD_SIZE + 0.5) * S, (road.az / WORLD_SIZE + 0.5) * S);
    ctx.lineTo((road.bx / WORLD_SIZE + 0.5) * S, (road.bz / WORLD_SIZE + 0.5) * S);
    ctx.stroke();
  }
  return canvas;
}

function panel(ctx, x, y, w, h, radius = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = PANEL; ctx.fill();
  ctx.strokeStyle = "rgba(242, 185, 80, 0.55)"; ctx.lineWidth = 1.5; ctx.stroke();
}
function text(ctx, str, x, y, size, color = INK, weight = 600, align = "left") {
  ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "alphabetic";
  ctx.fillText(str, x, y);
}

export class Hud {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.chart = buildChartCanvas();
  }
  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    this.w = innerWidth; this.h = innerHeight;
    this.canvas.width = Math.floor(this.w * dpr);
    this.canvas.height = Math.floor(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  worldToChart(x, z, cx, cy, scale) {
    return [cx + x * scale, cy + z * scale];
  }

  draw(state) {
    const ctx = this.ctx, W = this.w, H = this.h;
    ctx.clearRect(0, 0, W, H);
    if (state.mode === "title") return this.drawTitle(state);
    if (state.mode === "map") return this.drawFullMap(state);
    this.drawCompass(state);
    this.drawQuestPanel(state);
    this.drawMinimap(state);
    this.drawBars(state);
    if (state.prompt) this.drawPrompt(state);
    if (state.dialogue) this.drawDialogue(state);
    if (state.toast && state.time < state.toast.until) this.drawToast(state);
    if (state.mode === "won") this.drawDawn(state);
    if (state.channel > 0) this.drawChannel(state);
  }

  drawTitle(state) {
    const ctx = this.ctx, W = this.w, H = this.h;
    const grad = ctx.createLinearGradient(0, H * 0.35, 0, H);
    grad.addColorStop(0, "rgba(8, 16, 24, 0)");
    grad.addColorStop(1, "rgba(8, 16, 24, 0.82)");
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
    text(ctx, "THE LAST LIGHTKEEPER", W / 2, H * 0.60, Math.min(64, W * 0.052), INK, 700, "center");
    text(ctx, "Relight the 9 beacons of Veyra before the tide swallows the roads.",
      W / 2, H * 0.60 + 40, 21, GOLD, 600, "center");
    text(ctx, "7 islands  ·  24 landmarks  ·  10 tide-roads  ·  cross on foot or by skiff",
      W / 2, H * 0.60 + 72, 16, DIM, 500, "center");
    const bw = 300, bh = 54, bx = W / 2 - bw / 2, by = H * 0.60 + 96;
    panel(ctx, bx, by, bw, bh, 14);
    text(ctx, state.hasSave ? "Continue the watch  (Enter)" : "Begin the watch  (Enter)",
      W / 2, by + 35, 20, INK, 700, "center");
    text(ctx, "WASD move · mouse camera · Shift sprint · Space jump · E interact · F lantern flare · M chart",
      W / 2, by + bh + 34, 15, DIM, 500, "center");
  }

  drawCompass(state) {
    const ctx = this.ctx, W = this.w;
    const w = Math.min(440, W * 0.40), x = W / 2 - w / 2, y = 14;
    panel(ctx, x, y, w, 40, 20);
    const heading = state.cameraHeading;              // radians, 0 = north (-z)
    const dirs = [["N", 0], ["NE", Math.PI / 4], ["E", Math.PI / 2], ["SE", 3 * Math.PI / 4],
                  ["S", Math.PI], ["SW", -3 * Math.PI / 4], ["W", -Math.PI / 2], ["NW", -Math.PI / 4]];
    ctx.save();
    ctx.beginPath(); ctx.roundRect(x + 8, y + 4, w - 16, 32, 16); ctx.clip();
    for (const [label, ang] of dirs) {
      let rel = ang - heading;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      if (Math.abs(rel) > 1.25) continue;
      text(ctx, label, W / 2 + (rel / 1.25) * (w / 2 - 26), y + 27, label.length > 1 ? 14 : 17,
        label === "N" ? GOLD : INK, 700, "center");
    }
    // Beacon pips on the compass: gold lit, hollow unlit, the routed one ringed.
    BEACONS.forEach((beacon, i) => {
      const dx = beacon.x - state.player.x, dz = beacon.z - state.player.z;
      let rel = Math.atan2(dx, -dz) - heading;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      if (Math.abs(rel) > 1.25) return;
      const px = W / 2 + (rel / 1.25) * (w / 2 - 26);
      ctx.beginPath(); ctx.arc(px, y + 33, state.route === i ? 5 : 3.6, 0, Math.PI * 2);
      if (state.lit[i]) { ctx.fillStyle = GOLD; ctx.fill(); }
      else { ctx.strokeStyle = DIM; ctx.lineWidth = 1.6; ctx.stroke(); }
      if (state.route === i) { ctx.strokeStyle = TEAL; ctx.lineWidth = 2; ctx.stroke(); }
    });
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(W / 2 - 6, y + 2); ctx.lineTo(W / 2 + 6, y + 2); ctx.lineTo(W / 2, y + 11);
    ctx.closePath(); ctx.fillStyle = GOLD; ctx.fill();
  }

  drawQuestPanel(state) {
    const ctx = this.ctx;
    const litCount = state.lit.filter(Boolean).length;
    const target = BEACONS[state.route];
    const dist = Math.round(Math.hypot(target.x - state.player.x, target.z - state.player.z));
    panel(ctx, 18, 18, 340, 118);
    text(ctx, "THE LAST LIGHTKEEPER", 36, 46, 15, GOLD, 700);
    text(ctx, `Relight the 9 beacons — ${litCount} / 9 burning`, 36, 72, 19, INK, 700);
    text(ctx, state.lit[state.route]
      ? `Route: ${target.name} (lit) · ${dist} m`
      : `Route: ${target.name}, ${ISLANDS[target.island].name} · ${dist} m`, 36, 97, 15, DIM, 500);
    // Tide gauge: the mechanic that decides every route.
    const tideT = state.tideLevel;                    // -1 ebb .. 1 flood
    text(ctx, tideT > 0.45 ? "Flood tide — causeways drowned, sail" :
              tideT < -0.45 ? "Ebb tide — causeways open, walk" : "Turning tide — mind the roads",
      36, 121, 14, TEAL, 600);
    const gx = 242, gy = 108, gw = 88;
    ctx.fillStyle = "rgba(255,255,255,0.16)"; ctx.fillRect(gx, gy, gw, 7);
    ctx.fillStyle = TEAL; ctx.fillRect(gx, gy, gw * ((tideT + 1) / 2), 7);
  }

  drawMinimap(state) {
    const ctx = this.ctx, W = this.w;
    const R = 92, cx = W - R - 22, cy = R + 22;
    const scale = R / 430;                            // metres -> px, 430 m view radius
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();
    const chartScale = (this.chart.width / WORLD_SIZE) / scale;
    const srcHalf = R / scale * (this.chart.width / WORLD_SIZE);
    const sx = (state.player.x / WORLD_SIZE + 0.5) * this.chart.width - srcHalf;
    const sy = (state.player.z / WORLD_SIZE + 0.5) * this.chart.height - srcHalf;
    ctx.drawImage(this.chart, sx, sy, srcHalf * 2, srcHalf * 2, cx - R, cy - R, R * 2, R * 2);
    void chartScale;
    // Fog over unlit islands, even on the minimap.
    ISLANDS.forEach((isle, i) => {
      const islandLit = BEACONS.some((b, bi) => b.island === i && state.lit[bi]);
      if (islandLit) return;
      const [px, py] = [cx + (isle.x - state.player.x) * scale, cy + (isle.z - state.player.z) * scale];
      const grad = ctx.createRadialGradient(px, py, 4, px, py, isle.r * scale);
      grad.addColorStop(0, "rgba(190, 200, 208, 0.88)");
      grad.addColorStop(1, "rgba(190, 200, 208, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(px, py, isle.r * scale, 0, Math.PI * 2); ctx.fill();
    });
    // Route line to the chosen beacon.
    const target = BEACONS[state.route];
    ctx.strokeStyle = TEAL; ctx.lineWidth = 2.4; ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.moveTo(cx, cy);
    ctx.lineTo(cx + (target.x - state.player.x) * scale, cy + (target.z - state.player.z) * scale);
    ctx.stroke(); ctx.setLineDash([]);
    BEACONS.forEach((beacon, i) => {
      const px = cx + (beacon.x - state.player.x) * scale;
      const py = cy + (beacon.z - state.player.z) * scale;
      if (Math.hypot(px - cx, py - cy) > R - 6) return;
      ctx.beginPath(); ctx.arc(px, py, 4.6, 0, Math.PI * 2);
      ctx.fillStyle = state.lit[i] ? GOLD : "#5a6672"; ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.stroke();
    });
    // Player arrow, rotated to heading (map north is up).
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(state.player.heading);
    ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(6.5, 7); ctx.lineTo(0, 3.4); ctx.lineTo(-6.5, 7);
    ctx.closePath(); ctx.fillStyle = "#ffffff"; ctx.fill();
    ctx.strokeStyle = "#20303c"; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.restore();
    ctx.restore();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(242, 185, 80, 0.8)"; ctx.lineWidth = 2.4; ctx.stroke();
    text(ctx, "N", cx, cy - R - 7, 15, GOLD, 700, "center");
    text(ctx, "M — chart", cx, cy + R + 22, 13.5, DIM, 600, "center");
  }

  drawBars(state) {
    const ctx = this.ctx, H = this.h;
    panel(ctx, 18, H - 108, 336, 90);
    const bar = (label, y, frac, color) => {
      text(ctx, label, 36, y + 5, 13, DIM, 700);
      ctx.fillStyle = "rgba(255,255,255,0.16)"; ctx.fillRect(104, y - 6, 228, 11);
      ctx.fillStyle = color; ctx.fillRect(104, y - 6, 228 * Math.max(0, Math.min(1, frac)), 11);
    };
    bar("HEALTH", H - 76, state.player.health / 100, RED);
    bar("STAMINA", H - 50, state.player.stamina / 100, TEAL);
    text(ctx, `✦ ${state.shards} tide-shards   ·   lantern ${state.lanternLevel}   ·   ${state.inBoat ? "sailing the skiff" : "on foot"}`,
      36, H - 26, 14.5, INK, 600);
  }

  drawPrompt(state) {
    const ctx = this.ctx, W = this.w, H = this.h;
    const label = state.prompt;
    ctx.font = "600 17px Georgia, serif";
    const w = ctx.measureText(label).width + 44;
    panel(ctx, W / 2 - w / 2, H - 168, w, 42, 21);
    text(ctx, label, W / 2, H - 141, 17, INK, 600, "center");
  }
  drawChannel(state) {
    const ctx = this.ctx, W = this.w, H = this.h;
    panel(ctx, W / 2 - 170, H - 226, 340, 46, 12);
    text(ctx, "Relighting the beacon… hold your ground", W / 2, H - 208, 15, GOLD, 700, "center");
    ctx.fillStyle = "rgba(255,255,255,0.18)"; ctx.fillRect(W / 2 - 150, H - 198, 300, 9);
    ctx.fillStyle = GOLD; ctx.fillRect(W / 2 - 150, H - 198, 300 * state.channel, 9);
  }
  drawDialogue(state) {
    const ctx = this.ctx, W = this.w, H = this.h;
    const w = Math.min(720, W - 80), x = W / 2 - w / 2, y = H - 252;
    panel(ctx, x, y, w, 108);
    text(ctx, state.dialogue.name, x + 26, y + 34, 17, GOLD, 700);
    ctx.font = "500 17px Georgia, serif"; ctx.fillStyle = INK; ctx.textAlign = "left";
    const words = state.dialogue.line.split(" ");
    let line = "", ly = y + 62;
    for (const word of words) {
      if (ctx.measureText(line + word).width > w - 52) { ctx.fillText(line, x + 26, ly); ly += 24; line = ""; }
      line += word + " ";
    }
    ctx.fillText(line, x + 26, ly);
  }
  drawToast(state) {
    const ctx = this.ctx, W = this.w;
    ctx.font = "700 19px Georgia, serif";
    const w = ctx.measureText(state.toast.text).width + 52;
    panel(ctx, W / 2 - w / 2, 70, w, 48, 12);
    text(ctx, state.toast.text, W / 2, 101, 19, GOLD, 700, "center");
  }

  drawFullMap(state) {
    const ctx = this.ctx, W = this.w, H = this.h;
    ctx.fillStyle = "rgba(7, 14, 20, 0.72)"; ctx.fillRect(0, 0, W, H);
    const size = Math.min(H - 90, W - 430);
    const x0 = 44, y0 = (H - size) / 2, scale = size / WORLD_SIZE;
    const toMap = (x, z) => [x0 + (x / WORLD_SIZE + 0.5) * size, y0 + (z / WORLD_SIZE + 0.5) * size];
    panel(ctx, x0 - 12, y0 - 12, size + 24, size + 24, 16);
    ctx.save();
    ctx.beginPath(); ctx.roundRect(x0, y0, size, size, 10); ctx.clip();
    ctx.drawImage(this.chart, x0, y0, size, size);
    ISLANDS.forEach((isle, i) => {
      const islandLit = BEACONS.some((b, bi) => b.island === i && state.lit[bi]);
      if (islandLit) return;
      const [px, py] = toMap(isle.x, isle.z);
      const grad = ctx.createRadialGradient(px, py, 6, px, py, isle.r * scale);
      grad.addColorStop(0, "rgba(196, 206, 214, 0.94)");
      grad.addColorStop(0.75, "rgba(196, 206, 214, 0.82)");
      grad.addColorStop(1, "rgba(196, 206, 214, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(px, py, isle.r * scale, 0, Math.PI * 2); ctx.fill();
      text(ctx, "?", px, py + 10, 30, "#5a6672", 700, "center");
    });
    // The chosen route, dashed, with its distance.
    const target = BEACONS[state.route];
    const [px, py] = toMap(state.player.x, state.player.z);
    const [tx, ty] = toMap(target.x, target.z);
    ctx.strokeStyle = TEAL; ctx.lineWidth = 3; ctx.setLineDash([9, 7]);
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(tx, ty); ctx.stroke(); ctx.setLineDash([]);
    // Island and landmark names on charted land.
    ISLANDS.forEach((isle, i) => {
      const islandLit = BEACONS.some((b, bi) => b.island === i && state.lit[bi]);
      if (!islandLit) return;
      const [lx, ly] = toMap(isle.x, isle.z);
      text(ctx, isle.name.toUpperCase(), lx, ly - isle.r * scale * 0.52, 14.5, "#20303c", 700, "center");
    });
    ctx.font = "600 11.5px Georgia, serif";
    for (const mark of LANDMARKS) {
      const islandLit = BEACONS.some((b, bi) => b.island === mark.island && state.lit[bi]);
      if (!islandLit) continue;
      const [lx, ly] = toMap(mark.x, mark.z);
      ctx.fillStyle = "#31424e"; ctx.textAlign = "center";
      ctx.beginPath(); ctx.arc(lx, ly, 2.4, 0, Math.PI * 2); ctx.fill();
    }
    BEACONS.forEach((beacon, i) => {
      const [bx, by] = toMap(beacon.x, beacon.z);
      ctx.beginPath(); ctx.arc(bx, by, state.route === i ? 10 : 7.5, 0, Math.PI * 2);
      ctx.fillStyle = state.lit[i] ? GOLD : "#46525e"; ctx.fill();
      ctx.strokeStyle = state.route === i ? TEAL : INK; ctx.lineWidth = state.route === i ? 3 : 1.6; ctx.stroke();
      text(ctx, String(i + 1), bx, by + 4.5, 12, "#20303c", 700, "center");
    });
    ctx.save(); ctx.translate(px, py); ctx.rotate(state.player.heading);
    ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(8.5, 9); ctx.lineTo(0, 4.4); ctx.lineTo(-8.5, 9);
    ctx.closePath(); ctx.fillStyle = "#ffffff"; ctx.fill();
    ctx.strokeStyle = "#20303c"; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.restore();
    ctx.restore();
    // Legend / route card.
    const lx = x0 + size + 44, lw = W - lx - 36;
    panel(ctx, lx, y0 - 12, lw, size + 24, 16);
    const litCount = state.lit.filter(Boolean).length;
    text(ctx, "THE CHART OF VEYRA", lx + 26, y0 + 30, 16, GOLD, 700);
    text(ctx, `${litCount} / 9 beacons burning`, lx + 26, y0 + 60, 22, INK, 700);
    text(ctx, "Fogged islands are uncharted. Light a", lx + 26, y0 + 90, 15, DIM, 500);
    text(ctx, "beacon and its island draws itself.", lx + 26, y0 + 112, 15, DIM, 500);
    let ly = y0 + 152;
    BEACONS.forEach((beacon, i) => {
      ctx.beginPath(); ctx.arc(lx + 34, ly - 5, 8, 0, Math.PI * 2);
      ctx.fillStyle = state.lit[i] ? GOLD : "#46525e"; ctx.fill();
      if (state.route === i) { ctx.strokeStyle = TEAL; ctx.lineWidth = 2.6; ctx.stroke(); }
      text(ctx, String(i + 1), lx + 34, ly, 12, "#20303c", 700, "center");
      const d = Math.round(Math.hypot(beacon.x - state.player.x, beacon.z - state.player.z));
      text(ctx, `${beacon.name}`, lx + 54, ly, 16, state.lit[i] ? DIM : INK, 600);
      text(ctx, state.lit[i] ? "burning" : `${d} m`, lx + lw - 26, ly, 14.5,
        state.lit[i] ? GOLD : TEAL, 600, "right");
      ly += 34;
    });
    ly += 12;
    text(ctx, "24 landmarks · 12 wardens · 36 tide-shards", lx + 26, ly, 15, INK, 600); ly += 26;
    text(ctx, "Pale roads are causeways — open at ebb,", lx + 26, ly, 15, DIM, 500); ly += 22;
    text(ctx, "drowned at flood. Sail when they drown.", lx + 26, ly, 15, DIM, 500); ly += 34;
    text(ctx, "Tab / click a beacon — set route", lx + 26, ly, 15, INK, 600); ly += 24;
    text(ctx, "M or Esc — close chart", lx + 26, ly, 15, INK, 600);
    this.mapGeometry = { x0, y0, size };
  }

  drawDawn(state) {
    const ctx = this.ctx, W = this.w, H = this.h;
    ctx.fillStyle = "rgba(10, 18, 26, 0.55)"; ctx.fillRect(0, 0, W, H);
    panel(ctx, W / 2 - 330, H / 2 - 170, 660, 340, 18);
    text(ctx, "DAWN RETURNS TO VEYRA", W / 2, H / 2 - 104, 36, GOLD, 700, "center");
    text(ctx, "All 9 beacons burn. The fog lets go of the archipelago,", W / 2, H / 2 - 58, 18, INK, 500, "center");
    text(ctx, "the causeways hold, and the chart is whole at last.", W / 2, H / 2 - 32, 18, INK, 500, "center");
    const mins = Math.floor(state.elapsed / 60), secs = Math.floor(state.elapsed % 60);
    text(ctx, `The watch took ${mins}:${String(secs).padStart(2, "0")}  ·  ${state.shardsCollected} / 36 tide-shards found`,
      W / 2, H / 2 + 22, 18, DIM, 600, "center");
    text(ctx, `7 islands charted  ·  24 landmarks  ·  ${state.flares} lantern flares lit`,
      W / 2, H / 2 + 52, 16, DIM, 500, "center");
    text(ctx, "Press Enter to keep sailing the free sea", W / 2, H / 2 + 116, 18, INK, 700, "center");
  }
}
