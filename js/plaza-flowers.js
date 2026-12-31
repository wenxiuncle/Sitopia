// 广场花坛 · 精简大花版（设计定稿 / 生产用几何，尚未接入运行时代码）
// 目标：每座花坛（硬质 + 植被）总三角面 ≤ 2000，花头更大、更醒目，低多边形块面语言。
// 局部坐标：x 沿长边，z 朝外（+z 为镜头正面），y 向上，地面 y=0，单位：米。
import * as THREE from "../vendor/three.module.min.js";

export const TRIANGLE_BUDGET = 2000;

const TAU = Math.PI * 2;
const LIGHT = new THREE.Vector3(-0.34, 0.84, 0.42).normalize();
const COL = new THREE.Color();
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const Y = V(0, 1, 0);

function frac(n) { return n - Math.floor(n); }
function hash(n) { return frac(Math.sin(n * 127.1 + 311.7) * 43758.5453); }
function clamp01(n) { return n < 0 ? 0 : n > 1 ? 1 : n; }
function lerp(a, b, t) { return a + (b - a) * t; }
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
function rgb(pal, t, mul = 1) {
  tone(pal, t, mul, COL);
  return { r: COL.r, g: COL.g, b: COL.b };
}

/* ───────────────────────── 调色板 ───────────────────────── */
const PAL = {
  // 叶团
  deep: makePalette({ shadow: "#285044", mid: "#3f7460", light: "#5f9a76", glow: "#92c18d" }),
  forest: makePalette({ shadow: "#2f5a41", mid: "#4b8557", light: "#71a867", glow: "#a8d08d" }),
  sage: makePalette({ shadow: "#4b6f5b", mid: "#73a07f", light: "#9dbf9f", glow: "#cfe1bd" }),
  olive: makePalette({ shadow: "#52673c", mid: "#7a9a4f", light: "#a6b965", glow: "#d7dd94" }),
  moss: makePalette({ shadow: "#3a6141", mid: "#5d8a50", light: "#86ae66", glow: "#bad68d" }),
  silver: makePalette({ shadow: "#627c6d", mid: "#8ea594", light: "#b9cbb9", glow: "#e6edda" }),
  leaf: makePalette({ shadow: "#2a4c36", mid: "#446f47", light: "#638f56", glow: "#95b87d" }),
  leafBright: makePalette({ shadow: "#2f5b3c", mid: "#4f8a50", light: "#7cae62", glow: "#b8d68a" }),
  leafLime: makePalette({ shadow: "#3f5a30", mid: "#6c893d", light: "#95af50", glow: "#cbd985" }),
  // 花：暖色
  coral: makePalette({ shadow: "#a33652", mid: "#df5c76", light: "#f78b9a", glow: "#ffd0c8" }),
  rose: makePalette({ shadow: "#a53c62", mid: "#e2678b", light: "#f79cb8", glow: "#ffd6e2" }),
  blush: makePalette({ shadow: "#b95f78", mid: "#ec8ba4", light: "#fac1c9", glow: "#ffe6df" }),
  fuchsia: makePalette({ shadow: "#8e1f5a", mid: "#d63384", light: "#f25ca2", glow: "#ffd1e8" }),
  apricot: makePalette({ shadow: "#b3592f", mid: "#e88742", light: "#f7b269", glow: "#ffd9a6" }),
  tangerine: makePalette({ shadow: "#b2431f", mid: "#e96b2c", light: "#ff9a4d", glow: "#ffe0a3" }),
  peach: makePalette({ shadow: "#bc6a5d", mid: "#ee957c", light: "#f9bba0", glow: "#ffe3cd" }),
  sun: makePalette({ shadow: "#b26c12", mid: "#e99d18", light: "#ffc93f", glow: "#fff3a6" }),
  honey: makePalette({ shadow: "#c78a1e", mid: "#f2b632", light: "#ffd966", glow: "#fff4b8" }),
  cream: makePalette({ shadow: "#c29c6c", mid: "#edd0a0", light: "#fbe6c2", glow: "#fff8e2" }),
  ivory: makePalette({ shadow: "#c2b699", mid: "#eadfc5", light: "#fbf3e0", glow: "#fffef5" }),
  // 花：冷色
  lavender: makePalette({ shadow: "#4b468f", mid: "#7a6fc2", light: "#a79be0", glow: "#d9cff8" }),
  lilac: makePalette({ shadow: "#604da8", mid: "#957ddb", light: "#c2aef0", glow: "#f0e6ff" }),
  violet: makePalette({ shadow: "#4b337f", mid: "#7452b4", light: "#a585d8", glow: "#dcc4f0" }),
  blue: makePalette({ shadow: "#3b4d99", mid: "#5c74cf", light: "#90a9f1", glow: "#d6e3ff" }),
  // 花心 / 金属
  gold: makePalette({ shadow: "#8f5a13", mid: "#d29222", light: "#f3c044", glow: "#ffeaa3" }),
  amber: makePalette({ shadow: "#8a4b12", mid: "#c9791c", light: "#f0a83a", glow: "#ffe08a" }),
  brass: makePalette({ shadow: "#73501f", mid: "#ad7b31", light: "#d9a94e", glow: "#ffe29a" }),
  brassLight: makePalette({ shadow: "#9a7335", mid: "#d3a654", light: "#f4d07d", glow: "#fff3bd" }),
  brassDark: makePalette({ shadow: "#533919", mid: "#805b28", light: "#a77d3c", glow: "#cfa55a" }),
  // 茎
  stem: makePalette({ shadow: "#2b4728", mid: "#426632", light: "#60883f", glow: "#8eac5d" }),
  // 硬质
  stoneLight: makePalette({ shadow: "#9b9080", mid: "#c9bda8", light: "#e4d9c2", glow: "#f6eedb" }),
  stoneWarm: makePalette({ shadow: "#8d7f6c", mid: "#b9aa92", light: "#d6c8ae", glow: "#ece0c9" }),
  stoneDark: makePalette({ shadow: "#62584b", mid: "#8a7b68", light: "#ab9a83", glow: "#c9b79e" }),
  terracotta: makePalette({ shadow: "#86412f", mid: "#b45f45", light: "#d17d60", glow: "#e89e80" }),
  terracottaWarm: makePalette({ shadow: "#934632", mid: "#c2664b", light: "#dd8667", glow: "#f0aa8b" }),
  terracottaDeep: makePalette({ shadow: "#753628", mid: "#a2503b", light: "#c46d54", glow: "#dc8e73" }),
  soil: makePalette({ shadow: "#1d1714", mid: "#342920", light: "#4d3b2c", glow: "#6a523d" }),
};

