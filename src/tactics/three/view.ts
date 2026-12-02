/**
 * Sân đấu 3D của Tactics Fantasy (three.js): đảo đá giữa hồ, bàn cờ lục giác 7×8, hàng chờ 9 ô,
 * nhân vật HD-2D (actor.ts), thanh máu / năng lượng / sao (lớp DOM phủ trên canvas), số sát thương,
 * đạn và hiệu ứng chiêu, Chợ Tướng xoay vòng.
 *
 * Toạ độ thế giới: x sang phải, z về phía người chơi (camera ở +z nhìn xuống), hàng 0 xa nhất.
 * View không giữ luật: màn hình (screen.ts) cho nó dữ liệu kế hoạch hoặc trận (ArenaBattle) để vẽ.
 */
import * as THREE from "three";
import { Actor } from "./actor";
import { arenaUnit } from "../engine/units";
import { COLS, ROWS, HALF } from "../engine/hex";
import { DT, MOVE_TIME, type ArenaBattle, type CombatEvent, type Fighter } from "../engine/combat";
import type { Element } from "../../combat/types";
import type { Star } from "../engine/types";
import { arenaItemURL } from "../itemIcons";

/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Khoảng cách tâm hai ô cạnh nhau. Tỉ lệ như TFT: tướng cao ~0,8–0,9 bề rộng ô, bàn cờ chiếm gần hết khung nhìn.
 */
export const HEX = 2.7;
/** Cảnh quanh sân dựng theo ô cũ 1,72 rồi phóng theo HEX. */
const K = HEX / 1.72;
const ROW_H = HEX * 0.866;
export const BENCH_N = 9;
const BENCH_Z = (ROWS - 1 - 3.5) * ROW_H + HEX * 1.38;
const INTRO = 1.0;

export const COST_COL = ["", "#9aa4b0", "#3fbf6a", "#4a9aff", "#c060ff", "#ffb020"];
export const STAR_COL = ["", "#c89a6a", "#d8e4f0", "#ffd84a", "#ff8af0"];
export const EL_COL: Record<string, string> = {
  fire: "#ff7a3d", ice: "#8fd8ff", water: "#4aa8ff", earth: "#d0a060", wind: "#9ae8c0", poison: "#9ad84a", lightning: "#ffe14a",
  light: "#fff3a0", dark: "#b070ff", arcane: "#d08aff", physical: "#ffd2a0",
};
const elc = (e: Element | string) => EL_COL[e] ?? "#ffffff";

export interface PlanUnit { uid: number; unitId: string; star: Star; items: string[]; x: number; y: number; bench: number }
interface Shown { actor: Actor; unitId: string; star: number; key: string; hud: HTMLElement; yaw: number; px: number; pz: number; moving: boolean; flashT?: number }

export function hexPos(x: number, y: number): THREE.Vector3 {
  return new THREE.Vector3((x + (y & 1 ? 0.5 : 0) - (COLS - 0.5) / 2) * HEX, 0, (y - (ROWS - 1) / 2) * ROW_H);
}
export function benchPos(i: number, enemy = false): THREE.Vector3 {
  return new THREE.Vector3((i - (BENCH_N - 1) / 2) * HEX * 0.98, 0, enemy ? -BENCH_Z : BENCH_Z);
}

