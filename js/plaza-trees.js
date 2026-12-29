// 广场树形：悬铃木（宽伞冠）与造型松（S 弯干 + 五层云片）。
// 高档保留原几何；中/低档只减少叶团壳的面数和低档树干/枝的边数，叶团布局、树形和落影不变。
// 每个品种、每个档位只建一份合并几何 + 顶点色；广场上按品种各用一个 InstancedMesh 复用。
// 逐面明暗烘进顶点色，法线仍交给 patchSunShader 吃太阳光；材质是挂阳光补丁的 MeshBasicMaterial，不贴图、不逐棵建材质、不做逐帧计算。
import * as THREE from "../vendor/three.module.min.js";

const TAU = Math.PI * 2;
const LIGHT = new THREE.Vector3(-0.34, 0.84, 0.42).normalize();
const TMP_A = new THREE.Vector3();
const TMP_B = new THREE.Vector3();
const TMP_C = new THREE.Vector3();
const TMP_N = new THREE.Vector3();
const TMP_D = new THREE.Vector3();
const COL = new THREE.Color();

function frac(n) {
  return n - Math.floor(n);
}
function hash(n) {
  return frac(Math.sin(n * 127.1 + 311.7) * 43758.5453);
}
function hash2(x, z, salt) {
  return frac(Math.sin(x * 12.9898 + z * 78.233 + salt * 37.719) * 43758.5453);
}
function clamp01(n) {
  return n < 0 ? 0 : n > 1 ? 1 : n;
}

function makePalette({ shadow, mid, light, glow, earth }) {
  const p = {
    shadow: new THREE.Color(shadow),
    mid: new THREE.Color(mid),
    light: new THREE.Color(light),
    glow: new THREE.Color(glow || light),
  };
  if (earth) p.earth = earth.map((c) => new THREE.Color(c));
  return p;
}

const P = {
  planeLeaf: makePalette({ shadow: "#2d4937", mid: "#4d6f46", light: "#7b9851", glow: "#a4bc68" }),
  planeBark: makePalette({ shadow: "#665f50", mid: "#8e8871", light: "#b9af92", glow: "#d5ccb0", earth: ["#928a70", "#ada387", "#c0b69a", "#7e7c66", "#a49577", "#cec3a6"] }),
  pineLeaf: makePalette({ shadow: "#163832", mid: "#2a5b4e", light: "#4d826d", glow: "#86ad92" }),
  pineBark: makePalette({ shadow: "#3d2920", mid: "#624330", light: "#8d6347", glow: "#b18460" }),
};

function paletteTone(palette, t, variation) {
  t = clamp01(t);
  let a, b, k;
  if (t < 0.5) {
    a = palette.shadow; b = palette.mid; k = clamp01((t - 0.18) / 0.34);
  } else if (t < 0.86) {
    a = palette.mid; b = palette.light; k = (t - 0.5) / 0.36;
  } else {
    a = palette.light; b = palette.glow; k = clamp01((t - 0.86) / 0.14);
  }
  COL.copy(a).lerp(b, k).multiplyScalar(variation);
  return COL;
}

function diffuse(n) {
  return Math.max(0, n.dot(LIGHT));
}

