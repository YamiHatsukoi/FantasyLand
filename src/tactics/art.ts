/**
 * Hình đại diện vẽ riêng cho giao diện (thay emoji): tộc hệ, chiêu, Lõi, huy hiệu rank, avatar.
 */
import { AUGMENTS, type Augment } from "./engine/augments";
import { arenaUnits } from "./engine/units";
import { tierOf, TIERS } from "./engine/rank";
import type { SpellDef } from "./engine/types";
import { glyph } from "./glyphs";
import { hashString } from "../core/rng";

export const TRAIT_GLYPH: Record<string, string> = {
  t_hoa: "fire", t_bang: "frost", t_thuy: "wave", t_tho: "mountain", t_phong: "wind", t_doc: "poison", t_loi: "bolt", t_quang: "sun", t_am: "moon", t_huyen: "eye",
  h_chienbinh: "fist", h_hove: "shield", h_satthu: "dagger", h_xathu: "bow", h_phapsu: "tome", h_thanhchuc: "holy", h_tulinh: "skull", h_cogioi: "cog",
  h_hoangda: "paw", h_kiemkhach: "blades", h_duca: "note",
};
export const traitGlyph = (id: string, cls = "") => glyph(TRAIT_GLYPH[id] ?? "hexgem", cls);

/** Tên biểu tượng của từng hiệu ứng chiêu (theo thứ tự ưu tiên làm hình chính). */
function fxGlyphs(sp: SpellDef): string[] {
  const out: string[] = [];
  const add = (g: string) => { if (!out.includes(g)) out.push(g); };
  const ks = new Set(sp.fx.map((e) => e.k));
  for (const [k, g] of [["summon", "summon"], ["revive", "holy"], ["transform", "fang"], ["protect", "hands"], ["front", "ward"], ["taunt", "horn"],
    ["empower", "dagger"], ["sunder", "crack"], ["leap", "leap"], ["stealth", "cloak"], ["zone", "zone"], ["chain", "chain"], ["multi", "arrows"], ["exec", "skull"]] as const)
    if (ks.has(k)) add(g);
  for (const e of sp.fx) {
    switch (e.k) {
      case "dmg": add(({ meteor: "meteor", ring: "burst", slash: "slash", beam: "beam", volley: "arrows", bolt: "orb" } as Record<string, string>)[e.o.fx ?? "bolt"] ?? "orb"); break;
      case "dot": add(e.id === "poison" ? "poison" : e.id === "burn" ? "fire" : "bandage"); break;
      case "heal": case "hpct": add("heart"); break;
      case "shield": add("shield"); break;
      case "cc": add(e.id === "stun" ? "stun" : e.id === "chill" ? "frost" : e.id === "silence" ? "note" : e.id === "mark" ? "target" : e.id === "blind" ? "eye" : "crack"); break;
      case "buff": add(e.id === "as" ? "bolt" : e.id === "armor" || e.id === "dr" ? "shield" : e.id === "dodge" ? "wind" : e.id === "range" ? "bow" : e.id === "unstop" ? "mountain" : e.id === "vamp" ? "fang" : "rise"); break;
      case "stack": case "perm": add(e.id === "hp" ? "heart" : e.id === "ap" ? "tome" : "rise"); break;
      case "mana": add("drop"); break;
      case "loot": add(e.id === "gold" ? "coin" : e.id === "xp" ? "scroll" : "reroll"); break;
      case "dash": case "blink": add("leap"); break;
      case "knock": case "pull": add("wind"); break;
      case "cleanse": add("sun"); break;
      case "steal": add("hands"); break;
      case "hurt": add("drop"); break;
    }
  }
  if (sp.passive) add("cycle");
  return out.length ? out : ["star4"];
}
const FALLBACK = ["star4", "crown", "hourglass", "moon", "sun", "eye", "flag", "dice", "coin", "gem2", "rise", "drop", "skull", "fire", "frost", "bolt", "heart"];

/**
 * Gán cho mỗi chiêu / Lõi một cặp (hình chính, huy hiệu góc) KHÔNG trùng với ai: hình chính theo hiệu ứng
 * nổi bật nhất, huy hiệu theo hiệu ứng phụ; trùng thì đổi huy hiệu sang lựa chọn kế tiếp.
 */
