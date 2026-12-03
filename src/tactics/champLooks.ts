/**
 * Thiết kế ngoại hình riêng của từng tướng cho bộ dựng nhân vật (src/tactics/hd2d/chargen.js):
 * kiểu tóc, mắt, râu, tai, sẹo và bộ đồ dựng từ trang phục tham số (chất liệu, giáp vai, áo choàng vai,
 * cổ lông, vạt áo, đai, hakama, băng quấn...). Mỗi tướng một hình dáng nhận ra được từ xa, không chỉ khác màu.
 *
 * Nhóm màu: cloth1 áo chính, cloth2 quần / màu phụ, cloth3 viền (Look.trim), leather da, metal kim loại
 * (Look.metal), accent vàng kim, white trắng ngà, inner áo lót, gem màu phát sáng, hair màu tóc.
 */
import type { Look } from "./look";

type Rig = NonNullable<Look["rig"]>;
type O = Record<string, unknown>;
const garb = (o: O) => ({ type: "garb", ...o });
const legs = (o: O) => ({ type: "legwear", ...o });
const hands = (o: O) => ({ type: "handwear", ...o });
const feet = (o: O) => ({ type: "footwear", ...o });

// mảnh hay dùng lại
const plateLegs = (o: O = {}) => legs({ mat: "band", g: "metal", knee: { g: "metal", mat: "plate" }, ...o });
const plateHands = (o: O = {}) => hands({ mat: "plate", g: "metal", len: 0.75, cuff: true, ...o });
const plateFeet = (o: O = {}) => feet({ mat: "plate", g: "metal", h: 0.85, knee: true, ...o });
const hakama = (g = "cloth2", o: O = {}) => legs({ mat: "cloth", g, skirt: { len: 0.85, w: 1.55, g, pleat: 1 }, ...o });
const sandals = (o: O = {}) => feet({ sandal: true, g: "leather", h: 0.3, ...o });
const boots = (h = 0.6, o: O = {}) => feet({ mat: "leather", g: "leather", h, ...o });
const wraps = (g = "white", len = 0.6, o: O = {}) => hands({ mat: "wrap", g, len, hand: "fingerless", ...o });

