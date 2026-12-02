/**
 * Tactics Fantasy (auto-battler kiểu Teamfight Tactics): kiểu dữ liệu chung.
 * 60 tướng, mỗi tướng là một lớp nhân vật (Chiến Binh, Pháp Sư, Mục Sư…) với một chiêu đặc trưng;
 * một trận gồm 8 người chơi (bạn và 7 máy) mua, ghép, xếp tướng rồi để tướng tự đánh.
 */
import type { Look } from "../look";
import type { Element } from "../../combat/types";
import type { Fx } from "./spells";

export type Cost = 1 | 2 | 3 | 4 | 5;
export type Star = 1 | 2 | 3 | 4;
export type Role = "tank" | "brute" | "assassin" | "marksman" | "mage" | "support";
export type Kind = "beast" | "flyer" | "spirit" | "undead" | "construct" | "humanoid" | "plant";

/** Stats at one star. Attack speed is attacks per second; range is in hexes. */
export interface UnitStats {
  hp: number;
  ad: number;
  ap: number; // ability power, 100 = spells at face value
  armor: number;
  mr: number;
  as: number;
  range: number;
  mana: number; // to cast
  startMana: number;
  crit: number; // chance 0..1
}

export type Debuff = "stun" | "burn" | "poison" | "bleed" | "chill" | "shred" | "weaken" | "blind" | "silence" | "mark";

/**
 * A unit's spell: a list of effects (see src/arena/spells.ts for the little language). Ordinary
 * units use one of 200 base spells in one of three variants; bosses each have an ultimate.
 */
export interface SpellDef {
  id: string;
  name: string;
  icon: string;
  el: Element;
  physical: boolean; // scales with attack damage (else spell power) and, unless trueDmg, is reduced by armor
  /** Deals true damage by default (ignores armor and magic resist). */
  trueDmg?: boolean;
  /** The unit's own twist on its spell (see TWISTS in spells.ts). */
  twist?: string;
  /** How many of the last effects in `fx` belong to the twist. */
  twistFx?: number;
  fx: Fx[];
  ult?: boolean; // a boss's ultimate
  base: string; // base spell id
  variant: number; // 1 strong, 2 elemental, 3 wide (0 for ultimates)
  /** Set for passives: what sets it off (attack, attack3, kill, hurt50, start, second3, struck5). */
  passive?: string;
  /** Tên vật được triệu hồi (cho mô tả). */
  summonName?: string;
  desc: string;
}

export interface ArenaUnit {
  id: string;
  name: string;
  /** Lời giới thiệu ngắn về lớp nhân vật. */
  lore: string;
  /** Hình 3D: dáng người, vũ khí, màu áo… (src/tactics/look.ts). */
  look: Look;
  /** Quái của vòng đánh quái / vật được triệu hồi: không bán trong cửa hàng. */
  creature?: boolean;
  /** Vật mà chiêu "summon" của tướng này gọi ra. */
  summon?: string;
  cost: Cost;
  role: Role;
  origin: Element; // its home floor's element
  traits: string[]; // tộc + hệ
  stats: UnitStats;
  spell: SpellDef;
  boss: boolean;
}
