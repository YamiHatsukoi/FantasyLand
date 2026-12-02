/**
 * Sân đấu Tactics Fantasy, dựng theo chủ đề (src/tactics/engine/arenas.ts): bầu trời, đất, mặt bàn cờ
 * (6 kiểu lát, 8 hoa văn giữa sân), hàng chờ, đèn, cờ, hoa, cây HD-2D, hạt bay và các công trình
 * (hồ, biển, biển mây, cột đá, pha lê, nấm, tượng, đảo bay, cực quang, trăng, cột sáng).
 * Lưới lục giác là một lớp mỏng nằm sát mặt sân, chỉ hiện mờ khi đang cầm tướng (như TFT).
 *
 * Texture vẽ pixel art bằng code theo chuẩn 32 px = 1 đơn vị, ánh sáng trên-trái.
 * Tối ưu điện thoại: vật tĩnh gộp lưới theo vật liệu, không đổ bóng thật (bóng giả ở blob.ts),
 * hạt bay là MỘT hệ Points.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { blobGeo, blobMat } from "./blob";
import type { ArenaTheme, BoardCut, Emblem, ParticleKind } from "../engine/arenas";

export interface ArenaHandles {
  root: THREE.Group;
  /** Lưới ô của nửa sân mình / đối thủ (đổi độ mờ khi kéo tướng). */
  gridMine: THREE.Mesh; gridFoe: THREE.Mesh;
  /** Ô đang trỏ khi kéo tướng. */
  hover: THREE.Mesh;
  flickers: THREE.Object3D[]; waves: THREE.Object3D[];
  /** Hoạt cảnh mỗi khung (nước, hạt bay, đảo bay…); `px` = chiều cao khung vẽ tính bằng điểm ảnh. */
  tick(t: number, dt: number, px: number): void;
  dispose(): void;
}

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/** Làm tối / sáng một màu hex theo hệ số (k < 1 tối đi). */
function shade(hex: string, k: number): string {
  const c = new THREE.Color(hex);
  if (k < 1) c.multiplyScalar(k); else c.lerp(new THREE.Color("#ffffff"), k - 1);
  return `#${c.getHexString()}`;
}

function toTex(c: HTMLCanvasElement, repeat = 1): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  return t;
}
const canvas = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")!] as const; };

// ================================================================ mặt bàn cờ
/** Lát nền theo kiểu (32 px / đv). */
function paveBoard(g: CanvasRenderingContext2D, W: number, H: number, cut: BoardCut, b: ArenaTheme["board"]) {
  const pal = b.pal, lo = shade(b.grout, 0.8);
  const pick = () => pal[Math.floor(rnd() * pal.length)];
  const speck = (x: number, y: number, w: number, h: number, n: number) => { for (let i = 0; i < n; i++) { g.fillStyle = pick(); g.fillRect(x + Math.floor(rnd() * w), y + Math.floor(rnd() * h), 1, 1); } };
  g.fillStyle = b.grout; g.fillRect(0, 0, W, H);
  const stone = (x: number, y: number, w: number, h: number, base = pick()) => {
    g.fillStyle = base; g.fillRect(x + 1, y + 1, w - 2, h - 2);
    speck(x + 2, y + 2, w - 4, h - 4, (w * h) / 60);
    g.fillStyle = b.hi; g.fillRect(x + 1, y + 1, w - 2, 1);
    g.fillStyle = lo; g.fillRect(x + 1, y + h - 1, w - 1, 1);
  };
  if (cut === "slab") {
    let y = 0;
    while (y < H) { const h = 44 + Math.floor(rnd() * 3) * 6; let x = -Math.floor(rnd() * 48); while (x < W) { const w = 60 + Math.floor(rnd() * 4) * 12; stone(x, y, w, h); x += w; } y += h; }
  } else if (cut === "brick") {
    for (let y = 0, r = 0; y < H; y += 24, r++) for (let x = r % 2 ? -24 : 0; x < W; x += 48) stone(x, y, 48, 24);
  } else if (cut === "tile") {
    for (let y = 0; y < H; y += 32) for (let x = 0; x < W; x += 32) {
      stone(x, y, 32, 32);
      g.fillStyle = shade(b.hi, 1); g.fillRect(x + 1, y + 1, 1, 30);
      g.fillStyle = lo; g.fillRect(x + 30, y + 1, 1, 30);
    }
  } else if (cut === "plank") {
    for (let y = 0; y < H; y += 18) {
      let x = -Math.floor(rnd() * 120);
      while (x < W) {
        const w = 96 + Math.floor(rnd() * 4) * 32, base = pick();
        stone(x, y, w, 18, base);
        for (let k = 0; k < 3; k++) { g.fillStyle = shade(base, 0.88); g.fillRect(x + 4 + Math.floor(rnd() * 20), y + 4 + k * 4, w - 30, 1); }
        g.fillStyle = shade(b.grout, 0.7); g.fillRect(x + 4, y + 8, 2, 2); g.fillRect(x + w - 6, y + 8, 2, 2);
        x += w;
      }
    }
  } else if (cut === "check") {
    for (let y = 0, r = 0; y < H; y += 64, r++) for (let x = 0, c = 0; x < W; x += 64, c++) {
      const dark = (r + c) % 2 === 1;
      stone(x, y, 64, 64, dark ? pal[2 + Math.floor(rnd() * 2)] : pal[Math.floor(rnd() * 2)]);
      // vân đá
      g.fillStyle = shade(b.grout, 1.05);
      let vx = x + rnd() * 64, vy = y + 2;
      for (let s = 0; s < 70; s++) { vx += rnd() * 2 - 1; vy += 0.9; if (vx > x + 2 && vx < x + 62 && vy < y + 62) g.fillRect(Math.round(vx), Math.round(vy), 1, 1); }
    }
  } else {
    // cobble: đá cuội lệch hàng
    for (let y = 0, r = 0; y < H; y += 22, r++) {
      let x = (r % 2) * -11 - Math.floor(rnd() * 6);
      while (x < W) {
        const w = 18 + Math.floor(rnd() * 12), h = 20 + Math.floor(rnd() * 2);
        g.fillStyle = pick(); g.fillRect(x + 2, y + 1, w - 3, h - 2); g.fillRect(x + 1, y + 2, w - 1, h - 4);
        speck(x + 2, y + 2, w - 4, h - 4, (w * h) / 40);
        g.fillStyle = b.hi; g.fillRect(x + 2, y + 1, w - 4, 1);
        g.fillStyle = lo; g.fillRect(x + 2, y + h - 2, w - 4, 1);
        x += w + 1;
      }
    }
  }
}

/** Hoa văn mờ giữa sân. */
function drawEmblem(g: CanvasRenderingContext2D, cx: number, cy: number, R: number, kind: Emblem, line: string, ink: [string, string]) {
  if (kind === "none") return;
  const px = (x: number, y: number, c: string) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), 1, 1); };
  const ring = (r: number, c: string) => { for (let a = 0; a < Math.PI * 2; a += 0.5 / r) px(cx + Math.cos(a) * r, cy + Math.sin(a) * r, c); };
  const ray = (a: number, L: number, w0: number, r0 = 0) => { for (let d = r0; d < L; d += 0.5) { const w = w0 * (1 - (d - r0) / (L - r0)); for (let o = -w; o <= w; o += 0.5) px(cx + Math.cos(a) * d - Math.sin(a) * o, cy + Math.sin(a) * d + Math.cos(a) * o, o < 0 ? ink[0] : ink[1]); } };
  const disc = (r: number, c: string, ox = 0, oy = 0, hole?: [number, number, number]) => {
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      if (x * x + y * y > r * r) continue;
      if (hole && (x - hole[0]) ** 2 + (y - hole[1]) ** 2 < hole[2] ** 2) continue;
      px(cx + ox + x, cy + oy + y, c);
    }
  };
  g.save(); g.globalAlpha = 0.75;
  if (kind === "compass") {
    ring(R, line); ring(R - 3, ink[0]); ring(R * 0.55, line);
    for (let k = 0; k < 8; k++) ray((k / 8) * Math.PI * 2 + Math.PI / 8, k % 2 ? R * 0.8 : R * 1.25, k % 2 ? 3 : 5);
  } else if (kind === "sun") {
    ring(R * 0.42, line); disc(Math.round(R * 0.3), ink[0]); disc(Math.round(R * 0.18), ink[1]);
    for (let k = 0; k < 12; k++) ray((k / 12) * Math.PI * 2, k % 2 ? R * 0.85 : R * 1.15, k % 2 ? 2.5 : 4, R * 0.45);
  } else if (kind === "moon") {
    ring(R, line); ring(R - 3, line);
    disc(Math.round(R * 0.62), ink[0], 0, 0, [Math.round(R * 0.3), -Math.round(R * 0.12), Math.round(R * 0.55)]);
    for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; px(cx + Math.cos(a) * (R - 8), cy + Math.sin(a) * (R - 8), ink[1]); }
  } else if (kind === "rune") {
    ring(R, line); ring(R * 0.82, line); ring(R * 0.3, ink[0]);
    for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2; for (let d = R * 0.84; d < R * (k % 3 ? 0.92 : 0.98); d += 0.5) px(cx + Math.cos(a) * d, cy + Math.sin(a) * d, ink[k % 2]); }
    for (const off of [-Math.PI / 2, Math.PI / 2]) for (let k = 0; k < 3; k++) {
      const a1 = off + (k / 3) * Math.PI * 2, a2 = off + ((k + 1) / 3) * Math.PI * 2;
      const x1 = cx + Math.cos(a1) * R * 0.8, y1 = cy + Math.sin(a1) * R * 0.8, x2 = cx + Math.cos(a2) * R * 0.8, y2 = cy + Math.sin(a2) * R * 0.8;
      for (let s = 0; s <= 1; s += 0.004) px(x1 + (x2 - x1) * s, y1 + (y2 - y1) * s, ink[0]);
    }
  } else if (kind === "flower") {
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      for (let d = R * 0.2; d < R * 0.95; d += 0.5) { const w = Math.sin(((d - R * 0.2) / (R * 0.75)) * Math.PI) * R * 0.2; for (let o = -w; o <= w; o += 0.6) px(cx + Math.cos(a) * d - Math.sin(a) * o, cy + Math.sin(a) * d + Math.cos(a) * o, Math.abs(o) > w - 1.5 ? line : o < 0 ? ink[0] : ink[1]); }
    }
    disc(Math.round(R * 0.18), ink[1]); ring(R * 1.05, line);
  } else if (kind === "star") {
    ring(R * 1.05, line); ring(R * 1.05 - 3, ink[0]);
    for (let k = 0; k < 5; k++) ray(-Math.PI / 2 + (k / 5) * Math.PI * 2, R * 0.95, R * 0.22);
    for (let k = 0; k < 5; k++) ray(-Math.PI / 2 + ((k + 0.5) / 5) * Math.PI * 2, R * 0.45, R * 0.12);
  } else if (kind === "wave") {
    for (const f of [1, 0.75]) ring(R * f, line);
    for (let a = 0; a < Math.PI * 2; a += 0.004) { const r = R * 0.5 + Math.sin(a * 8) * 4; px(cx + Math.cos(a) * r, cy + Math.sin(a) * r, ink[0]); px(cx + Math.cos(a) * (r - 1), cy + Math.sin(a) * (r - 1), ink[1]); }
    disc(Math.round(R * 0.16), ink[0]);
  }
  g.restore();
}

