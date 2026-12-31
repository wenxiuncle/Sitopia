// 展厅门厅电梯旁圆桌套装 · 生产几何（效果图与馆内实例共用同一份源码）。
// 纯几何模块：只依赖 three，浏览器渲染与 Node 校验共用同一份源码。
// 坐标：地面 y=0；圆桌中心在原点；两把椅子沿 X 轴对称、面向圆心。
import * as THREE from "../vendor/three.module.min.js";

export const SET_BUDGET = 2000;

export const DESIGN_SPEC = {
  table: {
    topRadius: 0.8,
    height: 0.75,
    topThickness: 0.045,
    topRadial: 28,
    pedestalRadial: 16,
    collarRadial: 14,
  },
  chair: {
    x: 1.14,
    width: 0.586,
    seatTop: 0.47,
    backTop: 0.805,
    depth: 0.56,
  },
  vase: {
    x: 0,
    y: 0.75,
    z: 0,
    height: 0.255,
    radial: 14,
  },
};

const TAU = Math.PI * 2;

/* ------------------------------------------------------------------ */
/* 通用：旋转体（自定义三角扇封口，法线解析平滑，UV 可控）           */
/* ------------------------------------------------------------------ */
function buildRevolvedGeometry(profile, radial, options = {}) {
  const { capBottom = false, capTop = false, uvMode = "cylindrical", planarRadius = 1, vScale = 1 } = options;
  const n = profile.length;
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  // 每段的外法线 (r, y)
  const segN = [];
  const segLen = [0];
  for (let j = 0; j < n - 1; j++) {
    const dr = profile[j + 1][0] - profile[j][0];
    const dy = profile[j + 1][1] - profile[j][1];
    const l = Math.hypot(dr, dy) || 1;
    segN.push([dy / l, -dr / l]);
    segLen.push(segLen[j] + l);
  }
  const totalLen = segLen[n - 1] || 1;

  const uvOf = (x, z) => [x / (2 * planarRadius) + 0.5, z / (2 * planarRadius) + 0.5];

  for (let j = 0; j < n; j++) {
    const nr = segN[Math.max(0, j - 1)][0] + segN[Math.min(n - 2, j)][0];
    const ny = segN[Math.max(0, j - 1)][1] + segN[Math.min(n - 2, j)][1];
    const nl = Math.hypot(nr, ny) || 1;
    const [r, y] = profile[j];
    for (let i = 0; i <= radial; i++) {
      const a = (i / radial) * TAU;
      const c = Math.cos(a), s = Math.sin(a);
      const x = r * c, z = r * s;
      positions.push(x, y, z);
      normals.push((nr / nl) * c, ny / nl, (nr / nl) * s);
      if (uvMode === "planar") {
        const uv = uvOf(x, z);
        uvs.push(uv[0], uv[1]);
      } else {
        uvs.push(i / radial, (segLen[j] / totalLen) * vScale);
      }
    }
  }
  for (let j = 0; j < n - 1; j++) {
    for (let i = 0; i < radial; i++) {
      const a = j * (radial + 1) + i;
      const b = (j + 1) * (radial + 1) + i;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, b, c, a, c, d);
    }
  }

  function addCap(ringProfileIndex, dir) {
    const [r, y] = profile[ringProfileIndex];
    const center = positions.length / 3;
    positions.push(0, y, 0);
    normals.push(0, dir, 0);
    if (uvMode === "planar") {
      const uv = uvOf(0, 0);
      uvs.push(uv[0], uv[1]);
    } else {
      uvs.push(0.5, 0.5);
    }
    const ringStart = positions.length / 3;
    for (let i = 0; i <= radial; i++) {
      const a = (i / radial) * TAU;
      const x = r * Math.cos(a), z = r * Math.sin(a);
      positions.push(x, y, z);
      normals.push(0, dir, 0);
      if (uvMode === "planar") {
        const uv = uvOf(x, z);
        uvs.push(uv[0], uv[1]);
      } else {
        uvs.push(0.5 + (x / (2 * r)) * 0.9, 0.5 + (z / (2 * r)) * 0.9);
      }
    }
    for (let i = 0; i < radial; i++) {
      if (dir < 0) indices.push(center, ringStart + i, ringStart + i + 1); // 朝下
      else indices.push(center, ringStart + i + 1, ringStart + i); // 朝上
    }
  }
  if (capBottom) addCap(0, -1);
  if (capTop) addCap(n - 1, 1);

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/* ------------------------------------------------------------------ */
/* 圆桌：洞石圆面 + 车旋胡桃木柱 + 黄铜束环                           */
/* ------------------------------------------------------------------ */
export function buildTableParts(spec = DESIGN_SPEC.table) {
  const T = spec.topThickness;
  const H = spec.height;

  // 桌面：底心 → 倒圆边 → 顶心。顶/底用平面三角扇，圆周用平滑解析法线。
  const topProfile = [
    [0.744, H - T],
    [0.786, H - T + 0.004],
    [0.800, H - T + 0.016],
    [0.800, H - T + 0.030],
    [0.786, H - 0.004],
    [0.744, H],
  ];
  const top = buildRevolvedGeometry(topProfile, spec.topRadial, {
    capBottom: true,
    capTop: true,
    uvMode: "planar",
    planarRadius: 0.8,
  });

  // 桌柱：外撇圆足 → 收腰 → 上肩外撇托住桌面；底心封口，顶端藏于桌面下。
  const pedestalProfile = [
    [0.244, 0.0],
    [0.262, 0.018],
    [0.256, 0.045],
    [0.226, 0.068],
    [0.192, 0.086],
    [0.118, 0.138],
    [0.072, 0.245],
    [0.055, 0.392],
    [0.058, 0.520],
    [0.078, 0.612],
    [0.118, 0.668],
    [0.176, 0.706],
  ];
  const pedestal = buildRevolvedGeometry(pedestalProfile, spec.pedestalRadial, { capBottom: true });

  // 黄铜束环：贴在上肩收腰处的一道细环，两端埋入木柱表面。
  const collarProfile = [
    [0.0645, 0.556],
    [0.0715, 0.561],
    [0.0800, 0.596],
    [0.0795, 0.603],
  ];
  const collar = buildRevolvedGeometry(collarProfile, spec.collarRadial);

  return [
    { id: "table-top", group: "圆桌", label: "洞石圆桌面", material: "travertine", geometry: top },
    { id: "table-pedestal", group: "圆桌", label: "胡桃木车旋桌柱", material: "walnut", geometry: pedestal },
    { id: "table-collar", group: "圆桌", label: "黄铜束环", material: "brass", geometry: collar },
  ];
}

