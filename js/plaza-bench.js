// 广场「归栖长椅」：经典公园/广场铸铁椅——墨绿曲线铸铁侧架、卷涡扶手、柚木色条座背、手枕与少量黄铜细节。
// 用户 2026-12-28 确认的改款；2026-12-29 用户认可 3,540 三角面的观感后，把它定为新高档，
// 中、低档在高档基础上继续减圆管/球体/木条/小件的细分，板条数、卷涡轮廓与配色不变。
// 整把椅子合成一份非索引几何，逐面明暗烘进顶点色，
// 由 meshes.js 的 yardMeshes 按当前画质用一个 InstancedMesh 摆到各点位；不引入外部模型或贴图。
import * as THREE from "../vendor/three.module.min.js";

const PALETTE = {
  iron: "#334c40",
  ironDark: "#263a31",
  ironLight: "#3f5c4c",
  teak: "#a5734d",
  teakLight: "#b17e57",
  teakDeep: "#8f6241",
  brass: "#be975a",
  brassLight: "#d4b071",
  brassDark: "#8e6b3c",
};

function hexColor(hex) { return new THREE.Color(hex); }

function scaled(c, s) { return [c.r * s, c.g * s, c.b * s]; }

function woodTone(base, n, endGrain = false) {
  let s = 0.91 + 0.085 * Math.max(0, n.y) + 0.05 * Math.max(0, n.z);
  if (n.y < 0) s += 0.14 * n.y;
  if (n.z < 0) s *= 0.90;
  if (Math.abs(n.x) > 0.78) s *= 0.88;
  if (endGrain && Math.abs(n.z) > 0.62) s *= 0.80;
  return scaled(base, s);
}

function ironTone(base, n) {
  let s = 0.86 + 0.19 * Math.max(0, n.y) + 0.075 * Math.max(0, n.z);
  if (n.y < 0) s += 0.18 * n.y;
  if (n.z < 0) s *= 0.88;
  if (Math.abs(n.x) > 0.7) s *= 0.96;
  return scaled(base, s);
}

function brassTone(base, n) {
  let s = 0.83 + 0.23 * Math.max(0, n.y) + 0.10 * Math.max(0, n.z) + 0.03 * n.x;
  if (n.y < 0) s += 0.16 * n.y;
  return scaled(base, s);
}

class Builder {
  constructor(detail = BENCH_PROFILES.high) {
    this.detail = detail;
    this.pos = [];
    this.nor = [];
    this.col = [];
    this._v0 = new THREE.Vector3();
    this._v1 = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._n = new THREE.Vector3();
    this._q = new THREE.Vector3();
  }

  _push(p, n, c) {
    this.pos.push(p.x, p.y, p.z);
    this.nor.push(n.x, n.y, n.z);
    this.col.push(c[0], c[1], c[2]);
  }

  // 平面三角，法线取真实叉积；hint 用来校正环绕方向。
  tri(a, b, c, color, hint) {
    const ab = this._v0.copy(b).sub(a);
    const ac = this._v1.copy(c).sub(a);
    const nn = this._n.crossVectors(ab, ac);
    if (nn.lengthSq() < 1e-16) return;
    nn.normalize();
    if (hint && nn.dot(hint) < 0) {
      const t = b; b = c; c = t;
      nn.negate();
    }
    this._push(a, nn, color);
    this._push(b, nn, color);
    this._push(c, nn, color);
  }

