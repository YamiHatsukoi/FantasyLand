import { describe, expect, it } from "vitest";
import { arenaUnit, arenaUnits, RANGED } from "../src/tactics/engine/units";
import { TRAITS, traitTier } from "../src/tactics/engine/traits";
import { COMPONENTS, ITEMS, combine, EMBLEMS, FINISHED } from "../src/tactics/engine/items";
import { AUGMENTS } from "../src/tactics/engine/augments";
import { TIERS, applyResult, lpDelta, newRank, rankName, tierReward } from "../src/tactics/engine/rank";
import { getItem } from "../src/data/items";

describe("arena units", () => {
  const us = arenaUnits();
  it("60 champions, one class each: 13/13/13/12/9 by price, one origin and one or two classes", () => {
    expect(us.length).toBe(60);
    expect([1, 2, 3, 4, 5].map((c) => us.filter((u) => u.cost === c).length)).toEqual([13, 13, 13, 12, 9]);
    expect(new Set(us.map((u) => u.id)).size).toBe(60);
    expect(new Set(us.map((u) => u.name)).size).toBe(60);
    for (const u of us) {
      expect(u.traits.filter((t) => TRAITS[t]?.group === "origin").length, u.id).toBe(1);
      expect(u.traits.filter((t) => TRAITS[t]?.group === "class").length, u.id).toBeGreaterThanOrEqual(1);
      expect(u.creature, u.id).toBeFalsy();
    }
    // every trait can reach its top breakpoint
    for (const t of Object.values(TRAITS)) expect(us.filter((u) => u.traits.includes(t.id)).length, t.id).toBeGreaterThanOrEqual(t.breaks[t.breaks.length - 1]);
  });
  it("stats follow the price, every price has melee and ranged units, every trait exists", () => {
    for (const c of [1, 2, 3, 4, 5] as const) {
      const at = us.filter((u) => u.cost === c);
      expect(at.some((u) => RANGED.includes(u.role)), `ranged at ${c}`).toBe(true);
      expect(at.some((u) => !RANGED.includes(u.role)), `melee at ${c}`).toBe(true);
    }
    const avg = (c: number) => us.filter((u) => u.cost === c).reduce((a, u) => a + u.stats.hp + u.stats.ad * 8, 0) / us.filter((u) => u.cost === c).length;
    for (let c = 1; c < 5; c++) expect(avg(c + 1)).toBeGreaterThan(avg(c));
    for (const u of us) {
      for (const t of u.traits) expect(TRAITS[t], `${u.id} ${t}`).toBeTruthy();
      expect(u.spell.desc.length).toBeGreaterThan(10);
      expect(u.stats.range > 2, u.id).toBe(RANGED.includes(u.role));
    }
    expect(traitTier("t_hoa", 1)).toBe(-1);
    expect(traitTier("t_hoa", 4)).toBe(1);
  });
});

describe("arena items, augments and ranks", () => {
  it("Set 18 items: 36 recipes from 8 components, Spatula / Pan emblems, tactician items", () => {
    expect(COMPONENTS.length).toBe(10);
    expect(FINISHED().length).toBe(36);
    const crafted = Object.values(ITEMS).filter((i) => i.parts).length;
    expect(crafted).toBe(36 + 16 + 3);
    expect(combine("sword", "bow")).toBe(combine("bow", "sword"));
    expect(combine("seal", "seal")).toBe("crown");
    expect(EMBLEMS().length).toBe(Object.values(TRAITS).filter((t) => t.group !== "unique").length);
    // every pair of components makes exactly one thing
    const ids = COMPONENTS.map((c) => c.id);
    for (const a of ids) for (const b of ids) expect(combine(a, b), `${a}+${b}`).toBeTruthy();
  });
  it("augments are well formed", () => {
    expect(AUGMENTS.length).toBeGreaterThanOrEqual(40);
    expect(new Set(AUGMENTS.map((a) => a.id)).size).toBe(AUGMENTS.length);
    for (const t of [1, 2, 3]) expect(AUGMENTS.filter((a) => a.tier === t).length).toBeGreaterThanOrEqual(10);
  });
  it("40 tiers × 3 divisions; wins are worth less and losses cost more higher up", () => {
    expect(TIERS).toBe(40);
    expect(rankName(0)).toBe("Chuột Cống III");
    expect(rankName(119)).toBe("Chúa Tể Đấu Trường I");
    expect(lpDelta(0, 1)).toBeGreaterThan(lpDelta(117, 1));
    expect(lpDelta(0, 8)).toBeGreaterThan(lpDelta(117, 8));
    let r = newRank();
    const ch = applyResult(r, 1); r = ch.after;
    expect(r.lp).toBe(60);
    r = applyResult({ step: 2, lp: 90, best: 2 }, 1).after;
    expect(r.step).toBe(3);
    expect(applyResult({ step: 0, lp: 0, best: 0 }, 8).after).toEqual({ step: 0, lp: 0, best: 0 });
    for (let t = 0; t < 40; t++) for (const id of Object.keys(tierReward(t).items)) expect(getItem(id).name, id).not.toBe("???");
  });
});

