// 广场花丛 · 典藏花坛 × 芳菲野境（生产几何）
// 硬质：赤陶砖皮 + 暖石压顶；植被：全植被花境（与设计稿 04 同一套几何，确定性生成）。
// 局部坐标：x 沿花坛长边，z 朝外，y 向上，地面 y=0。各实例由 meshes.js 的 yardMeshes 摆放。
import * as THREE from "../vendor/three.module.min.js";

const TAU = Math.PI * 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const LIGHT = new THREE.Vector3(-0.34, 0.84, 0.42).normalize();
const UP = new THREE.Vector3(0, 1, 0);
const COL = new THREE.Color();
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function frac(n) { return n - Math.floor(n); }
function hash(n) { return frac(Math.sin(n * 127.1 + 311.7) * 43758.5453); }
function clamp01(n) { return n < 0 ? 0 : n > 1 ? 1 : n; }
function lerp(a, b, t) { return a + (b - a) * t; }
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function diffuse(n) { return Math.max(0, n.dot(LIGHT)); }

function makePalette(o) {
  return {
    shadow: new THREE.Color(o.shadow), mid: new THREE.Color(o.mid),
    light: new THREE.Color(o.light), glow: new THREE.Color(o.glow || o.light),
  };
}
function tone(pal, t, mul, out) {
  t = clamp01(t);
  let a, b, k;
  if (t < 0.5) { a = pal.shadow; b = pal.mid; k = clamp01((t - 0.18) / 0.34); }
  else if (t < 0.86) { a = pal.mid; b = pal.light; k = (t - 0.5) / 0.36; }
  else { a = pal.light; b = pal.glow; k = clamp01((t - 0.86) / 0.14); }
  return out.copy(a).lerp(b, k).multiplyScalar(mul);
}

/* ───────────────────────── 调色板 ───────────────────────── */
const PAL = {
  // 叶团
  deep: makePalette({ shadow: "#1f4034", mid: "#33604b", light: "#4c8058", glow: "#7ba66c" }),
  forest: makePalette({ shadow: "#264a3a", mid: "#3d6c4d", light: "#5a8c5b", glow: "#8ab274" }),
  sage: makePalette({ shadow: "#3b5c4d", mid: "#5c846b", light: "#86a98a", glow: "#b7cfac" }),
  olive: makePalette({ shadow: "#3f5630", mid: "#627e3f", light: "#8da14e", glow: "#c5ca78" }),
  silver: makePalette({ shadow: "#627c6d", mid: "#8ea594", light: "#b9cbb9", glow: "#e6edda" }),
  moss: makePalette({ shadow: "#2c4a32", mid: "#486b40", light: "#6c9050", glow: "#9fbd78" }),
  // 花
  coral: makePalette({ shadow: "#a33c53", mid: "#dd5f74", light: "#f58d94", glow: "#ffc7bc" }),
  rose: makePalette({ shadow: "#a8455c", mid: "#e26d80", light: "#f79aa3", glow: "#ffd2c8" }),
  apricot: makePalette({ shadow: "#b3592f", mid: "#e88742", light: "#f7b269", glow: "#ffd9a6" }),
  peach: makePalette({ shadow: "#b86a5d", mid: "#eb957c", light: "#f8bba0", glow: "#ffe0cb" }),
  cream: makePalette({ shadow: "#c29c6c", mid: "#edd0a0", light: "#fbe6c2", glow: "#fff8e2" }),
  blush: makePalette({ shadow: "#bf7480", mid: "#ee9aa5", light: "#fac1c1", glow: "#ffe3da" }),
  ivory: makePalette({ shadow: "#b8ae92", mid: "#e7dcc0", light: "#f8f0dc", glow: "#fffff2" }),
  lavender: makePalette({ shadow: "#4b468f", mid: "#7a6fc2", light: "#a79be0", glow: "#d9cff8" }),
  violet: makePalette({ shadow: "#523b80", mid: "#7d5cb0", light: "#ab8bcb", glow: "#dcc2ea" }),
  blue: makePalette({ shadow: "#3f528f", mid: "#657fc0", light: "#93aee2", glow: "#c6d8f8" }),
  white: makePalette({ shadow: "#aaa692", mid: "#e2ddc8", light: "#f7f3e3", glow: "#ffffff" }),
  gold: makePalette({ shadow: "#93601c", mid: "#cf942c", light: "#efbe4c", glow: "#ffe596" }),
  // 茎叶
  leaf: makePalette({ shadow: "#2a4c36", mid: "#446f47", light: "#638f56", glow: "#95b87d" }),
  roseLeaf: makePalette({ shadow: "#244433", mid: "#3b6645", light: "#588652", glow: "#86ae70" }),
  calyx: makePalette({ shadow: "#27482f", mid: "#416b3c", light: "#658d4c", glow: "#98b66c" }),
  stem: makePalette({ shadow: "#35452a", mid: "#52653a", light: "#77864a", glow: "#a6a765" }),
  // 观赏草
  grassGold: makePalette({ shadow: "#5f6430", mid: "#8b8c3e", light: "#bdb35e", glow: "#efdfa0" }),
  grassBlue: makePalette({ shadow: "#3c5d57", mid: "#5f8173", light: "#93ad8f", glow: "#cfd8b6" }),
  plume: makePalette({ shadow: "#a67f4f", mid: "#d4ad78", light: "#efd2a2", glow: "#fff1d3" }),
  // 硬质
  stoneLight: makePalette({ shadow: "#9b9080", mid: "#c9bda8", light: "#e4d9c2", glow: "#f6eedb" }),
  stoneWarm: makePalette({ shadow: "#8d7f6c", mid: "#b9aa92", light: "#d6c8ae", glow: "#ece0c9" }),
  stoneDark: makePalette({ shadow: "#6f6556", mid: "#998b76", light: "#b9aa90", glow: "#d3c5aa" }),
  terracotta: makePalette({ shadow: "#86412f", mid: "#b45f45", light: "#d17d60", glow: "#e89e80" }),
  terracottaWarm: makePalette({ shadow: "#8f4633", mid: "#be674c", light: "#d98768", glow: "#efa88b" }),
  terracottaDeep: makePalette({ shadow: "#7a3a2c", mid: "#a9563f", light: "#c87358", glow: "#e09275" }),
  mortar: makePalette({ shadow: "#5d4439", mid: "#7f6151", light: "#9d7c68", glow: "#b9977f" }),
  soil: makePalette({ shadow: "#1d1714", mid: "#342920", light: "#4d3b2c", glow: "#6a523d" }),
  iron: makePalette({ shadow: "#1b2e28", mid: "#2c473c", light: "#3d5d4f", glow: "#5a7c6c" }),
  ironDark: makePalette({ shadow: "#15241f", mid: "#233a31", light: "#314e42", glow: "#48685a" }),
  brass: makePalette({ shadow: "#7c5a2e", mid: "#b1864c", light: "#d3aa6a", glow: "#f0d497" }),
  brassBright: makePalette({ shadow: "#9a753c", mid: "#cfa35c", light: "#ecc680", glow: "#ffeab0" }),
  brassDark: makePalette({ shadow: "#5f4424", mid: "#8c6839", light: "#ac8855", glow: "#caa873" }),
  woodDark: makePalette({ shadow: "#3a2a20", mid: "#5a4130", light: "#7c5a40", glow: "#a07a57" }),
};

