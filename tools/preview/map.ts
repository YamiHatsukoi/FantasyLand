/** Development preview of a book's world map (not shipped): ?book=<id>&here=<place>. Reads the book repo's map.json through /@fs. */
import { WorldMapView } from "../../src/adventure/worldmap";
const q = new URLSearchParams(location.search);
const book = q.get("book") ?? "03tcok";
(async () => {
  const map = await (await fetch(`./maps/${book}.json`)).json();
  const nodes = Object.keys(map.nodes);
  const v = new WorldMapView({ key: book, map, visited: new Set(nodes), here: q.get("here") ?? nodes[0], label: (p) => p });
  document.body.append(v.el);
  for (let i = 0; i < Number(q.get("out") ?? 0); i++) v.zoomBy(-1);
  (window as unknown as { ready: boolean }).ready = true;
})();
