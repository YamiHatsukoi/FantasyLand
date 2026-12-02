/**
 * Tactics Fantasy: trang bị theo TFT Mùa 18 "Enchanted Wilds" (bản 18.7, số liệu tra từ dữ liệu
 * game do cộng đồng xuất ra, xem docs/tactics-fantasy.md). Tên Việt hoá; chỉ số và nội tại giữ đúng.
 *
 * 8 mảnh có chỉ số + Xẻng và Chảo (không chỉ số). Hai mảnh ghép thành một món (36 món).
 * Xẻng + mảnh = Ấn Tộc, Chảo + mảnh = Ấn Hệ; Xẻng / Chảo + Xẻng / Chảo = món Chiến Thuật (+1 tướng ra sân).
 * Tạo Tác (Ornn) chỉ có từ Lõi và quà; đồ dùng: Nam Châm, Lò Đúc Lại, Máy Sao Chép.
 *
 * Chỉ số: ad = sát thương cộng thẳng, adp = % sát thương, ap = sức mạnh phép, as = % tốc đánh,
 * regen = năng lượng hồi mỗi giây, vamp = hút máu toàn phần, amp = % tăng sát thương,
 * hpp = % máu tối đa, dur = giảm sát thương nhận (độ bền). Nội tại do engine (combat.ts) thực hiện theo `fx`.
 */
import { TRAITS } from "./traits";

export type ItemFx =
  | "deathblade" | "gunblade" | "giantslayer" | "shojin" | "edge" | "bloodthirster" | "steraks" | "infinity"
  | "rabadon" | "guinsoo" | "archangel" | "crownguard" | "ionic" | "morello" | "jeweled"
  | "redbuff" | "voidstaff" | "titans" | "kraken" | "nashor" | "lastwhisper"
  | "blue" | "protector" | "adaptive" | "spirit" | "hand"
  | "bramble" | "gargoyle" | "sunfire" | "steadfast"
  | "dragonclaw" | "evenshroud" | "quicksilver"
  | "warmog" | "strikers" | "thief"
  // tạo tác
  | "rapidfire" | "statikk" | "infinityforce" | "hydra" | "deathsdefiance" | "lightshield"
  // đồ dùng, ấn
  | "magnet" | "dup" | "reforge" | "emblem" | "crown";

export interface ItemStats { ad?: number; adp?: number; as?: number; ap?: number; mana?: number; regen?: number; armor?: number; mr?: number; hp?: number; hpp?: number; crit?: number; dodge?: number; vamp?: number; amp?: number; dur?: number }

export interface ArenaItem {
  id: string;
  name: string;
  icon: string;
  stats: ItemStats;
  parts?: [string, string];
  fx?: ItemFx;
  /** Ấn: tộc hệ mà người mang được tính thêm. */
  trait?: string;
  desc: string;
  component?: boolean;
  /** Tạo tác: không ghép được, mỗi tướng chỉ mang 1 món mỗi loại. */
  artifact?: boolean;
}

const C = (id: string, name: string, icon: string, stats: ItemStats, desc: string): ArenaItem => ({ id, name, icon, stats, desc, component: true });

export const COMPONENTS: ArenaItem[] = [
  C("sword", "Kiếm Thép", "🗡️", { adp: 0.1 }, "+10% sát thương"),
  C("rod", "Gậy Phép", "🪄", { ap: 10 }, "+10 sức mạnh phép"),
  C("bow", "Cung Gỗ", "🏹", { as: 0.1 }, "+10% tốc đánh"),
  C("tear", "Giọt Lệ Nữ Thần", "💧", { regen: 1 }, "+1 năng lượng mỗi giây"),
  C("vest", "Giáp Lưới", "🦺", { armor: 20 }, "+20 giáp"),
  C("cloak", "Áo Choàng Bạc", "🧣", { mr: 20 }, "+20 kháng phép"),
  C("belt", "Đai Khổng Lồ", "🎗️", { hp: 150 }, "+150 máu"),
  C("glove", "Găng Tay Đấu Sĩ", "🧤", { crit: 0.2 }, "+20% tỉ lệ chí mạng"),
  C("seal", "Xẻng Vàng", "🔰", {}, "Ghép với một mảnh thành Ấn Tộc"),
  C("pan", "Chảo Rán", "🍳", {}, "Ghép với một mảnh thành Ấn Hệ"),
];
const COMP = Object.fromEntries(COMPONENTS.map((c) => [c.id, c]));