  addGeometry(geom, matrix, colorFn) {
    const pos = geom.attributes.position;
    const nor = geom.attributes.normal;
    const idx = geom.index;
    const m = matrix || new THREE.Matrix4();
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    const p = new THREE.Vector3();
    const n = new THREE.Vector3();
    const count = idx ? idx.count : pos.count;
    for (let i = 0; i < count; i++) {
      const vi = idx ? idx.getX(i) : i;
      p.fromBufferAttribute(pos, vi).applyMatrix4(m);
      if (nor) n.fromBufferAttribute(nor, vi).applyMatrix3(nm).normalize();
      else n.set(0, 1, 0);
      const c = colorFn(p, n, vi);
      this.pos.push(p.x, p.y, p.z);
      this.nor.push(n.x, n.y, n.z);
      this.col.push(c[0], c[1], c[2]);
    }
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

function V(x, y, z) { return new THREE.Vector3(x, y, z); }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

function addTube(b, points, radius, opts = {}) {
  const curve = opts.curve || (points.length === 2
    ? new THREE.LineCurve3(points[0], points[1])
    : new THREE.CatmullRomCurve3(points, false, "centripetal", 0.5));
  const tubular = opts.tubular || Math.max(24, Math.ceil((points.length - 1) * (opts.perSpan || 10)));
  const radial = opts.radial || 8;
  const geom = new THREE.TubeGeometry(curve, tubular, radius, radial, false);
  const base = opts.color || IRON;
  const tone = opts.brass ? brassTone : ironTone;
  b.addGeometry(geom, opts.matrix || null, (p, n) => tone(base, n));
  geom.dispose();
}

function addSphere(b, pos, scale, color, opts = {}) {
  const geom = new THREE.SphereGeometry(1, opts.width || 10, opts.height || 6);
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(pos[0], pos[1], pos[2]),
    new THREE.Quaternion(),
    new THREE.Vector3(scale[0], scale[1], scale[2])
  );
  b.addGeometry(geom, m, (p, n) => (opts.iron ? ironTone(color, n) : brassTone(color, n)));
  geom.dispose();
}

function addDiscZ(b, x, y, z, radius, height, color, opts = {}) {
  const geom = new THREE.CylinderGeometry(radius, radius * (opts.taper ?? 1), height, opts.seg || 24, 1, false);
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1));
  b.addGeometry(geom, m, (p, n) => ironTone(color, n));
  geom.dispose();
}

function addTorusZ(b, x, y, z, radius, tube, color, [tubular, radial] = [16, 4]) {
  const geom = new THREE.TorusGeometry(radius, tube, radial, tubular);
  const m = new THREE.Matrix4().makeTranslation(x, y, z);
  b.addGeometry(geom, m, (p, n) => brassTone(color, n));
  geom.dispose();
}

const IRON = hexColor(PALETTE.iron);
const IRON_DARK = hexColor(PALETTE.ironDark);
const IRON_LIGHT = hexColor(PALETTE.ironLight);
const TEAK = hexColor(PALETTE.teak);
const TEAK_LIGHT = hexColor(PALETTE.teakLight);
const TEAK_DEEP = hexColor(PALETTE.teakDeep);
const BRASS = hexColor(PALETTE.brass);
const BRASS_LIGHT = hexColor(PALETTE.brassLight);
const BRASS_DARK = hexColor(PALETTE.brassDark);

// 画质档：数组按 THREE 的参数顺序——圆管/扶手 [纵向段, 径向边]，球/珠 [经度段, 纬度段]，圆环 [环向段, 管截边]。
// 新基准：用户认可的旧低档 3,540 面原样升为高档；新中、低档在此基础上逐档省细分，不删木条/螺钉/卷涡。
const BENCH_PROFILES = {
  // 旧低档原值原序，几何与升档前的旧低档逐值一致（仅几何名恢复无后缀）
  high: {
    backSlatSegments: 4,
    armCap: { curveSegments: 2, bevelSegments: 1 },
    armTube: [24, 5], rearTube: [20, 4], frontTube: [16, 4], sideRailTube: [10, 4],
    stileTube: [16, 5], backRailTube: [12, 4],
    frontBarTube: [10, 4], rearBarTube: [10, 4], braceTube: [12, 5],
    stileCap: [6, 3], stileCollar: [4, 2], scrollButton: [6, 3], armScrew: [4, 3], foot: [6, 3],
    stileEndCap: [6, 3], medallionCenter: [6, 3], fastener: [4, 3],
    collarSegments: 6, medallionDiscSegments: 10, medallionRing: [10, 3], centerRivetSegments: 8,
  },
  mid: {
    backSlatSegments: 3,
    armCap: { curveSegments: 2, bevelSegments: 1 },
    armTube: [20, 4], rearTube: [14, 4], frontTube: [12, 4], sideRailTube: [8, 4],
    stileTube: [12, 4], backRailTube: [10, 4],
    frontBarTube: [8, 4], rearBarTube: [8, 4], braceTube: [10, 4],
    stileCap: [4, 2], stileCollar: [4, 2], scrollButton: [4, 2], armScrew: [4, 2], foot: [6, 3],
    stileEndCap: [4, 2], medallionCenter: [4, 2], fastener: [4, 3],
    collarSegments: 4, medallionDiscSegments: 8, medallionRing: [8, 2], centerRivetSegments: 4,
  },
  low: {
    backSlatSegments: 2,
    armCap: { curveSegments: 1, bevelSegments: 1 },
    armTube: [16, 4], rearTube: [12, 4], frontTube: [10, 4], sideRailTube: [6, 3],
    stileTube: [10, 3], backRailTube: [8, 3],
    frontBarTube: [8, 3], rearBarTube: [8, 3], braceTube: [8, 3],
    stileCap: [4, 2], stileCollar: [4, 2], scrollButton: [4, 2], armScrew: [4, 2], foot: [6, 3],
    stileEndCap: [4, 2], medallionCenter: [4, 2], fastener: [4, 2],
    collarSegments: 4, medallionDiscSegments: 6, medallionRing: [6, 2], centerRivetSegments: 4,
  },
};

