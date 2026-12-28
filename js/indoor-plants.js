// 趣站博物馆 · 馆内植栽 3D 提案模型（真实几何）
// 四款：油橄榄 / 琴叶榕 / 龟背竹 / 虎尾兰‘金边’
// 无外部依赖；THREE 由调用方传入（浏览器用 /vendor/three.module.min.js，Node 导出同理）。
// 每个 build 返回 THREE.Mesh 以 y=0 为盆底；顶点色已预烘，使用白底顶点色材质即可。

export const PLANT_META = {
  olive: { order: 1, id: 'olive', name: '油橄榄', latin: 'Olea europaea', role: '大型·常绿观叶', pot: '亚麻白浮雕棱纹陶盆', height: '约 2.3 m', maxWidth: '约 1.8 m', light: '南侧高窗 / 3500–4500 K 聚光', care: '全日照、见干见湿、忌积水', scene: '中庭柱旁、入口两侧', proof: '银绿叶背与灰褐虬干；26 道手工感竖棱陶盆呼应石柱。' },
  fiddle: { order: 2, id: 'fiddle', name: '琴叶榕', latin: 'Ficus lyrata', role: '大型·雕塑感观叶', pot: '烟熏橡木桶盆配两道拉丝黄铜箍', height: '约 2.05 m', maxWidth: '约 0.85 m', light: '明亮散射光 / 3000–3500 K 洗墙', care: '高湿通风、忌频繁搬动', scene: '雕塑厅转角、休息区端景', proof: '提琴形大叶与清晰叶脉；深橡木与暖铜回应馆内木作及画框。' },
  monstera: { order: 3, id: 'monstera', name: '龟背竹', latin: 'Monstera deliciosa', role: '中型·热带阔叶观叶', pot: '赭黄半釉手捏陶盆（卷唇）', height: '约 1.72 m', maxWidth: '约 1.4 m', light: '散射光 / 3000–4000 K 柔光', care: '喜好空气湿度、盆土微润', scene: '自然展厅入口、深色背景前', proof: '真正开孔与羽裂的大叶片，卷唇暖赭釉色带出手工痕迹。' },
  snake: { order: 4, id: 'snake', name: '虎尾兰‘金边’', latin: 'Dracaena trifasciata \'Laurentii\'', role: '小型·耐荫观叶', pot: '玄武岩黑陶折沿鼓腹盆', height: '约 1.13 m', maxWidth: '约 0.72 m', light: '耐低光 / 2000–3000 K 洗墙', care: '极耐旱、冬季控水', scene: '展柜端头、楼梯口、办公与服务台旁', proof: '剑形厚叶带金边与银绿虎纹；黑色折面陶盆压住叶色。' },
};

import * as defaultTHREE from '../vendor/three.module.min.js';

const UP = (T) => new T.Vector3(0, 1, 0);
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Acc {
  constructor(T) { this.T = T; this.pos = []; this.col = []; this.count = 0; }
  triV(a, b, c, ca, cb, cc) {
    this.pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    this.col.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
    this.count++;
  }
  tri(a, b, c, col) { this.triV(a, b, c, col, col, col); }
  quadV(a, b, c, d, ca, cb, cc, cd) { this.triV(a, b, c, ca, cb, cc); this.triV(a, c, d, ca, cc, cd); }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  geometry() {
    const g = new this.T.BufferGeometry();
    g.setAttribute('position', new this.T.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new this.T.Float32BufferAttribute(this.col, 3));
    g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  }
}

function makeKit(T, seed) {
  const rnd = mulberry32(seed);
  const C = (h) => new T.Color(h);
  const mix = (a, b, t) => a.clone().lerp(b, clamp(t));
  const shade = (c, k) => c.clone().multiplyScalar(k);
  const r = (a = 0, b = 1) => lerp(a, b, rnd());
  const acc = new Acc(T);
  return { T, rnd, C, mix, shade, r, acc };
}
const V = (k, x, y, z) => new k.T.Vector3(x, y, z);

// Smooth piecewise silhouette from [t, value] knots.
function knotsAt(knots, t) {
  if (t <= knots[0][0]) return knots[0][1];
  for (let i = 0; i < knots.length - 1; i++) {
    const [t0, v0] = knots[i], [t1, v1] = knots[i + 1];
    if (t <= t1) { const u = smooth(0, 1, (t - t0) / (t1 - t0)); return lerp(v0, v1, u); }
  }
  return knots[knots.length - 1][1];
}

// Generic leafy tube: rings along a Catmull-Rom curve, baked cylindrical shading.
function addTube(k, pts, r0, r1, c0, c1, opt = {}) {
  const T = k.T, { acc } = opt, n = opt.n || 12, segs = opt.segs || 8;
  const curve = pts.length > 2 ? new T.CatmullRomCurve3(pts, false, 'catmullrom', 0.5) : new T.LineCurve3(pts[0], pts[1]);
  const rings = [];
  let prevN = null;
  const Ldir = new T.Vector3(-0.46, 0.62, 0.64).normalize();
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const c = curve.getPoint(t);
    const tg = curve.getTangent(t).normalize();
    let N;
    if (prevN) { N = prevN.clone().addScaledVector(tg, -prevN.dot(tg)); if (N.lengthSq() < 1e-5) N = new T.Vector3(1, 0, 0).addScaledVector(tg, -tg.x); N.normalize(); }
    else { const ref = Math.abs(tg.y) > 0.92 ? new T.Vector3(1, 0, 0) : UP(T); N = new T.Vector3().crossVectors(tg, ref).normalize(); }
    prevN = N;
    const B = new T.Vector3().crossVectors(tg, N).normalize();
    const rr = opt.radiusFn ? opt.radiusFn(t) : lerp(r0, r1, Math.pow(t, 0.85));
    const base = opt.colorFn ? opt.colorFn(t) : k.mix(c0, c1, t);
    const ring = [];
    for (let j = 0; j < segs; j++) {
      const a = j / segs * Math.PI * 2;
      const dx = N.x * Math.cos(a) + B.x * Math.sin(a), dy = N.y * Math.cos(a) + B.y * Math.sin(a), dz = N.z * Math.cos(a) + B.z * Math.sin(a);
      const d = new T.Vector3(dx, dy, dz);
      const lit = clamp(0.5 + 0.5 * d.dot(Ldir));
      let f = 0.64 + 0.36 * Math.pow(lit, 0.8);
      let col = k.shade(base, f);
      if (opt.accent) col = k.mix(col, opt.accent, opt.accentFn ? opt.accentFn(t, a) : 0);
      ring.push({ p: c.clone().addScaledVector(d, rr), c: col });
    }
    rings.push(ring);
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < segs; j++) {
    const a = rings[i][j], b = rings[i][(j + 1) % segs], c = rings[i + 1][(j + 1) % segs], d = rings[i + 1][j];
    acc.quadV(a.p, b.p, c.p, d.p, a.c, b.c, c.c, d.c);
  }
}

// Lathe with optional per-vertex radial modification & baked colours.
function addLathe(k, profile, segs, colorFn, opt = {}) {
  const T = k.T, acc = opt.acc, grid = [];
  for (let i = 0; i < profile.length; i++) {
    const row = [], pi = profile[i];
    for (let j = 0; j < segs; j++) {
      const th = j / segs * Math.PI * 2;
      const rr = pi.r + (opt.modify ? opt.modify(th, pi, i) : 0);
      const p = new T.Vector3(rr * Math.cos(th), pi.y, rr * Math.sin(th));
      row.push({ p, c: colorFn(th, pi, i, j, rr) });
    }
    grid.push(row);
  }
  for (let i = 0; i < profile.length - 1; i++) for (let j = 0; j < segs; j++) {
    const j2 = (j + 1) % segs;
    const a = grid[i][j], b = grid[i][j2], c = grid[i + 1][j2], d = grid[i + 1][j];
    acc.quadV(a.p, b.p, c.p, d.p, a.c, b.c, c.c, d.c);
  }
  return grid;
}