/** Mặt bàn cờ: lát nền + viền khảm + vạch đôi giữa + hoa văn, tối nhẹ về mép. */
// ---------------------------------------------------------------- nhiễu (value noise + fbm) cho mặt sân tự nhiên
const hash2 = (x: number, y: number, s0: number) => { let h = (x * 374761393 + y * 668265263 + s0 * 1442695041) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function vnoise(x: number, y: number, s0: number) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, s0), b = hash2(xi + 1, yi, s0), c = hash2(xi, yi + 1, s0), d = hash2(xi + 1, yi + 1, s0);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x: number, y: number, s0: number, oct = 4) => { let v = 0, a = 0.5, f = 1; for (let i = 0; i < oct; i++) { v += a * vnoise(x * f, y * f, s0 + i * 17); f *= 2; a *= 0.5; } return v / (1 - Math.pow(0.5, oct)); };
const rgb = (hex: string) => { const c = new THREE.Color(hex); return [c.r * 255, c.g * 255, c.b * 255]; };
const mix3 = (a: number[], b: number[], k: number) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/**
 * Mặt bàn cờ kiểu sân TFT: đá phiến hình tự nhiên (ô Voronoi) mòn vẹt, đất / cỏ của sân lấn vào mép và
 * len giữa các phiến, rêu trong khe, vết nứt, sỏi; sáng tối loang theo nhiễu lớn và theo hướng nắng (trên-trái),
 * tối dần ra mép. Sân lát ván / gạch men / bàn cờ đá giữ kiểu lát nhưng cũng được làm cũ + loang màu.
 * Vẽ theo điểm ảnh (32 px / đv), lượng tử 4 sắc độ + chấm loang (dither) cho chất pixel art.
 */
const boardCache = new Map<string, HTMLCanvasElement>();
function boardTex(wU: number, dU: number, t: ArenaTheme): THREE.CanvasTexture {
  const P = 32, W = Math.round(wU * P), H = Math.round(dU * P);
  // vẽ mặt sân tốn ~0,3 s (tính từng điểm ảnh): giữ lại ảnh đã vẽ cho lần dựng sau
  const hit = boardCache.get(t.id);
  if (hit) { const tx = toTex(hit); tx.wrapS = tx.wrapT = THREE.ClampToEdgeWrapping; return tx; }
  const [c, g] = canvas(W, H);
  boardCache.set(t.id, c);
  const b = t.board;
  seed = 41;
  const organic = b.cut === "slab" || b.cut === "cobble" || b.cut === "brick";
  if (!organic) paveBoard(g, W, H, b.cut, b);
  const base = organic ? null : g.getImageData(0, 0, W, H);
  const img = g.createImageData(W, H), D = img.data;
  const stone = b.pal.map(rgb), grout = mix3(rgb(b.grout), rgb(b.pal[2]), 0.55), hi = rgb(b.hi);
  const soil = [rgb(t.grass[1]), rgb(t.grass[2]), rgb(t.grass[3])];
  const moss = mix3(rgb(t.grass[2]), rgb(b.pal[2]), 0.25), dark = mix3(rgb(shade(b.grout, 0.7)), rgb(b.pal[2]), 0.35);
  // ô Voronoi: tâm phiến đá lệch ngẫu nhiên trên lưới ~1,7 đv
  const CELL = P * 2.4, gx = Math.ceil(W / CELL) + 2, gy = Math.ceil(H / CELL) + 2, S0 = 7;
  const cx = (i: number, j: number) => (i + 0.15 + hash2(i, j, S0) * 0.7) * CELL - CELL, cy = (i: number, j: number) => (j + 0.15 + hash2(i, j, S0 + 1) * 0.7) * CELL - CELL;
  const bay = [[0, 0], [1, 0], [0, 1], [1, 1]], th = [0.25, 0.5, 0.75];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const ux = x / P, uy = y / P;
    // độ "hở đất": tăng ra mép bàn + nhiễu → mảng đất / cỏ lấn vào
    const ex = Math.min(x, W - 1 - x) / P, ey = Math.min(y, H - 1 - y) / P, edge = Math.min(ex, ey);
    const wear = fbm(ux * 0.3, uy * 0.3, 3) * 0.95 + Math.max(0, 1.8 - edge) * 0.35;
    const big = fbm(ux * 0.18, uy * 0.18, 11);            // loang sáng tối lớn
    const sun = 0.08 * (1 - (x / W) * 0.6 - (y / H) * 0.4); // nắng trên-trái
    let col: number[];
    let tone = 0.52 + (big - 0.5) * 0.4 + sun;
    if (organic) {
      // khoảng cách tới tâm gần nhất và nhì → khe giữa phiến
      const ci = Math.floor((x + CELL) / CELL), cj = Math.floor((y + CELL) / CELL);
      let d1 = 1e9, d2 = 1e9, bi = 0, bj = 0;
      for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
        if (i < 0 || j < 0 || i >= gx || j >= gy) continue;
        const dx = x - cx(i, j), dy = y - cy(i, j), d = dx * dx + dy * dy;
        if (d < d1) { d2 = d1; d1 = d; bi = i; bj = j; } else if (d < d2) d2 = d;
      }
      const gap = Math.sqrt(d2) - Math.sqrt(d1);
      const stoneTone = hash2(bi, bj, 3);
      const crack = Math.abs(fbm(ux * 2.2 + bi, uy * 2.2 + bj, 21, 3) - 0.5) < 0.018 && hash2(bi, bj, 9) < 0.4;
      const holeK = wear > 0.74 + hash2(bi, bj, 5) * 0.14;  // phiến vỡ mất → lộ đất
      if (holeK) {
        const sv = fbm(ux * 1.4, uy * 1.4, 33);
        col = sv > 0.55 ? soil[0] : sv > 0.42 ? soil[1] : soil[2];
        if (hash2(x, y, 77) < 0.012) col = rgb(t.speck[Math.floor(hash2(x, y, 78) * t.speck.length)]);
        else if (hash2(x >> 1, y, 79) < 0.18) col = mix3(col, rgb(t.grass[0]), 0.5); // ngọn cỏ sáng
      } else if (gap < 1.6) {
        col = wear > 0.5 && hash2(x >> 1, y >> 1, 13) < 0.7 ? moss : grout;
        tone -= 0.06;
      } else {
        col = mix3(stone[1], stone[Math.min(3, Math.floor(stoneTone * 4))], 0.55);
        // vân đá mịn trong lòng phiến
        col = mix3(col, stone[0], Math.max(0, fbm(ux * 1.3 + bi, uy * 1.3 + bj, 61, 3) - 0.62) * 1.2);
        // mép phiến: cạnh trên-trái sáng, dưới-phải tối (khối nổi)
        if (gap < 3) { const dx = x - cx(bi, bj), dy = y - cy(bi, bj); if (dx + dy < 0) col = mix3(col, hi, 0.4); else tone -= 0.08; }
        if (crack) { col = mix3(col, dark, 0.7); }
        else if (hash2(x, y, 41) < 0.0012) col = dark;             // lỗ rỗ
        else if (wear > 0.62 && fbm(ux * 3, uy * 3, 43, 2) < (wear - 0.62) * 1.6) col = moss; // rêu bám thành mảng
      }
    } else {
      const k = (y * W + x) * 4;
      col = [base!.data[k], base!.data[k + 1], base!.data[k + 2]];
      if (wear > 0.9 && fbm(ux * 1.2, uy * 1.2, 55) > 0.55) col = mix3(col, soil[1], 0.75); // mòn lộ đất ở mép
      else if (wear > 0.7 && hash2(x, y, 47) < (wear - 0.7) * 0.25) col = moss;
    }
    // tối dần ra mép (bóng của gờ) + lượng tử hoá sắc độ có chấm loang
    tone -= Math.max(0, 1 - edge / 0.9) * 0.22;
    const dz = bay[(y & 1) * 2 + (x & 1)][0] * 0.5 + bay[(y & 1) * 2 + (x & 1)][1] * 0.25;
    const q = th.filter((v) => tone + (dz - 0.375) * 0.18 > v).length; // 0..3
    const mul = [0.8, 0.9, 1.0, 1.07][q];
    const k = (y * W + x) * 4;
    D[k] = Math.min(255, col[0] * mul); D[k + 1] = Math.min(255, col[1] * mul); D[k + 2] = Math.min(255, col[2] * mul); D[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  // viền khảm mảnh quanh bàn (giữ dấu hiệu khu vực 2 nửa sân như TFT, nhưng nhẹ)
  const band = 6;
  g.globalAlpha = 0.85;
  g.fillStyle = b.band; g.fillRect(0, 0, W, band); g.fillRect(0, H - band, W, band); g.fillRect(0, 0, band, H); g.fillRect(W - band, 0, band, H);
  g.fillStyle = b.inlay; g.fillRect(band, band, W - 2 * band, 1); g.fillRect(band, H - band - 1, W - 2 * band, 1); g.fillRect(band, band, 1, H - 2 * band); g.fillRect(W - band - 1, band, 1, H - 2 * band);
  g.globalAlpha = 0.35;
  g.fillStyle = b.line; g.fillRect(band, H / 2 - 1, W - 2 * band, 2);
  g.globalAlpha = 0.55;
  drawEmblem(g, W / 2, H / 2, P * 2.2, b.emblem, b.line, b.ink);
  g.globalAlpha = 1;
  const tx = toTex(c);
  tx.wrapS = tx.wrapT = THREE.ClampToEdgeWrapping;
  return tx;
}