function benchLevel(detail) {
  return detail === "mid" || detail === "low" ? detail : "high";
}

// 关键尺寸（米）
const DIMS = {
  halfWidth: 1.215,      // 座板/靠背板半宽 → 总宽约 2.43m，结构外扩约 2.50m
  seatY: 0.447,          // 座板中线高
  backLowY: 0.586,       // 最下靠背板中线高
  backHighY: 0.902,      // 最上靠背板中线高
  backTilt: -0.28,       // 靠背后仰角（弧度，约 16°）
  stileX: 1.15,          // 两侧铸铁架所在 x
  stileTopY: 0.962,
  armY: 0.686,
  scrollZ: 0.165,
  scrollY: 0.586,
  scrollR: 0.102,
};

function profilePoint(x, p, y0, z0, tilt, curveK) {
  const ca = Math.cos(tilt), sa = Math.sin(tilt);
  return V(x, y0 + p[0] * ca - p[1] * sa, z0 + curveK * x * x + p[0] * sa + p[1] * ca);
}

// 柚木条：沿 x 扫掠的八边形倒角截面，可选绕 X 倾斜、弧形前卷。端面单独着色为暗色端纹。
function addSlat(b, o) {
  const { x0, x1, y0, z0, tilt, halfH, halfT, base, curveK = 0, segments = 1, bevel = 0.005 } = o;
  const bh = Math.min(bevel, halfH * 0.5), bt = Math.min(bevel, halfT * 0.5);
  const prof = [
    [-halfH + bh, halfT], [halfH - bh, halfT], [halfH, halfT - bt], [halfH, -halfT + bt],
    [halfH - bh, -halfT], [-halfH + bh, -halfT], [-halfH, -halfT + bt], [-halfH, halfT - bt],
  ];
  const ca = Math.cos(tilt), sa = Math.sin(tilt);
  const U = V(0, ca, sa);           // 截面的“厚度/高度”方向（世界）
  const W = V(0, -sa, ca);          // 截面的“深度/厚度”方向（世界）
  const nLocal = (j) => {
    const a = prof[j], c = prof[(j + 1) % 8];
    const u = (a[0] + c[0]) * 0.5, v = (a[1] + c[1]) * 0.5;
    let nu = u / (halfH * halfH), nv = v / (halfT * halfT);
    const l = Math.hypot(nu, nv) || 1;
    nu /= l; nv /= l;
    let nx = 0, ny = U.y * nu + W.y * nv, nz = U.z * nu + W.z * nv;
    // 弧面斜率带来的 x 向分量
    nx = -2 * curveK * ((x0 + x1) * 0.5) * nv;
    const ll = Math.hypot(nx, ny, nz) || 1;
    return V(nx / ll, ny / ll, nz / ll);
  };
  for (let s = 0; s < segments; s++) {
    const xa = x0 + (x1 - x0) * (s / segments);
    const xb = x0 + (x1 - x0) * ((s + 1) / segments);
    for (let j = 0; j < 8; j++) {
      const j2 = (j + 1) % 8;
      const a = profilePoint(xa, prof[j], y0, z0, tilt, curveK);
      const bb = profilePoint(xa, prof[j2], y0, z0, tilt, curveK);
      const c = profilePoint(xb, prof[j2], y0, z0, tilt, curveK);
      const d = profilePoint(xb, prof[j], y0, z0, tilt, curveK);
      const n = nLocal(j);
      const col = woodTone(base, n);
      b.tri(a, bb, c, col, n);
      b.tri(a, c, d, col, n);
    }
  }
  // 两端封口（端面为略带倒角的八边形，扇形三角化即可）
  const capColor = scaled(base, 0.74);
  const capAt = (x, sign) => {
    const hint = V(sign, 0, 0);
    const c0 = profilePoint(x, prof[0], y0, z0, tilt, curveK);
    const center = profilePoint(x, [0, 0], y0, z0, tilt, curveK);
    for (let j = 0; j < 8; j++) {
      const a = profilePoint(x, prof[j], y0, z0, tilt, curveK);
      const d = profilePoint(x, prof[(j + 1) % 8], y0, z0, tilt, curveK);
      b.tri(center, a, d, capColor, hint);
    }
    return c0;
  };
  capAt(x0, -1);
  capAt(x1, 1);
}

