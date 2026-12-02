/**
 * Bóng giả (thay shadow map cho nhẹ máy): vệt tròn mờ nằm trên mặt đất, lệch nhẹ về sau-phải
 * theo hướng nắng chung (trên-trái-trước). Một texture + một vật liệu dùng chung cho mọi bóng.
 */
import * as THREE from "three";

let tex: THREE.CanvasTexture | null = null;
const mats = new Map<number, THREE.MeshBasicMaterial>();

function blobTex() {
  if (tex) return tex;
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(0,0,0,1)"); gr.addColorStop(0.45, "rgba(0,0,0,.8)"); gr.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  tex = new THREE.CanvasTexture(c);
  return tex;
}

/** Vật liệu bóng theo độ đậm (dùng chung giữa các bóng cùng độ đậm). */
export function blobMat(opacity = 0.38) {
  let m = mats.get(opacity);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ map: blobTex(), color: "#1a1408", transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    mats.set(opacity, m);
  }
  return m;
}

/** Hình học một vệt bóng bán kính r tại (x, y, z), đã nằm ngang + lệch theo nắng (để gộp lưới). */
export function blobGeo(r: number, x = 0, y = 0.03, z = 0) {
  const g = new THREE.PlaneGeometry(r * 2.2, r * 1.8);
  g.rotateX(-Math.PI / 2);
  g.translate(x + r * 0.18, y, z - r * 0.14);
  return g;
}