// Soil disc with grazing shade and a little speckle; optional mound.
function addSoil(k, y, radius, opt = {}) {
  const { T, acc } = k, rings = opt.rings || 5, segs = opt.segs || 48;
  const cA = k.C(opt.dark || '#2b211a'), cB = k.C(opt.light || '#4a3728');
  const grid = [];
  for (let i = 0; i <= rings; i++) {
    const rr = radius * i / rings, row = [];
    for (let j = 0; j < segs; j++) {
      const th = j / segs * Math.PI * 2;
      const mound = (opt.mound || 0) * (1 - (i / rings) ** 2);
      const p = new T.Vector3(rr * Math.cos(th), y + mound + 0.003 * Math.sin(th * 7 + rr * 38) * (i / rings), rr * Math.sin(th));
      const n = Math.sin(th * 8.3 + rr * 65) * Math.sin(th * 3.7 - rr * 121);
      const edge = (i / rings) ** 2;
      const col = k.mix(cA, cB, 0.48 + 0.22 * n - 0.22 * edge + 0.1 * (i % 2));
      row.push({ p, c: col });
    }
    grid.push(row);
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) {
    const j2 = (j + 1) % segs;
    const a = grid[i][j], b = grid[i][j2], c = grid[i + 1][j2], d = grid[i + 1][j];
    if (i === 0) acc.triV(a.p, c.p, d.p, a.c, c.c, d.c); else acc.quadV(a.p, b.p, c.p, d.p, a.c, b.c, c.c, d.c);
  }
}

// Low-poly ellipsoid for pebbles / moss / berries.
function addEllipsoid(k, center, rx, ry, rz, color, opt = {}) {
  const { T, acc } = k, rows = opt.rows || 4, segs = opt.segs || 7;
  const grid = [];
  for (let i = 0; i <= rows; i++) {
    const v = i / rows, phi = (v - 0.5) * Math.PI, row = [];
    for (let j = 0; j < segs; j++) {
      const th = j / segs * Math.PI * 2;
      const y = Math.sin(phi), rad = Math.cos(phi);
      const p = new T.Vector3(center.x + rx * rad * Math.cos(th), center.y + ry * y, center.z + rz * rad * Math.sin(th));
      const nlit = clamp(0.55 + 0.28 * y + 0.25 * Math.cos(th - 0.7));
      row.push({ p, c: k.shade(color, nlit * (opt.shade || 1)) });
    }
    grid.push(row);
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < segs; j++) {
    const j2 = (j + 1) % segs, a = grid[i][j], b = grid[i][j2], c = grid[i + 1][j2], d = grid[i + 1][j];
    if (i === 0) acc.triV(a.p, c.p, d.p, a.c, c.c, d.c);
    else if (i === rows - 1) acc.triV(a.p, b.p, c.p, a.c, b.c, c.c);
    else acc.quadV(a.p, b.p, c.p, d.p, a.c, b.c, c.c, d.c);
  }
}

function finish(k, name, tris) {
  const T = k.T, acc = k.acc;
  const g = acc.geometry();
  const mat = new T.MeshBasicMaterial({ vertexColors: true, color: 0xffffff, side: T.DoubleSide });
  mat.name = name + '_mat';
  const mesh = new T.Mesh(g, mat);
  mesh.name = name;
  mesh.userData = { ...PLANT_META[name], triangles: acc.count, vertices: acc.pos.length / 3 };
  return mesh;
}