/* ───────────────────────── 三角面收集器 ───────────────────────── */
class Acc {
  constructor() { this.pos = []; this.col = []; this._a = V(); this._b = V(); this._c = V(); this._n = V(); this._q = V(); this._d = V(); }
  addFace(inside, a, b, c, colorFn) {
    const A = this._a.copy(a), B = this._b.copy(b), C = this._c.copy(c);
    const N = this._n.crossVectors(this._q.subVectors(B, A), this._d.subVectors(C, A));
    if (N.lengthSq() < 1e-14) return;
    const ctr = new THREE.Vector3().addVectors(A, B).add(C).multiplyScalar(1 / 3);
    if (N.dot(this._d.subVectors(ctr, inside)) < 0) { const tmp = B.clone(); B.copy(C); C.copy(tmp); N.negate(); }
    if (N.lengthSq() < 1e-14) return;
    N.normalize();
    const col = colorFn(N, ctr);
    this.pos.push(A.x, A.y, A.z, B.x, B.y, B.z, C.x, C.y, C.z);
    this.col.push(col.r, col.g, col.b, col.r, col.g, col.b, col.r, col.g, col.b);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

/* ───────────────────────── 低面几何原语 ───────────────────────── */
const ICO_SRC = { 0: new THREE.IcosahedronGeometry(1, 0), 1: new THREE.IcosahedronGeometry(1, 1) };
const ICO_POS = { 0: ICO_SRC[0].getAttribute("position"), 1: ICO_SRC[1].getAttribute("position") };

// 不规则叶团（与广场树同一套扰动/明暗写法）
function addLobe(acc, o) {
  const { x, y, z, rx, ry, rz, palette } = o;
  const amp = o.amp == null ? 0.14 : o.amp;
  const ambient = o.ambient == null ? 0.30 : o.ambient;
  const variation = o.variation == null ? 0.10 : o.variation;
  const gradient = o.gradient == null ? 0.06 : o.gradient;
  const seed = o.seed == null ? 1 : o.seed;
  const detail = o.detail == null ? 1 : o.detail;
  const pos = ICO_POS[detail];
  const rot = new THREE.Euler(o.rotX || 0, o.rotY == null ? seed * 0.77 : o.rotY, o.rotZ || 0, "YXZ");
  const quat = new THREE.Quaternion().setFromEuler(rot);
  const inside = V(x, y, z);
  const lobeShift = 1 + (hash(seed * 3.37 + 1.1) - 0.5) * (o.lobeVary == null ? 0.06 : o.lobeVary);
  const triCount = pos.count / 3;
  const a = V(), b = V(), c = V();
  const deform = (v) => {
    const len = Math.hypot(v.x, v.y, v.z) || 1;
    const nx = v.x / len, ny = v.y / len, nz = v.z / len;
    const w1 = Math.sin(nx * 4.7 + seed * 0.93) * Math.sin(ny * 5.1 + seed * 0.41) * Math.sin(nz * 4.3 + seed * 0.67);
    const w2 = Math.sin(ny * 2.4 + seed * 1.21) * 0.35;
    const k = 1 + amp * (w1 + w2);
    v.set(nx * k * rx, ny * k * ry, nz * k * rz).applyQuaternion(quat);
    v.x += x; v.y += y; v.z += z;
  };
  for (let f = 0; f < triCount; f++) {
    deform(a.fromBufferAttribute(pos, f * 3));
    deform(b.fromBufferAttribute(pos, f * 3 + 1));
    deform(c.fromBufferAttribute(pos, f * 3 + 2));
    const faceSeed = seed * 131.7 + f * 5.13;
    const faceVar = 1 + (hash(faceSeed) - 0.5) * variation;
    acc.addFace(inside, a, b, c, (n, fc) => {
      const t = ambient + (1 - ambient) * Math.pow(diffuse(n), 0.86);
      tone(palette, t, lobeShift * faceVar, COL);
      if (gradient) COL.multiplyScalar(1 + ((fc.y - y) / ry) * gradient);
      return COL;
    });
  }
}

// 任意仿射变换下的规则 ico 球（花瓣、花心、叶片、黄铜珠通用）
function addIco(acc, o) {
  const { M, palette } = o;
  const detail = o.detail == null ? 0 : o.detail;
  const ambient = o.ambient == null ? 0.38 : o.ambient;
  const variation = o.variation == null ? 0.08 : o.variation;
  const seed = o.seed == null ? 1 : o.seed;
  const mul = o.mul == null ? 1 : o.mul;
  const pos = ICO_POS[detail];
  const inside = new THREE.Vector3().setFromMatrixPosition(M);
  const triCount = pos.count / 3;
  const raw = [V(), V(), V()];
  const src = new THREE.Vector3();
  for (let f = 0; f < triCount; f++) {
    for (let k = 0; k < 3; k++) raw[k].fromBufferAttribute(pos, f * 3 + k).applyMatrix4(M);
    const faceVar = 1 + (hash(seed * 117.3 + f * 4.71) - 0.5) * variation;
    acc.addFace(inside, raw[0], raw[1], raw[2], (n) => {
      const t = ambient + (1 - ambient) * Math.pow(diffuse(n), o.pow || 0.86);
      tone(palette, t, faceVar * mul, COL);
      if (o.gradient) {
        const gy = ((0.33 * (raw[0].y + raw[1].y + raw[2].y)) - inside.y) / (o.gradR || 1);
        COL.multiplyScalar(1 + clamp01(gy + 0.5) * o.gradient);
      }
      return COL;
    });
  }
}

// 椭球快捷方式：pos / quat / 半径
function ellipsoidM(pos, quat, sx, sy, sz) {
  return new THREE.Matrix4().compose(pos, quat, V(sx, sy, sz));
}
function quatEuler(rx, ry, rz) { return new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, "YXZ")); }
function addBall(acc, x, y, z, rx, ry, rz, palette, opts = {}) {
  const q = opts.quat || quatEuler(opts.rotX || 0, opts.rotY || 0, opts.rotZ || 0);
  addIco(acc, { M: ellipsoidM(V(x, y, z), q, rx, ry, rz), palette, ...opts });
}

// 带外凸渐变的方块体（暗线/土面/简单硬质小件）
function addBox(acc, o) {
  const cx = o.x || 0, cy = o.y, cz = o.z || 0, sx = o.sx, sy = o.sy, sz = o.sz;
  const hx = sx / 2, hy = sy / 2, hz = sz / 2;
  const p = [
    V(cx - hx, cy - hy, cz - hz), V(cx + hx, cy - hy, cz - hz), V(cx + hx, cy - hy, cz + hz), V(cx - hx, cy - hy, cz + hz),
    V(cx - hx, cy + hy, cz - hz), V(cx + hx, cy + hy, cz - hz), V(cx + hx, cy + hy, cz + hz), V(cx - hx, cy + hy, cz + hz),
  ];
  const faces = [[4, 5, 6, 7], [0, 3, 2, 1], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [3, 0, 4, 7]];
  const inside = V(cx, cy, cz);
  const ambient = o.ambient == null ? 0.52 : o.ambient;
  const variation = o.variation == null ? 0.05 : o.variation;
  const seed = o.seed || 1;
  faces.forEach((f, fi) => {
    const col = (n) => tone(o.palette, ambient + (1 - ambient) * Math.pow(diffuse(n), o.pow || 0.9), (1 + (hash(seed * 7.1 + fi * 3.3) - 0.5) * variation) * (o.mul || 1), COL);
    acc.addFace(inside, p[f[0]], p[f[1]], p[f[2]], col);
    acc.addFace(inside, p[f[0]], p[f[2]], p[f[3]], col);
  });
}

// 倒角八边截面的石作棱柱：上下两个八边形环 + 侧面 + 顶盖（可做台座、压顶、书石线脚）
function addChamferPrism(acc, o) {
  const { x = 0, z = 0, y0, y1, w0, d0, c0, w1 = w0, d1 = d0, c1 = c0, palette } = o;
  const ambient = o.ambient == null ? 0.56 : o.ambient;
  const variation = o.variation == null ? 0.035 : o.variation;
  const seed = o.seed || 1;
  const mul = o.mul || 1;
  const ringAt = (w, d, c, y) => {
    const hw = w / 2, hd = d / 2, cc = Math.min(c, hw * 0.9, hd * 0.9);
    return [[hw - cc, -hd], [hw, -hd + cc], [hw, hd - cc], [hw - cc, hd], [-hw + cc, hd], [-hw, hd - cc], [-hw, -hd + cc], [-hw + cc, -hd]].map(([px, pz]) => V(x + px, y, z + pz));
  };
  const r0 = ringAt(w0, d0, c0, y0), r1 = ringAt(w1, d1, c1, y1);
  const mid = V(x, (y0 + y1) / 2, z);
  const capInside = V(x, y1 - Math.max(0.06, (y1 - y0) * 0.6), z);
  const faceCol = (fi, isTop) => (n) => {
    const varFac = 1 + (hash(seed * 10.3 + fi * 3.71) - 0.5) * variation;
    const base = ambient + (1 - ambient) * Math.pow(Math.max(0, diffuse(n)), o.pow || 0.9);
    return tone(palette, isTop ? Math.max(base, o.topAmbient == null ? 0.8 : o.topAmbient) : base, varFac * mul, COL);
  };
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    const colFn = faceCol(i, false);
    acc.addFace(mid, r0[i], r0[j], r1[j], colFn);
    acc.addFace(mid, r0[i], r1[j], r1[i], colFn);
  }
  if (o.top !== false) {
    const tc = faceCol(100, true);
    for (let i = 1; i < 7; i++) acc.addFace(capInside, r1[0], r1[i], r1[i + 1], tc);
  }
  if (o.bottom) {
    const bc = faceCol(200, false);
    const inside = V(x, y0 + 0.05, z);
    for (let i = 1; i < 7; i++) acc.addFace(inside, r0[0], r0[i], r0[i + 1], bc);
  }
}

