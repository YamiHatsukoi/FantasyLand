import { describe, expect, it } from "vitest";
import { iconTables } from "../src/tactics/art";
import { GLYPHS } from "../src/tactics/glyphs";

describe("Tactics Fantasy: biểu tượng chiêu / Lõi", () => {
  it("mỗi chiêu và mỗi Lõi một cặp (hình, huy hiệu) riêng, đều là hình có thật", () => {
    const { spells, augs } = iconTables();
    for (const map of [spells, augs]) {
      const keys = [...map.values()].map((p) => p.join("|"));
      expect(new Set(keys).size).toBe(keys.length);
      for (const [m, b] of map.values()) { expect(GLYPHS[m]).toBeTruthy(); expect(GLYPHS[b]).toBeTruthy(); expect(m).not.toBe(b); }
    }
    expect(spells.size).toBe(60);
    expect(augs.size).toBeGreaterThanOrEqual(50);
  });
});
