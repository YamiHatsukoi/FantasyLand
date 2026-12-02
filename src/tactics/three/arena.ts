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
 * Mặt sân: phiến đá cát xếp so le (mỗi phiến có mép sáng trên-trái, mép tối dưới-phải, khe vữa),
 * rêu ở mép và khe, vết nứt, hoa văn mặt trời khảm giữa sân, mòn sáng ở lối đi giữa.
 * `units` = cạnh vùng phủ (đv), 32 px mỗi đv.
 */
function courtyardTex(units: number): THREE.CanvasTexture {
  const P = 32, S = units * P;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  // hai loại đá: xám rêu (mát) và đá cát (ấm); mỗi loại 4 sắc độ + vữa
  const cool = ["#d8d4c4", "#bcb6a2", "#9c9682", "#787260"];
  const warm = ["#e6d6b4", "#cdb890", "#ad9670", "#86704e"];
  const grout = "#3c3628", groutHi = "#57503e";
  g.fillStyle = grout; g.fillRect(0, 0, S, S);
  seed = 21;
  const cx = S / 2, cy = S / 2;
  const stoneAt = (x: number, y: number, w: number, h: number, big: boolean) => {
    const pal = rnd() < (big ? 0.35 : 0.55) ? cool : warm;
    const lift = rnd() < 0.15 ? 1 : 0; // vài viên sáng / tối khác hẳn cho đỡ đều
    const base = pal[Math.min(3, 1 + lift - (rnd() < 0.12 ? 1 : 0) + (rnd() < 0.2 ? 1 : 0))];
    g.fillStyle = base; g.fillRect(x + 1, y + 1, w - 2, h - 2);
    for (let i = 0; i < (w * h) / 22; i++) { g.fillStyle = pal[Math.floor(rnd() * 4)]; g.fillRect(x + 2 + Math.floor(rnd() * (w - 4)), y + 2 + Math.floor(rnd() * (h - 4)), 1, 1); }
    // khối nổi: mép sáng trên-trái, mép tối + bóng khe dưới-phải
    g.fillStyle = pal[0]; g.fillRect(x + 1, y + 1, w - 3, 1); g.fillRect(x + 1, y + 1, 1, h - 3);
    g.fillStyle = pal[3]; g.fillRect(x + 2, y + h - 2, w - 3, 1); g.fillRect(x + w - 2, y + 2, 1, h - 3);
    g.fillStyle = groutHi; g.fillRect(x + 1, y + h - 1, w - 1, 1);
    // bo góc
    g.fillStyle = grout; g.fillRect(x + 1, y + 1, 1, 1); g.fillRect(x + w - 2, y + 1, 1, 1); g.fillRect(x + 1, y + h - 2, 1, 1); g.fillRect(x + w - 2, y + h - 2, 1, 1);
    if (rnd() < 0.08) { g.fillStyle = pal[3]; let px = x + 3 + Math.floor(rnd() * (w - 6)); for (let k = 2; k < h - 2; k++) { g.fillRect(px, y + k, 1, 1); if (rnd() < 0.35) px += rnd() < 0.5 ? -1 : 1; } }
  };
  // sân trong: đá nhỏ xếp so le; dải ngoài (cách tâm > 0,40 S): phiến lớn
  let y = 0;
  while (y < S) {
    const h = 14 + Math.floor(rnd() * 3) * 4;
    let x = -Math.floor(rnd() * 24);
    while (x < S) {
      const far = Math.max(Math.abs(x - cx), Math.abs(y - cy)) > S * 0.41;
      const w = far ? 40 + Math.floor(rnd() * 4) * 8 : 16 + Math.floor(rnd() * 5) * 4;
      stoneAt(x, y, w, h, far);
      x += w;
    }
    y += h;
  }
  // bóng mờ toả từ mép vào (sân lõm nhẹ), giữa sáng mòn
  const grad = g.createRadialGradient(cx, cy, S * 0.05, cx, cy, S * 0.55);
  grad.addColorStop(0, "rgba(255,246,220,0.08)"); grad.addColorStop(0.65, "rgba(0,0,0,0)"); grad.addColorStop(1, "rgba(30,24,10,0.35)");
  g.fillStyle = grad; g.fillRect(0, 0, S, S);
  // rêu bò theo khe ở mép sân + vài mảng trong sân
  const moss = ["#9cc462", "#78a64a", "#567e36", "#3e5e28"];
  for (let i = 0; i < 110; i++) {
    const inner = i > 85;
    const a = rnd() * Math.PI * 2, rr = inner ? S * (0.12 + rnd() * 0.25) : S * (0.38 + rnd() * 0.12);
    const mx = cx + Math.cos(a) * rr, my = cy + Math.sin(a) * rr, rad = inner ? 4 + rnd() * 8 : 8 + rnd() * 22;
    for (let k = 0; k < rad * 7; k++) {
      const q = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * rad;
      const X = Math.round(mx + Math.cos(q) * d), Y = Math.round(my + Math.sin(q) * d);
      // rêu mọc ưu tiên trong khe (điểm ảnh màu vữa) → nhìn như mọc giữa các viên
      const px = g.getImageData(X, Y, 1, 1).data;
      if (px[0] > 90 && rnd() < 0.7) continue;
      g.fillStyle = moss[Math.floor(rnd() * 4)]; g.fillRect(X, Y, 1, 1);
    }
  }
  // lá rơi và cánh hoa (vài chấm 2 điểm ảnh)
  const leaves = ["#d89a3a", "#c0602a", "#e8c050", "#f4b8cc", "#ffffff"];
  for (let i = 0; i < 160; i++) { const X = Math.floor(rnd() * S), Y = Math.floor(rnd() * S); const col = leaves[Math.floor(rnd() * leaves.length)]; g.fillStyle = col; g.fillRect(X, Y, 2, 1); g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(X, Y + 1, 2, 1); }
  // hoa văn mặt trời khảm giữa sân (đá vàng, viền đồng)
  const R = P * 3.4;
  const dot = (x: number, yy: number, col: string) => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(yy), 1, 1); };
  for (let d = 0; d < R * 1.02; d += 0.5) for (let a = 0; a < Math.PI * 2; a += 0.45 / Math.max(2, d)) {
    const x = cx + Math.cos(a) * d, yy = cy + Math.sin(a) * d;
    if (d > R * 0.96) dot(x, yy, "#5a4220");
    else if (d > R * 0.9) dot(x, yy, "#c89848");
    else if (d > R * 0.62 && d < R * 0.66) dot(x, yy, "#5a4220");
    else if (d < R * 0.5) dot(x, yy, d > R * 0.46 ? "#5a4220" : d < R * 0.16 ? "#fff0b0" : ((Math.floor(a * 6 / Math.PI) + Math.floor(d / 7)) % 2 ? "#e6be6a" : "#c89a4a"));
  }
  for (let k = 0; k < 16; k++) { // tia khảm
    const a = (k / 16) * Math.PI * 2, long = k % 2 === 0;
    for (let d = R * 0.66; d < (long ? R * 0.9 : R * 0.8); d += 0.5) {
      const w = Math.max(1, (long ? 5 : 3) * (1 - (d - R * 0.66) / (R * 0.3)));
      for (let o = -w; o <= w; o += 0.5) dot(cx + Math.cos(a) * d - Math.sin(a) * o, cy + Math.sin(a) * d + Math.cos(a) * o, Math.abs(o) > w - 1 ? "#5a4220" : o < 0 ? "#f4d890" : "#c89a4a");
    }
  }
  return toTex(c);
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
export function buildArena(scene: THREE.Scene, o: { hex: number; cols: number; rows: number; half: number; benchN: number; pos: (x: number, y: number) => THREE.Vector3; benchPos: (i: number, enemy?: boolean) => THREE.Vector3; forest: any }): ArenaHandles {
  const flickers: THREE.Object3D[] = [], waves: THREE.Object3D[] = [];
  const glow = glowTex();
  scene.background = new THREE.Color("#9cc8ec");
  scene.fog = new THREE.Fog("#a8cce4", 40, 120);
  scene.add(new THREE.HemisphereLight("#e8f4ff", "#6a7a48", 1.2));
  const sun = new THREE.DirectionalLight("#fff1d8", 2.4);
  sun.position.set(-14, 26, 14); // trên-trái-trước, như hướng sáng chung của sprite
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -19; sc.right = 19; sc.top = 19; sc.bottom = -19; sc.near = 1; sc.far = 80;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  sun.userData.isSun = true;
  // nền cỏ rộng
  const R = 16; // bán kính bệ (đv): texture 1024 px phủ 32 đv = 32 px/đv
  const grassT = grassTex(); grassT.repeat.set(70, 70);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(70, 48), new THREE.MeshStandardMaterial({ map: grassT, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.62; ground.receiveShadow = true;
  scene.add(ground);
  // bệ bát giác: mặt sân đá + tường gạch
  const wallT = wallTex(); wallT.repeat.set(24, 1);
  const top = new THREE.MeshStandardMaterial({ map: courtyardTex(R * 2), roughness: 0.92 });
  const plat = new THREE.Mesh(new THREE.CylinderGeometry(R, R + 0.3, 0.6, 8, 1), [new THREE.MeshStandardMaterial({ map: wallT, roughness: 1 }), top, top]);
  plat.rotation.y = Math.PI / 8;
  plat.position.y = -0.3;
  plat.receiveShadow = true;
  // mặt sân xoay theo bệ: bù lại để hoa văn thẳng với sân
  top.map!.center.set(0.5, 0.5); top.map!.rotation = -Math.PI / 8;
  scene.add(plat);
  // gờ viền đá quanh mép bệ
  const fireMat = new THREE.SpriteMaterial({ map: glow, color: "#ffb860", blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8 });
  const rimM = new THREE.MeshStandardMaterial({ color: "#a89878", roughness: 1, flatShading: true });
  const rims: THREE.BufferGeometry[] = [];
  const lanterns = { light: [] as THREE.BufferGeometry[], dark: [] as THREE.BufferGeometry[], lit: [] as THREE.BufferGeometry[] };
  for (let i = 0; i < 8; i++) {
    const a0 = (i / 8) * Math.PI * 2 + Math.PI / 8, a1 = a0 + Math.PI / 4;
    const p0 = new THREE.Vector3(Math.cos(a0) * R, 0, Math.sin(a0) * R), p1 = new THREE.Vector3(Math.cos(a1) * R, 0, Math.sin(a1) * R);
    const len = p0.distanceTo(p1);
    const rim = new THREE.BoxGeometry(len, 0.18, 0.5);
    rim.rotateY(-Math.atan2(p1.z - p0.z, p1.x - p0.x));
    const mid = p0.clone().lerp(p1, 0.5);
    rim.translate(mid.x, 0.06, mid.z);
    rims.push(rim);
    // đèn lồng đá ở góc (trừ hai góc sát camera để không che)
    const corner = new THREE.Vector3(Math.cos(a0) * (R + 0.6), 0, Math.sin(a0) * (R + 0.6));
    if (corner.z < R * 0.6) {
      const at = corner.clone().setY(-0.05);
      const L = lanternGeos(at, 1.3);
      lanterns.light.push(...L.light); lanterns.dark.push(...L.dark); lanterns.lit.push(...L.lit);
      const fire = new THREE.Sprite(fireMat);
      fire.position.copy(at).setY(1.47 * 1.3); fire.scale.setScalar(2);
      scene.add(fire); flickers.push(fire);
    }
  }
  scene.add(merged(rims, rimM));
  scene.add(merged(lanterns.light, new THREE.MeshStandardMaterial({ color: "#b8b0a0", roughness: 0.95, flatShading: true })));
  scene.add(merged(lanterns.dark, new THREE.MeshStandardMaterial({ color: "#7a7468", roughness: 1, flatShading: true })));
  scene.add(merged(lanterns.lit, new THREE.MeshBasicMaterial({ color: "#ffd890", side: THREE.DoubleSide }), false));
  // bệ hàng chờ: đĩa đá khảm nhẹ
  const padM = new THREE.MeshStandardMaterial({ color: "#a89878", roughness: 0.95 });
  const padRim = new THREE.MeshStandardMaterial({ color: "#6a5a42", roughness: 1 });
  const pads: THREE.BufferGeometry[] = [], rings: THREE.BufferGeometry[] = [];
  for (const enemy of [false, true]) for (let i = 0; i < o.benchN; i++) {
    const p = o.benchPos(i, enemy);
    const pad = new THREE.CylinderGeometry(o.hex * 0.24, o.hex * 0.26, 0.04, 20); pad.translate(p.x, 0.005, p.z); pads.push(pad);
    const ring = new THREE.TorusGeometry(o.hex * 0.26, 0.03, 4, 24); ring.rotateX(-Math.PI / 2); ring.translate(p.x, 0.02, p.z); rings.push(ring);
  }
  scene.add(merged(pads, padM, false), merged(rings, padRim, false));
  // cờ hai bên phía sau
  const poleM = new THREE.MeshStandardMaterial({ color: "#5a4030", roughness: 1 });
  for (const [x, z, col] of [[-R * 0.78, -R * 0.62, "#b83a3a"], [R * 0.78, -R * 0.62, "#b83a3a"], [-R * 0.98, -R * 0.1, "#3a5ab8"], [R * 0.98, -R * 0.1, "#3a5ab8"]] as [number, number, string][]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 6, 6), poleM); pole.position.set(x, 3, z); pole.castShadow = true;
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.4, 4, 1), new THREE.MeshStandardMaterial({ color: col, side: THREE.DoubleSide, roughness: 1 }));
    flag.position.set(x + (x < 0 ? 0.75 : -0.75), 4.6, z); flag.castShadow = true;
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
  seed = 11;
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2 + rnd() * 0.12, r = R + 4 + rnd() * 9;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (z > R * 0.35 && Math.abs(x) < R * 1.25) continue;
    o.forest.add({ type: kinds[Math.floor(rnd() * kinds.length)], x, y: -0.62, z, seed: i * 31 + 7, scale: 1.4 + rnd() * 0.6 });
  }
  o.forest.build();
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