// 变截面方杆（斜腿 / 箍条）：截面始终水平
function addBar(acc, p0, p1, w0, d0, w1, d1, palette, opts = {}) {
  const corners = (p, w, d) => [V(p.x - w / 2, p.y, p.z - d / 2), V(p.x + w / 2, p.y, p.z - d / 2), V(p.x + w / 2, p.y, p.z + d / 2), V(p.x - w / 2, p.y, p.z + d / 2)];
  const a = corners(p0, w0, d0), b = corners(p1, w1, d1);
  const inside = V((p0.x + p1.x) / 2, (p0.y + p1.y) / 2, (p0.z + p1.z) / 2);
  const ambient = opts.ambient == null ? 0.52 : opts.ambient;
  const variation = opts.variation == null ? 0.06 : opts.variation;
  const seed = opts.seed || 1, mul = opts.mul || 1;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const colFn = ((idx) => (n) => tone(palette, ambient + (1 - ambient) * Math.pow(diffuse(n), 0.9), mul * (1 + (hash(seed * 13.1 + idx * 2.9) - 0.5) * variation), COL))(i);
    acc.addFace(inside, a[i], a[j], b[j], colFn);
    acc.addFace(inside, a[i], b[j], b[i], colFn);
  }
  // 顶盖
  const capCol = (n) => tone(palette, Math.max(0.8, ambient + (1 - ambient) * diffuse(n)), mul, COL);
  acc.addFace(V(p1.x, p1.y - 0.05, p1.z), b[0], b[1], b[2], capCol);
  acc.addFace(V(p1.x, p1.y - 0.05, p1.z), b[0], b[2], b[3], capCol);
}

// 多段折线圆管（藤茎、细茎、草叶）
function addTube(acc, pts, sides, palette, opts = {}) {
  const n = pts.length;
  const centers = pts.map((p) => V(p.x, p.y, p.z));
  const tangents = [];
  for (let i = 0; i < n; i++) tangents.push(new THREE.Vector3().subVectors(centers[Math.min(n - 1, i + 1)], centers[Math.max(0, i - 1)]).normalize());
  const ref0 = opts.ref || (tangents.some((t) => Math.abs(t.z) > 0.78) ? V(1, 0, 0) : V(0, 0, 1));
  const rings = [];
  for (let i = 0; i < n; i++) {
    const t = tangents[i];
    const b = new THREE.Vector3().crossVectors(t, ref0).normalize();
    const nn = new THREE.Vector3().crossVectors(b, t).normalize();
    const ring = [];
    for (let j = 0; j < sides; j++) {
      const ang = (j / sides) * TAU + (opts.twist || 0) * i;
      ring.push(centers[i].clone().addScaledVector(b, Math.cos(ang) * pts[i].r).addScaledVector(nn, Math.sin(ang) * pts[i].r));
    }
    rings.push(ring);
  }
  const ambient = opts.ambient == null ? 0.36 : opts.ambient;
  const variation = opts.variation == null ? 0.10 : opts.variation;
  const seed = opts.seed || 3.17;
  for (let i = 0; i < n - 1; i++) {
    const inside = new THREE.Vector3().addVectors(centers[i], centers[i + 1]).multiplyScalar(0.5);
    const t0 = i / (n - 1), t1 = (i + 1) / (n - 1);
    for (let j = 0; j < sides; j++) {
      const j2 = (j + 1) % sides;
      const a = rings[i][j], b = rings[i][j2], c = rings[i + 1][j2], d = rings[i + 1][j];
      const phaseA = (opts.lengthTone ? lerp(t0, t1, 0.33) : 0.5);
      const phaseB = (opts.lengthTone ? lerp(t0, t1, 0.66) : 0.5);
      const colA = ((idx, phase) => (nrm) => {
        const varF = 1 + (hash(seed + idx * 9.7 + j * 3.3) - 0.5) * variation;
        let t = ambient + (1 - ambient) * Math.pow(diffuse(nrm), 0.86);
        if (opts.lengthTone) t = lerp(t, opts.lengthTone[0] + (opts.lengthTone[1] - opts.lengthTone[0]) * phase, opts.lengthTone[2] || 0.65);
        return tone(palette, t, varF * (opts.mul || 1), COL);
      })(i * 2, phaseA);
      const colB = ((idx, phase) => (nrm) => {
        const varF = 1 + (hash(seed + idx * 9.7 + j * 4.1 + 1.3) - 0.5) * variation;
        let t = ambient + (1 - ambient) * Math.pow(diffuse(nrm), 0.86);
        if (opts.lengthTone) t = lerp(t, opts.lengthTone[0] + (opts.lengthTone[1] - opts.lengthTone[0]) * phase, opts.lengthTone[2] || 0.65);
        return tone(palette, t, varF * (opts.mul || 1), COL);
      })(i * 2 + 1, phaseB);
      acc.addFace(inside, a, b, d, colA);
      acc.addFace(inside, b, c, d, colB);
    }
  }
}

/* ───────────────────────── 花 · 叶 · 穗 · 草 ───────────────────────── */
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _v = new THREE.Vector3();

// 重瓣花（玫瑰 / 洋牡丹 / 花毛茛）：外瓣 + 内瓣 + 花心 + 花萼
function addBlossom(acc, o) {
  const { x, y, z, R, palette } = o;
  const seed = o.seed == null ? 1 : o.seed;
  const center = V(x, y, z);
  if (o.normal) _q.setFromUnitVectors(UP, _v.copy(o.normal).normalize());
  else _q.copy(o.q || quatEuler(o.rotX || 0, o.rotY == null ? seed * 1.9 : o.rotY, o.rotZ || 0));
  const Q = _q.clone();
  const outerN = o.outer || (seed % 2 < 1 ? 5 : 6);
  const midN = o.mid || (outerN === 6 ? 5 : 4);
  const ambient = o.ambient == null ? 0.34 : o.ambient;
  const tiltLift = o.lift == null ? 1 : o.lift;
  // 花萼
  if (o.calyx !== false) {
    _q2.copy(Q);
    const cpos = V(0, -R * 0.14, 0).applyQuaternion(Q).add(center);
    addIco(acc, { M: ellipsoidM(cpos, _q2, R * 0.46, R * 0.34, R * 0.46), palette: PAL.calyx, ambient: 0.28, variation: 0.08, seed: seed + 2.2, mul: 0.92 });
  }
  const layer = (count, dist, rx, ry, rz, tilt, pal, phase, mul, lift) => {
    for (let i = 0; i < count; i++) {
      const a = phase + (i / count) * TAU + (hash(seed * 2.1 + i * 1.7 + count) - 0.5) * 0.20;
      const local = V(Math.cos(a) * dist, lift, Math.sin(a) * dist).applyQuaternion(Q).add(center);
      // M = T(worldPos) · R(Q) · R_y(-a) · R_z(tilt) · S(rx, ry, rz)
      const M = new THREE.Matrix4().makeTranslation(local.x, local.y, local.z)
        .multiply(new THREE.Matrix4().makeRotationFromQuaternion(Q))
        .multiply(new THREE.Matrix4().makeRotationY(-a))
        .multiply(new THREE.Matrix4().makeRotationZ(tilt + (hash(seed + i * 5.3) - 0.5) * 0.10))
        .multiply(new THREE.Matrix4().makeScale(rx, ry, rz));
      addIco(acc, { M, palette: pal, ambient, variation: 0.085, seed: seed * 3.3 + i * 7.1 + count, mul: mul * (0.96 + 0.08 * hash(seed + i * 11.3)), gradient: 0.04, gradR: R * 0.6 });
    }
  };
  // 外瓣：几乎平展，微微上翘
  layer(outerN, R * 0.62, R * 0.58, R * 0.24, R * 0.46, 0.30 * tiltLift, o.outerPal || palette, seed * 0.6, 0.94, R * 0.05);
  // 内瓣：更直立、颜色更亮，形成杯状花心
  layer(midN, R * 0.32, R * 0.43, R * 0.25, R * 0.38, 0.80 * tiltLift, o.midPal || palette, seed * 0.6 + 0.6, 1.04, R * 0.16);
  // 花心
  const corePos = V(0, R * 0.19, 0).applyQuaternion(Q).add(center);
  addIco(acc, { M: ellipsoidM(corePos, Q, R * 0.27, R * 0.22, R * 0.27), palette: o.centerPal || palette, ambient: ambient + 0.06, variation: 0.08, seed: seed + 8.1, mul: 1.09 });
}