/** Món ghép: [mảnh, mảnh, id, tên, biểu tượng, chỉ số (đã cộng mảnh), nội tại, mô tả]. Số liệu Mùa 18. */
const RECIPES: [string, string, string, string, string, ItemStats, ItemFx, string][] = [
  ["sword", "sword", "deathblade", "Kiếm Tử Thần", "⚔️", { adp: 0.55, amp: 0.1 }, "deathblade", "Gây thêm 10% sát thương."],
  ["sword", "rod", "gunblade", "Kiếm Súng Hút Hồn", "🔫", { adp: 0.2, ap: 20, regen: 1, vamp: 0.15 }, "gunblade", "Hồi máu cho đồng minh yếu máu nhất bằng 20% sát thương gây ra."],
  ["sword", "bow", "giantslayer", "Cung Diệt Khổng Lồ", "🎯", { adp: 0.15, ap: 15, as: 0.15 }, "giantslayer", "Gây thêm 15% sát thương lên tướng Đỡ đòn và Đấu sĩ."],
  ["sword", "tear", "shojin", "Thương Thần Ân", "🔱", { adp: 0.15, ap: 15, regen: 1 }, "shojin", "Đòn đánh hồi thêm 5 năng lượng."],
  ["sword", "vest", "edge", "Lưỡi Kiếm Màn Đêm", "🌘", { adp: 0.1, ap: 10, armor: 20, as: 0.15 }, "edge", "Lần đầu tụt dưới 40% máu: không thể bị chọn làm mục tiêu 1 giây, giải mọi hiệu ứng xấu và hồi 15% máu đã mất."],
  ["sword", "cloak", "bloodthirster", "Kiếm Khát Máu", "🩸", { adp: 0.18, ap: 18, mr: 20, vamp: 0.2 }, "bloodthirster", "Lần đầu tụt dưới 50% máu: nhận khiên bằng 30% máu tối đa trong 5 giây."],
  ["sword", "belt", "steraks", "Rìu Cuồng Nộ", "🪓", { adp: 0.45, hp: 300 }, "steraks", "Lần đầu tụt dưới 60% máu: nhận khiên bằng 40% máu tối đa, tan dần trong 4 giây."],
  ["sword", "glove", "infinity", "Vô Cực Kiếm", "💎", { adp: 0.35, crit: 0.35 }, "infinity", "Chính Xác: chiêu có thể chí mạng. Nếu đã có Chính Xác, +10% sát thương chí mạng."],
  ["rod", "rod", "rabadon", "Mũ Phù Thủy", "🎩", { ap: 55, amp: 0.15 }, "rabadon", "Gây thêm 15% sát thương."],
  ["rod", "bow", "guinsoo", "Cuồng Đao Nguyên Tố", "🌀", { ap: 10, as: 0.1 }, "guinsoo", "Mỗi giây trong trận +7% tốc đánh (cộng dồn)."],
  ["rod", "tear", "archangel", "Trượng Thiên Thần", "🪽", { ap: 30, regen: 1 }, "archangel", "Mỗi 5 giây trong trận +20 sức mạnh phép."],
  ["rod", "vest", "crownguard", "Khăn Choàng Hộ Vương", "🧥", { ap: 20, armor: 20, hp: 100 }, "crownguard", "Đầu trận nhận khiên bằng 25% máu tối đa trong 8 giây. Khi khiên mất: +25 sức mạnh phép."],
  ["rod", "cloak", "ionic", "Tia Sét Ion", "🌩️", { ap: 15, mr: 35, hp: 250 }, "ionic", "Kẻ địch trong 2 ô bị giảm 30% kháng phép. Kẻ địch tung chiêu bị sét đánh, nhận sát thương phép bằng 150% năng lượng đã dùng."],
  ["rod", "belt", "morello", "Quỷ Thư Morello", "📕", { ap: 20, hp: 150, regen: 1 }, "morello", "Đòn đánh và chiêu thiêu đốt mục tiêu (1% máu tối đa mỗi giây) và giảm 33% hồi máu của nó trong 10 giây."],
  ["rod", "glove", "jeweled", "Găng Bảo Thạch", "💍", { ap: 35, crit: 0.35 }, "jeweled", "Chính Xác: chiêu có thể chí mạng. Nếu đã có Chính Xác, +10% sát thương chí mạng."],
  ["bow", "bow", "redbuff", "Bùa Đỏ", "🟥", { as: 0.45, amp: 0.05 }, "redbuff", "Đòn đánh và chiêu thiêu đốt mục tiêu (1% máu tối đa mỗi giây) và giảm 33% hồi máu của nó trong 5 giây."],
  ["bow", "tear", "voidstaff", "Trượng Hư Không", "🔮", { ap: 35, as: 0.15, regen: 1 }, "voidstaff", "Đòn đánh và chiêu làm mục tiêu giảm 30% kháng phép trong 5 giây."],
  ["bow", "vest", "titans", "Quyết Tâm Khổng Lồ", "🗿", { armor: 20, as: 0.1 }, "titans", "Mỗi khi đánh hoặc bị đánh: +2% sát thương và +2 sức mạnh phép (tối đa 25 lần). Đủ 25 lần: +10% sát thương và miễn khống chế."],
  ["bow", "cloak", "kraken", "Cơn Thịnh Nộ Kraken", "🦑", { adp: 0.1, as: 0.1, mr: 20 }, "kraken", "Mỗi đòn đánh +3,5% sát thương (tối đa 15 lần). Đủ 15 lần: +15% tốc đánh."],
  ["bow", "belt", "nashor", "Nanh Nashor", "🦷", { ap: 15, as: 0.1, crit: 0.2, hp: 150 }, "nashor", "Đòn đánh hồi thêm 2 năng lượng (4 nếu chí mạng)."],
  ["bow", "glove", "lastwhisper", "Lời Thì Thầm Cuối", "🎵", { adp: 0.15, as: 0.2, crit: 0.2 }, "lastwhisper", "Đòn đánh và chiêu làm mục tiêu giảm 30% giáp trong 3 giây."],
  ["tear", "tear", "blue", "Bùa Xanh", "🔵", { adp: 0.15, ap: 15, regen: 5 }, "blue", "Nhận thêm 10% sát thương và sức mạnh phép từ mọi nguồn."],
  ["tear", "vest", "protector", "Lời Thề Hộ Vệ", "🛡️", { armor: 25, mr: 25, regen: 1 }, "protector", "Đầu trận +20 năng lượng. Lần đầu tụt dưới 40% máu: +15 năng lượng và khiên bằng 20% máu tối đa."],
  ["tear", "cloak", "adaptive", "Mũ Thích Ứng", "🪖", { mr: 20, regen: 3 }, "adaptive", "Nhận thêm 15% năng lượng từ mọi nguồn. Tướng Đỡ đòn và Đấu sĩ: +30 giáp và kháng phép; tướng khác: +10% sát thương và +10 sức mạnh phép."],
  ["tear", "belt", "spirit", "Linh Hồn Bảo Hộ", "💖", { hp: 300, regen: 2 }, "spirit", "Mỗi giây hồi 2% máu đã mất."],
  ["tear", "glove", "hand", "Bàn Tay Công Lý", "✋", { crit: 0.2, regen: 1, adp: 0.18, ap: 18, vamp: 0.12 }, "hand", "Khi còn trên 50% máu: gấp đôi sát thương và sức mạnh phép của món này. Dưới 50% máu: gấp đôi hút máu."],
  ["vest", "vest", "bramble", "Áo Choàng Gai", "🌵", { armor: 50, hpp: 0.06 }, "bramble", "Nhận ít hơn 5% sát thương từ đòn đánh. Khi bị đánh: gây 100 sát thương phép lên kẻ địch kề bên (mỗi 2 giây)."],
  ["vest", "cloak", "gargoyle", "Giáp Thạch Quỷ", "🪨", { armor: 25, mr: 25, hp: 100 }, "gargoyle", "+10 giáp và kháng phép cho mỗi kẻ địch đang nhắm vào mình."],
  ["vest", "belt", "sunfire", "Áo Choàng Lửa", "🔥", { armor: 20, hp: 150, hpp: 0.08 }, "sunfire", "Mỗi 2 giây thiêu đốt một kẻ địch trong 2 ô (1% máu tối đa mỗi giây) và giảm 33% hồi máu của nó trong 10 giây."],
  ["vest", "glove", "steadfast", "Trái Tim Kiên Định", "❤️‍🔥", { armor: 20, crit: 0.2, hp: 250 }, "steadfast", "Giảm 5% sát thương nhận vào; 15% khi còn trên 50% máu."],
  ["cloak", "cloak", "dragonclaw", "Vuốt Rồng", "🐉", { mr: 60, hpp: 0.06 }, "dragonclaw", "Mỗi 2 giây hồi 2,5% máu tối đa."],
  ["cloak", "belt", "evenshroud", "Khăn Liệm Bình Minh", "🌫️", { mr: 20, hp: 250 }, "evenshroud", "Kẻ địch trong 2 ô bị giảm 30% giáp. 15 giây đầu trận +15 giáp và kháng phép."],
  ["cloak", "glove", "quicksilver", "Thủy Ngân", "🪞", { mr: 20, as: 0.15, crit: 0.2 }, "quicksilver", "Miễn khống chế 18 giây đầu trận. Mỗi giây +3% tốc đánh (cộng dồn)."],
  ["belt", "belt", "warmog", "Giáp Máu Warmog", "❤️", { hp: 500, hpp: 0.18 }, "warmog", "+18% máu tối đa."],
  ["belt", "glove", "strikers", "Chuỳ Xích Đột Kích", "⛓️", { hp: 150, as: 0.1, crit: 0.2 }, "strikers", "Đòn chí mạng cho +5% sát thương trong 5 giây (cộng dồn 4 lần)."],
  ["glove", "glove", "thief", "Găng Đạo Tặc", "🎒", { crit: 0.2, hp: 150 }, "thief", "Mỗi vòng mang 2 trang bị ngẫu nhiên. Chiếm cả 3 ô trang bị."],
];

