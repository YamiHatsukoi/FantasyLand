/**
 * Development preview of a staged section (not shipped): ?case=<name> picks a made-up scene,
 * ?beat=<n> plays beats up to n. Used to check new staging actions with a headless browser.
 */
import { withWeapon } from "../../src/adventure/art/people";
import { Director } from "../../src/adventure/director";
import { Stage } from "../../src/adventure/stage";
import type { Book, Section } from "../../src/adventure/types";

const q = new URLSearchParams(location.search);
const scene = (over: Partial<Section["scene"]> = {}): Section["scene"] => ({ place: "p", bg: "road", time: "day", weather: "clear", actors: ["lonewolf"], mood: "calm", ...over });
const CASES: Record<string, Section> = {
  ride: { text: ["a"], scene: scene({ mounts: { lonewolf: "horse" }, actors: ["lonewolf", "rhygar"] }), stage: [
    { t: "a", do: [{ ride: "rhygar", mount: "horse" }] },
    { t: "b", do: [{ enter: "szall", from: "right", at: 4, n: 3, mount: "horse" }] },
    { t: "c", do: [{ run: "lonewolf", to: 3 }] },
  ] },
  fight: { text: ["a"], scene: scene({ bg: "battlefield", mood: "combat", actors: ["lonewolf"] }), stage: [
    { t: "a", do: [{ enter: "durenese-soldier", from: "left", at: 1, n: 4 }, { enter: "giak", from: "right", at: 4, n: 5 }] },
    { t: "b", do: [{ act: "fight", who: "durenese-soldier", with: "giak" }] },
  ] },
  crowd: { text: ["a"], scene: scene({ bg: "village", actors: ["lonewolf"] }), stage: [
    { t: "a", do: [{ enter: "villager", from: "left", at: 1, n: 4, act: "cheer" }, { enter: "slave", from: "right", at: 4, n: 3, act: "work" }] },
  ] },
  fly: { text: ["a"], scene: scene({ bg: "mountain", mounts: { lonewolf: "zlanbeast" } }), stage: [{ t: "a", do: [{ move: "lonewolf", to: 3 }] }] },
};
// ?book=<id>&sec=<n>: a real section of a packed book copied into ./books/
const realBook = q.get("book") ? ((await (await fetch(`./books/${q.get("book")}.json`)).json()) as Book) : null;
const sec = realBook ? realBook.sections[q.get("sec") ?? "1"] : CASES[q.get("case") ?? "ride"];
const book = realBook ?? ({ id: "preview", sections: { "1": sec }, actors: {}, items: {}, names: { disc: {} } } as unknown as Book);
const st = new Stage({ bg: sec.scene.bg, time: sec.scene.time, weather: sec.scene.weather, mood: sec.scene.mood, seed: "preview" } as never);
document.body.append(st.canvas);
const d = new Director(st, book, sec, withWeapon("lonewolf", "Sword"));
d.setup();
const upTo = Number(q.get("beat") ?? sec.stage!.length - 1);
(async () => {
  for (let i = 0; i <= upTo; i++) await d.beat(i);
  (window as unknown as { ready: boolean }).ready = true;
})();
