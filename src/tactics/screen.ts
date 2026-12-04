/**
 * Tactics Fantasy: các màn hình. Sảnh (rank, tìm trận, bộ sưu tập), trận đấu với giao diện kiểu
 * TFT bản điện thoại (vòng / giờ ở trên, tộc hệ bên trái, người chơi bên phải, cửa hàng + cấp +
 * vàng ở dưới, trang bị ở mép trái), Lõi, Chợ Tướng xoay vòng, bảng tướng, màn kết thúc.
 * Rank và trận đang dở lưu trên máy này theo tài khoản.
 */
import type { Screen } from "../app";
import { playMusic } from "../audio/music";
import { applySettings, settings as audioSet } from "../audio/engine";
import { sfx } from "../audio/sfx";
import type { Session } from "../net/api";
import { append, confirmBox, h, toast } from "../ui/dom";
import { ARENAS, DEFAULT_ARENA, GEM_REWARD, TIER_NAME, arenaOf, arenaPrice, type ArenaTheme, type ArenaTier } from "./engine/arenas";
import { AUGMENT_BY_ID, AUGMENTS } from "./engine/augments";
import { DT, type ArenaBattle, type Fighter } from "./engine/combat";
import { COMPONENTS, ITEMS, combine, isComponent, isTool, itemStatText } from "./engine/items";
import * as M from "./engine/match";
import { POINTS_PER_DIV, TIERS, applyResult, newRank, rankName, tierOf, type RankState } from "./engine/rank";
import { starValues } from "./engine/spells";
import { TRAITS, traitDesc, traitTier } from "./engine/traits";
import type { Star } from "./engine/types";
import { arenaUnit, arenaUnits } from "./engine/units";
import { arenaItemURL } from "./itemIcons";
import { preloadActors } from "./three/atlasStore";
import { COST_COL, STAR_COL, TacticsView } from "./three/view";
import "./style.css";
import "./hud.css";
import { icon } from "./icons";
import { augIcon, avatarUnit, rankEmblem, spellIcon, traitGlyph } from "./art";

// ------------------------------------------------------------ lưu trên máy
/** gems = Ngọc mua sân; arenas = sân đã có; arena = sân đang dùng. */
interface TfSave { rank: RankState; played: number; top1: number; top4: number; timer: boolean; gems: number; arenas: string[]; arena: string }
const saveKey = (s: Session) => `tf.save.${s.username.toLowerCase()}`;
const matchKey = (s: Session) => `tf.match.${s.username.toLowerCase()}`;
function loadSave(s: Session): TfSave {
  const base = { timer: true, gems: 0, arenas: [DEFAULT_ARENA], arena: DEFAULT_ARENA };
  try { const v = JSON.parse(localStorage.getItem(saveKey(s)) ?? "null"); if (v?.rank) { const r = { ...base, ...v }; if (!r.arenas.includes(DEFAULT_ARENA)) r.arenas.unshift(DEFAULT_ARENA); return r; } } catch { /* hỏng thì tạo mới */ }
  return { rank: newRank(), played: 0, top1: 0, top4: 0, ...base };
}
function storeSave(s: Session, v: TfSave) { try { localStorage.setItem(saveKey(s), JSON.stringify(v)); } catch { /* đầy bộ nhớ */ } }
function loadMatch(s: Session): M.MatchState | null {
  try { const v = localStorage.getItem(matchKey(s)); if (!v) return null; const m = JSON.parse(v) as M.MatchState; M.relinkPool(m); return m; } catch { return null; }
}
function storeMatch(s: Session, m: M.MatchState | null) {
  try { if (m && m.phase !== "end") localStorage.setItem(matchKey(s), JSON.stringify(m)); else localStorage.removeItem(matchKey(s)); } catch { /* bỏ qua */ }
}

// ------------------------------------------------------------ chữ và thẻ dùng chung
const ROLE: Record<string, string> = { tank: "Đỡ đòn", brute: "Đấu sĩ", assassin: "Sát thủ", marksman: "Xạ thủ", mage: "Pháp sư", support: "Hỗ trợ" };
const KIND_ICON: Record<M.RoundKind, string> = { carousel: "wheel", pve: "skull", pvp: "swords" };
const KIND_NAME: Record<M.RoundKind, string> = { carousel: "Chợ Tướng", pve: "Đánh Quái", pvp: "Giao Đấu" };
const TIER_CLS = ["", "bronze", "silver", "gold", "prism"];
const fmt = (n: number) => Math.round(n).toLocaleString("vi-VN");

function spellText(desc: string, star: number): HTMLElement {
  const out = h("span");
  for (const part of starValues(desc)) {
    if (typeof part === "string") { out.append(part); continue; }
    const s = h("span", { class: "tf-sv" });
    part.forEach((v, i) => { if (i) s.append("/"); s.append(h("b", { class: i + 1 === star ? "now" : "" }, fmt(v))); });
    out.append(s);
  }
  return out;
}
const itemImg = (id: string, cls = "tf-item-img") => h("img", { class: cls, src: arenaItemURL(id, 2), alt: ITEMS[id]?.name ?? "", draggable: false });
/** Mọi món ghép được từ món `id` với món khác: [món kia, kết quả]. */
function recipesOf(id: string): [string, string][] {
  const out: [string, string][] = [];
  for (const it of Object.values(ITEMS)) {
    if (!it.parts) continue;
    const [a, b] = it.parts;
    if (a === id) out.push([b, it.id]); else if (b === id) out.push([a, it.id]);
  }
  return out;
}
/** Thẻ trang bị. `have`: các món đang có (để đánh dấu công thức ghép được ngay). */
function itemCard(id: string, have: string[] = []): HTMLElement {
  const it = ITEMS[id];
  const st = itemStatText(id);
  const rec = recipesOf(id);
  const owned = (x: string) => have.includes(x);
  rec.sort((p, q) => Number(owned(q[0])) - Number(owned(p[0])));
  return h("div", { class: "tf-icard" },
    h("div", { class: "hd" }, itemImg(id, "tf-item-img big"), h("div", null, h("b", null, it.name), it.parts ? h("div", { class: "rc" }, itemImg(it.parts[0], "tf-item-img sm"), "+", itemImg(it.parts[1], "tf-item-img sm")) : null)),
    st ? h("div", { class: "st" }, st) : null,
    it.component ? null : h("p", null, it.desc),
    // mảnh ghép: danh sách món ghép với nó và thành món gì (món đang có trong túi đưa lên đầu, sáng lên)
    rec.length ? h("div", { class: "tf-combos" },
      h("div", { class: "hd2" }, "Ghép với"),
      rec.map(([other, res]) => h("div", { class: `row ${owned(other) ? "own" : ""}`, title: ITEMS[res].desc },
        itemImg(id, "tf-item-img sm"), h("span", { class: "op" }, "+"), itemImg(other, "tf-item-img sm"), h("span", { class: "op" }, "→"), itemImg(res, "tf-item-img sm"),
        h("div", { class: "nm" }, h("b", null, ITEMS[res].name), h("small", null, itemStatText(res) || ITEMS[res].desc))))) : null);
}
/** Cài đặt âm thanh: bật / tắt và âm lượng riêng cho nhạc nền và hiệu ứng (nhớ trên máy). */
function soundPanel(): HTMLElement {
  const row = (label: string, on: "music" | "sfx", vol: "musicVol" | "sfxVol") => {
    const pct = h("b", { class: "pct" }, `${Math.round(audioSet[vol] * 100)}%`);
    const slider = h("input", { type: "range", min: "0", max: "100", value: String(Math.round(audioSet[vol] * 100)), disabled: !audioSet[on] }) as HTMLInputElement;
    slider.addEventListener("input", () => { audioSet[vol] = Number(slider.value) / 100; pct.textContent = `${slider.value}%`; applySettings(); });
    slider.addEventListener("change", () => { if (on === "sfx") sfx("coin"); });
    const tog = h("button", { class: `tf-tog ${audioSet[on] ? "on" : ""}`, type: "button" }, audioSet[on] ? "Bật" : "Tắt") as HTMLButtonElement;
    tog.addEventListener("click", () => {
      audioSet[on] = !audioSet[on];
      tog.classList.toggle("on", audioSet[on]); tog.textContent = audioSet[on] ? "Bật" : "Tắt";
      slider.disabled = !audioSet[on]; applySettings();
      if (on === "sfx" && audioSet.sfx) sfx("good");
    });
    return h("div", { class: "tf-snd-row" }, h("span", { class: "lb" }, label), tog, slider, pct);
  };
  return h("div", { class: "tf-snd" }, h("h3", null, icon("sound"), " Âm thanh"), row("Nhạc nền", "music", "musicVol"), row("Hiệu ứng", "sfx", "sfxVol"));
}
// ------------------------------------------------------------ cài đặt đồ hoạ (lưu trên máy này)
interface Gfx { q: "auto" | number; fxLow: boolean; nums: boolean; fps: boolean }
const GFX_KEY = "tf.gfx";
function loadGfx(): Gfx {
  const d: Gfx = { q: "auto", fxLow: false, nums: true, fps: false };
  try { return { ...d, ...(JSON.parse(localStorage.getItem(GFX_KEY) ?? "{}") as Partial<Gfx>) }; } catch { return d; }
}
function gfxPanel(view: TacticsView, g: Gfx, onChange: () => void): HTMLElement {
  const save = () => { localStorage.setItem(GFX_KEY, JSON.stringify(g)); view.applyGfx(g); onChange(); sfx("click"); };
  const body = h("div", { class: "tf-gfx" });
  const render = () => {
    const seg = <T,>(label: string, opts: [T, string][], cur: T, set: (v: T) => void, note?: string) =>
      h("div", { class: "tf-gfx-row" }, h("span", { class: "lb" }, label),
        h("div", { class: "seg" }, opts.map(([v, n]) => h("button", { class: `tf-tog ${v === cur ? "on" : ""}`, type: "button", onclick: () => { set(v); save(); render(); } }, n))),
        note ? h("small", { class: "muted" }, note) : null);
    const lvl = view.qualityLevel;
    const now = ["Rất thấp", "Thấp", "Vừa", "Cao"][lvl + 1] ?? "";
    body.replaceChildren(
      h("h3", null, icon("gear"), " Đồ hoạ"),
      seg<"auto" | number>("Chất lượng", [["auto", "Tự động"], [2, "Cao"], [1, "Vừa"], [0, "Thấp"], [-1, "Rất thấp"]], g.q, (v) => { g.q = v; },
        g.q === "auto" ? `Đang ở mức: ${now} (máy chậm thì tự hạ)` : "Thấp hơn = hình kém nét hơn nhưng mượt hơn"),
      seg("Hiệu ứng chiêu", [[false, "Đầy đủ"], [true, "Giảm"]], g.fxLow, (v) => { g.fxLow = v; }),
      seg("Số sát thương", [[true, "Bật"], [false, "Tắt"]], g.nums, (v) => { g.nums = v; }),
      seg("Hiện FPS", [[true, "Bật"], [false, "Tắt"]], g.fps, (v) => { g.fps = v; }));
  };
  render();
  return body;
}
/** Hiệu ứng đẩy lên thẻ nổi giữa màn hình, chạm ra ngoài để đóng. */
function popup(host: HTMLElement, content: Node, cls = ""): () => void {
  const back = h("div", { class: "tf-pop-back" });
  const box = h("div", { class: `tf-pop ${cls}` }, content, h("button", { class: "tf-x", type: "button", onclick: () => close() }, icon("close")));
  back.addEventListener("pointerdown", (e) => { if (e.target === back) close(); });
  back.append(box);
  host.append(back);
  sfx("open");
  const close = () => { if (back.isConnected) sfx("close"); back.remove(); };
  return close;
}