// ============================================================
// 01 油橄榄 · 亚麻白浮雕棱纹陶盆
// ============================================================
function buildOlive() {
  const k = makeKit(defaultTHREE, 211), { T, C, rnd, r, acc } = k;
  const H = 0.69, soilY = 0.612, flutes = 26, segs = flutes * 6;
  const prof = [
    { r: .286, y: 0, k: 'foot' }, { r: .312, y: .016, k: 'foot' }, { r: .338, y: .052, k: 'flute' },
    { r: .368, y: .15, k: 'flute' }, { r: .384, y: .27, k: 'flute' }, { r: .391, y: .39, k: 'flute' },
    { r: .385, y: .50, k: 'flute' }, { r: .372, y: .585, k: 'flute' }, { r: .369, y: .632, k: 'plain' },
    { r: .386, y: .653, k: 'plain' }, { r: .397, y: .672, k: 'plain' }, { r: .397, y: .685, k: 'plain' },
    { r: .374, y: .69, k: 'plain' }, { r: .348, y: .676, k: 'inner' }, { r: .337, y: .64, k: 'inner' }, { r: .331, y: soilY, k: 'inner' },
  ];
  const Lx = -0.5, Lz = 0.866;
  const linen = C('#e9e1d2'), rim = C('#f3ecdf');
  const fluteW = (pi) => pi.k === 'flute' ? Math.pow(Math.sin(Math.PI * clamp((pi.y - .045) / .545)), .55) : 0;
  addLathe(k, prof, segs, (th, pi, i, j, rr) => {
    const rib = .5 + .5 * Math.cos(flutes * th);
    const d = Math.cos(th) * Lx + Math.sin(th) * Lz;
    let b = .70 + .30 * clamp(.5 + .5 * d);
    if (pi.k === 'flute') { b *= .93 + .07 * rib; b += .035 * Math.pow(rib, 4) * fluteW(pi); }
    if (pi.k === 'plain') b = b * .94 + .06;
    if (pi.k === 'inner') b *= .62;
    if (pi.k === 'foot') b *= .82;
    const base = pi.k === 'plain' ? linen.clone().lerp(rim, .35) : linen;
    return k.shade(base, b);
  }, { acc, modify: (th, pi) => {
    const w = fluteW(pi); if (!w) return 0;
    // 26 scalloped ribs: soft peaks, narrower valleys
    return .0105 * w * (Math.pow(.5 + .5 * Math.cos(flutes * th), .7) - .32);
  } });
  addSoil(k, soilY, .335, { dark: '#2a1e17', light: '#463326', mound: .012, rings: 5, segs: 52 });

  // bark gnarled trunk
  const barkA = C('#82766a'), barkB = C('#ab9c89'), barkDark = C('#51473d');
  const trunkPts = [V(k, 0, soilY - .02, 0), V(k, .036, soilY + .16, -.018), V(k, -.03, soilY + .33, .028), V(k, -.012, soilY + .48, -.012), V(k, .018, soilY + .64, .008)];
  const trunkCurve = new T.CatmullRomCurve3(trunkPts, false, 'catmullrom', .5);
  addTube(k, trunkPts, .062, .038, barkA, barkB, { acc, n: 18, segs: 12, colorFn: (t) => k.mix(barkA, barkB, .25 + .45 * Math.sin(t * 7 + .6) ** 2 + .15 * t), accent: barkDark, accentFn: (t) => .28 + .16 * Math.sin(t * 25 + .8) });
  // two twisting ridges around the trunk (虬干)
  for (let q = 0; q < 2; q++) {
    const ridge = [];
    for (let i = 0; i <= 11; i++) {
      const t = .03 + .9 * i / 11, p = trunkCurve.getPoint(t), tg = trunkCurve.getTangent(t).normalize();
      const N = new T.Vector3().crossVectors(tg, Math.abs(tg.y) > .9 ? new T.Vector3(1, 0, 0) : UP(T)).normalize();
      const B = new T.Vector3().crossVectors(tg, N).normalize();
      const a = t * Math.PI * 2 * 1.35 + q * Math.PI;
      const rr = lerp(.062, .038, Math.pow(t, .85)) * .82;
      ridge.push(p.clone().addScaledVector(N, Math.cos(a) * rr).addScaledVector(B, Math.sin(a) * rr));
    }
    addTube(k, ridge, .016, .008, barkA, barkB, { acc, n: 16, segs: 6, colorFn: () => k.mix(barkB, barkA, .25), accent: barkDark, accentFn: () => .12 });
  }

  const crownTop = .016, maxY = soilY + .64;
  const leafColors = ['#7f926b', '#93a685', '#a4b59d', '#748a63', '#8a9f7c', '#9bae90', '#6d8260', '#adbba3'].map(C);
  const silver = C('#c6d2bd'), deep = C('#566d52');
  function addOliveLeaf(origin, dir, len, wmax, col, droop, bend, nLeaf) {
    const D = dir.clone().normalize();
    const hint = UP(T).clone().addScaledVector(D, -.15).add(new T.Vector3(r(-.35, .35), .2, r(-.35, .35))).normalize();
    const S = new T.Vector3().crossVectors(D, hint);
    if (S.lengthSq() < 1e-4) return;
    S.normalize();
    const rows = 4, cols = 3;
    const grid = [];
    for (let i = 0; i <= rows; i++) {
      const t = i / rows;
      const cen = origin.clone().addScaledVector(D, len * t).addScaledVector(UP(T), -droop * len * t * t).addScaledVector(S, bend * len * Math.sin(Math.PI * t));
      const w = wmax * Math.pow(Math.max(0, Math.sin(Math.PI * (0.04 + 0.92 * t))), .82) * (1 - .16 * t);
      const row = [];
      for (let j = 0; j < cols; j++) {
        const s = j === 0 ? -1 : j === 1 ? 0 : 1;
        const p = cen.clone().addScaledVector(S, s * w).addScaledVector(hint, s === 0 ? .0015 : -.0014);
        let c = col;
        if (j === 1) c = k.mix(col, silver.clone().lerp(C('#dce5d2'), rnd()), .44 + .16 * t);
        else c = k.shade(k.mix(col, deep, rnd() * .16 + .08 * (1 - t)), .93 + (j === 0 ? .06 : -.02) + rnd() * .05);
        row.push({ p, c });
      }
      grid.push(row);
    }
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols - 1; j++) {
      const a = grid[i][j], b = grid[i][j + 1], c = grid[i + 1][j + 1], d = grid[i + 1][j];
      acc.quadV(a.p, b.p, c.p, d.p, a.c, b.c, c.c, d.c);
    }
  }

  function addBranchTree(start, dir, len, thick, depth) {
    const d0 = dir.clone().normalize();
    const tip = start.clone().addScaledVector(d0, len);
    tip.x += r(-.07, .07) * len; tip.z += r(-.07, .07) * len; tip.y += .02 * len + r(-.02, .03) * len;
    const c1 = start.clone().addScaledVector(d0, len * .36); c1.x += r(-.04, .04) * len; c1.z += r(-.04, .04) * len; c1.y += .01 * len;
    const c2 = start.clone().addScaledVector(d0, len * .70); c2.x += r(-.06, .06) * len; c2.z += r(-.06, .06) * len; c2.y += .035 * len;
    const pts = [start.clone(), c1, c2, tip];
    const curve = new T.CatmullRomCurve3(pts, false, 'catmullrom', .5);
    const r0 = thick, r1 = thick * (depth === 0 ? .36 : .24);
    addTube(k, pts, r0, r1, C('#7b6857'), C('#9e8a72'), { acc, n: depth === 0 ? 12 : 9, segs: depth === 0 ? 7 : 6, colorFn: (t) => k.mix(C('#766251'), C('#a28d74'), .35 + .4 * t + .15 * Math.sin(t * 11 + start.x * 10)), accent: C('#4f4235'), accentFn: (t) => .22 + .12 * Math.sin(t * 21 + start.z * 9) });
    const samples = [];
    if (depth === 0) {
      for (let s = 0; s <= 10; s++) samples.push(s / 10);
      // secondary branches alternating around the main
      const secDirs = [[.82, -1], [.56, 1], [.75, 1], [.88, -1]];
      const fr = [.32, .53, .70, .84];
      for (let q = 0; q < 4; q++) {
        const t = fr[q], sp = curve.getPoint(t), tg = curve.getTangent(t).normalize();
        const side = new T.Vector3().crossVectors(tg, UP(T)); if (side.lengthSq() < .02) side.set(1, 0, 0); side.normalize();
        const sd = tg.clone().multiplyScalar(secDirs[q][0]).addScaledVector(side, secDirs[q][1] * (secDirs[q][1] < 0 ? .86 : .92));
        sd.addScaledVector(UP(T), .26 + rnd() * .18).add(new T.Vector3(r(-.15, .15), 0, r(-.15, .15))).normalize();
        addBranchTree(sp, sd, len * (.42 + r(-.06, .08)), thick * .42, 2);
      }
    } else {
      for (let s = 0; s <= 8; s++) samples.push(.22 + .78 * s / 8);
      // twigs along secondary
      for (let q = 0; q < 3; q++) {
        const t = .28 + .24 * q, sp = curve.getPoint(t), tg = curve.getTangent(t).normalize();
        const side = new T.Vector3().crossVectors(tg, UP(T)); if (side.lengthSq() < .02) side.set(0, 0, 1); side.normalize();
        const sd = tg.clone().multiplyScalar(.6).addScaledVector(side, (q % 2 ? 1 : -1) * (.75 + rnd() * .15)).addScaledVector(UP(T), .25 + rnd() * .2).normalize();
        addTwig(sp, sd, len * (.25 + rnd() * .1));
      }
      addTwig(curve.getPoint(.92), curve.getTangent(.92).addScaledVector(UP(T), .25).normalize(), len * .22);
    }

    // leaf placements at sampled points
    for (let i = 0; i < samples.length; i++) {
      const t = samples[i], sp = curve.getPoint(t), tg = curve.getTangent(t).normalize();
      let side = new T.Vector3().crossVectors(tg, UP(T)); if (side.lengthSq() < .02) side.set(Math.cos(i * 1.7), 0, Math.sin(i * 1.7)); side.normalize();
      const backs = depth === 0 ? 1 : 2;
      for (let b = 0; b < backs; b++) {
        const sgn = (i + b) % 2 === 0 ? 1 : -1;
        const d = tg.clone().multiplyScalar(.32 + rnd() * .3).addScaledVector(side, sgn * (.62 + rnd() * .5)).addScaledVector(UP(T), .12 + rnd() * .48).add(new T.Vector3(r(-.22, .22), 0, r(-.22, .22))).normalize();
        const col = leafColors[Math.floor(rnd() * leafColors.length)].clone();
        if (rnd() < .2) col.lerp(C('#b1bfa8'), .35);
        else if (rnd() < .22) col.lerp(C('#627c5e'), .28);
        addOliveLeaf(sp.clone().addScaledVector(d, .008), d, r(.072, .125) * (t > .8 ? 1.05 : 1), r(.0095, .0148), col, r(.07, .34), r(-.12, .12));
      }
    }
  }
  function addTwig(start, dir, len) {
    const d = dir.clone().normalize();
    const tip = start.clone().addScaledVector(d, len); tip.x += r(-.05, .05); tip.z += r(-.05, .05); tip.y += r(.03, .09);
    const mid = start.clone().addScaledVector(d, len * .55); mid.y += .025; mid.x += r(-.025, .025); mid.z += r(-.025, .025);
    const pts = [start.clone(), mid, tip];
    const curve = new T.CatmullRomCurve3(pts, false, 'catmullrom', .5);
    addTube(k, pts, .008, .0025, C('#8a7863'), C('#a9987d'), { acc, n: 7, segs: 5 });
    const n = 7;
    for (let i = 0; i < n; i++) {
      const t = .08 + .92 * i / (n - 1), sp = curve.getPoint(t), tg = curve.getTangent(t).normalize();
      let side = new T.Vector3().crossVectors(tg, UP(T)); if (side.lengthSq() < .02) side.set(Math.cos(i * 2.1), 0, Math.sin(i * 2.1)); side.normalize();
      for (let b = 0; b < 2; b++) {
        const sgn = b === 0 ? 1 : -1;
        const dvec = tg.clone().multiplyScalar(.36 + rnd() * .25).addScaledVector(side, sgn * (.64 + rnd() * .38)).addScaledVector(UP(T), r(-.08, .38)).add(new T.Vector3(r(-.2, .2), 0, r(-.2, .2))).normalize();
        const col = leafColors[Math.floor(rnd() * leafColors.length)].clone();
        if (rnd() < .23) col.lerp(C('#b3c1aa'), .35); else if (rnd() < .2) col.lerp(C('#5e785a'), .25);
        addOliveLeaf(sp.clone().addScaledVector(dvec, .004), dvec, r(.078, .128), r(.0095, .0146), col, r(.08, .36), r(-.11, .11));
      }
    }
  }

  // main limbs start along top half of trunk
  const limbs = [
    [-.58, .60, .05, .80, .033], [.66, .56, .13, .86, .034], [-.10, .72, -.62, .82, .033],
    [.16, .76, .58, .78, .032], [-.04, .97, -.10, .74, .03], [.42, .87, -.28, .63, .025],
  ];
  for (let q = 0; q < limbs.length; q++) {
    const [dx, dy, dz, len, thick] = limbs[q];
    const base = trunkCurve.getPoint(.58 + q * .083).add(new T.Vector3(r(-.012, .012), 0, r(-.012, .012)));
    addBranchTree(base, new T.Vector3(dx, dy, dz), len, thick, 0);
  }
  // a few fallen leaves on the soil
  for (let i = 0; i < 5; i++) {
    const a = r(0, Math.PI * 2), rr = r(.10, .26);
    const col = leafColors[Math.floor(rnd() * leafColors.length)].clone().lerp(C('#a99a7b'), .4);
    addOliveLeaf(new T.Vector3(Math.cos(a) * rr, soilY + .018 + r(.0, .01), Math.sin(a) * rr), new T.Vector3(r(-.4, .4), .04, r(-.4, .4)).normalize(), r(.055, .085), r(.010, .014), col, .03, r(-.1, .1));
  }
  return finish(k, 'olive');
}