function roundedRectShape(hw, hh, r) {
  const s = new THREE.Shape();
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return s;
}

// 侧架（以外侧 sx=+stileX 写，另一侧镜像）
function addSideFrame(b, sign) {
  const p = b.detail;
  const x = sign * DIMS.stileX;
  const R = 0.027;
  // 1) 后腿延续为靠背立柱：底部略外撇的脚 → 座下方 → 后仰的靠背
  const rear = [
    V(x, 0.030, -0.166), V(x, 0.085, -0.168), V(x, 0.19, -0.177), V(x, 0.30, -0.197),
    V(x, 0.395, -0.213), V(x, 0.48, -0.224), V(x, 0.56, -0.242), V(x, 0.64, -0.261),
    V(x, 0.72, -0.278), V(x, 0.80, -0.294), V(x, 0.88, -0.312), V(x, 0.935, -0.324), V(x, DIMS.stileTopY, -0.333),
  ];
  addTube(b, rear, R, { tubular: p.rearTube[0], radial: p.rearTube[1], color: IRON });
  addSphere(b, [x, DIMS.stileTopY + 0.003, -0.332], [0.029, 0.03, 0.029], BRASS_DARK, { width: p.stileCap[0], height: p.stileCap[1] });
  addSphere(b, [x, DIMS.stileTopY - 0.018, -0.326], [0.034, 0.012, 0.034], IRON, { iron: true, width: p.stileCollar[0], height: p.stileCollar[1] });

  // 2) 前腿：自脚部优雅前弓，托起侧面座梁，上端接入扶手卷涡外圈
  const front = [
    V(x, 0.030, 0.148), V(x, 0.085, 0.176), V(x, 0.15, 0.202), V(x, 0.22, 0.215),
    V(x, 0.29, 0.208), V(x, 0.35, 0.186), V(x, 0.405, 0.164), V(x, 0.455, 0.158),
    V(x, 0.50, 0.172), V(x, 0.535, 0.200), V(x, 0.562, 0.228), V(x, 0.588, 0.247),
  ];
  addTube(b, front, R, { tubular: p.frontTube[0], radial: p.frontTube[1], color: IRON });

  // 3) 座侧梁：从前腿上弯起处托住座板
  const rail = [
    V(x, 0.405, -0.205), V(x, 0.400, -0.12), V(x, 0.397, -0.03), V(x, 0.399, 0.055),
    V(x, 0.404, 0.125), V(x, 0.408, 0.166),
  ];
  addTube(b, rail, 0.028, { tubular: p.sideRailTube[0], radial: p.sideRailTube[1], color: IRON });

  // 4) 扶手：后立柱向前上方起拱，至前部生长成 1.05 圈卷涡
  const R0 = DIMS.scrollR, k = 0.835, turns = 1.05, phiMax = Math.PI * 2 * turns;
  const zc = DIMS.scrollZ, yc = DIMS.scrollY;
  const armPts = [
    V(x, 0.661, -0.252), V(x, 0.672, -0.208), V(x, 0.681, -0.145), V(x, 0.686, -0.07),
    V(x, 0.687, 0.01), V(x, 0.686, 0.075), V(x, 0.687, 0.13),
  ];
  // 卷涡：φ=0 位于外圈顶部落入扶手，顺时针向下、向后回卷
  let phiEnd = 0;
  for (let i = 0; i <= 34; i++) {
    const phi = (i / 34) * phiMax;
    const r = R0 * (1 - k * phi / phiMax);
    armPts.push(V(x, yc + r * Math.cos(phi), zc + r * Math.sin(phi)));
    phiEnd = phi;
  }
  // 用单调的解析曲线：不用 CatmullRom，避免紧卷处过冲
  class ArmCurve extends THREE.Curve {
    getPoint(t, out = new THREE.Vector3()) {
      if (t < 0.13) return out.copy(armPts[0]).lerp(armPts[6], t / 0.13);
      const phi = ((t - 0.13) / 0.87) * phiMax;
      const r = R0 * (1 - k * phi / phiMax);
      return out.set(x, yc + r * Math.cos(phi), zc + r * Math.sin(phi));
    }
  }
  const armCurve = new ArmCurve();
  const armGeom = new THREE.TubeGeometry(armCurve, p.armTube[0], 0.026, p.armTube[1], false);
  b.addGeometry(armGeom, null, (p, n) => ironTone(IRON, n));
  armGeom.dispose();
  // 卷涡收尾中心加一颗黄铜珠，同时遮住管口
  const rEnd = R0 * (1 - k);
  const endY = yc + rEnd * Math.cos(phiEnd), endZ = zc + rEnd * Math.sin(phiEnd);
  addSphere(b, [x + sign * 0.004, endY, endZ], [0.0175, 0.0175, 0.0175], BRASS_LIGHT, { width: p.scrollButton[0], height: p.scrollButton[1] });

  // 5) 脚套（铸铁，椭圆鼓形）
  for (const [zz, off] of [[-0.167, 0], [0.15, 0]]) {
    const center = zz < 0 ? -0.17 : 0.153;
    addSphere(b, [x, 0.028, center], [0.056, 0.029, 0.072], IRON_DARK, { iron: true, width: p.foot[0], height: p.foot[1] });
  }

  // 6) 柚木手枕（圆角香肠形，倒角挤出）+ 两颗黄铜顶帽螺钉
  const capLen = 0.448, capW = 0.068, capT = 0.027, bt = 0.004;
  const hw = capW / 2 - 0.001, hh = capT / 2 - 0.001, rad = hh - 0.001;
  const shape = roundedRectShape(hw, hh, rad);
  const capGeom = new THREE.ExtrudeGeometry(shape, {
    depth: capLen - 2 * bt, bevelEnabled: true, bevelThickness: bt, bevelSize: 0.003,
    bevelSegments: p.armCap.bevelSegments, curveSegments: p.armCap.curveSegments, steps: 1,
  });
  capGeom.computeBoundingBox();
  const bb = capGeom.boundingBox;
  capGeom.translate(0, 0, -(bb.min.z + bb.max.z) / 2);
  const capY = 0.712, capZ = -0.014;
  const capM = new THREE.Matrix4().makeTranslation(x, capY, capZ);
  b.addGeometry(capGeom, capM, (p, n) => woodTone(TEAK_LIGHT, n, true));
  capGeom.dispose();
  // 顶帽螺钉：只露出半球的一小截，黄铜亮面
  for (const zz of [capZ - 0.165, capZ + 0.155]) {
    addSphere(b, [x, capY + hh - 0.002, zz], [0.0095, 0.008, 0.0095], BRASS, { width: p.armScrew[0], height: p.armScrew[1] });
  }
}