// 雏菊 / 白瓣黄心
function addDaisy(acc, o) {
  const { x, y, z, R, palette } = o;
  const seed = o.seed == null ? 1 : o.seed;
  const center = V(x, y, z);
  if (o.normal) _q.setFromUnitVectors(UP, _v.copy(o.normal).normalize());
  else _q.copy(o.q || quatEuler(o.tiltX || 0, o.rotY == null ? seed * 2.3 : o.rotY, o.tiltZ || 0));
  const Q = _q.clone();
  const n = o.petals || 10;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + seed * 0.37;
    const local = V(Math.cos(a) * R * 0.63, R * 0.06, Math.sin(a) * R * 0.63).applyQuaternion(Q).add(center);
    const M = new THREE.Matrix4().makeTranslation(local.x, local.y, local.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(Q))
      .multiply(new THREE.Matrix4().makeRotationY(-a)).multiply(new THREE.Matrix4().makeRotationZ(0.10 + seed * 0.02))
      .multiply(new THREE.Matrix4().makeScale(R * 0.60, R * 0.085, R * 0.20));
    addIco(acc, { M, palette, ambient: 0.40, variation: 0.05, seed: seed + i * 3.17, mul: 0.98 + 0.04 * hash(seed + i) });
  }
  const core = V(0, R * 0.07, 0).applyQuaternion(Q).add(center);
  addIco(acc, { M: ellipsoidM(core, Q, R * 0.34, R * 0.20, R * 0.34), palette: o.centerPal || PAL.gold, ambient: 0.42, variation: 0.07, seed: seed + 5.5 });
}

// 穗状花（薰衣草 / 鼠尾草 / 香槟色穗花）：细茎 + 串珠花穗
function addSpike(acc, o) {
  const { x, y, z, h, palette } = o;
  const seed = o.seed == null ? 1 : o.seed;
  const leanX = o.leanX || 0, leanZ = o.leanZ || 0;
  const r = o.r || 0.03;
  const beads = o.beads || 7;
  const stemH = h;
  const top = V(x + leanX, y + stemH, z + leanZ);
  const pts = [];
  const sn = 5;
  for (let i = 0; i <= sn; i++) {
    const t = i / sn;
    pts.push({ x: x + leanX * t * t, y: y + stemH * t, z: z + leanZ * t * t, r: lerp(o.stemR || 0.008, 0.0045, t) });
  }
  addTube(acc, pts, 4, PAL.leaf, { ambient: 0.3, seed: seed + 1.1, variation: 0.08, lengthTone: [0.42, 0.72, 0.55], mul: 0.95 });
  const tStart = o.tStart == null ? 0.52 : o.tStart;
  for (let k = 0; k < beads; k++) {
    const u = (k + 0.5) / beads; // 0..1 along flowered part
    const t = lerp(tStart, 1.0, u);
    const bx = x + leanX * t * t + (o.spread || 0) * (hash(seed + k * 3.3) - 0.5) * 2 * u;
    const bz = z + leanZ * t * t + (o.spread || 0) * (hash(seed + k * 5.1 + 2) - 0.5) * 2 * u;
    const by = y + stemH * t;
    const profile = o.profile || 0.78 + 0.24 * Math.sin(Math.PI * u) - 0.22 * u;
    const rr = r * profile * (0.86 + 0.24 * hash(seed + k * 1.7));
    addBall(acc, bx, by, bz, rr * 0.95, rr * 1.28, rr * 0.95, palette, { detail: o.detail == null ? 0 : o.detail, ambient: 0.36, variation: 0.12, seed: seed + k * 2.71, rotY: seed + k, mul: 0.95 + 0.1 * u });
  }
}

// 一朵玫瑰的叶片轮：3–4 片小叶，贴在指定朝向
function addLeafCluster(acc, o) {
  const { x, y, z, palette } = o;
  const seed = o.seed == null ? 1 : o.seed;
  const size = o.size || 1;
  const normal = (o.normal ? _v.copy(o.normal) : _v.copy(UP)).normalize();
  _q.setFromUnitVectors(V(0, 0, 1), normal);
  const count = o.count || 3;
  const phase = o.phase == null ? seed * 0.9 : o.phase;
  for (let i = 0; i < count; i++) {
    const a = phase + (i - (count - 1) / 2) * (o.fan || 0.82);
    // 小叶：长轴沿径向，薄轴沿 normal
    const len = (0.085 + 0.03 * hash(seed + i * 2.9)) * size;
    const wid = len * (0.42 + 0.1 * hash(seed + i * 4.3));
    const local = V(Math.sin(a) * len * 0.86, Math.cos(a) * len * 0.86, 0.012);
    local.applyQuaternion(_q);
    const M = new THREE.Matrix4().makeTranslation(x + local.x, y + local.y, z + local.z)
      .multiply(new THREE.Matrix4().makeRotationFromQuaternion(_q))
      .multiply(new THREE.Matrix4().makeRotationZ(-a))
      .multiply(new THREE.Matrix4().makeScale(len * 0.62, wid, 0.022 * size));
    addIco(acc, { M, palette, ambient: 0.34, variation: 0.13, seed: seed * 2.3 + i * 6.1, mul: 0.92 + 0.16 * hash(seed + i * 3.9), gradient: 0.10, gradR: len });
  }
}

// 观赏草丛：弧形细叶 + 绒穗
function addGrassTuft(acc, o) {
  const { x, y, z, h, palette } = o;
  const seed = o.seed == null ? 1 : o.seed;
  const rng = mulberry32(Math.floor(seed * 7919) + 17);
  const blades = o.blades || 9;
  const bend = o.bend == null ? 0.22 : o.bend;
  const az0 = o.az0 == null ? rng() * TAU : o.az0;
  const plumeEvery = o.plumeEvery || 3;
  const tips = [];
  for (let b = 0; b < blades; b++) {
    const az = az0 + (b / blades) * TAU + (rng() - 0.5) * 0.6;
    const len = h * (0.70 + 0.42 * rng());
    const bendAmt = bend * (0.62 + 0.75 * rng());
    const inward = o.splay == null ? 0.045 : o.splay;
    const ox = x + Math.cos(az) * inward * rng(), oz = z + Math.sin(az) * inward * rng();
    const pts = [];
    const steps = 5;
    const rRand = 0.8 + 0.45 * rng();
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const yy = y + len * Math.sin(t * Math.PI * 0.58) / Math.sin(Math.PI * 0.58);
      const hd = bendAmt * Math.pow(t, 2.0);
      const r = lerp((o.r || 0.0125) * rRand, 0.0022, Math.pow(t, 0.8));
      pts.push({ x: ox + Math.cos(az) * hd, y: yy, z: oz + Math.sin(az) * hd, r });
    }
    addTube(acc, pts, 3, palette, { ambient: 0.26, variation: 0.10, seed: seed + b * 4.1, lengthTone: [0.30, 0.94, 0.78], mul: 0.94 + 0.12 * rng() });
    if (b % plumeEvery === 0 || (o.plumes === "all")) {
      const tip = pts[steps], prev = pts[steps - 1];
      const dir = V(tip.x - prev.x, tip.y - prev.y, tip.z - prev.z).normalize();
      const pq = new THREE.Quaternion().setFromUnitVectors(UP, dir);
      const pr = (o.plumeR || 0.02) * (0.8 + 0.5 * rng());
      const pc = V(tip.x + dir.x * pr * 2.1, tip.y + dir.y * pr * 2.1, tip.z + dir.z * pr * 2.1);
      addIco(acc, { M: ellipsoidM(pc, pq, pr, pr * 4.0, pr), palette: o.plumePalette || PAL.plume, ambient: 0.42, variation: 0.09, seed: seed + b * 9.1 + 4, gradient: 0.12, gradR: pr * 4 });
      tips.push([pc.x, pc.y, pc.z]);
    }
  }
}