/* ------------------------------------------------------------------ */
/* 单椅：弯曲木壳（外胡桃木 / 内植鞣革软包）+ 四条锥形实木腿          */
/* ------------------------------------------------------------------ */
const CHAIR_RAIL = [
  // [z, y] 从前唇 → 座面 → 过渡弯 → 靠背顶
  [0.270, 0.431],
  [0.225, 0.449],
  [0.128, 0.456],
  [0.025, 0.453],
  [-0.078, 0.446],
  [-0.165, 0.463],
  [-0.228, 0.520],
  [-0.260, 0.615],
  [-0.276, 0.710],
  [-0.287, 0.805],
];
const CHAIR_U = 8;
const CHAIR_V = 8;
const CHAIR_HALF_WIDTH = [
  0.232, 0.272, 0.290, 0.293, 0.293, 0.287, 0.278, 0.267, 0.258,
];
const CHAIR_CAMBER = [0.005, 0.013, 0.017, 0.018, 0.018, 0.022, 0.028, 0.034, 0.038];
const CHAIR_BULGE = [0.003, 0.010, 0.015, 0.017, 0.016, 0.016, 0.015, 0.012, 0.004];
const SHELL_HALF_T = 0.006; // 壳体外半厚
const CHAIR_LEGS = [
  // attach xyz, foot xyz, topRadius, bottomRadius
  { attach: [-0.196, 0.447, 0.188], foot: [-0.238, 0.0, 0.242], rt: 0.0225, rb: 0.0125 },
  { attach: [0.196, 0.447, 0.188], foot: [0.238, 0.0, 0.242], rt: 0.0225, rb: 0.0125 },
  { attach: [-0.186, 0.449, -0.116], foot: [-0.226, 0.0, -0.188], rt: 0.0225, rb: 0.0125 },
  { attach: [0.186, 0.449, -0.116], foot: [0.226, 0.0, -0.188], rt: 0.0225, rb: 0.0125 },
];

