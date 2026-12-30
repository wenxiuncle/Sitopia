// 展厅画框 · 洞石地层（第215轮定稿方案，第216轮在馆内上线）
// 纯数据 + 程序化贴图 + 极简 IBL 环境；three.js 由外部传入，本模块不依赖页面其它脚本。
// 局部坐标：x 向右、y 向上、z 朝观众（背面贴墙一端在 z=0）。单位：米。
// 面数：石体 4 边 × 16 三角 = 64；铭牌底盒 12；铭牌字面 2；合计 78 三角/件。
import * as THREE from "../vendor/three.module.min.js";

export const TRAV_INNER = { w: 1.65, h: (1.65 * 1.8) / 3.7 };
export const TRAV_BOTTOM = 0.088;

const SIDES = [
  { key: "top", width: 0.062, a: (L, R, T, B, z) => [-L, T, z], b: (L, R, T, B, z) => [R, T, z], d3: [0, 1, 0] },
  { key: "right", width: 0.06, a: (L, R, T, B, z) => [R, T, z], b: (L, R, T, B, z) => [R, -B, z], d3: [1, 0, 0] },
  { key: "bottom", width: TRAV_BOTTOM, a: (L, R, T, B, z) => [R, -B, z], b: (L, R, T, B, z) => [-L, -B, z], d3: [0, -1, 0] },
  { key: "left", width: 0.06, a: (L, R, T, B, z) => [-L, -B, z], b: (L, R, T, B, z) => [-L, T, z], d3: [-1, 0, 0] },
];

// 碑式轮廓（内口 → 外沿），单位 [边宽比例 u, 离墙毫米 zmm]；重复点是硬折棱，不出面。
const PROFILE = [
  [0.0, 46], [0.0, 86], [0.0, 86], [0.1, 92], [0.16, 92], [0.16, 92],
  [0.8, 92], [0.8, 92], [1.0, 66], [1.0, 66], [1.0, 0], [1.0, 0], [0.0, 0],
];
const UV_TILE = 0.5;
const EPS = 1e-9;

export const TRAV_OUTER = {
  w: TRAV_INNER.w + 0.12,
  h: TRAV_INNER.h + 0.062 + TRAV_BOTTOM,
  depthMm: 96,
  stoneFrontMm: 92,
  innerDepthMm: 46,
  // 画芯在局部坐标里的 z（贴在内口凹槽底），生产实例世界位置 = f.z + f.nz * (PICTURE_Z - FRAME.d/2)
  pictureZ: 0.0466,
  plaque: { size: [0.19, 0.036, 0.004], center: [0, -0.4436, 0.094] },
  tris: { stone: 64, plaque: 12, plaqueFace: 2, total: 78 },
};

