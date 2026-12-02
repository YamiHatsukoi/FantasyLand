/**
 * Tactics Fantasy: các màn hình. Sảnh (rank, tìm trận, bộ sưu tập), trận đấu với giao diện kiểu
 * TFT bản điện thoại (vòng / giờ ở trên, tộc hệ bên trái, người chơi bên phải, cửa hàng + cấp +
 * vàng ở dưới, trang bị ở mép trái), Lõi, Chợ Tướng xoay vòng, bảng tướng, màn kết thúc.
 * Rank và trận đang dở lưu trên máy này theo tài khoản.
 */
import type { Screen } from "../app";
import { playMusic } from "../audio/music";
import { sfx } from "../audio/sfx";
import type { Session } from "../net/api";
import { confirmBox, h, toast } from "../ui/dom";
import { ARENAS, DEFAULT_ARENA, GEM_REWARD, TIER_NAME, arenaOf, arenaPrice, type ArenaTheme, type ArenaTier } from "./engine/arenas";
import { AUGMENT_BY_ID, AUGMENTS } from "./engine/augments";
import { DT, type ArenaBattle, type Fighter } from "./engine/combat";
import { COMPONENTS, ITEMS, combine, isComponent, isTool, itemStatText } from "./engine/items";
import * as M from "./engine/match";
import { POINTS_PER_DIV, TIERS, applyResult, newRank, rankIcon, rankName, tierOf, type RankState } from "./engine/rank";
import { starValues } from "./engine/spells";
import { TRAITS, traitDesc, traitTier } from "./engine/traits";
import type { Star } from "./engine/types";
import { arenaUnit, arenaUnits } from "./engine/units";
import { arenaItemURL } from "./itemIcons";
import { COST_COL, STAR_COL, TacticsView } from "./three/view";
import "./style.css";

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
const KIND_ICON: Record<M.RoundKind, string> = { carousel: "🎠", pve: "👾", pvp: "⚔️" };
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
function itemCard(id: string): HTMLElement {
  const it = ITEMS[id];
  const st = itemStatText(id);
  return h("div", { class: "tf-icard" },
    h("div", { class: "hd" }, itemImg(id, "tf-item-img big"), h("div", null, h("b", null, it.name), it.parts ? h("div", { class: "rc" }, itemImg(it.parts[0], "tf-item-img sm"), "+", itemImg(it.parts[1], "tf-item-img sm")) : null)),
    st ? h("div", { class: "st" }, st) : null,
    it.component ? null : h("p", null, it.desc));
}
/** Hiệu ứng đẩy lên thẻ nổi giữa màn hình, chạm ra ngoài để đóng. */
function popup(host: HTMLElement, content: Node, cls = ""): () => void {
  const back = h("div", { class: "tf-pop-back" });
  const box = h("div", { class: `tf-pop ${cls}` }, content, h("button", { class: "tf-x", type: "button", onclick: () => close() }, "✕"));
  back.addEventListener("pointerdown", (e) => { if (e.target === back) close(); });
  back.append(box);
  host.append(back);
  const close = () => back.remove();
  return close;
}

// =====================================================================
export interface TacticsHooks { leave: () => void }

