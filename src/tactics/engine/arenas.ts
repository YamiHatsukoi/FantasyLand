/**
 * Tactics Fantasy: 30 sân đấu mua bằng Ngọc (💎) kiếm từ các trận đấu.
 * Sân chỉ đổi hình ảnh, không đổi luật. 5 mức giá theo độ phức tạp:
 *  - Mức 1: đổi bảng màu đất / sàn / cây / hoa.
 *  - Mức 2: thêm cờ, đèn, hoa văn giữa sân, hạt bay.
 *  - Mức 3: thêm công trình (cột đổ, hồ nước, pha lê, nấm phát sáng…).
 *  - Mức 4: nhiều công trình + hiệu ứng (dung nham, tượng, trăng…).
 *  - Mức 5: cảnh động lớn (đảo bay, cực quang, biển mây, vũ trụ).
 * Hình dựng ở src/tactics/three/arena.ts từ dữ liệu này.
 */

export type ArenaTier = 1 | 2 | 3 | 4 | 5;
export type BoardCut = "slab" | "brick" | "tile" | "plank" | "check" | "cobble";
export type Emblem = "compass" | "sun" | "moon" | "rune" | "flower" | "star" | "wave" | "none";
export type LanternKind = "stone" | "torch" | "brazier" | "crystal" | "none";
export type ParticleKind = "petal" | "leaf" | "snow" | "ember" | "firefly" | "star" | "bubble" | "ash" | "mote";
export type GroundKind = "grass" | "island" | "void";

export type ArenaExtra =
  | { k: "pond"; color: string; glow?: boolean }
  | { k: "sea"; color: string }
  | { k: "clouds" }
  | { k: "pillars"; color: string; n?: number }
  | { k: "crystals"; color: string; n?: number }
  | { k: "rocks"; color: string; n?: number }
  | { k: "mushrooms"; color: string; n?: number }
  | { k: "statues"; color: string }
  | { k: "floaters"; color: string; top: string }
  | { k: "aurora"; colors: [string, string] }
  | { k: "moon"; color: string }
  | { k: "lightbeams"; color: string };

export interface ArenaTheme {
  id: string;
  name: string;
  tier: ArenaTier;
  icon: string;
  desc: string;
  /** Bầu trời: màu đỉnh, màu chân trời; sương mù. */
  sky: [string, string];
  fog: string;
  fogNear?: number;
  hemi: [string, string, number];
  sun: [string, number];
  ground: GroundKind;
  /** Bảng màu đất (sáng → tối, 5 sắc) + đốm hoa / đá trên đất. */
  grass: string[];
  speck: string[];
  board: { pal: string[]; hi: string; grout: string; band: string; inlay: string; line: string; emblem: Emblem; ink: [string, string]; cut: BoardCut };
  wall: string[];
  wood: string[];
  rim: string;
  lantern: { kind: LanternKind; glow: string; stone: [string, string] };
  flags?: [string, string];
  trees: { types: string[]; n: number };
  /** Bảng màu cánh hoa (sáng, vừa, tối) cho bụi hoa quanh sân. */
  flowers: string[][];
  flowerN: number;
  particles?: { kind: ParticleKind; color: string; n: number };
  extras: ArenaExtra[];
}

/** Giá theo mức (Ngọc). Sân mặc định miễn phí. */
export const ARENA_PRICE: Record<ArenaTier, number> = { 1: 300, 2: 800, 3: 1600, 4: 3000, 5: 5000 };
export const TIER_NAME: Record<ArenaTier, string> = { 1: "Thường", 2: "Tinh xảo", 3: "Hiếm", 4: "Sử thi", 5: "Huyền thoại" };
/** Ngọc nhận theo hạng sau mỗi trận (chỉ số = hạng). */
export const GEM_REWARD = [0, 220, 160, 120, 90, 50, 35, 25, 15];
export const DEFAULT_ARENA = "den_rung";

const FLOWERS = {
  meadow: [["#ffe8f0", "#ff9ac0", "#d05a8a"], ["#fffbe0", "#ffe060", "#d09a20"], ["#f0f4ff", "#a8c0ff", "#5a6ad0"], ["#ffffff", "#f0f0f0", "#b8b8c8"]],
  pink: [["#fff0f6", "#ffb0d0", "#e0609a"], ["#ffffff", "#ffd8e8", "#d890b0"], ["#fff4fa", "#f8a0c8", "#b8507e"], ["#fffbe0", "#ffe8a0", "#d8b050"]],
  purple: [["#f4e8ff", "#c89aff", "#8a5ad8"], ["#e8e0ff", "#a888f0", "#6a4ab8"], ["#fff0ff", "#e0a0f0", "#a050b8"], ["#ffffff", "#e0d8f0", "#a8a0c0"]],
  frost: [["#ffffff", "#d8f0ff", "#88b8e0"], ["#f0faff", "#b0e0ff", "#5a98d0"], ["#ffffff", "#e8e8f8", "#a0a8c8"], ["#e8fff8", "#a0f0e0", "#50b0a0"]],
  fire: [["#fff0b0", "#ffa040", "#c85020"], ["#ffe0a0", "#ff7040", "#b02818"], ["#fff8d0", "#ffd040", "#c08010"], ["#ffd0c0", "#f05a48", "#902020"]],
  dark: [["#e0b0ff", "#a050e0", "#5a2088"], ["#ffb0b0", "#d04040", "#701818"], ["#d0d0e0", "#8888a8", "#484860"], ["#b0ffd0", "#40c080", "#186040"]],
  sea: [["#fff0f0", "#ff8aa0", "#c84a68"], ["#f0fff8", "#60e0c0", "#209080"], ["#fffbe0", "#ffc860", "#c88020"], ["#f0f0ff", "#a0a0ff", "#5050c0"]],
  gold: [["#fffbe0", "#ffe060", "#d09a20"], ["#ffffff", "#fff0b0", "#d8c070"], ["#fff0d0", "#ffc070", "#c07830"], ["#fffbe0", "#f8f0c0", "#c8b880"]],
};