/* ───────────────────────── 三角面收集器 ───────────────────────── */
class Builder {
  constructor() { this.pos = []; this.col = []; this.cat = "other"; this.counts = {}; }
  begin(cat) { this.cat = cat; }
  _count() { this.counts[this.cat] = (this.counts[this.cat] || 0) + 1; }
  _push(a, b, c, ca, cb, cc) {
    this.pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    this.col.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
    this._count();
  }
  tri(a, b, c, color, hint, doubleSided = false) {
    const ab = new THREE.Vector3().subVectors(b, a);
    const ac = new THREE.Vector3().subVectors(c, a);
    const n = new THREE.Vector3().crossVectors(ab, ac);
    if (n.lengthSq() < 1e-14) return;
    let cb = null, cc = null;
    if (Array.isArray(color)) cb = color[1], cc = color[2];
    if (hint && n.dot(hint) < 0) {
      const t = b; b = c; c = t;
      if (cb) { const q = cb; cb = cc; cc = q; }
      n.negate();
    }
    n.normalize();
    let ca = color, cB = cb || color, cC = cc || color;
    if (typeof color === "function") { ca = color(n); cB = cC = ca; }
    else if (Array.isArray(color)) { ca = color[0]; cB = cb; cC = cc; }
    this._push(a, b, c, ca, cB, cC);
    if (doubleSided) this._push(a, c, b, ca, cC, cB);
  }
  quad(a, b, c, d, color, hint) {
    this.tri(a, b, c, color, hint);
    this.tri(a, c, d, color, hint);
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

/* ───────────────────────── 硬质：精简花坛 ───────────────────────── */
function ring(y, w, d, c) {
  const hw = w / 2, hd = d / 2, cc = Math.min(c, hw * 0.9, hd * 0.9);
  return [[hw - cc, -hd], [hw, -hd + cc], [hw, hd - cc], [hw - cc, hd], [-hw + cc, hd], [-hw, hd - cc], [-hw, -hd + cc], [-hw + cc, -hd]]
    .map(([x, z]) => V(x, y, z));
}
function flat(pal, ambient, mul = 1, power = 0.9, variation = 0.035, seed = 1) {
  const fac = 1 + (hash(seed * 7.3) - 0.5) * variation;
  return (n) => rgb(pal, ambient + (1 - ambient) * Math.pow(diffuse(n), power), mul * fac);
}
function loftBand(b, lo, hi, pal, o = {}) {
  const ambient = o.ambient == null ? 0.5 : o.ambient;
  const variation = o.variation == null ? 0.035 : o.variation;
  const power = o.pow == null ? 0.9 : o.pow;
  const mul = o.mul || 1, seed = o.seed || 1;
  const inward = !!o.inward;
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    const mx = (lo[i].x + lo[j].x + hi[i].x + hi[j].x) / 4;
    const mz = (lo[i].z + lo[j].z + hi[i].z + hi[j].z) / 4;
    const hint = V(inward ? -mx : mx, 0, inward ? -mz : mz);
    const fac = 1 + (hash(seed * 10.3 + i * 3.71) - 0.5) * variation;
    b.quad(lo[i], lo[j], hi[j], hi[i], (n) => rgb(pal, ambient + (1 - ambient) * Math.pow(diffuse(n), power), mul * fac), hint);
  }
}
function fanTop(b, pts, center, colorAt) {
  const hint = V(0, 1, 0);
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    b.tri(center, pts[i], pts[j], colorAt(i), hint);
  }
}
function addPlanter(b) {
  b.begin("硬质·石基座");
  const baseRings = [
    ring(0.000, 3.00, 1.24, 0.10),
    ring(0.055, 3.075, 1.315, 0.12),
    ring(0.095, 3.015, 1.255, 0.105),
  ];
  loftBand(b, baseRings[0], baseRings[1], PAL.stoneDark, { ambient: 0.45, seed: 3.1, variation: 0.045 });
  loftBand(b, baseRings[1], baseRings[2], PAL.stoneDark, { ambient: 0.5, seed: 4.2, variation: 0.04 });
  fanTop(b, baseRings[2], V(0, 0.095, 0), () => rgb(PAL.stoneWarm, 0.8, 1.0));

  b.begin("硬质·赤陶砖皮");
  const bodyR = [
    ring(0.095, 2.86, 1.05, 0.035),
    ring(0.170, 2.93, 1.11, 0.045),
    ring(0.250, 2.93, 1.11, 0.045),
    ring(0.335, 2.92, 1.10, 0.045),
    ring(0.432, 2.86, 1.05, 0.035),
  ];
  const bodyP = [PAL.terracottaDeep, PAL.terracotta, PAL.terracottaWarm, PAL.terracotta];
  const bodyA = [0.40, 0.45, 0.46, 0.43];
  for (let k = 0; k < 4; k++) loftBand(b, bodyR[k], bodyR[k + 1], bodyP[k], { ambient: bodyA[k], seed: 11.2 + k * 3.7, variation: 0.055, pow: 0.9 });

  b.begin("硬质·四角壁柱");
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const px = sx * 1.405, pz = sz * 0.53;
    const shaftLo = ring(0.10, 0.148, 0.148, 0.028).map((p) => V(p.x + px, p.y, p.z + pz));
    const shaftHi = ring(0.384, 0.152, 0.152, 0.028).map((p) => V(p.x + px, p.y, p.z + pz));
    loftBand(b, shaftLo, shaftHi, PAL.stoneWarm, { ambient: 0.51, seed: 23.1 + sx * 2 + sz, variation: 0.035 });
    const capLo = ring(0.372, 0.158, 0.158, 0.03).map((p) => V(p.x + px, p.y, p.z + pz));
    const capHi = ring(0.424, 0.186, 0.186, 0.035).map((p) => V(p.x + px, p.y, p.z + pz));
    loftBand(b, capLo, capHi, PAL.stoneLight, { ambient: 0.54, seed: 25.3 + sx + sz * 3, variation: 0.035 });
    // 柱头压顶小盖（下半被压顶阴影遮住）
    const cp = ring(0.424, 0.186, 0.186, 0.035).map((p) => V(p.x + px, p.y, p.z + pz));
    fanTop(b, cp, V(px, 0.424, pz), () => rgb(PAL.stoneLight, 0.8, 1.0));
  }

  b.begin("硬质·石线脚与压顶");
  const c0 = ring(0.404, 2.94, 1.19, 0.075);
  const c1 = ring(0.444, 3.045, 1.295, 0.088);
  const c2 = ring(0.552, 3.00, 1.25, 0.088);
  loftBand(b, c0, c1, PAL.stoneWarm, { ambient: 0.53, seed: 31.7, variation: 0.04 });
  loftBand(b, c1, c2, PAL.stoneLight, { ambient: 0.565, seed: 33.2, variation: 0.035 });
  const innerTop = ring(0.552, 2.70, 0.95, 0.075);
  // 压顶顶面：外圈 → 内圈
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    const c = rgb(PAL.stoneLight, 0.82 + 0.04 * hash(37.4 + i * 2.3), 1.0);
    b.quad(c2[i], c2[j], innerTop[j], innerTop[i], c, V(0, 1, 0));
  }
  const innerBottom = ring(0.512, 2.70, 0.95, 0.075);
  loftBand(b, innerBottom, innerTop, PAL.stoneWarm, { ambient: 0.34, seed: 35.1, variation: 0.04, inward: true });
  b.begin("硬质·种植土");
  fanTop(b, innerBottom, V(0, 0.512, 0), () => rgb(PAL.soil, 0.46, 1.0));

  b.begin("硬质·黄铜花徽");
  for (const dir of [1, -1]) addMedallion(b, { x: 0, y: 0.272, z: 0.566, r: 0.118, dir });
}

