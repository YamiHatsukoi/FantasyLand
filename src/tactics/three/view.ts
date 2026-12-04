/**
 * Sân đấu 3D của Tactics Fantasy (three.js): đảo đá giữa hồ, bàn cờ lục giác 7×8, hàng chờ 9 ô,
 * nhân vật HD-2D (actor.ts), thanh máu / năng lượng / sao (lớp DOM phủ trên canvas), số sát thương,
 * đạn và hiệu ứng chiêu, Chợ Tướng xoay vòng.
 *
 * Toạ độ thế giới: x sang phải, z về phía người chơi (camera ở +z nhìn xuống), hàng 0 xa nhất.
 * View không giữ luật: màn hình (screen.ts) cho nó dữ liệu kế hoạch hoặc trận (ArenaBattle) để vẽ.
 */
import * as THREE from "three";
import { Actor, LEAN, lean } from "./actor";
import { FxSystem } from "./fx";
import { buildArena, type ArenaHandles } from "./arena";
import { arenaOf, type ArenaTheme } from "../engine/arenas";
import "../hd2d/trees.js";
import { arenaUnit } from "../engine/units";
import { COLS, ROWS, HALF } from "../engine/hex";
import { ArenaBattle, DT, MOVE_TIME, type CombatEvent, type Fighter } from "../engine/combat";
import type { Element } from "../../combat/types";
import type { Star } from "../engine/types";
import { arenaItemURL } from "../itemIcons";
import { sfx } from "../../audio/sfx";

/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Khoảng cách tâm hai ô cạnh nhau. Tỉ lệ như TFT: tướng cao ~0,8–0,9 bề rộng ô, bàn cờ chiếm gần hết khung nhìn.
 */
export const HEX = 2.7;
const ROW_H = HEX * 0.866;
export const BENCH_N = 9;
/** Bàn cờ rộng 7,5 ô; hàng chờ chia đều 9 ô trên đúng bề ngang đó, nằm sát mép dưới bàn cờ (như TFT). */
export const BOARD_W = (COLS + 0.5) * HEX;
export const BOARD_HALF_D = ((ROWS - 1) / 2) * ROW_H + HEX / Math.sqrt(3);
export const BENCH_SP = BOARD_W / BENCH_N;
const BENCH_Z = BOARD_HALF_D + 0.45 + BENCH_SP * 0.5;
const INTRO = 1.0;

export const COST_COL = ["", "#9aa4b0", "#3fbf6a", "#4a9aff", "#c060ff", "#ffb020"];
export const STAR_COL = ["", "#c89a6a", "#d8e4f0", "#ffd84a", "#ff8af0"];
export const EL_COL: Record<string, string> = {
  fire: "#ff7a3d", ice: "#8fd8ff", water: "#4aa8ff", earth: "#d0a060", wind: "#9ae8c0", poison: "#9ad84a", lightning: "#ffe14a",
  light: "#fff3a0", dark: "#b070ff", arcane: "#d08aff", physical: "#ffd2a0",
};

export interface PlanUnit { uid: number; unitId: string; star: Star; items: string[]; x: number; y: number; bench: number }
interface Shown {
  /** Hình trạng thái gắn theo tướng (khiên một hướng, dây gánh đòn, vũ khí cường hoá, miễn khống chế). */
  st?: { front?: THREE.Mesh; tether?: THREE.Mesh; emp?: THREE.Sprite; unstop?: THREE.Mesh };
  actor: Actor; unitId: string; star: number; key: string; hud: HTMLElement; yaw: number; px: number; pz: number; moving: boolean;
  /** Phần tử thanh máu / khiên / năng lượng / trang bị (lưu sẵn, không querySelector mỗi khung) và giá trị đang hiện. */
  els?: { hp: HTMLElement; gh: HTMLElement; sh: HTMLElement; mp: HTMLElement; its: HTMLElement };
  /** Vòng sáng dưới chân tướng ★3+. */
  aura?: THREE.Mesh; /** đòn đã tính xong nhưng chưa chạm tới (chưa trừ trên thanh máu) */ pend?: { amt: number; abs: number }; /** thời điểm (giờ view) đòn cuối chạm */ landT?: number; placed?: boolean; benchShown?: boolean; barKey?: string; hpW?: number; tkW?: number; shW?: number; mpW?: number; itemSig?: string; stunned?: boolean; lastX?: number; lastY?: number;
}

export function hexPos(x: number, y: number): THREE.Vector3 {
  return new THREE.Vector3((x + (y & 1 ? 0.5 : 0) - (COLS - 0.5) / 2) * HEX, 0, (y - (ROWS - 1) / 2) * ROW_H);
}
export function benchPos(i: number, enemy = false): THREE.Vector3 {
  return new THREE.Vector3((i - (BENCH_N - 1) / 2) * BENCH_SP, 0, enemy ? -BENCH_Z : BENCH_Z);
}

const rnd = Math.random;
/** Tốc độ bay (đv / giây) theo loại đạn. */
const MISSILE_SPEED = { arrow: 24, bolt: 34, orb: 15, fire: 13 } as const;
/** Chữ hiện trên đầu khi dính trạng thái: [chữ, màu]. */
const STATUS_LABEL: Record<string, [string, string]> = {
  stun: ["Choáng!", "#ffe14a"], burn: ["Thiêu đốt", "#ff8a3d"], poison: ["Trúng độc", "#9ad84a"], bleed: ["Chảy máu", "#ff5a4a"],
  chill: ["Làm chậm", "#8fd8ff"], shred: ["Phá giáp", "#d0a060"], weaken: ["Suy yếu", "#c0a0ff"], blind: ["Mù", "#b0b0c0"],
  silence: ["Câm lặng", "#c08aff"], mark: ["Đánh dấu", "#ffb0b0"], taunt: ["Khiêu khích!", "#ff7a5a"], stealth: ["Tàng hình", "#c8c8d8"],
  frenzy: ["Cuồng nộ!", "#ff6a3a"], mirror: ["Phản đòn", "#d08aff"],
};