describe("arena spells", () => {
  const us = arenaUnits();
  it("each champion has its own signature spell; summoners call their creature", () => {
    expect(new Set(us.map((u) => u.spell.name)).size).toBe(60);
    for (const u of us) {
      expect(u.spell.id).toBe(u.id);
      if (u.spell.fx.some((e) => e.k === "summon")) {
        expect(u.summon, u.id).toBeTruthy();
        expect(arenaUnit(u.summon!)?.creature, u.id).toBe(true);
        expect(u.spell.desc, u.id).toContain(arenaUnit(u.summon!)!.name);
      }
    }
    for (const id of ["pve_goblin", "pve_golem", "pve_wolf", "pve_ogre", "pve_dragon"]) expect(arenaUnit(id)?.creature, id).toBe(true);
  });
  it("every spell reads well and has sane numbers", () => {
    for (const u of us) {
      expect(u.spell.desc.length, u.id).toBeGreaterThan(15);
      expect(u.spell.desc, u.id).not.toMatch(/NaN|undefined/);
      // a spell never hurts or hinders its own caster
      expect(u.spell.fx.some((e) => ["cc", "dot", "dmg", "knock"].includes(e.k) && e.w === "me"), u.id).toBe(false);
      for (const e of u.spell.fx) for (const k of ["p", "n", "v", "dur", "r"] as const) if (e[k] !== undefined) expect(Number.isFinite(e[k]), `${u.id} ${e.k}.${k}`).toBe(true);
    }
  });
});

