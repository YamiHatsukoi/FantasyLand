/**
 * Hình trang bị vẽ bằng SVG (thay icon pixel 16×16 khó nhìn): khung 64×64, mỗi món một hình đồ vật
 * rõ ràng (kiếm, cung, gậy, giọt lệ, giáp, áo choàng, đai, găng…), tô chuyển sắc + viền đậm + đổ bóng.
 * Món ghép dùng hình riêng và thêm một biểu tượng nhỏ (lửa, sét, sọ…) ở góc để dễ phân biệt.
 */
import { shade } from "../render/icons";
import { GLYPHS } from "./glyphs";

export type Pal = [string, string, string]; // chính, phụ, điểm nhấn
const ol = (w = 2.2) => `stroke="#140b05" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
const OL = ol();

/** Ngữ cảnh vẽ: id các dải màu (A = chính, B = phụ, C = điểm nhấn phát sáng). */
interface Ctx { a: string; b: string; c: string; A: string; B: string; C: string; Ah: string; hl: string }

type Draw = (k: Ctx) => string;

const SH: Record<string, Draw> = {
  // ---------------------------------------------------------------- vũ khí
  sword: (k) => `<g transform="rotate(45 32 32)">
    <path d="M32 1 L37.5 8 V40 H26.5 V8 Z" fill="url(#${k.Ah})" ${OL}/>
    <path d="M32 5 V38" stroke="${k.hl}" stroke-width="1.6" opacity=".8"/>
    <path d="M16 40 H48 L45 46 H19 Z" fill="url(#${k.B})" ${OL}/>
    <rect x="28.5" y="46" width="7" height="10" fill="${shade(k.b, -0.35)}" ${OL}/>
    <circle cx="32" cy="59" r="4" fill="url(#${k.C})" ${OL}/>
    <circle cx="32" cy="43" r="2.4" fill="${k.c}"/></g>`,
  greatsword: (k) => `<g transform="rotate(45 32 32)">
    <path d="M32 0 L39 9 V39 H25 V9 Z" fill="url(#${k.Ah})" ${OL}/>
    <path d="M32 4 V37" stroke="${k.hl}" stroke-width="2" opacity=".75"/>
    <path d="M11 37 Q22 43 32 40 Q42 43 53 37 L48 46 H16 Z" fill="url(#${k.B})" ${OL}/>
    <rect x="28.5" y="46" width="7" height="10" fill="${shade(k.b, -0.35)}" ${OL}/>
    <path d="M32 56 l4.5 4 -4.5 4 -4.5 -4 Z" fill="url(#${k.C})" ${OL}/>
    <circle cx="32" cy="42" r="3" fill="url(#${k.C})" ${OL}/></g>`,
  dagger: (k) => `<g transform="rotate(45 32 32)">
    <path d="M32 8 Q39 18 36.5 40 H27.5 Q25 18 32 8 Z" fill="url(#${k.Ah})" ${OL}/>
    <path d="M32 12 V38" stroke="${k.hl}" stroke-width="1.4" opacity=".75"/>
    <path d="M20 40 Q32 36 44 40 L42 45 H22 Z" fill="url(#${k.B})" ${OL}/>
    <rect x="29" y="45" width="6" height="10" fill="${shade(k.b, -0.35)}" ${OL}/>
    <circle cx="32" cy="58" r="3.6" fill="url(#${k.C})" ${OL}/></g>`,
  katana: (k) => `<g transform="rotate(40 32 32)">
    <path d="M34 1 Q40 20 36 42 H29 Q33 20 34 1 Z" fill="url(#${k.Ah})" ${OL}/>
    <path d="M34.5 5 Q37.5 22 34.5 40" stroke="${k.hl}" stroke-width="1.3" fill="none" opacity=".8"/>
    <ellipse cx="32.5" cy="43.5" rx="8" ry="3" fill="url(#${k.C})" ${OL}/>
    <rect x="29.5" y="46" width="6" height="15" rx="1.5" fill="url(#${k.B})" ${OL}/>
    <path d="M29.5 49 l6 3 M35.5 49 l-6 3 M29.5 54 l6 3 M35.5 54 l-6 3" stroke="${shade(k.b, 0.5)}" stroke-width="1.2"/></g>`,
  glaive: (k) => `<path d="M24 60 L40 26" stroke="#140b05" stroke-width="7.5" stroke-linecap="round"/>
    <path d="M24 60 L40 26" stroke="url(#${k.B})" stroke-width="4" stroke-linecap="round"/>
    <path d="M36 4 Q60 14 48 40 Q46 32 38 30 Q46 18 30 10 Z" fill="url(#${k.Ah})" ${OL}/>
    <path d="M38 9 Q52 16 47 32" stroke="${k.hl}" stroke-width="1.6" fill="none" opacity=".8"/>
    <circle cx="40" cy="27" r="4.5" fill="url(#${k.C})" ${OL}/>`,
  greataxe: (k) => `<path d="M18 60 L44 10" stroke="#140b05" stroke-width="7.5" stroke-linecap="round"/>
    <path d="M18 60 L44 10" stroke="url(#${k.B})" stroke-width="4" stroke-linecap="round"/>
    <path d="M40 12 Q56 8 60 22 Q54 32 34 30 Q38 22 40 12 Z" fill="url(#${k.Ah})" ${OL}/>
    <path d="M38 14 Q24 4 12 14 Q14 26 32 28 Q36 22 38 14 Z" fill="url(#${k.Ah})" ${OL}/>
    <path d="M57 21 Q52 28 40 28 M15 15 Q18 24 30 26" stroke="${k.hl}" stroke-width="1.5" fill="none" opacity=".8"/>
    <circle cx="36" cy="21" r="3.5" fill="url(#${k.C})" ${OL}/>`,
  hammer: (k) => `<path d="M20 60 L38 24" stroke="#140b05" stroke-width="7.5" stroke-linecap="round"/>
    <path d="M20 60 L38 24" stroke="url(#${k.B})" stroke-width="4" stroke-linecap="round"/>
    <g transform="rotate(27 40 20)"><rect x="22" y="9" width="36" height="20" rx="3" fill="url(#${k.Ah})" ${OL}/>
    <rect x="22" y="9" width="7" height="20" fill="${shade(k.a, -0.3)}" ${OL}/><rect x="51" y="9" width="7" height="20" fill="${shade(k.a, -0.3)}" ${OL}/>
    <path d="M30 12 H50" stroke="${k.hl}" stroke-width="1.6" opacity=".8"/><circle cx="40" cy="19" r="3.4" fill="url(#${k.C})" ${OL}/></g>`,
  flail: (k) => `<path d="M10 60 L24 40" stroke="#140b05" stroke-width="7.5" stroke-linecap="round"/>
    <path d="M10 60 L24 40" stroke="url(#${k.B})" stroke-width="4" stroke-linecap="round"/>
    <path d="M25 38 q4 -6 9 -5 q4 -5 8 -3" fill="none" stroke="#140b05" stroke-width="4" stroke-dasharray="3 1.5"/>
    <path d="M25 38 q4 -6 9 -5 q4 -5 8 -3" fill="none" stroke="${shade(k.a, 0.2)}" stroke-width="2" stroke-dasharray="3 1.5"/>
    <path d="M46 6 l3 7 7 -3 -3 7 7 3 -7 3 3 7 -7 -3 -3 7 -3 -7 -7 3 3 -7 -7 -3 7 -3 -3 -7 7 3 Z" fill="url(#${k.Ah})" ${OL}/>
    <circle cx="46" cy="23" r="9" fill="url(#${k.Ah})" ${OL}/><circle cx="43" cy="20" r="2.6" fill="${k.hl}" opacity=".8"/>`,
  spear: (k) => `<g transform="rotate(45 32 32)">
    <rect x="30" y="20" width="4" height="44" fill="url(#${k.B})" ${OL}/>
    <path d="M32 0 L41 14 L35 24 H29 L23 14 Z" fill="url(#${k.Ah})" ${OL}/>
    <path d="M32 4 V21" stroke="${k.hl}" stroke-width="1.5" opacity=".8"/>
    <path d="M26 25 H38 L36 29 H28 Z" fill="url(#${k.C})" ${OL}/></g>`,
  trident: (k) => `<g transform="rotate(45 32 32)">
    <rect x="30" y="22" width="4" height="42" fill="url(#${k.B})" ${OL}/>
    <path d="M20 6 L22 2 L24 14 Q24 22 32 22 Q40 22 40 14 L42 2 L44 6 V16 Q44 27 32 27 Q20 27 20 16 Z" fill="url(#${k.Ah})" ${OL}/>
    <path d="M32 0 L36 8 V22 H28 V8 Z" fill="url(#${k.Ah})" ${OL}/>
    <circle cx="32" cy="27" r="3" fill="url(#${k.C})" ${OL}/></g>`,
  bow: (k) => `<g transform="rotate(-45 32 32)">
    <path d="M24 4 L24 60" stroke="${shade(k.b, 0.4)}" stroke-width="1.3"/>
    <path d="M22 3 Q52 32 22 61" fill="none" stroke="#140b05" stroke-width="8" stroke-linecap="round"/>
    <path d="M22 3 Q52 32 22 61" fill="none" stroke="url(#${k.A})" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M37 26 h4 v12 h-4 Z" fill="url(#${k.B})" ${OL}/>
    <path d="M6 32 H54" stroke="#140b05" stroke-width="4"/><path d="M6 32 H54" stroke="${shade(k.b, 0.2)}" stroke-width="2"/>
    <path d="M62 32 L52 26 L54 32 L52 38 Z" fill="url(#${k.C})" ${OL}/>
    <path d="M6 32 L2 27 H9 L12 32 L9 37 H2 Z" fill="${k.c}" ${OL}/></g>`,
  crossbow: (k) => `<g transform="rotate(35 32 32)">
    <rect x="28.5" y="16" width="7" height="46" rx="2" fill="url(#${k.B})" ${OL}/>
    <path d="M6 30 Q32 6 58 30" fill="none" stroke="#140b05" stroke-width="8" stroke-linecap="round"/>
    <path d="M6 30 Q32 6 58 30" fill="none" stroke="url(#${k.A})" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M6 30 L32 34 L58 30" fill="none" stroke="${shade(k.a, 0.5)}" stroke-width="1.3"/>
    <path d="M32 34 V6" stroke="#140b05" stroke-width="4"/><path d="M32 34 V6" stroke="${shade(k.a, 0.3)}" stroke-width="2"/>
    <path d="M32 0 L27 9 H37 Z" fill="url(#${k.C})" ${OL}/></g>`,
  wand: (k) => `<path d="M12 56 L36 28" stroke="#140b05" stroke-width="7.5" stroke-linecap="round"/>
    <path d="M12 56 L36 28" stroke="url(#${k.B})" stroke-width="4" stroke-linecap="round"/>
    <path d="M16 51 l3 3 M21 45 l3 3" stroke="${shade(k.b, 0.5)}" stroke-width="1.5"/>
    <circle cx="44" cy="20" r="15" fill="url(#${k.C})" opacity=".35"/>
    <path d="M44 6 L47.5 16.5 L58 20 L47.5 23.5 L44 34 L40.5 23.5 L30 20 L40.5 16.5 Z" fill="url(#${k.Ah})" ${OL}/>
    <circle cx="44" cy="20" r="3" fill="#fff"/>`,
  staff: (k) => `<path d="M10 62 L38 24" stroke="#140b05" stroke-width="7.5" stroke-linecap="round"/>
    <path d="M10 62 L38 24" stroke="url(#${k.B})" stroke-width="4" stroke-linecap="round"/>
    <path d="M30 26 Q24 12 36 6 Q34 14 40 18 M44 30 Q58 32 60 18 Q52 22 46 18" fill="none" stroke="#140b05" stroke-width="5" stroke-linecap="round"/>
    <path d="M30 26 Q24 12 36 6 Q34 14 40 18 M44 30 Q58 32 60 18 Q52 22 46 18" fill="none" stroke="url(#${k.B})" stroke-width="2.5" stroke-linecap="round"/>
    <circle cx="43" cy="19" r="14" fill="url(#${k.C})" opacity=".35"/>
    <circle cx="43" cy="19" r="8.5" fill="url(#${k.Ah})" ${OL}/><circle cx="40" cy="16" r="2.6" fill="#fff" opacity=".85"/>`,
  // ---------------------------------------------------------------- phép / phụ kiện
  tear: (k) => `<circle cx="32" cy="38" r="24" fill="url(#${k.C})" opacity=".3"/>
    <path d="M32 4 C32 4 13 27 13 40 A19 19 0 0 0 51 40 C51 27 32 4 32 4 Z" fill="url(#${k.Ah})" ${OL}/>
    <path d="M20 40 A12 12 0 0 0 28 52" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".8"/>
    <circle cx="38" cy="30" r="2.4" fill="#fff" opacity=".7"/>`,
  orb: (k) => `<circle cx="32" cy="32" r="28" fill="url(#${k.C})" opacity=".35"/>
    <circle cx="32" cy="32" r="21" fill="url(#${k.Ah})" ${OL}/>
    <circle cx="32" cy="32" r="14" fill="none" stroke="${k.c}" stroke-width="1.5" opacity=".6"/>
    <ellipse cx="25" cy="23" rx="6" ry="4" fill="#fff" opacity=".55" transform="rotate(-35 25 23)"/>`,
  tome: (k) => `<path d="M14 10 H48 Q52 10 52 14 V54 H18 Q14 54 14 50 Z" fill="${shade(k.b, 0.6)}" ${OL}/>
    <path d="M12 8 H46 V52 H16 Q12 52 12 48 Z" fill="url(#${k.Ah})" ${OL}/>
    <path d="M18 8 V52" stroke="${shade(k.a, -0.45)}" stroke-width="2"/>
    <path d="M24 14 H42 V46 H24 Z" fill="none" stroke="url(#${k.B})" stroke-width="2"/>
    <circle cx="33" cy="30" r="7" fill="url(#${k.C})" ${OL}/><circle cx="33" cy="30" r="2.5" fill="#140b05"/>
    <rect x="44" y="26" width="8" height="8" rx="1.5" fill="url(#${k.B})" ${OL}/>`,
  hat: (k) => `<ellipse cx="32" cy="50" rx="27" ry="8" fill="url(#${k.A})" ${OL}/>
    <path d="M14 49 Q24 42 28 10 Q32 2 40 8 Q36 12 37 20 L50 49 Q32 56 14 49 Z" fill="url(#${k.Ah})" ${OL}/>
    <path d="M17 44 Q32 50 47 44 L49 49 Q32 55 15 49 Z" fill="url(#${k.B})" ${OL}/>
    <path d="M32 26 l2 5 5 .5 -4 3.5 1.3 5 -4.3 -2.7 -4.3 2.7 1.3 -5 -4 -3.5 5 -.5 Z" fill="url(#${k.C})" ${ol(1.2)}/>`,
  amulet: (k) => `<path d="M16 6 Q32 34 48 6" fill="none" stroke="#140b05" stroke-width="4.5"/>
    <path d="M16 6 Q32 34 48 6" fill="none" stroke="url(#${k.B})" stroke-width="2.5" stroke-dasharray="3 1.5"/>
    <circle cx="32" cy="40" r="17" fill="url(#${k.Ah})" ${OL}/>
    <circle cx="32" cy="40" r="11" fill="none" stroke="${shade(k.a, -0.4)}" stroke-width="2"/>
    <path d="M32 31 L39 40 L32 49 L25 40 Z" fill="url(#${k.C})" ${OL}/>`,
  heart: (k) => `<circle cx="32" cy="34" r="27" fill="url(#${k.C})" opacity=".25"/>
    <path d="M32 56 C10 42 6 30 10 20 C14 10 27 9 32 19 C37 9 50 10 54 20 C58 30 54 42 32 56 Z" fill="url(#${k.Ah})" ${OL}/>
    <path d="M15 22 Q17 15 24 15" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".7"/>`,
  mirror: (k) => `<path d="M32 44 L32 60" stroke="#140b05" stroke-width="8" stroke-linecap="round"/>
    <path d="M32 44 L32 60" stroke="url(#${k.B})" stroke-width="4.5" stroke-linecap="round"/>
    <ellipse cx="32" cy="25" rx="19" ry="22" fill="url(#${k.B})" ${OL}/>
    <ellipse cx="32" cy="25" rx="14" ry="17" fill="url(#${k.Ah})" ${OL}/>
    <path d="M24 18 Q27 12 33 11 M23 25 L30 15" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".75"/>`,
  bag: (k) => `<path d="M20 20 Q12 34 12 46 Q12 58 32 58 Q52 58 52 46 Q52 34 44 20 Z" fill="url(#${k.Ah})" ${OL}/>
    <path d="M20 20 Q24 12 22 6 Q32 12 42 6 Q40 12 44 20 Z" fill="url(#${k.A})" ${OL}/>
    <path d="M19 21 Q32 26 45 21" stroke="url(#${k.B})" stroke-width="3.5" fill="none"/>
    <circle cx="32" cy="42" r="8" fill="url(#${k.C})" ${OL}/><path d="M32 37 V47 M29 39.5 H34 M30 44.5 H35" stroke="#140b05" stroke-width="1.4"/>`,
  // ---------------------------------------------------------------- giáp / áo
  vest: (k) => `<path d="M18 8 L26 6 Q32 13 38 6 L46 8 L56 20 L48 27 L47 58 H17 L16 27 L8 20 Z" fill="url(#${k.Ah})" ${OL}/>
    <g stroke="${shade(k.a, -0.35)}" stroke-width="1.3" fill="none">${[22, 30, 38, 46].map((y) => `<path d="M19 ${y} q3.25 3 6.5 0 q3.25 3 6.5 0 q3.25 3 6.5 0 q3.25 3 6.5 0"/>`).join("")}</g>
    <path d="M26 6 Q32 13 38 6" fill="none" stroke="url(#${k.B})" stroke-width="3"/>
    <rect x="16" y="52" width="32" height="6" fill="url(#${k.B})" ${OL}/>
    <circle cx="32" cy="55" r="2.6" fill="url(#${k.C})"/>`,
  plate: (k) => `<path d="M14 18 L6 14 L10 24 Z M50 18 L58 14 L54 24 Z M20 12 L16 3 L25 10 Z M44 12 L48 3 L39 10 Z" fill="url(#${k.C})" ${OL}/>
    <path d="M18 10 L26 8 Q32 13 38 8 L46 10 L56 22 L48 28 L46 58 H18 L16 28 L8 22 Z" fill="url(#${k.Ah})" ${OL}/>
    <path d="M32 14 V56 M20 30 Q32 36 44 30 M21 42 Q32 48 43 42" stroke="${shade(k.a, -0.4)}" stroke-width="1.8" fill="none"/>
    <path d="M24 20 Q28 16 30 20" stroke="${k.hl}" stroke-width="2" fill="none" opacity=".8"/>`,
  cloak: (k) => `<path d="M32 4 Q16 6 15 26 L6 60 H58 L49 26 Q48 6 32 4 Z" fill="url(#${k.Ah})" ${OL}/>
    <path d="M32 9 Q21 11 21 26 Q26 34 32 34 Q38 34 43 26 Q43 11 32 9 Z" fill="${shade(k.a, -0.65)}" ${OL}/>
    <path d="M22 38 L16 58 M42 38 L48 58 M32 40 V60" stroke="${shade(k.a, -0.35)}" stroke-width="1.6"/>
    <path d="M24 36 Q32 40 40 36" stroke="url(#${k.B})" stroke-width="3" fill="none"/>
    <circle cx="32" cy="38" r="4" fill="url(#${k.C})" ${OL}/>`,
  robe: (k) => `<path d="M32 4 Q16 6 15 26 L8 54 Q14 48 18 56 Q22 46 27 56 Q30 46 32 56 Q35 46 38 56 Q42 46 46 56 Q50 48 56 54 L49 26 Q48 6 32 4 Z" fill="url(#${k.Ah})" ${OL}/>
    <path d="M10 56 Q14 44 18 50 Q20 38 26 48 Q28 36 32 46 Q36 36 38 48 Q44 38 46 50 Q50 44 54 56 Z" fill="url(#${k.C})" ${ol(1.6)}/>
    <path d="M32 9 Q21 11 21 26 Q26 34 32 34 Q38 34 43 26 Q43 11 32 9 Z" fill="${shade(k.a, -0.65)}" ${OL}/>
    <circle cx="32" cy="38" r="4" fill="url(#${k.B})" ${OL}/>`,
  belt: (k) => `<path d="M3 24 Q32 34 61 24 V38 Q32 48 3 38 Z" fill="url(#${k.Ah})" ${OL}/>
    <path d="M5 28 Q32 37 59 28" stroke="${shade(k.a, 0.35)}" stroke-width="1.2" fill="none" stroke-dasharray="2.5 2"/>
    <path d="M5 35 Q32 44 59 35" stroke="${shade(k.a, -0.4)}" stroke-width="1.2" fill="none" stroke-dasharray="2.5 2"/>
    <rect x="21" y="21" width="22" height="24" rx="3" fill="url(#${k.B})" ${OL}/>
    <rect x="26" y="26" width="12" height="14" rx="1.5" fill="${shade(k.a, -0.5)}" ${OL}/>
    <path d="M32 26 V40" stroke="url(#${k.C})" stroke-width="3"/>`,
  glove: (k) => `<g transform="rotate(-12 32 32)">
    ${[[17, 14], [25, 8], [33, 7], [41, 11]].map(([x, y]) => `<rect x="${x}" y="${y}" width="8" height="${34 - y}" rx="4" fill="url(#${k.Ah})" ${OL}/>`).join("")}
    <path d="M17 30 L8 24 Q4 22 6 28 L16 42" fill="url(#${k.Ah})" ${OL}/>
    <path d="M16 26 H49 V44 Q49 50 43 50 H22 Q16 50 16 44 Z" fill="url(#${k.Ah})" ${OL}/>
    <rect x="15" y="48" width="35" height="12" rx="2" fill="url(#${k.B})" ${OL}/>
    <path d="M20 54 H45" stroke="${shade(k.b, 0.5)}" stroke-width="1.3"/>
    <circle cx="33" cy="38" r="4.5" fill="url(#${k.C})" ${OL}/></g>`,
  helmet: (k) => `<path d="M10 44 Q8 8 32 7 Q56 8 54 44 L54 56 H40 V40 H24 V56 H10 Z" fill="url(#${k.Ah})" ${OL}/>
    <path d="M18 30 H46" stroke="#140b05" stroke-width="5" stroke-linecap="round"/>
    <path d="M32 8 V30" stroke="url(#${k.B})" stroke-width="4"/>
    <path d="M17 20 Q20 12 28 11" stroke="#fff" stroke-width="2.5" fill="none" stroke-linecap="round" opacity=".65"/>
    <circle cx="32" cy="42" r="3.5" fill="url(#${k.C})" ${OL}/>`,
  hornhelm: (k) => `<path d="M14 26 Q2 22 4 6 Q10 18 18 18 Z M50 26 Q62 22 60 6 Q54 18 46 18 Z" fill="url(#${k.B})" ${OL}/>
    ${SH.helmet!(k)}`,
  shield: (k) => `<path d="M32 3 L55 11 V30 Q55 50 32 61 Q9 50 9 30 V11 Z" fill="url(#${k.Ah})" ${OL}/>
    <path d="M32 9 L49 15 V30 Q49 46 32 55 Q15 46 15 30 V15 Z" fill="none" stroke="url(#${k.B})" stroke-width="3"/>
    <path d="M14 14 L30 8" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".6"/>`,
  // ---------------------------------------------------------------- đặc biệt
  spatula: (k) => `<path d="M12 58 L32 34" stroke="#140b05" stroke-width="8" stroke-linecap="round"/>
    <path d="M12 58 L32 34" stroke="url(#${k.B})" stroke-width="4.5" stroke-linecap="round"/>
    <g transform="rotate(40 42 22)"><rect x="31" y="6" width="22" height="30" rx="5" fill="url(#${k.Ah})" ${OL}/>
    <path d="M37 12 V26 M42 12 V26 M47 12 V26" stroke="${shade(k.a, -0.45)}" stroke-width="2.2" stroke-linecap="round"/></g>`,
  pan: (k) => `<path d="M40 30 L60 8" stroke="#140b05" stroke-width="8" stroke-linecap="round"/>
    <path d="M40 30 L60 8" stroke="url(#${k.B})" stroke-width="4.5" stroke-linecap="round"/>
    <circle cx="27" cy="38" r="21" fill="url(#${k.Ah})" ${OL}/>
    <circle cx="27" cy="38" r="15" fill="${shade(k.a, -0.45)}" ${ol(1.4)}/>
    <path d="M17 32 Q20 26 27 25" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round" opacity=".5"/>`,
  magnet: (k) => `<path d="M14 8 V34 A18 18 0 0 0 50 34 V8 H38 V34 A6 6 0 0 1 26 34 V8 Z" fill="url(#${k.Ah})" ${OL}/>
    <rect x="14" y="6" width="12" height="11" fill="url(#${k.B})" ${OL}/><rect x="38" y="6" width="12" height="11" fill="url(#${k.B})" ${OL}/>
    <path d="M6 4 L10 8 M58 4 L54 8 M32 2 V6" stroke="url(#${k.C})" stroke-width="2.5" stroke-linecap="round"/>`,
  crown: (k) => `<path d="M6 22 L18 34 L32 12 L46 34 L58 22 L54 52 H10 Z" fill="url(#${k.Ah})" ${OL}/>
    <rect x="10" y="46" width="44" height="8" fill="url(#${k.B})" ${OL}/>
    ${[[6, 21], [32, 11], [58, 21]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4" fill="url(#${k.C})" ${OL}/>`).join("")}
    <path d="M32 30 L37 38 L32 46 L27 38 Z" fill="url(#${k.C})" ${OL}/>`,
  copier: (k) => `<rect x="20" y="6" width="32" height="40" rx="4" fill="url(#${k.B})" ${OL}/>
    <rect x="12" y="16" width="32" height="42" rx="4" fill="url(#${k.Ah})" ${OL}/>
    <path d="M28 28 V46 M19 37 H37" stroke="url(#${k.C})" stroke-width="5" stroke-linecap="round"/>`,
  emblem: (k) => `<path d="M32 3 L57 17 V47 L32 61 L7 47 V17 Z" fill="url(#${k.B})" ${OL}/>
    <path d="M32 9 L52 20 V44 L32 55 L12 44 V20 Z" fill="url(#${k.Ah})" ${ol(1.5)}/>`,
};

interface Spec { s: string; p: Pal; g?: string; gc?: string; gp?: "c" | "br" }
const SPEC: Record<string, Spec> = {
  // mảnh
  sword: { s: "sword", p: ["#dfe6ef", "#9a6a34", "#ffd84a"] },
  rod: { s: "wand", p: ["#c9a0ff", "#7a4a26", "#b880ff"] },
  bow: { s: "bow", p: ["#c08a48", "#e8e0c8", "#ff7a4a"] },
  tear: { s: "tear", p: ["#4ab4ff", "#ffffff", "#7ad8ff"] },
  vest: { s: "vest", p: ["#a8b4c4", "#7a5a3a", "#ffd84a"] },
  cloak: { s: "cloak", p: ["#7a8ac8", "#d8dce8", "#8af0ff"] },
  belt: { s: "belt", p: ["#b8443a", "#e8c040", "#ff7a6a"] },
  glove: { s: "glove", p: ["#c89a5a", "#6a4a2a", "#ffd84a"] },
  seal: { s: "spatula", p: ["#e8eef4", "#c8a040", "#ffe07a"] },
  pan: { s: "pan", p: ["#4a4a56", "#8a6a4a", "#c8c8d0"] },
  // món ghép
  deathblade: { s: "greatsword", p: ["#4a4a5e", "#a01a2a", "#ff3a4a"], g: "skull", gc: "#ff5a5a" },
  giantslayer: { s: "crossbow", p: ["#9a6a36", "#5a3a20", "#ff4a3a"], g: "target", gc: "#ff6a5a" },
  gunblade: { s: "katana", p: ["#d0b0ff", "#5a2a8a", "#ff5aa0"], g: "fang", gc: "#ff6a8a" },
  shojin: { s: "spear", p: ["#9ad8ff", "#6a4a2a", "#4ab0ff"], g: "drop", gc: "#7ad0ff" },
  edge: { s: "dagger", p: ["#5a5a7e", "#2a2a3a", "#a08aff"], g: "moon", gc: "#c0b0ff" },
  bloodthirster: { s: "sword", p: ["#ff5a5a", "#5a1a1a", "#ff2a3a"], g: "drop", gc: "#ff3a4a" },
  steraks: { s: "greataxe", p: ["#d0d4dc", "#7a3a1a", "#ff4a3a"], g: "fist", gc: "#ff7a5a" },
  infinity: { s: "greatsword", p: ["#ffe07a", "#8a5a1a", "#fff4c0"], g: "star4", gc: "#fff07a" },
  rabadon: { s: "hat", p: ["#6a4ac8", "#e8c040", "#ffd84a"] },
  guinsoo: { s: "glaive", p: ["#c07aff", "#6a4a2a", "#ff8af0"], g: "cycle", gc: "#ff9af8" },
  archangel: { s: "staff", p: ["#ffffff", "#c8a040", "#8ad0ff"], g: "holy", gc: "#fff6c0" },
  crownguard: { s: "cloak", p: ["#8a5ad8", "#e8c040", "#ffd84a"], g: "crown", gc: "#ffe07a" },
  ionic: { s: "orb", p: ["#4a8aff", "#ffffff", "#ffe14a"], g: "bolt", gc: "#ffe94a", gp: "c" },
  morello: { s: "tome", p: ["#a02a3a", "#e8c040", "#ff8a3a"] },
  jeweled: { s: "glove", p: ["#d0d4dc", "#5a4a8a", "#ff4ad8"], g: "gem2", gc: "#ff7ae0" },
  redbuff: { s: "orb", p: ["#ff3a2a", "#ffd84a", "#ff8a3a"], g: "fire", gc: "#ffe07a", gp: "c" },
  voidstaff: { s: "staff", p: ["#7a4ac8", "#2a1a4a", "#e08aff"], g: "eye", gc: "#f0b0ff" },
  titans: { s: "shield", p: ["#8a8a96", "#c8a040", "#ff8a3a"], g: "mountain", gc: "#ffb070", gp: "c" },
  kraken: { s: "trident", p: ["#3a9ac8", "#1a3a5a", "#8af0ff"], g: "wave", gc: "#9af4ff" },
  nashor: { s: "dagger", p: ["#a050e0", "#3a2a1a", "#ffd84a"], g: "fang", gc: "#ffe07a" },
  lastwhisper: { s: "bow", p: ["#a04ad8", "#e0d0ff", "#ff4a8a"], g: "crack", gc: "#ff8ab0" },
  blue: { s: "orb", p: ["#2a7aff", "#c8a040", "#8ad8ff"], g: "drop", gc: "#e0f4ff", gp: "c" },
  protector: { s: "shield", p: ["#4ab0ff", "#e8e8f0", "#ffd84a"], g: "holy", gc: "#ffffff", gp: "c" },
  adaptive: { s: "helmet", p: ["#8ad0ff", "#3a5a8a", "#ffffff"], g: "cycle", gc: "#e0f6ff" },
  spirit: { s: "heart", p: ["#7ae0c8", "#ffffff", "#2a8a6a"], g: "holy", gc: "#ffffff", gp: "c" },
  hand: { s: "glove", p: ["#e8c040", "#a04a2a", "#ffffff"], g: "holy", gc: "#fff6c0" },
  bramble: { s: "plate", p: ["#6a9a4a", "#2a4a1a", "#c8ff8a"] },
  gargoyle: { s: "hornhelm", p: ["#8a8a96", "#5a5a66", "#ff4a4a"] },
  sunfire: { s: "robe", p: ["#c8402a", "#ffd84a", "#ffb040"] },
  steadfast: { s: "shield", p: ["#c84a4a", "#e8e8f0", "#ffd84a"], g: "heart", gc: "#ffd0d0", gp: "c" },
  dragonclaw: { s: "cloak", p: ["#3aa878", "#c8a040", "#c8ff8a"], g: "paw", gc: "#d0ffb0" },
  evenshroud: { s: "cloak", p: ["#d8d0b0", "#8a7a5a", "#ff8a4a"], g: "sun", gc: "#ffd080" },
  quicksilver: { s: "mirror", p: ["#d8e8f8", "#9aa6b4", "#8af0ff"] },
  warmog: { s: "heart", p: ["#e02a3a", "#ffffff", "#ff6a6a"], g: "rise", gc: "#ffffff", gp: "c" },
  strikers: { s: "flail", p: ["#c8ccd4", "#6a4a2a", "#ffb040"] },
  thief: { s: "bag", p: ["#9a6a3a", "#3a2a1a", "#ffd84a"] },
  // tạo tác
  rapidfire: { s: "crossbow", p: ["#ff7a2a", "#3a2a1a", "#fff07a"], g: "arrows", gc: "#fff07a" },
  statikk: { s: "dagger", p: ["#ffe14a", "#4a3a8a", "#8af0ff"], g: "bolt", gc: "#9af4ff" },
  infinityforce: { s: "orb", p: ["#ff8af0", "#8ad8ff", "#fff07a"], g: "star4", gc: "#ffffff", gp: "c" },
  hydra: { s: "greataxe", p: ["#4ac08a", "#2a3a2a", "#c8ff8a"], g: "fang", gc: "#d0ffb0" },
  deathsdefiance: { s: "greatsword", p: ["#2a2a3a", "#c8a040", "#ff4a4a"], g: "skull", gc: "#ffd84a" },
  lightshield: { s: "shield", p: ["#e8eef8", "#4a8aff", "#ffd84a"], g: "sun", gc: "#ffd84a", gp: "c" },
  // chiến thuật / đồ dùng
  crown: { s: "crown", p: ["#ffd84a", "#4ab0ff", "#ff4a6a"] },
  cape: { s: "cloak", p: ["#e8c040", "#4a3a8a", "#ffffff"], g: "flag", gc: "#ffffff" },
  tshield: { s: "shield", p: ["#e8c040", "#3a3a44", "#ffffff"], g: "flag", gc: "#3a2a10", gp: "c" },
  magnet: { s: "magnet", p: ["#e03a3a", "#d8dee8", "#8af0ff"] },
  reforge: { s: "hammer", p: ["#8a8a96", "#6a4a2a", "#ff8a3a"], g: "reroll", gc: "#ffb070" },
  dup3: { s: "copier", p: ["#9aa6b4", "#4a6a9a", "#4a9aff"] },
  dup5: { s: "copier", p: ["#ffc83a", "#8a4ac0", "#c060ff"] },
};

const cache = new Map<string, string>();

/** SVG (chuỗi) của một món. `trait` = [màu tộc hệ, tên biểu tượng] cho Ấn. */
export function itemSVG(id: string, trait?: { color: string; glyph: string }): string {
  let spec = SPEC[id];
  if (!spec && trait) spec = { s: "emblem", p: [trait.color, "#e8d8a8", "#ffffff"], g: trait.glyph, gc: "#ffffff", gp: "c" };
  spec ??= { s: "orb", p: ["#9aa4b0", "#ffffff", "#ffffff"] };
  const [a, b, c] = spec.p;
  const u = `i${id.replace(/[^a-z0-9]/gi, "")}`;
  const k: Ctx = { a, b, c, A: `${u}A`, B: `${u}B`, C: `${u}C`, Ah: `${u}H`, hl: shade(a, 0.7) };
  const lin = (n: string, col: string, hi = 0.4, lo = -0.4) =>
    `<linearGradient id="${n}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${shade(col, hi)}"/><stop offset=".55" stop-color="${col}"/><stop offset="1" stop-color="${shade(col, lo)}"/></linearGradient>`;
  const defs = `<defs>${lin(k.A, a)}${lin(k.Ah, a, 0.5, -0.45)}${lin(k.B, b)}
    <radialGradient id="${k.C}" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#ffffff"/><stop offset=".35" stop-color="${shade(c, 0.3)}"/><stop offset="1" stop-color="${shade(c, -0.35)}"/></radialGradient>
    <radialGradient id="${u}bg" cx=".5" cy=".42" r=".7"><stop offset="0" stop-color="${shade(a, -0.35)}"/><stop offset=".7" stop-color="${shade(a, -0.78)}"/><stop offset="1" stop-color="#06080c"/></radialGradient>
    <filter id="${u}sh" x="-10%" y="-10%" width="130%" height="130%"><feDropShadow dx="0" dy="1.6" stdDeviation="1.2" flood-color="#000" flood-opacity=".7"/></filter></defs>`;
  let gl = "";
  if (spec.g && GLYPHS[spec.g]) {
    gl = spec.gp === "c"
      // ở giữa (khiên, cầu, tim): biểu tượng to, có viền tối
      ? `<g transform="translate(19 ${spec.s === "heart" ? 21 : spec.s === "shield" ? 17 : 19}) scale(1.08)" color="${spec.gc ?? "#fff"}" style="filter:drop-shadow(0 0 1.5px #000)">${GLYPHS[spec.g]}</g>`
      // góc dưới phải: huy hiệu tròn nhỏ
      : `<circle cx="51" cy="51" r="11" fill="#0c0a10" stroke="${spec.gc ?? "#fff"}" stroke-width="1.6"/><g transform="translate(42.6 42.6) scale(.7)" color="${spec.gc ?? "#fff"}">${GLYPHS[spec.g]}</g>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${defs}<rect width="64" height="64" fill="url(#${u}bg)"/><g filter="url(#${u}sh)">${(SH[spec.s] ?? SH.orb!)(k)}</g>${gl}</svg>`;
}

/** Data URL (đã cache) của hình món đồ. */
export function itemArtURL(id: string, trait?: { color: string; glyph: string }): string {
  let v = cache.get(id);
  if (!v) { v = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(itemSVG(id, trait))}`; cache.set(id, v); }
  return v;
}
