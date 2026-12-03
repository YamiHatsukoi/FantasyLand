// Chép từ 100-Dungeons/hd2d/chargen.js (2026-12-02), cập nhật theo bản C# trong project Unity (UnityProject/100/Assets/_Game/Characters/CharGen: Hair, Head, CharGen, Looks, Prim).
// (UnityProject/100/Assets/_Game/Characters/CharGen: Head.cs, Hair.cs, CharGen.cs, Looks.cs, Raster.cs).
// =====================================================================
//  chargen.js — gen asset nhân vật kiểu EthrA (không phụ thuộc Three.js)
//
//  Mỗi mảnh cơ thể / trang bị được mô tả bằng các khối elip 3D (primitive).
//  Bộ raster nhỏ "chụp" từng mảnh ở 8 góc nhìn thành pixel art:
//    - tô sáng tối 4 sắc độ theo hướng sáng chung
//    - đường tách giữa các khối khác nhau (độ sâu chênh lệch)
//    - viền ngoài sel-out (sắc độ tối nhất của nhóm màu bên cạnh)
//  Pixel lưu dạng chỉ số (nhóm màu, sắc độ) → shader tra bảng màu (palette swap).
//
//  API: HD2DCharGen.build(opts) → { atlasW, atlasH, data, parts, dims }
//       HD2DCharGen.palette(colors) → Uint8Array 5×16 RGBA
// =====================================================================
(function () {
  const PPU = 32;              // 32 px = 1 đơn vị thế giới
  const ANGLES = 8;            // số góc nhìn mỗi mảnh
  const PITCH = 0.2;           // nghiêng nhẹ từ trên xuống khi "chụp" sprite (rad)
  // Tay chân / vũ khí có thêm các ô "nghiêng": xương chĩa về phía người xem (τ > 0) hoặc ra xa (τ < 0).
  // τ = -PITCH là dáng thẳng bình thường. Rig chọn ô gần nhất với hướng xương thật → nhìn từ trước/sau
  // vẫn thấy chân đá ra sau, tay vung tới trước (thay vì một mảnh dài cố định).
  const TILTS = [-1.35, -0.95, -0.55, -PITCH, 0.2, 0.6, 1.0, 1.4];

  // ---------------------------------------------------------------
  //  Nhóm màu & bảng màu
  // ---------------------------------------------------------------
  const GROUPS = ['skin', 'hair', 'eye', 'cloth1', 'cloth2', 'leather', 'metal', 'accent', 'blush', 'white', 'inner', 'slime', 'hatc', 'gear', 'gem', 'feetc'];
  const GI = Object.fromEntries(GROUPS.map((g, i) => [g, i]));
  // 'cloth3' = màu phụ của áo (vạt áo khoác ngoài, viền…): dùng chung ô bảng màu với 'slime'
  // (slime chỉ có trong atlas đồ vật, bảng màu riêng) → nhân vật có đủ 16 nhóm màu
  GI.cloth3 = GI.slime;
  const FIXED = {
    leather: ['#d29a5e', '#a26a3a', '#774827', '#50301b', '#2c1a10'],
    metal:   ['#ffffff', '#cfd8e4', '#93a0b4', '#5d6880', '#2e3446'],
    accent:  ['#fff8cc', '#ffd95a', '#dba434', '#9c6a1e', '#5a3a10'],
    blush:   ['#ffd6c8', '#ffad9c', '#f08a84', '#cf6e6e', '#9a4a4e'],
    white:   ['#efe9dd', '#ddd5c6', '#bdb3a3', '#8c8274', '#4a443c'],   // trắng ngà: không loá khi có bloom
    inner:   ['#ffd8dc', '#f4aab6', '#d47c90', '#a0566c', '#5a2c3c'],
    slime:   ['#d6f2ff', '#7cc6ff', '#3f8ce6', '#2557ad', '#142a5e'],
    // màu mặc định của các nhóm trang bị (thực tế lấy từ vật phẩm đang mặc)
    hatc:    ['#a8c4e8', '#6a8cc4', '#465f98', '#2e3e6a', '#18203a'],
    gear:    ['#e8d8f0', '#b49ccc', '#7e66a0', '#544470', '#2a223a'],
    gem:     ['#ffffff', '#9ff0d8', '#3cbf9a', '#227a64', '#0e3a30'],
    feetc:   ['#c49a70', '#94704c', '#6a4e34', '#463220', '#241a10'],   // giày (màu lấy từ món ở ô chân)
  };
  const PRESETS = {
    skin: {
      'Trắng hồng': ['#ffeedd', '#ffd3b4', '#f0a98a', '#c97c62', '#7e4038'],
      'Vàng':       ['#fff2d6', '#f6d2a2', '#dca878', '#ad7b52', '#664230'],
      'Ngăm':       ['#f4cb9a', '#d9a06a', '#b37748', '#82522f', '#4a2c1a'],
      'Nâu':        ['#dca677', '#b2774e', '#8a5434', '#603822', '#331c12'],
      'Đen':        ['#ab7754', '#82543b', '#5f3b29', '#40261b', '#21130d'],
      'Goblin':     ['#c9e57e', '#92c24c', '#689c35', '#456f26', '#233f19'],
      'Dark elf':   ['#cdb6f4', '#9e86d2', '#7761ab', '#524080', '#2b2048'],
      'Xanh băng':  ['#e8f7ff', '#badef0', '#89b5d2', '#5a84a8', '#2d4865'],
      'Sứ':         ['#fffaf4', '#fbe6dc', '#e8c2b4', '#bf8f84', '#74504c'],
      'Đào':        ['#fff0e0', '#ffcfa8', '#eda076', '#c0704e', '#723c2c'],
      'Bánh mật':   ['#f6d2a6', '#e0aa72', '#c0844e', '#8e5a32', '#50301c'],
      'Ô liu':      ['#ead8a8', '#cfb07a', '#a88752', '#795f36', '#42331e'],
      'Sô-cô-la':   ['#c08a62', '#9a6442', '#74462c', '#4e2e1c', '#2a180e'],
      'Gỗ mun':     ['#8e6450', '#6a4434', '#4c2e24', '#341e18', '#1a0e0c'],
      'Orc':        ['#b8c89a', '#8aa06c', '#66804c', '#465a34', '#24301c'],
      'Quỷ đỏ':     ['#ffb4a0', '#e87262', '#c04a46', '#8a2c34', '#4a141c'],
      'Lam tiên':   ['#c8e4ff', '#8ab8f0', '#5e8ad0', '#3e5ea0', '#1e2e58'],
      'Tro xám':    ['#d8d8d4', '#b0b0ac', '#8a8a88', '#626264', '#323236'],
      'Hồng tiên':  ['#ffe4f2', '#ffbcd8', '#e88eb4', '#b8648a', '#6a3450'],
      'Vàng kim':   ['#fff4c0', '#f0d27a', '#d0a84a', '#9a7a2e', '#54401a'],
      'Vảy ngọc':   ['#c8f0d8', '#8cd0aa', '#5aa880', '#3a7a5a', '#1c4030'],
    },
    hair: {
      'Hạt dẻ':   ['#c98a72', '#97553f', '#70392d', '#4b2520', '#28120f'],
      'Nâu đỏ':   ['#e8a46a', '#b0602f', '#844026', '#5a2a1a', '#30150f'],
      'Đen':      ['#6a6a86', '#3c3c52', '#26263a', '#17172a', '#0b0b16'],
      'Vàng':     ['#fff3a8', '#f3cf5a', '#cf9a32', '#956622', '#553712'],
      'Bạch kim': ['#ffffff', '#e4e6f0', '#b6bacd', '#80859c', '#474b5e'],
      'Đỏ':       ['#ff9c7a', '#e2463c', '#a82a30', '#6e1a26', '#3c0e16'],
      'Xanh lá':  ['#b8f0a0', '#62b85a', '#3b8a44', '#265e32', '#12331c'],
      'Tím':      ['#e8b8ff', '#a876e0', '#7a50b4', '#523480', '#2a1a48'],
      'Xám':      ['#e2e2e2', '#a8a8ad', '#7c7c84', '#55555c', '#2c2c32'],
      'Nâu sữa':  ['#f0d0a8', '#c89a6c', '#9a7048', '#6a4a30', '#3a2818'],
      'Vàng tro': ['#fff8dc', '#e8dcaa', '#c4b47c', '#8c7e54', '#4c4430'],
      'Cam':      ['#ffd09a', '#ff9440', '#d4621c', '#963c14', '#521e0c'],
      'Hồng':     ['#ffd8ec', '#ff96c8', '#e05a9c', '#a8366e', '#5c1a3c'],
      'Xanh dương': ['#c0dcff', '#6aa0f0', '#3a66c8', '#24408c', '#12204c'],
      'Xanh ngọc': ['#c4fff0', '#5ee0c8', '#2aa896', '#1a7068', '#0c3a36'],
      'Trắng':    ['#ffffff', '#f2f0ec', '#d4d0ca', '#a4a09a', '#5c5a56'],
      'Bạc lam':  ['#f0f8ff', '#c4d8ee', '#94acc8', '#647c9c', '#344258'],
      'Đỏ rượu':  ['#e89aa8', '#a83c56', '#7a2440', '#50162c', '#280a16'],
      'Đen tuyền': ['#4a4a52', '#26262c', '#18181c', '#0e0e12', '#060608'],
    },
    eye: {
      'Xanh dương': ['#ffffff', '#6f8fe8', '#34459a', '#1c1c40', '#0d0d1a'],
      'Nâu':        ['#fff4e0', '#c98a52', '#8c4a1a', '#2e1408', '#160a04'],   // sắc sáng dịu lại (cam hổ phách #e3a24e trông như má bị vàng)
      'Xanh lá':    ['#ffffff', '#6cc87a', '#2f7e46', '#1a4a2a', '#0c2414'],
      'Đỏ':         ['#ffffff', '#ff6a5e', '#b0283a', '#5a1420', '#2a0810'],
      'Vàng':       ['#ffffff', '#ffd44a', '#c8901c', '#6a4a10', '#2c1e06'],
      'Tím':        ['#ffffff', '#b98cff', '#6a3fc0', '#3a2070', '#1a0e36'],
      'Xám':        ['#ffffff', '#b4bcc8', '#6e7888', '#323844', '#16181e'],
      'Hồng':       ['#ffffff', '#ff9ccc', '#c84a8a', '#6a1e48', '#320c22'],
      'Ngọc lam':   ['#ffffff', '#6ae8dc', '#1e9a98', '#0e4e52', '#062628'],
      'Hổ phách':   ['#fff8e0', '#ffc860', '#d07a14', '#6a3a08', '#301a04'],
      'Bạc':        ['#ffffff', '#e4e8f0', '#a4acbc', '#4e5464', '#22262e'],
      'Đen':        ['#e8e4e0', '#5a5050', '#2a2424', '#140e0e', '#080606'],
      'Cam':        ['#ffffff', '#ffa04a', '#d05a14', '#6a2a08', '#301204'],
      'Băng':       ['#ffffff', '#c8f0ff', '#6ab8e8', '#2a6098', '#122a48'],
    },
    cloth1: {
      'Xanh than': ['#6a88b4', '#3c5886', '#273f66', '#192a48', '#0d172a'],
      'Xanh ngọc': ['#86cfe9', '#4f9bcd', '#3570a4', '#244e7a', '#152c4a'],
      'Đỏ':        ['#ff9a86', '#e24a46', '#a82c38', '#6e1c2a', '#3c0e18'],
      'Tím':       ['#c9a6ff', '#8a5ee0', '#5e3cad', '#3e2678', '#201244'],
      'Xanh lá':   ['#a6e08a', '#5fae52', '#3b7f3c', '#26582a', '#132f16'],
      'Nâu':       ['#e0b88a', '#b08458', '#80603c', '#584026', '#2e2014'],
      'Đen':       ['#8a8aa0', '#55556c', '#38384c', '#242434', '#12121c'],
      'Trắng':     ['#ffffff', '#ecebe6', '#c8c6be', '#93918a', '#4c4a46'],
    },
    cloth2: {
      'Hồng xám':  ['#f2d8d2', '#d6aeab', '#b08488', '#7e5866', '#4a3040'],
      'Xám xanh':  ['#76769a', '#56567a', '#40405c', '#2c2c42', '#17171f'],
      'Nâu':       ['#c49a70', '#94704c', '#6a4e34', '#463220', '#241a10'],
      'Kem':       ['#fff5de', '#ecd9b0', '#cdb083', '#9a7e58', '#5a4632'],
      'Xanh rêu':  ['#9cb07a', '#6e8450', '#4e6036', '#344024', '#1a2212'],
      'Đen':       ['#6a6a7a', '#44444f', '#2e2e38', '#1e1e26', '#0e0e14'],
    },
  };
  function hex(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function palette(colors) {
    const data = new Uint8Array(5 * 16 * 4);
    GROUPS.forEach((g, gi) => {
      const tones = (g === 'slime' && colors && (colors.cloth3 || (colors.skin && FIXED.leather))) || (colors && colors[g]) || FIXED[g] || PRESETS[g][Object.keys(PRESETS[g])[0]];
      tones.forEach((h, t) => { const c = hex(h); data.set([c[0], c[1], c[2], 255], (gi * 5 + t) * 4); });
    });
    return data;
  }

  // ---------------------------------------------------------------
  //  Toán vector / ma trận 3×3
  // ---------------------------------------------------------------
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const scl = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const mv = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
  const mm = (a, b) => { const r = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]; return r; };
  const tr = m => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
  const rotX = a => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; };
  const rotY = a => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
  const rotZ = a => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1]; };

  const L = norm([-0.5, 0.62, 0.6]);          // hướng sáng (không gian nhìn: x phải, y lên, z ra người xem)
  const HV = norm(add(L, [0, 0, 1]));          // half-vector cho ánh kim loại
  const GROUP_BIAS = { skin: 0.04, hair: -0.06, eye: 0.3, white: -0.04, metal: -0.05 };
  const toneOf = d => d > 0.8 ? 0 : d > 0.47 ? 1 : d > 0.12 ? 2 : 3;

  // ---------------------------------------------------------------
  //  Primitive: khối elip (có thể xoay, có hàm cắt)
  // ---------------------------------------------------------------
  // o.box: bán kính bo góc → khối HỘP bo góc (r = nửa cạnh) thay cho elip.
  //        Dùng cho thân, tay chân, giày: dáng vuông vức như ảnh mẫu.
  function E(c, r, g, o = {}) {
    const p = { c, r, g, tag: o.tag || g, bias: o.bias || 0, clip: o.clip || null, box: o.box, taper: o.taper || 0, R: null, Rt: null };
    if (o.rot) { p.R = mm(mm(rotZ(o.rot[2] || 0), rotY(o.rot[1] || 0)), rotX(o.rot[0] || 0)); p.Rt = tr(p.R); }
    return p;
  }
  // khoảng cách có dấu tới hộp bo góc (toạ độ cục bộ của khối)
  // o.taper (0..1): mặt cắt ngang ở đỉnh hộp co lại còn taper × đáy → dáng chữ A (váy, áo choàng)
  function boxSDF(p, x) {
    if (p.taper) {
      const t = Math.min(1, Math.max(0, (x[1] / p.r[1] + 1) / 2)), k = 1 + (p.taper - 1) * t;
      return boxSDF({ r: p.r, box: p.box }, [x[0] / k, x[1], x[2] / k]) * k * 0.85;   // 0.85: bù sai số khoảng cách khi co
    }
    const rr = p.box;
    const qx = Math.abs(x[0]) - p.r[0] + rr, qy = Math.abs(x[1]) - p.r[1] + rr, qz = Math.abs(x[2]) - p.r[2] + rr;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - rr;
  }
  // tia ∩ hộp bo góc: cắt hộp bao rồi dò khoảng cách (sphere tracing)
  function hitBox(p, q, dq) {
    let t0 = -Infinity, t1 = Infinity;
    for (let a = 0; a < 3; a++) {
      if (Math.abs(dq[a]) < 1e-9) { if (Math.abs(q[a]) > p.r[a]) return null; continue; }
      let ta = (-p.r[a] - q[a]) / dq[a], tb = (p.r[a] - q[a]) / dq[a];
      if (ta > tb) [ta, tb] = [tb, ta];
      t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    }
    if (t1 < t0) return null;
    const at = t => boxSDF(p, [q[0] + dq[0] * t, q[1] + dq[1] * t, q[2] + dq[2] * t]);
    let t = t0, tin = null;
    for (let i = 0; i < 48 && t <= t1; i++) {
      const dist = at(t);
      if (dist < 4e-4) { tin = t; break; }
      t += dist;
    }
    if (tin === null) return null;
    if (!p.clip) return [tin, tin];
    // khối có hàm cắt: cần cả mặt sau (mặt trong lộ ra qua phần bị cắt) → dò ngược từ phía xa
    let tb = t1;
    for (let i = 0; i < 48 && tb >= tin; i++) {
      const dist = at(tb);
      if (dist < 4e-4) break;
      tb -= dist;
    }
    return [tin, Math.max(tin, tb)];
  }
  function hitPrim(p, o, d) {
    let q = sub(o, p.c), dq = d;
    if (p.box !== undefined) { if (p.R) { q = mv(p.Rt, q); dq = mv(p.Rt, dq); } return hitBox(p, q, dq); }
    if (p.R) { q = mv(p.Rt, q); dq = mv(p.Rt, dq); }
    q = [q[0] / p.r[0], q[1] / p.r[1], q[2] / p.r[2]];
    dq = [dq[0] / p.r[0], dq[1] / p.r[1], dq[2] / p.r[2]];
    const a = dot(dq, dq), b = dot(q, dq), c = dot(q, q) - 1, disc = b * b - a * c;
    if (disc < 0) return null;
    const s = Math.sqrt(disc);
    return [(-b - s) / a, (-b + s) / a];
  }
  function primNormal(p, x) {
    let l = sub(x, p.c);
    if (p.R) l = mv(p.Rt, l);
    if (p.box !== undefined) {
      const e = 0.002, f = v => boxSDF(p, v);
      let n = [f([l[0] + e, l[1], l[2]]) - f([l[0] - e, l[1], l[2]]), f([l[0], l[1] + e, l[2]]) - f([l[0], l[1] - e, l[2]]), f([l[0], l[1], l[2] + e]) - f([l[0], l[1], l[2] - e])];
      if (p.R) n = mv(p.R, n);
      return norm(n);
    }
    let n = [l[0] / (p.r[0] * p.r[0]), l[1] / (p.r[1] * p.r[1]), l[2] / (p.r[2] * p.r[2])];
    if (p.R) n = mv(p.R, n);
    return norm(n);
  }
  function primCorners(p) {
    const out = [];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      let v = [sx * p.r[0], sy * p.r[1], sz * p.r[2]];
      if (p.R) v = mv(p.R, v);
      out.push(add(v, p.c));
    }
    return out;
  }
  // tau = null: góc chụp chuẩn; tau = số: mảnh (chĩa xuống -Y) nghiêng quanh trục ngang màn hình
  const viewMat = (k, tau = null) => mm(rotX(tau === null ? PITCH : -tau), rotY(k * Math.PI * 2 / ANGLES));

  // ---------------------------------------------------------------
  //  Raster một mảnh ở góc k → bộ đệm chỉ số
  // ---------------------------------------------------------------
  // gốc tia đặt xa (ZO) để sinh vật rất to không bị cắt phần gần máy; độ sâu trả về vẫn là z nhìn
  const ZO = 60;
  function rasterPart(part, k, cell, tau = null) {
    const W = cell.w, H = cell.h, N = W * H;
    const buf = { g: new Int8Array(N).fill(-1), t: new Uint8Array(N), z: new Float32Array(N).fill(-1e9), id: new Int16Array(N).fill(-1) };
    const M = viewMat(k, tau), Mt = tr(M), dV = mv(Mt, [0, 0, -1]);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const vx = (i + 0.5 - cell.px) / PPU, vy = (cell.py - j - 0.5) / PPU;
      const o = mv(Mt, [vx, vy, ZO]);
      let best = Infinity, bp = -1, bx = null, inner = false;
      part.prims.forEach((p, pi) => {
        const h = hitPrim(p, o, dV);
        if (!h) return;
        for (let hi = 0; hi < 2; hi++) {
          const t = h[hi];
          if (t < 0 || t >= best) continue;
          const x = add(o, scl(dV, t));
          if (p.clip && !p.clip(x)) continue;
          best = t; bp = pi; bx = x; inner = hi === 1;
          break;
        }
      });
      if (bp < 0) continue;
      const p = part.prims[bp];
      let n = primNormal(p, bx);
      if (inner) n = scl(n, -1);
      if (part.noCap && n[1] > 0.6) continue;     // bỏ mặt nắp trên (váy) → lộ thân áo phía sau, không thấy mặt trên hình thang
      const nv = mv(M, n);
      let g = p.g, tb = p.bias, tone = null;
      const ov = part.decal ? part.decal(bx, n, p) : null;
      let shiny = g === 'metal';
      if (ov) { if (ov.g) { g = ov.g; shiny = g === 'metal'; } if (ov.tb) tb += ov.tb; if (ov.t !== undefined) tone = ov.t; if (ov.m) shiny = true; }
      if (tone === null) {
        tone = toneOf(dot(nv, L) + tb + (GROUP_BIAS[g] || 0));
        if (shiny && dot(nv, HV) > 0.93) tone = 0;
        if (inner) tone = Math.max(tone, 2) + 1 > 3 ? 3 : Math.max(tone, 2) + 1;
      }
      const idx = j * W + i;
      if (GI[g] === undefined) throw new Error('nhóm màu lạ: ' + g);
      buf.g[idx] = GI[g]; buf.t[idx] = tone; buf.z[idx] = ZO - best; buf.id[idx] = bp;
    }
    return { buf, M };
  }

  // đường tách: pixel phía sau giáp với khối khác ở gần hơn → tối đi
  function innerLines(buf, W, H, prims) {
    const t2 = buf.t.slice();
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const a = j * W + i;
      if (buf.g[a] < 0) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = i + dx, y = j + dy;
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const b = y * W + x;
        if (buf.g[b] < 0 || buf.id[b] === buf.id[a]) continue;
        if (prims[buf.id[b]].tag === prims[buf.id[a]].tag) continue;
        if (buf.z[b] - buf.z[a] > 0.035) { t2[a] = 3; break; }
      }
    }
    buf.t = t2;
  }
  // viền ngoài sel-out (sắc độ 4 của nhóm màu gần nhất)
  // skip(i, j): pixel không được thành viền (đầu khớp nối sang mảnh kế tiếp)
  function outline(buf, W, H, skip) {
    const add = [];
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const a = j * W + i;
      if (buf.g[a] >= 0 || (skip && skip(i, j))) continue;
      let best = -1, bz = -1e9;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = i + dx, y = j + dy;
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const b = y * W + x;
        if (buf.g[b] >= 0 && buf.z[b] > bz) { bz = buf.z[b]; best = b; }
      }
      if (best >= 0) add.push([a, buf.g[best], bz]);
    }
    for (const [a, g, z] of add) { buf.g[a] = g; buf.t[a] = 4; buf.z[a] = z - 0.01; }
  }

  // ---------------------------------------------------------------
  //  Thông số 3 dáng người (đơn vị thế giới)
  // ---------------------------------------------------------------
  // Tỉ lệ đo theo ảnh mẫu người dùng (nhân vật cao 291 px trên màn hình):
  //   đầu (cả tóc) ~37% chiều cao, rộng ~40% · thân ~25–28%, rộng ~30% (≈ 75% bề ngang đầu)
  //   chân ~37%, mỗi chân rộng ~14%, hai chân sát nhau · tay rộng ~10% · không thấy cổ
  //   vai tính cả tay ≈ bề ngang đầu
  // limbR = nửa bề ngang tay; chân = limbR × 1.35. chestW = nửa bề ngang thân.
  const BODIES = {
    child:  { thigh: 0.242, shin: 0.191, hipW: 0.14,  waistW: 0.16, chestW: 0.165, shoulderX: 0.215, torsoH: 0.31, armUp: 0.17, armLow: 0.11, limbR: 0.055, headR: 0.215, bust: 0, female: false },
    male:   { thigh: 0.383, shin: 0.28,  hipW: 0.17,  waistW: 0.19, chestW: 0.195, shoulderX: 0.258, torsoH: 0.425, armUp: 0.24, armLow: 0.14, limbR: 0.068, headR: 0.245, bust: 0, female: false },
    female: { thigh: 0.37, shin: 0.268,  hipW: 0.175, waistW: 0.155, chestW: 0.178, shoulderX: 0.235, torsoH: 0.40, armUp: 0.23, armLow: 0.13, limbR: 0.06,  headR: 0.23,  bust: 1, female: true },
    // VẠM VỠ (muscle: khối cơ ngực / bụng / vai / bắp tay / đùi): orc cao hơn người ~1/4, vai ngực rộng;
    // khổng lồ (Vua Goblin): chân dài, thân cao vai rộng hình chữ V, eo thon hơn ngực, đầu nhỏ so với thân
    orc:    { thigh: 0.46, shin: 0.35,   hipW: 0.21,  waistW: 0.25,  chestW: 0.31,  shoulderX: 0.37,  torsoH: 0.58, armUp: 0.31, armLow: 0.22, limbR: 0.095, headR: 0.255, bust: 0, female: false, muscle: 1 },
    giant:  { thigh: 0.63, shin: 0.51,   hipW: 0.29,  waistW: 0.36,  chestW: 0.5,   shoulderX: 0.58,  torsoH: 1.06, armUp: 0.5,  armLow: 0.4,  limbR: 0.15,  headR: 0.27,  bust: 0, female: false, muscle: 1 },
  };
  function dims(body) {
    const b = { ...(BODIES[body] || BODIES.male) };
    b.hipsY = b.thigh + b.shin + 0.03;
    b.hc = b.headR * 0.95;                     // tâm đầu tính từ khớp cổ
    return b;
  }

  // ---------------------------------------------------------------
  //  Trang bị mặc trên người (LOOKS): mỗi món một "hình", theo ô (slot):
  //    head, body, legs, hands, feet, neck, ring
  //  Mỗi hình: { slot, decal(part, p, n, prim), extra(part) → khối thêm, skirt? }
  //    decal: tô lại nhóm màu trên DA (khối của cơ thể) theo vùng; khối thêm của hình nào
  //           chỉ do decal của chính hình đó tô (khối có `owner`)
  //    toạ độ viết theo thông số dáng B → tự khớp 3 dáng người
  //  Nhóm màu theo ô: áo → cloth1, quần → cloth2, mũ → hatc, găng → gear, dây chuyền → gem
  //  (màu lấy từ vật phẩm, xem gamedata.js); da, kim loại, vàng: nhóm cố định.
  // ---------------------------------------------------------------
  // thứ tự ưu tiên khi nhiều món cùng tô lên da của một mảnh (món đầu danh sách thắng)
  const LOOK_ORDER = {
    torso: ['neck', 'body', 'legs', 'base'], upperArm: ['body', 'base'], foreArm: ['hands', 'ring', 'body', 'base'],
    thigh: ['legs', 'base'], shin: ['feet', 'legs', 'base'], skirt: ['body', 'legs'], coat: ['body'], head: [], hairBack: [],
  };
  function lookDefs(B) {
    const T = B.torsoH, leg = B.thigh + B.shin, lr = B.limbR, lg = lr * 1.35;
    const front = n => n[2] > 0.25;
    const lowW = Math.max(B.waistW, B.hipW * 1.12);
    // váy / áo choàng dáng chữ A: miệng trên ôm hông, đáy loe; yBot = mép dưới, wb = nửa bề ngang đáy (theo hipW)
    const aLine = (yBot, wb, tag, g) => {
      const yTop = 0.04, hy = (yTop - yBot) / 2, hx = B.hipW * wb;
      // bo góc lớn: mặt trên hộp thang bo tròn → không thấy mặt phẳng hình thang khi nhìn từ trên xuống, váy hoà vào eo như vải
      return E([0, yTop - hy, 0], [hx, hy, B.hipW * wb * 0.82], g, { tag, box: Math.min(0.13, hy * 0.62), taper: Math.min(1, lowW * 1.06 / hx) });
    };
    const pleat = (p, y) => { const u = Math.atan2(p[0], p[2]) / (Math.PI * 2) * 14; return (u - Math.floor(u)) < 0.16 && y < -0.08 ? -0.3 : 0; };
    // vạt áo / lưng quần che đầu hai ống chân ở hông (s: lớp ngoài to hơn chút để không chồng khít lớp trong)
    const hem = (g, s = 1, tag = 'hem') => E([0, -T * 0.02, 0], [lowW * 1.08 * s, T * 0.12 * s, B.chestW * 0.72 * s], g, { tag, box: T * 0.11 * s });   // bo gần hết bề dày → mép vạt tròn
    // khối ôm đầu (mũ): cùng dáng sọ, to hơn mũ tóc
    const R = B.headR, hc = B.hc, H = [0, hc, 0];
    const at = (x, y, z) => [x * R, hc + y * R, z * R];
    const q = p => [p[0] / R, (p[1] - hc) / R, p[2] / R];
    const capBox = (s, g, tag, clipFn) => shellPrim(at, R, s, g, { tag, clip: clipFn ? p => clipFn(q(p)) : null });   // vỏ tròn ôm đầu (cùng dáng mũ tóc)
    const chain = (p, n) => ((Math.floor(p[0] * 64) + Math.floor(p[1] * 64)) & 1) ? 0.18 : -0.12;   // mắt xích lưới 2 px
    // =================================================================
    //  TRANG PHỤC THAM SỐ (dùng cho ~50 bộ đồ trong gamedata.SETS): mỗi món là một OBJECT dữ liệu
    //    { type: 'garb' | 'legwear' | 'handwear' | 'footwear', ...tham số }  → không cần viết hàm vẽ mới cho từng món.
    //  Chất liệu (mat): cloth, silk, leather, quilt (áo bông chần), plaid (kẻ ô), stripe (sọc trắng), studs (đinh tán),
    //    fur (lông thú), wrap (vải quấn), chain (lưới xích), scale (vảy), lamellar (lá giáp buộc dây), band (giáp lá ngang), plate (tấm)
    //  Nhóm màu: áo cloth1 (+ màu phụ cloth3), quần cloth2, găng gear, giày feetc — lấy từ tint của vật phẩm;
    //    giáp kim loại tô bằng chính màu vật phẩm + cờ m (điểm loé) → đồng, vàng, thép đen… đều là dữ liệu màu.
    // =================================================================
    const METALS = new Set(['chain', 'scale', 'lamellar', 'band', 'plate']);
    const hashN = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
    const frc = x => x - Math.floor(x);
    // tô chất liệu tại điểm p (toạ độ mảnh), n = pháp tuyến
    function paint(mat, g, p, n, tb = 0) {
      const u = Math.abs(n[0]) > Math.abs(n[2]) ? p[2] : p[0], Y = p[1];
      switch (mat) {
        case 'quilt': tb += (frc((u + Y) * 22) < 0.14 || frc((u - Y) * 22) < 0.14) ? -0.3 : 0.04; break;
        case 'plaid': { const a = Math.floor(u * 22) % 3 === 0, b = Math.floor(Y * 22) % 3 === 0; tb += a && b ? -0.45 : a || b ? -0.22 : 0.05; break; }
        case 'stripe': if (Math.floor(Y * 20) & 1) return { g: 'white', tb: tb - 0.05 }; break;
        case 'scale': { const r = Math.floor(Y * 26), du = Math.abs(frc(u * 20 + (r & 1) * 0.5) - 0.5), dv = frc(Y * 26); tb += dv < 0.1 + du * 0.7 ? -0.38 : dv > 0.72 ? 0.22 : 0; break; }
        case 'lamellar': { const r = Math.floor(Y * 15); if (frc(Y * 15) < 0.2) return { g: 'cloth3', tb: tb - 0.1 }; tb += (Math.floor(u * 40 + (r & 1) * 0.5) & 1) ? 0.08 : -0.12; break; }
        case 'band': tb += frc(Y * 12) < 0.16 ? -0.38 : 0.06; break;
        case 'studs': if (Math.abs(frc(u * 16 + 0.5) - 0.5) < 0.16 && Math.abs(frc(Y * 16 + 0.5) - 0.5) < 0.16) return { g: 'metal', t: 1 }; break;
        case 'chain': tb += chain(p) - 0.1; break;
        case 'fur': tb += (hashN(Math.floor(u * PPU), Math.floor(Y * PPU)) - 0.5) * 0.55 - 0.05; break;
        case 'wrap': tb += frc(Y * 26 + u * 6) < 0.25 ? -0.3 : 0.05; break;
        case 'silk': tb += 0.06; break;
        case 'plate': tb += -0.02; break;
      }
      return METALS.has(mat) ? { g, tb, m: 1 } : { g, tb };
    }
    const trimOr = (t, base) => t ? { g: t, tb: 0.05, m: t === 'accent' || t === 'metal' ? 1 : 0 } : { ...base, tb: (base.tb || 0) - 0.35 };
    // ---------- ÁO / GIÁP THÂN ----------
    //  mat, g, trim (nhóm viền), belt (nhóm thắt lưng), sash (đai vải), collar: 'v' | 'cross' | 'high', inner (nhóm áo lót lộ ra)
    //  front: 'buttons' | 'open' | 'tabard' | 'apron' | 'strap' | 'lace'   tabard / apron: nhóm màu
    //  chest: {mat, g} giáp ngực phủ lên phần trên   emblem: 'circle' | 'diamond' | 'cross' (+ emblemG)
    //  sleeve: {len 0..3 (không / cộc / tới khuỷu / dài), mat, g, wide}   pauldron: {size 'small'|'big'|'layer'|'spike', mat, g}
    //  mantle: {g, mat}  fur: nhóm lông cổ áo   robe: {len, w} (vạt dài kín)   tails: {len} (vạt áo khoác xẻ trước)
    function garb(o) {
      const G = o.g || 'cloth1', M = o.mat || 'cloth';
      const sl = o.sleeve || { len: 1 }, SG = sl.g || G, SM = sl.mat || M;
      const pd = o.pauldron, PG = pd && (pd.g || G), PM = pd && (pd.mat || 'plate');
      const main = (p, n, tb) => paint(M, G, p, n, tb);
      const decal = (part, p, n, pr) => {
        const y = p[1], ax = Math.abs(p[0]), F = front(n);
        if (pr.tag === 'pauldron') { const r = paint(PM, PG, p, n, p[1] < -lr * 0.9 ? -0.15 : 0.08); return pd.trim && p[1] < -lr * 1.05 + 0.01 ? trimOr(pd.trim, r) : r; }
        if (pr.tag === 'mantle') return y < T * 0.715 && o.mantle.trim ? trimOr(o.mantle.trim, {}) : paint(o.mantle.mat || 'cloth', o.mantle.g || G, p, n);
        if (pr.tag === 'furc') return paint('fur', o.fur, p, n, 0.05);
        if (pr.tag === 'sashK') return { g: o.sash, tb: -0.05 };
        if (pr.tag === 'sleeveW') return y < -B.armLow * 0.75 && o.trim ? trimOr(o.trim, {}) : paint(SM, SG, p, n);
        if (part === 'skirt' || part === 'coat') {
          const yb = -leg * (part === 'coat' ? o.tails.len : o.robe.len);
          if (y < yb + 0.022 && o.trim) return trimOr(o.trim, {});
          if (o.tabard && Math.abs(n[2]) > 0.4 && ax < B.hipW * 0.5) return { g: o.tabard, tb: pleat(p, y) };
          return main(p, n, pleat(p, y) * 0.6);
        }
        if (part === 'torso') {
          if (pr.tag === 'neck') return o.collar === 'high' ? main(p, n) : null;
          if (pr.tag === 'torsoHem') {
            if (o.sash && y > T * 0.06) return { g: o.sash, tb: frc(y * 40) < 0.2 ? -0.2 : 0 };
            if (o.belt && y > T * 0.1) return { g: o.belt, tb: -0.15 };
            if (o.tabard && Math.abs(n[2]) > 0.4 && ax < B.chestW * 0.42) return { g: o.tabard, tb: -0.1 };
            return y < -T * 0.09 && o.trim ? trimOr(o.trim, {}) : main(p, n, -0.12);
          }
          if (o.belt && y > T * 0.1 && y < T * 0.19) return (F && ax < 0.022) ? { g: 'accent', m: 1 } : { g: o.belt, tb: -0.15 };
          if (o.sash && y > T * 0.06 && y < T * 0.22) return { g: o.sash, tb: frc(y * 40) < 0.2 ? -0.2 : 0 };
          if (o.bare) {     // cởi trần: chỉ có dây đeo chéo / đai
            // thân hở vẫn có thể mang một dải áo ngang ngực (chest.from … chest.to, theo chiều cao thân)
            if (o.chest && y > T * (o.chest.from ?? 0.2) && y < T * (o.chest.to ?? 9)) return paint(o.chest.mat || 'plate', o.chest.g || G, p, n, F ? 0.1 : -0.04);
            if (o.front === 'strap' && Math.abs(n[2]) > 0.3) { const xl = -B.chestW * 0.75 + (y - T * 0.13) / (T * 0.85) * B.chestW * 1.5; if (Math.abs(p[0] - (n[2] > 0 ? xl : -xl)) < 0.028 && y < T * 0.98 && y > T * 0.13) return { g: o.strapG || 'leather' }; }
            return y < T * 0.06 ? main(p, n) : null;
          }
          // huy hiệu
          if (o.emblem && F) {
            const dx = ax, dy = y - T * 0.6, eg = o.emblemG || 'accent';
            const inE = o.emblem === 'circle' ? Math.hypot(dx, dy) < 0.046 : o.emblem === 'diamond' ? dx + Math.abs(dy) < 0.055 : (dx < 0.017 && Math.abs(dy) < 0.07) || (Math.abs(dy - 0.018) < 0.016 && dx < 0.05);
            if (inE) return { g: eg, tb: dy > 0 ? 0.25 : -0.05, m: eg === 'accent' || eg === 'metal' ? 1 : 0 };
          }
          // cổ áo
          if (o.collar === 'v' && F && y > T * 0.6 && ax < (y - T * 0.6) / (T * 0.4) * B.chestW * 0.34) return o.inner ? { g: o.inner } : null;
          if (o.collar === 'cross' && F) {
            if (y > T * 0.66 && ax < (y - T * 0.66) / (T * 0.34) * B.chestW * 0.3) return { g: o.inner || 'white' };
            const xe = B.chestW * (0.5 - 1.0 * (y - T * 0.2) / (T * 0.8));
            if (Math.abs(p[0] - xe) < 0.014 && y > T * 0.2) return trimOr(o.trim, main(p, n));
          }
          // phía trước
          const fr = o.front;
          if (fr === 'buttons' && F && ax < 0.016) return (ax < 0.009 && frc(y / T * 6) < 0.32) ? { g: 'accent', t: 1 } : trimOr(o.trim, main(p, n));
          if (fr === 'lace' && F && ax < 0.018 && y > T * 0.45) return (frc(y * 50 + (p[0] > 0 ? 0.5 : 0)) < 0.4) ? { g: 'white', tb: -0.1 } : null;
          if (fr === 'open' && F) { const w = B.chestW * (0.1 + 0.28 * Math.max(0, y) / T); if (ax < w) return { g: o.inner || 'white', tb: 0.05 }; if (ax < w + 0.016) return trimOr(o.trim, main(p, n)); }
          if (fr === 'tabard' && Math.abs(n[2]) > 0.4 && ax < B.chestW * 0.42 && y < T * 0.86) return Math.abs(ax - B.chestW * 0.4) < 0.013 ? trimOr(o.trim, { g: o.tabard }) : { g: o.tabard };
          if (fr === 'apron' && F && ax < B.chestW * (y > T * 0.62 ? 0.5 : 0.66) && (y < T * 0.62 || Math.abs(ax - B.chestW * 0.45) < 0.02)) return { g: o.apron, tb: -0.05 };
          if (fr === 'strap' && Math.abs(n[2]) > 0.3) { const xl = -B.chestW * 0.75 + (y - T * 0.13) / (T * 0.85) * B.chestW * 1.5; if (Math.abs(p[0] - (n[2] > 0 ? xl : -xl)) < 0.026 && y < T * 0.98 && y > T * 0.13) return { g: o.strapG || 'leather' }; }
          // giáp ngực phủ phần trên
          if (o.chest && y > T * (o.chest.from ?? 0.2)) {
            const r = paint(o.chest.mat || 'plate', o.chest.g || G, p, n, F && y > T * 0.45 ? 0.1 : -0.04);
            if (o.chest.ridge && F && ax < 0.009 && y > T * 0.3) return { ...r, tb: r.tb + 0.35 };
            if (o.trim && Math.abs(y - T * (o.chest.from ?? 0.2)) < 0.012) return trimOr(o.trim, r);
            return r;
          }
          if (o.trim && y < T * 0.04 && y > -T * 0.0) return main(p, n, -0.1);
          return main(p, n, F && y > T * 0.45 ? 0.04 : 0);
        }
        if (part === 'upperArm') {
          if (sl.len >= 2 || (sl.len === 1 && y > -B.armUp * 0.45)) {
            if (o.trim && sl.len === 1 && y < -B.armUp * 0.38) return trimOr(o.trim, {});
            return paint(SM, SG, p, n);
          }
          return null;
        }
        if (part === 'foreArm' && pr.tag !== 'hand') {
          if (sl.len >= 3) return (o.trim && y < -B.armLow * 0.85) ? trimOr(o.trim, {}) : paint(SM, SG, p, n);
          if (sl.len === 2 && y > -B.armLow * 0.25) return paint(SM, SG, p, n);
        }
        return null;
      };
      const extra = part => {
        const out = [];
        if (part === 'torso') {
          out.push(hem(G, 1.05, 'torsoHem'));
          if (o.mantle) out.push(E([0, T * 0.86, 0], [B.chestW * 1.3, T * 0.17, B.chestW * 1.06], o.mantle.g || G, { tag: 'mantle', bias: 0.05 }));
          if (o.fur) out.push(E([0, T * 0.93, -0.004], [B.chestW * 1.08, T * 0.11, B.chestW * 0.86], o.fur, { tag: 'furc', box: 0.03 }));
          if (o.sash) out.push(E([B.chestW * 0.7, T * 0.08, B.chestW * 0.45], [0.03, T * 0.14, 0.022], o.sash, { tag: 'sashK', rot: [0, 0, 0.2] }));
        }
        if (part === 'upperArm' && pd) {
          if (pd.size === 'small') out.push(E([0, -0.015, 0], [lr * 1.75, lr * 1.3, lr * 1.65], PG, { tag: 'pauldron', bias: 0.05 }));
          else if (pd.size === 'layer') out.push(E([0, -B.armUp * 0.26, 0], [lr * 1.75, B.armUp * 0.34, lr * 1.6], PG, { tag: 'pauldron', bias: 0.05, box: Math.min(lr * 1.5, B.armUp * 0.3), taper: 0.7 }));
          else {
            out.push(E([0, -0.01, 0], [lr * 2.1, lr * 1.5, lr * 1.95], PG, { tag: 'pauldron', bias: 0.05, box: lr * 1.4 }));
            if (pd.size === 'spike') out.push(E([lr * 0.2, lr * 2.0, 0], [lr * 0.6, lr * 1.2, lr * 0.6], PG, { tag: 'pauldron', box: lr * 0.12, taper: 0.08, rot: [0, 0, 0.35] }));
          }
        }
        if (part === 'foreArm' && sl.wide) out.push(E([0, -B.armLow * 0.45, 0], [lr * 1.75, B.armLow * 0.5, lr * 1.75], SG, { tag: 'sleeveW' }));
        if (part === 'skirt') {
          if (o.robe) out.push(aLine(-leg * o.robe.len, o.robe.w || 1.45, 'robe', G));
        }
        // vạt áo khoác xẻ trước: mảnh 'coat' riêng — nhìn từ trước nằm SAU chân, từ sau nằm TRƯỚC chân
        if (part === 'coat' && o.tails) { const pr = aLine(-leg * o.tails.len, o.tails.w || 1.35, 'tails', G); pr.clip = q2 => !(q2[2] > 0 && Math.abs(q2[0]) < B.hipW * 0.55 && q2[1] < -0.02); out.push(pr); }
        return out;
      };
      return { slot: 'body', skirt: !!o.robe, coat: !!o.tails, decal, extra };
    }
    // ---------- QUẦN / VÁY ----------
    //  mat, g, cut (quần đùi: tỉ lệ đùi còn vải), len: 'full' | 'knee' (để trần ống quyển) | 'calf'
    //  stripe: nhóm sọc hông, wraps: nhóm băng quấn ống, knee: {g, mat} ốp gối, belt
    //  skirt: {len, w, g, mat, slit} (váy / hakama phủ ngoài), apron: nhóm tạp dề trước váy
    function legwear(o) {
      const G = o.g || 'cloth2', M = o.mat || 'cloth', len = o.len || 'full', sk = o.skirt;
      const decal = (part, p, n, pr) => {
        const y = p[1];
        if (pr.tag === 'knee') return paint(o.knee.mat || 'plate', o.knee.g || G, p, n, 0.15);
        if (part === 'torso') {
          if (pr.tag === 'legsHem') return paint(M, G, p, n);
          if (pr.tag === 'neck' || y >= T * 0.07) return null;
          if (o.belt && y > T * 0.0) return { g: o.belt, tb: -0.15 };
          return paint(M, G, p, n);
        }
        if (part === 'skirt') {
          const yb = -leg * sk.len;
          if (o.apron && n[2] > 0.5 && Math.abs(p[0]) < B.hipW * 0.5 && y > yb * 0.85) return { g: o.apron };
          if (sk.trim && y < yb + 0.02) return trimOr(sk.trim, {});
          return paint(sk.mat || M, sk.g || G, p, n, pleat(p, y) * (sk.pleat ?? 1));
        }
        if (part === 'thigh') {
          if (o.cut && y < -B.thigh * o.cut) return null;
          if (o.stripe && Math.abs(n[0]) > 0.6) return { g: o.stripe };
          return paint(M, G, p, n, Math.abs(p[0]) < 0.006 && front(n) ? -0.2 : 0);
        }
        if (part === 'shin') {
          if (pr.tag === 'foot') return null;
          if (o.cut) return null;
          if (o.wraps && y < -B.shin * 0.12) return { g: o.wraps, tb: frc(y * 30 + p[0] * 8) < 0.28 ? -0.3 : 0.05 };
          if (len === 'knee') return null;
          if (len === 'calf' && y < -B.shin * 0.5) return null;
          if (o.stripe && Math.abs(n[0]) > 0.6) return { g: o.stripe };
          return paint(M, G, p, n);
        }
        return null;
      };
      const extra = part => {
        if (part === 'torso') return [hem(G, 1.0, 'legsHem')];
        if (part === 'shin' && o.knee) return [E([0, -0.01, lg * 0.35], [lg * 1.15, lg * 0.85, lg * 0.75], o.knee.g || G, { tag: 'knee', box: lg * 0.7 })];
        if (part === 'skirt' && sk) {
          const pr = aLine(-leg * sk.len, sk.w || 1.5, 'skirtL', sk.g || G);
          if (sk.slit) pr.clip = q2 => !(q2[2] > 0 && Math.abs(q2[0]) < B.hipW * 0.22 && q2[1] < -leg * 0.25);
          return [pr];
        }
        return [];
      };
      return { slot: 'legs', skirt: !!sk, decal, extra };
    }
    // ---------- GIÁP TAY ----------
    //  mat, g, len (phần cẳng tay phủ, 0..1), hand: 'bare' | 'cover' | 'fingerless', trim, cuff (loe ở miệng găng), straps (nhóm dây), upper (ốp khuỷu + bắp tay)
    function handwear(o) {
      const G = o.g || 'gear', M = o.mat || 'leather', ln = o.len ?? 0.5;
      const decal = (part, p, n, pr) => {
        const y = p[1];
        if (pr.tag === 'cuff') return o.trim ? trimOr(o.trim, {}) : paint(M, G, p, n, 0.15);
        if (pr.tag === 'cop') return paint(M, G, p, n, 0.2);
        if (part === 'upperArm' && o.upper) return y < -B.armUp * 0.45 ? paint(M, G, p, n, -0.05) : null;
        if (part !== 'foreArm') return null;
        if (pr.tag === 'hand') {
          if (o.hand === 'bare') return null;
          if (o.hand === 'fingerless' && y < -B.armLow - lr * 0.75) return null;
          return paint(M === 'wrap' ? 'wrap' : M, G, p, n, -0.08);
        }
        const top = -B.armLow * (1 - ln);
        if (y > top) return null;
        if (y > top - 0.012) return o.trim ? trimOr(o.trim, {}) : paint(M, G, p, n, -0.35);
        if (o.straps && (Math.abs(y - (top - B.armLow * ln * 0.35)) < 0.01 || Math.abs(y - (top - B.armLow * ln * 0.75)) < 0.01)) return { g: o.straps, tb: -0.1 };
        return paint(M, G, p, n);
      };
      const extra = part => {
        const out = [];
        if (part === 'foreArm' && o.cuff) out.push(E([0, -B.armLow * (1 - ln) - 0.012, 0], [lr * 1.2, B.armLow * 0.13, lr * 1.14], G, { tag: 'cuff', box: Math.min(lr * 1.1, B.armLow * 0.125) }));
        if (part === 'upperArm' && o.upper) out.push(E([0, -B.armUp + 0.01, -lr * 0.35], [lr * 0.95, lr * 0.8, lr * 0.75], G, { tag: 'cop', box: lr * 0.7 }));
        return out;
      };
      return { slot: 'hands', decal, extra };
    }
    // ---------- GIÀY / GIÁP CHÂN ----------
    //  mat, g, h (chiều cao cổ giày: 0.15 giày thấp … 0.95 tới gối), sandal (để lộ chân, chỉ có quai),
    //  fold (gấp cổ giày, nhóm màu), fur (viền lông), knee (ốp gối), trim, lace (nhóm dây buộc phía trước)
    function footwear(o) {
      const G = o.g || 'feetc', M = o.mat || 'leather', h = o.h ?? 0.5;
      const decal = (part, p, n, pr) => {
        if (part !== 'shin') return null;
        const y = p[1], top = -B.shin * (1 - h);
        if (pr.tag === 'knee2') return paint(M, G, p, n, 0.2);
        if (pr.tag === 'fold') return o.trim ? trimOr(o.trim, {}) : paint(M, o.fold, p, n, 0.12);
        if (pr.tag === 'furTop') return paint('fur', o.fur, p, n, 0.1);
        if (pr.tag === 'foot') {
          if (o.sandal) return (frc(p[2] * 26) < 0.4 || Math.abs(p[0]) > lg * 0.8) ? { g: G, tb: -0.1 } : null;
          return paint(M, G, p, n, -0.18);
        }
        if (o.sandal) return (y < -B.shin * 0.82 && y > -B.shin * 0.88) || (y < top && frc((y + p[0]) * 18) < 0.3) ? { g: G } : null;
        if (y > top) return null;
        if (y > top - 0.012) return o.trim ? trimOr(o.trim, {}) : paint(M, G, p, n, -0.3);
        if (o.lace && front(n) && Math.abs(p[0]) < 0.014 && frc(y * 40) < 0.45) return { g: o.lace, tb: 0.1 };
        return paint(M, G, p, n, n[0] * (p[0] > 0 ? 1 : -1) > 0.5 ? -0.2 : 0);
      };
      const extra = part => {
        const out = [];
        if (part !== 'shin') return out;
        const top = -B.shin * (1 - h);
        if (o.knee) out.push(E([0, -0.01, lg * 0.35], [lg * 1.12, lg * 0.82, lg * 0.72], G, { tag: 'knee2', box: lg * 0.68 }));
        if (o.fold) out.push(E([0, top - 0.012, 0], [lg * 1.1, 0.026, lg * 1.04], o.fold, { tag: 'fold' }));
        if (o.fur) out.push(E([0, top - 0.01, 0], [lg * 1.22, 0.038, lg * 1.16], o.fur, { tag: 'furTop' }));
        return out;
      };
      return { slot: 'feet', decal, extra };
    }
    return {
      garb, legwear, handwear, footwear,
      // ---------- đồ lót (khi không mặc áo / quần) ----------
      base: {
        decal(part, p, n, pr) {
          if (part !== 'torso' || pr.tag === 'neck') return null;
          if (B.female && p[1] > T * 0.58 && p[1] < T * 0.86) return { g: 'white' };
          if (p[1] < 0.07) return { g: 'white' };
          return null;
        },
        extra: part => part === 'torso' ? [hem('white', 0.98)] : [],
      },
      // ================= ÁO =================
      ragShirt: { slot: 'body',  // áo vải RÁCH khởi đầu: vải thô bạc màu, vạt lởm chởm, 2 lỗ rách hở da, miếng vá, cổ xệ, thắt dây thừng, tay áo rách không đều
        decal(part, p, n, pr) {
          const y = p[1], ang = Math.atan2(p[0], p[2]);
          if (part === 'torso') {
            if (pr.tag === 'neck') return null;
            if (y < T * 0.03) {                                                      // vạt dưới: gấu lởm chởm như bị xé
              const cut = -T * 0.05 - T * 0.06 * Math.abs(Math.sin(ang * 3.7 + 1.3)) - T * 0.02 * Math.sin(ang * 9);
              return y > cut ? { g: 'cloth1', tb: y < cut + 0.013 ? -0.32 : -0.05 } : null;
            }
            if (y < T * 0.1) return { g: 'leather', tb: (Math.floor(ang * 7) & 1) ? 0 : -0.22 };        // dây thừng thắt ngang
            // lỗ rách hở da, mép tưa sẫm (đủ to để thấy rõ ở độ phân giải pixel)
            const hole = (cx, cy, r, back) => (back ? n[2] < -0.25 : n[2] > 0.25) ? Math.hypot(p[0] - cx, (y - cy) * 0.8) / r : 9;
            const hd = Math.min(hole(B.chestW * 0.34, T * 0.6, 0.034), hole(-B.chestW * 0.2, T * 0.26, 0.026), hole(B.chestW * 0.18, T * 0.46, 0.03, 1), hole(-B.chestW * 0.3, T * 0.7, 0.022, 1));
            if (hd < 1) return null;
            if (hd < 1.45) return { g: 'cloth1', tb: -0.4 };
            const px = p[0] + B.chestW * 0.3, py = y - T * 0.72;                                                // miếng vá khác màu + đường khâu
            if (n[2] > 0.25 && Math.abs(px) < 0.04 && Math.abs(py) < 0.034) return { g: 'cloth3', tb: Math.abs(px) > 0.032 || Math.abs(py) > 0.026 ? ((Math.floor((p[0] + y) * 120) & 1) ? -0.35 : 0.1) : 0 };
            if (y > T * 0.9 && Math.abs(p[0]) < B.chestW * 0.5 && n[2] > 0) return null;                  // cổ áo rộng, xệ
            const dirt = Math.sin(p[0] * 61 + y * 23) + Math.sin(p[0] * 17 - y * 71 + p[2] * 40);              // vết bẩn loang
            return { g: 'cloth1', tb: dirt > 1.35 ? -0.24 : Math.sin(p[0] * 90 + y * 40) > 0.85 ? -0.12 : 0 };
          }
          if (part === 'upperArm') {                                                  // tay áo rách ngắn dài không đều, mép tưa
            const side = p[0] > 0 ? 1 : 0, cut = -B.armUp * (side ? 0.32 : 0.55) - B.armUp * 0.08 * Math.sin(ang * 6);
            return y > cut ? { g: 'cloth1', tb: y < cut + 0.012 ? -0.3 : 0 } : null;
          }
          return null;
        },
        extra: () => [],
      },
      tunic: { slot: 'body',     // áo lữ khách: cộc tay, thắt lưng có khoá, dây chéo ngực, vạt dài
        decal(part, p, n, pr) {
          const y = p[1];
          if (part === 'torso') {
            if (pr.tag === 'neck') return null;
            if (y < T * 0.04) return { g: 'cloth1', tb: y < -T * 0.09 ? -0.2 : 0 };
            if (y < T * 0.13) return (front(n) && Math.abs(p[0]) < 0.024) ? { g: 'accent' } : { g: 'leather', tb: -0.15 };
            const sx = B.chestW * 0.75, xl = -sx + (y - T * 0.13) / (T * 0.85) * sx * 2;
            if (Math.abs(n[2]) > 0.3 && Math.abs(p[0] - (n[2] > 0 ? xl : -xl)) < 0.026 && y < T * 0.98) return { g: 'leather' };
            if (y > T * 0.9 && Math.abs(p[0]) < B.chestW * 0.55) return { g: 'cloth1', tb: -0.25 };
            return { g: 'cloth1' };
          }
          if (part === 'upperArm') return y > -B.armUp * 0.4 ? { g: 'cloth1' } : null;
          if (part === 'torsoHem') return { g: 'cloth1', tb: p[1] < -T * 0.09 ? -0.2 : 0 };
          return null;
        },
        extra: part => part === 'torso' ? [hem('cloth1', 1.05, 'torsoHem')] : [],
      },
      leatherArmor: { slot: 'body',   // giáp da: ngực da tán đinh, giáp vai kim loại
        decal(part, p, n, pr) {
          const y = p[1];
          if (part === 'torso') {
            if (pr.tag === 'neck') return null;
            if (pr.tag === 'torsoHem') return { g: 'leather', tb: y < -T * 0.09 ? -0.35 : -0.15 };
            if (front(n) && y > T * 0.84 && Math.abs(p[0]) < 0.03) return { g: 'cloth1' };
            if (y < 0.06) return { g: 'leather', tb: -0.15 };
            if (y > T * 0.14 && y < T * 0.24) return (front(n) && Math.abs(p[0]) < 0.022) ? { g: 'accent' } : { g: 'leather', tb: -0.2 };
            if (front(n) && Math.abs(Math.abs(p[0]) - B.chestW * 0.42) < 0.012 && Math.abs(y - T * 0.68) < 0.014) return { g: 'metal' };
            if (front(n) && y > T * 0.45 && Math.abs(p[0]) < 0.008) return { g: 'leather', tb: -0.25 };
            return { g: 'leather', tb: front(n) && y > T * 0.45 ? 0.12 : 0 };
          }
          if (part === 'upperArm') return pr.tag === 'pauldron' ? null : (y > -B.armUp * 0.45 ? { g: 'cloth1' } : null);
          return null;
        },
        extra(part) {
          if (part === 'torso') return [hem('leather', 1.05, 'torsoHem')];
          if (part === 'upperArm') return [E([0, -0.015, 0], [lr * 1.85, lr * 1.35, lr * 1.75], 'metal', { tag: 'pauldron', bias: 0.05 })];
          return [];
        },
      },
      chainmail: { slot: 'body',     // áo xích + áo khoác ngoài (tabard) màu áo
        decal(part, p, n, pr) {
          const y = p[1];
          if (part === 'torso') {
            if (pr.tag === 'neck') return null;
            const tab = Math.abs(p[0]) < B.chestW * 0.42 && Math.abs(n[2]) > 0.4 && y < T * 0.86;
            if (y > T * 0.12 && y < T * 0.2) return tab && front(n) && Math.abs(p[0]) < 0.024 ? { g: 'accent' } : { g: 'leather', tb: -0.2 };
            if (tab) return { g: 'cloth1', tb: Math.abs(Math.abs(p[0]) - B.chestW * 0.4) < 0.012 ? 0.3 : 0 };
            return { g: 'metal', tb: chain(p, n) - 0.1 };
          }
          if (part === 'torsoHem') return Math.abs(p[0]) < B.chestW * 0.42 ? { g: 'cloth1', tb: -0.15 } : { g: 'metal', tb: chain(p, n) - 0.15 };
          if (part === 'upperArm') return { g: 'metal', tb: chain(p, n) - 0.1 };
          if (part === 'foreArm' && pr.tag !== 'hand' && y > -B.armLow * 0.35) return { g: 'metal', tb: chain(p, n) - 0.15 };
          return null;
        },
        extra: part => part === 'torso' ? [hem('metal', 1.05, 'torsoHem')] : [],
      },
      robe: { slot: 'body', skirt: true,   // áo choàng pháp sư: khăn choàng vai, tay áo rộng, vạt dài chữ A
        decal(part, p, n, pr) {
          const y = p[1];
          if (part === 'torso') {
            if (pr.tag === 'mantle') return y < T * 0.76 ? { g: 'accent' } : null;
            if (pr.tag === 'collar') return null;
            if (front(n) && Math.abs(p[0]) < 0.012) return { g: 'accent' };
            if (y > T * 0.14 && y < T * 0.2) return { g: 'accent', tb: -0.1 };
            return { g: 'cloth1' };
          }
          if (part === 'upperArm') return { g: 'cloth1' };
          if (part === 'foreArm') {
            if (pr.tag === 'sleeve') return y < -B.armLow * 0.72 ? { g: 'accent' } : null;
            return pr.tag === 'hand' ? null : { g: 'cloth1' };
          }
          if (part === 'skirt') return y < -leg * 0.86 ? { g: 'accent' } : (front(n) && Math.abs(p[0]) < 0.012 ? { g: 'accent' } : { g: 'cloth1', tb: pleat(p, y) });
          return null;
        },
        extra(part) {
          if (part === 'torso') return [
            E([0, T * 0.86, 0], [B.chestW * 1.32, T * 0.17, B.chestW * 1.08], 'cloth1', { tag: 'mantle', bias: 0.05 }),
            E([0, T + 0.012, -0.005], [0.058, 0.045, 0.055], 'cloth1', { tag: 'collar' }),
          ];
          if (part === 'foreArm') return [E([0, -B.armLow * 0.45, 0], [lr * 1.75, B.armLow * 0.5, lr * 1.75], 'cloth1', { tag: 'sleeve' })];
          if (part === 'skirt') return [aLine(-leg * 0.95, 1.45, 'robe', 'cloth1')];
          return [];
        },
      },
      plate: { slot: 'body',   // giáp tấm: ngực thép, giáp vai to, váy giáp
        decal(part, p, n, pr) {
          const y = p[1];
          if (part === 'torso') {
            if (pr.tag === 'neck') return null;
            if (pr.tag === 'torsoHem') return { g: 'metal', tb: (Math.floor(p[0] * 24) & 1) ? -0.1 : -0.3 };
            if (y > T * 0.12 && y < T * 0.2) return { g: 'leather', tb: -0.15 };
            if (n[2] > 0.3 && Math.abs(p[0]) < B.chestW * 0.3 && y < T * 0.45) return { g: 'cloth1', tb: Math.abs(Math.abs(p[0]) - B.chestW * 0.28) < 0.01 ? 0.3 : 0 };   // vạt áo màu riêng trước bụng
            if (front(n) && Math.abs(p[0]) < 0.01 && y > T * 0.25) return { g: 'metal', tb: 0.35 };       // gờ giữa ngực
            if (front(n) && Math.abs(p[0]) < B.chestW * 0.28 && y > T * 0.5 && y < T * 0.58) return { g: 'accent' };
            return { g: 'metal', tb: front(n) && y > T * 0.45 ? 0.1 : -0.05 };
          }
          if (part === 'upperArm') return pr.tag === 'pauldron' ? { g: 'metal', tb: p[1] < -0.03 ? -0.2 : 0.1 } : { g: 'cloth1' };
          return null;
        },
        extra(part) {
          if (part === 'torso') return [hem('metal', 1.07, 'torsoHem')];
          if (part === 'upperArm') return [
            E([0, -0.01, 0], [lr * 2.1, lr * 1.5, lr * 1.95], 'metal', { tag: 'pauldron', bias: 0.05, box: lr * 1.4 }),
          ];
          return [];
        },
      },
      // ================= QUẦN =================
      pants: { slot: 'legs',
        decal(part, p, n, pr) {
          if (part === 'torso') return pr.tag !== 'neck' && p[1] < T * 0.07 ? { g: 'cloth2' } : null;
          if (part === 'thigh') return { g: 'cloth2', tb: Math.abs(p[0]) < 0.006 && front(n) ? -0.2 : 0 };
          if (part === 'shin') return pr.tag === 'foot' ? null : { g: 'cloth2' };
          if (part === 'legsHem') return { g: 'cloth2' };
          return null;
        },
        extra: part => part === 'torso' ? [hem('cloth2', 1.0, 'legsHem')] : [],
      },
      shorts: { slot: 'legs',         // quần đùi vải rách (goblin): chỉ phủ nửa trên đùi, gấu lởm chởm
        decal(part, p, n, pr) {
          if (part === 'torso') return pr.tag !== 'neck' && p[1] < T * 0.07 ? { g: 'cloth2', tb: -0.1 } : null;
          if (part === 'thigh') {
            const a = Math.atan2(p[0], p[2]), cut = -B.thigh * (0.48 + 0.1 * Math.sin(a * 5) + 0.04 * Math.sin(a * 13));
            const dirt = Math.sin(p[0] * 70 + p[1] * 31) + Math.sin(p[2] * 55 - p[1] * 47);
            return p[1] > cut ? { g: 'cloth2', tb: p[1] < cut + 0.014 ? -0.36 : dirt > 1.3 ? -0.22 : 0 } : null;
          }
          return null;
        },
        extra: () => [],
      },
      loincloth: { slot: 'legs',      // khố: dây da quanh hông + tấm vải rủ trước và sau
        decal(part, p, n, pr) {
          if (pr.tag === 'flap') return { g: 'cloth2', tb: (Math.floor(p[0] * 40) & 1) ? 0.06 : -0.08 };
          if (part === 'torso') return pr.tag !== 'neck' && p[1] < T * 0.06 && p[1] > -T * 0.04 ? { g: 'leather', tb: -0.1 } : null;
          return null;
        },
        extra: part => part === 'torso' ? [
          E([0, -T * 0.16, B.chestW * 0.5], [B.waistW * 0.42, T * 0.2, 0.016], 'cloth2', { tag: 'flap', box: 0.01 }),
          E([0, -T * 0.13, -B.chestW * 0.5], [B.waistW * 0.46, T * 0.17, 0.016], 'cloth2', { tag: 'flap', box: 0.01 }),
        ] : [],
      },
      leatherPants: { slot: 'legs',
        decal(part, p, n, pr) {
          if (part === 'torso') return pr.tag !== 'neck' && p[1] < T * 0.07 ? { g: 'leather', tb: -0.15 } : null;
          if (part === 'thigh') return { g: 'leather', tb: Math.abs(p[1] + B.thigh * 0.5) < 0.012 ? -0.35 : -0.05 };   // đường may ngang
          if (part === 'shin') return pr.tag === 'foot' ? null : { g: 'leather', tb: -0.05 };
          if (part === 'legsHem') return { g: 'leather', tb: -0.15 };
          return null;
        },
        extra: part => part === 'torso' ? [hem('leather', 1.0, 'legsHem')] : [],
      },
      skirt: { slot: 'legs', skirt: true,    // váy dân làng + tất trắng
        decal(part, p, n, pr) {
          const y = p[1];
          if (part === 'skirt') {
            if (n[2] > 0.55 && Math.abs(p[0]) < B.hipW * 0.5 && y > -leg * 0.29) return { g: 'white' };
            return { g: 'cloth2', tb: (y < -leg * 0.31 ? -0.1 : 0) + pleat(p, y) };
          }
          if (part === 'thigh') return { g: 'white' };
          if (part === 'shin') return pr.tag === 'foot' ? null : (y > -B.shin * 0.88 ? { g: 'white' } : null);
          return null;
        },
        extra: part => part === 'skirt' ? [aLine(-leg * 0.36, 1.3, 'skirtL', 'cloth2')] : [],   // váy ngắn chuẩn (2026-10-16): trên gối, ít bồng
      },
      skirtMini: { slot: 'legs', skirt: true,   // váy ngắn trên gối (Lura; người dùng 2026-10-16: mọi váy ngắn dùng cỡ này, ít bồng) + tất trắng cao cổ, viền gấu sáng
        decal(part, p, n, pr) {
          const y = p[1];
          if (part === 'skirt') return y < -leg * 0.3 ? { g: 'white' } : { g: 'cloth2', tb: pleat(p, y) };
          if (part === 'thigh') return y < -B.thigh * 0.45 ? { g: 'white' } : null;
          if (part === 'shin') return pr.tag === 'foot' ? null : (y > -B.shin * 0.88 ? { g: 'white' } : null);
          return null;
        },
        extra: part => part === 'skirt' ? [aLine(-leg * 0.36, 1.3, 'skirtL', 'cloth2')] : [],
      },
      skirtMini: { slot: 'legs', skirt: true,    // váy ngắn + tất trắng tới giữa đùi
        decal(part, p, n, pr) {
          const y = p[1];
          if (part === 'skirt') return y < -leg * 0.3 ? { g: 'white' } : { g: 'cloth2', tb: pleat(p, y) };
          if (part === 'thigh') return y < -B.thigh * 0.45 ? { g: 'white' } : null;
          if (part === 'shin') return pr.tag === 'foot' ? null : (y > -B.shin * 0.88 ? { g: 'white' } : null);
          return null;
        },
        extra: part => part === 'skirt' ? [aLine(-leg * 0.36, 1.3, 'skirtL', 'cloth2')] : [],
      },
      petalMini: { slot: 'legs', skirt: true,    // váy cánh hoa ngắn: xoè rộng, mép cắt lượn như cánh hoa, chân trần
        decal(part, p, n, pr) {
          const y = p[1];
          if (part !== 'skirt') return null;
          const a = Math.atan2(p[0], p[2]), lobe = Math.abs(Math.sin(a * 4));
          if (y < -leg * (0.22 + 0.06 * lobe)) return { g: 'inner', tb: -0.1 };
          return { g: 'cloth2', tb: pleat(p, y) + (y > -leg * 0.05 ? -0.15 : 0) };
        },
        extra: part => part === 'skirt' ? [aLine(-leg * 0.3, 1.62, 'skirtL', 'cloth2')] : [],
      },
      plateLegs: { slot: 'legs',     // quần giáp: đùi thép, ống quyển thép, ốp gối
        decal(part, p, n, pr) {
          if (part === 'torso') return pr.tag !== 'neck' && p[1] < T * 0.07 ? { g: 'cloth2' } : null;
          if (part === 'thigh') return { g: 'metal', tb: (Math.floor(-p[1] * 22) & 1) ? 0.05 : -0.2 };   // các lá giáp chồng
          if (part === 'shin') return pr.tag === 'knee' ? { g: 'metal', tb: 0.2 } : pr.tag === 'foot' ? null : { g: 'metal', tb: -0.05 };
          if (part === 'legsHem') return { g: 'cloth2' };
          return null;
        },
        extra(part) {
          if (part === 'torso') return [hem('cloth2', 1.0, 'legsHem')];
          if (part === 'shin') return [E([0, -0.01, lg * 0.35], [lg * 1.15, lg * 0.85, lg * 0.75], 'metal', { tag: 'knee', box: lg * 0.7 })];
          return [];
        },
      },
      // ================= MŨ =================
      hood: { slot: 'head',      // mũ trùm vải, khoét mặt, vạt sau gáy + chóp mũ rủ ra sau
        decal(part, p, n, pr) { const [x, y, z] = q(p); const rim = z > 0.1 && y < 0.5 && Math.abs(x) < 0.85; return { g: 'hatc', tb: rim ? -0.25 : y > 0.7 ? 0.1 : 0 }; },
        extra: part => part === 'head' ? [
          capBox(1.24, 'hatc', 'hood', ([x, y, z]) => y > -1.0 && !(z > 0.15 && y < 0.42 && Math.abs(x) < 0.74)),
          E(at(0, -0.95, -0.62), [R * 0.95, R * 0.5, R * 0.42], 'hatc', { tag: 'hood', box: R * 0.3 }),
          E(at(0, 0.5, -1.2), [R * 0.27, R * 0.36, R * 0.24], 'hatc', { tag: 'hood', rot: [-1.15, 0, 0] }),
        ] : [],
      },
      // khăn trùm nhẫn giả: trùm kín đầu + che nửa dưới mặt, chừa khe mắt (khe bao trọn mắt: mắt ở y ≈ -0.26, lông mày ≈ +0.12…+0.25);
      //  băng trán kim loại, nút khăn màu phụ (cloth3 của áo) sau gáy buông hai đuôi dài
      ninjaMask: { slot: 'head',
        decal(part, p, n, pr) {
          if (pr.tag === 'nmPlate') { const [x, y] = q(p); return { g: 'metal', tb: Math.abs(x) < 0.05 && Math.abs(y - 0.5) < 0.05 ? -0.4 : 0.1 }; }
          if (pr.tag === 'nmKnot' || pr.tag === 'nmTail') return { g: 'cloth3', tb: n[1] < -0.2 ? -0.3 : 0 };
          if (pr.tag === 'nmBand') return { g: 'hatc', tb: -0.35 };
          const [x, y, z] = q(p);
          const fold = z > 0.2 && y < -0.1 && (Math.floor((y + 2) * 9) & 1) ? -0.12 : 0;   // nếp quấn ngang trên khăn che mặt
          return { g: 'hatc', tb: (z > 0.1 && Math.abs(y + 0.12) < 0.46 && Math.abs(x) < 0.82 ? -0.2 : y > 0.7 ? 0.08 : 0) + fold };
        },
        extra: part => part === 'head' ? [
          capBox(1.2, 'hatc', 'nmHood', ([x, y, z]) => y > -1.05 && !(z > 0.15 && y < 0.3 && y > -0.54 && Math.abs(x) < 0.74)),
          E(at(0, -0.95, -0.5), [R * 0.85, R * 0.42, R * 0.4], 'hatc', { tag: 'nmHood', box: R * 0.28 }),
          E(at(0, 0.5, 0), [R * SK[0] * 1.2, R * 0.1, R * SK[2] * 1.22], 'hatc', { tag: 'nmBand', box: R * 0.04 }),
          E(at(0, 0.5, 1.12), [R * 0.44, R * 0.15, R * 0.07], 'metal', { tag: 'nmPlate', box: R * 0.03 }),
          E(at(0, 0.48, -1.2), [R * 0.2, R * 0.16, R * 0.13], 'cloth3', { tag: 'nmKnot', box: R * 0.06 }),
          ...[-1, 1].map(sx => E(at(sx * 0.16, 0.0, -1.5), [R * 0.11, R * 0.55, R * 0.045], 'cloth3', { tag: 'nmTail', box: R * 0.03, taper: 0.4, rot: [-0.75, 0, sx * 0.3] })),
        ] : [],
      },
      leatherCap: { slot: 'head',  // mũ da: lưỡi trai mỏng chúc xuống, nút chỏm
        decal(part, p, n, pr) { const [, y] = q(p); return { g: 'leather', tb: y < 0.32 ? -0.3 : (Math.floor(p[0] * 40) % 4 === 0 ? -0.15 : 0.05) }; },
        extra: part => part === 'head' ? [
          capBox(1.17, 'leather', 'cap', ([x, y, z]) => y > (z > 0.3 ? 0.22 : 0.02)),
          E(at(0, 0.2, 1.0), [R * 0.66, R * 0.06, R * 0.36], 'leather', { tag: 'cap', rot: [0.28, 0, 0] }),     // lưỡi trai
          E(at(0, 1.17, -0.02), [R * 0.1, R * 0.06, R * 0.1], 'leather', { tag: 'cap' }),                         // nút chỏm
        ] : [],
      },
      helm: { slot: 'head',      // mũ sắt: vành ngang, ốp má, sống mũi, mào đồng nhiều đốt
        decal(part, p, n, pr) {
          const [x, y, z] = q(p);
          if (Math.abs(y - 0.48) < 0.06 && z > -0.2) return { g: 'accent' };                                  // viền đồng ngang trán
          if (z > 0 && Math.abs(Math.abs(x) - 0.5) < 0.05 && y > 0.55 && y < 0.62) return { g: 'metal', t: 0 };   // đinh tán
          return { g: 'metal', tb: y > 0.75 ? 0.1 : -0.05 };
        },
        extra: part => part === 'head' ? [
          capBox(1.2, 'metal', 'helm', ([x, y, z]) => y > -0.62 && !(z > 0.2 && y < 0.42 && Math.abs(x) < 0.6)),
          E(at(0, 0.1, 1.08), [R * 0.07, R * 0.36, R * 0.06], 'metal', { tag: 'helm', box: R * 0.03 }),
          E(at(0, 0.3, 0), [R * SK[0] * 1.23, R * 0.075, R * SK[2] * 1.25], 'metal', { tag: 'helm' }),
          E(at(-0.98, -0.2, 0.2), [R * 0.13, R * 0.42, R * 0.4], 'metal', { tag: 'helm', rot: [0, 0, 0.12] }),
          E(at(0.98, -0.2, 0.2), [R * 0.13, R * 0.42, R * 0.4], 'metal', { tag: 'helm', rot: [0, 0, -0.12] }),
          E(at(0, 1.2, 0.62), [R * 0.09, R * 0.1, R * 0.2], 'accent', { tag: 'helm' }),
          E(at(0, 1.3, 0.12), [R * 0.09, R * 0.14, R * 0.26], 'accent', { tag: 'helm' }),
          E(at(0, 1.28, -0.4), [R * 0.09, R * 0.14, R * 0.26], 'accent', { tag: 'helm' }),
          E(at(0, 1.1, -0.82), [R * 0.09, R * 0.12, R * 0.22], 'accent', { tag: 'helm' }),
        ] : [],
      },
      // MŨ NHỌN pháp sư: vành thấu kính mỏng hơi rủ + thân mũ gồm nhiều đoạn elip nối theo đường cong, nhỏ dần,
      // đầu mũ gập xuống về phía sau + đai thắt có khoá
      wizardHat: { slot: 'head',
        decal: (part, p, n, pr) => pr.tag === 'whatband' ? { g: 'accent' } : pr.tag === 'whatbuckle' ? { g: 'metal', tb: 0.2 } : { g: 'hatc', tb: pr.tag === 'whatbrim' && n[1] < 0 ? -0.3 : pr.tag === 'whatcone1' ? -0.1 : 0 },
        extra(part) {
          if (part !== 'head') return [];
          const rim = [0.07, 0, 0], N = 8;
          const l = [
            E(at(0, 0.7, 0.02), [R * 1.55, R * 0.085, R * 1.45], 'hatc', { tag: 'whatbrim', rot: rim }),
            E(at(0, 0.63, 0.02), [R * 1.28, R * 0.07, R * 1.2], 'hatc', { tag: 'whatbrim', rot: rim }),
          ];
          for (let i = 0; i < N; i++) {
            const t = i / (N - 1), x = 0.1 * t * t, y = 0.84 + 1.7 * t - 0.9 * t * t * t, z = -0.04 - 1.05 * Math.pow(t, 2.2);
            const dx = 0.2 * t, dy = 1.7 - 2.7 * t * t, dz = -2.31 * Math.pow(t, 1.2), len = Math.sqrt(dx * dx + dy * dy + dz * dz);
            const r = 0.82 * Math.pow(1 - t, 0.9) + 0.07, hl = 0.34;
            l.push(E(at(x, y, z), [R * r, R * hl, R * r * 0.95], 'hatc', { tag: 'whatcone' + (i % 2), rot: [Math.asin(dz / len), 0, Math.atan2(-dx, dy)] }));
          }
          l.push(E(at(0, 0.86, -0.02), [R * 0.86, R * 0.1, R * 0.8], 'accent', { tag: 'whatband' }));
          l.push(E(at(0, 0.86, 0.79), [R * 0.17, R * 0.14, R * 0.05], 'metal', { tag: 'whatbuckle', box: R * 0.03 }));
          return l;
        },
      },
      // mũ phân cá voi: đống phân xoắn ba tầng úp lên đầu, xương cá chĩa ngang, hà bám, cọng rong trên chóp
      whaleDungHat: { slot: 'head',
        decal: (part, p, n, pr) => pr.tag === 'wdBone' ? { g: 'white', tb: n[1] < 0 ? -0.2 : 0.1 } : pr.tag === 'wdKelp' ? { g: 'accent', tb: -0.05 }
          : { g: 'hatc', tb: (n[1] < -0.2 ? -0.3 : 0) + ((Math.floor((p[1] * 6 + Math.atan2(p[0], p[2]) * 0.9) * 2) & 1) ? -0.12 : 0.04) },
        extra: part => part === 'head' ? [
          E(at(0, 0.5, 0), [R * SK[0] * 1.08, R * 0.34, R * SK[2] * 1.1], 'hatc', { tag: 'wdT1' }),
          E(at(0.02, 0.86, -0.02), [R * 0.82, R * 0.3, R * 0.84], 'hatc', { tag: 'wdT2' }),
          E(at(0.06, 1.16, -0.04), [R * 0.55, R * 0.27, R * 0.56], 'hatc', { tag: 'wdT3' }),
          E(at(0.12, 1.42, -0.04), [R * 0.26, R * 0.22, R * 0.26], 'hatc', { tag: 'wdT4', taper: 0.5 }),
          E(at(1.05, 0.62, 0.1), [R * 0.5, R * 0.05, R * 0.05], 'white', { tag: 'wdBone', rot: [0, 0, 0.25] }),
          E(at(1.18, 0.72, 0.1), [R * 0.04, R * 0.14, R * 0.04], 'white', { tag: 'wdBone' }),
          E(at(1.36, 0.76, 0.1), [R * 0.04, R * 0.12, R * 0.04], 'white', { tag: 'wdBone' }),
          E(at(-0.85, 0.58, 0.45), [R * 0.09, R * 0.07, R * 0.09], 'white', { tag: 'wdBone' }),
          E(at(0.2, 1.68, -0.02), [R * 0.05, R * 0.22, R * 0.05], 'accent', { tag: 'wdKelp', taper: 0.4, rot: [0, 0, -0.3] }),
        ] : [],
      },
      // cỏ năm lá cắm chếch trên đỉnh đầu như cái trâm, lá hình tim xoè ngửa, tâm sáng
      fiveClover: { slot: 'head',
        decal: (part, p, n, pr) => pr.tag === 'fcHeart' ? { g: 'hatc', tb: 0.45 } : pr.tag === 'fcStem' ? { g: 'hatc', tb: -0.3 } : { g: 'hatc', tb: n[1] > 0.6 ? 0.12 : -0.05 },
        extra(part) {
          if (part !== 'head') return [];
          const l = [
            E(at(0.18, 1.02, -0.1), [R * 0.05, R * 0.24, R * 0.05], 'hatc', { tag: 'fcStem', rot: [0.1, 0, -0.32] }),
            E(at(0.28, 1.27, -0.12), [R * 0.09, R * 0.06, R * 0.09], 'hatc', { tag: 'fcHeart' }),
          ];
          for (let i = 0; i < 5; i++) {
            const a = i * Math.PI * 2 / 5 + 0.3, ca = Math.cos(a), sa = Math.sin(a);
            for (const s of [1, -1]) {
              const off = 0.1 * s, rr = 0.27;
              l.push(E(at(0.28 + sa * rr + ca * off, 1.3, -0.12 + ca * rr - sa * off), [R * 0.15, R * 0.035, R * 0.19], 'hatc', { tag: 'fcLeaf', rot: [-0.4 * ca, a + s * 0.32, 0.4 * sa] }));
            }
          }
          return l;
        },
      },
      // mũ nồi hát rong: nồi mềm lệch một bên, dải viền vàng, lông vũ trắng cắm chếch ra sau
      bardHat: { slot: 'head',
        decal(part, p, n, pr) {
          if (pr.tag === 'bhBand') return { g: 'accent', tb: 0.05 };
          if (pr.tag === 'bhFeather') return { g: 'white', tb: n[1] < 0 ? -0.25 : 0.1 };
          return { g: 'hatc', tb: n[1] < -0.2 ? -0.3 : 0 };
        },
        extra: part => part === 'head' ? [
          capBox(1.2, 'hatc', 'bhCap', ([x, y, z]) => y > 0.2),
          E(at(0.18, 0.86, -0.06), [R * 1.3, R * 0.3, R * 1.18], 'hatc', { tag: 'bhCap', rot: [0.06, 0, -0.2] }),
          E(at(0, 0.6, 0), [R * SK[0] * 1.04, R * 0.13, R * SK[2] * 1.08], 'accent', { tag: 'bhBand', box: R * 0.05 }),
          E(at(-0.62, 1.2, -0.2), [R * 0.26, R * 1.1, R * 0.08], 'white', { tag: 'bhFeather', box: R * 0.06, taper: 0.3, rot: [-0.35, 0, 0.75] }),
        ] : [],
      },
      // vương miện vàng thô (Vua Goblin): vành dày quanh đỉnh đầu, 5 gai nhọn, đá đỏ giữa trán
      kingCrown: { slot: 'head',
        decal: (part, p, n, pr) => pr.tag === 'kcGem' ? { g: 'gem', tb: 0.25 } : { g: 'accent', tb: pr.tag === 'kcSpike' ? 0.1 : (Math.floor(p[0] * 28) & 1 ? 0 : -0.15), m: 1 },
        extra: part => part === 'head' ? [
          E(at(0, 0.62, -0.02), [R * SK[0] * 0.92, R * 0.13, R * SK[2] * 0.95], 'accent', { tag: 'kcBand', box: R * 0.05 }),
          ...[-0.62, -0.32, 0, 0.32, 0.62].map((x, i) => E(at(x, 0.86 + (i === 2 ? 0.08 : 0), Math.sqrt(Math.max(0, 0.9 - x * x)) * 0.92), [R * 0.12, R * (i === 2 ? 0.26 : 0.2), R * 0.07], 'accent', { tag: 'kcSpike', box: R * 0.02, taper: 0.05 })),
          E(at(0, 0.62, 0.97), [R * 0.12, R * 0.1, R * 0.06], 'gem', { tag: 'kcGem' }),
        ] : [],
      },
      // vương miện linh hồn: vành sáng mảnh trên đỉnh đầu + 5 tia nhọn phía trước + hạt sáng giữa trán
      soulCrown: { slot: 'head',
        decal: (part, p, n, pr) => pr.tag === 'scGem' ? { g: 'white', tb: 0.3 } : { g: 'hatc', tb: pr.tag === 'scSpike' ? 0.2 : 0.05, m: 1 },
        extra: part => part === 'head' ? [
          E(at(0, 0.72, -0.02), [R * SK[0] * 0.86, R * 0.07, R * SK[2] * 0.9], 'hatc', { tag: 'scBand', box: R * 0.03 }),
          ...[-0.56, -0.29, 0, 0.29, 0.56].map((x, i) => { const h = [0.13, 0.2, 0.3, 0.2, 0.13][i]; return E(at(x, 0.86 + h * 0.5, Math.sqrt(Math.max(0, 0.8 - x * x)) * 0.9), [R * 0.085, R * h, R * 0.06], 'hatc', { tag: 'scSpike', box: R * 0.015, taper: 0.02 }); }),
          E(at(0, 0.72, 0.9), [R * 0.1, R * 0.1, R * 0.06], 'white', { tag: 'scGem' }),
        ] : [],
      },
      circlet: { slot: 'head',     // vòng trán bạc + đá
        decal: (part, p, n, pr) => pr.tag === 'circletGem' ? { g: 'gem', tb: 0.2 } : { g: 'metal', tb: 0.15 },
        extra: part => part === 'head' ? [
          E(at(0, 0.36, 0), [R * 1.0 * SK[0] * 1.06, R * 0.06, R * 1.0 * SK[2] * 1.1], 'metal', { tag: 'circlet', box: R * 0.03 }),
          E(at(0, 0.36, 0.99), [R * 0.11, R * 0.12, R * 0.07], 'gem', { tag: 'circletGem' }),
        ] : [],
      },
      // nhành lá cài bên tóc: năm lá xoè ở phía trên bên phải đầu
      leafSprig: { slot: 'head',
        decal: () => ({ g: 'hatc', tb: 0.1 }),
        extra: part => part === 'head' ? [[0.5, 1.0, 0.28, -0.5], [0.7, 0.9, 0.2, -0.95], [0.32, 1.08, 0.3, -0.15], [0.62, 1.1, 0.12, -0.7], [0.44, 0.84, 0.4, -1.2]]
          .map(v => E(at(v[0], v[1], v[2]), [R * 0.16, R * 0.42, R * 0.06], 'hatc', { tag: 'lf', taper: 0.3, rot: [0.2, 0, v[3]] })) : [],
      },
      // sừng cành cây có lá non: mỗi bên một thân sừng hai đốt, ba nhánh phụ, lá ở đầu nhánh
      antlers: { slot: 'head',
        decal: (part, p, n, pr) => pr.tag === 'lf' ? { g: 'hatc', tb: 0.1 } : pr.tag === 'atlGem' ? { g: 'gem', tb: 0.2 } : { g: 'leather', tb: pr.tag === 'atlTine' ? 0.05 : -0.1 },
        extra(part) {
          if (part !== 'head') return [];
          const l = [];
          for (const sg of [-1, 1]) {
            l.push(E(at(sg * 0.46, 1.12, -0.02), [R * 0.1, R * 0.44, R * 0.1], 'leather', { tag: 'atl', box: R * 0.03, taper: 0.2, rot: [0, 0, -sg * 0.42] }));
            l.push(E(at(sg * 0.82, 1.78, -0.06), [R * 0.08, R * 0.46, R * 0.08], 'leather', { tag: 'atl', box: R * 0.025, taper: 0.3, rot: [0, 0, -sg * 0.7] }));
            l.push(E(at(sg * 0.5, 1.56, 0.04), [R * 0.06, R * 0.32, R * 0.06], 'leather', { tag: 'atlTine', box: R * 0.02, taper: 0.4, rot: [0.1, 0, sg * 0.2] }));
            l.push(E(at(sg * 1.16, 1.92, -0.02), [R * 0.055, R * 0.3, R * 0.055], 'leather', { tag: 'atlTine', box: R * 0.02, taper: 0.4, rot: [0, 0, -sg * 1.2] }));
            l.push(E(at(sg * 1.02, 2.3, -0.08), [R * 0.055, R * 0.28, R * 0.055], 'leather', { tag: 'atlTine', box: R * 0.02, taper: 0.5, rot: [0, 0, -sg * 0.3] }));
            for (const v of [[0.52, 1.84, 0.06, 0.4], [1.44, 2.0, 0.0, -1.3], [1.1, 2.62, -0.08, -0.4], [0.9, 2.2, 0.04, 0.5]])
              l.push(E(at(sg * v[0], v[1], v[2]), [R * 0.11, R * 0.24, R * 0.045], 'hatc', { tag: 'lf', taper: 0.3, rot: [0.15, 0, sg * v[3]] }));
          }
          return l;
        },
      },
      // ================= GIÁP TAY =================
      bracers: { slot: 'hands',
        decal(part, p, n, pr) {
          if (part !== 'foreArm' || pr.tag === 'hand') return null;
          return p[1] < -B.armLow * 0.45 ? { g: 'leather', tb: Math.abs(p[1] + B.armLow * 0.62) < 0.01 ? -0.35 : -0.1 } : null;
        },
        extra: () => [],
      },
      gauntlets: { slot: 'hands',
        decal(part, p, n, pr) {
          if (part !== 'foreArm') return null;
          if (pr.tag === 'cuff') return { g: 'metal', tb: 0.15 };
          if (pr.tag === 'hand') return { g: 'metal', tb: -0.1 };
          return p[1] < -B.armLow * 0.3 ? { g: 'metal', tb: (Math.floor(-p[1] * 30) & 1) ? 0.05 : -0.15 } : null;
        },
        extra: part => part === 'foreArm' ? [E([0, -B.armLow * 0.42, 0], [lr * 1.18, B.armLow * 0.14, lr * 1.12], 'metal', { tag: 'cuff', box: Math.min(lr * 1.08, B.armLow * 0.135) })] : [],
      },
      gloves: { slot: 'hands',     // găng lụa của pháp sư
        decal(part, p, n, pr) {
          if (part !== 'foreArm') return null;
          if (pr.tag === 'hand') return { g: 'gear' };
          return p[1] < -B.armLow * 0.65 ? { g: 'gear', tb: p[1] > -B.armLow * 0.72 ? 0.2 : 0 } : null;
        },
        extra: () => [],
      },
      // ================= GIÁP CHÂN =================
      boots: { slot: 'feet',       // ủng da cao
        decal(part, p, n, pr) {
          if (part !== 'shin') return null;
          const y = p[1];
          if (pr.tag === 'foot') return { g: 'leather', t: 3 };
          if (y < -B.shin * 0.1) return y > -B.shin * 0.22 ? { g: 'leather', t: 2 } : { g: 'leather', t: n[0] * (p[0] > 0 ? 1 : -1) > 0.5 ? 3 : 2 };
          return null;
        },
        extra: () => [],
      },
      ironBoots: { slot: 'feet',   // ủng sắt + ốp gối
        decal(part, p, n, pr) {
          if (part !== 'shin') return null;
          if (pr.tag === 'knee2') return { g: 'metal', tb: 0.2 };
          if (pr.tag === 'foot') return { g: 'metal', tb: -0.2 };
          return p[1] < -B.shin * 0.05 ? { g: 'metal', tb: (Math.floor(-p[1] * 26) & 1) ? 0.05 : -0.15 } : null;
        },
        extra: part => part === 'shin' ? [E([0, -0.01, lg * 0.35], [lg * 1.12, lg * 0.82, lg * 0.72], 'metal', { tag: 'knee2', box: lg * 0.68 })] : [],
      },
      swiftShoes: { slot: 'feet',  // giày nhẹ có cánh nhỏ
        decal(part, p, n, pr) {
          if (part !== 'shin') return null;
          if (pr.tag === 'wing') return { g: 'white', tb: 0.2 };
          if (pr.tag === 'foot') return { g: 'feetc' };
          return p[1] < -B.shin * 0.78 ? { g: 'feetc', tb: 0.15 } : null;
        },
        extra: part => part === 'shin' ? [-1, 1].map(s => E([s * lg * 0.95, -B.shin * 0.82, -lg * 0.2], [lg * 0.12, lg * 0.45, lg * 0.6], 'white', { tag: 'wing', rot: [0.6, 0, 0] })) : [],
      },
      // ================= TRANG SỨC =================
      pendant: { slot: 'neck',     // dây chuyền mảnh + mặt đá nhỏ
        decal(part, p, n, pr) {
          if (part !== 'torso' || !front(n)) return null;
          const y = p[1], x = Math.abs(p[0]), yv = T * 0.98 - x * 1.6;
          if (y < T * 0.72 && y > T * 0.62 && x < 0.022) return { g: 'gem', t: y > T * 0.68 ? 0 : 2 };
          if (Math.abs(y - yv) < 0.012 && y > T * 0.7) return { g: 'accent', t: 1 };
          return null;
        },
        extra: () => [],
      },
      amulet: { slot: 'neck',      // bùa hộ mệnh: khung vàng, đá to
        decal(part, p, n, pr) {
          if (part !== 'torso' || !front(n)) return null;
          const y = p[1], x = Math.abs(p[0]), yv = T * 0.98 - x * 1.4, cy = T * 0.6;
          if (Math.hypot(p[0], y - cy) < 0.034) return Math.hypot(p[0], y - cy) < 0.022 ? { g: 'gem', t: y > cy ? 0 : 2 } : { g: 'accent', t: 1 };
          if (Math.abs(y - yv) < 0.012 && y > cy + 0.02) return { g: 'accent', t: 2 };
          return null;
        },
        extra: () => [],
      },
      ring: { slot: 'ring',        // nhẫn: một chấm vàng sáng trên bàn tay
        decal(part, p, n, pr) {
          if (part !== 'foreArm' || pr.tag !== 'hand') return null;
          return Math.abs(p[1] + B.armLow + lr * 0.35) < 0.014 && n[2] > 0.2 ? { g: 'accent', t: 0 } : null;
        },
        extra: () => [],
      },
    };
  }
  // ghép các món đang mặc thành bộ decal / khối thêm cho từng loại mảnh
  // gear: { head, body, legs, hands, feet, neck, ring } → id hình (LOOKS) hoặc null
  function composeGear(gear, B) {
    const L = lookDefs(B), g = gear || {};
    const bySlot = { base: L.base };
    for (const slot of ['head', 'body', 'legs', 'hands', 'feet', 'neck', 'ring']) {
      const id = g[slot];
      if (id && typeof id === 'object' && L[id.type]) bySlot[slot] = L[id.type](id);    // trang phục tham số (dữ liệu)
      else if (id && L[id] && typeof L[id] !== 'function') bySlot[slot] = L[id];
    }
    // không mặc áo lẫn quần → đồ lót; mặc một trong hai thì bỏ lớp lưng quần đồ lót
    if (bySlot.body || bySlot.legs) bySlot.base = { decal: (part, p, n, pr) => L.base.decal(part, p, n, pr), extra: () => [] };
    const extraOf = kind => {
      const out = [];
      for (const [slot, lk] of Object.entries(bySlot)) for (const pr of lk.extra(kind)) { pr.owner = slot; out.push(pr); }
      return out;
    };
    const decalOf = kind => (p, n, pr) => {
      if (pr.owner) return bySlot[pr.owner].decal(kind, p, n, pr);
      for (const slot of LOOK_ORDER[kind] || []) {
        const lk = bySlot[slot];
        if (!lk) continue;
        const r = lk.decal(kind, p, n, pr);
        if (r) return r;
      }
      return null;
    };
    return { extraOf, decalOf, skirt: Object.values(bySlot).some(l => l.skirt), coat: Object.values(bySlot).some(l => l.coat) };
  }
  // trang phục cũ (theo tên) → bộ trang bị tương đương (để các tham số URL cũ vẫn chạy)
  const OUTFIT_GEAR = {
    none: {}, traveler: { body: 'tunic', legs: 'pants', hands: 'bracers', feet: 'boots' },
    leather: { body: 'leatherArmor', legs: 'pants', hands: 'bracers', feet: 'boots' },
    mage: { body: 'robe', legs: 'pants', feet: 'boots' }, dress: { body: 'tunic', legs: 'skirt', feet: 'boots' },
  };

  // ---------------------------------------------------------------
  //  Đầu: sọ, tai, tóc, râu (toạ độ gốc = khớp cổ)
  // ---------------------------------------------------------------
  // Các loại tai thú (toạ độ theo bán kính đầu R, tâm đầu; x dương = bên trái nhân vật)
  //   box + taper: hộp thon nhọn ở đỉnh → tai tam giác; không có box: elip (tai tròn, tai dài)
  const BEAST_EARS = {
    cat:    { outer: { at: [0.58, 1.24, -0.12], r: [0.36, 0.44, 0.1], rot: [-0.1, 0, 0.32], box: 0.06, taper: 0.1 },
              inner: { at: [0.57, 1.18, -0.02], r: [0.2, 0.3, 0.03], rot: [-0.1, 0, 0.32], box: 0.03, taper: 0.1 } },
    fox:    { outer: { at: [0.62, 1.34, -0.14], r: [0.38, 0.6, 0.1], rot: [-0.12, 0, 0.36], box: 0.06, taper: 0.06 },
              inner: { at: [0.61, 1.26, -0.04], r: [0.21, 0.42, 0.03], rot: [-0.12, 0, 0.36], box: 0.03, taper: 0.06 } },
    bear:   { outer: { at: [0.74, 1.12, -0.16], r: [0.32, 0.3, 0.15], rot: [0, 0, 0.2] },
              inner: { at: [0.74, 1.1, -0.03], r: [0.17, 0.16, 0.04], rot: [0, 0, 0.2] } },
    rabbit: { outer: { at: [0.34, 1.72, -0.2], r: [0.22, 0.72, 0.11], rot: [-0.18, 0, 0.14] },
              inner: { at: [0.34, 1.7, -0.1], r: [0.11, 0.56, 0.03], rot: [-0.18, 0, 0.14] } },
    wolf:   { outer: { at: [0.55, 1.36, -0.16], r: [0.31, 0.58, 0.1], rot: [-0.08, 0, 0.2], box: 0.06, taper: 0.05 },
              inner: { at: [0.54, 1.28, -0.06], r: [0.17, 0.4, 0.03], rot: [-0.08, 0, 0.2], box: 0.03, taper: 0.05 } },
    fennec: { outer: { at: [0.7, 1.42, -0.14], r: [0.5, 0.78, 0.1], rot: [-0.1, 0, 0.5], box: 0.06, taper: 0.08 },
              inner: { at: [0.69, 1.34, -0.04], r: [0.3, 0.56, 0.03], rot: [-0.1, 0, 0.5], box: 0.03, taper: 0.08 } },
    mouse:  { outer: { at: [0.8, 1.12, -0.12], r: [0.44, 0.44, 0.08], rot: [0, 0, 0.3] },
              inner: { at: [0.8, 1.12, -0.05], r: [0.28, 0.28, 0.03], rot: [0, 0, 0.3] } },
    dog:    { outer: { at: [1.16, 0.28, -0.1], r: [0.22, 0.56, 0.14], rot: [0.12, 0, -0.28] }, inner: null },        // tai cụp rủ hai bên
    sheep:  { outer: { at: [1.12, 0.3, -0.08], r: [0.38, 0.15, 0.13], rot: [0, 0, 0.42] },
              inner: { at: [1.12, 0.27, -0.0], r: [0.26, 0.08, 0.04], rot: [0, 0, 0.42] } },
  };
  const SK = [0.97, 1.02, 0.88];     // (cũ) tỉ lệ khối sọ hộp — còn dùng cho vài phụ kiện
  // Dáng đầu (người dùng chốt 2026-10-09, theo ảnh mẫu tự sửa): QUẢ TRỨNG TRÒN — đỉnh vòm, má thẳng, cằm thu tròn dần
  // (không còn hộp vuông vát góc hàm). Vòm sọ + khối hàm, đơn vị = bán kính đầu R, gốc = tâm đầu.
  const SKULL = { top: { c: [0, 0.06, 0], r: [0.97, 1.0, 0.9] }, jaw: { c: [0, -0.38, 0.07], r: [0.8, 0.68, 0.8] } };
  // Vỏ ôm đầu cho mũ tóc / mũ đội: elip tròn, hơi lệch lên + ra sau theo vòm sọ. s = độ phồng.
  const SHELL = { c: [0, 0.1, -0.04], r: [1.0, 1.0, 0.94] };
  const shellPrim = (at, R, s, g, o) => E(at(SHELL.c[0], SHELL.c[1], SHELL.c[2]), SHELL.r.map(v => v * R * s), g, o);
  // ---------------------------------------------------------------
  //  TÓC — hệ THAM SỐ (người dùng chốt: ≥ 100 kiểu). Mỗi kiểu là một dòng DỮ LIỆU trong HAIRSTYLES:
  //    mũ tóc (cap) cắt theo mép mái trước (FRINGE), hai bên / quanh tai (SIDE), gáy (BACK)
  //    + các "mảnh" thêm: HP = gắn vào đầu (búi, gai, lọn mai, phụ kiện…), HB = mảnh sau lưng (tóc dài, đuôi ngựa, bím…)
  //  Toạ độ chuẩn hoá theo bán kính đầu R, gốc = tâm đầu; z+ = phía mặt; x+ = bên trái nhân vật.
  // ---------------------------------------------------------------
  const triW = x => { const f = x - Math.floor(x); return Math.abs(f * 2 - 1); };
  // mép mái: độ cao tối thiểu của tóc phía trước mặt theo x (−1..1). Mắt ở y ≈ −0.26, lông mày ≈ 0.1
  const FRINGE = {
    spiky:   x => Math.abs(x - 0.1) < 0.1 ? 0.8 * Math.abs(x - 0.1) : 0.12 + 0.24 * triW(x * 1.8 + 0.3),   // lọn nhọn + một lọn dài giữa hai mắt
    blunt:   x => 0.12 + 0.04 * triW(x * 5),           // mái bằng
    hime:    x => 0.04 + 0.03 * triW(x * 6),           // mái ngố thấp, che lông mày
    side:    x => 0.3 + 0.18 * x,                      // vuốt lệch
    center:  x => 0.32 - 0.35 * Math.abs(x) + 0.06 * triW(x * 3),   // rẽ ngôi giữa
    high:    () => 0.34,                               // vén cao, lộ trán
    buzz:    () => 0.46,
    wispy:   x => 0.14 + 0.2 * triW(x * 2.6 + 0.2),    // mái thưa vài lọn
    swoop:   x => 0.02 + 0.2 * (x + 1),                // mái chéo dài phủ một bên
    parted:  x => 0.18 + 0.32 * Math.abs(x - 0.35),    // rẽ ngôi lệch
    curtain: x => 0.42 - 0.5 * Math.abs(x),            // mái rèm
    slick:   () => 0.62,                               // vuốt ngược
    zig:     x => 0.1 + 0.28 * triW(x * 1.4 + 0.5),    // lọn to lởm chởm
    crop:    x => 0.4 + 0.06 * triW(x * 4),            // cắt ngắn gọn
    arch:    x => 0.18 + 0.18 * triW(x + 0.5),         // mái vòm chữ M
  };
  // hai bên: sx = |x| từ đó ra ngoài (phía trước) là tóc mai, y = độ dài tóc mai, mid = vùng quanh tai, jag = mép răng cưa
  const SIDE = {
    tied:     { sx: 9, y: 0, mid: 0.1 },                   // buộc / vén ra sau: lộ tai
    crop:     { sx: 9, y: 0, mid: 0.28 },                  // cắt sát
    undercut: { sx: 9, y: 0, mid: 0.42 },                  // cạo hai bên
    short:    { sx: 0.62, y: -0.3, mid: -0.3 },            // ngang tai
    jaw:      { sx: 0.6, y: -0.74, mid: -0.74, jag: 1 },   // tới hàm
    long:     { sx: 0.55, y: -1.3, mid: -1.4 },            // quá vai
  };
  const CLEAN = new Set(['slick', 'buzz', 'high', 'crop']);   // mép mái gọn, không tỉa lọn
  const BACK = { high: -0.36, nape: -0.62, mid: -0.74, long: -1.4 };
  const HAIR_TAG_LIST = ['hair', 'hairB', 'bun', 'lock', 'spike', 'wave0', 'wave1', 'braid0', 'braid1', 'coil0', 'coil1', 'curl0', 'curl1', 'curl2', 'dread0', 'dread1'];
  // trục Y cục bộ → hướng d (để dựng lọn / gai theo hướng bất kỳ)
  const aim = d => { const l = Math.hypot(d[0], d[1], d[2]); return [Math.asin(d[2] / l), 0, Math.atan2(-d[0], d[1])]; };
  // mảnh gắn vào đầu. P.e(tâm, bán kính, nhóm màu, tag, tuỳ chọn) — tâm / bán kính theo R
  const HP = {
    bun(P, [x = 0, y = 0.88, z = -0.52, s = 0.42, noTie = 0]) {
      P.e([x, y, z], [s, s * 0.95, s * 0.95], 'hair', 'bun');
      if (!noTie) P.e([x, y - s * 0.62, z - s * 0.48], [s * 0.7, s * 0.19, s * 0.29], 'accent', 'tie', { rot: [0.7, 0, 0] });
    },
    twinBuns(P, [y = 0.92, s = 0.36]) { for (const sx of [-1, 1]) P.e([sx * 0.8, y, -0.28], [s, s * 0.95, s * 0.95], 'hair', 'bun'); },
    topknot(P, [y = 1.08, z = -0.15]) {
      P.e([0, y, z], [0.19, 0.3, 0.19], 'hair', 'bun', { rot: [-0.25, 0, 0] });
      P.e([0, y - 0.22, z + 0.05], [0.21, 0.06, 0.21], 'accent', 'tie');
    },
    ahoge(P, [n = 1]) {      // lọn "ăng-ten" dựng trên đỉnh, cong ra trước
      for (let i = 0; i < n; i++) {
        const s = n > 1 ? (i ? 1 : -1) : 1, x = n > 1 ? 0.18 * s : 0.06;
        P.e([x, 1.22, 0.02], [0.09, 0.34, 0.08], 'hair', 'lock', { rot: [0.35, 0, -0.35 * s] });
        P.e([x + 0.2 * s, 1.5, 0.22], [0.07, 0.2, 0.07], 'hair', 'lock', { rot: [1.2, 0, -1.0 * s] });
      }
    },
    spikes(P, [n = 7, len = 0.45, w = 0.2]) {   // gai nhọn toả quanh nửa sau đầu (hộp vuốt nhọn)
      for (let i = 0; i < n; i++) {
        const t = n > 1 ? i / (n - 1) : 0.5, ang = (t - 0.5) * 4.0;
        const el = (i % 2 ? 0.4 : 0.9) + (Math.abs(ang) > 1.5 ? 0.3 : 0);
        const d = [Math.sin(ang) * Math.cos(el), Math.sin(el), -Math.cos(ang) * Math.cos(el)];
        // khối tam giác DÀY, gốc cắm sâu trong mũ tóc → gai là một phần của khối tóc (không phải que cắm ra)
        const b = [d[0] * 0.66 * P.vol, 0.1 + d[1] * 0.7 * P.vol, d[2] * 0.6 * P.vol], L2 = len + 0.3;
        P.e(add(b, scl(d, L2 * 0.5)), [w * 1.8, L2 * 0.5 + 0.02, w * 1.3], 'hair', 'spike', { rot: aim(d), box: 0.03, taper: 0.04 });
      }
    },
    mohawk(P, [h = 0.45]) {
      for (let i = 0; i < 6; i++) {
        const z = 0.55 - i * 0.28, d = norm([0, 1, -0.2 - i * 0.12]);
        P.e([0, 0.86 - 0.3 * z * z + d[1] * h * 0.5, z + d[2] * h * 0.5], [0.17, h, 0.24], 'hair', 'spike', { rot: aim(d), box: 0.03, taper: 0.25 });
      }
    },
    pomp(P) { P.e([0, 0.92, 0.42], [0.7, 0.44, 0.6], 'hair', 'lock', { rot: [-0.45, 0, 0] }); },
    quiff(P) { P.e([0.05, 0.95, 0.4], [0.6, 0.28, 0.42], 'hair', 'lock', { rot: [-0.6, 0, -0.12], box: 0.2 }); },
    curls(P, [n = 14, r = 0.26, yMin = -0.3, front = 0.35]) {   // các búp xoăn trên mặt mũ tóc
      for (let i = 0, k = 0; k < n && i < n * 5; i++) {
        const yy = 1 - (i + 0.5) / (n * 5) * 2, rr = Math.sqrt(1 - yy * yy), ph = i * 2.39996;
        const d = [Math.cos(ph) * rr, yy, Math.sin(ph) * rr];
        if (d[1] < yMin || (d[2] > front && d[1] < 0.55)) continue;
        P.e([d[0] * 1.02 * P.vol, 0.08 + d[1] * P.vol, d[2] * 0.92 * P.vol], [r, r, r], 'hair', 'curl' + (k % 3));
        k++;
      }
    },
    locks(P, [len = 0.6, x = 0.96, w = 0.2]) {   // hai lọn mai rủ trước vai (nằm ngoài mũ tóc)
      for (const s of [-1, 1]) P.e([s * x * P.vol, -0.45 - len * 0.5, 0.32], [w * 1.2, 0.42 + len * 0.5, 0.2], 'hair', 'lock', { rot: [0.1, 0, s * 0.08] });
    },
    ribbon(P, [x = 0.55, y = 0.85, z = -0.45, s = 1, g = 'inner', ry = 0]) {   // nơ: nút + hai cánh
      P.e([x, y, z], [0.13 * s, 0.13 * s, 0.12 * s], g, 'ribbonK');
      for (const k of [-1, 1]) P.e([x + k * 0.22 * s * Math.cos(ry), y + 0.05 * s, z - k * 0.22 * s * Math.sin(ry)], [0.25 * s, 0.18 * s, 0.1 * s], g, 'ribbon', { rot: [0, ry, k * 0.4] });
    },
    band(P, [y = 0.5, g = 'white', w = 0.17]) {   // băng đô vòng quanh đầu
      const s = P.vol + 0.07;   // cùng dáng mũ tóc, to hơn chút, chỉ giữ một dải ngang
      P.e(SHELL.c, SHELL.r.map(v => v * s), g, 'band', { clip: ([, yy]) => Math.abs(yy - y) < w });
    },
    flower(P, [x = 0, y = 0.55, z = 0.3]) {   // hoa cài bên đầu (mặc định: sát mặt ngoài mũ tóc)
      x = x || SK[0] * P.vol + 0.02;
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; P.e([x + 0.04, y + Math.cos(a) * 0.25, z + Math.sin(a) * 0.25], [0.11, 0.19, 0.19], 'inner', 'petal'); }
      P.e([x + 0.12, y, z], [0.1, 0.12, 0.12], 'accent', 'flowerC');
    },
    pin(P, [x = 0.62, y = 0.62, z = -0.72]) {   // trâm cài
      P.e([x, y, z], [0.06, 0.06, 0.55], 'accent', 'pin', { rot: [0.5, 0.6, 0] });
      P.e([x + 0.3, y + 0.16, z + 0.33], [0.11, 0.11, 0.11], 'gem', 'pinGem');
    },
    crown(P) {   // tết vương miện: vòng bím quanh đầu
      const n = 16;
      for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; P.e([Math.sin(a) * SK[0] * P.vol * 0.98, 0.52, Math.cos(a) * SK[2] * P.vol * 1.0], [0.16, 0.13, 0.16], 'hair', 'braid' + (i % 2), { rot: [0, a, 0.4 * (i % 2 ? 1 : -1)] }); }
    },
  };
  // mảnh sau lưng (mảnh 'hairBack' riêng để xếp chiều sâu đúng trước / sau thân)
  const HB = {
    long(P, [l = 1, w = 1, cut = 0, wave = 0]) {   // tóc dài: l = độ dài (1 = giữa lưng), cut = cắt bằng
      const cy = -0.3 - 0.55 * l, hh = 0.6 + 0.55 * l;
      if (cut) P.e([0, cy - 0.05, -0.9], [w, hh, 0.6], 'hair', 'hairB', { box: 0.3 });
      else {
        // đuôi tóc thành các lọn nhọn (răng tam giác theo bề ngang), không cắt bằng như tấm ván
        const yb = cy - hh, tips = ([x, y]) => y > yb + 0.42 * triW(x * 1.7 + 0.5) + 0.04;
        P.e([0, cy, -0.9], [w, hh, 0.62], 'hair', 'hairB', { clip: tips });
        P.e([0, -0.2 - 1.55 * l, -0.95], [w * 1.08, 0.35 * Math.min(1, l + 0.2), 0.55], 'hair', 'hairB', { bias: -0.08, clip: tips });
      }
      if (wave) for (let i = 0; i < 4; i++) for (const s of [-1, 1])
        P.e([s * (w * 0.86 + (i % 2) * 0.12), -0.35 - i * (0.42 * l + 0.1), -0.42], [0.22, 0.3, 0.3], 'hair', 'wave' + (i % 2));
    },
    pony(P, [y0 = 0.12, len = 0.7, x = 0, th = 1]) {   // đuôi ngựa đầy đặn: buộc tại y0 sau gáy
      const hi = y0 > 0.3;
      P.e([x, y0, -1.02], [0.16, 0.14, 0.12], 'accent', 'tie');
      if (hi) P.e([x, y0 - 0.1, -1.22], [0.36 * th, 0.3, 0.34 * th], 'hair', 'hairB', { rot: [-0.6, 0, 0] });   // buộc cao: vồng ra sau rồi rủ
      P.e([x, y0 - 0.25 - 0.6 * len, hi ? -1.26 : -1.12], [0.34 * th, 0.3 + 0.62 * len, 0.3 * th], 'hair', 'hairB', { rot: [0.18, 0, 0] });
    },
    twin(P, [y0 = 0.55, len = 1.2, x = 1.12, th = 1]) {   // hai bím hai bên (đầy đặn)
      for (const s of [-1, 1]) {
        P.e([s * x, y0, -0.32], [0.16, 0.18, 0.16], 'accent', 'tie');
        P.e([s * (x + 0.12), y0 - 0.14, -0.36], [0.32 * th, 0.28, 0.32 * th], 'hair', 'hairB');
        P.e([s * (x + 0.2), y0 - 0.25 - 0.6 * len, -0.4], [0.34 * th, 0.3 + 0.62 * len, 0.3 * th], 'hair', 'hairB', { rot: [0.08, 0, -s * 0.08] });
      }
    },
    braid(P, [x = 0, y0 = -0.2, len = 1.4, z = -1.0]) {   // bím tết: chuỗi đốt xoắn
      const n = Math.max(3, Math.round(len / 0.24));
      for (let i = 0; i < n; i++) P.e([x + (i % 2 ? 0.05 : -0.05), y0 - i * len / n, z - 0.02 * i], [0.27 - i * 0.006, 0.19, 0.22], 'hair', 'braid' + (i % 2), { rot: [0, 0, i % 2 ? 0.35 : -0.35] });
      const zb = z - 0.02 * n;
      P.e([x, y0 - len - 0.04, zb], [0.11, 0.07, 0.11], 'accent', 'tie');
      P.e([x, y0 - len - 0.24, zb], [0.15, 0.2, 0.13], 'hair', 'hairB');
    },
    drills(P, [y0 = 0.45, len = 1.6, x = 0.98]) {   // lọn xoắn lò xo hai bên
      const n = 6;
      for (const s of [-1, 1]) {
        P.e([s * x, y0, -0.45], [0.14, 0.14, 0.14], 'accent', 'tie');
        for (let i = 0; i < n; i++) { const r = 0.28 - i * 0.025; P.e([s * (x + 0.14), y0 - 0.22 - i * len / n, -0.5], [r, len / n * 0.72, r * 0.95], 'hair', 'coil' + (i % 2)); }
      }
    },
    mullet(P) {
      P.e([0, -0.95, -0.6], [0.72, 0.42, 0.3], 'hair', 'hairB', { box: 0.12 });
      for (const s of [-1, 0, 1]) P.e([s * 0.42, -1.45, -0.58], [0.2, 0.22, 0.2], 'hair', 'spike', { rot: [0, 0, s * 0.3 + Math.PI], box: 0.03, taper: 0.15 });
    },
    wolf(P, [k = 1]) {   // lọn gáy toả nhọn
      for (const s of [-1, -0.5, 0, 0.5, 1]) { const d = norm([s * 0.6, -1, -0.45]); P.e([s * 0.62 + d[0] * 0.25 * k, -0.6 + d[1] * 0.25 * k, -0.72 + d[2] * 0.25 * k], [0.17 * k, 0.32 * k, 0.15 * k], 'hair', 'spike', { rot: aim(d), box: 0.03, taper: 0.12 }); }
    },
    mane(P) { HB.wolf(P, [1.5]); HB.long(P, [0.35, 1.1]); },
    dreads(P, [n = 8, len = 1.2]) {   // các lọn tết dài toả quanh gáy
      for (let i = 0; i < n; i++) {
        const a = (i / (n - 1) - 0.5) * 2.6;
        P.e([Math.sin(a) * 0.92, -0.35 - len * 0.5, -Math.cos(a) * 0.72 - 0.08], [0.1, 0.42 + len * 0.5, 0.1], 'hair', 'dread' + (i % 2), { rot: [0.12 * Math.cos(a), 0, -0.15 * Math.sin(a)] });
      }
    },
  };
  // ---------- BẢNG KIỂU TÓC (dữ liệu, đã dọn còn ~63 kiểu; kiểu cũ trùng nhau gộp qua HAIR_ALIAS) ----------
  //  [id, tên, mái trước, hai bên, gáy, độ phồng mũ tóc, [[mảnh, ...tham số]], tuỳ chọn {round: mũ tóc tròn, dark: tối hơn}]
  const HAIR_FAMILY = { short: 'Ngắn', medium: 'Ngang cằm', long: 'Dài', pony: 'Đuôi ngựa', twin: 'Hai bím', bun: 'Búi', special: 'Đặc biệt' };
  const HAIRSTYLES = {};
  const hs = (fam, list) => { for (const [id, label, front, side, back, vol, pieces = [], ex = {}] of list) HAIRSTYLES[id] = { fam, label, front, side, back, vol, pieces, ...ex }; };
  hs('short', [
    ['messy', 'Rối bù', 'zig', 'short', 'nape', 1.12, [['spikes', 4, 0.32, 0.18]]],
    ['bald', 'Trọc', null],
    ['short', 'Ngắn rối', 'spiky', 'jaw', -0.72, 1.1],
    ['buzz', 'Đầu đinh', 'buzz', 'crop', 'high', 1.03, [], { dark: 1 }],
    ['sideSweep', 'Vuốt lệch', 'side', 'short', 'high', 1.06],
    ['slick', 'Vuốt ngược', 'slick', 'short', 'nape', 1.06],
    ['bowl', 'Đầu nấm', 'blunt', 'short', 'nape', 1.12],
    ['curtainShort', 'Mái rèm', 'curtain', 'short', 'nape', 1.08],
    ['undercut', 'Undercut', 'parted', 'undercut', 'high', 1.08, [['quiff']]],
    ['mohawk', 'Mohawk', 'buzz', 'undercut', 'high', 1.03, [['mohawk', 0.6]], { dark: 1 }],
    ['pompadour', 'Pompadour', 'high', 'undercut', 'high', 1.04, [['pomp']]],
    ['spiky', 'Gai nhọn', 'spiky', 'short', 'nape', 1.1, [['spikes', 7, 0.42, 0.2]]],
    ['superSpiky', 'Siêu gai', 'zig', 'short', 'nape', 1.12, [['spikes', 11, 0.62, 0.24]]],
    ['curlyShort', 'Xoăn ngắn', 'wispy', 'short', 'nape', 1.06, [['curls', 16, 0.26]]],
    ['afro', 'Afro', 'high', 'crop', 'nape', 1.2, [['curls', 28, 0.34, -0.15, 0.1]]],
    ['wolf', 'Wolf cut', 'zig', 'jaw', 'nape', 1.1, [['wolf']]],
    ['mullet', 'Mullet', 'crop', 'short', 'nape', 1.06, [['mullet']]],
    ['ahogeShort', 'Ngắn tóc ngố', 'spiky', 'jaw', -0.72, 1.1, [['ahoge', 1]]],
  ]);
  hs('medium', [
    ['bob', 'Bob', 'blunt', 'jaw', 'mid', 1.1],
    ['bobSide', 'Bob lệch', 'side', 'jaw', 'mid', 1.1],
    ['bobCurl', 'Bob xoăn', 'wispy', 'jaw', 'mid', 1.08, [['curls', 18, 0.24, -0.6]]],
    ['bobRibbon', 'Bob thắt nơ', 'blunt', 'jaw', 'mid', 1.1, [['ribbon', 1.08, 0.72, -0.25, 1.5, 'inner', 1.3]]],
    ['bobFlower', 'Bob cài hoa', 'side', 'jaw', 'mid', 1.1, [['flower']]],
    ['shag', 'Tỉa tầng', 'zig', 'jaw', 'mid', 1.12, [['wolf']]],
    ['halfUpMed', 'Ngang cằm búi nửa', 'center', 'jaw', 'mid', 1.1, [['bun', 0, 0.45, -0.92, 0.26]]],
    ['hime', 'Hime (công chúa)', 'hime', 'jaw', 'long', 1.1, [['long', 1.1, 1, 1], ['locks', 0.5]]],
  ]);
  hs('long', [
    ['longLocks', 'Dài lọn mai', 'center', 'long', 'long', 1.09, [['long', 1], ['locks', 0.7]]],
    ['long', 'Dài thẳng', 'center', 'long', 'long', 1.09, [['long', 1]]],
    ['longSide', 'Dài vuốt lệch', 'side', 'long', 'long', 1.09, [['long', 1]]],
    ['veryLong', 'Siêu dài', 'center', 'long', 'long', 1.09, [['long', 1.6], ['locks', 1.0]]],
    ['longWavy', 'Dài gợn sóng', 'center', 'long', 'long', 1.1, [['long', 1.1, 1, 0, 1], ['locks', 0.6]]],
    ['longCurly', 'Dài xoăn', 'wispy', 'long', 'long', 1.08, [['curls', 12, 0.24, 0], ['long', 1.1, 1.05, 0, 1]]],
    ['longRibbon', 'Dài thắt nơ', 'blunt', 'long', 'long', 1.09, [['long', 1], ['ribbon', 0, 0.55, -1.0, 1.6, 'inner', 0], ['locks', 0.5]]],
    ['longFlower', 'Dài cài hoa', 'side', 'long', 'long', 1.09, [['long', 1], ['flower'], ['locks', 0.5]]],
    ['longHalfUp', 'Dài búi nửa', 'parted', 'long', 'long', 1.09, [['long', 1], ['bun', 0, 0.45, -0.92, 0.26], ['locks', 0.5]]],
    ['shoulder', 'Ngang vai', 'center', 'long', 'long', 1.09, [['long', 0.45], ['locks', 0.3]]],
  ]);
  hs('pony', [
    ['ponytail', 'Đuôi ngựa', 'side', 'tied', -0.6, 1.06, [['pony', 0.12, 0.7]]],
    ['ponyHigh', 'Đuôi ngựa cao', 'blunt', 'tied', 'nape', 1.06, [['pony', 0.6, 1.0]]],
    ['ponyLow', 'Đuôi ngựa thấp', 'center', 'tied', 'nape', 1.06, [['pony', -0.3, 0.8]]],
    ['ponyLong', 'Đuôi ngựa dài', 'arch', 'tied', 'nape', 1.06, [['pony', 0.4, 1.6]]],
    ['ponyRibbon', 'Đuôi ngựa thắt nơ', 'blunt', 'tied', 'nape', 1.06, [['pony', 0.45, 1.1], ['ribbon', 0, 0.6, -1.1, 1.5, 'inner', 0]]],
    ['ponyBraid', 'Đuôi sam', 'side', 'tied', 'nape', 1.06, [['braid', 0, 0.05, 1.3, -1.02]]],
    ['ronin', 'Lãng khách', 'parted', 'tied', 'nape', 1.05, [['pony', 0.4, 1.4, 0, 0.9], ['locks', 0.5, 0.9, 0.13]]],
  ]);
  hs('twin', [
    ['twinHigh', 'Twintail', 'blunt', 'tied', 'nape', 1.07, [['twin', 0.55, 1.2]]],
    ['twinLow', 'Hai bím thấp', 'center', 'tied', 'nape', 1.06, [['twin', -0.3, 0.9, 0.85]]],
    ['twinLong', 'Twintail dài', 'arch', 'tied', 'nape', 1.07, [['twin', 0.55, 2.0]]],
    ['twinRibbon', 'Twintail thắt nơ', 'blunt', 'tied', 'nape', 1.07, [['twin', 0.55, 1.2], ['ribbon', 1.0, 0.68, -0.4, 1.2, 'inner', 1.57], ['ribbon', -1.0, 0.68, -0.4, 1.2, 'inner', 1.57]]],
    ['twinBraids', 'Hai bím tết', 'center', 'tied', 'nape', 1.06, [['braid', 0.75, -0.35, 1.1, -0.55], ['braid', -0.75, -0.35, 1.1, -0.55]]],
    ['sideBraid', 'Bím lệch vai', 'side', 'tied', 'nape', 1.06, [['braid', 0.7, -0.2, 1.2, -0.62]]],
  ]);
  hs('bun', [
    ['bun', 'Búi tó', 'high', 'tied', -0.62, 1.05, [['bun']]],
    ['bunHigh', 'Búi cao', 'blunt', 'tied', 'nape', 1.05, [['bun', 0, 1.12, -0.1, 0.4]]],
    ['bunLow', 'Búi thấp', 'center', 'tied', 'nape', 1.05, [['bun', 0, -0.3, -1.0, 0.4]]],
    ['bunMessy', 'Búi rối', 'wispy', 'tied', 'nape', 1.06, [['bun', 0, 0.95, -0.45, 0.44], ['spikes', 3, 0.25, 0.16]]],
    ['odango', 'Hai búi (odango)', 'blunt', 'tied', 'nape', 1.06, [['twinBuns']]],
    ['topknot', 'Búi samurai', 'slick', 'tied', 'high', 1.04, [['topknot']]],
    ['crownBraid', 'Tết vương miện', 'high', 'tied', 'nape', 1.05, [['crown']]],
    ['afroPuff', 'Afro búi', 'high', 'tied', 'nape', 1.05, [['bun', 0, 1.02, -0.38, 0.58, 1], ['curls', 14, 0.22, 0.3, 0.6]]],
  ]);
  hs('special', [
    ['dreads', 'Tóc tết dread', 'crop', 'crop', 'nape', 1.06, [['dreads', 8, 1.2]]],
    ['mane', 'Bờm sư tử', 'zig', 'jaw', 'mid', 1.14, [['mane']]],
    ['wildSpike', 'Gai hoang dã', 'zig', 'jaw', 'mid', 1.12, [['spikes', 9, 0.55, 0.22], ['wolf']]],
    ['animeMessy', 'Anime rối lọn mai', 'spiky', 'jaw', 'mid', 1.14, [['locks', 0.55, 0.92, 0.17], ['ahoge', 1]]],
    ['bobRound', 'Bob tròn phồng', 'swoop', 'jaw', 'mid', 1.18],
    ['spikyBack', 'Gai vuốt ngược', 'parted', 'short', 'nape', 1.1, [['spikes', 6, 0.5, 0.2]]],
  ]);
  // id cũ (đã gộp) → id còn tồn tại: dữ liệu / tham số cũ vẫn chạy
  const HAIR_ALIAS = {
    crop: 'buzz', crewLong: 'buzz', partShort: 'curtainShort', wispyShort: 'curtainShort', centerShort: 'curtainShort', archShort: 'curtainShort',
    swoopShort: 'sideSweep', quiff: 'sideSweep', himeShort: 'bowl', bandShort: 'short',
    bobCenter: 'bob', bobWispy: 'bob', bobHime: 'bob', bobBand: 'bob', swoopMed: 'bob', partMed: 'bob', curtainMed: 'bob', antenna: 'bob',
    longBlunt: 'long', longWispy: 'long', longSwoop: 'long', longCurtain: 'long', longPart: 'long', longArch: 'long', longCut: 'long', veryLongHime: 'long',
    longAhoge: 'long', longBand: 'long', longPin: 'long', longSlick: 'long', longSpiky: 'long', wildLong: 'long',
    shoulderBlunt: 'shoulder', shoulderSide: 'shoulder', shoulderWavy: 'shoulder',
    ponyHighSpiky: 'ponyHigh', ponyWispy: 'ponyHigh', ponyLocks: 'ponyHigh', ponyWarrior: 'ponyHigh', ponyCurtain: 'ponyHigh', ponyShort: 'ponyHigh', ponySide: 'ponytail',
    twinSpiky: 'twinHigh', twinSwoop: 'twinHigh', twinShort: 'twinHigh', drills: 'twinHigh', twinLowLong: 'twinLow', twinBraidsShort: 'twinBraids',
    odangoTails: 'odango', bunHime: 'bun', bunLocks: 'bun', bunPin: 'bun', bunFlower: 'bun', chom: 'topknot',
  };
  const resolveHair = id => (id && HAIR_ALIAS[id]) || id;
  const HAIR_IDS = Object.keys(HAIRSTYLES);
  // dựng khối tóc của một kiểu: head = mảnh đầu (mũ tóc + HP), back = mảnh sau lưng (HB)
  // hat: đang đội mũ → bỏ các búi phồng (mũ ôm sát đầu)
  function hairPrims(style, R, at, q, which, hat = false) {
    const st = HAIRSTYLES[resolveHair(style)] || HAIRSTYLES.short, out = [];
    const P = {
      vol: st.vol || 1,
      e(c, r, g, tag, o = {}) {
        const pr = E(at(c[0], c[1], c[2]), r.map(v => v * R), g, { tag, rot: o.rot, bias: o.bias, box: o.box !== undefined ? o.box * R : undefined, taper: o.taper, clip: o.clip && q ? p => o.clip(q(p)) : null });
        out.push(pr);
      },
    };
    if (which === 'head') {
      if (st.front) {
        const F = FRINGE[st.front], S = SIDE[st.side], by = typeof st.back === 'number' ? st.back : BACK[st.back];
        // mép nào cũng thành các LỌN có đầu nhọn (răng tam giác) như ảnh mẫu, trừ kiểu vuốt gọn (CLEAN)
        const cl = CLEAN.has(st.front) ? 0 : 1;
        const clip = ([x, y, z]) => z > 0.25
          ? (Math.abs(x) > S.sx ? y > S.y + 0.16 * cl * triW(z * 3.5) : y > F(x) + 0.1 * cl * triW(x * 2.6 + 0.15))
          : (Math.abs(x) > 0.7 && z > -0.35) ? y > S.mid + (S.mid < 0 ? 0.14 * cl * triW(z * 3) : 0)
          : y > by + (by < -0.5 ? 0.16 * cl * triW(Math.atan2(x, -z) * 2.2 + 0.5) : 0);
        const s = st.vol, bias = st.dark ? -0.12 : 0, hclip = p => clip(q(p));
        if (st.round) out.push(E(at(0, 0.12, -0.08), [R * s, R * s * 0.94, R * s * 0.9], 'hair', { tag: 'hair', bias, clip: hclip }));
        else out.push(shellPrim(at, R, s, 'hair', { tag: 'hair', bias, clip: hclip }));
        if (!st.round && !hat && !st.dark && cl > 0) {
          // phồng không đều: chỏm đầu / thái dương nở ra, vài búi nhô khỏi viền tròn (bỏ dáng "mũ bảo hiểm" tròn); dưới mũ thì bỏ
          const pf = (cx, cy, cz, rx, ry, rz) => out.push(E(at(cx, cy, cz), [rx * R, ry * R, rz * R], 'hair', { tag: 'hair', bias, clip: hclip }));
          pf(0, 0.34, -0.2, 0.9, 0.9, 0.95);
          for (const sx of [-1, 1]) {
            pf(sx * 0.78, 0.12, -0.1, 0.36, 0.62, 0.7);
            pf(sx * 0.52, 0.96, -0.22, 0.27, 0.27, 0.32);
          }
          pf(0, 0.98, -0.5, 0.3, 0.26, 0.3);
          // xoè dần ở phần dưới (dáng chữ A) cho tóc ngang cằm / dài
          if (st.side === 'jaw') for (const sx of [-1, 1]) out.push(E(at(sx * 1.0, -0.62, -0.1), [0.2 * R, 0.55 * R, 0.55 * R], 'hair', { tag: 'hair', bias }));
          if (st.side === 'long') for (const sx of [-1, 1]) out.push(E(at(sx * 1.02, -0.9, -0.1), [0.22 * R, 0.85 * R, 0.55 * R], 'hair', { tag: 'hair', bias }));
        }
      }
      for (const [k, ...a] of st.pieces) if (HP[k]) HP[k](P, a);
    } else for (const [k, ...a] of st.pieces) if (HB[k]) HB[k](P, a);
    return out;
  }
  function headPrims(opts, B) {
    const R = B.headR, hc = B.hc, H = [0, hc, 0];
    const at = (x, y, z) => [x * R, hc + y * R, z * R];
    const q = p => [p[0] / R, (p[1] - hc) / R, p[2] / R];       // toạ độ chuẩn hoá theo đầu
    const prims = [
      // sọ hình trứng: vòm sọ + khối hàm thu tròn về cằm
      E(at(...SKULL.top.c), SKULL.top.r.map(v => v * R), 'skin', { tag: 'skull' }),
      E(at(...SKULL.jaw.c), SKULL.jaw.r.map(v => v * R), 'skin', { tag: 'skull' }),
    ];
    // dáng vạm vỡ (orc / khổng lồ): gờ mày nhô, hàm bạnh, cằm vuông
    if (B.muscle) prims.push(
      E(at(0, -0.12, 0.6), [R * 0.92, R * 0.2, R * 0.36], 'skin', { tag: 'skull' }),
      E(at(0, -0.52, 0.12), [R * 1.0, R * 0.56, R * 0.84], 'skin', { tag: 'skull' }),
      E(at(0, -0.86, 0.36), [R * 0.62, R * 0.24, R * 0.5], 'skin', { tag: 'skull', box: R * 0.15 }),
    );
    // dáng béo (trùm khổng lồ): hàm bè, hai má xệ phị, cằm hai ngấn — cùng tag sọ nên liền khối
    if (B.belly) prims.push(
      E(at(0, -0.46, 0.1), [R * 1.08, R * 0.62, R * 0.82], 'skin', { tag: 'skull' }),
      ...[-1, 1].map(s => E(at(s * 0.72, -0.5, 0.2), [R * 0.58, R * 0.5, R * 0.6], 'skin', { tag: 'skull' })),
      E(at(0, -0.98, 0.16), [R * 0.74, R * 0.28, R * 0.62], 'skin', { tag: 'skull' }),
    );
    // ----- tai -----
    if (opts.ears === 'human') for (const s of [-1, 1]) prims.push(E(at(s * 0.93, -0.12, -0.06), [R * 0.12, R * 0.22, R * 0.15], 'skin', { tag: 'ear', bias: -0.05 }));
    // tai goblin: to bản như lá (gốc rộng, thuôn nhọn ra chóp), dài ~1.2 lần tai elf (người dùng chốt), xoè gần ngang, vểnh ra sau chút; có lòng tai
    if (opts.ears === 'goblin') for (const s of [-1, 1]) {
      const rot = [-0.35, 0, -s * 1.05];                // bản rộng nằm theo trục X cục bộ → quay ra mặt trước
      prims.push(E(at(s * 1.18, 0.0, -0.2), [R * 0.36, R * 0.38, R * 0.13], 'skin', { tag: 'ear', rot }));          // nửa gốc bè rộng
      prims.push(E(at(s * 1.5, 0.2, -0.26), [R * 0.22, R * 0.38, R * 0.11], 'skin', { tag: 'ear', rot }));          // nửa ngoài thuôn nhọn
      prims.push(E(at(s * 1.22, 0.04, -0.1), [R * 0.22, R * 0.3, R * 0.06], 'blush', { tag: 'earIn', rot }));        // lòng tai hồng sẫm
    }
    if (opts.ears === 'elf') for (const s of [-1, 1]) prims.push(E(at(s * 1.15, -0.14, -0.08), [R * 0.09, R * 0.5, R * 0.16], 'skin', { tag: 'ear', rot: [-0.2, 0, -s * 0.95] }));   // gốc ngang má, chĩa ra ngoài-lên ngang tầm mắt
    if (opts.ears === 'elfLong') for (const s of [-1, 1]) prims.push(E(at(s * 1.28, -0.02, -0.12), [R * 0.09, R * 0.78, R * 0.16], 'skin', { tag: 'ear', rot: [-0.25, 0, -s * 1.05] }));   // elf cổ: tai dài vút
    if (opts.ears === 'halfElf') for (const s of [-1, 1]) prims.push(E(at(s * 1.1, -0.06, -0.07), [R * 0.1, R * 0.38, R * 0.15], 'skin', { tag: 'ear', rot: [-0.15, 0, -s * 0.8] }));   // bán elf: nhọn nhẹ
    if (opts.ears === 'fin') for (const s of [-1, 1]) {       // người cá: vây quạt
      prims.push(E(at(s * 1.16, -0.02, -0.16), [R * 0.06, R * 0.46, R * 0.4], 'skin', { tag: 'ear', rot: [0.35, 0, -s * 0.45] }));
      prims.push(E(at(s * 1.21, 0.0, -0.2), [R * 0.03, R * 0.34, R * 0.28], 'inner', { tag: 'earIn', rot: [0.35, 0, -s * 0.45] }));
    }
    // tai thú: dữ liệu ở BEAST_EARS (vỏ tai màu tóc + lòng tai màu 'inner')
    const ear = BEAST_EARS[opts.ears === 'beast' ? 'cat' : opts.ears];
    if (ear) for (const s of [-1, 1]) {
      const o = ear.outer, i = ear.inner, rot = [o.rot[0], 0, -s * o.rot[2]];
      prims.push(E(at(s * o.at[0], o.at[1], o.at[2]), o.r.map(v => v * R), 'hair', { tag: 'earB', rot, box: o.box !== undefined ? o.box * R : undefined, taper: o.taper }));
      if (i) prims.push(E(at(s * i.at[0], i.at[1], i.at[2]), i.r.map(v => v * R), 'inner', { tag: 'earI', rot, box: i.box !== undefined ? i.box * R : undefined, taper: i.taper }));
    }
    // ----- tóc (bảng HAIRSTYLES) -----
    const hat = !!(opts.gear && opts.gear.head);     // đội mũ → tóc ôm sát, bỏ búi phồng
    prims.push(...hairPrims(opts.hair, R, at, q, 'head', hat));
    // ----- râu -----
    const stache = () => { for (const s of [-1, 1]) prims.push(E(at(s * 0.17, -0.42, 0.88), [R * 0.2, R * 0.075, R * 0.1], 'hair', { tag: 'beard', rot: [0, 0, s * 0.35] })); };
    if (opts.beard === 'mustache') stache();
    if (opts.beard === 'full' || opts.beard === 'long') {
      prims.push(E(at(0, -0.5, 0.3), [R * 0.84, R * 0.56, R * 0.76], 'hair', { tag: 'beard', clip: p => { const [x, y, z] = q(p); return y < -0.28 - 0.12 * (1 - Math.abs(x)) && z > -0.25; } }));
      stache();
      if (opts.beard === 'long') prims.push(E(at(0, -1.0, 0.56), [R * 0.36, R * 0.55, R * 0.26], 'hair', { tag: 'beard', rot: [0.25, 0, 0] }));
    }
    if (opts.beard === 'goatee' || opts.beard === 'vandyke') prims.push(E(at(0, -0.96, 0.62), [R * 0.2, R * 0.22, R * 0.16], 'hair', { tag: 'beard', rot: [0.3, 0, 0] }));
    if (opts.beard === 'vandyke') stache();
    if (opts.beard === 'braided') {        // râu tết kiểu người lùn
      prims.push(E(at(0, -0.5, 0.3), [R * 0.84, R * 0.56, R * 0.76], 'hair', { tag: 'beard', clip: p => { const [x, y, z] = q(p); return y < -0.28 - 0.12 * (1 - Math.abs(x)) && z > -0.25; } }));
      stache();
      for (let i = 0; i < 4; i++) prims.push(E(at(0, -1.02 - i * 0.2, 0.62 - i * 0.03), [R * 0.17, R * 0.12, R * 0.14], 'hair', { tag: 'braid' + (i % 2), rot: [0, 0, i % 2 ? 0.35 : -0.35] }));
      prims.push(E(at(0, -1.86, 0.5), [R * 0.1, R * 0.07, R * 0.1], 'accent', { tag: 'tie' }));
    }
    return prims;
  }
  // ---------------------------------------------------------------
  //  Vân tóc kiểu anime (học phong cách ảnh mẫu, không chép độ rối):
  //    - tóc chia thành vài LỌN LỚN toả từ xoáy đỉnh đầu xuống, giữa các lọn là một
  //      đường mảnh tối hơn một sắc độ → đọc được thành từng khối
  //    - một vòng ánh sáng đứt đoạn ngang phần trên (giữa mỗi lọn một vệt sáng)
  //    - đuôi lọn ở dưới tối hơn
  //  Tính trên toạ độ chuẩn hoá theo đầu → cùng một vân ở cả 8 góc nhìn.
  // ---------------------------------------------------------------
  const HAIR_TAGS = new Set(HAIR_TAG_LIST);
  const HAIR = {
    crown: [0, 0.95, -0.25],    // xoáy đỉnh đầu
    locks: 7,                   // số lọn quanh đầu (ít, to → đọc rõ từng khối như mẫu)
    twist: 0.18,                // lọn hơi xoắn khi rủ xuống
    line: 0.1,                  // độ dày đường tách lọn (phần của một lọn)
    lineFrom: 0.3,              // đường tách dài nhất bắt đầu từ độ cao này (mỗi lọn ngắn hơn ngẫu nhiên)
    sheenY: [0.36, 0.6],        // dải ánh sáng
    sheen: [0.28, 0.72],        // vệt sáng nằm giữa lọn
  };
  const frac = x => x - Math.floor(x);
  // Bản 2 (người dùng chốt 2026-10-09, theo ảnh mẫu anime / Octopath): mỗi lọn là một khối tròn —
  //   giữa lọn sáng, hai mép lọn tối dần; đường tách lọn CHỈ ở phần đuôi, dài ngắn so le theo từng lọn
  //   (không kẻ sọc kín đầu như cái bát); đỉnh đầu sáng hơn, đuôi tóc tối hơn; dải bóng cong đứt đoạn.
  const hash1 = i => { const s = Math.sin(i * 127.1 + 31.7) * 43758.5453; return s - Math.floor(s); };
  function hairDecal(q) {
    const d = [q[0] - HAIR.crown[0], q[1] - HAIR.crown[1], q[2] - HAIR.crown[2]];
    const w = Math.atan2(d[0], d[2]) / (Math.PI * 2) * HAIR.locks + d[1] * HAIR.twist + 0.5;
    const li = Math.floor(w), u = w - li, e = Math.min(u, 1 - u);   // e: khoảng cách tới mép lọn (0..0.5)
    const y = q[1];
    let tb = y > 0.62 ? 0.1 : y < -0.35 ? -0.16 : 0;                // đỉnh sáng, đuôi tối
    tb -= e < 0.16 ? (0.16 - e) * 1.6 : 0;                           // mép lọn tối dần → lọn có khối
    const lineTop = HAIR.lineFrom - 0.75 * hash1(li);                // đường tách: từ đuôi lên tới độ cao so le
    if (y < lineTop && e < HAIR.line * (0.6 + 0.6 * Math.min(1, (lineTop - y) * 2))) return { tb: tb - 0.55 };
    // phần dưới (tóc dài / đuôi): các lọn dọc so le — rãnh tối + vệt sáng giữa lọn
    if (y < -0.3) { const fx = q[0] * 4.6 + hash1(Math.floor(y * 2.2)) * 0.4, fu = fx - Math.floor(fx); if (fu < 0.16) tb -= 0.45; else if (fu > 0.42 && fu < 0.58) tb += 0.3; }
    if (y > HAIR.sheenY[0] && y < HAIR.sheenY[1] && u > HAIR.sheen[0] && u < HAIR.sheen[1] && hash1(li + 7) > 0.2) tb += 0.55;
    return tb ? { tb } : null;
  }
  // Mặt kiểu anime sáng PHẲNG (ảnh mẫu): đầu hình trứng làm nửa dưới mặt hướng xuống đất bị tô tối dần như quả bóng
  // → nâng sáng phần quay ra trước; mép bên và mặt dưới cằm vẫn tối như mẫu.
  const faceLift = n => (n[2] > 0.42 && n[1] < 0.35 && n[1] > -0.9) ? { t: 1 } : null;   // vùng mặt: một sắc độ nền phẳng như mẫu
  // decal cho mảnh có tóc; off = vị trí gốc mảnh so với khớp cổ
  const hairDecalFor = (B, off) => (p, n, prim) => HAIR_TAGS.has(prim.tag)
    ? hairDecal([(p[0] + off[0]) / B.headR, (p[1] + off[1] - B.hc) / B.headR, (p[2] + off[2]) / B.headR]) : null;

  // tóc phía sau (mảnh riêng để xếp chiều sâu đúng sau lưng/ trước lưng)
  function hairBackPart(opts, B) {
    const R = B.headR, hc = B.hc;
    const pivot = [0, hc - R * 0.3, -R * 0.82];
    const at = (x, y, z) => sub([x * R, hc + y * R, z * R], pivot);
    const qb = p => [(p[0] + pivot[0]) / R, (p[1] + pivot[1] - hc) / R, (p[2] + pivot[2]) / R];   // toạ độ chuẩn hoá theo đầu (cho hàm cắt)
    const prims = hairPrims(opts.hair, R, at, qb, 'back');
    if (!prims.length) return null;
    // không viền phần đầu mảnh (từ ngang gáy trở lên): chỗ nối vào mũ tóc phải liền, không như dán rời
    return { name: 'hairBack', bone: 'neck', pivot, prims, seams: [{ p: [0, -R * 0.1, 0], dir: [0, 1, 0], w: R * 1.6 }] };
  }

  // ---------------------------------------------------------------
  //  Danh sách mảnh cho một nhân vật
  // ---------------------------------------------------------------
  // khúc chi THUÔN LIỀN một khối (vạm vỡ): hộp bo tròn tối đa = mặt cắt tròn; trên to gấp `taper` lần dưới
  // (taper co phía TRÊN khối → lật 180° để co về phía dưới, phía khớp)
  const capsule = (cy, r, ry, taper, tag) => E([0, cy, 0], [r, ry, r], 'skin', { tag, box: r * 0.985, taper: 1 / taper, rot: [0, 0, Math.PI] });
  // khúc chi bầu dục liền mạch (vạm vỡ): bắp cơ phồng phía gốc tạo độ thuôn
  const limb = (cy, rx, ry, rz, taper, tag, z = 0) => E([0, cy, z], [rx * (1 + taper) * 0.5 * 0.92, ry * 0.92, rz * (1 + taper) * 0.5 * 0.92], 'skin', { tag });
  // đường nét cơ trên da (chỉ chỗ da lộ ra — trang bị tô trước): rãnh giữa ngực, viền dưới cơ ngực, múi bụng, vân cơ tay chân
  function muscleDecal(kind, B) {
    const T = B.torsoH, cw = B.chestW, lr = B.limbR;
    return (p, n, pr) => {
      if (pr.g !== 'skin') return null;
      const isFront = n[2] > 0.3;
      switch (kind) {
        case 'torso': {
          if (pr.tag !== 'body') return null;
          if (isFront) {
            const ax = Math.abs(p[0]), y = p[1];
            if (ax < 0.014 && y > T * 0.22 && y < T * 0.84) return { tb: -0.45 };                                     // rãnh giữa
            const pecLow = T * 0.6 + ax * 0.22;                                                                    // viền dưới cơ ngực
            if (Math.abs(y - pecLow) < 0.016 && ax < cw * 0.82) return { tb: -0.5 };
            if (ax < cw * 0.32 && y < T * 0.6 && y > T * 0.24) {
              for (const ry of [0.37, 0.49]) if (Math.abs(y - T * ry) < 0.012) return { tb: -0.4 };              // rãnh múi bụng
              if (ax > cw * 0.3) return { tb: -0.3 };
            }
            if (y > pecLow + 0.03 && y < T * 0.82 && ax > cw * 0.15 && ax < cw * 0.55 && n[1] > 0.15) return { tb: 0.22 };   // đỉnh ngực bắt sáng
          } else if (n[2] < -0.3 && Math.abs(p[0]) < 0.016 && p[1] > T * 0.15) return { tb: -0.4 };                 // rãnh sống lưng
          return null;
        }
        case 'upperArm':
          if (Math.abs(p[1] + 0.11) < 0.014 + 0.004 * Math.sin(Math.atan2(p[0], p[2]) * 3)) return { tb: -0.4 };       // chân cơ vai
          if (p[2] < 0 && Math.abs(p[0]) < lr * 0.1 && p[1] < -0.16) return { tb: -0.3 };                              // rãnh bắp sau
          return null;
        case 'foreArm':
          if (pr.tag === 'hand' && Math.abs(p[1] + B.armLow + lr * 0.5) < 0.01 && n[2] > 0) return { tb: -0.4 };      // khớp ngón nắm đấm
          return null;
        case 'thigh':
          if (isFront && Math.abs(p[0]) < 0.012 && p[1] < -B.thigh * 0.2) return { tb: -0.35 };                         // rãnh giữa cơ đùi
          return null;
        case 'shin':
          if (n[2] < -0.2 && Math.abs(p[1] + B.shin * 0.55) < 0.014) return { tb: -0.35 };                           // gân gót
          return null;
      }
      return null;
    };
  }
  function buildParts(opts) {
    const B = dims(opts.body);
    const OF = composeGear(opts.gear ?? OUTFIT_GEAR[opts.outfit || 'none'] ?? {}, B);
    const T = B.torsoH, lr = B.limbR;
    const parts = [];
    const mk = (name, bone, kind, prims, extra = {}) => {
      const all = prims.concat(OF.extraOf(kind));
      const gd = OF.decalOf(kind);
      let dec = gd;
      if (B.muscle) { const md = muscleDecal(kind, B); dec = (p, n, pr) => gd(p, n, pr) || md(p, n, pr); }
      parts.push({ name, bone, kind, prims: all, decal: dec, pivot: [0, 0, 0], ...extra });
    };
    const lowW = Math.max(B.waistW, B.hipW * 1.12);
    const torso = [];
    if (!B.muscle) {
      // thân (gốc = khớp hông): bụng / hông bo tròn như ngực; ngực bo gần hết cạnh ngắn → nóc ngực vòm, không phẳng ngang
      torso.push(E([0, T * 0.25, 0], [lowW, T * 0.3, B.chestW * 0.66], 'skin', { tag: 'body', box: Math.min(T * 0.3, B.chestW * 0.66) * 0.85 }));
      torso.push(E([0, T * 0.66, 0], [B.chestW, T * 0.32, B.chestW * 0.68], 'skin', { tag: 'body', box: Math.min(T * 0.32, B.chestW * 0.68) * 0.92 }));
      // vai: dốc cơ thang hình ELIP thoai thoải từ cổ xuống, đầu ngoài LỌT trong đỉnh bắp tay (không chìa ra ngoài tay khi vung)
      for (const s of [-1, 1]) torso.push(E([s * B.shoulderX * 0.42, T * 0.9, 0], [B.shoulderX * 0.42, lr * 0.8, B.chestW * 0.58], 'skin', { tag: 'body', rot: [0, 0, -s * 0.4] }));
      torso.push(E([0, T + 0.005, -0.005], [0.036, 0.045, 0.036], 'skin', { tag: 'neck' }));
    } else {
      // THÂN VẠM VỠ (chữ V): hông → eo thon → lồng ngực to → vai; cơ ngực, 6 múi, cơ xô, cơ thang, cổ to — khối tròn chồng nhau
      const cw = B.chestW, dz = cw * 0.68;
      torso.push(E([0, T * 0.1, 0], [B.hipW * 1.2, T * 0.16, dz * 0.92], 'skin', { tag: 'body' }));                  // hông
      torso.push(E([0, T * 0.34, 0.01], [B.waistW * 0.92, T * 0.26, dz * 0.86], 'skin', { tag: 'body' }));           // eo / bụng
      torso.push(E([0, T * 0.66, 0], [cw * 1.02, T * 0.3, dz * 1.02], 'skin', { tag: 'body' }));                      // lồng ngực
      torso.push(E([0, T * 0.88, -dz * 0.12], [B.shoulderX * 0.78, T * 0.12, dz * 0.78], 'skin', { tag: 'body' }));   // cơ thang + vai trên
      torso.push(E([0, T + 0.01, -0.01], [cw * 0.36, T * 0.12, cw * 0.36], 'skin', { tag: 'neck' }));                // cổ to
      for (const s of [-1, 1]) {
        torso.push(E([s * cw * 0.66, T * 0.58, -dz * 0.12], [cw * 0.36, T * 0.28, dz * 0.68], 'skin', { tag: 'body' }));   // cơ xô
        torso.push(E([s * cw * 0.42, T * 0.72, dz * 0.62], [cw * 0.46, T * 0.15, dz * 0.42], 'skin', { tag: 'body' }));    // cơ ngực
        torso.push(E([s * B.shoulderX * 0.82, T * 0.84, 0], [lr * 1.5, lr * 1.45, lr * 1.45], 'skin', { tag: 'body' }));  // khối vai nối cánh tay
        for (const ry of [0.28, 0.4, 0.52]) torso.push(E([s * cw * 0.16, T * ry, dz * 0.8], [cw * 0.15, T * 0.055, dz * 0.12], 'skin', { tag: 'body' }));   // múi bụng
      }
    }
    // bụng phệ: khối tròn nhô ra trước + hai bên, chồng lên hộp hông / eo
    if (B.belly) torso.push(E([0, T * 0.34, lowW * 0.3], [lowW * 1.08, T * 0.34, lowW * 0.98], 'skin', { tag: 'body' }));
    if (B.bust) for (const s of [-1, 1]) torso.push(E([s * B.chestW * 0.42, T * 0.66, B.chestW * 0.6], [B.chestW * 0.38, T * 0.11, B.chestW * 0.26], 'skin', { tag: 'body' }));
    // thân: chỉ xoay theo hướng hông→cổ (ngả người khi chạy), không có ô nghiêng
    mk('torso', 'hips', 'torso', torso, { end: 'neck', len: T, bias: 0, biasFront: 0 });
    // đầu: khối thêm của mũ (owner) tô bằng decal của mũ, còn lại là tóc / mặt
    const hairD = hairDecalFor(B, [0, 0, 0]), hatD = OF.decalOf('head');
    // râu lún phún: chấm tóc màu tối xen kẽ trên vùng hàm (lưới pixel 1/32 đv)
    const stubble = p => {
      const x = p[0] / B.headR, y = (p[1] - B.hc) / B.headR, z = p[2] / B.headR;
      if (z < -0.15 || y > -0.42 || (y > -0.62 && Math.abs(x) < 0.5)) return null;
      return ((Math.floor(p[0] * PPU) + Math.floor(p[1] * PPU)) & 1) ? { g: 'hair', t: 3 } : null;
    };
    parts.push({ name: 'head', bone: 'neck', kind: 'head', prims: headPrims(opts, B).concat(OF.extraOf('head')), decal: (p, n, pr) => pr.owner ? hatD(p, n, pr) : (opts.beard === 'stubble' && pr.tag === 'skull' && stubble(p)) || (pr.tag === 'skull' ? faceLift(n) : hairD(p, n, pr)), pivot: [0, 0, 0], bias: 0.07, biasFront: 0, face: true });
    const hb = hairBackPart(opts, B);
    if (hb) parts.push({ ...hb, kind: 'hairBack', decal: hairDecalFor(B, hb.pivot), bias: 0, biasFront: 0 });
    // tay & chân (trái = +x)
    const lg = lr * 1.35;
    for (const [s, side] of [[1, 'L'], [-1, 'R']]) {
      const upArm = [];
      if (!B.muscle) {
        // tay = hộp bo TRÒN HẾT CỠ (bán kính bo ≈ cạnh ngang ngắn) → mặt cắt tròn, đầu bán cầu: nhìn chéo không lộ cạnh hộp
        upArm.push(E([0, -B.armUp * 0.5 + 0.01, 0], [lr * 0.97, B.armUp * 0.5 + 0.03, lr * 0.95], 'skin', { tag: 'arm', box: lr * 0.94 }));
      } else {
        const A = B.armUp;
        upArm.push(E([0, -0.02, 0], [lr * 1.55, lr * 1.5, lr * 1.45], 'skin', { tag: 'arm' }));                    // cơ vai tròn
        upArm.push(limb(-A * 0.5, lr * 0.9, A * 0.58, lr * 0.88, 1.0, 'arm'));                                       // cánh tay
        upArm.push(E([0, -A * 0.36, -lr * 0.25], [lr * 1.08, A * 0.34, lr * 0.92], 'skin', { tag: 'arm' }));          // tam đầu
        upArm.push(E([0, -A * 0.46, lr * 0.3], [lr * 0.98, A * 0.28, lr * 0.85], 'skin', { tag: 'arm' }));            // nhị đầu
      }
      mk('upperArm' + side, 'shoulder' + side, 'upperArm', upArm, { end: 'elbow' + side, len: B.armUp, tilt: true, bias: 0.012, biasFront: 0.11, seams: [{ p: [0, -B.armUp, 0], dir: [0, -1, 0], w: lr }, { p: [0, 0, 0], dir: [0, 1, 0], w: lr }] });
      const foreArm = [];
      if (!B.muscle) {
        foreArm.push(E([0, -B.armLow * 0.5, 0], [lr * 0.92, B.armLow * 0.5 + 0.015, lr * 0.9], 'skin', { tag: 'arm', box: lr * 0.89 }));
        foreArm.push(E([0, 0, 0], [lr * 0.93, lr * 0.93, lr * 0.91], 'skin', { tag: 'arm' }));          // KHỚP KHUỶU tròn — lấp khe khi gập tay
        foreArm.push(E([0, -B.armLow - lr * 0.55, 0.004], [lr * 0.98, lr * 0.95, lr * 0.9], 'skin', { tag: 'hand', box: lr * 0.8 }));
      } else {
        const F = B.armLow;
        foreArm.push(limb(-F * 0.5, lr * 0.85, F * 0.56, lr * 0.8, 1.0, 'arm'));                                     // cẳng tay
        foreArm.push(E([0, -F * 0.27, 0.01], [lr * 1.18, F * 0.3, lr * 1.04], 'skin', { tag: 'arm' }));               // bắp cẳng tay phía khuỷu
        // bàn tay hộ pháp: mu / lòng bàn tay tròn + 4 ngón cuộn + đốt ngón + ngón cái áp phía trong
        foreArm.push(E([0, -F - lr * 0.42, 0.0], [lr * 0.98, lr * 0.78, lr * 0.74], 'skin', { tag: 'hand' }));
        foreArm.push(E([0, -F - lr * 0.98, lr * 0.16], [lr * 0.92, lr * 0.46, lr * 0.66], 'skin', { tag: 'finger' }));
        for (const fx of [-0.52, -0.17, 0.17, 0.52]) foreArm.push(E([lr * fx, -F - lr * 0.86, lr * 0.5], [lr * 0.24, lr * 0.28, lr * 0.22], 'skin', { tag: 'finger' }));
        foreArm.push(E([-s * lr * 0.66, -F - lr * 0.62, lr * 0.36], [lr * 0.3, lr * 0.44, lr * 0.3], 'skin', { tag: 'thumb', rot: [0.3, 0, s * 0.5] }));
      }
      mk('foreArm' + side, 'elbow' + side, 'foreArm', foreArm, { end: 'wrist' + side, len: B.armLow, tilt: true, bias: 0.016, biasFront: 0.12, seams: [{ p: [0, 0, 0], dir: [0, 1, 0], w: lr }] });
      const thighP = [];
      if (!B.muscle) {
        // chân = hộp bo TRÒN HẾT CỠ như tay (mặt cắt tròn) + khớp hông tròn ở gốc đùi
        thighP.push(E([0, -B.thigh * 0.5, 0], [lg, B.thigh * 0.5 + 0.03, lg * 0.95], 'skin', { tag: 'leg', box: lg * 0.93 }));
        thighP.push(E([0, 0, 0], [lg * 0.97, lg * 0.97, lg * 0.93], 'skin', { tag: 'leg' }));
      } else thighP.push(capsule(-B.thigh * 0.5, lg * 1.12, B.thigh * 0.5 + 0.05, 1.45, 'leg'));                  // đùi: một khối thuôn liền
      mk('thigh' + side, 'hip' + side, 'thigh', thighP, { end: 'knee' + side, len: B.thigh, tilt: true, bias: -0.15, biasFront: 0, seams: [{ p: [0, -B.thigh, 0], dir: [0, -1, 0], w: lg }] });
      const shinP = [];
      if (!B.muscle) {
        shinP.push(E([0, -B.shin * 0.5 + 0.01, 0], [lg * 0.95, B.shin * 0.5 + 0.012, lg * 0.9], 'skin', { tag: 'leg', box: lg * 0.88 }));
        shinP.push(E([0, 0, 0], [lg * 0.95, lg * 0.95, lg * 0.91], 'skin', { tag: 'leg' }));            // KHỚP GỐI tròn — không hở khi co chân
        shinP.push(E([0, -B.shin + 0.005, lg * 0.25], [lg * 0.98, 0.035, lg * 1.25], 'skin', { tag: 'foot', box: 0.03 }));
      } else {
        const S2 = B.shin, fy = -S2;
        shinP.push(capsule(-S2 * 0.5 + 0.01, lg * 0.92, S2 * 0.5 + 0.03, 1.4, 'leg'));                               // cẳng chân thuôn về cổ chân
        // bàn chân: gót tròn + mu bàn chân + 3 ngón to bè (tag 'toe' → có rãnh giữa các ngón)
        shinP.push(E([0, fy + 0.045, -lg * 0.1], [lg * 0.78, 0.075, lg * 0.72], 'skin', { tag: 'foot' }));
        shinP.push(E([0, fy + 0.04, lg * 0.75], [lg * 0.98, 0.07, lg * 1.0], 'skin', { tag: 'foot' }));
        for (const tx of [-0.55, 0.0, 0.55]) shinP.push(E([lg * tx, fy + 0.022, lg * (1.62 - Math.abs(tx) * 0.22)], [lg * 0.32, 0.052, lg * 0.34], 'skin', { tag: 'toe' }));
      }
      mk('shin' + side, 'knee' + side, 'shin', shinP, { end: 'ankle' + side, len: B.shin, tilt: true, bias: 0.004, biasFront: 0, seams: [{ p: [0, 0, 0], dir: [0, 1, 0], w: lg }] });
    }
    // váy đứng TRƯỚC thân áo; mặt NẮP trên của váy bỏ khi vẽ (noCap, xem rasterPart) → không lộ mặt trên hình thang
    if (OF.skirt) mk('skirt', 'hips', 'skirt', [], { bias: 0.12, biasFront: 0, noCap: true });
    if (OF.coat) mk('coat', 'hips', 'coat', [], { bias: 0, biasFront: -0.24 });     // có dấu (charrig: signed)
    // vũ khí (tay theo vũ khí) + khiên tay trái; socket 'grip' ở giữa nắm tay, mũi theo -Y tới 'tip'
    for (const [id, name] of [[opts.weapon, 'weapon'], [opts.offhand, 'offhand']]) {
      const W = id && WEAPONS[id];
      if (!W) continue;
      B['weaponLen' + W.hand] = W.len;
      if (W.cls === 'shield')
        // khiên: KHÔNG xoay theo xương tay (sprite không thể hiện được độ vặn cẳng tay → méo / lộ mặt sau).
        // Vẽ 8 góc theo khung THÂN (mặt khiên luôn hướng trước-trái), chỉ đặt vị trí theo bàn tay trái.
        parts.push({ name, bone: 'grip' + W.hand, kind: 'weapon', prims: W.prims(), decal: W.decal, pivot: [0, 0, 0], bias: 0.03, biasFront: 0.14 });
      else parts.push({ name, bone: 'grip' + W.hand, kind: 'weapon', prims: W.prims(), decal: W.decal, pivot: [0, 0, 0], end: 'tip' + W.hand, len: W.len, tilt: true,
        bias: 0.006, biasFront: 0.1 });
    }
    return { parts, B };
  }

  // ---------------------------------------------------------------
  //  Vũ khí: gốc toạ độ = chỗ nắm, phần "lưỡi" chĩa theo -Y (nối dài cánh tay)
  //   cls: lớp vũ khí → bộ animation + cơ chế (xem anims.js / terrain.html)
  //   hand: 'R' | 'L' (cung, khiên cầm tay trái)     len: khoảng cách chỗ nắm → mũi
  //   grip2: (vũ khí 2 tay) điểm tay trái nắm, toạ độ của vũ khí
  // ---------------------------------------------------------------
  // kiếm thẳng: lưỡi hộp dẹt, mũi vát nhọn; rãnh máu tối, mép lưỡi sáng
  function straightSword({ bl, bw, top, grip, guard, pommel, steel, hilt = 'accent' }) {
    const tip = top - bl;
    return {
      len: -tip,
      prims: () => [
        E([0, grip + pommel, 0], [pommel * 0.9, pommel * 0.9, pommel * 0.9], hilt, { tag: 'pommel' }),
        E([0, grip / 2 - 0.01, 0], [0.021, grip / 2 + 0.01, 0.021], 'leather', { tag: 'grip', box: 0.01 }),
        E([0, top + 0.02, 0], [guard, 0.022, 0.032], hilt, { tag: 'guard', box: 0.012 }),
        E([0, top - bl / 2, 0], [bw, bl / 2, bw * 0.4], 'metal', { tag: 'blade', box: 0.006,
          clip: p => Math.abs(p[0]) <= (bw + 0.002) * Math.min(1, (p[1] - tip) / (bw * 2.6)) + 0.003 }),
      ],
      decal(p, n, pr) {
        if (pr.tag === 'guard' && Math.abs(p[0]) < 0.022 && steel) return { g: 'gem', tb: 0.2 };
        if (pr.tag !== 'blade') return null;
        if (Math.abs(p[0]) < bw * 0.22 && p[1] < top - 0.04 && p[1] > tip + bw * 3) return steel ? { g: 'slime', t: 2 } : { tb: -0.45 };
        if (Math.abs(p[0]) > bw * 0.66) return { tb: 0.35 };
        return null;
      },
    };
  }
  // đao cong một lưỡi (đao / katana): lưỡi ghép từ nhiều đốt nối tiếp, mỗi đốt lệch dần về phía lưỡi (+X) và xoay thêm một chút → cong đều
  function curvedBlade({ segs, segL, bw, grip, guard, hand = 'R', tsuba = 'accent', wrap = false }) {
    const parts = [], g0 = -0.03;
    let x = 0, y = g0, a = 0;
    for (let i = 0; i < segs; i++) {
      const last = i === segs - 1, w = bw * (last ? 0.75 : 1);
      a -= 0.055; const cy = y - Math.cos(a) * segL / 2, cx = x - Math.sin(a) * segL / 2;
      parts.push([cx, cy, w, a, last]);
      y -= Math.cos(a) * segL; x -= Math.sin(a) * segL;
    }
    return {
      hand, len: -y,
      prims: () => [
        E([0, grip + 0.02, 0], [0.022, 0.022, 0.022], tsuba === 'accent' ? 'accent' : 'metal', { tag: 'pommel' }),
        E([0, grip / 2 - 0.01, 0], [0.019, grip / 2 + 0.01, 0.019], 'leather', { tag: 'grip', box: 0.008 }),
        E([0, g0 + 0.01, 0], [guard, 0.012, guard], tsuba, { tag: 'tsuba' }),
        ...parts.map(([cx, cy, w, ang, last]) => E([cx, cy, 0], [w, segL / 2 + 0.006, w * 0.5], 'metal', { tag: 'blade', box: 0.004, rot: [0, 0, ang],
          ...(last ? { clip: p => p[0] - cx < w * 0.9 - Math.max(0, (cy - segL / 2 + 0.06) - p[1]) * 1.6 } : {}) })),
      ],
      decal(p, n, pr) {
        if (pr.tag === 'grip' && wrap) return ((Math.floor(p[1] * 60) + Math.floor(p[0] * 60)) & 1) ? { g: 'white', tb: -0.1 } : { tb: -0.3 };
        if (pr.tag !== 'blade') return null;
        return p[0] > (parts.find(q => Math.abs(q[1] - p[1]) < segL / 2 + 0.01) || parts[0])[0] + bw * 0.45 ? { tb: 0.4 } : null;   // mép lưỡi sáng
      },
    };
  }
  // dao găm: lưỡi ngắn mũi nhọn, chắn tay nhỏ (kiếm thẳng thu nhỏ)
  const dagger = hand => ({ cls: 'sword1h', school: 'dagger', hand, ...straightSword({ bl: 0.3, bw: 0.044, top: -0.05, grip: 0.09, guard: 0.07, pommel: 0.024, hilt: 'metal' }) });
  const WEAPONS = {
    // ---------- dao găm (Sát Thủ, Vũ Công…) — bản tay trái để cầm song dao ----------
    dagger:   { label: 'Dao găm', ...dagger('R') },
    dagger_l: { label: 'Dao găm (tay trái)', ...dagger('L') },
    // ---------- đao cong một lưỡi + bản tay trái (song đao), katana (Kiếm Khách) ----------
    saber:    { label: 'Đao cong', cls: 'sword1h', school: 'sword', ...curvedBlade({ segs: 5, segL: 0.13, bw: 0.04, grip: 0.12, guard: 0.045 }) },
    saber_l:  { label: 'Đao cong (tay trái)', cls: 'sword1h', school: 'sword', ...curvedBlade({ segs: 5, segL: 0.13, bw: 0.04, grip: 0.12, guard: 0.045, hand: 'L' }) },
    katana:   { label: 'Katana', cls: 'sword1h', school: 'sword', ...curvedBlade({ segs: 7, segL: 0.125, bw: 0.038, grip: 0.19, guard: 0.05, tsuba: 'metal', wrap: true }) },
    // ---------- rìu một tay: cán gỗ, lưỡi rìu bè ra một bên + mấu sau ----------
    axe: {
      label: 'Rìu chiến', cls: 'sword1h', school: 'axe', hand: 'R', len: 0.64,
      prims: () => [
        E([0, -0.21, 0], [0.019, 0.37, 0.019], 'leather', { tag: 'haft', box: 0.008 }),                          // cán +0.16 → -0.58
        E([0.03, -0.52, 0], [0.04, 0.055, 0.024], 'metal', { tag: 'cheek', box: 0.01 }),
        E([0.12, -0.52, 0], [0.06, 0.1, 0.009], 'metal', { tag: 'bit', box: 0.004, clip: p => Math.abs(p[1] + 0.52) <= 0.045 + (p[0] - 0.06) * 0.9 }),
        E([-0.045, -0.52, 0], [0.03, 0.022, 0.018], 'metal', { tag: 'spike' }),
        E([0, 0.12, 0], [0.024, 0.03, 0.024], 'accent', { tag: 'cap' }),
      ],
      decal: (p, n, pr) => pr.tag === 'bit' ? (p[0] > 0.165 ? { tb: 0.45 } : null) : pr.tag === 'haft' ? (p[1] > -0.02 ? { tb: (Math.floor(p[1] * 50) & 1) ? -0.3 : 0 } : { tb: (Math.floor(p[1] * 14) & 1) ? 0.06 : -0.06 }) : null,
    },
    // ---------- đại rìu hai tay: cán dài, lưỡi kép hình trăng khuyết, mũi nhọn trên đỉnh ----------
    greataxe: {
      label: 'Đại rìu', cls: 'sword2h', school: 'axe', hand: 'R', grip2: [0, 0.2, 0], len: 1.3,
      prims: () => [
        E([0, -0.4, 0], [0.024, 0.8, 0.024], 'leather', { tag: 'haft', box: 0.01 }),                            // cán +0.4 → -1.2
        E([0, -1.05, 0], [0.045, 0.09, 0.038], 'metal', { tag: 'collar', box: 0.012 }),
        ...[-1, 1].map(s => E([s * 0.15, -1.05, 0], [0.11, 0.16, 0.012], 'metal', { tag: 'bit', box: 0.004,
          clip: p => Math.abs(p[1] + 1.05) <= 0.07 + Math.abs(p[0]) * 0.75 && !(Math.abs(p[0]) < 0.2 && Math.abs(p[1] + 1.05) > 0.05 + (Math.abs(p[0]) - 0.04) * 1.2) })),
        E([0, -1.25, 0], [0.022, 0.07, 0.022], 'metal', { tag: 'spike', taper: 0.1 }),
        E([0, 0.42, 0], [0.032, 0.032, 0.032], 'metal', { tag: 'pommel' }),
      ],
      decal: (p, n, pr) => pr.tag === 'bit' ? (Math.abs(p[0]) > 0.22 ? { tb: 0.45 } : Math.abs(p[0]) < 0.1 ? { tb: -0.25 } : null) : pr.tag === 'haft' ? { tb: (Math.floor(p[1] * 14) & 1) ? 0.06 : -0.08 } : null,
    },
    // ---------- nỏ: báng gỗ dọc theo tay (mũi về -Y), cánh nỏ nằm ngang ở đầu, dây + mũi tên nạp sẵn ----------
    crossbow: {
      label: 'Nỏ săn', cls: 'bow', school: 'bow', stance: 'xbow', hand: 'L', len: 0.6,
      prims: () => [
        E([0, -0.2, 0], [0.042, 0.33, 0.046], 'leather', { tag: 'stock', box: 0.014 }),                     // báng nỏ dày +0.13 → -0.53
        E([0, 0.1, 0.025], [0.04, 0.09, 0.058], 'leather', { tag: 'butt', box: 0.012 }),                    // đốc tì vai
        E([0, -0.33, 0.05], [0.03, 0.17, 0.012], 'metal', { tag: 'rail', box: 0.004 }),                     // rãnh đặt tên (sắt)
        ...[-1, 1].map(s => E([s * 0.17, -0.52, -0.01], [0.17, 0.03, 0.034], 'metal', { tag: 'prod', box: 0.008, rot: [0, 0, s * 0.24] })),   // hai cánh nỏ cong
        ...[-1, 1].map(s => E([s * 0.335, -0.455, -0.01], [0.03, 0.03, 0.03], 'accent', { tag: 'tip' })),
        E([0, -0.55, 0], [0.05, 0.04, 0.05], 'accent', { tag: 'nose' }),
        E([0, -0.44, 0.012], [0.33, 0.008, 0.008], 'white', { tag: 'string' }),
        E([0, -0.42, 0.07], [0.012, 0.2, 0.012], 'metal', { tag: 'bolt' }),
        E([0, -0.63, 0.07], [0.026, 0.035, 0.012], 'metal', { tag: 'bolthead', taper: 0.1 }),
        E([0, -0.05, -0.045], [0.014, 0.04, 0.026], 'metal', { tag: 'trigger' }),
      ],
      decal: (p, n, pr) => pr.tag === 'stock' || pr.tag === 'butt' ? { tb: (Math.floor(p[1] * 22) & 1) ? 0.06 : -0.08 } : pr.tag === 'prod' ? (Math.abs(p[0]) > 0.28 ? { tb: -0.25 } : { tb: 0.15 }) : null,
    },
    // ---------- kiếm một tay: to, dài ~ ngang thân người ----------
    sword: { label: 'Kiếm sắt', cls: 'sword1h', hand: 'R', ...straightSword({ bl: 0.74, bw: 0.05, top: -0.07, grip: 0.12, guard: 0.13, pommel: 0.03 }) },
    sword_steel: { label: 'Kiếm thép lam', cls: 'sword1h', hand: 'R', ...straightSword({ bl: 0.86, bw: 0.055, top: -0.07, grip: 0.13, guard: 0.16, pommel: 0.032, steel: true, hilt: 'metal' }) },
    // ---------- đại kiếm hai tay: lưỡi rộng, chuôi dài ----------
    greatsword: { label: 'Đại kiếm', cls: 'sword2h', hand: 'R', grip2: [0, 0.15, 0], ...straightSword({ bl: 1.12, bw: 0.078, top: -0.08, grip: 0.24, guard: 0.21, pommel: 0.04 }) },
    // ---------- đại đao của Vua Goblin: lưỡi sắt thô bản rộng, mũi bè ra, mẻ răng cưa, rỉ sét; cán quấn da (hai tay) ----------
    goblin_cleaver: {
      label: 'Đại đao Vua Goblin', cls: 'sword2h', hand: 'R', grip2: [0, 0.2, 0], len: 1.62,
      prims: () => [
        E([0, 0.44, 0], [0.05, 0.05, 0.05], 'metal', { tag: 'pommel' }),
        E([0, 0.19, 0], [0.034, 0.23, 0.034], 'leather', { tag: 'grip', box: 0.014 }),
        E([0, -0.06, 0], [0.13, 0.035, 0.05], 'metal', { tag: 'guard', box: 0.015 }),
        E([0.035, -0.82, 0], [0.17, 0.74, 0.03], 'metal', { tag: 'blade', box: 0.012, taper: 0.62,
          clip: p => { const fromTip = p[1] + 1.56; return !(p[0] > 0.12 && (p[1] + 0.5) % 0.37 > -0.05 && (p[1] + 0.5) % 0.37 < 0.0) && (fromTip > 0.06 || p[0] < 0.2 - (0.06 - fromTip) * 2.4); } }),   // vài vết mẻ thưa
      ],
      decal(p, n, pr) {
        if (pr.tag === 'grip') return (Math.floor(p[1] * 40) & 1) ? { tb: -0.3 } : null;
        if (pr.tag !== 'blade') return null;
        if (p[0] > 0.13) return { tb: 0.4 };                                          // mép lưỡi mài sáng
        const k = Math.floor(p[0] * 34) * 7 + Math.floor(p[1] * 30) * 13;
        if (k % 23 === 0 || (p[0] < -0.08 && k % 9 === 0)) return { g: 'leather', tb: -0.1 };   // vệt rỉ sét thưa
        return p[0] < -0.09 ? { tb: -0.25 } : null;
      },
    },
    // ---------- thương: cán dài, tay phải nắm giữa cán, tay trái nắm phía trước ----------
    spear: {
      label: 'Thương sắt', cls: 'spear', hand: 'R', grip2: [0, -0.34, 0], len: 1.42,
      prims: () => [
        E([0, -0.22, 0], [0.019, 0.86, 0.019], 'leather', { tag: 'shaft', box: 0.009 }),                     // cán y: +0.64 → -1.08
        E([0, 0.66, 0], [0.026, 0.035, 0.026], 'metal', { tag: 'ferrule', box: 0.01 }),
        E([0, -1.08, 0], [0.032, 0.03, 0.032], 'accent', { tag: 'collar' }),
        E([0, -1.25, 0], [0.065, 0.17, 0.018], 'metal', { tag: 'head', box: 0.004,
          clip: p => Math.abs(p[0]) <= 0.066 * Math.min(1, (p[1] + 1.42) / 0.16) * Math.min(1, (-1.06 - p[1]) / 0.07 + 0.35) + 0.003 }),
        E([0, -1.12, 0.02], [0.03, 0.07, 0.01], 'cloth1', { tag: 'tassel', rot: [0.3, 0, 0] }),
      ],
      decal(p, n, pr) {
        if (pr.tag === 'shaft') return { tb: (Math.floor(p[1] * 18) & 1) ? 0.08 : -0.08 };
        if (pr.tag === 'head') return Math.abs(p[0]) < 0.01 ? { tb: -0.3 } : Math.abs(p[0]) > 0.04 ? { tb: 0.35 } : null;
        return null;
      },
    },
    // ---------- cung: cầm tay trái, hai cánh cung dọc theo trục Z (thẳng đứng khi giương), dây phía người bắn (+Y) ----------
    bow: {
      // trục dài của cung = trục Y tay cầm (trùng hướng tay → đầu mút, sprite xoay theo đó nên không bị lật);
      // dây cung + hai đầu cánh ở phía -Z (về phía người bắn / sau lưng), bụng cung về +Z
      label: 'Cung săn', cls: 'bow', hand: 'L', len: 0.24,
      prims: () => {
        const K = 1.35;
        const out = [E([0, 0, 0], [0.03, 0.08, 0.04], 'leather', { tag: 'grip', box: 0.012 })];
        const seg = [[0.11, 0.012, 0.0], [0.24, 0.035, 0.28], [0.36, 0.075, 0.5], [0.46, 0.13, 0.75]];
        for (const s of [-1, 1]) for (const [z, y, a] of seg) out.push(E([0, s * z * K, -y * K], [0.02, 0.075 * K, 0.026], 'leather', { tag: 'limb', box: 0.008, rot: [-s * a, 0, 0] }));
        for (const s of [-1, 1]) out.push(E([0, s * 0.505 * K, -0.15 * K], [0.024, 0.026, 0.024], 'accent', { tag: 'nock' }));
        out.push(E([0, 0, -0.155 * K], [0.007, 0.5 * K, 0.007], 'white', { tag: 'string' }));
        return out;
      },
      decal: (p, n, pr) => pr.tag === 'limb' ? { tb: Math.abs(p[1]) > 0.4 ? 0.1 : -0.05 } : null,
    },
    // ---------- gậy phép một tay: ngắn, đầu chạm đá ----------
    wand: {
      label: 'Gậy gỗ sồi', cls: 'wand', hand: 'R', len: 0.46,
      prims: () => [
        E([0, -0.17, 0], [0.017, 0.24, 0.017], 'leather', { tag: 'rod', box: 0.008 }),
        E([0, 0.06, 0], [0.022, 0.035, 0.022], 'accent', { tag: 'cap' }),
        E([0, -0.4, 0], [0.034, 0.03, 0.034], 'accent', { tag: 'cup' }),
        E([0, -0.45, 0], [0.034, 0.046, 0.034], 'gem', { tag: 'gem' }),
      ],
      decal: (p, n, pr) => pr.tag === 'gem' ? { tb: 0.25 } : pr.tag === 'rod' ? { tb: (Math.floor(p[1] * 28) & 1) ? 0.05 : -0.1 } : null,
    },
    // ---------- trượng phép hai tay: cán dài, đầu móc ôm quả cầu pha lê ----------
    staff: {
      label: 'Trượng pha lê', cls: 'staff', hand: 'R', grip2: [0, 0.24, 0], len: 1.2,
      prims: () => [
        E([0, -0.28, 0], [0.022, 0.78, 0.022], 'leather', { tag: 'rod', box: 0.01 }),                       // +0.5 → -1.06
        E([0, -1.1, 0], [0.05, 0.03, 0.05], 'accent', { tag: 'cup' }),
        ...[-1, 1].map(s => E([s * 0.06, -1.2, 0], [0.016, 0.1, 0.016], 'accent', { tag: 'prong', rot: [0, 0, s * 0.35] })),
        E([0, -1.22, 0], [0.075, 0.075, 0.075], 'gem', { tag: 'orb' }),
        E([0, 0.5, 0], [0.028, 0.03, 0.028], 'metal', { tag: 'foot' }),
      ],
      decal: (p, n, pr) => pr.tag === 'orb' ? { tb: 0.2 } : pr.tag === 'rod' ? { tb: (Math.floor(p[1] * 12) & 1) ? 0.06 : -0.1 } : null,
    },
    // ---------- khiên: toạ độ theo khung THÂN (gốc = bàn tay trái), mặt khiên hướng trước-trái ~25° ----------
    shield_wood: (() => {
      const c = [0.02, 0.04, 0.06], a = -1.12, hy = 0.35, hz = 0.26;
      const loc = p => { const dx = p[0] - c[0], dz = p[2] - c[2]; return [Math.cos(a) * dx - Math.sin(a) * dz, p[1] - c[1], Math.sin(a) * dx + Math.cos(a) * dz]; };
      return {
        label: 'Khiên gỗ', cls: 'shield', hand: 'L', len: 0.2,
        prims: () => [E(c, [0.026, hy, hz], 'leather', { tag: 'shield', box: 0.012, rot: [0, a, 0],
          clip: p => { const l = loc(p), u = (l[1] + hy) / (2 * hy); return Math.abs(l[2]) <= hz * Math.min(1, 0.2 + u * 1.5) + 0.004; } }),
          E([c[0] + 0.015, c[1] + 0.04, c[2] + 0.032], [0.036, 0.036, 0.036], 'metal', { tag: 'boss' })],
        decal(p, n, pr) {
          if (pr.tag !== 'shield') return null;
          const l = loc(p), u = (l[1] + hy) / (2 * hy), w = hz * Math.min(1, 0.2 + u * 1.5);
          if (Math.abs(l[2]) > w - 0.022 || l[1] > hy - 0.022) return { g: 'metal', tb: 0 };      // viền sắt
          if (Math.abs(l[2]) < 0.012) return { g: 'cloth1' };                                    // sọc màu áo
          return { tb: (Math.floor(l[2] * 36) & 1) ? 0.05 : -0.12 };                               // thớ ván gỗ
        },
      };
    })(),
    shield_iron: (() => {
      const c = [0.02, 0.04, 0.06], a = -1.12, r = 0.3;
      return {
        label: 'Khiên tròn thép', cls: 'shield', hand: 'L', len: 0.2,
        prims: () => [E(c, [0.026, r, r], 'metal', { tag: 'shield', rot: [0, a, 0] }),
          E([c[0] + 0.017, c[1], c[2] + 0.037], [0.045, 0.065, 0.065], 'accent', { tag: 'boss', rot: [0, a, 0] })],
        decal(p, n, pr) {
          if (pr.tag !== 'shield') return null;
          const dx = p[0] - c[0], dz = p[2] - c[2], z = Math.sin(a) * dx + Math.cos(a) * dz, rr = Math.hypot(z, p[1] - c[1]);
          if (rr > r - 0.024) return { g: 'accent' };
          if (Math.abs(rr - r * 0.6) < 0.01) return { tb: -0.3 };
          return null;
        },
      };
    })(),
  };

  // ---------------------------------------------------------------
  //  Slime: khối giọt nước, mặt theo tâm trạng (thường / giận / đau)
  //  Gốc toạ độ = tâm đáy (chạm đất)
  // ---------------------------------------------------------------
  const SLIME_SHINE = norm([-0.45, 0.7, 0.55]);
  function slimeParts() {
    const body = () => [
      E([0, 0.27, 0], [0.43, 0.31, 0.41], 'slime', { tag: 'slime', clip: p => p[1] > 0.004 }),
      E([0.02, 0.58, -0.02], [0.085, 0.13, 0.085], 'slime', { tag: 'slime', rot: [0, 0, -0.5] }),     // chóp xoắn
    ];
    const decal = (p, n) => {
      const s = dot(n, SLIME_SHINE);
      if (s > 0.95) return { g: 'white', t: 0 };
      if (s > 0.86) return { t: 0 };
      if (p[1] < 0.07) return { tb: -0.3 };                       // đáy sẫm
      if (n[0] > 0.55 && n[1] < 0.5) return { tb: 0.18 };         // ánh hắt mép phải
      return null;
    };
    return ['normal', 'angry', 'hurt'].map(mood => ({ name: 'slime_' + mood, bone: null, kind: 'slime', prims: body(), decal, pivot: [0, 0, 0], mood }));
  }
  // Mẫu mặt slime: cột từ NGOÀI vào TRONG. 'e' = mắt đen, 'w' = chấm sáng, '.' bỏ qua
  const SLIME_FACE = {
    normal: { eye: ['we', 'ee', 'ee'], mouth: ['4444', '.22.'] },
    angry:  { eye: ['e..', 'ee.', 'eee', 'eee'], mouth: ['44444', '4.4.4'] },
    hurt:   { eye: ['e.', '.e', 'e.'], mouth: ['.4.4', '4.4.'] },
  };
  function slimeFace(part, buf, cell, M) {
    const W = cell.w, F = SLIME_FACE[part.mood];
    const proj = p => { const v = mv(M, p); return { x: cell.px + v[0] * PPU, y: cell.py - v[1] * PPU }; };
    const facing = p => mv(M, norm([p[0], (p[1] - 0.27) * 1.3, p[2]]))[2];
    const put = (x, y, g, t) => { if (x < 0 || y < 0 || x >= W || y >= cell.h) return; const i = y * W + x; if (buf.g[i] === GI.slime) { buf.g[i] = GI[g]; buf.t[i] = t; } };
    const center = proj([0, 0.3, 0.41]);
    for (const s of [-1, 1]) {
      const a = [s * 0.15, 0.33, 0.37], f = facing(a);
      if (f < 0.25) continue;
      const pp = proj(a), cx = Math.round(pp.x), cy = Math.round(pp.y) - 1;
      const left = pp.x < center.x, wdt = F.eye[0].length;
      F.eye.forEach((row, r) => [...row].forEach((ch, k) => {
        if (ch === '.') return;
        const x = left ? cx - Math.floor(wdt / 2) + k : cx + Math.floor(wdt / 2) - k;
        put(x, cy + r, ch === 'w' ? 'white' : 'eye', ch === 'w' ? 0 : 4);
      }));
    }
    const m = [0, 0.19, 0.4];
    if (facing(m) > 0.3) {
      const pp = proj(m), wdt = F.mouth[0].length, x0 = Math.round(pp.x - wdt / 2), y0 = Math.round(pp.y);
      F.mouth.forEach((row, r) => [...row].forEach((ch, k) => { if (ch !== '.') put(x0 + k, y0 + r, 'inner', +ch); }));
    }
  }

  // ---------------------------------------------------------------
  //  Dấu chi tiết trên mặt: mắt, lông mày, miệng, má hồng
  // ---------------------------------------------------------------
  // Mẫu mắt anime (dữ liệu): mỗi hàng từ trên xuống, cột từ NGOÀI vào TRONG.
  // Cột đầu là đuôi mi kéo ra ngoài. Số = sắc độ nhóm 'eye' (0 chấm sáng, 1 tròng sáng,
  // 2 tròng đậm, 3 mi/đồng tử), '.' = để nguyên da.
  // Dáng mắt (dữ liệu): mỗi dáng 3 mẫu theo góc nhìn. Cột 0 = đuôi mắt (phía ngoài), hàng 0 = trên.
  //   chữ số = sắc độ nhóm 'eye' (0 chấm sáng, 1–2 tròng, 3 mi / đồng tử), '.' = để nguyên da
  const EYES = {
    anime:  { front: ['3333', '.023', '.022'], three: ['333', '.02', '.02'], side: ['3', '2'] },   // không có hàng sáng dưới đáy (người dùng chê trông như bọng mắt)   // mắt to anime (mặc định)
    round:  { front: ['.333', '3023', '.112'], three: ['333', '302', '.11'], side: ['3', '2'] },   // tròn xoe (người dùng 2026-10-15: bản 4 hàng to quá → 3 hàng)
    sharp:  { front: ['3...', '.333', '.023', '..12'], three: ['3..', '.33', '.02'], side: ['3', '2'] },                  // sắc, xếch đuôi
    droopy: { front: ['.333', '.023', '3122'], three: ['.33', '.02', '312'], side: ['3', '2', '1'] },                      // rủ, hiền
    sleepy: { front: ['....', '3333', '.122'], three: ['...', '333', '.12'], side: ['.', '3', '2'] },                      // lim dim
    closed: { front: ['....', '3333', '....'], three: ['...', '333', '...'], side: ['.', '3', '.'] },                      // nhắm mắt: một vạch mi, không tròng
    happy:  { front: ['.33.', '3..3'], three: ['.33', '3..'], side: ['3', '3'] },                                          // cười híp
    cat:    { front: ['3333', '.131', '.131', '.111'], three: ['333', '.13', '.13', '.11'], side: ['3', '3', '1'] },       // đồng tử dọc
    dot:    { front: ['....', '.33.', '.33.'], three: ['...', '.33', '.33'], side: ['.', '3', '3'] },                      // chấm tròn
    // TRÙM HUNG HÃN (Vua Goblin, người dùng chốt 2026-10-11: "mắt to, tức giận"): mắt to 5 cột, mi trên dày xếch chúc vào giữa,
    // tròng đỏ + đồng tử tối nhỏ, mi dưới đậm; lông mày rậm hình chữ V (brow: 'angry')
    brute:  { front: ['3.....', '.3333.', '.30023', '.30213', '.30113', '..3333'], three: ['3....', '.333.', '.3023', '.3213', '.3113', '..333'], side: ['3', '2', '1', '3'], brow: 'angry' },
  };
  // ---------- MẶT ORC / VUA GOBLIN (opts.mouth 'roar'; vẽ tay từng điểm ảnh) ----------
  //  Vẽ TỪNG BỘ PHẬN tại vị trí 3D của nó trên đầu (chiếu theo góc nhìn) → chính diện, 3/4, nghiêng đều đúng chỗ.
  //  ký tự → (nhóm màu, sắc độ): # viền đậm · d bóng da · m da giữa · l da sáng · e mắt sáng · o mắt cam · p con ngươi
  //  W nanh trắng · w răng · r miệng đỏ · R họng tối · '.' giữ nguyên. Mẫu mắt vẽ cho mắt bên TRÁI ảnh (đuôi mắt ở cột 0).
  const ORC_EYE = ['##.....', '.###...', '..#####', '.#eeo##', '..dddd.'];
  const ORC_NOSE = ['.d.', 'dld', '#d#'];
  const ORC_MOUTH = ['d#######d', '#W#rRr#W#', '#WRRRRRW#', '.#RrrrR#.', '.#wWwWw#.', '..#####..'];
  const ORC_MOUTH3 = ['d#####d', '#W#R#W#', '#WRRRW#', '.#RrR#.', '.#wWw#.', '..###..'];
  const ORC_INK = { '#': ['skin', 4], d: ['skin', 3], m: ['skin', 2], l: ['skin', 0], e: ['eye', 0], o: ['eye', 1], p: ['skin', 4], W: ['white', 0], w: ['white', 1], r: ['blush', 3], R: ['blush', 4] };
  function orcFace(proj, facing, putSkin, at, opts) {
    const mid = proj(at(0, -0.3, 0));
    const stampT = (T, p3, ax, ay, mirror, dropCols = 0) => {
      const pp = proj(p3), cx = Math.round(pp.x), cy = Math.round(pp.y), w = T[0].length;
      for (let r = 0; r < T.length; r++) for (let k = dropCols; k < w; k++) {
        const ink = ORC_INK[T[r][k]]; if (!ink) continue;
        const dx = k - ax - Math.trunc(dropCols / 2);
        putSkin(cx + (mirror ? -dx : dx), cy - ay + r, pp.z, ink[0], ink[1]);
      }
    };
    // mắt + lông mày cau: mỗi bên tại vị trí 3D của nó; mắt phía xa (nghiêng) hẹp lại
    for (const s of [-1, 1]) {
      const e = at(s * 0.38, -0.2, 0.86), f = facing(e); if (f < 0.3) continue;
      stampT(ORC_EYE, e, 3, 3, !(proj(e).x < mid.x), f < 0.62 ? 2 : 0);
    }
    const nose = at(0, -0.44, 1.0); if (facing(nose) > 0.3) stampT(ORC_NOSE, nose, 1, 1, false);
    const mouth = at(0, -0.7, 0.9), fm = facing(mouth);
    if (fm > 0.3) stampT(fm > 0.8 ? ORC_MOUTH : ORC_MOUTH3, mouth, fm > 0.8 ? 4 : 3, 1, false);
    if (opts.scar) {                                                       // sẹo chéo qua mắt (vệt đỏ sẫm)
      const sc = at(0.4, -0.2, 0.86);
      if (facing(sc) > 0.35) { const pp = proj(sc), cx = Math.round(pp.x), cy = Math.round(pp.y); for (let i = 0; i < 7; i++) putSkin(cx - 2 + Math.trunc(i / 2), cy - 3 + i, pp.z, 'blush', 3); }
    }
  }
  function faceStamps(part, buf, cell, M, opts, B) {
    const W = cell.w, R = B.headR, hc = B.hc;
    const at = (x, y, z) => [x * R, hc + y * R, z * R];
    const proj = p => { const v = mv(M, p); return { x: cell.px + v[0] * PPU, y: cell.py - v[1] * PPU, z: v[2] }; };
    const facing = p => { const n = norm([p[0] / R, (p[1] - hc) / (R * 0.94), p[2] / (R * 0.9)]); return mv(M, n)[2]; };
    const get = (x, y) => (x < 0 || y < 0 || x >= W || y >= cell.h) ? -1 : y * W + x;
    const isSkinVisible = (x, y, z) => { const i = get(x, y); return i >= 0 && buf.g[i] === GI.skin && buf.z[i] < z + 0.04; };
    const put = (x, y, g, t) => { const i = get(x, y); if (i >= 0 && buf.g[i] >= 0) { buf.g[i] = GI[g]; buf.t[i] = t; } };
    const center = proj(at(0, 0, 0.9));
    const hideMouth = ['full', 'long', 'mustache', 'vandyke', 'braided'].includes(opts.beard);
    const putSkin = (x, y, z, g, t) => { if (isSkinVisible(x, y, z) || buf.g[get(x, y)] === GI.eye) put(x, y, g, t); };
    // ĐẦU LÂU (opts.skeleton): hốc mắt tối to + đốm đỏ phát sáng giữa hốc, lỗ mũi tam giác ngược, hàm răng — không mắt / lông mày / miệng thường
    if (opts.skeleton) {
      const dark = (x, y, z) => putSkin(x, y, z, 'inner', 4);
      for (const s of [-1, 1]) {
        const a = at(s * 0.38, -0.18, 0.86), f = facing(a); if (f < 0.25) continue;
        const pp = proj(a), cx = Math.round(pp.x), cy = Math.round(pp.y), w = f > 0.7 ? 1 : 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1 - w; dx <= 1; dx++) dark(cx + dx, cy + dy, pp.z);
        put(cx - (w ? 1 : 0), cy, 'eye', 1);                                        // đốm đỏ (màu mắt) giữa hốc
      }
      const n = at(0, -0.46, 0.94), fn = facing(n);
      if (fn > 0.3) { const pp = proj(n), cx = Math.round(pp.x), cy = Math.round(pp.y); dark(cx, cy, pp.z); if (fn > 0.7) dark(cx - 1, cy, pp.z); dark(cx, cy + 1, pp.z); }
      const m = at(0, -0.72, 0.8), fm = facing(m);
      if (fm > 0.25) {
        const pp = proj(m), cx = Math.round(pp.x), cy = Math.round(pp.y), w = fm > 0.7 ? 3 : 1;
        for (let dx = -w; dx <= w; dx++) { dark(cx + dx, cy - 1, pp.z); putSkin(cx + dx, cy, pp.z, (dx + w) % 2 ? 'inner' : 'white', (dx + w) % 2 ? 4 : 0); }   // khe hàm + răng xen kẽ
      }
      return;
    }
    if (opts.mouth === 'roar') { orcFace(proj, facing, putSkin, at, opts); return; }
    // Mắt đè lên TÓC khi nhìn từ trước / 3/4 (kiểu anime: mái không che mắt — người dùng chốt). Chỉ đè tóc
    // (không đè mũ / mũ sắt), và chỉ lọn tóc sát mặt (không phải khối tóc ở xa phía trước).
    const isHairOver = (x, y, z) => { const i = get(x, y); return i >= 0 && buf.g[i] === GI.hair && buf.z[i] < z + 0.12; };
    const putEye = (x, y, z, t, over) => { if (isSkinVisible(x, y, z) || buf.g[get(x, y)] === GI.eye || (over && isHairOver(x, y, z))) put(x, y, 'eye', t); };
    for (const s of [-1, 1]) {
      const a = at(s * 0.4, -0.26, 0.84), f = facing(a);
      if (f < 0.22) continue;
      const pp = proj(a), cx = Math.round(pp.x), cy = Math.round(pp.y);
      const over = f > 0.45;
      const vis = (x, y) => isSkinVisible(x, y, pp.z) || (over && isHairOver(x, y, pp.z));
      if (!vis(cx, cy) && !vis(cx - 1, cy) && !vis(cx + 1, cy)) continue;
      const left = pp.x < center.x;                       // mắt bên trái màn hình → phía ngoài là bên trái
      const EYE = EYES[opts.eyes] || EYES.anime;
      const side = f <= 0.45, shape = f > 0.72 ? EYE.front : side ? EYE.side : EYE.three;
      const n = side ? 1 : shape[0].length - 1;           // số cột tròng mắt
      // cột k của mẫu → toạ độ x (k = 0 là đuôi mi, ở phía ngoài)
      const x0 = cx - Math.floor(n / 2) - 1;              // vị trí đuôi mi nếu phía ngoài là bên trái
      const col = k => side ? cx : left ? x0 + k : 2 * cx - (x0 + k);
      shape.forEach((row, r) => [...row].forEach((ch, k) => { if (ch !== '.') putEye(col(k), cy - 1 + r, pp.z, +ch, over); }));
      if (B.female && !side) putEye(col(0), cy - 2, pp.z, 3, over);          // mi cong lên ở nữ
      // lông mày mảnh: chỉ khi trán lộ ra
      const k0 = side ? 0 : 1;
      if (EYE.brow === 'angry') {
        // lông mày rậm cau lại: dày 2 px, đuôi ngoài cao, đầu trong chúc xuống sát mắt (chữ V)
        for (let k = 0; k <= n + 1; k++) { const y = cy - 4 + Math.floor(k * 0.6); putSkin(col(k), y, pp.z, 'hair', 3); putSkin(col(k), y + 1, pp.z, 'hair', 3); }
      } else
      for (let k = k0; k < k0 + Math.min(2, n); k++) putSkin(col(k), cy - 3, pp.z, 'hair', 3);
      // má hồng dưới mắt, phía ngoài
      if (B.female || opts.body === 'child') putSkin(col(k0), cy - 1 + shape.length, pp.z, 'blush', 1);
    }
    // SẸO LỚN (opts.scar): vết chém chéo từ trán qua mắt trái xuống má — đường thịt sẫm 2 px + mũi khâu sáng
    if (opts.scar) {
      const A0 = [-0.62, 0.32], A1 = [0.12, -0.62];
      for (let u = 0; u <= 1; u += 0.01) {
        const x = A0[0] + (A1[0] - A0[0]) * u, y = A0[1] + (A1[1] - A0[1]) * u;
        const zz = Math.sqrt(Math.max(0, 1 - x * x * 0.85 - y * y * 0.55)) * 0.95, p3 = at(x, y, zz);
        if (facing(p3) < 0.2) continue;
        const pp = proj(p3), X = Math.round(pp.x), Y = Math.round(pp.y);
        const sk = (a, b, g, t) => { if (isSkinVisible(a, b, pp.z)) put(a, b, g, t); };          // không vẽ đè lên mắt
        sk(X, Y, 'blush', 4); sk(X + 1, Y, 'blush', 3);
        if (Math.round(u * 100) % 14 === 0) { sk(X - 1, Y - 1, 'skin', 0); sk(X + 2, Y + 1, 'skin', 0); }   // mũi khâu
      }
    }
    // miệng gầm gừ (opts.mouth 'snarl'): khe miệng tối rộng, khoé trễ xuống, 2 răng nanh trắng chĩa lên từ hàm dưới
    if (opts.mouth === 'snarl') {
      const m = at(0, -0.6, B.belly ? 0.96 : 0.82), f = facing(m);   // mặt béo: hàm phị nhô ra trước
      if (f > 0.25) {
        const pp = proj(m), cx = Math.round(pp.x), cy = Math.round(pp.y), w = f > 0.7 ? 4 : 2;
        for (let dx = -w; dx <= w; dx++) putSkin(cx + dx, cy + (Math.abs(dx) === w ? 1 : 0), pp.z, 'skin', 4);       // môi trên, khoé trễ
        for (let dx = -w + 1; dx <= w - 1; dx++) { putSkin(cx + dx, cy + 1, pp.z, 'eye', 3); putSkin(cx + dx, cy + 2, pp.z, 'eye', 3); }   // khe miệng tối
        for (let dx = -w + 2; dx <= w - 2; dx++) putSkin(cx + dx, cy + 3, pp.z, 'skin', 4);                                   // môi dưới
        for (const dx of f > 0.7 ? [-w + 1, w - 1] : [w - 1]) { putSkin(cx + dx, cy + 2, pp.z, 'white', 1); putSkin(cx + dx, cy + 1, pp.z, 'white', 0); putSkin(cx + dx, cy, pp.z, 'white', 0); }   // răng nanh chĩa lên
      }
    } else if (!hideMouth) {
      const m = at(0, -0.7, 0.78), f = facing(m);
      if (f > 0.25) {
        const pp = proj(m), cx = Math.round(pp.x - 0.5), cy = Math.round(pp.y);
        const xs = f > 0.75 ? [cx, cx + 1] : [Math.round(pp.x)];
        for (const x of xs) if (isSkinVisible(x, cy, pp.z)) put(x, cy, 'skin', 3);
      }
    }
  }

  // Khớp nối (khuỷu, gối): đầu mảnh nối liền sang mảnh kế tiếp thì KHÔNG viền,
  // nếu không hai đoạn tay/chân trông như bị tách rời bởi một đường tối.
  // seam = { p: điểm khớp (toạ độ mảnh), dir: hướng ra ngoài dọc xương, w: nửa bề ngang }
  function seamMask(part, cell, M) {
    if (!part.seams) return null;
    const ss = part.seams.map(sm => {
      const v = mv(M, sm.p), dv = mv(M, sm.dir), l = Math.hypot(dv[0], dv[1]) || 1;
      return { x: cell.px + v[0] * PPU, y: cell.py - v[1] * PPU, dx: dv[0] / l, dy: -dv[1] / l, w: sm.w * PPU };
    });
    return (i, j) => ss.some(s => {
      const rx = i + 0.5 - s.x, ry = j + 0.5 - s.y;
      const along = rx * s.dx + ry * s.dy, lat = Math.abs(rx * s.dy - ry * s.dx);
      return along > -1.5 && lat < s.w + 1.2;
    });
  }

  // ---------------------------------------------------------------
  //  Ghép tất cả mảnh × 8 góc vào một atlas chỉ số
  // ---------------------------------------------------------------
  // Mỗi mảnh: một hàng ô cho mỗi góc nghiêng (mảnh thường chỉ có 1 hàng), mỗi cột một góc nhìn.
  // stamp(part, buf, cell, M): dập chi tiết sau khi raster (mặt người, mặt slime)
  function rasterAtlas(parts, stamp) {
    let atlasW = 0, atlasH = 0;
    for (const part of parts) {
      part.views = part.tilt ? TILTS : [null];
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const tau of part.views) for (let k = 0; k < ANGLES; k++) {
        const M = viewMat(k, tau);
        for (const p of part.prims) for (const c of primCorners(p)) {
          const v = mv(M, c);
          minX = Math.min(minX, v[0]); maxX = Math.max(maxX, v[0]); minY = Math.min(minY, v[1]); maxY = Math.max(maxY, v[1]);
        }
      }
      if (!part.prims.length) { minX = maxX = minY = maxY = 0; }
      const half = Math.ceil(Math.max(-minX, maxX) * PPU) + 2;
      part.cell = { w: half * 2, h: Math.ceil((maxY - minY) * PPU) + 4, px: half, py: Math.ceil(maxY * PPU) + 2 };
      part.rows = part.views.map(() => { const y = atlasH; atlasH += part.cell.h; return y; });
      atlasW = Math.max(atlasW, part.cell.w * ANGLES);
    }
    const data = new Uint8Array(atlasW * atlasH * 4);
    for (const part of parts) {
      const cell = part.cell;
      part.views.forEach((tau, vi) => {
        for (let k = 0; k < ANGLES; k++) {
          const { buf, M } = rasterPart(part, k, cell, tau);
          innerLines(buf, cell.w, cell.h, part.prims);
          if (stamp) stamp(part, buf, cell, M);
          outline(buf, cell.w, cell.h, seamMask(part, cell, M));
          for (let j = 0; j < cell.h; j++) for (let i = 0; i < cell.w; i++) {
            const a = j * cell.w + i;
            if (buf.g[a] < 0) continue;
            const X = k * cell.w + i, Y = part.rows[vi] + j;
            const o = ((atlasH - 1 - Y) * atlasW + X) * 4;      // hàng 0 của texture = đáy atlas
            data[o] = buf.g[a]; data[o + 1] = buf.t[a]; data[o + 2] = 0; data[o + 3] = 255;
          }
        }
      });
    }
    return {
      atlasW, atlasH, data,
      parts: parts.map(p => ({ name: p.name, bone: p.bone, pivot: p.pivot, end: p.end || null, len: p.len || 0, tilts: p.tilt ? TILTS.slice() : null,
        bias: p.bias || 0, biasFront: p.biasFront || 0, cell: p.cell, rows: p.rows, rowY: p.rows[0] })),
    };
  }
  // ---------------------------------------------------------------
  //  THÂN BỘ XƯƠNG (opts.skeleton — lính Bộ Xương của Necromancer, người dùng 2026-10-16: "mặc giáp sao biết là skeleton"):
  //  khoét trực tiếp trên ảnh mảnh (trước khi viền) → viền sel-out tự bao quanh từng khe, nhìn xuyên được:
  //   · thân: lồng ngực = các xương sườn ngang cách nhau 1 khe + cột sống giữa; bụng rỗng chỉ còn cột sống; khung chậu giữ nguyên
  //   · tay / chân: bào mỏng 1 px mỗi bên → ống xương mảnh
  // ---------------------------------------------------------------
  function boneStamp(part, buf, cell, M, B) {
    const W = cell.w, H = cell.h, isSkin = a => buf.g[a] === GI.skin;
    const proj = p => { const v = mv(M, p); return { x: cell.px + v[0] * PPU, y: cell.py - v[1] * PPU }; };
    if (part.kind === 'torso') {
      const T = B.torsoH, spine = proj([0, T * 0.5, 0]), sx = p => Math.abs(p - spine.x) <= 0.9;
      const yRibTop = proj([0, T * 0.88, 0]).y, yRibBot = proj([0, T * 0.42, 0]).y, yPelvis = proj([0, T * 0.14, 0]).y;
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const a = j * W + i; if (!isSkin(a)) continue;
        if (j > yRibTop && j < yRibBot) {                                       // lồng ngực: khe giữa các xương sườn
          if (!sx(i) && (Math.round(j - yRibTop) % 3 === 1)) buf.g[a] = -1;
          else if (!sx(i) && Math.round(j - yRibTop) % 3 === 2) buf.t[a] = Math.min(4, buf.t[a] + 1);   // mép dưới xương sườn tối hơn
        } else if (j >= yRibBot && j < yPelvis - 1) { if (!sx(i)) buf.g[a] = -1; }   // bụng rỗng: chỉ cột sống
        if (buf.g[a] >= 0 && sx(i) && j > yRibTop && j < yPelvis && j % 2 === 0) buf.t[a] = Math.min(4, buf.t[a] + 1);   // đốt sống
      }
      return;
    }
    if (['upperArm', 'foreArm', 'thigh', 'shin'].includes(part.kind)) for (let pass = 0; pass < (part.kind === 'thigh' || part.kind === 'shin' ? 2 : 1); pass++) {   // chân bào 2 lần (to hơn tay)
      const cut = [];
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const a = j * W + i; if (!isSkin(a)) continue;
        let edge = 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i + dx, y = j + dy; if (x < 0 || y < 0 || x >= W || y >= H || buf.g[y * W + x] < 0) edge++; }
        if (edge && edge < 3) cut.push(a);                                       // bào 1 px viền (giữ đầu mút: khớp không hở)
      }
      for (const a of cut) buf.g[a] = -1;
    }
  }
  function build(opts) {
    const { parts, B } = buildParts(opts);
    const atlas = rasterAtlas(parts, (part, buf, cell, M) => { if (part.face) faceStamps(part, buf, cell, M, opts, B); if (opts.skeleton) boneStamp(part, buf, cell, M, B); });
    atlas.dims = B;
    return atlas;
  }
  // atlas đồ vật: vũ khí (để nằm dưới đất / biểu tượng) + slime 3 tâm trạng
  // ---------------------------------------------------------------
  //  LINH THÚ (Triệu Hồi Sư, người dùng 2026-10-17: "phải có rig tử tế, đồng bộ art với game"):
  //  dựng bằng CÙNG bộ khối 3D + raster 8 hướng + bảng màu / sel-out như slime và nhân vật. Mỗi KHUNG hoạt ảnh là một mảnh
  //  (chân / cánh / đuôi đặt ở tư thế khác nhau), trò chơi đổi khung theo quãng chạy / thời gian (terrain.html creatureBody).
  //  Nhóm màu: slime = thân (đổi màu riêng từng loài qua colors.slime) · hair = phần phụ (bờm, rêu, vây, lông đuôi) · gem = mắt phát sáng,
  //  ấn rune, mỏ · eye / inner = chi tiết tối. tag 'dark' = luôn tông tối nhất · 'glow' = luôn tông sáng nhất.
  //  Hướng mặt +z (như slime). Đơn vị: đv thế giới (32 px / đv).
  // ---------------------------------------------------------------
  function creatureParts() {
    const out = [];
    const decal = (p, n, pr) => (pr.tag === 'dark' ? { t: 4 } : pr.tag === 'glow' ? { t: 0 } : null);
    const push = (name, prims) => out.push({ name, bone: null, kind: 'creature', prims, decal, pivot: [0, 0, 0] });
    // chân xoay quanh khớp hông: tâm đoạn chân dời theo góc a (rad, + = đá ra trước)
    const leg = (x, hipY, z, len, w, a, g = 'slime') => E([x, hipY - Math.cos(a) * len / 2, z + Math.sin(a) * len / 2], [w, len / 2, w], g, { tag: g, rot: [a, 0, 0] });
    // ---------- SÓI LINH: thân hồn lam nhạt, bờm trắng, mắt vàng phát sáng ----------
    const wolf = (ph, bite) => {
      const s = Math.sin(ph), c = Math.cos(ph), A = 0.55;
      const headY = bite ? 0.5 : 0.62, headZ = bite ? 0.5 : 0.43;
      const P = [
        E([0, 0.42, -0.04], [0.16, 0.15, 0.33], 'slime'),                                            // thân
        E([0, 0.46, 0.2], [0.18, 0.19, 0.17], 'hair'),                                               // bờm ngực
        E([0, headY, headZ], [0.13, 0.12, 0.13], 'slime'),                                            // đầu
        E([0, headY - 0.05, headZ + 0.14], [0.065, 0.055, 0.09], 'slime'),                           // mõm
        E([0, headY - 0.03, headZ + 0.235], [0.025, 0.02, 0.018], 'eye', { tag: 'dark' }),          // mũi
        ...[-1, 1].map(sx => E([sx * 0.075, headY + 0.13, headZ - 0.02], [0.035, 0.07, 0.028], 'slime', { rot: [-0.2, 0, -sx * 0.2] })),   // tai
        ...[-1, 1].map(sx => E([sx * 0.065, headY + 0.03, headZ + 0.105], [0.022, 0.018, 0.014], 'gem', { tag: 'glow' })),               // mắt
        E([0, 0.56, -0.42], [0.05, 0.05, 0.15], 'hair', { rot: [-0.7 + s * 0.15, 0, 0] }),          // đuôi vểnh
        leg(-0.09, 0.32, 0.2, 0.32, 0.045, A * s), leg(0.09, 0.32, 0.2, 0.32, 0.045, -A * s),          // chân trước
        leg(-0.09, 0.32, -0.25, 0.32, 0.05, -A * c), leg(0.09, 0.32, -0.25, 0.32, 0.05, A * c),         // chân sau
      ];
      if (bite) P.push(E([0, headY - 0.11, headZ + 0.12], [0.055, 0.025, 0.08], 'slime', { rot: [0.5, 0, 0] }), E([0, headY - 0.07, headZ + 0.16], [0.04, 0.02, 0.05], 'inner', { tag: 'dark' }));   // hàm há
      return P;
    };
    for (let f = 0; f < 4; f++) push('wolf_run' + f, wolf(f * Math.PI / 2, false));
    push('wolf_idle', wolf(0.3, false)); push('wolf_bite', wolf(0.8, true));
    // ---------- THẠCH NHÂN: khối đá bo góc, rêu phủ vai + đỉnh đầu, mắt + ấn rune phát sáng ----------
    const golem = (w, slam) => {
      const armY = slam === 1 ? 1.62 : slam === 2 ? 0.6 : 1.0, fistY = slam === 1 ? 2.02 : slam === 2 ? 0.22 : 0.62, fistZ = slam ? 0.28 : 0.06;
      const P = [
        E([0, 1.02, 0], [0.42, 0.38, 0.3], 'slime', { box: 0.09 }),                                  // thân
        E([0, 0.62, 0], [0.32, 0.12, 0.24], 'slime', { box: 0.06 }),                                 // hông
        E([0, 1.52, 0.04], [0.2, 0.17, 0.18], 'slime', { box: 0.06 }),                               // đầu
        E([0, 1.69, 0.04], [0.17, 0.035, 0.15], 'hair'),                                              // rêu đỉnh đầu
        ...[-1, 1].map(sx => E([sx * 0.4, 1.38, 0], [0.16, 0.05, 0.16], 'hair')),                    // rêu vai
        ...[-1, 1].map(sx => E([sx * 0.08, 1.54, 0.215], [0.045, 0.028, 0.02], 'gem', { tag: 'glow' })),   // mắt
        E([0, 1.06, 0.3], [0.1, 0.1, 0.025], 'gem', { tag: 'glow', rot: [0, 0, Math.PI / 4] }),      // ấn rune
        ...[-1, 1].map(sx => E([sx * 0.58, armY, slam ? 0.12 : 0], [0.13, 0.28, 0.14], 'slime', { box: 0.05, rot: [slam === 1 ? -2.6 : slam === 2 ? 0.9 : sx * w * 0.35, 0, 0] })),   // tay
        ...[-1, 1].map(sx => E([sx * 0.6, fistY, fistZ + (slam ? 0 : sx * w * 0.12)], [0.17, 0.15, 0.17], 'slime', { box: 0.06 })),   // nắm đấm
        ...[-1, 1].map(sx => E([sx * 0.2, 0.32, sx * w * 0.12], [0.15, 0.32, 0.16], 'slime', { box: 0.05, rot: [sx * w * 0.25, 0, 0] })),   // chân
      ];
      return P;
    };
    push('golem_walk0', golem(1, 0)); push('golem_walk1', golem(-1, 0)); push('golem_idle', golem(0, 0)); push('golem_raise', golem(0, 1)); push('golem_slam', golem(0, 2));
    // ---------- PHƯỢNG HOÀNG LỬA: thân lửa cam, cánh xoè (vỗ lên / ngang / xuống), mào + đuôi 3 dải lông dài ----------
    const phoenix = (wa, open) => {
      const P = [
        E([0, 0, -0.02], [0.14, 0.13, 0.24], 'slime'),                                               // thân
        E([0, 0.04, 0.13], [0.13, 0.13, 0.13], 'slime'),                                              // ngực
        E([0, 0.17, open ? 0.31 : 0.27], [0.09, 0.09, 0.1], 'slime'),                                // đầu
        E([0, 0.15, open ? 0.42 : 0.38], [0.03, 0.026, 0.065], 'gem'),                               // mỏ
        ...[-1, 1].map(sx => E([sx * 0.05, 0.2, open ? 0.37 : 0.33], [0.018, 0.018, 0.012], 'eye', { tag: 'dark' })),   // mắt
        E([0, 0.29, open ? 0.25 : 0.21], [0.022, 0.08, 0.06], 'hair', { rot: [-0.7, 0, 0] }), E([0, 0.27, open ? 0.18 : 0.14], [0.02, 0.06, 0.05], 'hair', { rot: [-0.9, 0, 0] }),   // mào
        ...[-1, 1].map(sx => E([sx * 0.32 * Math.cos(wa), 0.05 + 0.32 * Math.sin(wa), -0.02], [0.3, 0.025, 0.14], 'slime', { rot: [0, 0, sx * wa] })),   // cánh trong
        ...[-1, 1].map(sx => E([sx * 0.58 * Math.cos(wa * 1.2), 0.05 + 0.58 * Math.sin(wa * 1.2), -0.06], [0.14, 0.02, 0.1], 'hair', { rot: [0, 0, sx * wa * 1.2] })),   // lông đầu cánh
        ...[-1, 0, 1].map(i => E([i * 0.07, -0.03 - Math.abs(i) * 0.02, -0.42], [0.035, 0.018, 0.22], i ? 'hair' : 'gem', { rot: [0.25, i * 0.3, 0] })),   // đuôi 3 dải
        ...[-1, 1].map(sx => E([sx * 0.05, -0.15, 0.02], [0.015, 0.05, 0.015], 'eye', { tag: 'dark' })),                 // chân co
      ];
      return P;
    };
    push('phx_fly0', phoenix(0.75, false)); push('phx_fly1', phoenix(0.1, false)); push('phx_fly2', phoenix(-0.45, false)); push('phx_shoot', phoenix(0.4, true));
    // ---------- CỰ THÚ CÁ: thân lam bầu, bụng kem, vây xẫm, đuôi quẫy, mắt to ----------
    const fish = (tw, open) => {
      const P = [
        E([0, 0, -0.02], [0.22, 0.24, 0.44], 'slime'),                                               // thân
        E([0, 0.02, 0.28], [0.21, 0.22, 0.22], 'slime'),                                             // đầu
        E([0, -0.09, 0.06], [0.16, 0.14, 0.34], 'cloth1'),                                           // bụng
        E([0, 0.27, -0.04], [0.025, 0.12, 0.16], 'hair', { rot: [0.35, 0, 0] }),                     // vây lưng
        ...[-1, 1].map(sx => E([sx * 0.22, -0.1, 0.12], [0.12, 0.025, 0.07], 'hair', { rot: [0, sx * 0.4, -sx * 0.5] })),   // vây ngực
        E([Math.sin(tw) * 0.12, 0, -0.52], [0.025, 0.2, 0.12], 'hair', { rot: [0, tw, 0] }),        // đuôi
        E([Math.sin(tw) * 0.05, 0, -0.42], [0.06, 0.09, 0.08], 'slime'),                              // cuống đuôi
        ...[-1, 1].map(sx => E([sx * 0.165, 0.08, 0.37], [0.05, 0.05, 0.045], 'white')),             // lòng trắng mắt
        ...[-1, 1].map(sx => E([sx * 0.19, 0.08, 0.4], [0.025, 0.03, 0.022], 'eye', { tag: 'dark' })),   // con ngươi
        E([0, -0.05, 0.49], [open ? 0.09 : 0.07, open ? 0.06 : 0.022, 0.03], 'inner', { tag: 'dark' }),   // miệng
      ];
      return P;
    };
    push('fish_swim0', fish(-0.5, false)); push('fish_swim1', fish(0, false)); push('fish_swim2', fish(0.5, false)); push('fish_spit', fish(0.2, true));
    return out;
  }
  function buildProps() {
    const parts = Object.entries(WEAPONS).map(([name, W]) => ({ name, kind: 'weapon', prims: W.prims(), decal: W.decal, pivot: [0, 0, 0], len: W.len }));
    parts.push(...slimeParts());
    parts.push(...creatureParts());                              // linh thú Triệu Hồi Sư
    return rasterAtlas(parts, (part, buf, cell, M) => { if (part.kind === 'slime') slimeFace(part, buf, cell, M); });
  }

  // vẽ atlas ra canvas để xem trước (áp bảng màu)
  function preview(atlas, pal, scale = 2) {
    const cv = document.createElement('canvas');
    cv.width = atlas.atlasW * scale; cv.height = atlas.atlasH * scale;
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(atlas.atlasW, atlas.atlasH);
    for (let Y = 0; Y < atlas.atlasH; Y++) for (let X = 0; X < atlas.atlasW; X++) {
      const o = ((atlas.atlasH - 1 - Y) * atlas.atlasW + X) * 4, d = (Y * atlas.atlasW + X) * 4;
      if (!atlas.data[o + 3]) continue;
      const p = (atlas.data[o] * 5 + atlas.data[o + 1]) * 4;
      img.data.set([pal[p], pal[p + 1], pal[p + 2], 255], d);
    }
    const tmp = document.createElement('canvas'); tmp.width = atlas.atlasW; tmp.height = atlas.atlasH;
    tmp.getContext('2d').putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tmp, 0, 0, cv.width, cv.height);
    return cv;
  }

  const OPTIONS = {
    body: { child: 'Trẻ em', male: 'Nam', female: 'Nữ' },          // (giant: chỉ dùng cho trùm, không hiện trong bảng chọn)
    ears: { human: 'Người', halfElf: 'Bán elf', elf: 'Elf', elfLong: 'Elf cổ', goblin: 'Goblin', fin: 'Người cá', cat: 'Mèo', fox: 'Cáo', wolf: 'Sói', fennec: 'Cáo sa mạc', bear: 'Gấu', rabbit: 'Thỏ', mouse: 'Chuột', dog: 'Chó', sheep: 'Cừu' },
    hair: Object.fromEntries(HAIR_IDS.map(id => [id, HAIRSTYLES[id].label])),
    eyes: { anime: 'To tròn', round: 'Tròn xoe', sharp: 'Sắc lẹm', droopy: 'Hiền', sleepy: 'Lim dim', happy: 'Cười híp', cat: 'Mắt mèo', dot: 'Chấm' },
    beard: { none: 'Không', stubble: 'Lún phún', mustache: 'Ria mép', goatee: 'Râu dê', vandyke: 'Ria + râu dê', full: 'Quai nón', long: 'Râu dài', braided: 'Râu tết' },
  };
  window.HD2DCharGen = { PPU, ANGLES, PITCH, TILTS, GROUPS, PRESETS, OPTIONS, HAIRSTYLES, HAIR_FAMILY, HAIR_ALIAS, resolveHair, EYES, WEAPONS, OUTFIT_GEAR, LOOK_ORDER, build, buildProps, palette, preview };
})();
