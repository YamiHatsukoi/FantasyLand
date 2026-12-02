/**
 * Tactics Fantasy: Lõi (augment). Chọn 3 lần mỗi trận (vòng 2-1, 3-2, 4-2), một trong ba, mỗi
 * lựa chọn được đổi một lần. Ba bậc: Bạc, Vàng, Lăng Kính; ba lựa chọn trong một lần luôn cùng bậc.
 *
 * Bộ Lõi tham khảo các Lõi "thường trực" của TFT từ Mùa 10 tới Mùa 19 (Giàu Càng Giàu, Học Kiên
 * Nhẫn, Thua Có Tính Toán, Phước Lành Thiên Giới, Liên Hoa Ngọc, Khác Biệt, Đồng Lòng, Ghế Pandora,
 * Máy Tái Tổ Hợp, Thăng Thiên…), Việt hoá và chỉnh số cho hợp game. `fx` do trận (match.ts) áp
 * khi chọn, mỗi vòng, sau trận, hoặc do engine chiến đấu (combat.ts) áp trong trận.
 */
export type AugTier = 1 | 2 | 3;

export type AugFx =
  // ---- áp ngay khi chọn
  | { k: "gold"; n: number }
  | { k: "items"; n: number; finished?: boolean }
  | { k: "artifact"; n: number }
  | { k: "tools"; id: string; n: number }
  | { k: "emblem"; group?: "origin" | "class" }
  | { k: "xp"; n: number }
  | { k: "units"; cost: number; n: number }
  | { k: "boardSize"; n: number }
  | { k: "hp"; n: number }
  | { k: "maxHp"; n: number }
  | { k: "setStreak"; n: number }
  | { k: "recombobulate" }
  | { k: "randomAug"; tier: AugTier }
  | { k: "goldLoss"; byStage: number[] }
  | { k: "noStar3" }
  | { k: "stageTool"; id: string; n: number }
  // ---- mỗi vòng / mỗi hành động
  | { k: "income"; n: number }
  | { k: "incomeLow"; low: number; high: number; under: number }
  | { k: "freeRolls"; n: number }
  | { k: "rollChance"; p: number }
  | { k: "interestCap"; n: number }
  | { k: "xpRound"; n: number }
  | { k: "xpDiscount"; n: number }
  | { k: "onLevel"; hp: number; rolls: number }
  | { k: "pandoraBench" }
  | { k: "pandoraItems" }
  // ---- sau trận
  | { k: "afterPvp"; hp: number; gold: number }
  | { k: "pvpXp"; win: number; lose: number }
  | { k: "lossBonus"; gold: number; rolls: number }
  | { k: "benchXp"; when: "full" | "empty"; n: number }
  // ---- trong trận, cho cả đội
  | { k: "team"; stat: "hp" | "ad" | "ap" | "as" | "armor" | "mr" | "crit" | "omnivamp" | "mana"; v: number }
  | { k: "frontline"; hp: number; armor: number }
  | { k: "backline"; dmg: number }
  | { k: "starPower"; v: number }
  | { k: "traitBonus"; n: number }
  | { k: "celestial"; vamp: number; cap: number }
  | { k: "lotus"; crit: number; critDmg: number }
  | { k: "secondWind"; v: number; at: number }
  | { k: "exiles"; shield: number }
  | { k: "pairs"; as: number; armor: number }
  | { k: "accel"; v: number }
  | { k: "ascend"; v: number; at: number }
  | { k: "builtDiff"; hp: number; as: number }
  | { k: "united"; ad: number; ap: number };

export interface Augment { id: string; name: string; icon: string; tier: AugTier; fx: AugFx[]; desc: string }

const A = (id: string, name: string, icon: string, tier: AugTier, fx: AugFx[], desc: string): Augment => ({ id, name, icon, tier, fx, desc });