// ============================================================
// 02 琴叶榕 · 烟熏橡木桶盆 + 黄铜箍
// ============================================================
function buildFiddle() {
  const k = makeKit(defaultTHREE, 307), { T, C, rnd, r, acc } = k;
  const H = .57, soilY = .535, Lx = -.48, Lz = .877, staves = 24;
  const rBody = (y) => .248 + .052 * Math.pow(clamp(y / .57), .92) + .009 * Math.sin(Math.PI * clamp(y / .57));
  const woodPal = ['#5a3c2a', '#65452f', '#523424', '#6d4b33', '#5e3f2c', '#48301f', '#735037'].map(C);
  // stave colour fixed per angular wedge (24 staves, 4 lathe segments each)
  const segWood = 96;
  const staveOf = (j) => Math.floor(j / (segWood / staves));
  const profWood = [0, .018, .04, .09, .16, .24, .32, .40, .47, .52, .552, .568, .552, .515].map((y, i) => ({ r: rBody(Math.min(y, .552)) + (i === 13 ? -.012 : 0), y, k: i < 12 ? 'out' : 'in' }));
  const staveCols = Array.from({ length: staves }, (_, s) => woodPal[(s * 5 + Math.floor(s * 1.7)) % woodPal.length].clone().multiplyScalar(r(.94, 1.07)));
  addLathe(k, profWood, segWood, (th, pi, i, j) => {
    const st = staveOf(j), f = ((th * staves / (Math.PI * 2)) % 1 + 1) % 1;
    const d = Math.cos(th) * Lx + Math.sin(th) * Lz;
    let b = .62 + .38 * clamp(.5 + .5 * d);
    if (pi.k === 'in') b *= .48;
    // smoked oak grain: fine longitudinal streaks + stave tone
    const grain = 0.93 + .07 * Math.sin(pi.y * 95 + st * 2.3 + Math.sin(th * 19 + st) * 1.5) + .035 * Math.sin(pi.y * 27 + st * 4.1);
    b *= grain * (.88 + .12 * Math.sin(Math.PI * f));
    return k.shade(staveCols[st], b * 1.02);
  }, { acc, modify: (th, pi) => {
    if (pi.k === 'in' || pi.y > .552) return 0;
    const u = th * staves / (Math.PI * 2), f = u - Math.floor(u);
    const depth = Math.pow(Math.sin(Math.PI * clamp((pi.y - .0) / .565)), .25);
    return .0048 * depth * (Math.sin(Math.PI * f) - .55);
  } });

  // two brushed brass hoops
  const brassBase = C('#b18a4b'), brassHi = C('#f4dc9e'), brassDark = C('#5e4220');
  function brassCol(th, pi) {
    const d = Math.cos(th) * Lx + Math.sin(th) * Lz;
    let b = .48 + .48 * clamp(.5 + .5 * d);
    const spec = Math.pow(clamp(d, 0, 1), 16);
    let col = k.mix(brassDark, brassBase, b).lerp(brassHi, .32 + .45 * spec);
    col.multiplyScalar(.94 + .06 * Math.sin(th * 210 + pi.y * 800));
    return col;
  }
  for (const [y0, y1] of [[.064, .112], [.464, .512]]) {
    const add = .0085, baseR = rBody((y0 + y1) / 2);
    const profB = [
      { y: y0, r: rBody(y0) + add * .25 }, { y: y0 + .006, r: baseR + add }, { y: y0 + .012, r: baseR + add + .002 },
      { y: y1 - .012, r: baseR + add + .002 }, { y: y1 - .006, r: baseR + add }, { y: y1, r: rBody(y1) + add * .25 },
    ];
    addLathe(k, profB, 112, brassCol, { acc });
  }
  // dark warm rim edge + inner wall (wood)
  addSoil(k, soilY, .272, { dark: '#231a15', light: '#3c2d22', mound: .015, rings: 5, segs: 48 });

  // trunks: main + two lower stems
  const barkD = C('#6b5847'), barkL = C('#9b836a'), barkAcc = C('#4d3d30');
  const mainPts = [V(k, .025, soilY - .01, .012), V(k, .048, .82, -.01), V(k, -.038, 1.13, .028), V(k, -.055, 1.44, .012), V(k, .028, 1.70, -.038), V(k, -.01, 1.86, -.015)];
  const mainCurve = new T.CatmullRomCurve3(mainPts, false, 'catmullrom', .5);
  addTube(k, mainPts, .036, .018, barkD, barkL, { acc, n: 22, segs: 10, colorFn: (t) => k.mix(barkD, barkL, .36 + .28 * t + .14 * Math.sin(t * 18 + .4)), accent: barkAcc, accentFn: (t, a) => .12 + .09 * Math.sin(a * 9 + t * 32) });
  const leftPts = [mainCurve.getPoint(.46), V(k, -.10, 1.09, .02), V(k, -.20, 1.31, .055), V(k, -.255, 1.54, .04), V(k, -.29, 1.61, .02)];
  const leftCurve = new T.CatmullRomCurve3(leftPts, false, 'catmullrom', .5);
  addTube(k, leftPts, .023, .010, barkD, barkL, { acc, n: 14, segs: 8, colorFn: (t) => k.mix(barkD, barkL, .42 + .22 * t), accent: barkAcc, accentFn: () => .13 });
  const rightPts = [mainCurve.getPoint(.53), V(k, .09, 1.23, -.01), V(k, .20, 1.43, -.052), V(k, .26, 1.61, -.065), V(k, .265, 1.67, -.035)];
  const rightCurve = new T.CatmullRomCurve3(rightPts, false, 'catmullrom', .5);
  addTube(k, rightPts, .021, .009, barkD, barkL, { acc, n: 13, segs: 8, colorFn: (t) => k.mix(barkD, barkL, .4 + .22 * t), accent: barkAcc, accentFn: () => .13 });

  // shape of Ficus lyrata blade: spatulate / lyre outline, broad upper third, soft waist
  const outline = [[0, .105], [.065, .31], [.15, .50], [.27, .69], [.39, .82], [.49, .80], [.57, .77], [.67, .89], [.77, 1.0], [.855, .975], [.92, .84], [.965, .60], [.992, .28], [1, 0]];
  const gDark = C('#174c32'), gMid = C('#25673e'), gLight = C('#3c8850'), gVein = C('#8eb567'), gRib = C('#c6d88f');
  function addFigLeaf(E, phi, theta, L, Wmax, droop, seed) {
    const rad = new T.Vector3(Math.cos(phi), 0, Math.sin(phi));
    const D = rad.clone().multiplyScalar(Math.cos(theta)).addScaledVector(UP(T), Math.sin(theta)).normalize();
    const S = new T.Vector3().crossVectors(rad, UP(T)).normalize(); // horizontal tangent across blade
    const N = new T.Vector3().crossVectors(S, D).normalize();
    const rows = 24, cols = 18, phase = seed * 1.731, ruf = .002 + rnd() * .003;
    const grid = [];
    for (let i = 0; i <= rows; i++) {
      const t = i / rows, sh = knotsAt(outline, t), row = [];
      for (let j = 0; j <= cols; j++) {
        const q = j / cols * 2 - 1, rq = Math.abs(q);
        const w = Wmax * sh * (1 + .022 * Math.sin(t * 11.5 + phase) * q);
        const cup = .017 * Math.pow(rq, 1.75) + .006 * Math.pow(rq, 1.6) * Math.sin(t * 4.3 + phase);
        const wave = ruf * Math.sin(t * 15.5 + phase + q * 4.2) * Math.pow(rq, 1.5) + .003 * Math.sin(t * 23 + phase + q * 2) * rq;
        const p = E.clone().addScaledVector(D, L * t).addScaledVector(S, w * q).addScaledVector(N, cup + wave);
        p.y -= droop * L * Math.pow(t, 1.9);
        const mid = Math.exp(-Math.pow(q / .045, 2));
        const veinWave = Math.abs(Math.sin((t * 11.5 - rq * 3.05 + phase * .18) * Math.PI));
        const vein = Math.exp(-Math.pow(veinWave / .24, 2)) * (1 - .35 * rq) * smooth(.04, .16, t) * (1 - smooth(.94, 1, t));
        const patch = .5 + .5 * Math.sin(t * 6.8 + phase + Math.sin(q * 3.2 + phase) * 1.2);
        let col = k.mix(gDark, gMid, .28 + .36 * patch + .1 * Math.sin(q * 4 + phase));
        col.lerp(gLight, .25 * patch + .16 * rq * rq);
        // warm olive young growth near the apex / upper leaves
        if (seed > 12) col.lerp(C('#5e9b50'), .22 * (1 - t) + .1);
        col.lerp(gVein, vein * .35);
        col.lerp(gRib, mid * .72);
        // gentle leathery sheen band
        const sheen = Math.pow(clamp(.5 + .5 * Math.sin(q * 4.8 + t * 5.2 + phase)), 6);
        col.lerp(C('#70b06c'), sheen * .065 * (1 - mid));
        row.push({ p, c: col });
      }
      grid.push(row);
    }
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const a = grid[i][j], b = grid[i][j + 1], c = grid[i + 1][j + 1], d = grid[i + 1][j];
      acc.quadV(a.p, b.p, c.p, d.p, a.c, b.c, c.c, d.c);
    }
  }
  const petD = C('#6c8a43'), petL = C('#9aae62');
  function leafOn(curve, t, phi, theta, L, Wmax, petLen, seed, petRise = .035) {
    const sp = curve.getPoint(t);
    const rad = new T.Vector3(Math.cos(phi), 0, Math.sin(phi));
    const E = sp.clone().addScaledVector(rad, petLen).addScaledVector(UP(T), petRise);
    const p0 = sp.clone();
    const p1 = sp.clone().addScaledVector(rad, petLen * .38).addScaledVector(UP(T), petRise * .75 + .012);
    const p2 = sp.clone().addScaledVector(rad, petLen * .8).addScaledVector(UP(T), petRise * .98);
    addTube(k, [p0, p1, p2, E], .010, .0055, petD, petL, { acc, n: 7, segs: 6, colorFn: (u) => k.mix(petD, petL, u * .65 + .15 * Math.sin(u * 8)) });
    addFigLeaf(E, phi, theta, L, Wmax, .32 + rnd() * .14, seed);
  }
  // Main stem: 12 leaves fan toward the display-facing hemisphere (canonical front azimuth ≈ 1.30 rad);
  // the alternate left/right fan is rotated as the leaves climb the sculptural S-trunk.
  const fan = [-.94, .94, -.50, .50, -1.06, 1.06, -.20, .20, -.72, .72, -.86, .86];
  let idx = 0;
  for (let i = 0; i < 12; i++) {
    const u = i / 11;
    const t = lerp(.39, .992, Math.pow(u, .92));
    const phi = 1.30 + fan[i] + r(-.07, .07);
    const theta = lerp(.64, 1.08, Math.pow(u, .80)) + r(-.05, .05);
    const L = lerp(.43, .285, Math.pow(u, 1.25)) + r(-.012, .012);
    const W = L * .365;
    leafOn(mainCurve, t, phi, theta, L, W, lerp(.115, .055, u), idx++, lerp(.03, .045, u));
  }
  // Left stem 4 leaves fan to the left, right stem 5 leaves to the right: a handsomely layered specimen.
  const lphis = [.52, .76, .98, 1.20], rphis = [1.44, 1.65, 1.86, 2.07, 2.28];
  for (let i = 0; i < 4; i++) {
    const u = i / 3, t = lerp(.34, .95, u), phi = lphis[i] + r(-.08, .08);
    const L = lerp(.405, .265, u), W = L * .355;
    leafOn(leftCurve, t, phi, lerp(.64, .98, u), L, W, lerp(.10, .048, u), idx++, .035);
  }
  for (let i = 0; i < 5; i++) {
    const u = i / 4, t = lerp(.38, .97, u), phi = rphis[i] + r(-.08, .08);
    const L = lerp(.395, .25, u), W = L * .35;
    leafOn(rightCurve, t, phi, lerp(.62, 1.0, u), L, W, lerp(.095, .045, u), idx++, .04);
  }
  return finish(k, 'fiddle');
}

