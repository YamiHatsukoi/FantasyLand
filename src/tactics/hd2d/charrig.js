// Chép từ 100-Dungeons/hd2d/charrig.js (2026-12-02). Thay đổi: thêm api.dispose(), tham số update({ lean, idlePose, idleSeed }) và mảnh sprite phóng theo root.scale (ngả nhân vật về phía camera) cho Tactics Fantasy.
// =====================================================================
//  charrig.js — bộ xương 3D + mảnh sprite billboard (kiểu EthrA)
//
//  HD2DRig.create(THREE, { scene, camera, PPU, anims }) → rig
//    rig.setAppearance(opts)   dựng lại atlas mảnh (thân/tai/tóc/râu/trang phục/vũ khí)
//    rig.setColors(colors)     đổi bảng màu tức thì (da, tóc, mắt, áo)
//    rig.update(dt, { position, yaw, camYaw, moving, run, stance, shield, aim, block })
//        stance: lớp vũ khí đang cầm (sword1h, sword2h, spear, bow, wand, staff) hoặc null
//        shield: đang mang khiên tay trái     block: 0..1 giơ khiên đỡ
//        aim: { dir (Vector3 thế giới), draw 0..1 } khi giương cung
//        grip2: điểm tay trái nắm (toạ độ vũ khí) của vũ khí 2 tay → IK tay trái
//    rig.play(name, {speed, freezeAt})   chạy animation keyframe (anims.js)
//    rig.flash(hex, amount)    chớp màu cả nhân vật (trúng đòn)
//    rig.setFade(a)            mờ dần kiểu dither (1 rõ … 0 ẩn) — camera dí sát nhân vật
//    rig.weaponLine(base, tip, side) toạ độ thế giới chuôi → mũi vũ khí (vệt chém), side 'R' | 'L'
//    rig.sheathe(on)           vũ khí / khiên đeo sau lưng (BotW) ↔ cầm tay · rig.sheathed
//    rig.atlas, rig.palette    dữ liệu hiện tại (để xem trước / xuất)
//
//  HD2DRig.createProps(THREE, { PPU }) → bộ vẽ đồ vật (slime, vũ khí nằm đất) dùng chung shader bảng màu
//
//  Đặt mảnh mỗi khung:
//   - vị trí khớp chiếu lên mặt phẳng camera, khớp lưới 1/32;
//   - độ lệch chiều sâu (bias) đẩy DỌC TIA NHÌN → không làm xê dịch mảnh trên màn hình;
//   - tay chân xoay sao cho ĐẦU MÚT trùng đúng hình chiếu của khớp con (cắt tia camera với mặt phẳng mảnh),
//     chọn ô "nghiêng" theo độ chĩa về phía camera, co giãn nhẹ phần dư → khớp nối không bao giờ hở;
//   - góc xoay làm tròn 11.25° có trễ (hysteresis) → không nhảy qua lại giữa hai bước.
// =====================================================================
(function () {
  const ATLAS_CACHE = new Map();             // ngoại hình → { atlas, idx } (không dispose: dùng chung giữa các rig)
  const STEP = Math.PI / 16;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

  // ---------- vật liệu: texture chỉ số + bảng màu (+ chớp màu) ----------
  function paletteTexture(THREE, data) {
    const tex = new THREE.DataTexture(data || new Uint8Array(5 * 16 * 4), 5, 16, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = tex.minFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    return tex;
  }
  function indexTexture(THREE, atlas) {
    const t = new THREE.DataTexture(atlas.data, atlas.atlasW, atlas.atlasH, THREE.RGBAFormat);
    t.magFilter = t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.needsUpdate = true;
    return t;
  }
  function paletteMaterial(THREE, palTex) {
    const uPal = { value: palTex }, uFlash = { value: new THREE.Vector4(1, 1, 1, 0) }, uFade = { value: 1 }, uTex = { value: new THREE.Vector2(256, 256) };
    const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    mat.onBeforeCompile = sh => {
      sh.uniforms.tPal = uPal;
      sh.uniforms.uFlash = uFlash; sh.uniforms.uFade = uFade; sh.uniforms.uTex = uTex;
      sh.fragmentShader = 'uniform sampler2D tPal; uniform vec4 uFlash; uniform float uFade; uniform vec2 uTex; vec3 rimAlb; float rimTi;\n' + sh.fragmentShader
        .replace('#include <map_fragment>', `
          vec4 ix = texture2D(map, vMapUv);
          if (ix.a < 0.5) discard;
          // mờ dần kiểu dither 4×4 theo điểm ảnh màn hình (camera dí sát nhân vật) — không dùng alpha
          // vì các mảnh sprite chồng nhau sẽ lộ ra loang lổ
          if (uFade < 0.999) {
            ivec2 bq = ivec2(mod(gl_FragCoord.xy, 4.0));
            int bk = bq.x + bq.y * 4;
            float bm[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
            if ((bm[bk] + 0.5) / 16.0 > uFade) discard;
          }
          float gi = floor(ix.r * 255.0 + 0.5), ti = floor(ix.g * 255.0 + 0.5);
          diffuseColor.rgb *= texture2D(tPal, vec2((ti + 0.5) / 5.0, (gi + 0.5) / 16.0)).rgb;
          rimAlb = diffuseColor.rgb; rimTi = ti;`)
        // chiếu sáng sprite như mặt hướng về camera, hơi ngửa lên trời
        .replace('#include <normal_fragment_begin>',
          'float faceDirection = gl_FrontFacing ? 1.0 : -1.0; vec3 normal = normalize(vec3(0.0, 0.0, 0.55) + (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz * 0.85); vec3 nonPerturbedNormal = normal;')
        // chớp màu (trắng khi trúng đòn, đỏ khi bị thương) — trộn sau cùng để ra đúng màu
        // (Tactics Fantasy, chép từ CharSprite.shader của bản Unity 2026-11-08) VIỀN NẮNG: điểm ảnh sát mép phía mặt trời
        // (theo hướng nắng chiếu lên màn hình) sáng ấm lên → nhân vật có khối, tách khỏi nền; viền sel-out giữ nguyên; mạnh hơn khi ngược nắng
        .replace('#include <fog_fragment>', `
          #if NUM_DIR_LIGHTS > 0
          if (uFlash.a < 0.5 && rimTi < 3.5) {
            vec3 Ld = directionalLights[0].direction;
            vec2 sv = Ld.xy;
            if (dot(sv, sv) > 1e-4) {
              sv = normalize(sv);
              vec2 duv = dFdx(vMapUv) * sv.x + dFdy(vMapUv) * sv.y;
              duv /= max(length(duv * uTex), 1e-5);
              vec4 n1 = texture2D(map, vMapUv + duv), n2 = texture2D(map, vMapUv + duv * 2.0);
              float t1 = floor(n1.g * 255.0 + 0.5);
              float edge = n1.a < 0.5 ? 1.0 : (t1 > 3.5 && n2.a < 0.5) ? 1.0 : 0.0;
              float back = clamp(-Ld.z * 0.5 + 0.5, 0.0, 1.0);
              gl_FragColor.rgb += (rimAlb * 0.55 + 0.06) * directionalLights[0].color * 0.32 * edge * (0.35 + 0.65 * back);
            }
          }
          #endif
          // (Tactics Fantasy) đổ bóng 4 sắc độ vẽ sẵn trong sprite là chính: ánh sáng sân chỉ NHUỘM nhẹ
          // (nắng mạnh + nhiều đèn làm sprite cháy trắng, mất khối). Màu đèn chuẩn hoá theo độ sáng rồi trộn 35%.
          { vec3 lit = gl_FragColor.rgb; float la = max(dot(rimAlb, vec3(0.299, 0.587, 0.114)), 0.02);
            vec3 tint = clamp(lit / max(rimAlb, vec3(0.02)) / max(1.0, dot(lit, vec3(0.299, 0.587, 0.114)) / la), 0.0, 1.4);
            gl_FragColor.rgb = rimAlb * 1.28 * mix(vec3(1.0), tint, 0.35); }
          #include <fog_fragment>
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uFlash.rgb, uFlash.a);`);
      sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 0.0, 1.0);');
    };
    mat.toneMapped = false; // giữ đúng bảng màu pixel art (tone mapping kiểu phim làm nhạt, mất tương phản)
    mat.userData.flash = uFlash.value;
    mat.userData.fade = uFade;
    mat.userData.tex = uTex;
    return mat;
  }
  // quad của một mảnh: gốc toạ độ = điểm pivot trong ô
  function partGeometry(THREE, part, PPU) {
    const c = part.cell;
    const geo = new THREE.PlaneGeometry(c.w / PPU, c.h / PPU);
    geo.translate(-(c.px - c.w / 2) / PPU, -(c.h / 2 - c.py) / PPU, 0);
    return geo;
  }
  function setUV(geo, atlas, part, k, ti = 0) {
    const c = part.cell, W = atlas.atlasW, H = atlas.atlasH, rowY = part.rows[ti];
    const u0 = k * c.w / W, u1 = (k + 1) * c.w / W, vt = 1 - rowY / H, vb = 1 - (rowY + c.h) / H;
    const uv = geo.attributes.uv;
    uv.setXY(0, u0, vt); uv.setXY(1, u1, vt); uv.setXY(2, u0, vb); uv.setXY(3, u1, vb);
    uv.needsUpdate = true;
  }
  const EASE = {
    linear: u => u,
    in: u => u * u,
    out: u => 1 - (1 - u) * (1 - u),
    out3: u => 1 - Math.pow(1 - u, 3),
    out5: u => 1 - Math.pow(1 - u, 5),
    inout: u => u * u * (3 - 2 * u),
  };

  function create(THREE, { scene, camera, PPU = 32, anims }) {
    const G = window.HD2DCharGen;
    const ANIMS = anims || window.HD2DAnims || {};
    const root = new THREE.Group();
    // xương không được vẽ: update() tự cập nhật ma trận một lần mỗi khung (syncBones) → khỏi để renderer duyệt lại cả bộ xương lần nữa
    root.matrixAutoUpdate = false;
    root.matrixWorldAutoUpdate = false;
    const syncRoot = () => {
      root.updateMatrix();
      if (root.parent) root.matrixWorld.multiplyMatrices(root.parent.matrixWorld, root.matrix); else root.matrixWorld.copy(root.matrix);
    };
    const syncBones = () => {
      syncRoot();
      for (const c of root.children) c.updateMatrixWorld(true);
    };
    scene.add(root);

    const palData = new Uint8Array(5 * 16 * 4);
    const palTex = paletteTexture(THREE, palData);
    const mat = paletteMaterial(THREE, palTex);
    const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: 0.5 });

    let atlas = null, idxTex = null, B = null;
    const bones = {};
    let parts = [];

    // ---------- bộ xương ----------
    function buildBones(d) {
      for (const k in bones) delete bones[k];
      root.clear();
      const bone = (name, parent, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); o.name = name; (parent ? bones[parent] : root).add(o); bones[name] = o; return o; };
      bone('hips', null, 0, d.hipsY, 0);
      bone('neck', 'hips', 0, d.torsoH + 0.015, 0);
      for (const [s, side] of [[1, 'L'], [-1, 'R']]) {
        bone('shoulder' + side, 'hips', s * d.shoulderX, d.torsoH * 0.86, 0);
        bone('elbow' + side, 'shoulder' + side, 0, -d.armUp, 0);
        bone('wrist' + side, 'elbow' + side, 0, -d.armLow, 0);
        // socket cầm vũ khí: giữa nắm tay, lưỡi chĩa theo -Y
        bone('grip' + side, 'wrist' + side, 0, -d.limbR * 0.55, 0.004);
        bone('tip' + side, 'grip' + side, 0, -(d['weaponLen' + side] || 0.56), 0);
        bone('hip' + side, 'hips', s * d.hipW * 0.6, 0, 0);
        bone('knee' + side, 'hip' + side, 0, -d.thigh, 0);
        bone('ankle' + side, 'knee' + side, 0, -d.shin, 0);
      }
      // đeo SAU LƯNG (kiểu BotW): chuôi vũ khí nhô lên sau vai phải, lưỡi chéo xuống hông trái · khiên úp giữa lưng
      const back = -(d.chestW * 0.62 + 0.035);
      bone('backW', 'hips', -d.shoulderX * 0.5, d.torsoH * 1.16, back);
      bone('backWTip', 'backW', 0.3, -0.45, 0);
      bone('backO', 'hips', 0.02, d.torsoH * 0.5, back - 0.02);
    }

    // ---------- dựng lại mảnh ----------
    // (Tactics Fantasy, tối ưu điện thoại) mọi mảnh của một nhân vật gộp vào MỘT lưới: 1 lệnh vẽ thay vì ~15–18.
    // Mỗi mảnh vẫn có một Object3D (p.mesh, không nằm trong scene) để tính vị trí / xoay / co giãn như trước;
    // cuối mỗi khung 4 góc của mảnh được biến đổi theo ma trận đó và ghi vào lưới chung.
    let merged = null, mPos = null, mUv = null;
    function setAppearance(opts) {
      if (merged) { scene.remove(merged); merged.geometry.dispose(); merged = null; }
      // atlas + texture chỉ số DÙNG CHUNG theo ngoại hình (goblin / cướp / dân làng trùng nhau rất nhiều → tải nhanh hơn hẳn)
      const key = atlasKey(opts);
      let C = ATLAS_CACHE.get(key);
      if (!C) { const at = G.build(opts); C = { atlas: at, idx: indexTexture(THREE, at) }; ATLAS_CACHE.set(key, C); }
      atlas = C.atlas;
      B = atlas.dims;
      idxTex = C.idx;
      mat.map = idxTex; mat.needsUpdate = true;
      mat.userData.tex.value.set(atlas.atlasW, atlas.atlasH);
      depthMat.map = idxTex; depthMat.needsUpdate = true;
      buildBones(B);
      const n = atlas.parts.length;
      const geo = new THREE.BufferGeometry();
      mPos = new THREE.BufferAttribute(new Float32Array(n * 12), 3).setUsage(THREE.DynamicDrawUsage);
      mUv = new THREE.BufferAttribute(new Float32Array(n * 8), 2).setUsage(THREE.DynamicDrawUsage);
      const nor = new Float32Array(n * 12); for (let i = 0; i < n * 4; i++) nor[i * 3 + 2] = 1;
      const ix = []; for (let i = 0; i < n; i++) { const o = i * 4; ix.push(o, o + 2, o + 1, o + 2, o + 3, o + 1); }
      geo.setAttribute('position', mPos); geo.setAttribute('uv', mUv); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setIndex(ix);
      merged = new THREE.Mesh(geo, mat);
      merged.frustumCulled = false;
      merged.matrixAutoUpdate = false;
      merged.customDepthMaterial = depthMat;
      merged.visible = shown;
      scene.add(merged);
      parts = atlas.parts.map((p, i) => {
        const g0 = partGeometry(THREE, p, PPU);
        const base = Float32Array.from(g0.attributes.position.array);
        g0.dispose();
        const mesh = new THREE.Object3D();
        const pivotObj = new THREE.Object3D();
        pivotObj.position.fromArray(p.pivot);
        bones[p.bone].add(pivotObj);
        return { ...p, i, base, mesh, pivotObj, endObj: p.end ? bones[p.end] : null, endUp: p.name === 'torso', signed: /Arm|^weapon$|^offhand$|^coat$/.test(p.name), yawBone: p.bone === 'neck' ? 'neck' : 'hips', k: -1, ti: -1, rq: null };
      });
      api.atlas = atlas;
      applySheath();
    }
    function setColors(colors) {
      palData.set(G.palette(colors));
      palTex.needsUpdate = true;
      api.palette = palData;
    }
    function setCell(p, k, ti) {
      if (p.k === k && p.ti === ti) return;
      p.k = k; p.ti = ti;
      const c = p.cell, W = atlas.atlasW, H = atlas.atlasH, rowY = p.rows[ti];
      const u0 = k * c.w / W, u1 = (k + 1) * c.w / W, vt = 1 - rowY / H, vb = 1 - (rowY + c.h) / H;
      const a = mUv.array, o = p.i * 8;
      a[o] = u0; a[o + 1] = vt; a[o + 2] = u1; a[o + 3] = vt; a[o + 4] = u0; a[o + 5] = vb; a[o + 6] = u1; a[o + 7] = vb;
      mUv.needsUpdate = true;
    }

    // ---------- animation thủ tục (đứng, đi, chạy, cầm vũ khí) ----------
    const A = { phase: 0, walkW: 0, runW: 0, armW: 0, airW: 0, vaultW: 0, shieldW: 0, blockW: 0, aimW: 0, t: 0, stepCount: 0, act: null, yawOff: 0, hipsDY: 0, lastStance: null };
    // thế thủ khi đứng / đi (Euler XYZ, quy ước trong anims.js)
    const STANCE = {
      sword1h: { shoulderR: [-0.35, 0, -0.22], elbowR: [-1.0, 0, 0], gripR: [-1.2, 0, 0] },
      sword2h: { shoulderR: [-0.5, 0.45, -0.05], elbowR: [-1.25, 0, 0], gripR: [-1.05, 0, 0.35] },
      spear:   { shoulderR: [0.2, 0, -0.18], elbowR: [-1.35, 0, 0], gripR: [-0.55, 0, 0.12] },
      bow:     { shoulderL: [-0.2, 0, 0.14], elbowL: [-0.5, 0, 0], gripL: [-1.45, 0, 0] },
      wand:    { shoulderR: [-0.15, 0, -0.2], elbowR: [-0.85, 0, 0], gripR: [-0.75, 0, 0] },
      staff:   { shoulderR: [-0.3, 0.1, -0.3], elbowR: [-1.3, 0, 0], gripR: [-1.45, 0, 0] },
      // song dao / song đao: hai tay thủ thế đối xứng, mũi chĩa ra trước
      dual:    { shoulderR: [-0.35, 0, -0.22], elbowR: [-1.0, 0, 0], gripR: [-1.2, 0, 0], shoulderL: [-0.35, 0, 0.22], elbowL: [-1.0, 0, 0], gripL: [-1.2, 0, 0] },
      // nỏ: hai tay bưng ngang hông, báng nỏ chĩa ra trước
      // nỏ: bưng chéo trước ngực như cầm súng (đầu nỏ chếch lên trước-trái, tay phải đỡ báng ngang hông)
      xbow:    { shoulderL: [-0.3, 0, 0.15], elbowL: [-1.4, 0, 0], gripL: [-0.9, 0, 0.6], shoulderR: [-0.5, 0, -0.25], elbowR: [-1.1, 0, 0] },
    };
    function locomotion(dt, s) {
      A.t += dt;
      const moving = s.moving && (!A.act || A.act.def.upper);   // đang ra đòn thì chân theo keyframe (anim upper: chỉ thân trên, chân vẫn bước)
      A.walkW += ((moving ? 1 : 0) - A.walkW) * Math.min(1, dt * 8);
      A.runW += ((moving && s.run ? 1 : 0) - A.runW) * Math.min(1, dt * 6);
      A.armW += ((s.armed ? 1 : 0) - A.armW) * Math.min(1, dt * 6);
      const prevPhase = A.phase;
      if (moving) A.phase += dt * (s.speed ? 8.5 * Math.pow(Math.max(0.5, s.speed) / 2.2, 0.62) : 8.5 + 4.5 * A.runW);   // nhịp bước khớp tốc độ (không trượt chân)
      if (s.phase != null) { A.phase = s.phase; A.walkW = 1; A.runW = s.run ? 1 : 0; }
      if (Math.floor(prevPhase / Math.PI) !== Math.floor(A.phase / Math.PI)) A.stepCount++;
      const p = A.phase, w = A.walkW, r = A.runW, idle = 1 - w, aw = A.armW;
      const sn = Math.sin(p), asn = Math.abs(sn);
      const breath = Math.sin(A.t * 2.1);
      const b = bones;
      // thân: đi thì thấp nhất lúc hai chân dạng; chạy thì thấp nhất lúc chân chụm (tiếp đất), bổng lên lúc bay
      const lean = 0.04 * w + 0.2 * r;
      const bob = w * ((1 - r) * -0.022 * asn + r * (0.018 - 0.05 * (1 - asn))) + idle * 0.006 * breath;
      b.hips.position.set(0.018 * sn * w * (1 - 0.4 * r), B.hipsY + bob, 0);   // dồn trọng tâm sang chân trụ
      b.hips.rotation.set(lean, 0.1 * sn * w, 0.04 * sn * w);
      b.neck.rotation.set(-0.03 * w - 0.12 * r + idle * 0.03 * Math.sin(A.t * 1.3), -0.08 * sn * w, -0.04 * sn * w);
      // chân: đùi lắc, gối gập khi vung lên; chạy thì gót đá cao ra sau (nhìn từ sau thấy rõ đế giày)
      const amp = 0.5 + 0.42 * r;
      for (const [side, ph, s] of [['L', 0, 1], ['R', Math.PI, -1]]) {
        const s1 = Math.sin(p + ph), c1 = Math.cos(p + ph + 0.55 * r);
        b['hip' + side].rotation.set((-amp * s1 - lean) * w, 0, s * 0.035 * w);
        b['knee' + side].rotation.set((0.1 + (0.72 + 1.0 * r) * Math.max(0, c1)) * w, 0, 0);
        b['ankle' + side].rotation.set(0, 0, 0);
      }
      // tay: đánh ngược chân; chạy thì khuỵu khuỷu, dang nhẹ ra ngoài để nhìn từ sau vẫn thấy
      const armAmp = 0.38 + 0.5 * r;
      for (const [side, s] of [['L', 1], ['R', -1]]) {
        const sw = s * armAmp * sn * w;
        b['shoulder' + side].rotation.set(sw + idle * 0.04 * Math.sin(A.t * 1.7 + (s < 0 ? 1 : 0)), 0, s * (0.1 + 0.18 * r + idle * 0.03 * breath));
        b['elbow' + side].rotation.set(-(0.2 + 0.25 * Math.max(0, -s * sn) + 1.0 * r) * w - idle * 0.12, 0, 0);
        b['grip' + side].rotation.set(0, 0, 0);
      }
      // thế cầm vũ khí theo lớp (trộn theo armW); tay trái của vũ khí 2 tay do IK lo
      const st = STANCE[s.stance || A.lastStance];
      if (s.stance) A.lastStance = s.stance;
      if (aw > 0.001 && st) {
        for (const [bn, v] of Object.entries(st)) {
          const rr = b[bn].rotation, sw = bn.endsWith('R') && bn.startsWith('shoulder') ? -0.15 * sn * w : 0;
          rr.set(rr.x + (v[0] + sw - rr.x) * aw, rr.y + (v[1] - rr.y) * aw, rr.z + (v[2] - (bn === 'shoulderR' ? 0.1 * r : 0) - rr.z) * aw);
        }
      }
      // (Tactics Fantasy) dáng đứng chờ riêng theo vai trò / vũ khí, như tướng TFT: luôn sẵn sàng chiến đấu, mỗi kiểu một nhịp
      if (s.idlePose && idle > 0.01) idlePose(s.idlePose, A.t + (s.idleSeed || 0), idle * (1 - A.blockW));
      // khiên: tay trái hơi co, khiên ốp cẳng tay
      A.shieldW += ((s.shield ? 1 : 0) - A.shieldW) * Math.min(1, dt * 6);
      // (tay cầm khiên do IK đặt trong procedural: mặt khiên luôn hướng ra trước)
      A.yawOff = 0; A.hipsDY = 0;
      airClimbPose(dt, s);
    }
    // ---------- (Tactics Fantasy) dáng đứng chờ: [x, y, z] mục tiêu mỗi xương + dao động theo nhịp riêng ----------
    function idlePose(kind, t, w) {
      const b = bones, br = Math.sin(t * 2.1), sl = Math.sin(t * 1.15), fast = Math.abs(Math.sin(t * 4.6));
      const P = (bn, x, y, z) => mixR(b[bn], x, y, z, w);
      const dy = (v) => { b.hips.position.y += v * w; };
      switch (kind) {
        case 'warrior':   // thế thủ kiếm: chân trước chân sau, vặn hông, kiếm giơ chếch trước ngực, nhún thở mạnh
          P('hips', 0.1, -0.32 + 0.04 * sl, 0); P('neck', 0.04, 0.3, 0);
          P('hipL', -0.42, 0, 0.14); P('kneeL', 0.5 + 0.05 * br, 0, 0); P('hipR', 0.28, 0, -0.14); P('kneeR', 0.32 + 0.05 * br, 0, 0);
          P('shoulderR', -1.05 + 0.06 * br, 0, -0.32); P('elbowR', -1.25, 0, 0); P('gripR', -0.55, 0, 0);
          P('shoulderL', -0.55, 0, 0.38); P('elbowL', -1.05, 0, 0); dy(-0.07 - 0.012 * br); break;
        case 'heavy':     // đại kiếm / rìu: vác chéo vai, đứng dạng chân vững, thở nặng chậm
          P('hips', 0.06, -0.45, 0); P('neck', 0.02, 0.42, 0);
          P('hipL', -0.25, 0, 0.22); P('kneeL', 0.3, 0, 0); P('hipR', 0.2, 0, -0.22); P('kneeR', 0.25, 0, 0);
          P('shoulderR', -2.35 + 0.05 * sl, 0, -0.55); P('elbowR', -1.6, 0, 0); P('gripR', -0.4, 0, 0.5);
          P('shoulderL', -0.4, 0, 0.3); P('elbowL', -0.6, 0, 0); dy(-0.05 - 0.016 * sl); break;
        case 'tank':      // khiên dựng trước người, khom thấp, nặng nề
          P('hips', 0.14, -0.18, 0); P('neck', -0.04, 0.16, 0);
          P('hipL', -0.48, 0, 0.18); P('kneeL', 0.62, 0, 0); P('hipR', 0.22, 0, -0.18); P('kneeR', 0.45, 0, 0);
          P('shoulderR', -0.55, 0, -0.3); P('elbowR', -1.1, 0, 0); P('gripR', -0.9, 0, 0); dy(-0.09 - 0.01 * sl); break;
        case 'assassin':  // khom sâu, người đổ tới, hai lưỡi dao một trước một ngược, nhún liên tục trên mũi chân
          P('hips', 0.42, -0.25, 0); P('neck', -0.32, 0.25, 0);
          P('hipL', -0.85, 0, 0.2); P('kneeL', 1.05, 0, 0); P('hipR', 0.05, 0, -0.2); P('kneeR', 0.95, 0, 0);
          P('shoulderR', -0.75, 0, -0.55); P('elbowR', -1.5, 0, 0); P('gripR', -0.4, 0, 0);
          P('shoulderL', 0.35, 0, 0.5); P('elbowL', -1.25, 0, 0); P('gripL', -1.8, 0, 0); dy(-0.16 + 0.03 * fast); break;
        case 'archer':    // đứng nghiêng, cung giương chéo trước người, tay phải đặt tên lên dây; đầu quét nhìn xa
          P('hips', 0.0, -0.55, 0.05); P('neck', 0.02, 0.55 + 0.25 * Math.sin(t * 0.55), 0);
          P('hipL', -0.2, 0, 0.2); P('kneeL', 0.2, 0, 0); P('hipR', 0.12, 0, -0.14); P('kneeR', 0.08, 0, 0);
          P('shoulderL', -1.0, 0, 0.25); P('elbowL', -0.35, 0, 0);
          P('shoulderR', -1.25 + 0.05 * br, 0, -0.1); P('elbowR', -1.9, 0, 0); dy(-0.01 - 0.008 * br); break;
        case 'gunner':    // bưng nỏ chéo ngực, mũi chĩa xuống đất, xoay nhẹ
          P('hips', 0.05, -0.3 + 0.05 * sl, 0); P('neck', 0, 0.3, 0);
          P('hipL', -0.3, 0, 0.12); P('kneeL', 0.3, 0, 0); P('hipR', 0.15, 0, -0.12); P('kneeR', 0.15, 0, 0); dy(-0.03 - 0.008 * br); break;
        case 'mage':      // gậy chống xuống đất phía trước, tay kia ngửa lòng bàn tay vờn phép, người lơ lửng nhẹ
          P('hips', -0.03, -0.12, 0); P('neck', 0.08, 0.1, 0);
          P('hipL', -0.1, 0, 0.08); P('kneeL', 0.1, 0, 0); P('hipR', 0.08, 0, -0.08); P('kneeR', 0.1, 0, 0);
          P('shoulderR', -0.6, 0, -0.32); P('elbowR', -0.5, 0, 0); P('gripR', -1.55, 0, 0);
          P('shoulderL', -1.25 + 0.12 * sl, 0.2, 0.55); P('elbowL', -1.2 + 0.1 * sl, 0, 0); P('gripL', -0.6, 0, 0); dy(0.02 + 0.025 * sl); break;
        case 'caster':    // đũa phép giơ cao xoay vòng nhỏ, tay kia sau lưng
          P('hips', 0, -0.2, 0); P('neck', 0.06, 0.2, 0);
          P('hipL', -0.18, 0, 0.1); P('kneeL', 0.18, 0, 0); P('hipR', 0.12, 0, -0.08);
          P('shoulderR', -1.7 + 0.12 * Math.sin(t * 2.6), 0.15 * Math.cos(t * 2.6), -0.25); P('elbowR', -0.7, 0, 0); P('gripR', -0.5, 0, 0);
          P('shoulderL', 0.45, 0, 0.12); P('elbowL', -1.1, 0, 0); dy(-0.01 * br); break;
        case 'support':   // hai tay chắp trước ngực, cúi đầu cầu nguyện, đung đưa êm
          P('hips', 0.02, 0, 0.03 * sl); P('neck', 0.22, 0, -0.03 * sl);
          P('hipL', -0.05, 0, 0.05); P('hipR', 0.05, 0, -0.05); P('kneeL', 0.08, 0, 0); P('kneeR', 0.08, 0, 0);
          P('shoulderL', -0.95, 0, 0.5); P('elbowL', -1.7, 0, 0); P('shoulderR', -0.95, 0, -0.5); P('elbowR', -1.7, 0, 0); dy(-0.01 * br); break;
        case 'bard':      // lắc lư theo nhịp, tay gảy đàn
          P('hips', 0.02, 0.1 * Math.sin(t * 2.4), 0.09 * Math.sin(t * 2.4)); P('neck', 0.05, 0, -0.12 * Math.sin(t * 2.4));
          P('hipL', -0.1 - 0.1 * Math.sin(t * 2.4), 0, 0.08); P('kneeL', 0.15 + 0.15 * Math.max(0, Math.sin(t * 2.4)), 0, 0); P('hipR', 0.05, 0, -0.08);
          P('shoulderL', -0.95, 0, 0.42); P('elbowL', -1.25, 0, 0); P('shoulderR', -0.7, 0, -0.18); P('elbowR', -1.35 + 0.22 * Math.sin(t * 9), 0, 0);
          dy(-0.015 * Math.abs(Math.sin(t * 2.4))); break;
        case 'brawler':   // tay không: hai nắm đấm che cằm, nhún bật trên mũi chân như võ sĩ
          P('hips', 0.12, -0.35, 0); P('neck', 0.1, 0.32, 0);
          P('hipL', -0.4, 0, 0.16); P('kneeL', 0.48, 0, 0); P('hipR', 0.22, 0, -0.16); P('kneeR', 0.4, 0, 0);
          P('shoulderL', -1.55, 0, -0.3); P('elbowL', -2.2, 0, 0); P('shoulderR', -1.35, 0, 0.35); P('elbowR', -2.3, 0, 0);
          dy(-0.08 + 0.035 * fast); break;
        case 'spear':     // thế thương: chân trước rộng, mũi thương chĩa thấp ra trước
          P('hips', 0.12, -0.55, 0); P('neck', 0.02, 0.5, 0);
          P('hipL', -0.6, 0, 0.18); P('kneeL', 0.62, 0, 0); P('hipR', 0.38, 0, -0.18); P('kneeR', 0.3, 0, 0);
          P('shoulderR', -0.25 + 0.05 * br, 0, -0.25); P('elbowR', -1.1, 0, 0); P('gripR', -1.5, 0, 0); dy(-0.08 - 0.012 * br); break;
      }
    }
    // ---------- tư thế nhảy / rơi và leo vách (trộn đè lên chuyển động thủ tục) ----------
    const mixR = (bone, x, y, z, w) => { const r = bone.rotation; r.set(r.x + (x - r.x) * w, r.y + (y - r.y) * w, r.z + (z - r.z) * w); };
    function airClimbPose(dt, s) {
      A.airW += ((s.air ? 1 : 0) - A.airW) * Math.min(1, dt * 14);
      A.vaultW += ((s.vault ? 1 : 0) - A.vaultW) * Math.min(1, dt * 22);
      A.swimW = (A.swimW || 0) + ((s.swim ? 1 : 0) - (A.swimW || 0)) * Math.min(1, dt * 8);
      if (A.swimW > 0.002) {
        // bơi ếch: người ngả tới, ngẩng đầu; tay quạt vòng (đưa ra trước → quạt ra hai bên → thu về ngực), chân đạp
        const w = A.swimW, mv = A.walkW, ph = A.t * (2.6 + 2.2 * mv), sn = Math.sin(ph), cs = Math.cos(ph);
        const b = bones;
        mixR(b.hips, 0.35 + 0.35 * mv, 0, 0, w); mixR(b.neck, -0.45 - 0.3 * mv, 0, 0, w);
        for (const [side, sg] of [['L', 1], ['R', -1]]) {
          mixR(b['shoulder' + side], -1.5 - 0.5 * sn, 0, sg * (0.35 + 0.55 * Math.max(0, cs)), w);
          mixR(b['elbow' + side], -1.3 + 0.9 * Math.max(0, sn), 0, 0, w);
          mixR(b['hip' + side], -0.35 - 0.3 * Math.max(0, -sn) * (sg > 0 ? 1 : 1), 0, sg * (0.15 + 0.2 * Math.max(0, cs)), w);
          mixR(b['knee' + side], 0.5 + 0.7 * Math.max(0, -sn), 0, 0, w);
        }
      }
      const b = bones;
      if (A.airW > 0.002) {
        // lên: co một gối, tay hất lên; xuống: duỗi chân đón đất, tay dang giữ thăng bằng
        const w = A.airW, up = clamp((s.vy || 0) / 8, -1, 1), dn = Math.max(0, -up);
        mixR(b.hipL, -1.0 + 0.5 * dn, 0, 0.06, w); mixR(b.kneeL, 1.5 - 0.7 * dn, 0, 0, w);
        mixR(b.hipR, 0.25 - 0.35 * dn, 0, -0.06, w); mixR(b.kneeR, 0.55, 0, 0, w);
        mixR(b.shoulderL, -0.9 * Math.max(0, up) + 0.2 * dn, 0, 0.55 + 0.5 * dn, w);
        mixR(b.shoulderR, -0.4 * Math.max(0, up) + 0.2 * dn, 0, -0.65 - 0.5 * dn, w);
        mixR(b.elbowL, -0.6, 0, 0, w); mixR(b.elbowR, -0.5, 0, 0, w);
        mixR(b.hips, 0.08 + 0.1 * up, 0, 0, w); mixR(b.neck, -0.1 * up, 0, 0, w);
      }
      if (A.vaultW > 0.002) {
        // trèo mép (tay do IK đặt lên mép, xem procedural): a = bật lên co chân, b = đu kéo, gối phải vắt lên mép, c = đứng dậy
        const w = A.vaultW, u = s.vault ? s.vault.u : 1;
        const sm = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
        const a = sm(0, 0.3, u), bb = sm(0.3, 0.72, u), keep = 1 - sm(0.72, 1, u);
        mixR(b.hipL, (-0.9 * a + 0.5 * bb) * keep, 0, 0.1, w); mixR(b.kneeL, (1.5 * a - 0.4 * bb) * keep, 0, 0, w);
        mixR(b.hipR, (-0.6 * a - 1.1 * bb) * keep, 0, -0.1, w); mixR(b.kneeR, (1.1 * a + 0.9 * bb) * keep, 0, 0, w);
        mixR(b.hips, (0.1 * a + 0.55 * bb) * keep, 0, 0, w); mixR(b.neck, (-0.4 * a + 0.3 * bb) * keep, 0, 0, w);
      }
    }

    // ---------- animation keyframe (dữ liệu trong anims.js) ----------
    // track xương: [[t, x, y, z, ease?], ...]; track số (yaw, hipsDY): [[t, v, ease?], ...]
    // Trước key đầu tiên: nội suy từ tư thế lúc bắt đầu → nối mượt từ bất kỳ trạng thái nào.
    function readChannel(ch) {
      if (ch === 'yaw') return [A.yawOff];
      if (ch === 'hipsDY') return [A.hipsDY];
      const r = bones[ch].rotation; return [r.x, r.y, r.z];
    }
    function play(name, o = {}) {
      const def = ANIMS[name];
      if (!def || !atlas) return false;
      const start = {};
      for (const ch in def.tracks) if (ch === 'yaw' || ch === 'hipsDY' || bones[ch]) start[ch] = readChannel(ch);
      A.act = { name, def, t: o.freezeAt ?? 0, speed: o.speed || 1, start, freeze: o.freezeAt != null, holdAt: o.holdAt ?? null };
      return true;
    }
    // LẤY ĐÀ (người dùng chốt 2026-10-11: mọi đòn của quái / trùm phải có tư thế chuẩn bị nhìn ra được):
    // play(name, { holdAt }) chạy tới holdAt rồi GIỮ tư thế đó; resume() cho chạy tiếp từ chính tư thế đang giữ (không giật về đầu)
    function resume(name, speed) { const a = A.act; if (!a || (name && a.name !== name)) return false; a.holdAt = null; if (speed) a.speed = speed; return true; }
    const holding = name => !!(A.act && A.act.holdAt != null && (!name || A.act.name === name));
    function stop() { A.act = null; }
    function sampleTrack(keys, t, start) {
      let pt = 0, pv = start;
      for (const k of keys) {
        const ease = typeof k[k.length - 1] === 'string' ? k[k.length - 1] : 'inout';
        const v = k.slice(1, typeof k[k.length - 1] === 'string' ? -1 : undefined);
        if (t <= k[0]) {
          const u = EASE[ease](k[0] > pt ? (t - pt) / (k[0] - pt) : 1);
          return v.map((x, i) => pv[i] + (x - pv[i]) * u);
        }
        pt = k[0]; pv = v;
      }
      return pv;
    }
    function applyAction(dt) {
      const a = A.act;
      if (!a) return;
      if (!a.freeze) { a.t += dt * a.speed; if (a.holdAt != null && a.t > a.holdAt) a.t = a.holdAt; }
      const def = a.def;
      const w = def.hold ? 1 : clamp((def.dur - a.t) / (def.blendOut ?? 0.12), 0, 1);
      for (const ch in a.start) {
        const v = sampleTrack(def.tracks[ch], a.t, a.start[ch]);
        if (ch === 'yaw') A.yawOff = wrap(v[0]) * w;
        else if (ch === 'hipsDY') A.hipsDY = v[0] * w * (def.hipsRel ? B.hipsY : 1);   // hipsRel: tỉ lệ theo chiều cao hông (nằm sát đất với mọi dáng người)
        else { const r = bones[ch].rotation; r.set(r.x + wrap(v[0] - r.x) * w, r.y + wrap(v[1] - r.y) * w, r.z + wrap(v[2] - r.z) * w); }
      }
      bones.hips.position.y += A.hipsDY;
      if (def.spin) {
        // lộn vòng quanh tâm khối cuộn (cách hông L lên trên) thay vì quanh khớp hông → không cắm đầu xuống đất
        const th = bones.hips.rotation.x, L = B.torsoH * 0.6;
        bones.hips.position.y += (L - L * Math.cos(th)) * w;
        bones.hips.position.z -= L * Math.sin(th) * w;
      }
      if (!def.hold && a.t >= def.dur) A.act = null;
    }

    // ---------- IK hai đoạn cho cánh tay ----------
    const _q = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _m4 = new THREE.Matrix4();
    const _S = new THREE.Vector3(), _E = new THREE.Vector3(), _D = new THREE.Vector3(), _P = new THREE.Vector3(), _T = new THREE.Vector3();
    const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
    // xoay xương sao cho trục -Y của nó chĩa theo dir (thế giới), trục Z gần với zHint
    function setDir(bone, dir, zHint) {
      _y.copy(dir).normalize().negate();
      _z.copy(zHint).addScaledVector(_y, -zHint.dot(_y));
      if (_z.lengthSq() < 1e-6) _z.set(0, 0, 1).addScaledVector(_y, -_y.z);
      _z.normalize();
      _x.crossVectors(_y, _z);
      _m4.makeBasis(_x, _y, _z);
      _q.setFromRotationMatrix(_m4);
      bone.parent.getWorldQuaternion(_qp);
      bone.quaternion.copy(_qp.invert().multiply(_q));
      bone.updateMatrixWorld(true);
    }
    // đưa điểm nắm (grip) của tay về target; pole: hướng khuỷu tay; handZ: hướng trục Z cẳng tay
    const _pole = new THREE.Vector3(), _fw = new THREE.Vector3(), _hz = new THREE.Vector3();
    function solveArm(side, target, pole, handZ) {
      const sh = bones['shoulder' + side];
      sh.getWorldPosition(_S);
      const L1 = B.armUp, L2 = B.armLow + B.limbR * 0.55;
      _D.subVectors(target, _S);
      const d = clamp(_D.length(), Math.abs(L1 - L2) + 1e-3, (L1 + L2) * 0.999);
      _D.normalize();
      const cosA = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
      _P.copy(pole).addScaledVector(_D, -pole.dot(_D)).normalize();
      _E.copy(_S).addScaledVector(_D, L1 * cosA).addScaledVector(_P, L1 * sinA);
      _T.copy(_S).addScaledVector(_D, d);
      setDir(sh, _x.subVectors(_E, _S), _fw);
      setDir(bones['elbow' + side], _y.subVectors(_T, _E), handZ);
    }
    // hướng trong không gian nhân vật (theo hông) → thế giới
    const charDir = (out, x, y, z) => out.set(x, y, z).applyQuaternion(root.quaternion);
    const _bowDir = new THREE.Vector3(), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qs = new THREE.Quaternion();
    const _g2 = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _aim = new THREE.Vector3(), _sp = new THREE.Vector3();
    function procedural(dt, s) {
      const b = bones;
      A.aimW += ((s.aim ? 1 : 0) - A.aimW) * Math.min(1, dt * 16);
      A.blockW += ((s.block || 0) - A.blockW) * Math.min(1, dt * 18);
      // ----- đỡ khiên: cẳng tay trái ngang trước ngực, khom gối -----
      if (A.blockW > 0.002 && (s.shield || s.guard)) {
        const w = A.blockW;
        mixR(b.hips, 0.12, 0.2, 0, w); mixR(b.neck, -0.05, -0.15, 0, w);
        const lw = w * (1 - A.walkW);                    // đứng yên thì thủ thế, đang đi thì chân vẫn bước
        mixR(b.hipL, -0.45, 0, 0.1, lw); mixR(b.kneeL, 0.55, 0, 0, lw);
        mixR(b.hipR, 0.15, 0, -0.12, lw); mixR(b.kneeR, 0.35, 0, 0, lw);
        b.hips.position.y -= 0.05 * w;
        if (!s.shield) {                                 // THỦ THẾ TAY KHÔNG (Võ Sư): hai cẳng tay dựng trước mặt, nắm đấm ngang cằm
          mixR(b.shoulderL, -1.6, 0, -0.35, w); mixR(b.elbowL, -2.25, 0, 0, w);
          mixR(b.shoulderR, -1.5, 0, 0.35, w); mixR(b.elbowR, -2.3, 0, 0, w);
          mixR(b.neck, 0.12, -0.15, 0, w);
        }
      }
      // ----- giương cung: nghiêng người, vai trái dẫn, đầu nhìn mục tiêu -----
      if (A.aimW > 0.002) {
        const w = A.aimW;
        mixR(b.hips, 0.05, -0.95, 0, w); mixR(b.neck, -0.05, 0.85, 0, w);
        mixR(b.hipL, -0.35, 0, 0.18, w); mixR(b.kneeL, 0.3, 0, 0, w);
        mixR(b.hipR, 0.3, 0, -0.18, w); mixR(b.kneeR, 0.2, 0, 0, w);
        b.hips.position.y -= 0.03 * w;
      }
      syncBones();
      charDir(_fw, 0, 0, 1);
      if (A.aimW > 0.002 && s.aim) {
        // tay trái duỗi về hướng ngắm (cung dựng đứng), tay phải kéo dây về gò má
        _aim.copy(s.aim.dir).normalize();
        b.shoulderL.getWorldPosition(_S);
        const reach = (B.armUp + B.armLow) * 0.98;
        _T.copy(_S).addScaledVector(_aim, reach);
        solveArm('L', _T, charDir(_pole, 0.3, -1, -0.2), _up);
        b.gripL.rotation.set(1.5708, 0, 0); b.gripL.updateMatrixWorld(true);   // đầu mút chỉ xuống → cung (trục dài = Y tay cầm) dựng đứng, dây về phía người bắn
        b.gripL.getWorldPosition(_g2);
        const draw = s.aim.draw || 0;
        _sp.copy(_g2).addScaledVector(_aim, -(0.08 + 0.36 * draw)).addScaledVector(_up, 0.03);
        solveArm('R', _sp, charDir(_pole, -1, 0.15, -0.35), _up);
      }
      if (s.vault && s.vault.hand > 0.001) {
        // trèo mép: tay phải / trái nắm đúng điểm mép (IK), trộn theo trọng số tay
        const hw = s.vault.hand;
        for (const [side, tgt, px] of [['R', s.vault.edgeR, -0.6], ['L', s.vault.edgeL, 0.6]]) {
          const sh = b['shoulder' + side], el = b['elbow' + side];
          _qa.copy(sh.quaternion); _qb.copy(el.quaternion);
          solveArm(side, tgt, charDir(_pole, px, -0.5, -0.7), charDir(_hz, 0, 0, 1));
          if (hw < 0.999) { sh.quaternion.slerpQuaternions(_qa, _qs.copy(sh.quaternion), hw); el.quaternion.slerpQuaternions(_qb, _qs.copy(el.quaternion), hw); sh.updateMatrixWorld(true); }
        }
      } else if (s.grip2 && bones.gripR) {
        // vũ khí 2 tay: tay trái nắm vào điểm grip2 trên cán
        b.gripR.localToWorld(_g2.fromArray(s.grip2));
        solveArm('L', _g2, charDir(_pole, 0.7, -1, -0.4), charDir(_hz, 0, 0, 1));
      }
      // cung lúc không ngắm: cầm thả lỏng, thân cung nằm CHÉO — đầu trước chúc xuống đất ~45°, hơi chếch ra ngoài;
      // dây cung (−Z tay cầm) quay vào phía người
      if ((s.stance || A.lastStance) === 'bow' && A.armW > 0.5 && A.aimW < 0.5 && !s.aim) setDir(b.gripL, charDir(_bowDir, 0.12, -0.68, 0.72).normalize(), charDir(_hz, 1, 0, 0));
      // khiên tay trái: IK đặt bàn tay, trục Z cẳng tay (= pháp tuyến mặt khiên) hướng ra trước.
      // Thường: khiên bên hông trái, đung đưa theo bước; đỡ: khuỷu nâng trước vai, khiên che trước ngực.
      A.shieldW += ((s.shield && !s.vault && !(A.act && A.act.def.tracks.shoulderL) ? 1 : 0) - A.shieldW) * Math.min(1, dt * 10);
      if (A.shieldW > 0.01 && s.shield && !s.vault) {
        const sw = Math.sin(A.phase) * A.walkW, bw = A.blockW;
        const hx = 0.2 - 0.17 * bw, hy = B.hipsY + 0.06 + (B.torsoH * 0.42 - 0.06) * bw, hz = 0.1 + 0.05 * sw * (1 - bw) + 0.24 * bw;
        bones.hips.localToWorld(_T.set(hx, hy - B.hipsY, hz));
        const sh = b.shoulderL, el = b.elbowL;
        _qa.copy(sh.quaternion); _qb.copy(el.quaternion);
        solveArm('L', _T, charDir(_pole, 0.8 - 0.3 * bw, -0.6 + 1.2 * bw, -0.4 + 0.9 * bw), charDir(_hz, 0.35 * (1 - bw), 0, 1));
        if (A.shieldW < 0.999) { sh.quaternion.slerpQuaternions(_qa, _qs.copy(sh.quaternion), A.shieldW); el.quaternion.slerpQuaternions(_qb, _qs.copy(el.quaternion), A.shieldW); sh.updateMatrixWorld(true); }
      }
    }

    // ---------- chớp màu ----------
    const flashV = mat.userData.flash, flashC = new THREE.Color();
    let flashDecay = 6;
    function flash(hex, amount = 1, decay = 6) {
      flashC.set(hex); flashV.set(flashC.r, flashC.g, flashC.b, amount); flashDecay = decay;
    }
    let shown = true;
    function setVisible(v) { shown = v; if (merged) merged.visible = v; }
    // ---------- vũ khí / khiên đeo sau lưng ↔ cầm tay ----------
    let sheathOn = false;
    function applySheath() {
      for (const p of parts) {
        if (p.name !== 'weapon' && p.name !== 'offhand') continue;
        if (!p.home) p.home = { bone: p.bone, end: p.end ? bones[p.end] : null };
        const flat = !p.home.end;                                   // khiên: không có đầu mút → úp giữa lưng
        (sheathOn ? (flat ? bones.backO : bones.backW) : bones[p.home.bone]).add(p.pivotObj);
        if (!flat) {
          const L = p.len || 0.56;                                  // lưỡi chéo xuống hông trái, dài đúng chiều dài vũ khí
          bones.backWTip.position.set(0.42 * L, -0.91 * L, 0);
          p.endObj = sheathOn ? bones.backWTip : p.home.end;
        }
        p.sheathed = sheathOn; p.rq = null;
      }
    }
    function sheathe(on) { if (sheathOn === !!on) return; sheathOn = !!on; applySheath(); }

    // ---------- đặt mảnh mỗi khung ----------
    const _qLean = new THREE.Quaternion();
    const _R = new THREE.Vector3(), _C = new THREE.Vector3(), _rp = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Vector3(),
      _d = new THREE.Vector3(), _ps = new THREE.Vector3(), _cam = new THREE.Vector3(), _v = new THREE.Vector3(), _f = new THREE.Vector3(), _sk = new THREE.Vector3();
    const cP = Math.cos(G.PITCH), sP = Math.sin(G.PITCH), _qw = new THREE.Quaternion();
    // hướng nhìn của xương: đọc thẳng ma trận thế giới đã tính (không tính lại cả chuỗi xương cha)
    const yawM = o => { const e = o.matrixWorld.elements; return Math.atan2(e[8], e[10]); };
    function update(dt, s) {
      if (!atlas) return;
      locomotion(dt, s);
      applyAction(dt);
      root.position.copy(s.position);
      root.rotation.y = s.yaw + A.yawOff;
      syncRoot(); // IK trong procedural đọc vị trí thế giới của xương → gốc phải đúng khung này
      procedural(dt, s);
      flashV.w = Math.max(0, flashV.w - dt * flashDecay);
      root.position.copy(s.position);
      root.rotation.y = s.yaw + A.yawOff;
      syncBones();
      // (Tactics Fantasy) root bị phóng to → mảnh sprite (nằm thẳng trong scene) phải to theo, lưới pixel giãn theo
      const SC = root.scale.x, PS = PPU / SC;
      camera.getWorldPosition(_cam);
      const camYaw = s.camYaw;
      _R.set(Math.cos(camYaw), 0, -Math.sin(camYaw));
      _C.set(Math.sin(camYaw), 0, Math.cos(camYaw));
      _rp.setFromMatrixPosition(root.matrixWorld);
      const spin = A.act && A.act.def.spin, rootYaw = s.yaw + A.yawOff;
      const yaws = spin ? { hips: rootYaw, neck: rootYaw } : { hips: yawM(bones.hips), neck: yawM(bones.neck) };
      for (const p of parts) {
        // góc nhìn theo hướng xương gốc của mảnh (thân xoay theo hông khi vặn người ra đòn)
        const rel = wrap(yaws[p.yawBone] - camYaw);
        let k = ((Math.round(rel / (Math.PI * 2 / G.ANGLES)) % G.ANGLES) + G.ANGLES) % G.ANGLES;
        if (p.sheathed && !p.endObj) k = (k + G.ANGLES / 2) % G.ANGLES;      // khiên úp lưng: mặt khiên quay ra sau
        // VŨ KHÍ CẦM TAY (người dùng chốt 2026-10-15: katana / rìu / dao mất hình ở vài góc): lưỡi dẹt nhìn đúng ngang (góc 2, 6) chỉ còn
        // một vạch → dùng hình góc 45° kề bên (giữ phía vừa dùng, không lật qua lại)
        if (p.kind === 'weapon' && p.endObj && !p.sheathed && G.ANGLES === 8 && (k === 2 || k === 6)) k = p.kw === k + 1 ? k + 1 : p.kw === k - 1 ? k - 1 : (rel > 0 ? k - 1 : k + 1) % 8;
        if (p.kind === 'weapon') p.kw = k;
        // khớp chiếu lên mặt phẳng camera, khớp lưới pixel
        _p.setFromMatrixPosition(p.pivotObj.matrixWorld);
        _d.subVectors(_p, _rp);
        const sx = Math.round(_d.dot(_R) * PS) / PS, sy = Math.round(_d.y * PS) / PS;
        _ps.copy(_rp).addScaledVector(_R, sx).addScaledVector(_C, _d.dot(_C));
        _ps.y += sy;
        // độ lệch chiều sâu: đẩy dọc tia nhìn → hình chiếu không đổi
        // tay / vũ khí / khiên: nhìn từ trước thì nổi lên trước thân, nhìn từ SAU thì lùi ra sau thân (có dấu);
        // các mảnh khác giữ |cos| như cũ
        // đeo lưng: đảo dấu → nhìn từ trước thì nằm SAU thân, nhìn từ sau thì nổi lên trước lưng
        const cr = Math.cos(rel), bias = p.sheathed ? -(p.biasFront + (p.endObj ? 0.1 : 0.2)) * cr : p.bias + p.biasFront * (p.signed ? cr : Math.abs(cr));
        _v.subVectors(_cam, _ps).normalize();
        p.mesh.position.copy(_ps).addScaledVector(_v, bias * SC);
        // TÓC SAU LƯNG khi nằm (người dùng chốt 2026-10-15): cổ nằm ngang → mảng tóc dài văng ra thành cục lơ lửng; kéo về sát sau đầu,
        // co ngắn theo độ nghiêng của cổ (đứng thẳng: giữ nguyên)
        if (p.name === 'hairBack') {
          _f.set(0, 1, 0).applyQuaternion(bones.neck.getWorldQuaternion(_qw));
          const up = Math.max(0, _f.y);
          if (up < 0.8) { _e.setFromMatrixPosition(bones.neck.matrixWorld); p.mesh.position.lerp(_e.addScaledVector(_v, (bias + 0.05) * SC), 1 - up / 0.8); }
          p.hairK = 0.45 + 0.55 * Math.min(1, up / 0.8);
        }
        let ti = 0, sy2 = 1;
        if (p.endObj) {
          _e.setFromMatrixPosition(p.endObj.matrixWorld);
          // điểm mà khớp con hiện ra trên mặt phẳng của mảnh (giao tia camera→khớp con với mặt phẳng)
          _v.subVectors(_e, _cam);
          const tt = (_ps.dot(_C) - _cam.dot(_C)) / Math.min(-1e-4, _v.dot(_C));
          const X = _v.multiplyScalar(tt).add(_cam).sub(_ps);
          const tu = X.dot(_R), tv = X.y, lt = Math.hypot(tu, tv) / SC;
          if (p.tilts) {
            // độ chĩa về phía camera trong không gian ô sprite (đã nghiêng PITCH)
            _d.subVectors(_e, _p).normalize();
            const u = _d.dot(_R), v = _d.y, w = _d.dot(_C);
            const y2 = v * cP - w * sP, z2 = v * sP + w * cP;
            const tau = Math.atan2(z2, Math.hypot(u, y2));
            let best = 1e9;
            p.tilts.forEach((tl, i) => { const e = Math.abs(tl - tau); if (e < best) { best = e; ti = i; } });
            sy2 = clamp(lt / Math.max(0.02, p.len * Math.cos(p.tilts[ti])), 0.72, 1.3);
          }
          // xoay theo hướng đầu mút; xương chĩa thẳng vào camera thì giữ góc cũ (tránh giật)
          if (lt > p.len * 0.25 || p.rq === null) {
            const ang = p.endUp ? Math.atan2(-tu, tv) : Math.atan2(tu, -tv), q = Math.round(ang / STEP);
            if (p.rq === null || Math.abs(wrap(ang - p.rq * STEP)) > STEP * 0.68) p.rq = q;
          }
        }
        // VÁY (người dùng chốt 2026-10-15: ngồi / nằm thì váy vẫn dựng đứng trông rất dị): xoay theo hướng hông → giữa hai đầu gối
        // (ngồi: phủ dọc theo đùi; nằm: nằm theo thân; bước đi: đung đưa nhẹ), co ngắn khi đùi chĩa về phía camera
        if (p.name === 'skirt') {
          _e.setFromMatrixPosition(bones.kneeL.matrixWorld); _sk.setFromMatrixPosition(bones.kneeR.matrixWorld); _e.add(_sk).multiplyScalar(0.5);
          _v.subVectors(_e, _cam);
          const tt = (_ps.dot(_C) - _cam.dot(_C)) / Math.min(-1e-4, _v.dot(_C));
          const X = _v.multiplyScalar(tt).add(_cam).sub(_ps), tu = X.dot(_R), tv = X.y, lt = Math.hypot(tu, tv) / SC, rest = B.thigh * cP;
          sy2 = clamp(lt / rest, 0.55, 1.05);
          if (lt > rest * 0.3 || p.rq === null) { const q = Math.round(Math.atan2(tu, -tv) / STEP); if (p.rq === null || Math.abs(q - p.rq) >= 1) p.rq = q; }
        }
        setCell(p, k, ti);
        let spinAng = 0;
        if (spin && !p.endObj) {
          // đang lộn: mảnh không có đầu mút (đầu, tóc) xoay theo trục dọc của xương gốc chiếu lên màn hình
          _f.set(0, 1, 0).applyQuaternion(bones[p.bone].getWorldQuaternion(_qw));
          spinAng = Math.round(Math.atan2(-_f.dot(_R), _f.y) / STEP) * STEP;
        }
        p.mesh.rotation.set(0, camYaw, p.endObj || p.name === 'skirt' ? p.rq * STEP : spinAng);
        p.mesh.scale.set(SC, SC * (p.name === 'hairBack' ? p.hairK ?? 1 : sy2), SC);
        // (Tactics Fantasy) ngả cả nhân vật về phía camera quanh gót chân: nhìn từ trên cao không bị bẹt
        if (s.lean) {
          _qLean.setFromAxisAngle(_R, -s.lean);
          p.mesh.position.sub(_rp).applyQuaternion(_qLean).add(_rp);
          p.mesh.quaternion.premultiply(_qLean);
        }
        // ghi 4 góc của mảnh (đã biến đổi) vào lưới chung
        p.mesh.updateMatrix();
        const e = p.mesh.matrix.elements, b = p.base, a = mPos.array, o = p.i * 12;
        for (let j = 0; j < 12; j += 3) {
          const x = b[j], y = b[j + 1], z = b[j + 2];
          a[o + j] = e[0] * x + e[4] * y + e[8] * z + e[12];
          a[o + j + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
          a[o + j + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        }
      }
      mPos.needsUpdate = true;
    }
    function weaponLine(base, tip, side = 'R') {
      const g = bones['grip' + side];
      if (!g) return;
      const L = B['weaponLen' + side] || 0.56;
      g.localToWorld(base.set(0, -Math.min(0.12, L * 0.25), 0));
      g.localToWorld(tip.set(0, -L, 0));
    }

    const api = {
      STANCE, root, setAppearance, setColors, update, play, stop, resume, holding, flash, setVisible, weaponLine, bones, sheathe, get sheathed() { return sheathOn; },
      // (Tactics Fantasy) gỡ hẳn nhân vật khỏi cảnh: các mảnh nằm thẳng trong scene, không nằm dưới root
      dispose() { if (merged) { scene.remove(merged); merged.geometry.dispose(); merged = null; } parts = []; scene.remove(root); mat.dispose(); palTex.dispose(); },
      setFade: a => { mat.userData.fade.value = a; },   // 1 = hiện rõ, 0 = ẩn (dither; bóng đổ vẫn giữ)
      anim: A, atlas: null, palette: null, material: mat,
      get dims() { return B; }, get action() { return A.act; },
    };
    return api;
  }

  // =====================================================================
  //  Đồ vật: slime (billboard 8 góc, 3 tâm trạng), vũ khí (nằm đất / biểu tượng)
  // =====================================================================
  function createProps(THREE, { PPU = 32 } = {}) {
    const G = window.HD2DCharGen;
    const atlas = G.buildProps();
    const idxTex = indexTexture(THREE, atlas);
    const palData = G.palette();
    const palTex = paletteTexture(THREE, palData);
    const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: 0.5 });
    depthMat.map = idxTex; depthMat.needsUpdate = true;
    const byName = Object.fromEntries(atlas.parts.map(p => [p.name, p]));
    // quad một mảnh, vật liệu riêng (để chớp màu riêng từng con); colors: đổi bảng màu riêng (vd. màu slime)
    const palCache = {};
    function quad(name, { colors } = {}) {
      const part = byName[name];
      let pt = palTex;
      if (colors) { const key = JSON.stringify(colors); pt = palCache[key] ||= paletteTexture(THREE, G.palette(colors)); }
      const mat = paletteMaterial(THREE, pt);
      mat.map = idxTex;
      mat.userData.tex.value.set(atlas.atlasW, atlas.atlasH);
      const mesh = new THREE.Mesh(partGeometry(THREE, part, PPU), mat);
      mesh.castShadow = true;
      mesh.customDepthMaterial = depthMat;
      let cur = '', ck = -1;
      return {
        mesh, material: mat, flash: mat.userData.flash,
        set(n, k) { if (n === cur && k === ck) return; cur = n; ck = k; setUV(mesh.geometry, atlas, byName[n], k, 0); },
      };
    }
    // ảnh màu (canvas) của một ô — dùng làm biểu tượng HUD
    function icon(name, k = 0, scale = 3) {
      const p = byName[name], c = p.cell;
      const cv = document.createElement('canvas'); cv.width = c.w * scale; cv.height = c.h * scale;
      const full = G.preview(atlas, palData, 1);
      const ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false;
      ctx.drawImage(full, k * c.w, p.rows[0], c.w, c.h, 0, 0, cv.width, cv.height);
      return cv;
    }
    return { atlas, quad, icon, parts: byName };
  }

  // kho atlas dùng chung: lưu / nạp sẵn từ IndexedDB (three/atlasStore.ts) để vào trận không phải dựng lại từng con
  const atlasKey = opts => JSON.stringify(opts);
  const atlasCache = {
    key: atlasKey,
    has: key => ATLAS_CACHE.has(key),
    get: key => ATLAS_CACHE.get(key)?.atlas || null,
    put(THREE, key, atlas) { if (!ATLAS_CACHE.has(key)) ATLAS_CACHE.set(key, { atlas, idx: indexTexture(THREE, atlas) }); },
    /** Dựng atlas (nếu chưa có) và trả về. */
    bake(THREE, opts) {
      const key = atlasKey(opts);
      let C = ATLAS_CACHE.get(key);
      if (!C) { const at = window.HD2DCharGen.build(opts); C = { atlas: at, idx: indexTexture(THREE, at) }; ATLAS_CACHE.set(key, C); }
      return { key, atlas: C.atlas };
    },
  };

  window.HD2DRig = { create, createProps, atlasCache };
})();