function addMedallion(b, o) {
  const { x, y, r, dir } = o;
  const base = o.z;
  const hint = V(0, 0, dir);
  const oct = (rad, z) => {
    const pts = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + Math.PI / 8;
      pts.push(V(x + Math.cos(a) * rad, y + Math.sin(a) * rad, z));
    }
    return pts;
  };
  // 外圈深铜底盘
  let ringPts = oct(r, dir * base);
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    const c = rgb(PAL.brassDark, 0.42 + 0.04 * Math.sin(i * 1.7), 0.92);
    b.tri(V(x, y, dir * base), ringPts[i], ringPts[j], c, hint);
  }
  // 内圈亮铜
  const innerR = r * 0.82, z2 = dir * (base + 0.007);
  ringPts = oct(innerR, z2);
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    const c = rgb(PAL.brass, 0.62 + 0.04 * Math.cos(i * 2.1), 0.96);
    b.tri(V(x, y, z2), ringPts[i], ringPts[j], c, hint);
  }
  // 六瓣浮雕花
  const z3 = dir * (base + 0.014);
  const pc = rgb(PAL.brassLight, 0.88, 1.0);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.26, w = (i + 0.5) / 6 * TAU + 0.26;
    const B = V(x + Math.cos(a) * r * 0.12, y + Math.sin(a) * r * 0.12, z3);
    const T = V(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78, z3);
    const L = V(x + Math.cos(w) * r * 0.46, y + Math.sin(w) * r * 0.46, z3);
    const R = V(x + Math.cos(2 * a - w) * r * 0.46, y + Math.sin(2 * a - w) * r * 0.46, z3);
    b.tri(B, L, T, pc, hint);
    b.tri(B, T, R, rgb(PAL.brassLight, 0.7, 0.96), hint);
  }
  // 花心
  const z4 = dir * (base + 0.020);
  ringPts = oct(r * 0.17, z4);
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    b.tri(V(x, y, z4), ringPts[i], ringPts[j], rgb(PAL.brassLight, 0.97, 1.04), hint);
  }
}

/* ───────────────────────── 植被：大花与低面叶丛 ───────────────────────── */
const ICO = new THREE.IcosahedronGeometry(1, 0);
const ICO_POS = ICO.getAttribute("position");

function addBlob(b, o) {
  const { x, y, z, rx, ry, rz, palette } = o;
  const seed = o.seed || 1, amp = o.amp == null ? 0.12 : o.amp;
  const ambient = o.ambient == null ? 0.30 : o.ambient;
  const variation = o.variation == null ? 0.10 : o.variation;
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rotX || 0, o.rotY || 0, o.rotZ || 0, "YXZ"));
  const cache = new Map();
  const center = V(x, y, z);
  const deform = (px, py, pz) => {
    const key = Math.round(px * 1e4) + "," + Math.round(py * 1e4) + "," + Math.round(pz * 1e4);
    let f = cache.get(key);
    if (f == null) {
      f = 1 + amp * (hash(px * 17.31 + py * 43.7 + pz * 29.13 + seed * 13.7) * 2 - 1);
      cache.set(key, f);
    }
    return V(px * f * rx, py * f * ry, pz * f * rz).applyQuaternion(q).add(center);
  };
  for (let f = 0; f < ICO_POS.count; f += 3) {
    const a = deform(ICO_POS.getX(f), ICO_POS.getY(f), ICO_POS.getZ(f));
    const c = deform(ICO_POS.getX(f + 1), ICO_POS.getY(f + 1), ICO_POS.getZ(f + 1));
    const d = deform(ICO_POS.getX(f + 2), ICO_POS.getY(f + 2), ICO_POS.getZ(f + 2));
    const hint = new THREE.Vector3().add(a).add(c).add(d).multiplyScalar(1 / 3).sub(center);
    const fac = 1 + (hash(seed * 5.7 + f * 2.71) - 0.5) * variation;
    // 顶点径向光照：顶面亮、底面沉，块面内产生从尖到根的柔和渐变，避免整团像单色石块。
    const shadeAt = (p) => {
      const dir = p.clone().sub(center).normalize();
      return rgb(palette, ambient + (1 - ambient) * Math.pow(diffuse(dir), o.pow || 0.88), (o.mul || 1) * fac);
    };
    b.tri(a, c, d, [shadeAt(a), shadeAt(c), shadeAt(d)], hint);
  }
}