export function mountTactics(root: HTMLElement, session: Session, hooks: TacticsHooks): Screen {
  const el = h("div", { class: "tf-screen" });
  root.append(el);
  const stage = h("div", { class: "tf-stage" });
  const ui = h("div", { class: "tf-ui" });
  el.append(stage, ui);
  const view = new TacticsView(stage);
  if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__tf = { view, M, ARENAS, arenaOf, openArenas: () => openArenas() };
  let save = loadSave(session);
  let alive = true;
  let mode: "lobby" | "match" | "end" = "lobby";
  let tick: (dt: number) => void = () => undefined;

  const fit = () => view.resize(stage.clientWidth, stage.clientHeight);
  const ro = new ResizeObserver(fit);
  ro.observe(stage);

  let last = performance.now();
  const loop = (now: number) => {
    if (!alive) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    tick(dt);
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
          h("div", { class: "nm" }, h("span", { class: "stars", style: `color:${STAR_COL[star]}` }, "★".repeat(star)), " ", u.name),
          h("div", { class: "sub" }, h("span", { class: "cost", style: `background:${COST_COL[u.cost]}` }, `${u.cost}`), ` ${ROLE[u.role]} · ${f.range > 1 ? `đánh xa ${f.range} ô` : "cận chiến"}`),
          h("div", { class: "tf-bar hp" }, h("i", { style: `width:${(Math.max(0, hp) / f.maxHp) * 100}%` }), h("span", null, `${fmt(hp)} / ${fmt(f.maxHp)}`)),
          h("div", { class: "tf-bar mp" }, h("i", { style: `width:${(f.mana / Math.max(1, f.maxMana)) * 100}%` }), h("span", null, `${fmt(f.mana)} / ${f.maxMana}`)),
          h("div", { class: "chips" }, u.traits.map((t) => h("button", { class: "tf-chip", type: "button", style: `--c:${TRAITS[t].color}`, onclick: () => openTrait(t) }, `${TRAITS[t].icon} ${TRAITS[t].name}`))))),
      h("div", { class: "tf-stats" },
        stat("Sát thương", fmt(f.ad), plus(f.ad, base.ad)), stat("Sức mạnh phép", fmt(f.ap), plus(f.ap, base.ap)),
        stat("Giáp", fmt(f.armor), plus(f.armor, base.armor)), stat("Kháng phép", fmt(f.mr), plus(f.mr, base.mr)),
        stat("Tốc đánh", as.toFixed(2), plus(as, base.as)), stat("Chí mạng", `${Math.round(f.crit * 100)}%`, plus(f.crit, base.crit, true))),
      h("div", { class: "tf-spell" },
        h("div", { class: "hd" }, h("span", { class: "ic" }, u.spell.icon), h("b", null, u.spell.name),
          h("span", { class: `tag ${u.spell.trueDmg ? "t" : u.spell.physical ? "p" : "m"}` }, u.spell.trueDmg ? "Chuẩn" : u.spell.physical ? "Vật lý" : "Phép"),
          u.spell.passive ? h("span", { class: "tag" }, "Nội tại") : h("span", { class: "tag mana" }, `💧 ${u.stats.startMana}/${u.stats.mana}`)),
        h("p", null, spellText(u.spell.desc, star))),
      o.bonus && Object.keys(o.bonus).length ? h("div", { class: "tf-bonus" }, "Đã tích luỹ cả ván: ", Object.entries(o.bonus).map(([k, v]) => k === "ap" ? `+${Math.round(v)} sức mạnh phép` : k === "ad" ? `+${Math.round(v * 100)}% sát thương` : k === "hp" ? `+${Math.round(v * 100)}% máu tối đa` : k === "as" ? `+${Math.round(v * 100)}% tốc đánh` : `+${v} ${k}`).join(", ")) : null,
      h("p", { class: "lore" }, u.lore),
      (o.items ?? f.items).length ? h("div", { class: "tf-uitems" }, (o.items ?? f.items).map((i) => itemCard(i))) : null,
      o.sell ? h("button", { class: "tf-btn sell", type: "button", onclick: o.sell }, `Bán (+${o.items ? "" : ""}vàng)`) : null);
  }
  let closeSide: (() => void) | null = null;
  /** Bảng tướng ở mép trái (như TFT điện thoại). */
  function openSide(content: HTMLElement) {
    closeSide?.();
    const panel = h("div", { class: "tf-side" }, content, h("button", { class: "tf-x", type: "button", onclick: () => close() }, "✕"));
    ui.append(panel);
    const close = () => { panel.remove(); if (closeSide === close) closeSide = null; view.selected = -1; };
    closeSide = close;
  }

  function openTrait(id: string) {
    const t = TRAITS[id];
    const us = arenaUnits().filter((u) => u.traits.includes(id)).sort((a, b) => a.cost - b.cost);
    popup(ui, h("div", { class: "tf-tcard" },
      h("h3", { style: `color:${t.color}` }, `${t.icon} ${t.name}`, h("small", null, t.group === "origin" ? " · Tộc" : " · Hệ")),
      h("p", null, traitDesc(t)),
      h("div", { class: "brk" }, t.breaks.map((b, i) => h("span", { class: TIER_CLS[Math.min(4, i + 1)] }, `(${b}) ${t.vals[i] < 1 ? Math.round(t.vals[i] * 1000) / 10 + "%" : t.vals[i]}`))),
      h("div", { class: "mem" }, us.map((u) => h("div", { class: `c${u.cost}` }, h("img", { src: view.portrait(u.id), alt: "" }), h("span", null, u.name))))));
  }

  // ---------------------------------------------------------- sảnh
  function lobby() {
    mode = "lobby";
    playMusic("title");
    view.insets = { top: 0, bottom: 0 };
    fit();
    view.setBattle(null);
    view.hideCarousel();
    view.preview = false; fit();
    view.setArena(arenaOf(save.arena));
    // vài tướng đứng khoe trên sân
    const show = [...arenaUnits()].sort(() => Math.random() - 0.5).slice(0, 8);
    view.plan.mine = show.map((u, i) => ({ uid: i + 1, unitId: u.id, star: (1 + (u.cost >= 4 ? 1 : 0)) as Star, items: [], x: [1, 3, 5, 2, 4, 0, 6, 3][i], y: [4, 4, 4, 5, 5, 6, 6, 6][i], bench: -1 }));
    view.plan.enemy = [];
    tick = (dt) => view.frame(dt);
    const r = save.rank;
    const saved = loadMatch(session);
    ui.replaceChildren(h("div", { class: "tf-lobby" },
      h("div", { class: "tf-lobby-top" },
        h("button", { class: "tf-icon-btn", type: "button", title: "Về menu chọn game", onclick: hooks.leave }, "←"),
        h("div", { class: "tf-logo" }, h("span", null, "Tactics"), h("b", null, "Fantasy"))),
      h("div", { class: "tf-lobby-card" },
        h("div", { class: "tf-rank" },
          h("div", { class: "ic" }, rankIcon(r.step)),
          h("div", { class: "grow" },
            h("div", { class: "nm" }, rankName(r.step)),
            h("div", { class: "tf-bar lp" }, h("i", { style: `width:${Math.min(100, r.lp)}%` }), h("span", null, `${r.lp} / ${POINTS_PER_DIV} điểm`)),
            h("div", { class: "sub" }, `Bậc ${tierOf(r.step) + 1}/${TIERS} · ${save.played} trận · top 1: ${save.top1} · top 4: ${save.top4}`),
            h("div", { class: "tf-gems" }, "💎 ", h("b", null, String(save.gems)), " Ngọc"))),
        saved
          ? h("div", { class: "tf-resume" },
            h("div", null, `Trận đang dở: vòng ${M.roundLabel(saved)}, máu ${Math.max(0, M.human(saved).hp)}`),
            h("button", { class: "tf-btn gold big", type: "button", onclick: () => runMatch(saved) }, "Tiếp tục trận"),
            h("button", { class: "tf-btn", type: "button", onclick: async () => { if (await confirmBox("Bỏ trận", "Bỏ trận đang dở sẽ tính là hạng 8. Chắc chứ?", "Bỏ trận")) finishMatch(saved, 8); } }, "Bỏ trận"))
          : h("button", { class: "tf-btn gold big", type: "button", onclick: startMatch }, "Tìm trận"),
        h("div", { class: "tf-lobby-menu" },
          h("button", { class: "tf-btn gold", type: "button", onclick: openArenas }, "Sân đấu"),
          h("button", { class: "tf-btn", type: "button", onclick: openCollection }, "Bộ sưu tập tướng"),
          h("button", { class: "tf-btn", type: "button", onclick: openTraits }, "Tộc hệ"),
          h("button", { class: "tf-btn", type: "button", onclick: openItems }, "Trang bị"),
          h("button", { class: "tf-btn", type: "button", onclick: openAugments }, "Lõi"),
          h("button", { class: "tf-btn", type: "button", onclick: openRules }, "Cách chơi")),
        h("label", { class: "tf-check" }, h("input", { type: "checkbox", checked: save.timer, onchange: (e: Event) => { save.timer = (e.target as HTMLInputElement).checked; storeSave(session, save); } }), " Giới hạn thời gian mỗi vòng (như TFT)"))));
  }

  /** Cửa hàng sân: danh sách dưới đáy, bấm sân nào thì sân đó dựng ngay phía sau để xem thử. */
  function openArenas() {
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
        } }, save.gems < price ? `Thiếu ${price - save.gems} 💎` : `Mua 💎 ${price}`);
      panel.replaceChildren(
        h("div", { class: "head" },
          h("button", { class: "tf-icon-btn", type: "button", title: "Về sảnh", onclick: back }, "←"),
          h("b", null, "Sân đấu"),
          h("span", { class: "tf-gems" }, "💎 ", h("b", null, String(save.gems)))),
        h("div", { class: "info" },
          h("div", null, h("span", { class: `tier t${pick.tier}` }, TIER_NAME[pick.tier]), h("b", null, ` ${pick.icon} ${pick.name}`), h("p", null, pick.desc)),
          act),
        h("div", { class: "tf-tabs" }, ([0, 1, 2, 3, 4, 5] as (ArenaTier | 0)[]).map((t) => h("button", { class: tier === t ? "on" : "", type: "button", onclick: () => { tier = t; render(); } }, t ? `${TIER_NAME[t as ArenaTier]} · ${arenaPrice({ ...pick, id: "", tier: t as ArenaTier })}💎` : `Tất cả (${save.arenas.length}/${ARENAS.length})`))),
        h("div", { class: "alist" }, list.map((a) => h("button", {
          class: `tf-acard t${a.tier} ${a.id === pick.id ? "on" : ""} ${owned(a) ? "own" : ""}`, type: "button",
          style: `--s0:${a.sky[0]};--s1:${a.sky[1]};--g:${a.grass[2]};--b:${a.board.pal[0]};--i:${a.board.inlay}`,
          onclick: () => { pick = a; render(); },
        }, h("span", { class: "sw" }, h("i"), h("span", null, a.icon)), h("b", null, a.name),
          h("small", null, save.arena === a.id ? "Đang dùng" : owned(a) ? "Đã có" : `💎 ${arenaPrice(a)}`)))));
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
          h("img", { src: view.portrait(u.id), alt: "" }), h("b", null, u.name), h("small", null, u.traits.map((t) => TRAITS[t].icon).join(" "))))));
    };
    render();
    popup(ui, h("div", null, h("h3", null, "Bộ sưu tập tướng (60)"), body), "wide");
  }
  function openTraits() {
    popup(ui, h("div", null, h("h3", null, "Tộc hệ"),
      h("div", { class: "tf-tlist" }, Object.values(TRAITS).map((t) => h("button", { class: "tf-trow", type: "button", style: `--c:${t.color}`, onclick: () => openTrait(t.id) },
        h("span", { class: "hex" }, t.icon), h("div", null, h("b", null, t.name), h("small", null, ` ${t.group === "origin" ? "Tộc" : "Hệ"} · ${t.breaks.join(" / ")}`), h("p", null, traitDesc(t))))))), "wide");
  }
  /** Bảng ghép đồ kiểu TFT: hàng × cột là mảnh, ô giữa là món ghép được. */
  function openItems() {
    const comps = COMPONENTS.map((c) => c.id);
    const grid = h("div", { class: "tf-recipes", style: `grid-template-columns:repeat(${comps.length + 1},minmax(0,1fr))` });
    grid.append(h("span"));
    for (const c of comps) grid.append(itemImg(c, "tf-item-img sm"));
    for (const a of comps) {
      grid.append(itemImg(a, "tf-item-img sm"));
      for (const b of comps) {
        const id = combine(a, b);
        const cell = id ? h("button", { class: "tf-rcell", type: "button", title: ITEMS[id].name, onclick: () => popup(ui, itemCard(id)) }, itemImg(id, "tf-item-img")) : h("span");
        grid.append(cell);
      }
    }
    popup(ui, h("div", null, h("h3", null, "Trang bị"), h("p", { class: "muted" }, "Hai mảnh ghép thành một món. Chạm vào món để xem tác dụng."), h("div", { class: "scroll" }, grid)), "wide");
  }
  function openAugments() {
    popup(ui, h("div", null, h("h3", null, `Lõi (${AUGMENTS.length})`), h("p", { class: "muted" }, "Chọn 1 trong 3 Lõi ở vòng 2-1, 3-2 và 4-2. Mỗi lựa chọn được đổi 1 lần."),
      [1, 2, 3].map((tier) => h("div", null, h("h4", { class: `tier t${tier}` }, ["", "Bạc", "Vàng", "Lăng Kính"][tier]),
        h("div", { class: "tf-auglist" }, AUGMENTS.filter((a) => a.tier === tier).map((a) => h("div", { class: `tf-aug-mini t${tier}` }, h("span", null, a.icon), h("div", null, h("b", null, a.name), h("p", null, a.desc)))))))), "wide");
  }
  function openRules() {
    popup(ui, h("div", { class: "tf-rules" }, h("h3", null, "Cách chơi"), ...[
      "8 người chơi (bạn và 7 máy) dùng chung một bể tướng: mua tướng, xếp đội hình rồi để tướng tự đánh. Thua thì mất máu; người trụ lại cuối cùng thắng.",
      "Mỗi giai đoạn gồm các vòng ⚔️ Giao Đấu, 👾 Đánh Quái (rơi trang bị, vàng) và 🎠 Chợ Tướng (máu thấp chọn trước). Vòng 2-1, 3-2, 4-2 chọn một Lõi.",
      "Thu nhập mỗi vòng: 5 vàng + lãi (1 vàng mỗi 10 vàng đang giữ, tối đa 5) + thưởng chuỗi thắng / thua. Làm mới cửa hàng 2 vàng, mua 4 kinh nghiệm 4 vàng.",
      "Ba tướng giống nhau cùng sao ghép thành một tướng sao cao hơn. Tướng đắt có chiêu mạnh hơn; tướng 4–5 vàng ★3 cực mạnh.",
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
    mode = "end";
    const s = M.summary(m);
    sfx(s.place <= 4 ? "victory" : "defeat");
    view.setBattle(null);
    view.hideCarousel();
    view.plan.mine = s.board.map((o, i) => ({ uid: 900 + i, unitId: o.unitId, star: o.star, items: o.items, x: o.x, y: o.y, bench: -1 }));
    view.insets = { top: 0, bottom: 0 }; fit();
    tick = (dt) => view.frame(dt);
    const st = s.stats;
    ui.replaceChildren(h("div", { class: "tf-end" },
      h("div", { class: `place p${s.place}` }, h("small", null, "Hạng"), String(s.place)),
      h("div", { class: "msg" }, s.place === 1 ? "Vô địch!" : s.place <= 4 ? "Lọt top 4" : "Lần sau sẽ tốt hơn"),
      h("div", { class: "tf-rank" }, h("div", { class: "ic" }, rankIcon(change.after.step)),
        h("div", { class: "grow" }, h("div", { class: "nm" }, rankName(change.after.step), h("span", { class: change.delta >= 0 ? "good" : "bad" }, ` ${change.delta >= 0 ? "+" : ""}${change.delta}`)),
          change.promoted ? h("div", { class: "good" }, "Thăng hạng!") : change.demoted ? h("div", { class: "bad" }, "Rớt hạng") : null,
          h("div", { class: "tf-bar lp" }, h("i", { style: `width:${change.after.lp}%` }), h("span", null, `${change.after.lp} / ${POINTS_PER_DIV}`)))),
      h("div", { class: "tf-gems big" }, "💎 ", h("b", null, `+${gemsWon}`), ` Ngọc (đang có ${save.gems}) · dùng để mua sân đấu`),
      h("div", { class: "tf-endstats" }, ([["Trụ tới vòng", s.rounds], ["Thắng / thua", `${st.wins} / ${st.losses}`], ["Chuỗi thắng dài nhất", st.bestStreak], ["Sát thương lên người chơi", st.dealt], ["Vàng kiếm được", st.goldEarned], ["Lượt làm mới", st.rolls]] as [string, string | number][]).map(([k, v]) => h("div", null, h("span", null, k), h("b", null, String(v))))),
      h("ol", { class: "tf-standings" }, s.standings.map((p) => h("li", { class: p.cpu ? "" : "me" }, `${p.icon} ${p.name}`))),
      h("button", { class: "tf-btn gold big", type: "button", onclick: lobby }, "Về sảnh")));
  }

  // ---------------------------------------------------------- một trận
  function runMatch(m: M.MatchState) {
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
    let carouselPick = false;
    let carouselQueue: number[] = [];
    let carouselT = 0;
    let augHidden = false;
    let selItem = -1;
    let dmgOpen = false;
    let dmgTab: "dealt" | "taken" | "healed" = "dealt";

    // ----- khung giao diện
    const top = h("div", { class: "tf-top" });
    const traits = h("div", { class: "tf-traits" });
    const players = h("div", { class: "tf-players" });
    const itemsCol = h("div", { class: "tf-items" });
    const shop = h("div", { class: "tf-shop" });
    const sellZone = h("div", { class: "tf-sell hidden" }, "Thả vào đây để bán");
    const banner = h("div", { class: "tf-banner hidden" });
    const overlay = h("div", { class: "tf-overlay" });
    const dmg = h("div", { class: "tf-dmg hidden" });
    const cap = h("div", { class: "tf-cap" });
    const menuBtn = h("button", { class: "tf-icon-btn tf-menu", type: "button", onclick: openMenu }, "☰");
    const dmgBtn = h("button", { class: "tf-icon-btn tf-dmgbtn", type: "button", title: "Thống kê sát thương", onclick: () => { dmgOpen = !dmgOpen; renderDmg(); } }, "📊");
    ui.replaceChildren(top, traits, players, itemsCol, cap, shop, sellZone, dmg, banner, overlay, menuBtn, dmgBtn);

    const setInsets = () => {
      const sh = shop.getBoundingClientRect().height || 0;
      const head = (shop.querySelector(".tf-shop-head") as HTMLElement | null)?.getBoundingClientRect().height ?? 34;
      // màn thấp (điện thoại ngang): cửa hàng phủ lên hàng chờ như TFT mobile, sân vẫn to
      const short = stage.clientHeight < 520;
      view.insets = { top: short ? 30 : 40, bottom: short ? head + 6 : Math.max(40, sh - 14) };
      fit();
    };

    function openMenu() {
      const close = popup(ui, h("div", { class: "tf-menu-pop" }, h("h3", null, "Tạm dừng"),
        h("button", { class: "tf-btn", type: "button", onclick: () => { close(); openRules(); } }, "Cách chơi"),
        h("button", { class: "tf-btn", type: "button", onclick: () => { close(); openItems(); } }, "Bảng ghép đồ"),
        h("button", { class: "tf-btn", type: "button", onclick: () => { close(); stop(); lobby(); } }, "Về sảnh (giữ trận)"),
        h("button", { class: "tf-btn danger", type: "button", onclick: async () => { close(); if (await confirmBox("Rời trận", "Rời trận sẽ tính là hạng 8.", "Rời trận")) { stop(); finishMatch(m, 8); } } }, "Rời trận")));
    }
    const stop = () => { battle = null; view.setBattle(null); };
    if (import.meta.env.DEV) Object.assign((window as unknown as Record<string, Record<string, unknown>>).__tf, { m, refresh: () => refresh(), startFight: () => startFight(), pickAt: (x: number, y: number) => pickCarousel(x, y),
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
    function refresh() {
      const p = me();
      const planning = (m.phase === "plan" || m.phase === "augment") && !battle;
      view.plan.mine = p.units.map((u) => ({ uid: u.uid, unitId: u.unitId, star: u.star, items: u.items, x: u.x, y: u.y, bench: u.bench }));
      view.plan.enemy = [];
      view.prewarm(p.shop.filter((x): x is string => !!x));
      renderTop();
      renderTraits();
      renderPlayers();
      renderItems();
      renderShop(planning);
      const onB = M.onBoard(p).length, capN = M.boardSize(p);
      cap.className = `tf-cap ${onB < capN && planning ? "warn" : ""}`;
      cap.textContent = battle ? "" : `${onB} / ${capN}`;
      cap.hidden = !!battle || m.phase === "carousel";
      if (dmgOpen) renderDmg();
    }
    function renderTop() {
      const n = M.roundsIn(m.stage);
      const rounds = Array.from({ length: n }, (_, i) => {
        const k = M.roundKind(m.stage, i + 1);
        return h("span", { class: `r ${i + 1 === m.round ? "now" : i + 1 < m.round ? "done" : ""} ${k}`, title: KIND_NAME[k] }, KIND_ICON[k]);
      });
      const timer = battle ? Math.floor(battle.time) : Math.ceil(planT);
      const showT = battle || (save.timer && m.phase === "plan");
      top.replaceChildren(
        h("div", { class: "lbl" }, M.roundLabel(m)),
        h("div", { class: "rounds" }, rounds),
        h("div", { class: `timer ${!battle && planT <= 5 && showT ? "warn" : ""}` }, showT ? String(timer) : "—"),
        h("div", { class: "tbar" }, h("i", { style: `width:${battle ? Math.min(100, (battle.time / 45) * 100) : showT ? (planT / planMax()) * 100 : 0}%` })));
    }
    const planMax = () => (m.stage === 1 ? 20 : M.currentKind(m) === "pve" ? 25 : 32);

    function renderTraits() {
      const counts = M.boardTraits(me());
      const rows = Object.entries(counts).map(([id, n]) => ({ id, n, tier: traitTier(id, n) }))
        .sort((a, b) => b.tier - a.tier || b.n - a.n || a.id.localeCompare(b.id));
      traits.replaceChildren(...rows.map((r) => {
        const t = TRAITS[r.id];
        const next = t.breaks.find((b) => b > r.n);
        const tierN = r.tier + 1 >= t.breaks.length && r.tier >= 0 ? 3 : r.tier + 1;
        return h("button", { class: `tf-trait ${r.tier >= 0 ? `on ${TIER_CLS[Math.min(4, tierN)]}` : ""}`, type: "button", onclick: () => openTrait(r.id) },
          h("span", { class: "hex" }, t.icon),
          h("span", { class: "n" }, String(r.n)),
          h("span", { class: "nm" }, t.name, h("small", null, t.breaks.map((b, i) => h("i", { class: r.n >= b ? (r.tier === i ? "cur" : "ok") : "" }, String(b))))),
          next && r.tier < 0 ? h("span", { class: "need" }, `${r.n}/${next}`) : null);
      }));
    }
    function renderPlayers() {
      const opp = (() => { const f = m.fights.find((x) => x.a === 0 || x.b === 0); return f ? (f.a === 0 ? f.b : f.a) : -1; })();
      const list = [...m.players].sort((a, b) => (a.place && b.place ? a.place - b.place : a.place ? 1 : b.place ? -1 : b.hp - a.hp));
      players.replaceChildren(...list.map((p) => h("div", { class: `tf-pl ${p.cpu ? "" : "me"} ${p.place ? "dead" : ""} ${battle && p.id === opp ? "opp" : ""}` },
        h("span", { class: "av", style: `--hp:${Math.max(0, Math.min(100, p.hp))}` }, h("span", null, p.icon)),
        h("div", { class: "grow" }, h("div", { class: "nm" }, p.name), h("div", { class: "hpb" }, h("i", { style: `width:${Math.max(0, Math.min(100, p.hp))}%` }))),
        h("b", { class: "hp" }, p.place ? `#${p.place}` : String(Math.max(0, p.hp))))));
    }
    function renderItems() {
      const p = me();
      const slots: { it: string; i: number; n: number }[] = [];
      p.items.forEach((it, i) => { const same = isTool(it) ? slots.find((x) => x.it === it) : undefined; if (same) same.n++; else slots.push({ it, i, n: 1 }); });
      itemsCol.replaceChildren(...slots.map(({ it, i, n }) => {
        const b = h("button", { class: `tf-ibtn ${isComponent(it) ? "comp" : isTool(it) ? "tool" : "done"} ${selItem === i ? "sel" : ""}`, type: "button", "data-i": String(i) }, itemImg(it), n > 1 ? h("span", { class: "n" }, `×${n}`) : null);
        bindItem(b, i);
        return b;
      }));
    }
    function renderShop(planning: boolean) {
      const p = me();
      const need = M.XP_NEXT[p.level] || 0;
      const cards = p.shop.map((id, s) => {
        if (!id) return h("div", { class: "tf-card empty" });
        const u = arenaUnit(id)!;
        const up = M.starAfterBuying(p, id, p.shop.filter((x) => x === id).length);
        const have = p.units.some((o) => o.unitId === id);
        const card = h("button", { class: `tf-card c${u.cost} ${up ? "up" : have ? "have" : ""} ${p.gold < u.cost ? "poor" : ""}`, type: "button", disabled: !planning },
          h("img", { class: "art", src: view.portrait(id, true), alt: "", draggable: false }),
          h("div", { class: "trs" }, u.traits.map((t) => h("span", null, h("i", { style: `--c:${TRAITS[t].color}` }, TRAITS[t].icon), TRAITS[t].name))),
          h("div", { class: "foot" }, h("b", null, u.name), h("span", { class: "cs" }, h("i", { class: "coin" }), `${u.cost}`)),
          up ? h("div", { class: "upst", style: `color:${STAR_COL[up]}` }, "★".repeat(up)) : null);
        card.addEventListener("click", () => act(M.buy(m, p, s), "coin"));
        card.addEventListener("contextmenu", (e) => { e.preventDefault(); popup(ui, unitCard(id), "wide"); });
        card.append(h("span", { class: "info", onclick: (e: Event) => { e.stopPropagation(); popup(ui, unitCard(id), "wide"); } }, "i"));
        return card;
      });
      const odds = M.ODDS[p.level];
      const interest = M.interestOf(p);
      shop.className = `tf-shop ${shopOpen && !battle && m.phase !== "carousel" ? "" : "mini"}`;
      const xpPct = need ? (p.xp / need) * 100 : 100;
      shop.replaceChildren(
        h("div", { class: "tf-shop-head" },
          h("div", { class: "odds", title: "Tỉ lệ ra tướng theo giá ở cấp hiện tại" }, odds.map((o, i) => h("span", { style: `color:${COST_COL[i + 1]}` }, h("i", { style: `background:${COST_COL[i + 1]}` }), `${o}%`))),
          h("button", { class: "gold", type: "button", onclick: openIncome, title: "Thu nhập mỗi vòng" },
            h("span", { class: "coin big" }), h("b", null, String(p.gold)),
            h("span", { class: "pips" }, Array.from({ length: 5 }, (_, i) => h("i", { class: i < interest ? "on" : "" }))),
            p.streak >= 2 || p.streak <= -2 ? h("small", { class: p.streak > 0 ? "win" : "lose" }, `${p.streak > 0 ? "🔥" : "❄️"}${Math.abs(p.streak)}`) : null),
          h("div", { class: "right" },
            h("button", { class: "toggle", type: "button", onclick: () => { shopOpen = !shopOpen; refresh(); setTimeout(setInsets, 0); } }, shopOpen && !battle ? "▾" : "Cửa hàng ▴"),
            planning ? h("button", { class: "ready", type: "button", onclick: tryReady }, "Sẵn sàng") : null)),
        h("div", { class: "tf-shop-row" },
          h("div", { class: "tf-lv", style: `--xp:${xpPct}`, title: need ? `${p.xp}/${need} kinh nghiệm` : "Cấp tối đa" }, h("b", null, String(p.level)), h("small", null, need ? `${p.xp}/${need}` : "MAX")),
          h("div", { class: "tf-shop-side" },
            h("button", { class: "tf-act xp", type: "button", disabled: !planning || p.level >= M.MAX_LEVEL, onclick: () => act(M.buyXp(m, p), "levelup") },
              h("span", { class: "ic" }, "⇈"), h("b", null, "Mua KN"), h("span", { class: "pr" }, h("i", { class: "coin" }), String(M.xpCost(p)))),
            h("button", { class: "tf-act roll", type: "button", disabled: !planning, onclick: () => act(M.reroll(m, p), "click") },
              h("span", { class: "ic" }, "↻"), h("b", null, "Làm mới"), h("span", { class: "pr" }, p.freeRollsLeft > 0 ? `Miễn phí ×${p.freeRollsLeft}` : h("span", null, h("i", { class: "coin" }), String(M.REROLL_COST))))),
          h("div", { class: "tf-cards" }, cards),
          h("button", { class: `tf-lock ${p.locked ? "on" : ""}`, type: "button", disabled: !planning, title: p.locked ? "Mở khoá cửa hàng" : "Khoá cửa hàng" }, p.locked ? "🔒" : "🔓")));
      shop.querySelector(".tf-lock")?.addEventListener("click", () => { M.toggleLock(m, p); refresh(); });
    }

    function act(err: string | null, sound: string) {
      if (err) { toast(err, "bad"); sfx("fail"); }
      else {
        sfx(sound);
        // ghép sao: hiệu ứng trên sân
        for (const u of me().units) { const was = starsBefore.get(u.uid); if (was !== undefined && u.star > was) view.starUp(u.uid, u.star); }
      }
      snapStars();
      storeMatch(session, m);
      refresh();
    }
    const starsBefore = new Map<number, number>();
    const snapStars = () => { starsBefore.clear(); for (const u of me().units) starsBefore.set(u.uid, u.star); };
    snapStars();

    function openIncome() {
      const p = me();
      const inc = M.roundIncome(m, p);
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
        if (f) openSide(unitCard(f.unit.id, f.star, { now: f, live: battle, base: M.bareFighter(f.unit.id, f.star) }));
        return;
      }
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
      sellZone.classList.remove("hidden");
      const o = me().units.find((x) => x.uid === press!.uid);
      sellZone.textContent = o ? `Bán ${arenaUnit(o.unitId)!.name}: +${M.sellValue(o)} vàng` : "";
      sellZone.classList.toggle("on", over);
    });
    // bán khi thả vào HÀNG THẺ TƯỚNG (lúc cửa hàng mở) hoặc vào ô "Thả vào đây để bán" — không lấy cả khung cửa hàng
    // (ở điện thoại khung cửa hàng phủ cả màn hình: lấy khung là kéo đổi chỗ cũng bị bán)
    const inRect = (el: Element | null, cx: number, cy: number) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && cx > r.left && cx < r.right && cy > r.top && cy < r.bottom; };
    const overShop = (cx: number, cy: number) => (!shop.classList.contains("mini") && inRect(shop.querySelector(".tf-shop-row"), cx, cy)) || (!sellZone.classList.contains("hidden") && inRect(sellZone, cx, cy));
    view.cv.addEventListener("pointerup", (e) => {
      const pr = press;
      press = null;
      const sellDrop = !!view.drag && overShop(e.clientX, e.clientY);
      sellZone.classList.add("hidden");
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
      b.addEventListener("pointerdown", (e) => { start = { x: e.clientX, y: e.clientY }; b.setPointerCapture(e.pointerId); });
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
          if (selItem === i) { selItem = -1; refresh(); popup(ui, itemCard(me().items[i])); return; }
          selItem = i; refresh();
          toast(`${ITEMS[me().items[i]].name}: chạm vào tướng để gắn, chạm lần nữa để xem.`, "info", 1800);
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
          shopOpen = true;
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
      const f = m.fights.find((x) => x.a === 0 || x.b === 0);
      if (!f) { M.resolveCombat(m); afterChange(); return; }
      battle = M.makeBattle(m, f);
      finishing = false;
      acc = 0;
      shopOpen = false;
      view.setBattle(battle);
      refresh();
      setTimeout(setInsets, 0);
      const opp = m.players[f.b];
      showBanner(f.pve ? "Đánh quái!" : `Giao đấu: ${opp.icon} ${opp.name}${f.ghost ? " (bóng)" : ""}`, "");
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
      const render = () => {
        const offer = p.augmentOffer ?? [];
        overlay.replaceChildren(augHidden
          ? h("button", { class: "tf-btn gold tf-aug-show", type: "button", onclick: () => { augHidden = false; render(); } }, "Chọn Lõi")
          : h("div", { class: "tf-augs" },
            h("h2", null, `Chọn Lõi ${["", "Bạc", "Vàng", "Lăng Kính"][m.augTier]}`),
            h("div", { class: "row" }, offer.map((id, slot) => {
              const a = AUGMENT_BY_ID[id];
              const used = p.augmentRerolled?.[slot];
              return h("div", { class: "slot" },
                h("button", { class: `tf-aug t${a.tier}`, type: "button", onclick: () => { M.pickAugment(m, p, id); sfx("good"); augHidden = false; overlay.replaceChildren(); afterChange(); } },
                  h("div", { class: "ic" }, a.icon), h("b", null, a.name), h("p", null, a.desc)),
                h("button", { class: "tf-btn small", type: "button", disabled: used, onclick: () => { const err = M.rerollAugment(m, p, slot); if (err) toast(err, "bad"); else sfx("click"); storeMatch(session, m); render(); } }, used ? "Đã đổi" : "Đổi"));
            })),
            h("button", { class: "tf-btn small", type: "button", onclick: () => { augHidden = true; render(); } }, "Xem sân")));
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
      overlay.replaceChildren(h("div", { class: "tf-carousel-msg" }, h("b", null, "Chợ Tướng"),
        h("span", null, ahead.length ? `Máu thấp chọn trước: ${ahead.map((id) => m.players[id].name).join(", ")}` : "Bạn được chọn trước. Chạm vào một tướng để lấy tướng và trang bị đi kèm.")));
    }
    let carouselWall = performance.now();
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
          if (!carouselQueue.length) overlay.querySelector(".tf-carousel-msg span")?.replaceChildren("Tới lượt bạn: chạm vào một tướng để lấy tướng và trang bị đi kèm.");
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
      dmg.classList.toggle("hidden", !dmgOpen);
      if (!dmgOpen) return;
      const b = battle ?? lastBattle;
      if (!b) { dmg.replaceChildren(h("div", { class: "muted" }, "Chưa có trận nào.")); return; }
      const val = (f: Fighter) => (dmgTab === "dealt" ? f.dealt : dmgTab === "taken" ? f.taken : f.healed + f.shielded);
      const list = b.fighters.filter((f) => f.side === 0 && !f.decoy).sort((a, c) => val(c) - val(a));
      const max = Math.max(1, ...list.map(val));
      dmg.replaceChildren(
        h("div", { class: "tabs" }, ([["dealt", "Gây ra"], ["taken", "Nhận vào"], ["healed", "Hồi / khiên"]] as const).map(([k, n]) => h("button", { class: dmgTab === k ? "on" : "", type: "button", onclick: () => { dmgTab = k; renderDmg(); } }, n))),
        ...list.map((f) => h("div", { class: `row ${f.alive ? "" : "dead"}` }, h("img", { src: view.portrait(f.unit.id), alt: "" }),
          h("div", { class: "bar" }, h("i", { style: `width:${(val(f) / max) * 100}%` }), h("span", null, f.unit.name)), h("b", null, fmt(val(f))))));
    }

    // ----- vòng lặp
    let hudT = 0;
    tick = (dt) => {
      if (m.phase === "carousel" && view.inCarousel) { carouselTick(); view.frameCarousel(dt); return; }
      if (battle && battle.winner === null && view.introT <= 0) {
        acc += dt;
        while (acc >= DT && battle.winner === null) { battle.step(); acc -= DT; view.takeEvents(); }
        view.alpha = acc / DT;
      }
      if (battle && battle.winner !== null && !finishing) { finishing = true; view.takeEvents(); setTimeout(endFight, 900); }
      if (!battle && m.phase === "plan" && save.timer) {
        planT -= dt;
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
