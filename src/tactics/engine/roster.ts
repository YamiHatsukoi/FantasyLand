/**
 * Tactics Fantasy: 60 tướng, mỗi tướng là một lớp nhân vật với một chiêu đặc trưng, cùng các
 * quái của vòng đánh quái và các vật được triệu hồi.
 *
 * Giá: 13 tướng 1 vàng, 13 tướng 2 vàng, 13 tướng 3 vàng, 12 tướng 4 vàng, 9 tướng 5 vàng.
 * Chỉ số gốc lấy theo giá và vai trò (src/tactics/engine/units.ts); `st` chỉ chỉnh nhẹ cho hợp lớp
 * nhân vật. Sức mạnh chiêu được cân tự động theo giá (spells.ts `makeSpell`) rồi tinh chỉnh bằng
 * mô phỏng (scripts/tune-spells.ts) để các tướng cùng giá đều tay nhau.
 *
 * Ngôn ngữ chiêu: xem đầu tệp spells.ts. `dt`: p vật lý, m phép, t chuẩn.
 */
import type { Look } from "../look";
import type { Cost, Role } from "./types";
import { CHAMP_RIG } from "../champLooks";

export interface StatTweak { hp?: number; ad?: number; as?: number; range?: number; mana?: number; start?: number; armor?: number; mr?: number }
export interface ChampDef {
  id: string;
  name: string;
  cost: Cost;
  role: Role;
  traits: string[];
  lore: string;
  skill: { name: string; icon: string; fx: string; dt: "p" | "m" | "t"; /** Biến số riêng (TWISTS trong spells.ts), vd. refund = hạ gục hoàn năng lượng. */ tw?: string };
  st?: StatTweak;
  look: Look;
  summon?: string;
  creature?: boolean;
}

// màu dùng lại
const SKIN = ["#f6d7bf", "#eac2a0", "#d9a37c", "#b9805a", "#8a5a3c"];
const C = (d: ChampDef) => d;