const BASE: ArenaTheme = {
  id: "", name: "", tier: 1, icon: "", desc: "",
  sky: ["#5a98d8", "#bcdcf4"], fog: "#a8cce4", hemi: ["#e8f4ff", "#6a7a48", 1.2], sun: ["#fff1d8", 2.4],
  ground: "grass",
  grass: ["#8ccc62", "#6eb24c", "#589a40", "#447e34", "#2e5e26"],
  speck: ["#fff4b0", "#ffffff", "#ffb8d0", "#b8d8ff"],
  board: { pal: ["#e2d7bd", "#d6caae", "#cbbd9f", "#bfb093"], hi: "#ece3cc", grout: "#9a8c70", band: "#7a6a50", inlay: "#d8b468", line: "#a8946c", emblem: "compass", ink: ["#e8d098", "#b89860"], cut: "slab" },
  wall: ["#c8b8a0", "#ae9c82", "#8c7a62", "#6a5a46", "#3e3428"],
  wood: ["#b8855a", "#a07048", "#865a38", "#6a4428", "#4a2e1a"],
  rim: "#b8a888",
  lantern: { kind: "stone", glow: "#ffb860", stone: ["#b8b0a0", "#7a7468"] },
  flags: ["#b83a3a", "#3a5ab8"],
  trees: { types: ["oak", "oak", "autumn", "pine"], n: 40 },
  flowers: FLOWERS.meadow, flowerN: 90,
  extras: [],
};
type Patch = Partial<Omit<ArenaTheme, "board" | "lantern" | "trees">> & { board?: Partial<ArenaTheme["board"]>; lantern?: Partial<ArenaTheme["lantern"]>; trees?: Partial<ArenaTheme["trees"]> };
const A = (p: Patch): ArenaTheme => ({
  ...BASE, ...p,
  board: { ...BASE.board, ...p.board },
  lantern: { ...BASE.lantern, ...p.lantern },
  trees: { ...BASE.trees, ...p.trees },
  flags: "flags" in p ? p.flags : p.tier && p.tier >= 2 ? BASE.flags : undefined,
} as ArenaTheme);

// bảng màu dùng lại
const SAND = ["#f4dca0", "#e4c486", "#d0aa6c", "#b48c54", "#7a5a34"];
const SNOW = ["#ffffff", "#eef4fa", "#d8e4f0", "#b8c8dc", "#7a8ca8"];
const MARBLE = { pal: ["#f4f2ee", "#e8e6e2", "#dcdad6", "#d0cec8"], hi: "#ffffff", grout: "#b8b4ac", band: "#8a8478", inlay: "#e0b850", line: "#c8c0b0" };
const DARKSTONE = { pal: ["#5a5866", "#504e5c", "#464452", "#3c3a48"], hi: "#706e7c", grout: "#2a2834", band: "#1e1c26", inlay: "#8a6ad0", line: "#5a4a80" };
const SLATE = ["#a0a0a8", "#86868e", "#6c6c74", "#52525a", "#2e2e34"];
const DARKWOOD = ["#8a5a3a", "#74482c", "#5e3820", "#482816", "#2a160a"];