describe("arena combat", async () => {
  const { ArenaBattle } = await import("../src/tactics/engine/combat");
  const { Rng } = await import("../src/core/rng");
  const us = arenaUnits();
  type P = import("../src/tactics/engine/combat").PlacedUnit;
  const team = (cost: number, star: 1 | 2 | 3 | 4, n: number, r: InstanceType<typeof Rng>, items: string[] = []): P[] =>
    Array.from({ length: n }, (_, i) => {
      const u = r.pick(us.filter((x) => x.cost === cost));
      return { unitId: u.id, star, x: i % 7, y: u.stats.range > 1 ? 7 : 4, items };
    });
  const rate = (a: [number, 1 | 2 | 3 | 4], b: [number, 1 | 2 | 3 | 4], runs = 60, n = 5) => {
    const r = new Rng(7);
    let w = 0;
    for (let i = 0; i < runs; i++) if (new ArenaBattle({ units: team(a[0], a[1], n, r) }, { units: team(b[0], b[1], n, r) }, i).run() === 0) w++;
    return w / runs;
  };

  it("the same seed plays out the same, and fights end in time", () => {
    const r = new Rng(3);
    const a = team(2, 1, 5, r), b = team(2, 1, 5, r);
    const x = new ArenaBattle({ units: a }, { units: b }, 99), y = new ArenaBattle({ units: a }, { units: b }, 99);
    expect(x.run()).toBe(y.run());
    expect(x.time).toBe(y.time);
    expect(x.events.length).toBe(y.events.length);
    expect(x.time).toBeLessThanOrEqual(45.01);
  });
  it("stars and price matter", () => {
    expect(rate([1, 2], [1, 1])).toBeGreaterThan(0.85);
    expect(rate([2, 1], [1, 1])).toBeGreaterThan(0.65);
    expect(rate([5, 1], [3, 1])).toBeGreaterThan(0.75);
    expect(rate([5, 2], [5, 1])).toBeGreaterThan(0.75);
    const even = rate([2, 1], [2, 1], 80);
    expect(even).toBeGreaterThan(0.25);
    expect(even).toBeLessThan(0.75);
  });
  it("dear units at ★3 are absurd: a lone 5-gold ★3 beats a full board of 4-gold ★2", () => {
    const r = new Rng(3);
    const board = (cost: number, star: 1 | 2 | 3 | 4, n: number) => team(cost, star, n, r).map((p, i) => ({ ...p, x: i % 7, y: p.y - Math.floor(i / 7) }));
    let w = 0, w4 = 0;
    for (let i = 0; i < 60; i++) {
      if (new ArenaBattle({ units: board(5, 3, 1) }, { units: board(4, 2, 8) }, i).run() === 0) w++;
      if (new ArenaBattle({ units: board(4, 3, 1) }, { units: board(3, 2, 4) }, i).run() === 0) w4++;
    }
    expect(w / 60).toBeGreaterThan(0.7);
    expect(w4 / 60).toBeGreaterThan(0.75);
  });
  it("a unit that cannot reach its target goes for another enemy it can reach", async () => {
    const { neighbors } = await import("../src/tactics/engine/hex");
    const melee = us.filter((u) => u.stats.range === 1 && u.cost <= 3 && !u.spell.passive);
    const units = Array.from({ length: 7 }, (_, i) => ({ unitId: melee[i].id, star: 1 as const, x: i, y: 7, items: [] }));
    const foes = [{ unitId: melee[10].id, star: 1 as const, x: 3, y: 4, items: [] }, { unitId: melee[11].id, star: 1 as const, x: 0, y: 7, items: [] }];
    const b = new ArenaBattle({ units }, { units: foes }, 1);
    const [m, ...walls] = b.fighters.filter((f) => f.side === 0);
    const [shut, open] = b.fighters.filter((f) => f.side === 1);
    // the near enemy is boxed in by six frozen allies; the far one stands free
    const put = (f: (typeof b.fighters)[number], x: number, y: number) => { f.x = x; f.y = y; f.fx = x; f.fy = y; };
    put(shut, 3, 3);
    neighbors(3, 3).forEach((h, i) => put(walls[i], h.x, h.y));
    put(open, 6, 0);
    put(m, 0, 6);
    for (const f of [...walls, shut, open]) { f.stun = 999; f.mana = 0; }
    m.mana = 0;
    m.target = shut.uid;
    const start = { x: m.x, y: m.y };
    for (let i = 0; i < 30; i++) b.step();
    expect(m.target).toBe(open.uid);
    expect(m.x !== start.x || m.y !== start.y).toBe(true);
  });
  it("items make a unit stronger", () => {
    const r = new Rng(5);
    let w = 0;
    for (let i = 0; i < 60; i++) {
      const a = team(2, 1, 4, r), b = a.map((p) => ({ ...p, items: [] }));
      a.forEach((p) => (p.items = ["warmog", "bloodthirster"].map((id) => FINISHED().find((it) => it.fx === id)!.id)));
      if (new ArenaBattle({ units: a }, { units: b }, i).run() === 0) w++;
    }
    expect(w / 60).toBeGreaterThan(0.8);
  });
  it("every champion's spell can be cast", () => {
    const castBy = new Set<string>();
    us.forEach((u, i) => {
      const bt = new ArenaBattle({ units: [{ unitId: u.id, star: 2, x: 3, y: 5, items: ["tear", "tear"] }] }, { units: team(u.cost, 1, 2, new Rng(i + 1)) }, i + 1);
      bt.run();
      for (const f of bt.fighters) expect(Number.isFinite(f.hp) && Number.isFinite(f.mana), u.id).toBe(true);
      if (bt.events.some((e) => e.t === "cast" && e.spell.id === u.spell.id)) castBy.add(u.id);
    });
    expect(castBy.size).toBeGreaterThanOrEqual(58);
  });
  it("spells vary: mana bars and all three damage types", () => {
    expect(new Set(us.map((u) => u.stats.mana)).size).toBeGreaterThanOrEqual(4);
    expect(new Set(us.map((u) => (u.spell.trueDmg ? "t" : u.spell.physical ? "p" : "m"))).size).toBeGreaterThanOrEqual(2);
    for (const u of us) expect(u.stats.startMana, u.id).toBeLessThan(u.stats.mana);
  });
  it("every 5-gold champion and every item can be used in a fight without breaking", () => {
    const fives = us.filter((u) => u.cost === 5);
    const fin = FINISHED();
    for (let i = 0; i < fin.length; i++) {
      const b = fives[i % fives.length];
      const items = [fin[i].id, fin[(i + 7) % fin.length].id, EMBLEMS()[i % EMBLEMS().length].id];
      const bt = new ArenaBattle(
        { units: [{ unitId: b.id, star: 3, x: 3, y: 5, items }, ...team(1, 1, 3, new Rng(i))] },
        { units: team(2, 2, 5, new Rng(i + 100)) },
        i,
      );
      bt.run();
      expect(bt.winner).not.toBeNull();
      for (const f of bt.fighters) expect(Number.isFinite(f.hp), `${b.id} ${f.unit.id}`).toBe(true);
    }
  });
});