function addSlats(b) {
  const hx = DIMS.halfWidth;
  // 座面 5 条，前缘略低（约 3.2°），间留 10mm 沥水缝，板条之上倒圆角
  const seatCount = 5;
  const seatCenters = [-0.156, -0.074, 0.008, 0.090, 0.172];
  const seatSlopes = [0.036, 0.044, 0.052, 0.060, 0.068];
  const seatY = DIMS.seatY;
  for (let i = 0; i < seatCount; i++) {
    addSlat(b, {
      x0: -hx, x1: hx, y0: seatY, z0: seatCenters[i], tilt: seatSlopes[i],
      halfH: 0.0165, halfT: 0.039, base: i % 2 === 0 ? TEAK : TEAK_LIGHT,
      segments: 1, bevel: 0.006,
    });
  }
  // 靠背 5 条：中心略前卷形成环抱感；越靠上后仰曲率越明显（由 y 决定 z）
  const ca = Math.cos(DIMS.backTilt), sa = Math.sin(DIMS.backTilt);
  const yLow = DIMS.backLowY, yHigh = DIMS.backHighY;
  const backCount = 5;
  for (let i = 0; i < backCount; i++) {
    const t = i / (backCount - 1);
    const yc = yLow + (yHigh - yLow) * t;
    // 中线：向后倾 z=-0.211 - 0.091*t（底部 z=-0.211）
    const zBase = -0.211 - 0.091 * t;
    const wrapK = (0.085 * t) / (hx * hx);
    addSlat(b, {
      x0: -hx, x1: hx, y0: yc, z0: zBase, tilt: DIMS.backTilt,
      halfH: 0.033, halfT: 0.0145, base: i % 2 === 0 ? TEAK_LIGHT : TEAK,
      curveK: wrapK, segments: b.detail.backSlatSegments, bevel: 0.006,
    });
  }
}