// =====================================================================
export interface TacticsHooks { leave: () => void }

export function mountTactics(root: HTMLElement, session: Session, hooks: TacticsHooks): Screen {
  const el = h("div", { class: "tf-screen" });
  // tiếng bấm chung cho mọi nút (nút mua / KN / làm mới / đóng đã có tiếng riêng)
  el.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest?.("button");
    if (b && !b.disabled && !b.closest(".g-shop, .g-orb, .tf-x, .g-ibtn, .g-play")) sfx("click");
  }, true);
  root.append(el);
  const stage = h("div", { class: "tf-stage" });
  const ui = h("div", { class: "tf-ui" });
  el.append(stage, ui);
  const view = new TacticsView(stage);
  const gfx = loadGfx();
  view.applyGfx(gfx);
  // đồng hồ FPS góc màn hình (bật trong Đồ hoạ)
  const fpsEl = h("div", { class: "tf-fps hidden" });
  stage.append(fpsEl);
  let fpsT = 0;
  const showGfx = () => fpsEl.classList.toggle("hidden", !gfx.fps);
  showGfx();
  const openGfx = (host: HTMLElement) => popup(host, gfxPanel(view, gfx, showGfx));
  // lỗi vẽ / hiệu ứng: báo một dòng lên màn hình (chụp lại gửi để sửa), trận vẫn chạy tiếp
  view.onError = (msg) => toast(`Lỗi (gửi ảnh này để sửa): ${msg.slice(0, 220)}`, "bad", 9000);
  if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__tf = { view, M, ARENAS, arenaOf, openArenas: () => openArenas() };
  // nạp sẵn toàn bộ nhân vật lúc vào game (atlas lưu IndexedDB, lần sau gần như tức thì), khỏi giật lúc vào trận
  {
    let ov: HTMLElement | null = null, bar: HTMLElement | null = null;
    const timer = setTimeout(() => {
      bar = h("i", null);
      ov = h("div", { class: "tf-loading" }, h("b", null, "Đang chuẩn bị nhân vật…"), h("div", { class: "bar" }, bar));
      el.append(ov);
    }, 200);
    view.holdQuality(true);
    void preloadActors((n, t) => { if (bar) bar.style.width = `${Math.round((n / Math.max(1, t)) * 100)}%`; }).finally(() => { clearTimeout(timer); ov?.remove(); view.holdQuality(false); });
  }
  let save = loadSave(session);
  let alive = true;
  let mode: "lobby" | "match" | "end" = "lobby";
  let tick: (dt: number) => void = () => undefined;

  /** Avatar người chơi: chân dung một tướng (cố định theo tên). */
  const avatarImg = (p: { name: string; cpu: boolean; id: number }) => h("img", { class: "avi", src: view.portrait(avatarUnit(p.name, p.cpu, p.id)), alt: "", draggable: false });
  const fit = () => {
    // cỡ giao diện theo màn hình (1 ≈ 1280×720): điện thoại ngang ~0.55, máy tính lớn tới 1.15
    // màn máy tính (tỉ lệ < 1.9) dùng giao diện nhỏ hơn 15% cho sân rộng rãi
    const wide = stage.clientWidth / Math.max(1, stage.clientHeight) >= 1.9;
    const k = Math.max(0.46, Math.min(1.15, Math.min(stage.clientHeight / 720, stage.clientWidth / 1280) * (wide ? 1 : 0.85)));
    el.style.setProperty("--k", k.toFixed(3));
    view.resize(stage.clientWidth, stage.clientHeight);
  };
  const ro = new ResizeObserver(fit);
  ro.observe(stage);

  let last = performance.now();
  const loop = (now: number) => {
    if (!alive) return;
    // thời gian thật giữa hai khung (tối đa 0,25 s cho khỏi nhảy cóc sau khi chuyển tab): máy vẽ chậm thì trận
    // vẫn chạy đúng tốc độ (engine bù thêm bước), không bị "quay chậm" như khi kẹp ở 0,05 s
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    // một lỗi vẽ / hiệu ứng không được làm đứng cả trận: ghi lại rồi chạy tiếp khung sau
    try { tick(dt); } catch (e) { view.oops("vòng lặp", e); }
    if (gfx.fps && (fpsT += dt) > 0.5) { fpsT = 0; fpsEl.textContent = `${Math.round(view.fpsNow)} FPS`; }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  // ---------------------------------------------------------- bảng tướng
  function unitCard(unitId: string, star: Star = 1, o: { now?: Fighter; base?: Fighter; items?: string[]; live?: ArenaBattle; sell?: () => void; enemy?: boolean; bonus?: Record<string, number> } = {}): HTMLElement {
    const u = arenaUnit(unitId)!;
    const base = o.base ?? M.bareFighter(unitId, star)!;
    const f = o.now ?? M.bareFighter(unitId, star, o.items ?? []) ?? base;
    const live = o.live;
    const hp = live ? f.hp : f.maxHp;
    const plus = (now: number, was: number, pct = false) => (Math.abs(now - was) > 0.004 ? h("small", { class: "add" }, ` ${now > was ? "+" : "−"}${pct ? Math.round(Math.abs(now - was) * 100) + "%" : fmt(Math.abs(now - was))}`) : null);
    const stat = (k: string, v: string, add: HTMLElement | null) => h("div", { class: "tf-stat" }, h("span", null, k), h("b", null, v, add));
    const as = live ? live.attackSpeed(f) : f.as;
    return h("div", { class: `tf-ucard c${u.cost}` },
      h("div", { class: "top" },
        h("img", { class: "pic", src: view.portrait(unitId, true), alt: "" }),
        h("div", { class: "grow" },
          h("div", { class: "nm" }, h("span", { class: "stars", style: `color:${STAR_COL[star]}` }, Array.from({ length: star }, () => icon("star"))), " ", u.name),
          h("div", { class: "sub" }, h("span", { class: "cost", style: `background:${COST_COL[u.cost]}` }, `${u.cost}`), ` ${ROLE[u.role]} · ${f.range > 1 ? `đánh xa ${f.range} ô` : "cận chiến"}`),
          h("div", { class: "tf-bar hp" }, h("i", { style: `width:${(Math.max(0, hp) / f.maxHp) * 100}%` }), h("span", null, `${fmt(hp)} / ${fmt(f.maxHp)}`)),
          h("div", { class: "tf-bar mp" }, h("i", { style: `width:${(f.mana / Math.max(1, f.maxMana)) * 100}%` }), h("span", null, `${fmt(f.mana)} / ${f.maxMana}`)),
          h("div", { class: "chips" }, u.traits.map((t) => h("button", { class: "tf-chip", type: "button", style: `--c:${TRAITS[t].color}`, onclick: () => openTrait(t) }, traitGlyph(t), ` ${TRAITS[t].name}`))))),
      h("div", { class: "tf-stats" },
        stat("Sát thương", fmt(f.ad), plus(f.ad, base.ad)), stat("Sức mạnh phép", fmt(f.ap), plus(f.ap, base.ap)),
        stat("Giáp", fmt(f.armor), plus(f.armor, base.armor)), stat("Kháng phép", fmt(f.mr), plus(f.mr, base.mr)),
        stat("Tốc đánh", as.toFixed(2), plus(as, base.as)), stat("Chí mạng", `${Math.round(f.crit * 100)}%`, plus(f.crit, base.crit, true))),
      h("div", { class: "tf-spell" },
        h("div", { class: "hd" }, h("span", { class: "ic" }, spellIcon(u.id)), h("b", null, u.spell.name),
          h("span", { class: `tag ${u.spell.trueDmg ? "t" : u.spell.physical ? "p" : "m"}` }, u.spell.trueDmg ? "Chuẩn" : u.spell.physical ? "Vật lý" : "Phép"),
          u.spell.passive ? h("span", { class: "tag" }, "Nội tại") : h("span", { class: "tag mana" }, icon("drop"), ` ${u.stats.startMana}/${u.stats.mana}`)),
        h("p", null, spellText(u.spell.desc, star))),
      o.bonus && Object.keys(o.bonus).length ? h("div", { class: "tf-bonus" }, "Đã tích luỹ cả ván: ", Object.entries(o.bonus).map(([k, v]) => k === "ap" ? `+${Math.round(v)} sức mạnh phép` : k === "ad" ? `+${Math.round(v * 100)}% sát thương` : k === "hp" ? `+${Math.round(v * 100)}% máu tối đa` : k === "as" ? `+${Math.round(v * 100)}% tốc đánh` : `+${v} ${k}`).join(", ")) : null,
      h("p", { class: "lore" }, u.lore),
      (o.items ?? f.items).length ? h("div", { class: "tf-uitems" }, (o.items ?? f.items).map((i) => itemCard(i))) : null,
      o.sell ? h("button", { class: "tf-btn sell", type: "button", onclick: o.sell }, `Bán (+${o.items ? "" : ""}vàng)`) : null);
  }
  let closeSide: (() => void) | null = null;
  /** Bảng tướng ở mép trái (như TFT điện thoại). */
  /** Bảng bên phải. `live`: dựng lại nội dung mỗi 0,3 giây (bảng tướng trong trận: máu, năng lượng, tốc đánh cộng dồn…). */
  function openSide(content: HTMLElement, live?: () => HTMLElement | null) {
    closeSide?.();
    const panel = h("div", { class: "tf-side" }, content, h("button", { class: "tf-x", type: "button", onclick: () => close() }, icon("close")));
    ui.append(panel);
    let iv = 0;
    if (live) iv = window.setInterval(() => {
      const next = panel.isConnected ? live() : null;
      if (!next) { clearInterval(iv); return; }
      content.replaceWith(next); content = next;
    }, 300);
    const close = () => { clearInterval(iv); panel.remove(); if (closeSide === close) closeSide = null; view.selected = -1; };
    closeSide = close;
  }

  function openTrait(id: string) {
    const t = TRAITS[id];
    const us = arenaUnits().filter((u) => u.traits.includes(id)).sort((a, b) => a.cost - b.cost);
    popup(ui, h("div", { class: "tf-tcard" },
      h("h3", { style: `color:${t.color}` }, traitGlyph(t.id), ` ${t.name}`, h("small", null, t.group === "origin" ? " · Tộc" : " · Hệ")),
      h("p", null, traitDesc(t)),
      h("div", { class: "brk" }, t.breaks.map((b, i) => h("span", { class: TIER_CLS[Math.min(4, i + 1)] }, `(${b}) ${t.vals[i] < 1 ? Math.round(t.vals[i] * 1000) / 10 + "%" : t.vals[i]}`))),
      h("div", { class: "mem" }, us.map((u) => h("div", { class: `c${u.cost}` }, h("img", { src: view.portrait(u.id), alt: "" }), h("span", null, u.name))))));
  }

  // ---------------------------------------------------------- sảnh
  /** Rời sảnh: tắt máy quay cận tướng khoe, hiện lại thanh máu. */
  function leaveLobby() { view.showcase = null; el.classList.remove("lobby"); }
  function lobby() {
    mode = "lobby";
    playMusic("title");
    view.setBattle(null);
    view.hideCarousel();
    view.preview = false; view.focusMine = false;
    view.insets = { top: 0, bottom: 0 };
    view.setArena(arenaOf(save.arena));
    // một tướng 3 sao đứng khoe giữa sảnh (như linh thú ở sảnh TFT), máy quay cận vào
    const pool = arenaUnits().filter((u) => u.cost >= 4);
    const hero = pool[Math.floor(Math.random() * pool.length)];
    view.plan.mine = [{ uid: 1, unitId: hero.id, star: 3 as Star, items: [], x: 3, y: 5, bench: -1 }];
    view.plan.enemy = [];
    view.showcase = { x: 3, y: 5 };
    el.classList.add("lobby");
    fit();
    tick = (dt) => view.frame(dt);
    const r = save.rank;
    const saved = loadMatch(session);
    const lpPct = Math.min(100, (r.lp / POINTS_PER_DIV) * 100);
    const mi = (ic: string, title: string, sub: Node | string, onclick: () => void, extra?: Node) =>
      h("button", { class: "g-mi", type: "button", onclick }, h("span", { class: "ring" }, typeof ic === "string" && ic.length > 2 ? icon(ic) : ic),
        h("span", { class: "t" }, h("b", null, title), extra ?? null, h("small", null, sub)));
    const mini = (ic: string, label: string, onclick: () => void) => h("button", { class: "g-mini", type: "button", onclick }, h("span", { class: "ring" }, icon(ic)), h("small", null, label));
    ui.replaceChildren(h("div", { class: "g-lobby" },
      h("div", { class: "g-topbar" },
        h("button", { class: "g-back", type: "button", title: "Về menu chọn game", onclick: () => { leaveLobby(); hooks.leave(); } }, icon("back")),
        h("div", { class: "g-me" }, h("span", { class: "av" }, rankEmblem(r.step, 58)), h("div", null, h("b", null, session.username), h("small", null, rankName(r.step)))),
        h("div", { class: "g-logo g-sh" }, h("small", null, "Tactics"), h("b", null, "Fantasy")),
        h("div", { class: "g-gems", title: "Ngọc: thắng trận để nhận, dùng mua sân đấu" }, icon("gem"), h("b", null, String(save.gems)))),
      h("div", { class: "g-menu" },
        mi("crown", "XẾP HẠNG", `${rankName(r.step)} · ${r.lp}/${POINTS_PER_DIV}`, () => popup(ui, h("div", null, h("h3", null, "Xếp hạng"),
          h("p", null, `${rankName(r.step)} (bậc ${tierOf(r.step) + 1}/${TIERS}), ${r.lp}/${POINTS_PER_DIV} điểm.`),
          h("p", { class: "muted" }, `${save.played} trận · top 1: ${save.top1} lần · top 4: ${save.top4} lần. Lọt top 4 được cộng điểm, hạng thấp bị trừ.`))),
          h("i", { class: "bar" }, h("i", { style: `width:${lpPct}%` }))),
        mi("store", "CỬA HÀNG SÂN", `${save.arenas.length}/${ARENAS.length} sân · đang dùng ${arenaOf(save.arena).name}`, openArenas),
        mi("book", "BỘ SƯU TẬP", "60 tướng, chiêu và chỉ số", openCollection),
        h("div", { class: "g-minis" }, mini("hex", "Tộc hệ", openTraits), mini("sword", "Trang bị", openItems), mini("gem", "Lõi", openAugments), mini("scroll", "Cách chơi", openRules), mini("sound", "Âm thanh", () => popup(ui, soundPanel())), mini("gear", "Đồ hoạ", () => openGfx(ui)))),
      h("div", { class: "g-playbox" },
        saved ? h("div", { class: "g-resume g-sh" }, `Trận đang dở · vòng ${M.roundLabel(saved)} · máu ${Math.max(0, M.human(saved).hp)}`,
          h("button", { type: "button", onclick: async () => { if (await confirmBox("Bỏ trận", "Bỏ trận đang dở sẽ tính là hạng 8. Chắc chứ?", "Bỏ trận")) { leaveLobby(); finishMatch(saved, 8); } } }, "Bỏ trận")) : null,
        h("div", { class: "row" },
          h("button", { class: `g-mode ${save.timer ? "on" : ""}`, type: "button", title: "Giới hạn thời gian mỗi vòng", onclick: () => { save.timer = !save.timer; storeSave(session, save); lobby(); } },
            h("span", { class: "ring" }, icon("clock")), h("small", null, save.timer ? "CÓ GIỜ" : "KHÔNG GIỜ")),
          h("button", { class: "g-play", type: "button", onclick: () => { leaveLobby(); if (saved) runMatch(saved); else startMatch(); } }, h("span", null, saved ? "TIẾP TỤC" : "CHƠI"))))));
  }

  /** Cửa hàng sân: danh sách dưới đáy, bấm sân nào thì sân đó dựng ngay phía sau để xem thử. */
  function openArenas() {
    leaveLobby();
    mode = "lobby";
    let tier: ArenaTier | 0 = 0;
    let pick: ArenaTheme = arenaOf(save.arena);
    view.plan.enemy = [];
    const panel = h("div", { class: "tf-ashop" });
    const back = () => { view.preview = false; view.setArena(arenaOf(save.arena)); lobby(); };
    view.preview = true; view.insets = { top: 0, bottom: 0 }; fit();
    const render = () => {
      view.setArena(pick);
      const owned = (a: ArenaTheme) => save.arenas.includes(a.id);
      const list = ARENAS.filter((a) => !tier || a.tier === tier);
      const price = arenaPrice(pick), have = owned(pick), using = save.arena === pick.id;
      const act = using ? h("button", { class: "tf-btn", type: "button", disabled: true }, "Đang dùng")
        : have ? h("button", { class: "tf-btn gold", type: "button", onclick: () => { save.arena = pick.id; storeSave(session, save); sfx("click"); render(); } }, "Dùng sân này")
        : h("button", { class: "tf-btn gold", type: "button", disabled: save.gems < price, onclick: async () => {
          if (!(await confirmBox("Mua sân", `Mua ${pick.name} với giá ${price} Ngọc?`, "Mua"))) return;
          save.gems -= price; save.arenas.push(pick.id); save.arena = pick.id; storeSave(session, save); sfx("victory"); toast(`Đã mua ${pick.name}`); render();
        } }, save.gems < price ? [`Thiếu ${price - save.gems} `, icon("gem")] : ["Mua ", icon("gem"), ` ${price}`]);
      panel.replaceChildren(
        h("div", { class: "head" },
          h("button", { class: "tf-icon-btn", type: "button", title: "Về sảnh", onclick: back }, "←"),
          h("b", null, "Sân đấu"),
          h("span", { class: "tf-gems" }, icon("gem"), " ", h("b", null, String(save.gems)))),
        h("div", { class: "info" },
          h("div", null, h("span", { class: `tier t${pick.tier}` }, TIER_NAME[pick.tier]), h("b", null, ` ${pick.name}`), h("p", null, pick.desc)),
          act),
        h("div", { class: "tf-tabs" }, ([0, 1, 2, 3, 4, 5] as (ArenaTier | 0)[]).map((t) => h("button", { class: tier === t ? "on" : "", type: "button", onclick: () => { tier = t; render(); } }, t ? [`${TIER_NAME[t as ArenaTier]} · ${arenaPrice({ ...pick, id: "", tier: t as ArenaTier })} `, icon("gem")] : `Tất cả (${save.arenas.length}/${ARENAS.length})`))),
        h("div", { class: "alist" }, list.map((a) => h("button", {
          class: `tf-acard t${a.tier} ${a.id === pick.id ? "on" : ""} ${owned(a) ? "own" : ""}`, type: "button",
          style: `--s0:${a.sky[0]};--s1:${a.sky[1]};--g:${a.grass[2]};--b:${a.board.pal[0]};--i:${a.board.inlay}`,
          onclick: () => { pick = a; render(); },
        }, h("span", { class: "sw" }, h("i")), h("b", null, a.name),
          h("small", null, save.arena === a.id ? "Đang dùng" : owned(a) ? "Đã có" : [icon("gem"), ` ${arenaPrice(a)}`])))));
      panel.querySelector(".alist .on")?.scrollIntoView({ block: "nearest", inline: "nearest" });
      // máy quay đóng khung sân vào phần trống phía trên khung cửa hàng
      requestAnimationFrame(() => { view.insets = { top: 0, bottom: Math.max(0, panel.getBoundingClientRect().height - 40) }; fit(); });
    };
    ui.replaceChildren(panel);
    render();
  }

  function openCollection() {
    let cost = 0;
    const body = h("div", { class: "tf-coll" });
    const render = () => {
      const list = arenaUnits().filter((u) => !cost || u.cost === cost).sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name));
      body.replaceChildren(
        h("div", { class: "tf-tabs" }, [0, 1, 2, 3, 4, 5].map((c) => h("button", { class: cost === c ? "on" : "", type: "button", onclick: () => { cost = c; render(); } }, c ? `${c} vàng` : "Tất cả"))),
        h("div", { class: "tf-grid" }, list.map((u) => h("button", { class: `tf-cell c${u.cost}`, type: "button", onclick: () => popup(ui, unitCard(u.id), "wide") },
          h("img", { src: view.portrait(u.id), alt: "" }), h("b", null, u.name), h("small", { class: "trg" }, u.traits.map((t) => traitGlyph(t)))))));
    };
    render();
    popup(ui, h("div", null, h("h3", null, "Bộ sưu tập tướng (60)"), body), "wide");
  }
  function openTraits() {
    popup(ui, h("div", null, h("h3", null, "Tộc hệ"),
      h("div", { class: "tf-tlist" }, Object.values(TRAITS).map((t) => h("button", { class: "tf-trow", type: "button", style: `--c:${t.color}`, onclick: () => openTrait(t.id) },
        h("span", { class: "hex" }, traitGlyph(t.id)), h("div", null, h("b", null, t.name), h("small", null, ` ${t.group === "origin" ? "Tộc" : "Hệ"} · ${t.breaks.join(" / ")}`), h("p", null, traitDesc(t))))))), "wide");
  }
  /** Bảng ghép đồ kiểu TFT: hàng × cột là mảnh, ô giữa là món ghép được. */
  function openItems() {
    const comps = COMPONENTS.map((c) => c.id);
    const grid = h("div", { class: "tf-recipes", style: `grid-template-columns:repeat(${comps.length + 1},minmax(0,1fr))` });
    grid.append(h("span"));
    // mảnh ở hàng / cột tiêu đề cũng chạm được: xem mảnh đó ghép với gì ra gì
    const head = (c: string) => h("button", { class: "tf-rcell hd", type: "button", title: ITEMS[c].name, onclick: () => popup(ui, itemCard(c)) }, itemImg(c, "tf-item-img sm"));
    for (const c of comps) grid.append(head(c));
    for (const a of comps) {
      grid.append(head(a));
      for (const b of comps) {
        const id = combine(a, b);
        const cell = id ? h("button", { class: "tf-rcell", type: "button", title: ITEMS[id].name, onclick: () => popup(ui, itemCard(id)) }, itemImg(id, "tf-item-img")) : h("span");
        grid.append(cell);
      }
    }
    popup(ui, h("div", null, h("h3", null, "Trang bị"), h("p", { class: "muted" }, "Hai mảnh ghép thành một món. Chạm vào món để xem tác dụng, chạm vào mảnh để xem nó ghép được những gì."), h("div", { class: "scroll" }, grid)), "wide");
  }
  function openAugments() {
    popup(ui, h("div", null, h("h3", null, `Lõi (${AUGMENTS.length})`), h("p", { class: "muted" }, "Chọn 1 trong 3 Lõi ở vòng 2-1, 3-2 và 4-2. Mỗi lựa chọn được đổi 1 lần."),
      [1, 2, 3].map((tier) => h("div", null, h("h4", { class: `tier t${tier}` }, ["", "Bạc", "Vàng", "Lăng Kính"][tier]),
        h("div", { class: "tf-auglist" }, AUGMENTS.filter((a) => a.tier === tier).map((a) => h("div", { class: `tf-aug-mini t${tier}` }, h("span", { class: "agl" }, augIcon(a)), h("div", null, h("b", null, a.name), h("p", null, a.desc)))))))), "wide");
  }
  function openRules() {
    popup(ui, h("div", { class: "tf-rules" }, h("h3", null, "Cách chơi"), ...[
      "8 người chơi (bạn và 7 máy) dùng chung một bể tướng: mua tướng, xếp đội hình rồi để tướng tự đánh. Thua thì mất máu; người trụ lại cuối cùng thắng.",
      "Mỗi giai đoạn gồm các vòng Giao Đấu, Đánh Quái (rơi trang bị, vàng) và Chợ Tướng (máu thấp chọn trước). Vòng 2-1, 3-2, 4-2 chọn một Lõi.",
      "Thu nhập mỗi vòng: 5 vàng + lãi (1 vàng mỗi 10 vàng đang giữ, tối đa 5) + thưởng chuỗi thắng / thua. Làm mới cửa hàng 2 vàng, mua 4 kinh nghiệm 4 vàng.",
      "Ba tướng giống nhau cùng sao ghép thành một tướng sao cao hơn. Tướng đắt có chiêu mạnh hơn; tướng 4–5 vàng 3 sao cực mạnh.",
      "Hai mảnh trang bị ghép thành một món. Kéo trang bị vào tướng, hoặc kéo mảnh vào mảnh khác để ghép trước. Mỗi tướng mang tối đa 3 món.",
      "Đủ số tướng khác nhau cùng tộc / hệ thì kích hoạt sức mạnh (xem dải bên trái). Kéo tướng vào cửa hàng để bán.",
    ].map((t) => h("p", null, t))), "wide");
  }

  // ---------------------------------------------------------- vào / kết thúc trận
  function startMatch() {
    const m = M.newMatch({ deck: M.fullDeck(), name: session.username, icon: "🙂", rankStep: save.rank.step, seed: (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0 });
    storeMatch(session, m);
    runMatch(m);
  }
  function finishMatch(m: M.MatchState, forcePlace?: number) {
    if (forcePlace) M.human(m).place = forcePlace;
    if (m.phase !== "end") M.finishWithoutHuman(m);
    const place = M.human(m).place || 1;
    const change = applyResult(save.rank, place);
    save.rank = change.after;
    save.played++;
    if (place === 1) save.top1++;
    if (place <= 4) save.top4++;
    gemsWon = GEM_REWARD[place] ?? 0;
    save.gems += gemsWon;
    storeSave(session, save);
    storeMatch(session, null);
    showEnd(m, change);
  }
  let gemsWon = 0;
  function showEnd(m: M.MatchState, change: ReturnType<typeof applyResult>) {
    leaveLobby();
    mode = "end";
    const s = M.summary(m);
    sfx(s.place <= 4 ? "victory" : "defeat");
    view.setBattle(null);
    view.hideCarousel();
    view.plan.mine = s.board.map((o, i) => ({ uid: 900 + i, unitId: o.unitId, star: o.star, items: o.items, x: o.x, y: o.y, bench: -1 }));
    view.focusMine = false; view.insets = { top: 0, bottom: 0 }; fit();
    tick = (dt) => view.frame(dt);
    const st = s.stats;
    const ord = ["", "1st", "2nd", "3rd"];
    const nth = (n: number) => `${n}${ord[n] ? "" : ""}`;
    const boards = new Map(m.players.map((p) => [p.id, M.onBoard(p).sort((a, c) => c.star - a.star || arenaUnit(c.unitId)!.cost - arenaUnit(a.unitId)!.cost)]));
    // dọn sạch sân: tướng của mình lẫn đội địch đang soi (trước đây đội địch còn đứng lại trên sân)
    view.plan.mine = []; view.plan.enemy = [];
    ui.replaceChildren(h("div", { class: "g-end" },
      h("div", { class: "list" }, s.standings.map((p) => h("div", { class: `r p${p.place} ${p.cpu ? "" : "me"}` },
        h("span", { class: "pl" }, h("b", null, nth(p.place))),
        h("span", { class: "av" }, avatarImg(p)),
        h("span", { class: "nm" }, p.name),
        h("span", { class: "team" }, Array.from({ length: 10 }, (_, i) => {
          const u = (boards.get(p.id) ?? [])[i];
          return u ? h("span", { class: `c c${arenaUnit(u.unitId)!.cost}` }, h("i", { class: `st s${u.star}` }, Array.from({ length: u.star }, () => icon("star"))), h("img", { src: view.portrait(u.unitId), alt: "", title: arenaUnit(u.unitId)!.name })) : h("span", { class: "c e" });
        }))))),
      h("div", { class: "side" },
        h("div", { class: "big" }, `HẠNG ${s.place}`),
        h("div", { class: "msg" }, s.place === 1 ? "Vô địch!" : s.place <= 4 ? "Lọt top 4" : "Lần sau sẽ tốt hơn"),
        h("div", { class: "rk" }, rankEmblem(change.after.step, 34), " ", rankName(change.after.step), h("span", { class: change.delta >= 0 ? "good" : "bad" }, ` ${change.delta >= 0 ? "+" : ""}${change.delta}`)),
        change.promoted ? h("div", { class: "good" }, "Thăng hạng!") : change.demoted ? h("div", { class: "bad" }, "Rớt hạng") : null,
        h("div", { class: "gm" }, icon("gem"), ` +${gemsWon} Ngọc`),
        h("div", { class: "stats" }, ([["Trụ tới vòng", s.rounds], ["Thắng / thua", `${st.wins} / ${st.losses}`], ["Sát thương lên người chơi", st.dealt], ["Vàng kiếm được", st.goldEarned]] as [string, string | number][]).map(([k, v]) => h("div", null, h("span", null, k), h("b", null, String(v)))))),
      h("button", { class: "g-x", type: "button", title: "Về sảnh", onclick: lobby }, icon("close")),
      h("button", { class: "g-play", type: "button", onclick: () => { leaveLobby(); startMatch(); } }, h("span", null, "CHƠI LẠI"))));
  }

  // ---------------------------------------------------------- một trận
  function runMatch(m: M.MatchState) {
    leaveLobby();
    mode = "match";
    view.setArena(arenaOf(save.arena));
    playMusic("battle");
    const me = () => M.human(m);
    let battle: ArenaBattle | null = null;
    let lastBattle: ArenaBattle | null = null;
    let finishing = false;
    let acc = 0;
    let planT = 0; // giây còn lại của vòng chuẩn bị
    let shopOpen = true;
    /** Đang sang xem bàn cờ nhà người chơi nào (null = nhà mình). */
    let scout: number | null = null;
    const scoutBar = h("button", { class: "g-scout hidden", type: "button", onclick: () => { scout = null; sfx("close"); refresh(); } });
    let carouselPick = false;
    let carouselQueue: number[] = [];
    let carouselT = 0;
    let augHidden = false;
    let selItem = -1;
    let dmgOpen = false;
    let dmgTab: "dealt" | "taken" | "healed" = "dealt";
    /** Bảng sát thương đang xem đội nào: 0 đội mình, 1 đội địch. */
    let dmgSide: 0 | 1 = 0;

    // ----- khung giao diện (bố cục kiểu TFT điện thoại: không phủ khung lên sân, nút tròn ở bốn góc)
    let leftMode: "traits" | "items" = "traits";
    const tl = h("div", { class: "g-tl" });
    const top = h("div", { class: "g-track" });
    const tr = h("div", { class: "g-tr" });
    const left = h("div", { class: "g-left" });
    const itemsCol = h("div", { class: "g-items" });
    const players = h("div", { class: "g-players" });
    const xpBox = h("div", { class: "g-xp" });
    const xpLbl = h("span", { class: "lbl g-sh" }), xpLv = h("span", { class: "lv" });
    xpBox.append(h("i", { class: "ring" }), xpLbl, xpLv);
    let prevLevel = 0, prevGold = -1;
    const prevTier = new Map<string, number>(), prevHp = new Map<number, number>();
    let prevShopSig = "", boughtJustNow = false;
    /** Gắn lớp hoạt cảnh tạm thời (chạy lại được khi gọi liên tiếp). */
    const pulse = (el: Element, cls: string, ms: number) => { el.classList.remove(cls); void (el as HTMLElement).offsetWidth; el.classList.add(cls); setTimeout(() => el.classList.remove(cls), ms); };
    /** Số chạy từ giá trị cũ tới mới. */
    const countTo = (el: HTMLElement, from: number, to: number) => {
      if (from < 0 || from === to) { el.textContent = String(to); return; }
      const t0 = performance.now(), D = 380;
      // ô số vừa tạo, chưa gắn vào màn hình: đợi khung sau mới kiểm tra isConnected (trước đây dừng ngay ở số cũ → vàng không cập nhật)
      el.textContent = String(from);
      const step = () => {
        const k = Math.min(1, (performance.now() - t0) / D);
        el.textContent = String(Math.round(from + (to - from) * (1 - (1 - k) ** 3)));
        if (k < 1 && (el.isConnected || performance.now() - t0 < 100)) requestAnimationFrame(step); else el.textContent = String(to);
      };
      requestAnimationFrame(step);
    };
    const goldBox = h("div", { class: "g-gold" });
    const rollBtn = h("button", { class: "g-orb rollb", type: "button" });
    const shop = h("div", { class: "g-shop" });
    const sellL = h("div", { class: "g-sell l hidden" }), sellR = h("div", { class: "g-sell r hidden" });
    const banner = h("div", { class: "tf-banner hidden" });
    const overlay = h("div", { class: "tf-overlay" });
    const dmg = h("div", { class: "tf-dmg hidden" });
    const cap = h("div", { class: "g-cap" });
    rollBtn.addEventListener("click", () => act(M.reroll(m, me()), "click"));
    ui.replaceChildren(cap, left, itemsCol, players, top, tl, tr, xpBox, goldBox, rollBtn, shop, sellL, sellR, dmg, banner, scoutBar, overlay);

    const setInsets = () => {
      // cửa hàng mở ở trên cùng (phủ lên nửa sân đối thủ, như TFT); dưới đáy chỉ có hai nút tròn ở góc → sân gần như kín màn hình
      const k = Number(getComputedStyle(el).getPropertyValue("--k")) || 1;
      // máy quay giữ nguyên khung cả sân dù cửa hàng đóng / mở (trước đây mở cửa hàng là máy quay cận vào nửa sân mình
      // → đầu mỗi vòng cửa hàng tự mở, sân bị zoom lên giật cục)
      view.focusMine = false;
      view.insets = { top: 100 * k, bottom: 10 * k, side: 235 * k };
      fit();
    };

    function openMenu() {
      const close = popup(ui, h("div", { class: "tf-menu-pop" }, h("h3", null, "Tạm dừng"),
        h("button", { class: "tf-btn", type: "button", onclick: () => { close(); openRules(); } }, "Cách chơi"),
        h("button", { class: "tf-btn", type: "button", onclick: () => { close(); openItems(); } }, "Bảng ghép đồ"),
        h("button", { class: "tf-btn", type: "button", onclick: () => { close(); popup(ui, soundPanel()); } }, "Âm thanh / Nhạc"),
        h("button", { class: "tf-btn", type: "button", onclick: () => { close(); openGfx(ui); } }, "Đồ hoạ"),
        h("button", { class: "tf-btn", type: "button", onclick: () => { close(); save.timer = !save.timer; storeSave(session, save); refresh(); } }, save.timer ? "Tắt giới hạn thời gian" : "Bật giới hạn thời gian"),
        h("button", { class: "tf-btn", type: "button", onclick: () => { close(); stop(); lobby(); } }, "Về sảnh (giữ trận)"),
        h("button", { class: "tf-btn danger", type: "button", onclick: async () => { close(); if (await confirmBox("Rời trận", "Rời trận sẽ tính là hạng 8.", "Rời trận")) { stop(); finishMatch(m, 8); } } }, "Rời trận")));
    }
    const stop = () => { battle = null; view.setBattle(null); };
    if (import.meta.env.DEV) Object.assign((window as unknown as Record<string, Record<string, unknown>>).__tf, { m, refresh: () => refresh(), startFight: () => startFight(), pickAt: (x: number, y: number) => pickCarousel(x, y),
      setShop: (o: boolean) => { shopOpen = o; if (o) dmgOpen = false; refresh(); }, view,
      /** (thử) tua nhanh tới vòng có nhãn `label` hoặc tới lúc chọn Lõi. */
      ff: (label?: string) => {
        for (let g = 0; g < 80 && m.phase !== "end"; g++) {
          if (!label && m.phase === "augment") break;
          if (label && M.roundLabel(m) === label && (m.phase === "plan" || m.phase === "augment" || m.phase === "carousel")) break;
          if (m.phase === "carousel") M.pickCarousel(m, m.carousel!.findIndex((c) => c.takenBy === null));
          else if (m.phase === "plan" || m.phase === "augment") { M.cpuPlan(m, me()); M.ready(m); }
          else if (m.phase === "combat") M.resolveCombat(m);
          else M.nextRound(m);
        }
        snapStars(); afterChange();
      } });

    // ----- vẽ lại giao diện
    let lastShopShown = false;
    const isPlanning = () => (m.phase === "plan" || m.phase === "augment") && !battle;
    /** Mua bán ở cửa hàng: lúc chuẩn bị và cả lúc đang đánh (tướng mua vào hàng chờ, như TFT). */
    const canShop = () => isPlanning() || (!!battle && battle.winner === null);
    const shopShown = () => shopOpen && canShop() && !(m.phase === "augment" && !augHidden);
    function refresh() {
      const p = me();
      if (dmgOpen && shopShown()) dmgOpen = false;
      const planning = isPlanning();
      // sang nhà khác xem: bày đội hình của họ lên sân (chỉ xem, không kéo thả được)
      const host = scout !== null && !battle ? m.players.find((x) => x.id === scout && !x.place) : undefined;
      if (!host) scout = null;
      const src = host ?? p, off = host ? 100000 * (host.id + 1) : 0;
      view.plan.mine = src.units.map((u) => ({ uid: u.uid + off, unitId: u.unitId, star: u.star, items: u.items, x: u.x, y: u.y, bench: u.bench }));
      scoutBar.classList.toggle("hidden", !host);
      if (host) scoutBar.replaceChildren(h("span", null, "Đang xem nhà "), h("b", null, host.name), h("small", null, " · bấm để về nhà"));
      view.plan.enemy = [];
      view.orbs = host ? [] : (p.orbs ?? []).map((o) => ({ id: o.id, tier: o.tier, x: o.x, y: o.y }));
      view.prewarm(p.shop.filter((x): x is string => !!x));
      renderTop();
      renderCorners();
      renderLeft();
      renderPlayers();
      renderShop(canShop());
      const onB = M.onBoard(p).length, capN = M.boardSize(p);
      cap.className = `g-cap ${onB < capN ? "warn" : ""}`;
      cap.replaceChildren(icon("helmet"), `${onB}/${capN}`);
      cap.hidden = !planning || shopShown() || m.phase === "carousel";
      if (shopShown() !== lastShopShown) { lastShopShown = shopShown(); requestAnimationFrame(setInsets); }
      renderDmg();
    }
    function renderTop() {
      const n = M.roundsIn(m.stage);
      const rounds = Array.from({ length: n }, (_, i) => {
        const k = M.roundKind(m.stage, i + 1);
        return h("span", { class: `${i + 1 === m.round ? "now" : i + 1 < m.round ? "done" : ""}`, title: KIND_NAME[k] }, icon(KIND_ICON[k]));
      });
      const timer = battle ? Math.floor(battle.time) : Math.ceil(planT);
      const showT = battle || (save.timer && m.phase === "plan");
      const pct = battle ? Math.min(100, (battle.time / 45) * 100) : showT ? (planT / planMax()) * 100 : 0;
      top.hidden = shopShown();
      // đang đánh: thu gọn thanh vòng, chỉ còn đồng hồ
      top.classList.toggle("fight", !!battle);
      top.replaceChildren();
      append(top, [
        h("div", { class: "g-banner" },
          h("b", { class: "st" }, M.roundLabel(m)),
          h("div", { class: "g-rounds" }, rounds),
          h("div", { class: `g-clock ${!battle && planT <= 5 && showT ? "warn" : ""}` }, icon("clock"), showT ? String(timer) : "–")),
        h("div", { class: "g-tbar" }, h("i", { style: `width:${pct}%` })),
        isPlanning() && m.phase === "plan" ? h("button", { class: "g-ready", type: "button", onclick: tryReady }, "Sẵn sàng") : null]);
      const bar = shop.querySelector(".tbar i") as HTMLElement | null;
      if (bar) bar.style.width = `${pct}%`;
    }
    const planMax = () => (m.stage === 1 ? 20 : M.currentKind(m) === "pve" ? 25 : 32);

    function renderCorners() {
      const p = me();
      // trên trái: chuyển Tộc hệ / Trang bị, số trang bị đang có
      const nItems = p.items.length;
      tl.replaceChildren(h("div", { class: "g-pill" },
        h("button", { class: leftMode === "traits" && !shopShown() ? "on" : "", type: "button", title: "Tộc hệ", onclick: () => { leftMode = "traits"; shopOpen = false; refresh(); } }, icon("hex")),
        h("button", { class: leftMode === "items" || shopShown() ? "on" : "", type: "button", title: "Trang bị", onclick: () => { leftMode = "items"; refresh(); } }, icon("bag")),
        nItems ? h("span", { class: "g-badge" }, String(nItems)) : null));
      // trên phải
      tr.replaceChildren(
        h("button", { class: `g-rbtn ${dmgOpen ? "on" : ""}`, type: "button", title: "Thống kê sát thương", onclick: () => { dmgOpen = !dmgOpen; if (dmgOpen && shopOpen) { shopOpen = false; refresh(); } renderDmg(); renderCorners(); } }, icon("chart")),
        h("button", { class: "g-rbtn", type: "button", title: "Tạm dừng", onclick: openMenu }, icon("gear")));
      // dưới trái: Mua KN
      const need = M.XP_NEXT[p.level] || 0;
      const xpBtn = h("button", { class: "g-orb xpb", type: "button", disabled: !canShop() || p.level >= M.MAX_LEVEL, onclick: () => act(M.buyXp(m, p), "coin") },
        h("b", null, "Mua KN"), h("span", { class: "pr" }, icon("coin"), String(M.xpCost(p))));
      // vòng KN giữ nguyên phần tử để chạy mượt (CSS @property --xp); lên cấp thì loé sáng
      xpBox.style.setProperty("--xp", String(need ? (p.xp / need) * 100 : 100));
      xpLbl.textContent = need ? `${p.xp}/${need}` : "MAX";
      xpLv.textContent = String(p.level);
      xpBtn.classList.add("xpb2");
      xpBox.querySelector(".g-orb.xpb")?.remove();
      xpBox.insertBefore(xpBtn, xpLv);
      if (prevLevel && p.level > prevLevel) { pulse(xpBox, "lvup", 900); sfx("levelup"); }
      prevLevel = p.level;
      // dưới phải: vàng (chạm để mở / đóng cửa hàng), chuỗi thắng / thua, đồng lãi
      const interest = M.interestOf(p);
      const goldNum = h("b", null, String(p.gold));
      if (prevGold >= 0 && prevGold !== p.gold) { countTo(goldNum, prevGold, p.gold); requestAnimationFrame(() => pulse(goldBox, p.gold > prevGoldShown ? "gain" : "spend", 450)); }
      const prevGoldShown = prevGold;
      prevGold = p.gold;
      const goldBtn = h("button", { class: "g-orb goldb", type: "button", title: "Cửa hàng", onclick: () => { if (!canShop()) { openIncome(); return; } shopOpen = !shopOpen; if (shopOpen) dmgOpen = false; sfx(shopOpen ? "open" : "close"); refresh(); } },
        h("span", { class: "bag" }, icon("bag")), goldNum,
        h("span", { class: "pips" }, Array.from({ length: 5 }, (_, i) => h("i", { class: i < interest ? "on" : "" }))));
      goldBox.replaceChildren();
      append(goldBox, [
        Math.abs(p.streak) >= 1 ? h("span", { class: `g-streak ${p.streak < 0 ? "lose" : ""}`, onclick: openIncome }, icon(p.streak > 0 ? "fire" : "snow"), String(Math.abs(p.streak))) : null,
        goldBtn]);
      // Làm mới (chỉ khi cửa hàng mở)
      rollBtn.hidden = !shopShown();
      rollBtn.disabled = !canShop();
      rollBtn.replaceChildren(h("b", null, "Làm mới"), h("span", { class: "pr" }, p.freeRollsLeft > 0 ? `Miễn phí ×${p.freeRollsLeft}` : [icon("coin"), String(M.REROLL_COST)]));
    }

    function renderLeft() {
      const showItems = shopShown() || leftMode === "items";
      left.hidden = showItems;
      itemsCol.hidden = !showItems;
      if (showItems) renderItems(); else renderTraits();
    }
    function renderTraits() {
      const counts = M.boardTraits(me());
      for (const id of [...prevTier.keys()]) if (!(id in counts)) prevTier.delete(id);
      const rows = Object.entries(counts).map(([id, n]) => ({ id, n, tier: traitTier(id, n) }))
        .sort((a, b) => b.tier - a.tier || b.n - a.n || a.id.localeCompare(b.id));
      left.replaceChildren(...rows.map((r) => {
        const t = TRAITS[r.id];
        const next = t.breaks.find((b) => b > r.n) ?? t.breaks[t.breaks.length - 1];
        const tierN = r.tier + 1 >= t.breaks.length && r.tier >= 0 ? 3 : r.tier + 1;
        const was = prevTier.get(r.id) ?? -1;
        prevTier.set(r.id, r.tier);
        return h("button", { class: `g-trait g-sh ${r.tier >= 0 ? `on ${TIER_CLS[Math.min(4, tierN)]}` : ""} ${r.tier > was ? "pop" : ""}`, type: "button", onclick: () => openTrait(r.id) },
          h("span", { class: "hx" }, h("span", null, traitGlyph(r.id))),
          h("span", { class: "t" }, h("b", null, t.name), h("span", null, String(r.n), h("i", null, ` / ${next}`))));
      }));
    }
    function renderPlayers() {
      players.hidden = shopShown() || dmgOpen;
      const opp = (() => { const f = m.fights.find((x) => x.a === 0 || x.b === 0); return f ? (f.a === 0 ? f.b : f.a) : -1; })();
      const list = [...m.players].sort((a, b) => (a.place && b.place ? a.place - b.place : a.place ? 1 : b.place ? -1 : b.hp - a.hp));
      players.replaceChildren(...list.map((p) => {
        // mất máu: hàng rung + loé đỏ + số "−X" bay lên (như TFT sau mỗi trận thua)
        const was = prevHp.get(p.id), lost = was !== undefined ? was - p.hp : 0;
        prevHp.set(p.id, p.hp);
        const go = () => { if (battle || p.place) return; scout = p.id === me().id || scout === p.id ? null : p.id; sfx(scout === null ? "close" : "open"); refresh(); };
        return h("div", { class: `g-pl g-sh ${p.cpu ? "" : "me"} ${p.place ? "dead" : ""} ${battle && p.id === opp ? "opp" : ""} ${lost > 0 ? "hurt" : ""} ${scout === p.id ? "scout" : ""}`, title: p.cpu ? `${p.name} · độ khó ${p.diff ?? "?"} / 100 · bấm để xem bàn cờ` : p.name, onclick: go },
          h("div", { class: "t" }, h("span", null, p.name), h("b", null, p.place ? `#${p.place}` : String(Math.max(0, p.hp)))),
          h("span", { class: "av", style: `--hp:${Math.max(0, Math.min(100, p.hp))}` }, h("span", null, avatarImg(p))),
          lost > 0 ? h("span", { class: "dmgf" }, `−${lost}`) : null);
      }));
    }
    function renderItems() {
      const p = me();
      const slots: { it: string; i: number; n: number }[] = [];
      p.items.forEach((it, i) => { const same = isTool(it) ? slots.find((x) => x.it === it) : undefined; if (same) same.n++; else slots.push({ it, i, n: 1 }); });
      // tối đa 2 cột, chỉ cao tới phía trên vòng Mua KN (trước đây nhiều đồ là đè lên nút KN);
      // nhiều đồ quá thì thu nhỏ ô lại cho vừa (thêm cột thì chui dưới bảng cửa hàng)
      const k = Number(getComputedStyle(el).getPropertyValue("--k")) || 1;
      const room = xpBox.getBoundingClientRect().top - 44 * k - itemsCol.getBoundingClientRect().top;
      const cols = slots.length <= 5 ? 1 : 2, rows = Math.max(1, Math.ceil(slots.length / cols)), gap = 14 * k;
      const size = room > 0 ? Math.max(44 * k, Math.min(96 * k, (room + gap) / rows - gap)) : 96 * k;
      itemsCol.className = "g-items";
      itemsCol.style.setProperty("--is", `${size.toFixed(1)}px`);
      itemsCol.style.gridTemplateColumns = `repeat(${cols}, var(--is))`;
      itemsCol.replaceChildren(...slots.map(({ it, i, n }) => {
        const b = h("button", { class: `g-ibtn ${isComponent(it) ? "comp" : isTool(it) ? "tool" : "done"} ${selItem === i ? "sel" : ""}`, type: "button", "data-i": String(i) }, itemImg(it), n > 1 ? h("span", { class: "n" }, `×${n}`) : null);
        bindItem(b, i);
        return b;
      }));
    }
    function renderShop(planning: boolean) {
      const p = me();
      shop.hidden = !shopShown();
      if (shop.hidden) return;
      const cards = p.shop.map((id, s) => {
        if (!id) return h("div", { class: "g-card empty" });
        const u = arenaUnit(id)!;
        const up = M.starAfterBuying(p, id, p.shop.filter((x) => x === id).length);
        const card = h("button", { class: `g-card c${u.cost} ${up ? "up" : ""} ${p.gold < u.cost ? "poor" : ""}`, type: "button", disabled: !planning },
          h("img", { class: "art", src: view.portrait(id, true), alt: "", draggable: false }),
          h("i", { class: "fade" }),
          h("div", { class: "trs" }, u.traits.map((t) => h("span", null, h("i", null, traitGlyph(t)), TRAITS[t].name))),
          h("div", { class: "foot" }, h("b", null, u.name), h("span", null, icon("coin"), String(u.cost))),
          up ? h("div", { class: "up", style: `color:${STAR_COL[up]}` }, Array.from({ length: up }, () => icon("star"))) : null);
        card.addEventListener("click", () => {
          const from = card.getBoundingClientRect(), before = new Set(p.units.map((o) => o.uid));
          const err = M.buy(m, p, s);
          boughtJustNow = !err;
          act(err, "coin");
          if (err) { pulse(card, "deny", 350); return; }
          // tướng mới bay từ thẻ xuống ô hàng chờ (ghép sao thì bay vào tướng được nâng)
          const nu = p.units.find((o) => !before.has(o.uid)) ?? p.units.find((o) => o.unitId === id);
          if (!nu) return;
          const to = view.slotScreen(nu), cv = view.cv.getBoundingClientRect();
          const g = h("img", { class: "g-fly", src: view.portrait(id, true), alt: "" });
          g.style.left = `${from.left + from.width / 2}px`; g.style.top = `${from.top + from.height / 2}px`; g.style.width = `${from.width * 0.7}px`;
          document.body.append(g);
          g.animate([{ transform: "translate(-50%,-50%) scale(1)", opacity: 1 },
            { transform: `translate(calc(-50% + ${cv.left + to.x - from.left - from.width / 2}px), calc(-50% + ${cv.top + to.y - from.top - from.height / 2}px)) scale(.25)`, opacity: .2 }],
            { duration: 520, easing: "cubic-bezier(.4,0,.6,1)" }).onfinish = () => g.remove();
        });
        card.addEventListener("contextmenu", (e) => { e.preventDefault(); popup(ui, unitCard(id), "wide"); });
        card.append(h("span", { class: "info", onclick: (e: Event) => { e.stopPropagation(); popup(ui, unitCard(id), "wide"); } }, icon("info")));
        return card;
      });
      // cửa hàng đổi (làm mới / vòng mới): thẻ lật vào lần lượt
      const sig = p.shop.map((x) => x ?? "-").join(",") + `|${M.roundLabel(m)}`;
      const fresh = sig !== prevShopSig && p.shop.some(Boolean) && !boughtJustNow;
      prevShopSig = sig; boughtJustNow = false;
      if (fresh) cards.forEach((c, i) => { c.classList.add("enter"); c.style.animationDelay = `${i * 55}ms`; });
      const odds = M.ODDS[p.level];
      shop.replaceChildren(
        h("div", { class: "tbar" }, h("i")),
        h("div", { class: "g-cards" }, cards),
        h("div", { class: "g-shopbar" },
          h("div", { class: "g-odds g-sh", title: "Tỉ lệ ra tướng theo giá ở cấp hiện tại" }, odds.map((o, i) => h("span", { style: `color:${COST_COL[i + 1]}` }, h("i"), `${o}%`))),
          h("button", { class: `g-rbtn ${p.locked ? "on" : ""}`, type: "button", disabled: !planning, title: p.locked ? "Mở khoá cửa hàng" : "Khoá cửa hàng", onclick: () => { M.toggleLock(m, p); refresh(); } }, icon(p.locked ? "lock" : "unlock")),
          h("button", { class: "g-rbtn", type: "button", title: "Đóng cửa hàng", onclick: () => { shopOpen = false; refresh(); } }, icon("close"))));
      renderTop();
    }

    function act(err: string | null, sound: string) {
      if (err) { toast(err, "bad"); sfx("fail"); }
      else {
        sfx(sound);
        // ghép sao: hiệu ứng trên sân
        for (const u of me().units) { const was = starsBefore.get(u.uid); if (was !== undefined && u.star > was) { view.starUp(u.uid, u.star); sfx(u.star >= 3 ? "revive" : "enhance"); } }
      }
      snapStars();
      storeMatch(session, m);
      refresh();
    }
    const starsBefore = new Map<number, number>();
    const snapStars = () => { starsBefore.clear(); for (const u of me().units) starsBefore.set(u.uid, u.star); };
    snapStars();

    /** Bấm vào quả cầu chiến lợi phẩm: nhặt về. */
    function pickOrb(id: number) {
      const o = M.collectOrb(m, me(), id);
      view.pickOrb(id);
      if (!o) return;
      sfx(o.tier === 2 ? "good" : "coin");
      toast(o.gold ? `+${o.gold} vàng` : o.item ? `Nhận ${ITEMS[o.item]?.name ?? "trang bị"}` : `Nhận tướng ${arenaUnit(o.unit!)?.name ?? ""}`, "good", 1400);
      storeMatch(session, m);
      refresh();
    }
    function openIncome() {
      const p = me();
      const inc = M.roundIncome(m, p, true);
      popup(ui, h("div", { class: "tf-income" }, h("h3", null, "Thu nhập vòng sau"),
        h("div", null, h("span", null, "Cơ bản"), h("b", null, `+${inc.base}`)),
        h("div", null, h("span", null, `Lãi (1 mỗi 10 vàng, tối đa ${p.interestCap})`), h("b", null, `+${inc.interest}`)),
        h("div", null, h("span", null, p.streak > 0 ? `Chuỗi thắng ${p.streak}` : p.streak < 0 ? `Chuỗi thua ${-p.streak}` : "Chuỗi thắng / thua"), h("b", null, `+${inc.streak}`)),
        inc.extra ? h("div", null, h("span", null, "Lõi"), h("b", null, `+${inc.extra}`)) : null,
        h("div", { class: "tot" }, h("span", null, "Tổng"), h("b", null, `+${inc.total}`)),
        h("p", { class: "muted" }, "Thắng giao đấu được thêm 1 vàng.")));
    }

    // ----- tướng trên sân: chạm, kéo thả, bán
    let press: { uid: number; x: number; y: number; t: number } | null = null;
    const cvRect = () => view.cv.getBoundingClientRect();
    view.cv.addEventListener("pointerdown", (e) => {
      const r = cvRect(), px = e.clientX - r.left, py = e.clientY - r.top;
      if (m.phase === "carousel") { pickCarousel(px, py); return; }
      if (battle) {
        const f = view.fighterAt(px, py);
        const b = battle;
        const card = () => (f && battle === b ? unitCard(f.unit.id, f.star, { now: f, live: b, base: M.bareFighter(f.unit.id, f.star) }) : null);
        if (f) openSide(card()!, card);
        return;
      }
      if (scout !== null) return; // đang xem nhà người khác: chỉ xem
      const oid = view.orbAt(px, py);
      if (oid !== null) { pickOrb(oid); return; }
      const u = view.unitAt(px, py);
      if (!u) { closeSide?.(); return; }
      press = { uid: u.uid, x: px, y: py, t: performance.now() };
      view.cv.setPointerCapture(e.pointerId);
    });
    view.cv.addEventListener("pointermove", (e) => {
      if (!press) return;
      const r = cvRect(), px = e.clientX - r.left, py = e.clientY - r.top;
      if (!view.drag && Math.hypot(px - press.x, py - press.y) < 8) return;
      const planning = (m.phase === "plan" || m.phase === "augment") && !battle;
      if (!planning) return;
      view.drag = { uid: press.uid, px, py };
      const hx = view.hexAt(px, py);
      view.dropHex = hx && hx.y >= 4 ? hx : null;
      view.dropBench = view.dropHex ? -1 : view.benchAt(px, py);
      const over = overShop(e.clientX, e.clientY);
      const o = me().units.find((x) => x.uid === press!.uid);
      for (const z of [sellL, sellR]) {
        z.classList.remove("hidden");
        z.replaceChildren(icon("trash"), o ? `+${M.sellValue(o)}` : "");
        z.classList.toggle("on", over);
      }
    });
    // bán: thả vào HÀNG THẺ TƯỚNG (cửa hàng đang mở) hoặc vào thùng rác ở hai góc dưới
    const inRect = (el: Element | null, cx: number, cy: number) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && cx > r.left && cx < r.right && cy > r.top && cy < r.bottom; };
    const inCircle = (z: HTMLElement, cx: number, cy: number) => { const r = z.getBoundingClientRect(); if (!r.width) return false; const ox = z.classList.contains("l") ? r.left : r.right; return Math.hypot(cx - ox, cy - r.bottom) < r.width * 0.64; };
    const overShop = (cx: number, cy: number) => (!shop.hidden && inRect(shop.querySelector(".g-cards"), cx, cy)) || inCircle(sellL, cx, cy) || inCircle(sellR, cx, cy);
    view.cv.addEventListener("pointerup", (e) => {
      const pr = press;
      press = null;
      const sellDrop = !!view.drag && overShop(e.clientX, e.clientY);
      sellL.classList.add("hidden"); sellR.classList.add("hidden");
      if (!pr) return;
      const p = me();
      const o = p.units.find((x) => x.uid === pr.uid);
      if (!view.drag) {
        // chạm: bảng tướng
        if (o) {
          if (selItem >= 0) { giveItem(selItem, o.uid); return; }
          view.selected = o.uid;
          const pv = M.unitPreview(p, o.uid);
          openSide(unitCard(o.unitId, o.star, { now: pv?.now, base: pv?.base, items: o.items, bonus: o.bonus }));
        }
        return;
      }
      const dropHex = view.dropHex, dropBench = view.dropBench;
      view.drag = null; view.dropHex = null; view.dropBench = -1;
      if (!o) return;
      if (sellDrop) { act(M.sell(m, p, o.uid), "coin"); closeSide?.(); return; }
      if (dropHex) act(M.moveUnit(m, p, o.uid, dropHex), "click");
      else if (dropBench >= 0) act(M.moveUnit(m, p, o.uid, { bench: dropBench }), "click");
      else refresh();
    });

    // ----- trang bị: chạm để xem / chọn, kéo vào tướng hoặc vào mảnh khác
    function giveItem(i: number, uid: number) {
      const p = me();
      const it = p.items[i];
      const err = M.giveItem(m, p, i, uid);
      selItem = -1;
      if (!err && ITEMS[it]?.fx === "dup") toast("Đã sao chép tướng!", "good");
      act(err, "craft");
    }
    function bindItem(b: HTMLElement, i: number) {
      let start: { x: number; y: number } | null = null;
      let ghost: HTMLElement | null = null;
      // chặn kéo ảnh gốc của trình duyệt (máy tính): nó huỷ thao tác kéo của game (pointercancel)
      b.addEventListener("dragstart", (e) => e.preventDefault());
      b.querySelectorAll("img").forEach((im) => { im.draggable = false; });
      b.addEventListener("pointercancel", () => { ghost?.remove(); ghost = null; start = null; view.itemTarget = -1; });
      b.addEventListener("pointerdown", (e) => { e.preventDefault(); start = { x: e.clientX, y: e.clientY }; b.setPointerCapture(e.pointerId); });
      b.addEventListener("pointermove", (e) => {
        if (!start) return;
        if (!ghost && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 8) return;
        if (!ghost) { ghost = itemImg(me().items[i], "tf-item-img tf-ghost"); document.body.append(ghost); }
        ghost.style.left = `${e.clientX}px`; ghost.style.top = `${e.clientY}px`;
        const r = cvRect();
        view.itemTarget = view.unitAt(e.clientX - r.left, e.clientY - r.top)?.uid ?? -1;
      });
      b.addEventListener("pointerup", (e) => {
        const dragged = !!ghost;
        ghost?.remove(); ghost = null; start = null;
        view.itemTarget = -1;
        if (!dragged) {
          if (selItem === i) { selItem = -1; refresh(); popup(ui, itemCard(me().items[i], me().items.filter((_, j) => j !== i))); return; }
          selItem = i; refresh();
          toast(`${ITEMS[me().items[i]].name}: chạm vào tướng để gắn, chạm lần nữa để xem công thức ghép.`, "info", 1800);
          return;
        }
        const planning = (m.phase === "plan" || m.phase === "augment") && !battle;
        if (!planning) { toast("Chỉ gắn trang bị lúc chuẩn bị.", "bad"); return; }
        const r = cvRect();
        const u = view.unitAt(e.clientX - r.left, e.clientY - r.top);
        if (u) { giveItem(i, u.uid); return; }
        const other = (document.elementsFromPoint(e.clientX, e.clientY).find((x) => (x as HTMLElement).dataset?.i !== undefined && x !== b) as HTMLElement | undefined)?.dataset.i;
        if (other !== undefined) act(M.craft(m, me(), i, Number(other)), "craft");
      });
    }

    // ----- các pha
    let shownRound = "";
    function afterChange() {
      storeMatch(session, m);
      refresh();
      overlay.replaceChildren();
      if (m.phase === "augment") openAugment();
      else if (m.phase === "carousel") startCarousel();
      else if (m.phase === "end") { finishMatch(m); return; }
      else if (m.phase === "result") { M.nextRound(m); afterChange(); return; }
      else if (m.phase === "combat" && !battle) beginFight();
      if (m.phase === "plan" || m.phase === "augment") {
        if (shownRound !== M.roundLabel(m)) {
          shownRound = M.roundLabel(m);
          planT = planMax();
          const inc = me().lastIncome;
          if (inc && m.stage + m.round > 2) toast(`+${inc.total} vàng (${inc.base} cơ bản + ${inc.interest} lãi${inc.streak ? ` + ${inc.streak} chuỗi` : ""}${inc.extra ? ` + ${inc.extra} Lõi` : ""})`, "good");
          showBanner(`Vòng ${M.roundLabel(m)}`, KIND_NAME[M.currentKind(m)]);
          sfx("notify"); if (inc && inc.total > 0) setTimeout(() => sfx("coin"), 350);
          // vòng mới: mở cửa hàng lên ngay (trước đây đặt cờ mà không vẽ lại nên cửa hàng không hiện)
          shopOpen = true;
          dmgOpen = false; // cửa hàng và bảng sát thương không mở cùng lúc
          refresh();
          if (me().orbs?.length) setTimeout(() => alive && toast("Bấm vào các quả cầu trên sân để nhặt chiến lợi phẩm.", "info", 2600), 900);
        }
        view.hideCarousel();
      }
      setTimeout(setInsets, 0);
    }
    async function tryReady() {
      if (m.phase !== "plan") return;
      const p = me();
      const free = M.boardSize(p) - M.onBoard(p).length;
      if (free > 0 && M.onBench(p).length === 0 && !(await confirmBox("Sân còn trống", `Sân còn ${free} ô trống. Vẫn vào trận?`, "Vào trận"))) return;
      startFight();
    }
    function startFight() {
      if (m.phase !== "plan") return;
      closeSide?.();
      selItem = -1;
      M.ready(m);
      storeMatch(session, m);
      beginFight();
    }
    function beginFight() {
      scout = null;
      const f = m.fights.find((x) => x.a === 0 || x.b === 0);
      if (!f) { M.resolveCombat(m); afterChange(); return; }
      battle = M.makeBattle(m, f);
      finishing = false;
      acc = 0;
      shopOpen = false;
      view.setBattle(battle);
      sfx("charge");
      refresh();
      setTimeout(setInsets, 0);
      const opp = m.players[f.b];
      showBanner(f.pve ? "Đánh quái!" : `Giao đấu: ${opp.name}${f.ghost ? " (bóng)" : ""}`, "");
    }
    function endFight() {
      if (!alive || !battle) return;
      const hpBefore = me().hp, goldBefore = me().gold, itemsBefore = me().items.length;
      const f = m.fights.find((x) => x.a === 0);
      const b = battle;
      M.resolveCombat(m);
      const r = f?.result;
      lastBattle = b;
      if (r) {
        const won = r.winner === 0;
        const lost = hpBefore - me().hp;
        showBanner(won ? "Chiến thắng" : r.winner === -1 ? "Hoà" : "Thất bại", lost > 0 ? `−${lost} máu` : "");
        sfx(won ? "good" : "fail");
        if (won) view.celebrate(0);
      }
      const gg = me().gold - goldBefore, gi = me().items.length - itemsBefore;
      if (me().orbs?.length) sfx("coin");
      if (gg > 0 || gi > 0) toast(`Nhặt được ${[gg > 0 ? `${gg} vàng` : "", gi > 0 ? `${gi} trang bị` : ""].filter(Boolean).join(" và ")}`, "good");
      storeMatch(session, m);
      setTimeout(() => {
        if (!alive || mode !== "match") return;
        battle = null;
        view.setBattle(null);
        if (m.phase === "end") { finishMatch(m); return; }
        if (me().place) { showBanner(`Bị loại: hạng ${me().place}`, ""); setTimeout(() => alive && finishMatch(m), 1500); return; }
        M.nextRound(m);
        snapStars();
        afterChange();
      }, 1700);
    }
    function showBanner(text: string, sub: string) {
      banner.replaceChildren(h("b", null, text), sub ? h("small", null, sub) : "");
      banner.classList.remove("hidden");
      banner.style.animation = "none"; void banner.offsetWidth; banner.style.animation = "";
      clearTimeout((banner as unknown as { _t?: number })._t);
      (banner as unknown as { _t?: number })._t = window.setTimeout(() => banner.classList.add("hidden"), 1500);
    }

    // ----- Lõi
    function openAugment() {
      const p = me();
      if (!p.augmentOffer) { m.phase = "plan"; refresh(); return; }
      sfx("transition");
      const TIER = ["", "Bạc", "Vàng", "Lăng Kính"];
      const render = () => {
        const offer = p.augmentOffer ?? [];
        const t = m.augTier;
        overlay.replaceChildren(augHidden
          ? h("button", { class: "g-augshow", type: "button", onclick: () => { augHidden = false; render(); refresh(); } }, icon("gem"), h("span", null, "Chọn Lõi"))
          : h("div", { class: `g-augs t${t}` },
            h("div", { class: "hd g-sh" }, h("small", null, `Lõi ${TIER[t]}`), h("b", null, "CHỌN MỘT LÕI")),
            h("div", { class: "row" }, offer.map((id, slot) => {
              const a = AUGMENT_BY_ID[id];
              const used = p.augmentRerolled?.[slot];
              return h("div", { class: "slot" },
                h("button", { class: `g-aug t${a.tier}`, type: "button", onclick: () => { M.pickAugment(m, p, id); sfx("good"); augHidden = false; overlay.replaceChildren(); afterChange(); } },
                  h("span", { class: "gem" }, h("span", null, augIcon(a))),
                  h("b", null, a.name),
                  h("i", { class: "sep" }),
                  h("p", null, a.desc)),
                h("button", { class: "g-reroll", type: "button", disabled: used, title: used ? "Đã đổi" : "Đổi Lõi này (1 lần)",
                  onclick: () => { const err = M.rerollAugment(m, p, slot); if (err) toast(err, "bad"); else sfx("click"); storeMatch(session, m); render(); } }, icon("refresh")));
            })),
            h("button", { class: "g-hide", type: "button", onclick: () => { augHidden = true; render(); refresh(); } }, icon("arena"), "Xem sân")));
      };
      render();
    }

    // ----- Chợ Tướng
    function startCarousel() {
      const c = m.carousel!;
      // máy đứng trước bạn đã chọn sẵn trong dữ liệu: hiện lại lần lượt cho có nhịp
      const ahead = M.carouselAhead(m);
      carouselQueue = ahead.map((pid) => c.findIndex((s) => s.takenBy === pid)).filter((i) => i >= 0);
      const shownTaken = c.map((s, i) => (s.takenBy !== null && !carouselQueue.includes(i) ? s.takenBy : null));
      view.showCarousel(c.map((s, i) => ({ ...s, takenBy: shownTaken[i] })));
      carouselT = 0.8;
      carouselWall = performance.now();
      carouselPick = false;
      carouselAheadIds = ahead;
      renderCarouselMsg();
    }
    let carouselWall = performance.now();
    let carouselAheadIds: number[] = [];
    /** Băng Chợ Tướng: thứ tự chọn (máu thấp chọn trước), người đang chọn sáng lên, tới lượt mình thì nhắc chạm. */
    function renderCarouselMsg() {
      const done = carouselAheadIds.length - carouselQueue.length;
      const order = [...carouselAheadIds, 0];
      overlay.replaceChildren(h("div", { class: "g-carousel" },
        h("div", { class: "hd g-sh" }, icon("wheel"), h("b", null, "CHỢ TƯỚNG")),
        h("div", { class: "order" }, order.map((pid, i) => {
          const pl = m.players[pid];
          const st = i < done ? "done" : i === done ? "now" : "";
          return h("span", { class: `who ${st} ${pid === 0 ? "me" : ""}`, title: pl.name }, h("span", { class: "av" }, h("span", null, avatarImg(pl))), h("small", null, pid === 0 ? "Bạn" : String(Math.max(0, pl.hp))));
        })),
        h("div", { class: "tip g-sh" }, carouselQueue.length ? `${m.players[carouselAheadIds[done]]?.name ?? ""} đang chọn… (máu thấp chọn trước)` : "Tới lượt bạn: chạm vào một tướng để lấy tướng và trang bị đi kèm")));
    }
    function carouselTick() {
      // đồng hồ thật (không phụ thuộc tốc độ khung hình)
      const now = performance.now(), dt = (now - carouselWall) / 1000;
      carouselWall = now;
      if (carouselQueue.length) {
        carouselT -= Math.min(0.5, dt);
        if (carouselT <= 0) {
          const i = carouselQueue.shift()!;
          const taken = m.carousel!.map((s, k) => (k === i || (s.takenBy !== null && !carouselQueue.includes(k)) ? s.takenBy : null));
          view.updateCarousel(taken);
          carouselT = 0.7;
          renderCarouselMsg();
        }
      } else carouselPick = true;
    }
    function pickCarousel(px: number, py: number) {
      if (!carouselPick) { toast("Chờ tới lượt bạn chọn.", "info", 1200); return; }
      const i = view.carouselAt(px, py);
      if (i < 0) return;
      const slot = m.carousel![i];
      const u = arenaUnit(slot.unitId)!;
      const err = M.pickCarousel(m, i);
      if (err) { toast(err, "bad"); return; }
      sfx("pickup");
      toast(`Bạn nhận ${u.name} và ${ITEMS[slot.item].name}`, "good");
      view.hideCarousel();
      snapStars();
      afterChange();
    }

    // ----- thống kê sát thương
    function renderDmg() {
      // cửa hàng đang hiện thì bảng sát thương tắt (hai bảng không bao giờ đè lên nhau)
      if (dmgOpen && shopShown()) dmgOpen = false;
      dmg.classList.toggle("hidden", !dmgOpen);
      players.hidden = shopShown() || dmgOpen;
      if (!dmgOpen) return;
      const b = battle ?? lastBattle;
      if (!b) { dmg.replaceChildren(h("div", { class: "muted" }, "Chưa có trận nào.")); return; }
      const val = (f: Fighter) => (dmgTab === "dealt" ? f.dealt : dmgTab === "taken" ? f.taken : f.healed + f.shielded);
      const list = b.fighters.filter((f) => f.side === dmgSide && !f.decoy).sort((a, c) => val(c) - val(a));
      const max = Math.max(1, ...list.map(val));
      // thanh chia màu theo loại: vật lý cam, phép xanh, chuẩn trắng; hồi máu xanh lá, khiên xám bạc
      const segs = (f: Fighter): [number, string][] => {
        if (dmgTab === "healed") return [[f.healed, "heal"], [f.shielded, "shield"]];
        const k = dmgTab === "dealt" ? f.dealtK : f.takenK;
        return [[k[0], "phys"], [k[1], "magic"], [k[2], "true"]];
      };
      const TABS = [["dealt", "sword", "Sát thương gây ra"], ["taken", "shield", "Sát thương nhận vào"], ["healed", "heart", "Hồi máu / khiên"]] as const;
      dmg.replaceChildren(
        h("div", { class: "hd" }, TABS.find((t) => t[0] === dmgTab)![2],
          h("span", { class: "side" }, ([[0, "Đội mình"], [1, "Đội địch"]] as const).map(([k, n]) => h("button", { class: dmgSide === k ? "on" : "", type: "button", onclick: () => { dmgSide = k; renderDmg(); } }, n)))),
        ...list.map((f) => h("div", { class: `row ${f.alive ? "" : "dead"} ${dmgTab}` }, h("img", { src: view.portrait(f.unit.id), alt: "", title: f.unit.name }),
          h("div", { class: "v" }, h("b", null, fmt(val(f))), h("div", { class: "bar" }, segs(f).map(([n, c]) => (n > 0 ? h("i", { class: c, style: `width:${(n / max) * 100}%` }) : null)))))),
        dmgTab !== "healed" ? h("div", { class: "lg" }, h("span", { class: "phys" }, "Vật lý"), h("span", { class: "magic" }, "Phép"), h("span", { class: "true" }, "Chuẩn"))
          : h("div", { class: "lg" }, h("span", { class: "heal" }, "Hồi máu"), h("span", { class: "shield" }, "Khiên")),
        h("div", { class: "tabs" }, TABS.map(([k, ic, n]) => h("button", { class: dmgTab === k ? "on" : "", type: "button", title: n, onclick: () => { dmgTab = k; renderDmg(); } }, icon(ic)))));
    }

    // ----- vòng lặp
    let hudT = 0;
    tick = (dt) => {
      if (m.phase === "carousel" && view.inCarousel) { carouselTick(); view.frameCarousel(dt); return; }
      if (battle && battle.winner === null && view.introT <= 0) {
        acc += dt;
        try {
          while (acc >= DT && battle.winner === null) { battle.step(); acc -= DT; view.takeEvents(); }
        } catch (e) {
          // lỗi trong luật trận: không để trận treo mãi — báo lỗi, xử hoà cho ván chạy tiếp
          view.oops("trận", e);
          acc = 0;
          battle.winner = -1;
        }
        view.alpha = acc / DT;
      }
      if (battle && battle.winner !== null && !finishing) { finishing = true; view.takeEvents(); setTimeout(endFight, 900); }
      if (!battle && m.phase === "plan" && save.timer) {
        const was = Math.ceil(planT);
        planT -= dt;
        if (Math.ceil(planT) < was && was <= 5 && planT > 0) sfx("blip", String(was <= 2 ? 660 : 440));
        if (planT <= 0) { planT = 0; startFight(); }
      }
      hudT += dt;
      if (hudT > 0.25) { hudT = 0; renderTop(); if (dmgOpen && battle) renderDmg(); }
      view.frame(dt);
    };
    afterChange();
    if (m.phase === "combat" && !battle) beginFight();
  }

  lobby();
  return {
    destroy() {
      alive = false;
      ro.disconnect();
      view.dispose();
      el.remove();
    },
  };
}