// ============================================================
// 03 龟背竹 · 赭黄半釉手捏陶盆（卷唇）
// ============================================================
function buildMonstera() {
  const k = makeKit(defaultTHREE, 419), { T, C, rnd, r, acc } = k;
  const H = .575, soilY = .518, Lx = -.46, Lz = .89;
  const raw = C('#b9694d'), rawD = C('#99543a'), ochre = C('#cf8f3e'), honey = C('#e0ad5a'), glazeD = C('#8a5826'), claySpeck = C('#7f4a35');
  const profile = [
    { r: .268, y: 0, k: 'raw' }, { r: .298, y: .022, k: 'raw' }, { r: .328, y: .055, k: 'raw' }, { r: .362, y: .12, k: 'glaze' },
    { r: .392, y: .22, k: 'glaze' }, { r: .414, y: .32, k: 'glaze' }, { r: .421, y: .405, k: 'glaze' }, { r: .413, y: .475, k: 'glaze' },
    { r: .418, y: .515, k: 'glaze' }, { r: .445, y: .535, k: 'glaze' }, { r: .466, y: .548, k: 'glaze' }, { r: .467, y: .563, k: 'glaze' },
    { r: .447, y: .575, k: 'glaze' }, { r: .407, y: .576, k: 'glaze' }, { r: .378, y: .566, k: 'glaze' }, { r: .366, y: .54, k: 'inner' },
    { r: .361, y: .495, k: 'inner' }, { r: .35, y: soilY, k: 'inner' },
  ];
  const ridgeNoise = (th) => .0042 * Math.sin(th * 19 + 1.3 * Math.sin(th * 3)) * Math.sin(th * 7 + .5) + .0031 * Math.cos(th * 31 + .4);
  addLathe(k, profile, 120, (th, pi, i) => {
    const y = pi.y, d = Math.cos(th) * Lx + Math.sin(th) * Lz;
    const spec = Math.pow(clamp(d * .55 + .52, 0, 1), 9);
    const dripEdge = .272 + .012 * Math.sin(th * 5 + .7) + .006 * Math.sin(th * 11 + 1.8);
    if (pi.k === 'inner') return k.shade(raw, .39 + .12 * clamp(.5 + .5 * d));
    if (pi.k === 'raw') {
      let col = k.mix(rawD, raw, .35 + .45 * clamp(.5 + .5 * d));
      const speck = Math.pow(clamp(.5 + .5 * Math.sin(th * 83 + y * 190) * Math.sin(th * 47 - y * 130)), 8);
      col.lerp(claySpeck, speck * .45);
      return k.shade(col, .78 + .22 * clamp(.5 + .5 * d));
    }
    // glazed body
    let gl = k.mix(ochre, honey, clamp(.25 + .55 * (y - .20) / .34 + .12 * Math.sin(th * 3 + y * 9)));
    gl.lerp(glazeD, .17 + .16 * Math.sin(th * 6 + y * 8) ** 2);
    // glossy kiln highlight
    gl.lerp(C('#f4d287'), .22 + .32 * spec);
    // glaze breaks lighter on ridges
    gl.multiplyScalar(.88 + .14 * Math.sin(th * 19 + .5) * .5 + .08);
    // raw → glaze transition with organic drip line, applied to lower rows
    const g = smooth(dripEdge - .025, dripEdge + .035, y);
    let col = raw.clone().lerp(gl, g);
    // thin pale clay line at glaze break
    const line = Math.exp(-Math.pow((y - dripEdge) / .011, 2));
    col.lerp(C('#d5a16e'), line * .26);
    // warm shadow toward foot
    col.multiplyScalar(.74 + .26 * smooth(0, .14, y));
    return col;
  }, { acc, modify: (th, pi) => (pi.k === 'glaze' && pi.y < .515) ? ridgeNoise(th) * Math.sin(Math.PI * clamp((pi.y - .08) / .46)) : 0 });
  addSoil(k, soilY, .35, { dark: '#241a15', light: '#433123', mound: .012, rings: 5, segs: 52 });
  // a few pale perlite/pebble specks on soil
  for (let i = 0; i < 18; i++) { const a = r(0, 6.28), rr = r(.06, .3); addEllipsoid(k, V(k, Math.cos(a) * rr, soilY + .014, Math.sin(a) * rr), r(.006, .013), r(.004, .008), r(.006, .013), C(i % 3 ? '#8f826f' : '#c3b59e'), { rows: 3, segs: 5, shade: .9 }); }

  // leaf silhouette: cordate base with back lobes, widest near lower third, spade tip
  const leafOutline = [[-.10, .34], [-.04, .62], [.04, .85], [.13, .976], [.26, 1.0], [.42, .985], [.56, .90], [.70, .74], [.82, .55], [.91, .36], [.97, .18], [1, 0]];
  const greens = ['#155238', '#1b6043', '#226b4a', '#1c6245', '#12513a'].map(C);
  const veinHi = C('#8fbe83'), veinLight = C('#5e9b66'), ribHi = C('#b6d29a');
  function addSplitLeaf(E, phi, tiltRad, L, Wmax, droop, seed, opts = {}) {
    const rad = new T.Vector3(Math.cos(phi), 0, Math.sin(phi));
    const D = rad.clone().multiplyScalar(Math.cos(tiltRad)).addScaledVector(UP(T), Math.sin(tiltRad)).normalize();
    const S = new T.Vector3().crossVectors(rad, UP(T)).normalize();
    const N = new T.Vector3().crossVectors(S, D).normalize();
    const tMin = -.105, phase = seed * 1.29;
    // Smooth 2D leaf boundary in (t along midrib, q across blade) parameter space.
    // The outline is triangulated by earcut with true oval fenestrations cut out as interior rings.
    // Both the marginal splits and the holes therefore have clean curved silhouettes (no stair-stepping).
    const nS = opts.splits || 6;
    const sideTs = [[.155, .30, .445, .59, .73, .855], [.225, .37, .515, .655, .79, .91]];
    if (nS < 6) { sideTs[0].pop(); sideTs[1].pop(); }
    const gapsBySide = [[], []];
    for (let side = 0; side < 2; side++) {
      for (let q = 0; q < sideTs[side].length; q++) {
        let ts = sideTs[side][q] + (rnd() - .5) * .026 + (side === 1 ? .025 : 0);
        if (ts > .92) ts = .90;
        const curve = (side === 0 ? -1 : 1) * (.018 + rnd() * .022);
        const gw = (.022 + .007 * Math.sin((ts - .1) / .8 * Math.PI) + rnd() * .004) * (opts.gapScale || 1);
        const r0 = .36 + rnd() * .17;
        gapsBySide[side].push({ side, ts, curve, gw, r0 });
      }
    }
    // Tear-drop fenestrations centred in the lobes between neighbouring splits at the margins.
    for (let side = 0; side < 2; side++) {
      const gs = gapsBySide[side];
      for (let q = 1; q < 5 && q < gs.length; q++) {
        if (rnd() < .74) {
          const tc = (gs[q - 1].ts + gs[q].ts) / 2 + r(-.003, .003);
          holesList.push({ side, tc, rc: r(.58, .725), a: r(.021, .029), b: r(.060, .080) });
        }
      }
    }
    const contour = [];
    const pushPt = (t, q) => {
      const last = contour[contour.length - 1];
      if (!last || Math.hypot(last.x - t, last.y - q) > 1e-5) contour.push(new T.Vector2(t, q));
    };
    const sinusQ = (t) => .34 * Math.pow(clamp((.012 - t) / .112), .72);
    // heart-shaped basal sinus, right side descending from apex to base
    pushPt(.012, 0);
    for (let i = 1; i <= 12; i++) { const t = lerp(.012, tMin, i / 12); pushPt(t, sinusQ(t)); }
    for (let i = 1; i <= 4; i++) pushPt(tMin, lerp(sinusQ(tMin), 1, i / 4));
    // ordered marginal path from base to tip in (t, |q|), including fine wedge-shaped splits
    function marginPath(side) {
      const path = [], emit = (t, rq) => {
        const q = side * rq, last = path[path.length - 1];
        if (!last || Math.hypot(last.x - t, last.y - q) > 1e-6) path.push(new T.Vector2(t, q));
      };
      emit(tMin, 1);
      let cur = tMin;
      for (const g of gapsBySide[side]) {
        const cm = g.ts + g.curve * .5, entry = cm - g.gw;
        const n = Math.max(1, Math.ceil((entry - cur) / .028));
        for (let i = 1; i <= n; i++) emit(lerp(cur, entry, i / n), 1);
        const K = 9;
        for (let k = 1; k <= K; k++) {
          const u = 1 - k / K, rq = g.r0 + (1 - g.r0) * u;
          emit(g.ts + g.curve * (rq - .5) - g.gw * Math.pow(Math.max(0, u), .72), rq);
        }
        for (let k = 1; k <= K; k++) {
          const u = k / K, rq = g.r0 + (1 - g.r0) * u;
          emit(g.ts + g.curve * (rq - .5) + g.gw * Math.pow(u, .72), rq);
        }
        cur = cm + g.gw;
      }
      const n = Math.max(1, Math.ceil((1 - cur) / .028));
      for (let i = 1; i <= n; i++) emit(lerp(cur, 1, i / n), 1);
      return path;
    }
    for (const p of marginPath(1)) pushPt(p.x, p.y);
    const leftPath = marginPath(0);
    for (let i = leftPath.length - 1; i >= 0; i--) pushPt(leftPath[i].x, leftPath[i].y);
    // base of the left posterior lobe, then back up the other side of the sinus to the apex
    for (let i = 1; i <= 4; i++) pushPt(tMin, lerp(-1, -sinusQ(tMin), i / 4));
    for (let i = 1; i <= 12; i++) { const t = lerp(tMin, .012, i / 12); pushPt(t, -sinusQ(t)); }
    const holeRings = holesList.map(h => Array.from({ length: 22 }, (_, k) => {
      const th = k / 22 * Math.PI * 2;
      return new T.Vector2(h.tc + h.a * Math.cos(th), h.side * (h.rc + h.b * Math.sin(th)));
    }));
    let paramTris = T.ShapeUtils.triangulateShape(contour, holeRings).map(f => f.map(i => (contour.concat(...holeRings))[i]));
    // Two local midpoint refinements enrich vertex-colour gradients & surface curvature; starts ~300 tris/leaf.
    for (let lv = 0; lv < 2; lv++) {
      const nxt = [];
      for (const [a, b, c] of paramTris) {
        const ab = a.clone().lerp(b, .5), bc = b.clone().lerp(c, .5), ca = c.clone().lerp(a, .5);
        nxt.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]);
      }
      paramTris = nxt;
    }
    const surf = (t, q) => {
      const sh = knotsAt(leafOutline, t), rq = Math.abs(q);
      const w = Wmax * sh * q;
      const cup = .038 * Math.pow(rq, 1.75) + .012 * Math.pow(rq, 1.3);
      const ruffle = .017 * Math.sin(t * 12.5 + phase + q * 3.3) * Math.pow(rq, 1.8) + .006 * Math.sin(t * 25 + phase + q * 3) * rq;
      const arch = -.014 * Math.sin(Math.PI * clamp(t, 0, 1));
      const p = E.clone().addScaledVector(D, L * t).addScaledVector(S, w).addScaledVector(N, cup + ruffle + arch);
      p.y -= droop * L * Math.pow(Math.max(0, t), 1.9);
      return p;
    };
    const colAt = (t, q) => {
      const rq = Math.abs(q);
      // satiny tropical emerald, pale midrib and fine side veins
      const patch = .5 + .5 * Math.sin(t * 5.6 + phase + Math.sin(q * 3.1 + phase) * 1.25);
      let col = greens[(seed + 0) % greens.length].clone().lerp(greens[(seed + 2) % greens.length], .28 + .38 * patch);
      col.lerp(C('#36865a'), .14 * patch + .22 * Math.pow(rq, 3) + .1 * smooth(.7, 1, t));
      const mid = Math.exp(-Math.pow(q / .060, 2));
      const veinWave = Math.abs(Math.sin((t * 12.5 - rq * 4.9 + phase * .12) * Math.PI));
      const vein = Math.exp(-Math.pow(veinWave / .25, 2)) * (1 - .5 * rq) * smooth(-.02, .10, t);
      col.lerp(veinLight, vein * .27);
      // specular sheen glints, kept subtle & broad
      const sheen = Math.pow(clamp(.5 + .5 * Math.sin(t * 7.4 - q * 4.4 + phase * 1.7)), 5);
      col.lerp(C('#60ae78'), sheen * .17 * (1 - mid) * smooth(.05, .3, t));
      col.lerp(ribHi, mid * .58);
      return col;
    };
    for (const [a, b, c] of paramTris) {
      if (Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) < 1e-10) continue;
      acc.triV(surf(a.x, a.y), surf(b.x, b.y), surf(c.x, c.y), colAt(a.x, a.y), colAt(b.x, b.y), colAt(c.x, c.y));
    }
    // Raised pale midrib: a fine ribbon following the curved blade for a crisp botanical read at distance.
    const ribC0 = C('#8fbf88'), ribC1 = C('#c4dba3');
    let prevL = null, prevR = null, prevCL = null, prevCR = null;
    for (let i = 0; i <= 26; i++) {
      const t = lerp(tMin, .992, i / 26), w = .0125 * (1 - .78 * smooth(.82, 1, t));
      const off = N.clone().multiplyScalar(.0018);
      const pL = surf(t, -w).add(off), pR = surf(t, w).add(off);
      const cc = k.mix(ribC0, ribC1, .35 + .4 * i / 26);
      if (prevL) acc.quadV(prevL, prevR, pR, pL, prevCL, prevCR, cc, cc);
      prevL = pL; prevR = pR; prevCL = cc; prevCR = cc;
    }
  }
  let holesList = [];
  // petiole builder: starts at soil, rises strongly, bows outward under the blade
  function addPetiole(baseAngle, E, rBase = .021, rTip = .011, arch = .45) {
    const B0 = new T.Vector3(Math.cos(baseAngle) * .075, soilY - .02, Math.sin(baseAngle) * .075);
    const rad = new T.Vector3(E.x, 0, E.z); const rlen = rad.length(); if (rlen > .001) rad.normalize(); else rad.set(1, 0, 0);
    const mid1 = B0.clone().lerp(E, .28).addScaledVector(UP(T), arch * .35).addScaledVector(rad, -.03);
    const mid2 = B0.clone().lerp(E, .56).addScaledVector(UP(T), arch * .56).addScaledVector(rad, -.02);
    const mid3 = B0.clone().lerp(E, .82).addScaledVector(UP(T), arch * .31).addScaledVector(rad, .02);
    const pts = [B0, mid1, mid2, mid3, E.clone()];
    const curve = new T.CatmullRomCurve3(pts, false, 'catmullrom', .5);
    const p0 = C('#3f673f'), p1 = C('#79a35c'), pAcc = C('#274e3b');
    addTube(k, pts, rBase, rTip, p0, p1, { acc, n: 20, segs: 8, colorFn: (t) => k.mix(p0, p1, .22 + .45 * t + .1 * Math.sin(t * 10 + baseAngle)), accent: pAcc, accentFn: (t, a) => .14 + .08 * Math.sin(a * 5 + t * 7) });
    // young sheath at the base
    addTube(k, [B0.clone().add(new T.Vector3(0, .015, 0)), B0.clone().lerp(E, .14).addScaledVector(UP(T), arch * .14)], rBase * 1.45, rBase * .95, C('#6f8d58'), C('#9eb47d'), { acc, n: 8, segs: 8, colorFn: (t) => k.mix(C('#758f58'), C('#a3b67e'), t * .6), accent: p0, accentFn: () => .12 });
    return curve;
  }
  const spec = [
    // phi°, E radius, E height, L, Wmax, tilt°, droop, seed, splits, gapScale
    // Display-facing fan: all petioles arch up from the crown, blades held near-vertical and slightly drooping at the tip,
    // so every leaf shows its broad split face to a visitor standing in front of the plant (canonical front ≈ 74°).
    { phi: 120, r: .26, y: 1.215, L: .565, W: .272, tilt: 68, droop: .055, seed: 1, splits: 5, gap: .93, arch: .42 },
    { phi: 30, r: .30, y: 1.12, L: .555, W: .265, tilt: 64, droop: .075, seed: 2, splits: 5, gap: 1.0, arch: .36 },
    { phi: 142, r: .39, y: 1.035, L: .625, W: .335, tilt: 55, droop: .10, seed: 3, splits: 6, gap: 1.04, arch: .40 },
    { phi: 15, r: .40, y: 1.015, L: .62, W: .325, tilt: 54, droop: .10, seed: 4, splits: 6, gap: 1.02, arch: .34 },
    { phi: 78, r: .25, y: 1.12, L: .535, W: .255, tilt: 62, droop: .07, seed: 5, splits: 5, gap: .95, arch: .30 },
    { phi: 118, r: .42, y: .85, L: .58, W: .31, tilt: 47, droop: .095, seed: 6, splits: 6, gap: 1.0, arch: .32 },
    { phi: 46, r: .42, y: .87, L: .57, W: .305, tilt: 46, droop: .09, seed: 7, splits: 6, gap: 1.0, arch: .28 },
    { phi: 93, r: .33, y: .83, L: .525, W: .275, tilt: 50, droop: .085, seed: 8, splits: 5, gap: .93, arch: .30 },
    { phi: 62, r: .34, y: .84, L: .54, W: .28, tilt: 49, droop: .08, seed: 9, splits: 5, gap: .95, arch: .28 },
  ];
  for (const s of spec) {
    const phi = s.phi * Math.PI / 180, rad = new T.Vector3(Math.cos(phi), 0, Math.sin(phi));
    const E = new T.Vector3(rad.x * s.r, s.y, rad.z * s.r);
    holesList = [];
    addPetiole(phi + r(-.13, .13), E, s.y > 1.05 ? .022 : .019, .0105, s.arch);
    addSplitLeaf(E, phi, s.tilt * Math.PI / 180, s.L, s.W, s.droop, s.seed, { splits: s.splits, gapScale: s.gap });
  }
  return finish(k, 'monstera');
}