/**
 * Gờ hàng chờ theo chất liệu của sân: 9 ô lõm cùng kiểu lát với mặt bàn cờ (gỗ, gạch, đá cuội, ô vuông…),
 * khung ô màu viền khảm của sân, đinh góc + dấu giữa ô màu chỉ khảm.
 */
function benchTex(n: number, slotPx: number, t: ArenaTheme): THREE.CanvasTexture {
  const W = n * slotPx, H = slotPx;
  const [c, g] = canvas(W, H);
  const b = t.board;
  const frame = b.band, frameHi = shade(b.band, 1.35), frameLo = shade(b.band, 0.6);
  g.fillStyle = frameLo; g.fillRect(0, 0, W, H);
  seed = 17;
  for (let i = 0; i < n; i++) {
    const x = i * slotPx;
    // khung ô
    g.fillStyle = frame; g.fillRect(x + 1, 1, slotPx - 2, H - 2);
    g.fillStyle = frameHi; g.fillRect(x + 1, 1, slotPx - 2, 1); g.fillRect(x + 1, 1, 1, H - 2);
    // lòng ô: lát giống mặt sân, tối nhẹ (ô lõm)
    const ix = x + 6, iy = 6, iw = slotPx - 12, ih = H - 12;
    const sub = canvas(iw, ih);
    paveBoard(sub[1], iw, ih, b.cut, { ...b, pal: b.pal.map((p) => shade(p, 0.86)) });
    g.drawImage(sub[0], ix, iy);
    g.fillStyle = "rgba(0,0,0,.28)"; g.fillRect(ix, iy, iw, 2); g.fillRect(ix, iy, 2, ih);
    g.fillStyle = "rgba(255,255,255,.12)"; g.fillRect(ix, iy + ih - 1, iw, 1); g.fillRect(ix + iw - 1, iy, 1, ih);
    g.fillStyle = frameLo; g.fillRect(ix - 1, iy - 1, iw + 2, 1); g.fillRect(ix - 1, iy - 1, 1, ih + 2);
    // đinh góc + dấu giữa ô
    g.fillStyle = b.inlay;
    for (const [dx, dy] of [[2, 2], [slotPx - 5, 2], [2, H - 5], [slotPx - 5, H - 5]]) g.fillRect(x + dx, dy, 3, 3);
    g.globalAlpha = 0.35; g.fillRect(x + slotPx / 2 - 3, H / 2 - 1, 6, 2); g.fillRect(x + slotPx / 2 - 1, H / 2 - 3, 2, 6); g.globalAlpha = 1;
  }
  const tx = toTex(c);
  tx.wrapS = tx.wrapT = THREE.ClampToEdgeWrapping;
  return tx;
}

/** Đất (cỏ / cát / tuyết / đá…) theo bảng màu, có đốm. */
function groundTex(t: ArenaTheme): THREE.CanvasTexture {
  const [c, g] = canvas(64, 64);
  const cols = t.grass;
  g.fillStyle = cols[2]; g.fillRect(0, 0, 64, 64);
  seed = 5;
  for (let i = 0; i < 420; i++) { g.fillStyle = cols[Math.floor(rnd() * 4)]; g.fillRect(Math.floor(rnd() * 64), Math.floor(rnd() * 64), 1, 2 + Math.floor(rnd() * 2)); }
  for (let i = 0; i < 60; i++) { g.fillStyle = cols[0]; g.fillRect(Math.floor(rnd() * 64), Math.floor(rnd() * 64), 1, 1); }
  for (let i = 0; i < 10; i++) { const x = Math.floor(rnd() * 62), y = Math.floor(rnd() * 62); g.fillStyle = t.speck[i % t.speck.length]; g.fillRect(x, y, 2, 1); g.fillRect(x, y - 1, 1, 1); }
  return toTex(c, 1);
}

/** Tường gạch bên hông bệ, chân tường lấm đất. */
function wallTex(t: ArenaTheme): THREE.CanvasTexture {
  const [c, g] = canvas(64, 32);
  const col = t.wall;
  g.fillStyle = col[4]; g.fillRect(0, 0, 64, 32);
  seed = 9;
  for (let row = 0; row < 4; row++) {
    const off = row % 2 ? 8 : 0;
    for (let x = -off; x < 64; x += 16) {
      g.fillStyle = col[1 + Math.floor(rnd() * 2)]; g.fillRect(x + 1, row * 8 + 1, 14, 6);
      g.fillStyle = col[0]; g.fillRect(x + 1, row * 8 + 1, 14, 1);
      g.fillStyle = col[3]; g.fillRect(x + 1, row * 8 + 6, 14, 1);
    }
  }
  for (let i = 0; i < 40; i++) { g.fillStyle = t.grass[1 + (i % 2) * 2]; g.fillRect(Math.floor(rnd() * 64), 24 + Math.floor(rnd() * 8), 1, 1); }
  return toTex(c, 1);
}

