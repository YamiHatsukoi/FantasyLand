/**
 * Sân đấu Tactics Fantasy: "Sân Đền Rừng". Một khoảng sân đá liền mạch (không có ô nổi khối) trên bệ
 * bát giác, giữa sân khảm hoa văn mặt trời; quanh bệ là cỏ hoa, đèn lồng đá, cờ, cây HD-2D.
 * Lưới lục giác là một lớp mỏng nằm sát mặt sân, chỉ hiện mờ khi đang cầm tướng (như TFT).
 *
 * Texture vẽ pixel art bằng code theo chuẩn 32 px = 1 đơn vị, 4 sắc độ + sắc tối nhất làm viền,
 * ánh sáng trên-trái (giống hướng sáng của nhân vật).
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { blobGeo, blobMat } from "./blob";

export interface ArenaHandles {
  /** Lưới ô của nửa sân mình / đối thủ (đổi độ mờ khi kéo tướng). */
  gridMine: THREE.Mesh; gridFoe: THREE.Mesh;
  /** Ô đang trỏ khi kéo tướng. */
  hover: THREE.Mesh;
  flickers: THREE.Object3D[]; waves: THREE.Object3D[];
}

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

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

/**
 * Mặt bàn cờ kiểu TFT: phiến đá lớn xếp thẳng hàng, màu dịu (để tướng nổi bật), khe mảnh; viền khảm
 * chạy quanh mép bàn, vạch đôi chia hai nửa sân, hoa văn la bàn mờ giữa sân. 32 px / đv.
 */