function addBackStructure(b) {
  const p = b.detail;
  const sx = DIMS.stileX;
  const ca = Math.cos(DIMS.backTilt), sa = Math.sin(DIMS.backTilt);
  // 中央后立柱 + 两条靠背横撑（位于板条背面）。底端接后拉杆，顶端与顶栏齐平。
  const center = [
    V(0, 0.132, -0.159), V(0, 0.19, -0.163), V(0, 0.28, -0.171), V(0, 0.36, -0.18),
    V(0, 0.42, -0.193), V(0, 0.49, -0.218), V(0, 0.56, -0.244), V(0, 0.63, -0.269),
    V(0, 0.70, -0.288), V(0, 0.78, -0.307), V(0, 0.86, -0.326), V(0, 0.904, -0.340),
  ];
  addTube(b, center, 0.024, { tubular: p.stileTube[0], radial: p.stileTube[1], color: IRON });
  addSphere(b, [0, 0.904, -0.340], [0.0242, 0.0242, 0.0242], IRON, { iron: true, width: p.stileEndCap[0], height: p.stileEndCap[1] });

  for (const [yy, rr] of [[0.722, 0.015], [0.858, 0.015]]) {
    const t = (yy - yLowForT()) / 0.316;
    const zBackSlat = (-0.211 - 0.091 * t) - 0.0145 * ca;
    const zRail = zBackSlat - rr - 0.003;
    const pts = [];
    for (const f of [-1, -0.78, -0.5, -0.22, 0, 0.22, 0.5, 0.78, 1]) {
      const xx = f * sx;
      const wrapMax = 0.085 * t;
      pts.push(V(xx, yy, zRail + wrapMax * (xx / (DIMS.halfWidth)) ** 2));
    }
    addTube(b, pts, rr, { tubular: p.backRailTube[0], radial: p.backRailTube[1], color: IRON_DARK });
  }
}
function yLowForT() { return DIMS.backLowY; }

