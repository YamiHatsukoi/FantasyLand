import { describe, expect, it } from "vitest";
import { ARENAS, ARENA_PRICE, DEFAULT_ARENA, GEM_REWARD, arenaOf, arenaPrice } from "../src/tactics/engine/arenas";

describe("Tactics Fantasy: sân đấu", () => {
  it("có 30 sân, id không trùng, đủ 5 mức giá", () => {
    expect(ARENAS).toHaveLength(30);
    expect(new Set(ARENAS.map((a) => a.id)).size).toBe(30);
    for (const t of [1, 2, 3, 4, 5] as const) expect(ARENAS.filter((a) => a.tier === t).length).toBeGreaterThanOrEqual(5);
  });
  it("giá tăng theo mức, sân mặc định miễn phí", () => {
    expect(arenaPrice(arenaOf(DEFAULT_ARENA))).toBe(0);
    for (let t = 2; t <= 5; t++) expect(ARENA_PRICE[t as 2]).toBeGreaterThan(ARENA_PRICE[(t - 1) as 1]);
    expect(arenaOf("khong_co").id).toBe(DEFAULT_ARENA);
  });
  it("thưởng Ngọc giảm dần theo hạng", () => {
    for (let p = 2; p <= 8; p++) expect(GEM_REWARD[p]).toBeLessThan(GEM_REWARD[p - 1]);
  });
});
