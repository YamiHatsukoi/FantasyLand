/**
 * Hiệu ứng (FX) của sân Tactics Fantasy, theo bộ quy tắc FX của 100-Dungeons (docs/fx-quy-tac.md):
 *  - rõ trận đấu trước: hình bán trong suốt, không mảng màu đặc che nhân vật;
 *  - một phần CHÍNH (điểm chạm, vùng tác dụng, đường đạn) + tối đa hai phần phụ (hạt, đèn loé);
 *  - ba pha: bùng nhanh (đỉnh sáng ở ¼ đầu, cỡ theo đường cong 1 − (1 − k)^1,5) → tan bằng ĂN MÒN pixel từ 55 % vòng đời;
 *  - mỗi hiệu ứng một bảng 4 sắc độ của nguyên tố; trắng chỉ ở khoảnh khắc chạm;
 *  - vật rắn (gai băng, gai đá) là khối 3D thật có bóng đổ; nổ / sét / cột sáng kèm đèn loé chiếu lên cảnh.
 *
 * Tối ưu điện thoại: mọi hạt nằm trong MỘT lưới Points (một lần vẽ), hình pixel dùng chung texture và
 * một vật liệu mỗi hình, đối tượng hiệu ứng được dùng lại (pool), đèn loé tối đa 2 cái.
 */
import * as THREE from "three";

// ------------------------------------------------------------ bảng màu nguyên tố (sáng → tối, 4 sắc độ)
const PAL: Record<string, string[]> = {
  fire: ["#fff3b0", "#ffb040", "#ff6a20", "#b02a10"],
  ice: ["#ffffff", "#bff0ff", "#6ac8f0", "#2a78b8"],
  water: ["#e8fbff", "#8ad8ff", "#3a9ae8", "#1a5aa8"],
  earth: ["#fff0c8", "#e0b070", "#a8783a", "#5a3a1a"],
  wind: ["#ffffff", "#c8ffe8", "#7ae0b0", "#2a9a70"],
  poison: ["#f4ffc0", "#b8f05a", "#6ab830", "#3a6a18"],
  lightning: ["#ffffff", "#fff3a0", "#ffd030", "#c08a10"],
  light: ["#ffffff", "#fff8d0", "#ffe080", "#d8a030"],
  dark: ["#f0d8ff", "#c08aff", "#8040d0", "#40186a"],
  arcane: ["#ffe8ff", "#e8a8ff", "#b060f0", "#6a2aa8"],
  physical: ["#ffffff", "#fff0d8", "#f0c890", "#a87840"],
  heal: ["#f0fff0", "#a8ffb0", "#50d870", "#208a40"],
  smoke: ["#d8d4e0", "#9a96a8", "#66627a", "#3a3648"],
  taunt: ["#fff0e0", "#ff9a6a", "#e04a2a", "#8a1a10"],
};
export const fxPal = (el: string) => PAL[el] ?? PAL.physical;

// ------------------------------------------------------------ texture hình pixel (R = sắc độ 0..3, A = có)
type Shape = "burst" | "crescent" | "ring" | "rune" | "orb" | "flame" | "star" | "beam" | "column" | "plus";
const TEX = 64;
function shapeTex(shape: Shape): THREE.DataTexture {
  const d = new Uint8Array(TEX * TEX * 4);
  const put = (x: number, y: number, shade: number) => { if (x < 0 || y < 0 || x >= TEX || y >= TEX) return; const o = (y * TEX + x) * 4; if (d[o + 3] && d[o] <= shade) return; d[o] = shade; d[o + 3] = 255; };
  const c = TEX / 2 - 0.5;
  let s = 13;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < TEX; y++) for (let x = 0; x < TEX; x++) {
    const dx = x - c, dy = y - c, r = Math.hypot(dx, dy) / (TEX / 2), a = Math.atan2(dy, dx);
    let sh = -1;
    switch (shape) {
      case "burst": { // tia toả nhọn + lõi
        const spikes = Math.pow(Math.abs(Math.cos(a * 4)), 6) * 0.55 + Math.pow(Math.abs(Math.cos(a * 4 + 0.39)), 10) * 0.3;
        const edge = 0.32 + spikes;
        if (r < edge) sh = r < 0.14 ? 0 : r < edge * 0.55 ? 1 : r < edge * 0.85 ? 2 : 3;
        break;
      }
      case "crescent": { // vệt chém: đầu sáng, đuôi mảnh
        const r1 = 0.86, w = 0.16 * Math.max(0, Math.sin(Math.min(Math.PI, (a + 0.3) * 1.15)));
        if (a > -0.3 && a < Math.PI * 0.82 && Math.abs(r - r1) < w) { const t = Math.abs(r - r1) / Math.max(1e-3, w); sh = t < 0.3 ? 0 : t < 0.6 ? 1 : t < 0.85 ? 2 : 3; }
        break;
      }
      case "ring": if (Math.abs(r - 0.9) < 0.06) sh = Math.abs(r - 0.9) < 0.025 ? 0 : 2; else if (Math.abs(r - 0.78) < 0.02) sh = 3; break;
      case "rune": { // vòng phép: hai vành + vạch chữ
        if (Math.abs(r - 0.92) < 0.035) sh = 1;
        else if (Math.abs(r - 0.7) < 0.022) sh = 2;
        else if (r > 0.74 && r < 0.88 && Math.floor(((a + Math.PI) / (Math.PI * 2)) * 24) % 3 === 0 && Math.abs(((a + Math.PI) * 24 / (Math.PI * 2)) % 1 - 0.5) < 0.25) sh = 2;
        else if (r < 0.66 && Math.abs(Math.cos(a * 3) * 0.62 - r * 0.9) < 0.02) sh = 3;
        break;
      }
      case "orb": if (r < 0.6) sh = r < 0.22 ? 0 : r < 0.38 ? 1 : r < 0.52 ? 2 : 3; break;
      case "flame": { // lưỡi lửa: đáy tròn, đỉnh nhọn có răng
        const yy = (y / TEX), ww = 0.42 * Math.sin(Math.PI * Math.pow(yy, 0.7)) * (0.85 + 0.15 * Math.sin(yy * 22 + x * 0.3));
        if (Math.abs(dx) / (TEX / 2) < ww) { const t = Math.abs(dx) / (TEX / 2) / ww; sh = t < 0.3 && yy < 0.7 ? 0 : t < 0.6 ? 1 : t < 0.85 ? 2 : 3; }
        break;
      }
      case "star": { // loé sao 4 cánh
        const v = Math.min(Math.abs(dx), Math.abs(dy)) / (TEX / 2), lng = Math.max(Math.abs(dx), Math.abs(dy)) / (TEX / 2);
        if (v < 0.07 * (1 - lng) + 0.012 && lng < 0.95) sh = lng < 0.3 ? 0 : lng < 0.6 ? 1 : 2;
        if (r < 0.16) sh = 0;
        break;
      }
      case "beam": { const t = Math.abs(dy) / (TEX / 2); if (t < 0.5) sh = t < 0.12 ? 0 : t < 0.26 ? 1 : t < 0.4 ? 2 : 3; break; }
      case "column": { const t = Math.abs(dx) / (TEX / 2); const fade = y / TEX; if (t < 0.6 * (0.5 + fade * 0.5)) sh = t < 0.15 ? 0 : t < 0.32 ? 1 : 2; break; }
      case "plus": if ((Math.abs(dx) < 5 && Math.abs(dy) < 18) || (Math.abs(dy) < 5 && Math.abs(dx) < 18)) sh = Math.abs(dx) < 2 || Math.abs(dy) < 2 ? 0 : 1; break;
    }
    if (sh >= 0) put(x, y, sh);
  }
  if (shape === "burst") for (let i = 0; i < 30; i++) { const a = rnd() * Math.PI * 2, rr = 0.5 + rnd() * 0.4; put(Math.round(c + Math.cos(a) * rr * 32), Math.round(c + Math.sin(a) * rr * 32), 2 + (rnd() < 0.5 ? 1 : 0)); }
  const t = new THREE.DataTexture(d, TEX, TEX, THREE.RGBAFormat);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}