/* ───────────────────────── 硬质小件 ───────────────────────── */
// 黄铜圆形花徽（朝 +z 或 -z）
function addMedallion(acc, o) {
  const { x, y, z, r } = o;
  const dir = o.dir || 1;
  const seg = 18, depth = 0.024;
  const zBack = z, zFront = z + dir * depth;
  const zRimFront = z + dir * (depth - 0.006);
  const rIn = r * 0.87;
  const ring = (rad, zz) => Array.from({ length: seg }, (_, i) => { const a = (i / seg) * TAU; return V(x + Math.cos(a) * rad, y + Math.sin(a) * rad, zz); });
  const back = ring(r, zBack), rim = ring(r, zRimFront), front = ring(rIn, zFront), inner = ring(rIn, zFront - dir * 0.004);
  const inside = V(x, y, z + dir * depth * 0.35);
  const pal = o.palette || PAL.brass;
  const colSide = (n) => tone(pal, 0.38 + 0.32 * Math.pow(diffuse(n), 0.8), 0.92, COL);
  const colRim = (n) => tone(pal, 0.55 + 0.4 * Math.pow(Math.abs(n.z), 0.7), 1.04, COL);
  for (let i = 0; i < seg; i++) {
    const j = (i + 1) % seg;
    acc.addFace(inside, back[i], back[j], rim[j], colSide);
    acc.addFace(inside, back[i], rim[j], rim[i], colSide);
    acc.addFace(inside, rim[i], rim[j], front[j], colRim);
    acc.addFace(inside, rim[i], front[j], front[i], colRim);
    // 内凹一点点的面底色（略暗，让浮起的花更亮）
    acc.addFace(V(x, y, zRimFront), front[i], front[j], V(x, y, zFront - dir * 0.02), (n) => tone(pal, 0.58 + 0.2 * Math.abs(n.z), 0.84, COL));
  }
  // 浮雕：六瓣小花 + 花心
  const faceZ = zFront - dir * 0.012;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.3;
    const px = x + Math.cos(a) * r * 0.36, py = y + Math.sin(a) * r * 0.36;
    const M = new THREE.Matrix4().makeTranslation(px, py, faceZ + dir * 0.006)
      .multiply(new THREE.Matrix4().makeRotationZ(a)).multiply(new THREE.Matrix4().makeScale(r * 0.33, r * 0.17, 0.010));
    addIco(acc, { M, palette: PAL.brassBright, ambient: 0.62, variation: 0.06, seed: 31 + i * 3.7, pow: 0.8, mul: 1.02 });
  }
  addBall(acc, x, y, faceZ + dir * 0.007, r * 0.17, r * 0.17, 0.012, PAL.brassBright, { detail: 1, ambient: 0.62, variation: 0.05, seed: 77.3, pow: 0.8 });
}
/* ═══════════════════════ 方案一 · 芳菲野境（全植被花丛） ═══════════════════════ */
// 方案一「芳菲野境」的全部植被；单独成函数，便于整体移植进方案二的花坛里
function addMeadowPlanting(acc) {
  // 全植被花境：不设任何硬质或裸土底座，叶团直接席地而起、相互叠压

  // 2) 细密的叶团地貌：六排小体量叶团，由后向前逐排压低、由绿转银
  const rngM = mulberry32(77123);
  // 机位在广场南侧（z 小的一侧看过来）：z 大为远侧、z 小为近侧。
  // 所以远侧（z 正）做高、近侧（z 负）压低，形成前低后高的花境层次。
  const rows = [
    { z: 0.36, n: 6, x0: -0.98, x1: 0.98, ry: [0.150, 0.190], rx: [0.150, 0.190], rz: [0.13, 0.16], pal: ["deep", "forest", "moss", "olive", "sage"] },
    { z: 0.24, n: 8, x0: -1.22, x1: 1.22, ry: [0.130, 0.170], rx: [0.150, 0.200], rz: [0.14, 0.17], pal: ["forest", "moss", "sage", "deep", "olive"] },
    { z: 0.11, n: 9, x0: -1.36, x1: 1.36, ry: [0.108, 0.148], rx: [0.155, 0.205], rz: [0.145, 0.17], pal: ["sage", "olive", "deep", "moss", "forest", "silver"] },
    { z: -0.03, n: 9, x0: -1.36, x1: 1.36, ry: [0.088, 0.122], rx: [0.150, 0.200], rz: [0.135, 0.16], pal: ["olive", "sage", "silver", "moss", "forest"] },
    { z: -0.17, n: 8, x0: -1.24, x1: 1.24, ry: [0.070, 0.098], rx: [0.145, 0.190], rz: [0.125, 0.15], pal: ["silver", "sage", "olive", "moss"] },
    { z: -0.30, n: 7, x0: -1.10, x1: 1.10, ry: [0.048, 0.070], rx: [0.135, 0.180], rz: [0.105, 0.13], pal: ["silver", "sage", "silver", "olive"] },
  ];
  const cush = [];
  for (const row of rows) {
    for (let i = 0; i < row.n; i++) {
      const t = row.n === 1 ? 0.5 : i / (row.n - 1);
      const x = lerp(row.x0, row.x1, t) + (rngM() - 0.5) * 0.07;
      const z = row.z + (rngM() - 0.5) * 0.06;
      const rx = lerp(row.rx[0], row.rx[1], rngM());
      const ry = lerp(row.ry[0], row.ry[1], rngM());
      const rz = lerp(row.rz[0], row.rz[1], rngM());
      const cy = 0.052 + ry * 0.66;
      const palName = row.pal[Math.floor(rngM() * row.pal.length)];
      const pal = PAL[palName];
      addLobe(acc, { x, y: cy, z, rx, ry, rz, palette: pal, seed: 100 + cush.length * 7.31, amp: 0.13, ambient: palName === "silver" ? 0.34 : 0.27, variation: 0.10, gradient: 0.07, rotY: rngM() * TAU });
      cush.push({ x, y: cy, z, rx, ry, rz });
    }
  }
  const surf = (x, z) => {
    let top = 0.08;
    for (const c of cush) {
      const dx = (x - c.x) / (c.rx * 0.96), dz = (z - c.z) / (c.rz * 0.96);
      const q = dx * dx + dz * dz;
      if (q < 1) top = Math.max(top, c.y + c.ry * Math.sqrt(1 - q) * 0.94);
    }
    return top;
  };

  // 3) 在叶团上抽出的小叶簇：每团一两撮，让叶缘不是光滑的多面体
  const rngL = mulberry32(4201);
  cush.forEach((c, ci) => {
    const sprays = 1 + (ci % 3 === 0 ? 1 : 0);
    for (let k = 0; k < sprays; k++) {
      const a = rngL() * TAU;
      const hx = Math.cos(a) * c.rx * 0.52, hz = Math.sin(a) * c.rz * 0.52;
      const px = c.x + hx, pz = c.z + hz;
      const py = c.y + c.ry * Math.sqrt(Math.max(0.15, 1 - (hx / c.rx) ** 2 - (hz / c.rz) ** 2)) * 0.9;
      const nrm = V(hx / c.rx * 0.9, 0.9, hz / c.rz * 0.9).normalize();
      addLeafCluster(acc, { x: px, y: py, z: pz, palette: ci % 4 === 0 ? PAL.moss : ci % 4 === 1 ? PAL.sage : ci % 4 === 2 ? PAL.olive : PAL.forest, normal: nrm, size: 1.25 + 0.5 * rngL(), seed: 900 + ci * 4.3 + k * 2.1, count: 4, fan: 0.9, phase: rngL() * TAU });
    }
  });

  // 4) 花：用拒绝采样在椭圆花床内铺开，花头略高于叶面
  const rng = mulberry32(20261228);
  const placed = [];
  const scatter = (count, xmin, xmax, zmin, zmax, minD) => {
    const out = [];
    let guard = 0;
    while (out.length < count && guard++ < 9000) {
      const x = lerp(xmin, xmax, rng()), z = lerp(zmin, zmax, rng());
      if ((x / 1.43) ** 2 + ((z - 0.03) / 0.53) ** 2 > 1) continue;
      if (placed.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < minD * minD)) continue;
      placed.push({ x, z });
      out.push({ x, z });
    }
    return out;
  };

  // —— 左侧暖色：珊瑚玫瑰 ——
  scatter(12, -1.31, -0.30, -0.32, 0.39, 0.138).forEach((p, i) => {
    const R = 0.066 + 0.022 * rng();
    const pal = i % 3 === 2 ? PAL.rose : PAL.coral;
    const px = p.x + (rng() - 0.5) * 0.05, pz = p.z + (rng() - 0.5) * 0.05;
    const py = surf(px, pz) + R * 0.58 + 0.005 * i;
    addStemBlade(acc, px, surf(px, pz) - 0.04, pz, px, py - R * 0.2, pz, 0.006);
    addBlossom(acc, { x: px, y: py, z: pz, R, palette: pal, seed: 11.3 + i * 3.9, rotX: 0.06 + 0.2 * rng() * (rng() < 0.5 ? -1 : 1), rotZ: (rng() - 0.5) * 0.3, outer: i % 2 ? 6 : 5 });
  });
  // —— 杏色 / 蜜桃色小花，穿插在暖区与中段 ——
  scatter(7, -1.28, -0.18, -0.30, 0.36, 0.16).forEach((p, i) => {
    const R = 0.050 + 0.014 * rng();
    const px = p.x + (rng() - 0.5) * 0.04, pz = p.z + (rng() - 0.5) * 0.04;
    const py = surf(px, pz) + R * 0.62;
    addStemBlade(acc, px, surf(px, pz) - 0.04, pz, px, py - R * 0.2, pz, 0.005);
    addBlossom(acc, { x: px, y: py, z: pz, R, palette: i % 2 ? PAL.apricot : PAL.peach, seed: 23.7 + i * 4.3, rotX: (rng() - 0.5) * 0.4, rotZ: (rng() - 0.5) * 0.3, outer: i % 2 ? 5 : 6 });
  });
  // —— 中段：腮粉 / 香槟奶油大花 ——
  scatter(13, -0.46, 0.66, -0.31, 0.40, 0.145).forEach((p, i) => {
    const R = 0.062 + 0.022 * rng();
    const pal = i % 3 === 0 ? PAL.blush : i % 3 === 1 ? PAL.cream : PAL.peach;
    const px = p.x + (rng() - 0.5) * 0.06, pz = p.z + (rng() - 0.5) * 0.06;
    const py = surf(px, pz) + R * 0.56;
    addStemBlade(acc, px, surf(px, pz) - 0.04, pz, px, py - R * 0.2, pz, 0.0065);
    addBlossom(acc, { x: px, y: py, z: pz, R, palette: pal, midPal: pal === PAL.cream ? PAL.ivory : pal, seed: 37.9 + i * 5.3, rotX: (rng() - 0.5) * 0.4, rotZ: (rng() - 0.5) * 0.3, outer: i % 2 ? 6 : 5 });
  });
  // 香槟 / 腮粉穗花：后排再起一层竖向节奏
  const blushSpikes = [[-0.48, -0.29, 0.44], [-0.33, -0.33, 0.52], [-0.16, -0.28, 0.43], [0.02, -0.34, 0.53], [0.18, -0.29, 0.45], [0.36, -0.33, 0.50], [-0.70, -0.34, 0.40], [0.52, -0.30, 0.42]];
  blushSpikes.forEach(([x, z, h], i) => {
    const r = 0.032 + 0.007 * hash(i + 4.2);
    addSpike(acc, { x, y: surf(x, z) - 0.07, z, h: h + 0.07, r, palette: i % 3 === 1 ? PAL.blush : PAL.cream, seed: 41.2 + i * 3.7, leanX: (hash(i * 2.1) - 0.5) * 0.10, leanZ: 0.03 + 0.04 * hash(i + 9.1), beads: 9, tStart: 0.42, spread: 0.006, stemR: 0.0085 });
  });

  // —— 右侧冷色：薰衣草紫 / 蓝紫 / 紫罗兰穗花成片 ——
  const lavSpots = [];
  let guard = 0;
  while (lavSpots.length < 26 && guard++ < 4000) {
    const x = lerp(0.24, 1.38, rng()), z = lerp(-0.38, 0.42, rng());
    if ((x / 1.43) ** 2 + ((z - 0.03) / 0.53) ** 2 > 0.97) continue;
    if (lavSpots.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 0.060 ** 2)) continue;
    lavSpots.push({ x, z });
  }
  // 左侧点几支冷色，避免暖区单调
  [[-1.30, -0.24], [-1.12, -0.34], [-0.94, -0.34], [-0.76, -0.36], [-0.60, 0.30], [-0.22, -0.36], [0.10, -0.36]].forEach(([x, z]) => lavSpots.push({ x, z }));
  // 右前缘补几支矮穗，压住冷区前端的绿色留白
  [[0.60, -0.40, 0.27], [0.87, -0.38, 0.25], [1.09, -0.32, 0.27], [1.22, -0.22, 0.29], [0.47, -0.39, 0.24], [0.75, -0.32, 0.23], [1.02, -0.14, 0.28]].forEach(([x, z, hh]) => lavSpots.push({ x, z, hh }));
  lavSpots.forEach((p, i) => {
    const baseY = surf(p.x, p.z);
    const h = p.hh || (0.19 + 0.15 * hash(i * 3.1 + 2.7) + (p.z < -0.12 ? 0.05 : 0));
    const pal = i % 5 === 0 ? PAL.violet : i % 5 === 1 ? PAL.lavender : i % 5 === 2 ? PAL.blue : i % 5 === 3 ? PAL.lavender : PAL.violet;
    const r = 0.029 + 0.010 * hash(i + 8.3);
    addSpike(acc, { x: p.x, y: baseY - 0.07, z: p.z, h: h + 0.07, r, palette: pal, seed: 51.7 + i * 2.9, leanX: (hash(i + 1.7) - 0.5) * 0.13, leanZ: (hash(i + 6.1) - 0.35) * 0.11, beads: 7 + (i % 2), tStart: 0.46, spread: 0.008, stemR: 0.0075 });
  });

  // —— 白雏菊：从右侧铺向中段前缘 ——
  const daisySpots = scatter(24, -0.22, 1.36, -0.42, 0.12, 0.075);
  [[-0.96, -0.36], [-0.62, -0.38], [-0.34, -0.36], [-1.22, -0.28], [0.62, -0.40], [0.22, -0.42], [0.50, -0.40], [0.84, -0.37], [1.12, -0.30], [1.32, -0.18], [0.74, -0.16], [1.22, 0.02]].forEach(([x, z]) => daisySpots.push({ x, z }));
  daisySpots.forEach((p, i) => {
    const R = 0.055 + 0.016 * hash(i * 2.3 + 5.7);
    const px = p.x + (hash(i + 1.1) - 0.5) * 0.03, pz = p.z + (hash(i + 2.7) - 0.5) * 0.03;
    const py = surf(px, pz) + R * 0.46 + 0.012 * (i % 3);
    addStemBlade(acc, px, surf(px, pz) - 0.03, pz, px, py, pz, 0.0045);
    const pal = i % 5 === 0 ? PAL.ivory : PAL.white;
    addDaisy(acc, { x: px, y: py, z: pz, R, palette: pal, seed: 61.2 + i * 4.7, tiltX: 0.10 + 0.34 * hash(i + 3.9), tiltZ: (hash(i + 6.3) - 0.5) * 0.45, petals: i % 3 === 0 ? 9 : 11 });
  });

  // —— 花苞：细小圆珠，错落在花头之间 ——
  for (let i = 0; i < 12; i++) {
    const x = lerp(-1.26, 1.30, rng()), z = lerp(-0.28, 0.38, rng());
    if ((x / 1.40) ** 2 + ((z - 0.03) / 0.50) ** 2 > 1) continue;
    const R = 0.024 + 0.011 * rng();
    const pal = x < -0.4 ? (i % 2 ? PAL.coral : PAL.rose) : x < 0.32 ? (i % 2 ? PAL.blush : PAL.cream) : (i % 2 ? PAL.lavender : PAL.violet);
    const by = surf(x, z) + 0.06 + 0.17 * rng();
    addStemBlade(acc, x, surf(x, z) - 0.04, z, x + (rng() - 0.5) * 0.04, by, z + (rng() - 0.5) * 0.04, 0.0045);
    addBall(acc, x, by + R * 0.45, z, R * 0.82, R * 1.1, R * 0.82, pal, { ambient: 0.36, variation: 0.10, seed: 71.3 + i * 2.1, rotZ: (rng() - 0.5) * 0.4 });
    addBall(acc, x, by + R * 0.05, z, R * 0.78, R * 0.52, R * 0.78, PAL.calyx, { ambient: 0.30, variation: 0.08, seed: 73.1 + i * 1.9 });
  }

  // —— 满天星：细碎白花成簇浮在叶面与花头之间 ——
  const clusters = [[-1.05, 0.03, 6], [-0.66, 0.12, 6], [-0.30, 0.10, 7], [0.02, 0.16, 6], [0.32, 0.08, 7], [0.62, 0.20, 6], [0.90, 0.05, 6], [1.16, 0.20, 6], [1.26, -0.08, 5], [-0.90, 0.30, 5], [0.44, 0.36, 6], [-0.14, 0.32, 5]];
  clusters.forEach(([cx, cz, n], ci) => {
    const baseY = surf(cx, cz) - 0.05;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + ci * 1.3;
      const rr = 0.07 + 0.09 * hash(ci * 3.7 + i * 1.9);
      const tx = cx + Math.cos(a) * rr, tz = cz + Math.sin(a) * rr * 0.72;
      const ty = baseY + 0.13 + 0.17 * hash(ci * 5.1 + i * 2.3);
      addStemBlade(acc, cx, baseY, cz, tx, ty, tz, 0.0040);
      addBall(acc, tx, ty, tz, 0.018 + 0.007 * hash(i + ci * 2.2), 0.016, 0.018 + 0.007 * hash(i + ci), i % 4 === 0 ? PAL.cream : i % 4 === 1 ? PAL.blush : PAL.white, { ambient: 0.42, variation: 0.06, seed: ci * 3.9 + i * 1.3 });
    }
  });

  // —— 观赏草：四丛金叶抽穗 + 前端一小丛蓝绿细草 ——
  const tufts = [
    [-1.28, -0.20, 0.48, PAL.grassGold, 8.1, 11],
    [-0.66, -0.30, 0.54, PAL.grassGold, 15.4, 11],
    [0.20, -0.32, 0.54, PAL.grassGold, 22.6, 11],
    [1.18, -0.24, 0.48, PAL.grassGold, 29.7, 11],
  ];
  tufts.forEach(([x, z, h, pal, seed, blades], i) => {
    addGrassTuft(acc, { x, y: Math.max(0.06, surf(x, z) - 0.12), z, h, bend: 0.25, palette: pal, seed, blades, az0: i * 0.8, splay: 0.05, r: 0.015, plumeEvery: 2, plumePalette: i === 1 ? PAL.blush : PAL.plume, plumeR: 0.017 });
  });
  addGrassTuft(acc, { x: 1.31, y: Math.max(0.055, surf(1.31, 0.12) - 0.08), z: 0.12, h: 0.34, bend: 0.18, palette: PAL.grassBlue, seed: 35.2, blades: 9, az0: 2.1, splay: 0.035, r: 0.011, plumeEvery: 3, plumePalette: PAL.cream, plumeR: 0.012 });
  addGrassTuft(acc, { x: -1.31, y: Math.max(0.055, surf(-1.31, 0.14) - 0.08), z: 0.14, h: 0.30, bend: 0.16, palette: PAL.grassBlue, seed: 37.6, blades: 8, az0: 0.6, splay: 0.03, r: 0.010, plumeEvery: 4, plumePalette: PAL.cream, plumeR: 0.011 });

  // —— 前缘点花：沿花床前沿手点一排中大型花头，让近景也有花可看 ——
  [[-1.18, -0.27, PAL.coral, 0.080, 810.3], [-0.96, -0.36, PAL.rose, 0.074, 812.7], [-0.72, -0.37, PAL.coral, 0.078, 815.1], [-0.50, -0.38, PAL.blush, 0.076, 817.6], [-0.28, -0.36, PAL.peach, 0.072, 820.2], [0.36, -0.38, PAL.cream, 0.078, 823.4], [0.62, -0.38, PAL.blush, 0.074, 826.1], [0.90, -0.37, PAL.cream, 0.078, 829.5], [1.16, -0.31, PAL.peach, 0.070, 832.3], [1.30, -0.20, PAL.apricot, 0.064, 835.7]].forEach(([x, z, pal, R, seed], i) => {
    const s = surf(x, z), py = s + R * 0.60;
    addStemBlade(acc, x, s - 0.04, z, x, py - R * 0.2, z, 0.0065);
    addBlossom(acc, { x, y: py, z, R, palette: pal, midPal: pal === PAL.cream ? PAL.ivory : pal, seed, rotX: (hash(seed) - 0.5) * 0.36, rotZ: (hash(seed + 3.7) - 0.5) * 0.3, outer: i % 2 ? 6 : 5 });
  });
}