/** Xẻng + mảnh → Ấn Tộc; Chảo + mảnh → Ấn Hệ (tộc hệ còn lại chỉ có từ Lõi, quái, Chợ Tướng). */
const SEAL_TRAIT: Record<string, string> = {
  sword: "t_hoa", rod: "t_huyen", bow: "t_phong", tear: "t_thuy", vest: "t_tho", cloak: "t_bang", belt: "t_am", glove: "t_doc",
};
const PAN_TRAIT: Record<string, string> = {
  sword: "h_chienbinh", rod: "h_phapsu", bow: "h_xathu", tear: "h_thanhchuc", vest: "h_hove", cloak: "h_kiemkhach", belt: "h_hoangda", glove: "h_satthu",
};

/** Tạo tác (Ornn): mạnh, không ghép được, có từ Lõi Lò Rèn và quà vòng cuối. */
const ARTIFACTS: [string, string, string, ItemStats, ItemFx, string][] = [
  ["rapidfire", "Pháo Liên Thanh", "🎆", { as: 0.65 }, "rapidfire", "+1 tầm đánh."],
  ["statikk", "Dao Điện Statikk", "⚡", { as: 0.5, ap: 25 }, "statikk", "Cứ đòn đánh thứ 3 phóng điện 4 kẻ địch, gây sát thương phép bằng 30 + 50% sức mạnh phép và giảm 30% kháng phép của chúng."],
  ["infinityforce", "Lực Vô Cực", "♾️", { adp: 0.3, ap: 30, as: 0.3, armor: 30, mr: 30, hp: 300 }, "infinityforce", "Rất nhiều chỉ số."],
  ["hydra", "Rìu Mãng Xà Khổng Lồ", "🐍", { adp: 0.2, as: 0.2, hp: 300 }, "hydra", "Đòn đánh gây thêm sát thương vật lý bằng 4% máu tối đa + 6% sát thương lên mục tiêu và kẻ địch kề bên."],
  ["deathsdefiance", "Thách Thức Tử Thần", "🕯️", { adp: 0.25, armor: 40, as: 0.15 }, "deathsdefiance", "50% sát thương nhận vào bị hoãn, chịu dần trong 4 giây (không thể giết)."],
  ["lightshield", "Huy Hiệu Lightshield", "🏳️", { armor: 55, mr: 55 }, "lightshield", "Mỗi 3 giây tạo khiên cho đồng minh yếu máu nhất bằng 70% giáp + kháng phép của người mang."],
];