/** 石体：四条斜接直边沿轮廓挤出，法线逐环按中心差分平滑，角部硬棱。 */
function buildStoneGeometry(inner = TRAV_INNER) {
  const pts = PROFILE.map(([u, zmm]) => [u, zmm / 1000]);
  pts.push([pts[0][0], pts[0][1]]);
  const N = pts.length;
  const positions = [], normals = [], uvs = [], indices = [];
  for (const side of SIDES) {
    const w = side.width;
    const dz = pts.map(([u, z]) => [w * u, z]);
    const arc = [0];
    for (let i = 1; i < N; i++) arc[i] = arc[i - 1] + Math.hypot(dz[i][0] - dz[i - 1][0], dz[i][1] - dz[i - 1][1]);
    const normals2 = [];
    for (let i = 0; i < N; i++) {
      let j = i - 1;
      while (j >= 0 && Math.abs(dz[j][0] - dz[i][0]) < EPS && Math.abs(dz[j][1] - dz[i][1]) < EPS) j--;
      let k = i + 1;
      while (k < N && Math.abs(dz[k][0] - dz[i][0]) < EPS && Math.abs(dz[k][1] - dz[i][1]) < EPS) k++;
      let td = 0, tz = 0;
      if (j >= 0 && k < N) { td = dz[k][0] - dz[j][0]; tz = dz[k][1] - dz[j][1]; }
      else if (k < N) { td = dz[k][0] - dz[i][0]; tz = dz[k][1] - dz[i][1]; }
      else if (j >= 0) { td = dz[i][0] - dz[j][0]; tz = dz[i][1] - dz[j][1]; }
      const len = Math.hypot(td, tz) || 1;
      normals2.push([-tz / len, td / len]);
    }
    const posA = [], posB = [], nA = [], nB = [], uA = [], uB = [];
    for (let i = 0; i < N; i++) {
      const [u, z] = pts[i];
      const L = inner.w / 2 + 0.06 * u;
      const R = inner.w / 2 + 0.06 * u;
      const T = inner.h / 2 + 0.062 * u;
      const B = inner.h / 2 + TRAV_BOTTOM * u;
      posA.push(side.a(L, R, T, B, z));
      posB.push(side.b(L, R, T, B, z));
      const nd = normals2[i][0], nz = normals2[i][1];
      nA.push([side.d3[0] * nd, side.d3[1] * nd, nz]);
      nB.push([side.d3[0] * nd, side.d3[1] * nd, nz]);
    }
    for (let i = 0; i < N; i++) {
      const len = Math.hypot(posB[i][0] - posA[i][0], posB[i][1] - posA[i][1], posB[i][2] - posA[i][2]);
      uA.push(0);
      uB.push(len);
    }
    for (let i = 0; i < N - 1; i++) {
      const dd = dz[i + 1][0] - dz[i][0], dzv = dz[i + 1][1] - dz[i][1];
      if (Math.abs(dd) < EPS && Math.abs(dzv) < EPS) continue;
      const base = positions.length / 3;
      const add = (p, n, uv) => { positions.push(p[0], p[1], p[2]); normals.push(n[0], n[1], n[2]); uvs.push(uv[0], uv[1]); };
      add(posA[i], nA[i], [uA[i] / UV_TILE, arc[i] / UV_TILE]);
      add(posB[i], nB[i], [uB[i] / UV_TILE, arc[i] / UV_TILE]);
      add(posA[i + 1], nA[i + 1], [uA[i + 1] / UV_TILE, arc[i + 1] / UV_TILE]);
      add(posB[i + 1], nB[i + 1], [uB[i + 1] / UV_TILE, arc[i + 1] / UV_TILE]);
      indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeBoundingSphere();
  return g;
}

/** 生成一套三件几何：石体、黄铜底盒、刻字面片（全部在画框局部坐标里）。 */
export function buildTravertineGeometries() {
  const stone = buildStoneGeometry();
  const [w, h, t] = TRAV_OUTER.plaque.size;
  const [cx, cy, cz] = TRAV_OUTER.plaque.center;
  const plaque = new THREE.BoxGeometry(w, h, t);
  plaque.translate(cx, cy, cz);
  plaque.computeBoundingSphere();
  const plaqueFace = new THREE.PlaneGeometry(w - 0.0004, h - 0.0004);
  plaqueFace.translate(cx, cy, cz + t / 2 + 0.0003);
  plaqueFace.computeBoundingSphere();
  return { stone, plaque, plaqueFace };
}

/* ---------- 极简程序化贴图：全部在浏览器内用 canvas 生成 ---------- */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix3 = (c1, c2, t) => [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];
function makeCanvas(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
function toTexture(canvas, { srgb = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
}
function tileNoise(seed, px, py) {
  const r = rng(seed);
  const g = new Float32Array(px * py);
  for (let i = 0; i < g.length; i++) g[i] = r();
  return (x, y) => {
    const fx = (((x % 1) + 1) % 1) * px, fy = (((y % 1) + 1) % 1) * py;
    const xi = Math.floor(fx), yi = Math.floor(fy);
    const tx = fx - xi, ty = fy - yi;
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const x0 = xi % px, x1 = (xi + 1) % px, y0 = yi % py, y1 = (yi + 1) % py;
    const v00 = g[y0 * px + x0], v10 = g[y0 * px + x1], v01 = g[y1 * px + x0], v11 = g[y1 * px + x1];
    return lerp(lerp(v00, v10, sx), lerp(v01, v11, sx), sy);
  };
}
function fbm(seed, px, py, octaves = 5) {
  const ns = [];
  let amp = 1, norm = 0, ax = px, ay = py;
  for (let o = 0; o < octaves; o++) { ns.push({ n: tileNoise(seed + o * 131, ax, ay), amp }); norm += amp; amp *= 0.5; ax *= 2; ay *= 2; }
  return (x, y) => { let v = 0; for (const s of ns) v += s.n(x, y) * s.amp; return v / norm; };
}

/* 罗马洞石：层理 + 孔洞；只生成颜色图（与设计定稿同一套算法与种子），不再生成凹凸图。 */
function makeTravertine(aniso) {
  const S = 1024;
  const c = makeCanvas(S, S), ctx = c.getContext("2d");
  const img = ctx.createImageData(S, S);
  const layers = fbm(301, 2, 11, 5), fine = fbm(401, 5, 40, 4), blotch = fbm(499, 3, 5, 4), grain = fbm(601, 64, 64, 3);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S;
      const l = layers(u, v), f = fine(u, v), b = blotch(u, v), gr = grain(u, v);
      const band = 0.5 + 0.5 * Math.sin((v * 9 + l * 2.1 + b * 0.9) * Math.PI * 2);
      let t = clamp(0.5 * l + 0.3 * b + 0.2 * f);
      let col = mix3([160, 140, 110], [218, 204, 178], smooth(0.3, 0.72, t));
      col = mix3(col, [228, 215, 190], band * 0.22);
      col = mix3(col, [136, 114, 88], smooth(0.58, 0.8, band * 0.4 + f * 0.6) * 0.3);
      const sp = (gr - 0.5) * 16;
      col = [clamp(col[0] + sp, 0, 255), clamp(col[1] + sp, 0, 255), clamp(col[2] + sp, 0, 255)];
      const i = (x + y * S) * 4;
      img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // 细长层理线
  const r = rng(733);
  for (let k = 0; k < 90; k++) {
    const y0 = r() * S, amp = 1 + r() * 5, per = 1 + Math.floor(r() * 3), ph = r() * 6.28;
    ctx.strokeStyle = r() < 0.6 ? `rgba(120,100,76,${0.05 + r() * 0.12})` : `rgba(248,240,222,${0.05 + r() * 0.1})`;
    ctx.lineWidth = 0.6 + r() * 2.4;
    ctx.beginPath();
    for (let x = 0; x <= S; x += 10) { const y = y0 + Math.sin((x / S) * per * 6.283 + ph) * amp; if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.stroke();
  }
  // 孔洞：按层聚集，拉长椭圆，暗心亮缘
  const pit = (x, y, rx, ry, strength) => {
    let g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry));
    g.addColorStop(0, `rgba(74,58,42,${0.78 * strength})`);
    g.addColorStop(0.55, `rgba(112,92,68,${0.5 * strength})`);
    g.addColorStop(1, "rgba(140,118,90,0)");
    ctx.save(); ctx.translate(x, y); ctx.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry)); ctx.translate(-x, -y);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, Math.max(rx, ry), 0, 6.283); ctx.fill(); ctx.restore();
    ctx.strokeStyle = `rgba(246,238,220,${0.35 * strength})`;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(x - rx * 0.08, y - ry * 0.22, rx, ry, 0, Math.PI * 0.95, Math.PI * 1.95); ctx.stroke();
  };
  for (let k = 0; k < 1700; k++) {
    const bandY = ((Math.floor(r() * 26) + 0.5) / 26) * S + (r() - 0.5) * 46;
    const y = (bandY + S) % S, x = r() * S;
    const rx = 1.6 + Math.pow(r(), 2.2) * 13, ry = rx * (0.22 + r() * 0.36);
    pit(x, y, rx, ry, 0.45 + r() * 0.5);
  }
  return { map: toTexture(c, { aniso }) };
}