// 细软花茎，不作叶团明暗，只要一根线
function addStemBlade(acc, x0, y0, z0, x1, y1, z1, r = 0.0055) {
  const pts = [];
  for (let i = 0; i <= 3; i++) {
    const t = i / 3;
    pts.push({ x: lerp(x0, x1, t), y: lerp(y0, y1, t), z: lerp(z0, z1, t), r: lerp(r, r * 0.55, t) });
  }
  addTube(acc, pts, 3, PAL.leaf, { ambient: 0.28, variation: 0.06, seed: 91.3, lengthTone: [0.34, 0.62, 0.4] });
}

/* ═══════════════ 组合案 · 典藏花坛 × 芳菲野境（保留方案二花坛硬质，坛内植被整套换成方案一） ═══════════════ */
function buildParterreMeadow() {
  const acc = new Acc();
  // 1) 石基座
  addChamferPrism(acc, { y0: 0.0, y1: 0.075, w0: 3.08, d0: 1.32, c0: 0.11, w1: 3.04, d1: 1.28, c1: 0.10, palette: PAL.stoneDark, ambient: 0.48, seed: 3.1, top: false });
  addChamferPrism(acc, { y0: 0.075, y1: 0.105, w0: 3.04, d0: 1.28, c0: 0.10, w1: 3.02, d1: 1.26, c1: 0.095, palette: PAL.stoneWarm, ambient: 0.52, seed: 5.4, variation: 0.03 });
  // 2) 赤陶砖皮：四道卧砌，砖缝略深内收
  const bodyY0 = 0.105, nCourse = 4, totalBody = 0.296;
  addChamferPrism(acc, { y0: bodyY0, y1: bodyY0 + totalBody, w0: 2.80, d0: 1.04, c0: 0.03, w1: 2.80, d1: 1.04, c1: 0.03, palette: PAL.mortar, ambient: 0.36, seed: 17.6, variation: 0.06, top: false });
  for (let k = 0; k < nCourse; k++) {
    const y0 = bodyY0 + k * (totalBody / nCourse) + 0.0045;
    const y1 = bodyY0 + (k + 1) * (totalBody / nCourse) - 0.0045;
    const pal = [PAL.terracotta, PAL.terracottaWarm, PAL.terracotta, PAL.terracottaDeep][k];
    addChamferPrism(acc, { y0, y1, w0: 2.86, d0: 1.10, c0: 0.035, w1: 2.87, d1: 1.11, c1: 0.038, palette: pal, ambient: 0.46, seed: 11.2 + k * 3.7, variation: 0.07, top: false, pow: 0.88 });
  }
  // 3) 四角暖石壁柱 + 柱头
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    addChamferPrism(acc, { x: sx * 1.405, z: sz * 0.525, y0: bodyY0, y1: 0.405, w0: 0.15, d0: 0.15, c0: 0.022, w1: 0.15, d1: 0.15, c1: 0.022, palette: PAL.stoneWarm, ambient: 0.52, seed: 23.1 + sx * 2 + sz, variation: 0.035, top: false });
    addChamferPrism(acc, { x: sx * 1.405, z: sz * 0.525, y0: 0.385, y1: 0.422, w0: 0.175, d0: 0.175, c0: 0.025, w1: 0.165, d1: 0.165, c1: 0.025, palette: PAL.stoneLight, ambient: 0.55, seed: 25.3 + sx + sz * 3, variation: 0.035, top: true });
  }
  // 4) 暖石线脚与压顶
  addChamferPrism(acc, { y0: 0.398, y1: 0.428, w0: 2.93, d0: 1.17, c0: 0.07, w1: 2.96, d1: 1.20, c1: 0.075, palette: PAL.stoneWarm, ambient: 0.53, seed: 31.7, variation: 0.035 });
  addChamferPrism(acc, { y0: 0.428, y1: 0.512, w0: 3.00, d0: 1.24, c0: 0.08, w1: 3.00, d1: 1.24, c1: 0.08, palette: PAL.stoneLight, ambient: 0.56, seed: 33.2, variation: 0.04, topAmbient: 0.82 });
  addChamferPrism(acc, { y0: 0.428, y1: 0.442, w0: 2.985, d0: 1.225, c0: 0.08, w1: 3.005, d1: 1.245, c1: 0.08, palette: PAL.stoneWarm, ambient: 0.50, seed: 35.1, variation: 0.03, top: false });
  addChamferPrism(acc, { y0: 0.512, y1: 0.535, w0: 3.00, d0: 1.24, c0: 0.08, w1: 2.955, d1: 1.195, c1: 0.085, palette: PAL.stoneLight, ambient: 0.58, seed: 37.4, variation: 0.035, topAmbient: 0.86 });
  // 5) 种植土（保留原花坛的松软土床；去掉原来的起伏土丘，表面保持平整以免在野境叶缘下露出暗色凸台）
  addChamferPrism(acc, { y0: 0.50, y1: 0.565, w0: 2.74, d0: 0.97, c0: 0.06, w1: 2.76, d1: 0.99, c1: 0.07, palette: PAL.soil, ambient: 0.34, seed: 41.9, variation: 0.10, topAmbient: 0.62 });
  // 6) 黄铜花徽（正反两面长边中央）
  addMedallion(acc, { x: 0, y: 0.265, z: 0.557, r: 0.112, dir: 1 });
  addMedallion(acc, { x: 0, y: 0.265, z: -0.557, r: 0.112, dir: -1 });

  // 7) 坛内植被：整套「芳菲野境」植被（叶团、花、穗、草、雏菊、花苞、满天星）收拢后落在土床上
  //    原野境体量约 3.1 × 1.0m，花坛内口 2.76 × 0.99m；x/z 略收拢、y 等比压低，使叶缘不越出压顶。
  const veg = new Acc();
  addMeadowPlanting(veg);
  const SX = 0.875, SY = 0.90, SZ = 0.88, DX = 0, DY = 0.535, DZ = -0.02;
  for (let i = 0; i + 2 < veg.pos.length; i += 3) {
    acc.pos.push(veg.pos[i] * SX + DX, veg.pos[i + 1] * SY + DY, veg.pos[i + 2] * SZ + DZ);
  }
  for (let i = 0; i < veg.col.length; i++) acc.col.push(veg.col[i]);

  // 8) 坛口前沿两角收边：整套野境收拢后，前缘两角会露出较多土面。
  //    用同一套叶团、同款花材补种，填满土角，并让叶缘自然漫到坛口内沿。
  const soilTop = 0.565;
  const fill = [
    // x, z, rx, ry, rz, 叶团色, 小叶簇色
    [-1.30, -0.27, 0.142, 0.070, 0.120, "silver", "moss"],
    [-1.185, -0.36, 0.140, 0.064, 0.112, "sage", "olive"],
    [-1.045, -0.397, 0.135, 0.058, 0.104, "olive", "sage"],
    [1.045, -0.397, 0.135, 0.058, 0.104, "sage", "moss"],
    [1.19, -0.36, 0.140, 0.064, 0.112, "moss", "sage"],
    [1.305, -0.27, 0.142, 0.070, 0.120, "silver", "olive"],
  ];
  fill.forEach(([x, z, rx, ry, rz, pw, pl], i) => {
    const cy = soilTop + ry * 0.62;
    addLobe(acc, { x, y: cy, z, rx, ry, rz, palette: PAL[pw], seed: 1801 + i * 7.31, amp: 0.13, ambient: pw === "silver" ? 0.34 : 0.27, variation: 0.10, gradient: 0.07, rotY: i * 1.7 + 0.4 });
    const a = 0.7 + i * 1.9;
    const dx = Math.cos(a) * rx * 0.45, dz = Math.sin(a) * rz * 0.45;
    const px = x + dx, pz = z + dz;
    const py = cy + ry * Math.sqrt(Math.max(0.15, 1 - (dx / rx) ** 2 - (dz / rz) ** 2)) * 0.9;
    addLeafCluster(acc, { x: px, y: py, z: pz, palette: PAL[pl], normal: V(dx / rx * 0.9, 0.9, dz / rz * 0.9).normalize(), size: 1.22 + 0.30 * hash(i + 2.2), seed: 920 + i * 4.7, count: 4, fan: 0.9, phase: a });
  });
  const topAt = (x, z) => {
    let top = soilTop;
    for (const [fx, fz, rx, ry, rz] of fill) {
      const dx = (x - fx) / (rx * 0.94), dz = (z - fz) / (rz * 0.94);
      const q = dx * dx + dz * dz;
      if (q < 1) top = Math.max(top, soilTop + ry * 0.62 + ry * Math.sqrt(1 - q) * 0.94);
    }
    return top;
  };
  // 同款花头：左前角延续珊瑚/玫瑰暖调，右前角补腮粉与奶油
  [[-1.255, -0.31, PAL.coral, 0.068, 841.3], [-1.155, -0.39, PAL.rose, 0.056, 843.1], [1.25, -0.31, PAL.blush, 0.070, 845.7], [1.17, -0.385, PAL.cream, 0.066, 848.1]].forEach(([x, z, pal, R, seed], i) => {
    const py = topAt(x, z) + R * 0.58;
    addStemBlade(acc, x, soilTop - 0.02, z, x, py - R * 0.2, z, 0.0062);
    addBlossom(acc, { x, y: py, z, R, palette: pal, midPal: pal === PAL.cream ? PAL.ivory : pal, seed, rotX: (hash(seed) - 0.5) * 0.36, rotZ: (hash(seed + 3.7) - 0.5) * 0.32, outer: i % 2 ? 6 : 5 });
  });
  // 同款雏菊：两角点几朵白/象牙
  [[-1.325, -0.235, PAL.white, 0.050, 861.4], [-1.07, -0.405, PAL.ivory, 0.046, 863.8], [1.325, -0.23, PAL.white, 0.052, 866.2], [1.065, -0.40, PAL.ivory, 0.047, 868.6]].forEach(([x, z, pal, R, seed], i) => {
    const py = topAt(x, z) + R * 0.48 + 0.012 * (i % 2);
    addStemBlade(acc, x, soilTop - 0.02, z, x, py, z, 0.0045);
    addDaisy(acc, { x, y: py, z, R, palette: pal, seed, tiltX: 0.14 + 0.22 * hash(i + 3.9), tiltZ: (hash(i + 6.3) - 0.5) * 0.42, petals: i % 2 ? 9 : 11 });
  });
  // 同款矮穗：右前角以薰衣草紫/蓝紫收口，左前角一支紫穗呼应
  [[-1.33, -0.33, 0.24, PAL.violet, -0.025, -0.015], [-1.22, -0.412, 0.20, PAL.lavender, 0.02, -0.005], [1.28, -0.41, 0.21, PAL.blue, 0.02, -0.01], [1.335, -0.345, 0.26, PAL.lavender, -0.02, -0.03]].forEach(([x, z, hh, pal, lx, lz], i) => {
    addSpike(acc, { x, y: soilTop + 0.02, z, h: hh, r: 0.030 + 0.004 * hash(i + 8.3), palette: pal, seed: 51.7 + i * 2.9 + 70, leanX: lx, leanZ: lz, beads: 8, tStart: 0.44, spread: 0.007, stemR: 0.0075 });
  });
  return acc.geometry();
}

/** 生产用：返回一个花坛的顶点色几何，供 InstancedMesh 复制到 24 个花丛位。 */
export function buildPlazaFlowerGeometry() {
  return buildParterreMeadow();
}

