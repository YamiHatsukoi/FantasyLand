/**
 * Kho atlas nhân vật Tactics Fantasy: dựng atlas từng con rất tốn (vài chục ms mỗi con, hàng trăm con),
 * nên dựng MỘT LẦN rồi lưu vào IndexedDB; lần sau vào game chỉ nạp lại (vài trăm ms cho cả danh sách).
 * Atlas chỉ phụ thuộc ngoại hình (màu nằm ở bảng màu riêng) nên lưu được nguyên văn.
 * Phiên bản kho = băm bộ dựng chargen.js (vite define), đổi bộ dựng là kho cũ tự bị bỏ.
 */
import * as THREE from "three";
import { everyArenaUnit } from "../engine/units";
import { rigOptsOf, isBeast } from "./actor";

declare const __ATLAS_VER__: string;
/* eslint-disable @typescript-eslint/no-explicit-any */
const DB = "tf-atlas", STORE = "atlas";
const VER = typeof __ATLAS_VER__ === "string" ? __ATLAS_VER__ : "dev";

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((res) => {
    if (typeof indexedDB === "undefined") return res(null);
    try {
      const rq = indexedDB.open(DB, 1);
      rq.onupgradeneeded = () => { if (!rq.result.objectStoreNames.contains(STORE)) rq.result.createObjectStore(STORE); };
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => res(null);
      rq.onblocked = () => res(null);
    } catch { res(null); }
  });
}
const done = (t: IDBTransaction) => new Promise<void>((res) => { t.oncomplete = t.onerror = t.onabort = () => res(); });

/** Mọi bộ tuỳ chọn dựng của tướng và quái (bỏ thú / golem vẽ bằng sprite khung). */
function allOpts(): Record<string, unknown>[] {
  const seen = new Set<string>(), out: Record<string, unknown>[] = [];
  for (const u of everyArenaUnit()) {
    if (isBeast(u.look)) continue;
    const o = rigOptsOf(u.look).opts, k = JSON.stringify(o);
    if (!seen.has(k)) { seen.add(k); out.push(o); }
  }
  return out;
}

let loading: Promise<void> | null = null;
/**
 * Nạp kho vào bộ nhớ rồi dựng nốt những con còn thiếu (mỗi lần một con, nhường khung hình cho thanh tiến độ).
 * onProgress(đã xong, tổng). Gọi nhiều lần cùng lúc chỉ chạy một lượt.
 */
export function preloadActors(onProgress?: (done: number, total: number) => void): Promise<void> {
  if (loading) return loading;
  loading = (async () => {
    const C = window.HD2DRig.atlasCache;
    const list = allOpts();
    const total = list.length;
    let n = 0;
    const db = await openDb();
    const stored = new Map<string, any>();
    if (db) {
      try {
        const t = db.transaction(STORE, "readonly");
        const rq = t.objectStore(STORE).getAll();
        const keys = t.objectStore(STORE).getAllKeys();
        await done(t);
        (keys.result as string[]).forEach((k, i) => { const v = (rq.result as any[])[i]; if (v && v.ver === VER) stored.set(k, v.atlas); });
      } catch { /* kho hỏng: dựng lại */ }
    }
    const fresh: [string, any][] = [];
    let t0 = performance.now();
    for (const opts of list) {
      const key = C.key(opts);
      const hit = stored.get(key);
      if (hit) C.put(THREE, key, hit);
      else if (!C.has(key)) { const b = C.bake(THREE, opts); fresh.push([b.key, b.atlas]); }
      n++;
      // nạp từ kho thì chạy một mạch; dựng mới thì nhường khung hình sau mỗi ~12 ms
      if (performance.now() - t0 > 12) { onProgress?.(n, total); await new Promise((r) => requestAnimationFrame(() => r(null))); t0 = performance.now(); }
    }
    onProgress?.(total, total);
    if (db) {
      try {
        if (fresh.length) {
          const t = db.transaction(STORE, "readwrite");
          const st = t.objectStore(STORE);
          st.clear(); // kho cũ (bản dựng khác) bỏ hết
          for (const [k, atlas] of [...stored.entries()].map(([k, a]) => [k, a] as [string, any]).concat(fresh)) st.put({ ver: VER, atlas }, k);
          await done(t);
        }
      } catch { /* hết chỗ lưu: bỏ qua, lần sau dựng lại */ }
      db.close();
    }
  })();
  return loading;
}
