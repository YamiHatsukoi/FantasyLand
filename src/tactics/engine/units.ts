/**
 * Tactics Fantasy: tướng của trận đấu, dựng từ bảng tướng (roster.ts).
 *
 * Chỉ số lấy theo giá và vai trò (tướng đắt to hơn, đánh đau hơn), rồi chỉnh nhẹ theo lớp
 * nhân vật (`st`). Chiêu viết tay cho từng tướng, sức mạnh tự cân theo giá (spells.ts makeSpell).
 */
import { CHAMPS, CREATURES, type ChampDef } from "./roster";
import { makeSpell } from "./spells";
import type { Element } from "../../combat/types";
import type { ArenaUnit, Role, UnitStats } from "./types";

// ------------------------------------------------------------ stats by price and role
const COST_HP = [0, 540, 650, 780, 920, 1100];
const COST_AD = [0, 46, 56, 68, 82, 100];
const COST_SPELL = [0, 200, 260, 330, 420, 560];

interface RoleTemplate { hp: number; ad: number; armor: number; mr: number; as: number; range: number; mana: number; start: number; crit: number }
const ROLE: Record<Role, RoleTemplate> = {
  tank: { hp: 1.3, ad: 0.8, armor: 45, mr: 45, as: 0.6, range: 1, mana: 100, start: 40, crit: 0.1 },
  brute: { hp: 1.15, ad: 1.05, armor: 35, mr: 35, as: 0.7, range: 1, mana: 80, start: 20, crit: 0.15 },
  assassin: { hp: 0.85, ad: 1.2, armor: 25, mr: 25, as: 0.8, range: 1, mana: 60, start: 10, crit: 0.25 },
  marksman: { hp: 0.75, ad: 1.15, armor: 20, mr: 20, as: 0.75, range: 4, mana: 70, start: 10, crit: 0.2 },
  mage: { hp: 0.75, ad: 0.7, armor: 20, mr: 25, as: 0.65, range: 4, mana: 70, start: 20, crit: 0.1 },
  support: { hp: 0.85, ad: 0.7, armor: 25, mr: 30, as: 0.65, range: 3, mana: 80, start: 30, crit: 0.1 },
};
export const RANGED: Role[] = ["marksman", "mage", "support"];

/** Nguyên tố của tộc (màu chiêu, màu đòn đánh). */
const EL_OF: Record<string, Element> = {
  t_hoa: "fire", t_bang: "ice", t_thuy: "water", t_tho: "earth", t_phong: "wind", t_doc: "poison", t_loi: "lightning", t_quang: "light", t_am: "dark", t_huyen: "arcane",
};
const CREATURE_EL: Record<string, Element> = { pve_ogre: "fire", pve_dragon: "fire", boss_titan: "fire", boss_dragon: "dark", sum_robot: "lightning", sum_turret: "lightning", sum_skeleton: "ice" };

// ------------------------------------------------------------ build
function build(d: ChampDef): ArenaUnit {
  const r = ROLE[d.role];
  const t = d.st ?? {};
  const cost = d.cost;
  const mana = t.mana ?? r.mana;
  const stats: UnitStats = {
    hp: Math.round((COST_HP[cost] * r.hp * (t.hp ?? 1)) / 10) * 10,
    ad: Math.round(COST_AD[cost] * r.ad * (t.ad ?? 1)),
    ap: 100,
    armor: Math.round(r.armor + (t.armor ?? 0)),
    mr: Math.round(r.mr + (t.mr ?? 0)),
    as: Math.round(r.as * (t.as ?? 1) * 100) / 100,
    range: t.range ?? r.range,
    mana,
    startMana: t.start ?? r.start,
    crit: r.crit,
  };
  return {
    id: d.id, name: d.name, lore: d.lore, look: d.look, creature: d.creature, summon: d.summon,
    cost, role: d.role, origin: d.traits.map((t) => EL_OF[t]).find(Boolean) ?? CREATURE_EL[d.id] ?? "physical", traits: [...d.traits], stats, spell: undefined as never, boss: d.id.startsWith("boss_"),
  };
}

let cache: { list: ArenaUnit[]; byId: Record<string, ArenaUnit> } | null = null;
function all() {
  if (cache) return cache;
  const champs = CHAMPS.map(build);
  const creatures = CREATURES.map(build);
  const byId: Record<string, ArenaUnit> = Object.fromEntries([...champs, ...creatures].map((u) => [u.id, u]));
  for (const d of [...CHAMPS, ...CREATURES]) {
    const u = byId[d.id];
    const mults = [1, 2, 3, 4].map((st) => STAR_SPELL[st] * starBoost(u.cost, st)[2]);
    u.spell = makeSpell({ id: u.id, role: u.role, cost: u.cost, el: u.origin, boss: false, manaK: u.stats.mana / ROLE[u.role].mana },
      { id: d.id, ...d.skill }, COST_SPELL[u.cost], mults, d.summon ? byId[d.summon]?.name : undefined);
  }
  cache = { list: champs, byId };
  return cache;
}

/** Mọi tướng bán trong cửa hàng (không gồm quái và vật triệu hồi). */
export const arenaUnits = () => all().list;
/** Every unit, monsters and summons included. */
export const everyArenaUnit = (): ArenaUnit[] => Object.values(all().byId);
/** Rebuilds the units (after spell tuning changes). */
export const resetArenaUnits = () => { cache = null; };
/** Một tướng, quái hay vật triệu hồi theo id. */
export const arenaUnit = (id: string): ArenaUnit | undefined => all().byId[id];

// ------------------------------------------------------------ stars
/** Health and attack damage multiplier per star (1..4). */
export const STAR_MULT = [0, 1, 1.8, 3.24, 5.5];
/** Spell multiplier per star; at three and four stars spells grow faster than bodies. */
export const STAR_SPELL = [0, 1, 1.5, 2.4, 4];
/**
 * Extra power of dear units at three and four stars, as in TFT: a 4-gold ★3 carries a board
 * and a 5-gold ★3 is absurd — it wipes whole boards on its own. [cost][star] → health,
 * attack, spell (on top of the usual star multipliers). The engine also gives them faster
 * spells (and 5-gold ★3+ immunity to crowd control).
 */
const BOOST: Record<number, Record<number, [number, number, number]>> = {
  4: { 3: [2.3, 2.5, 4.2], 4: [3, 3.4, 5] },
  5: { 3: [5, 5, 15], 4: [7, 7.5, 25] },
};
export const starBoost = (cost: number, star: number): [number, number, number] => BOOST[cost]?.[star] ?? [1, 1, 1];
/** Spell power at one star for a unit (before AP and star); each effect takes a share of it. */
export const spellBase = (u: ArenaUnit) => COST_SPELL[u.cost];
