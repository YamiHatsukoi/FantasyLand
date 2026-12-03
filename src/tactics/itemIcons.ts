/**
 * Pixel icons for arena items (16x16, drawn by src/render/icons.ts): a shape and a palette per
 * item, so the item bench, unit cards and the board show proper pixel art instead of emoji.
 * Emblems use a badge in their trait's colour.
 */
import { ITEMS } from "./engine/items";
import { TRAITS } from "./engine/traits";
import { iconCanvas, type Palette } from "../render/icons";
import { itemArtURL } from "./itemArt";
import { TRAIT_GLYPH } from "./art";

const ART: Record<string, [string, Palette]> = {
  // components
  sword: ["sword", ["#d8dee8", "#8a5a2a", "#ffd84a"]],
  bow: ["bow", ["#b07a3a", "#e8e0c8", "#ff6a4a"]],
  rod: ["wand", ["#7a4ad8", "#8a5a2a", "#b8f0ff"]],
  tear: ["a_tear", ["#4ab0ff", "#ffffff", "#c8f0ff"]],
  vest: ["mail", ["#9aa6b4", "#5a6470", "#ffd84a"]],
  cloak: ["a_cloak", ["#c8d0e0", "#6a7a9a", "#8af0ff"]],
  belt: ["a_belt", ["#c04a3a", "#e8c040", "#ffffff"]],
  glove: ["gloves", ["#5a8a4a", "#3a2a1a", "#ffd84a"]],
  seal: ["a_seal", ["#e8e8f0", "#c8a040", "#ffffff"]],
  // finished
  deathblade: ["a_sword2", ["#3a3a4a", "#a01a2a", "#ff4a4a"]],
  giantslayer: ["crossbow", ["#8a5a2a", "#e8e0c8", "#ff4a3a"]],
  gunblade: ["katana", ["#c8a0ff", "#5a2a8a", "#ff6aa0"]],
  shojin: ["spear", ["#8ad0ff", "#6a4a2a", "#4ab0ff"]],
  edge: ["dagger", ["#4a4a6a", "#1a1a2a", "#a08aff"]],
  bloodthirster: ["sword", ["#ff5a5a", "#5a1a1a", "#ffd84a"]],
  steraks: ["greataxe", ["#c8ccd4", "#7a3a1a", "#ff4a3a"]],
  infinity: ["a_sword2", ["#ffe07a", "#8a5a1a", "#ffffff"]],
  guinsoo: ["hammer", ["#b05ae0", "#6a4a2a", "#ff8af0"]],
  titans: ["shield", ["#8a8a96", "#c8a040", "#ff8a3a"]],
  runaan: ["bow", ["#5ac06a", "#e8f0c8", "#ffffff"]],
  lastwhisper: ["bow", ["#a04ad8", "#e0d0ff", "#ff4a8a"]],
  zz: ["staff", ["#e8c8ff", "#8a6a4a", "#fff07a"]],
  rabadon: ["hat", ["#5a3ab0", "#2a1a5a", "#ffd84a"]],
  archangel: ["staff", ["#ffffff", "#c8a040", "#8ad0ff"]],
  locket: ["amulet", ["#e8c040", "#c8a040", "#ff6a8a"]],
  ionic: ["essence", ["#4a8aff", "#ffffff", "#ffe14a"]],
  morello: ["tome", ["#a02a3a", "#ffd84a", "#ff8a3a"]],
  jeweled: ["gauntlets", ["#c8ccd4", "#4a3a2a", "#ff4ad8"]],
  blue: ["orb", ["#2a7aff", "#c8a040", "#ffffff"]],
  protector: ["shield", ["#4ab0ff", "#e8e8f0", "#ffd84a"]],
  adaptive: ["helm", ["#8ad0ff", "#3a5a8a", "#ffffff"]],
  redemption: ["a_heart", ["#ff8ac0", "#ffffff", "#fff07a"]],
  hand: ["fist", ["#e8c040", "#a04a2a", "#ffffff"]],
  bramble: ["plate", ["#5a8a4a", "#2a4a1a", "#c8ff8a"]],
  gargoyle: ["helmet", ["#7a7a86", "#a0a0ac", "#ff4a4a"]],
  sunfire: ["robe", ["#ff6a2a", "#ffd84a", "#ffffff"]],
  spiked: ["mail", ["#6a6a7a", "#c8ccd4", "#ff4a4a"]],
  dragonclaw: ["claw", ["#4ac08a", "#2a5a3a", "#ffffff"]],
  crownguard: ["a_cloak", ["#8a5ad8", "#e8c040", "#ffffff"]],
  quicksilver: ["glass", ["#d8e4f0", "#ffffff", "#8af0ff"]],
  warmog: ["a_heart", ["#e02a3a", "#ffffff", "#ffd84a"]],
  redbuff: ["essence", ["#ff3a2a", "#ffffff", "#ffd84a"]],
  thief: ["sac", ["#8a6a3a", "#3a2a1a", "#ffd84a"]],
  pan: ["a_seal", ["#3a3a44", "#8a6a4a", "#c8c8d0"]],
  voidstaff: ["staff", ["#6a3ab0", "#2a1a5a", "#e08aff"]],
  kraken: ["spear", ["#3a8ab0", "#1a3a5a", "#8af0ff"]],
  nashor: ["dagger", ["#8a3ad8", "#3a2a1a", "#ffd84a"]],
  spirit: ["a_heart", ["#8ae0c8", "#ffffff", "#2a8a6a"]],
  steadfast: ["shield", ["#c84a4a", "#e8e8f0", "#ffd84a"]],
  evenshroud: ["a_cloak", ["#d8d0b0", "#8a7a5a", "#ff6a4a"]],
  strikers: ["hammer", ["#c8ccd4", "#5a3a2a", "#ffb040"]],
  cape: ["a_cloak", ["#e8c040", "#4a3a8a", "#ffffff"]],
  tshield: ["shield", ["#e8c040", "#3a3a44", "#ffffff"]],
  reforge: ["hammer", ["#ff8a3a", "#5a5a66", "#fff07a"]],
  rapidfire: ["crossbow", ["#ff6a2a", "#3a2a1a", "#fff07a"]],
  statikk: ["dagger", ["#ffe14a", "#4a3a8a", "#8af0ff"]],
  infinityforce: ["orb", ["#ff8af0", "#8ad8ff", "#fff07a"]],
  hydra: ["greataxe", ["#4ac08a", "#2a3a2a", "#c8ff8a"]],
  deathsdefiance: ["a_sword2", ["#2a2a3a", "#c8a040", "#ff4a4a"]],
  lightshield: ["shield", ["#e8eef8", "#4a8aff", "#ffd84a"]],
  // special
  magnet: ["a_magnet", ["#e03a3a", "#d8dee8", "#8af0ff"]],
  crown: ["a_crown", ["#ffd84a", "#4ab0ff", "#ff4a6a"]],
  dup3: ["a_copier", ["#9aa6b4", "#4a9aff", "#ffffff"]],
  dup5: ["a_copier", ["#ffc83a", "#c060ff", "#fff4b0"]],
};

function art(id: string): [string, Palette] {
  const hit = ART[id];
  if (hit) return hit;
  const it = ITEMS[id];
  if (it?.trait) {
    const c = TRAITS[it.trait]?.color ?? "#c8ccd4";
    return ["a_emblem", ["#e8e8f0", c, "#ffffff"]];
  }
  return ["orb", ["#9aa4b0", "#ffffff", "#ffffff"]];
}

/** Hình món đồ (SVG vẽ tay, xem itemArt.ts); `scale` giữ lại cho tương thích, không còn dùng. */
export const arenaItemURL = (id: string, _scale = 2) => {
  const t = ITEMS[id]?.trait;
  return itemArtURL(id, t ? { color: TRAITS[t]?.color ?? "#c8ccd4", glyph: TRAIT_GLYPH[t] ?? "hexgem" } : undefined);
};
/** (cũ) icon pixel trên canvas. */
export const arenaItemCanvas = (id: string, scale = 1) => { const [s, p] = art(id); return iconCanvas(s, p, scale); };