function addLeaf(b, o) {
  const pal = o.palette, seed = o.seed || 1;
  const dir = o.dir.clone().normalize();
  const nrm = (o.normal ? o.normal.clone() : Y.clone());
  nrm.addScaledVector(dir, -nrm.dot(dir));
  if (nrm.lengthSq() < 1e-6) nrm.set(1, 0, 0).addScaledVector(dir, -dir.x);
  nrm.normalize();
  const side = new THREE.Vector3().crossVectors(nrm, dir).normalize();
  const L = o.length, W = o.width;
  const base = o.base;
  const T = base.clone().addScaledVector(dir, L);
  const rw = o.wide == null ? 0.46 : o.wide;
  const droop = W * (o.fold == null ? 0.22 : o.fold);
  const Lp = base.clone().addScaledVector(dir, L * rw).addScaledVector(side, W * 0.5).addScaledVector(nrm, -droop);
  const Rp = base.clone().addScaledVector(dir, L * rw).addScaledVector(side, -W * 0.5).addScaledVector(nrm, -droop);
  const mul = o.mul || 1;
  const cB = rgb(pal, 0.34, 0.9 * mul), cL = rgb(pal, 0.70, 1.0 * mul), cR = rgb(pal, 0.58, 0.96 * mul), cT = rgb(pal, 0.92, 1.02 * mul);
  // 双面叶片：背面也保留，仰视/侧视都不露空
  b.tri(base, Lp, T, [cB, cL, cT], nrm, true);
  b.tri(base, T, Rp, [cB, cT, cR], nrm, true);
}

function addStem(b, p0, p1, r0, r1, pal = PAL.stem) {
  const dir = new THREE.Vector3().subVectors(p1, p0);
  if (dir.lengthSq() < 1e-10) return;
  dir.normalize();
  const ref = Math.abs(dir.y) < 0.92 ? Y : V(1, 0, 0);
  const u = new THREE.Vector3().crossVectors(dir, ref).normalize();
  const v = new THREE.Vector3().crossVectors(dir, u).normalize();
  const cLo = rgb(pal, 0.30, 0.9), cHi = rgb(pal, 0.68, 1.0);
  const low = [], high = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.4;
    const off = new THREE.Vector3().addScaledVector(u, Math.cos(a)).addScaledVector(v, Math.sin(a));
    low.push(p0.clone().addScaledVector(off, r0));
    high.push(p1.clone().addScaledVector(off, r1));
  }
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3;
    const hint = new THREE.Vector3().add(low[i]).add(low[j]).sub(p0).add(p0).add(p1).multiplyScalar(0.5).sub(new THREE.Vector3().add(p0).add(p1).multiplyScalar(0.5));
    b.tri(low[i], low[j], high[j], [cLo, cLo, cHi], hint);
    b.tri(low[i], high[j], high[i], [cLo, cHi, cHi], hint);
  }
}

// 花托：接在花茎顶端和花瓣基部之间的低面六角锥杯。
// 锥尖收在花心背面下方（沿花面法线后退 apexBack·R），沿口落在最外层花瓣基部那一圈的外侧、
// 比基部平面再退 rimBack·R；整圈茎顶（半径 0.012）都包在锥体里，花心背面的空圈也被盖住，
// 花朵和花茎之间不再隔着一道缝。每朵 6 三角（6 面），13 朵共 78 三角，每座 1,984 三角（预算 2,000）。
const CALYX = { apexBack: 0.22, rimFactor: 1.22, minRim: 0.18, rimBack: 0.004 };

function addCalyx(b, o, normal, center) {
  const L = KINDS[o.kind][0];
  const tRim = o.R * (L.y0 - CALYX.rimBack);
  const rRim = Math.max(CALYX.rimFactor * L.r0, CALYX.minRim) * o.R;
  const apex = center.clone().addScaledVector(normal, -o.R * CALYX.apexBack);
  const rimCenter = center.clone().addScaledVector(normal, tRim);
  const q = bloomQuat(o);
  const u = V(1, 0, 0).applyQuaternion(q), v = V(0, 0, 1).applyQuaternion(q);
  const rim = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.3; // 与花瓣相位错开，沿口藏在花瓣基部下面
    rim.push(rimCenter.clone().addScaledVector(u, Math.cos(a) * rRim).addScaledVector(v, Math.sin(a) * rRim));
  }
  const cApex = rgb(PAL.stem, 0.34, 0.9), cRim = rgb(PAL.stem, 0.60, 0.98);
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    const radial = rim[i].clone().add(rim[j]).multiplyScalar(0.5).sub(rimCenter);
    const hint = radial.addScaledVector(normal, -0.6); // 朝外、朝花背，从下方看到的是花托外壁
    b.tri(apex, rim[i], rim[j], [cApex, cRim, cRim], hint);
  }
}

const KINDS = {
  zinnia: [
    { n: 10, phase: 0.00, ext: 1.00, w: 0.285, r0: 0.13, rw: 0.57, y0: 0.010, edge: 0.040, twist: 0.014, tip: 0.104, baseT: 0.30, edgeTL: 0.76, edgeTR: 0.60, tipT: 0.95, inner: false },
    { n: 7, phase: 0.38, ext: 0.72, w: 0.32, r0: 0.075, rw: 0.41, y0: 0.070, edge: 0.110, twist: 0.018, tip: 0.172, baseT: 0.46, edgeTL: 0.86, edgeTR: 0.72, tipT: 0.98, inner: true },
  ],
  dahlia: [
    { n: 8, phase: 0.00, ext: 1.00, w: 0.36, r0: 0.15, rw: 0.58, y0: 0.006, edge: 0.050, twist: 0.020, tip: 0.122, baseT: 0.28, edgeTL: 0.76, edgeTR: 0.58, tipT: 0.95, inner: false },
    { n: 6, phase: 0.42, ext: 0.70, w: 0.34, r0: 0.085, rw: 0.40, y0: 0.075, edge: 0.120, twist: 0.016, tip: 0.195, baseT: 0.44, edgeTL: 0.85, edgeTR: 0.70, tipT: 0.985, inner: true },
  ],
  star: [
    { n: 6, phase: 0.00, ext: 1.04, w: 0.34, r0: 0.07, rw: 0.52, y0: 0.000, edge: 0.046, twist: 0.022, tip: 0.122, baseT: 0.28, edgeTL: 0.76, edgeTR: 0.58, tipT: 0.96, inner: false },
    { n: 3, phase: 0.52, ext: 0.56, w: 0.27, r0: 0.03, rw: 0.31, y0: 0.062, edge: 0.105, twist: 0.014, tip: 0.170, baseT: 0.42, edgeTL: 0.85, edgeTR: 0.70, tipT: 0.985, inner: true },
  ],
  peony: [
    { n: 9, phase: 0.00, ext: 1.00, w: 0.385, r0: 0.14, rw: 0.57, y0: 0.008, edge: 0.050, twist: 0.022, tip: 0.128, baseT: 0.27, edgeTL: 0.75, edgeTR: 0.57, tipT: 0.95, inner: false },
    { n: 7, phase: 0.35, ext: 0.69, w: 0.36, r0: 0.085, rw: 0.40, y0: 0.076, edge: 0.124, twist: 0.018, tip: 0.202, baseT: 0.43, edgeTL: 0.84, edgeTR: 0.68, tipT: 0.98, inner: true },
  ],
};

