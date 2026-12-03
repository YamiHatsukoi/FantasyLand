/**
 * Ngoại hình 3D của một tướng: dữ liệu thuần (không phụ thuộc three.js) để engine và bảng
 * tướng dùng chung; src/tactics/three/models.ts dựng hình từ đây.
 */
export type Weapon =
  | "sword" | "greatsword" | "axe" | "hammer" | "spear" | "trident" | "bow" | "crossbow" | "gun" | "cannon"
  | "staff" | "wand" | "orb" | "dagger" | "daggers" | "scythe" | "katana" | "fists" | "lute" | "flask"
  | "book" | "wrench" | "claws" | "fan" | "none";

export type Body = "human" | "big" | "wolf" | "golem" | "goblin" | "dragon" | "turret" | "skeleton" | "robot";

export type Head =
  | "none" | "helm" | "helmHorn" | "hood" | "wizard" | "crown" | "mitre" | "bandana" | "kabuto"
  | "skull" | "hat" | "circlet" | "mask" | "veil" | "goggles";

export type HairStyle = "short" | "spiky" | "long" | "pony" | "bun" | "bald" | "twin" | "mohawk";

export interface Look {
  body: Body;
  fem?: boolean;
  skin?: string;
  hair?: string;
  hairStyle?: HairStyle;
  /** Áo chính, áo phụ, viền. */
  cloth: string;
  cloth2: string;
  trim?: string;
  /** 0 áo vải, 1 giáp nhẹ, 2 giáp nặng. */
  armor?: 0 | 1 | 2;
  /** Màu kim loại của giáp (mỗi tướng mặc giáp một màu riêng để dễ nhận ra). */
  metal?: string;
  head?: Head;
  weapon: Weapon;
  off?: "shield" | "book" | "orb" | "dagger" | "none";
  cape?: string;
  /** Mặc áo choàng dài (pháp sư, mục sư). */
  robe?: boolean;
  /** Màu phát sáng của vũ khí / phép. */
  glow?: string;
  ears?: boolean;
  beard?: string;
  wings?: string;
  /** Hệ số kích thước (1 = người thường). */
  scale?: number;
}