export const ITEMS: Record<string, ArenaItem> = {};
for (const c of COMPONENTS) ITEMS[c.id] = c;
for (const [a, b, id, name, icon, stats, fx, desc] of RECIPES) ITEMS[id] = { id, name, icon, stats, parts: [a, b], fx, desc };
for (const [id, name, icon, stats, fx, desc] of ARTIFACTS) ITEMS[id] = { id, name, icon, stats, fx, desc, artifact: true };
// ấn: một cho mỗi tộc hệ
for (const t of Object.values(TRAITS)) {
  if (t.group === "unique") continue;
  const map = t.group === "origin" ? SEAL_TRAIT : PAN_TRAIT;
  const comp = Object.entries(map).find(([, tr]) => tr === t.id)?.[0];
  ITEMS[`em_${t.id}`] = {
    id: `em_${t.id}`, name: `Ấn ${t.name}`, icon: t.icon, stats: comp ? { ...COMP[comp].stats } : {},
    parts: comp ? [t.group === "origin" ? "seal" : "pan", comp] : undefined, fx: "emblem", trait: t.id,
    desc: `Người mang được tính thêm ${t.group === "origin" ? "tộc" : "hệ"} ${t.name}.`,
  };
}
// món Chiến Thuật: +1 tướng ra sân
ITEMS.crown = { id: "crown", name: "Vương Miện Chiến Thuật", icon: "👑", stats: {}, parts: ["seal", "seal"], fx: "crown", desc: "+1 tướng được ra sân." };
ITEMS.cape = { id: "cape", name: "Áo Choàng Chiến Thuật", icon: "🧥", stats: {}, parts: ["seal", "pan"], fx: "crown", desc: "+1 tướng được ra sân." };
ITEMS.tshield = { id: "tshield", name: "Khiên Chiến Thuật", icon: "🛡️", stats: {}, parts: ["pan", "pan"], fx: "crown", desc: "+1 tướng được ra sân." };
// đồ dùng
ITEMS.magnet = { id: "magnet", name: "Nam Châm Tháo Đồ", icon: "🧲", stats: {}, fx: "magnet", desc: "Kéo vào tướng để tháo hết trang bị của tướng đó. Dùng 1 lần." };
ITEMS.reforge = { id: "reforge", name: "Lò Đúc Lại", icon: "⚒️", stats: {}, fx: "reforge", desc: "Kéo vào tướng: tháo hết trang bị và đổi mỗi món thành một món ngẫu nhiên cùng loại (mảnh ra mảnh, món ra món). Dùng 1 lần." };
ITEMS.dup3 = { id: "dup3", name: "Máy Sao Chép Nhỏ", icon: "🖨️", stats: {}, fx: "dup", desc: "Kéo vào tướng giá 1–3 vàng để nhận thêm 1 bản sao ★1 của tướng đó. Dùng 1 lần." };
ITEMS.dup5 = { id: "dup5", name: "Máy Sao Chép", icon: "🖨️", stats: {}, fx: "dup", desc: "Kéo vào bất kỳ tướng nào để nhận thêm 1 bản sao ★1 của tướng đó. Dùng 1 lần." };
/** Đồ dùng hết sau một lần, không mặc lên người. */
export const isTool = (id: string) => ["magnet", "dup", "reforge"].includes(ITEMS[id]?.fx ?? "");