function assign(list: { id: string; cands: string[] }[]): Map<string, [string, string]> {
  const used = new Set<string>(), out = new Map<string, [string, string]>();
  for (const { id, cands } of list) {
    const main = cands[0];
    const badges = [...cands.slice(1), ...FALLBACK.filter((g) => g !== main)];
    let pick: [string, string] | null = null;
    for (const b of badges) if (!used.has(`${main}|${b}`)) { pick = [main, b]; break; }
    // hết huy hiệu cho hình chính này: đổi hình chính sang hiệu ứng kế tiếp
    for (let i = 1; !pick && i < cands.length; i++) for (const b of [...cands.filter((_, j) => j !== i), ...FALLBACK]) if (b !== cands[i] && !used.has(`${cands[i]}|${b}`)) { pick = [cands[i], b]; break; }
    pick ??= [main, `${badges[0]}`];
    used.add(pick.join("|"));
    out.set(id, pick);
  }
  return out;
}
let spellMap: Map<string, [string, string]> | null = null;
let augMap: Map<string, [string, string]> | null = null;

/** Hình + huy hiệu: một khối SVG ghép (huy hiệu tròn nhỏ ở góc dưới phải). */
function combo(main: string, badge: string, cls: string): HTMLSpanElement {
  const w = document.createElement("span");
  w.className = `tf-glc ${cls}`.trim();
  w.append(glyph(main), Object.assign(document.createElement("i"), { className: "bdg" }));
  w.lastElementChild!.append(glyph(badge));
  return w;
}

/** Biểu tượng riêng của chiêu một tướng (không trùng tướng nào). */
export function spellIcon(unitId: string, cls = ""): HTMLSpanElement {
  if (!spellMap) spellMap = assign(arenaUnits().sort((a, b) => a.cost - b.cost || a.id.localeCompare(b.id)).map((u) => ({ id: u.id, cands: fxGlyphs(u.spell) })));
  const [m, b] = spellMap.get(unitId) ?? ["star4", "crown"];
  return combo(m, b, cls);
}
/** Giữ cho chỗ cũ: chỉ hình chính. */
export const spellGlyph = (sp: SpellDef, cls = "") => glyph(fxGlyphs(sp)[0], cls);

/** Hình của một hiệu ứng Lõi (thứ i). */
function augMain(a: Augment, i = 0): string {
  const fx = a.fx[i] as ({ k: string; stat?: string } | undefined);
  if (!fx) return "";
  const k = fx.k;
  if (k === "team" && fx.stat) {
    const bySt: Record<string, string> = { hp: "mountain", armor: "shield", mr: "ward", ad: "blades", ap: "tome", as: "bolt", crit: "star4", omnivamp: "fang", mana: "drop" };
    return bySt[fx.stat] ?? "fist";
  }
  return /gold|income|interest|goldLoss|lossBonus|setStreak/i.test(k) ? "coin"
    : /xp|onLevel/i.test(k) ? "scroll"
    : /items|artifact|pandoraItems/.test(k) ? "satchel"
    : /tools|stageTool|recombobulate/.test(k) ? "hammer"
    : /emblem|traitBonus|united|exiles|pairs/.test(k) ? "hexgem"
    : /units|pandoraBench|starPower/.test(k) ? "crown"
    : /randomAug/.test(k) ? "dice"
    : /rollChance|freeRolls/.test(k) ? "reroll"
    : /maxHp|^hp$|secondWind|celestial/.test(k) ? "heart"
    : /boardSize/.test(k) ? "helm"
    : /accel|ascend/.test(k) ? "hourglass"
    : /frontline/.test(k) ? "shield"
    : /backline/.test(k) ? "bow"
    : /lotus/.test(k) ? "star4"
    : /afterPvp|builtDiff/.test(k) ? "blades"
    : "fist";
}
/** Biểu tượng riêng của một Lõi (không trùng Lõi nào). */
export function augIcon(a: Augment, cls = ""): HTMLSpanElement {
  if (!augMap) augMap = assign(AUGMENTS.map((x) => ({ id: x.id, cands: [...new Set([augMain(x, 0), ...x.fx.slice(1).map((_, i) => augMain(x, i + 1)), ["", "coin", "crown", "gem2"][x.tier]].filter(Boolean))] })));
  const [m, b] = augMap.get(a.id) ?? ["star4", "crown"];
  return combo(m, b, cls);
}