// ============================================================
// 04 虎尾兰‘金边’ · 玄武岩黑陶折沿鼓腹盆
// ============================================================
function buildSnake() {
  const k = makeKit(defaultTHREE, 523), { T, C, rnd, r, acc } = k;
  const H = .445, soilY = .372, segs = 16, Lx = -.44, Lz = .898;
  const prof = [
    { r: .248, y: 0, k: 'foot' }, { r: .262, y: .024, k: 'foot' }, { r: .265, y: .10, k: 'wall' }, { r: .277, y: .24, k: 'wall' },
    { r: .293, y: .345, k: 'wall' }, { r: .306, y: .397, k: 'flare' }, { r: .323, y: .407, k: 'rim' }, { r: .329, y: .428, k: 'rim' },
    { r: .318, y: .445, k: 'top' }, { r: .282, y: .445, k: 'top' }, { r: .258, y: .423, k: 'in' }, { r: .248, y: .39, k: 'in' }, { r: .245, y: .355, k: 'in' },
  ];
  const bas = ['#1e201f', '#242726', '#2b2e2c', '#1a1c1c', '#303331'].map(C);
  // flat face colour: depends only on segment index (wedge), with subtle vertical change
  const faceBase = Array.from({ length: segs }, (_, j) => {
    const th = (j + .5) / segs * Math.PI * 2, d = Math.cos(th) * Lx + Math.sin(th) * Lz;
    const facing = clamp(.5 + .5 * d);
    const col = bas[(j * 3 + 1) % bas.length].clone();
    return { col, facing, th, sh: .80 + .32 * ((j * 7 + 3) % 11) / 10 };
  });
  addLathe(k, prof, segs, (th, pi, i, j) => {
    const fb = faceBase[j];
    let b = (.60 + .40 * Math.pow(fb.facing, .85)) * fb.sh;
    // bevel/rim catch light a little more on upward facing rings
    if (pi.k === 'rim' || pi.k === 'top') b += .16;
    if (pi.k === 'foot') b *= .78;
    if (pi.k === 'in') b *= .42;
    let col = k.shade(fb.col, b);
    // faint warm basalt veins on broader faces
    const vein = Math.sin(pi.y * 46 + j * 1.7) * Math.sin(th * 9 + pi.y * 12);
    col.lerp(C('#4a463e'), .07 * Math.pow(clamp(.5 + .5 * vein), 3));
    return col;
  }, { acc });
  addSoil(k, soilY, .246, { dark: '#1d1916', light: '#342b23', mound: .008, rings: 4, segs: 48 });
  // top-dressing: small lava / pumice pebbles on the soil
  for (let i = 0; i < 26; i++) {
    const a = r(0, 6.28), rr = Math.sqrt(rnd()) * .205;
    const col = C(['#5b574f', '#79736a', '#8b8175', '#423c35', '#a09686'][Math.floor(rnd() * 5)]);
    addEllipsoid(k, V(k, Math.cos(a) * rr, soilY + .012 + r(.0, .012), Math.sin(a) * rr), r(.006, .014), r(.004, .009), r(.006, .013), col, { rows: 3, segs: 5, shade: r(.75, 1.1) });
  }

  const leafShape = [[0, .54], [.10, .76], [.26, .93], [.45, 1.0], [.62, .94], [.77, .77], [.89, .50], [.965, .22], [1, 0]];
  const darkPal = ['#203d32', '#254638', '#2a4d3e', '#1c372e', '#2b4a39'].map(C);
  const lightPal = ['#78977f', '#88a58c', '#93ae98', '#6e917e', '#9bb39d'].map(C);
  const goldA = C('#8fa158'), goldB = C('#c5c65f'), goldC = C('#ead46b'), goldHi = C('#f4e487');

  function addSnakeLeaf(p) {
    const { ang, rbase, L, lean, bend, phase, seed } = p;
    const Wmax = p.Wmax * 1.15, twist = p.twist * .78;
    const rad = new T.Vector3(Math.cos(ang), 0, Math.sin(ang));
    const S0 = new T.Vector3(-Math.sin(ang), 0, Math.cos(ang));
    const B = rad.clone().multiplyScalar(rbase); B.y = soilY - .022;
    const rows = 24, cols = 10;
    const dark = darkPal[seed % darkPal.length], light = lightPal[(seed * 2 + 1) % lightPal.length];
    function calc(t, q) {
      const sh = knotsAt(leafShape, t), w = Wmax * sh;
      const a = twist * t + .05 * Math.sin(t * 7 + phase);
      const St = S0.clone().multiplyScalar(Math.cos(a)).addScaledVector(rad, Math.sin(a)).normalize();
      const Nout = new T.Vector3().crossVectors(UP(T), St).normalize(); // outward face for natural radial twist
      const cen = B.clone().addScaledVector(UP(T), L * t).addScaledVector(rad, L * (lean * t + bend * t * t));
      // gentle sideways sway
      cen.addScaledVector(St, .014 * L * Math.sin(t * 3.2 + phase) * t);
      const cup = .0085 * (1 - q * q) * Math.pow(Math.sin(Math.PI * clamp(t * .96 + .02)), .65);
      const thickness = .0056 * (.42 + .58 * Math.sin(Math.PI * clamp(t * 1.08, 0, 1))) * smooth(0, .04, t) + .0006;
      return { sh, w, St, Nout, cen, cup, thickness };
    }
    function colorAt(t, q, back) {
      const rq = Math.abs(q);
      const wav = .65 * Math.sin(t * 26 + phase) + .38 * Math.sin(t * 39 + phase * 2);
      const band = Math.pow(Math.max(0, Math.sin((t * 14.2 + rq * 2.15 + wav + phase) * Math.PI)), 1.65);
      let col = k.mix(dark, light, band * .82 + .05 * Math.sin(t * 62 + phase));
      // central dark watermarks
      const core = Math.exp(-Math.pow((rq - .08) / .22, 2));
      col.lerp(k.shade(dark, .72), core * .18);
      // yellow-green inner margin blending to cream-gold outer margin
      const mstart = .80 + .025 * Math.sin(t * 8.3 + phase);
      const gm = smooth(mstart, mstart + .105, rq);
      let gcol = k.mix(goldA, goldB, smooth(mstart, .93, rq)).lerp(goldC, smooth(.92, 1, rq) * .9);
      gcol.lerp(goldHi, smooth(.985, 1, rq) * .25 * (.65 + .35 * Math.sin(t * 20 + phase)));
      // edge bleeding / slight band variation in margin
      gcol.lerp(goldB, .12 * band);
      col.lerp(gcol, gm);
      col.multiplyScalar(.97 + .035 * Math.sin(t * 50 + phase + rq * 7));
      if (back) { col = k.mix(col, dark, .32); }
      return col;
    }
    const front = [], back = [];
    for (let i = 0; i <= rows; i++) {
      const t = i / rows, frow = [], brow = [];
      for (let j = 0; j <= cols; j++) {
        const q = j / cols * 2 - 1, c = calc(t, q);
        const base = c.cen.clone().addScaledVector(c.St, c.w * q).addScaledVector(c.Nout, -c.cup);
        const pf = base.clone().addScaledVector(c.Nout, c.thickness * .5);
        const pb = base.clone().addScaledVector(c.Nout, -c.thickness * .5);
        frow.push({ p: pf, c: colorAt(t, q, false) });
        brow.push({ p: pb, c: colorAt(t, q, true) });
      }
      front.push(frow); back.push(brow);
    }
    // thick blade: front + back skins and closed yellow margin walls
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const af = front[i][j], bf = front[i][j + 1], cf = front[i + 1][j + 1], df = front[i + 1][j];
      acc.quadV(af.p, bf.p, cf.p, df.p, af.c, bf.c, cf.c, df.c);
      const ab = back[i][j], bb = back[i][j + 1], cb = back[i + 1][j + 1], db = back[i + 1][j];
      acc.quadV(ab.p, bb.p, cb.p, db.p, ab.c, bb.c, cb.c, db.c);
    }
    // side walls (thin golden leaves edges read as gold thickness even in silhouette)
    for (const j of [0, cols]) for (let i = 0; i < rows; i++) {
      const f0 = front[i][j], f1 = front[i + 1][j], b0 = back[i][j], b1 = back[i + 1][j];
      const mid = k.mix(goldB, goldA, .28);
      acc.quadV(f0.p, f1.p, b1.p, b0.p, mid, mid, k.shade(mid, .72), k.shade(mid, .72));
    }
    // tip closure / base not needed (base buried)
  }
  const leaves = [
    // ang°, rbase, L, Wmax, lean, bend, twist, phase, seed
    [ .42, .042, .775, .036, .022, .018, .17, .3, 1],
    [2.38, .040, .745, .034, .032, .026, -.21, 1.4, 2],
    [4.28, .045, .71, .033, .04, .022, .15, 2.6, 3],
    [5.45, .028, .66, .032, .018, .036, -.13, 3.9, 4],
    [1.38, .070, .61, .033, .11, .04, .24, .9, 5],
    [3.30, .066, .585, .032, .125, .042, -.19, 4.7, 6],
    [ .12, .074, .565, .032, .13, .038, .27, 5.6, 7],
    [5.02, .070, .52, .031, .10, .056, -.23, 2.1, 8],
    [2.10, .088, .455, .031, .21, .05, .17, 1.1, 9],
    [3.86, .085, .43, .030, .19, .06, -.19, 3.4, 10],
    [5.72, .084, .415, .030, .18, .064, .15, 4.2, 11],
    [2.78, .095, .275, .023, .25, .10, .28, 5.1, 12],
    [5.18, .093, .235, .022, .23, .115, -.3, .7, 13],
    [1.76, .060, .51, .028, .075, .05, .11, 2.9, 14],
  ];
  for (const arr of leaves) addSnakeLeaf({ ang: arr[0], rbase: arr[1], L: arr[2], Wmax: arr[3], lean: arr[4], bend: arr[5], twist: arr[6], phase: arr[7], seed: arr[8] });
  return finish(k, 'snake');
}

export const BUILDERS = { olive: buildOlive, fiddle: buildFiddle, monstera: buildMonstera, snake: buildSnake };
export function buildPlant(id, T = defaultTHREE) {
  if (T !== defaultTHREE) throw new Error('当前模块绑定浏览器 /vendor/three.module.min.js；Node 端请通过 URL 导入同一模块。');
  if (!BUILDERS[id]) throw new Error('未知植物 ' + id);
  return BUILDERS[id]();
}
export default { PLANT_META, buildPlant };