export const CHAMPS: ChampDef[] = [
  // =================================================================== 1 vàng
  C({ id: "chien_binh", name: "Warrior", cost: 1, role: "brute", traits: ["t_tho", "h_chienbinh"], lore: "Lính xung kích của mọi đạo quân, quen chém trước nghĩ sau.",
    skill: { name: "Chém Xoáy", icon: "🌀", dt: "p", fx: "dmg me@1 1.3 fx=ring" },
    look: { metal: "#b8783a", body: "human", skin: SKIN[2], hair: "#e0a030", hairStyle: "spiky", cloth: "#b04a2a", cloth2: "#c8a060", trim: "#e0c890", armor: 1, head: "none", weapon: "sword", off: "shield" } }),
  C({ id: "ve_binh", name: "Guardian", cost: 1, role: "tank", traits: ["t_quang", "h_hove"], lore: "Người gác cổng thành, đứng yên như tường đá.",
    skill: { name: "Tường Khiên Thánh", icon: "🛡️", dt: "p", fx: "taunt 2 3 | front 4 0.6" }, st: { hp: 1.05 },
    look: { metal: "#e8a820", body: "big", skin: SKIN[1], hair: "#f0f0f0", cloth: "#e8e4d0", cloth2: "#d0a830", trim: "#fff0a0", armor: 2, head: "none", weapon: "spear", off: "shield", hairStyle: "short" } }),
  C({ id: "hiep_si", name: "Knight", cost: 1, role: "tank", traits: ["t_bang", "h_hove"], lore: "Hiệp sĩ phương Bắc, khiên phủ sương giá.",
    skill: { name: "Đập Khiên", icon: "🛡️", dt: "p", fx: "dmg t 0.8 | cc t stun 1.75" },
    look: { metal: "#6a98e0", body: "human", skin: SKIN[0], hair: "#7ac8ff", hairStyle: "short", cloth: "#6aa8e0", cloth2: "#2a4a7a", trim: "#e8f4ff", armor: 2, head: "none", weapon: "sword", off: "shield", cape: "#3a5a8a" } }),
  C({ id: "dao_tac", name: "Bandit", cost: 1, role: "assassin", traits: ["t_doc", "h_satthu"], lore: "Kẻ trộm chợ đêm, dao tẩm nhựa độc.",
    skill: { name: "Móc Túi", icon: "💰", dt: "p", fx: "dmg t 1.2 fx=slash | loot gold 1 1 kill" },
    look: { body: "human", skin: SKIN[1], hair: "#3a8a3a", hairStyle: "mohawk", cloth: "#5a4a32", cloth2: "#2a2418", trim: "#9ad84a", armor: 0, head: "none", weapon: "daggers" } }),
  C({ id: "cung_thu", name: "Archer", cost: 1, role: "marksman", traits: ["t_phong", "h_xathu"], lore: "Cung thủ làng biên, bắn trúng lá rơi trong gió.",
    skill: { name: "Tên Chùm", icon: "🏹", dt: "p", fx: "multi 3 0.6" },
    look: { body: "human", fem: true, skin: SKIN[0], hair: "#ff8a2a", hairStyle: "pony", cloth: "#4aa060", cloth2: "#7a5a30", trim: "#d8f0c0", armor: 0, head: "none", weapon: "bow" } }),
  C({ id: "no_thu", name: "Crossbowman", cost: 1, role: "marksman", traits: ["t_tho", "h_xathu", "h_cogioi"], lore: "Lính nỏ người lùn, mũi tên sắt xuyên giáp.",
    skill: { name: "Tên Phá Giáp", icon: "➹", dt: "p", fx: "dmg line 0.9 fx=beam | sunder line armor 20" }, st: { hp: 1.05 },
    look: { metal: "#5a5a62", body: "human", skin: SKIN[2], hair: "#a03a1a", hairStyle: "short", beard: "#8a3a1a", cloth: "#7a6a5a", cloth2: "#3a3028", trim: "#c0c0c8", armor: 1, head: "goggles", weapon: "crossbow", scale: 0.88 } }),
  C({ id: "hoc_do", name: "Apprentice", cost: 1, role: "mage", traits: ["t_huyen", "h_phapsu"], lore: "Học trò năm nhất của Học Viện, phép còn vụng nhưng hăng.",
    skill: { name: "Truyền Năng Cho Thầy", icon: "✨", dt: "m", fx: "dmg t 0.5 fx=bolt | mana a:carry 15" }, st: { mana: 20, start: 0 },
    look: { body: "human", fem: true, skin: SKIN[0], hair: "#b07aff", hairStyle: "twin", cloth: "#5a4aa0", cloth2: "#2a2050", trim: "#e0c8ff", robe: true, head: "none", weapon: "wand", glow: "#c88aff", scale: 0.9 } }),
  C({ id: "tu_si", name: "Monk Acolyte", cost: 1, role: "support", traits: ["t_quang", "h_thanhchuc"], lore: "Người tu hành trẻ, lời cầu nguyện còn run run.",
    skill: { name: "Lời Cầu Che Chở", icon: "🙏", dt: "m", fx: "shield a:low 1.1 4" },
    look: { body: "human", skin: SKIN[1], hair: "#3a2a1a", hairStyle: "bald", cloth: "#f0e8c8", cloth2: "#c89a3a", trim: "#ffe08a", robe: true, head: "none", weapon: "book", glow: "#fff3a0" } }),
  C({ id: "thay_mo", name: "Shaman", cost: 1, role: "mage", traits: ["t_doc", "h_hoangda"], lore: "Pháp sư bộ lạc rừng sâu, gọi hồn cây cỏ.",
    skill: { name: "Bùa Độc", icon: "☠️", dt: "m", fx: "dot t@1 poison 1.4 4" },
    look: { body: "human", skin: SKIN[3], hair: "#e0e040", hairStyle: "mohawk", cloth: "#6a8a3a", cloth2: "#8a5a2a", trim: "#d8e880", head: "none", weapon: "staff", glow: "#9ad84a" } }),
  C({ id: "kiem_khach", name: "Swordsman", cost: 1, role: "assassin", traits: ["t_phong", "h_kiemkhach"], lore: "Lãng khách mang kiếm, đi đâu cũng tìm người tỉ thí.",
    skill: { name: "Kiếm Ba Nhịp", icon: "⚔️", dt: "p", fx: "passive:attack3 | dmg t 0.9 type=t fx=slash" }, st: { hp: 1.1 },
    look: { body: "human", skin: SKIN[1], hair: "#2a3a8a", hairStyle: "pony", cloth: "#2a5aa0", cloth2: "#e8e8f0", trim: "#9ae8c0", armor: 0, head: "none", weapon: "sword", cape: "#2a4a6a" } }),
  C({ id: "vu_nu", name: "Dancer", cost: 1, role: "support", traits: ["t_thuy", "h_duca"], lore: "Vũ công gánh hát rong, điệu múa khiến người xem quên mệt.",
    skill: { name: "Vũ Điệu Sóng Nước", icon: "💃", dt: "m", fx: "buff a:me@2 as 0.5 5 | buff a:me@2 dodge 0.25 5" },
    look: { body: "human", fem: true, skin: SKIN[2], hair: "#30c0d0", hairStyle: "long", cloth: "#3aa8c8", cloth2: "#f0e0a0", trim: "#ffffff", head: "none", weapon: "fan" } }),
  C({ id: "ky_su", name: "Engineer", cost: 1, role: "marksman", traits: ["t_loi", "h_cogioi"], lore: "Thợ máy trẻ, túi lúc nào cũng có cờ lê và tháp pháo gấp.",
    skill: { name: "Dựng Tháp Pháo", icon: "🗼", dt: "m", fx: "summon 1" }, summon: "sum_turret", st: { range: 3, mana: 110, start: 40 },
    look: { body: "human", fem: true, skin: SKIN[0], hair: "#ffd040", hairStyle: "bun", cloth: "#d8902a", cloth2: "#5a4a3a", trim: "#ffe14a", head: "goggles", weapon: "wrench", scale: 0.92 } }),
  C({ id: "thay_thuoc", name: "Healer", cost: 1, role: "support", traits: ["t_thuy", "h_thanhchuc"], lore: "Thầy lang đi khắp chiến trường, bình thuốc chưa từng cạn.",
    skill: { name: "Bình Giải Độc", icon: "⚗️", dt: "m", fx: "cleanse a:low | heal a:low 1.1" },
    look: { body: "human", skin: SKIN[1], hair: "#80e0b0", hairStyle: "short", beard: "#9a9a9a", cloth: "#4a9a8a", cloth2: "#f0f0e0", trim: "#8ae0d0", robe: true, head: "none", weapon: "flask" } }),

  // =================================================================== 2 vàng
  C({ id: "giac_dau", name: "Gladiator", cost: 2, role: "brute", traits: ["t_doc", "h_chienbinh"], lore: "Nô lệ giành tự do bằng đinh ba và lưới trên đấu trường.",
    skill: { name: "Lưới Kéo Đấu Trường", icon: "🕸️", dt: "p", fx: "pull far | cc far stun 1.5" },
    look: { metal: "#c8603a", body: "big", skin: SKIN[3], hair: "#c03020", hairStyle: "mohawk", cloth: "#a04a2a", cloth2: "#c8a060", trim: "#9ad84a", armor: 1, head: "none", weapon: "trident" } }),
  C({ id: "vo_tang", name: "Monk", cost: 2, role: "brute", traits: ["t_huyen", "h_chienbinh"], lore: "Nhà sư khổ luyện, nắm đấm nhanh hơn mắt nhìn.",
    skill: { name: "Bách Liên Quyền", icon: "👊", dt: "p", fx: "passive:attack | stack as 0.04" }, st: { as: 1.1 },
    look: { body: "human", skin: SKIN[2], hairStyle: "bald", cloth: "#f0a020", cloth2: "#a04a20", trim: "#c88aff", head: "none", weapon: "fists" } }),
  C({ id: "tho_ren", name: "Blacksmith", cost: 2, role: "tank", traits: ["t_hoa", "h_hove", "h_cogioi"], lore: "Thợ rèn lò lửa, búa nện thép cũng nện luôn đầu giặc.",
    skill: { name: "Rèn Giáp Đồng Đội", icon: "🔨", dt: "p", fx: "shield a:carry 1 5 | buff a:carry armor 35 5" },
    look: { metal: "#3a3438", body: "big", skin: SKIN[3], hair: "#2a1a10", hairStyle: "short", beard: "#2a1a10", cloth: "#6a4a3a", cloth2: "#3a2a20", trim: "#ff7a3d", armor: 1, head: "none", weapon: "hammer" } }),
  C({ id: "sat_thu", name: "Assassin", cost: 2, role: "assassin", traits: ["t_am", "h_satthu"], lore: "Kẻ ám sát ăn tiền, chỉ để lại bóng tối và vết máu.",
    skill: { name: "Đâm Rồi Biến", icon: "🗡️", dt: "p", fx: "dmg t 1.4 fx=slash | leap 2" },
    look: { body: "human", skin: SKIN[0], hair: "#e8e8f8", hairStyle: "long", cloth: "#3a2a4a", cloth2: "#1a1420", trim: "#a070e0", armor: 0, head: "none", weapon: "daggers", cape: "#2a1a3a" } }),
  C({ id: "ke_gat_hon", name: "Reaper", cost: 2, role: "assassin", traits: ["t_am", "h_tulinh", "h_satthu"], lore: "Sứ giả của cái chết, lưỡi hái gặt cả hơi thở.",
    skill: { name: "Lưỡi Hái Thu Hồn", icon: "💀", dt: "m", fx: "exec me@1 0.18 | dmg me@1 0.8 fx=ring" },
    look: { body: "skeleton", cloth: "#2a2a30", cloth2: "#1a1a1e", trim: "#8ae0a0", robe: true, head: "hood", weapon: "scythe", glow: "#8ae0a0" } }),
  C({ id: "tho_san", name: "Hunter", cost: 2, role: "marksman", traits: ["t_tho", "h_xathu", "h_hoangda"], lore: "Thợ săn đầu rừng, bẫy nào đặt xuống cũng có mồi.",
    skill: { name: "Bẫy Kẹp Con Mồi", icon: "🪤", dt: "p", fx: "cc carry stun 2 | cc carry mark 5" },
    look: { body: "human", skin: SKIN[2], hair: "#8a4a1a", hairStyle: "spiky", beard: "#8a4a1a", cloth: "#7a5a30", cloth2: "#4a6a2a", trim: "#c8a070", armor: 0, head: "none", weapon: "bow", cape: "#5a4a2a" } }),
  C({ id: "phao_thu", name: "Cannoneer", cost: 2, role: "marksman", traits: ["t_hoa", "h_cogioi"], lore: "Lính pháo binh, càng nổ to càng vui.",
    skill: { name: "Đại Pháo Hất Văng", icon: "💣", dt: "p", fx: "dmg dense@1 1 fx=meteor | knock dense@1 1" }, st: { as: 0.85, ad: 1.12 },
    look: { metal: "#6a7480", body: "big", skin: SKIN[1], hair: "#ff5a2a", hairStyle: "mohawk", cloth: "#8a3a2a", cloth2: "#3a3a3a", trim: "#ffb040", armor: 1, head: "goggles", weapon: "cannon" } }),
  C({ id: "phap_su_lua", name: "Pyromancer", cost: 2, role: "mage", traits: ["t_hoa", "h_phapsu"], lore: "Pháp sư nóng tính, đốt luôn cả sách của thầy.",
    skill: { name: "Cầu Lửa", icon: "🔥", dt: "m", fx: "dmg t@1 0.8 fx=meteor | dot t@1 burn 0.4 3" }, st: { mana: 30, start: 10 },
    look: { body: "human", skin: SKIN[0], hair: "#ff3a1a", hairStyle: "spiky", cloth: "#c83a2a", cloth2: "#3a1a1a", trim: "#ffb040", robe: true, head: "none", weapon: "staff", glow: "#ff7a3d" } }),
  C({ id: "vu_su", name: "Witch Doctor", cost: 2, role: "mage", traits: ["t_am", "h_tulinh"], lore: "Kẻ ký khế ước với quỷ, đổi linh hồn lấy phép thuật.",
    skill: { name: "Hút Năng Lượng", icon: "🌀", dt: "m", fx: "dmg mana 1.3 fx=beam | cc mana silence 2.5 | mana mana -40" },
    look: { body: "human", skin: "#b8a8c8", hair: "#6a2a8a", hairStyle: "long", cloth: "#4a2a5a", cloth2: "#1a0a20", trim: "#d04aff", robe: true, head: "none", weapon: "orb", glow: "#a070e0" } }),
  C({ id: "muc_su", name: "Priest", cost: 2, role: "support", traits: ["t_quang", "h_thanhchuc"], lore: "Mục sư nhà thờ lớn, ánh sáng trong tay chữa lành mọi vết thương.",
    skill: { name: "Ánh Sáng Thánh", icon: "✨", dt: "m", fx: "heal a:all 0.55" },
    look: { body: "human", fem: true, skin: SKIN[0], hair: "#ffe080", hairStyle: "long", cloth: "#f0f0f8", cloth2: "#c8a040", trim: "#fff3a0", robe: true, head: "none", weapon: "staff", glow: "#fff3a0" } }),
  C({ id: "druid", name: "Druid", cost: 2, role: "support", traits: ["t_thuy", "h_hoangda"], lore: "Người giữ rừng, rễ cây nghe lời như thú nuôi.",
    skill: { name: "Gai Rễ", icon: "🌿", dt: "m", fx: "zone t 1 0.5 3 slow=0.5" },
    look: { body: "human", skin: SKIN[1], hair: "#7ac040", hairStyle: "long", beard: "#6a8a3a", cloth: "#4a7a3a", cloth2: "#7a5a3a", trim: "#a8e880", robe: true, head: "none", weapon: "staff", ears: true, glow: "#6ac850" } }),
  C({ id: "thuong_thu", name: "Lancer", cost: 2, role: "brute", traits: ["t_bang", "h_kiemkhach", "h_hove"], lore: "Lính thương của đội kỵ binh tuyết, một mũi xuyên ba người.",
    skill: { name: "Xung Phong", icon: "🐎", dt: "p", fx: "dash t | dmg line 1.1 fx=beam" }, st: { range: 2 },
    look: { metal: "#9ad8e8", body: "human", skin: SKIN[0], hair: "#d0e8ff", hairStyle: "spiky", cloth: "#5a8ab8", cloth2: "#2a3a5a", trim: "#c8f0ff", armor: 1, head: "none", weapon: "spear" } }),
  C({ id: "du_ca", name: "Bard", cost: 2, role: "support", traits: ["t_phong", "h_duca"], lore: "Thi sĩ lang thang, khúc hát khiến đồng đội hừng hực.",
    skill: { name: "Khúc Ca Phấn Chấn", icon: "🎵", dt: "m", fx: "buff a:all as 0.3 5 | heal a:all 0.35 | loot xp 0.6 2" },
    look: { body: "human", skin: SKIN[1], hair: "#e0a060", hairStyle: "long", cloth: "#3a8a6a", cloth2: "#e8c070", trim: "#9ae8c0", head: "hat", weapon: "lute", cape: "#8a3a5a" } }),

  // =================================================================== 3 vàng
  C({ id: "cuong_chien", name: "Berserker", cost: 3, role: "brute", traits: ["t_hoa", "h_chienbinh"], lore: "Chiến binh phương Bắc, khi máu sôi thì không biết đau.",
    skill: { name: "Cuồng Huyết", icon: "😡", dt: "p", fx: "transform 5 as=0.7 vamp=0.35" },
    look: { metal: "#8a4020", body: "big", skin: SKIN[1], hair: "#e04010", hairStyle: "long", beard: "#e04010", cloth: "#5a3a2a", cloth2: "#8a8a8a", trim: "#ff7a3d", armor: 1, head: "none", weapon: "axe" } }),
  C({ id: "thanh_ky_si", name: "Paladin", cost: 3, role: "tank", traits: ["t_quang", "h_hove", "h_thanhchuc"], lore: "Kỵ sĩ thề nguyện với ánh sáng, búa nện là phán quyết.",
    skill: { name: "Thề Bảo Hộ", icon: "⚜️", dt: "m", fx: "protect a:low 5 0.5 | shield a:low 0.9 5" },
    look: { metal: "#f4e8b0", body: "big", skin: SKIN[0], hair: "#ffd860", hairStyle: "short", cloth: "#f0f0f8", cloth2: "#c8a040", trim: "#fff3a0", armor: 2, head: "none", weapon: "hammer", off: "shield", cape: "#e8e0c0", glow: "#fff3a0" } }),
  C({ id: "ninja", name: "Ninja", cost: 3, role: "assassin", traits: ["t_phong", "h_satthu", "h_kiemkhach"], lore: "Ninja của làng ẩn, đến như gió đi như khói.",
    skill: { name: "Phi Tiêu Ẩn Thân", icon: "✴️", dt: "p", fx: "multi 4 0.5 | stealth 1", tw: "haste" }, st: { mana: 40, start: 0 },
    look: { body: "human", skin: SKIN[0], hair: "#1a1a1a", hairStyle: "spiky", cloth: "#2a2a3a", cloth2: "#c83a3a", trim: "#9ae8c0", head: "mask", weapon: "katana" } }),
  C({ id: "xa_thu_sung", name: "Gunslinger", cost: 3, role: "marksman", traits: ["t_loi", "h_xathu", "h_cogioi"], lore: "Tay súng săn tiền thưởng, đạn tẩm điện.",
    skill: { name: "Loạt Đạn Tán Xạ", icon: "🔫", dt: "p", fx: "dmg cone 0.65 x=3 gap=0.15 fx=bolt | leap 1" },
    look: { body: "human", fem: true, skin: SKIN[2], hair: "#5a3aa0", hairStyle: "pony", cloth: "#5a4a3a", cloth2: "#2a2a3a", trim: "#ffe14a", armor: 0, head: "hat", weapon: "gun", cape: "#3a2a1a" } }),
  C({ id: "du_hiep", name: "Ranger", cost: 3, role: "marksman", traits: ["t_doc", "h_xathu", "h_hoangda"], lore: "Tinh linh rừng gai, mũi tên tẩm nọc rắn.",
    skill: { name: "Tên Tẩm Độc", icon: "🐍", dt: "p", fx: "empower 6 0.35 dot=poison" },
    look: { body: "human", fem: true, skin: SKIN[0], hair: "#a0e060", hairStyle: "twin", cloth: "#2a5a3a", cloth2: "#6a2a6a", trim: "#9ad84a", head: "none", weapon: "bow", ears: true, cape: "#2a4a2a" } }),
  C({ id: "phap_su_bang", name: "Cryomancer", cost: 3, role: "mage", traits: ["t_bang", "h_phapsu"], lore: "Nữ pháp sư tháp băng, hơi thở cũng đóng thành tuyết.",
    skill: { name: "Bão Tuyết", icon: "❄️", dt: "m", fx: "zone dense 2 0.45 3 slow=0.5" },
    look: { body: "human", fem: true, skin: SKIN[0], hair: "#c8f0ff", hairStyle: "long", cloth: "#8ac8f0", cloth2: "#2a4a7a", trim: "#ffffff", robe: true, head: "none", weapon: "staff", glow: "#8fd8ff" } }),
  C({ id: "phap_su_sam", name: "Stormcaller", cost: 3, role: "mage", traits: ["t_loi", "h_phapsu"], lore: "Lão pháp sư gọi sấm, râu dựng đứng vì tĩnh điện.",
    skill: { name: "Xích Lôi", icon: "⚡", dt: "m", fx: "passive:second3 | chain t 5 0.55" },
    look: { body: "human", skin: SKIN[1], hair: "#ffe84a", hairStyle: "spiky", beard: "#e8e8e8", cloth: "#3a4a9a", cloth2: "#ffe14a", trim: "#fff8c0", robe: true, head: "none", weapon: "staff", glow: "#ffe14a" } }),
  C({ id: "phu_thuy", name: "Sorceress", cost: 3, role: "mage", traits: ["t_doc", "h_tulinh"], lore: "Bà phù thủy đầm lầy, vạc thuốc sôi suốt ngày đêm.",
    skill: { name: "Lời Nguyền Đầm Lầy", icon: "🧪", dt: "m", fx: "dot dense@1 poison 1 4 | cc dense@1 silence 2" },
    look: { body: "human", fem: true, skin: "#b8d0a0", hair: "#3a9a5a", hairStyle: "long", cloth: "#3a5a3a", cloth2: "#5a2a5a", trim: "#9ad84a", robe: true, head: "none", weapon: "staff", glow: "#9ad84a" } }),
  C({ id: "tu_linh_su", name: "Necromancer", cost: 3, role: "mage", traits: ["t_bang", "h_tulinh"], lore: "Kẻ đào mồ gọi xác, binh đoàn của hắn chẳng bao giờ hết người.",
    skill: { name: "Gọi Xương Binh", icon: "💀", dt: "m", fx: "summon 2" }, summon: "sum_skeleton",
    look: { body: "human", skin: "#c8d0d8", hair: "#e8e8e8", hairStyle: "long", cloth: "#2a3a4a", cloth2: "#1a1a2a", trim: "#8fd8ff", robe: true, head: "none", weapon: "staff", glow: "#8fd8ff" } }),
  C({ id: "thuan_thu", name: "Beastmaster", cost: 3, role: "brute", traits: ["t_tho", "h_hoangda"], lore: "Người nói chuyện được với thú, luôn có sói đi kèm.",
    skill: { name: "Gọi Bầy Sói", icon: "🐺", dt: "p", fx: "summon 2" }, summon: "sum_wolf",
    look: { metal: "#7a8a3a", body: "human", skin: SKIN[3], hair: "#5a3a1a", hairStyle: "long", cloth: "#7a5a3a", cloth2: "#c8a070", trim: "#f0d8a0", armor: 1, head: "none", weapon: "claws", cape: "#8a7a6a", beard: "#5a3a1a" } }),
  C({ id: "hoa_thu", name: "Shapeshifter", cost: 3, role: "brute", traits: ["t_am", "h_hoangda", "h_chienbinh"], lore: "Bị nguyền dưới trăng máu, cơn giận biến hắn thành sói.",
    skill: { name: "Hóa Sói Dưới Trăng", icon: "🌕", dt: "p", fx: "passive:hurt50 | transform 8 as=0.6 amp=0.25 vamp=0.3" },
    look: { body: "big", skin: "#8a7a6a", hair: "#8a8a9a", hairStyle: "spiky", cloth: "#4a3a3a", cloth2: "#2a2020", trim: "#a070e0", armor: 0, head: "none", weapon: "claws", ears: true } }),
  C({ id: "vu_cong_kiem", name: "Blade Dancer", cost: 3, role: "assassin", traits: ["t_thuy", "h_kiemkhach", "h_duca"], lore: "Đao kiếm trong tay nàng là điệu múa đẹp nhất mà cũng chết người nhất.",
    skill: { name: "Kiếm Vũ", icon: "🗡️", dt: "p", fx: "dmg me@1 0.6 x=3 gap=0.3 fx=ring" },
    look: { body: "human", fem: true, skin: SKIN[1], hair: "#1a6ad0", hairStyle: "pony", cloth: "#3aa8c8", cloth2: "#e8e8f8", trim: "#ffe080", head: "none", weapon: "daggers" } }),
  C({ id: "gia_kim", name: "Alchemist", cost: 3, role: "mage", traits: ["t_doc", "h_cogioi"], lore: "Nhà giả kim nửa điên, ném thứ gì cũng phát nổ.",
    skill: { name: "Bom Axit", icon: "🧪", dt: "m", fx: "dmg t@1 0.8 fx=meteor | cc t@1 shred 5" },
    look: { body: "human", skin: SKIN[0], hair: "#ffffff", hairStyle: "spiky", cloth: "#6a5a8a", cloth2: "#3a3a2a", trim: "#9ad84a", robe: true, head: "goggles", weapon: "flask", glow: "#9ad84a" } }),

  // =================================================================== 4 vàng
  C({ id: "lanh_chua", name: "Warlord", cost: 4, role: "brute", traits: ["t_hoa", "h_chienbinh", "h_duca"], lore: "Thống soái trăm trận, tiếng hô của ông làm cả đội hăng máu.",
    skill: { name: "Hiệu Lệnh Xung Trận", icon: "📯", dt: "p", fx: "dmg t@1 1.1 fx=meteor | buff a:all amp 0.3 6" },
    look: { metal: "#b0303a", body: "big", skin: SKIN[1], hair: "#1a1a1a", hairStyle: "long", beard: "#1a1a1a", cloth: "#8a2a2a", cloth2: "#c8a040", trim: "#ffd84a", armor: 2, head: "crown", weapon: "greatsword", cape: "#a02a2a" } }),
  C({ id: "ky_si_rong", name: "Dragon Knight", cost: 4, role: "tank", traits: ["t_hoa", "h_hove"], lore: "Mang dòng máu rồng, phun lửa từ sau mũ giáp.",
    skill: { name: "Hơi Thở Rồng", icon: "🐉", dt: "m", fx: "dmg cone 1.2 fx=beam | dot cone burn 0.7 3" },
    look: { metal: "#e0602a", body: "big", skin: SKIN[0], hair: "#c83a1a", cloth: "#8a2a1a", cloth2: "#3a2a2a", trim: "#ff9a3a", armor: 2, head: "helmHorn", weapon: "spear", off: "shield", wings: "#a03a1a" } }),
  C({ id: "thich_khach", name: "Nightblade", cost: 4, role: "assassin", traits: ["t_am", "h_satthu"], lore: "Bóng đêm có hình người, nhắm vào kẻ mạnh nhất mà chém.",
    skill: { name: "Ảnh Sát", icon: "🌑", dt: "p", fx: "blink carry | dmg carry 2 fx=slash" },
    look: { body: "human", skin: "#c8c0d8", hair: "#e8e8f0", hairStyle: "long", cloth: "#1a1a2a", cloth2: "#4a2a6a", trim: "#d04aff", head: "mask", weapon: "katana", cape: "#2a1a3a" } }),
  C({ id: "than_xa", name: "Sharpshooter", cost: 4, role: "marksman", traits: ["t_phong", "h_xathu"], lore: "Bắn rơi đại bàng ở khoảng cách một ngọn núi.",
    skill: { name: "Phát Bắn Xuyên Thế Giới", icon: "🎯", dt: "p", fx: "dmg lane 1.8 pierce fx=beam" }, st: { range: 5 },
    look: { body: "human", skin: SKIN[0], hair: "#f0f0f0", hairStyle: "mohawk", cloth: "#2a6a5a", cloth2: "#e8e8d0", trim: "#9ae8c0", head: "none", weapon: "bow", ears: true, cape: "#1a4a3a", glow: "#9ae8c0" } }),
  C({ id: "tinh_tuong", name: "Astromancer", cost: 4, role: "mage", traits: ["t_huyen", "h_phapsu"], lore: "Người đọc vận mệnh trên các vì sao, và kéo sao rơi xuống.",
    skill: { name: "Sao Rơi", icon: "☄️", dt: "m", fx: "dmg low 1.8 fx=meteor | cc low stun 1.25" },
    look: { body: "human", fem: true, skin: SKIN[0], hair: "#5a3ad0", hairStyle: "long", cloth: "#2a2a6a", cloth2: "#e8d080", trim: "#c8b0ff", robe: true, head: "none", weapon: "orb", glow: "#c88aff" } }),
  C({ id: "thoi_gian", name: "Chronomancer", cost: 4, role: "mage", traits: ["t_huyen", "h_phapsu", "h_duca"], lore: "Ông lão giữ đồng hồ cát, làm chậm cả dòng thời gian.",
    skill: { name: "Ngưng Đọng Thời Gian", icon: "⏳", dt: "m", fx: "dmg all 0.35 fx=ring | cc all stun 1.25 | mana a:all 30" },
    look: { body: "human", skin: SKIN[1], hair: "#d8d8d8", hairStyle: "long", beard: "#d8d8d8", cloth: "#5a3a8a", cloth2: "#d8b050", trim: "#ffe080", robe: true, head: "none", weapon: "staff", glow: "#ffe080" } }),
  C({ id: "thanh_nu", name: "Saint", cost: 4, role: "support", traits: ["t_thuy", "h_thanhchuc"], lore: "Nàng được chọn bởi nữ thần biển, nước mắt nàng chữa lành chiến trường.",
    skill: { name: "Sóng Thần Thánh", icon: "🌊", dt: "m", fx: "dmg dense@1 0.9 fx=ring | heal a:all 0.7" },
    look: { body: "human", fem: true, skin: SKIN[0], hair: "#8ad8ff", hairStyle: "long", cloth: "#e8f4ff", cloth2: "#3a8ac8", trim: "#ffe8a0", robe: true, head: "none", weapon: "staff", glow: "#8ad8ff" } }),
  C({ id: "hiep_si_tu_than", name: "Death Knight", cost: 4, role: "brute", traits: ["t_bang", "h_tulinh", "h_chienbinh"], lore: "Hiệp sĩ đã chết trăm năm, thanh kiếm vẫn khát linh hồn.",
    skill: { name: "Chém Hút Hồn", icon: "🗡️", dt: "p", fx: "dmg t@1 1.5 ls=1 fx=slash" },
    look: { metal: "#40304e", body: "big", skin: "#a8b8c8", hair: "#e8f0ff", hairStyle: "long", cloth: "#2a3a4a", cloth2: "#1a1a2a", trim: "#8fd8ff", armor: 2, head: "none", weapon: "greatsword", cape: "#1a2a3a", glow: "#8fd8ff" } }),
  C({ id: "nha_phat_minh", name: "Inventor", cost: 4, role: "mage", traits: ["t_loi", "h_cogioi"], lore: "Thiên tài cơ khí, rô-bốt của cô biết phóng sét.",
    skill: { name: "Rô-bốt Chiến Đấu", icon: "🤖", dt: "m", fx: "summon 1" }, summon: "sum_robot", st: { mana: 110, start: 30 },
    look: { body: "human", fem: true, skin: SKIN[1], hair: "#3a8ad8", hairStyle: "twin", cloth: "#c87a2a", cloth2: "#4a4a5a", trim: "#ffe14a", head: "goggles", weapon: "wrench", glow: "#ffe14a" } }),
  C({ id: "samurai", name: "Samurai", cost: 4, role: "brute", traits: ["t_loi", "h_kiemkhach"], lore: "Võ sĩ giữ kiếm đạo, một nhát rút kiếm phân thắng bại.",
    skill: { name: "Nhất Thiểm", icon: "⚔️", dt: "p", fx: "passive:attack3 | dmg line 1 type=t fx=slash | dot line bleed 0.35 3" },
    look: { metal: "#7a1a2a", body: "human", skin: SKIN[0], hair: "#1a1a1a", hairStyle: "bun", cloth: "#8a2a3a", cloth2: "#2a2a2a", trim: "#ffe14a", armor: 1, head: "none", weapon: "katana" } }),
  C({ id: "chi_huy", name: "Commander", cost: 4, role: "support", traits: ["t_tho", "h_duca", "h_hove"], lore: "Nhà chiến thuật đứng sau mọi chiến thắng, giữ đội hình như tường thành.",
    skill: { name: "Dẫn Đầu Xung Phong", icon: "🛡️", dt: "m", fx: "dmg t@1 1 fx=slash | buff a:all armor 40 5 | shield a:all 0.4 5" }, st: { hp: 1.15 },
    look: { metal: "#3a5a9a", body: "human", skin: SKIN[2], hair: "#8a6a3a", hairStyle: "short", beard: "#8a6a3a", cloth: "#4a5a7a", cloth2: "#c8a060", trim: "#f0d8a0", armor: 1, head: "none", weapon: "sword", off: "book", cape: "#3a4a6a" } }),
  C({ id: "huyet_phap", name: "Blood Mage", cost: 4, role: "mage", traits: ["t_huyen", "h_tulinh", "h_phapsu"], lore: "Dùng chính máu mình làm mực vẽ phù chú.",
    skill: { name: "Huyết Lễ", icon: "🩸", dt: "m", fx: "hurt 0.1 | dmg dense@1 1.5 ls=0.5 fx=ring" },
    look: { body: "human", skin: "#e8d0d0", hair: "#d01a2a", hairStyle: "long", cloth: "#6a0a1a", cloth2: "#1a0a0a", trim: "#ff4a5a", robe: true, head: "none", weapon: "book", glow: "#ff4a5a" } }),

  // =================================================================== 5 vàng
  C({ id: "than_ho_menh", name: "Guardian Angel", cost: 5, role: "tank", traits: ["t_quang", "h_hove"], lore: "Vị thần khổng lồ giáng thế, đứng chắn trước cả đội như ngọn núi.",
    skill: { name: "Bất Khả Xâm Phạm", icon: "😇", dt: "m", fx: "protect a:all 4 0.3 | buff a:me dr 0.4 4 | taunt 3 3" },
    look: { metal: "#f0f6ff", body: "big", skin: "#f0e0c8", hair: "#ffe8a0", hairStyle: "long", cloth: "#fff8e0", cloth2: "#e8c040", trim: "#ffffff", armor: 2, head: "circlet", weapon: "spear", off: "shield", wings: "#fff8d0", glow: "#fff3a0", scale: 1.15 } }),
  C({ id: "anh_vu", name: "Shadow Dancer", cost: 5, role: "assassin", traits: ["t_am", "h_satthu"], lore: "Chúa tể của bóng tối, một bước là trăm bóng.",
    skill: { name: "Bách Ảnh Truy Sát", icon: "👤", dt: "p", fx: "blink low | dmg low 1.7 fx=slash | dmg low 1.1 fx=slash", tw: "refund" }, st: { mana: 50, start: 10 },
    look: { body: "human", skin: "#a8a0c0", hair: "#a040ff", hairStyle: "spiky", cloth: "#1a1428", cloth2: "#6a2aa0", trim: "#d070ff", head: "none", weapon: "daggers", cape: "#3a1a5a", glow: "#d070ff" } }),
  C({ id: "dai_phap_su", name: "Archmage", cost: 5, role: "mage", traits: ["t_huyen", "h_phapsu"], lore: "Hiệu trưởng Học Viện, một câu thần chú đủ đổi địa hình.",
    skill: { name: "Thiên Thạch Tích Tụ", icon: "🌠", dt: "m", fx: "dmg dense@2 1.5 fx=meteor | stack ap 25" },
    look: { body: "human", skin: SKIN[0], hair: "#f0f0f0", hairStyle: "long", beard: "#f8f8f8", cloth: "#3a2a8a", cloth2: "#c8a040", trim: "#e0c8ff", robe: true, head: "wizard", weapon: "staff", glow: "#c88aff", scale: 1.05 } }),
  C({ id: "giao_hoang", name: "High Pontiff", cost: 5, role: "support", traits: ["t_quang", "h_thanhchuc"], lore: "Người đứng đầu giáo hội, phép màu của ngài gọi được người chết trở về.",
    skill: { name: "Thánh Lễ Phục Sinh", icon: "✝️", dt: "m", fx: "revive 0.7 | heal a:all 0.6" },
    look: { body: "human", skin: SKIN[0], hair: "#e8e8e8", hairStyle: "short", beard: "#f0f0f0", cloth: "#f8f8f0", cloth2: "#e0b840", trim: "#ffffff", robe: true, head: "mitre", weapon: "staff", glow: "#fff3a0", scale: 1.05 } }),
  C({ id: "kiem_thanh", name: "Sword Saint", cost: 5, role: "brute", traits: ["t_phong", "h_kiemkhach"], lore: "Bậc thầy kiếm thuật vô song, kiếm khí cắt đứt gió.",
    skill: { name: "Vạn Kiếm Quy Tông", icon: "⚔️", dt: "p", fx: "dmg all 0.55 fx=slash | dmg low 1.3 miss=1 fx=slash" },
    look: { metal: "#5ac8a0", body: "human", skin: SKIN[1], hair: "#e8e8f0", hairStyle: "pony", cloth: "#e8f0f8", cloth2: "#3a6a8a", trim: "#9ae8c0", armor: 1, head: "none", weapon: "katana", cape: "#9ae8c0", glow: "#9ae8c0" } }),
  C({ id: "vua_tu_linh", name: "Lich King", cost: 5, role: "mage", traits: ["t_bang", "h_tulinh"], lore: "Vị vua bất tử ngồi trên ngai băng, đội quân xương chờ lệnh.",
    skill: { name: "Đông Kết Linh Hồn", icon: "🧊", dt: "m", fx: "dmg all 0.6 fx=ring | cc all chill 5" }, summon: "sum_skeleton",
    look: { body: "skeleton", cloth: "#2a3a5a", cloth2: "#8fd8ff", trim: "#e8c040", robe: true, head: "crown", weapon: "staff", cape: "#1a2a4a", glow: "#8fd8ff", scale: 1.1 } }),
  C({ id: "ho_than_rung", name: "Ancient Treant", cost: 5, role: "tank", traits: ["t_thuy", "h_hoangda"], lore: "Linh hồn cổ thụ ngàn năm, rễ cây trói chặt cả chiến trường.",
    skill: { name: "Rễ Cổ Thụ", icon: "🌳", dt: "m", fx: "cc dense@2 stun 2 | dmg dense@2 0.6 fx=ring | heal a:all 0.4" },
    look: { body: "golem", skin: "#6a5a3a", cloth: "#5a8a3a", cloth2: "#7a5a3a", trim: "#8ad8ff", weapon: "fists", glow: "#8ad8ff", scale: 1.1 } }),
  C({ id: "thien_xa", name: "Celestial Archer", cost: 5, role: "marksman", traits: ["t_loi", "h_xathu"], lore: "Cung thủ nhà trời, mỗi mũi tên là một tia sét.",
    skill: { name: "Mưa Tên Thiên Giới", icon: "🌧️", dt: "p", fx: "dmg all 0.6 fx=volley" },
    look: { metal: "#8aa8ff", body: "human", fem: true, skin: SKIN[0], hair: "#ffe060", hairStyle: "long", cloth: "#f0f0ff", cloth2: "#4a6ad8", trim: "#ffe14a", armor: 1, head: "circlet", weapon: "bow", wings: "#e8f0ff", glow: "#ffe14a" } }),
  C({ id: "chien_than", name: "God of War", cost: 5, role: "brute", traits: ["t_tho", "h_chienbinh"], lore: "Vị thần của chiến tranh, mỗi bước chân làm đất nứt.",
    skill: { name: "Địa Chấn", icon: "🌋", dt: "p", fx: "dmg me@2 1.3 fx=ring | cc me@2 stun 1.75" },
    look: { metal: "#d8c070", body: "big", skin: SKIN[3], hair: "#1a1a1a", hairStyle: "long", beard: "#1a1a1a", cloth: "#8a6a3a", cloth2: "#c8a040", trim: "#ffd84a", armor: 2, head: "none", weapon: "axe", cape: "#8a2a1a", scale: 1.15 } }),
];