function bloomQuat(o) {
  // 每朵花独立朝向：yaw 绕竖轴转一整圈（0 朝局部 +z），tilt 自竖直向上向外倾，roll 是花面自己的自然歪转。
  // 不再让全部花头对着一张脸；花瓣本身双面，背面与侧面看也完整。
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(o.tilt, o.yaw, o.roll || 0, "YXZ"));
}

function addBloom(b, o) {
  const R = o.R, seed = o.seed || 1;
  const center = V(o.x, o.y, o.z);
  const q = bloomQuat(o);
  const normal = Y.clone().applyQuaternion(q);
  const layers = KINDS[o.kind];
  for (let li = 0; li < layers.length; li++) {
    const L = layers[li], pal = L.inner ? o.inner : o.outer;
    for (let i = 0; i < L.n; i++) {
      const a = L.phase + (i / L.n) * TAU + (hash(seed * 1.73 + li * 2.3) - 0.5) * 0.10;
      const radial = V(Math.cos(a), 0, Math.sin(a));
      const tang = V(-Math.sin(a), 0, Math.cos(a));
      const lenF = 1 + 0.045 * Math.sin(seed * 2.11 + i * 2.37 + li);
      const widF = 1 + 0.07 * Math.sin(seed * 1.37 + i * 3.13 + li * 1.1);
      const loc = (rad, y) => V(rad.x, 0, rad.z).applyQuaternion(q).add(center);
      const B = loc(radial.clone().multiplyScalar(R * L.r0)).addScaledVector(normal, R * L.y0);
      const T = loc(radial.clone().multiplyScalar(R * L.ext * lenF)).addScaledVector(normal, R * L.tip * lenF);
      const Lp = loc(radial.clone().multiplyScalar(R * L.rw).addScaledVector(tang, R * L.w * widF)).addScaledVector(normal, R * (L.edge + L.twist));
      const Rp = loc(radial.clone().multiplyScalar(R * L.rw).addScaledVector(tang, -R * L.w * widF)).addScaledVector(normal, R * (L.edge - L.twist * 0.65));
      const mul = 0.95 + 0.09 * hash(seed * 3.7 + i * 5.1 + li * 7.9);
      const cB = rgb(pal, L.baseT, mul), cL = rgb(pal, L.edgeTL, mul), cR = rgb(pal, L.edgeTR, mul), cT = rgb(pal, L.tipT, mul);
      // 双面花瓣：背面也生成反向三角，四面观看都完整，仍是低面数
      b.tri(B, Lp, T, [cB, cL, cT], normal, true);
      b.tri(B, T, Rp, [cB, cT, cR], normal, true);
    }
  }
  // 花心：低面圆顶
  const cp = o.center || PAL.gold, n = 6, r = 0.235 * R, baseY = 0.115 * R, apexY = 0.275 * R;
  const locC = (rad, y) => V(rad.x, 0, rad.z).applyQuaternion(q).add(center).addScaledVector(normal, y);
  const apex = locC(V(0, 0, 0), apexY);
  const ringPts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + seed;
    ringPts.push(locC(V(Math.cos(a) * r, 0, Math.sin(a) * r), baseY));
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const cTop = rgb(cp, 0.93, 1.0), cBase = rgb(cp, 0.52, 0.95);
    b.tri(apex, ringPts[j], ringPts[i], [cTop, cBase, cBase], normal);
  }
  return normal;
}

function addSpire(b, o) {
  const { x, z, topY, palette } = o;
  const seed = o.seed || 1, leanX = o.leanX || 0, leanZ = o.leanZ || 0;
  const totalH = o.totalH || 0.36, r0 = o.radius || 0.082, levels = o.levels || 4;
  const h0 = totalH * 0.185, hLast = totalH * 0.145;
  const lowCenter = topY - totalH + h0, highCenter = topY - hLast;
  const bottomY = topY - totalH;
  const base = V(x, o.baseY == null ? 0.54 : o.baseY, z);
  const start = V(x + leanX * 0.32, bottomY + 0.012, z + leanZ * 0.32);
  addStem(b, base, start, 0.013, 0.009, PAL.stem);
  for (let k = 0; k < levels; k++) {
    const t = levels === 1 ? 0 : k / (levels - 1);
    const cy = lerp(lowCenter, highCenter, t);
    const h = lerp(h0, hLast, t);
    const r = r0 * (1 - 0.37 * t);
    const tt = (cy - bottomY) / totalH;
    const cx = x + leanX * tt * tt, cz = z + leanZ * tt * tt;
    const rot = seed * 1.7 + k * TAU / 11;
    const eq = [];
    for (let i = 0; i < 4; i++) {
      const a = rot + i * Math.PI / 2;
      eq.push(V(cx + Math.cos(a) * r, cy, cz + Math.sin(a) * r));
    }
    const top = V(cx, cy + h, cz), bot = V(cx, cy - h, cz), mid = V(cx, cy, cz);
    const toneBase = lerp(0.34, 0.66, tt);
    const topT = lerp(0.62, 0.93, t), eqT = lerp(0.46, 0.78, t);
    const cApexTop = rgb(palette, Math.min(0.98, topT + 0.08), 1.02), cEqA = rgb(palette, eqT + 0.05, 1.0), cEqB = rgb(palette, eqT - 0.07, 0.97), cBot = rgb(palette, toneBase - 0.04, 0.94);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const c1 = i % 2 ? cEqA : cEqB, c2 = i % 2 ? cEqB : cEqA;
      b.tri(top, eq[i], eq[j], [cApexTop, c1, c2], new THREE.Vector3().add(top).add(eq[i]).add(eq[j]).multiplyScalar(1 / 3).sub(mid));
      b.tri(bot, eq[j], eq[i], [cBot, c2, c1], new THREE.Vector3().add(bot).add(eq[j]).add(eq[i]).multiplyScalar(1 / 3).sub(mid));
    }
  }
}