/* 黄铜铭牌正面：拉丝 + 细线内框 + 阴刻馆名。编号留给数字图集，由片元着色器按实例号刻上。 */
function makePlaqueFace(aniso) {
  const W = 1056, H = 200;
  const c = makeCanvas(W, H), ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, "#c9a15c"); g.addColorStop(0.45, "#efd08a"); g.addColorStop(0.7, "#d9b370"); g.addColorStop(1, "#bd9452");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const r = rng(1201);
  for (let k = 0; k < 1600; k++) {
    const y = r() * H;
    ctx.strokeStyle = r() < 0.5 ? `rgba(255,240,200,${0.03 + r() * 0.08})` : `rgba(80,52,18,${0.03 + r() * 0.08})`;
    ctx.lineWidth = 0.5 + r();
    ctx.beginPath(); ctx.moveTo(r() * W * 0.5, y); ctx.lineTo(W * (0.5 + r() * 0.5), y); ctx.stroke();
  }
  ctx.strokeStyle = "rgba(58,38,16,0.55)"; ctx.lineWidth = 2;
  ctx.strokeRect(14, 12, W - 28, H - 24);
  ctx.strokeStyle = "rgba(255,236,190,0.35)"; ctx.lineWidth = 1.5;
  ctx.strokeRect(17.5, 15.5, W - 35, H - 31);
  const family = "Georgia, 'Times New Roman', serif";
  const tracking = 4;
  const maxW = W - 130;
  // 固定前缀末尾留两个空格，后面接四位流水号（0001–2513）。
  const prefix = "QUZHAN MUSEUM  ·  COLLECTION  ";
  const digits = "0123456789";
  const pad = 10;
  const setFont = (px) => { ctx.font = `600 ${px}px ${family}`; };
  const prefixWidth = (px) => {
    setFont(px);
    let w = 0;
    for (const ch of prefix) w += ctx.measureText(ch).width + tracking;
    return w;
  };
  const digitWidth = (px) => {
    setFont(px);
    let w = 0;
    for (const ch of digits) w = Math.max(w, ctx.measureText(ch).width);
    return w;
  };
  const measure = (px) => prefixWidth(px) + 4 * (digitWidth(px) + tracking);
  let fontPx = 46;
  while (fontPx > 20 && measure(fontPx) > maxW) fontPx -= 1;
  const prefixAdvance = prefixWidth(fontPx);
  // Georgia 的旧式数字本身偏矮；馆名保持原字号，数字单独放大到总宽不超 maxW 的最大字号。
  let digitPx = fontPx;
  while (prefixAdvance + 4 * (digitWidth(digitPx + 1) + tracking) <= maxW) digitPx += 1;
  const digitAdv = digitWidth(digitPx);
  const slotW = digitAdv + tracking;
  const total = prefixAdvance + 4 * slotW;
  const startX = W / 2 - total / 2;
  const numStartX = startX + prefixAdvance;
  setFont(fontPx);
  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  const drawPrefix = (ox, oy) => {
    let x = startX + ox;
    for (const ch of prefix) { ctx.fillText(ch, x, H / 2 + 2 + oy); x += ctx.measureText(ch).width + tracking; }
  };
  ctx.fillStyle = "rgba(255,238,196,0.55)"; drawPrefix(1.5, 2);
  ctx.fillStyle = "#3a2814"; drawPrefix(0, 0);
  for (const [x, y] of [[30, 30], [W - 30, 30], [30, H - 30], [W - 30, H - 30]]) {
    const gr = ctx.createRadialGradient(x - 1.5, y - 1.5, 0, x, y, 7);
    gr.addColorStop(0, "#fff0c8"); gr.addColorStop(0.6, "#a67a3e"); gr.addColorStop(1, "#4e3315");
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, 5.5, 0, 6.283); ctx.fill();
  }
  // 数字图集：10 格横排，每格同高 H，字形居中；每格留 pad 防相邻数字在过滤时串色。
  const cellW = Math.ceil(digitAdv) + pad * 2;
  const dc = makeCanvas(cellW * 10, H), dctx = dc.getContext("2d");
  dctx.font = `600 ${digitPx}px ${family}`;
  dctx.textAlign = "center"; dctx.textBaseline = "middle";
  for (let d = 0; d < 10; d++) {
    const cx = d * cellW + cellW / 2;
    dctx.fillStyle = "rgba(255,238,196,0.55)";
    dctx.fillText(String(d), cx + 1.5, H / 2 + 2 + 2);
    dctx.fillStyle = "#3a2814";
    dctx.fillText(String(d), cx, H / 2 + 2);
  }
  const face = toTexture(c, { aniso });
  const digitMap = toTexture(dc, { aniso });
  digitMap.wrapS = digitMap.wrapT = THREE.ClampToEdgeWrapping;
  return { plaqueFace: face, digits: digitMap, layout: { numStartX, slotW, cellW, fontPx, digitPx } };
}

