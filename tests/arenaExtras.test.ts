import { describe, expect, it } from "vitest";
import * as M from "../src/tactics/engine/match";
import { ArenaBattle } from "../src/tactics/engine/combat";
import { ITEMS, itemStatText } from "../src/tactics/engine/items";
import { arenaUnit, arenaUnits } from "../src/tactics/engine/units";

const us = arenaUnits();
const deck = () => M.fullDeck();
function fresh(seed: number) {
  const m = M.newMatch({ deck: deck(), name: "Tôi", rankStep: 0, seed });
  const p = M.human(m);
  p.units = [];
  p.items = [];
  p.gold = 100;
  return { m, p };
}
const ofCost = (p: M.Player, c: number) => p.deck.filter((d) => us.find((u) => u.id === d)!.cost === c);

describe("arena extras", () => {
  it("unit cards count items: attack speed, lifesteal and damage go up", () => {
    const { m, p } = fresh(41);
    p.shop[0] = ofCost(p, 1)[0];
    M.buy(m, p, 0);
    const u = p.units[0];
    M.moveUnit(m, p, u.uid, { x: 3, y: 6 });
    const bare = M.unitPreview(p, u.uid)!;
    expect(bare.now.as).toBeCloseTo(bare.base.as);
    u.items = ["rapidfire", "bloodthirster"];
    const pv = M.unitPreview(p, u.uid)!;
    expect(pv.now.as).toBeCloseTo(pv.base.as * (1 + ITEMS.rapidfire.stats.as!));
    expect(pv.now.omnivamp).toBeCloseTo(ITEMS.bloodthirster.stats.vamp!);
    expect(pv.now.ad).toBe(Math.round(pv.base.ad * (1 + ITEMS.bloodthirster.stats.adp!)));
    expect(pv.now.range).toBe(pv.base.range + 1);
    // bench units get a preview too
    M.moveUnit(m, p, u.uid, { bench: 2 });
    expect(M.unitPreview(p, u.uid)!.now.omnivamp).toBeCloseTo(ITEMS.bloodthirster.stats.vamp!);
    expect(itemStatText("rapidfire")).toContain("tốc đánh");
  });

  it("live attack speed includes stacking items", () => {
    const id = us.find((u) => u.cost === 1 && u.role === "marksman")!.id;
    const b = new ArenaBattle({ units: [{ unitId: id, star: 1, x: 3, y: 7, items: ["guinsoo"] }] }, { units: [{ unitId: id, star: 3, x: 3, y: 0, items: [] }] }, 7);
    const f = b.fighters[0];
    for (let i = 0; i < 120; i++) b.step();
    expect(b.attackSpeed(f)).toBeGreaterThan(f.as * 1.3); // Cuồng Đao: +7% mỗi giây
  });

  it("assassins start where they were placed and leap over at the start", () => {
    const [id, id2] = us.filter((u) => u.role === "assassin" && u.cost === 2).map((u) => u.id);
    const foe = us.find((u) => u.role === "tank" && u.cost === 2)!.id;
    const b = new ArenaBattle({ units: [{ unitId: id, star: 1, x: 3, y: 7, items: [] }, { unitId: id2, star: 1, x: 5, y: 7, items: [] }] }, { units: [{ unitId: foe, star: 1, x: 3, y: 4, items: [] }] }, 3);
    const a = b.fighters[0];
    expect(a.traits.c_assassin).toBeGreaterThan(0);
    expect(a.leap).toBe(true);
    expect([a.fx, a.fy]).toEqual([3, 7]); // drawn where it stood
    expect(a.y).toBeLessThan(4); // logically already behind the enemy line
    for (let i = 0; i < 12; i++) b.step();
    expect(a.leap).toBe(false);
  });

  it("copiers add a one-star copy; the basic one only takes 1–3 gold units", () => {
    const { m, p } = fresh(42);
    const cheap = ofCost(p, 2)[0], dear = ofCost(p, 5)[0];
    p.shop[0] = cheap; M.buy(m, p, 0);
    p.shop[0] = dear; M.buy(m, p, 0);
    const [a, b] = p.units;
    p.items = ["dup3", "dup5"];
    expect(M.giveItem(m, p, 0, b.uid)).not.toBeNull(); // basic copier: no 5-gold units
    expect(p.items).toEqual(["dup3", "dup5"]);
    expect(M.giveItem(m, p, 0, a.uid)).toBeNull();
    expect(p.units.filter((u) => u.unitId === cheap).length).toBe(2);
    expect(M.giveItem(m, p, 0, b.uid)).toBeNull(); // deluxe copier: anything
    expect(p.units.filter((u) => u.unitId === dear).length).toBe(2);
    expect(p.items).toEqual([]);
    // a third copy stars up
    p.items = ["dup5"];
    expect(M.giveItem(m, p, 0, b.uid)).toBeNull();
    expect(p.units.filter((u) => u.unitId === dear).map((u) => u.star)).toEqual([2]);
    // copiers cannot be crafted
    p.items = ["dup3", "sword"];
    expect(M.craft(m, p, 0, 1)).not.toBeNull();
  });

  it("the shop shows the star buying would reach", () => {
    const { m, p } = fresh(43);
    const id = ofCost(p, 1)[0];
    expect(M.starAfterBuying(p, id, 1)).toBe(0);
    p.shop[0] = id; M.buy(m, p, 0);
    expect(M.starAfterBuying(p, id, 1)).toBe(0);
    expect(M.starAfterBuying(p, id, 2)).toBe(2);
    p.shop[0] = id; M.buy(m, p, 0);
    expect(M.starAfterBuying(p, id, 1)).toBe(2);
    p.units.push({ uid: 900, unitId: id, star: 2, items: [], x: 0, y: 0, bench: 5 }, { uid: 901, unitId: id, star: 2, items: [], x: 0, y: 0, bench: 6 });
    expect(M.starAfterBuying(p, id, 1)).toBe(3);
  });

  it("win and loss streaks pay gold every round", () => {
    const { m, p } = fresh(44);
    p.gold = 0;
    p.streak = 0;
    expect(M.roundIncome(m, p).streak).toBe(0);
    p.streak = 2; expect(M.roundIncome(m, p).streak).toBe(0);
    p.streak = 3; expect(M.roundIncome(m, p).streak).toBe(1);
    p.streak = -5; expect(M.roundIncome(m, p).streak).toBe(2);
    p.streak = 6; expect(M.roundIncome(m, p).streak).toBe(3);
    p.gold = 37; m.stage = 3; m.round = 2;
    expect(M.roundIncome(m, p)).toMatchObject({ base: 5, interest: 3, streak: 3, total: 11 });
    expect([[1, 2], [1, 3], [1, 4], [2, 1], [2, 2]].map(([a, b]) => M.passiveGold(a, b))).toEqual([2, 2, 3, 4, 5]);
  });

  it("CPUs: độ khó 0–100 tăng theo bậc xếp hạng, giới hạn tướng 3 sao theo điểm", () => {
    let r = 7;
    const rng = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
    const avg = (step: number) => { let t = 0; for (let i = 0; i < 40; i++) t += M.cpuDiffs(step, rng).reduce((a, b) => a + b, 0) / 7; return t / 40; };
    expect(M.cpuDiffs(0, rng).length).toBe(7);
    expect(avg(0)).toBeGreaterThan(25);
    expect(avg(0)).toBeLessThan(50);
    expect(avg(60)).toBeGreaterThan(35);
    expect(avg(119)).toBeGreaterThan(80);
    for (const d of M.cpuDiffs(119, rng)) expect(d).toBeLessThanOrEqual(100);
    const m = M.newMatch({ deck: deck(), name: "Tôi", rankStep: 60, seed: 45 });
    const p = m.players.find((x) => x.cpu)!;
    const cap = (d: number) => { p.diff = d; return M.star3Cap(p); };
    expect([0, 24, 25, 49, 50, 69, 70, 84, 85, 94, 95, 100].map(cap)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
    p.diff = 10; expect(M.knowsTraits(p)).toBe(false);
    p.diff = 30; expect(M.knowsTraits(p)).toBe(true);
    expect(M.star3Cap(M.human(m))).toBe(5);
  });

  it("high ranks: CPUs get copiers and three-star 4- and 5-gold carries", () => {
    const m0 = M.newMatch({ deck: deck(), name: "Tôi", rankStep: 105, seed: 3 });
    const strong = m0.players.find((x) => x.grade === "strong")!;
    m0.stage = 4;
    expect(M.cpuCopiers(m0, strong)).toEqual(["dup5", "dup5"]);
    expect(M.cpuCopiers({ ...m0, rankStep: 0 }, strong)).toEqual([]);
    expect(M.benchSize(strong)).toBe(M.BENCH + 9); // a wide bench to hold copies
    expect(M.cpuExtraBench("strong", 0)).toBe(0);
    expect(M.benchSize(M.human(m0))).toBe(M.BENCH);
    let dear3 = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const m = M.newMatch({ deck: deck(), name: "Tôi", rankStep: 105, seed: seed * 37 });
      for (let g = 0; m.phase !== "end" && g < 300; g++) {
        if (m.phase === "carousel") M.pickCarousel(m, m.carousel!.findIndex((c) => c.takenBy === null));
        else if (m.phase === "plan" || m.phase === "augment") { M.cpuPlan(m, M.human(m)); M.ready(m); }
        else if (m.phase === "combat") M.resolveCombat(m);
        else M.nextRound(m);
        for (const p of m.players) if (p.cpu && p.units.some((o) => o.star >= 3 && arenaUnit(o.unitId)!.cost >= 4)) { dear3++; break; }
        if (m.players.some((p) => p.cpu && p.units.some((o) => o.star >= 3 && arenaUnit(o.unitId)!.cost >= 4))) break;
      }
    }
    expect(dear3).toBeGreaterThanOrEqual(1); // with one shared pool (as in TFT) a 4- or 5-gold ★3 is rare
  });

  it("styles play their plan: fast players level to 8 early, rerollers stay low and three-star", () => {
    let fastLv8 = 0, fastN = 0, rerollStar3 = 0, rerollN = 0, strongPlace = 0, weakPlace = 0, strongN = 0, weakN = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const m = M.newMatch({ deck: deck(), name: "Tôi", rankStep: 70, seed: seed * 101 });
      const seen = new Map<number, { lv41: number; star3: boolean }>();
      for (let g = 0; m.phase !== "end" && g < 300; g++) {
        if (m.phase === "carousel") M.pickCarousel(m, m.carousel!.findIndex((c) => c.takenBy === null));
        else if (m.phase === "plan" || m.phase === "augment") {
          M.cpuPlan(m, M.human(m)); // the human plays like a CPU so the match runs to the end in view
          M.ready(m);
          for (const p of m.players.filter((x) => x.cpu)) {
            const s = seen.get(p.id) ?? { lv41: 0, star3: false };
            if (m.stage === 4 && m.round <= 2) s.lv41 = p.level; // level 8 by 4-1 or 4-2
            if (p.units.some((o) => o.star >= 3 && arenaUnit(o.unitId)!.cost <= 3)) s.star3 = true;
            seen.set(p.id, s);
          }
        } else if (m.phase === "combat") M.resolveCombat(m);
        else M.nextRound(m);
      }
      for (const p of m.players.filter((x) => x.cpu)) {
        const s = seen.get(p.id)!;
        if (p.style === "fast" && p.grade !== "weak" && s.lv41) { fastN++; if (s.lv41 >= 8) fastLv8++; }
        if (p.style === "reroll" && p.grade !== "weak") { rerollN++; if (s.star3) rerollStar3++; }
        // so máy điểm cao nhất với máy điểm thấp nhất của từng trận
        const cpus = m.players.filter((x) => x.cpu).sort((x, y) => (y.diff ?? 0) - (x.diff ?? 0));
        if (p === cpus[0] || p === cpus[1]) { strongN++; strongPlace += p.place; }
        if (p === cpus[5] || p === cpus[6]) { weakN++; weakPlace += p.place; }
      }
    }
    expect(fastLv8 / Math.max(1, fastN)).toBeGreaterThan(0.5);
    expect(rerollStar3 / Math.max(1, rerollN)).toBeGreaterThan(0.2); // matches often end before the third copy
    expect(strongPlace / strongN).toBeLessThan(weakPlace / weakN); // strong CPUs finish higher
  });

  it("chiêu có đạn bay: máu chỉ bị trừ khi đạn chạm, không phải ngay lúc tung", () => {
    // tướng có chiêu bắn đạn vào một mục tiêu (fx mặc định = bolt)
    const caster = us.find((u) => u.spell.fx.some((x) => x.k === "dmg" && x.w === "t" && !x.o.fx))!;
    expect(caster).toBeTruthy();
    const b = new ArenaBattle({ units: [{ unitId: caster.id, star: 2, x: 3, y: 7, items: [] }] }, { units: [{ unitId: us[0].id, star: 3, x: 3, y: 7, items: [] }] }, 3);
    const me = b.fighters.find((f) => f.side === 0)!;
    let checked = false;
    for (let i = 0; i < 600 && b.winner === null && !checked; i++) {
      const n = b.events.length;
      b.step();
      const shot = b.events.slice(n).find((e) => e.t === "vfx" && e.kind === "bolt" && e.fly);
      if (!shot || shot.t !== "vfx") continue;
      const foe = b.fighters.find((f) => f.side === 1)!;
      const hp = foe.hp, t0 = b.time;
      // không có sát thương chiêu nào trong khi đạn đang bay (trừ đòn đánh thường)
      const spellHits = () => b.events.filter((e) => e.t === "hit" && e.from === me.uid && !e.atk).length;
      const before = spellHits();
      while (b.time < t0 + shot.fly! - 0.06) b.step();
      expect(spellHits()).toBe(before);
      while (b.time < t0 + shot.fly! + 0.06) b.step();
      expect(spellHits()).toBeGreaterThan(before);
      expect(foe.hp).toBeLessThan(hp + 1);
      checked = true;
    }
    expect(checked).toBe(true);
  });
});