// ---------------------------------------------------------------- huy hiệu rank: khiên đổi màu theo nhóm bậc + chóp theo bậc nhỏ
const BANDS = [["#8a7a6a", "#4a3e34"], ["#c88a5a", "#6a3e1e"], ["#c8d0dc", "#5a6474"], ["#ffd860", "#8a6a10"], ["#7ae0d0", "#1a6a64"], ["#6ae08a", "#1a6a3a"], ["#8ac8ff", "#1a4a8a"], ["#e08aff", "#5a1a8a"]];
export function rankEmblem(step: number, size = 48): SVGSVGElement {
  const t = tierOf(step), band = Math.min(BANDS.length - 1, Math.floor((t / TIERS) * BANDS.length)), sub = t % 5;
  const [hi, lo] = BANDS[band];
  const id = `rk${step}_${Math.floor(Math.random() * 1e6)}`;
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  // hình khiên + gai chiếm y≈2…41 → dời khung nhìn để khiên nằm đúng giữa ô tròn
  s.setAttribute("viewBox", "0 -2.5 48 48"); s.setAttribute("width", String(size)); s.setAttribute("height", String(size)); s.setAttribute("class", "tf-rank-em");
  const spikes = Array.from({ length: sub + 1 }, (_, i) => { const x = 24 + (i - sub / 2) * 6; return `<path d="M${x - 2.5} 9 ${x} ${3 - (i === sub / 2 ? 1 : 0)} ${x + 2.5} 9Z" fill="${hi}" stroke="${lo}" stroke-width="1"/>`; }).join("");
  s.innerHTML = `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hi}"/><stop offset="1" stop-color="${lo}"/></linearGradient></defs>
    ${spikes}
    <path d="M24 8 39 13v11c0 9-6.5 14.5-15 17-8.5-2.5-15-8-15-17V13Z" fill="url(#${id})" stroke="#1a1206" stroke-width="2"/>
    <path d="M24 12 35 15.8v8.2c0 6.6-4.7 10.7-11 12.8-6.3-2.1-11-6.2-11-12.8v-8.2Z" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="1.2"/>
    <path d="M24 17l2.4 5 5.4.6-4 3.7 1.1 5.3-4.9-2.8-4.9 2.8 1.1-5.3-4-3.7 5.4-.6Z" fill="#fff" fill-opacity=".85"/>
    ${band >= 6 ? `<path d="M7 22c-2-4 0-9 3-11M41 22c2-4 0-9-3-11" stroke="${hi}" stroke-width="2" fill="none"/>` : ""}`;
  return s;
}

// ---------------------------------------------------------------- avatar người chơi: chân dung một tướng (cố định theo tên)
const AVATAR_POOL = ["hiep_si", "cung_thu", "hoc_do", "dao_tac", "vu_nu", "phap_su_lua", "druid", "samurai", "thanh_nu", "ninja", "giac_dau", "du_ca", "vo_tang", "tho_san", "phu_thuy", "thuong_thu"];
/** Mỗi ghế (id 1–7) một chân dung khác nhau; lệch theo tên để mỗi trận đổi kiểu. */
export const avatarUnit = (name: string, cpu: boolean, id = 0) => (cpu ? AVATAR_POOL[(id * 2 + (hashString(`av:${name}`) % 2)) % AVATAR_POOL.length] : "kiem_khach");

/** (kiểm thử) Bảng biểu tượng đã gán: id → [hình chính, huy hiệu]. */
export function iconTables() {
  spellMap ??= assign(arenaUnits().sort((a, b) => a.cost - b.cost || a.id.localeCompare(b.id)).map((u) => ({ id: u.id, cands: fxGlyphs(u.spell) })));
  augMap ??= assign(AUGMENTS.map((x) => ({ id: x.id, cands: [...new Set([augMain(x, 0), ...x.fx.slice(1).map((_, i) => augMain(x, i + 1)), ["", "coin", "crown", "gem2"][x.tier]].filter(Boolean))] })));
  return { spells: spellMap, augs: augMap };
}
