import { describe, expect, it } from "vitest";
import * as M from "../src/tactics/engine/match";
import { arenaUnits } from "../src/tactics/engine/units";
import { ITEMS } from "../src/tactics/engine/items";

const us = arenaUnits();
const deck = () => M.fullDeck();

function check(m: M.MatchState) {
  for (const p of m.players) {
    expect(p.gold, p.name).toBeGreaterThanOrEqual(0);
    if (m.phase !== "combat") expect(M.onBoard(p).length, p.name).toBeLessThanOrEqual(M.boardSize(p));
    const bench = M.onBench(p).map((u) => u.bench);
    expect(new Set(bench).size).toBe(bench.length);
    for (const b of bench) expect(b).toBeLessThan(M.benchSize(p));
    const hexes = M.onBoard(p).map((u) => `${u.x},${u.y}`);
    expect(new Set(hexes).size).toBe(hexes.length);
    for (const u of p.units) {
      expect(u.items.length).toBeLessThanOrEqual(3);
      expect(u.bench === -1 || u.bench >= 0).toBe(true);
      if (u.bench < 0) expect(u.y).toBeGreaterThanOrEqual(4);
    }
    for (const n of Object.values(p.pool)) expect(n).toBeGreaterThanOrEqual(0);
  }
}

describe("arena match", () => {
  it("plays whole matches to the end with every place given once", () => {
    for (let s = 1; s <= 3; s++) {
      const m = M.newMatch({ deck: deck(), name: "Tôi", rankStep: s * 30, seed: s * 777 });
      for (let guard = 0; m.phase !== "end"; guard++) {
        expect(guard).toBeLessThan(200);
        if (m.phase === "carousel") expect(M.pickCarousel(m, m.carousel!.findIndex((c) => c.takenBy === null))).toBeNull();
        else if (m.phase === "augment" || m.phase === "plan") { M.cpuPlan(m, M.human(m)); M.ready(m); }
        else if (m.phase === "combat") M.resolveCombat(m);
        else M.nextRound(m);
        check(m);
      }
      expect(m.players.map((p) => p.place).sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
      expect(m.stage).toBeGreaterThanOrEqual(3);
      const sum = M.summary(m);
      expect(sum.standings.length).toBe(8);
      expect(M.human(m).augments.length).toBeGreaterThan(0);
    }
  }, 30000);

  it("rounds follow TFT: carousel, monsters, augments", () => {
    expect(M.roundKind(1, 1)).toBe("carousel");
    expect(M.roundKind(1, 3)).toBe("pve");
    expect(M.roundKind(2, 4)).toBe("carousel");
    expect(M.roundKind(3, 7)).toBe("pve");
    expect(M.roundKind(4, 2)).toBe("pvp");
    const m = M.newMatch({ deck: deck(), name: "Tôi", rankStep: 0, seed: 5 });
    expect(m.phase).toBe("carousel");
    M.pickCarousel(m, m.carousel!.findIndex((c) => c.takenBy === null));
    expect(M.roundLabel(m)).toBe("1-2");
    expect(M.human(m).units.length).toBe(1);
    expect(M.human(m).items.filter((i) => i !== "magnet").length).toBe(1);
    expect(M.human(m).items.filter((i) => i === "magnet").length).toBe(3); // 3 magnetic removers to start
    // passive gold as in TFT (2 at 1-2), and 2 experience every round
    expect(M.human(m).gold).toBe(2);
    expect(M.human(m).level).toBe(2);
    // monster rounds are a small pack of one weak monster
    expect(M.currentKind(m)).toBe("pve");
    expect(new Set(m.pve!.units.map((u) => u.unitId)).size).toBe(1);
    expect(m.pve!.mods?.hp).toBeLessThan(0);
  });

  it("shop, stars up to ★4, bench full, items", () => {
    const m = M.newMatch({ deck: deck(), name: "Tôi", rankStep: 0, seed: 9 });
    const p = M.human(m);
    p.units = [];
    const id = p.deck.find((d) => us.find((u) => u.id === d)!.cost === 1)!;
    p.gold = 999;
    const buyOne = () => { p.shop[0] = id; expect(M.buy(m, p, 0)).toBeNull(); };
    for (let i = 0; i < 3; i++) buyOne();
    expect(p.units.length).toBe(1);
    expect(p.units[0].star).toBe(2);
    for (let i = 0; i < 6; i++) buyOne();
    expect(p.units.length).toBe(1);
    expect(p.units[0].star).toBe(3);
    expect(p.pool[id]).toBe(M.COPIES[1] - 9);
    // one pool for all eight players, as in TFT
    expect(m.players[3].pool[id]).toBe(M.COPIES[1] - 9);
    // sell gives the copies back
    M.sell(m, p, p.units[0].uid);
    expect(p.pool[id]).toBe(M.COPIES[1]);
    // a full bench still lets you buy the third copy
    const other = p.deck.filter((d) => d !== id && us.find((u) => u.id === d)!.cost <= 2);
    for (let i = 0; i < M.BENCH; i++) { p.shop[0] = other[i]; expect(M.buy(m, p, 0)).toBeNull(); }
    p.shop[0] = id; expect(M.buy(m, p, 0)).toBe("Hàng chờ đã đầy.");
    p.units[0].unitId = id; p.units[1].unitId = id;
    expect(M.buy(m, p, 0)).toBeNull();
    expect(p.units.find((u) => u.unitId === id)!.star).toBe(2);
    // items: two components on a unit make a finished item
    const u = p.units[0];
    p.items = ["sword", "sword", "thief"];
    expect(M.giveItem(m, p, 0, u.uid)).toBeNull();
    expect(M.giveItem(m, p, 0, u.uid)).toBeNull();
    expect(u.items).toEqual(["deathblade"]);
    expect(M.giveItem(m, p, 0, u.uid)).not.toBeNull(); // thief needs an empty unit
    p.items = ["bow", "rod"];
    expect(M.craft(m, p, 0, 1)).toBeNull();
    expect(ITEMS[p.items[0]].component).toBeFalsy();
  });

  it("earned stats stay with the unit and add up when it stars up", () => {
    const m = M.newMatch({ deck: deck(), name: "Tôi", rankStep: 0, seed: 21 });
    const p = M.human(m);
    p.units = [];
    p.gold = 99;
    const id = p.deck.find((d) => us.find((u) => u.id === d)!.cost === 1)!;
    for (let i = 0; i < 3; i++) { p.shop[0] = id; if (i < 2) { M.buy(m, p, 0); p.units[p.units.length - 1].bonus = { ap: 4 }; } else M.buy(m, p, 0); }
    expect(p.units.length).toBe(1);
    expect(p.units[0].bonus).toEqual({ ap: 8 });
    expect(M.placed({ ...p, units: [{ ...p.units[0], bench: -1, x: 3, y: 4 }] })[0].bonus).toEqual({ ap: 8 });
  });
  it("magnetic removers: 3 to start, 1 more each stage, and they take all items off a unit", () => {
    const m = M.newMatch({ deck: deck(), name: "Tôi", rankStep: 0, seed: 31 });
    const p = M.human(m);
    const magnets = () => p.items.filter((i) => i === "magnet").length;
    expect(magnets()).toBe(3);
    p.units = [];
    p.gold = 50;
    p.shop[0] = p.deck[0];
    M.buy(m, p, 0);
    const u = p.units[0];
    u.items = ["deathblade", "sword"];
    expect(M.giveItem(m, p, p.items.indexOf("magnet"), u.uid)).toBeNull();
    expect(u.items).toEqual([]);
    expect(p.items).toContain("deathblade");
    expect(magnets()).toBe(2);
    expect(M.giveItem(m, p, p.items.indexOf("magnet"), u.uid)).not.toBeNull(); // nothing to take off
    // play on to stage 2: one more magnet
    for (let g = 0; g < 60 && !(m.stage === 2 && m.round === 1) && m.phase !== "end"; g++) {
      if (m.phase === "carousel") M.pickCarousel(m, m.carousel!.findIndex((c) => c.takenBy === null));
      else if (m.phase === "plan" || m.phase === "augment") { M.ready(m); }
      else if (m.phase === "combat") M.resolveCombat(m);
      else M.nextRound(m);
    }
    expect(magnets()).toBe(3);
  });
  it("a component combines with any component the unit carries, even with three items", () => {
    const m = M.newMatch({ deck: deck(), name: "Tôi", rankStep: 0, seed: 32 });
    const p = M.human(m);
    p.units = [];
    p.gold = 50;
    p.shop[0] = p.deck[0];
    M.buy(m, p, 0);
    const u = p.units[0];
    u.items = ["sword", "deathblade", "warmog"];
    p.items = ["bow"];
    expect(M.giveItem(m, p, 0, u.uid)).toBeNull();
    expect(u.items).toEqual(["giantslayer", "deathblade", "warmog"]);
  });
  it("board size follows the level; moving and levelling", () => {
    const m = M.newMatch({ deck: deck(), name: "Tôi", rankStep: 0, seed: 11 });
    const p = M.human(m);
    p.units = [];
    p.gold = 100;
    for (let i = 0; i < 4; i++) { p.shop[0] = p.deck[i]; M.buy(m, p, 0); }
    const [a, b] = p.units;
    expect(M.moveUnit(m, p, a.uid, { x: 3, y: 4 })).toBeNull();
    expect(M.moveUnit(m, p, b.uid, { x: 2, y: 4 })).not.toBeNull(); // level 1: one unit
    expect(M.moveUnit(m, p, b.uid, { x: 3, y: 2 })).not.toBeNull(); // enemy half
    expect(M.buyXp(m, p)).toBeNull();
    expect(p.level).toBe(3);
    expect(M.moveUnit(m, p, b.uid, { x: 2, y: 4 })).toBeNull();
    expect(M.moveUnit(m, p, b.uid, { x: 3, y: 4 })).toBeNull(); // swap
    expect(a.bench).toBe(-1);
    expect([a.x, a.y]).toEqual([2, 4]);
  });

  it("every match uses all 60 units (13/13/13/12/9) from one shared pool", () => {
    const costs = (d: string[]) => [1, 2, 3, 4, 5].map((c) => d.filter((id) => us.find((u) => u.id === id)!.cost === c).length);
    const full = M.fullDeck();
    expect(new Set(full).size).toBe(60);
    expect(costs(full)).toEqual([13, 13, 13, 12, 9]);
    const m = M.newMatch({ deck: full, name: "Tôi", rankStep: 0, seed: 5 });
    for (const p of m.players) expect(p.pool).toBe(m.players[0].pool);
    // a saved match comes back with one pool again
    const back = JSON.parse(JSON.stringify(m)) as M.MatchState;
    M.relinkPool(back);
    for (const p of back.players) expect(p.pool).toBe(back.players[0].pool);
  });
});

describe("Tactics Fantasy: Lõi và trang bị Mùa 18", () => {
  it("mỗi Lõi chọn được và trận vẫn chạy tới cuối", async () => {
    const { AUGMENTS } = await import("../src/tactics/engine/augments");
    AUGMENTS.forEach((a, i) => {
      const m = M.newMatch({ deck: M.fullDeck(), name: "Tôi", rankStep: 30, seed: 900 + i });
      const p = M.human(m);
      p.augmentOffer = [a.id];
      expect(M.pickAugment(m, p, a.id), a.id).toBeNull();
      for (let g = 0; m.phase !== "end" && g < 120; g++) {
        if (m.phase === "carousel") M.pickCarousel(m, m.carousel!.findIndex((c) => c.takenBy === null));
        else if (m.phase === "plan" || m.phase === "augment") { M.cpuPlan(m, p); M.ready(m); }
        else if (m.phase === "combat") M.resolveCombat(m);
        else M.nextRound(m);
        check(m);
        if (p.place) break;
      }
      expect(p.gold, a.id).toBeGreaterThanOrEqual(0);
    });
  }, 120000);
  it("Lò Đúc Lại đổi trang bị cùng loại; Xẻng / Chảo ghép ấn", () => {
    const m = M.newMatch({ deck: M.fullDeck(), name: "Tôi", rankStep: 0, seed: 5 });
    const p = M.human(m);
    p.units = []; p.gold = 50;
    p.shop[0] = p.deck[0];
    M.buy(m, p, 0);
    const u = p.units[0];
    u.items = ["sword", "deathblade"];
    p.items = ["reforge"];
    expect(M.giveItem(m, p, 0, u.uid)).toBeNull();
    expect(u.items.length).toBe(0);
    expect(p.items.length).toBe(2);
    expect(ITEMS[p.items[0]].component).toBe(true);
    expect(ITEMS[p.items[1]].component).toBeFalsy();
    expect(ITEMS["em_t_hoa"].parts).toEqual(["seal", "sword"]);
    expect(ITEMS["em_h_xathu"].parts).toEqual(["pan", "bow"]);
  });

  it("đồ rơi từ vòng quái thành quả cầu, bấm mới nhặt; vào trận thì tự nhặt nốt", () => {
    const m = M.newMatch({ deck: deck(), name: "Tôi", rankStep: 0, seed: 9 });
    M.pickCarousel(m, m.carousel!.findIndex((c) => c.takenBy === null));
    const p = M.human(m);
    const items0 = p.items.length;
    M.ready(m);
    M.resolveCombat(m);
    const orbs = p.orbs ?? [];
    expect(orbs.length).toBeGreaterThan(0);
    expect(p.items.length).toBe(items0); // chưa nhặt thì chưa có
    for (const o of orbs) expect(o.y).toBeLessThan(4);
    const first = orbs[0];
    expect(M.collectOrb(m, p, first.id)?.id).toBe(first.id);
    expect(M.collectOrb(m, p, first.id)).toBeNull();
    M.nextRound(m);
    M.ready(m);
    expect(p.orbs?.length ?? 0).toBe(0);
    expect(p.items.length).toBeGreaterThan(items0);
  });
});
