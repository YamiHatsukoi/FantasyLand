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
/** + định dạng nén (p2: giữ được ô trống; p1 cũ làm ô trống thành hình vuông đặc → bỏ). */
const VER = `${typeof __ATLAS_VER__ === "string" ? __ATLAS_VER__ : "dev"}-p2`;

/**
 * Atlas lưu nén: ảnh chỉ số chỉ dùng 2 kênh (R = nhóm màu, G = sắc độ; B = 0, A = 255 cố định), lại toàn ô trống
 * → giữ 2 kênh rồi gzip (CompressionStream, chạy ngoài luồng chính): ~95 MB còn vài MB, nạp không khựng.
 */
export async function pack(atlas: any): Promise<any> {
  const src = atlas.data as Uint8Array, n = src.length / 4, rg = new Uint8Array(n * 2);
  // ô trống (A = 0) ghi 0; ô có vẽ ghi nhóm màu + 1 (nhóm 0 vẫn phân biệt được với ô trống)
  for (let i = 0; i < n; i++) { const on = src[i * 4 + 3] > 127; rg[i * 2] = on ? src[i * 4] + 1 : 0; rg[i * 2 + 1] = on ? src[i * 4 + 1] : 0; }
  let data: Blob | Uint8Array = rg;
  if (typeof CompressionStream !== "undefined") data = await new Response(new Blob([rg]).stream().pipeThrough(new CompressionStream("gzip"))).blob();
  return { ...atlas, data, packed: true };
}
export async function unpack(rec: any): Promise<any> {
  if (!rec.packed) return rec;
  const rg = rec.data instanceof Blob ? new Uint8Array(await new Response(rec.data.stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()) : rec.data as Uint8Array;
  const n = rg.length / 2, data = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { const a = rg[i * 2]; if (!a) continue; data[i * 4] = a - 1; data[i * 4 + 1] = rg[i * 2 + 1]; data[i * 4 + 3] = 255; }
  const { packed: _p, ...rest } = rec;
  return { ...rest, data };
}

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
        // đọc từng bản ghi (không getAll một cục ~MB) rồi giải nén dần
        const t = db.transaction(STORE, "readonly");
        const rq = t.objectStore(STORE).openCursor();
        const raw: [string, any][] = [];
        await new Promise<void>((res) => {
          rq.onsuccess = () => { const c = rq.result; if (!c) return res(); if (c.value?.ver === VER && c.value.atlas?.packed) raw.push([String(c.key), c.value.atlas]); c.continue(); };
          rq.onerror = () => res();
        });
        for (const [k, a] of raw) stored.set(k, await unpack(a));
      } catch { /* kho hỏng: dựng lại */ }
    }
    const fresh: [string, any][] = [];
    let t0 = performance.now();
    for (const opts of list) {
      const key = C.key(opts);
      const hit = stored.get(key);
      if (hit) C.put(THREE, key, hit);
      else { const b = C.bake(THREE, opts); fresh.push([b.key, b.atlas]); } // dựng mới, hoặc lấy bản đã có trong bộ nhớ để lưu
      n++;
      // nạp từ kho thì chạy một mạch; dựng mới thì nhường khung hình sau mỗi ~12 ms
      if (performance.now() - t0 > 12) { onProgress?.(n, total); await new Promise((r) => requestAnimationFrame(() => r(null))); t0 = performance.now(); }
    }
    onProgress?.(total, total);
    if (db) {
      try {
        if (fresh.length) {
          // nén trước (bất đồng bộ), ghi trong một giao dịch ngắn
          const recs: [string, any][] = [];
          for (const [k, atlas] of [...stored.entries(), ...fresh]) recs.push([k, await pack(atlas)]);
          const t = db.transaction(STORE, "readwrite");
          const st = t.objectStore(STORE);
          st.clear(); // kho cũ (bản dựng khác / chưa nén) bỏ hết
          for (const [k, atlas] of recs) st.put({ ver: VER, atlas }, k);
          await done(t);
        }
      } catch { /* hết chỗ lưu: bỏ qua, lần sau dựng lại */ }
      db.close();
    }
  })();
  return loading;
}
