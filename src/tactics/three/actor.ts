/**
 * Nhân vật trên sân Tactics Fantasy: bộ xương 3D + mảnh sprite pixel billboard 8 góc (kiểu EthrA),
 * dùng nguyên bộ dựng nhân vật của 100-Dungeons (src/tactics/hd2d: chargen / charrig / anims).
 * Animation = xoay xương theo keyframe (đánh, tung chiêu, trúng đòn, gục, ăn mừng); thú và
 * golem là sprite 8 góc đổi khung (sói, thạch nhân, phượng hoàng).
 *
 * Actor là lớp bọc chung: view chỉ cần đặt vị trí / hướng và gọi attack(), cast(), hurt(), die()…
 */
import * as THREE from "three";
import { blobGeo, blobMat } from "./blob";
import "../hd2d/chargen.js";
import "../hd2d/anims.js";
import "../hd2d/anims-tf.js";
import "../hd2d/charrig.js";
import type { Look, Weapon } from "../look";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
declare global {
  interface Window { HD2DCharGen: Any; HD2DRig: Any; HD2DAnims: Any; HD2DCombat: Any; HD2DTrees: Any }
}
const G = () => window.HD2DCharGen;

// ------------------------------------------------------------ màu: một màu gốc → dải 5 sắc độ
function hexToRgb(h: string): [number, number, number] {
  const n = parseInt(h.replace("#", "").padEnd(6, "0").slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const toHex = (c: number[]) => "#" + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
/** Sáng nhất → tối nhất, tối nhất nghiêng về tím than như pixel art (không đen tuyền). */
export function ramp(hex: string): string[] {
  const [r, g, b] = hexToRgb(hex);
  const mix = (t: number, to: number[]) => [r + (to[0] - r) * t, g + (to[1] - g) * t, b + (to[2] - b) * t];
  return [toHex(mix(0.55, [255, 252, 240])), toHex(mix(0.22, [255, 248, 230])), toHex([r, g, b]), toHex(mix(0.4, [30, 22, 44])), toHex(mix(0.72, [16, 10, 24]))];
}

// ------------------------------------------------------------ ngoại hình → tuỳ chọn của bộ dựng
const HAIR: Record<string, [string, string]> = { // [nam, nữ]
  short: ["short", "bob"], spiky: ["spiky", "animeMessy"], long: ["longLocks", "long"], pony: ["ponyWarrior", "ponytail"], bun: ["topknot", "bunHigh"],
  bald: ["bald", "bald"], twin: ["twinHigh", "twinHigh"], mohawk: ["mohawk", "mohawk"],
};
const WEAPON: Record<Weapon, string | null> = {
  sword: "sword", greatsword: "greatsword", axe: "axe", hammer: "greataxe", spear: "spear", trident: "spear", bow: "bow", crossbow: "crossbow",
  gun: "crossbow", cannon: "crossbow", staff: "staff", wand: "wand", orb: "wand", dagger: "dagger", daggers: "dagger", scythe: "greataxe",
  katana: "katana", fists: null, lute: "wand", flask: "wand", book: "wand", wrench: "axe", claws: null, fan: "wand", none: null,
};
const HEAD: Record<string, string | undefined> = {
  helm: "helm", helmHorn: "helm", kabuto: "helm", hood: "hood", wizard: "wizardHat", crown: "kingCrown", mitre: "kingCrown", bandana: "ninjaMask",
  mask: "ninjaMask", skull: "helm", hat: "bardHat", circlet: "circlet", veil: "circlet", goggles: "leatherCap", none: undefined,
};

/** Kiểu sinh vật vẽ bằng sprite khung (không phải người). */
type BeastKind = "wolf" | "golem" | "phoenix";
const BEAST_OF: Partial<Record<Look["body"], BeastKind>> = { wolf: "wolf", golem: "golem", robot: "golem", turret: "golem", dragon: "phoenix" };
/** Sinh vật vẽ bằng sprite khung (không dựng atlas người). */
export const isBeast = (look: Look) => !!BEAST_OF[look.body];
const BEAST: Record<BeastKind, { run: string[]; idle: string; atk: string[]; step: number; atkT: number; fly?: string[]; h: number }> = {
  wolf: { run: ["wolf_run0", "wolf_run1", "wolf_run2", "wolf_run3"], idle: "wolf_idle", atk: ["wolf_bite"], step: 0.09, atkT: 0.3, h: 0.9 },
  golem: { run: ["golem_walk0", "golem_idle", "golem_walk1", "golem_idle"], idle: "golem_idle", atk: ["golem_raise", "golem_slam"], step: 0.16, atkT: 0.55, h: 1.9 },
  phoenix: { run: ["phx_fly0", "phx_fly1", "phx_fly2", "phx_fly1"], idle: "phx_fly1", atk: ["phx_shoot"], step: 0.09, atkT: 0.3, fly: ["phx_fly0", "phx_fly1", "phx_fly2", "phx_fly1"], h: 1.2 },
};

/** Nhân vật to hơn người thật một chút cho vừa ô lục giác. */
export const UNIT_SCALE = 1.12;
/** Ngả nhân vật về phía camera (rad): camera TFT nhìn chếch từ trên cao, đứng thẳng thì sprite trông bẹt. */
export const LEAN = 0.4;
/** Độ ngả đang dùng: sân đấu nhìn từ trên xuống → ngả LEAN; sảnh (máy quay ngang tầm) → gần như đứng thẳng. */
export const lean = { now: LEAN };

export interface RigOpts { opts: Record<string, unknown>; colors: Record<string, string[]>; stance: string | null; cls: string; scale: number; shield: boolean; wep: string }

/** Tuỳ chọn dựng nhân vật người từ ngoại hình tướng. */
export function rigOptsOf(L: Look): RigOpts {
  const fem = !!L.fem;
  const goblin = L.body === "goblin", skel = L.body === "skeleton";
  const robe = !!L.robe, armor = L.armor ?? 0;
  const gear: Record<string, unknown> = {};
  gear.body = robe ? "robe" : armor >= 2 ? "plate" : armor === 1 ? (L.weapon === "bow" || L.weapon === "crossbow" ? "leatherArmor" : "chainmail") : goblin ? "ragShirt" : "tunic";
  gear.legs = robe ? "pants" : armor >= 2 ? "plateLegs" : goblin ? "loincloth" : fem && !armor ? "skirt" : armor ? "leatherPants" : "pants";
  if (armor >= 2) gear.hands = "gauntlets"; else if (armor === 1 || L.weapon === "fists" || L.weapon === "claws") gear.hands = "bracers";
  gear.feet = armor >= 2 ? "ironBoots" : goblin ? "" : "boots";
  if (!gear.feet) delete gear.feet;
  const head = HEAD[L.head ?? "none"];
  if (head) gear.head = head;
  if (L.glow && (robe || L.weapon === "staff" || L.weapon === "orb")) gear.neck = "amulet";
  const weapon = WEAPON[L.weapon];
  const cls = weapon ? (G().WEAPONS[weapon]?.cls ?? "unarmed") : L.weapon === "fists" ? "monk" : "unarmed";
  const offhand = L.off === "shield" ? ((armor >= 2) ? "shield_iron" : "shield_wood") : L.weapon === "daggers" ? "dagger_l" : null;
  const hs = L.hairStyle ?? (skel || L.body === "golem" ? "bald" : "short");
  const opts: Record<string, unknown> = {
    body: goblin ? "child" : fem ? "female" : "male",
    ears: goblin ? "goblin" : L.ears ? (L.body === "big" ? "wolf" : "elf") : "human",
    hair: skel ? "bald" : HAIR[hs]?.[fem ? 1 : 0] ?? "short",
    beard: L.beard ? (L.hair === L.beard && (L.hair ?? "").startsWith("#e") ? "long" : "full") : "none",
    eyes: goblin || L.body === "big" ? "sharp" : fem ? "anime" : "round",
    gear, weapon, offhand,
    ...(skel ? { skeleton: true } : {}),
  };
  // thiết kế riêng của từng tướng
  const R = L.rig;
  if (R) {
    if (R.hair && !skel) opts.hair = R.hair;
    if (R.eyes) opts.eyes = R.eyes;
    if (R.beard) opts.beard = R.beard;
    if (R.ears) opts.ears = R.ears;
    if (R.scar) opts.scar = true;
    if (R.mouth) opts.mouth = R.mouth;
    if (R.gear) for (const [k, v] of Object.entries(R.gear)) { if (v === null) delete gear[k]; else gear[k] = v; }
  }
  const skin = skel ? "#ece6d2" : L.skin ?? "#eac2a0";
  const colors: Record<string, string[]> = {
    skin: ramp(skin),
    hair: ramp(L.hair ?? "#3a2a1a"),
    eye: ramp(L.glow ?? (skel ? "#ff4a3a" : "#5a6ad8")),
    cloth1: ramp(L.cloth), cloth2: ramp(L.cloth2), cloth3: ramp(L.trim ?? L.cloth2),
    hatc: ramp(head === "helm" || head === "kingCrown" ? (armor >= 2 ? "#c8ccd8" : L.trim ?? L.cloth) : L.cloth),
    ...(L.metal ? { metal: ramp(L.metal) } : {}),
    gear: ramp(L.cloth2), gem: ramp(L.glow ?? L.trim ?? "#6ae0c8"), feetc: ramp(armor >= 2 ? "#9aa0b0" : "#7a5a3a"),
  };
  const scale = UNIT_SCALE * (L.scale ?? 1) * (L.body === "big" ? 1.12 : goblin ? 1.05 : 1);
  return { opts, colors, stance: cls === "unarmed" || cls === "monk" ? null : cls, cls, scale, shield: L.off === "shield", wep: L.weapon ?? "none" };
}

/** Dáng đứng chờ theo vai trò + vũ khí (xem idlePose trong hd2d/charrig.js). */
function idleKind(role: string | undefined, cls: string, shield: boolean, id?: string): string {
  if (id === "du_ca") return "bard";
  if (cls === "monk" || cls === "unarmed") return role === "support" ? "support" : role === "mage" ? "mage" : "brawler";
  if (role === "tank" || shield) return shield ? "tank" : cls === "sword2h" ? "heavy" : "warrior";
  if (role === "assassin") return "assassin";
  if (cls === "bow") return "archer";
  if (cls === "xbow") return "gunner";
  if (cls === "staff") return "mage";
  if (cls === "wand") return "caster";
  if (cls === "spear") return "spear";
  if (cls === "sword2h") return "heavy";
  if (role === "support") return "support";
  return "warrior";
}
/** Động tác vặt khi đứng chờ, riêng từng kiểu (anims.js + anims-tf.js). */
const FIDGET: Record<string, string[]> = {
  warrior: ["twirl", "stretch"], heavy: ["plant", "stretch"], tank: ["plant", "gesture"], assassin: ["flip", "twirl"], archer: ["scan", "stretch"],
  gunner: ["scan", "gesture"], mage: ["plant", "spell"], caster: ["twirl", "spell"], support: ["pray", "gesture"], bard: ["cheer", "lt1"], brawler: ["flex", "stretch"], spear: ["twirl", "plant"],
};
/** Bộ đòn đánh riêng theo vũ khí (tên vũ khí trong Look). */
const WEAPON_COMBO: Record<string, string[]> = {
  dagger: ["dg1", "dg2", "dg3"], daggers: ["dg1", "dg2", "dg3"], claws: ["cl1", "cl2"],
  axe: ["hm1", "hm2"], hammer: ["hm1", "hm2"], wrench: ["hm2", "hm1"], katana: ["kt1", "kt2"], scythe: ["sc1"],
  gun: ["gn1"], crossbow: ["gn1"], cannon: ["gn1"], book: ["bk1"], orb: ["orb1"], flask: ["fl1"], fan: ["fan1"], lute: ["lt1"],
  fists: ["u1", "u2", "k1", "u3"],
};

// ------------------------------------------------------------ một nhân vật trên sân
export interface ActorState { x: number; y: number; z: number; yaw: number; camYaw: number; moving: boolean }

export class Actor {
  /** Chiều cao để đặt thanh máu. */
  height = 1.7;
  private rig: Any = null;
  private quad: Any = null;
  private beast: (typeof BEAST)[BeastKind] | null = null;
  private ro: RigOpts | null = null;
  private combo = 0;
  private atkT = 0;
  private walk = 0;
  private t = 0;
  private dead = false;
  private stunned = false;
  private aimT = 0; // cung: độ căng dây khi đang bắn
  private scale = 1;
  readonly group = new THREE.Group(); // gốc dùng cho bóng tròn / hiệu ứng bám theo
  private lastPos = new THREE.Vector3();
  private blob: THREE.Mesh;

  /** Kiểu dáng đứng chờ (charrig idlePose) + nhịp lệch riêng từng tướng để không đồng loạt. */
  private pose = "warrior";
  private seed = Math.random() * 100;
  private fidgetT = 4 + Math.random() * 6;
  constructor(private scene: THREE.Scene, camera: THREE.Camera, look: Look, props: Any, info?: { role?: string; id?: string }) {
    const bk = BEAST_OF[look.body];
    scene.add(this.group);
    // bóng giả dưới chân (không dùng shadow map)
    this.blob = new THREE.Mesh(blobGeo(0.42), blobMat());
    this.group.add(this.blob);
    if (bk) {
      this.beast = BEAST[bk];
      const pal: Record<string, string[]> = { slime: ramp(look.skin ?? look.cloth), hair: ramp(look.cloth2), gem: ramp(look.glow ?? "#ffd27a") };
      this.quad = props.quad(this.beast.idle, { colors: pal });
      scene.add(this.quad.mesh);
      this.scale = UNIT_SCALE * (look.scale ?? 1) * (bk === "golem" ? (look.body === "turret" ? 0.55 : look.body === "robot" ? 0.7 : 0.75) : bk === "phoenix" ? 1.2 : 1);
      this.height = this.beast.h * this.scale;
      return;
    }
    this.ro = rigOptsOf(look);
    this.rig = window.HD2DRig.create(THREE, { scene, camera, PPU: 32, anims: window.HD2DAnims });
    this.rig.setAppearance(this.ro.opts);
    this.rig.setColors(this.ro.colors);
    this.scale = this.ro.scale;
    this.pose = idleKind(info?.role, this.ro.cls, this.ro.shield, info?.id);
    const d = this.rig.dims;
    this.height = (d.hipsY + d.torsoH + d.headR * 2.1) * this.scale;
  }

  /** Cỡ theo số sao, như TFT: tướng nhiều sao to hẳn ra (1 / 1,15 / 1,3 / 1,42). */
  private starK = 1;
  private baseH = 0;
  setStar(star: number) {
    if (!this.baseH) this.baseH = this.height;
    this.starK = [1, 1, 1.15, 1.3, 1.42][Math.max(1, Math.min(4, star))];
    this.height = this.baseH * this.starK;
  }
  /** Lớp vũ khí (để view chọn kiểu đạn: cung, phép…). */
  get weaponClass(): string { return this.ro?.cls ?? "beast"; }

  update(dt: number, s: ActorState) {
    this.t += dt;
    this.atkT = Math.max(0, this.atkT - dt);
    this.aimT = Math.max(0, this.aimT - dt);
    const pos = new THREE.Vector3(s.x, s.y, s.z);
    this.walk += pos.distanceTo(this.lastPos);
    this.lastPos.copy(pos);
    this.group.position.copy(pos);
    // bóng to theo cỡ tướng, nhạt dần rồi tắt khi gục
    this.blob.scale.setScalar(this.scale * this.starK * (this.beast?.fly ? 0.7 : 1) / 1.12);
    this.blob.visible = !this.dead || this.deadT < 0.9;
    if (this.quad) {
      const B = this.beast!;
      let name: string;
      // atkT có thể lớn hơn B.atkT (tung chiêu kéo dài ×1,4): kẹp chỉ số khung vào [0, n−1], không thì khung undefined → văng lỗi, đứng trận
      if (this.atkT > 0) name = B.atk[Math.max(0, Math.min(B.atk.length - 1, Math.floor((1 - Math.min(1, this.atkT / B.atkT)) * B.atk.length)))];
      else if (B.fly) name = B.fly[Math.floor(this.t * 10) % B.fly.length];
      else name = s.moving ? B.run[Math.floor(this.walk / B.step) % B.run.length] : B.idle;
      const rel = Math.atan2(Math.sin(s.yaw - s.camYaw), Math.cos(s.yaw - s.camYaw));
      const k = ((Math.round(rel / (Math.PI / 4)) % 8) + 8) % 8;
      this.quad.set(name, k);
      const fly = B.fly ? 0.45 + Math.sin(this.t * 3) * 0.08 : 0;
      const sink = this.dead ? Math.min(1, this.deadT) : 0;
      this.quad.mesh.position.set(s.x, s.y + fly - sink * 0.3, s.z);
      this.quad.mesh.rotation.set(this.dead ? -sink * 1.2 : -lean.now, s.camYaw, 0);
      this.quad.mesh.scale.setScalar(this.scale * this.starK * (this.dead ? 1 - sink * 0.3 : 1));
      if (this.dead) { this.deadT += dt; this.setFade(Math.max(0, 1 - (this.deadT - 0.4) * 1.6)); }
      return;
    }
    const r = this.ro!;
    const aim = r.cls === "bow" && this.aimT > 0 ? { dir: new THREE.Vector3(Math.sin(s.yaw), -0.05, Math.cos(s.yaw)), draw: Math.min(1, (0.5 - this.aimT) / 0.35) } : null;
    // đặt cỡ TRƯỚC khi cập nhật: rig đọc cỡ gốc để phóng các mảnh sprite theo xương
    this.rig.root.scale.setScalar(this.scale * this.starK);
    this.rig.update(dt, {
      position: pos, yaw: s.yaw, camYaw: s.camYaw, moving: s.moving && !this.dead && !this.stunned, run: s.moving, speed: s.moving ? 3.4 : 0,
      idlePose: this.dead ? null : this.pose, idleSeed: this.seed,
      lean: this.dead ? 0 : lean.now, armed: !!r.stance, stance: r.stance, shield: r.shield, block: 0, aim, grip2: (r.opts.weapon && G().WEAPONS[r.opts.weapon as string]?.grip2) || null,
    });
    if (this.dead) { this.deadT += dt; if (this.deadT > 1.1) this.setFade(Math.max(0, 1 - (this.deadT - 1.1) * 1.4)); }
    // thỉnh thoảng một động tác vặt khi đứng chờ lâu (vươn vai, ra hiệu, xoay vũ khí) — đánh / bị đánh thì đếm lại
    if (!this.dead && !s.moving && !this.stunned && !this.rig.action) {
      this.fidgetT -= dt;
      if (this.fidgetT <= 0) {
        this.fidgetT = 7 + Math.random() * 9;
        const pick = FIDGET[this.pose] ?? ["gesture"];
        this.rig.play(pick[Math.floor(Math.random() * pick.length)], { speed: 0.9 + Math.random() * 0.2 });
      }
    } else if (this.rig.action) this.fidgetT = Math.max(this.fidgetT, 3);
  }
  private deadT = 0;

  /** Đòn đánh thường; trả về thời điểm (giây) đòn chạm tới mục tiêu. */
  attack(speed = 1): number {
    if (this.dead) return 0;
    if (this.quad) { this.atkT = this.beast!.atkT / Math.max(0.6, speed); return this.atkT * 0.6; }
    const r = this.ro!;
    if (r.cls === "bow") { this.aimT = 0.5 / Math.max(0.7, speed); setTimeout(() => this.rig?.play("bow_release", { speed: 1.4 }), 380 / Math.max(0.7, speed)); return 0.4 / Math.max(0.7, speed); }
    const C = window.HD2DCombat?.classes?.[r.cls] ?? window.HD2DCombat?.classes?.unarmed;
    // đòn riêng theo vũ khí cụ thể (anims-tf.js); còn lại dùng bộ đòn theo lớp vũ khí
    const list: string[] = (WEAPON_COMBO[r.wep] ?? C?.combo ?? ["u1"]).filter((n: string) => window.HD2DAnims[n]);
    if (!list.length) list.push("u1");
    const name = list[this.combo++ % list.length];
    const def = window.HD2DAnims[name];
    const sp = Math.max(1, Math.min(2.2, ((def?.dur ?? 0.5) / 0.55) * speed));
    this.rig.play(name, { speed: sp });
    const hitAt = def?.hit ? def.hit[0] : def?.castAt ?? 0.2;
    return hitAt / sp;
  }
  /** Tung chiêu. */
  /** Tung chiêu; trả về số giây tới lúc chiêu "ra tay" (đòn chạm / phép bung ra) để FX và sát thương khớp. */
  cast(fx?: { k: string; w?: string; o: Record<string, string> }[]): number {
    if (this.dead) return 0;
    if (this.quad) { this.atkT = this.beast!.atkT * 1.4; return this.atkT * 0.55; }
    const clip = this.castClip(fx ?? []);
    const sp = 1.1;
    this.rig.play(clip, { speed: sp });
    this.flash("#ffffff", 0.5, 3);
    const def = window.HD2DAnims[clip];
    const at = def?.hit ? def.hit[0] : def?.castAt ?? (def?.dur ?? 0.5) * 0.45;
    return Math.max(0.12, Math.min(0.55, at / sp));
  }
  /** Tên vũ khí (theo Look) hoặc loại thú — view chọn kiểu đạn. */
  get weaponName(): string { return this.ro?.wep ?? (this.beast === BEAST.phoenix ? "phoenix" : this.beast === BEAST.golem ? "golem" : "beast"); }
  /** Động tác tung chiêu theo hiệu ứng chính: chém mạnh bằng vũ khí, cầu nguyện khi hồi máu / che chắn, dậm khiên khi khiêu khích… */
  private castClip(fx: { k: string; w?: string; o: Record<string, string> }[]): string {
    const r = this.ro!, ks = new Set(fx.map((e) => e.k)), has = (k: string) => ks.has(k);
    const A = window.HD2DAnims, ok = (n: string) => (A[n] ? n : "spell");
    const combo = WEAPON_COMBO[r.wep] ?? window.HD2DCombat?.classes?.[r.cls]?.combo ?? [];
    const heavy = combo[combo.length - 1];
    // đánh quanh mình (chém xoáy, dậm đất quanh người): xoay tròn tại chỗ
    if (fx.some((e) => e.k === "dmg" && (e.w ?? "").startsWith("me") && (e.o.fx === "ring" || e.o.fx === "slash")) && r.cls !== "staff" && r.cls !== "wand") return ok("spin");
    if (has("summon") || has("revive")) return ok("raise");
    if (has("protect") || (has("heal") && !has("dmg"))) return ok("pray");
    if (has("front") || has("taunt")) return ok("plant");
    if (has("transform") || (has("stack") && !has("dmg"))) return ok("flex");
    if (has("leap") || has("blink") || has("dash")) return heavy && A[heavy] ? heavy : ok("roll");
    if (has("empower")) return ok("twirl");
    const d = fx.find((e) => e.k === "dmg");
    if (d && (d.o.fx === "slash" || d.o.fx === "ring") && heavy && A[heavy] && !["wand", "staff"].includes(r.cls)) return heavy;
    if (["gun", "crossbow", "cannon"].includes(r.wep)) return "gn1";
    if (r.cls === "bow") return "bow_release";
    if (d && (d.o.fx === "meteor" || fx.some((e) => e.k === "zone"))) return ok("raise");
    return r.cls === "staff" ? "st1" : r.cls === "wand" ? "w1" : "spell";
  }
  hurt(big: boolean) {
    if (this.dead) return;
    this.flash("#ff4030", big ? 0.85 : 0.55, 7);
    if (big && this.rig && !this.rig.action) this.rig.play("hurt", { speed: 1.4 });
  }
  flash(hex: string, amount: number, decay = 6) {
    if (this.rig) this.rig.flash(hex, amount, decay);
    else if (this.quad) { const c = new THREE.Color(hex); this.quad.flash.set(c.r, c.g, c.b, amount); setTimeout(() => this.quad?.flash.set(c.r, c.g, c.b, 0), 120); }
  }
  setStun(on: boolean) {
    if (on === this.stunned) return;
    this.stunned = on;
    if (this.rig && on && !this.dead) this.rig.play("dizzy", { speed: 1 });
  }
  die() {
    if (this.dead) return;
    this.dead = true;
    this.deadT = 0;
    if (this.rig) this.rig.play("die_blown", { speed: 1.2 });
  }
  revive() {
    this.dead = false;
    this.deadT = 0;
    this.setFade(1);
    if (this.rig) this.rig.stop();
  }
  cheer() { if (this.rig && !this.dead) this.rig.play("cheer", { speed: 1 }); }
  get isDead() { return this.dead; }
  setFade(a: number) {
    if (this.rig) this.rig.setFade(a);
    else if (this.quad?.material.userData.fade) this.quad.material.userData.fade.value = a;
  }
  setVisible(v: boolean) {
    this.group.visible = v;
    if (this.rig) this.rig.setVisible(v);
    if (this.quad) this.quad.mesh.visible = v;
  }
  /** Đầu mũi vũ khí (để bắn đạn ra từ đó). */
  muzzle(out: THREE.Vector3): THREE.Vector3 {
    out.copy(this.group.position);
    out.y += this.height * 0.6;
    return out;
  }
  dispose() {
    this.scene.remove(this.group);
    this.blob.geometry.dispose();
    if (this.quad) { this.scene.remove(this.quad.mesh); this.quad.material.dispose(); }
    if (this.rig) { this.rig.setVisible(false); this.scene.remove(this.rig.root); this.rig.dispose?.(); }
  }
}
