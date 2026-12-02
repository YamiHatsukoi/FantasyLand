/**
 * Hình đại diện vẽ riêng cho giao diện (thay emoji): tộc hệ, chiêu, Lõi, huy hiệu rank, avatar.
 */
import type { Augment } from "./engine/augments";
import { tierOf, TIERS } from "./engine/rank";
import type { SpellDef } from "./engine/types";
import { glyph } from "./glyphs";
import { hashString } from "../core/rng";

const TRAIT_GLYPH: Record<string, string> = {
  t_hoa: "fire", t_bang: "frost", t_thuy: "wave", t_tho: "mountain", t_phong: "wind", t_doc: "poison", t_loi: "bolt", t_quang: "sun", t_am: "moon", t_huyen: "eye",
  h_chienbinh: "fist", h_hove: "shield", h_satthu: "dagger", h_xathu: "bow", h_phapsu: "tome", h_thanhchuc: "holy", h_tulinh: "skull", h_cogioi: "cog",
  h_hoangda: "paw", h_kiemkhach: "blades", h_duca: "note",
};
export const traitGlyph = (id: string, cls = "") => glyph(TRAIT_GLYPH[id] ?? "hexgem", cls);

/** Biểu tượng chiêu theo hiệu ứng nổi bật nhất của nó. */
export function spellGlyph(sp: SpellDef, cls = ""): SVGSVGElement {
  const ks = new Set(sp.fx.map((e) => e.k));
  const pick = (): string => {
    for (const [k, g] of [["summon", "summon"], ["revive", "holy"], ["transform", "fang"], ["protect", "hands"], ["front", "ward"], ["taunt", "horn"],
      ["empower", "dagger"], ["sunder", "crack"], ["leap", "leap"], ["stealth", "cloak"], ["zone", "zone"], ["chain", "chain"], ["multi", "arrows"], ["exec", "skull"]] as const)
      if (ks.has(k)) return g;
    const d = sp.fx.find((e) => e.k === "dmg");
    if (d) return ({ meteor: "meteor", ring: "burst", slash: "slash", beam: "beam", volley: "arrows", bolt: "orb" } as Record<string, string>)[d.o.fx ?? "bolt"] ?? "orb";
    const dot = sp.fx.find((e) => e.k === "dot");
    if (dot) return dot.id === "poison" ? "poison" : dot.id === "burn" ? "fire" : "bandage";
    if (ks.has("heal") || ks.has("hpct")) return "heart";
    if (ks.has("shield")) return "shield";
    if (ks.has("cc")) return "stun";
    if (ks.has("stack") || ks.has("buff")) return "rise";
    if (ks.has("mana")) return "drop";
    return "star4";
  };
  return glyph(pick(), cls);
}

/** Biểu tượng Lõi theo loại hiệu ứng đầu tiên. */
export function augGlyph(a: Augment, cls = ""): SVGSVGElement {
  const k = a.fx[0]?.k ?? "";
  // Lõi tăng chỉ số cả đội: theo chỉ số chính
  const f0 = a.fx[0] as { k: string; stat?: string };
  if (k === "team" && f0.stat) {
    const bySt: Record<string, string> = { hp: "mountain", armor: "shield", mr: "ward", ad: "blades", ap: "tome", as: "bolt", crit: "star4", omnivamp: "fang", mana: "drop" };
    return glyph(bySt[f0.stat] ?? "fist", cls);
  }
  const g =
    /gold|income|interest|goldLoss|lossBonus|setStreak|hustle/i.test(k) ? "coin"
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
  return glyph(g, cls);
}

// ---------------------------------------------------------------- huy hiệu rank: khiên đổi màu theo nhóm bậc + chóp theo bậc nhỏ
const BANDS = [["#8a7a6a", "#4a3e34"], ["#c88a5a", "#6a3e1e"], ["#c8d0dc", "#5a6474"], ["#ffd860", "#8a6a10"], ["#7ae0d0", "#1a6a64"], ["#6ae08a", "#1a6a3a"], ["#8ac8ff", "#1a4a8a"], ["#e08aff", "#5a1a8a"]];
export function rankEmblem(step: number, size = 48): SVGSVGElement {
  const t = tierOf(step), band = Math.min(BANDS.length - 1, Math.floor((t / TIERS) * BANDS.length)), sub = t % 5;
  const [hi, lo] = BANDS[band];
  const id = `rk${step}_${Math.floor(Math.random() * 1e6)}`;
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", "0 0 48 48"); s.setAttribute("width", String(size)); s.setAttribute("height", String(size)); s.setAttribute("class", "tf-rank-em");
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
