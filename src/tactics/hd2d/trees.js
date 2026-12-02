// Chép nguyên từ 100-Dungeons/hd2d/trees.js (2026-12-02), không sửa.
// =====================================================================
//  trees.js — cây kiểu HD-2D (Octopath Traveler)
//
//  Một cây = thân + cành 3D thật (ống low-poly, texture vỏ pixel 32 px/đv,
//  rễ loe ở gốc) + tán lá gồm hàng trăm THẺ LÁ pixel art quay về camera,
//  xếp trên mặt nhiều chùm lá hình cầu (hoặc các tầng hình nón với cây thông).
//
//  Cách làm cho tán có KHỐI mà vẫn là pixel art (giống Octopath):
//    - mỗi thẻ lá mang một pháp tuyến "giả" = hướng từ tâm chùm ra ngoài
//      → ánh sáng mặt trời thật của scene đánh sáng phía trên-trái, tối phía dưới
//    - thêm độ che khuất (AO): thẻ ở lõi tán và mặt dưới tối hơn
//    - thẻ lá nhận bóng (cành/chùm phía trên che chùm phía dưới) và đổ bóng
//      lốm đốm xuống đất (alpha test)
//    - gió: thẻ đung đưa, càng lên cao càng mạnh, có cơn gió giật
//  Texture thẻ lá lưu CHỈ SỐ sắc độ (0–4) → shader tra bảng màu của loài cây
//  → cùng texture cho cây xanh / cây thu / … (đổi bảng màu là xong).
//
//  Dữ liệu tách riêng: TREE_TYPES (loài cây). Danh sách cây trong scene do
//  trang HTML truyền vào.
//
//  API: HD2DTrees.create(THREE, { scene, uTime }) → forest
//       forest.add({ type, x, y, z, seed, scale })
//       forest.build()                    dựng lưới sau khi add xong
//       forest.update(camera, focus)      gọi mỗi khung (hướng thẻ lá; cây che điểm focus thì mờ dither)
//       forest.colliders                  [{x, z, r}] để chặn va chạm thân cây (r = 0: cây đã đổ)
//       forest.trees                      [{type, x, y, z, h, trunkR}] theo đúng thứ tự colliders
//       forest.setFall(i, { px, py, pz, angle, ax, az, sink, noLeaves })   xoay / lún riêng cây thứ i (chặt cây đổ); noLeaves = ẩn hết lá
//  Cây được gộp theo loài thành vài lưới lớn; mỗi đỉnh / thẻ lá mang chỉ số cây aTree, shader đọc trạng thái
//  từng cây trong texture tFall (2 hàng × số cây) → đổ riêng từng cây mà không tách lưới (cả bóng đổ).
// =====================================================================
(function () {
  const PPU = 32;
  const CARD_PX = 32;                       // (cũ) thẻ lá pixel 32×32
  const FROND_PX = 72;                      // tấm lá thông: nét hơn (người dùng chốt bản tree19 + tăng độ phân giải)
  const LEAF_PX = 48;                       // thẻ lá 48×48 px = 1 đơn vị (người dùng chốt: nét hơn bản 32 px, hình sạch không nhiễu, NHƯNG vẫn phải là pixel art — 96 px mịn bị chê "quá real")
  const VARIANTS = 6;                       // số mẫu thẻ lá mỗi kiểu lá

  // ---------------------------------------------------------------
  //  Loài cây (dữ liệu)
  // ---------------------------------------------------------------
  const TREE_TYPES = {
    oak: {                                  // cây lá rộng, tán tròn nhiều chùm
      leaf: 'broad', size: 1.8,               // cỡ loài (người dùng chốt: cây lá rộng ×1.8)
      leafPal: ['#cfe58a', '#8cc152', '#579a3e', '#336a32', '#1a3b24'],
      barkPal: ['#a98866', '#7c5e44', '#56402f', '#3a2a20', '#1f160f'],
      trunkH: 2.3, trunkR: 0.24, branches: 4, crownY: 3.7, crownR: 2.1, clumpR: [1.05, 1.45], clumps: 7,
    },
    autumn: {                               // cây phong mùa thu
      leaf: 'broad', size: 1.8,
      leafPal: ['#ffd98a', '#f39a3e', '#cf5b2c', '#8e3122', '#4a1716'],
      barkPal: ['#a08470', '#76594a', '#523c33', '#382822', '#1e1512'],
      trunkH: 2.1, trunkR: 0.21, branches: 3, crownY: 3.4, crownR: 1.8, clumpR: [0.95, 1.3], clumps: 6,
    },
    pine: {                                 // thông: các tầng tán hình nón
      leaf: 'frond', size: 1.5,               // thông ×1.5; tầng "váy" lá rủ (tấm 3D thật xoè quanh thân), xem frondCard / genTree
      leafPal: ['#b4dc6e', '#64a844', '#2f7a34', '#1a5228', '#0a2a14'],   // xanh lá đậm (người dùng: xanh hơn, sậm hơn)
      barkPal: ['#d8945e', '#b06a3e', '#844a2e', '#5a3022', '#2e1812'],
      trunkH: 8.2, trunkR: 0.2, tiers: 13, crownStart: 0.5, baseR: 1.75, topR: 0.22,
    },
    // (Tactics Fantasy) các loài đổi màu cho 30 sân đấu: cùng dáng oak / pine, khác bảng màu
    sakura: { leaf: 'broad', size: 1.8, leafPal: ['#fff0f6', '#ffc4dc', '#f08ab4', '#b85a86', '#5a2440'], barkPal: ['#a98866', '#7c5e44', '#56402f', '#3a2a20', '#1f160f'], trunkH: 2.3, trunkR: 0.24, branches: 4, crownY: 3.7, crownR: 2.1, clumpR: [1.05, 1.45], clumps: 7 },
    snowpine: { leaf: 'frond', size: 1.5, leafPal: ['#ffffff', '#dce8f0', '#9ab8c8', '#4e6e80', '#1e3040'], barkPal: ['#d8945e', '#b06a3e', '#844a2e', '#5a3022', '#2e1812'], trunkH: 8.2, trunkR: 0.2, tiers: 13, crownStart: 0.5, baseR: 1.75, topR: 0.22 },
    frost: { leaf: 'broad', size: 1.8, leafPal: ['#f4fcff', '#bfe6f8', '#7ab8e0', '#4078a8', '#1a3456'], barkPal: ['#9a9aa8', '#74747e', '#52525a', '#36363c', '#1c1c20'], trunkH: 2.3, trunkR: 0.24, branches: 4, crownY: 3.7, crownR: 2.1, clumpR: [1.05, 1.45], clumps: 7 },
    golden: { leaf: 'broad', size: 1.8, leafPal: ['#fff6b0', '#ffd84a', '#d8a020', '#946414', '#4a300a'], barkPal: ['#a98866', '#7c5e44', '#56402f', '#3a2a20', '#1f160f'], trunkH: 2.3, trunkR: 0.24, branches: 4, crownY: 3.7, crownR: 2.1, clumpR: [1.05, 1.45], clumps: 7 },
    crimson: { leaf: 'broad', size: 1.8, leafPal: ['#ffb0a0', '#f05a48', '#b82a30', '#781826', '#3a0a14'], barkPal: ['#a98866', '#7c5e44', '#56402f', '#3a2a20', '#1f160f'], trunkH: 2.3, trunkR: 0.24, branches: 4, crownY: 3.7, crownR: 2.1, clumpR: [1.05, 1.45], clumps: 7 },
    dusk: { leaf: 'broad', size: 1.8, leafPal: ['#e8c8ff', '#b488f0', '#7a52c0', '#4a2e84', '#221440'], barkPal: ['#9a9aa8', '#74747e', '#52525a', '#36363c', '#1c1c20'], trunkH: 2.3, trunkR: 0.24, branches: 4, crownY: 3.7, crownR: 2.1, clumpR: [1.05, 1.45], clumps: 7 },
    jade: { leaf: 'broad', size: 1.8, leafPal: ['#d0fff0', '#6ae0c0', '#2aa88e', '#14705e', '#063830'], barkPal: ['#a98866', '#7c5e44', '#56402f', '#3a2a20', '#1f160f'], trunkH: 2.3, trunkR: 0.24, branches: 4, crownY: 3.7, crownR: 2.1, clumpR: [1.05, 1.45], clumps: 7 },
    dead: { leaf: 'broad', size: 1.8, leafPal: ['#a8a090', '#7a7264', '#56504a', '#3a3632', '#1c1a18'], barkPal: ['#9a9aa8', '#74747e', '#52525a', '#36363c', '#1c1c20'], trunkH: 2.6, trunkR: 0.22, branches: 5, crownY: 3.6, crownR: 1.6, clumpR: [0.6, 0.9], clumps: 4 },
    darkpine: { leaf: 'frond', size: 1.5, leafPal: ['#6a8a7a', '#3e6252', '#244236', '#122a20', '#061410'], barkPal: ['#d8945e', '#b06a3e', '#844a2e', '#5a3022', '#2e1812'], trunkH: 8.2, trunkR: 0.2, tiers: 13, crownStart: 0.5, baseR: 1.75, topR: 0.22 },
  };

  // ---------------------------------------------------------------
  //  Tiện ích
  // ---------------------------------------------------------------
  function rng(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // ---------------------------------------------------------------
  //  Texture thẻ lá: chỉ số sắc độ 0 (sáng) … 3 (tối), 4 = viền
  //  Vẽ từng chiếc lá nhỏ (elip nhọn) toả ra từ tâm chùm; lá phía trên-trái
  //  sáng hơn, mép trên mỗi lá có pixel sáng, chỗ lá chồng lá có đường tách tối,
  //  ngoài cùng là viền tối (sel-out).
  // ---------------------------------------------------------------
  // tấm lá thông ("frond"): hình quạt hẹp ở gốc (sát thân) xoè dần ra ngoài, nửa ngoài tách thành
  // các TUA dài ngắn lởm chởm; sống giữa sáng, mép trái mỗi tua sáng, khe giữa tua tối; ngoài sáng hơn trong
  function frondCard(seed) {
    const N = CARD_PX, R = rng(seed * 4099 + 3);
    const tone = new Int8Array(N * N).fill(-1);
    const strips = 7 + Math.floor(R() * 3), cutLen = [];
    for (let i = 0; i < strips; i++) cutLen.push(N - 1 - Math.floor(R() * (i % 2 ? 9 : 5)));
    for (let y = 0; y < N; y++) {
      const v = y / (N - 1), hw = 2 + 13.5 * Math.pow(v, 0.75);
      for (let x = 0; x < N; x++) {
        const u = (x + 0.5 - 16) / hw;
        if (Math.abs(u) > 1) continue;
        const si = Math.min(strips - 1, Math.floor((u + 1) / 2 * strips)), su = (u + 1) / 2 * strips - si;   // vị trí trong tua
        if (y > cutLen[si]) continue;
        if (v > 0.42 && (su < 0.14 || su > 0.9)) continue;                     // khe giữa các tua
        let t = v < 0.3 ? 3 : v < 0.62 ? 2 : 1;
        if (v > 0.42 && su < 0.32) t -= 1;                                       // mép trái tua đón sáng
        if (v > 0.42 && su > 0.74) t += 1;
        if (Math.abs(u) < 0.08 && v < 0.8) t = Math.max(0, t - 1);               // sống giữa
        if (y >= cutLen[si] - 1 && R() < 0.5) t = Math.max(0, t - 1);            // đầu tua sáng
        tone[y * N + x] = Math.max(0, Math.min(3, t));
      }
    }
    const out = tone.slice();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (tone[y * N + x] >= 0) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = x + dx, yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < N && yy < N && tone[yy * N + xx] >= 0) { out[y * N + x] = 4; break; }
      }
    }
    return out;
  }
  function leafCard(kind, seed) {
    if (kind === 'frond') return frondCard(seed);
    const N = CARD_PX, R = rng(seed * 977 + (kind === 'needle' ? 31 : 7));
    const tone = new Int8Array(N * N).fill(-1), id = new Int16Array(N * N).fill(-1);
    const L = [-0.62, -0.78];                          // hướng sáng trên ảnh (trái-trên)
    const leaves = [];
    if (kind === 'broad') {
      const n = 26 + Math.floor(R() * 8);
      for (let i = 0; i < n; i++) {
        const a = R() * Math.PI * 2, d = Math.sqrt(R()) * 11.5;
        leaves.push({ grp: i, x: 16 + Math.cos(a) * d, y: 16.5 + Math.sin(a) * d * 0.92, ang: a + (R() - 0.5) * 0.9, len: 3.4 + R() * 1.6, wid: 1.6 + R() * 0.6 });
      }
      // lá ở dưới vẽ trước, lá phía trên-trái vẽ sau (nằm trên)
      leaves.sort((p, q) => (p.x * L[0] + p.y * L[1]) - (q.x * L[0] + q.y * L[1]));
    } else {
      // chùm cành thông nhìn ngang: một cành chính nằm ngang hơi cong xuống, các nhánh con toả hai bên,
      // kim mọc xiên xuống-ra ngoài → khối DẸT nằm ngang (xếp thành tầng trên cây), mép rủ nhẹ
      const sprays = 3 + Math.floor(R() * 2);
      for (let i = 0; i < sprays; i++) {
        const cy = 12 + i * 3.2 + R() * 1.5, x0 = 3 + R() * 3, x1 = 29 - R() * 3;
        for (let k = 0; k <= 9; k++) {
          const t = k / 9, x = x0 + (x1 - x0) * t, y = cy + 3.2 * (2 * t - 1) * (2 * t - 1) - 1.2 + i * 0.4;   // cong võng
          leaves.push({ grp: i, x, y, ang: 0.1 * (t - 0.5), len: 1.6, wid: 0.75, twig: true });
          for (const sd of [-1, 1]) {
            const a = Math.PI / 2 + sd * (0.75 + R() * 0.3) - (t - 0.5) * 0.6;          // xiên xuống, ra ngoài
            leaves.push({ grp: i, x: x + Math.cos(a) * 2.2, y: y + Math.sin(a) * 2.0 - (sd < 0 ? 2.6 : 0), ang: a, len: 2.4 - Math.abs(t - 0.5) * 1.4, wid: 0.7 });
          }
        }
      }
    }
    leaves.forEach((lf, li) => {
      const c = Math.cos(lf.ang), s = Math.sin(lf.ang);
      const lit = (lf.x - 16) * L[0] + (lf.y - 16) * L[1];     // >0: phía đón sáng
      const base = lf.twig ? 3 : lit > 4 ? 1 : lit > -3 ? 1 + (kind === 'broad' && R() < 0.5 ? 1 : 0) : 2;
      for (let y = Math.floor(lf.y - lf.len - 2); y <= lf.y + lf.len + 2; y++) for (let x = Math.floor(lf.x - lf.len - 2); x <= lf.x + lf.len + 2; x++) {
        if (x < 1 || y < 1 || x >= N - 1 || y >= N - 1) continue;
        const dx = x + 0.5 - lf.x, dy = y + 0.5 - lf.y;
        const u = dx * c + dy * s, v = -dx * s + dy * c;            // u dọc lá, v ngang lá
        const w = lf.wid * (1 - Math.pow(Math.abs(u) / lf.len, 1.6)); // lá nhọn hai đầu
        if (Math.abs(u) > lf.len || Math.abs(v) > w) continue;
        const k = y * N + x;
        // mép lá về phía sáng: sáng hơn; mép về phía tối: tối hơn
        const edge = (v * (-s * L[0] + c * L[1]) > 0) ? -1 : 1;
        let t = base + (Math.abs(v) > w - 0.9 ? edge : 0);
        tone[k] = clamp(t, 0, 3); id[k] = lf.grp;
      }
    });
    // đường tách: pixel nằm cạnh một lá khác vẽ đè lên (ở trên) → tối đi
    const out = tone.slice();
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
      const k = y * N + x;
      if (tone[k] < 0) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const j = (y + dy) * N + x + dx;
        if (id[j] > id[k] && tone[j] >= 0 && R() < 0.85) { out[k] = Math.min(3, tone[k] + 1); break; }
      }
    }
    // viền ngoài tối (sel-out, sắc độ 4)
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const k = y * N + x;
      if (tone[k] >= 0) continue;
      let near = false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = x + dx, yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < N && yy < N && tone[yy * N + xx] >= 0) near = true;
      }
      if (near) out[k] = 4;
    }
    return out;
  }
  // ---------------------------------------------------------------
  //  Lá HD (96 px): mỗi chiếc lá là hình trứng nhọn có cuống, sống lá, gân phụ mờ, mặt lá cong
  //  (nửa đón sáng sáng hơn), mép tối nhẹ; lá chồng lá đổ bóng mềm xuống lá dưới; sắc độ LIÊN TỤC
  //  → shader nội suy mượt giữa 4 màu của loài cây (không bậc thang, không rỗ)
  // ---------------------------------------------------------------
  const LX = -0.62, LY = -0.78;                               // hướng sáng trên ảnh (trên-trái)
  function broadCardHD(seed) {
    const N = LEAF_PX, R = rng(seed * 977 + 7), S = N / 32;
    const shade = new Float32Array(N * N).fill(-1), id = new Int16Array(N * N).fill(-1);
    const leaves = [];
    const n = 30 + Math.floor(R() * 8);
    for (let i = 0; i < n; i++) {
      const a = R() * Math.PI * 2, d = Math.sqrt(R()) * 11.5 * S;
      leaves.push({ x: N / 2 + Math.cos(a) * d, y: N / 2 + 0.5 * S + Math.sin(a) * d * 0.92, ang: a + (R() - 0.5) * 1.0, len: (3.6 + R() * 1.8) * S, wid: (1.75 + R() * 0.6) * S, tone: R() });
    }
    leaves.sort((p, q) => (p.x * LX + p.y * LY) - (q.x * LX + q.y * LY));        // lá phía sáng nằm trên
    leaves.forEach((lf, li) => {
      const c = Math.cos(lf.ang), sn = Math.sin(lf.ang);
      const lit = ((lf.x - N / 2) * LX + (lf.y - N / 2) * LY) / (12 * S);        // -1..1: vị trí trong chùm
      const base = 0.5 - 0.3 * lit + (lf.tone - 0.5) * 0.12;
      const sideN = -sn * LX + c * LY;                                          // nửa nào của lá đón sáng
      const ext = lf.len + 2;
      for (let y = Math.max(0, Math.floor(lf.y - ext)); y <= Math.min(N - 1, lf.y + ext); y++)
        for (let x = Math.max(0, Math.floor(lf.x - ext)); x <= Math.min(N - 1, lf.x + ext); x++) {
          const dx = x + 0.5 - lf.x, dy = y + 0.5 - lf.y;
          const u = (dx * c + dy * sn) / lf.len, v = (-dx * sn + dy * c);        // u -1 (cuống) .. 1 (chóp)
          if (Math.abs(u) > 1) continue;
          const w = lf.wid * Math.pow(1 - u * u, 0.62) * (1 + 0.28 * (-u));       // hình trứng: rộng gần cuống, nhọn chóp
          if (Math.abs(v) > w) continue;
          const vn = v / w;                                                      // -1..1 ngang lá
          let t = base;
          t -= 0.16 * vn * Math.sign(sideN || 1);                                // nửa đón sáng
          t += 0.1 * vn * vn;                                                    // mặt lá cong: mép tối
          t += 0.12 * (-u > 0.4 ? (-u - 0.4) : 0);                               // gần cuống khuất hơn
          if (Math.abs(vn) < 0.09 && u > -0.85 && u < 0.85) t -= 0.13;           // sống lá sáng
          const vein = Math.abs(Math.sin((u * 4.2 - Math.abs(vn) * 1.6) * Math.PI));   // gân phụ xiên
          if (vein < 0.12 && Math.abs(vn) > 0.15 && Math.abs(vn) < 0.85) t += 0.06;
          if (Math.abs(vn) > 0.86) t += 0.12;                                    // viền lá
          const k = y * N + x;
          shade[k] = Math.max(0, Math.min(1, t)); id[k] = li;
        }
    });
    // bóng mềm: điểm mà phía nguồn sáng (lệch 2–4 px) là một lá nằm trên → tối đi
    const out = shade.slice();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const k = y * N + x; if (shade[k] < 0) continue;
      let occ = 0;
      for (const d of [2, 3.5, 5]) {
        const xx = Math.round(x + LX * d * S / 3), yy = Math.round(y + LY * d * S / 3);
        if (xx >= 0 && yy >= 0 && xx < N && yy < N && id[yy * N + xx] > id[k]) occ += 1;
      }
      out[k] = Math.min(1, shade[k] + occ * 0.09);
    }
    return withRim(out, N);
  }
  // tấm lá thông HD: quạt hẹp ở gốc → nửa ngoài tách thành tua; mỗi tua có sống giữa và KIM LÁ mảnh
  // xiên xuống hai bên (nét sáng / tối xen kẽ), đầu tua sáng; gốc tấm khuất tối
  // cành thông kiểu lông chim (bản người dùng chốt, ảnh tree19): cành chính từ gốc (hàng 0, sát thân) ra đầu,
  // các nhánh con xiên ra hai bên về phía đầu = MẢNG LIỀN thuôn nhọn, mép răng cưa đều (kim lá), mép trên đón sáng,
  // đầu nhánh sáng; nhánh dưới chồng lên nhánh trên. Độ phân giải riêng FROND_PX (nét hơn thẻ lá thường)
  function frondCardHD(seed) {
    const N = FROND_PX, S = N / 48, R = rng(seed * 4099 + 3);
    const shade = new Float32Array(N * N).fill(-1);
    const cx = N / 2 + (R() - 0.5) * 4 * S, y0 = 2 * S, y1 = N - 3 * S;
    const ribX = v => cx + Math.sin(v * 2.4 + seed) * 2.2 * S;
    const twigs = [];
    for (let y = y0 + 3 * S; y < y1 - 2 * S; y += (3.4 + R() * 1.2) * S) for (const sd of [-1, 1]) {
      const v = (y - y0) / (y1 - y0), L = N * (0.08 + 0.4 * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.7)), 0.9)) * (0.85 + R() * 0.3);
      const ang = sd * (0.85 + R() * 0.2);
      twigs.push({ x: ribX(v), y, dx: Math.sin(ang), dy: Math.cos(ang), L, v });
    }
    for (const tw of twigs) {
      const ax = Math.atan2(tw.dy, tw.dx), nx = -Math.sin(ax), ny = Math.cos(ax);
      const W = 2.4 * S + tw.L * 0.12;
      for (let yy = Math.floor(Math.min(tw.y, tw.y + tw.dy * tw.L) - W - 1); yy <= Math.max(tw.y, tw.y + tw.dy * tw.L) + W + 1; yy++)
        for (let xx = Math.floor(Math.min(tw.x, tw.x + tw.dx * tw.L) - W - 1); xx <= Math.max(tw.x, tw.x + tw.dx * tw.L) + W + 1; xx++) {
          if (xx < 0 || yy < 0 || xx >= N || yy >= N) continue;
          const px = xx + 0.5 - tw.x, py = yy + 0.5 - tw.y;
          const u = (px * tw.dx + py * tw.dy) / tw.L, w = px * nx + py * ny;
          if (u < 0 || u > 1) continue;
          const hw = W * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, u * 1.15))) * (1 - Math.pow(u, 3));
          const saw = ((u * tw.L * 0.7 / S) % 1) < 0.5 ? 0.6 * S : 0;
          if (Math.abs(w) > hw - saw) continue;
          const up = w * Math.sign(-ny || 1) / Math.max(0.5, hw);
          let t = 0.82 - 0.3 * u - 0.14 * tw.v;
          if (up > 0.35) t -= 0.18; else if (up < -0.45) t += 0.12;
          if (u > 0.82) t -= 0.12;
          shade[yy * N + xx] = Math.max(0, Math.min(1, t));
        }
    }
    for (let y = Math.floor(y0); y < y1; y++) { const v = (y - y0) / (y1 - y0); for (let k = 0; k < Math.round(S); k++) { const x = Math.round(ribX(v)) + k; if (x >= 0 && x < N) shade[y * N + x] = 0.98; } }
    return withRim(shade, N, 2);                      // viền 2 px: tấm lá 3D hay bị nhìn nghiêng / thu nhỏ → viền 1 px mất khi ở xa
  }
  // viền ngoài 1 px (2 = viền, shader tô màu tối nhất)
  // viền ngoài dày w px (2 = viền, shader tô màu tối nhất)
  function withRim(sh, N, w = 1) {
    let cur = sh;
    for (let pass = 0; pass < w; pass++) {
      const out = cur.slice();
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        if (cur[y * N + x] >= 0) continue;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const xx = x + dx, yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < N && yy < N && cur[yy * N + xx] >= 0) { out[y * N + x] = 2; break; }
        }
      }
      cur = out;
    }
    return cur;
  }
  // atlas thẻ lá HD: VARIANTS ô ngang; R = sắc độ 0..255, G = 255 ở viền, A = có/không
  function leafAtlas(kind) {
    const P = kind === 'frond' ? FROND_PX : LEAF_PX, W = P * VARIANTS, H = P, data = new Uint8Array(W * H * 4);
    for (let v = 0; v < VARIANTS; v++) {
      const t = kind === 'frond' ? frondCardHD(v + 1) : broadCardHD(v + 1);
      for (let y = 0; y < H; y++) for (let x = 0; x < P; x++) {
        const s = t[y * P + x];
        if (s < 0) continue;
        const o = ((H - 1 - y) * W + v * P + x) * 4;                // hàng 0 = đáy ảnh
        if (s >= 2) { data[o] = 255; data[o + 1] = 255; } else data[o] = Math.round(s * 255);
        data[o + 3] = 255;
      }
    }
    return { W, H, data };
  }
  // ---------------------------------------------------------------
  //  Texture vỏ cây 32×32 px lặp liền: rãnh dọc lượn sóng, gờ sáng, mắt gỗ
  // ---------------------------------------------------------------
  function barkTile(pal, seed) {
    const N = 32, R = rng(seed), img = new Uint8ClampedArray(N * N * 4);
    const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    const P = pal.map(hex);
    const cracks = [2, 10, 17, 25].map(x => ({ x: x + R() * 3, ph: R() * 6, amp: 0.4 + R() * 0.5 }));
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let t = 2;
      for (const c of cracks) {
        const cx = c.x + Math.sin(y / N * Math.PI * 2 + c.ph) * c.amp + (Math.sin(y * 1.7 + c.ph * 3) > 0.92 ? 1 : 0);
        const d = ((x - cx) % N + N + N / 2) % N - N / 2;           // khoảng cách lặp liền theo x
        if (Math.abs(d) < 0.6) t = 4;
        else if (d > 0.6 && d < 1.6 && t !== 4) t = 3;               // bóng bên phải rãnh
        else if (d < -0.6 && d > -1.8 && t === 2) t = 1;             // gờ sáng bên trái rãnh
      }
      if (t === 2 && R() < 0.06) t = 3;
      if (t === 1 && R() < 0.15) t = 0;
      const k = (y * N + x) * 4, c = P[t];
      img[k] = c[0]; img[k + 1] = c[1]; img[k + 2] = c[2]; img[k + 3] = 255;
    }
    // mắt gỗ
    const kx = 8 + R() * 16, ky = 6 + R() * 20;
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) {
      const d = Math.hypot(x, y * 0.8);
      if (d > 2.4) continue;
      const k = ((Math.floor(ky + y) + N) % N * N + (Math.floor(kx + x) + N) % N) * 4, c = P[d < 1.2 ? 4 : 3];
      img[k] = c[0]; img[k + 1] = c[1]; img[k + 2] = c[2];
    }
    return { N, img };
  }

  // ---------------------------------------------------------------
  //  Ống low-poly dọc một đường gấp khúc (thân, cành), UV 32 px/đv
  // ---------------------------------------------------------------
  function tube(out, pts, radii, seg, flare) {
    const rings = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[Math.min(i + 1, pts.length - 1)], o = pts[Math.max(i - 1, 0)];
      const t = norm3([q[0] - o[0], q[1] - o[1], q[2] - o[2]]);
      const a = Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      const u = norm3(cross3(a, t)), w = cross3(t, u);
      const ring = [];
      for (let k = 0; k <= seg; k++) {
        const ang = k / seg * Math.PI * 2;
        let r = radii[i];
        if (flare && i <= 1) r *= 1 + (i === 0 ? 0.55 : 0.18) * Math.max(0, Math.cos(ang * flare.lobes + flare.ph));   // rễ loe
        const n = [u[0] * Math.cos(ang) + w[0] * Math.sin(ang), u[1] * Math.cos(ang) + w[1] * Math.sin(ang), u[2] * Math.cos(ang) + w[2] * Math.sin(ang)];
        ring.push({ p: [p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r], n, r });
      }
      rings.push(ring);
    }
    let vlen = 0;
    for (let i = 0; i < rings.length - 1; i++) {
      const seglen = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1], pts[i + 1][2] - pts[i][2]);
      const circ = Math.max(1, Math.round(radii[i] * Math.PI * 2 * PPU / 32));   // số ô vỏ cây quanh thân
      for (let k = 0; k < seg; k++) {
        const A = rings[i][k], Bv = rings[i][k + 1], C = rings[i + 1][k + 1], D = rings[i + 1][k];
        const u0 = k / seg * circ, u1 = (k + 1) / seg * circ, v0 = vlen, v1 = vlen + seglen;
        for (const [V, uu, vv] of [[A, u0, v0], [Bv, u1, v0], [C, u1, v1], [A, u0, v0], [C, u1, v1], [D, u0, v1]]) {
          out.pos.push(...V.p); out.nor.push(...V.n); out.uv.push(uu, vv);
        }
      }
      vlen += seglen;
    }
  }
  const norm3 = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  // ---------------------------------------------------------------
  //  Sinh một cây: trả về các đoạn ống + danh sách thẻ lá
  //  thẻ lá: { p: vị trí, n: pháp tuyến giả, s: cỡ, ao: độ sáng (0..1), v: mẫu, ph: pha gió }
  // ---------------------------------------------------------------
  function genTree(spec) {
    const T = TREE_TYPES[spec.type], R = rng(spec.seed * 7919 + 13), sc = (spec.scale || 1) * (T.size || 1);
    const O = [spec.x, spec.y, spec.z];
    const at = (x, y, z) => [O[0] + x * sc, O[1] + y * sc, O[2] + z * sc];
    const tubes = [], cards = [], fronds = [];
    const lean = [(R() - 0.5) * 0.25, (R() - 0.5) * 0.25];
    // thẻ lá trên mặt một chùm elip (Fibonacci + nhiễu) + lõi tối lấp chỗ trống
    function clumpCards(cl, crownC, yLo, yHi) {
      const n = Math.round(cl.r * cl.r * 48 / (sc * sc));
      for (let k = 0; k < n; k++) {
        const yy = 1 - (k + 0.5) / n * 2, rr = Math.sqrt(1 - yy * yy), th = k * 2.39996 + R() * 0.4;
        const dir = [Math.cos(th) * rr, yy, Math.sin(th) * rr];
        if (dir[1] < -0.55 && R() < 0.6) continue;
        const rad = cl.r * (0.72 + R() * 0.3);
        const p = [cl.c[0] + dir[0] * rad, cl.c[1] + dir[1] * rad * cl.fy, cl.c[2] + dir[2] * rad];
        const fromCrown = norm3([p[0] - crownC[0], (p[1] - crownC[1]) * 0.8, p[2] - crownC[2]]);
        const nrm = norm3([dir[0] * 0.65 + fromCrown[0] * 0.35, dir[1] * 0.65 + fromCrown[1] * 0.35 + 0.08, dir[2] * 0.65 + fromCrown[2] * 0.35]);
        const h = clamp((p[1] - yLo) / Math.max(0.5, yHi - yLo), 0, 1);
        const ao = clamp(0.3 + 0.75 * h * (0.45 + 0.55 * Math.max(0, dir[1] + 0.35)), 0.25, 1);
        cards.push({ p, n: nrm, s: (0.74 + R() * 0.3) * sc * (cl.r < 0.75 * sc ? 0.85 : 1), ao, v: Math.floor(R() * VARIANTS), ph: R() * 6.28, f: R() < 0.5 });
      }
      for (let k = 0; k < Math.round(cl.r * 6 / sc); k++) {
        const p = [cl.c[0] + (R() - 0.5) * cl.r, cl.c[1] + (R() - 0.5) * cl.r * 0.8 * cl.fy, cl.c[2] + (R() - 0.5) * cl.r];
        cards.push({ p, n: norm3([p[0] - crownC[0], p[1] - crownC[1], p[2] - crownC[2]]), s: 1.0 * sc, ao: 0.22, v: Math.floor(R() * VARIANTS), ph: R() * 6.28, f: R() < 0.5 });
      }
    }
    if (T.leaf === 'broad') {
      // ---- cây lá rộng: thân tách thành vài CÀNH LỚN, mỗi cành kết thúc bằng một cụm lá chính + cụm phụ.
      //      Mỗi cây một dáng (ngẫu nhiên): tròn / xoè rộng kiểu ô / cao thon → không cây nào giống cây nào.
      const ARCH = {
        round:  { h: 1.0, limbs: [4, 6], elev: [0.6, 0.95], len: [1.45, 1.95], clump: [0.75, 1.05], fy: 0.82, top: 1.0, subs: 2, low: 0.62 },
        spread: { h: 0.85, limbs: [3, 5], elev: [0.3, 0.55], len: [2.0, 2.7], clump: [0.72, 1.0], fy: 0.6, top: 0.85, subs: 2, low: 0.7 },
        tall:   { h: 1.35, limbs: [4, 5], elev: [0.95, 1.25], len: [1.2, 1.75], clump: [0.62, 0.85], fy: 1.0, top: 0.9, subs: 3, low: 0.5 },
      };
      const names = Object.keys(ARCH), A = ARCH[names[Math.floor(R() * names.length)]];
      const H = T.trunkH * A.h * (0.9 + R() * 0.2);
      const top = at(lean[0], H, lean[1]);
      tubes.push({ pts: [at(0, -0.05, 0), at(0, 0.25, 0), at(lean[0] * 0.35, H * 0.55, lean[1] * 0.35), top], radii: [T.trunkR * sc, T.trunkR * 0.92 * sc, T.trunkR * 0.8 * sc, T.trunkR * 0.62 * sc], seg: 8, flare: { lobes: 5, ph: R() * 6 } });
      const clumps = [];
      const nL = A.limbs[0] + Math.floor(R() * (A.limbs[1] - A.limbs[0] + 1)), a0 = R() * 6.28;
      for (let i = 0; i < nL; i++) {
        const az = a0 + i / nL * Math.PI * 2 + (R() - 0.5) * 0.7, el = A.elev[0] + R() * (A.elev[1] - A.elev[0]);
        const L = A.len[0] + R() * (A.len[1] - A.len[0]), dx = Math.cos(az), dz = Math.sin(az);
        const y0 = H * (A.low + R() * (0.98 - A.low));          // cành mọc ở nhiều độ cao → tán nhiều thùy
        const p0 = at(lean[0] * 0.9, y0, lean[1] * 0.9);
        const p1 = at(lean[0] + dx * L * Math.cos(el) * 0.5, y0 + L * Math.sin(el) * 0.55, lean[1] + dz * L * Math.cos(el) * 0.5);
        const p2 = at(lean[0] + dx * L * Math.cos(el), y0 + L * Math.sin(el) + 0.15, lean[1] + dz * L * Math.cos(el));
        tubes.push({ pts: [p0, p1, p2], radii: [T.trunkR * 0.55 * sc, T.trunkR * 0.36 * sc, T.trunkR * 0.18 * sc], seg: 6 });
        const r0 = (A.clump[0] + R() * (A.clump[1] - A.clump[0])) * sc;
        clumps.push({ c: [p2[0], p2[1] + r0 * 0.25, p2[2]], r: r0, fy: A.fy });
        // cụm phụ dọc cành (to nhỏ khác nhau) + nhánh con nối vào
        for (let k = 0; k < A.subs; k++) {
          if (R() < 0.35) continue;
          const t = 0.45 + R() * 0.35, side = (R() - 0.5) * 1.6;
          const base = lerp3(p0, p2, t);
          const sx = -dz * side, sz = dx * side;
          const c = [base[0] + sx * 0.85 * sc, base[1] + (0.3 + R() * 0.45) * sc, base[2] + sz * 0.85 * sc];
          tubes.push({ pts: [base, lerp3(base, c, 0.6), c], radii: [T.trunkR * 0.2 * sc, T.trunkR * 0.13 * sc, T.trunkR * 0.08 * sc], seg: 5 });
          clumps.push({ c, r: r0 * (0.5 + R() * 0.3), fy: A.fy });
        }
      }
      // cụm đỉnh (tròn / cao: có ngọn chính)
      if (A !== ARCH.spread || R() < 0.5) clumps.push({ c: at(lean[0], H + 1.0 * A.top + 0.2, lean[1]), r: A.clump[1] * A.top * sc, fy: A.fy });
      let yLo = Infinity, yHi = -Infinity; const crownC = [0, 0, 0];
      for (const cl of clumps) { yLo = Math.min(yLo, cl.c[1] - cl.r); yHi = Math.max(yHi, cl.c[1] + cl.r); crownC[0] += cl.c[0] / clumps.length; crownC[1] += cl.c[1] / clumps.length; crownC[2] += cl.c[2] / clumps.length; }
      for (const cl of clumps) clumpCards(cl, crownC, yLo, yHi);
    } else {
      // ---- thông (theo ảnh mẫu người dùng): thân cao thẳng, nửa dưới TRƠN; tán hẹp hình nón gồm nhiều tầng
      //      "váy" — mỗi tầng là vòng các tấm lá 3D rủ xuống quanh thân, tầng dưới rộng, lên ngọn hẹp dần.
      //      Ngọn sáng (vàng xanh), tầng dưới / phía trong tối (xanh ngọc thẫm).
      const H = T.trunkH * (0.85 + R() * 0.3);
      const tip = at(lean[0] * 0.6, H + 0.6, lean[1] * 0.6);
      tubes.push({ pts: [at(0, -0.05, 0), at(0, 0.3, 0), at(lean[0] * 0.3, H * 0.5, lean[1] * 0.3), tip], radii: [T.trunkR * 1.25 * sc, T.trunkR * sc, T.trunkR * 0.7 * sc, 0.02 * sc], seg: 7, flare: { lobes: 4, ph: R() * 6 } });
      // vài cành khô lộ ra ở đoạn thân trơn
      for (let k = 0; k < 2; k++) if (R() < 0.6) {
        const y = H * (0.2 + R() * 0.14), az = R() * 6.28, base = at(lean[0] * 0.15, y, lean[1] * 0.15);
        tubes.push({ pts: [base, [base[0] + Math.cos(az) * 0.5 * sc, base[1] + 0.12 * sc, base[2] + Math.sin(az) * 0.5 * sc]], radii: [0.045 * sc, 0.012 * sc], seg: 4 });
      }
      const tiers = T.tiers + Math.floor(R() * 3) - 1, y0 = H * T.crownStart;
      for (let i = 0; i < tiers; i++) {
        const f = i / (tiers - 1), y = y0 + (H + 0.3 - y0) * f;
        const L = (T.baseR * Math.pow(1 - f, 0.85) + T.topR) * (0.85 + R() * 0.3) * sc;
        const n = Math.max(6, Math.round(13 - 5 * f + R() * 2)), a0 = R() * 6.28;
        const ctr = at(lean[0] * 0.6 * (y / H), y, lean[1] * 0.6 * (y / H));
        for (let j = 0; j < n; j++) {
          const az = a0 + j / n * Math.PI * 2 + (R() - 0.5) * 0.4, dx = Math.cos(az), dz = Math.sin(az);
          const el = 0.55 + R() * 0.35 + 0.15 * (1 - f), Lj = L * (0.8 + R() * 0.35);
          const ox = dx * Math.cos(el), oy = -Math.sin(el), oz = dz * Math.cos(el);
          const w = Lj * (1.0 + R() * 0.25);
          const ao = Math.min(1, 0.3 + 0.75 * Math.pow(f, 0.8) + (R() - 0.5) * 0.1);
          fronds.push({ p0: [ctr[0] - dx * 0.05 * sc, ctr[1] + 0.06 * sc, ctr[2] - dz * 0.05 * sc], d: [ox * Lj, oy * Lj, oz * Lj], s: [-dz * w / 2, 0, dx * w / 2],
            n: norm3([dx * 0.55, 0.85, dz * 0.55]), ao, aoIn: ao * 0.4, v: Math.floor(R() * VARIANTS), ph: R() * 6.28 });
        }
      }
      // ngọn: hai tấm dựng chéo nhau
      for (let k = 0; k < 2; k++) {
        const az = k * Math.PI / 2, dx = Math.cos(az), dz = Math.sin(az), Lt = 0.9 * sc;
        fronds.push({ p0: [tip[0], tip[1] + 0.25 * sc, tip[2]], d: [0, -Lt, 0], s: [-dz * 0.35 * sc, 0, dx * 0.35 * sc], n: [0, 1, 0], ao: 1, aoIn: 0.9, v: 0, ph: 0 });
      }
    }
    return { tubes, cards, fronds, collider: { x: spec.x, z: spec.z, r: (T.trunkR + 0.18) * sc }, trunkR: T.trunkR * sc };
  }

  // Nhìn xuyên cây che nhân vật — trong trẻo, không nhiễu:
  //   1) lượt đặc (solid): khoét SẠCH vùng cây nằm giữa camera và điểm theo dõi (uFocus), mép cứng
  //      (người dùng chốt: không mờ nửa vời — FADE_EDGE = 0, GHOST = false)
  //   2) (tắt) lượt bóng mờ (ghost): vẽ lại đúng vùng bị khoét nhưng CHỈ lớp lá gần camera nhất
  //      (lượt ghi độ sâu trước, rồi lượt màu với depthFunc ≤) ở độ trong GHOST_A
  //      → thấy rõ nhân vật, vẫn thấp thoáng hình lá, không cộng dồn nhiều lớp
  const FADE_R = [3.2, 3.3], FADE_EDGE = 0.0, GHOST_A = 0.3, GHOST = false;   // người dùng chốt: khoét SẠCH, không lớp mờ
  const FADE_GLSL = `
    uniform vec3 uFocus; varying vec3 vWP;
    float bayer4(vec2 p) {
      ivec2 i = ivec2(mod(p, 4.0));
      int k = i.x + i.y * 4;
      float m[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
      return (m[k] + 0.5) / 16.0;
    }
    float occluding() {
      // tán sát camera (cây to ×1.5–1.8 hay phủ kín màn hình) → khoét luôn, mép mềm
      float nearCam = 1.0 - smoothstep(4.0, 5.5, length(vWP - cameraPosition));
      vec3 d = uFocus - cameraPosition; float L = length(d); vec3 dn = d / L;
      float t = dot(vWP - cameraPosition, dn);
      if (t <= 0.0 || t > L - 0.35) return 0.0;
      float r = length(vWP - cameraPosition - dn * t);
      // khoét = max(ống quanh tia theo đơn vị thế giới, NÓN theo góc nhìn quanh nhân vật trên màn hình)
      float tube = 1.0 - smoothstep(${FADE_R[0].toFixed(2)}, ${FADE_R[1].toFixed(2)}, r);
      float cone = 1.0 - smoothstep(0.2, 0.21, r / t);
      return max(max(tube, cone), uFocus.y > -900.0 ? nearCam : 0.0);
    }
  `;
  // ngưỡng khoét: 0.5 ± dải dither mỏng ở mép
  const HOLE = `(occluding() > 0.5 + (bayer4(gl_FragCoord.xy) - 0.5) * ${FADE_EDGE.toFixed(2)})`;
  const FADE_TEST = {
    solid: `if (${HOLE}) discard;`,
    ghostDepth: `if (!${HOLE}) discard;`,
    ghostColor: `if (!${HOLE}) discard; diffuseColor.a = ${GHOST_A.toFixed(2)};`,
  };
  const MODES = ['solid', 'ghostDepth', 'ghostColor'];
  // đặt cờ vật liệu theo lượt; trả về vật liệu đã cấu hình
  function setMode(THREE, m, mode) {
    if (mode === 'ghostDepth') { m.transparent = true; m.colorWrite = false; m.depthWrite = true; }
    if (mode === 'ghostColor') { m.transparent = true; m.depthWrite = false; m.depthFunc = THREE.LessEqualDepth; }
    return m;
  }

  // ---------------------------------------------------------------
  //  Hiển thị bằng Three.js
  // ---------------------------------------------------------------
  function create(THREE, { scene, uTime }) {
    const trees = [];
    const uCamR = { value: new THREE.Vector3(1, 0, 0) }, uCamU = { value: new THREE.Vector3(0, 1, 0) };
    const uFocus = { value: new THREE.Vector3(0, -999, 0) };     // điểm cần nhìn thấy (ngực nhân vật)
    const group = new THREE.Group();
    scene.add(group);
    const api = { group, colliders: [], trees: [], add, build, update, setFall, TYPES: TREE_TYPES };
    // trạng thái đổ từng cây: hàng 0 = tâm xoay (gốc) + góc, hàng 1 = trục xoay (x, z) + độ lún
    let fallData = null, fallTex = null;
    const uFallTex = { value: null }, uFallN = { value: 1 };
    const FALL_GLSL = `uniform sampler2D tFall; uniform float uFallN; attribute float aTree; varying float vNoCut;
      vec3 fallXf(vec3 p) {
        float u = (aTree + 0.5) / uFallN;
        vec4 a = texture2D(tFall, vec2(u, 0.25)), b = texture2D(tFall, vec2(u, 0.75));
        vNoCut = (abs(a.w) > 0.15 || b.z > 0.0) ? 1.0 : 0.0;          // cây đang đổ / đã đổ: không khoét lỗ nhìn xuyên (người dùng chốt 2026-10-15)
        if (FALL_LEAF && b.w > 0.5) return vec3(0.0, -9999.0, 0.0);    // lá đã rụng hết: thu lá của cây này về một điểm (ẩn)
        if (a.w == 0.0 && b.z == 0.0) return p;
        vec3 q = p - a.xyz, k = normalize(vec3(b.x, 0.0, b.y) + 1e-5);
        float c = cos(a.w), s = sin(a.w);
        q = q * c + cross(k, q) * s + k * dot(k, q) * (1.0 - c);       // xoay Rodrigues quanh trục nằm ngang qua gốc
        return a.xyz + q - vec3(0.0, b.z, 0.0);
      }\n`;
    function withFall(m, leaf = false) {
      if (!m || m.__fall) return m;
      m.__fall = true;
      const prev = m.onBeforeCompile, key = (m.customProgramCacheKey ? m.customProgramCacheKey() : '') + '|fall' + (leaf ? 'L' : '');
      m.onBeforeCompile = (sh, r) => {
        if (prev) prev.call(m, sh, r);
        sh.uniforms.tFall = uFallTex; sh.uniforms.uFallN = uFallN;
        sh.vertexShader = `#define FALL_LEAF ${leaf ? 'true' : 'false'}
` + FALL_GLSL + sh.vertexShader.replace('#include <project_vertex>', 'transformed = fallXf(transformed);\n#include <project_vertex>');
        if (sh.fragmentShader.includes('float occluding()')) sh.fragmentShader = 'varying float vNoCut;\n' + sh.fragmentShader.replace('if (t <= 0.0 || t > L - 0.35) return 0.0;', 'if (vNoCut > 0.5 || t <= 0.0 || t > L - 0.35) return 0.0;');
      };
      m.customProgramCacheKey = () => key;
      return m;
    }
    function setFall(i, f) {
      if (!fallData) return;
      fallData.set([f.px, f.py, f.pz, f.angle || 0], i * 4);
      fallData.set([f.ax || 0, f.az || 0, f.sink || 0, f.noLeaves ? 1 : 0], (api.trees.length + i) * 4);
      fallTex.needsUpdate = true;
    }

    function add(spec) { trees.push(spec); }

    // vật liệu thẻ lá: billboard trong vertex shader, pháp tuyến giả, tra bảng màu, AO, gió
    const leafTex = {};
    function leafMaterial(kind, pal) {
      if (!leafTex[kind]) {
        const a = leafAtlas(kind);
        const t = new THREE.DataTexture(a.data, a.W, a.H, THREE.RGBAFormat);
        t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
        leafTex[kind] = t;
      }
      const tex = leafTex[kind];
      const uPal = { value: pal.map(h => new THREE.Color(h)) };
      const vtx = sh => {
        sh.uniforms.uTime = uTime; sh.uniforms.uCamR = uCamR; sh.uniforms.uCamU = uCamU;
        sh.vertexShader = `uniform float uTime; uniform vec3 uCamR, uCamU;
          attribute vec3 aPos; attribute vec3 aNrm; attribute vec4 aInfo;   // aInfo: cỡ, AO, mẫu, pha gió (âm = lật ngang)
          varying float vAO;\n` + sh.vertexShader
          .replace('#include <uv_vertex>', `#include <uv_vertex>
            #ifdef USE_MAP
              float fl = aInfo.w < 0.0 ? 1.0 - uv.x : uv.x;
              vMapUv = vec2((fl + aInfo.z) / ${VARIANTS.toFixed(1)}, uv.y);
            #endif`)
          .replace('#include <begin_vertex>', `
            float ph = abs(aInfo.w);
            float gust = 0.6 + 0.4 * sin(uTime * 0.35 + aPos.x * 0.07);
            float hgt = clamp(aPos.y * 0.22, 0.2, 1.4);
            vec3 wind = vec3(sin(uTime * 1.25 + ph) * 0.05 + sin(uTime * 2.7 + ph * 1.7) * 0.02, sin(uTime * 1.6 + ph) * 0.02, cos(uTime * 1.05 + ph) * 0.035) * gust * hgt;
            vec3 transformed = aPos + wind + uCamR * position.x * aInfo.x + uCamU * position.y * aInfo.x;
            vAO = aInfo.y;`);
      };
      const mats = {};
      for (const mode of MODES) {
      const mat = setMode(THREE, new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide }), mode);
      mat.customProgramCacheKey = () => 'leaf-' + mode;
      mats[mode] = mat;
      mat.onBeforeCompile = sh => {
        vtx(sh);
        sh.uniforms.uPal = uPal; sh.uniforms.uFocus = uFocus;
        sh.vertexShader = 'varying vec3 vWP;\n' + sh.vertexShader.replace('vAO = aInfo.y;', 'vAO = aInfo.y; vWP = transformed;');
        sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = aNrm;');
        sh.fragmentShader = 'uniform vec3 uPal[5]; varying float vAO;\nvec3 palAt(vec4 ix) { float x = floor(clamp(ix.r, 0.0, 1.0) * 6.0 + 0.5) * 0.5; int i = int(min(2.0, floor(x))); vec3 c = mix(uPal[i], uPal[i + 1], x - float(i)); return mix(c, uPal[4], step(0.5, ix.g)); }\n' + FADE_GLSL + sh.fragmentShader
          .replace('#include <map_fragment>', `
            vec4 ix = texture2D(map, vMapUv);
            if (ix.a < 0.5) discard;
            // AO tông lạnh: chỗ khuất ngả xanh lam (kiểu Octopath), chỗ đón sáng giữ màu ấm
            diffuseColor.rgb *= palAt(ix) * mix(vec3(0.28, 0.36, 0.5), vec3(1.0), vAO);
            ${FADE_TEST[mode]}`)
          // pháp tuyến giả không đổi theo mặt trước/sau của thẻ
          .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
      };
      }
      const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5 });
      depth.onBeforeCompile = vtx;
      return { mats, depth };
    }

    // tấm lá thông: lưới 3D thật (không billboard), tra bảng màu, AO theo đỉnh (màu đỉnh), gió nhẹ theo độ cao
    function frondMaterial(pal) {
      if (!leafTex.frond) {
        const a = leafAtlas('frond');
        const t = new THREE.DataTexture(a.data, a.W, a.H, THREE.RGBAFormat);
        // không mipmap (mipmap trung bình hoá chỉ số → viền tối biến mất khi ở xa)
        t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
        leafTex.frond = t;
      }
      const tex = leafTex.frond, uPal = { value: pal.map(h => new THREE.Color(h)) };
      const windV = sh => {
        sh.uniforms.uTime = uTime;
        sh.vertexShader = 'uniform float uTime; attribute float aSway;\n' + sh.vertexShader.replace('#include <begin_vertex>',
          `#include <begin_vertex>
           float hh = clamp(position.y * 0.12, 0.0, 1.2);
           transformed += vec3(sin(uTime * 1.1 + position.x * 0.4 + position.y * 0.3), 0.0, cos(uTime * 0.9 + position.z * 0.4)) * 0.05 * hh * aSway;`);
      };
      const mats = {};
      for (const mode of MODES) {
        const m = setMode(THREE, new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide, vertexColors: true }), mode);
        m.customProgramCacheKey = () => 'frond-' + mode;
        m.onBeforeCompile = sh => {
          windV(sh);
          sh.uniforms.uPal = uPal; sh.uniforms.uFocus = uFocus;
          sh.vertexShader = 'varying vec3 vWP;\n' + sh.vertexShader.replace('#include <project_vertex>', 'vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#include <project_vertex>');
          sh.fragmentShader = 'uniform vec3 uPal[5];\nvec3 palAt(vec4 ix) { float x = floor(clamp(ix.r, 0.0, 1.0) * 6.0 + 0.5) * 0.5; int i = int(min(2.0, floor(x))); vec3 c = mix(uPal[i], uPal[i + 1], x - float(i)); return mix(c, uPal[4], step(0.5, ix.g)); }\n' + FADE_GLSL + sh.fragmentShader
            .replace('#include <map_fragment>', `
              vec4 ix = texture2D(map, vMapUv);
              if (ix.a < 0.5) discard;
              ${FADE_TEST[mode]}`)
            .replace('#include <color_fragment>', `
              // AO tông lạnh như thẻ lá: vColor.r = độ sáng (0..1)
              diffuseColor.rgb *= palAt(ix) * mix(vec3(0.3, 0.4, 0.52), vec3(1.0), vColor.r);`)
            .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
        };
        mats[mode] = m;
      }
      const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5, side: THREE.DoubleSide });
      return { mats, depth };
    }

    function barkMaterial(pal, seed) {
      const b = barkTile(pal, seed);
      const cv = document.createElement('canvas'); cv.width = cv.height = b.N;
      cv.getContext('2d').putImageData(new ImageData(b.img, b.N, b.N), 0, 0);
      const t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace;
      t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      const mats = {};
      for (const mode of MODES) {
        const m = setMode(THREE, new THREE.MeshLambertMaterial({ map: t }), mode);
        m.customProgramCacheKey = () => 'bark-' + mode;
        m.onBeforeCompile = sh => {
          sh.uniforms.uFocus = uFocus;
          sh.vertexShader = 'varying vec3 vWP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
          sh.fragmentShader = FADE_GLSL + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n' + FADE_TEST[mode]);
        };
        mats[mode] = m;
      }
      return mats;
    }

    // ba lượt vẽ cho cùng một lưới: đặc (đổ bóng) → ghi độ sâu vùng mờ → màu vùng mờ
    function addPasses(geo, mats, depthMat, leaf = false) {
      if (!depthMat) depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });   // bóng đổ cũng phải đổ theo cây
      for (const k in mats) withFall(mats[k], leaf);
      withFall(depthMat, leaf);
      MODES.forEach((mode, i) => {
        if (!GHOST && mode !== 'solid') return;
        const m = new THREE.Mesh(geo, mats[mode]);
        m.frustumCulled = false;
        if (mode === 'solid') {
          m.castShadow = m.receiveShadow = true;
          if (depthMat) m.customDepthMaterial = depthMat;
        } else {
          m.receiveShadow = true;
          m.renderOrder = 10 + i;          // sau mọi vật đặc; ghi độ sâu trước, tô màu sau
        }
        group.add(m);
      });
    }

    function build() {
      group.clear();
      api.colliders = [];
      // gom theo loài: một lưới thân + một lưới thẻ lá cho mỗi loài
      const byType = {};
      api.trees = [];
      trees.forEach((spec, ti) => {
        const g = genTree(spec);
        api.colliders.push(g.collider);
        let h = 2;
        for (const c of g.cards) h = Math.max(h, c.p[1] - spec.y);
        for (const fr of g.fronds) h = Math.max(h, fr.p0[1] - spec.y);
        api.trees.push({ type: spec.type, x: spec.x, y: spec.y, z: spec.z, h, trunkR: g.trunkR });
        for (const t of g.tubes) t.tree = ti;
        for (const c of g.cards) c.tree = ti;
        for (const fr of g.fronds) fr.tree = ti;
        (byType[spec.type] ||= { tubes: [], cards: [], fronds: [] });
        byType[spec.type].tubes.push(...g.tubes);
        byType[spec.type].cards.push(...g.cards);
        byType[spec.type].fronds.push(...g.fronds);
      });
      const NT = Math.max(1, trees.length);
      fallData = new Float32Array(NT * 2 * 4);
      fallTex = new THREE.DataTexture(fallData, NT, 2, THREE.RGBAFormat, THREE.FloatType);
      fallTex.magFilter = fallTex.minFilter = THREE.NearestFilter; fallTex.needsUpdate = true;
      uFallTex.value = fallTex; uFallN.value = NT;
      let seed = 1;
      for (const type in byType) {
        const T = TREE_TYPES[type], data = byType[type];
        // thân + cành
        const out = { pos: [], nor: [], uv: [] }, tid = [];
        for (const t of data.tubes) { const n0 = out.pos.length; tube(out, t.pts, t.radii, t.seg, t.flare); for (let k = n0; k < out.pos.length; k += 3) tid.push(t.tree); }
        const tg = new THREE.BufferGeometry();
        tg.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3));
        tg.setAttribute('normal', new THREE.Float32BufferAttribute(out.nor, 3));
        tg.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2));
        tg.setAttribute('aTree', new THREE.Float32BufferAttribute(tid, 1));
        const bark = barkMaterial(T.barkPal, seed++);
        addPasses(tg, bark, null);
        // tấm lá thông (lưới 3D)
        if (data.fronds.length) {
          const P = [], Nn = [], U = [], C = [], S = [], TI = [];
          for (const fr of data.fronds) {
            const a = fr.p0, d = fr.d, sv = fr.s;
            const q = [[a[0] - sv[0] * 0.25, a[1], a[2] - sv[2] * 0.25], [a[0] + sv[0] * 0.25, a[1], a[2] + sv[2] * 0.25],
              [a[0] + d[0] + sv[0], a[1] + d[1], a[2] + d[2] + sv[2]], [a[0] + d[0] - sv[0], a[1] + d[1], a[2] + d[2] - sv[2]]];
            const u0 = fr.v / VARIANTS, u1 = (fr.v + 1) / VARIANTS;
            const uv = [[u0, 1], [u1, 1], [u1, 0], [u0, 0]], ao = [fr.aoIn, fr.aoIn, fr.ao, fr.ao], sw = [0, 0, 1, 1];
            for (const k of [0, 1, 2, 0, 2, 3]) { P.push(...q[k]); Nn.push(...fr.n); U.push(...uv[k]); C.push(ao[k], ao[k], ao[k]); S.push(sw[k]); TI.push(fr.tree); }
          }
          const fg = new THREE.BufferGeometry();
          fg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
          fg.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3));
          fg.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
          fg.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
          fg.setAttribute('aSway', new THREE.Float32BufferAttribute(S, 1));
          fg.setAttribute('aTree', new THREE.Float32BufferAttribute(TI, 1));
          const fm = frondMaterial(T.leafPal);
          addPasses(fg, fm.mats, fm.depth, true);
        }
        // thẻ lá
        const n = data.cards.length;
        if (!n) continue;
        const g = new THREE.InstancedBufferGeometry();
        const base = new THREE.PlaneGeometry(1, 1);
        g.index = base.index;
        g.setAttribute('position', base.attributes.position);
        g.setAttribute('normal', base.attributes.normal);
        g.setAttribute('uv', base.attributes.uv);
        const aPos = new Float32Array(n * 3), aNrm = new Float32Array(n * 3), aInfo = new Float32Array(n * 4), aTree = new Float32Array(n);
        data.cards.forEach((c, i) => {
          aPos.set(c.p, i * 3); aNrm.set(c.n, i * 3); aTree[i] = c.tree;
          aInfo.set([c.s, c.ao, c.v, (c.f ? -1 : 1) * (c.ph + 0.001)], i * 4);
        });
        g.setAttribute('aPos', new THREE.InstancedBufferAttribute(aPos, 3));
        g.setAttribute('aNrm', new THREE.InstancedBufferAttribute(aNrm, 3));
        g.setAttribute('aInfo', new THREE.InstancedBufferAttribute(aInfo, 4));
        g.setAttribute('aTree', new THREE.InstancedBufferAttribute(aTree, 1));
        g.instanceCount = n;
        const { mats, depth } = leafMaterial(T.leaf, T.leafPal);
        addPasses(g, mats, depth, true);
      }
      api.cardCount = Object.values(byType).reduce((s, d) => s + d.cards.length, 0);
    }

    // thẻ lá quay về camera (cả nghiêng lên xuống); focus: điểm không được bị cây che (null = tắt)
    function update(camera, focus) {
      if (focus) uFocus.value.copy(focus); else uFocus.value.set(0, -999, 0);
      const e = camera.matrixWorld.elements;
      uCamR.value.set(e[0], e[1], e[2]).normalize();
      uCamU.value.set(e[4], e[5], e[6]).normalize();
    }
    return api;
  }

  window.HD2DTrees = { TREE_TYPES, create, leafCard, barkTile, leafAtlas };
})();