/** Bụi hoa dạng thẻ pixel. */
function flowerTex(kind: number, t: ArenaTheme): THREE.CanvasTexture {
  const [c, g] = canvas(32, 32);
  const leaf = [t.grass[0], t.grass[2], t.grass[3], t.grass[4]];
  const pet = t.flowers[kind % t.flowers.length];
  seed = 31 + kind;
  for (let i = 0; i < 14; i++) { const x = 6 + Math.floor(rnd() * 20), h = 6 + Math.floor(rnd() * 12); for (let y = 0; y < h; y++) { g.fillStyle = leaf[y < 2 ? 0 : y > h - 3 ? 3 : 1 + (x % 2)]; g.fillRect(x + (y > h / 2 ? (x % 3) - 1 : 0), 31 - (h - y), 1, 1); } }
  for (let i = 0; i < 6; i++) { const x = 7 + Math.floor(rnd() * 18), y = 10 + Math.floor(rnd() * 10); g.fillStyle = pet[2]; g.fillRect(x - 1, y, 3, 2); g.fillRect(x, y - 1, 1, 4); g.fillStyle = pet[1]; g.fillRect(x - 1, y, 2, 1); g.fillRect(x, y - 1, 1, 2); g.fillStyle = pet[0]; g.fillRect(x, y, 1, 1); }
  const tx = toTex(c);
  tx.wrapS = tx.wrapT = THREE.ClampToEdgeWrapping;
  return tx;
}
function glowTex(): THREE.CanvasTexture {
  const [c, g] = canvas(64, 64);
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.35, "rgba(255,255,255,.5)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/** Mặt nước: gợn sóng sáng trên nền trong (lặp, trượt theo thời gian). */
function waterTex(color: string, glow: boolean): THREE.CanvasTexture {
  const [c, g] = canvas(64, 64);
  g.fillStyle = color; g.fillRect(0, 0, 64, 64);
  seed = 3;
  for (let i = 0; i < 26; i++) {
    const x = Math.floor(rnd() * 64), y = Math.floor(rnd() * 64), w = 4 + Math.floor(rnd() * 10);
    g.fillStyle = shade(color, glow ? 1.45 : 1.3); g.fillRect(x, y, w, 1);
    g.fillStyle = shade(color, glow ? 0.7 : 0.85); g.fillRect(x + 1, y + 1, w - 2, 1);
  }
  for (let i = 0; i < 18; i++) { g.fillStyle = shade(color, glow ? 1.7 : 1.55); g.fillRect(Math.floor(rnd() * 64), Math.floor(rnd() * 64), 2, 1); }
  return toTex(c, 1);
}
function moonTex(color: string): THREE.CanvasTexture {
  const [c, g] = canvas(64, 64);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const dx = x - 31.5, dy = y - 31.5, r = Math.hypot(dx, dy);
    if (r > 30) continue;
    const lit = 0.75 + 0.25 * Math.max(0, (-dx - dy) / 42);
    g.fillStyle = shade(color, lit); g.fillRect(x, y, 1, 1);
  }
  seed = 21;
  for (let i = 0; i < 9; i++) { const x = 12 + rnd() * 40, y = 12 + rnd() * 40, r = 2 + rnd() * 5; g.fillStyle = shade(color, 0.78); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/** Vải cờ: dệt sọc dọc, viền chỉ màu khảm, hình thoi giữa, đuôi xẻ (32 px / đv). */
function clothTex(col: string, trim: string): THREE.CanvasTexture {
  const [c, g] = canvas(45, 77);
  for (let x = 0; x < 45; x++) { g.fillStyle = x % 4 === 0 ? shade(col, 0.85) : x % 4 === 2 ? shade(col, 1.08) : col; g.fillRect(x, 0, 1, 77); }
  g.fillStyle = trim; g.fillRect(0, 0, 45, 3); g.fillRect(0, 0, 2, 66); g.fillRect(43, 0, 2, 66);
  g.fillStyle = shade(trim, 0.7); g.fillRect(0, 3, 45, 1);
  for (let y = -9; y <= 9; y++) { const w = 9 - Math.abs(y); g.fillStyle = Math.abs(y) > 6 ? shade(trim, 0.75) : trim; g.fillRect(22 - w, 30 + y, w * 2 + 1, 1); }
  g.fillStyle = col; g.fillRect(20, 28, 5, 5);
  g.clearRect(0, 66, 45, 11);
  for (let y = 66; y < 77; y++) { const w = Math.round((y - 66) * 2); g.fillStyle = shade(col, 0.9); g.fillRect(0, y, 22 - w, 1); g.fillRect(23 + w, y, 22 - w, 1); }
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function cloudTex(): THREE.CanvasTexture {
  const [c, g] = canvas(128, 128);
  seed = 13;
  for (let i = 0; i < 40; i++) {
    const x = rnd() * 128, y = rnd() * 128, r = 10 + rnd() * 22;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, "rgba(255,255,255,.55)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr;
    for (const ox of [-128, 0, 128]) for (const oy of [-128, 0, 128]) { g.beginPath(); g.arc(x + ox, y + oy, r, 0, Math.PI * 2); g.fill(); }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/** Hình hạt: tròn mịn, hoặc cánh hoa / lá. */
function particleTex(kind: ParticleKind): THREE.CanvasTexture {
  const [c, g] = canvas(32, 32);
  if (kind === "petal" || kind === "leaf") {
    g.fillStyle = "#ffffff";
    g.beginPath(); g.ellipse(16, 16, kind === "leaf" ? 7 : 9, kind === "leaf" ? 13 : 7, 0.6, 0, Math.PI * 2); g.fill();
    g.fillStyle = "rgba(0,0,0,.18)"; g.fillRect(15, 6, 2, 20);
  } else if (kind === "bubble") {
    g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = 2.5; g.beginPath(); g.arc(16, 16, 12, 0, Math.PI * 2); g.stroke();
    g.fillStyle = "rgba(255,255,255,.25)"; g.beginPath(); g.arc(16, 16, 11, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#ffffff"; g.fillRect(10, 9, 4, 3);
  } else {
    const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(kind === "snow" || kind === "ash" ? 0.6 : 0.25, "rgba(255,255,255,.6)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ================================================================ texture cho đồ trang trí (pixel art, 32 px / đv)
export type PropTex = "stone" | "rock" | "fluted" | "marble" | "crystal" | "wood" | "metal" | "cap" | "stem" | "turf";
const propCache = new Map<string, THREE.CanvasTexture>();
/** Texture 64×64 (= 2×2 đv) vẽ có chủ đích theo chất liệu: 4 sắc độ + sắc tối nhất làm khe / viền. */
function propTex(kind: PropTex, base: string): THREE.CanvasTexture {
  const key = kind + base;
  const hit = propCache.get(key);
  if (hit) return hit;
  const pal = [shade(base, 1.32), shade(base, 1.1), base, shade(base, 0.78), shade(base, 0.52)];
  const [c, g] = canvas(64, 64);
  const px = (x: number, y: number, col: string, w = 1, h = 1) => { g.fillStyle = col; g.fillRect(((x % 64) + 64) % 64, ((y % 64) + 64) % 64, w, h); };
  seed = 50 + kind.length * 7;
  if (kind === "stone") {
    g.fillStyle = pal[4]; g.fillRect(0, 0, 64, 64);
    for (let row = 0; row < 4; row++) {
      let x = row % 2 ? -10 : 0;
      while (x < 64) {
        const w = 14 + Math.floor(rnd() * 3) * 5, y = row * 16, tone = 1 + Math.floor(rnd() * 2);
        g.fillStyle = pal[tone]; g.fillRect(x + 1, y + 1, w - 2, 14);
        g.fillStyle = pal[0]; g.fillRect(x + 1, y + 1, w - 2, 1); g.fillRect(x + 1, y + 1, 1, 13);
        g.fillStyle = pal[3]; g.fillRect(x + 1, y + 14, w - 2, 1); g.fillRect(x + w - 2, y + 2, 1, 12);
        if (rnd() < 0.35) { const cx = x + 3 + Math.floor(rnd() * (w - 8)); for (let k = 0; k < 6; k++) px(cx + (k % 2), y + 3 + k, pal[3]); }
        if (rnd() < 0.5) { px(x + 4 + Math.floor(rnd() * (w - 8)), y + 4 + Math.floor(rnd() * 7), pal[0], 2, 1); }
        x += w;
      }
    }
  } else if (kind === "rock") {
    // mảng đá vỡ theo ô Voronoi: mỗi mảng một sắc, mép trên sáng, khe tối
    const pts = Array.from({ length: 9 }, () => [rnd() * 64, rnd() * 64, 1 + Math.floor(rnd() * 3)]);
    const near = (x: number, y: number) => { let b = 0, bd = 1e9, b2 = 1e9; pts.forEach(([px_, py, _t], i) => { for (const ox of [-64, 0, 64]) for (const oy of [-64, 0, 64]) { const d = (x - px_ - ox) ** 2 + (y - py - oy) ** 2; if (d < bd) { b2 = bd; bd = d; b = i; } else if (d < b2) b2 = d; } }); return [b, Math.sqrt(b2) - Math.sqrt(bd)]; };
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      const [i, edge] = near(x, y), [, , tone] = pts[i];
      let t = tone as number;
      if (edge < 1.2) t = 4; else if (edge < 2.6) { const [iu] = near(x, y - 2); t = iu !== i ? 0 : 3; }
      px(x, y, pal[t]);
    }
  } else if (kind === "fluted") {
    const band = [pal[3], pal[2], pal[1], pal[0], pal[1], pal[1], pal[2], pal[3]];
    for (let x = 0; x < 64; x++) { g.fillStyle = band[x % 8]; g.fillRect(x, 0, 1, 64); }
    for (const y of [0, 32]) { g.fillStyle = pal[4]; g.fillRect(0, y, 64, 1); g.fillStyle = pal[0]; g.fillRect(0, y + 1, 64, 1); }
    for (let k = 0; k < 10; k++) { const x = Math.floor(rnd() * 64), y = Math.floor(rnd() * 64); px(x, y, pal[3], 1, 2 + Math.floor(rnd() * 3)); }
  } else if (kind === "marble") {
    g.fillStyle = pal[1]; g.fillRect(0, 0, 64, 64);
    for (let v = 0; v < 3; v++) { let x = rnd() * 64; for (let y = 0; y < 64; y++) { x += Math.sin(y * 0.3 + v) * 0.9 + (rnd() - 0.5); px(Math.round(x), y, v ? pal[2] : pal[3]); } }
    g.fillStyle = pal[3]; g.fillRect(0, 31, 64, 1); g.fillRect(31, 0, 1, 64);
    g.fillStyle = pal[0]; g.fillRect(0, 32, 64, 1); g.fillRect(32, 0, 1, 64);
  } else if (kind === "crystal") {
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const b = Math.floor((x + y * 0.6) / 9) % 4; px(x, y, pal[[1, 0, 2, 3][b]]); }
    for (let k = 0; k < 6; k++) { const x0 = Math.floor(rnd() * 64); for (let y = 0; y < 64; y += 1) px(x0 + Math.floor(y * 0.25), y, k % 2 ? "#ffffff" : pal[0]); }
  } else if (kind === "wood") {
    g.fillStyle = pal[2]; g.fillRect(0, 0, 64, 64);
    for (let k = 0; k < 18; k++) { let x = rnd() * 64; const col = pal[k % 3 === 0 ? 1 : 3]; for (let y = 0; y < 64; y++) { x += Math.sin(y * 0.2 + k) * 0.35; px(Math.round(x), y, col); } }
    for (let k = 0; k < 2; k++) { const x = 10 + rnd() * 44, y = 8 + rnd() * 48; g.fillStyle = pal[4]; g.fillRect(x, y, 4, 3); g.fillStyle = pal[3]; g.fillRect(x - 1, y - 1, 6, 1); }
  } else if (kind === "metal") {
    for (let py = 0; py < 64; py += 32) for (let pxx = 0; pxx < 64; pxx += 32) {
      g.fillStyle = pal[(py + pxx) % 64 ? 2 : 3]; g.fillRect(pxx, py, 32, 32);
      g.fillStyle = pal[4]; g.fillRect(pxx, py, 32, 1); g.fillRect(pxx, py, 1, 32);
      g.fillStyle = pal[0]; g.fillRect(pxx + 1, py + 1, 30, 1);
      for (const [rx, ry] of [[3, 3], [27, 3], [3, 27], [27, 27]]) { g.fillStyle = pal[0]; g.fillRect(pxx + rx, py + ry, 2, 2); g.fillStyle = pal[4]; g.fillRect(pxx + rx + 1, py + ry + 1, 1, 1); }
    }
  } else if (kind === "cap") {
    g.fillStyle = pal[1]; g.fillRect(0, 0, 64, 64);
    for (let y = 0; y < 64; y += 2) for (let x = (y / 2) % 2; x < 64; x += 2) if (rnd() < 0.18) px(x, y, pal[2]);
    for (let k = 0; k < 7; k++) {
      const cx = rnd() * 64, cy = rnd() * 64, r = 3 + rnd() * 4;
      for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) { const d = Math.hypot(x, y); if (d <= r) px(Math.round(cx + x), Math.round(cy + y), d > r - 1 ? shade(base, 1.6) : "#fffaf0"); else if (d <= r + 1) px(Math.round(cx + x), Math.round(cy + y), pal[3]); }
    }
  } else if (kind === "stem") {
    g.fillStyle = pal[1]; g.fillRect(0, 0, 64, 64);
    for (let x = 0; x < 64; x += 3) { g.fillStyle = pal[x % 6 ? 0 : 2]; g.fillRect(x, 0, 1, 64); }
    for (let k = 0; k < 12; k++) px(Math.floor(rnd() * 64), Math.floor(rnd() * 64), pal[3], 1, 3);
  } else {
    // turf: mặt cỏ (đảo bay): cụm cỏ có ngọn sáng
    g.fillStyle = pal[2]; g.fillRect(0, 0, 64, 64);
    for (let k = 0; k < 90; k++) { const x = Math.floor(rnd() * 64), y = Math.floor(rnd() * 64); px(x, y + 2, pal[3]); px(x, y + 1, pal[2]); px(x, y, pal[k % 3 ? 1 : 0]); }
  }
  const t = toTex(c);
  t.minFilter = THREE.NearestMipmapLinearFilter;
  propCache.set(key, t);
  return t;
}
/** UV theo toạ độ thế giới, chiếu theo mặt (mỗi tam giác chọn trục pháp tuyến trội): texture đúng 32 px / đv, không giãn. */
function worldUV(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.attributes.position as THREE.BufferAttribute, n = p.count;
  const uv = new Float32Array(n * 2), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), nn = new THREE.Vector3();
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    nn.subVectors(c, b).cross(b.clone().sub(a)); const ax = Math.abs(nn.x), ay = Math.abs(nn.y), az = Math.abs(nn.z);
    for (let k = 0; k < 3; k++) {
      const v = k === 0 ? a : k === 1 ? b : c;
      const [u, w] = ay >= ax && ay >= az ? [v.x, v.z] : ax >= az ? [v.z, v.y] : [v.x, v.y];
      uv[(i + k) * 2] = u * 0.5; uv[(i + k) * 2 + 1] = w * 0.5;
    }
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return g;
}

/** Đèn lồng đá: hình học theo vật liệu (đá sáng / đá tối / ô sáng) đã đặt sẵn vị trí, để gộp lưới. */
function lanternGeos(at: THREE.Vector3, scale: number) {
  const out = { light: [] as THREE.BufferGeometry[], dark: [] as THREE.BufferGeometry[], lit: [] as THREE.BufferGeometry[] };
  const put = (geo: THREE.BufferGeometry, to: THREE.BufferGeometry[], y: number, ry = 0, x = 0, z = 0) => {
    geo.rotateY(ry); geo.translate(x, y, z); geo.scale(scale, scale, scale); geo.translate(at.x, at.y, at.z); to.push(geo);
  };
  put(new THREE.CylinderGeometry(0.55, 0.65, 0.2, 6), out.dark, 0.1);
  put(new THREE.CylinderGeometry(0.18, 0.24, 0.9, 6), out.light, 0.65);
  put(new THREE.CylinderGeometry(0.42, 0.34, 0.12, 6), out.light, 1.16);
  put(new THREE.BoxGeometry(0.55, 0.5, 0.55), out.light, 1.47);
  for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; put(new THREE.PlaneGeometry(0.24, 0.26), out.lit, 1.47, a, Math.sin(a) * 0.281, Math.cos(a) * 0.281); }
  put(new THREE.ConeGeometry(0.62, 0.38, 4), out.dark, 1.9, Math.PI / 4);
  put(new THREE.SphereGeometry(0.09, 6, 4), out.dark, 2.12);
  return out;
}
const clean = (g: THREE.BufferGeometry) => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!["position", "normal", "uv"].includes(k)) n.deleteAttribute(k); return n; };
const merged = (geos: THREE.BufferGeometry[], mat: THREE.Material) => new THREE.Mesh(worldUV(mergeGeometries(geos.map(clean))), mat);
const place = (geo: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0, s = 1) => { geo.scale(s, s, s); geo.rotateY(ry); geo.translate(x, y, z); return geo; };

/** Hai lưới viền lục giác (nửa sân mình và đối thủ) gộp thành một lưới mỗi nửa. */
function hexGrid(pos: (x: number, y: number) => THREE.Vector3, cols: number, rows: number, half: number, hex: number): [THREE.Mesh, THREE.Mesh] {
  const make = (y0: number, y1: number, op: number) => {
    const geos: THREE.BufferGeometry[] = [];
    for (let y = y0; y < y1; y++) for (let x = 0; x < cols; x++) {
      const r = new THREE.RingGeometry(hex * 0.5 - 0.13, hex * 0.5 - 0.04, 6, 1, Math.PI / 6);
      r.rotateX(-Math.PI / 2);
      const p = pos(x, y);
      r.translate(p.x, 0.035, p.z);
      geos.push(r);
    }
    const m = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshBasicMaterial({ color: "#fffbe8", transparent: true, opacity: 0, depthWrite: false }));
    m.userData.max = op;
    m.renderOrder = 2;
    return m;
  };
  return [make(half, rows, 0.85), make(0, half, 0.3)];
}

/** Màu cho ShaderMaterial tự viết (đầu ra chuyển về sRGB bằng colorspace_fragment). */
const FRAG_TAIL = "\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n";

export interface ArenaOpts { hex: number; cols: number; rows: number; half: number; benchN: number; pos: (x: number, y: number) => THREE.Vector3; benchPos: (i: number, enemy?: boolean) => THREE.Vector3; forest: any; boardW: number; boardHalfD: number; benchZ: number; benchSp: number; quality: number }

/** Dựng cả sân theo chủ đề. Mọi vật nằm dưới `root` (trừ cây: ở nhóm riêng của `forest`). */
export function buildArena(scene: THREE.Scene, o: ArenaOpts, t: ArenaTheme): ArenaHandles {
  const root = new THREE.Group();
  scene.add(root);
  const flickers: THREE.Object3D[] = [], waves: THREE.Object3D[] = [];
  const anim: ((t: number, dt: number, px: number) => void)[] = [];
  const glow = glowTex();
  const add = (...objs: THREE.Object3D[]) => root.add(...objs);
  /** Vật liệu đồ trang trí; có `tex` thì phủ texture pixel vẽ từ màu `color` (màu vật liệu để trắng). */
  const std = (p: THREE.MeshStandardMaterialParameters, tex?: PropTex) => {
    if (!tex) return new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true, ...p });
    const map = propTex(tex, `#${new THREE.Color(p.color as string).getHexString()}`);
    return new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true, ...p, color: "#ffffff", map, emissiveMap: p.emissive ? map : null });
  };
  const glowSprite = (color: string, at: THREE.Vector3, size: number, op = 0.8, flick = true) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: op }));
    s.position.copy(at); s.scale.setScalar(size); add(s);
    if (flick) flickers.push(s);
    return s;
  };

  // ---------------------------------------------------------- dễ nhìn trước hết: sân tối / đỏ chỉ tối ở CẢNH XUNG QUANH;
  // bàn cờ, hàng chờ, tướng luôn sáng rõ (đèn gần trắng, sàn đủ sáng, sương mù chỉ phủ phần xa)
  const lum = (hex: string) => { const c = new THREE.Color(hex); return c.r * 0.3 + c.g * 0.59 + c.b * 0.11; };
  const dim = lum(t.sky[1]) < 0.12 || t.hemi[2] < 1.3;
  const toWhite = (hex: string, k: number) => `#${new THREE.Color(hex).lerp(new THREE.Color("#ffffff"), k).getHexString()}`;
  const hemi: [string, string, number] = dim ? [toWhite(t.hemi[0], 0.55), t.hemi[1], Math.max(t.hemi[2], 1.7)] : t.hemi;
  const sunL: [string, number] = dim ? [toWhite(t.sun[0], 0.5), Math.max(t.sun[1], 2.3)] : t.sun;
  const liftPal = (p: string) => { const c = new THREE.Color(p), hsl = { h: 0, s: 0, l: 0 }; c.getHSL(hsl); if (hsl.l < 0.46) c.setHSL(hsl.h, Math.min(hsl.s, 0.35), 0.46 + (hsl.l - 0.2) * 0.3); return `#${c.getHexString()}`; };
  t = { ...t, board: { ...t.board, pal: t.board.pal.map(liftPal), hi: liftPal(t.board.hi), grout: lum(t.board.grout) < 0.18 ? shade(liftPal(t.board.grout), 0.75) : t.board.grout } };

  // ---------------------------------------------------------- trời, sương, ánh sáng
  scene.background = new THREE.Color(t.sky[1]);
  scene.fog = new THREE.Fog(t.fog, Math.max(46, t.fogNear ?? 46), 140);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(140, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(t.sky[0]) }, hor: { value: new THREE.Color(t.sky[1]) }, fogC: { value: new THREE.Color(t.fog) } },
    vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 fogC; varying vec3 vP;
      void main(){ float h = normalize(vP).y; vec3 c = mix(hor, top, smoothstep(0.0, 0.65, h)); c = mix(c, fogC, smoothstep(0.05, -0.15, h)); gl_FragColor = vec4(c,1.0); ${FRAG_TAIL} }`,
  }));
  sky.renderOrder = -10;
  add(sky);
  add(new THREE.HemisphereLight(hemi[0], hemi[1], hemi[2]));
  const sun = new THREE.DirectionalLight(sunL[0], sunL[1]);
  sun.position.set(-14, 26, 14); // trên-trái-trước, như hướng sáng chung của sprite
  sun.castShadow = false; // bóng giả (blob.ts)
  add(sun, sun.target);
  sun.userData.isSun = true;

  // ---------------------------------------------------------- bệ, mặt bàn cờ, hàng chờ
  const BW = o.boardW, BD = o.boardHalfD * 2;
  const PW = BW + 3.6, PD = (o.benchZ + o.benchSp * 0.5 + 1.4) * 2;
  const R = Math.max(PW, PD) / 2;
  const island = t.ground !== "grass" || t.extras.some((e) => e.k === "sea");
  const RI = R + 7.5;
  const GY = -0.62;
  /** Vùng đã có vật (tránh cây / hoa / đá mọc chồng lên hồ, cột…). */
  const taken: [number, number, number][] = [];
  const free = (x: number, z: number, r: number) => {
    if (Math.abs(x) < PW / 2 + r + 0.4 && Math.abs(z) < PD / 2 + r + 0.4) return false;
    if (z > R * 0.45 && Math.abs(x) < R * 1.1) return false; // chừa phía camera
    if (island && Math.hypot(x, z) > RI - r - 0.5) return false;
    return taken.every(([tx, tz, tr]) => Math.hypot(x - tx, z - tz) > r + tr);
  };
  const ring = (n: number, r0: number, r1: number, rad: number, fn: (x: number, z: number, i: number) => void, back = false) => {
    let placed = 0;
    for (let k = 0; k < n * 12 && placed < n; k++) {
      const a = back ? -Math.PI * (0.05 + rnd() * 0.9) : rnd() * Math.PI * 2, r = r0 + rnd() * (r1 - r0);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!free(x, z, rad)) continue;
      taken.push([x, z, rad]);
      fn(x, z, placed++);
    }
  };
  const groundT = groundTex(t);
  if (!island) {
    groundT.repeat.set(70, 70);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(70, 48), new THREE.MeshStandardMaterial({ map: groundT, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = GY;
    add(ground);
  } else {
    groundT.repeat.set(RI, RI);
    const top = new THREE.Mesh(new THREE.CircleGeometry(RI, 40), new THREE.MeshStandardMaterial({ map: groundT, roughness: 1 }));
    top.rotation.x = -Math.PI / 2; top.position.y = GY;
    const cliffT = wallTex(t); cliffT.repeat.set(RI * 2, 3);
    const cliff = new THREE.Mesh(new THREE.CylinderGeometry(RI, RI * 0.55, 6, 40, 1, true), new THREE.MeshStandardMaterial({ map: cliffT, roughness: 1 }));
    cliff.position.y = GY - 3;
    const under = new THREE.Mesh(worldUV(new THREE.ConeGeometry(RI * 0.55, 10, 14)), std({ color: shade(t.wall[3], 0.9) }, "rock"));
    under.rotation.x = Math.PI; under.position.y = GY - 11;
    add(top, cliff, under);
  }
  const wallT = wallTex(t); wallT.repeat.set(PW / 2, 1);
  const marginT = wallTex(t); marginT.repeat.set(PW / 2, PD);
  const marginM = new THREE.MeshStandardMaterial({ map: marginT, color: "#d8d0c4", roughness: 1 });
  const wallM = new THREE.MeshStandardMaterial({ map: wallT, roughness: 1 });
  const plat = new THREE.Mesh(new THREE.BoxGeometry(PW, 0.62, PD), [wallM, wallM, marginM, marginM, wallM, wallM]);
  plat.position.y = -0.31;
  add(plat);
  // bậc thềm thấp quanh bệ: bệ trông dày, không như tấm phẳng đặt trên cỏ
  const step = new THREE.Mesh(worldUV(new THREE.BoxGeometry(PW + 1.2, 0.22, PD + 1.2)), std({ color: shade(t.wall[2], 0.95) }, "stone"));
  step.position.y = GY + 0.11;
  add(step);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(BW, BD), new THREE.MeshStandardMaterial({ map: boardTex(BW, BD, t), roughness: 0.9 }));
  board.rotation.x = -Math.PI / 2; board.position.y = 0.012;
  add(board);
  const rims: THREE.BufferGeometry[] = [];
  const frame = (w: number, d: number, x: number, z: number) => { const r = new THREE.BoxGeometry(w, 0.16, d); r.translate(x, 0.06, z); rims.push(r); };
  frame(BW + 0.7, 0.35, 0, -BD / 2 - 0.17); frame(BW + 0.7, 0.35, 0, BD / 2 + 0.17);
  frame(0.35, BD, -BW / 2 - 0.17, 0); frame(0.35, BD, BW / 2 + 0.17, 0);
  const benchM = new THREE.MeshStandardMaterial({ map: benchTex(o.benchN, 64, t), roughness: 0.95 });
  for (const sgn of [1, -1]) {
    const bench = new THREE.Mesh(new THREE.PlaneGeometry(BW, o.benchSp), benchM);
    bench.rotation.x = -Math.PI / 2; bench.position.set(0, 0.012, sgn * o.benchZ);
    if (sgn < 0) bench.rotation.z = Math.PI;
    add(bench);
    frame(BW + 0.7, 0.28, 0, sgn * (o.benchZ + o.benchSp / 2 + 0.14));
  }
  // cột nhỏ ở 4 góc khung bàn cờ
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const p = new THREE.BoxGeometry(0.5, 0.34, 0.5); p.translate(sx * (BW / 2 + 0.17), 0.12, sz * (BD / 2 + 0.17)); rims.push(p); }
  add(merged(rims, std({ color: t.rim }, "stone")));

  // ---------------------------------------------------------- đèn bốn góc bệ
  const corners: [number, number][] = [[-PW / 2 - 0.9, -PD / 2 + 1], [PW / 2 + 0.9, -PD / 2 + 1], [-PW / 2 - 1.4, PD / 2 - 3], [PW / 2 + 1.4, PD / 2 - 3]];
  const L = t.lantern;
  for (const [x, z] of corners) taken.push([x, z, 1.2]);
  if (L.kind === "stone") {
    const lan = { light: [] as THREE.BufferGeometry[], dark: [] as THREE.BufferGeometry[], lit: [] as THREE.BufferGeometry[] };
    for (const [x, z] of corners) {
      const at = new THREE.Vector3(x, GY, z), g = lanternGeos(at, 1.5);
      lan.light.push(...g.light); lan.dark.push(...g.dark); lan.lit.push(...g.lit);
      glowSprite(L.glow, at.clone().setY(GY + 1.47 * 1.5), 2.2);
    }
    add(merged(lan.light, std({ color: L.stone[0] }, "stone")), merged(lan.dark, std({ color: L.stone[1] }, "rock")), merged(lan.lit, new THREE.MeshBasicMaterial({ color: shade(L.glow, 1.4), side: THREE.DoubleSide })));
  } else if (L.kind === "torch" || L.kind === "brazier") {
    const wood: THREE.BufferGeometry[] = [], metal: THREE.BufferGeometry[] = [];
    for (const [x, z] of corners) {
      if (L.kind === "torch") {
        wood.push(place(new THREE.CylinderGeometry(0.1, 0.14, 3, 6), x, GY + 1.5, z));
        metal.push(place(new THREE.CylinderGeometry(0.28, 0.16, 0.4, 6), x, GY + 3.1, z));
        glowSprite(L.glow, new THREE.Vector3(x, GY + 3.6, z), 2.4);
      } else {
        for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; const leg = new THREE.CylinderGeometry(0.07, 0.07, 1.6, 4); leg.rotateZ(0.25); leg.rotateY(a); leg.translate(x + Math.cos(a) * 0.35, GY + 0.8, z + Math.sin(a) * 0.35); metal.push(leg); }
        metal.push(place(new THREE.CylinderGeometry(0.75, 0.4, 0.5, 8), x, GY + 1.75, z));
        glowSprite(L.glow, new THREE.Vector3(x, GY + 2.4, z), 3.2);
      }
    }
    if (wood.length) add(merged(wood, std({ color: t.wood[2] }, "wood")));
    add(merged(metal, std({ color: L.kind === "brazier" ? L.stone[1] : "#5a5a62", metalness: 0.3 }, "metal")));
  } else if (L.kind === "crystal") {
    const ped: THREE.BufferGeometry[] = [], cry: THREE.BufferGeometry[] = [];
    for (const [x, z] of corners) {
      ped.push(place(new THREE.CylinderGeometry(0.45, 0.6, 1.2, 6), x, GY + 0.6, z));
      const c = new THREE.OctahedronGeometry(0.45, 0); c.scale(1, 2, 1); cry.push(place(c, x, GY + 2.2, z));
      glowSprite(L.glow, new THREE.Vector3(x, GY + 2.2, z), 3.2, 0.7);
    }
    add(merged(ped, std({ color: L.stone[0] }, "fluted")));
    const cm = merged(cry, std({ color: shade(L.glow, 1.2), emissive: L.glow, emissiveIntensity: 0.7 }, "crystal"));
    add(cm);
    cm.userData.live = true;
    anim.push((tt) => { cm.position.y = Math.sin(tt * 1.6) * 0.15; });
  }

  // ---------------------------------------------------------- cờ hai bên
  if (t.flags) {
    const poleM = std({ color: t.wood[2] }, "wood");
    for (const [x, z, col] of [[-PW / 2 - 2.2, -PD / 2 + 4, t.flags[0]], [PW / 2 + 2.2, -PD / 2 + 4, t.flags[0]], [-PW / 2 - 2.6, 0, t.flags[1]], [PW / 2 + 2.6, 0, t.flags[1]]] as [number, number, string][]) {
      taken.push([x, z, 0.8]);
      const pole = new THREE.Mesh(worldUV(new THREE.CylinderGeometry(0.09, 0.12, 6, 6).translate(x, 0, z)).translate(-x, 0, -z), poleM); pole.position.set(x, 2.4, z);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.4, 4, 1), new THREE.MeshStandardMaterial({ map: clothTex(col, t.board.inlay), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 }));
      flag.position.set(x + (x < 0 ? 0.75 : -0.75), 4.0, z);
      waves.push(flag);
      add(pole, flag);
    }
  }

  // ---------------------------------------------------------- công trình (đặt trước cây / hoa để chúng tránh ra)
  seed = 101;
  for (const e of t.extras) {
    if (e.k === "pond") {
      const tex = waterTex(e.color, !!e.glow); tex.repeat.set(4, 4);
      const mat = e.glow ? new THREE.MeshBasicMaterial({ map: tex, color: "#ffffff" }) : new THREE.MeshStandardMaterial({ map: tex, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.9 });
      const edge: THREE.BufferGeometry[] = [];
      for (const sx of [-1, 1]) {
        const x = sx * (PW / 2 + 5.8), z = -1.5;
        taken.push([x, z, 3.8]);
        const p = new THREE.Mesh(new THREE.CircleGeometry(3.3, 20), mat);
        p.rotation.x = -Math.PI / 2; p.scale.set(0.8, 1.3, 1); p.position.set(x, GY + 0.03, z);
        add(p);
        for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2; const st = new THREE.DodecahedronGeometry(0.35 + rnd() * 0.2, 0); st.scale(1, 0.5, 1); edge.push(place(st, x + Math.cos(a) * 2.7, GY + 0.1, z + Math.sin(a) * 4.3, rnd() * 3)); }
        if (e.glow) glowSprite(e.color, new THREE.Vector3(x, GY + 0.8, z), 9, 0.45);
      }
      add(merged(edge, std({ color: shade(t.wall[2], 0.9) }, "rock")));
      anim.push((tt) => { tex.offset.set(tt * 0.02, tt * 0.035); });
    } else if (e.k === "sea") {
      const tex = waterTex(e.color, false); tex.repeat.set(60, 60);
      const sea = new THREE.Mesh(new THREE.CircleGeometry(140, 40), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.2, metalness: 0.15 }));
      sea.rotation.x = -Math.PI / 2; sea.position.y = GY - 0.35;
      const foam = new THREE.Mesh(new THREE.RingGeometry(RI - 0.2, RI + 1.2, 48), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.5, depthWrite: false }));
      foam.rotation.x = -Math.PI / 2; foam.position.y = GY - 0.3;
      add(sea, foam);
      foam.userData.live = true;
      anim.push((tt) => { tex.offset.set(tt * 0.01, tt * 0.015); (foam.material as THREE.MeshBasicMaterial).opacity = 0.35 + Math.sin(tt * 1.5) * 0.15; foam.scale.setScalar(1 + Math.sin(tt * 1.5) * 0.01); });
    } else if (e.k === "clouds") {
      const ct = cloudTex(); ct.repeat.set(6, 6);
      const cm = new THREE.MeshBasicMaterial({ map: ct, transparent: true, depthWrite: false, fog: false, opacity: 0.95 });
      const sea = new THREE.Mesh(new THREE.CircleGeometry(140, 40), cm);
      sea.rotation.x = -Math.PI / 2; sea.position.y = -16;
      const sea2 = sea.clone(); sea2.position.y = -9; sea2.material = cm.clone(); (sea2.material as THREE.MeshBasicMaterial).opacity = 0.5;
      add(sea, sea2);
      anim.push((tt) => { ct.offset.set(tt * 0.004, tt * 0.002); });
    } else if (e.k === "pillars") {
      const geos: THREE.BufferGeometry[] = [];
      ring(e.n ?? 8, R + 2, R + 5, 1, (x, z) => {
        const full = rnd() < 0.55, h = full ? 5 + rnd() * 1.5 : 1.5 + rnd() * 2.5;
        geos.push(place(new THREE.BoxGeometry(1.5, 0.5, 1.5), x, GY + 0.25, z));
        const sh = new THREE.CylinderGeometry(0.5, 0.56, h, 10); geos.push(place(sh, x, GY + 0.5 + h / 2, z));
        if (full) geos.push(place(new THREE.BoxGeometry(1.4, 0.4, 1.4), x, GY + 0.7 + h, z));
        else { const ch = new THREE.DodecahedronGeometry(0.5, 0); ch.scale(1, 0.6, 1); geos.push(place(ch, x + 0.9, GY + 0.2, z + 0.4, rnd() * 3)); }
      }, true);
      if (geos.length) add(merged(geos, std({ color: e.color }, "fluted")));
    } else if (e.k === "crystals") {
      const geos: THREE.BufferGeometry[] = [];
      ring(e.n ?? 10, R + 1.5, island ? RI - 1 : R + 9, 1.2, (x, z) => {
        const k = 3 + Math.floor(rnd() * 3), s = 0.8 + rnd() * 0.9;
        for (let i = 0; i < k; i++) {
          const c = new THREE.OctahedronGeometry(0.4 * s, 0); c.scale(1, 2.6 + rnd(), 1);
          c.rotateZ((rnd() - 0.5) * 0.9); c.rotateX((rnd() - 0.5) * 0.9);
          c.translate(x + (rnd() - 0.5) * 1.2 * s, GY + 0.6 * s, z + (rnd() - 0.5) * 1.2 * s);
          geos.push(c);
        }
        if (rnd() < 0.6) glowSprite(e.color, new THREE.Vector3(x, GY + 1.2 * s, z), 3.5 * s, 0.5, false);
      });
      if (geos.length) add(merged(geos, std({ color: shade(e.color, 1.25), emissive: e.color, emissiveIntensity: 0.55, roughness: 0.3 }, "crystal")));
    } else if (e.k === "rocks") {
      const geos: THREE.BufferGeometry[] = [];
      ring(e.n ?? 10, R + 1.5, island ? RI - 1 : R + 12, 1, (x, z) => {
        const s = 0.6 + rnd() * 1.3, r = new THREE.DodecahedronGeometry(s, 0); r.scale(1 + rnd() * 0.4, 0.55 + rnd() * 0.3, 1);
        geos.push(place(r, x, GY + s * 0.2, z, rnd() * 6));
      });
      if (geos.length) add(merged(geos, std({ color: e.color }, "rock")));
    } else if (e.k === "mushrooms") {
      const stems: THREE.BufferGeometry[] = [], caps: THREE.BufferGeometry[] = [];
      ring(e.n ?? 12, R + 1.5, R + 11, 1.4, (x, z) => {
        const h = 1.2 + rnd() * 3.2, cr = 0.6 + h * 0.3;
        stems.push(place(new THREE.CylinderGeometry(0.16 + h * 0.04, 0.26 + h * 0.05, h, 7), x, GY + h / 2, z));
        const cap = new THREE.SphereGeometry(cr, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2); cap.scale(1, 0.6, 1);
        caps.push(place(cap, x, GY + h - 0.05, z));
        glowSprite(e.color, new THREE.Vector3(x, GY + h, z), cr * 4.5, 0.4, false);
      });
      if (stems.length) {
        add(merged(stems, std({ color: "#e8e0d0", emissive: e.color, emissiveIntensity: 0.12 }, "stem")));
        add(merged(caps, std({ color: shade(e.color, 1.15), emissive: e.color, emissiveIntensity: 0.65 }, "cap")));
      }
    } else if (e.k === "statues") {
      const geos: THREE.BufferGeometry[] = [];
      for (const sx of [-1, 1]) {
        const x = sx * (PW / 2 + 3.4), z = -PD / 2 - 0.5, s = 1.5;
        taken.push([x, z, 2.5]);
        const at = (g: THREE.BufferGeometry, gx: number, gy: number, gz: number) => { g.scale(s, s, s); g.translate(x + gx * s, GY + gy * s, z + gz * s); geos.push(g); };
        at(new THREE.BoxGeometry(2, 0.9, 2), 0, 0.45, 0);
        at(new THREE.CylinderGeometry(0.55, 0.85, 2.4, 8), 0, 2.1, 0);
        at(new THREE.BoxGeometry(1.3, 1.1, 0.8), 0, 3.6, 0);
        at(new THREE.SphereGeometry(0.42, 8, 6), 0, 4.55, 0);
        at(new THREE.BoxGeometry(0.34, 1.3, 0.34), -sx * 0.78, 3.4, 0.2);
        at(new THREE.BoxGeometry(0.34, 1.0, 0.34), sx * 0.5, 3.3, 0.55);
        at(new THREE.BoxGeometry(0.16, 3.4, 0.3), sx * 0.3, 2.6, 0.95);
        at(new THREE.BoxGeometry(0.9, 0.14, 0.3), sx * 0.3, 3.9, 0.95);
        const wing = new THREE.BoxGeometry(0.2, 2.2, 1.6); wing.rotateZ(sx * -0.5); at(wing, -sx * 0.9, 4.2, -0.6);
        const wing2 = new THREE.BoxGeometry(0.2, 2.2, 1.6); wing2.rotateZ(sx * 0.5); at(wing2, sx * 0.9, 4.2, -0.6);
      }
      add(merged(geos, std({ color: e.color }, "marble")));
    } else if (e.k === "floaters") {
      const rockM = std({ color: e.color }, "rock"), topM = std({ color: e.top, emissive: e.top, emissiveIntensity: 0.15 }, "turf");
      for (let i = 0; i < 7; i++) {
        const a = -Math.PI * (0.02 + (i / 6) * 0.96), r = R + 6 + rnd() * 6, s = 0.9 + rnd() * 1.4;
        const g = new THREE.Group();
        const body = new THREE.Mesh(worldUV(new THREE.ConeGeometry(1.4 * s, 3 * s, 7)), rockM); body.rotation.x = Math.PI; body.position.y = -1.5 * s;
        const cap = new THREE.Mesh(worldUV(new THREE.CylinderGeometry(1.45 * s, 1.4 * s, 0.35 * s, 7)), topM); cap.position.y = 0.1 * s;
        g.add(body, cap);
        g.position.set(Math.cos(a) * r, 3 + rnd() * 6, Math.sin(a) * r);
        add(g);
        const y0 = g.position.y, ph = rnd() * 6;
        anim.push((tt) => { g.position.y = y0 + Math.sin(tt * 0.7 + ph) * 0.5; g.rotation.y = tt * 0.05 + ph; });
      }
    } else if (e.k === "aurora") {
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
        uniforms: { uT: { value: 0 }, cA: { value: new THREE.Color(e.colors[0]) }, cB: { value: new THREE.Color(e.colors[1]) } },
        vertexShader: `uniform float uT; varying vec2 vUv; void main(){ vUv = uv; vec3 p = position; p.y += sin(p.x*0.06 + uT*0.5)*3.0; p.z += sin(p.x*0.035 + uT*0.3)*8.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0); }`,
        fragmentShader: `uniform float uT; uniform vec3 cA; uniform vec3 cB; varying vec2 vUv;
          void main(){ float band = smoothstep(0.0,0.35,vUv.y) * (1.0 - smoothstep(0.5,1.0,vUv.y)); float rays = 0.55 + 0.45*sin(vUv.x*60.0 + uT*1.3 + sin(vUv.x*13.0)*2.0);
          vec3 c = mix(cA, cB, vUv.y*0.9 + 0.1*sin(vUv.x*8.0+uT)); gl_FragColor = vec4(c, band*rays*0.55); ${FRAG_TAIL} }`,
      });
      for (let i = 0; i < 2; i++) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(160, 18, 80, 1), mat);
        m.position.set(i * 20 - 10, 30 + i * 8, -75 - i * 12);
        m.rotation.x = 0.25;
        add(m);
      }
      anim.push((tt) => { mat.uniforms.uT.value = tt; });
    } else if (e.k === "moon") {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTex(e.color), fog: false, depthWrite: false }));
      m.position.set(-38, 46, -110); m.scale.setScalar(16);
      const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: e.color, blending: THREE.AdditiveBlending, fog: false, depthWrite: false, transparent: true, opacity: 0.55 }));
      h.position.copy(m.position).z += 1; h.scale.setScalar(48);
      m.renderOrder = -9; h.renderOrder = -9;
      add(h, m);
    } else if (e.k === "lightbeams") {
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
        uniforms: { uT: { value: 0 }, c: { value: new THREE.Color(e.color) } },
        vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
        fragmentShader: `uniform float uT; uniform vec3 c; varying vec2 vUv; void main(){ float a = (1.0 - vUv.y) * 0.18 + vUv.y*0.02; a *= 0.75 + 0.25*sin(uT*0.8 + vUv.x*6.2832*2.0); a *= smoothstep(0.0,0.08,vUv.y); gl_FragColor = vec4(c, a); ${FRAG_TAIL} }`,
      });
      for (const [x, z] of [[-PW / 2 - 4, -PD / 2 - 2], [PW / 2 + 4, -PD / 2 - 2], [-PW / 2 - 5, 2], [PW / 2 + 5, 2]]) {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.6, 34, 16, 1, true), mat);
        b.position.set(x, GY + 17, z); b.rotation.z = x < 0 ? -0.12 : 0.12;
        add(b);
      }
      anim.push((tt) => { mat.uniforms.uT.value = tt; });
    }
  }

  // ---------------------------------------------------------- bụi hoa (thẻ pixel quay sẵn về camera, gộp theo loại)
  if (t.flowerN > 0) {
    const byKind: THREE.BufferGeometry[][] = [[], [], [], []];
    seed = 77;
    for (let i = 0; i < t.flowerN * 3 && byKind.flat().length < t.flowerN; i++) {
      const a = rnd() * Math.PI * 2, r = R + 1.2 + rnd() * (island ? RI - R - 2 : 10);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!free(x, z, 0.5) || (z > R * 0.55 && Math.abs(x) < R)) continue;
      const sz = 1.2 + rnd() * 0.8;
      const q = new THREE.PlaneGeometry(sz, sz);
      q.translate(0, sz / 2, 0); q.rotateX(-0.75);
      q.translate(x, GY, z);
      byKind[Math.floor(rnd() * 4)].push(q);
    }
    byKind.forEach((geos, k) => { if (geos.length) add(merged(geos, new THREE.MeshLambertMaterial({ map: flowerTex(k, t), alphaTest: 0.5, side: THREE.DoubleSide }))); });
  }

  // ---------------------------------------------------------- cây HD-2D quanh sân, chừa phía camera
  const treeBlobs: THREE.BufferGeometry[] = [];
  seed = 11;
  const nTrees = Math.round(t.trees.n * 1.3 * (o.quality >= 1 ? 1 : 0.6));
  for (let i = 0, placed = 0; i < nTrees * 4 && placed < nTrees; i++) {
    const a = (i / (nTrees * 4)) * Math.PI * 2 * 4 + rnd() * 0.3, r = island ? R + 2.5 + rnd() * (RI - R - 4) : R + 4 + rnd() * 9;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (z > R * 0.35 && Math.abs(x) < R * 1.25) continue;
    if (!free(x, z, 0.9)) continue;
    taken.push([x, z, 0.9]);
    // cây nhỏ (≈ 2–3 lần tướng) làm bìa rừng quanh sân, không che sân như cây khổng lồ
    const sc = (island ? 0.5 : 0.6) + rnd() * 0.25;
    o.forest.add({ type: t.trees.types[Math.floor(rnd() * t.trees.types.length)], x, y: GY, z, seed: i * 31 + 7, scale: sc });
    treeBlobs.push(blobGeo(1.7 * sc, x, GY + 0.02, z));
    placed++;
  }
  o.forest.build();
  if (treeBlobs.length) { const tb = new THREE.Mesh(mergeGeometries(treeBlobs), blobMat(0.45)); tb.renderOrder = 1; tb.userData.shared = true; add(tb); }

  // ---------------------------------------------------------- hạt bay
  if (t.particles && t.particles.n > 0) {
    const P = t.particles, n = Math.round(P.n * (o.quality >= 1 ? 1 : 0.5));
    const add_ = ["ember", "firefly", "star", "mote", "bubble"].includes(P.kind);
    const pos = new Float32Array(n * 3), ph = new Float32Array(n), sz = new Float32Array(n);
    const W = R + 10, Hh = P.kind === "star" ? 22 : 11;
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (rnd() * 2 - 1) * W; pos[i * 3 + 1] = (P.kind === "firefly" ? 0.2 : -0.5) + rnd() * (P.kind === "firefly" ? 3.5 : Hh); pos[i * 3 + 2] = (rnd() * 2 - 1) * W - 2;
      ph[i] = rnd() * 100;
      sz[i] = { petal: 0.32, leaf: 0.38, snow: 0.16, ember: 0.12, firefly: 0.16, star: 0.18, bubble: 0.24, ash: 0.12, mote: 0.1 }[P.kind] * (0.6 + rnd() * 0.8);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aPh", new THREE.BufferAttribute(ph, 1));
    geo.setAttribute("aSz", new THREE.BufferAttribute(sz, 1));
    const twinkle = P.kind === "star" || P.kind === "firefly" || P.kind === "mote" ? 1 : 0;
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: add_ ? THREE.AdditiveBlending : THREE.NormalBlending, fog: false,
      uniforms: { uT: { value: 0 }, uS: { value: 600 }, uC: { value: new THREE.Color(P.color) }, uTex: { value: particleTex(P.kind) }, uTw: { value: twinkle }, uSpin: { value: P.kind === "petal" || P.kind === "leaf" ? 1 : 0 } },
      vertexShader: `attribute float aPh; attribute float aSz; uniform float uT; uniform float uS; uniform float uTw; varying float vA; varying float vR;
        void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aSz * uS / max(1.0, -mv.z);
          vA = uTw > 0.5 ? 0.35 + 0.65*abs(sin(uT*1.7 + aPh)) : 1.0; vR = uT*1.5 + aPh; }`,
      fragmentShader: `uniform sampler2D uTex; uniform vec3 uC; uniform float uSpin; varying float vA; varying float vR;
        void main(){ vec2 p = gl_PointCoord - 0.5; if (uSpin > 0.5) { float c = cos(vR), s = sin(vR); p = vec2(c*p.x - s*p.y, s*p.x + c*p.y); }
          vec4 tx = texture2D(uTex, p + 0.5); if (tx.a < 0.02) discard; gl_FragColor = vec4(uC * tx.rgb, tx.a * vA); ${FRAG_TAIL} }`,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.renderOrder = 5;
    add(pts);
    const kind = P.kind;
    anim.push((tt, dt, px) => {
      mat.uniforms.uT.value = tt; mat.uniforms.uS.value = px * 1.2;
      for (let i = 0; i < n; i++) {
        const k = i * 3, p = ph[i];
        let x = pos[k], y = pos[k + 1], z = pos[k + 2];
        if (kind === "petal" || kind === "leaf") { y -= dt * (0.7 + (p % 1) * 0.5); x += dt * (0.6 + Math.sin(tt * 1.3 + p) * 0.8); z += dt * Math.cos(tt + p) * 0.4; }
        else if (kind === "snow") { y -= dt * (0.8 + (p % 1) * 0.4); x += dt * Math.sin(tt * 0.8 + p) * 0.4; }
        else if (kind === "ash") { y -= dt * 0.25; x += dt * (0.3 + Math.sin(tt * 0.5 + p) * 0.3); }
        else if (kind === "ember") { y += dt * (0.9 + (p % 1) * 0.8); x += dt * Math.sin(tt * 2 + p) * 0.6; }
        else if (kind === "bubble") { y += dt * (0.7 + (p % 1) * 0.5); x += dt * Math.sin(tt * 2.5 + p) * 0.35; }
        else if (kind === "firefly") { x += dt * Math.sin(tt * 0.7 + p) * 0.8; y += dt * Math.cos(tt * 0.9 + p * 1.3) * 0.35; z += dt * Math.cos(tt * 0.6 + p) * 0.8; if (y < 0.1) y = 0.1; if (y > 4) y = 4; }
        else if (kind === "mote") { x += dt * 0.15; y += dt * Math.sin(tt * 0.5 + p) * 0.12; }
        // ra khỏi vùng thì quay lại đầu bên kia
        if (y < -0.6) y += Hh + 0.5; else if (y > Hh) y -= Hh + 0.5;
        if (x > W) x -= 2 * W; else if (x < -W) x += 2 * W;
        if (z > W - 2) z -= 2 * W; else if (z < -W - 2) z += 2 * W;
        pos[k] = x; pos[k + 1] = y; pos[k + 2] = z;
      }
      geo.attributes.position.needsUpdate = true;
    });
  }

  // ---------------------------------------------------------- lưới lục giác (ẩn) + ô đang trỏ
  const [gridMine, gridFoe] = hexGrid(o.pos, o.cols, o.rows, o.half, o.hex);
  add(gridMine, gridFoe);
  const hover = new THREE.Mesh(new THREE.CircleGeometry(o.hex * 0.5 - 0.06, 6, Math.PI / 6), new THREE.MeshBasicMaterial({ color: "#fff2b0", transparent: true, opacity: 0.45, depthWrite: false }));
  hover.rotation.x = -Math.PI / 2;
  hover.visible = false;
  hover.renderOrder = 3;
  add(hover);

  // tối ưu: vật tĩnh không cần tính lại ma trận mỗi khung (chỉ hạt bay / cờ / đèn / đảo bay / ô trỏ được cập nhật)
  const live = new Set<THREE.Object3D>([hover, gridMine, gridFoe, ...flickers, ...waves]);
  root.updateMatrixWorld(true);
  root.traverse((o) => { if (o !== root && !live.has(o) && !o.userData.live && !(o as THREE.Points).isPoints && o.parent === root && !(o instanceof THREE.Group)) { o.matrixAutoUpdate = false; o.updateMatrix(); } });
  return {
    root, gridMine, gridFoe, hover, flickers, waves,
    tick(tt, dt, px) { for (const f of anim) f(tt, dt, px); },
    dispose() {
      scene.remove(root);
      const done = new Set<unknown>();
      // texture đồ trang trí dùng chung giữa các sân (propCache): giữ lại
      const shared = new Set<unknown>(propCache.values());
      root.traverse((ob) => {
        const m = ob as THREE.Mesh;
        if (m.geometry && !done.has(m.geometry)) { done.add(m.geometry); m.geometry.dispose(); }
        const mats = m.material && !ob.userData.shared ? (Array.isArray(m.material) ? m.material : [m.material]) : [];
        for (const mt of mats) {
          if (done.has(mt)) continue;
          done.add(mt);
          for (const v of Object.values(mt as unknown as Record<string, unknown>)) if (v instanceof THREE.Texture && !done.has(v) && !shared.has(v)) { done.add(v); v.dispose(); }
          const u = (mt as THREE.ShaderMaterial).uniforms;
          if (u) for (const k of Object.keys(u)) { const v = u[k].value; if (v instanceof THREE.Texture && !done.has(v) && !shared.has(v)) { done.add(v); v.dispose(); } }
          mt.dispose();
        }
      });
    },
  };
}