export const AUGMENTS: Augment[] = [
  // ================================================================ BẠC
  A("silver_spoon", "Muỗng Bạc", "🥄", 1, [{ k: "xp", n: 10 }], "Nhận ngay 10 kinh nghiệm."),
  A("component_bag", "Túi Phụ Tùng", "🎒", 1, [{ k: "items", n: 1 }, { k: "gold", n: 3 }], "Nhận 1 mảnh trang bị và 3 vàng."),
  A("hustler", "Tay Buôn Chợ Đen", "🪙", 1, [{ k: "incomeLow", low: 3, high: 1, under: 20 }], "Đầu mỗi vòng nhận 3 vàng nếu đang có dưới 20 vàng, nếu không nhận 1 vàng."),
  A("calc_loss", "Thua Có Tính Toán", "🧮", 1, [{ k: "lossBonus", gold: 2, rolls: 1 }], "Sau mỗi trận giao đấu thua: +2 vàng và 1 lượt làm mới miễn phí."),
  A("tiny_titans", "Người Khổng Lồ Tí Hon", "🧸", 1, [{ k: "maxHp", n: 20 }], "+20 máu người chơi tối đa và hiện tại."),
  A("tiniest", "Titan Nhỏ Nhất", "🐁", 1, [{ k: "afterPvp", hp: 2, gold: 2 }], "Sau mỗi trận giao đấu: hồi 2 máu người chơi và nhận 2 vàng."),
  A("trade_sector", "Khu Giao Thương", "🏪", 1, [{ k: "freeRolls", n: 1 }, { k: "gold", n: 1 }], "Mỗi vòng được 1 lượt làm mới miễn phí. Nhận 1 vàng."),
  A("pandora_bench", "Ghế Của Pandora", "🎁", 1, [{ k: "pandoraBench" }, { k: "gold", n: 1 }], "Đầu mỗi vòng, tướng ở 3 ô bên phải hàng chờ biến thành tướng ngẫu nhiên cùng giá. Nhận 1 vàng."),
  A("pandora_items", "Đồ Của Pandora", "🎲", 1, [{ k: "pandoraItems" }, { k: "items", n: 1 }], "Đầu mỗi vòng, trang bị trên hàng đồ đổi thành món ngẫu nhiên cùng loại. Nhận 1 mảnh."),
  A("celestial1", "Phước Lành Thiên Giới I", "😇", 1, [{ k: "celestial", vamp: 0.12, cap: 200 }], "Cả đội hút máu 12%. Phần hồi máu thừa thành khiên (tối đa 200)."),
  A("lotus1", "Liên Hoa Ngọc I", "🪷", 1, [{ k: "lotus", crit: 0.15, critDmg: 0 }], "Cả đội +15% chí mạng; chiêu có thể chí mạng."),
  A("second_wind", "Hơi Thở Thứ Hai", "🌬️", 1, [{ k: "secondWind", v: 0.4, at: 10 }], "Sau 10 giây giao tranh, cả đội hồi 40% máu đã mất."),
  A("exiles", "Kẻ Lưu Đày", "🏝️", 1, [{ k: "exiles", shield: 0.25 }], "Đầu trận, tướng không đứng cạnh đồng minh nào nhận khiên bằng 25% máu tối đa trong 8 giây."),
  A("best_friends", "Bạn Thân", "🤝", 1, [{ k: "pairs", as: 0.12, armor: 15 }], "Tướng đứng cạnh đúng 1 đồng minh được +12% tốc đánh và +15 giáp."),
  A("frontline_1", "Tường Khiên", "🧱", 1, [{ k: "frontline", hp: 180, armor: 12 }], "Tướng ở 2 hàng đầu +180 máu, +12 giáp."),
  A("backline_1", "Ẩn Sau Lưng", "🏹", 1, [{ k: "backline", dmg: 0.1 }], "Tướng ở 2 hàng sau gây thêm 10% sát thương."),
  A("sharp_claws", "Vuốt Sắc", "🐾", 1, [{ k: "team", stat: "ad", v: 0.1 }, { k: "team", stat: "ap", v: 10 }], "Cả đội +10% sát thương và +10 sức mạnh phép."),
  A("rookies", "Tân Binh", "🐣", 1, [{ k: "units", cost: 1, n: 3 }, { k: "gold", n: 1 }], "Nhận 3 tướng 1 vàng ngẫu nhiên và 1 vàng."),
  A("blind_box", "Hộp Mù", "📦", 1, [{ k: "randomAug", tier: 2 }, { k: "goldLoss", byStage: [0, 0, 5, 8, 11] }], "Nhận 1 Lõi Vàng ngẫu nhiên nhưng mất 5 / 8 / 11 vàng (giai đoạn 2 / 3 / 4)."),
  // ================================================================ VÀNG
  A("rich", "Giàu Càng Giàu", "💰", 2, [{ k: "gold", n: 12 }, { k: "interestCap", n: 1 }], "Nhận 12 vàng. Tiền lãi tối đa +1 (5 → 6)."),
  A("patient", "Học Kiên Nhẫn", "📗", 2, [{ k: "pvpXp", win: 2, lose: 3 }], "Sau mỗi trận giao đấu: thắng +2 kinh nghiệm, thua +3 kinh nghiệm."),
  A("cluttered", "Đầu Óc Bừa Bộn", "🗃️", 2, [{ k: "units", cost: 1, n: 4 }, { k: "benchXp", when: "full", n: 3 }], "Nhận 4 tướng 1 vàng. Sau mỗi trận, nếu hàng chờ đầy: +3 kinh nghiệm."),
  A("clear_mind", "Đầu Óc Thông Thoáng", "🧘", 2, [{ k: "benchXp", when: "empty", n: 3 }], "Sau mỗi trận, nếu hàng chờ trống: +3 kinh nghiệm."),
  A("called_shot", "Đặt Cược", "🎯", 2, [{ k: "setStreak", n: 4 }, { k: "gold", n: 4 }], "Chuỗi thắng thành 4. Nhận 4 vàng."),
  A("golden_ticket", "Vé Vàng", "🎟️", 2, [{ k: "rollChance", p: 0.45 }], "Mỗi lần làm mới cửa hàng có 45% được miễn phí."),
  A("item_bag", "Túi Trang Bị", "🧳", 2, [{ k: "items", n: 1, finished: true }, { k: "tools", id: "reforge", n: 1 }], "Nhận 1 trang bị hoàn chỉnh ngẫu nhiên và 1 Lò Đúc Lại."),
  A("double_bag", "Hai Túi Phụ Tùng", "🧰", 2, [{ k: "items", n: 2 }, { k: "gold", n: 2 }], "Nhận 2 mảnh trang bị và 2 vàng."),
  A("portable_forge", "Lò Rèn Di Động", "⚒️", 2, [{ k: "artifact", n: 1 }], "Nhận 1 Tạo Tác ngẫu nhiên."),
  A("origin_emblem", "Ấn Huyết Thống", "🩸", 2, [{ k: "emblem", group: "origin" }, { k: "gold", n: 2 }], "Nhận 1 Ấn Tộc ngẫu nhiên và 2 vàng."),
  A("class_emblem", "Ấn Đồng Môn", "🎓", 2, [{ k: "emblem", group: "class" }, { k: "gold", n: 2 }], "Nhận 1 Ấn Hệ ngẫu nhiên và 2 vàng."),
  A("accel", "Máy Tăng Tốc Đồng Hồ", "⏱️", 2, [{ k: "accel", v: 0.12 }], "Trong trận, cứ mỗi 3 giây cả đội +12% tốc đánh (cộng dồn)."),
  A("ascension", "Thăng Thiên", "🌄", 2, [{ k: "ascend", v: 0.5, at: 15 }], "Sau 15 giây giao tranh, cả đội gây thêm 50% sát thương."),
  A("celestial2", "Phước Lành Thiên Giới II", "👼", 2, [{ k: "celestial", vamp: 0.18, cap: 400 }], "Cả đội hút máu 18%. Phần hồi máu thừa thành khiên (tối đa 400)."),
  A("lotus2", "Liên Hoa Ngọc II", "🌸", 2, [{ k: "lotus", crit: 0.25, critDmg: 0.1 }], "Cả đội +25% chí mạng và +10% sát thương chí mạng; chiêu có thể chí mạng."),
  A("built_diff", "Khác Biệt", "🦄", 2, [{ k: "builtDiff", hp: 300, as: 0.45 }], "Tướng không có tộc hệ nào đang kích hoạt được +300 máu và +45% tốc đánh."),
  A("stand_united", "Đồng Lòng", "🫱", 2, [{ k: "united", ad: 0.02, ap: 2 }], "Mỗi tộc hệ đang kích hoạt cho cả đội +2% sát thương và +2 sức mạnh phép."),
  A("veterans", "Lão Binh", "🎖️", 2, [{ k: "units", cost: 3, n: 2 }], "Nhận 2 tướng 3 vàng ngẫu nhiên."),
  A("bulwark", "Tường Thành Sống", "🏰", 2, [{ k: "frontline", hp: 320, armor: 25 }], "Tướng ở 2 hàng đầu +320 máu, +25 giáp."),
  A("snipers", "Ổ Bắn Tỉa", "🔭", 2, [{ k: "backline", dmg: 0.2 }], "Tướng ở 2 hàng sau gây thêm 20% sát thương."),
  A("star_power", "Ngôi Sao Sáng", "⭐", 2, [{ k: "starPower", v: 0.15 }], "Tướng từ 2 sao trở lên +15% máu và sát thương."),
  A("recombobulator", "Máy Tái Tổ Hợp", "🌀", 2, [{ k: "recombobulate" }, { k: "tools", id: "magnet", n: 2 }], "Tướng trên sân biến thành tướng ngẫu nhiên đắt hơn 1 vàng (giữ sao và trang bị). Nhận 2 Nam Châm."),
  // ================================================================ LĂNG KÍNH
  A("money_monsoon", "Mưa Tiền", "🌧️", 3, [{ k: "gold", n: 5 }, { k: "income", n: 4 }], "Nhận 5 vàng ngay và 4 vàng mỗi vòng."),
  A("upward", "Thăng Tiến", "📈", 3, [{ k: "xpDiscount", n: 1 }, { k: "onLevel", hp: 2, rolls: 2 }, { k: "xp", n: 6 }], "Mua kinh nghiệm rẻ hơn 1 vàng. Mỗi lần lên cấp: hồi 2 máu và nhận 2 lượt làm mới. Nhận 6 kinh nghiệm."),
  A("legend_forge", "Lò Rèn Huyền Thoại", "🔥", 3, [{ k: "artifact", n: 2 }], "Nhận 2 Tạo Tác ngẫu nhiên."),
  A("armory", "Kho Vũ Khí Hoàng Gia", "🗡️", 3, [{ k: "items", n: 2, finished: true }, { k: "tools", id: "reforge", n: 1 }], "Nhận 2 trang bị hoàn chỉnh và 1 Lò Đúc Lại."),
  A("celestial3", "Phước Lành Thiên Giới III", "🌟", 3, [{ k: "celestial", vamp: 0.25, cap: 1000 }], "Cả đội hút máu 25%. Phần hồi máu thừa thành khiên (tối đa 1.000)."),
  A("crowned", "Vương Miện", "👑", 3, [{ k: "boardSize", n: 1 }, { k: "items", n: 1 }], "+1 tướng ra sân và 1 mảnh trang bị."),
  A("trait_surge", "Cộng Hưởng", "🌈", 3, [{ k: "traitBonus", n: 1 }], "Mọi tộc hệ đang kích hoạt được tính thêm 1 tướng."),
  A("lords", "Triệu Hồi Huyền Thoại", "💎", 3, [{ k: "units", cost: 5, n: 1 }, { k: "gold", n: 5 }], "Nhận 1 tướng 5 vàng ngẫu nhiên và 5 vàng."),
  A("prism_destiny", "Định Mệnh Lăng Kính", "🔮", 3, [{ k: "randomAug", tier: 3 }, { k: "gold", n: 4 }], "Nhận 1 Lõi Lăng Kính ngẫu nhiên khác và 4 vàng."),
  A("dup_forge", "Xưởng Sao Chép", "🖨️", 3, [{ k: "tools", id: "dup5", n: 2 }, { k: "stageTool", id: "dup5", n: 1 }], "Nhận ngay 2 Máy Sao Chép; đầu mỗi giai đoạn mới nhận thêm 1 Máy Sao Chép."),
  A("titan_army", "Đạo Quân Khổng Lồ", "🗻", 3, [{ k: "team", stat: "hp", v: 0.2 }, { k: "team", stat: "armor", v: 20 }, { k: "team", stat: "mr", v: 20 }], "Cả đội +20% máu, +20 giáp và kháng phép."),
  A("warlords", "Đội Quân Bất Bại", "⚔️", 3, [{ k: "team", stat: "ad", v: 0.2 }, { k: "team", stat: "ap", v: 30 }, { k: "team", stat: "as", v: 0.15 }], "Cả đội +20% sát thương, +30 sức mạnh phép, +15% tốc đánh."),
  A("hedge_fund", "Quỹ Đầu Tư", "🏛️", 3, [{ k: "gold", n: 15 }, { k: "interestCap", n: 5 }], "Nhận 15 vàng. Tiền lãi tối đa tăng từ 5 lên 10 (giữ 100 vàng thì mỗi vòng lãi 10)."),
];

export const AUGMENT_BY_ID = Object.fromEntries(AUGMENTS.map((a) => [a.id, a]));