export const ARENAS: ArenaTheme[] = [
  // ================================================================ Mức 1: đổi bảng màu
  A({ id: "den_rung", name: "Sân Đền Rừng", tier: 1, icon: "🌳", desc: "Sân đá giữa rừng xanh, đèn lồng đá bốn góc. Sân mặc định.",
    flags: ["#b83a3a", "#3a5ab8"], particles: { kind: "petal", color: "#ffd8e8", n: 30 } }),
  A({ id: "dong_co", name: "Đồng Cỏ Gió", tier: 1, icon: "🌾", desc: "Thảo nguyên vàng nắng, sàn sa thạch.",
    sky: ["#6aaae8", "#d8ecf8"], grass: ["#c8d870", "#a8c058", "#88a448", "#6a843a", "#46582a"], speck: ["#fff4b0", "#ffe080", "#ffffff", "#f0c060"],
    board: { pal: ["#ead8b0", "#e0cca0", "#d4be90", "#c8b080"], grout: "#a89068", cut: "brick", emblem: "sun" },
    trees: { types: ["autumn", "golden", "oak"], n: 26 }, flowers: FLOWERS.gold }),
  A({ id: "oc_dao", name: "Ốc Đảo Cát", tier: 1, icon: "🏜️", desc: "Sân đất nung giữa sa mạc, vài cụm cây bên vũng nước.",
    sky: ["#4a9ae0", "#f4e4c0"], fog: "#f0dcb0", hemi: ["#fff4e0", "#a08050", 1.25], sun: ["#ffe8c0", 2.7], grass: SAND, speck: ["#c8a070", "#e8d0a0", "#a88050", "#fff0c8"],
    board: { pal: ["#d89a6a", "#cc8c5c", "#bf7e50", "#b07046"], hi: "#eab088", grout: "#8a5434", band: "#6a3a20", inlay: "#f0c870", line: "#9a6440", cut: "brick", emblem: "sun" },
    wall: ["#e4c48a", "#d0aa70", "#b48c54", "#8a6a3c", "#5a4026"], trees: { types: ["golden", "jade"], n: 12 }, flowers: FLOWERS.fire, flowerN: 30, lantern: { kind: "torch", glow: "#ffa040" } }),
  A({ id: "tuyet_bac", name: "Sân Tuyết Bắc", tier: 1, icon: "❄️", desc: "Sàn đá xanh xám phủ tuyết, rừng thông trắng.",
    sky: ["#8ab0d8", "#e8f0f8"], fog: "#dce8f4", hemi: ["#f0f8ff", "#a0b0c8", 1.35], sun: ["#f0f4ff", 2.2], grass: SNOW, speck: ["#ffffff", "#d0e4f8", "#b8d0e8", "#ffffff"],
    board: { pal: ["#c8d0dc", "#bcc4d0", "#b0b8c4", "#a4acb8"], hi: "#e8f0f8", grout: "#7a8494", band: "#5a6474", inlay: "#a8d8ff", line: "#8a98b0", ink: ["#e0f0ff", "#8aa8c8"] },
    wall: ["#c8ccd4", "#aab0ba", "#8a92a0", "#6a7280", "#3a4250"], trees: { types: ["snowpine", "snowpine", "frost"], n: 34 }, flowers: FLOWERS.frost, flowerN: 40 }),
  A({ id: "thu_vang", name: "Rừng Thu Vàng", tier: 1, icon: "🍁", desc: "Lá phong đỏ vàng rơi trên sàn gỗ cũ.",
    sky: ["#7aa0d0", "#f4dcb8"], fog: "#f0d8b8", sun: ["#ffe0b0", 2.5], grass: ["#c8b060", "#b0944c", "#94783c", "#785e30", "#4a3a20"], speck: ["#f08030", "#e05020", "#ffc040", "#a83020"],
    board: { pal: ["#c89a6a", "#bc8e5e", "#b08252", "#a47648"], hi: "#dcb084", grout: "#7a5434", band: "#5a3a20", inlay: "#f0a040", line: "#8a6040", cut: "plank", emblem: "flower", ink: ["#f0b060", "#a06030"] },
    trees: { types: ["autumn", "autumn", "crimson", "golden"], n: 38 }, flowers: FLOWERS.fire, particles: { kind: "leaf", color: "#f08030", n: 40 } }),
  A({ id: "dao_hong", name: "Vườn Đào Hồng", tier: 1, icon: "🌸", desc: "Sàn lát gạch trắng dưới tán hoa đào.",
    sky: ["#88b8e8", "#fce8f0"], fog: "#f8e0ec", grass: ["#a8d878", "#8cc062", "#74a850", "#5a8a40", "#3a5e2a"], speck: ["#ffd0e0", "#ffffff", "#ffb0d0", "#fff0f6"],
    board: { pal: ["#f4ece8", "#ece2de", "#e4d8d4", "#dccecb"], hi: "#ffffff", grout: "#c0a8a8", band: "#a07888", inlay: "#f090b8", line: "#d0a8b8", cut: "tile", emblem: "flower", ink: ["#ffb0d0", "#c07090"] },
    trees: { types: ["sakura", "sakura", "oak"], n: 36 }, flowers: FLOWERS.pink, particles: { kind: "petal", color: "#ffb8d8", n: 50 } }),
  A({ id: "dam_reu", name: "Đầm Rêu", tier: 1, icon: "🐸", desc: "Đá cũ phủ rêu xanh giữa đầm lầy âm u.",
    sky: ["#5a7a7a", "#a8c0b0"], fog: "#90a898", fogNear: 30, hemi: ["#c8e0d0", "#3a4a30", 1.1], sun: ["#e0f0d0", 1.9], grass: ["#6a9a50", "#527e3e", "#3e6430", "#2c4a24", "#1a2e16"], speck: ["#a0c080", "#c8e0a0", "#6a8a50", "#e0f0c0"],
    board: { pal: ["#9aa48a", "#8c987e", "#7e8a70", "#727e64"], hi: "#b0bca0", grout: "#4a5a3a", band: "#3a4a2c", inlay: "#a0d070", line: "#5a7048", cut: "cobble", emblem: "none" },
    wall: ["#8a9a78", "#728262", "#5a6a4c", "#44523a", "#283224"], trees: { types: ["darkpine", "oak", "dead"], n: 40 }, flowers: FLOWERS.dark, flowerN: 50, particles: { kind: "firefly", color: "#d0ff80", n: 30 } }),

  // ================================================================ Mức 2: thêm cờ, đèn, hoa văn, hạt bay
  A({ id: "ben_chai", name: "Bến Làng Chài", tier: 2, icon: "⛵", desc: "Sàn ván gỗ cạnh hai hồ nước trong.",
    sky: ["#4a98e0", "#d0ecfc"], board: { pal: ["#c8a070", "#bc9464", "#b08858", "#a47c4e"], hi: "#dcb88c", grout: "#7a5a38", band: "#5a3e24", inlay: "#e0d0a0", line: "#8a6a44", cut: "plank", emblem: "wave", ink: ["#f0e0b0", "#9a7a50"] },
    flags: ["#e8e0d0", "#3a7ab8"], trees: { types: ["oak", "jade", "pine"], n: 30 }, particles: { kind: "mote", color: "#ffffff", n: 24 },
    extras: [{ k: "pond", color: "#3a9ad8" }] }),
  A({ id: "ky_dai", name: "Kỳ Đài Hoàng Gia", tier: 2, icon: "👑", desc: "Sàn cẩm thạch bàn cờ, cờ đỏ chỉ vàng.",
    board: { ...MARBLE, cut: "check", emblem: "sun", ink: ["#f0d070", "#b08820"] }, wall: ["#f0ece4", "#dcd6cc", "#c4bcb0", "#a49a8c", "#6a6258"], rim: "#e8e0d0",
    flags: ["#c82a2a", "#e0b030"], lantern: { kind: "brazier", glow: "#ffc060", stone: ["#e8e0d0", "#a89880"] }, trees: { types: ["pine", "oak"], n: 32 }, flowers: FLOWERS.gold, particles: { kind: "mote", color: "#ffe8a0", n: 30 } }),
  A({ id: "chua_co", name: "Sân Chùa Cổ", tier: 2, icon: "⛩️", desc: "Sàn gỗ sẫm, đèn đỏ, lá phong đỏ rực.",
    sky: ["#6a90c8", "#f8e0c8"], fog: "#f0d8c8", board: { pal: ["#8a5a3a", "#7e4e30", "#724428", "#663a22"], hi: "#a87454", grout: "#3a2010", band: "#2a1608", inlay: "#e04030", line: "#5a3018", cut: "plank", emblem: "flower", ink: ["#f06048", "#801818"] },
    wood: DARKWOOD, rim: "#6a3a24", flags: ["#d02a20", "#202020"], lantern: { kind: "stone", glow: "#ff6040", stone: ["#a8a098", "#6a645c"] },
    trees: { types: ["crimson", "crimson", "sakura", "pine"], n: 36 }, flowers: FLOWERS.fire, particles: { kind: "leaf", color: "#e83a28", n: 36 } }),
  A({ id: "hang_voi", name: "Hang Đá Vôi", tier: 2, icon: "🪨", desc: "Bãi đá xám, sàn đá phiến, bụi bay trong nắng.",
    sky: ["#7898b8", "#d8e0e8"], fog: "#c8d0d8", grass: SLATE, speck: ["#c8c8d0", "#e0e0e8", "#8a8a92", "#a0c080"],
    board: { pal: ["#b8b8c0", "#acacb4", "#a0a0a8", "#94949c"], hi: "#d0d0d8", grout: "#5a5a62", band: "#3e3e46", inlay: "#c8c8d8", line: "#7a7a84", cut: "cobble", emblem: "compass", ink: ["#e0e0e8", "#80808a"] },
    wall: SLATE, flags: ["#5a6a7a", "#a8a8a8"], trees: { types: ["pine", "dead"], n: 18 }, flowers: FLOWERS.frost, flowerN: 30, particles: { kind: "mote", color: "#e8e0d0", n: 30 },
    extras: [{ k: "rocks", color: "#8a8a92", n: 18 }] }),
  A({ id: "oai_huong", name: "Thung Oải Hương", tier: 2, icon: "💜", desc: "Đồi oải hương tím, sàn gạch hoa.",
    sky: ["#8a90e0", "#f0dcf4"], fog: "#e8d8f0", grass: ["#90b870", "#78a05c", "#62884a", "#4c6e3a", "#30482a"], speck: ["#c89aff", "#a878f0", "#e0c8ff", "#ffffff"],
    board: { pal: ["#e8e0ec", "#ded6e4", "#d4ccda", "#cac2d0"], hi: "#f8f4fc", grout: "#9a8aa8", band: "#6a5a80", inlay: "#b488f0", line: "#a898b8", cut: "tile", emblem: "flower", ink: ["#d0b0ff", "#7a5ab0"] },
    flags: ["#7a4ac0", "#f0f0f0"], trees: { types: ["dusk", "oak"], n: 28 }, flowers: FLOWERS.purple, flowerN: 140, particles: { kind: "petal", color: "#c8a0ff", n: 40 } }),
  A({ id: "ho_ngoc", name: "Hồ Ngọc Bích", tier: 2, icon: "🟢", desc: "Sàn đá xanh ngọc giữa hồ nước biếc.",
    sky: ["#4ab0c8", "#d0f4f0"], fog: "#b8e8e0", grass: ["#80d0a0", "#64b888", "#4c9c70", "#38805a", "#205040"],
    board: { pal: ["#a8d8c8", "#9ccebe", "#90c4b4", "#84b8a8"], hi: "#c8f0e0", grout: "#4a8070", band: "#2a5a4a", inlay: "#e0f8f0", line: "#5a9a88", emblem: "wave", ink: ["#e0fff8", "#3a8a78"] },
    flags: ["#2a9a80", "#f0f0e0"], lantern: { kind: "stone", glow: "#80ffe0" }, trees: { types: ["jade", "jade", "pine"], n: 32 }, flowers: FLOWERS.sea, particles: { kind: "firefly", color: "#a0ffe0", n: 26 },
    extras: [{ k: "pond", color: "#2ab8b0" }] }),
  A({ id: "sa_mac_dem", name: "Sa Mạc Đêm", tier: 2, icon: "🌙", desc: "Đêm sa mạc đầy sao, đuốc cháy quanh sân.",
    sky: ["#0a1430", "#3a3a68"], fog: "#2a2a50", fogNear: 35, hemi: ["#8a9ad8", "#4a3a2a", 1.5], sun: ["#c0ccff", 1.8], grass: ["#a89070", "#8a7458", "#6e5a44", "#544434", "#2e2620"], speck: ["#c8b090", "#e0d0b0", "#8a7458", "#fff0c0"],
    board: { pal: ["#a87a58", "#9c6e4e", "#906446", "#84583e"], hi: "#c09070", grout: "#4a3020", band: "#2e1c10", inlay: "#ffc060", line: "#6a4a30", cut: "brick", emblem: "star", ink: ["#ffe0a0", "#8a5a30"] },
    wall: ["#a88a68", "#8a6e50", "#6e563c", "#52402c", "#2e2418"], flags: ["#3a2a8a", "#e0a030"], lantern: { kind: "torch", glow: "#ff9a40" },
    trees: { types: ["dead", "golden"], n: 10 }, flowers: FLOWERS.fire, flowerN: 20, particles: { kind: "star", color: "#ffffff", n: 60 } }),

  // ================================================================ Mức 3: công trình
  A({ id: "tan_tich", name: "Tàn Tích Cổ Thành", tier: 3, icon: "🏛️", desc: "Cột đá đổ quanh sàn phủ rêu, khắc phù văn cổ.",
    sky: ["#6a90b8", "#e0e4d0"], fog: "#c8d0b8", board: { pal: ["#c0b8a0", "#b4ac94", "#a8a088", "#9c947c"], hi: "#d8d0b8", grout: "#6a6450", band: "#4a4434", inlay: "#80c060", line: "#7a7460", cut: "cobble", emblem: "rune", ink: ["#a8e080", "#4a6a30"] },
    flags: ["#6a7a4a", "#c8b890"], trees: { types: ["oak", "darkpine", "pine"], n: 30 }, particles: { kind: "mote", color: "#e8f0c0", n: 30 },
    extras: [{ k: "pillars", color: "#c8bca0", n: 10 }, { k: "rocks", color: "#8a8a78", n: 10 }] }),
  A({ id: "dong_bang", name: "Đồng Băng Pha Lê", tier: 3, icon: "💎", desc: "Sàn băng giữa rừng pha lê, tuyết rơi lặng lẽ.",
    sky: ["#6aa0d8", "#e8f8ff"], fog: "#d8ecf8", hemi: ["#f0faff", "#8ab0d0", 1.4], sun: ["#e8f4ff", 2.2], grass: SNOW, speck: ["#ffffff", "#b8e0ff", "#d8f0ff", "#ffffff"],
    board: { pal: ["#c8e4f4", "#bcdcf0", "#b0d2ea", "#a4c8e4"], hi: "#f0faff", grout: "#6a9ac0", band: "#3a6a98", inlay: "#ffffff", line: "#8ab8d8", cut: "tile", emblem: "star", ink: ["#ffffff", "#5a90c0"] },
    wall: ["#d8e8f4", "#b8d0e4", "#90b0cc", "#6a8cac", "#3a5a7a"], flags: ["#4a8ad8", "#ffffff"], lantern: { kind: "crystal", glow: "#8ad8ff" },
    trees: { types: ["frost", "snowpine"], n: 32 }, flowers: FLOWERS.frost, flowerN: 30, particles: { kind: "snow", color: "#ffffff", n: 90 },
    extras: [{ k: "crystals", color: "#8ad8ff", n: 12 }] }),
  A({ id: "rung_nam", name: "Rừng Nấm Phát Quang", tier: 3, icon: "🍄", desc: "Rừng đêm, nấm khổng lồ phát sáng, đom đóm khắp nơi.",
    sky: ["#101830", "#2a3a5a"], fog: "#1a2a40", fogNear: 30, hemi: ["#7a9ad8", "#2a3a30", 1.4], sun: ["#a8c8ff", 1.6], grass: ["#3a6a5a", "#2c5448", "#204036", "#162e28", "#0a1a16"], speck: ["#60e0c0", "#a0ffe0", "#40a090", "#c0fff0"],
    board: { pal: ["#5a6a78", "#50606e", "#465664", "#3c4c5a"], hi: "#7a8a98", grout: "#202a34", band: "#141c24", inlay: "#60f0d0", line: "#3a5a6a", cut: "cobble", emblem: "rune", ink: ["#80ffe0", "#206060"] },
    wall: ["#5a6a70", "#46565c", "#344248", "#222e34", "#10181c"], flags: ["#2a8a7a", "#6a3aa8"], lantern: { kind: "crystal", glow: "#60f0d0", stone: ["#6a7a80", "#3a4a50"] },
    trees: { types: ["darkpine", "dusk"], n: 30 }, flowers: FLOWERS.dark, flowerN: 40, particles: { kind: "firefly", color: "#a0ffd0", n: 70 },
    extras: [{ k: "mushrooms", color: "#40e0d0", n: 14 }] }),
  A({ id: "dau_truong_do", name: "Đấu Trường Cát Đỏ", tier: 3, icon: "⚔️", desc: "Đấu trường cát đỏ, cột đá, chậu lửa rực.",
    sky: ["#4a88d0", "#f8dcb0"], fog: "#f0c898", sun: ["#ffd8a0", 2.6], grass: ["#e0a070", "#cc8a5c", "#b4744a", "#965c3a", "#5e3622"], speck: ["#f0c090", "#a85a30", "#ffe0b0", "#804020"],
    board: { pal: ["#e0b088", "#d4a47c", "#c89870", "#bc8c66"], hi: "#f0c8a0", grout: "#8a5a3a", band: "#5a321c", inlay: "#ffd060", line: "#a06a44", cut: "slab", emblem: "sun", ink: ["#ffe090", "#a05a20"] },
    wall: SAND, flags: ["#c82a2a", "#f0c030"], lantern: { kind: "brazier", glow: "#ff8a30", stone: ["#c8a888", "#7a6048"] },
    trees: { types: ["golden", "autumn"], n: 14 }, flowers: FLOWERS.fire, flowerN: 30, particles: { kind: "ember", color: "#ffb060", n: 30 },
    extras: [{ k: "pillars", color: "#e0c8a0", n: 12 }, { k: "rocks", color: "#b07850", n: 8 }] }),
  A({ id: "vuon_thien", name: "Vườn Thiên Đình", tier: 3, icon: "☁️", desc: "Cẩm thạch trắng, hồ sen, hoa đào trên mây.",
    sky: ["#78b8f0", "#fff8f0"], fog: "#f8f0f0", hemi: ["#ffffff", "#c0b8a0", 1.4], board: { ...MARBLE, cut: "tile", emblem: "sun", ink: ["#ffe080", "#c8a040"] },
    wall: ["#f8f4ee", "#e8e2d8", "#d4ccc0", "#b4aa9c", "#7a7268"], rim: "#f0e8d8", flags: ["#ffffff", "#f0c040"], lantern: { kind: "stone", glow: "#fff0b0", stone: ["#f0ece4", "#c8c0b0"] },
    trees: { types: ["sakura", "sakura", "golden"], n: 30 }, flowers: FLOWERS.pink, particles: { kind: "petal", color: "#ffd0e8", n: 60 },
    extras: [{ k: "pond", color: "#68c8f0" }, { k: "pillars", color: "#f8f4ec", n: 6 }] }),
  A({ id: "dam_doc", name: "Đầm Lầy Độc", tier: 3, icon: "☠️", desc: "Bùn độc sủi bọt, cây chết, sương xanh lục.",
    sky: ["#3a4a2a", "#7a8a50"], fog: "#6a7a40", fogNear: 25, hemi: ["#b0c890", "#2a3018", 1.0], sun: ["#d0f0a0", 1.6], grass: ["#6a7a3a", "#56642e", "#424e24", "#30381a", "#1a1e0e"], speck: ["#a0d040", "#c8f060", "#6a8a2a", "#e0ff80"],
    board: { pal: ["#7a8068", "#6e745c", "#626852", "#565c48"], hi: "#949a80", grout: "#2e3220", band: "#1e2214", inlay: "#a0f040", line: "#4a5034", cut: "cobble", emblem: "rune", ink: ["#c0ff60", "#3a5a10"] },
    wall: ["#6a705a", "#565c48", "#424836", "#2e3226", "#181a12"], flags: ["#5a8a20", "#3a3a3a"], lantern: { kind: "torch", glow: "#a0ff40" },
    trees: { types: ["dead", "dead", "darkpine"], n: 32 }, flowers: FLOWERS.dark, flowerN: 30, particles: { kind: "bubble", color: "#b0ff60", n: 40 },
    extras: [{ k: "pond", color: "#6ab020", glow: true }, { k: "rocks", color: "#5a5a48", n: 10 }] }),

  // ================================================================ Mức 4: nhiều công trình + hiệu ứng
  A({ id: "lo_ren", name: "Lò Rèn Núi Lửa", tier: 4, icon: "🌋", desc: "Sàn đá bazan giữa hồ dung nham, tro lửa bay ngập trời.",
    sky: ["#1a0a0a", "#6a2a18"], fog: "#4a1a10", fogNear: 30, hemi: ["#ffa870", "#3a1a10", 1.25], sun: ["#ffc080", 2.1], grass: ["#4a3a36", "#3a2c28", "#2c201e", "#1e1614", "#0e0a0a"], speck: ["#ff6020", "#ffa040", "#c02810", "#ffd060"],
    board: { ...DARKSTONE, pal: ["#4a4444", "#423c3c", "#3a3434", "#322c2c"], inlay: "#ff7020", line: "#6a3020", cut: "slab", emblem: "rune", ink: ["#ffa040", "#801808"] },
    wall: ["#5a4a44", "#463832", "#342824", "#221a18", "#0e0a08"], wood: DARKWOOD, rim: "#3a3030", flags: ["#a01810", "#202020"], lantern: { kind: "brazier", glow: "#ff6020", stone: ["#5a504c", "#2e2826"] },
    trees: { types: ["dead"], n: 14 }, flowers: FLOWERS.fire, flowerN: 0, particles: { kind: "ember", color: "#ff8030", n: 90 },
    extras: [{ k: "pond", color: "#ff5010", glow: true }, { k: "rocks", color: "#3a3030", n: 16 }, { k: "crystals", color: "#ff6a20", n: 6 }] }),
  A({ id: "thanh_duong", name: "Thánh Đường Ánh Sáng", tier: 4, icon: "✨", desc: "Cột sáng từ trời rọi xuống, tượng thần canh giữ hai bên.",
    sky: ["#7ab0e8", "#fff4d8"], fog: "#fff0d0", hemi: ["#ffffff", "#d0c0a0", 1.5], sun: ["#fff0c8", 2.6], grass: ["#c8e0a0", "#b0cc88", "#94b070", "#76925a", "#4a5e38"],
    board: { ...MARBLE, cut: "check", emblem: "sun", ink: ["#fff0a0", "#d0a030"] }, wall: ["#f8f4ee", "#e8e2d8", "#d4ccc0", "#b4aa9c", "#7a7268"], rim: "#f0e8d0",
    flags: ["#ffffff", "#f0c040"], lantern: { kind: "brazier", glow: "#fff0a0", stone: ["#f0e8d8", "#b8a888"] },
    trees: { types: ["golden", "oak"], n: 24 }, flowers: FLOWERS.gold, particles: { kind: "mote", color: "#fff0a0", n: 70 },
    extras: [{ k: "statues", color: "#f0e8d8" }, { k: "pillars", color: "#f8f4ec", n: 8 }, { k: "lightbeams", color: "#fff4c0" }] }),
  A({ id: "trang_mau", name: "Nghĩa Trang Trăng Máu", tier: 4, icon: "🩸", desc: "Trăng đỏ treo trên nghĩa trang, tro bụi lơ lửng.",
    sky: ["#100810", "#4a1a28"], fog: "#2a1020", fogNear: 25, hemi: ["#c88aa8", "#2a1420", 1.35], sun: ["#ffa8a8", 1.8], grass: ["#4a4a48", "#3a3a3a", "#2c2c2e", "#1e1e22", "#0e0e12"], speck: ["#8a2030", "#c84050", "#606068", "#a0a0a8"],
    board: { pal: ["#6a6670", "#605c66", "#56525c", "#4c4852"], hi: "#827e88", grout: "#2a2830", band: "#1a1820", inlay: "#c82030", line: "#4a3a48", cut: "slab", emblem: "moon", ink: ["#ff4050", "#600818"] },
    wall: ["#5a5a62", "#46464e", "#34343a", "#222228", "#101014"], rim: "#4a4850", flags: ["#701020", "#202020"], lantern: { kind: "torch", glow: "#ff4040" },
    trees: { types: ["dead", "dead", "darkpine"], n: 30 }, flowers: FLOWERS.dark, flowerN: 30, particles: { kind: "ash", color: "#c8a0a8", n: 60 },
    extras: [{ k: "moon", color: "#ff3a3a" }, { k: "statues", color: "#6a6670" }, { k: "pillars", color: "#5a5860", n: 10 }] }),
  A({ id: "dao_san_ho", name: "Đảo San Hô", tier: 4, icon: "🏝️", desc: "Sân trên đảo cát giữa biển xanh, san hô quanh bờ.",
    sky: ["#3a98e8", "#d8f4ff"], fog: "#b8e4f8", fogNear: 50, sun: ["#fff4d8", 2.6], ground: "island", grass: SAND, speck: ["#fff0d0", "#ff8aa0", "#e0c090", "#ffffff"],
    board: { pal: ["#f0e4d0", "#e8dcc4", "#e0d2b8", "#d8c8ac"], hi: "#fff8e8", grout: "#b09a78", band: "#3a8ab8", inlay: "#60d0f0", line: "#c0aa88", cut: "tile", emblem: "wave", ink: ["#80e0ff", "#2a80b0"] },
    wall: SAND, flags: ["#ff6a5a", "#2aa8e0"], lantern: { kind: "torch", glow: "#ffb060" }, trees: { types: ["jade", "golden"], n: 14 }, flowers: FLOWERS.sea, flowerN: 40, particles: { kind: "mote", color: "#ffffff", n: 30 },
    extras: [{ k: "sea", color: "#2a9ad8" }, { k: "crystals", color: "#ff8aa8", n: 10 }, { k: "rocks", color: "#c8b088", n: 8 }] }),
  A({ id: "dai_phap_su", name: "Đài Pháp Sư", tier: 4, icon: "🔮", desc: "Đài phù văn tím, pha lê ma thuật lơ lửng, sao rơi.",
    sky: ["#1a1040", "#5a3a8a"], fog: "#3a2a60", fogNear: 30, hemi: ["#c0b0ff", "#2a2248", 1.35], sun: ["#e0d4ff", 1.9], grass: ["#5a5a8a", "#484874", "#38385e", "#282848", "#14142a"], speck: ["#c0a0ff", "#ffffff", "#8a6ad8", "#e0d0ff"],
    board: { ...DARKSTONE, cut: "tile", emblem: "rune", ink: ["#d0a0ff", "#4a2a8a"] }, wall: ["#6a6a90", "#545478", "#40405e", "#2c2c44", "#16162a"], rim: "#4a4868",
    flags: ["#6a3ac0", "#e0c060"], lantern: { kind: "crystal", glow: "#b080ff", stone: ["#6a6880", "#3a3850"] },
    trees: { types: ["dusk", "dusk", "darkpine"], n: 28 }, flowers: FLOWERS.purple, particles: { kind: "star", color: "#e0c8ff", n: 70 },
    extras: [{ k: "crystals", color: "#b080ff", n: 14 }, { k: "pillars", color: "#6a6880", n: 8 }, { k: "moon", color: "#e8e0ff" }] }),

  // ================================================================ Mức 5: cảnh động lớn
  A({ id: "dao_troi", name: "Đảo Trời Lơ Lửng", tier: 5, icon: "🪽", desc: "Sân trên hòn đảo giữa biển mây, đá trôi lơ lửng quanh sân.",
    sky: ["#3a88e0", "#e8f4ff"], fog: "#e0ecf8", fogNear: 60, hemi: ["#ffffff", "#a0b0c0", 1.4], sun: ["#fff8e8", 2.6], ground: "island",
    board: { ...MARBLE, cut: "slab", emblem: "compass", ink: ["#ffe090", "#c09040"] }, rim: "#f0e8d8", flags: ["#ffffff", "#40a0e0"], lantern: { kind: "crystal", glow: "#a0e0ff", stone: ["#f0ece4", "#c8c0b0"] },
    trees: { types: ["oak", "sakura", "golden"], n: 14 }, flowers: FLOWERS.meadow, flowerN: 50, particles: { kind: "leaf", color: "#a8e070", n: 30 },
    extras: [{ k: "clouds" }, { k: "floaters", color: "#a08a70", top: "#7cc058" }, { k: "pillars", color: "#f8f4ec", n: 6 }] }),
  A({ id: "cuc_quang", name: "Đỉnh Cực Quang", tier: 5, icon: "🌌", desc: "Đêm băng giá, cực quang uốn lượn trên trời, pha lê toả sáng.",
    sky: ["#060c20", "#1a3050"], fog: "#14243c", fogNear: 35, hemi: ["#a8d0f8", "#2a3a4a", 1.45], sun: ["#d0e8ff", 1.9], grass: SNOW, speck: ["#ffffff", "#a0e0ff", "#d0f0ff", "#ffffff"],
    board: { pal: ["#9ab8d0", "#8eacc4", "#82a0b8", "#7694ac"], hi: "#c0dcf0", grout: "#3a5a78", band: "#1a3a58", inlay: "#80ffd0", line: "#5a7a98", cut: "tile", emblem: "star", ink: ["#a0ffe0", "#2a6a8a"] },
    wall: ["#b8c8d8", "#90a8c0", "#6a88a4", "#486480", "#243a50"], flags: ["#2ad0a0", "#6a4ad0"], lantern: { kind: "crystal", glow: "#80ffd0", stone: ["#c0d0e0", "#6a80a0"] },
    trees: { types: ["snowpine", "frost", "snowpine"], n: 34 }, flowers: FLOWERS.frost, flowerN: 20, particles: { kind: "snow", color: "#ffffff", n: 100 },
    extras: [{ k: "aurora", colors: ["#40ffb0", "#8a60ff"] }, { k: "crystals", color: "#80e8ff", n: 12 }, { k: "moon", color: "#e8f4ff" }] }),
  A({ id: "to_rong", name: "Tổ Rồng Lửa", tier: 5, icon: "🐉", desc: "Hang ổ rồng giữa sông dung nham, tượng đầu rồng, đá lửa trôi nổi.",
    sky: ["#200808", "#8a3010"], fog: "#5a1a08", fogNear: 30, hemi: ["#ffb070", "#3a1410", 1.25], sun: ["#ffd090", 2.2], grass: ["#5a3a2e", "#482c22", "#36201a", "#241410", "#120a08"], speck: ["#ff7020", "#ffc040", "#d03010", "#ffe080"],
    board: { pal: ["#6a4a3a", "#604232", "#563a2c", "#4c3226"], hi: "#86604a", grout: "#2a1408", band: "#1a0a04", inlay: "#ffa020", line: "#5a2a14", cut: "slab", emblem: "sun", ink: ["#ffc040", "#901800"] },
    wall: ["#6a4a3a", "#523628", "#3c261a", "#28180e", "#120a06"], wood: DARKWOOD, rim: "#4a2e20", flags: ["#c01808", "#f0a020"], lantern: { kind: "brazier", glow: "#ff6a20", stone: ["#6a5044", "#34241c"] },
    trees: { types: ["dead"], n: 10 }, flowers: FLOWERS.fire, flowerN: 0, particles: { kind: "ember", color: "#ff9030", n: 110 },
    extras: [{ k: "pond", color: "#ff4a08", glow: true }, { k: "statues", color: "#5a3e30" }, { k: "floaters", color: "#4a3028", top: "#ff6020" }, { k: "crystals", color: "#ff8a20", n: 8 }] }),
  A({ id: "tinh_khong", name: "Sân Tinh Không", tier: 5, icon: "🪐", desc: "Sân giữa vũ trụ: sao trôi, đá bay, cực quang tím, trăng bạc.",
    sky: ["#020208", "#141030"], fog: "#0a0818", fogNear: 50, hemi: ["#b8b8ff", "#201838", 1.45], sun: ["#ece6ff", 2.0], ground: "void", grass: ["#2a2a48", "#20203a", "#18182e", "#101022", "#080814"], speck: ["#ffffff", "#c0b0ff", "#8ad8ff", "#ffe0a0"],
    board: { pal: ["#3a3850", "#343248", "#2e2c42", "#28263a"], hi: "#5a5878", grout: "#14121e", band: "#0a0812", inlay: "#a090ff", line: "#3a3460", cut: "tile", emblem: "star", ink: ["#e0d8ff", "#5a4aa0"] },
    wall: ["#4a4868", "#3a3854", "#2c2a40", "#1e1c2e", "#0e0c18"], rim: "#3a3850", flags: undefined, lantern: { kind: "crystal", glow: "#a090ff", stone: ["#4a4868", "#24223a"] },
    trees: { types: ["dusk"], n: 0 }, flowers: FLOWERS.purple, flowerN: 0, particles: { kind: "star", color: "#ffffff", n: 120 },
    extras: [{ k: "floaters", color: "#3a3850", top: "#8a70e0" }, { k: "aurora", colors: ["#a060ff", "#40c0ff"] }, { k: "moon", color: "#e0e0f0" }, { k: "crystals", color: "#a090ff", n: 10 }] }),
  A({ id: "long_cung", name: "Long Cung Đáy Biển", tier: 5, icon: "🐚", desc: "Cung điện dưới đáy biển: cột ngọc, san hô phát sáng, bọt nước bay lên.",
    sky: ["#04203a", "#1a6a90"], fog: "#0e4a6a", fogNear: 25, hemi: ["#a0e0ff", "#1a3040", 1.45], sun: ["#c0ecff", 1.9], grass: ["#e0c8a0", "#c8b088", "#ac9470", "#8a7658", "#5a4c3a"], speck: ["#ff8aa8", "#60e0d0", "#ffffff", "#ffc870"],
    board: { pal: ["#88c0c8", "#7cb4bc", "#70a8b0", "#649ca4"], hi: "#a8e0e8", grout: "#2a6070", band: "#0e3a4a", inlay: "#ffe080", line: "#3a7a88", cut: "tile", emblem: "wave", ink: ["#e0fff8", "#2a7a8a"] },
    wall: ["#88b8c0", "#6a9aa4", "#4e7c86", "#345e68", "#183a44"], rim: "#5a98a4", flags: ["#ffd060", "#2ab0c0"], lantern: { kind: "crystal", glow: "#60f0e0", stone: ["#88b8c0", "#3a6a74"] },
    trees: { types: ["jade"], n: 12 }, flowers: FLOWERS.sea, flowerN: 50, particles: { kind: "bubble", color: "#c0f0ff", n: 80 },
    extras: [{ k: "pillars", color: "#a8e0d8", n: 10 }, { k: "crystals", color: "#ff8ab0", n: 12 }, { k: "lightbeams", color: "#a0e8ff" }, { k: "rocks", color: "#6a8a8a", n: 8 }] }),
];

export const ARENA_BY_ID: Record<string, ArenaTheme> = Object.fromEntries(ARENAS.map((a) => [a.id, a]));
export const arenaPrice = (a: ArenaTheme) => (a.id === DEFAULT_ARENA ? 0 : ARENA_PRICE[a.tier]);
export const arenaOf = (id: string | undefined) => ARENA_BY_ID[id ?? ""] ?? ARENA_BY_ID[DEFAULT_ARENA];