export class TacticsView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(34, 1, 0.5, 200);
  readonly cv: HTMLCanvasElement;
  readonly hudLayer: HTMLElement;
  private props: any;
  private forest: any = null;
  private uTime = { value: 0 };
  private arena!: ArenaHandles;
  private tiles: { x: number; y: number; p: THREE.Vector3 }[] = [];
  /** Ô sáng màu theo giá dưới chân tướng của mình lúc xếp đội (khoá theo key tướng). */
  private costTiles = new Map<string, THREE.Group>();
  private costTile(key: string, cost: number): THREE.Group {
    let g = this.costTiles.get(key);
    if (g && g.userData.cost === cost) return g;
    if (g) { this.scene.remove(g); g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { (o as THREE.Mesh).geometry.dispose(); ((o as THREE.Mesh).material as THREE.Material).dispose(); } }); }
    g = new THREE.Group();
    g.userData.cost = cost;
    const col = new THREE.Color(COST_COL[cost] ?? "#ffffff");
    const fill = new THREE.Mesh(new THREE.CircleGeometry(HEX * 0.5 - 0.1, 6, Math.PI / 6), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.32, depthWrite: false }));
    const ring = new THREE.Mesh(new THREE.RingGeometry(HEX * 0.5 - 0.26, HEX * 0.5 - 0.08, 6, 1, Math.PI / 6), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, depthWrite: false }));
    for (const m of [fill, ring]) { m.rotation.x = -Math.PI / 2; m.renderOrder = 2; g.add(m); }
    this.scene.add(g);
    this.costTiles.set(key, g);
    return g;
  }
  private shown = new Map<string, Shown>();
  readonly fx: FxSystem;
  private timers: { at: number; fn: () => void }[] = [];
  private flickers: THREE.Object3D[] = [];
  private waves: THREE.Object3D[] = [];
  private gridK = 0;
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
  /** Quả cầu chiến lợi phẩm đang nằm trên sân (id, bậc màu, ô). */
  orbs: { id: number; tier: number; x: number; y: number }[] = [];
  private orbMesh = new Map<number, { g: THREE.Group; born: number; core: THREE.Mesh; shell: THREE.Mesh; ring: THREE.Mesh }>();
  private flying: { g: THREE.Group; t: number; from: THREE.Vector3; to: THREE.Vector3; el: string }[] = [];

  /** Điện thoại / máy yếu: bắt đầu ở chất lượng vừa. */
  private readonly mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || Math.min(screen.width, screen.height) < 600;
  private pixelRatio: number;
  constructor(host: HTMLElement) {
    // khử răng cưa chỉ khi màn có mật độ điểm ảnh thấp (màn cao đã mịn; khử răng cưa rất tốn trên điện thoại)
    const dpr = window.devicePixelRatio || 1;
    this.renderer = new THREE.WebGLRenderer({ antialias: dpr < 1.5 && !this.mobile, alpha: false, powerPreference: "high-performance" });
    this.pixelRatio = Math.min(2, dpr);
    this.renderer.setPixelRatio(this.pixelRatio);
    // bóng giả (blob.ts) thay shadow map: đỡ một lượt vẽ cả cảnh mỗi khung
    this.renderer.shadowMap.enabled = false;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.cv = this.renderer.domElement;
    this.cv.className = "tf-canvas";
    this.hudLayer = document.createElement("div");
    this.hudLayer.className = "tf-hud3d";
    host.append(this.cv, this.hudLayer);
    this.props = window.HD2DRig.createProps(THREE, { PPU: 32 });
    this.fx = new FxSystem(this.scene, this.camera, this.pixelRatio);
    this.fx.onError = (w, e) => this.oops(w, e);
    this.buildWorld();
    if (this.mobile) this.setQuality(1);
  }

  // ------------------------------------------------------------ thế giới
  private buildWorld() {
    this.setArena(arenaOf(undefined));
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) this.tiles.push({ x, y, p: hexPos(x, y) });
  }
  /** Sân đang dựng. */
  arenaId = "";
  /** Dựng lại sân theo chủ đề (cửa hàng sân xem thử, hoặc vào trận với sân đã chọn). */
  setArena(theme: ArenaTheme) {
    if (theme.id === this.arenaId) return;
    this.arenaId = theme.id;
    if (this.arena) this.arena.dispose();
    if (this.forest) {
      this.scene.remove(this.forest.group);
      this.forest.group.traverse((o: THREE.Object3D) => { const m = o as THREE.Mesh; m.geometry?.dispose(); });
    }
    this.forest = window.HD2DTrees.create(THREE, { scene: this.scene, uTime: this.uTime });
    this.arena = buildArena(this.scene, { hex: HEX, cols: COLS, rows: ROWS, half: HALF, benchN: BENCH_N, pos: hexPos, benchPos, forest: this.forest, boardW: BOARD_W, boardHalfD: BOARD_HALF_D, benchZ: BENCH_Z, benchSp: BENCH_SP, quality: this.quality }, theme);
    this.flickers = this.arena.flickers;
    this.waves = this.arena.waves;
  }

  // ------------------------------------------------------------ chất lượng (tự hạ khi máy chậm)
  private quality = 2;
  private fpsAcc = 0; private fpsN = 0; private fpsWait = 3;
  /** Người chơi chọn mức cố định trong cài đặt → không tự hạ nữa. */
  autoQ = true;
  /** Giảm hiệu ứng chiêu (ít hạt, không loé sáng) bất kể mức chất lượng. */
  fxLow = false;
  /** Hiện số sát thương bay lên. */
  showNums = true;
  /** FPS đo được (cập nhật mỗi ~0,5 s). */
  fpsNow = 0;
  private fpsT = 0; private fpsC = 0;
  get qualityLevel() { return this.quality; }
  /** 2 cao (nét tối đa 2x) · 1 vừa (1,5x, ít hạt) · 0 thấp (1,2x, không loé) · -1 rất thấp (1x). */
  setQuality(q: number) {
    this.quality = q;
    this.fx.quality = this.fxLow ? 0 : Math.max(0, Math.min(2, q));
    const pr = q >= 2 ? this.pixelRatio : q === 1 ? Math.min(this.pixelRatio, 1.5) : q === 0 ? Math.min(this.pixelRatio, 1.2) : 1;
    this.renderer.setPixelRatio(pr);
    this.fx.setPixelRatio(pr);
    this.renderer.setSize(this.w, this.h, false);
  }
  /** Cài đặt đồ hoạ: mức ("auto" = tự hạ khi máy chậm), giảm hiệu ứng, số sát thương. */
  applyGfx(g: { q: "auto" | number; fxLow: boolean; nums: boolean }) {
    this.autoQ = g.q === "auto";
    this.fxLow = g.fxLow;
    this.showNums = g.nums;
    this.setQuality(g.q === "auto" ? (this.mobile ? 1 : 2) : g.q);
    this.fpsWait = 3; this.fpsAcc = 0; this.fpsN = 0;
  }
  /** Tạm không đo FPS (đang nạp nhân vật: khựng do nạp, không phải do máy yếu → khỏi hạ chất lượng oan). */
  holdQuality(on: boolean) { this.fpsWait = on ? 1e9 : 3; this.fpsAcc = 0; this.fpsN = 0; }
  /** Đo FPS vài giây một lần; chậm thì hạ chất lượng một bậc (không nâng lại để khỏi giật qua lại). */
  private autoQuality(dt: number) {
    this.fpsT += dt; this.fpsC++;
    if (this.fpsT >= 0.5) { this.fpsNow = this.fpsC / this.fpsT; this.fpsT = 0; this.fpsC = 0; }
    if (!this.autoQ) return;
    if (this.fpsWait > 0) { this.fpsWait -= dt; return; }
    this.fpsAcc += dt; this.fpsN++;
    if (this.fpsAcc < 2.5) return;
    const fps = this.fpsN / this.fpsAcc;
    this.fpsAcc = 0; this.fpsN = 0;
    if (fps < 42 && this.quality > 0) { this.setQuality(this.quality - 1); this.fpsWait = 2; }
    else if (fps < 28 && this.quality === 0) { this.setQuality(-1); this.fpsWait = 2; }
  }

  // ------------------------------------------------------------ kích thước, camera
  /** Khoảng che bởi giao diện (px): camera đóng khung sân trong phần còn trống. */
  insets: { top: number; bottom: number; side?: number } = { top: 0, bottom: 0 };
  /** Xem thử sân (cửa hàng sân): máy quay lùi xa, nhìn thấp hơn để thấy cả cảnh quanh sân. */
  preview = false;
  /** Cửa hàng mở: máy quay chỉ đóng khung nửa sân mình + hàng chờ. */
  focusMine = false;
  /** Sảnh: ô của tướng đứng khoe (máy quay cận vào tướng). */
  showcase: { x: number; y: number } | null = null;
  private showLean = LEAN;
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
    // focusMine (cửa hàng đang mở): chỉ đóng khung nửa sân của mình + hàng chờ, vừa phần dưới hàng thẻ
    const zMin = this.focusMine ? -HEX * 0.7 : -(BENCH_Z + BENCH_SP * 0.5), zMax = BENCH_Z + BENCH_SP * 0.5;
    const needW = BOARD_W + HEX * 0.5, needH = zMax - zMin;
    // chừa hai bên cho nút tròn ở góc dưới (hàng chờ không bị nút che)
    const effW = Math.max(120, this.w - 2 * (this.insets.side ?? 0));
    const dW = needW / 2 / (Math.tan(vfov / 2) * (effW / this.h));
    const dH = needH / 2 / (Math.tan(vfov / 2) * k);
    const dist0 = Math.max(dW * (this.w < this.h ? 1.02 : 0.86), dH * (this.focusMine ? 0.95 : 0.74)) * (aspect < 1.2 ? 1.04 : 1);
    const pitch = this.preview ? 0.72 : 0.84; // ~48° nhìn xuống (xem thử sân: ~36°)
    const dist = dist0 * (this.preview ? 1.4 : 1);
    this.camLook.set(0, 0, this.focusMine ? (zMin + zMax) / 2 + HEX * 0.35 : HEX * 1.25);
    this.camBase.set(0, Math.sin(pitch) * dist, this.camLook.z + Math.cos(pitch) * dist);
    let shiftX = 0;
    if (this.showcase) {
      // sảnh: máy quay đặt thẳng trước mặt tướng, gần ngang tầm (không chéo → hình không bị xô lệch),
      // tướng dời sang phải khung hình bằng dịch ống kính (chừa chỗ menu bên trái) thay vì xoay máy quay
      const hp = hexPos(this.showcase.x, this.showcase.y);
      this.camLook.set(hp.x, 1.2, hp.z);
      this.camBase.set(hp.x, 2.1, hp.z + 9.5);
      // nhân vật ngả đúng bằng góc nhìn xuống của máy quay → mặt sprite vuông góc với hướng nhìn, đứng thẳng
      this.showLean = Math.atan2(this.camBase.y - this.camLook.y, this.camBase.z - this.camLook.z);
      if (this.w > this.h) shiftX = Math.round(this.w * 0.17);
    }
    this.camera.position.copy(this.camBase);
    this.camera.lookAt(this.camLook);
    // dời tâm ảnh lên / xuống cho khớp phần trống giữa thanh trên và cửa hàng
    const d = (this.insets.bottom - this.insets.top) / 2;
    if (shiftX) { this.camera.aspect = (this.w + 2 * shiftX) / this.h; this.camera.setViewOffset(this.w + 2 * shiftX, this.h, 0, 0, this.w, this.h); }
    else if (Math.abs(d) > 0.5) this.camera.setViewOffset(this.w, this.h + 2 * Math.abs(d), 0, d > 0 ? 2 * d : 0, this.w, this.h);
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
    for (const t of this.tiles) { const d = Math.hypot(t.p.x - g.x, t.p.z - g.z); if (d < bd) { bd = d; best = { x: t.x, y: t.y }; } }
    return best;
  }
  benchAt(px: number, py: number): number {
    const g = this.ground(px, py);
    if (!g) return -1;
    for (let i = 0; i < BENCH_N; i++) { const b = benchPos(i); if (Math.abs(g.x - b.x) < BENCH_SP * 0.5 && Math.abs(g.z - b.z) < BENCH_SP * 0.75) return i; }
    return -1;
  }
  /** Toạ độ màn hình của một điểm thế giới. */
  /** Toạ độ màn hình (px trong khung vẽ) của ô hàng chờ `i` hoặc ô sân (x, y), ở ngang thân tướng. */
  slotScreen(o: { bench: number; x: number; y: number }): { x: number; y: number } { const p = o.bench >= 0 ? benchPos(o.bench) : hexPos(o.x, o.y); p.y = 1; return this.project(p); }
  /** Toạ độ màn hình (px trong khung vẽ) của mép TRÊN hàng ô `y` (cột giữa). */
  rowTopY(y: number): number { const p = hexPos(3, y); p.z -= HEX * 0.5; return this.project(p).y; }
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
    if (s && s.unitId === unitId) { if (s.star !== star) { s.star = star; s.actor.setStar(star); this.fillHud(s, enemy); this.setAura(s); } return s; }
    if (s) this.drop(key);
    const u = arenaUnit(unitId)!;
    const actor = new Actor(this.scene, this.camera, u.look, this.props, { role: u.role, id: u.id });
    const hud = document.createElement("div");
    hud.className = `tf-uhud ${enemy ? "foe" : "ally"}`;
    this.hudLayer.append(hud);
    s = { actor, unitId, star, key, hud, yaw: enemy ? 0 : Math.PI, px: 0, pz: 0, moving: false };
    actor.setStar(star);
    this.fillHud(s, enemy);
    this.setAura(s);
    this.shown.set(key, s);
    return s;
  }
  private fillHud(s: Shown, enemy: boolean) {
    const u = arenaUnit(s.unitId)!;
    // số sao thể hiện bằng màu khung thanh máu (đồng / bạc / vàng / lăng kính) và cỡ tướng, không vẽ dãy sao
    s.hud.className = `tf-uhud ${enemy ? "foe" : "ally"} c${u.cost} s${s.star}`;
    s.hud.innerHTML = `<b class="lvc"></b><div class="hp"><i class="gh"></i><i class="sh"></i><i class="v"></i></div><div class="mp"><i></i></div><div class="its"></div>`;
    s.els = { hp: s.hud.querySelector(".hp .v") as HTMLElement, gh: s.hud.querySelector(".hp .gh") as HTMLElement, sh: s.hud.querySelector(".hp .sh") as HTMLElement, mp: s.hud.querySelector(".mp i") as HTMLElement, its: s.hud.querySelector(".its") as HTMLElement };
    s.hpW = s.shW = s.mpW = -1; s.itemSig = undefined;
  }
  private auraGeo = new THREE.RingGeometry(0.55, 1, 40);
  /** Vòng sáng vàng (★3) / lăng kính (★4) dưới chân. */
  private setAura(s: Shown) {
    if (s.star < 3) { if (s.aura) { this.scene.remove(s.aura); s.aura = undefined; } return; }
    if (!s.aura) {
      s.aura = new THREE.Mesh(this.auraGeo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
      s.aura.rotation.x = -Math.PI / 2;
      this.scene.add(s.aura);
    }
    (s.aura.material as THREE.MeshBasicMaterial).color.set(s.star >= 4 ? "#ff9af0" : "#ffd25a");
    s.aura.scale.setScalar(HEX * 0.36);
  }
  private drop(key: string) {
    const s = this.shown.get(key);
    if (!s) return;
    if (s.aura) { this.scene.remove(s.aura); (s.aura.material as THREE.Material).dispose(); }
    if (s.st) for (const o of Object.values(s.st)) if (o) { this.scene.remove(o); o.geometry?.dispose(); }
    s.actor.dispose();
    s.hud.remove();
    this.shown.delete(key);
    const g = this.costTiles.get(key);
    if (g) { this.scene.remove(g); g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { (o as THREE.Mesh).geometry.dispose(); ((o as THREE.Mesh).material as THREE.Material).dispose(); } }); this.costTiles.delete(key); }
  }
  // ---------------------------------------------------------- hình trạng thái của chiêu mới
  private stMats: Record<string, THREE.Material> | null = null;
  private stMat(k: string): THREE.Material {
    if (!this.stMats) {
      const c = document.createElement("canvas"); c.width = c.height = 64;
      const g = c.getContext("2d")!, gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.4, "rgba(255,255,255,.45)"); gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      const glow = new THREE.CanvasTexture(c);
      const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide } as const;
      this.stMats = {
        front: new THREE.MeshBasicMaterial({ color: "#9ae4ff", opacity: 0.6, ...add }),
        tether: new THREE.MeshBasicMaterial({ color: "#ffe08a", opacity: 0.55, ...add }),
        emp: new THREE.SpriteMaterial({ map: glow, color: "#ffb860", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
        unstop: new THREE.MeshBasicMaterial({ color: "#ffd84a", opacity: 0.6, ...add }),
      };
    }
    return this.stMats[k];
  }
  /** Bật / tắt / đặt vị trí hình trạng thái theo dữ liệu của tướng trong trận. */
  private statusVis(s: Shown, f: Fighter, b: ArenaBattle, x: number, z: number, tg: Fighter | null | undefined) {
    const t = b.time, on = f.alive;
    const st = (s.st ??= {});
    const get = <K extends keyof NonNullable<Shown["st"]>>(k: K, make: () => NonNullable<NonNullable<Shown["st"]>[K]>) => { if (!st[k]) { st[k] = make() as never; this.scene.add(st[k]!); } return st[k]!; };
    // khiên một hướng: tấm cong phát sáng chắn trước mặt
    const frontOn = on && (f.frontT ?? 0) > t;
    if (frontOn || st.front) {
      const m = get("front", () => new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 1.9, 16, 1, true, -0.9, 1.8), this.stMat("front")));
      m.visible = frontOn;
      if (frontOn) {
        const yaw = tg ? Math.atan2(this.fpos(tg).x - x, this.fpos(tg).z - z) : (f.side === 0 ? Math.PI : 0);
        m.position.set(x, 0.95, z); m.rotation.y = yaw;
        (m.material as THREE.MeshBasicMaterial).opacity = 0.5 + Math.sin(t * 9) * 0.1;
      }
    }
    // gánh đòn: dây sáng từ người bảo hộ tới đồng minh được bảo hộ
    const prot = on && (f.protT ?? 0) > t ? b.fighters.find((o) => o.uid === f.protBy && o.alive) : undefined;
    if (prot || st.tether) {
      const m = get("tether", () => new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 6, 1, true), this.stMat("tether")));
      m.visible = !!prot;
      if (prot) {
        const a = new THREE.Vector3(x, 1.1, z), pp = this.fpos(prot), c = new THREE.Vector3(pp.x, 1.1, pp.z);
        const d = c.clone().sub(a), len = d.length();
        m.position.copy(a).addScaledVector(d, 0.5); m.scale.set(1, Math.max(0.01, len), 1);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      }
    }
    // cường hoá đòn đánh: quầng lửa ở tay, nhấp nháy theo số đòn còn lại
    const empOn = on && (f.empN ?? 0) > 0;
    if (empOn || st.emp) {
      const sp = get("emp", () => new THREE.Sprite(this.stMat("emp") as THREE.SpriteMaterial));
      sp.visible = empOn;
      if (empOn) { sp.position.set(x + 0.35, s.actor.height * 0.55, z + 0.25); sp.scale.setScalar(0.9 + (f.empN ?? 0) * 0.12 + Math.sin(t * 14) * 0.1); }
    }
    // miễn khống chế: vòng vàng xoay dưới chân
    const unOn = on && f.ccImmune > t && f.ccImmune < 900;
    if (unOn || st.unstop) {
      const m = get("unstop", () => { const r = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.9, 6), this.stMat("unstop")); r.rotation.x = -Math.PI / 2; return r; });
      m.visible = unOn;
      if (unOn) { m.position.set(x, 0.06, z); m.rotation.z = t * 2; }
    }
  }

  /** Hiệu ứng lên sao (gọi khi ghép tướng). */
  starUp(uid: number, star: number) {
    const s = this.shown.get(`p:${uid}`);
    if (!s) return;
    const p = new THREE.Vector3(s.px, 0, s.pz);
    this.fx.column(p, star >= 3 ? "light" : "ice", 4);
    this.fx.rune(p, star >= 3 ? "light" : "ice", 2.6, 0.8);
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
  /** Trả ngay ảnh đã có; chưa có thì trả ảnh giữ chỗ (trong suốt, riêng từng tướng) và xếp hàng chụp dần
   *  — điện thoại chụp liền 60 tướng (Bộ sưu tập) là đứng hình hàng chục giây. Chụp xong tự thay vào mọi <img> đang giữ chỗ. */
  /** full: false = biểu tượng vuông (đầu), true = cả người, "bust" = nửa người trên khung ngang (thẻ cửa hàng). */
  portrait(unitId: string, full: boolean | "bust" = false): string {
    const key = `${unitId}:${full === "bust" ? 2 : full ? 1 : 0}`;
    const hit = this.portraits.get(key);
    if (hit) return hit;
    if (!arenaUnit(unitId)) return "";
    if (!this.pQueue.includes(key)) this.pQueue.push(key);
    this.pumpPortraits();
    return this.placeholder(key);
  }
  private pQueue: string[] = [];
  private pPumping = false;
  private placeholder(key: string) { return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1" data-k="${key}"/>`)}`; }
  private pumpPortraits() {
    if (this.pPumping) return;
    this.pPumping = true;
    const step = () => {
      const t0 = performance.now();
      // mỗi khung chụp tới khi hết ~10 ms (ít nhất 1 con) để giao diện vẫn mượt
      while (this.pQueue.length && (performance.now() - t0 < 10)) {
        const key = this.pQueue.shift()!;
        if (this.portraits.has(key)) continue;
        const [id, f] = key.split(":");
        const url = this.shootPortrait(id, f === "2" ? "bust" : f === "1");
        const ph = this.placeholder(key);
        for (const img of Array.from(document.images)) if (img.getAttribute("src") === ph) img.src = url;
      }
      if (this.pQueue.length) requestAnimationFrame(step); else this.pPumping = false;
    };
    requestAnimationFrame(step);
  }
  private shootPortrait(unitId: string, full: boolean | "bust"): string {
    const key = `${unitId}:${full === "bust" ? 2 : full ? 1 : 0}`;
    const u = arenaUnit(unitId)!;
    const W = full === "bust" ? 168 : full ? 120 : 96, H = full === "bust" ? 128 : full ? 150 : 96;
    if (!this.pScene) {
      this.pScene = new THREE.Scene();
      this.pScene.add(new THREE.HemisphereLight("#ffffff", "#a0a0a0", 3.2));
      const d = new THREE.DirectionalLight("#ffffff", 2.4); d.position.set(-2, 3, 4); this.pScene.add(d);
      this.pCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 50);
    }
    this.pRT?.dispose();
    this.pRT = new THREE.WebGLRenderTarget(W, H);
    const a = new Actor(this.pScene, this.pCam!, u.look, this.props, { role: u.role, id: u.id });
    const ht = a.height;
    const cam = this.pCam!;
    // thẻ cửa hàng: lấy từ ngực lên, đầu nằm ở 1/3 trên của khung (chừa chỗ tên ở đáy thẻ)
    const cy = full === "bust" ? ht * 0.76 : full ? ht * 0.5 : ht * 0.74, hh = full === "bust" ? ht * 0.34 : full ? ht * 0.6 : ht * 0.34;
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
    for (const s of this.shown.values()) { s.actor.setVisible(!b); s.hud.style.display = b ? "none" : ""; s.benchShown = false; }
    this.fx.clear();
    this.timers.length = 0;
    this.land.clear();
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
    this.cur = null;
    for (; this.evIndex < ev.length; this.evIndex++) { try { this.onEvent(ev[this.evIndex], b); } catch (err) { this.oops(`event ${ev[this.evIndex].t}`, err); } }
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
  /** Hẹn giờ theo đồng hồ của view (dừng khi tab ẩn, không dồn hàng như setTimeout). */
  private later(sec: number, fn: () => void) { this.timers.push({ at: this.time + sec, fn }); }

  private onEvent(e: CombatEvent, b: ArenaBattle) {
    switch (e.t) {
      case "attack": {
        this.cur = null; // sự kiện sau đó là của đòn đánh, không còn thuộc chiêu trước
        const a = this.shownOf(e.from), t = b.fighters.find((x) => x.uid === e.to);
        if (!a || !t) return;
        const src = b.fighters.find((x) => x.uid === e.from);
        const hitIn = a.actor.attack(src ? b.attackSpeed(src) : 1);
        if (e.ranged) {
          // bắn ra đúng lúc buông dây / bóp cò / vung phép, đạn bay theo loại vũ khí rồi mới trúng
          const kind = this.missileOf(a.actor.weaponName);
          const fire = Math.max(0, hitIn);
          const from0 = new THREE.Vector3(a.px, a.actor.height * 0.62, a.pz);
          const dist = from0.distanceTo(this.bodyPt(e.to));
          const flight = Math.max(0.1, dist / MISSILE_SPEED[kind]);
          this.pushLand(e.from, e.to, fire + flight);
          this.later(fire, () => {
            this.snd(kind === "arrow" ? "bow" : "whoosh", 90);
            const tp = this.bodyPt(e.to);
            const from = new THREE.Vector3(a.px, a.actor.height * 0.62, a.pz);
            from.add(tp.clone().sub(from).setY(0).normalize().multiplyScalar(0.45));
            const big = a.actor.weaponName === "cannon" || a.star >= 3;
            this.fx.missile(kind, from, () => this.bodyPt(e.to), e.el, flight, kind === "arrow" ? dist * 0.07 : kind === "bolt" ? 0 : dist * 0.04, big);
          });
        } else {
          // cận chiến: trúng đúng khung chém
          this.pushLand(e.from, e.to, hitIn);
          this.later(Math.max(0, hitIn - 0.03), () => { this.fx.slash(this.bodyPt(e.to), e.el, 1.5); this.snd("slash", 80); });
        }
        break;
      }
      case "hit": {
        const s = this.shownOf(e.uid);
        if (!s || e.amount <= 0) return;
        // đòn đánh thường: chờ tới lúc chạm; chiêu: chờ động tác tung ra; sát thương theo thời gian: ngay
        const wait = e.atk && e.from !== undefined ? this.takeLand(e.from, e.uid) : this.spellWait(e.from, e.uid, b);
        if (wait > 0.02) {
          const p = (s.pend ??= { amt: 0, abs: 0 });
          p.amt += e.amount; p.abs += e.abs ?? 0;
          s.landT = Math.max(s.landT ?? 0, this.time + wait);
          this.later(wait, () => { p.amt = Math.max(0, p.amt - e.amount); p.abs = Math.max(0, p.abs - (e.abs ?? 0)); this.landHit(s, e); });
        } else this.landHit(s, e);
        break;
      }
      case "miss": {
        const s = this.shownOf(e.uid);
        const w = e.from !== undefined ? this.takeLand(e.from, e.uid) : 0;
        if (s) this.later(w, () => this.text(new THREE.Vector3(s.px, s.actor.height + 0.2, s.pz), "Né", "miss", false));
        break;
      }
      case "heal": {
        const s = this.shownOf(e.uid);
        if (!s || e.amount < 8) return;
        this.later(this.cur?.rel ?? 0, () => {
          this.text(new THREE.Vector3(s.px, s.actor.height + 0.3, s.pz), `+${e.amount}`, "heal", false);
          if (e.amount >= 40) this.snd("heal", 400);
          if (e.amount >= 40) this.fx.heal(new THREE.Vector3(s.px, 0.2, s.pz), 1);
        });
        break;
      }
      case "shield": {
        const s = this.shownOf(e.uid);
        if (s) this.later(this.cur?.rel ?? 0, () => { this.fx.shield(new THREE.Vector3(s.px, 0, s.pz), 1.2); this.snd("shield", 250); });
        break;
      }
      case "cast": {
        const s = this.shownOf(e.uid);
        if (!s) return;
        const rel = s.actor.cast(e.spell.fx);
        const f = b.fighters.find((x) => x.uid === e.uid);
        const whirl = e.spell.fx.some((x) => x.k === "dmg" && (x.w ?? "").startsWith("me") && (x.o.fx === "ring" || x.o.fx === "slash"));
        this.cur = { uid: e.uid, rel, whirl, hex: f ? `${f.x},${f.y}` : "" };
        const big = e.spell.ult || s.star >= 3 || arenaUnit(s.unitId)!.cost >= 4;
        this.fx.rune(new THREE.Vector3(s.px, 0, s.pz), e.spell.el, big ? 3.2 : 2.4);
        this.snd("cast", 140, e.spell.el);
        this.later(rel, () => this.castFx(e, b, big));
        break;
      }
      case "vfx": {
        // FX của chiêu bung ra đúng lúc động tác ra tay; chém xoáy quanh mình vẽ thành vòng xoáy
        const c = this.cur;
        let kind = e.kind;
        if (c && c.whirl && (kind === "ring" || kind === "slash") && `${e.at.x},${e.at.y}` === c.hex) kind = "whirl";
        if (c && c.whirl && kind === "slash") break; // đã có vòng xoáy
        // đạn phép: bay ra lúc ra tay, chạm đúng lúc engine trừ máu (e.fly giây sau khi tung)
        const d = e.fly ? Math.max(0, Math.min(c?.rel ?? 0.3, e.fly - 0.12)) : c?.rel ?? 0;
        const flight = e.fly ? Math.max(0.08, e.fly - d) : 0;
        if (d > 0.02) this.later(d, () => this.vfx(kind, e.at, e.el, e.radius, e.from, flight)); else this.vfx(kind, e.at, e.el, e.radius, e.from, flight);
        break;
      }
      case "death": {
        const s = this.shownOf(e.uid);
        if (!s) return;
        // chờ đòn cuối chạm tới rồi mới gục
        this.later(Math.max(0, (s.landT ?? 0) - this.time) + 0.02, () => {
          s.actor.die();
          this.snd("death", 120);
          this.fx.death(new THREE.Vector3(s.px, 0, s.pz), !(s.hud.classList.contains("foe")));
        });
        break;
      }
      case "revive": {
        const s = this.shownOf(e.uid);
        if (!s) return;
        s.actor.revive();
        this.snd("revive", 300);
        this.fx.column(new THREE.Vector3(s.px, 0, s.pz), "light", 5);
        this.text(new THREE.Vector3(s.px, s.actor.height + 0.4, s.pz), "Hồi sinh!", "heal", true);
        break;
      }
      case "spawn": {
        const f = b.fighters.find((x) => x.uid === e.uid);
        if (f) { const p = hexPos(f.x, f.y); this.fx.dust(p, 10); this.fx.rune(p, f.unit.origin, 1.8, 0.5); }
        break;
      }
      case "loot": {
        const s = this.shownOf(e.uid);
        if (s) this.text(new THREE.Vector3(s.px, s.actor.height + 0.6, s.pz), e.kind === "gold" ? `+${e.n} vàng` : e.kind === "xp" ? `+${e.n} KN` : `+${e.n} lượt đổi`, "gold", true);
        break;
      }
      case "status": {
        const s = this.shownOf(e.uid);
        if (!s) break;
        this.later(this.cur?.rel ?? 0, () => this.statusFx(s, e.s));
        break;
      }
      case "move": break;
    }
  }


  /** Chiêu đang tung trong lượt sự kiện này: thời điểm ra tay, có chém xoáy không, ô của người tung. */
  private cur: { uid: number; rel: number; whirl: boolean; hex: string } | null = null;
  /** Đòn của chiêu chờ bao lâu mới chạm: ra tay + đường bay (đạn phép, thiên thạch rơi). */
  private spellWait(from: number | undefined, to: number, b: ArenaBattle): number {
    const c = this.cur;
    if (!c || from !== c.uid) return 0;
    const t = b.fighters.find((x) => x.uid === to);
    // đòn có đạn bay thì engine đã trừ máu đúng lúc chạm (ở bước sau, không còn `cur`); đây là đòn trúng ngay khi ra tay
    void t;
    return c.rel + 0.04;
  }
  /** Loại đạn theo vũ khí. */
  private missileOf(w: string): "arrow" | "bolt" | "orb" | "fire" {
    if (w === "bow" || w === "spear" || w === "trident") return "arrow";
    if (w === "crossbow" || w === "gun" || w === "cannon" || w === "golem" || w === "dagger" || w === "daggers") return "bolt";
    if (w === "phoenix") return "fire";
    return "orb";
  }
  /** Tên hiệu ứng trên đầu (một lần mỗi ~0,5 s mỗi tướng cho khỏi rối). */
  private lastLabel = new Map<string, number>();
  private label(s: Shown, t: string, color: string) {
    const k = s.key, now = this.time;
    if ((this.lastLabel.get(k) ?? -9) > now - 0.5) return;
    this.lastLabel.set(k, now);
    this.text(new THREE.Vector3(s.px, s.actor.height + 0.55, s.pz), t, "status", false, color, false);
  }
  /** Hình + chữ của trạng thái vừa dính (choáng, đốt, độc, làm chậm…). */
  private statusFx(s: Shown, st: string) {
    const at = new THREE.Vector3(s.px, s.actor.height * 0.6, s.pz), feet = new THREE.Vector3(s.px, 0.1, s.pz);
    const L = STATUS_LABEL[st];
    if (L) this.label(s, L[0], L[1]);
    switch (st) {
      case "shred": this.fx.burstParticles(at, "earth", 10, 3, 0.45, 0.12, 0.5, 6); break;
      case "buff": case "frenzy": this.fx.powerUp(feet, st === "frenzy" ? "fire" : "light"); break;
      case "stun": this.fx.star(new THREE.Vector3(s.px, s.actor.height + 0.3, s.pz), "lightning", 1); this.fx.burstParticles(at, "lightning", 6, 1.5, 0.4, 0.1, 0.6, 2); break;
      case "burn": this.fx.burstParticles(at, "fire", 10, 1.6, 0.6, 0.16, 1.3, -1); break;
      case "poison": this.fx.burstParticles(at, "poison", 10, 1.3, 0.7, 0.16, 1, -0.5); break;
      case "bleed": this.fx.burstParticles(at, "fire", 6, 1.8, 0.4, 0.1, 0.3, 6); break;
      case "chill": this.fx.spikes(new THREE.Vector3(s.px, 0, s.pz), "ice", 0.6); break;
      case "taunt": this.fx.shout(new THREE.Vector3(s.px, 0, s.pz), HEX * 1.2); break;
      case "stealth": this.fx.smoke(new THREE.Vector3(s.px, 0, s.pz)); break;
      case "mirror": this.fx.shield(new THREE.Vector3(s.px, 0, s.pz), 1.6); this.fx.rise(feet, "arcane", 6, 0.5, 1.6); break;
      case "silence": case "blind": case "weaken": case "mark": this.fx.burstParticles(at.setY(s.actor.height + 0.2), "dark", 6, 1, 0.5, 0.12, 0.5, 0); break;
    }
  }
  /** Hình theo từng loại hiệu ứng của chiêu (lúc ra tay), cho những chiêu không có đạn / vùng riêng. */
  private castFx(e: Extract<CombatEvent, { t: "cast" }>, b: ArenaBattle, big: boolean) {
    const s = this.shownOf(e.uid);
    if (!s) return;
    const el = e.spell.el, me = new THREE.Vector3(s.px, 0, s.pz);
    const ks = new Set(e.spell.fx.map((x) => x.k));
    const has = (...k: string[]) => k.some((x) => ks.has(x));
    const visual = e.spell.fx.some((x) => x.k === "dmg" || x.k === "zone" || x.k === "chain");
    const allies = e.targets.map((u) => this.shownOf(u)).filter((x): x is Shown => !!x);
    const foesHit = allies.filter((x) => x.hud.classList.contains("foe") !== s.hud.classList.contains("foe"));
    const friends = allies.filter((x) => !foesHit.includes(x));
    if (has("buff", "as", "ad", "ap", "amp", "crit", "armor", "dodge", "vamp", "dr", "range", "empower", "stack", "transform", "unstop")) {
      for (const t of friends.length ? friends : [s]) this.fx.powerUp(new THREE.Vector3(t.px, 0.1, t.pz), el);
    }
    if (has("heal", "hpct", "revive")) for (const t of friends) this.fx.heal(new THREE.Vector3(t.px, 0.2, t.pz), 1.2);
    if (has("protect")) for (const t of friends) this.fx.shield(new THREE.Vector3(t.px, 0, t.pz), 1.4);
    if (has("cleanse")) for (const t of friends) this.fx.column(new THREE.Vector3(t.px, 0, t.pz), "light", 3);
    if (has("mana")) for (const t of friends) this.fx.rise(new THREE.Vector3(t.px, 0.1, t.pz), "water", 8, 0.4, 2);
    if (has("dash", "blink", "leap", "knock", "pull", "swap")) {
      const f = b.fighters.find((x) => x.uid === e.uid);
      if (f?.moveFrom) this.fx.dashTrail(hexPos(f.moveFrom.x, f.moveFrom.y), hexPos(f.x, f.y), el);
      if (has("blink")) this.fx.smoke(me, 10);
    }
    if (has("steal", "exec", "sunder", "hurt") && !visual) for (const t of foesHit) this.fx.slash(new THREE.Vector3(t.px, t.actor.height * 0.55, t.pz), el, 2, true);
    // chiêu chỉ gây hiệu ứng lên địch (khống chế, độc…) mà không có đạn / vùng: dấu phép dưới chân từng đích
    if (!visual && foesHit.length) for (const t of foesHit) this.fx.mark(new THREE.Vector3(t.px, 0, t.pz), el);
  }

  /** Đòn chạm tới nơi: lúc này mới có số, tia lửa, nhoáng đỏ (thanh máu theo `pend`). */
  /** Thời điểm (giờ view) các đòn đánh thường đang vung / đang bay sẽ chạm, theo cặp người đánh → mục tiêu. */
  private land = new Map<string, number[]>();
  private pushLand(from: number, to: number, wait: number) {
    const k = `${from}>${to}`, q = this.land.get(k) ?? [];
    q.push(this.time + wait);
    this.land.set(k, q);
  }
  /** Còn bao lâu đòn sớm nhất của cặp này mới chạm (engine có thể đã tính xong trước). */
  private takeLand(from: number, to: number): number {
    const q = this.land.get(`${from}>${to}`);
    // đòn bị huỷ giữa chừng (người đánh / mục tiêu gục) không bao giờ tới: bỏ mốc quá cũ
    while (q && q.length > 1 && q[0] < this.time - 0.8) q.shift();
    const at = q?.shift();
    if (q && !q.length) this.land.delete(`${from}>${to}`);
    return at === undefined ? 0 : Math.max(0, at - this.time);
  }
  /** Âm thanh trong trận, giãn cách theo loại (16 tướng đánh cùng lúc không thành mớ ồn). */
  private sndAt = new Map<string, number>();
  private snd(name: string, gap: number, arg?: string) {
    const now = performance.now();
    if (now - (this.sndAt.get(name) ?? -1e9) < gap) return;
    this.sndAt.set(name, now);
    sfx(name, arg);
  }
  private landHit(s: Shown, e: Extract<CombatEvent, { t: "hit" }>) {
    if (e.crit) this.snd("crit", 110);
    else if (e.atk) this.snd("hit", 75);
    else if (e.from !== undefined) this.snd("impact", 110, e.el);
    s.actor.hurt(e.crit || e.amount > 300);
    this.fx.hit(new THREE.Vector3(s.px, s.actor.height * 0.55, s.pz), e.el, e.magic, e.crit);
    if (!this.showNums) return;
    // chí mạng: số to kèm biểu tượng nổ (CSS .tf-num.crit::before)
    this.text(new THREE.Vector3(s.px, s.actor.height + 0.2, s.pz), String(e.amount), `${e.trueDmg ? "true" : e.magic ? "magic" : "phys"}${e.crit ? " crit" : ""}`, e.crit);
  }

  private vfx(kind: string, at: { x: number; y: number }, el: Element, radius: number, from?: { x: number; y: number }, flight = 0) {
    const p = hexPos(at.x, at.y);
    const r = Math.max(0.6, radius) * HEX * 0.9;
    const fp = from ? hexPos(from.x, from.y) : null;
    // đạn bay từ người tung (độ dài bay = flight, khớp lúc engine trừ máu)
    if (fp && flight > 0) {
      const src = fp.clone().setY(1.2), d = src.distanceTo(p);
      src.add(p.clone().sub(fp).setY(0).normalize().multiplyScalar(0.4));
      const sfxShot = () => this.snd("whoosh", 60);
      switch (kind) {
        case "bolt": sfxShot(); this.fx.missile("orb", src, () => p.clone().setY(1), el, flight, d * 0.05, true, () => this.fx.burstParticles(p.clone().setY(1), el, 8, 1.6)); return;
        case "blade": sfxShot(); this.fx.missile("bolt", src, () => p.clone().setY(1), el, flight, 0, true, () => this.fx.slash(p.clone().setY(1.1), el, 2, true)); return;
        case "arrow": sfxShot(); this.fx.missile("arrow", src, () => p.clone().setY(1), el, flight, d * 0.12, false); return;
        case "ring": sfxShot(); this.fx.missile("orb", src, () => p.clone().setY(0.9), el, flight, d * 0.08, true, () => this.fx.blast(p, el, r, radius >= 2 ? 1 : 0.7)); return;
        // quả cầu lửa ném vồng lên từ tay người tung rồi nổ (không còn rơi từ trời)
        case "meteor": sfxShot(); this.fx.missile("fire", src, () => p.clone().setY(0.4), el, flight, Math.max(2, d * 0.35), true, () => { this.fx.blast(p, el, r, 1); this.fx.dust(p, 12); }); return;
        case "volley": for (let i = 0; i < 8; i++) { const a = rnd() * Math.PI * 2, rr = rnd() * r; const to = p.clone().add(new THREE.Vector3(Math.cos(a) * rr, 0.1, Math.sin(a) * rr)); const w = i * 0.03; this.later(w, () => this.fx.missile("arrow", src.clone(), () => to, el, Math.max(0.08, flight - w), src.distanceTo(to) * 0.18, false)); } sfxShot(); return;
        // sóng xung kích lan ra từ người tung
        case "wave": this.fx.ring(fp.clone().setY(0.1), el, HEX * 1.2, 0.3); this.fx.flash(fp.clone().setY(1), el, 1, 0.3); this.later(flight * 0.5, () => this.fx.ring(fp.clone().setY(0.1), el, HEX * 4.5, 0.6)); this.later(flight, () => this.fx.ring(fp.clone().setY(0.1), el, HEX * 8, 0.7)); return;
      }
    }
    switch (kind) {
      case "ring": this.fx.blast(p, el, r, radius >= 2 ? 1 : 0.6); break;
      case "meteor": this.fx.blast(p, el, r, 1); break;
      case "bolt": if (fp) this.fx.missile("orb", fp.setY(1.2), () => p.clone().setY(1), el, 0.22, 0.3, true); break;
      case "whirl": this.fx.whirl(p, el, Math.max(1, radius) * HEX * 0.85); break;
      case "chain": if (fp) this.fx.zap(fp.setY(1.1), p.clone().setY(1.1), el); break;
      case "beam": if (fp) { const dir = p.clone().sub(fp).setY(0).normalize(); this.fx.beam(fp.clone().setY(1), fp.clone().addScaledVector(dir, HEX * 6).setY(1), el); } break;
      case "slash": this.fx.slash(p.clone().setY(1.1), el, 2.2, true); break;
      case "volley": for (let i = 0; i < 8; i++) { const a = rnd() * Math.PI * 2, rr = rnd() * r; const to = p.clone().add(new THREE.Vector3(Math.cos(a) * rr, 0.1, Math.sin(a) * rr)); this.later(i * 0.04, () => this.fx.missile("arrow", to.clone().add(new THREE.Vector3(-2, 9, 2.5)), () => to, el, 0.32, 0, false)); } break;
      case "pillar": this.fx.column(p, el, 6); break;
      case "zone": this.fx.zone(p, el, r, 2.2); break;
      case "swap": if (fp) { this.fx.burstParticles(fp.setY(0.8), el, 10, 1.6); this.fx.burstParticles(p.clone().setY(0.8), el, 10, 1.6); } break;
      case "freeze": this.fx.spikes(p, "ice", HEX * 0.35); this.fx.burstParticles(p.clone().setY(1), "ice", 8, 1.2); break;
      case "leap": if (fp) { this.fx.dust(fp, 8); this.later(0.4, () => this.fx.dust(p, 10)); } break;
      default: this.fx.burstParticles(p.clone().setY(0.8), el, 8, 1.6);
    }
  }

  /** Số bay lên (sát thương, hồi máu…). */
  private nums = 0;
  private text(at: THREE.Vector3, t: string, kind: string, big: boolean, color?: string, jitter = true) {
    // sân đông: giới hạn số chữ bay cùng lúc (mỗi chữ là một phần tử DOM có hoạt ảnh — điện thoại rất tốn), bỏ bớt số nhỏ
    if (!big && this.nums >= (this.mobile ? 28 : 60)) return;
    this.nums++;
    const el = document.createElement("div");
    el.className = `tf-num ${kind} ${big ? "big" : ""}`;
    el.textContent = t;
    if (color) el.style.color = color;
    const c = this.project(at);
    el.style.left = `${c.x + (jitter ? (rnd() - 0.5) * 26 : 0)}px`;
    el.style.top = `${c.y}px`;
    this.hudLayer.append(el);
    setTimeout(() => { el.remove(); this.nums--; }, kind === "spell" ? 1300 : kind === "status" ? 1000 : big ? 900 : 700);
  }

  /** Lỗi trong vòng vẽ: ghi lại và báo lên màn hình (mỗi loại một lần) để người chơi chụp gửi; trận vẫn chạy tiếp. */
  onError?: (msg: string) => void;
  private seenErr = new Set<string>();
  oops(where: string, e: unknown) {
    console.error(where, e);
    const msg = `${where}: ${e instanceof Error ? e.message : String(e)}`;
    if (this.seenErr.has(msg)) return;
    this.seenErr.add(msg);
    const at = e instanceof Error ? (e.stack ?? "").split("\n").slice(1, 3).map((l) => l.trim().replace(/^at /, "").replace(/\(?https?:\/\/[^/]+\//, "(")).join(" ← ") : "";
    this.onError?.(`${msg}${at ? ` [${at}]` : ""}`);
  }
  private safe(where: string, fn: () => void) { try { fn(); } catch (e) { this.oops(where, e); } }

  // ------------------------------------------------------------ mỗi khung
  frame(dt: number) {
    this.time += dt;
    lean.now = this.showcase ? this.showLean : LEAN;
    if (this.introT > 0) this.introT = Math.max(0, this.introT - dt);
    this.warmStep();
    const seen = new Set<string>();
    for (const g of this.costTiles.values()) g.visible = false;
    if (this.battle) this.safe("battle", () => this.syncBattle(dt, seen));
    else this.safe("plan", () => this.syncPlan(dt, seen));
    // trong trận: tướng hàng chờ vẫn đứng ở hàng chờ (trước đây bị ẩn hết lúc vào trận)
    if (this.battle) this.safe("bench", () => this.syncPlan(dt, seen, true));
    for (const k of [...this.shown.keys()]) if (!seen.has(k) && !(this.battle && k.startsWith("p:"))) this.drop(k);
    // hẹn giờ của hiệu ứng, FX, cây, cờ, đuốc
    for (let i = this.timers.length - 1; i >= 0; i--) if (this.timers[i].at <= this.time) { const t = this.timers[i]; this.timers.splice(i, 1); try { t.fn(); } catch (e) { this.oops("timer", e); } }
    this.safe("orbs", () => this.syncOrbs(dt));
    this.safe("fx", () => this.fx.update(dt));
    this.uTime.value = this.time;
    this.safe("scene", () => { this.forest?.update(this.camera, this.camLook); this.arena.tick(this.time, dt, this.h * this.renderer.getPixelRatio()); });
    for (const o of this.flickers) o.scale.setScalar(0.85 + Math.sin(this.time * 13 + o.position.x) * 0.08 + Math.random() * 0.06);
    for (const o of this.waves) o.rotation.y = Math.sin(this.time * 2.4 + o.position.x) * 0.25;
    this.autoQuality(dt);
    // rung màn hình
    this.shake = Math.max(0, this.shake - dt);
    const sh = this.shake * 0.35;
    this.camera.position.set(this.camBase.x + (Math.random() - 0.5) * sh, this.camBase.y + (Math.random() - 0.5) * sh, this.camBase.z);
    this.camera.lookAt(this.camLook);
    this.safe("hilight", () => this.hilight(dt));
    this.safe("render", () => this.renderer.render(this.scene, this.camera));
    this.safe("hud", () => this.placeHud());
  }

  private syncPlan(dt: number, seen: Set<string>, benchOnly = false) {
    const put = (u: PlanUnit, key: string, enemy: boolean) => {
      if (benchOnly && u.bench < 0) return;
      const s = this.ensure(key, u.unitId, u.star, enemy);
      seen.add(key);
      if (benchOnly && !s.benchShown) { s.benchShown = true; s.actor.setVisible(true); s.hud.style.display = ""; }
      let p: THREE.Vector3;
      if (this.drag && key === `p:${this.drag.uid}`) {
        const g = this.ground(this.drag.px, this.drag.py) ?? new THREE.Vector3();
        p = g.setY(0.9);
      } else p = u.bench >= 0 ? benchPos(u.bench, enemy) : enemy ? hexPos(COLS - 1 - u.x, ROWS - 1 - u.y) : hexPos(u.x, u.y);
      // tướng vừa xuất hiện: đặt thẳng vào chỗ (trước đây trượt từ giữa sân tới → nhân vật ở sảnh lướt / giật khi mới hiện)
      if (!s.placed) { s.placed = true; s.px = p.x; s.pz = p.z; }
      // ô dưới chân sáng màu theo giá (chỉ tướng của mình đang trên sân, lúc chưa đánh, không đang bị kéo)
      if (!enemy && !this.battle && !this.showcase && u.bench < 0 && !(this.drag && key === `p:${this.drag.uid}`)) {
        const g = this.costTile(key, arenaUnit(u.unitId)?.cost ?? 1);
        const hp0 = hexPos(u.x, u.y);
        g.position.set(hp0.x, 0.045, hp0.z);
        g.visible = true;
        const pulse = 0.8 + Math.sin(this.time * 3 + hp0.x) * 0.2;
        (g.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.opacity = 0.34 * pulse + 0.1;
      }
      const k = Math.min(1, dt * 14);
      const moving = Math.hypot(p.x - s.px, p.z - s.pz) > 0.05;
      s.px += (p.x - s.px) * k; s.pz += (p.z - s.pz) * k;
      const lifted = this.drag && key === `p:${this.drag.uid}` ? 0.9 : 0;
      // lúc xếp đội tướng quay mặt về phía người chơi (như TFT); vào trận mới quay về phía địch
      s.actor.update(dt, { x: s.px, y: lifted, z: s.pz, yaw: 0, camYaw: 0, moving: moving && !lifted });
      s.hud.classList.toggle("sel", this.selected === u.uid && !enemy);
      s.hud.classList.toggle("tgt", this.itemTarget === u.uid && !enemy);
      const sig = u.items.join(",");
      if (s.itemSig !== sig) { s.itemSig = sig; s.els!.its.innerHTML = u.items.map((i) => `<img src="${arenaItemURL(i, 2)}" alt="">`).join(""); }
      // vạch chia máu + năng lượng khởi đầu hiện luôn lúc xếp tướng (cùng bảng số liệu với lúc vào trận)
      const bk = `${u.unitId}|${u.star}|${sig}`;
      if (s.barKey !== bk) {
        s.barKey = bk;
        const f = this.planStats(u);
        if (f) { this.setTicks(s, f.maxHp); s.els!.mp.style.width = `${Math.round((f.mana / Math.max(1, f.maxMana)) * 50) * 2}%`; s.mpW = -1; }
      }
      if (s.hpW !== 100) { s.hpW = 100; s.els!.hp.style.width = "100%"; s.els!.gh.style.width = "100%"; s.els!.sh.style.width = "0"; }
    };
    for (const u of this.plan.mine) put(u, `p:${u.uid}`, false);
    if (!benchOnly) for (const u of this.plan.enemy) put(u, `e:${u.uid}`, true);
  }

  private syncBattle(dt: number, seen: Set<string>) {
    const b = this.battle!;
    // thứ tự đối thủ nhảy xuống
    const foes = b.fighters.filter((f) => f.side === 1);
    for (const f of b.fighters) this.safe("unit", () => this.syncFighter(f, b, dt, seen, foes));
  }
  private syncFighter(f: Fighter, b: ArenaBattle, dt: number, seen: Set<string>, foes: Fighter[]) {
    {
      const key = `f:${f.uid}`;
      if (!f.alive && !this.shown.has(key)) return;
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
        if (k > 0.97 && !s.actor.isDead && !(s as any).landed) { (s as any).landed = true; this.fx.dust(p, 8); }
      }
      s.actor.setStun(f.alive && f.stun > b.time);
      this.statusVis(s, f, b, p.x, p.z, tg);
      s.actor.update(dt, { x: p.x, y, z: p.z, yaw: s.yaw, camYaw: 0, moving: moving && f.alive });
      // thanh máu, khiên, năng lượng
      const sh = f.shields.reduce((a, x) => a + (x.until > b.time ? x.amt : 0), 0);
      // thanh máu chỉ trừ khi đòn chạm tới: cộng lại phần sát thương còn đang bay
      const pa = s.pend?.amt ?? 0, pb = s.pend?.abs ?? 0;
      const hpv = Math.min(f.maxHp, Math.max(0, f.hp) + Math.max(0, pa - pb)), shv = sh + pb;
      const tot = Math.max(f.maxHp, hpv + shv);
      // chỉ đụng DOM khi số thay đổi (điện thoại: đổi style mỗi khung rất tốn)
      const hpW = Math.round((hpv / tot) * 200) / 2, shW = Math.round((shv / tot) * 200) / 2;
      const mpW = f.unit.spell.passive ? 100 : Math.round((f.mana / Math.max(1, f.maxMana)) * 50) * 2;
      const E = s.els!;
      if (hpW !== s.hpW) { s.hpW = hpW; E.hp.style.width = `${hpW}%`; E.gh.style.width = `${hpW}%`; E.sh.style.left = `${hpW}%`; }
      if (shW !== s.shW) { s.shW = shW; E.sh.style.width = `${shW}%`; }
      // vạch chia mỗi 300 máu như TFT: tướng trâu nhìn là biết
      // vạch mảnh mỗi 100 máu, vạch đậm mỗi 1000 máu (như TFT): nhìn số vạch là biết tướng trâu hay giòn
      this.setTicks(s, tot);
      if (mpW !== s.mpW) { s.mpW = mpW; E.mp.style.width = `${mpW}%`; }
      const disp = f.alive || pa > 0 || this.time < (s.landT ?? 0) + 0.05 ? "" : "none";
      if (s.hud.style.display !== disp) s.hud.style.display = disp;
      const stun = f.alive && f.stun > b.time;
      if (stun !== s.stunned) { s.stunned = stun; s.hud.classList.toggle("stun", stun); }
      const sig = f.items.join(",");
      if (s.itemSig !== sig) { s.itemSig = sig; E.its.innerHTML = f.items.map((i) => `<img src="${arenaItemURL(i, 2)}" alt="">`).join(""); }
      if (f.alive && f.stun > b.time && Math.random() < dt * 5) this.fx.burstParticles(new THREE.Vector3(p.x, s.actor.height + 0.6, p.z), "lightning", 1, 0.6, 0.4, 0.1, 0.2, 0);
    }
  }

  /** Vạch chia thanh máu: mảnh mỗi 100 máu, đậm mỗi 1000; con quá trâu (boss) thì mảnh mỗi 1000, đậm mỗi 10000. */
  private setTicks(s: Shown, tot: number) {
    const step = tot > 3000 ? 1000 : 100;
    const tkW = Math.round((step / tot) * 10000) / 100;
    if (tkW === s.tkW) return;
    s.tkW = tkW;
    s.hud.style.setProperty("--tk", `${tkW}%`);
    s.hud.style.setProperty("--tk10", `${Math.round((step * 10 / tot) * 10000) / 100}%`);
  }
  private planCache = new Map<string, Fighter | undefined>();
  /** Chỉ số của tướng đang xếp (máu tối đa, năng lượng khởi đầu), nhớ theo tướng + sao + trang bị. */
  private planStats(u: PlanUnit): Fighter | undefined {
    const k = `${u.unitId}|${u.star}|${u.items.join(",")}`;
    if (!this.planCache.has(k)) this.planCache.set(k, ArenaBattle.preview({ units: [{ unitId: u.unitId, star: u.star, x: 3, y: ROWS - 1, items: u.items, ref: 1 }] }, 1));
    return this.planCache.get(k);
  }

  private placeHud() {
    // cỡ một ô trên màn hình: thanh máu, chữ co giãn theo (như TFT)
    const a = this.project(new THREE.Vector3(-HEX / 2, 0, HEX)), b = this.project(new THREE.Vector3(HEX / 2, 0, HEX));
    const u = Math.max(24, Math.round(b.x - a.x));
    if (u !== this.hexPx) { this.hexPx = u; this.hudLayer.style.setProperty("--u", `${u}px`); }
    for (const s of this.shown.values()) {
      if (s.aura) {
        s.aura.visible = s.hud.style.display !== "none" && !s.actor.isDead;
        s.aura.position.set(s.px, 0.05, s.pz);
        (s.aura.material as THREE.MeshBasicMaterial).opacity = 0.4 + Math.sin(this.time * 3) * 0.15;
        if (s.aura.visible && Math.random() < 0.05) this.fx.rise(new THREE.Vector3(s.px, 0.1, s.pz), s.star >= 4 ? "arcane" : "light", 1, 0.5, 1.4, 0.1);
      }
      if (s.hud.style.display === "none") continue;
      // đỉnh đầu + chừa tóc / mũ;
      // cả cụm thanh máu + trang bị nằm trọn PHÍA TRÊN điểm này (translateY(-100%)), không đè lên đầu
      const hTop = s.actor.height * 1.1 + 0.25, lift = this.drag && s.key === `p:${this.drag.uid}` ? 0.9 : 0;
      const c = this.project(new THREE.Vector3(s.px, hTop + 0.3 + lift, s.pz));
      const x = Math.round(c.x), y = Math.round(c.y);
      if (x !== s.lastX || y !== s.lastY) { s.lastX = x; s.lastY = y; s.hud.style.transform = `translate(${x}px, ${y}px) translateY(-100%)`; }
    }
  }

  /** Lưới ô chỉ hiện mờ khi đang cầm tướng (như TFT); ô dưới tay sáng lên. */
  private hilight(dt = 1 / 60) {
    const want = this.drag && !this.battle ? 1 : 0;
    this.gridK += (want - this.gridK) * Math.min(1, dt * 10);
    for (const g of [this.arena.gridMine, this.arena.gridFoe]) {
      const op = this.gridK * (g.userData.max as number);
      (g.material as THREE.MeshBasicMaterial).opacity = op;
      g.visible = op > 0.01;
    }
    const h = this.arena.hover;
    if (this.drag && this.dropHex) { h.visible = true; h.position.copy(hexPos(this.dropHex.x, this.dropHex.y)).setY(0.04); }
    else if (this.drag && this.dropBench >= 0) { h.visible = true; h.position.copy(benchPos(this.dropBench)).setY(0.07); }
    else h.visible = false;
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
      s.els!.its.replaceChildren(img);
      s.itemSig = "car";
      return { s, idx, taken: sl.takenBy !== null };
    });
    this.carousel = { root, slots: list };
  }
  updateCarousel(taken: (number | null)[]) {
    if (!this.carousel) return;
    for (const sl of this.carousel.slots) if (taken[sl.idx] !== null && !sl.taken) { sl.taken = true; this.fx.burstParticles(new THREE.Vector3(sl.s.px, 0.6, sl.s.pz), "light", 12, 1.6); }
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
    // chợ ẩn hết tướng trên sân / hàng chờ (frameCarousel): rời chợ thì hiện lại (trước đây về sân không thấy tướng đâu)
    if (!this.battle) for (const s of this.shown.values()) { s.actor.setVisible(true); s.hud.style.display = ""; }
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
    this.fx.update(dt);
    for (const s of this.shown.values()) if (!s.key.startsWith("c:")) { s.actor.setVisible(false); s.hud.style.display = "none"; }
    this.camera.position.copy(this.camBase); this.camera.lookAt(this.camLook);
    this.renderer.render(this.scene, this.camera);
    this.placeHud();
  }

  // ------------------------------------------------------------ quả cầu chiến lợi phẩm
  private static ORB_COL = [["#c8d2e0", "#8090b0", "physical"], ["#3a9aff", "#1a5aff", "water"], ["#ffc420", "#ff8a00", "light"]] as const;
  private makeOrb(tier: number) {
    const [c1, c2] = TacticsView.ORB_COL[tier] ?? TacticsView.ORB_COL[0];
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.34, 20, 14), new THREE.MeshBasicMaterial({ color: c1 }));
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), new THREE.MeshBasicMaterial({ color: "#ffffff" }));
    glint.position.set(-0.12, 0.14, 0.24);
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 14), new THREE.MeshBasicMaterial({ color: c2, transparent: true, opacity: 0.35, depthWrite: false }));
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.7, 28), new THREE.MeshBasicMaterial({ color: c2, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.72, 16, 10), new THREE.MeshBasicMaterial({ color: c2, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false }));
    g.add(core, glint, shell, halo);
    this.scene.add(g, ring);
    return { g, core, shell, ring };
  }
  private syncOrbs(dt: number) {
    const keep = new Set(this.battle ? [] : this.orbs.map((o) => o.id));
    for (const [id, o] of this.orbMesh) if (!keep.has(id)) { this.scene.remove(o.g, o.ring); this.orbMesh.delete(id); }
    for (const o of this.battle ? [] : this.orbs) {
      let m = this.orbMesh.get(o.id);
      if (!m) { m = { ...this.makeOrb(o.tier), born: this.time + o.id * 0.12 }; this.orbMesh.set(o.id, m); }
      const p = hexPos(o.x, o.y);
      const age = this.time - m.born;
      // rơi xuống, nảy một cái rồi lơ lửng nhấp nhô
      const drop = age < 0 ? 6 : age < 0.45 ? 6 * (1 - age / 0.45) ** 2 : age < 0.7 ? Math.sin(((age - 0.45) / 0.25) * Math.PI) * 0.35 : 0;
      const bob = Math.sin(this.time * 2.6 + o.id) * 0.1;
      m.g.visible = age >= 0;
      m.g.position.set(p.x, 0.95 + drop + bob, p.z);
      const pulse = 1 + Math.sin(this.time * 5 + o.id) * 0.06;
      m.shell.scale.setScalar(pulse);
      m.ring.position.set(p.x, 0.05, p.z);
      m.ring.visible = age >= 0.45;
      m.ring.scale.setScalar(1 + Math.sin(this.time * 3 + o.id) * 0.12);
      if (age >= 0.45 && age - dt < 0.45) this.fx.burstParticles(new THREE.Vector3(p.x, 0.3, p.z), TacticsView.ORB_COL[o.tier]?.[2] ?? "light", 10, 1.6, 0.5, 0.12);
    }
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i];
      f.t += dt / 0.45;
      const k = Math.min(1, f.t), e = k * k;
      f.g.position.lerpVectors(f.from, f.to, e).setY(f.from.y + (f.to.y - f.from.y) * e + Math.sin(k * Math.PI) * 1.4);
      f.g.scale.setScalar(1 - k * 0.6);
      if (k >= 1) { this.fx.burstParticles(f.to, f.el, 14, 2.2, 0.5, 0.14); this.scene.remove(f.g); this.flying.splice(i, 1); }
    }
  }
  /** Quả cầu dưới con trỏ (px trong khung vẽ). */
  orbAt(px: number, py: number): number | null {
    let best: number | null = null, bd = 44;
    for (const [id, m] of this.orbMesh) {
      if (!m.g.visible) continue;
      const c = this.project(m.g.position);
      const d = Math.hypot(c.x - px, c.y - py);
      if (d < bd) { bd = d; best = id; }
    }
    return best;
  }
  /** Nhặt quả cầu: bay về phía hàng chờ rồi nổ sáng. */
  pickOrb(id: number) {
    const m = this.orbMesh.get(id);
    const o = this.orbs.find((x) => x.id === id);
    this.orbs = this.orbs.filter((x) => x.id !== id);
    if (!m) return;
    this.orbMesh.delete(id);
    this.scene.remove(m.ring);
    const el = TacticsView.ORB_COL[o?.tier ?? 0]?.[2] ?? "light";
    this.fx.burstParticles(m.g.position.clone(), el, 12, 2, 0.4, 0.12);
    this.flying.push({ g: m.g, t: 0, from: m.g.position.clone(), to: benchPos(0).setY(1).setX(-BENCH_SP * (BENCH_N / 2 + 0.5)), el });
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