function boardTex(wU: number, dU: number): THREE.CanvasTexture {
  const P = 32, W = Math.round(wU * P), H = Math.round(dU * P);
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  const pal = ["#e2d7bd", "#d6caae", "#cbbd9f", "#bfb093"];
  const grout = "#9a8c70", groutLo = "#867a60";
  g.fillStyle = grout; g.fillRect(0, 0, W, H);
  seed = 41;
  let y = 0;
  while (y < H) {
    const h = 44 + Math.floor(rnd() * 3) * 6;
    let x = -Math.floor(rnd() * 48);
    while (x < W) {
      const w = 60 + Math.floor(rnd() * 4) * 12;
      const base = pal[Math.floor(rnd() * pal.length)];
      g.fillStyle = base; g.fillRect(x + 1, y + 1, w - 2, h - 2);
      for (let i = 0; i < (w * h) / 60; i++) { g.fillStyle = pal[Math.floor(rnd() * 4)]; g.fillRect(x + 2 + Math.floor(rnd() * (w - 4)), y + 2 + Math.floor(rnd() * (h - 4)), 1, 1); }
      g.fillStyle = "#ece3cc"; g.fillRect(x + 1, y + 1, w - 2, 1);
      g.fillStyle = groutLo; g.fillRect(x + 1, y + h - 1, w - 1, 1);
      x += w;
    }
    y += h;
  }
  // viền khảm quanh mép bàn: dải tối + chỉ vàng
  const band = 10;
  g.fillStyle = "#7a6a50"; g.fillRect(0, 0, W, band); g.fillRect(0, H - band, W, band); g.fillRect(0, 0, band, H); g.fillRect(W - band, 0, band, H);
  g.fillStyle = "#d8b468"; g.fillRect(band, band, W - 2 * band, 2); g.fillRect(band, H - band - 2, W - 2 * band, 2); g.fillRect(band, band, 2, H - 2 * band); g.fillRect(W - band - 2, band, 2, H - 2 * band);
  for (let x = band + 12; x < W - band; x += 24) { g.fillStyle = "#c8a458"; g.fillRect(x, 3, 4, 4); g.fillRect(x, H - 7, 4, 4); }
  // vạch đôi chia hai nửa sân
  g.fillStyle = "#a8946c"; g.fillRect(band, H / 2 - 4, W - 2 * band, 2); g.fillRect(band, H / 2 + 2, W - 2 * band, 2);
  // la bàn mờ giữa sân
  const cx = W / 2, cy = H / 2, R = P * 2.2;
  for (let a = 0; a < Math.PI * 2; a += 0.004) for (const [r, col] of [[R, "#a8946c"], [R - 3, "#d8c08a"], [R * 0.55, "#a8946c"]] as [number, string][]) { g.fillStyle = col; g.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1); }
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8, L = k % 2 ? R * 0.8 : R * 1.25;
    for (let d = 0; d < L; d += 0.5) { const w = (k % 2 ? 3 : 5) * (1 - d / L); for (let o = -w; o <= w; o += 0.5) { g.fillStyle = o < 0 ? "#e8d098" : "#b89860"; g.fillRect(Math.round(cx + Math.cos(a) * d - Math.sin(a) * o), Math.round(cy + Math.sin(a) * d + Math.cos(a) * o), 1, 1); } }
  }
  // tối nhẹ về phía mép
  const grad = g.createRadialGradient(cx, cy, Math.min(W, H) * 0.2, cx, cy, Math.max(W, H) * 0.62);
  grad.addColorStop(0, "rgba(0,0,0,0)"); grad.addColorStop(1, "rgba(40,30,10,0.22)");
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  const t = toTex(c);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Gờ gỗ hàng chờ: 9 ô lõm, viền gỗ tối, vân gỗ. */
function benchTex(n: number, slotPx: number): THREE.CanvasTexture {
  const W = n * slotPx, H = slotPx;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  const wood = ["#b8855a", "#a07048", "#865a38", "#6a4428", "#4a2e1a"];
  g.fillStyle = wood[3]; g.fillRect(0, 0, W, H);
  seed = 17;
  for (let i = 0; i < n; i++) {
    const x = i * slotPx;
    g.fillStyle = wood[1]; g.fillRect(x + 4, 4, slotPx - 8, H - 8);
    for (let yy = 6; yy < H - 6; yy += 5) { g.fillStyle = wood[2]; g.fillRect(x + 6, yy, slotPx - 12, 1); }
    for (let k = 0; k < 30; k++) { g.fillStyle = wood[Math.floor(rnd() * 3)]; g.fillRect(x + 6 + Math.floor(rnd() * (slotPx - 12)), 6 + Math.floor(rnd() * (H - 12)), 3, 1); }
    g.fillStyle = wood[0]; g.fillRect(x + 4, 4, slotPx - 8, 2); g.fillRect(x + 4, 4, 2, H - 8);
    g.fillStyle = wood[4]; g.fillRect(x + 4, H - 6, slotPx - 8, 2); g.fillRect(x + slotPx - 6, 4, 2, H - 8);
    g.fillStyle = "#c8a458"; g.fillRect(x + 1, 1, 3, 3); g.fillRect(x + slotPx - 4, 1, 3, 3); g.fillRect(x + 1, H - 4, 3, 3); g.fillRect(x + slotPx - 4, H - 4, 3, 3);
  }
  const t = toTex(c);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Cỏ có hoa (32 px / đv, lặp). */
function grassTex(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const cols = ["#8ccc62", "#6eb24c", "#589a40", "#447e34", "#2e5e26"];
  g.fillStyle = cols[2]; g.fillRect(0, 0, 64, 64);
  seed = 5;
  for (let i = 0; i < 420; i++) { g.fillStyle = cols[Math.floor(rnd() * 4)]; const x = Math.floor(rnd() * 64), y = Math.floor(rnd() * 64); g.fillRect(x, y, 1, 2 + Math.floor(rnd() * 2)); }
  for (let i = 0; i < 60; i++) { g.fillStyle = cols[0]; g.fillRect(Math.floor(rnd() * 64), Math.floor(rnd() * 64), 1, 1); }
  for (let i = 0; i < 10; i++) { const x = Math.floor(rnd() * 62), y = Math.floor(rnd() * 62); g.fillStyle = ["#fff4b0", "#ffffff", "#ffb8d0", "#b8d8ff"][i % 4]; g.fillRect(x, y, 2, 1); g.fillRect(x, y - 1, 1, 1); }
  return toTex(c, 1);
}

/** Tường gạch bên hông bệ. */
function wallTex(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 64; c.height = 32;
  const g = c.getContext("2d")!;
  const col = ["#c8b8a0", "#ae9c82", "#8c7a62", "#6a5a46", "#3e3428"];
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
  for (let i = 0; i < 40; i++) { g.fillStyle = ["#6a9a44", "#4e7a34"][i % 2]; g.fillRect(Math.floor(rnd() * 64), 24 + Math.floor(rnd() * 8), 1, 1); }
  return toTex(c, 1);
}

/** Một bông / bụi hoa dạng thẻ pixel (dựng đứng, quay về camera). */
function flowerTex(kind: number): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 32;
  const g = c.getContext("2d")!;
  const leaf = ["#8ccc62", "#5a9a40", "#3a6a2a", "#24441c"];
  const pet = [["#ffe8f0", "#ff9ac0", "#d05a8a"], ["#fffbe0", "#ffe060", "#d09a20"], ["#f0f4ff", "#a8c0ff", "#5a6ad0"], ["#ffffff", "#f0f0f0", "#b8b8c8"]][kind % 4];
  seed = 31 + kind;
  for (let i = 0; i < 14; i++) { const x = 6 + Math.floor(rnd() * 20), h = 6 + Math.floor(rnd() * 12); for (let y = 0; y < h; y++) { g.fillStyle = leaf[y < 2 ? 0 : y > h - 3 ? 3 : 1 + (x % 2)]; g.fillRect(x + (y > h / 2 ? (x % 3) - 1 : 0), 31 - (h - y), 1, 1); } }
  for (let i = 0; i < 6; i++) { const x = 7 + Math.floor(rnd() * 18), y = 10 + Math.floor(rnd() * 10); g.fillStyle = pet[2]; g.fillRect(x - 1, y, 3, 2); g.fillRect(x, y - 1, 1, 4); g.fillStyle = pet[1]; g.fillRect(x - 1, y, 2, 1); g.fillRect(x, y - 1, 1, 2); g.fillStyle = pet[0]; g.fillRect(x, y, 1, 1); }
  const t = toTex(c);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}