/* ───────────────────────── 花色与布置 ───────────────────────── */
const CW = {
  sun: { outer: PAL.sun, inner: PAL.honey, center: PAL.amber },
  tangerine: { outer: PAL.tangerine, inner: PAL.apricot, center: PAL.amber },
  coral: { outer: PAL.coral, inner: PAL.blush, center: PAL.gold },
  fuchsia: { outer: PAL.fuchsia, inner: PAL.rose, center: PAL.gold },
  rose: { outer: PAL.rose, inner: PAL.blush, center: PAL.gold },
  ivory: { outer: PAL.ivory, inner: PAL.cream, center: PAL.gold },
  violet: { outer: PAL.violet, inner: PAL.lavender, center: PAL.gold },
  lavender: { outer: PAL.lavender, inner: PAL.lilac, center: PAL.gold },
  blue: { outer: PAL.blue, inner: PAL.lavender, center: PAL.gold },
  peach: { outer: PAL.peach, inner: PAL.cream, center: PAL.gold },
};

// 13 朵大花：前排 4、中排 5、后排 4。头径 0.30–0.43m，位置保持原编组。
// 朝向自然随机：方位 yaw 将圆周 13 等分后打乱、每朵再抖动 ±8°，覆盖四周不偏面；
// 花面倾角 tilt 在 32°–57° 间各自取值，roll 在 ±10° 内随机歪转（弧度）。
const BLOOMS = [
  // 前排
  { x: -1.00, z: 0.205, y: 0.835, R: 0.195, kind: "zinnia", cw: "sun", yaw: 1.517, tilt: 0.859, roll: 0.152, seed: 11.3, base: [-0.965, 0.145] },
  { x: -0.33, z: 0.285, y: 0.805, R: 0.185, kind: "dahlia", cw: "tangerine", yaw: 2.529, tilt: 0.864, roll: -0.065, seed: 23.7, base: [-0.30, 0.18] },
  { x: 0.30, z: 0.275, y: 0.845, R: 0.172, kind: "star", cw: "ivory", yaw: 1.855, tilt: 0.799, roll: 0.140, seed: 37.1, base: [0.27, 0.17] },
  { x: 0.99, z: 0.205, y: 0.855, R: 0.200, kind: "peony", cw: "coral", yaw: 6.147, tilt: 0.763, roll: -0.094, seed: 41.6, base: [0.955, 0.145] },
  // 中排
  { x: -1.155, z: -0.045, y: 0.940, R: 0.155, kind: "star", cw: "violet", yaw: 3.341, tilt: 0.564, roll: 0.087, seed: 53.2, base: [-1.12, -0.01] },
  { x: -0.675, z: 0.005, y: 0.985, R: 0.175, kind: "dahlia", cw: "rose", yaw: 3.756, tilt: 0.785, roll: 0.007, seed: 61.8, base: [-0.66, 0.03] },
  { x: -0.025, z: -0.020, y: 1.020, R: 0.215, kind: "zinnia", cw: "fuchsia", yaw: 4.927, tilt: 0.946, roll: 0.101, seed: 71.4, base: [-0.03, 0.01] },
  { x: 0.575, z: 0.000, y: 0.985, R: 0.172, kind: "dahlia", cw: "blue", yaw: 5.416, tilt: 0.564, roll: 0.131, seed: 83.9, base: [0.55, 0.02] },
  { x: 1.105, z: -0.055, y: 0.935, R: 0.150, kind: "star", cw: "sun", yaw: 2.958, tilt: 0.709, roll: -0.126, seed: 97.2, base: [1.10, -0.01] },
  // 后排
  { x: -0.865, z: -0.255, y: 1.025, R: 0.168, kind: "dahlia", cw: "peach", yaw: 5.749, tilt: 0.754, roll: -0.037, seed: 101.5, base: [-0.84, -0.18] },
  { x: -0.300, z: -0.275, y: 1.090, R: 0.170, kind: "peony", cw: "violet", yaw: 0.393, tilt: 0.853, roll: -0.166, seed: 113.3, base: [-0.30, -0.18] },
  { x: 0.310, z: -0.265, y: 1.100, R: 0.185, kind: "dahlia", cw: "tangerine", yaw: 0.894, tilt: 0.887, roll: -0.098, seed: 127.6, base: [0.30, -0.17] },
  { x: 0.870, z: -0.255, y: 1.030, R: 0.162, kind: "star", cw: "ivory", yaw: 4.403, tilt: 0.988, roll: -0.051, seed: 139.4, base: [0.85, -0.18] },
];

const SPIRES = [
  { x: -1.235, z: -0.265, topY: 1.115, leanX: -0.028, leanZ: -0.01, radius: 0.072, totalH: 0.34, palette: PAL.violet, seed: 3.1, baseY: 0.555 },
  { x: -0.590, z: -0.325, topY: 1.165, leanX: -0.018, leanZ: -0.02, radius: 0.080, totalH: 0.37, palette: PAL.lavender, seed: 7.4, baseY: 0.565 },
  { x: 0.135, z: -0.350, topY: 1.210, leanX: 0.012, leanZ: -0.01, radius: 0.078, totalH: 0.37, palette: PAL.blue, seed: 12.7, baseY: 0.565 },
  { x: 0.610, z: -0.325, topY: 1.185, leanX: 0.018, leanZ: 0.0, radius: 0.082, totalH: 0.38, palette: PAL.lavender, seed: 18.9, baseY: 0.565 },
  { x: 1.220, z: -0.255, topY: 1.115, leanX: 0.025, leanZ: -0.01, radius: 0.072, totalH: 0.34, palette: PAL.violet, seed: 23.3, baseY: 0.555 },
];