// 逐面收集顶点、颜色与绕向；geometry() 再补逐面法线给生产的阳光着色器。
class Acc {
  constructor() {
    this.pos = [];
    this.col = [];
  }
  addFace(inside, a, b, c, colorFn) {
    TMP_A.subVectors(b, a);
    TMP_B.subVectors(c, a);
    TMP_N.crossVectors(TMP_A, TMP_B);
    if (TMP_N.lengthSq() < 1e-12) return;
    TMP_C.copy(a).add(b).add(c).multiplyScalar(1 / 3);
    TMP_D.subVectors(TMP_C, inside);
    if (TMP_N.dot(TMP_D) < 0) {
      const sw = b; b = c; c = sw;
      TMP_N.negate();
    }
    TMP_N.normalize();
    const color = colorFn(TMP_N, TMP_C);
    this.pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    this.col.push(color.r, color.g, color.b, color.r, color.g, color.b, color.r, color.g, color.b);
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

// 叶团的可选壳：高档 80 面二十面球；中档 36 面圆球；低档 20 面二十面体。
// 三档沿用同一套变形、叶团数量和位置；只换壳不会动树冠轮廓或落影包络。
const LEAF_SOURCES = {
  high: new THREE.IcosahedronGeometry(1, 1).getAttribute("position"),
  mid: new THREE.SphereGeometry(1, 6, 4).toNonIndexed().getAttribute("position"),
  low: new THREE.IcosahedronGeometry(1, 0).getAttribute("position"),
};
function normalizeDetail(detail) {
  return detail === "mid" || detail === "low" ? detail : "high";
}

function leafVertex(source, index, out) {
  out.fromBufferAttribute(source, index);
  return out;
}

// 一团低面叶团：扰动半径后拉成椭圆，面法线决定明暗、逐面轻微散色。
function addLobe(acc, o) {
  const { x, y, z, rx, ry, rz, palette, seed } = o;
  const amp = o.amp == null ? 0.10 : o.amp;
  const ambient = o.ambient == null ? 0.23 : o.ambient;
  const variation = o.variation == null ? 0.10 : o.variation;
  const gradient = o.gradient == null ? 0.055 : o.gradient;
  const rot = new THREE.Euler(o.rotX || 0, o.rotY == null ? seed * 0.77 : o.rotY, o.rotZ || 0, "YXZ");
  const quat = new THREE.Quaternion().setFromEuler(rot);
  const inside = new THREE.Vector3(x, y, z);
  const lobeShift = 1 + (hash(seed * 3.37 + 1.1) - 0.5) * (o.lobeVary == null ? 0.08 : o.lobeVary);
  const source = LEAF_SOURCES[o.detail] || LEAF_SOURCES.high;
  const triCount = source.count / 3;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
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
    leafVertex(source, f * 3, a); deform(a);
    leafVertex(source, f * 3 + 1, b); deform(b);
    leafVertex(source, f * 3 + 2, c); deform(c);
    const faceSeed = seed * 131.7 + f * 5.13;
    const faceVar = 1 + (hash(faceSeed) - 0.5) * variation;
    acc.addFace(inside, a, b, c, (n, fc) => {
      const t = ambient + (1 - ambient) * Math.pow(diffuse(n), 0.86);
      paletteTone(palette, t, lobeShift * faceVar);
      if (gradient) {
        const gy = (fc.y - y) / ry;
        COL.multiplyScalar(1 + gy * gradient);
      }
      return COL;
    });
  }
}

// 沿折线放一根锥形树干/枝。ring 半径随点给，侧面逐面法线着色。
function addTube(acc, pts, sides, palette, opts = {}) {
  const n = pts.length;
  const centers = pts.map((p) => new THREE.Vector3(p.x, p.y, p.z));
  const tangents = [];
  for (let i = 0; i < n; i++) {
    const prev = centers[Math.max(0, i - 1)];
    const next = centers[Math.min(n - 1, i + 1)];
    tangents.push(new THREE.Vector3().subVectors(next, prev).normalize());
  }
  const ref = Math.abs(tangents[0].z) > 0.86 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
  const rings = [];
  for (let i = 0; i < n; i++) {
    const t = tangents[i];
    const b = new THREE.Vector3().crossVectors(t, ref).normalize();
    const nn = new THREE.Vector3().crossVectors(b, t).normalize();
    const ring = [];
    const phase = opts.twist ? i * opts.twist : 0;
    for (let j = 0; j < sides; j++) {
      const ang = phase + (j / sides) * TAU;
      ring.push(centers[i].clone().addScaledVector(b, Math.cos(ang) * pts[i].r).addScaledVector(nn, Math.sin(ang) * pts[i].r));
    }
    rings.push(ring);
  }
  const ambient = opts.ambient == null ? 0.25 : opts.ambient;
  const mottle = palette.earth || null;
  const seed = opts.seed || 3.17;
  const variation = opts.variation == null ? 0.11 : opts.variation;
  for (let i = 0; i < n - 1; i++) {
    const inside = new THREE.Vector3().addVectors(centers[i], centers[i + 1]).multiplyScalar(0.5);
    for (let j = 0; j < sides; j++) {
      const j2 = (j + 1) % sides;
      const a = rings[i][j], b = rings[i][j2], c = rings[i + 1][j2], d = rings[i + 1][j];
      const faceSeedA = seed + i * 37.7 + j * 11.3;
      const faceSeedB = faceSeedA + 5.71;
      acc.addFace(inside, a, b, d, (nrm) => {
        const varA = 1 + (hash(faceSeedA) - 0.5) * variation;
        if (mottle) {
          const pick = mottle[Math.floor(hash(faceSeedA * 0.91 + 4.2) * mottle.length) % mottle.length];
          COL.copy(pick).multiplyScalar((0.76 + 0.42 * Math.pow(diffuse(nrm), 0.8)) * varA);
          return COL;
        }
        const t = ambient + (1 - ambient) * Math.pow(diffuse(nrm), 0.82);
        return paletteTone(palette, t, varA);
      });
      acc.addFace(inside, b, c, d, (nrm) => {
        const varB = 1 + (hash(faceSeedB) - 0.5) * variation;
        if (mottle) {
          const pick = mottle[Math.floor(hash(faceSeedB * 0.93 + 7.1) * mottle.length) % mottle.length];
          COL.copy(pick).multiplyScalar((0.76 + 0.42 * Math.pow(diffuse(nrm), 0.8)) * varB);
          return COL;
        }
        const t = ambient + (1 - ambient) * Math.pow(diffuse(nrm), 0.82);
        return paletteTone(palette, t, varB);
      });
    }
  }
  // 两端封口（顶口常藏进叶团，底口藏在根盘里；补上避免偶见空洞）。
  const capColor = (nrm) => {
    const t = ambient + (1 - ambient) * Math.pow(diffuse(nrm), 0.82);
    return paletteTone(palette, Math.max(0.05, t * 0.72), 0.98);
  };
  for (const end of [0, n - 1]) {
    const dir = end === 0 ? tangents[0] : tangents[n - 1];
    const inside = centers[end].clone().addScaledVector(dir, end === 0 ? 0.12 : -0.12);
    const ctr = centers[end].clone().addScaledVector(dir, end === 0 ? -0.015 : 0.015);
    for (let j = 0; j < sides; j++) {
      const a = rings[end][j], b = rings[end][(j + 1) % sides];
      acc.addFace(inside, a, b, ctr, (nrm) => capColor(nrm));
    }
  }
}

const PLANE_TRUNK = [
  { x: 0.12, y: -0.05, z: 0.03, r: 0.36 },
  { x: 0.04, y: 0.28, z: 0.02, r: 0.25 },
  { x: -0.03, y: 0.96, z: 0.02, r: 0.225 },
  { x: 0.02, y: 1.66, z: 0.01, r: 0.20 },
  { x: 0.10, y: 2.32, z: 0.0, r: 0.174 },
  { x: 0.14, y: 2.82, z: -0.02, r: 0.14 },
];
const PLANE_LIMBS = [
  { pts: [[0.07, 2.34, 0.02, 0.13], [-0.32, 2.98, 0.08, 0.112], [-0.92, 3.52, 0.12, 0.085], [-1.68, 4.04, 0.10, 0.052], [-2.05, 4.22, 0.10, 0.024]], seed: 11.3 },
  { pts: [[0.13, 2.38, -0.01, 0.13], [0.62, 3.02, -0.06, 0.108], [1.24, 3.56, -0.10, 0.082], [1.86, 4.04, -0.06, 0.05], [2.17, 4.26, -0.04, 0.022]], seed: 19.7 },
  { pts: [[0.12, 2.44, -0.01, 0.112], [0.24, 3.28, -0.28, 0.088], [0.42, 4.04, -0.6, 0.06], [0.64, 4.52, -0.86, 0.036], [0.74, 4.76, -0.98, 0.018]], seed: 27.1 },
  { pts: [[0.11, 2.48, 0.02, 0.102], [0.11, 3.18, 0.44, 0.078], [-0.10, 3.88, 0.84, 0.052], [-0.31, 4.32, 1.02, 0.03], [-0.42, 4.56, 1.10, 0.016]], seed: 33.8 },
  { pts: [[0.13, 2.58, -0.01, 0.104], [0.08, 3.42, 0.02, 0.078], [0.0, 4.24, 0.08, 0.052], [-0.06, 4.94, 0.08, 0.025], [-0.08, 5.22, 0.08, 0.012]], seed: 41.2 },
];
const PLANE_LOBES = [
  { x: -1.88, y: 4.26, z: 0.12, rx: 1.10, ry: 0.70, rz: 1.02, seed: 3.1 },
  { x: -1.20, y: 4.70, z: 0.08, rx: 1.31, ry: 0.86, rz: 1.16, seed: 8.7 },
  { x: 1.93, y: 4.40, z: -0.02, rx: 1.12, ry: 0.72, rz: 1.06, seed: 15.2 },
  { x: 1.18, y: 4.78, z: -0.08, rx: 1.34, ry: 0.88, rz: 1.18, seed: 21.9 },
  { x: -0.22, y: 4.60, z: 0.90, rx: 1.30, ry: 0.75, rz: 1.02, seed: 28.4 },
  { x: 0.24, y: 4.74, z: -0.88, rx: 1.34, ry: 0.80, rz: 1.00, seed: 35.6 },
  { x: -0.45, y: 5.43, z: 0.14, rx: 1.12, ry: 0.86, rz: 0.98, seed: 42.3 },
  { x: 0.62, y: 5.40, z: -0.05, rx: 1.16, ry: 0.84, rz: 1.00, seed: 49.8 },
];

const PINE_TRUNK = [
  { x: 0.10, y: -0.05, z: 0.02, r: 0.32 },
  { x: 0.14, y: 0.36, z: 0.03, r: 0.215 },
  { x: 0.14, y: 1.02, z: 0.04, r: 0.175 },
  { x: -0.22, y: 1.76, z: 0.05, r: 0.146 },
  { x: 0.18, y: 2.48, z: 0.02, r: 0.12 },
  { x: -0.02, y: 3.22, z: 0.0, r: 0.096 },
  { x: 0.27, y: 3.98, z: -0.03, r: 0.076 },
  { x: 0.12, y: 4.62, z: 0.0, r: 0.053 },
  { x: 0.10, y: 5.22, z: 0.02, r: 0.027 },
];
const PINE_BRANCHES = [
  { pts: [[-0.10, 1.95, 0.04, 0.082], [-0.62, 2.34, 0.10, 0.063], [-1.18, 2.48, 0.14, 0.044], [-1.55, 2.55, 0.14, 0.026]], seed: 7.1 },
  { pts: [[0.14, 2.55, 0.01, 0.077], [0.72, 2.91, -0.07, 0.06], [1.16, 3.07, -0.11, 0.041], [1.38, 3.12, -0.12, 0.024]], seed: 13.4 },
  { pts: [[-0.03, 3.35, 0.0, 0.066], [-0.48, 3.66, -0.04, 0.051], [-0.82, 3.82, -0.04, 0.035], [-1.02, 3.88, -0.04, 0.021]], seed: 19.7 },
  { pts: [[0.25, 4.05, -0.02, 0.053], [0.52, 4.31, 0.02, 0.04], [0.70, 4.45, 0.05, 0.028], [0.80, 4.50, 0.06, 0.018]], seed: 26.3 },
];
const PINE_PADS = [
  { x: -1.42, y: 2.78, z: 0.14, w: 2.05, d: 1.35, t: 0.34, seed: 3.4 },
  { x: 1.25, y: 3.35, z: -0.12, w: 1.90, d: 1.28, t: 0.33, seed: 9.7 },
  { x: -0.98, y: 4.10, z: -0.04, w: 1.78, d: 1.20, t: 0.31, seed: 16.2 },
  { x: 0.78, y: 4.72, z: 0.06, w: 1.50, d: 1.05, t: 0.29, seed: 22.8 },
  { x: 0.10, y: 5.42, z: 0.02, w: 1.62, d: 1.15, t: 0.36, seed: 29.1 },
];

// 中档与高档同干、同枝；低档只收窄圆管的边数（干 5 边，悬铃木枝 4 边，松枝 3 边），不删枝、不删叶团。
const TUBE_SIDES = {
  high: { trunk: 8, limb: 6, branch: 6 },
  mid: { trunk: 8, limb: 6, branch: 6 },
  low: { trunk: 5, limb: 4, branch: 3 },
};

// 悬铃木：宽伞形树冠，斑驳浅干，三叉主枝撑开。
function buildPlane(detail) {
  const acc = new Acc();
  const sides = TUBE_SIDES[detail];
  addTube(acc, PLANE_TRUNK, sides.trunk, P.planeBark, { seed: 5.3, ambient: 0.2, variation: 0.07, twist: 0.12 });
  for (const limb of PLANE_LIMBS) {
    addTube(acc, limb.pts.map(([x, y, z, r]) => ({ x, y, z, r })), sides.limb, P.planeBark, { seed: limb.seed, ambient: 0.2, variation: 0.08 });
  }
  for (const l of PLANE_LOBES) addLobe(acc, { ...l, detail, palette: P.planeLeaf, amp: 0.115, ambient: 0.22, variation: 0.11 });
  return acc.geometry();
}

// 造型松：S 弯深色干，五层横向云片，露出枝骨。
function buildPine(detail) {
  const acc = new Acc();
  const sides = TUBE_SIDES[detail];
  addTube(acc, PINE_TRUNK, sides.trunk, P.pineBark, { seed: 6.8, ambient: 0.24, variation: 0.13, twist: 0.15 });
  for (const b of PINE_BRANCHES) {
    addTube(acc, b.pts.map(([x, y, z, r]) => ({ x, y, z, r })), sides.branch, P.pineBark, { seed: b.seed, ambient: 0.24, variation: 0.12 });
  }
  for (const pad of PINE_PADS) {
    const { x, y, z, w, d, t, seed } = pad;
    addLobe(acc, { x, y, z, rx: w * 0.38, ry: t, rz: d * 0.48, detail, palette: P.pineLeaf, seed, amp: 0.12, ambient: 0.21, variation: 0.11, gradient: 0.07, lobeVary: 0.10 });
    addLobe(acc, { x: x - w * 0.25, y: y - t * 0.10, z: z + d * 0.14, rx: w * 0.27, ry: t * 0.80, rz: d * 0.29, detail, palette: P.pineLeaf, seed: seed + 3.7, amp: 0.13, ambient: 0.21, variation: 0.11, gradient: 0.07, lobeVary: 0.10 });
    addLobe(acc, { x: x + w * 0.26, y: y - t * 0.05, z: z - d * 0.13, rx: w * 0.28, ry: t * 0.84, rz: d * 0.30, detail, palette: P.pineLeaf, seed: seed + 7.3, amp: 0.13, ambient: 0.21, variation: 0.11, gradient: 0.07, lobeVary: 0.10 });
  }
  return acc.geometry();
}

const BUILDERS = { plane: buildPlane, pine: buildPine };
const GEOMETRY = {};

export function treeKind(item) {
  return item && item.species === "pine" ? "pine" : "plane";
}

// detail 传画质档位；未知值回落到高档，原有调用不传时仍得到原几何。
export function treeGeometry(species, detail = "high") {
  const id = BUILDERS[species] ? species : "plane";
  const level = normalizeDetail(detail);
  const key = id + ":" + level;
  if (!GEOMETRY[key]) {
    const g = BUILDERS[id](level);
    g.name = "plaza-tree-" + id + (level === "high" ? "" : "-" + level);
    g.userData.treeSpecies = id;
    g.userData.treeDetail = level;
    GEOMETRY[key] = g;
  }
  return GEOMETRY[key];
}

// 逐棵的朝向与体量：同品种共用一份几何，也不排成一排克隆。
// 入口两棵松朝中轴内收，左右略不同高；其余悬铃木按位置取稳定的小幅变化。
export function treePose(species, x, z) {
  if (species === "pine") {
    const west = x < 0;
    const s = west ? 1.01 : 0.98;
    return { yaw: west ? 0.52 : -0.52, sx: s, sy: west ? 1.015 : 0.995, sz: s };
  }
  const yaw = (hash2(x, z, 2.41) - 0.5) * 2.1;
  const sx = 0.95 + hash2(x, z, 5.03) * 0.10;
  const sy = 0.97 + hash2(x, z, 8.17) * 0.06;
  return { yaw, sx, sy, sz: sx };
}

// 地面落影用的叶团/树干包络，位置和体量与树形同源。
// 松的每个云片取三团叶团的外包；悬铃木直接取八个主叶团并上主干。
const SHADOW_PARTS = {
  plane: {
    probeY: 4.72,
    lobes: PLANE_LOBES,
    trunk: { x: 0.02, z: 0.015, y0: 0.0, y1: 2.48, r0: 0.34, r1: 0.16 },
  },
  pine: {
    probeY: 4.05,
    lobes: PINE_PADS.map((p) => ({ x: p.x, y: p.y, z: p.z, rx: p.w * 0.50, ry: p.t * 1.25, rz: p.d * 0.58 })),
    trunk: { x: 0.0, z: 0.02, y0: 0.0, y1: 2.38, r0: 0.31, r1: 0.18 },
  },
};

export function treeShadowParts(species) {
  return SHADOW_PARTS[species] || SHADOW_PARTS.plane;
}