/** Quái vòng đánh quái và vật được triệu hồi (không có trong cửa hàng). */
export const CREATURES: ChampDef[] = [
  C({ id: "pve_goblin", name: "Goblin", cost: 1, role: "brute", traits: [], lore: "Yêu tinh nhỏ, đi theo bầy.", creature: true,
    skill: { name: "Cắn Xé", icon: "🦷", dt: "p", fx: "dmg t 1" }, look: { body: "goblin", skin: "#7ab04a", cloth: "#8a5a2a", cloth2: "#5a3a1a", weapon: "dagger" } }),
  C({ id: "pve_golem", name: "Stone Golem", cost: 2, role: "tank", traits: [], lore: "Đá sống, chậm mà lì.", creature: true,
    skill: { name: "Dậm Đất", icon: "🪨", dt: "p", fx: "dmg me@1 0.8 fx=ring | cc me@1 stun 0.75" }, look: { body: "golem", skin: "#8a8a7a", cloth: "#6a6a5a", cloth2: "#4a4a40", weapon: "fists", glow: "#ffb040" } }),
  C({ id: "pve_wolf", name: "Grey Wolf", cost: 3, role: "assassin", traits: [], lore: "Bầy sói đói từ rừng sâu.", creature: true,
    skill: { name: "Tiếng Hú", icon: "🐺", dt: "p", fx: "buff a:me@1 as 0.4 3 | dmg t 0.8" }, look: { body: "wolf", skin: "#7a7a80", cloth: "#5a5a60", cloth2: "#e8e8e8", weapon: "none" } }),
  C({ id: "pve_ogre", name: "Magma Golem", cost: 4, role: "tank", traits: [], lore: "Golem cổ nung trong lòng núi lửa.", creature: true,
    skill: { name: "Nham Thạch", icon: "🌋", dt: "m", fx: "dmg me@1 1 fx=ring | dot me@1 burn 0.5 3" }, look: { body: "golem", skin: "#5a3a2a", cloth: "#3a2a20", cloth2: "#2a1a10", weapon: "fists", glow: "#ff6a20", scale: 1.25 } }),
  C({ id: "pve_dragon", name: "Ancient Dragon", cost: 5, role: "brute", traits: [], lore: "Chúa tể bầu trời, canh giữ kho báu.", creature: true,
    skill: { name: "Lửa Rồng", icon: "🐲", dt: "m", fx: "dmg line 1.5 fx=beam | dot line burn 0.8 3" }, look: { body: "dragon", skin: "#8a2a2a", cloth: "#c84a2a", cloth2: "#ffd84a", weapon: "none", glow: "#ff7a3d", scale: 1.3 } }),
  // boss vòng quái giai đoạn 4 / 5+: một con khổng lồ, trâu máu, miễn khống chế — đội yếu sẽ mất rất nhiều máu
  C({ id: "boss_titan", name: "Titan Dung Nham", cost: 5, role: "tank", traits: [], lore: "Người khổng lồ nham thạch thức dậy từ lòng núi lửa. Đội hình yếu sẽ bị nghiền nát.", creature: true,
    st: { hp: 24, ad: 3.2, armor: 25, mr: 25, mana: 70, start: 20 },
    skill: { name: "Động Đất Nham Thạch", icon: "🌋", dt: "m", fx: "dmg all 0.55 fx=ring | cc me@2 stun 1.5 | dot all burn 0.3 3" }, look: { body: "golem", skin: "#8a4a2a", cloth: "#5a2a18", cloth2: "#ff7a2a", weapon: "fists", glow: "#ff4a10", scale: 3.3 } }),
  C({ id: "boss_dragon", name: "Hắc Long Diệt Thế", cost: 5, role: "brute", traits: [], lore: "Rồng cổ đại canh giữ kho báu. Chỉ đội hình mạnh mới sống sót qua hơi thở của nó.", creature: true,
    st: { hp: 34, ad: 3.8, armor: 30, mr: 30, mana: 70, start: 20 },
    skill: { name: "Hơi Thở Diệt Thế", icon: "🐲", dt: "m", fx: "dmg all 0.7 fx=beam | dot all burn 0.5 4" }, look: { body: "dragon", skin: "#5a2a6a", cloth: "#8a2a5a", cloth2: "#ff4a6a", weapon: "none", glow: "#c03aff", scale: 2.8 } }),
  C({ id: "sum_turret", name: "Turret", cost: 1, role: "marksman", traits: [], lore: "Tháp pháo gấp của Kỹ Sư.", creature: true,
    skill: { name: "Bắn Liên Tục", icon: "🔩", dt: "p", fx: "passive:attack3 | dmg t 0.6 fx=bolt" }, st: { hp: 0.35, ad: 0.55, range: 3 }, look: { body: "turret", cloth: "#8a8a90", cloth2: "#c88a3a", weapon: "none", glow: "#ffe14a" } }),
  C({ id: "sum_skeleton", name: "Skeleton", cost: 1, role: "brute", traits: [], lore: "Xương cốt được gọi dậy.", creature: true,
    skill: { name: "Chém", icon: "🦴", dt: "p", fx: "dmg t 1" }, st: { hp: 0.55, ad: 0.8 }, look: { body: "skeleton", cloth: "#5a5a50", cloth2: "#3a3a30", weapon: "sword", off: "shield" } }),
  C({ id: "sum_wolf", name: "Wolf Companion", cost: 2, role: "assassin", traits: [], lore: "Sói của Thuần Thú Sư.", creature: true,
    skill: { name: "Vồ", icon: "🐾", dt: "p", fx: "dmg t 1 | cc t stun 0.5" }, st: { hp: 0.45, ad: 0.7 }, look: { body: "wolf", skin: "#a08a6a", cloth: "#7a6a4a", cloth2: "#f0e0c0", weapon: "none" } }),
  C({ id: "sum_robot", name: "Thunderbot", cost: 3, role: "tank", traits: [], lore: "Cỗ máy của Nhà Phát Minh.", creature: true,
    skill: { name: "Phóng Điện", icon: "⚡", dt: "m", fx: "chain t 3 0.5" }, st: { hp: 0.45 }, look: { body: "robot", cloth: "#c87a2a", cloth2: "#4a4a5a", weapon: "fists", glow: "#ffe14a" } }),
];

// thiết kế ngoại hình riêng (bộ đồ, kiểu tóc, mắt...) của từng tướng: xem src/tactics/champLooks.ts
for (const c of CHAMPS) { const r = CHAMP_RIG[c.id]; if (r) c.look = { ...c.look, rig: r }; }