function buildChairLocalParts() {
  const curve = new THREE.CatmullRomCurve3(
    CHAIR_RAIL.map(([z, y]) => new THREE.Vector3(0, y, z)),
    false,
    "centripetal",
  );
  const pts = curve.getSpacedPoints(CHAIR_V); // V+1 行
  const rows = [];
  const arcs = [0];
  for (let j = 0; j <= CHAIR_V; j++) {
    const prev = pts[Math.max(0, j - 1)];
    const next = pts[Math.min(CHAIR_V, j + 1)];
    const t = new THREE.Vector3().subVectors(next, prev).normalize(); // (0, ty, tz)
    const N = new THREE.Vector3(0, -t.z, t.y).normalize(); // 朝向坐者 / 上方
    if (j > 0) arcs.push(arcs[j - 1] + pts[j].distanceTo(pts[j - 1]));
    rows.push({ C: pts[j].clone(), N });
  }
  const totalArc = arcs[CHAIR_V];
  // 用 y 升序保证 C 从前往后；N 已解析。

  const innerPos = [], outerPos = [], innerUV = [], outerUV = [];
  const innerIndex = [], outerIndex = [];
  const inPosOf = (j, i) => {
    const idx = (j * (CHAIR_U + 1) + i) * 3;
    return new THREE.Vector3(innerPos[idx], innerPos[idx + 1], innerPos[idx + 2]);
  };
  const outPosOf = (j, i) => {
    const idx = (j * (CHAIR_U + 1) + i) * 3;
    return new THREE.Vector3(outerPos[idx], outerPos[idx + 1], outerPos[idx + 2]);
  };
  for (let j = 0; j <= CHAIR_V; j++) {
    const { C, N } = rows[j];
    const hw = CHAIR_HALF_WIDTH[j];
    const camber = CHAIR_CAMBER[j];
    const bulge = CHAIR_BULGE[j];
    for (let i = 0; i <= CHAIR_U; i++) {
      const u = (i / CHAIR_U) * 2 - 1;
      const base = C.clone()
        .add(new THREE.Vector3(u * hw, 0, 0))
        .addScaledVector(N, camber * u * u);
      const inner = base.clone().addScaledVector(N, SHELL_HALF_T + bulge * (1 - u * u));
      const outer = base.clone().addScaledVector(N, -SHELL_HALF_T);
      innerPos.push(inner.x, inner.y, inner.z);
      outerPos.push(outer.x, outer.y, outer.z);
      innerUV.push(i / CHAIR_U, arcs[j] / totalArc);
      outerUV.push(i / CHAIR_U, arcs[j] / totalArc);
    }
  }
  for (let j = 0; j < CHAIR_V; j++) {
    for (let i = 0; i < CHAIR_U; i++) {
      const a = j * (CHAIR_U + 1) + i;
      const b = a + 1;
      const c = (j + 1) * (CHAIR_U + 1) + i + 1;
      const d = c - 1;
      // 内面朝 +N（坐者一侧）
      innerIndex.push(a, b, c, a, c, d);
      // 外面朝 -N
      outerIndex.push(a, c, b, a, d, c);
    }
  }
  function makeGrid(pos, uv, index) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
  const inner = makeGrid(innerPos, innerUV, innerIndex);
  const outer = makeGrid(outerPos, outerUV, outerIndex);

  // 周边封边：内缘 → 外缘的厚度面
  const loop = [];
  for (let i = 0; i <= CHAIR_U; i++) loop.push([0, i]);
  for (let j = 1; j <= CHAIR_V; j++) loop.push([j, CHAIR_U]);
  for (let i = CHAIR_U - 1; i >= 0; i--) loop.push([CHAIR_V, i]);
  for (let j = CHAIR_V - 1; j >= 1; j--) loop.push([j, 0]);
  const rimPos = [], rimUV = [], rimIndex = [];
  for (let k = 0; k < loop.length; k++) {
    const [j, i] = loop[k];
    const pi = inPosOf(j, i), po = outPosOf(j, i);
    rimPos.push(pi.x, pi.y, pi.z, po.x, po.y, po.z);
    const uCoord = arcs[j] / totalArc;
    if (j === 0 || j === CHAIR_V) {
      rimUV.push(i / CHAIR_U, 0.92, i / CHAIR_U, 1.0);
    } else {
      rimUV.push(uCoord, 0.92, uCoord, 1.0);
    }
  }
  const L = loop.length;
  for (let k = 0; k < L; k++) {
    const k2 = (k + 1) % L;
    const a = k * 2; // inner k
    const b = k * 2 + 1; // outer k
    const c = k2 * 2; // inner k2
    const d = k2 * 2 + 1; // outer k2
    rimIndex.push(a, b, d, a, d, c);
  }
  const rim = makeGrid(rimPos, rimUV, rimIndex);

  // 四条腿：7 边开口锥台
  const legGeos = [];
  for (const leg of CHAIR_LEGS) {
    const top = new THREE.Vector3(...leg.attach);
    const foot = new THREE.Vector3(...leg.foot);
    const axis = new THREE.Vector3().subVectors(top, foot);
    const len = axis.length();
    const g = new THREE.CylinderGeometry(leg.rt, leg.rb, len, 7, 1, true);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.clone().normalize());
    const mid = new THREE.Vector3().addVectors(top, foot).multiplyScalar(0.5);
    const m = new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(m);
    legGeos.push(g);
  }
  const legs = mergeSimple(legGeos);
  return { inner, outer, rim, legs };
}