/** Món ghép được từ hai mảnh, nếu có. */
export function combine(a: string, b: string): string | undefined {
  for (const it of Object.values(ITEMS)) {
    if (!it.parts) continue;
    const [x, y] = it.parts;
    if ((x === a && y === b) || (x === b && y === a)) return it.id;
  }
  return undefined;
}

export const isComponent = (id: string) => !!ITEMS[id]?.component;
/** Món hoàn chỉnh thường (không gồm ấn, món Chiến Thuật, tạo tác, đồ dùng). */
export const FINISHED = () => Object.values(ITEMS).filter((i) => i.parts && !i.component && i.fx !== "emblem" && i.fx !== "crown");
export const ARTIFACT_LIST = () => Object.values(ITEMS).filter((i) => i.artifact);
export const EMBLEMS = () => Object.values(ITEMS).filter((i) => i.fx === "emblem");

const pct = (v: number) => `${Math.round(v * 100)}%`;
const STAT_TEXT: [keyof ItemStats, (v: number) => string][] = [
  ["adp", (v) => `+${pct(v)} sát thương`], ["ad", (v) => `+${v} sát thương`], ["ap", (v) => `+${v} sức mạnh phép`], ["as", (v) => `+${pct(v)} tốc đánh`],
  ["regen", (v) => `+${v} năng lượng/giây`], ["mana", (v) => `+${v} năng lượng`], ["armor", (v) => `+${v} giáp`], ["mr", (v) => `+${v} kháng phép`],
  ["hp", (v) => `+${v} máu`], ["hpp", (v) => `+${pct(v)} máu tối đa`], ["crit", (v) => `+${pct(v)} chí mạng`], ["dodge", (v) => `+${pct(v)} né`],
  ["vamp", (v) => `${pct(v)} hút máu`], ["amp", (v) => `+${pct(v)} tăng sát thương`], ["dur", (v) => `giảm ${pct(v)} sát thương nhận`],
];
/** Chỉ số của món thành chữ: "+15% sát thương · +15 sức mạnh phép". */
export function itemStatText(id: string): string {
  const st = ITEMS[id]?.stats ?? {};
  return STAT_TEXT.filter(([k]) => st[k]).map(([k, f]) => f(st[k]!)).join(" · ");
}