export const CHAMP_RIG: Record<string, Rig> = {
  // =================================================================== 1 vàng
  chien_binh: { hair: "spiky", eyes: "sharp", gear: {
    body: garb({ mat: "leather", g: "cloth1", chest: { mat: "band", g: "metal", from: 0.35 }, pauldron: { size: "small", mat: "plate", g: "metal" }, belt: "leather", trim: "cloth3", sleeve: { len: 1 } }),
    legs: legs({ mat: "leather", g: "cloth2", knee: { g: "metal" } }), hands: hands({ mat: "leather", g: "leather", len: 0.6, straps: "cloth3" }), feet: boots(0.55, { fold: "leather" }) } },
  ve_binh: { hair: "bowl", eyes: "round", gear: {
    body: garb({ mat: "plate", g: "metal", front: "tabard", tabard: "cloth1", trim: "accent", pauldron: { size: "big", mat: "plate", g: "metal", trim: "accent" }, emblem: "cross", emblemG: "accent", sleeve: { len: 3, mat: "chain", g: "metal" } }),
    legs: plateLegs(), hands: plateHands(), feet: plateFeet() } },
  hiep_si: { hair: "sideSweep", eyes: "round", gear: {
    body: garb({ mat: "chain", g: "metal", chest: { mat: "plate", g: "metal", from: 0.3, ridge: true }, mantle: { g: "cloth1", trim: "accent" }, pauldron: { size: "layer", mat: "plate", g: "metal" }, sleeve: { len: 3, mat: "chain", g: "metal" }, emblem: "diamond", emblemG: "cloth3" }),
    legs: plateLegs(), hands: plateHands(), feet: plateFeet() } },
  dao_tac: { hair: "superSpiky", eyes: "sharp", beard: "stubble", scar: true, gear: {
    body: garb({ mat: "leather", g: "leather", front: "open", inner: "cloth1", collar: "v", sleeve: { len: 0 }, sash: "cloth1" }),
    legs: legs({ mat: "cloth", g: "cloth2", wraps: "leather" }), hands: wraps("white", 0.5), feet: boots(0.3) } },
  cung_thu: { hair: "ponyHigh", eyes: "anime", ears: "halfElf", gear: {
    body: garb({ mat: "cloth", g: "cloth1", front: "strap", strapG: "leather", belt: "leather", sleeve: { len: 1 }, trim: "cloth3" }),
    legs: legs({ mat: "cloth", g: "cloth2", skirt: { len: 0.35, w: 1.3, g: "cloth1", slit: true } }), hands: hands({ mat: "leather", g: "leather", len: 0.4, hand: "fingerless" }), feet: boots(0.7, { lace: "cloth3" }) } },
  no_thu: { hair: "buzz", eyes: "sharp", gear: {
    body: garb({ mat: "quilt", g: "cloth1", collar: "high", belt: "leather", pauldron: { size: "small", mat: "plate", g: "metal" }, sleeve: { len: 3, mat: "quilt" } }),
    legs: legs({ mat: "leather", g: "cloth2", knee: { g: "metal" } }), feet: boots(0.6) } },
  hoc_do: { hair: "twinRibbon", eyes: "round", gear: {
    body: garb({ mat: "cloth", g: "cloth1", robe: { len: 0.55, w: 1.35 }, collar: "cross", inner: "white", sash: "cloth3", trim: "cloth3", sleeve: { len: 3, wide: true } }),
    feet: boots(0.35) } },
  tu_si: { hair: "bald", eyes: "sleepy", gear: {
    body: garb({ mat: "cloth", g: "cloth1", robe: { len: 0.9, w: 1.5 }, mantle: { g: "cloth3" }, sash: "cloth2", sleeve: { len: 3, wide: true } }),
    feet: sandals() } },
  thay_mo: { hair: "afroPuff", eyes: "sharp", gear: {
    body: garb({ bare: true, front: "strap", strapG: "leather", fur: "leather" }),
    legs: legs({ mat: "cloth", g: "cloth2", skirt: { len: 0.45, w: 1.4, g: "cloth1", mat: "wrap" } }), hands: wraps("leather", 0.5), feet: sandals() } },
  kiem_khach: { hair: "ronin", eyes: "sharp", gear: {
    body: garb({ mat: "cloth", g: "cloth1", collar: "cross", inner: "white", sash: "cloth3", sleeve: { len: 3, wide: true } }),
    legs: hakama("cloth2"), feet: sandals() } },
  vu_nu: { hair: "longFlower", eyes: "happy", gear: {
    body: garb({ mat: "silk", g: "cloth1", collar: "cross", inner: "inner", sash: "cloth3", sleeve: { len: 3, wide: true, mat: "silk", g: "cloth3" } }),
    legs: legs({ mat: "silk", g: "cloth2", skirt: { len: 0.9, w: 1.6, g: "cloth2", mat: "silk", slit: true } }), feet: sandals() } },
  ky_su: { hair: "bunMessy", eyes: "round", gear: {
    body: garb({ mat: "cloth", g: "cloth1", front: "apron", apron: "leather", belt: "leather", sleeve: { len: 2 } }),
    legs: legs({ mat: "cloth", g: "cloth2", knee: { g: "leather", mat: "leather" } }), hands: hands({ mat: "leather", g: "leather", len: 0.55, cuff: true }), feet: boots(0.5) } },
  thay_thuoc: { hair: "slick", eyes: "droopy", beard: "goatee", gear: {
    body: garb({ mat: "cloth", g: "white", robe: { len: 0.7 }, front: "apron", apron: "cloth1", emblem: "cross", emblemG: "cloth3", sleeve: { len: 2 } }),
    feet: boots(0.35) } },
  // =================================================================== 2 vàng
  giac_dau: { hair: "mohawk", eyes: "sharp", beard: "stubble", scar: true, gear: {
    body: garb({ bare: true, front: "strap", strapG: "leather", pauldron: { size: "big", mat: "band", g: "metal" } }),
    legs: legs({ mat: "cloth", g: "cloth2", len: "knee", skirt: { len: 0.4, w: 1.4, g: "leather", mat: "studs" } }), hands: hands({ mat: "band", g: "metal", len: 0.8, cuff: true }), feet: sandals({ h: 0.8 }) } },
  vo_tang: { hair: "bald", eyes: "closed", gear: {
    body: garb({ mat: "cloth", g: "cloth1", collar: "cross", inner: "skin", sleeve: { len: 0 }, sash: "cloth3" }),
    legs: legs({ mat: "cloth", g: "cloth2", wraps: "white" }), hands: wraps("white", 0.65), feet: sandals() } },
  tho_ren: { hair: "buzz", eyes: "round", beard: "braided", gear: {
    body: garb({ mat: "cloth", g: "cloth1", front: "apron", apron: "leather", belt: "leather", sleeve: { len: 0 } }),
    legs: legs({ mat: "leather", g: "cloth2", knee: { g: "leather", mat: "leather" } }), hands: hands({ mat: "leather", g: "leather", len: 0.7, cuff: true }), feet: boots(0.55) } },
  sat_thu: { hair: "longSide", eyes: "sharp", gear: {
    body: garb({ mat: "leather", g: "cloth1", collar: "high", mantle: { g: "cloth2" }, front: "strap", strapG: "leather", belt: "leather", sleeve: { len: 3 } }),
    legs: legs({ mat: "leather", g: "cloth2", wraps: "cloth1" }), hands: hands({ mat: "leather", g: "leather", len: 0.8, straps: "cloth3" }), feet: boots(0.75) } },
  ke_gat_hon: { gear: {
    body: garb({ mat: "cloth", g: "cloth1", robe: { len: 1, w: 1.6 }, mantle: { g: "cloth2" }, trim: "cloth3", sleeve: { len: 3, wide: true } }) } },
  tho_san: { hair: "messy", eyes: "sharp", beard: "full", gear: {
    body: garb({ mat: "leather", g: "cloth1", fur: "leather", front: "lace", belt: "leather", sleeve: { len: 2 } }),
    legs: legs({ mat: "leather", g: "cloth2", wraps: "leather" }), hands: hands({ mat: "leather", g: "leather", len: 0.5 }), feet: boots(0.8, { fur: "leather" }) } },
  phao_thu: { hair: "afro", eyes: "round", beard: "mustache", gear: {
    body: garb({ mat: "cloth", g: "cloth1", front: "buttons", tails: { len: 0.6 }, belt: "leather", collar: "high", trim: "accent" }),
    legs: legs({ mat: "cloth", g: "cloth2", stripe: "cloth3" }), hands: hands({ mat: "leather", g: "leather", len: 0.5, cuff: true }), feet: boots(0.85, { fold: "leather" }) } },
  phap_su_lua: { hair: "spikyBack", eyes: "sharp", gear: {
    body: garb({ mat: "silk", g: "cloth1", robe: { len: 0.85 }, mantle: { g: "cloth3" }, collar: "high", emblem: "circle", emblemG: "gem", sleeve: { len: 3 } }),
    feet: boots(0.45) } },
  vu_su: { hair: "longLocks", eyes: "cat", gear: {
    body: garb({ bare: true, front: "strap", strapG: "white", chest: { mat: "wrap", g: "cloth1", from: 0.15, to: 0.3 } }),
    legs: legs({ mat: "cloth", g: "cloth2", skirt: { len: 0.6, w: 1.45, g: "cloth1", mat: "wrap" } }), hands: wraps("cloth3", 0.45), feet: sandals() } },
  muc_su: { hair: "hime", eyes: "droopy", gear: {
    body: garb({ mat: "cloth", g: "white", robe: { len: 1, w: 1.5 }, mantle: { g: "cloth1", trim: "accent" }, emblem: "cross", emblemG: "accent", sleeve: { len: 3, wide: true } }),
    feet: boots(0.3) } },
  druid: { hair: "shag", eyes: "droopy", beard: "long", gear: {
    head: "antlers",
    body: garb({ mat: "cloth", g: "cloth1", robe: { len: 0.9 }, fur: "leather", sash: "cloth3", sleeve: { len: 3 } }),
    feet: sandals() } },
  thuong_thu: { hair: "short", eyes: "sharp", gear: {
    body: garb({ mat: "scale", g: "metal", front: "tabard", tabard: "cloth1", pauldron: { size: "small", mat: "scale", g: "metal" }, sleeve: { len: 2, mat: "chain", g: "metal" } }),
    legs: legs({ mat: "leather", g: "cloth2", knee: { g: "metal" } }), hands: hands({ mat: "leather", g: "leather", len: 0.6 }), feet: boots(0.8) } },
  du_ca: { hair: "mullet", eyes: "happy", beard: "mustache", gear: {
    body: garb({ mat: "cloth", g: "cloth1", front: "lace", collar: "v", inner: "white", tails: { len: 0.5 }, sash: "cloth3", sleeve: { len: 3, wide: true, g: "cloth3" } }),
    legs: legs({ mat: "cloth", g: "cloth2", stripe: "cloth3" }), feet: boots(0.75, { fold: "cloth3" }) } },
  // =================================================================== 3 vàng
  cuong_chien: { hair: "dreads", eyes: "sharp", beard: "braided", mouth: "snarl", scar: true, gear: {
    body: garb({ bare: true, fur: "leather", front: "strap", strapG: "leather", pauldron: { size: "spike", mat: "plate", g: "metal" } }),
    legs: legs({ mat: "fur", g: "leather", wraps: "cloth1" }), hands: hands({ mat: "band", g: "metal", len: 0.6 }), feet: boots(0.6, { fur: "leather" }) } },
  thanh_ky_si: { hair: "pompadour", eyes: "round", gear: {
    body: garb({ mat: "plate", g: "metal", chest: { mat: "plate", g: "metal", ridge: true }, mantle: { g: "cloth1", trim: "accent" }, pauldron: { size: "big", mat: "plate", g: "metal", trim: "accent" }, front: "tabard", tabard: "white", emblem: "circle", emblemG: "accent", sleeve: { len: 3, mat: "plate", g: "metal" } }),
    legs: plateLegs({ skirt: { len: 0.6, w: 1.4, g: "white", trim: "accent" } }), hands: plateHands(), feet: plateFeet() } },
  ninja: { hair: "ahogeShort", eyes: "sharp", gear: {
    body: garb({ mat: "cloth", g: "cloth1", collar: "cross", inner: "cloth2", sash: "cloth3", sleeve: { len: 3 } }),
    legs: legs({ mat: "cloth", g: "cloth1", wraps: "cloth3" }), hands: wraps("cloth2", 0.7), feet: feet({ mat: "wrap", g: "cloth2", h: 0.5 }) } },
  xa_thu_sung: { hair: "ponyLow", eyes: "sharp", gear: {
    body: garb({ mat: "leather", g: "cloth1", front: "open", inner: "white", collar: "v", tails: { len: 0.85, w: 1.4 }, belt: "leather" }),
    legs: legs({ mat: "leather", g: "cloth2" }), hands: hands({ mat: "leather", g: "leather", len: 0.4, hand: "fingerless" }), feet: boots(0.8, { fold: "leather" }) } },
  du_hiep: { hair: "sideBraid", eyes: "anime", ears: "elf", gear: {
    body: garb({ mat: "leather", g: "cloth1", mantle: { g: "cloth2" }, front: "lace", belt: "leather", sleeve: { len: 3 } }),
    legs: legs({ mat: "cloth", g: "cloth2", wraps: "leather" }), hands: hands({ mat: "leather", g: "leather", len: 0.5 }), feet: boots(0.85) } },
  phap_su_bang: { hair: "veryLong", eyes: "sleepy", gear: {
    body: garb({ mat: "silk", g: "cloth1", robe: { len: 1 }, fur: "white", trim: "white", sleeve: { len: 3, wide: true } }),
    feet: boots(0.4, { fur: "white" }) } },
  phap_su_sam: { hair: "wildSpike", eyes: "sharp", beard: "vandyke", gear: {
    body: garb({ mat: "cloth", g: "cloth1", robe: { len: 0.75 }, collar: "high", sash: "cloth3", pauldron: { size: "small", mat: "band", g: "cloth3" }, sleeve: { len: 3 } }),
    feet: boots(0.5) } },
  phu_thuy: { hair: "longCurly", eyes: "cat", gear: {
    body: garb({ mat: "silk", g: "cloth1", robe: { len: 1, w: 1.7 }, collar: "v", inner: "inner", mantle: { g: "cloth2" }, sleeve: { len: 3, wide: true } }),
    feet: boots(0.3) } },
  tu_linh_su: { hair: "shoulder", eyes: "sleepy", gear: {
    body: garb({ mat: "cloth", g: "cloth1", robe: { len: 1 }, collar: "high", mantle: { g: "cloth2", mat: "fur" }, emblem: "diamond", emblemG: "gem" }),
    feet: boots(0.4) } },
  thuan_thu: { hair: "wolf", eyes: "sharp", beard: "full", ears: "bear", gear: {
    body: garb({ mat: "leather", g: "cloth1", fur: "leather", front: "strap", strapG: "leather", pauldron: { size: "small", mat: "fur", g: "leather" }, sleeve: { len: 0 } }),
    legs: legs({ mat: "fur", g: "leather", skirt: { len: 0.45, w: 1.4, g: "leather", mat: "fur" } }), hands: wraps("leather", 0.6), feet: boots(0.6, { fur: "leather" }) } },
  hoa_thu: { hair: "bobCurl", eyes: "cat", mouth: "snarl", gear: {
    body: garb({ bare: true, fur: "hair", front: "strap", strapG: "leather" }),
    legs: legs({ mat: "cloth", g: "cloth2", cut: 0.6 }), hands: null, feet: null } },
  vu_cong_kiem: { hair: "ponyLong", eyes: "sharp", gear: {
    body: garb({ mat: "silk", g: "cloth1", collar: "high", sash: "cloth3", sleeve: { len: 0 } }),
    legs: legs({ mat: "cloth", g: "cloth2", skirt: { len: 0.7, w: 1.6, g: "cloth1", mat: "silk", slit: true } }), hands: hands({ mat: "cloth", g: "cloth3", len: 0.9, hand: "fingerless" }), feet: sandals() } },
  gia_kim: { hair: "curlyShort", eyes: "round", gear: {
    body: garb({ mat: "cloth", g: "cloth1", front: "apron", apron: "leather", tails: { len: 0.7 }, belt: "leather", collar: "high", sleeve: { len: 3 } }),
    legs: legs({ mat: "cloth", g: "cloth2", stripe: "cloth3" }), hands: hands({ mat: "leather", g: "leather", len: 0.6, cuff: true }), feet: boots(0.5) } },
  // =================================================================== 4 vàng
  lanh_chua: { hair: "longWavy", eyes: "sharp", beard: "full", scar: true, gear: {
    body: garb({ mat: "lamellar", g: "metal", fur: "leather", front: "tabard", tabard: "cloth1", pauldron: { size: "spike", mat: "plate", g: "metal", trim: "accent" }, chest: { mat: "plate", g: "metal", from: 0.45, ridge: true } }),
    legs: plateLegs(), hands: plateHands(), feet: plateFeet() } },
  ky_si_rong: { eyes: "sharp", gear: {
    body: garb({ mat: "scale", g: "metal", chest: { mat: "plate", g: "metal", from: 0.45, ridge: true }, pauldron: { size: "spike", mat: "scale", g: "metal" }, trim: "cloth3", sleeve: { len: 3, mat: "scale", g: "metal" } }),
    legs: plateLegs({ mat: "scale" }), hands: plateHands({ mat: "scale" }), feet: plateFeet() } },
  thich_khach: { hair: "longHalfUp", eyes: "sharp", gear: {
    body: garb({ mat: "leather", g: "cloth1", collar: "high", mantle: { g: "cloth2" }, belt: "cloth3", tails: { len: 0.8 }, sleeve: { len: 3 } }),
    legs: legs({ mat: "cloth", g: "cloth2", wraps: "cloth1" }), hands: hands({ mat: "leather", g: "cloth2", len: 0.85 }), feet: boots(0.8) } },
  than_xa: { hair: "undercut", eyes: "sharp", scar: true, gear: {
    body: garb({ mat: "leather", g: "cloth1", front: "strap", strapG: "cloth3", mantle: { g: "cloth2" }, pauldron: { size: "small", mat: "leather", g: "leather" }, sleeve: { len: 2 } }),
    legs: legs({ mat: "leather", g: "cloth2", knee: { g: "leather", mat: "leather" } }), hands: hands({ mat: "leather", g: "leather", len: 0.45, hand: "fingerless" }), feet: boots(0.85) } },
  tinh_tuong: { hair: "odango", eyes: "round", gear: {
    body: garb({ mat: "silk", g: "cloth1", robe: { len: 1, w: 1.6 }, mantle: { g: "cloth2", trim: "accent" }, emblem: "diamond", emblemG: "gem", sleeve: { len: 3, wide: true } }),
    feet: boots(0.3) } },
  thoi_gian: { hair: "bunLow", eyes: "droopy", beard: "long", gear: {
    body: garb({ mat: "cloth", g: "cloth1", robe: { len: 0.95 }, collar: "high", emblem: "circle", emblemG: "accent", sash: "cloth3", trim: "accent" }),
    feet: boots(0.4) } },
  thanh_nu: { hair: "crownBraid", eyes: "closed", gear: {
    body: garb({ mat: "silk", g: "white", robe: { len: 1, w: 1.5 }, mantle: { g: "cloth1", trim: "accent" }, collar: "high", emblem: "cross", emblemG: "accent" }),
    feet: sandals() } },
  hiep_si_tu_than: { hair: "long", eyes: "sharp", gear: {
    body: garb({ mat: "plate", g: "metal", chest: { mat: "plate", g: "metal", ridge: true }, pauldron: { size: "spike", mat: "plate", g: "metal", trim: "cloth3" }, mantle: { g: "cloth1" }, front: "tabard", tabard: "cloth2", sleeve: { len: 3, mat: "chain", g: "metal" } }),
    legs: plateLegs({ skirt: { len: 0.7, w: 1.45, g: "cloth1" } }), hands: plateHands(), feet: plateFeet() } },
  nha_phat_minh: { hair: "twinBraids", eyes: "round", gear: {
    body: garb({ mat: "cloth", g: "cloth1", front: "buttons", tails: { len: 0.5 }, belt: "leather", collar: "high", sleeve: { len: 2 } }),
    legs: legs({ mat: "cloth", g: "cloth2", skirt: { len: 0.4, w: 1.4, g: "cloth2" } }), hands: hands({ mat: "leather", g: "leather", len: 0.55, cuff: true }), feet: boots(0.7, { lace: "cloth3" }) } },
  samurai: { hair: "topknot", eyes: "sharp", gear: {
    body: garb({ mat: "lamellar", g: "metal", collar: "cross", inner: "cloth1", pauldron: { size: "layer", mat: "lamellar", g: "metal" }, sleeve: { len: 3, g: "cloth1" } }),
    legs: hakama("cloth2"), hands: hands({ mat: "lamellar", g: "metal", len: 0.7 }), feet: sandals() } },
  chi_huy: { hair: "curtainShort", eyes: "round", beard: "vandyke", gear: {
    body: garb({ mat: "cloth", g: "cloth1", front: "buttons", mantle: { g: "cloth3", trim: "accent" }, chest: { mat: "plate", g: "metal", from: 0.4 }, belt: "leather" }),
    legs: legs({ mat: "cloth", g: "cloth2", stripe: "accent" }), hands: hands({ mat: "leather", g: "white", len: 0.4, cuff: true }), feet: boots(0.85, { fold: "leather" }) } },
  huyet_phap: { hair: "slick", eyes: "cat", gear: {
    body: garb({ mat: "silk", g: "cloth1", front: "open", inner: "cloth2", tails: { len: 0.95, w: 1.5 }, collar: "high", trim: "cloth3", sleeve: { len: 3 } }),
    legs: legs({ mat: "cloth", g: "cloth2" }), feet: boots(0.75) } },
  // =================================================================== 5 vàng
  than_ho_menh: { hair: "halfUpMed", eyes: "closed", gear: {
    body: garb({ mat: "plate", g: "metal", pauldron: { size: "big", mat: "plate", g: "metal", trim: "accent" }, emblem: "circle", emblemG: "accent", sleeve: { len: 1 } }),
    legs: legs({ mat: "cloth", g: "white", skirt: { len: 0.9, w: 1.5, g: "white", trim: "accent" } }), hands: plateHands(), feet: plateFeet({ h: 0.7 }) } },
  anh_vu: { hair: "animeMessy", eyes: "sharp", gear: {
    body: garb({ mat: "cloth", g: "cloth1", collar: "high", mantle: { g: "cloth2" }, sash: "cloth3", sleeve: { len: 0 } }),
    legs: legs({ mat: "cloth", g: "cloth2", wraps: "cloth3" }), hands: wraps("cloth2", 0.9), feet: feet({ mat: "wrap", g: "cloth2", h: 0.55 }) } },
  dai_phap_su: { hair: "long", eyes: "droopy", beard: "long", gear: {
    body: garb({ mat: "silk", g: "cloth1", robe: { len: 1, w: 1.6 }, mantle: { g: "cloth3", trim: "accent" }, emblem: "diamond", emblemG: "accent", trim: "accent", sleeve: { len: 3, wide: true } }),
    feet: boots(0.35) } },
  giao_hoang: { hair: "buzz", eyes: "closed", beard: "full", gear: {
    body: garb({ mat: "silk", g: "white", robe: { len: 1, w: 1.7 }, mantle: { g: "cloth1", trim: "accent" }, front: "tabard", tabard: "cloth3", emblem: "cross", emblemG: "accent", sleeve: { len: 3, wide: true } }),
    feet: sandals() } },
  kiem_thanh: { hair: "ponyBraid", eyes: "sleepy", gear: {
    body: garb({ mat: "silk", g: "cloth1", collar: "cross", inner: "white", mantle: { g: "cloth3" }, pauldron: { size: "small", mat: "lamellar", g: "metal" }, sash: "cloth3" }),
    legs: hakama("cloth2"), feet: sandals() } },
  vua_tu_linh: { gear: {
    body: garb({ mat: "silk", g: "cloth1", robe: { len: 1, w: 1.7 }, fur: "cloth3", pauldron: { size: "spike", mat: "plate", g: "metal" }, emblem: "diamond", emblemG: "gem" }) } },
  thien_xa: { hair: "longRibbon", eyes: "anime", ears: "elf", gear: {
    body: garb({ mat: "silk", g: "cloth1", chest: { mat: "plate", g: "metal", from: 0.45 }, front: "strap", strapG: "accent", sleeve: { len: 0 } }),
    legs: legs({ mat: "cloth", g: "cloth2", skirt: { len: 0.6, w: 1.5, g: "cloth1", slit: true, trim: "accent" } }), hands: hands({ mat: "cloth", g: "white", len: 0.7 }), feet: sandals({ h: 0.75 }) } },
  chien_than: { hair: "mane", eyes: "sharp", beard: "braided", gear: {
    body: garb({ bare: true, front: "strap", strapG: "accent", chest: { mat: "plate", g: "metal", from: 0.5 }, pauldron: { size: "spike", mat: "plate", g: "metal", trim: "accent" } }),
    legs: legs({ mat: "cloth", g: "cloth2", skirt: { len: 0.5, w: 1.5, g: "metal", mat: "band" } }), hands: hands({ mat: "band", g: "metal", len: 0.7, cuff: true }), feet: plateFeet() } },
};