/** 一次性生成洞石颜色图（1024²）、黄铜馆名底图与数字图集；凹凸图自第219轮起不再生成。 */
export function makeTravertineTextures(anisotropy = 8) {
  const aniso = Math.max(1, Math.min(8, anisotropy || 1));
  const trav = makeTravertine(aniso);
  const plaque = makePlaqueFace(aniso);
  return { map: trav.map, plaqueFace: plaque.plaqueFace, digits: plaque.digits, plaqueLayout: plaque.layout };
}

/* ---------- 给 Standard 材质用的暖调展厅反射环境（等距柱状 → PMREM） ---------- */
function makeEnvCanvas() {
  const W = 1024, H = 512;
  const c = makeCanvas(W, H), ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0.00, "#fffdf7");
  g.addColorStop(0.16, "#fff5e6");
  g.addColorStop(0.30, "#f9ecd8");
  g.addColorStop(0.43, "#f1e1ca");
  g.addColorStop(0.50, "#e6d4bc");
  g.addColorStop(0.58, "#cdb99f");
  g.addColorStop(0.72, "#a99680");
  g.addColorStop(0.88, "#897866");
  g.addColorStop(1.00, "#695a4c");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // 椭圆软光斑：按等距柱坐标铺开，横向跨接缝处重复绘制，球面采样无缝
  const blob = (u, v, rx, ry, stops) => {
    for (const wrap of [-1, 0, 1]) {
      const cx = (u + wrap) * W, cy = v * H, rxx = rx * W, ryy = ry * H;
      ctx.save(); ctx.translate(cx, cy); ctx.scale(rxx, ryy);
      const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      for (const [p, color] of stops) rg.addColorStop(p, color);
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(0, 0, 1, 0, 6.283); ctx.fill(); ctx.restore();
    }
  };
  // 顶棚软箱
  blob(0.16, 0.12, 0.11, 0.055, [[0, "rgba(255,252,240,0.96)"], [0.55, "rgba(255,244,222,0.55)"], [1, "rgba(255,240,210,0)"]]);
  blob(0.50, 0.10, 0.075, 0.040, [[0, "rgba(255,250,235,0.9)"], [0.6, "rgba(255,240,215,0.4)"], [1, "rgba(255,235,205,0)"]]);
  blob(0.84, 0.16, 0.12, 0.055, [[0, "rgba(255,250,235,0.86)"], [0.6, "rgba(255,240,215,0.4)"], [1, "rgba(255,235,205,0)"]]);
  // 观众身后下半球：暖色展墙亮板，让黄铜正面有明暗反射
  blob(0.32, 0.67, 0.15, 0.105, [[0, "rgba(255,246,230,0.92)"], [0.55, "rgba(255,236,210,0.52)"], [1, "rgba(255,228,196,0)"]]);
  blob(0.73, 0.71, 0.13, 0.085, [[0, "rgba(255,240,218,0.78)"], [0.6, "rgba(250,226,194,0.36)"], [1, "rgba(240,212,178,0)"]]);
  blob(0.57, 0.70, 0.022, 0.14, [[0, "rgba(255,248,232,0.9)"], [0.5, "rgba(255,240,215,0.35)"], [1, "rgba(255,236,205,0)"]]);
  blob(0.45, 0.72, 0.014, 0.11, [[0, "rgba(255,244,222,0.75)"], [1, "rgba(255,236,205,0)"]]);
  // 暗色壁柱：给拉丝金属留暗部
  blob(0.03, 0.62, 0.075, 0.24, [[0, "rgba(30,22,16,0.5)"], [1, "rgba(30,22,16,0)"]]);
  blob(0.50, 0.64, 0.065, 0.25, [[0, "rgba(30,22,16,0.42)"], [1, "rgba(30,22,16,0)"]]);
  blob(0.93, 0.60, 0.085, 0.25, [[0, "rgba(30,22,16,0.5)"], [1, "rgba(30,22,16,0)"]]);
  return c;
}

/** 生成 PMREM 环境贴图；材质 envMap 直接用它。 */
export function makeTravertineEnvironment(renderer) {
  const tex = new THREE.CanvasTexture(makeEnvCanvas());
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const target = pmrem.fromEquirectangular(tex);
  tex.dispose();
  pmrem.dispose();
  target.texture.name = "travertine-gallery-env";
  return target.texture;
}