const BLOBS = [
  // 前缘 7 团
  { x: -1.18, y: 0.572, z: 0.220, rx: 0.225, ry: 0.115, rz: 0.190, palette: "sage", rotY: 0.4, seed: 201 },
  { x: -0.80, y: 0.586, z: 0.245, rx: 0.235, ry: 0.130, rz: 0.195, palette: "moss", rotY: 1.1, seed: 207 },
  { x: -0.41, y: 0.574, z: 0.225, rx: 0.215, ry: 0.122, rz: 0.185, palette: "forest", rotY: 2.3, seed: 213 },
  { x: 0.00, y: 0.582, z: 0.248, rx: 0.245, ry: 0.130, rz: 0.190, palette: "olive", rotY: 0.8, seed: 219 },
  { x: 0.42, y: 0.580, z: 0.230, rx: 0.225, ry: 0.135, rz: 0.190, palette: "moss", rotY: 1.9, seed: 225 },
  { x: 0.82, y: 0.575, z: 0.238, rx: 0.235, ry: 0.122, rz: 0.190, palette: "sage", rotY: 2.8, seed: 231 },
  { x: 1.245, y: 0.576, z: 0.205, rx: 0.262, ry: 0.128, rz: 0.215, palette: "sage", rotY: 0.2, seed: 237 },
  // 中层 6 团
  { x: -1.17, y: 0.612, z: 0.010, rx: 0.240, ry: 0.160, rz: 0.200, palette: "forest", rotY: 1.3, seed: 301 },
  { x: -0.74, y: 0.617, z: 0.025, rx: 0.255, ry: 0.162, rz: 0.205, palette: "deep", rotY: 0.6, seed: 307 },
  { x: -0.27, y: 0.622, z: 0.035, rx: 0.252, ry: 0.168, rz: 0.212, palette: "moss", rotY: 2.5, seed: 313 },
  { x: 0.20, y: 0.624, z: 0.020, rx: 0.255, ry: 0.170, rz: 0.210, palette: "deep", rotY: 1.7, seed: 319 },
  { x: 0.65, y: 0.617, z: 0.030, rx: 0.240, ry: 0.168, rz: 0.208, palette: "forest", rotY: 0.3, seed: 325 },
  { x: 1.10, y: 0.610, z: 0.005, rx: 0.232, ry: 0.155, rz: 0.195, palette: "moss", rotY: 2.0, seed: 331 },
  // 后排 5 团
  { x: -1.10, y: 0.625, z: -0.185, rx: 0.240, ry: 0.180, rz: 0.200, palette: "deep", rotY: 0.9, seed: 401 },
  { x: -0.62, y: 0.630, z: -0.190, rx: 0.250, ry: 0.188, rz: 0.205, palette: "forest", rotY: 2.1, seed: 407 },
  { x: -0.12, y: 0.632, z: -0.200, rx: 0.250, ry: 0.188, rz: 0.208, palette: "moss", rotY: 1.2, seed: 413 },
  { x: 0.38, y: 0.631, z: -0.195, rx: 0.245, ry: 0.185, rz: 0.205, palette: "forest", rotY: 2.7, seed: 419 },
  { x: 0.86, y: 0.628, z: -0.190, rx: 0.240, ry: 0.185, rz: 0.200, palette: "deep", rotY: 0.5, seed: 425 },
];

// 折面大叶：前缘一圈 + 高挑的点景叶
const LEAVES = [
  // 前缘叶片（衬出大花的浓绿底叶）
  { base: [-1.225, 0.660, 0.235], dir: [-0.42, 0.34, 0.72], length: 0.235, width: 0.105, palette: "leafBright", seed: 1.1, normal: [0, 1, 0.14] },
  { base: [-0.975, 0.695, 0.255], dir: [-0.28, 0.42, 0.70], length: 0.225, width: 0.108, palette: "olive", seed: 2.3, normal: [0, 1, 0.12] },
  { base: [-0.635, 0.700, 0.265], dir: [-0.24, 0.32, 0.78], length: 0.235, width: 0.110, palette: "moss", seed: 3.7, normal: [0, 1, 0.14] },
  { base: [-0.290, 0.690, 0.280], dir: [-0.12, 0.36, 0.80], length: 0.225, width: 0.102, palette: "leafBright", seed: 4.4, normal: [0, 1, 0.16] },
  { base: [0.020, 0.690, 0.290], dir: [0.02, 0.31, 0.84], length: 0.230, width: 0.108, palette: "leaf", seed: 5.8, normal: [0, 1, 0.16] },
  { base: [0.350, 0.705, 0.270], dir: [0.15, 0.33, 0.80], length: 0.230, width: 0.106, palette: "olive", seed: 6.6, normal: [0, 1, 0.15] },
  { base: [0.700, 0.700, 0.265], dir: [0.26, 0.38, 0.74], length: 0.235, width: 0.112, palette: "moss", seed: 7.2, normal: [0, 1, 0.13] },
  { base: [1.000, 0.690, 0.250], dir: [0.32, 0.36, 0.72], length: 0.225, width: 0.105, palette: "leafBright", seed: 8.5, normal: [0, 1, 0.13] },
  { base: [1.225, 0.655, 0.225], dir: [0.44, 0.32, 0.68], length: 0.235, width: 0.105, palette: "leafLime", seed: 9.7, normal: [0, 1, 0.13] },
  // 两端与右前沿的阔叶：压住露土、把叶团与花头连成一体
  { base: [1.300, 0.640, 0.100], dir: [0.42, 0.25, 0.66], length: 0.255, width: 0.135, palette: "leafBright", seed: 10.4, normal: [0, 1, 0.12] },
  { base: [1.225, 0.630, 0.200], dir: [-0.36, 0.16, 0.74], length: 0.240, width: 0.130, palette: "leafLime", seed: 11.8, normal: [0, 1, 0.16] },
  { base: [0.840, 0.622, 0.245], dir: [0.40, 0.12, 0.82], length: 0.230, width: 0.125, palette: "leafBright", seed: 12.6, normal: [0, 1, 0.18] },
  { base: [-1.290, 0.640, 0.100], dir: [-0.36, 0.26, 0.72], length: 0.245, width: 0.130, palette: "leafBright", seed: 13.2, normal: [0, 1, 0.14] },
  { base: [-1.225, 0.630, 0.205], dir: [0.38, 0.18, 0.75], length: 0.235, width: 0.125, palette: "olive", seed: 14.5, normal: [0, 1, 0.15] },
  { base: [1.295, 0.650, -0.075], dir: [0.54, 0.42, 0.34], length: 0.250, width: 0.120, palette: "leafBright", seed: 15.3, normal: [0, 1, 0.10] },
  // 两侧斜出的叶片
  { base: [-1.29, 0.675, 0.055], dir: [-0.62, 0.44, 0.50], length: 0.245, width: 0.100, palette: "leaf", seed: 20.3, normal: [0, 1, 0.2] },
  { base: [-1.265, 0.700, -0.115], dir: [-0.48, 0.65, 0.22], length: 0.250, width: 0.102, palette: "forest", seed: 21.9, normal: [0, 0.9, 0.42] },
  { base: [1.29, 0.670, 0.055], dir: [0.62, 0.44, 0.50], length: 0.245, width: 0.100, palette: "forest", seed: 22.7, normal: [0, 1, 0.2] },
  { base: [1.265, 0.700, -0.115], dir: [0.48, 0.65, 0.22], length: 0.250, width: 0.102, palette: "leafBright", seed: 23.5, normal: [0, 0.9, 0.42] },
  // 中后景高叶：在花后探出，形成竖向节奏
  { base: [-1.11, 0.700, -0.075], dir: [-0.33, 0.68, 0.34], length: 0.305, width: 0.105, palette: "leaf", seed: 31.2, normal: [0.1, 0.6, 0.8] },
  { base: [-0.87, 0.710, -0.190], dir: [-0.28, 0.78, 0.24], length: 0.335, width: 0.108, palette: "leafBright", seed: 32.8, normal: [-0.1, 0.58, 0.82] },
  { base: [-0.52, 0.720, 0.145], dir: [-0.42, 0.55, 0.44], length: 0.275, width: 0.108, palette: "olive", seed: 33.6, normal: [0.1, 0.86, 0.48] },
  { base: [-0.11, 0.720, 0.140], dir: [0.32, 0.58, 0.48], length: 0.265, width: 0.105, palette: "moss", seed: 34.4, normal: [-0.1, 0.86, 0.50] },
  { base: [0.46, 0.720, -0.155], dir: [0.29, 0.74, 0.32], length: 0.305, width: 0.108, palette: "leaf", seed: 35.1, normal: [0.12, 0.6, 0.8] },
  { base: [0.83, 0.710, -0.185], dir: [0.33, 0.76, 0.25], length: 0.320, width: 0.108, palette: "leafBright", seed: 36.7, normal: [0.1, 0.58, 0.82] },
  { base: [1.12, 0.700, -0.060], dir: [0.40, 0.62, 0.36], length: 0.290, width: 0.104, palette: "olive", seed: 37.9, normal: [0.12, 0.62, 0.78] },
];