// 合并带 position/normal/uv 的索引几何
function mergeSimple(geos) {
  const names = ["position", "normal", "uv"];
  const arrays = Object.fromEntries(names.map((n) => [n, []]));
  const indices = [];
  let offset = 0;
  for (const g of geos) {
    const gi = g.index.array;
    for (const k of gi) indices.push(k + offset);
    for (const n of names) {
      const attr = g.getAttribute(n);
      for (let i = 0; i < attr.array.length; i++) arrays[n].push(attr.array[i]);
    }
    offset += g.getAttribute("position").count;
  }
  const out = new THREE.BufferGeometry();
  for (const n of names) out.setAttribute(n, new THREE.Float32BufferAttribute(arrays[n], 3 - (n === "uv" ? 1 : 0)));
  out.setIndex(indices);
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

/* ------------------------------------------------------------------ */
/* 小花瓶：象牙白哑光炻器，梨形肚、细颈、微微外翻的唇             */
/* ------------------------------------------------------------------ */
export function buildVaseParts(spec = DESIGN_SPEC.vase) {
  const profile = [
    [0.046, 0.000],
    [0.060, 0.010],
    [0.084, 0.055],
    [0.091, 0.098],
    [0.081, 0.138],
    [0.058, 0.178],
    [0.041, 0.218],
    [0.047, 0.246],
    [0.050, 0.252],
    [0.044, 0.255],
    [0.036, 0.250],
  ];
  const body = buildRevolvedGeometry(profile, spec.radial, { capBottom: true });
  body.translate(spec.x, spec.y, spec.z);
  return [{ id: "vase-body", group: "花瓶", label: "象牙白炻器小花瓶", material: "ceramic", geometry: body, doubleSided: true }];
}

/* ------------------------------------------------------------------ */
/* 花艺：四枝微弯花茎 + 四色现代杯瓣花 + 灰绿叶片                    */
/* ------------------------------------------------------------------ */
function buildBloomGeometry() {
  const PETALS = 5;
  const pos = [], col = [], idx = [], uv = [];
  const Y = new THREE.Vector3(0, 1, 0);
  for (let k = 0; k < PETALS; k++) {
    const a = (k / PETALS) * TAU + 0.31;
    const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const tan = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
    const base = out.clone().multiplyScalar(0.010);
    const mid = out.clone().multiplyScalar(0.040).addScaledVector(Y, 0.036);
    const L = out.clone().multiplyScalar(0.032).addScaledVector(tan, -0.024).addScaledVector(Y, 0.030);
    const R = out.clone().multiplyScalar(0.032).addScaledVector(tan, 0.024).addScaledVector(Y, 0.030);
    const tip = out.clone().multiplyScalar(0.064).addScaledVector(tan, 0.004).addScaledVector(Y, 0.041);
    const vs = [
      [base, 0.62], [L, 0.84], [R, 0.84], [mid, 1.0], [tip, 1.0],
    ];
    const off = pos.length / 3;
    const petalUV = [[0.5, 0.0], [0.0, 0.52], [1.0, 0.52], [0.5, 0.56], [0.5, 1.0]];
    vs.forEach(([v, shade], n) => {
      pos.push(v.x, v.y, v.z);
      col.push(shade, shade, shade);
      uv.push(...petalUV[n]);
    });
    const [b, l, r, m, t] = [0, 1, 2, 3, 4].map((n) => n + off);
    idx.push(b, l, m, b, m, r, l, t, m, m, t, r);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

// 绿花托：每朵花一只四棱小绿萼杯（4 个三角），托住杯瓣花的底部、
// 尖端朝下包住花茎顶。底尖略低于茎端，让茎顶埋进花托里，不露接头。
function buildCalyxGeometry(bloomPos, quaternion, f) {
  const axis = new THREE.Vector3(0, 1, 0).applyQuaternion(quaternion).normalize();
  const bx = new THREE.Vector3(1, 0, 0).applyQuaternion(quaternion).normalize();
  const bz = new THREE.Vector3(0, 0, 1).applyQuaternion(quaternion).normalize();
  const apex = bloomPos.clone().addScaledVector(axis, -(0.014 + 0.0045 * f.scale));
  const rimCenter = bloomPos.clone().addScaledVector(axis, -0.0015 * f.scale);
  const rimRadius = 0.0155 * f.scale;
  const pos = [apex.x, apex.y, apex.z];
  const uv = [0.5, 0.0];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    const v = rimCenter.clone().addScaledVector(bx, Math.cos(a) * rimRadius).addScaledVector(bz, Math.sin(a) * rimRadius);
    pos.push(v.x, v.y, v.z);
    uv.push(i / 4, 1);
  }
  const idx = [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 1];
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

function buildLeafGeometry() {
  // 沿 +Z 生长，宽沿 X，脊背朝 +Y；每片 4 个三角
  const pos = [], col = [], idx = [], uv = [];
  const B = [0, 0, 0];
  const L = [-0.015, 0.002, 0.033];
  const R = [0.015, 0.002, 0.033];
  const M = [0, 0.009, 0.034];
  const T = [0, -0.005, 0.068];
  const vs = [[B, 0.72], [L, 0.86], [R, 0.86], [M, 1.0], [T, 1.0]];
  const bladeUV = [[0.5, 0.0], [0.0, 0.5], [1.0, 0.5], [0.5, 0.52], [0.5, 1.0]];
  vs.forEach(([v, shade], n) => {
    pos.push(...v);
    col.push(shade, shade, shade);
    uv.push(...bladeUV[n]);
  });
  const [b, l, r, m, t] = [0, 1, 2, 3, 4];
  idx.push(b, l, m, b, m, r, l, t, m, m, t, r);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export const FLOWER_LAYOUT = [
  { key: "red", label: "砖红", pos: [-0.066, 0.372, 0.030], axis: [-0.46, 0.86, 0.24], scale: 0.94 },
  { key: "gold", label: "姜黄", pos: [0.080, 0.326, 0.012], axis: [0.56, 0.80, 0.24], scale: 0.82 },
  { key: "ivory", label: "象牙白", pos: [0.012, 0.426, -0.046], axis: [0.06, 0.96, -0.27], scale: 0.88 },
  { key: "rose", label: "藕粉", pos: [0.030, 0.302, 0.080], axis: [0.18, 0.74, 0.65], scale: 0.76 },
];
const STEM_STARTS = [
  [-0.010, 0.196, 0.004],
  [0.010, 0.196, 0.000],
  [0.000, 0.196, -0.012],
  [0.005, 0.196, 0.014],
];
const LEAVES = [
  // attach(on stem in vase-local coords), dir, scale
  { attach: [0.042, 0.286, 0.012], dir: [0.82, 0.20, 0.40], scale: 0.95 },
  { attach: [-0.028, 0.300, 0.014], dir: [-0.88, 0.16, 0.28], scale: 1.02 },
  { attach: [0.008, 0.318, -0.022], dir: [0.28, 0.28, -0.92], scale: 0.88 },
  { attach: [0.030, 0.276, 0.048], dir: [0.36, 0.06, 0.93], scale: 0.8 },
];

export function buildFlowerParts(spec = DESIGN_SPEC.vase) {
  const parts = [];
  const origin = new THREE.Vector3(spec.x, spec.y, spec.z);
  const bloomGeo = buildBloomGeometry();

  FLOWER_LAYOUT.forEach((f, k) => {
    const start = new THREE.Vector3(...STEM_STARTS[k]).add(origin);
    const bloomPos = new THREE.Vector3(...f.pos).add(origin);
    const axis = new THREE.Vector3(...f.axis).normalize();
    // 花茎顶端略插入花托底部
    const end = bloomPos.clone().addScaledVector(axis, -0.014);
    // 中段控制点：向花头方向优雅地外弓
    const mid = new THREE.Vector3().lerpVectors(start, end, 0.58);
    const spread = new THREE.Vector3(f.pos[0], 0, f.pos[2]).multiplyScalar(0.36);
    mid.x += spread.x;
    mid.z += spread.z + (f.key === "ivory" ? -0.012 : 0.006);
    // 保证茎穿过瓶口时仍在开口内（y = 0.25 相对瓶底）
    const mouthY = 0.25 + origin.y;
    const tMouth = THREE.MathUtils.clamp((mouthY - start.y) / (mid.y - start.y), 0, 1);
    const atMouth = new THREE.Vector3().lerpVectors(start, mid, tMouth);
    const radialMouth = Math.hypot(atMouth.x - origin.x, atMouth.z - origin.z);
    if (radialMouth > 0.026) {
      // 收一点控制点，让茎在瓶口内穿过
      const k2 = 1 - (0.026 / radialMouth);
      mid.x -= (atMouth.x - origin.x) * k2;
      mid.z -= (atMouth.z - origin.z) * k2;
    }
    const curve = new THREE.CatmullRomCurve3([start, mid, end], false, "centripetal");
    const tube = new THREE.TubeGeometry(curve, 2, 0.0040, 3, false);
    tube.computeBoundingBox();
    tube.computeBoundingSphere();
    parts.push({ id: `stem-${f.key}`, group: "花艺", label: `${f.label}·花茎`, material: "stem", geometry: tube });

    // 花冠
    const g = bloomGeo.clone();
    const roll = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, k * 1.13, 0));
    const align = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
    const q = align.clone().multiply(roll);
    const m = new THREE.Matrix4().compose(bloomPos, q, new THREE.Vector3(f.scale, f.scale * 0.92, f.scale));
    g.applyMatrix4(m);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    parts.push({ id: `bloom-${f.key}`, group: "花艺", label: `${f.label}·杯瓣花`, material: `petal-${f.key}`, geometry: g, doubleSided: true, vertexColors: true });

    // 花朵与花茎之间的绿花托（独立分件，深鼠尾草绿）
    parts.push({ id: `calyx-${f.key}`, group: "花艺", label: `${f.label}·绿花托`, material: "calyx", geometry: buildCalyxGeometry(bloomPos, q, f), doubleSided: true });
  });

  // 叶片
  const leafBase = buildLeafGeometry();
  LEAVES.forEach((lf, k) => {
    const zAxis = new THREE.Vector3(...lf.dir).normalize();
    const up = new THREE.Vector3(0, 1, 0);
    const xAxis = new THREE.Vector3().crossVectors(up, zAxis).normalize();
    const yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis).normalize();
    const pos = new THREE.Vector3(...lf.attach).add(origin);
    const m = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis).setPosition(pos);
    const g = leafBase.clone();
    g.applyMatrix4(new THREE.Matrix4().makeScale(lf.scale, lf.scale, lf.scale));
    g.applyMatrix4(m);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    parts.push({ id: `leaf-${k + 1}`, group: "花艺", label: "灰绿叶片", material: "leaf", geometry: g, doubleSided: true, vertexColors: true });
  });

  // 花蕊：小花心（仅最高两朵加，5 边杯形，10 三角/朵）——由 buildFlowerParts 末尾按预算追加
  return parts;
}