/** Vật liệu hình pixel: tra 4 sắc độ, ăn mòn theo khối điểm ảnh, sáng thêm ở pha bùng. */
function pixMaterial(map: THREE.Texture, additive: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, pal: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color()] }, op: { value: 1 }, erode: { value: 0 }, boost: { value: 1 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `
      uniform sampler2D map; uniform vec3 pal[4]; uniform float op, erode, boost; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        vec4 t = texture2D(map, vUv);
        if (t.a < 0.5) discard;
        vec2 cell = floor(vUv * 32.0);
        if (h(cell) < erode) discard; // ăn mòn từng khối 2×2 điểm ảnh
        int i = int(t.r * 255.0 + 0.5);
        vec3 c = i == 0 ? pal[0] : i == 1 ? pal[1] : i == 2 ? pal[2] : pal[3];
        gl_FragColor = vec4(c * boost, op * (i == 3 ? 0.7 : 1.0));
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
}

// ------------------------------------------------------------ hệ hạt: một lưới Points cho mọi hạt
const PCAP = 700;
class Particles {
  readonly points: THREE.Points;
  private pos = new Float32Array(PCAP * 3);
  private col = new Float32Array(PCAP * 3);
  private size = new Float32Array(PCAP);
  private alpha = new Float32Array(PCAP);
  private vel = new Float32Array(PCAP * 3);
  private life = new Float32Array(PCAP);
  private max = new Float32Array(PCAP);
  private grav = new Float32Array(PCAP);
  private size0 = new Float32Array(PCAP);
  private n = 0;
  private geo = new THREE.BufferGeometry();
  constructor(pixelRatio: number) {
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("color", new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("size", new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("alpha", new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      uniforms: { scale: { value: 1100 * pixelRatio } },
      vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA; uniform float scale;
        void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; }`,
      // hạt TRÒN mềm (quy ước đồ hoạ: hạt mặc định tròn, không ô vuông)
      fragmentShader: `varying vec3 vC; varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d); if (r > 0.5) discard; float k = smoothstep(0.5, 0.1, r); gl_FragColor = vec4(vC * (0.7 + k * 0.6), vA * k); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
  }
  setScale(pr: number) { (this.points.material as THREE.ShaderMaterial).uniforms.scale.value = 1100 * pr; }
  /** Thêm một hạt. Hết chỗ thì bỏ qua (điện thoại yếu không bị nghẽn). */
  add(p: THREE.Vector3, v: THREE.Vector3, color: THREE.Color, size: number, life: number, grav = 0) {
    if (this.n >= PCAP) return;
    const i = this.n++;
    this.pos.set([p.x, p.y, p.z], i * 3); this.vel.set([v.x, v.y, v.z], i * 3); this.col.set([color.r, color.g, color.b], i * 3);
    this.size0[i] = size; this.size[i] = size; this.life[i] = 0; this.max[i] = life; this.grav[i] = grav; this.alpha[i] = 1;
  }
  update(dt: number) {
    let i = 0;
    while (i < this.n) {
      this.life[i] += dt;
      const k = this.life[i] / this.max[i];
      if (k >= 1) { // đổi chỗ với hạt cuối
        const j = --this.n;
        if (i !== j) {
          for (let a = 0; a < 3; a++) { this.pos[i * 3 + a] = this.pos[j * 3 + a]; this.vel[i * 3 + a] = this.vel[j * 3 + a]; this.col[i * 3 + a] = this.col[j * 3 + a]; }
          this.size0[i] = this.size0[j]; this.life[i] = this.life[j]; this.max[i] = this.max[j]; this.grav[i] = this.grav[j];
        }
        continue;
      }
      this.vel[i * 3 + 1] -= this.grav[i] * dt;
      const drag = 1 - Math.min(0.9, dt * 2.2);
      for (let a = 0; a < 3; a++) { this.vel[i * 3 + a] *= drag; this.pos[i * 3 + a] += this.vel[i * 3 + a] * dt; }
      this.alpha[i] = k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85;
      this.size[i] = this.size0[i] * (1 - k * 0.5);
      i++;
    }
    this.geo.setDrawRange(0, this.n);
    for (const name of ["position", "color", "size", "alpha"]) (this.geo.getAttribute(name) as THREE.BufferAttribute).needsUpdate = true;
  }
  get count() { return this.n; }
}

// ------------------------------------------------------------ hiệu ứng có vòng đời
interface Live { obj: THREE.Object3D; mat?: THREE.ShaderMaterial; t: number; max: number; tick?: (k: number, dt: number) => void; end?: () => void; pool?: THREE.Object3D[]; grow?: [number, number]; flat?: boolean; face?: boolean }

export class FxSystem {
  private tex = new Map<Shape, THREE.DataTexture>();
  private plane = new THREE.PlaneGeometry(1, 1);
  private lives: Live[] = [];
  private pools = new Map<string, THREE.Object3D[]>();
  private parts: Particles;
  private flashes: { light: THREE.PointLight; t: number; max: number; i0: number }[] = [];
  private tmpC = new THREE.Color();
  private spikeGeo = new THREE.ConeGeometry(0.18, 1, 5);
  /** Chất lượng: 2 đầy đủ, 1 vừa (ít hạt, không đèn loé), 0 thấp. */
  quality = 2;

  constructor(private scene: THREE.Scene, private camera: THREE.Camera, pixelRatio: number) {
    this.parts = new Particles(pixelRatio);
    scene.add(this.parts.points);
    for (let i = 0; i < 2; i++) {
      const light = new THREE.PointLight("#ffffff", 0, 9, 1.6);
      light.visible = false;
      scene.add(light);
      this.flashes.push({ light, t: 1, max: 1, i0: 0 });
    }
  }
  setPixelRatio(pr: number) { this.parts.setScale(pr); }

  private texOf(s: Shape) { let t = this.tex.get(s); if (!t) { t = shapeTex(s); this.tex.set(s, t); } return t; }
  /** Một tấm hình pixel (lấy từ pool). */
  private quad(shape: Shape, el: string, additive = true): { m: THREE.Mesh; mat: THREE.ShaderMaterial } {
    const key = `${shape}|${additive ? 1 : 0}`;
    const pool = this.pools.get(key) ?? [];
    this.pools.set(key, pool);
    let m = pool.pop() as THREE.Mesh | undefined;
    if (!m) { m = new THREE.Mesh(this.plane, pixMaterial(this.texOf(shape), additive)); m.userData.pool = key; m.renderOrder = 5; }
    const mat = m.material as THREE.ShaderMaterial;
    const p = fxPal(el);
    (mat.uniforms.pal.value as THREE.Color[]).forEach((c, i) => c.set(p[i]));
    mat.uniforms.op.value = 1; mat.uniforms.erode.value = 0; mat.uniforms.boost.value = 1;
    m.visible = true; m.rotation.set(0, 0, 0); m.quaternion.identity(); m.scale.setScalar(1);
    m.userData.noGrow = false; m.userData.noFade = false; m.userData.roll = 0;
    this.scene.add(m);
    return { m, mat };
  }
  private release(o: THREE.Object3D) {
    this.scene.remove(o);
    const key = o.userData.pool as string | undefined;
    if (key) this.pools.get(key)!.push(o);
  }
  /** Chạy một hình theo ba pha: bùng (cỡ + sáng) → giữ → ăn mòn. */
  private live(obj: THREE.Object3D, mat: THREE.ShaderMaterial | undefined, max: number, o: { size?: number; op?: number; flat?: boolean; face?: boolean; tick?: (k: number, dt: number) => void; end?: () => void } = {}) {
    const size = o.size ?? 1;
    this.lives.push({ obj, mat, t: 0, max, grow: [size * 0.35, size], flat: o.flat, face: o.face, tick: o.tick, end: o.end });
    if (mat) mat.uniforms.op.value = o.op ?? 0.8;
    obj.userData.op = o.op ?? 0.8;
  }

  // ------------------------------------------------------------ phần dùng chung
  burstParticles(at: THREE.Vector3, el: string, n: number, speed: number, life = 0.6, size = 0.16, up = 1, grav = 4) {
    const k = this.quality === 2 ? 1 : this.quality === 1 ? 0.5 : 0.25;
    const p = fxPal(el);
    const m = Math.max(1, Math.round(n * k));
    for (let i = 0; i < m; i++) {
      const a = Math.random() * Math.PI * 2, e = Math.random() * 0.9 + 0.1;
      const v = new THREE.Vector3(Math.cos(a) * speed * e, (Math.random() * 0.8 + 0.4) * speed * up, Math.sin(a) * speed * e);
      this.parts.add(at, v, this.tmpC.set(p[Math.floor(Math.random() * 3)]), size * (0.6 + Math.random() * 0.8), life * (0.6 + Math.random() * 0.6), grav);
    }
  }
  rise(at: THREE.Vector3, el: string, n: number, spread = 0.9, h = 1.6, size = 0.14) {
    const k = this.quality === 2 ? 1 : 0.5;
    const p = fxPal(el);
    for (let i = 0; i < Math.round(n * k); i++) {
      const o = new THREE.Vector3((Math.random() - 0.5) * spread * 2, Math.random() * 0.4, (Math.random() - 0.5) * spread * 2);
      this.parts.add(at.clone().add(o), new THREE.Vector3(0, h * (0.6 + Math.random() * 0.8), 0), this.tmpC.set(p[Math.floor(Math.random() * 3)]), size, 0.7 + Math.random() * 0.5, -0.3);
    }
  }
  /** Đèn loé chiếu lên cảnh và nhân vật (nhẹ, tắt nhanh). */
  flash(at: THREE.Vector3, el: string, intensity = 1, dur = 0.25) {
    if (this.quality < 2) return;
    const f = this.flashes.reduce((a, b) => (a.t / a.max > b.t / b.max ? a : b));
    f.light.position.copy(at).setY(at.y + 1.2);
    f.light.color.set(fxPal(el)[1]);
    f.light.visible = true;
    f.t = 0; f.max = dur; f.i0 = 28 * intensity;
  }

  // ------------------------------------------------------------ các hiệu ứng
  /** Vệt chém tại điểm chạm (đòn cận chiến, chiêu chém). */
  slash(at: THREE.Vector3, el: string, size = 1.6, crit = false) {
    const { m, mat } = this.quad("crescent", el);
    m.position.copy(at);
    m.userData.roll = (Math.random() - 0.5) * 1.6 + (Math.random() < 0.5 ? 0 : Math.PI);
    this.live(m, mat, crit ? 0.32 : 0.24, { size, op: 0.85, face: true });
    this.burstParticles(at, el, crit ? 7 : 3, 2.2, 0.35, 0.1, 0.6, 3);
    if (crit) this.star(at, el, 1.2);
  }
  /** Loé sao (khoảnh khắc chạm của đòn chí mạng). */
  star(at: THREE.Vector3, el: string, size = 1) {
    const { m, mat } = this.quad("star", el);
    m.position.copy(at);
    m.userData.roll = Math.random() * 0.8;
    this.live(m, mat, 0.22, { size, op: 0.95, face: true });
  }
  /** Điểm trúng đòn: tia lửa nhỏ. */
  hit(at: THREE.Vector3, el: string, magic: boolean, crit: boolean) {
    this.burstParticles(at, magic ? "arcane" : el, crit ? 8 : 3, crit ? 3 : 2, 0.35, 0.1, 0.7, 4);
    if (crit) this.star(at, el, 0.9);
  }
  /** Vòng sóng nằm đất đúng bán kính tác dụng + bụi. */
  ring(at: THREE.Vector3, el: string, radius: number, life = 0.5) {
    const { m, mat } = this.quad("ring", el);
    m.position.copy(at).setY(0.14);
    m.rotation.x = -Math.PI / 2;
    this.live(m, mat, life, { size: radius * 2, op: 0.6, flat: true });
    this.burstParticles(at.clone().setY(0.2), el, 10, radius * 1.4, 0.5, 0.14, 0.3, 2);
    if (el === "earth" || el === "ice") this.spikes(at, el, radius);
  }
  /** Vòng phép dưới chân khi tung chiêu (phần chính của lúc thi triển). */
  rune(at: THREE.Vector3, el: string, size = 2.4, life = 0.7) {
    const { m, mat } = this.quad("rune", el);
    m.position.copy(at).setY(0.13);
    m.rotation.x = -Math.PI / 2;
    this.live(m, mat, life, { size, op: 0.55, flat: true, tick: (_k, dt) => { m.rotation.z += dt * 1.6; } });
    this.rise(at, el, 8, size * 0.35, 2.2);
  }
  /** Quả nổ dựng đứng (lõi trắng ở khung đầu) + đèn loé. */
  blast(at: THREE.Vector3, el: string, radius: number, power = 1) {
    const { m, mat } = this.quad(el === "fire" ? "flame" : "burst", el);
    m.position.copy(at).setY(at.y + radius * 0.45);
    m.userData.roll = Math.random() * Math.PI;
    this.live(m, mat, 0.38 + power * 0.12, { size: Math.min(4.2, radius * 1.15) * 1.6, op: 0.8, face: true });
    this.ring(at, el, radius, 0.45);
    this.flash(at, el, power, 0.3);
    if (power >= 0.9) this.burstParticles(at.clone().setY(0.4), el, 18, radius * 2, 0.8, 0.18, 1.2, 5);
  }
  /** Thiên thạch: quả cầu rơi chéo kéo vệt rồi nổ. */
  meteor(at: THREE.Vector3, el: string, radius: number, onImpact: () => void) {
    const { m, mat } = this.quad("orb", el);
    const from = at.clone().add(new THREE.Vector3(-3, 12, 2));
    m.position.copy(from);
    this.live(m, mat, 0.4, {
      size: 1.4, op: 0.9, face: true,
      tick: (k) => { m.position.lerpVectors(from, at, k * k); if (Math.random() < 0.8) this.parts.add(m.position, new THREE.Vector3(0, 0.3, 0), this.tmpC.set(fxPal(el)[1]), 0.3, 0.35); },
      end: () => { this.blast(at, el, radius, 1); onImpact(); },
    });
  }

  // ------------------------------------------------------------ đạn đạo
  private tmpM = new THREE.Matrix4();
  /** Dựng tấm hình nằm dọc đoạn a→b, mặt luôn hướng về máy quay (vệt đạn, vệt kéo). */
  private along(m: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, width: number) {
    const dir = b.clone().sub(a), len = dir.length();
    if (len < 1e-4) { m.scale.set(1e-3, 1e-3, 1); return; }
    dir.divideScalar(len);
    const mid = a.clone().lerp(b, 0.5);
    const toCam = this.camera.position.clone().sub(mid).normalize();
    const y = new THREE.Vector3().crossVectors(toCam, dir);
    if (y.lengthSq() < 1e-6) y.set(0, 1, 0);
    y.normalize();
    const z = new THREE.Vector3().crossVectors(dir, y);
    m.position.copy(mid);
    m.quaternion.setFromRotationMatrix(this.tmpM.makeBasis(dir, y, z));
    m.scale.set(len, width, 1);
  }
  private arrowGeo: { shaft: THREE.BufferGeometry; head: THREE.BufferGeometry; fl: THREE.BufferGeometry } | null = null;
  private arrowMats: THREE.Material[] = [];
  /** Mũi tên 3D thật (thân gỗ, mũi sắt, lông đuôi), mũi chỉ theo +Z. */
  private arrowMesh(): THREE.Group {
    const pool = this.pools.get("arrow") ?? [];
    this.pools.set("arrow", pool);
    const old = pool.pop() as THREE.Group | undefined;
    if (old) { old.visible = true; this.scene.add(old); return old; }
    if (!this.arrowGeo) {
      const shaft = new THREE.CylinderGeometry(0.025, 0.025, 0.9, 5); shaft.rotateX(Math.PI / 2);
      const head = new THREE.ConeGeometry(0.07, 0.2, 5); head.rotateX(Math.PI / 2); head.translate(0, 0, 0.53);
      const fl = new THREE.PlaneGeometry(0.16, 0.22); fl.rotateY(Math.PI / 2); fl.translate(0, 0, -0.36);
      this.arrowGeo = { shaft, head, fl };
      this.arrowMats = [
        new THREE.MeshBasicMaterial({ color: "#8a5a2a" }),
        new THREE.MeshBasicMaterial({ color: "#e8ecf4" }),
        new THREE.MeshBasicMaterial({ color: "#f4f0e8", side: THREE.DoubleSide }),
      ];
    }
    const g = new THREE.Group();
    const G = this.arrowGeo;
    g.add(new THREE.Mesh(G.shaft, this.arrowMats[0]), new THREE.Mesh(G.head, this.arrowMats[1]));
    const f1 = new THREE.Mesh(G.fl, this.arrowMats[2]), f2 = new THREE.Mesh(G.fl, this.arrowMats[2]);
    f2.rotation.z = Math.PI / 2;
    g.add(f1, f2);
    g.userData.pool = "arrow";
    g.scale.setScalar(1.25);
    this.scene.add(g);
    return g;
  }
  /**
   * Đạn của đòn đánh / chiêu theo loại vũ khí:
   *  arrow = mũi tên 3D bay vòng cung, vệt gió trắng phía sau; bolt = đạn nỏ / súng thẳng tắp, vệt sáng dài;
   *  orb = cầu phép rực sáng kéo vệt màu nguyên tố, hạt xoắn quanh; fire = cầu lửa (phượng hoàng).
   * Bay đúng `dur` giây rồi gọi onHit đúng lúc chạm.
   */
  missile(kind: "arrow" | "bolt" | "orb" | "fire", from: THREE.Vector3, to: () => THREE.Vector3, el: string, dur: number, arc: number, big = false, onHit?: () => void) {
    const start = from.clone();
    const path = (k: number) => { const p = start.clone().lerp(to(), k); p.y += Math.sin(k * Math.PI) * arc; return p; };
    const pal = fxPal(kind === "fire" ? "fire" : el);
    // vệt kéo phía sau (nằm dọc đường bay)
    const trail = this.quad("beam", kind === "arrow" ? "physical" : kind === "fire" ? "fire" : el);
    trail.m.userData.noGrow = true; trail.m.userData.noFade = true;
    trail.mat.uniforms.op.value = kind === "arrow" ? 0.45 : 0.75;
    // vệt cũng là một hiệu ứng có vòng đời (clear() dọn được, không bỏ sót trên sân)
    this.lives.push({ obj: trail.m, mat: trail.mat, t: 0, max: dur });
    const tailK = kind === "arrow" ? 0.22 : kind === "bolt" ? 0.35 : 0.3;
    const width = kind === "arrow" ? 0.12 : kind === "bolt" ? (big ? 0.26 : 0.16) : big ? 0.55 : 0.38;
    let head: THREE.Object3D;
    let headMat: THREE.ShaderMaterial | undefined;
    if (kind === "arrow") head = this.arrowMesh();
    else {
      const q = this.quad(kind === "bolt" ? "star" : "orb", kind === "fire" ? "fire" : el);
      head = q.m; headMat = q.mat;
      q.m.userData.noGrow = true; q.m.userData.noFade = true;
      q.mat.uniforms.boost.value = 1.3;
    }
    head.position.copy(start);
    const hs = kind === "bolt" ? (big ? 0.7 : 0.5) : big ? 1.0 : 0.72;
    let spin = Math.random() * 6;
    const land = () => {
      const at = to();
      if (kind === "arrow") { this.burstParticles(at, "physical", 4, 1.6, 0.3, 0.09, 0.5, 3); this.star(at, "physical", 0.55); }
      else if (kind === "bolt") { this.burstParticles(at, el, 6, 2.2, 0.3, 0.1, 0.5, 3); this.star(at, el, big ? 1 : 0.7); }
      else {
        const b = this.quad("burst", kind === "fire" ? "fire" : el);
        b.m.position.copy(at); b.m.userData.roll = Math.random() * 3;
        this.live(b.m, b.mat, 0.28, { size: big ? 1.5 : 1.0, op: 0.85, face: true });
        this.burstParticles(at, kind === "fire" ? "fire" : el, big ? 10 : 6, 2, 0.4, 0.12, 0.7, 3);
        this.flash(at, kind === "fire" ? "fire" : el, big ? 0.6 : 0.35, 0.18);
      }
      onHit?.();
    };
    this.lives.push({
      obj: head, mat: headMat, t: 0, max: dur, face: kind !== "arrow",
      tick: (k, dt) => {
        const p = path(k);
        if (kind === "arrow") { const ahead = path(Math.min(1, k + 0.04)); if (ahead.distanceToSquared(p) > 1e-8) head.lookAt(ahead.add(ahead.clone().sub(p).multiplyScalar(5))); }
        else { spin += dt * 9; head.userData.roll = spin; head.scale.setScalar(hs * (1 + Math.sin(spin * 2.3) * 0.12)); }
        head.position.copy(p);
        this.along(trail.m, path(Math.max(0, k - tailK)), p, width);
        // hạt bám theo: phép xoắn quanh đường bay, lửa rơi tàn, mũi tên chỉ lác đác
        if (kind === "orb" || kind === "fire") {
          if (this.quality > 0 || Math.random() < 0.5) {
            const o = new THREE.Vector3(Math.cos(spin) * 0.18, Math.sin(spin) * 0.18, Math.sin(spin * 0.7) * 0.18);
            this.parts.add(p.clone().add(o), new THREE.Vector3(0, kind === "fire" ? 0.6 : 0.15, 0), this.tmpC.set(pal[Math.random() < 0.5 ? 1 : 2]), big ? 0.24 : 0.17, 0.35);
          }
        } else if (kind === "bolt" && Math.random() < 0.5) this.parts.add(p, new THREE.Vector3(), this.tmpC.set(pal[1]), 0.1, 0.18);
      },
      end: () => land(),
    });
  }

  /** Đạn bay: lõi pixel + vệt hạt. Gọi `hit` khi tới. */
  projectile(from: THREE.Vector3, to: () => THREE.Vector3, el: string, dur: number, arc: number, big = false, onHit?: () => void) {
    const { m, mat } = this.quad("orb", el);
    m.position.copy(from);
    const start = from.clone();
    this.live(m, mat, dur, {
      size: big ? 0.9 : 0.6, op: 0.95, face: true,
      tick: (k) => {
        const p = start.clone().lerp(to(), k); p.y += Math.sin(k * Math.PI) * arc;
        m.position.copy(p);
        if (this.quality > 0 || Math.random() < 0.4) this.parts.add(p, new THREE.Vector3(0, 0.2, 0), this.tmpC.set(fxPal(el)[2]), big ? 0.22 : 0.14, 0.25);
      },
      end: () => { this.burstParticles(to(), el, big ? 8 : 4, 1.6, 0.35, 0.12, 0.6, 3); onHit?.(); },
    });
    (m.userData as { noGrow?: boolean }).noGrow = true;
  }
  /** Tia thẳng (chiêu "đường thẳng"). */
  beam(a: THREE.Vector3, b: THREE.Vector3, el: string, width = 1.2) {
    const { m, mat } = this.quad("beam", el);
    const mid = a.clone().lerp(b, 0.5), len = a.distanceTo(b);
    m.position.copy(mid);
    // nằm theo hướng tia, mặt hướng lên camera
    const dir = b.clone().sub(a).normalize();
    m.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), new THREE.Vector3(0, 1, 0.6), new THREE.Vector3(0, 1, 0)));
    m.rotation.set(-Math.PI / 2 + 0.55, 0, -Math.atan2(dir.z, dir.x));
    m.scale.set(len, width, 1);
    this.lives.push({ obj: m, mat, t: 0, max: 0.4, tick: (k) => { m.scale.set(len, width * (k < 0.2 ? 0.4 + k * 3 : 1 - (k - 0.2) * 0.8), 1); } });
    mat.uniforms.op.value = 0.85; m.userData.op = 0.85;
    this.flash(mid, el, 0.6, 0.25);
    for (let i = 0; i < 8; i++) this.burstParticles(a.clone().lerp(b, i / 8), el, 1, 0.6, 0.4, 0.12, 1, 0);
  }
  /** Sét nảy giữa hai điểm: đường gấp khúc bằng hạt sáng + loé. */
  zap(a: THREE.Vector3, b: THREE.Vector3, el: string) {
    const n = 14, p = fxPal(el);
    let prev = a.clone();
    for (let i = 1; i <= n; i++) {
      const q = a.clone().lerp(b, i / n);
      if (i < n) q.add(new THREE.Vector3((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5));
      for (let s = 0; s < 3; s++) this.parts.add(prev.clone().lerp(q, s / 3), new THREE.Vector3(), this.tmpC.set(p[s === 0 ? 0 : 1]), 0.16, 0.18);
      prev = q;
    }
    this.star(b, el, 0.8);
    this.flash(b, el, 0.5, 0.18);
  }
  /** Cột sáng (thiên thạch nhỏ, hồi sinh, chiêu cột). */
  column(at: THREE.Vector3, el: string, h = 6) {
    const { m, mat } = this.quad("column", el);
    m.position.copy(at).setY(h / 2);
    this.live(m, mat, 0.6, { size: 1, op: 0.6, face: true, tick: (k) => m.scale.set(1.4 * (1 - k * 0.5), h, 1) });
    (m.userData as { noGrow?: boolean }).noGrow = true;
    this.rise(at, el, 10, 0.5, 3);
    this.flash(at, el, 0.7, 0.35);
  }
  /** Vùng nằm đất nhiều giây: vòng phép nhạt, lòng để trống. */
  zone(at: THREE.Vector3, el: string, radius: number, dur = 2) {
    const { m, mat } = this.quad("rune", el);
    m.position.copy(at).setY(0.13);
    m.rotation.x = -Math.PI / 2;
    this.live(m, mat, dur, { size: radius * 2, op: 0.45, flat: true, tick: (k, dt) => { m.rotation.z += dt * 0.6; if (k > 0.25) mat.uniforms.op.value = Math.min(mat.uniforms.op.value, 0.25); if (Math.random() < 0.15) this.rise(at, el, 1, radius * 0.7, 1); } });
  }
  /** Gai 3D trồi lên (băng / đất): khối thật, có bóng đổ. */
  spikes(at: THREE.Vector3, el: string, radius: number) {
    if (this.quality === 0) return;
    const n = Math.min(9, 3 + Math.round(radius * 1.4));
    const col = fxPal(el);
    for (let i = 0; i < n; i++) {
      const key = `spike|${el}`;
      const pool = this.pools.get(key) ?? [];
      this.pools.set(key, pool);
      let s = pool.pop() as THREE.Mesh | undefined;
      if (!s) {
        s = new THREE.Mesh(this.spikeGeo, new THREE.MeshStandardMaterial({ color: col[2], emissive: el === "ice" ? col[3] : "#000000", emissiveIntensity: 0.4, roughness: el === "ice" ? 0.2 : 0.95, flatShading: true }));
        s.castShadow = true; s.userData.pool = key;
      }
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.5, r = radius * (0.35 + Math.random() * 0.55);
      const h = 0.7 + Math.random() * 0.8;
      s.position.set(at.x + Math.cos(a) * r, 0, at.z + Math.sin(a) * r);
      s.rotation.set((Math.random() - 0.5) * 0.5, Math.random() * 3, (Math.random() - 0.5) * 0.5);
      s.scale.set(1, 0.01, 1);
      this.scene.add(s);
      const sp = s;
      this.lives.push({ obj: sp, t: -i * 0.02, max: 0.9, tick: (k) => { const g = k < 0.2 ? k / 0.2 : k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1; sp.scale.set(1, Math.max(0.01, g * h), 1); sp.position.y = g * h * 0.5 - 0.1; } });
    }
  }
  /** Hồi máu: hạt xanh bay lên + dấu cộng. */
  heal(at: THREE.Vector3, size = 1) {
    this.rise(at, "heal", 6, 0.4 * size, 1.6, 0.12);
    if (this.quality > 0) {
      const { m, mat } = this.quad("plus", "heal");
      m.position.copy(at).setY(at.y + 1.2);
      this.live(m, mat, 0.6, { size: 0.5, op: 0.8, face: true, tick: (_k, dt) => { m.position.y += dt * 1.2; } });
    }
  }
  /** Khiên: vành sáng dưới chân + đốm sáng. */
  shield(at: THREE.Vector3, size = 1.4) {
    const { m, mat } = this.quad("ring", "light");
    m.position.copy(at).setY(0.15);
    m.rotation.x = -Math.PI / 2;
    this.live(m, mat, 0.45, { size: size * 1.6, op: 0.5, flat: true });
    this.rise(at, "light", 4, 0.4, 1.2, 0.1);
  }
  /** Gục ngã: bụi + linh hồn bay lên. */
  death(at: THREE.Vector3, ally: boolean) {
    this.burstParticles(at.clone().setY(0.3), "physical", 10, 1.6, 0.6, 0.18, 0.4, 3);
    this.rise(at, ally ? "ice" : "dark", 8, 0.3, 2.2, 0.12);
  }
  // ------------------------------------------------------------ hình của chiêu (cho dễ nhận ra chiêu làm gì)
  /** Chém xoáy: hai vệt lưỡi kiếm nằm ngang quay vòng quanh người + bụi văng ra theo vòng. */
  whirl(at: THREE.Vector3, el: string, radius: number, dur = 0.6) {
    for (let i = 0; i < 2; i++) {
      const { m, mat } = this.quad("crescent", el);
      m.position.copy(at).setY(0.9 + i * 0.12);
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = i * Math.PI;
      const sz = radius * 2.1;
      m.userData.noGrow = true;
      m.scale.setScalar(sz * 0.5);
      this.live(m, mat, dur, { size: sz, op: 0.9, flat: true, tick: (k, dt) => { m.rotation.z -= dt * 16; m.scale.setScalar(sz * (0.55 + 0.45 * Math.min(1, k * 3))); } });
    }
    const { m, mat } = this.quad("ring", el);
    m.position.copy(at).setY(0.12); m.rotation.x = -Math.PI / 2;
    this.live(m, mat, dur * 0.8, { size: radius * 2.4, op: 0.55, flat: true });
    // bụi văng tiếp tuyến theo vòng xoáy
    const n = this.quality === 2 ? 16 : 8, p = fxPal(el);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, r = radius * 0.9;
      const pos = at.clone().add(new THREE.Vector3(Math.cos(a) * r, 0.5 + Math.random() * 0.6, Math.sin(a) * r));
      this.parts.add(pos, new THREE.Vector3(-Math.sin(a) * 4, 0.4, Math.cos(a) * 4), this.tmpC.set(p[1 + (i % 2)]), 0.16, 0.4, 1);
    }
    this.dust(at, 8);
    this.flash(at, el, 0.6, 0.3);
  }
  /** Cường hoá (tăng tốc đánh, sát thương, giáp…): cột sáng mảnh + hạt bốc lên + vòng dưới chân. */
  powerUp(at: THREE.Vector3, el: string) {
    const { m, mat } = this.quad("column", el);
    m.position.copy(at).setY(1.2);
    m.userData.noGrow = true;
    this.live(m, mat, 0.55, { size: 1, op: 0.55, face: true, tick: (k) => m.scale.set(0.9 * (1 - k * 0.6), 2.4 + k * 0.8, 1) });
    this.rise(at, el, 10, 0.5, 2.6, 0.13);
    const r = this.quad("ring", el);
    r.m.position.copy(at).setY(0.1); r.m.rotation.x = -Math.PI / 2;
    this.live(r.m, r.mat, 0.45, { size: 2, op: 0.6, flat: true });
  }
  /** Khiêu khích: hai vòng đỏ dội ra từ người + loé đỏ. */
  shout(at: THREE.Vector3, radius = 2.4) {
    for (let i = 0; i < 2; i++) {
      const { m, mat } = this.quad("ring", "taunt");
      m.position.copy(at).setY(0.9); m.rotation.x = -Math.PI / 2;
      this.lives.push({ obj: m, mat, t: -i * 0.15, max: 0.5, grow: [0.5, radius * 2 * (1 + i * 0.4)], flat: true });
      mat.uniforms.op.value = 0.75; m.userData.op = 0.75;
    }
    this.star(at.clone().setY(1.6), "taunt", 1.1);
    this.flash(at, "fire", 0.5, 0.25);
  }
  /** Khói (tàng hình, biến mất / hiện ra). */
  smoke(at: THREE.Vector3, n = 14) { this.burstParticles(at.clone().setY(0.6), "smoke", n, 1.4, 0.8, 0.4, 0.5, -0.5); }
  /** Vệt lướt (lướt tới, dịch chuyển, kéo / đẩy). */
  dashTrail(a: THREE.Vector3, b: THREE.Vector3, el: string) {
    const { m, mat } = this.quad("beam", el);
    m.userData.noGrow = true;
    this.along(m, a.clone().setY(0.8), b.clone().setY(0.8), 0.9);
    this.live(m, mat, 0.35, { size: 1, op: 0.55 });
    for (let i = 0; i < 6; i++) this.burstParticles(a.clone().lerp(b, i / 6).setY(0.5), el, 1, 0.8, 0.35, 0.14, 0.5, 1);
  }
  /** Dấu xuống trúng mục tiêu bị chiêu nhắm tới (chiêu không có đạn / vùng riêng). */
  mark(at: THREE.Vector3, el: string) {
    const { m, mat } = this.quad("rune", el);
    m.position.copy(at).setY(0.12); m.rotation.x = -Math.PI / 2;
    this.live(m, mat, 0.5, { size: 1.8, op: 0.6, flat: true, tick: (_k, dt) => { m.rotation.z -= dt * 4; } });
    this.burstParticles(at.clone().setY(1), el, 6, 1.4, 0.4, 0.13, 0.7, 2);
  }
  dust(at: THREE.Vector3, n = 8) { this.burstParticles(at.clone().setY(0.15), "earth", n, 1.4, 0.5, 0.2, 0.3, 2); }

  // ------------------------------------------------------------ mỗi khung
  update(dt: number) {
    const camQ = this.camera.quaternion;
    for (let i = this.lives.length - 1; i >= 0; i--) {
      const L = this.lives[i];
      try { this.step(L, i, dt, camQ); } catch (e) {
        // một hiệu ứng lỗi: gỡ nó ra (không để nó văng lỗi mỗi khung, đứng cả trận)
        const at = this.lives.indexOf(L);
        if (at >= 0) { this.lives.splice(at, 1); try { this.release(L.obj); } catch { /* bỏ qua */ } }
        this.onError?.("fx", e);
      }
    }
    this.afterLives(dt);
  }
  /** Báo lỗi lên màn hình (view gắn vào). */
  onError?: (where: string, e: unknown) => void;
  private step(L: Live, i: number, dt: number, camQ: THREE.Quaternion) {
    {
      L.t += dt;
      if (L.t < 0) return;
      const k = Math.min(1, L.t / L.max);
      // ba pha: cỡ nở nhanh rồi chậm, sáng thêm trong ¼ đầu, ăn mòn từ 55 %
      if (L.grow && !(L.obj.userData as { noGrow?: boolean }).noGrow) {
        const kf = 1 - Math.pow(1 - k, 1.5);
        const sz = L.grow[0] + (L.grow[1] - L.grow[0]) * kf;
        L.obj.scale.set(sz, sz, sz);
      }
      if (L.mat && !L.obj.userData.noFade) {
        L.mat.uniforms.boost.value = k < 0.25 ? 1 + 0.5 * (1 - k / 0.25) : 1;
        const er = k > 0.55 ? (k - 0.55) / 0.45 : 0;
        L.mat.uniforms.erode.value = er * 0.95;
        L.mat.uniforms.op.value = Math.min(L.mat.uniforms.op.value, (L.obj.userData.op as number) * (1 - er * 0.5));
      }
      if (L.face) { L.obj.quaternion.copy(camQ); L.obj.rotateZ((L.obj.userData.roll as number) ?? 0); }
      L.tick?.(k, dt);
      if (k >= 1) { this.lives.splice(i, 1); this.release(L.obj); L.end?.(); }
    }
  }
  private afterLives(dt: number) {
    this.parts.update(dt);
    for (const f of this.flashes) {
      if (!f.light.visible) continue;
      f.t += dt;
      const k = f.t / f.max;
      if (k >= 1) { f.light.visible = false; f.light.intensity = 0; continue; }
      f.light.intensity = f.i0 * (k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85);
    }
  }
  clear() {
    for (const L of this.lives) this.release(L.obj);
    this.lives = [];
  }
  get particleCount() { return this.parts.count; }
}