function addWorldLeaves(b) {
  b.begin("植被·折面叶");
  for (const l of LEAVES) {
    addLeaf(b, { base: V(l.base[0], l.base[1], l.base[2]), dir: V(l.dir[0], l.dir[1], l.dir[2]), length: l.length, width: l.width, palette: PAL[l.palette], seed: l.seed, normal: V(l.normal[0], l.normal[1], l.normal[2]) });
  }
}

function addFoliage(b) {
  b.begin("植被·叶团");
  for (const bl of BLOBS) addBlob(b, { ...bl, palette: PAL[bl.palette], seed: bl.seed, amp: 0.16, ambient: 0.36, variation: 0.12, mul: 1.06, pow: 0.76 });
}

function addBlooms(b) {
  b.begin("植被·大花头");
  // 先测霸总数再分类：花头统一算入大花，同时用临时分区器记录每类数量。
  const before = b.pos.length;
  // 分开统计四种花型便于核对
  const sub = { zinnia: 0, dahlia: 0, peony: 0, star: 0 };
  for (const o of BLOOMS) {
    const cw = CW[o.cw];
    const saved = b.cat;
    sub[o.kind]++;
    b.cat = "植被·大花头";
    addBloom(b, { ...o, outer: cw.outer, inner: cw.inner, center: cw.center });
    b.cat = saved;
  }
  b._groups = { ...(b._groups || {}), 花型: sub };
}

function addVegetation(b) {
  addFoliage(b);
  addWorldLeaves(b);
  b.begin("植被·花茎");
  for (const o of BLOOMS) {
    const q = bloomQuat(o), normal = Y.clone().applyQuaternion(q);
    const center = V(o.x, o.y, o.z);
    const attach = center.clone().addScaledVector(normal, -o.R * 0.08);
    const base = V(o.base[0], 0.56, o.base[1]);
    addStem(b, base, attach, 0.019, 0.012, PAL.stem);
  }
  b.begin("植被·花托");
  for (const o of BLOOMS) {
    const q = bloomQuat(o), normal = Y.clone().applyQuaternion(q);
    const center = V(o.x, o.y, o.z);
    addCalyx(b, o, normal, center);
  }
  addBlooms(b);
  b.begin("植被·紫穗大花");
  for (const s of SPIRES) addSpire(b, s);
}

export function buildLowPolyFlowerbed() {
  const b = new Builder();
  addPlanter(b);
  addVegetation(b);
  const geometry = b.geometry();
  const triangles = b.pos.length / 9;
  if (triangles > TRIANGLE_BUDGET) throw new Error("triangle budget exceeded: " + triangles);
  geometry.userData.lowpoly = { triangles, vertices: b.pos.length / 3, breakdown: { ...b.counts }, groups: b._groups };
  return geometry;
}

// 兼容效果图预览注入器
export function buildFlowerGeometry(kind = "lowpoly") {
  return buildLowPolyFlowerbed();
}

export { buildLowPolyFlowerbed as buildPlazaFlowerGeometry };
export { PAL, BLOOMS, SPIRES, BLOBS, LEAVES };

// 模块自检：node design.mjs
if (typeof process !== "undefined" && process.argv && process.argv[1] && (process.argv[1].endsWith("design.mjs") || process.argv[1].endsWith("plaza-flowers.js"))) {
  const g = buildLowPolyFlowerbed();
  console.log(JSON.stringify({ triangles: g.attributes.position.count / 3, vertices: g.attributes.position.count, breakdown: g.userData.lowpoly.breakdown, size: [g.boundingBox.max.x - g.boundingBox.min.x, g.boundingBox.max.y - g.boundingBox.min.y, g.boundingBox.max.z - g.boundingBox.min.z] }, null, 2));
}