/* ------------------------------------------------------------------ */
/* 组装：把局部零件摆到展厅坐标（生产 InstancedMesh 与离线效果图共用） */
/* ------------------------------------------------------------------ */
function transformGeometry(geometry, matrix) {
  const g = geometry.clone();
  g.applyMatrix4(matrix);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

export function buildLobbySetGeometries(options = {}) {
  const { friends = false } = options;
  const parts = [];

  for (const p of buildTableParts()) parts.push(p);

  const local = buildChairLocalParts();
  const chairs = [
    { key: "left", angle: Math.PI / 2, x: -DESIGN_SPEC.chair.x },
    { key: "right", angle: -Math.PI / 2, x: DESIGN_SPEC.chair.x },
  ];
  for (const c of chairs) {
    const m = new THREE.Matrix4().makeRotationY(c.angle).setPosition(c.x, 0, 0);
    parts.push({ id: `chair-${c.key}-leather`, group: "单椅", label: "植鞣革软包内面", material: "leather", geometry: transformGeometry(local.inner, m) });
    parts.push({ id: `chair-${c.key}-shell`, group: "单椅", label: "胡桃木弯壳外面与封边", material: "walnut-shell", geometry: mergeSimple([transformGeometry(local.outer, m), transformGeometry(local.rim, m)]) });
    parts.push({ id: `chair-${c.key}-legs`, group: "单椅", label: "四条锥形实木腿", material: "walnut-leg", geometry: transformGeometry(local.legs, m) });
  }

  for (const p of buildVaseParts()) parts.push(p);
  for (const p of buildFlowerParts()) parts.push(p);

  // 花蕊（可关）：追加在最后，方便在不改花瓣时单独计入预算
  if (friends) {
    // 预留接口（本轮未启用）
  }
  return parts;
}

export function geometryTriangles(geometry) {
  if (geometry.index) return geometry.index.count / 3;
  return geometry.getAttribute("position").count / 3;
}

export function summarizeParts(parts) {
  const byGroup = {};
  const byMaterial = {};
  const list = [];
  let total = 0;
  for (const p of parts) {
    const tris = geometryTriangles(p.geometry);
    const verts = p.geometry.getAttribute("position").count;
    total += tris;
    byGroup[p.group] = (byGroup[p.group] || 0) + tris;
    byMaterial[p.material] = (byMaterial[p.material] || 0) + tris;
    list.push({ id: p.id, group: p.group, label: p.label, material: p.material, triangles: tris, vertices: verts });
  }
  return { total, withinBudget: total <= SET_BUDGET, remaining: SET_BUDGET - total, byGroup, byMaterial, list };
}