function glowTex(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.35, "rgba(255,255,255,.5)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Đèn lồng đá: đế, thân, đĩa, hộp đèn có bốn ô sáng, mái chóp, núm. Trả về hình học theo vật liệu
 * (đá sáng / đá tối / ô sáng) đã đặt sẵn vị trí, để gộp mọi đèn lồng thành 3 lưới.
 */
function lanternGeos(at: THREE.Vector3, scale: number): { light: THREE.BufferGeometry[]; dark: THREE.BufferGeometry[]; lit: THREE.BufferGeometry[] } {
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
  for (const k of ["light", "dark", "lit"] as const) out[k] = out[k].map((g) => g.index ? g.toNonIndexed() : g);
  return out;
}
const merged = (geos: THREE.BufferGeometry[], mat: THREE.Material, shadow = true) => {
  const m = new THREE.Mesh(mergeGeometries(geos.map((g) => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!["position", "normal", "uv"].includes(k)) n.deleteAttribute(k); return n; })), mat);
  m.castShadow = shadow; m.receiveShadow = true;
  return m;
};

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

/**
 * Dựng cả sân. `pos` = tâm ô (x, y), `benchPos` = tâm ô hàng chờ; `forest` = bộ cây HD-2D.
 */
export function buildArena(scene: THREE.Scene, o: { hex: number; cols: number; rows: number; half: number; benchN: number; pos: (x: number, y: number) => THREE.Vector3; benchPos: (i: number, enemy?: boolean) => THREE.Vector3; forest: any; boardW: number; boardHalfD: number; benchZ: number; benchSp: number }): ArenaHandles {
  const flickers: THREE.Object3D[] = [], waves: THREE.Object3D[] = [];
  const glow = glowTex();
  scene.background = new THREE.Color("#9cc8ec");
  scene.fog = new THREE.Fog("#a8cce4", 40, 120);
  scene.add(new THREE.HemisphereLight("#e8f4ff", "#6a7a48", 1.2));
  const sun = new THREE.DirectionalLight("#fff1d8", 2.4);
  sun.position.set(-14, 26, 14); // trên-trái-trước, như hướng sáng chung của sprite
  // không đổ bóng thật (tối ưu điện thoại): nhân vật, cây dùng bóng giả (blob.ts)
  sun.castShadow = false;
  scene.add(sun, sun.target);
  sun.userData.isSun = true;
  // nền cỏ rộng
  const grassT = grassTex(); grassT.repeat.set(70, 70);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(70, 48), new THREE.MeshStandardMaterial({ map: grassT, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.62; ground.receiveShadow = true;
  scene.add(ground);
  // bệ chữ nhật (như TFT): bàn cờ ở giữa, hàng chờ hai đầu, lề đá quanh
  const BW = o.boardW, BD = o.boardHalfD * 2;
  const PW = BW + 3.6, PD = (o.benchZ + o.benchSp * 0.5 + 1.4) * 2;
  const wallT = wallTex(); wallT.repeat.set(PW / 2, 1);
  const marginT = wallTex(); marginT.repeat.set(PW / 2, PD / 1);
  const marginM = new THREE.MeshStandardMaterial({ map: marginT, color: "#c8bca8", roughness: 1 });
  const wallM = new THREE.MeshStandardMaterial({ map: wallT, roughness: 1 });
  const plat = new THREE.Mesh(new THREE.BoxGeometry(PW, 0.62, PD), [wallM, wallM, marginM, marginM, wallM, wallM]);
  plat.position.y = -0.31; plat.receiveShadow = true;
  scene.add(plat);
  // mặt bàn cờ
  const board = new THREE.Mesh(new THREE.PlaneGeometry(BW, BD), new THREE.MeshStandardMaterial({ map: boardTex(BW, BD), roughness: 0.9 }));
  board.rotation.x = -Math.PI / 2; board.position.y = 0.012; board.receiveShadow = true;
  scene.add(board);
  // gờ khung quanh bàn cờ
  const rimM = new THREE.MeshStandardMaterial({ color: "#b8a888", roughness: 1, flatShading: true });
  const rims: THREE.BufferGeometry[] = [];
  const frame = (w: number, d: number, x: number, z: number) => { const r = new THREE.BoxGeometry(w, 0.16, d); r.translate(x, 0.06, z); rims.push(r); };
  frame(BW + 0.7, 0.35, 0, -BD / 2 - 0.17); frame(BW + 0.7, 0.35, 0, BD / 2 + 0.17);
  frame(0.35, BD, -BW / 2 - 0.17, 0); frame(0.35, BD, BW / 2 + 0.17, 0);
  // gờ gỗ hàng chờ, hai đầu
  const benchM = new THREE.MeshStandardMaterial({ map: benchTex(o.benchN, 64), roughness: 0.95 });
  for (const sgn of [1, -1]) {
    const bench = new THREE.Mesh(new THREE.PlaneGeometry(BW, o.benchSp), benchM);
    bench.rotation.x = -Math.PI / 2; bench.position.set(0, 0.012, sgn * o.benchZ);
    if (sgn < 0) bench.rotation.z = Math.PI;
    bench.receiveShadow = true;
    scene.add(bench);
    frame(BW + 0.7, 0.28, 0, sgn * (o.benchZ + o.benchSp / 2 + 0.14));
  }
  scene.add(merged(rims, rimM));
  // đèn lồng đá ở bốn góc bệ (góc trước đẩy ra ngoài để không che hàng chờ)
  const fireMat = new THREE.SpriteMaterial({ map: glow, color: "#ffb860", blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8 });
  const lanterns = { light: [] as THREE.BufferGeometry[], dark: [] as THREE.BufferGeometry[], lit: [] as THREE.BufferGeometry[] };
  for (const [x, z] of [[-PW / 2 - 0.9, -PD / 2 + 1], [PW / 2 + 0.9, -PD / 2 + 1], [-PW / 2 - 1.4, PD / 2 - 3], [PW / 2 + 1.4, PD / 2 - 3]]) {
    const at = new THREE.Vector3(x, -0.62, z);
    const L = lanternGeos(at, 1.5);
    lanterns.light.push(...L.light); lanterns.dark.push(...L.dark); lanterns.lit.push(...L.lit);
    const fire = new THREE.Sprite(fireMat);
    fire.position.copy(at).setY(at.y + 1.47 * 1.5); fire.scale.setScalar(2.2);
    scene.add(fire); flickers.push(fire);
  }
  scene.add(merged(lanterns.light, new THREE.MeshStandardMaterial({ color: "#b8b0a0", roughness: 0.95, flatShading: true })));
  scene.add(merged(lanterns.dark, new THREE.MeshStandardMaterial({ color: "#7a7468", roughness: 1, flatShading: true })));
  scene.add(merged(lanterns.lit, new THREE.MeshBasicMaterial({ color: "#ffd890", side: THREE.DoubleSide }), false));
  const R = Math.max(PW, PD) / 2;
  // cờ hai bên phía sau
  const poleM = new THREE.MeshStandardMaterial({ color: "#5a4030", roughness: 1 });
  for (const [x, z, col] of [[-PW / 2 - 2.2, -PD / 2 + 4, "#b83a3a"], [PW / 2 + 2.2, -PD / 2 + 4, "#b83a3a"], [-PW / 2 - 2.6, 0, "#3a5ab8"], [PW / 2 + 2.6, 0, "#3a5ab8"]] as [number, number, string][]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 6, 6), poleM); pole.position.set(x, 2.4, z); pole.castShadow = true;
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.4, 4, 1), new THREE.MeshStandardMaterial({ color: col, side: THREE.DoubleSide, roughness: 1 }));
    flag.position.set(x + (x < 0 ? 0.75 : -0.75), 4.0, z); flag.castShadow = true;
    waves.push(flag);
    scene.add(pole, flag);
  }
  // bụi hoa trên cỏ quanh bệ (thẻ pixel quay về camera)
  // camera không xoay: thẻ hoa quay sẵn về phía camera rồi gộp theo loại (4 lưới thay cho 90 sprite)
  const byKind: THREE.BufferGeometry[][] = [[], [], [], []];
  seed = 77;
  for (let i = 0; i < 90; i++) {
    const a = rnd() * Math.PI * 2, r = R + 1.2 + rnd() * 9;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (z > R * 0.55 && Math.abs(x) < R) continue;
    const sz = 1.2 + rnd() * 0.8;
    const q = new THREE.PlaneGeometry(sz, sz);
    q.translate(0, sz / 2, 0); q.rotateX(-0.75);
    q.translate(x, -0.62, z);
    byKind[Math.floor(rnd() * 4)].push(q);
  }
  byKind.forEach((geos, k) => { if (geos.length) scene.add(merged(geos, new THREE.MeshLambertMaterial({ map: flowerTex(k), alphaTest: 0.5, side: THREE.DoubleSide }), false)); });
  // cây HD-2D thành vòng quanh sân, chừa phía camera
  const kinds = ["oak", "oak", "autumn", "pine"];
  const treeBlobs: THREE.BufferGeometry[] = [];
  seed = 11;
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2 + rnd() * 0.12, r = R + 4 + rnd() * 9;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (z > R * 0.35 && Math.abs(x) < R * 1.25) continue;
    const sc = 1.4 + rnd() * 0.6;
    o.forest.add({ type: kinds[Math.floor(rnd() * kinds.length)], x, y: -0.62, z, seed: i * 31 + 7, scale: sc });
    treeBlobs.push(blobGeo(1.5 * sc, x, -0.6, z));
  }
  o.forest.build();
  if (treeBlobs.length) { const tb = new THREE.Mesh(mergeGeometries(treeBlobs), blobMat(0.45)); tb.renderOrder = 1; scene.add(tb); }
  // lưới lục giác (ẩn) + ô đang trỏ
  const [gridMine, gridFoe] = hexGrid(o.pos, o.cols, o.rows, o.half, o.hex);
  scene.add(gridMine, gridFoe);
  const hover = new THREE.Mesh(new THREE.CircleGeometry(o.hex * 0.5 - 0.06, 6, Math.PI / 6), new THREE.MeshBasicMaterial({ color: "#fff2b0", transparent: true, opacity: 0.45, depthWrite: false }));
  hover.rotation.x = -Math.PI / 2;
  hover.visible = false;
  hover.renderOrder = 3;
  scene.add(hover);
  return { gridMine, gridFoe, hover, flickers, waves };
}
