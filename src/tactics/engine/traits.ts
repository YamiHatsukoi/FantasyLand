/**
 * Tactics Fantasy: tộc hệ. Mỗi tướng có 1 Tộc (nguyên tố của phe) và 1–2 Hệ (nhóm nghề).
 * Mỗi tộc hệ kích hoạt ở các mốc; `vals[i]` là sức mạnh ở mốc i. `fx` là khoá hiệu ứng mà
 * engine chiến đấu đọc (src/tactics/engine/combat.ts), để tên tộc hệ đổi được mà luật không đổi.
 * Mô tả hiện `{v}` thành các giá trị theo mốc.
 */
export interface TraitDef {
  id: string;
  name: string;
  icon: string;
  group: "origin" | "class" | "unique";
  breaks: number[];
  vals: number[];
  /** Khoá hiệu ứng trong engine (o_fire, c_tank, k_undead…). */
  fx: string;
  /** Cả đội được hưởng, hay chỉ tướng mang tộc hệ. */
  team?: boolean;
  desc: string;
  color: string;
}

const T = (d: TraitDef) => d;

export const TRAITS: Record<string, TraitDef> = Object.fromEntries([
  // ---------------------------------------------------------------- tộc (nguyên tố)
  T({ id: "t_hoa", name: "Liệt Hỏa", icon: "🔥", group: "origin", fx: "o_fire", breaks: [2, 4, 6], vals: [0.015, 0.03, 0.05], color: "#ff7a3d",
    desc: "Đòn đánh và chiêu của tướng Liệt Hỏa thiêu đốt mục tiêu, mất {v} máu tối đa mỗi giây trong 3 giây." }),
  T({ id: "t_bang", name: "Băng Giá", icon: "❄️", group: "origin", fx: "o_ice", breaks: [2, 4, 6], vals: [1, 1.5, 2.2], color: "#8fd8ff",
    desc: "Đòn đánh và chiêu của tướng Băng Giá chồng 1 tầng Tê cóng; đủ 3 tầng, mục tiêu bị Đóng băng {v} giây (mỗi mục tiêu tối đa một lần mỗi 6 giây). Tướng Băng Giá gây thêm 20% sát thương lên mục tiêu đang bị đóng băng." }),
  T({ id: "t_thuy", name: "Thủy Triều", icon: "💧", group: "origin", fx: "o_water", breaks: [2, 4, 6], vals: [0.05, 0.09, 0.15], color: "#4aa8ff",
    desc: "Mỗi 3 giây, tướng Thủy Triều hồi {v} máu tối đa." }),
  T({ id: "t_tho", name: "Thạch Giáp", icon: "🪨", group: "origin", fx: "o_earth", breaks: [2, 4, 6], vals: [0.1, 0.18, 0.3], color: "#c8a060",
    desc: "Tướng Thạch Giáp giảm {v} mọi sát thương nhận vào, kể cả sát thương chuẩn; gấp rưỡi khi còn dưới 50% máu." }),
  T({ id: "t_phong", name: "Phong Vân", icon: "🌪️", group: "origin", fx: "o_wind", breaks: [2, 4, 6], vals: [0.15, 0.3, 0.5], color: "#9ae8c0",
    desc: "Tướng Phong Vân được thêm {v} tốc đánh." }),
  T({ id: "t_doc", name: "Độc Vụ", icon: "☠️", group: "origin", fx: "o_poison", breaks: [2, 4, 6], vals: [0.01, 0.02, 0.035], color: "#9ad84a",
    desc: "Đòn của tướng Độc Vụ gây trúng độc ({v} máu tối đa mỗi giây) và giảm 33% hồi máu của mục tiêu." }),
  T({ id: "t_loi", name: "Lôi Đình", icon: "⚡", group: "origin", fx: "o_lightning", breaks: [2, 4, 6], vals: [70, 150, 260], color: "#ffe14a",
    desc: "Cứ đòn đánh thứ 3, tướng Lôi Đình phóng sét lan sang 3 kẻ địch, gây {v} sát thương phép." }),
  T({ id: "t_quang", name: "Thánh Quang", icon: "☀️", group: "origin", fx: "o_light", breaks: [2, 4, 6], vals: [120, 260, 450], team: true, color: "#fff3a0",
    desc: "Đầu trận cả đội được khiên {v}; tướng Thánh Quang được gấp đôi." }),
  T({ id: "t_am", name: "Hắc Ám", icon: "🌑", group: "origin", fx: "o_dark", breaks: [2, 4, 6], vals: [0.15, 0.25, 0.4], color: "#a070e0",
    desc: "Tướng Hắc Ám hồi máu bằng {v} sát thương gây ra." }),
  T({ id: "t_huyen", name: "Huyền Bí", icon: "🔮", group: "origin", fx: "o_arcane", breaks: [2, 4, 6], vals: [15, 35, 60], team: true, color: "#c88aff",
    desc: "Cả đội được thêm {v} sức mạnh phép; tướng Huyền Bí được gấp đôi." }),
  // ---------------------------------------------------------------- hệ (nhóm nghề)
  T({ id: "h_chienbinh", name: "Chiến Binh", icon: "💪", group: "class", fx: "c_brute", breaks: [2, 4, 6], vals: [0.2, 0.4, 0.7], color: "#e8905a",
    desc: "Chiến Binh được thêm {v} máu tối đa." }),
  T({ id: "h_hove", name: "Hộ Vệ", icon: "🛡️", group: "class", fx: "c_tank", breaks: [2, 4, 6], vals: [30, 60, 100], color: "#a8b8c8",
    desc: "Hộ Vệ được thêm {v} giáp và kháng phép; mốc 6 thêm 15% máu." }),
  T({ id: "h_satthu", name: "Sát Thủ", icon: "🗡️", group: "class", fx: "c_assassin", breaks: [2, 4, 6], vals: [0.15, 0.3, 0.45], color: "#d04a6a",
    desc: "Đầu trận Sát Thủ nhảy ra sau lưng địch. Được thêm {v} tỉ lệ và sát thương chí mạng." }),
  T({ id: "h_xathu", name: "Xạ Thủ", icon: "🏹", group: "class", fx: "c_marksman", breaks: [2, 4, 6], vals: [0.15, 0.35, 0.6], color: "#8ac860",
    desc: "Xạ Thủ được thêm {v} sát thương vật lý." }),
  T({ id: "h_phapsu", name: "Pháp Sư", icon: "📘", group: "class", fx: "c_mage", breaks: [2, 4, 6], vals: [25, 50, 90], color: "#6a8aff",
    desc: "Pháp Sư được thêm {v} sức mạnh phép." }),
  T({ id: "h_thanhchuc", name: "Thánh Chức", icon: "✝️", group: "class", fx: "c_support", breaks: [2, 4, 6], vals: [2, 4, 7], team: true, color: "#7ae0b0",
    desc: "Cả đội hồi {v} năng lượng mỗi giây; hồi máu và khiên mạnh hơn 20%." }),
  T({ id: "h_tulinh", name: "Tử Linh", icon: "💀", group: "class", fx: "k_undead", breaks: [2, 4, 6], vals: [0.25, 0.4, 0.6], color: "#8ae0a0",
    desc: "Lần đầu gục ngã, tướng Tử Linh sống lại với {v} máu." }),
  T({ id: "h_cogioi", name: "Cơ Giới", icon: "⚙️", group: "class", fx: "k_construct", breaks: [2, 4, 6], vals: [0.15, 0.3, 0.5], color: "#c0c0d0",
    desc: "Tướng Cơ Giới vào trận với khiên bằng {v} máu tối đa." }),
  T({ id: "h_hoangda", name: "Hoang Dã", icon: "🐾", group: "class", fx: "k_beast", breaks: [2, 4, 6], vals: [0.12, 0.28, 0.5], color: "#c8a070",
    desc: "Tướng Hoang Dã được thêm {v} sát thương đòn đánh." }),
  T({ id: "h_kiemkhach", name: "Kiếm Khách", icon: "⚔️", group: "class", fx: "k_flyer", breaks: [2, 4, 6], vals: [0.15, 0.25, 0.4], color: "#a0d8ff",
    desc: "Kiếm Khách có {v} tỉ lệ né đòn đánh." }),
  T({ id: "h_duca", name: "Du Ca", icon: "🎵", group: "class", fx: "k_humanoid", breaks: [2, 4, 6], vals: [15, 30, 50], color: "#f0c890",
    desc: "Du Ca vào trận với thêm {v} năng lượng và hồi thêm năng lượng khi đánh." }),
].map((t) => [t.id, t]));

/** Khoá hiệu ứng của một tộc hệ. */
export const traitFx = (id: string) => TRAITS[id]?.fx ?? id;

/** "20/45/80" style text of a trait's values. */
export function traitValues(t: TraitDef): string {
  if (t.fx === "o_ice") return t.vals.map((v) => String(v).replace(".", ",")).join("/");
  return t.vals.map((v) => (v < 1 ? `${Math.round(v * 1000) / 10}%` : String(v))).join("/");
}
export const traitDesc = (t: TraitDef) => t.desc.replace("{v}", traitValues(t));

/** Which breakpoint (0-based) a trait reaches with `n` distinct units, or -1. */
export function traitTier(id: string, n: number): number {
  const t = TRAITS[id];
  if (!t) return -1;
  let tier = -1;
  for (let i = 0; i < t.breaks.length; i++) if (n >= t.breaks[i]) tier = i;
  return tier;
}