function addUnderStructure(b) {
  const p = b.detail;
  const sx = DIMS.stileX;
  // 前后横拉杆，连通两侧脚部
  const frontBar = [];
  const rearBar = [];
  for (const f of [-1, -0.8, -0.55, -0.28, 0, 0.28, 0.55, 0.8, 1]) {
    frontBar.push(V(f * sx, 0.148, 0.205));
    rearBar.push(V(f * sx, 0.133, -0.159));
  }
  addTube(b, frontBar, 0.0195, { tubular: p.frontBarTube[0], radial: p.frontBarTube[1], color: IRON });
  addTube(b, rearBar, 0.018, { tubular: p.rearBarTube[0], radial: p.rearBarTube[1], color: IRON });
  // 横杆与腿的交汇处加装饰箍环（小鼓形，铸铁亮边）
  for (const nn of [-1, 1]) {
    for (const [zz, yy, rr] of [[0.205, 0.148, 0.024], [-0.159, 0.133, 0.0225]]) {
      addDiscZ(b, nn * sx, yy, zz, rr, 0.022, IRON_LIGHT, { seg: p.collarSegments });
    }
  }
  // 中央弯曲前支架：从前拉杆中点以 C 形曲线上托座板，是整个正立面的“领带结”
  const brace = [
    V(0, 0.148, 0.205), V(0, 0.176, 0.211), V(0, 0.215, 0.216), V(0, 0.265, 0.215),
    V(0, 0.315, 0.207), V(0, 0.36, 0.192), V(0, 0.402, 0.173), V(0, 0.432, 0.158),
  ];
  const braceCurve = new THREE.CatmullRomCurve3(brace, false, "centripetal", 0.5);
  addTube(b, brace, 0.023, { curve: braceCurve, tubular: p.braceTube[0], radial: p.braceTube[1], color: IRON });
  // 找到该支架在 y≈0.322 处的中心，挂黄铜浮雕圆徽
  let nearest = brace[4], best = 1e9;
  for (const p of braceCurve.getPoints(120)) {
    const d = Math.abs(p.y - 0.322);
    if (d < best) { best = d; nearest = p; }
  }
  const mx = 0, my = 0.322, mz = nearest.z + 0.026;
  addDiscZ(b, mx, my, mz, 0.045, 0.016, IRON_DARK, { seg: p.medallionDiscSegments });
  // 外圈亮环（铁质，带一点斜度）
  addDiscZ(b, mx, my, mz + 0.0085, 0.038, 0.006, IRON_LIGHT, { seg: p.medallionDiscSegments, taper: 0.94 });
  // 黄铜徽章主体
  addDiscZ(b, mx, my, mz + 0.0165, 0.030, 0.012, BRASS, { seg: p.medallionDiscSegments, taper: 0.96 });
  addTorusZ(b, mx, my, mz + 0.0145, 0.0225, 0.0032, BRASS_LIGHT, p.medallionRing);
  addSphere(b, [mx, my, mz + 0.0235], [0.0105, 0.0105, 0.0062], BRASS_LIGHT, { width: p.medallionCenter[0], height: p.medallionCenter[1] });
  // 横杆中间加一颗小铆钉，强调中轴
  addDiscZ(b, 0, 0.148, 0.205, 0.027, 0.044, IRON_LIGHT, { seg: p.centerRivetSegments, taper: 0.92 });
}

function addFasteners(b) {
  const p = b.detail;
  const sx = DIMS.stileX;
  // 座板螺钉：每条板条左右各一颗，位于侧梁正上方
  const seatY = DIMS.seatY;
  const seatCenters = [-0.156, -0.074, 0.008, 0.090, 0.172];
  const seatSlopes = [0.036, 0.044, 0.052, 0.060, 0.068];
  for (let i = 0; i < 5; i++) {
    const a = seatSlopes[i];
    const topOffsetY = Math.cos(a) * 0.0165;
    for (const nn of [-1, 1]) {
      addSphere(b, [nn * sx, seatY + topOffsetY - 0.001, seatCenters[i] + Math.sin(a) * 0.0165], [0.0105, 0.0058, 0.0105], BRASS_DARK, { width: p.fastener[0], height: p.fastener[1] });
    }
  }
  // 靠背螺钉：每条板条正面左右各一颗
  const ca = Math.cos(DIMS.backTilt), sa = Math.sin(DIMS.backTilt);
  const hx = DIMS.halfWidth;
  for (let i = 0; i < 5; i++) {
    const t = i / 4;
    const yc = DIMS.backLowY + (DIMS.backHighY - DIMS.backLowY) * t;
    const zc = -0.211 - 0.091 * t;
    for (const nn of [-1, 1]) {
      const xx = nn * 1.10;
      const wrap = (0.085 * t * (xx / hx) ** 2);
      const frontZ = zc + wrap + 0.0145 * ca; // 前表面（+v 方向：y 抬高、z 增大）
      addSphere(b, [xx, yc - 0.0145 * sa, frontZ + 0.001], [0.0105, 0.0105, 0.0058], BRASS_DARK, { width: p.fastener[0], height: p.fastener[1] });
    }
  }
}

export function buildBenchGeometry(detail = "high") {
  const level = benchLevel(detail);
  const b = new Builder(BENCH_PROFILES[level]);
  addSlats(b);
  addSideFrame(b, 1);
  addSideFrame(b, -1);
  addBackStructure(b);
  addUnderStructure(b);
  addFasteners(b);
  const geom = b.build();
  geom.name = "plaza-bench-teak-castiron" + (level === "high" ? "" : "-" + level);
  return geom;
}