// ------------------------------------------------------------ texture pixel vẽ tay (32 px / đv)
function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = 1): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d")!;
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  return t;
}
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
/** Mặt đá lát: từng phiến có 4 sắc độ + khe tối, ánh sáng trên-trái. */
function stoneTex(base: string[]): THREE.CanvasTexture {
  return canvasTex(64, 64, (g) => {
    g.fillStyle = base[2]; g.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 70; i++) { g.fillStyle = base[Math.floor(rnd() * 3) + 1]; g.fillRect(Math.floor(rnd() * 64), Math.floor(rnd() * 64), 1 + Math.floor(rnd() * 3), 1); }
    for (let i = 0; i < 26; i++) { g.fillStyle = base[0]; g.fillRect(Math.floor(rnd() * 64), Math.floor(rnd() * 64), 1, 1); }
  });
}
function grassTex(): THREE.CanvasTexture {
  const cols = ["#7cc05a", "#5ea446", "#4a8a3a", "#3a6e30", "#2a5426"];
  return canvasTex(64, 64, (g) => {
    g.fillStyle = cols[1]; g.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 260; i++) { const c = cols[Math.floor(rnd() * 4)]; g.fillStyle = c; const x = Math.floor(rnd() * 64), y = Math.floor(rnd() * 64); g.fillRect(x, y, 1, 2 + Math.floor(rnd() * 2)); }
    for (let i = 0; i < 14; i++) { g.fillStyle = ["#ffe7a0", "#ffffff", "#ffb0c8"][i % 3]; g.fillRect(Math.floor(rnd() * 64), Math.floor(rnd() * 64), 1, 1); }
  }, 18);
}
function glowTex(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.35, "rgba(255,255,255,.55)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ------------------------------------------------------------ hạt và hiệu ứng ngắn
interface Fx { obj: THREE.Object3D; t: number; max: number; tick: (k: number, dt: number) => void; done?: () => void }
interface Shot { mesh: THREE.Object3D; from: THREE.Vector3; to: () => THREE.Vector3; t: number; dur: number; arc: number; trailCol: string; onHit?: () => void }

export class TacticsView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(34, 1, 0.5, 200);
  readonly cv: HTMLCanvasElement;
  readonly hudLayer: HTMLElement;
  private props: any;
  private glow = glowTex();
  private tiles: THREE.Mesh[] = [];
  private benchTiles: THREE.Mesh[] = [];
  private hilite: THREE.Mesh;
  private shown = new Map<string, Shown>();
  private fxs: Fx[] = [];
  private shots: Shot[] = [];
  private evIndex = 0;
  private time = 0;
  private shake = 0;
  private camBase = new THREE.Vector3();
  private camLook = new THREE.Vector3(0, 0, 1.3);
  private w = 1; private h = 1;
  private hexPx = 0;

  /** Kế hoạch đang vẽ (ngoài trận). */
  plan: { mine: PlanUnit[]; enemy: PlanUnit[] } = { mine: [], enemy: [] };
  battle: ArenaBattle | null = null;
  /** Phần còn lại của một bước engine (để nội suy vị trí giữa hai bước). */
  alpha = 0;
  /** Giây còn lại của màn đối thủ nhảy xuống sân (trận chờ xong mới bắt đầu). */
  introT = 0;
  /** Tướng đang kéo: uid và vị trí con trỏ trên canvas. */
  drag: { uid: number; px: number; py: number } | null = null;
  dropHex: { x: number; y: number } | null = null;
  dropBench = -1;
  /** Đang kéo trang bị lên tướng nào (uid). */
  itemTarget = -1;
  /** Tướng đang chọn (viền sáng). */
  selected = -1;

  constructor(host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.cv = this.renderer.domElement;
    this.cv.className = "tf-canvas";
    this.hudLayer = document.createElement("div");
    this.hudLayer.className = "tf-hud3d";
    host.append(this.cv, this.hudLayer);
    this.props = window.HD2DRig.createProps(THREE, { PPU: 32 });
    this.buildWorld();
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(HEX * 0.5, HEX * 0.5, 0.06, 6), new THREE.MeshBasicMaterial({ color: "#fff2b0", transparent: true, opacity: 0.45, depthWrite: false }));
    hl.visible = false;
    this.hilite = hl;
    this.scene.add(hl);
  }

  // ------------------------------------------------------------ thế giới
  private buildWorld() {
    const root = this.scene;
    const s = new THREE.Group();
    s.scale.setScalar(K);
    root.add(s);
    root.background = this.skyTex();
    root.fog = new THREE.Fog("#a8c8e0", 34 * K, 80 * K);
    const hemi = new THREE.HemisphereLight("#dff0ff", "#5a6a40", 1.15);
    root.add(hemi);
    const sun = new THREE.DirectionalLight("#fff1d8", 2.3);
    sun.position.set(-9 * K, 16 * K, 9 * K); // trên-trái-trước, như hướng sáng chung của sprite
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -12 * K; sc.right = 12 * K; sc.top = 12 * K; sc.bottom = -12 * K; sc.near = 1; sc.far = 50 * K;
    sun.shadow.bias = -0.0008;
    root.add(sun, sun.target);
    // hồ nước
    const water = new THREE.Mesh(new THREE.CircleGeometry(90, 48), new THREE.MeshStandardMaterial({ color: "#3a8ab8", roughness: 0.25, metalness: 0.1 }));
    water.rotation.x = -Math.PI / 2; water.position.y = -1.6;
    s.add(water);
    // đảo cỏ + bệ đá
    const grass = new THREE.Mesh(new THREE.CylinderGeometry(15.5, 16.5, 1.8, 40), [new THREE.MeshStandardMaterial({ color: "#7a5a3a", roughness: 1 }), new THREE.MeshStandardMaterial({ map: grassTex(), roughness: 1 }), new THREE.MeshStandardMaterial({ color: "#5a4030" })]);
    grass.position.y = -0.95; grass.receiveShadow = true;
    s.add(grass);
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(9.2, 9.6, 0.5, 6), new THREE.MeshStandardMaterial({ map: stoneTex(["#d8d0c0", "#bab2a2", "#9c9484", "#74705e", "#4a4638"]), roughness: 0.95 }));
    (plat.material as THREE.MeshStandardMaterial).map!.repeat.set(5, 5);
    plat.rotation.y = Math.PI / 6;
    plat.position.y = -0.27; plat.receiveShadow = true; plat.castShadow = true;
    s.add(plat);
    // ô lục giác
    const topA = stoneTex(["#f2e6cc", "#dcccaa", "#c4b08a", "#957f60", "#5e4c38"]);
    const topB = stoneTex(["#dfe6f2", "#c2cce0", "#a2aec8", "#76809c", "#4a5068"]);
    const geo = new THREE.CylinderGeometry(HEX * 0.5 - 0.06, HEX * 0.5 + 0.02, 0.16, 6);
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const mine = y >= HALF;
      const m = new THREE.Mesh(geo, [new THREE.MeshStandardMaterial({ color: mine ? "#8a7458" : "#6a7488", roughness: 1 }), new THREE.MeshStandardMaterial({ map: mine ? topA : topB, roughness: 0.9 }), new THREE.MeshStandardMaterial({ color: "#3a3428" })]);
      m.position.copy(hexPos(x, y)); m.position.y = 0.02;
      m.receiveShadow = true;
      m.userData = { x, y };
      root.add(m);
      this.tiles.push(m);
    }
    // vạch chia hai nửa sân
    const mid = new THREE.Mesh(new THREE.BoxGeometry(COLS * HEX + 1, 0.02, 0.08), new THREE.MeshBasicMaterial({ color: "#fff6d0", transparent: true, opacity: 0.4 }));
    mid.position.set(0, 0.11, (HALF - 0.5 - (ROWS - 1) / 2) * ROW_H);
    root.add(mid);
    // hàng chờ: bệ gỗ
    const plank = canvasTex(32, 32, (g) => { g.fillStyle = "#a8774a"; g.fillRect(0, 0, 32, 32); g.fillStyle = "#8a5e36"; for (let i = 0; i < 32; i += 8) g.fillRect(0, i, 32, 1); g.fillStyle = "#c8956a"; for (let i = 0; i < 18; i++) g.fillRect(Math.floor(rnd() * 32), Math.floor(rnd() * 32), 3, 1); });
    for (let i = 0; i < BENCH_N; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(HEX * 0.86, 0.14, HEX * 0.86), [0, 1, 2, 3, 4, 5].map((k) => new THREE.MeshStandardMaterial(k === 2 ? { map: plank, roughness: 1 } : { color: "#6a4a2e", roughness: 1 })));
      m.position.copy(benchPos(i)); m.position.y = 0.04;
      m.receiveShadow = true;
      m.userData = { bench: i };
      root.add(m);
      this.benchTiles.push(m);
      const e = m.clone(); e.position.copy(benchPos(i, true)); e.position.y = 0.04; e.userData = {};
      root.add(e);
    }
    // cây, đá, cờ, đuốc quanh đảo
    seed = 11;
    const trunkM = new THREE.MeshStandardMaterial({ color: "#6a4a30", roughness: 1, flatShading: true });
    const leafMs = ["#4f9a46", "#3f8a3e", "#5aaa50", "#6ab04a"].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 1, flatShading: true }));
    const rockM = new THREE.MeshStandardMaterial({ color: "#8e8a80", roughness: 1, flatShading: true });
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2 + rnd() * 0.15, r = 11.2 + rnd() * 3.8;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (z > 5 && Math.abs(x) < 9) continue; // chừa tầm nhìn phía camera
      if (rnd() < 0.65) {
        const t = new THREE.Group();
        const h = 1.2 + rnd() * 1.4;
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, h, 6), trunkM); trunk.position.y = h / 2;
        t.add(trunk);
        for (let k = 0; k < 3; k++) { const c = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9 - k * 0.2 + rnd() * 0.3, 0), leafMs[Math.floor(rnd() * leafMs.length)]); c.position.set((rnd() - 0.5) * 0.5, h + k * 0.55, (rnd() - 0.5) * 0.5); c.castShadow = true; t.add(c); }
        trunk.castShadow = true;
        t.position.set(x, 0, z);
        s.add(t);
      } else {
        const rk = new THREE.Mesh(new THREE.DodecahedronGeometry(0.4 + rnd() * 0.7, 0), rockM);
        rk.position.set(x, 0.1, z); rk.rotation.set(rnd(), rnd(), rnd()); rk.castShadow = true; rk.receiveShadow = true;
        s.add(rk);
      }
    }
    // cột cờ + đuốc ở bốn góc bệ
    const poleM = new THREE.MeshStandardMaterial({ color: "#5a4030", roughness: 1 });
    const corners: [number, number, string][] = [[-8.6, -6.2, "#c83a3a"], [8.6, -6.2, "#c83a3a"], [-8.6, 6.2, "#3a6ac8"], [8.6, 6.2, "#3a6ac8"]];
    for (const [x, z, col] of corners) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 3.4, 6), poleM); pole.position.set(x, 1.7, z); pole.castShadow = true;
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.7), new THREE.MeshStandardMaterial({ color: col, side: THREE.DoubleSide, roughness: 1 }));
      flag.position.set(x + (x < 0 ? 0.6 : -0.6), 3, z); flag.castShadow = true;
      flag.userData.wave = true;
      const fire = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color: "#ffb050", blending: THREE.AdditiveBlending, depthWrite: false }));
      fire.position.set(x, 3.55, z); fire.scale.setScalar(0.9); fire.userData.flicker = true;
      s.add(pole, flag, fire);
    }
  }

  private skyTex(): THREE.Texture {
    const c = document.createElement("canvas");
    c.width = 4; c.height = 256;
    const g = c.getContext("2d")!;
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, "#4a7ec8"); gr.addColorStop(0.55, "#9cc8ec"); gr.addColorStop(1, "#e8f0e8");
    g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  // ------------------------------------------------------------ kích thước, camera
  /** Khoảng che bởi giao diện (px): camera đóng khung sân trong phần còn trống. */
  insets = { top: 0, bottom: 0 };
  resize(w: number, h: number) {
    this.w = Math.max(1, w); this.h = Math.max(1, h);
    this.renderer.setSize(this.w, this.h, false);
    this.cv.style.width = `${this.w}px`; this.cv.style.height = `${this.h}px`;
    const availH = Math.max(80, this.h - this.insets.top - this.insets.bottom);
    const aspect = this.w / availH;
    this.camera.aspect = this.w / this.h;
    // đủ chỗ cho bàn cờ + hai hàng chờ: chiều ngang ~14 đv, chiều dọc ~19 đv
    const vfov = (this.camera.fov * Math.PI) / 180;
    const k = availH / this.h; // phần chiều cao còn trống
    const needW = (COLS + 0.6) * HEX, needH = ROWS * ROW_H + HEX * 3.6;
    const dW = needW / 2 / (Math.tan(vfov / 2) * (this.w / this.h));
    const dH = needH / 2 / (Math.tan(vfov / 2) * k);
    const dist = Math.max(dW * 0.86, dH * 0.74) * (aspect < 1.2 ? 1.04 : 1);
    const pitch = 0.84; // ~48° nhìn xuống
    this.camLook.set(0, 0, HEX * 1.25);
    this.camBase.set(0, Math.sin(pitch) * dist, this.camLook.z + Math.cos(pitch) * dist);
    this.camera.position.copy(this.camBase);
    this.camera.lookAt(this.camLook);
    // dời tâm ảnh lên / xuống cho khớp phần trống giữa thanh trên và cửa hàng
    const d = (this.insets.bottom - this.insets.top) / 2;
    if (Math.abs(d) > 0.5) this.camera.setViewOffset(this.w, this.h + 2 * Math.abs(d), 0, d > 0 ? 2 * d : 0, this.w, this.h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }

  /** Điểm trên mặt sân (y = 0) dưới con trỏ. */
  ground(px: number, py: number): THREE.Vector3 | null {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((px / this.w) * 2 - 1, -(py / this.h) * 2 + 1), this.camera);
    const p = new THREE.Vector3();
    return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.1), p) ? p : null;
  }
  hexAt(px: number, py: number): { x: number; y: number } | null {
    const g = this.ground(px, py);
    if (!g) return null;
    let best: { x: number; y: number } | null = null, bd = HEX * 0.56;
    for (const t of this.tiles) { const d = Math.hypot(t.position.x - g.x, t.position.z - g.z); if (d < bd) { bd = d; best = { x: t.userData.x, y: t.userData.y }; } }
    return best;
  }
  benchAt(px: number, py: number): number {
    const g = this.ground(px, py);
    if (!g) return -1;
    for (let i = 0; i < BENCH_N; i++) { const b = benchPos(i); if (Math.abs(g.x - b.x) < HEX * 0.5 && Math.abs(g.z - b.z) < HEX * 0.62) return i; }
    return -1;
  }
  /** Toạ độ màn hình của một điểm thế giới. */
  project(v: THREE.Vector3): { x: number; y: number; vis: boolean } {
    const p = v.clone().project(this.camera);
    return { x: (p.x + 1) / 2 * this.w, y: (1 - p.y) / 2 * this.h, vis: p.z < 1 };
  }
  /** Tướng gần con trỏ nhất (theo hình chiếu thân người). */
  private pickShown(px: number, py: number, filter: (k: string) => boolean): Shown | null {
    let best: Shown | null = null, bd = 46;
    for (const [k, s] of this.shown) {
      if (!filter(k) || s.actor.isDead) continue;
      const c = this.project(new THREE.Vector3(s.px, s.actor.height * 0.5, s.pz));
      const d = Math.hypot(c.x - px, (c.y - py) * 0.8);
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }
  unitAt(px: number, py: number): PlanUnit | null {
    const s = this.pickShown(px, py, (k) => k.startsWith("p:"));
    return s ? this.plan.mine.find((u) => `p:${u.uid}` === s.key) ?? null : null;
  }
  enemyAt(px: number, py: number): PlanUnit | null {
    const s = this.pickShown(px, py, (k) => k.startsWith("e:"));
    return s ? this.plan.enemy.find((u) => `e:${u.uid}` === s.key) ?? null : null;
  }
  fighterAt(px: number, py: number): Fighter | null {
    if (!this.battle) return null;
    const s = this.pickShown(px, py, (k) => k.startsWith("f:"));
    return s ? this.battle.fighters.find((f) => `f:${f.uid}` === s.key) ?? null : null;
  }

  // ------------------------------------------------------------ nhân vật
  private ensure(key: string, unitId: string, star: number, enemy: boolean): Shown {
    let s = this.shown.get(key);
    if (s && s.unitId === unitId) { if (s.star !== star) { s.star = star; this.fillHud(s, enemy); } return s; }
    if (s) this.drop(key);
    const u = arenaUnit(unitId)!;
    const actor = new Actor(this.scene, this.camera, u.look, this.props);
    const hud = document.createElement("div");
    hud.className = `tf-uhud ${enemy ? "foe" : "ally"}`;
    this.hudLayer.append(hud);
    s = { actor, unitId, star, key, hud, yaw: enemy ? 0 : Math.PI, px: 0, pz: 0, moving: false };
    this.fillHud(s, enemy);
    this.shown.set(key, s);
    return s;
  }
  private fillHud(s: Shown, enemy: boolean) {
    const u = arenaUnit(s.unitId)!;
    s.hud.className = `tf-uhud ${enemy ? "foe" : "ally"} c${u.cost}`;
    s.hud.innerHTML = `<div class="st" style="color:${STAR_COL[s.star]}">${"★".repeat(s.star)}</div><div class="hp"><i class="sh"></i><i class="v"></i></div><div class="mp"><i></i></div><div class="its"></div>`;
  }
  private drop(key: string) {
    const s = this.shown.get(key);
    if (!s) return;
    s.actor.dispose();
    s.hud.remove();
    this.shown.delete(key);
  }
  /** Hiệu ứng lên sao (gọi khi ghép tướng). */
  starUp(uid: number, star: number) {
    const s = this.shown.get(`p:${uid}`);
    if (!s) return;
    this.burst(new THREE.Vector3(s.px, 0.4, s.pz), STAR_COL[star], 26, 2.2, 1.8);
    this.ring(new THREE.Vector3(s.px, 0.08, s.pz), STAR_COL[star], 1.4, 0.6);
    s.actor.cheer();
  }

  /** Dựng sẵn hình (atlas) của các tướng sắp dùng, mỗi khung một con, để lúc đánh không bị khựng. */
  private warmQueue: string[] = [];
  private warmed = new Set<string>();
  prewarm(ids: string[]) { for (const id of ids) if (!this.warmed.has(id) && !this.warmQueue.includes(id)) this.warmQueue.push(id); }
  private warmStep() {
    const id = this.warmQueue.shift();
    if (!id) return;
    this.warmed.add(id);
    const u = arenaUnit(id);
    if (!u) return;
    const tmp = new THREE.Scene();
    new Actor(tmp, this.camera, u.look, this.props).dispose();
  }

  // ------------------------------------------------------------ chân dung (thẻ cửa hàng, bảng tướng)
  private pScene: THREE.Scene | null = null;
  private pCam: THREE.OrthographicCamera | null = null;
  private pRT: THREE.WebGLRenderTarget | null = null;
  private portraits = new Map<string, string>();
  /** Ảnh chân dung (data URL) của tướng: chụp từ chính nhân vật 3D. */
  portrait(unitId: string, full = false): string {
    const key = `${unitId}:${full ? 1 : 0}`;
    const hit = this.portraits.get(key);
    if (hit) return hit;
    const u = arenaUnit(unitId);
    if (!u) return "";
    const W = full ? 120 : 96, H = full ? 150 : 96;
    if (!this.pScene) {
      this.pScene = new THREE.Scene();
      this.pScene.add(new THREE.HemisphereLight("#ffffff", "#a0a0a0", 3.2));
      const d = new THREE.DirectionalLight("#ffffff", 2.4); d.position.set(-2, 3, 4); this.pScene.add(d);
      this.pCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 50);
    }
    this.pRT?.dispose();
    this.pRT = new THREE.WebGLRenderTarget(W, H);
    const a = new Actor(this.pScene, this.pCam!, u.look, this.props);
    const ht = a.height;
    const cam = this.pCam!;
    const cy = full ? ht * 0.5 : ht * 0.74, hh = full ? ht * 0.6 : ht * 0.34;
    cam.left = -hh * (W / H); cam.right = hh * (W / H); cam.top = hh; cam.bottom = -hh;
    cam.position.set(0, cy, 10); cam.lookAt(0, cy, 0); cam.updateProjectionMatrix();
    for (let i = 0; i < 3; i++) a.update(1 / 60, { x: 0, y: 0, z: 0, yaw: 0.35, camYaw: 0, moving: false });
    const r = this.renderer;
    const prev = r.getRenderTarget();
    const pc = r.getClearColor(new THREE.Color()), pa = r.getClearAlpha();
    const tm = r.toneMapping;
    r.toneMapping = THREE.NoToneMapping;
    r.setRenderTarget(this.pRT); r.setClearColor(0x000000, 0); r.clear(); r.render(this.pScene, cam);
    const px = new Uint8Array(W * H * 4);
    r.readRenderTargetPixels(this.pRT, 0, 0, W, H, px);
    r.setRenderTarget(prev); r.setClearColor(pc, pa); r.toneMapping = tm;
    a.dispose();
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d")!, im = g.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = ((H - 1 - y) * W + x) * 4, d = (y * W + x) * 4; im.data[d] = px[s]; im.data[d + 1] = px[s + 1]; im.data[d + 2] = px[s + 2]; im.data[d + 3] = px[s + 3] > 8 ? 255 : 0; }
    g.putImageData(im, 0, 0);
    const url = c.toDataURL();
    this.portraits.set(key, url);
    return url;
  }

  // ------------------------------------------------------------ trận
  setBattle(b: ArenaBattle | null) {
    this.battle = b;
    this.evIndex = 0;
    for (const k of [...this.shown.keys()]) if (k.startsWith("f:") || k.startsWith("e:")) this.drop(k);
    for (const s of this.shown.values()) s.actor.setVisible(!b);
    for (const s of this.shown.values()) s.hud.style.display = b ? "none" : "";
    for (const f of this.fxs) this.scene.remove(f.obj);
    this.fxs = [];
    for (const s of this.shots) this.scene.remove(s.mesh);
    this.shots = [];
    this.introT = b ? INTRO : 0;
    if (b) {
      this.prewarm(b.fighters.map((f) => f.unit.id));
      while (this.warmQueue.length) this.warmStep();
    }
  }
  /** Biến các sự kiện mới của engine thành hiệu ứng (gọi sau mỗi lần bước trận). */
  takeEvents() {
    const b = this.battle;
    if (!b) return;
    const ev = b.events;
    for (; this.evIndex < ev.length; this.evIndex++) this.onEvent(ev[this.evIndex], b);
    if (this.evIndex > 4000) { ev.splice(0, this.evIndex); this.evIndex = 0; }
  }

  private fpos(f: Fighter): THREE.Vector3 {
    const to = hexPos(f.x, f.y);
    if (!f.moveFrom) return to;
    const from = hexPos(f.moveFrom.x, f.moveFrom.y);
    const t = Math.min(1, f.moveT + (this.battle && this.battle.winner === null && this.introT <= 0 ? this.alpha * (DT / MOVE_TIME) : 0));
    const p = from.lerp(to, t);
    if (f.leap) p.y = Math.sin(t * Math.PI) * HEX * 1.3;
    return p;
  }
  private shownOf(uid: number) { return this.shown.get(`f:${uid}`); }
  private bodyPt(uid: number, k = 0.55): THREE.Vector3 {
    const s = this.shownOf(uid);
    return s ? new THREE.Vector3(s.px, s.actor.height * k, s.pz) : new THREE.Vector3();
  }

  private onEvent(e: CombatEvent, b: ArenaBattle) {
    switch (e.t) {
      case "attack": {
        const a = this.shownOf(e.from), t = b.fighters.find((x) => x.uid === e.to);
        if (!a || !t) return;
        const hitIn = a.actor.attack(this.battle ? this.battle.attackSpeed(b.fighters.find((x) => x.uid === e.from)!) : 1);
        if (e.ranged) {
          const cls = a.actor.weaponClass;
          const kind = cls === "bow" ? "arrow" : cls === "wand" || cls === "staff" ? "orb" : "orb";
          setTimeout(() => this.shoot(a, e.to, kind, elc(e.el)), Math.max(0, hitIn * 600));
        } else {
          setTimeout(() => { const p = this.bodyPt(e.to); this.slash(p, elc(e.el), a.yaw); }, Math.max(0, hitIn * 900));
        }
        break;
      }
      case "hit": {
        const s = this.shownOf(e.uid);
        if (!s || e.amount <= 0) return;
        s.actor.hurt(e.crit || e.amount > 300);
        this.text(new THREE.Vector3(s.px, s.actor.height + 0.2, s.pz), e.crit ? `${e.amount}!` : String(e.amount), e.trueDmg ? "true" : e.magic ? "magic" : "phys", e.crit);
        this.burst(this.bodyPt(e.uid), e.magic ? "#9ad0ff" : "#ffd2a0", e.crit ? 8 : 3, 0.9, 0.6);
        if (e.crit) this.shake = Math.max(this.shake, 0.12);
        break;
      }
      case "miss": {
        const s = this.shownOf(e.uid);
        if (s) this.text(new THREE.Vector3(s.px, s.actor.height + 0.2, s.pz), "Né", "miss", false);
        break;
      }
      case "heal": {
        const s = this.shownOf(e.uid);
        if (!s || e.amount < 8) return;
        this.text(new THREE.Vector3(s.px, s.actor.height + 0.3, s.pz), `+${e.amount}`, "heal", false);
        this.rise(new THREE.Vector3(s.px, 0.2, s.pz), "#8affa0", 6);
        break;
      }
      case "shield": {
        const s = this.shownOf(e.uid);
        if (s) this.bubble(s, "#cfe8ff");
        break;
      }
      case "cast": {
        const s = this.shownOf(e.uid);
        if (!s) return;
        s.actor.cast();
        const col = elc(e.spell.el);
        this.ring(new THREE.Vector3(s.px, 0.08, s.pz), col, 1.2, 0.5);
        this.rise(new THREE.Vector3(s.px, 0.1, s.pz), col, 10);
        this.castLabel(s, `${e.spell.icon} ${e.spell.name}`, col);
        break;
      }
      case "vfx": this.vfx(e.kind, e.at, e.el, e.radius, e.from); break;
      case "death": {
        const s = this.shownOf(e.uid);
        if (!s) return;
        s.actor.die();
        this.burst(this.bodyPt(e.uid, 0.4), "#e8e0ff", 18, 2, 1.2);
        break;
      }
      case "revive": {
        const s = this.shownOf(e.uid);
        if (!s) return;
        s.actor.revive();
        this.rise(new THREE.Vector3(s.px, 0.1, s.pz), "#ffe89a", 18);
        this.text(new THREE.Vector3(s.px, s.actor.height + 0.4, s.pz), "Hồi sinh!", "heal", true);
        break;
      }
      case "spawn": {
        const f = b.fighters.find((x) => x.uid === e.uid);
        if (f) { const p = hexPos(f.x, f.y); this.burst(p.setY(0.3), "#d8d0e8", 14, 1.4, 0.9); }
        break;
      }
      case "loot": {
        const s = this.shownOf(e.uid);
        if (s) this.text(new THREE.Vector3(s.px, s.actor.height + 0.6, s.pz), e.kind === "gold" ? `+${e.n} vàng` : e.kind === "xp" ? `+${e.n} KN` : `+${e.n} lượt đổi`, "gold", true);
        break;
      }
      case "status": break;
      case "move": break;
    }
  }

  private vfx(kind: string, at: { x: number; y: number }, el: Element, radius: number, from?: { x: number; y: number }) {
    const col = elc(el);
    const p = hexPos(at.x, at.y);
    const r = Math.max(1, radius) * HEX * 0.9;
    switch (kind) {
      case "ring": this.ring(p.clone().setY(0.1), col, r, 0.55); this.burst(p.clone().setY(0.5), col, 16, r * 1.2, 1); break;
      case "meteor": this.meteor(p, col, r); break;
      case "bolt": if (from) this.fly(hexPos(from.x, from.y).setY(1), p.clone().setY(0.9), col, "orb", 0.22); break;
      case "chain": if (from) this.zap(hexPos(from.x, from.y).setY(0.9), p.clone().setY(0.9), col); break;
      case "beam": if (from) this.beam(hexPos(from.x, from.y).setY(0.9), p.clone().setY(0.9), col); break;
      case "slash": this.slash(p.clone().setY(0.9), col, from ? Math.atan2(p.x - hexPos(from.x, from.y).x, p.z - hexPos(from.x, from.y).z) : 0, 1.5); break;
      case "volley": for (let i = 0; i < 10; i++) { const a = rnd() * Math.PI * 2, rr = rnd() * r; const to = p.clone().add(new THREE.Vector3(Math.cos(a) * rr, 0.1, Math.sin(a) * rr)); setTimeout(() => this.fly(to.clone().add(new THREE.Vector3(-1.5, 7, 2)), to, col, "arrow", 0.32), i * 35); } break;
      case "pillar": this.rise(p.clone().setY(0.1), col, 14); this.column(p, col); break;
      case "zone": this.zone(p, col, r); break;
      case "swap": if (from) { this.burst(hexPos(from.x, from.y).setY(0.7), col, 12, 1.2, 0.8); this.burst(p.clone().setY(0.7), col, 12, 1.2, 0.8); } break;
      case "leap": if (from) this.burst(hexPos(from.x, from.y).setY(0.2), "#e8e0d0", 10, 1, 0.6); break;
      default: this.burst(p.clone().setY(0.6), col, 10, 1.2, 0.8);
    }
  }

  // ------------------------------------------------------------ hiệu ứng
  private spriteM(col: string, op = 1) { return new THREE.SpriteMaterial({ map: this.glow, color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false }); }
  private add(obj: THREE.Object3D, max: number, tick: Fx["tick"], done?: () => void) { this.scene.add(obj); this.fxs.push({ obj, t: 0, max, tick, done }); }
  burst(at: THREE.Vector3, col: string, n: number, spread: number, life: number) {
    for (let i = 0; i < n; i++) {
      const sp = new THREE.Sprite(this.spriteM(col));
      const v = new THREE.Vector3((rnd() - 0.5) * spread * 2, rnd() * spread * 1.6 + 0.3, (rnd() - 0.5) * spread * 2);
      const sz = 0.12 + rnd() * 0.16;
      sp.position.copy(at); sp.scale.setScalar(sz);
      this.add(sp, life * (0.6 + rnd() * 0.5), (k, dt) => { sp.position.addScaledVector(v, dt); v.y -= 4 * dt; v.multiplyScalar(1 - dt * 2); (sp.material as THREE.SpriteMaterial).opacity = 1 - k; sp.scale.setScalar(sz * (1 - k * 0.5)); });
    }
  }
  rise(at: THREE.Vector3, col: string, n: number) {
    for (let i = 0; i < n; i++) {
      const sp = new THREE.Sprite(this.spriteM(col));
      const o = new THREE.Vector3((rnd() - 0.5) * 1, 0, (rnd() - 0.5) * 1);
      const sz = 0.12 + rnd() * 0.14, vy = 1.2 + rnd() * 1.6;
      sp.position.copy(at).add(o); sp.scale.setScalar(sz);
      this.add(sp, 0.7 + rnd() * 0.5, (k, dt) => { sp.position.y += vy * dt; (sp.material as THREE.SpriteMaterial).opacity = Math.sin(k * Math.PI); });
    }
  }
  ring(at: THREE.Vector3, col: string, r: number, life: number) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 48), new THREE.MeshBasicMaterial({ color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2; m.position.copy(at);
    this.add(m, life, (k) => { m.scale.setScalar(0.2 + r * (1 - (1 - k) ** 3)); (m.material as THREE.MeshBasicMaterial).opacity = 1 - k; }, () => { m.geometry.dispose(); });
  }
  private zone(at: THREE.Vector3, col: string, r: number) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.copy(at).setY(0.13);
    this.add(m, 1.6, (k) => { (m.material as THREE.MeshBasicMaterial).opacity = 0.32 * Math.sin(k * Math.PI) * (0.75 + 0.25 * Math.sin(k * 30)); }, () => m.geometry.dispose());
    this.rise(at.clone().setY(0.1), col, 8);
  }
  private column(at: THREE.Vector3, col: string) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 5, 16, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.position.copy(at).setY(2.5);
    this.add(m, 0.6, (k) => { (m.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - k); m.scale.set(1 - k * 0.6, 1, 1 - k * 0.6); }, () => m.geometry.dispose());
  }
  private bubble(s: Shown, col: string) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(s.actor.height * 0.55, 20, 14), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.add(m, 0.6, (k) => { m.position.set(s.px, s.actor.height * 0.5, s.pz); m.scale.setScalar(0.7 + k * 0.4); (m.material as THREE.MeshBasicMaterial).opacity = 0.3 * (1 - k); }, () => m.geometry.dispose());
  }
  slash(at: THREE.Vector3, col: string, yaw: number, size = 1) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.55 * size, 0.75 * size, 24, 1, 0, Math.PI * 0.9), new THREE.MeshBasicMaterial({ color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.position.copy(at);
    m.rotation.set(0, yaw, rnd() * Math.PI);
    const w = new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    w.scale.setScalar(0.85);
    m.add(w);
    this.add(m, 0.22, (k) => { m.rotation.z += 0.25; (m.material as THREE.MeshBasicMaterial).opacity = 1 - k; (w.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.8; m.scale.setScalar(1 + k * 0.3); }, () => m.geometry.dispose());
  }
  private meteor(at: THREE.Vector3, col: string, r: number) {
    const ball = new THREE.Sprite(this.spriteM(col));
    ball.scale.setScalar(1.3);
    const from = at.clone().add(new THREE.Vector3(-2.5, 9, 1.5));
    this.add(ball, 0.38, (k) => { ball.position.lerpVectors(from, at, k * k); if (Math.random() < 0.7) this.burst(ball.position, col, 1, 0.2, 0.3); }, () => {
      this.ring(at.clone().setY(0.1), col, r, 0.55);
      this.ring(at.clone().setY(0.12), "#ffffff", r * 0.6, 0.35);
      this.burst(at.clone().setY(0.4), col, 24, r, 1);
      this.shake = Math.max(this.shake, 0.25);
    });
  }
  private beam(a: THREE.Vector3, b: THREE.Vector3, col: string) {
    const dir = b.clone().sub(a), len = Math.max(HEX * 6, dir.length());
    dir.normalize();
    const end = a.clone().addScaledVector(dir, len);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, len, 12, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.copy(a).lerp(end, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, len, 8, 1, true), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.add(core);
    this.add(m, 0.4, (k) => { (m.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - k); (core.material as THREE.MeshBasicMaterial).opacity = 1 - k; m.scale.set(1 - k * 0.7, 1, 1 - k * 0.7); }, () => m.geometry.dispose());
  }
  private zap(a: THREE.Vector3, b: THREE.Vector3, col: string) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 8; i++) { const p = a.clone().lerp(b, i / 8); if (i && i < 8) p.add(new THREE.Vector3((rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.5)); pts.push(p); }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: col, transparent: true, blending: THREE.AdditiveBlending }));
    this.add(line, 0.25, (k) => { (line.material as THREE.LineBasicMaterial).opacity = 1 - k; }, () => geo.dispose());
    this.burst(b, col, 5, 0.6, 0.4);
  }
  private shoot(a: Shown, toUid: number, kind: "arrow" | "orb", col: string) {
    const from = new THREE.Vector3(a.px, a.actor.height * 0.6, a.pz);
    const target = () => this.bodyPt(toUid);
    this.fly(from, target, col, kind, Math.max(0.12, from.distanceTo(target()) * 0.045));
  }
  private fly(from: THREE.Vector3, to: THREE.Vector3 | (() => THREE.Vector3), col: string, kind: "arrow" | "orb", dur: number) {
    let mesh: THREE.Object3D;
    if (kind === "arrow") {
      const g = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.7), new THREE.MeshBasicMaterial({ color: "#f4e8d0" }));
      const tip = new THREE.Sprite(this.spriteM(col)); tip.scale.setScalar(0.35); tip.position.z = 0.35;
      g.add(shaft, tip);
      mesh = g;
    } else {
      const s = new THREE.Sprite(this.spriteM(col)); s.scale.setScalar(0.55);
      const c = new THREE.Sprite(this.spriteM("#ffffff")); c.scale.setScalar(0.5);
      s.add(c);
      mesh = s;
    }
    mesh.position.copy(from);
    this.scene.add(mesh);
    this.shots.push({ mesh, from: from.clone(), to: typeof to === "function" ? to : () => to, t: 0, dur, arc: kind === "arrow" ? 0.6 : 0.2, trailCol: col });
  }
  private castLabel(s: Shown, text: string, col: string) {
    const el = document.createElement("div");
    el.className = "tf-cast";
    el.style.setProperty("--c", col);
    el.textContent = text;
    this.hudLayer.append(el);
    const p = new THREE.Vector3(s.px, s.actor.height + 0.65, s.pz);
    const place = () => { const c = this.project(p); el.style.transform = `translate(${c.x}px, ${c.y}px)`; };
    place();
    setTimeout(() => el.remove(), 1100);
  }
  /** Số bay lên (sát thương, hồi máu…). */
  private text(at: THREE.Vector3, t: string, kind: string, big: boolean) {
    const el = document.createElement("div");
    el.className = `tf-num ${kind} ${big ? "big" : ""}`;
    el.textContent = t;
    const c = this.project(at);
    el.style.left = `${c.x + (rnd() - 0.5) * 26}px`;
    el.style.top = `${c.y}px`;
    this.hudLayer.append(el);
    setTimeout(() => el.remove(), big ? 900 : 700);
  }

  // ------------------------------------------------------------ mỗi khung
  frame(dt: number) {
    this.time += dt;
    if (this.introT > 0) this.introT = Math.max(0, this.introT - dt);
    this.warmStep();
    const seen = new Set<string>();
    if (this.battle) this.syncBattle(dt, seen);
    else this.syncPlan(dt, seen);
    for (const k of [...this.shown.keys()]) if (!seen.has(k) && !(this.battle && k.startsWith("p:"))) this.drop(k);
    // hiệu ứng
    for (let i = this.fxs.length - 1; i >= 0; i--) {
      const f = this.fxs[i];
      f.t += dt;
      const k = Math.min(1, f.t / f.max);
      f.tick(k, dt);
      if (k >= 1) { this.scene.remove(f.obj); f.done?.(); this.fxs.splice(i, 1); }
    }
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      s.t += dt;
      const k = Math.min(1, s.t / s.dur);
      const to = s.to();
      const p = s.from.clone().lerp(to, k);
      p.y += Math.sin(k * Math.PI) * s.arc;
      const prev = s.mesh.position.clone();
      s.mesh.position.copy(p);
      if (p.distanceToSquared(prev) > 1e-6) s.mesh.lookAt(p.clone().add(p.clone().sub(prev)));
      if (Math.random() < 0.6) this.burst(p, s.trailCol, 1, 0.1, 0.25);
      if (k >= 1) { this.scene.remove(s.mesh); this.burst(to, s.trailCol, 6, 0.8, 0.5); this.shots.splice(i, 1); }
    }
    // gió phất cờ, đuốc lập loè
    this.scene.traverse((o) => {
      if (o.userData.flicker) o.scale.setScalar(0.85 + Math.sin(this.time * 13 + o.position.x) * 0.08 + Math.random() * 0.06);
      else if (o.userData.wave) o.rotation.y = Math.sin(this.time * 2.4 + o.position.x) * 0.25;
    });
    // rung màn hình
    this.shake = Math.max(0, this.shake - dt);
    const sh = this.shake * 0.35;
    this.camera.position.set(this.camBase.x + (Math.random() - 0.5) * sh, this.camBase.y + (Math.random() - 0.5) * sh, this.camBase.z);
    this.camera.lookAt(this.camLook);
    this.hilight();
    this.renderer.render(this.scene, this.camera);
    this.placeHud();
  }

  private syncPlan(dt: number, seen: Set<string>) {
    const put = (u: PlanUnit, key: string, enemy: boolean) => {
      const s = this.ensure(key, u.unitId, u.star, enemy);
      seen.add(key);
      let p: THREE.Vector3;
      if (this.drag && key === `p:${this.drag.uid}`) {
        const g = this.ground(this.drag.px, this.drag.py) ?? new THREE.Vector3();
        p = g.setY(0.9);
      } else p = u.bench >= 0 ? benchPos(u.bench, enemy) : enemy ? hexPos(COLS - 1 - u.x, ROWS - 1 - u.y) : hexPos(u.x, u.y);
      const k = Math.min(1, dt * 14);
      const moving = Math.hypot(p.x - s.px, p.z - s.pz) > 0.05;
      s.px += (p.x - s.px) * k; s.pz += (p.z - s.pz) * k;
      const lifted = this.drag && key === `p:${this.drag.uid}` ? 0.9 : 0;
      s.actor.update(dt, { x: s.px, y: lifted, z: s.pz, yaw: enemy ? 0 : Math.PI, camYaw: 0, moving: moving && !lifted });
      s.hud.classList.toggle("sel", this.selected === u.uid && !enemy);
      s.hud.classList.toggle("tgt", this.itemTarget === u.uid && !enemy);
      const its = s.hud.querySelector(".its")!;
      const sig = u.items.join(",");
      if (its.getAttribute("data-s") !== sig) { its.setAttribute("data-s", sig); its.innerHTML = u.items.map((i) => `<img src="${arenaItemURL(i, 2)}" alt="">`).join(""); }
      const v = s.hud.querySelector(".hp .v") as HTMLElement;
      v.style.width = "100%";
    };
    for (const u of this.plan.mine) put(u, `p:${u.uid}`, false);
    for (const u of this.plan.enemy) put(u, `e:${u.uid}`, true);
  }

  private syncBattle(dt: number, seen: Set<string>) {
    const b = this.battle!;
    // thứ tự đối thủ nhảy xuống
    const foes = b.fighters.filter((f) => f.side === 1);
    for (const f of b.fighters) {
      const key = `f:${f.uid}`;
      if (!f.alive && !this.shown.has(key)) continue;
      const s = this.ensure(key, f.unit.id, f.star, f.side === 1);
      seen.add(key);
      const p = this.fpos(f);
      const moving = Math.hypot(p.x - s.px, p.z - s.pz) > 0.004;
      // hướng nhìn: về phía mục tiêu, hoặc hướng đang đi
      const tg = f.target !== null ? b.fighters.find((x) => x.uid === f.target) : null;
      if (moving) s.yaw = Math.atan2(p.x - s.px, p.z - s.pz);
      else if (tg) { const tp = this.fpos(tg); s.yaw = Math.atan2(tp.x - p.x, tp.z - p.z); }
      s.px = p.x; s.pz = p.z;
      let y = p.y;
      if (f.side === 1 && this.introT > 0) {
        const i = foes.indexOf(f);
        const k = Math.max(0, Math.min(1, (INTRO - this.introT) / 0.5 - i * 0.08));
        y += (1 - k * k) * 9;
        if (k > 0.97 && !s.actor.isDead && !(s as any).landed) { (s as any).landed = true; this.burst(p.clone().setY(0.1), "#e8e0d0", 8, 0.8, 0.5); }
      }
      s.actor.setStun(f.alive && f.stun > b.time);
      s.actor.update(dt, { x: p.x, y, z: p.z, yaw: s.yaw, camYaw: 0, moving: moving && f.alive });
      // thanh máu, khiên, năng lượng
      const sh = f.shields.reduce((a, x) => a + (x.until > b.time ? x.amt : 0), 0);
      const tot = Math.max(f.maxHp, f.hp + sh);
      (s.hud.querySelector(".hp .v") as HTMLElement).style.width = `${(Math.max(0, f.hp) / tot) * 100}%`;
      const shEl = s.hud.querySelector(".hp .sh") as HTMLElement;
      shEl.style.left = `${(Math.max(0, f.hp) / tot) * 100}%`; shEl.style.width = `${(sh / tot) * 100}%`;
      (s.hud.querySelector(".mp i") as HTMLElement).style.width = f.unit.spell.passive ? "100%" : `${(f.mana / Math.max(1, f.maxMana)) * 100}%`;
      s.hud.style.display = f.alive ? "" : "none";
      s.hud.classList.toggle("stun", f.alive && f.stun > b.time);
      const its = s.hud.querySelector(".its")!;
      const sig = f.items.join(",");
      if (its.getAttribute("data-s") !== sig) { its.setAttribute("data-s", sig); its.innerHTML = f.items.map((i) => `<img src="${arenaItemURL(i, 2)}" alt="">`).join(""); }
      if (f.alive && f.stun > b.time && Math.random() < dt * 6) this.burst(new THREE.Vector3(p.x, s.actor.height + 0.15, p.z), "#ffe14a", 1, 0.3, 0.4);
    }
  }

  private placeHud() {
    // cỡ một ô trên màn hình: thanh máu, chữ co giãn theo (như TFT)
    const a = this.project(new THREE.Vector3(-HEX / 2, 0, HEX)), b = this.project(new THREE.Vector3(HEX / 2, 0, HEX));
    const u = Math.max(24, Math.round(b.x - a.x));
    if (u !== this.hexPx) { this.hexPx = u; this.hudLayer.style.setProperty("--u", `${u}px`); }
    for (const s of this.shown.values()) {
      if (s.hud.style.display === "none") continue;
      const c = this.project(new THREE.Vector3(s.px, s.actor.height + 0.28 + (this.drag && s.key === `p:${this.drag.uid}` ? 0.9 : 0), s.pz));
      s.hud.style.transform = `translate(${Math.round(c.x)}px, ${Math.round(c.y)}px)`;
    }
  }

  private hilight() {
    const h = this.hilite;
    if (this.drag && this.dropHex) { h.visible = true; h.position.copy(hexPos(this.dropHex.x, this.dropHex.y)).setY(0.13); h.scale.set(1, 1, 1); }
    else if (this.drag && this.dropBench >= 0) { h.visible = true; h.position.copy(benchPos(this.dropBench)).setY(0.14); }
    else h.visible = false;
    for (const t of this.tiles) {
      const m = (t.material as THREE.MeshStandardMaterial[])[1];
      const mine = t.userData.y >= HALF;
      m.emissive.set(this.drag && mine && !this.battle ? "#3a2a10" : "#000000");
    }
  }

  // ------------------------------------------------------------ Chợ Tướng (xoay vòng)
  private carousel: { root: THREE.Group; slots: { s: Shown; idx: number; taken: boolean }[] } | null = null;
  showCarousel(slots: { unitId: string; item: string; takenBy: number | null }[]) {
    this.hideCarousel();
    const root = new THREE.Group();
    this.scene.add(root);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(HEX * 3.1, HEX * 3.2, 0.3, 40), new THREE.MeshStandardMaterial({ color: "#d8c8a0", roughness: 0.8 }));
    disc.position.y = 0.15; disc.receiveShadow = true;
    root.add(disc);
    const list = slots.map((sl, idx) => {
      const s = this.ensure(`c:${idx}`, sl.unitId, 1, false);
      s.hud.classList.add("car");
      const img = document.createElement("img");
      img.src = arenaItemURL(sl.item, 2);
      s.hud.querySelector(".its")!.replaceChildren(img);
      return { s, idx, taken: sl.takenBy !== null };
    });
    this.carousel = { root, slots: list };
  }
  updateCarousel(taken: (number | null)[]) {
    if (!this.carousel) return;
    for (const sl of this.carousel.slots) if (taken[sl.idx] !== null && !sl.taken) { sl.taken = true; this.burst(new THREE.Vector3(sl.s.px, 0.6, sl.s.pz), "#ffe89a", 12, 1, 0.7); }
  }
  carouselAt(px: number, py: number): number {
    const s = this.pickShown(px, py, (k) => k.startsWith("c:"));
    if (!s) return -1;
    const sl = this.carousel?.slots.find((x) => x.s === s);
    return sl && !sl.taken ? sl.idx : -1;
  }
  hideCarousel() {
    if (!this.carousel) return;
    this.scene.remove(this.carousel.root);
    for (const sl of this.carousel.slots) this.drop(sl.s.key);
    this.carousel = null;
  }
  /** Gọi mỗi khung khi đang ở Chợ Tướng (thay cho syncPlan). */
  carouselFrame(dt: number) {
    const c = this.carousel;
    if (!c) return;
    const n = c.slots.length;
    c.slots.forEach((sl, i) => {
      const a = this.time * 0.25 + (i / n) * Math.PI * 2;
      sl.s.px = Math.cos(a) * HEX * 2.4; sl.s.pz = Math.sin(a) * HEX * 2.4 + HEX * 0.3;
      sl.s.actor.setVisible(!sl.taken);
      sl.s.hud.style.display = sl.taken ? "none" : "";
      sl.s.actor.update(dt, { x: sl.s.px, y: 0.3, z: sl.s.pz, yaw: a + Math.PI / 2, camYaw: 0, moving: true });
    });
  }
  get inCarousel() { return !!this.carousel; }
  /** Khung hình riêng cho Chợ Tướng: không đụng tới kế hoạch. */
  frameCarousel(dt: number) {
    this.time += dt;
    this.carouselFrame(dt);
    for (let i = this.fxs.length - 1; i >= 0; i--) { const f = this.fxs[i]; f.t += dt; const k = Math.min(1, f.t / f.max); f.tick(k, dt); if (k >= 1) { this.scene.remove(f.obj); f.done?.(); this.fxs.splice(i, 1); } }
    for (const s of this.shown.values()) if (!s.key.startsWith("c:")) { s.actor.setVisible(false); s.hud.style.display = "none"; }
    this.camera.position.copy(this.camBase); this.camera.lookAt(this.camLook);
    this.renderer.render(this.scene, this.camera);
    this.placeHud();
  }

  /** Ăn mừng khi thắng. */
  celebrate(side: 0 | 1) {
    if (!this.battle) return;
    for (const f of this.battle.fighters) if (f.side === side && f.alive) this.shownOf(f.uid)?.actor.cheer();
  }

  dispose() {
    for (const k of [...this.shown.keys()]) this.drop(k);
    this.renderer.dispose();
    this.cv.remove();
    this.hudLayer.remove();
  }
}
