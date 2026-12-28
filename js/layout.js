// 广场朝南，建筑沿 -Z 深入，楼层沿 Y 叠上去。
// 碰撞墙和画框共用这一份盒子。dress 里的格栅、玻璃、台阶、栏杆不进 walls。
// blocks 只挡人，不画出来（玻璃门对面、观景栏杆的实体）。

export const PLAYER_RADIUS = 0.34;
export const EYE = 1.62;
export const WALL_H = 5.05;
export const WALL_T = 0.4;
export const STORY = 5.4;
export const FLOOR_TILT = -Math.PI / 2;
export const CEIL_TILT = Math.PI / 2;
// 画芯宽 1.65 米，高按 3.7:1.8。画框四边离画芯 6 厘米。
export const FRAME_MARGIN = 0.06;
const PICTURE_RATIO = 3.7 / 1.8;
const coreW = 1.65;
const coreH = coreW / PICTURE_RATIO;
export const FRAME = {
  w: coreW + FRAME_MARGIN * 2,
  h: coreH + FRAME_MARGIN * 2,
  d: 0.06,
};
// 画框背面离结构墙面的空隙。北墙内衬还要再凸出 8 毫米，留 2 厘米才不和衬皮贴在同一张面上。
export const FRAME_WALL_GAP = 0.02;
export const PLAZA = { minX: -42, maxX: 42, minZ: 4.4, maxZ: 46 };
const PLAZA_PATH_Z0 = 5.2;
const PLAZA_PATH_Z1 = PLAZA.maxZ - 2.4;
export const PLAZA_CROSS_Z = (PLAZA_PATH_Z0 + PLAZA_PATH_Z1) / 2;
export const PLAZA_PATH = { z0: PLAZA_PATH_Z0, z1: PLAZA_PATH_Z1 };
// 广场花坛（典藏花坛·野境版）的占地：几何在 plaza-flowers.js，这里只给摆放/碰撞/落影用。
export const PLAZA_FLOWER = { w: 3.08, d: 1.32, h: 1.14 };

const ROWS = 3;
const PITCH_X = 2.2;
const MARGIN = 0.5;
const ROW_GAP = 0.36;
const ROW_BASE = 0.82;
export const INNER = 18;
export const DOOR = 2.2;
export const DOOR_H = 2.88;
const DOOR_D = 0.06;
const DOOR_GAP = 0.002;
const DOOR_SENSE = 4;
export const SOUTH = 4;
// 自动门在南墙厚度正中，只沿 X 滑进两侧墙槽。靠室内另做门框会和内墙贴在同一张面上。
const DOOR_Z = SOUTH + WALL_T / 2;
const FOYER = 14;
export const HALL_A = SOUTH - FOYER;
const BAY = 12;
export const HALL_B = HALL_A - BAY;
export const NORTH = HALL_B - BAY;
// 趣站放映厅叠在展品楼层之上，并且不低于这一层（0 起算）。展品再往上加时，艺术厅跟着上移。
const ART_HOME = 14;
const ART_NAME = "趣站放映厅";
// 观影台踏步。groundAt 来读。只在 buildMuseum 里写入。
let artSurfaces = null;

// 艺术厅内墙和厅内顶。天棚贴在这道顶的下面。
function artWallTopAt(floor) {
  return floor * STORY + WALL_H * 3 - 0.02;
}

// 15 层原有立面收到这里。再往上两层是外墙，不把厅内墙皮算进去。
function artFaceTop(floor) {
  return (floor + 1) * STORY;
}

// 两层深红外墙的顶。15 层再加这两层，外观是 17 层。
function artCrownTop(floor) {
  return (floor + 3) * STORY;
}

// 一楼进门后的两根柱。内侧夹出的走廊是接待机器人的东西范围。
const COL_IN = 8.2;
const COL_OUT = 8.95;
const COL_Z0 = -3.55;
const COL_Z1 = -2.8;
const COL_EXT = 8.04;
// 门口自然光照到哪里由衰减曲线决定，没有固定的北界；原先以第一道墙与柱列中点为界的北界已取消。
// 南北从南墙内侧面到进门后第一道墙朝门厅的那一面。人走不到墙外面。
export const RECEPTION = {
  minX: -COL_IN,
  maxX: COL_IN,
  minZ: HALL_A + WALL_T / 2,
  maxZ: SOUTH,
};

export function receptionHome() {
  return {
    x: (RECEPTION.minX + RECEPTION.maxX) / 2,
    z: (RECEPTION.minZ + RECEPTION.maxZ) / 2,
    yaw: Math.PI,
  };
}

export function receptionObstacles() {
  const z = (COL_Z0 + COL_Z1) / 2;
  const r = 0.16;
  const xs = [COL_EXT, -COL_EXT];
  const out = [];
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i];
    out.push({ minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r });
  }
  return out;
}

const HALF = STORY / 2;
// 天花上的楼梯孔用这个外扩，孔边不留一圈楼板。
const CEIL_STAIR_PAD = 0.05;
export const STAIR_LAMP_R = 0.48;
export const STAIR_LAMP_H = 0.036;
const STAIR_STEPS = 16;
const TREAD = 0.32;
const RISER = HALF / STAIR_STEPS;
const RUN = STAIR_STEPS * TREAD;
const FLIGHT_W = 2.8;
const STAIR_INSET = 0.05;
// 贴着东南墙角的 L 形：进门后向东上第一跑，墙角左转向北上到上一层。
const LAND_X1 = INNER - STAIR_INSET;
const LAND_Z1 = SOUTH - STAIR_INSET;
const LAND_X0 = LAND_X1 - FLIGHT_W;
const LAND_Z0 = LAND_Z1 - FLIGHT_W;
const F1_X1 = LAND_X0;
const F1_X0 = F1_X1 - RUN;
const F1_Z0 = LAND_Z0;
const F1_Z1 = LAND_Z1;
const F2_X0 = LAND_X0;
const F2_X1 = LAND_X1;
const F2_Z1 = LAND_Z0;
const F2_Z0 = F2_Z1 - RUN;
// 东南内角：东墙内衬内侧和南墙内衬内侧。井的范围包住这两面整高墙，楼层交界的光只在这里滤开。
// 井口这四条边是露在外面的天棚和楼板侧面。靠墙的两边埋进墙里，不在这里。
export const STAIR_LIGHT = {
  minX: F1_X0 - 0.3,
  maxX: INNER + 0.5,
  minZ: F2_Z0 - 0.3,
  maxZ: SOUTH + 0.2,
  cornerX: INNER - 0.05,
  cornerZ: SOUTH - 0.052,
  rim: 0.3,
  lipX0: F1_X0,
  lipX1: LAND_X0,
  lipZ: LAND_Z0,
  runX: LAND_X0,
  runZ0: F2_Z0,
  runZ1: LAND_Z0,
  endX0: LAND_X0,
  endX1: LAND_X1,
  endZ: F2_Z0,
  westX: F1_X0,
  westZ0: LAND_Z0,
  westZ1: LAND_Z1,
  // 天花和楼板挖掉的那一圈。朝下的踏步底在洞里，天棚在洞外。
  holeX0: F1_X0 + 0.12 - CEIL_STAIR_PAD,
  holeX1: LAND_X0 - CEIL_STAIR_PAD,
  holeEast: INNER + 0.2,
  holeNorth: F2_Z0 - CEIL_STAIR_PAD,
  holeLip: LAND_Z0 - CEIL_STAIR_PAD,
  holeSouth: SOUTH + 0.2,
};

// 半圆直径贴在南墙外侧，圆心在大门中线上，弧朝广场（+Z）。
const DECK_R = 5.2;
const DECK_CZ = SOUTH + WALL_T;

const LIFT_W = 3.5;
const LIFT_D = 2.5;
const LIFT_DOOR = 1.8;
const LIFT_WIN = 2.4;
const LIFT_CAB = 4;
const LIFT_CZ = (HALL_A + SOUTH) / 2;
// 后墙与正门同厚。轿厢深 2.5，从这面墙的内侧起算，不把墙厚算进轿厢。
const LIFT_REAR = -INNER - WALL_T;
const LIFT_INNER = -INNER;
const LIFT_DOOR_X = LIFT_INNER + LIFT_D;
const LIFT_Z0 = LIFT_CZ - LIFT_W / 2;
const LIFT_Z1 = LIFT_CZ + LIFT_W / 2;

// 十人轿厢：沿墙宽 3.5、进深 2.5，内顶 4。门净宽仍是 1.8。后窗比门宽一截。
export const LIFT = {
  capacity: 10,
  carW: LIFT_W,
  carD: LIFT_D,
  doorW: LIFT_DOOR,
  winW: LIFT_WIN,
  cabH: LIFT_CAB,
  cz: LIFT_CZ,
  z0: LIFT_Z0,
  z1: LIFT_Z1,
  xRear: LIFT_REAR,
  xInner: LIFT_INNER,
  xDoor: LIFT_DOOR_X,
  cx: (LIFT_INNER + LIFT_DOOR_X) / 2,
};

export const HALLS = [
  { id: "qianqi", cat: 6, name: "千奇百怪", color: "#e4cbb8" },
  { id: "qingsong", cat: 369, name: "轻松好玩", color: "#c9d7b8" },
  { id: "online", cat: 3, name: "在线应用", color: "#b7cfe0" },
  { id: "gongyi", cat: 370, name: "公益宣传", color: "#e3c3c8" },
];

export const ASSIGN_IDS = ["qianqi", "qingsong", "online", "gongyi"];
// 进门第一面墙左右各约 18 幅。置顶只占这一面。
export const PIN_CAP = 36;

export function cleanArrange(arrange) {
  const halls = [];
  const seen = new Set();
  const raw = arrange && Array.isArray(arrange.halls) ? arrange.halls : [];
  for (let i = 0; i < raw.length; i++) {
    const id = String(raw[i] || "");
    if (seen.has(id)) continue;
    let known = false;
    for (let h = 0; h < HALLS.length; h++) if (HALLS[h].id === id) known = true;
    if (!known) continue;
    seen.add(id);
    halls.push(id);
  }
  for (let i = 0; i < HALLS.length; i++) {
    if (!seen.has(HALLS[i].id)) halls.push(HALLS[i].id);
  }
  const order = arrange && arrange.order === "old" ? "old" : "new";
  const pins = [];
  const pinSeen = new Set();
  const rawPins = arrange && Array.isArray(arrange.pins) ? arrange.pins : [];
  for (let i = 0; i < rawPins.length && pins.length < PIN_CAP; i++) {
    const id = Math.floor(Number(rawPins[i]));
    if (!Number.isFinite(id) || id < 1 || id > 1e8 || pinSeen.has(id)) continue;
    pinSeen.add(id);
    pins.push(id);
  }
  return { halls, order, pins };
}

const FRAME_PAPER = "#f7f5f2";

function overlapsY(wall, footY) {
  const y0 = footY == null ? 0 : footY;
  const y1 = y0 + 1.75;
  const base = wall.base || 0;
  const top = base + (wall.h == null ? WALL_H : wall.h);
  if (top <= y0 + 0.08 || base >= y1 - 0.02) return false;
  return true;
}

export function blocked(x, z, radius, walls, footY) {
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    if (!overlapsY(w, footY)) continue;
    if (x > w.minX - radius && x < w.maxX + radius && z > w.minZ - radius && z < w.maxZ + radius) return true;
  }
  return false;
}

function releaseOverlap(x, z, radius, walls, footY) {
  if (!blocked(x, z, radius, walls, footY)) return { x, z };
  const dirs = [
    [0, -1], [0, 1], [-1, 0], [1, 0],
    [-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7],
  ];
  for (let i = 1; i <= 8; i++) {
    const dist = i * 0.08;
    for (let d = 0; d < dirs.length; d++) {
      const nx = x + dirs[d][0] * dist;
      const nz = z + dirs[d][1] * dist;
      if (!blocked(nx, nz, radius, walls, footY)) return { x: nx, z: nz };
    }
  }
  return { x, z };
}

export function movePlayer(x, z, dx, dz, radius, walls, footY) {
  const freed = releaseOverlap(x, z, radius, walls, footY);
  x = freed.x;
  z = freed.z;
  const nx = x + dx;
  if (!blocked(nx, z, radius, walls, footY)) x = nx;
  const nz = z + dz;
  if (!blocked(x, nz, radius, walls, footY)) z = nz;
  return { x, z };
}

// 从脚下走到观影台座位北侧。只在点座位或按 F 时走一次，不进每帧。
// 格子沿着当前脚面爬楼梯，高度差过大或撞上沙发就不连。
export function routeArtSeat(built, x0, z0, y0, x1, z1, y1) {
  const art = built && built.art;
  const stand = art && art.stand;
  const span = stand && stand.span;
  const inner = art && art.inner;
  if (!span || !inner || !built.walls) return null;
  const floors = built.floors;
  const yLo = Math.min(y0, y1, span.base) - 0.5;
  const yHi = Math.max(y0, y1, span.deckY) + 2.4;
  const bin = 1.4;
  const bins = new Map();
  const all = built.walls;
  let minX = Math.min(x0, x1, span.west0) - 1.4;
  let maxX = Math.max(x0, x1, span.east1) + 1.4;
  let minZ = Math.min(z0, z1, span.zApproachN) - 1.4;
  let maxZ = Math.max(z0, z1, span.zCanopyS, z0) + 1.2;
  if (minX < inner.x0 - 0.6) minX = inner.x0 - 0.6;
  if (maxX > inner.x1 + 0.6) maxX = inner.x1 + 0.6;
  if (minZ < inner.z0 - 0.6) minZ = inner.z0 - 0.6;
  const southCap = Math.max(inner.z1 + 0.4, z0 + 0.8);
  if (maxZ > southCap) maxZ = southCap;
  // 第三排平台两侧栏杆之间的空档比一格窄。相位若跟着玩家走，格子就会偏出空档，这一排走不上去。
  // 把这一排平台中线钉成一行格子的中心。
  const cell = 0.46;
  const mouthZ = span.zTier0 + 2 * span.tierD + span.walkD * 0.5;
  const zShift = ((mouthZ - minZ) % cell + cell) % cell;
  if (zShift > 1e-6) minZ -= cell - zShift;
  for (let i = 0; i < all.length; i++) {
    const w = all[i];
    const base = w.base || 0;
    const top = base + (w.h == null ? WALL_H : w.h);
    if (top < yLo || base > yHi) continue;
    if (w.maxX < minX - 1 || w.minX > maxX + 1 || w.maxZ < minZ - 1 || w.minZ > maxZ + 1) continue;
    const ix0 = Math.floor(w.minX / bin);
    const ix1 = Math.floor(w.maxX / bin);
    const iz0 = Math.floor(w.minZ / bin);
    const iz1 = Math.floor(w.maxZ / bin);
    for (let ix = ix0; ix <= ix1; ix++) {
      for (let iz = iz0; iz <= iz1; iz++) {
        const key = ix + iz * 4096;
        let list = bins.get(key);
        if (!list) {
          list = [];
          bins.set(key, list);
        }
        list.push(w);
      }
    }
  }
  function blockedAt(x, z, footY) {
    const radius = PLAYER_RADIUS + 0.1;
    const ix0 = Math.floor((x - radius) / bin);
    const ix1 = Math.floor((x + radius) / bin);
    const iz0 = Math.floor((z - radius) / bin);
    const iz1 = Math.floor((z + radius) / bin);
    const y0 = footY;
    const y1 = footY + 1.75;
    for (let ix = ix0; ix <= ix1; ix++) {
      for (let iz = iz0; iz <= iz1; iz++) {
        const list = bins.get(ix + iz * 4096);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const w = list[i];
          const base = w.base || 0;
          const top = base + (w.h == null ? WALL_H : w.h);
          if (top <= y0 + 0.08 || base >= y1 - 0.02) continue;
          if (x > w.minX - radius && x < w.maxX + radius && z > w.minZ - radius && z < w.maxZ + radius) return true;
        }
      }
    }
    return false;
  }
  const nx = Math.ceil((maxX - minX) / cell);
  const nz = Math.ceil((maxZ - minZ) / cell);
  if (nx < 2 || nz < 2 || nx * nz > 24000) return null;
  const count = nx * nz;
  const height = new Float32Array(count);
  const stepCost = new Float32Array(count);
  const parent = new Int32Array(count);
  height.fill(NaN);
  stepCost.fill(Infinity);
  parent.fill(-1);
  function at(ix, iz) {
    return iz * nx + ix;
  }
  function footOf(x, z, hint) {
    let g = groundAt(x, z, hint, floors);
    if (g == null) g = groundAt(x, z, hint + 0.95, floors);
    if (g == null) g = groundAt(x, z, hint - 0.95, floors);
    if (g == null || Math.abs(g - hint) > 0.62) return null;
    if (blockedAt(x, z, g)) return null;
    return g;
  }
  function cellOf(x, z) {
    let ix = Math.round((x - minX) / cell);
    let iz = Math.round((z - minZ) / cell);
    if (ix < 0) ix = 0;
    else if (ix >= nx) ix = nx - 1;
    if (iz < 0) iz = 0;
    else if (iz >= nz) iz = nz - 1;
    return at(ix, iz);
  }
  const start = cellOf(x0, z0);
  let goal = cellOf(x1, z1);
  const startY = footOf(x0, z0, y0);
  const goalY = footOf(x1, z1, y1);
  if (startY == null || goalY == null) return null;
  if (Math.hypot(x1 - x0, z1 - z0) < 0.16 && Math.abs(goalY - startY) < 0.35) return [];
  // 格子中心可能落进沙发。改停在能直视落点的最近空格，路径末尾再补精确落点。
  {
    const gix = goal % nx;
    const giz = (goal / nx) | 0;
    if (footOf(minX + gix * cell, minZ + giz * cell, goalY) == null) {
      let best = -1;
      let bestD = Infinity;
      for (let dz = -3; dz <= 3; dz++) {
        for (let dx = -3; dx <= 3; dx++) {
          if (!dx && !dz) continue;
          const ix = gix + dx;
          const iz = giz + dz;
          if (ix < 0 || iz < 0 || ix >= nx || iz >= nz) continue;
          const x = minX + ix * cell;
          const z = minZ + iz * cell;
          const g = footOf(x, z, goalY);
          if (g == null) continue;
          const dist = Math.hypot(x1 - x, z1 - z);
          if (dist > 1.15) continue;
          const steps = Math.max(1, Math.ceil(dist / 0.16));
          let y = g;
          let clear = true;
          for (let s = 1; s < steps; s++) {
            const t = s / steps;
            const hit = footOf(x + (x1 - x) * t, z + (z1 - z) * t, y);
            if (hit == null) {
              clear = false;
              break;
            }
            y = hit;
          }
          if (!clear || dist >= bestD) continue;
          bestD = dist;
          best = at(ix, iz);
        }
      }
      if (best < 0) return null;
      goal = best;
    }
  }
  height[start] = startY;
  stepCost[start] = 0;
  const heap = [{ id: start, g: 0, f: Math.hypot(x0 - x1, z0 - z1) }];
  function heapUp(i) {
    const node = heap[i];
    const s = node.f;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p].f <= s) break;
      heap[i] = heap[p];
      i = p;
    }
    heap[i] = node;
  }
  function heapDown(i) {
    const node = heap[i];
    const s = node.f;
    const n = heap.length;
    for (;;) {
      let c = i * 2 + 1;
      if (c >= n) break;
      if (c + 1 < n && heap[c + 1].f < heap[c].f) c += 1;
      if (heap[c].f >= s) break;
      heap[i] = heap[c];
      i = c;
    }
    heap[i] = node;
  }
  function push(id, g, f) {
    heap.push({ id, g, f });
    heapUp(heap.length - 1);
  }
  function pop() {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length && last !== top) {
      heap[0] = last;
      heapDown(0);
    }
    return top;
  }
  const closed = new Uint8Array(count);
  const dirs = [
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [1, 1], [1, -1], [-1, 1], [-1, -1],
  ];
  let guard = 0;
  let found = false;
  while (heap.length && guard < 16000) {
    guard += 1;
    const node = pop();
    const cur = node.id;
    if (closed[cur] || node.g > stepCost[cur] + 1e-4) continue;
    closed[cur] = 1;
    if (cur === goal) {
      found = true;
      break;
    }
    const ix = cur % nx;
    const iz = (cur / nx) | 0;
    const cy = height[cur];
    for (let d = 0; d < 8; d++) {
      const sx = dirs[d][0];
      const sz = dirs[d][1];
      const jx = ix + sx;
      const jz = iz + sz;
      if (jx < 0 || jz < 0 || jx >= nx || jz >= nz) continue;
      const id = at(jx, jz);
      if (closed[id]) continue;
      const x = minX + jx * cell;
      const z = minZ + jz * cell;
      const g = footOf(x, z, cy);
      if (g == null) continue;
      if (sx !== 0 && sz !== 0) {
        const sideA = footOf(minX + (ix + sx) * cell, minZ + iz * cell, cy);
        const sideB = footOf(minX + ix * cell, minZ + (iz + sz) * cell, cy);
        if (sideA == null || sideB == null) continue;
      }
      const step = cell * Math.hypot(sx, sz) + Math.abs(g - cy) * 0.35;
      const next = stepCost[cur] + step;
      if (next >= stepCost[id]) continue;
      height[id] = g;
      stepCost[id] = next;
      parent[id] = cur;
      push(id, next, next + Math.hypot(x - x1, z - z1));
    }
  }
  if (!found) return null;
  const chain = [];
  for (let id = goal; id >= 0; id = parent[id]) {
    const ix = id % nx;
    const iz = (id / nx) | 0;
    chain.push({ x: minX + ix * cell, z: minZ + iz * cell, y: height[id] });
    if (id === start) break;
    if (chain.length > count) return null;
  }
  chain.reverse();
  if (!chain.length) return null;
  chain[0] = { x: x0, z: z0, y: startY };
  chain.push({ x: x1, z: z1, y: goalY });
  function sees(a, b) {
    const dist = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(1, Math.ceil(dist / 0.16));
    let y = a.y;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      const g = footOf(x, z, y);
      if (g == null) return false;
      y = g;
    }
    return true;
  }
  const pulled = [chain[0]];
  let anchor = 0;
  for (let i = 1; i < chain.length; i++) {
    const last = i === chain.length - 1;
    if (!last && sees(chain[anchor], chain[i + 1])) continue;
    pulled.push(chain[i]);
    anchor = i;
  }
  if (pulled.length < 2) return [];
  return pulled;
}

const SOLE_SKIN = 0.012;

function soleClears(x, z, sole, floors, walls) {
  const land = groundAt(x, z, sole, floors, walls);
  if (land == null) return true;
  return land <= sole + SOLE_SKIN;
}

// 从高处跳下时，落点上的沙发和茶几也要挡住。起跳那一层的台面本身不挡，否则人过不了踏步沿。
// 脚已经高过物体顶面时只是在它上方掠过，不该被它挡住；等脚落低到这个高度，才按侧面碰撞拦。
function blocksLanding(x, z, radius, walls, landY, takeoffY, sole) {
  const y0 = landY;
  const y1 = landY + 1.75;
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    const base = w.base || 0;
    const top = base + (w.h == null ? WALL_H : w.h);
    if (Math.abs(top - takeoffY) <= 0.03) continue;
    if (top <= sole + 0.08) continue;
    if (base < landY - 0.2) continue;
    if (top <= y0 + 0.08 || base >= y1 - 0.02) continue;
    if (x > w.minX - radius && x < w.maxX + radius && z > w.minZ - radius && z < w.maxZ + radius) return true;
  }
  return false;
}

// 物体顶面也托得住脚。脚边 1.25 米内最近的那一面才算，太高的屋顶不认。
function wallTopAt(x, z, foot, walls) {
  if (!walls) return null;
  let best = null;
  let bestD = 1.25;
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    if (x < w.minX || x > w.maxX || z < w.minZ || z > w.maxZ) continue;
    const base = w.base || 0;
    const top = base + (w.h == null ? WALL_H : w.h);
    const d = Math.abs(top - foot);
    if (d < bestD) {
      bestD = d;
      best = top;
    }
  }
  return best;
}

function deckBelow(x, z, sole, footY, floors, walls) {
  let best = null;
  const cap = Math.max(sole, footY || 0, 0);
  for (let probe = cap + 0.3; probe >= cap - 4.2; probe -= 1) {
    const found = groundAt(x, z, probe, floors, walls);
    if (found == null || found > sole + 0.05) continue;
    if (best == null || found > best) best = found;
  }
  if (best == null || !(best < footY - 0.2)) return null;
  return best;
}

function slideAirAxis(x, z, delta, alongX, radius, walls, footY, sole, floors) {
  const pose = (t) => {
    const nx = alongX ? x + delta * t : x;
    const nz = alongX ? z : z + delta * t;
    // 腾空后按当前的脚高判定。脚抬过矮物体顶沿就不再被那一盒挡住，落下时由 groundAt 接住。
    if (blocked(nx, nz, radius, walls, sole)) return null;
    return { x: nx, z: nz };
  };
  const fits = (at) => {
    if (!at || !soleClears(at.x, at.z, sole, floors, walls)) return false;
    const land = deckBelow(at.x, at.z, sole, footY, floors, walls);
    if (land == null) return true;
    return !blocksLanding(at.x, at.z, radius, walls, land, footY, sole);
  };
  if (delta === 0) return { x, z };
  const full = pose(1);
  if (fits(full)) return full;
  let lo = 0;
  let hi = 1;
  let best = { x, z };
  for (let i = 0; i < 10; i++) {
    const mid = (lo + hi) / 2;
    const at = pose(mid);
    if (fits(at)) {
      lo = mid;
      best = at;
    } else hi = mid;
  }
  return best;
}

// 跳跃时落点只认脚底下的面。人若先走进更高的踏步，那一面会被丢掉，人就从楼梯井穿下去。
// 预测的脚要是已经低于此刻踩着的面，仍按这个面来放行，免得落地那一帧在平地上被绊住。
// 抬脚越过矮物体后可以踩上它的顶面；腾空时墙盒按抬起后的脚高判定，takeoffY 仍留给往下跳的落点检查。
// 往低一层跳时，按落点高度再挡一次沙发。不然人会穿进椅背，落地后被卡住。
export function moveAirborne(x, z, dx, dz, radius, walls, footY, sole, floors) {
  const here = groundAt(x, z, Math.max(sole, 0), floors, walls);
  const feet = here == null ? sole : Math.max(sole, here);
  const stepped = slideAirAxis(x, z, dx, true, radius, walls, footY, feet, floors);
  return slideAirAxis(stepped.x, stepped.z, dz, false, radius, walls, footY, feet, floors);
}

function artSurfaceAt(x, z, py) {
  const stand = artSurfaces;
  if (!stand) return null;
  const cands = [];
  const decks = stand.decks;
  for (let i = 0; i < decks.length; i++) {
    const d = decks[i];
    if (x < d.minX || x > d.maxX || z < d.minZ || z > d.maxZ) continue;
    cands.push(d.y);
  }
  const flights = stand.flights;
  for (let i = 0; i < flights.length; i++) {
    const flight = flights[i];
    if (x < flight.minX || x > flight.maxX || z < flight.z0 || z > flight.z1) continue;
    const span = flight.z1 - flight.z0;
    let t = span === 0 ? 0 : (z - flight.z0) / span;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    cands.push(flight.y0 + (flight.y1 - flight.y0) * t);
  }
  return nearest(cands, py == null ? 0 : py);
}

export function stairSupport(x, z, py, floors) {
  const stand = artSurfaceAt(x, z, py);
  if (stand != null) return stand;
  if (!inWell(x, z)) return null;
  return stairHeight(x, z, py, floors);
}

function rayWall(ox, oy, oz, dx, dy, dz, box, maxT) {
  const y0 = box.base || 0;
  const y1 = y0 + (box.h == null ? WALL_H : box.h);
  const mins = [box.minX, y0, box.minZ];
  const maxs = [box.maxX, y1, box.maxZ];
  const origin = [ox, oy, oz];
  const dir = [dx, dy, dz];
  let t0 = 0;
  let t1 = maxT;
  for (let a = 0; a < 3; a++) {
    if (Math.abs(dir[a]) < 1e-8) {
      if (origin[a] < mins[a] || origin[a] > maxs[a]) return null;
      continue;
    }
    let near = (mins[a] - origin[a]) / dir[a];
    let far = (maxs[a] - origin[a]) / dir[a];
    if (near > far) {
      const swap = near;
      near = far;
      far = swap;
    }
    if (near > t0) t0 = near;
    if (far < t1) t1 = far;
    if (t0 > t1) return null;
  }
  if (t1 < 0) return null;
  return t0 > 0 ? t0 : 0;
}

// 相机沿视线的反方向退开。dir 就是这一帧相机的世界朝向，不再另算一套 yaw。
export function pullCamera(x, y, z, dirX, dirY, dirZ, dist, walls) {
  const len = Math.hypot(dirX, dirY, dirZ) || 1;
  const dx = -dirX / len;
  const dy = -dirY / len;
  const dz = -dirZ / len;
  let travel = dist;
  const list = walls || [];
  for (let i = 0; i < list.length; i++) {
    const box = list[i];
    const hit = rayWall(x, y, z, dx, dy, dz, box, travel);
    if (hit == null || hit >= travel) continue;
    travel = hit > 0.22 ? hit - 0.16 : hit * 0.45;
  }
  if (travel < 0.2) travel = 0.2;
  return { x: x + dx * travel, y: y + dy * travel, z: z + dz * travel, dist: travel };
}

export function zoneAt(x, z, zones, y) {
  let found = null;
  for (let i = 0; i < zones.length; i++) {
    const zone = zones[i];
    if (x < zone.minX || x > zone.maxX || z < zone.minZ || z > zone.maxZ) continue;
    if (y != null && zone.minY != null && (y < zone.minY || y > zone.maxY)) continue;
    if (!found || zone.rank > found.rank) found = zone;
  }
  return found;
}

function rowY(r) {
  return ROW_BASE + FRAME.h / 2 + r * (FRAME.h + ROW_GAP);
}

function pushBox(list, minX, maxX, minZ, maxZ, h, tone, base) {
  if (maxX - minX < 0.04 || maxZ - minZ < 0.04) return;
  if (h != null && h < 0.04) return;
  const box = { minX, maxX, minZ, maxZ, h: h == null ? WALL_H : h, tone: tone || "stone" };
  if (base) box.base = base;
  list.push(box);
}

function hangPlan(arrange) {
  const clean = cleanArrange(arrange);
  const halls = [];
  for (let i = 0; i < clean.halls.length; i++) {
    for (let h = 0; h < HALLS.length; h++) {
      if (HALLS[h].id === clean.halls[i]) halls.push(HALLS[h]);
    }
  }
  return { halls, order: clean.order, pins: clean.pins };
}

function siteCats(site) {
  if (site && Array.isArray(site.cats) && site.cats.length) return site.cats;
  return site && site.cat != null ? [site.cat] : [];
}

function assignedCat(site, halls) {
  const cats = siteCats(site);
  for (let i = 0; i < halls.length; i++) {
    const cat = halls[i].cat;
    for (let c = 0; c < cats.length; c++) if (cats[c] === cat) return cat;
  }
  return site && site.cat;
}

function orderGroup(indexes, sites, order) {
  let ready = indexes.length > 0;
  for (let i = 0; i < indexes.length; i++) {
    const date = sites[indexes[i]] && sites[indexes[i]].date;
    if (!date || Number.isNaN(Date.parse(date))) {
      ready = false;
      break;
    }
  }
  if (!ready) {
    if (order === "old") indexes.reverse();
    return;
  }
  indexes.sort((a, b) => {
    const da = Date.parse(sites[a].date);
    const db = Date.parse(sites[b].date);
    if (da !== db) return order === "old" ? da - db : db - da;
    return order === "old" ? b - a : a - b;
  });
}

function pickOrdered(sites, arrange, sortMode) {
  const plan = hangPlan(arrange);
  const list = sites || [];
  const hangCat = new Array(list.length);
  for (let i = 0; i < list.length; i++) hangCat[i] = assignedCat(list[i], plan.halls);
  const groups = new Map();
  for (let h = 0; h < plan.halls.length; h++) groups.set(plan.halls[h].cat, []);
  // 时间排序只影响这一台浏览器。置顶让位，整馆按发布时间排，方向仍跟房间的厅内顺序。
  if (sortMode === "time") {
    const all = [];
    for (let i = 0; i < list.length; i++) {
      if (groups.has(hangCat[i])) all.push(i);
    }
    orderGroup(all, list, plan.order);
    return { chosen: all, hangCat, halls: plan.halls };
  }
  const used = new Uint8Array(list.length);
  const chosen = [];
  const byId = new Map();
  for (let i = 0; i < list.length; i++) {
    const id = list[i] && list[i].id;
    if (id != null && !byId.has(id)) byId.set(id, i);
  }
  for (let p = 0; p < plan.pins.length; p++) {
    const index = byId.get(plan.pins[p]);
    if (index == null || used[index]) continue;
    used[index] = 1;
    chosen.push(index);
  }
  for (let i = 0; i < list.length; i++) {
    if (used[i]) continue;
    const group = groups.get(hangCat[i]);
    if (!group) continue;
    group.push(i);
  }
  for (let h = 0; h < plan.halls.length; h++) {
    const group = groups.get(plan.halls[h].cat);
    orderGroup(group, list, plan.order);
    for (let n = 0; n < group.length; n++) chosen.push(group[n]);
  }
  return { chosen, hangCat, halls: plan.halls };
}

export function hangOrder(sites, arrange, sortMode) {
  return pickOrdered(sites, arrange, sortMode);
}

function floorTitles(frames, hangCat, floorCount) {
  const hallByCat = new Map();
  for (let i = 0; i < HALLS.length; i++) hallByCat.set(HALLS[i].cat, HALLS[i]);
  const floorNames = [];
  for (let f = 0; f < floorCount; f++) floorNames.push([]);
  for (let i = 0; i < frames.length; i++) {
    const cat = hangCat[frames[i].siteIndex];
    const hall = hallByCat.get(cat);
    const name = hall ? hall.name : "";
    if (name && floorNames[frames[i].floor].indexOf(name) < 0) floorNames[frames[i].floor].push(name);
  }
  return floorNames;
}

function siteYear(site) {
  const date = site && site.date;
  if (typeof date !== "string") return 0;
  const match = /^(\d{4})-/.exec(date);
  if (!match) return 0;
  const year = Number(match[1]);
  if (year < 1990 || year > 2100) return 0;
  return year;
}

function yearSpan(minYear, maxYear) {
  if (!minYear || !maxYear) return "";
  if (minYear === maxYear) return minYear + "年";
  return minYear + "年 - " + maxYear + "年";
}

function floorYearSpans(frames, sites, floorCount) {
  const minY = new Array(floorCount);
  const maxY = new Array(floorCount);
  for (let i = 0; i < frames.length; i++) {
    const floor = frames[i].floor;
    if (floor < 0 || floor >= floorCount) continue;
    const site = sites && sites[frames[i].siteIndex];
    const year = siteYear(site);
    if (!year) continue;
    if (minY[floor] == null || year < minY[floor]) minY[floor] = year;
    if (maxY[floor] == null || year > maxY[floor]) maxY[floor] = year;
  }
  const spans = [];
  for (let f = 0; f < floorCount; f++) spans.push(yearSpan(minY[f], maxY[f]));
  return spans;
}

function isArtName(names) {
  return !!(names && names.length === 1 && names[0] === ART_NAME);
}

function floorLabel(names, floor, sortMode, span) {
  const level = (floor + 1) + "楼";
  if (isArtName(names)) return ART_NAME + " · " + level;
  // 时间排序按发布时间铺开。层名用这一层最早到最晚的年份，不挂分类。
  if (sortMode === "time") return span ? span + " · " + level : level;
  return (names.length ? names.join("、") : "展厅") + " · " + level;
}

// 分类排序时电梯按钮在数字和「楼」之间多一个空格。时间排序是「6楼 · 2016年 - 2017年」。
export function liftFloorLabel(names, floor, sortMode, span) {
  if (isArtName(names)) {
    if (sortMode === "time") return (floor + 1) + "楼 · " + ART_NAME;
    return (floor + 1) + " 楼 · " + ART_NAME;
  }
  if (sortMode === "time") {
    const level = (floor + 1) + "楼";
    return span ? level + " · " + span : level;
  }
  const level = (floor + 1) + " 楼";
  if (!names || !names.length) return level;
  return level + " · " + names.join("、");
}

export function retitleFloors(built, sortMode, sites) {
  if (!built || !built.frames || !built.hangCat) return;
  const floorNames = floorTitles(built.frames, built.hangCat, built.floors);
  const floorSpans = floorYearSpans(built.frames, sites, built.floors);
  if (built.art) floorNames[built.art.floor] = [ART_NAME];
  built.floorNames = floorNames;
  built.floorSpans = floorSpans;
  const zones = built.zones || [];
  for (let i = 0; i < zones.length; i++) {
    const zone = zones[i];
    if (!zone || zone.rank === 1 || zone.name === "广场") continue;
    const floor = Math.round((zone.minY + 0.35) / STORY);
    if (floor < 0 || floor >= floorNames.length) continue;
    const names = floorNames[floor];
    zone.legend = names;
    if (zone.rank === 4) zone.name = isArtName(names) ? "观景台 · " + ART_NAME : "观景台 · " + (floor + 1) + "楼";
    else if (zone.rank === 3) zone.name = floorLabel(names, floor, sortMode, floorSpans[floor]);
  }
}

function placeFace(frames, sites, cursor, minX, maxX, cz, nz, cones, sideCols, baseY, floor) {
  const trim = sideCols || 0;
  let colsFit = Math.floor((maxX - minX - MARGIN * 2) / PITCH_X);
  if (trim > 0) {
    const inset = FRAME.w / 2 + 0.2;
    const room = maxX - minX - inset * 2;
    if (room < 0.2 || cursor.i >= sites.length) return;
    let full = Math.floor(room / PITCH_X) + 1;
    const minPitch = FRAME.w + 0.2;
    while (full > 1 && room / (full - 1) < minPitch) full -= 1;
    colsFit = full - trim * 2;
  }
  const pitch = PITCH_X;
  if (colsFit < 1 || cursor.i >= sites.length) return;
  const count = Math.min(colsFit * ROWS, sites.length - cursor.i);
  const cols = Math.ceil(count / ROWS);
  const faceZ = cz + nz * (WALL_T / 2 + FRAME_WALL_GAP + FRAME.d / 2);
  const used = (cols - 1) * pitch;
  const xStart = (minX + maxX) / 2 - used / 2;
  let placed = 0;
  let sumX = 0;
  let n = 0;
  for (let r = 0; r < ROWS && n < count; r++) {
    for (let c = 0; c < cols && n < count; c++) {
      const x = xStart + c * pitch;
      const y = rowY(r) + baseY;
      if (x - FRAME.w / 2 < minX + 0.04 || x + FRAME.w / 2 > maxX - 0.04) {
        throw new Error("frame outside panel");
      }
      frames.push({
        x,
        y,
        z: faceZ,
        nx: 0,
        nz,
        floor,
        siteIndex: sites[cursor.i],
        color: FRAME_PAPER,
      });
      cursor.i += 1;
      placed += 1;
      sumX += x;
      n += 1;
    }
  }
  if (!placed) return;
  const ahead = faceZ + nz * 2.5;
  // 北墙留了两侧空档。两盏间距是墙宽的三分之一，从四分点向中间收。
  if (sideCols > 0) {
    const span = maxX - minX;
    cones.push({ x: minX + span / 3, z: ahead, y: baseY });
    cones.push({ x: minX + span * 2 / 3, z: ahead, y: baseY });
    return;
  }
  cones.push({ x: sumX / placed, z: ahead, y: baseY });
}

function pushOut(dress, kind, axis, at, dir, min, max, minY, maxY, depth) {
  if (maxY - minY < 0.05 || max - min < 0.05) return;
  const a = at + dir * 0.02;
  const b = at + dir * depth;
  if (axis === "z") {
    dress.push({ kind, minX: min, maxX: max, minY, maxY, minZ: Math.min(a, b), maxZ: Math.max(a, b) });
  } else {
    dress.push({ kind, minZ: min, maxZ: max, minY, maxY, minX: Math.min(a, b), maxX: Math.max(a, b) });
  }
}

function spanY(minY, maxY, base, cap) {
  const y0 = base || 0;
  const a = y0 + minY;
  let b = y0 + maxY;
  if (cap != null) {
    const limit = y0 + cap;
    if (a >= limit - 0.02) return null;
    if (b > limit) b = limit;
  }
  if (b - a < 0.05) return null;
  return [a, b];
}

function finCenters(min, max) {
  const width = max - min;
  if (width < 1.6) return [];
  const count = Math.max(1, Math.round(width / 6.4));
  const step = width / count;
  const out = [];
  for (let i = 0; i < count; i++) out.push(min + step * (i + 0.5));
  return out;
}

function addFacade(dress, axis, at, dir, min, max, gap, base, cap) {
  const lattice = spanY(3.42, 6.32, base, cap);
  const glass = spanY(2.95, 3.42, base, cap);
  if (lattice) pushOut(dress, "lattice", axis, at, dir, min, max, lattice[0], lattice[1], 0.2);
  if (glass) pushOut(dress, "glass", axis, at, dir, min, max, glass[0], glass[1], 0.08);
  const along = axis === "z" ? "x" : "z";
  const fin = spanY(3.5, 6.2, base, cap);
  const spans = gap ? [[min, gap[0]], [gap[1], max]] : [[min, max]];
  if (fin) {
    for (let s = 0; s < spans.length; s++) {
      const centers = finCenters(spans[s][0], spans[s][1]);
      for (let c = 0; c < centers.length; c++) {
        const t = centers[c];
        if (along === "x") {
          const f0 = Math.min(at + dir * 0.18, at + dir * 0.32);
          const f1 = Math.max(at + dir * 0.18, at + dir * 0.32);
          dress.push({ kind: "fin", minX: t - 0.045, maxX: t + 0.045, minY: fin[0], maxY: fin[1], minZ: f0, maxZ: f1 });
        } else {
          const f0 = Math.min(at + dir * 0.18, at + dir * 0.32);
          const f1 = Math.max(at + dir * 0.18, at + dir * 0.32);
          dress.push({ kind: "fin", minZ: t - 0.045, maxZ: t + 0.045, minY: fin[0], maxY: fin[1], minX: f0, maxX: f1 });
        }
      }
    }
  }
  for (let t = min + 1.5; t < max - 0.3; t += 1.85) {
    if (gap && t > gap[0] && t < gap[1]) continue;
    const groove = spanY(0.15, 2.88, base, cap);
    if (!groove) continue;
    if (along === "x") {
      const g0 = Math.min(at, at + dir * 0.045);
      const g1 = Math.max(at, at + dir * 0.045);
      dress.push({ kind: "groove", minX: t - 0.02, maxX: t + 0.02, minY: groove[0], maxY: groove[1], minZ: g0, maxZ: g1 });
    } else {
      const g0 = Math.min(at, at + dir * 0.045);
      const g1 = Math.max(at, at + dir * 0.045);
      dress.push({ kind: "groove", minZ: t - 0.02, maxZ: t + 0.02, minY: groove[0], maxY: groove[1], minX: g0, maxX: g1 });
    }
  }
}

function pushOpening(list, axis, at, dir, min, max, minY, maxY, gap) {
  const spans = gap ? [[min, gap[0]], [gap[1], max]] : [[min, max]];
  for (let i = 0; i < spans.length; i++) {
    const a = spans[i][0];
    const b = spans[i][1];
    if (b - a < 0.3) continue;
    if (axis === "z") {
      list.push({ minX: a, maxX: b, minZ: at, maxZ: at, minY, maxY, nx: 0, nz: dir > 0 ? 1 : -1 });
    } else {
      list.push({ minX: at, maxX: at, minZ: a, maxZ: b, minY, maxY, nx: dir > 0 ? 1 : -1, nz: 0 });
    }
  }
}

export function doorBoxes(open, floor) {
  const t = open < 0 ? 0 : open > 1 ? 1 : open;
  const slide = t * (DOOR - DOOR_GAP);
  const z0 = DOOR_Z - DOOR_D / 2;
  const z1 = DOOR_Z + DOOR_D / 2;
  const base = (floor || 0) * STORY;
  const left = { minX: -DOOR - slide, maxX: -DOOR_GAP - slide, minZ: z0, maxZ: z1, h: DOOR_H };
  const right = { minX: DOOR_GAP + slide, maxX: DOOR + slide, minZ: z0, maxZ: z1, h: DOOR_H };
  if (base) {
    left.base = base;
    right.base = base;
  }
  return [left, right];
}

export function doorWantsOpen(x, z, held) {
  const dz = z - DOOR_Z;
  const dist = Math.hypot(x, dz);
  const inSlab = Math.abs(x) < DOOR + 0.5 && dz > -1.4 && dz < WALL_T + 1.2;
  if (inSlab) return true;
  return dist < (held ? DOOR_SENSE + 1.4 : DOOR_SENSE);
}

// 自动门在大约四米外就开始动。衰减比轿厢缓，人走到门口才是满音量。
export function hallDoorNear(x, y, z, floor) {
  const base = (floor || 0) * STORY;
  const dist = Math.hypot(x, z - DOOR_Z, y - base);
  return Math.exp(-dist * 0.15);
}

function liftPair(x0, x1, open, floor) {
  const t = open < 0 ? 0 : open > 1 ? 1 : open;
  const slide = t * (LIFT.doorW / 2);
  const half = LIFT.doorW / 2;
  const base = (floor || 0) * STORY;
  return [
    { minX: x0, maxX: x1, minZ: LIFT.cz - half - slide, maxZ: LIFT.cz - slide, h: DOOR_H, base },
    { minX: x0, maxX: x1, minZ: LIFT.cz + slide, maxZ: LIFT.cz + half + slide, h: DOOR_H, base },
  ];
}

export function liftLeaves(open, floor) {
  // 门框墙从 xDoor-0.06 到 xDoor+0.1，厚 0.16。门扇 0.08，放在这层厚度的正中。
  const mid = LIFT.xDoor + 0.02;
  const half = 0.04;
  return liftPair(mid - half, mid + half, open, floor);
}

export function liftDoorBoxes(open, floor) {
  if (open > 0.98) return [];
  return liftLeaves(open, floor);
}

export function inLiftCar(x, z) {
  return x > LIFT.xRear + 0.16 && x < LIFT.xDoor - 0.12 && z > LIFT.z0 + 0.1 && z < LIFT.z1 - 0.1;
}

// 人还站在门洞里时轿厢不能走。完全进了轿厢，或已经离开门口，就不算挡着。
export function blocksLiftDoor(x, z, y, cabY) {
  if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(y) || !Number.isFinite(cabY)) return false;
  if (Math.abs(y - cabY) > 0.9) return false;
  if (inLiftCar(x, z)) return false;
  const half = LIFT.doorW / 2 + 0.45;
  if (Math.abs(z - LIFT.cz) > half) return false;
  return x > LIFT.xDoor - 0.55 && x < LIFT.xDoor + 1.5;
}

// 馆内琴声有多满。1 是展厅和轿厢，0 是广场和观景台，门口这一两步取中间。
export function hallBlend(x, z, interior) {
  if (inLiftCar(x, z)) return 1;
  if (!interior) return 0;
  if (x < interior.minX - 0.5 || x > interior.maxX + 0.35) return 0;
  if (z < interior.minZ - 0.25) return 0;
  const enter = interior.maxZ + 0.5;
  const full = interior.maxZ - 1.5;
  if (z >= enter) return 0;
  if (z <= full) return 1;
  return (enter - z) / (enter - full);
}

export function hallInterior() {
  return { minX: -INNER + 0.02, maxX: INNER - 0.02, minZ: NORTH + 0.02, maxZ: SOUTH - 0.02 };
}

// 展厅和轿厢算有人。广场、观景台、门口外侧不算。坐标无效也不算。
export function occupiesHall(x, z) {
  const px = Number(x);
  const pz = Number(z);
  if (!Number.isFinite(px) || !Number.isFinite(pz)) return false;
  return hallBlend(px, pz, hallInterior()) > 0;
}

export function nearLiftHall(x, z) {
  const half = LIFT.doorW / 2 + 0.15;
  return x > LIFT.xDoor + 0.02 && x < LIFT.xDoor + 1.7 && Math.abs(z - LIFT.cz) < half;
}

export function liftDoorway(x, z) {
  const half = LIFT.doorW / 2 + 0.05;
  if (Math.abs(z - LIFT.cz) >= half) return false;
  return x > LIFT.xDoor - 0.06 && x < LIFT.xDoor + 0.4;
}

function inWell(x, z) {
  const onF1 = x >= F1_X0 - 0.08 && x <= F1_X1 + 0.02 && z >= F1_Z0 - 0.02 && z <= F1_Z1 + 0.02;
  const onLand = x >= LAND_X0 - 0.02 && x <= LAND_X1 + 0.02 && z >= LAND_Z0 - 0.02 && z <= LAND_Z1 + 0.02;
  const onF2 = x >= F2_X0 - 0.02 && x <= F2_X1 + 0.02 && z >= F2_Z0 - 0.08 && z <= F2_Z1 + 0.02;
  return onF1 || onLand || onF2;
}

function inShaft(x, z) {
  return x >= LIFT.xRear - 0.02 && x <= LIFT.xDoor - 0.02 && z >= LIFT.z0 + 0.04 && z <= LIFT.z1 - 0.04;
}

function nearest(cands, py) {
  let best = null;
  let bestD = 1.25;
  for (let i = 0; i < cands.length; i++) {
    const d = Math.abs(cands[i] - py);
    if (d < bestD) {
      bestD = d;
      best = cands[i];
    }
  }
  return best;
}

function stairHeight(x, z, py, floors) {
  if (floors < 2 || !inWell(x, z)) return null;
  const onLand = x >= LAND_X0 - 0.02 && x <= LAND_X1 + 0.02 && z >= LAND_Z0 - 0.02 && z <= LAND_Z1 + 0.02;
  const onF1 = x >= F1_X0 - 0.08 && x <= F1_X1 + 0.02 && z >= F1_Z0 - 0.02 && z <= F1_Z1 + 0.02;
  const onF2 = x >= F2_X0 - 0.02 && x <= F2_X1 + 0.02 && z >= F2_Z0 - 0.08 && z <= F2_Z1 + 0.02;
  const cands = [];
  for (let i = 0; i < floors - 1; i++) {
    const base = i * STORY;
    if (onLand) cands.push(base + HALF);
    if (onF1) {
      const t = Math.min(1, Math.max(0, (x - F1_X0) / RUN));
      cands.push(base + t * HALF);
    }
    if (onF2) {
      const t = Math.min(1, Math.max(0, (F2_Z1 - z) / RUN));
      cands.push(base + HALF + t * HALF);
    }
  }
  return nearest(cands, py);
}

function flatY(py, floors) {
  let best = 0;
  let bestD = Math.abs(py);
  for (let i = 1; i < floors; i++) {
    const d = Math.abs(py - i * STORY);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  if (bestD > 1.45) return null;
  return best * STORY;
}

function onThreshold(x, z) {
  return Math.abs(x) < DOOR - 0.02 && z >= SOUTH - 0.12 && z <= DECK_CZ + 0.16;
}

function onDeck(x, z) {
  const dz = z - DECK_CZ;
  if (dz < -0.04) return false;
  const r = DECK_R - 0.28;
  return x * x + dz * dz <= r * r;
}

function onInterior(x, z) {
  if (x <= -INNER + 0.05 || x >= INNER - 0.05) return false;
  if (z >= SOUTH - 0.02 || z <= NORTH + 0.06) return false;
  if (inWell(x, z) || inShaft(x, z)) return false;
  return true;
}

// walls 可选：传进来时，脚边实心矮物体的顶面也能站。不传就只认楼板、台阶、观影台和电梯。
// 楼面和物体顶面一起按离脚最近的那面取；顶面不比楼面近就不抢楼面，正常走在楼板上不会莫名上桌。
export function groundAt(x, z, py, floors, walls) {
  const foot = py || 0;
  const land = baseGroundAt(x, z, py, floors);
  const top = wallTopAt(x, z, foot, walls);
  if (top == null) return land;
  if (land == null) return top;
  // 楼梯、观影台坡道的结构侧壁顶面可能和原地面同高或更低，不能拿它盖住正在上升的坡面。
  if (top <= land + 0.02) return land;
  return Math.abs(top - foot) < Math.abs(land - foot) ? top : land;
}

function baseGroundAt(x, z, py, floors) {
  const count = floors || 1;
  const foot = py || 0;
  if (inShaft(x, z)) {
    const nearDoor = x > LIFT.xDoor - 0.6 || x < LIFT.xRear + 0.6;
    if (nearDoor) {
      const lip = flatY(foot, count);
      if (lip != null) return lip;
    }
    if (foot < STORY * 0.45) return 0;
    return null;
  }
  const climbed = stairHeight(x, z, foot, count);
  if (climbed != null) return climbed;
  const stand = artSurfaceAt(x, z, foot);
  if (stand != null) return stand;
  const deck = flatY(foot, count);
  if (onThreshold(x, z) && deck != null) return deck;
  if (deck != null && deck >= STORY - 0.01 && onDeck(x, z)) return deck;
  if (onInterior(x, z) && deck != null) return deck;
  if (foot < 2.2 && x > PLAZA.minX - 0.2 && x < PLAZA.maxX + 0.2 && z > SOUTH - 0.35 && z < PLAZA.maxZ + 0.3) return 0;
  return null;
}

function beamRun(zSouth, zNorth, count) {
  const list = [];
  const a = zSouth - 1.2;
  const b = zNorth + 1.2;
  for (let i = 1; i <= count; i++) list.push(a + ((b - a) * i) / (count + 1));
  return list;
}

function addBeam(dress, z, halfZ, base) {
  const y = base || 0;
  // 天花底面在 WALL_H - 0.06。梁顶埋进底面 2 厘米，下面不再留缝。
  const soffit = y + WALL_H - 0.06;
  const beamH = 0.4;
  const top = soffit + 0.02;
  dress.push({
    kind: "beam",
    minX: -14.7,
    maxX: 14.7,
    minY: top - beamH,
    maxY: top,
    minZ: z - halfZ,
    maxZ: z + halfZ,
  });
}

function subtractOne(rect, hole) {
  const x0 = Math.max(rect.minX, hole.minX);
  const x1 = Math.min(rect.maxX, hole.maxX);
  const z0 = Math.max(rect.minZ, hole.minZ);
  const z1 = Math.min(rect.maxZ, hole.maxZ);
  if (x1 - x0 < 0.02 || z1 - z0 < 0.02) return [rect];
  const out = [];
  if (z0 - rect.minZ > 0.04) out.push({ minX: rect.minX, maxX: rect.maxX, minZ: rect.minZ, maxZ: z0 });
  if (rect.maxZ - z1 > 0.04) out.push({ minX: rect.minX, maxX: rect.maxX, minZ: z1, maxZ: rect.maxZ });
  if (x0 - rect.minX > 0.04) out.push({ minX: rect.minX, maxX: x0, minZ: z0, maxZ: z1 });
  if (rect.maxX - x1 > 0.04) out.push({ minX: x1, maxX: rect.maxX, minZ: z0, maxZ: z1 });
  return out;
}

function cutRects(outer, holes) {
  let rects = [outer];
  for (let h = 0; h < holes.length; h++) {
    const next = [];
    for (let i = 0; i < rects.length; i++) {
      const parts = subtractOne(rects[i], holes[h]);
      for (let p = 0; p < parts.length; p++) next.push(parts[p]);
    }
    rects = next;
  }
  return rects;
}

// 从上往下看，外轮廓逆时针，洞顺时针。靠大厅的边向外让开踏步和玻璃。
// 靠墙的两边埋进墙厚中段，离开内外墙面，角上不留能看见的楼板，也不和墙面贴在一起抖。
function stairHolePoly() {
  const S = STAIR_LIGHT;
  return [
    [S.holeX0, S.holeLip],
    [S.holeX1, S.holeLip],
    [S.holeX1, S.holeNorth],
    [S.holeEast, S.holeNorth],
    [S.holeEast, S.holeSouth],
    [S.holeX0, S.holeSouth],
  ];
}

// 西边沿墙走，到电梯井改向内拐。楼板停在门厅一侧的墙面，不穿进门扇，窗洞里也不留隔板。
function shaftWestEdge(xWest, zNorth) {
  const z0 = LIFT.z0 - 0.08;
  const z1 = LIFT.z1 + 0.08;
  // 楼板边收到门墙里面，不贴在正面上。
  const xIn = LIFT.xDoor + 0.03;
  return [
    [xWest, zNorth],
    [xWest, z0],
    [xIn, z0],
    [xIn, z1],
    [xWest, z1],
  ];
}

function roomOuterPoly(openShaft) {
  const xWest = -INNER - 0.02;
  const xEast = INNER + 0.32;
  const zNorth = NORTH - 0.02;
  const zSouth = SOUTH + 0.32;
  const loop = [
    [xWest, zSouth],
    [xEast, zSouth],
    [xEast, zNorth],
  ];
  if (openShaft) loop.push(...shaftWestEdge(xWest, zNorth));
  else loop.push([xWest, zNorth]);
  return loop;
}

function floorOuterPoly(tongueZ) {
  const wallZ = SOUTH + 0.32;
  const doorL = -DOOR - 0.12;
  const doorR = DOOR + 0.12;
  const xWest = -INNER - 0.02;
  const xEast = INNER + 0.32;
  const zNorth = NORTH - 0.02;
  return [
    [xWest, wallZ],
    [doorL, wallZ],
    [doorL, tongueZ],
    [doorR, tongueZ],
    [doorR, wallZ],
    [xEast, wallZ],
    [xEast, zNorth],
    ...shaftWestEdge(xWest, zNorth),
  ];
}

function hangFloor(frames, chosen, cursor, cones, floor) {
  const baseY = floor * STORY;
  const panelL0 = -17.35;
  const panelL1 = -DOOR;
  const panelR0 = DOOR;
  const panelR1 = 17.35;
  placeFace(frames, chosen, cursor, panelL0, panelL1, HALL_A, 1, cones, 0, baseY, floor);
  placeFace(frames, chosen, cursor, panelR0, panelR1, HALL_A, 1, cones, 0, baseY, floor);
  placeFace(frames, chosen, cursor, panelL0, panelL1, HALL_B, 1, cones, 0, baseY, floor);
  placeFace(frames, chosen, cursor, panelR0, panelR1, HALL_B, 1, cones, 0, baseY, floor);
  placeFace(frames, chosen, cursor, -INNER, INNER, NORTH - WALL_T / 2, 1, cones, 1, baseY, floor);
  placeFace(frames, chosen, cursor, panelL0, panelL1, HALL_A, -1, cones, 0, baseY, floor);
  placeFace(frames, chosen, cursor, panelR0, panelR1, HALL_A, -1, cones, 0, baseY, floor);
  placeFace(frames, chosen, cursor, panelL0, panelL1, HALL_B, -1, cones, 0, baseY, floor);
  placeFace(frames, chosen, cursor, panelR0, panelR1, HALL_B, -1, cones, 0, baseY, floor);
}

function addTread(dress, minX, maxX, minZ, maxZ, top) {
  dress.push({ kind: "step", minX, maxX, minY: top - 0.045, maxY: top, minZ, maxZ });
}

const RAIL_IN = 0.06;
const POST_HALF = 0.018;

function addWoodEdge(blocks, dress, handrails, along, fixed, a0, a1, yAt, collide, skipStart) {
  for (let i = 0; i < STAIR_STEPS; i++) {
    const t = (i + 0.5) / STAIR_STEPS;
    const y = yAt(t);
    const a = a0 + ((a1 - a0) * i) / STAIR_STEPS;
    const b = a0 + ((a1 - a0) * (i + 1)) / STAIR_STEPS;
    const minA = Math.min(a, b);
    const maxA = Math.max(a, b);
    const minX = along === "x" ? minA : fixed - 0.03;
    const maxX = along === "x" ? maxA : fixed + 0.03;
    const minZ = along === "z" ? minA : fixed - 0.03;
    const maxZ = along === "z" ? maxA : fixed + 0.03;
    if (collide) blocks.push({ minX, maxX, minZ, maxZ, h: 1.02, base: y });
  }
  const marks = [0, 4, 8, 12, STAIR_STEPS];
  for (let k = 0; k < marks.length; k++) {
    const i = marks[k];
    if (i === 0 && skipStart) continue;
    const t = i / STAIR_STEPS;
    const y = yAt(t);
    const a = a0 + (a1 - a0) * t;
    const x = along === "x" ? a : fixed;
    const z = along === "z" ? a : fixed;
    dress.push({
      kind: "wood",
      minX: x - POST_HALF,
      maxX: x + POST_HALF,
      minY: y + 0.02,
      maxY: y + 0.87,
      minZ: z - POST_HALF,
      maxZ: z + POST_HALF,
    });
  }
  if (along === "x") {
    handrails.push({ x0: a0, y0: yAt(0) + 0.9, z0: fixed, x1: a1, y1: yAt(1) + 0.9, z1: fixed });
  } else {
    handrails.push({ x0: fixed, y0: yAt(0) + 0.9, z0: a0, x1: fixed, y1: yAt(1) + 0.9, z1: a1 });
  }
}

function pushCapRail(handrails, x0, y, z0, x1, z1) {
  handrails.push({
    x0, y0: y, z0, x1, y1: y, z1,
    sy: 1.35,
    sz: 2.6,
  });
}

function pushAlignedPosts(dress, x0, z0, x1, z1, y, top, skipEnd) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(1, Math.round(len / 0.85));
  const last = skipEnd ? n - 1 : n;
  const half = 0.026;
  for (let i = 0; i <= last; i++) {
    const t = i / n;
    const px = x0 + (x1 - x0) * t;
    const pz = z0 + (z1 - z0) * t;
    dress.push({
      kind: "wood",
      minX: px - half,
      maxX: px + half,
      minY: y + 0.02,
      maxY: top,
      minZ: pz - half,
      maxZ: pz + half,
    });
  }
}

// 二楼及以上，楼梯孔靠大厅的两侧：玻璃落到楼板边上，底边埋进地面，不再悬在洞口里。
function addTurnGuard(blocks, dress, handrails, floor) {
  const y = floor * STORY;
  const x1 = LAND_X0 - 0.06;
  const z1 = LAND_Z0 - 0.06;
  const x0 = F1_X0 + 0.04;
  const z0 = F2_Z0 + 0.06;
  const t = 0.016;
  const railY = y + 0.94;
  const postTop = railY + 0.02;
  dress.push({ kind: "glass", minX: x0, maxX: x1, minY: y + 0.02, maxY: railY, minZ: z1 - t, maxZ: z1 });
  blocks.push({ minX: x0, maxX: x1, minZ: z1 - t, maxZ: z1 + 0.02, h: 1.02, base: y });
  dress.push({ kind: "glass", minX: x1 - t, maxX: x1, minY: y + 0.02, maxY: railY, minZ: z0, maxZ: z1 });
  blocks.push({ minX: x1 - t, maxX: x1 + 0.02, minZ: z0, maxZ: z1, h: 1.02, base: y });
  const zRail = z1 - t / 2;
  const xRail = x1 - t / 2;
  pushCapRail(handrails, x0, railY, zRail, xRail, zRail);
  pushCapRail(handrails, xRail, railY, z0, xRail, zRail);
  pushAlignedPosts(dress, x0, zRail, xRail, zRail, y, postTop, false);
  pushAlignedPosts(dress, xRail, z0, xRail, zRail, y, postTop, true);
}

// 顶层没有再往上的楼梯。把围栏从楼梯口沿西端接到南墙，洞口不再敞着。
function addTopClose(blocks, dress, handrails, floor) {
  const y = floor * STORY;
  const x = F1_X0 + 0.04;
  const z0 = LAND_Z0;
  const z1 = SOUTH + 0.06;
  const t = 0.016;
  const railY = y + 0.94;
  const postTop = railY + 0.02;
  dress.push({ kind: "glass", minX: x - t, maxX: x, minY: y + 0.02, maxY: railY, minZ: z0, maxZ: z1 });
  blocks.push({ minX: x - 0.02, maxX: x + 0.04, minZ: z0, maxZ: z1, h: 1.02, base: y });
  const xRail = x - t / 2;
  pushCapRail(handrails, xRail, railY, z0, xRail, z1);
  pushAlignedPosts(dress, xRail, z0, xRail, z1, y, postTop, true);
}

// 馆内盆栽每层拿到的是一份打乱顺序的四株配置：油橄榄 / 琴叶榕 / 龟背竹 / 虎尾兰。
// 每层洗一次牌，层内不重样，层与层之间再随机；用固定种子，刷新页面也不会换株。
// kind 从旧的三款几何改成四款模型编号（0–3），s / yaw 只在该模型自己的尺度上微调。
const PLANT_BASE_SCALE = [0.93, 0.95, 0.94, 1.0];
export const PLANT_POT_RADIUS = [0.4, 0.305, 0.425, 0.315];

function plantNoise(floor, slot, salt) {
  let h = (Math.imul((floor + 1) | 0, 0x9e3779b1) + Math.imul((slot + 1) | 0, 0x85ebca6b) + salt) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function plantOrder(floor) {
  const order = [0, 1, 2, 3];
  const seed = (Math.imul((floor + 1) | 0, 0x9e3779b1) ^ 0x5bd1e995) >>> 0;
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(plantNoise(floor, i, seed) * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

function plantPose(floor, slot, kind) {
  const s = PLANT_BASE_SCALE[kind] * (0.96 + plantNoise(floor, slot, 0x51ed270b) * 0.09);
  const yaw = plantNoise(floor, slot, 0x7f4a7c15) * Math.PI * 2;
  return { s, yaw };
}

function addTurnPlant(plants, floor) {
  const kind = plantOrder(floor)[3];
  plants.push({
    x: LAND_X0 - 0.95,
    z: LAND_Z0 - 0.95,
    y: floor * STORY,
    ...plantPose(floor, 3, kind),
    kind,
    floor,
  });
}

function addStair(blocks, dress, handrails, floors) {
  for (let s = 0; s < floors - 1; s++) {
    const base = s * STORY;
    for (let i = 0; i < STAIR_STEPS; i++) {
      const top = base + (i + 1) * RISER;
      const x0 = F1_X0 + i * TREAD;
      addTread(dress, x0, x0 + TREAD, F1_Z0, F1_Z1, top);
      const top2 = base + HALF + (i + 1) * RISER;
      const z1 = F2_Z1 - i * TREAD;
      addTread(dress, F2_X0, F2_X1, z1 - TREAD, z1, top2);
    }
    addTread(dress, LAND_X0, LAND_X1, LAND_Z0, LAND_Z1, base + HALF);
    const zIn = F1_Z0 + RAIL_IN;
    const zOut = F1_Z1 - RAIL_IN;
    const xIn = F2_X0 + RAIL_IN;
    const xOut = F2_X1 - RAIL_IN;
    addWoodEdge(blocks, dress, handrails, "x", zIn, F1_X0, LAND_X0 + RAIL_IN, (t) => base + t * HALF, true, false);
    addWoodEdge(blocks, dress, handrails, "x", zOut, F1_X0, F1_X1, (t) => base + t * HALF, false, false);
    addWoodEdge(blocks, dress, handrails, "z", xIn, LAND_Z0 + RAIL_IN, F2_Z0, (t) => base + HALF + t * HALF, true, true);
    addWoodEdge(blocks, dress, handrails, "z", xOut, F2_Z1, F2_Z0, (t) => base + HALF + t * HALF, false, false);
  }
}

function addDeck(blocks, floor) {
  const y = floor * STORY;
  const glassH = 1.02;
  const segments = 28;
  for (let i = 0; i < segments; i++) {
    const a0 = Math.PI + (Math.PI * i) / segments;
    const a1 = Math.PI + (Math.PI * (i + 1)) / segments;
    const x0 = Math.cos(a0) * DECK_R;
    const z0 = DECK_CZ - Math.sin(a0) * DECK_R;
    const x1 = Math.cos(a1) * DECK_R;
    const z1 = DECK_CZ - Math.sin(a1) * DECK_R;
    const minX = Math.min(x0, x1) - 0.05;
    const maxX = Math.max(x0, x1) + 0.05;
    const minZ = Math.min(z0, z1) - 0.05;
    const maxZ = Math.max(z0, z1) + 0.05;
    blocks.push({ minX, maxX, minZ, maxZ, h: glassH, base: y });
  }
}

function placeTree(blocks, yard, x, z, species = "plane") {
  yard.push({ kind: "tree", x, z, species });
  blocks.push({ minX: x - 0.22, maxX: x + 0.22, minZ: z - 0.22, maxZ: z + 0.22, h: 2.1 });
}

function placeFlowerBed(blocks, yard, x, z, yaw) {
  yard.push({ kind: "flowerbed", x, z, yaw });
  const c = Math.abs(Math.cos(yaw));
  const s = Math.abs(Math.sin(yaw));
  const hw = (PLAZA_FLOWER.w * c + PLAZA_FLOWER.d * s) / 2;
  const hd = (PLAZA_FLOWER.w * s + PLAZA_FLOWER.d * c) / 2;
  blocks.push({ minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd, h: PLAZA_FLOWER.h });
}

function placeBench(blocks, yard, x, z, yaw) {
  yard.push({ kind: "bench", x, z, yaw });
  const c = Math.abs(Math.cos(yaw));
  const s = Math.abs(Math.sin(yaw));
  const hw = (2.72 * c + 0.62 * s) / 2;
  const hd = (2.72 * s + 0.62 * c) / 2;
  blocks.push({ minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd, h: 0.55 });
}

// 广场四周一圈：树在外，花坛靠路边、正面朝圈外。长椅留十二张，朝向圆心。正中留出通往大门的空档。
function addPlazaDress(blocks, yard) {
  const xs = [-34, -26, -18, -10, 10, 18, 26, 34];
  const zs = [14, 22, 30, 38];
  const west = -36.8;
  const east = 36.8;
  const north = 10.2;
  const south = 40.2;
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i];
    // 入口两侧各一棵造型松，其余广场树全部换成悬铃木。
    placeTree(blocks, yard, x, north, Math.abs(x) === 10 ? "pine" : "plane");
    placeFlowerBed(blocks, yard, x, north - 1.65, 0);
    placeTree(blocks, yard, x, south);
    placeFlowerBed(blocks, yard, x, south + 1.65, Math.PI);
  }
  for (let i = 0; i < zs.length; i++) {
    const z = zs[i];
    placeTree(blocks, yard, west, z);
    placeFlowerBed(blocks, yard, west - 1.65, z, Math.PI / 2);
    placeTree(blocks, yard, east, z);
    placeFlowerBed(blocks, yard, east + 1.65, z, -Math.PI / 2);
  }
  // 北排八棵树，正中空档留给大门。六张椅子坐在其余树档里，朝广场，比树干稍靠前。
  // 南排相同的六个树档再放六张，同样朝向广场圆心。
  const gaps = [-30, -22, -14, 14, 22, 30];
  for (let i = 0; i < gaps.length; i++) {
    placeBench(blocks, yard, gaps[i], north + 1.65, 0);
    placeBench(blocks, yard, gaps[i], south - 1.65, Math.PI);
  }
}

// 每层门厅：两根柱子靠过道一侧各一只灭火器；进门左手、大门墙中间一张圆桌。
function addLobbyDress(blocks, floors) {
  const extinguishers = [];
  const tables = [];
  const colZ = (COL_Z0 + COL_Z1) / 2;
  const tableX = (-INNER - DOOR) / 2;
  const tableR = 0.8;
  const tableZ = SOUTH - tableR - 0.28;
  for (let f = 0; f < floors; f++) {
    const y = f * STORY;
    const spots = [
      { x: COL_EXT, z: colZ },
      { x: -COL_EXT, z: colZ },
    ];
    for (let i = 0; i < spots.length; i++) {
      const spot = spots[i];
      extinguishers.push({ x: spot.x, y, z: spot.z });
      blocks.push({
        minX: spot.x - 0.16,
        maxX: spot.x + 0.16,
        minZ: spot.z - 0.16,
        maxZ: spot.z + 0.16,
        h: 0.78,
        base: y,
      });
    }
    tables.push({ x: tableX, y, z: tableZ, floor: f });
    blocks.push({
      minX: tableX - 1.78,
      maxX: tableX + 1.78,
      minZ: tableZ - 1.05,
      maxZ: tableZ + 0.96,
      h: 1.28,
      base: y,
    });
  }
  return { extinguishers, tables };
}

// 圆桌靠南墙。壁灯在厅内侧，灯罩中心在原高度上再抬半米。
// 楼梯拐在东南角。同款壁灯挂在这块南墙内衬上。
// 朝南墙看时左手朝东（+X），向右就是往西。灯在拐角中心以西 0.7 米。
// 灯具和照亮用的灯心在同一高度，升进上一层楼梯井。顶层天花已经封死，不再另挂一盏，
// 否则井里那盏和顶层这盏会在东南角叠成上下两盏。
// 光池跟到灯心所在的那一层。灯正下方的楼板是洞，亮斑落在楼梯内角外侧的实心地面上。
function addRoomLights(floors) {
  const leds = [];
  const sconces = [];
  const tableX = (-INNER - DOOR) / 2;
  const wallZ = SOUTH - 0.052;
  const turnX = (LAND_X0 + LAND_X1) / 2 - 0.7;
  const poolX = LAND_X0 - 1.2;
  const poolZ = LAND_Z0 - 0.7;
  for (let f = 0; f < floors; f++) {
    const y = f * STORY;
    sconces.push({
      role: "sconce",
      place: "table",
      x: tableX,
      z: wallZ - 0.14,
      y,
      lift: 2.96,
      mountZ: wallZ,
      poolX: tableX,
      poolZ: wallZ - 1.15,
      poolY: y + 0.058,
    });
    if (f === floors - 1) continue;
    sconces.push({
      role: "sconce",
      place: "stair",
      x: turnX,
      z: wallZ - 0.14,
      y,
      lift: 6.28,
      mountZ: wallZ,
      poolX,
      poolZ,
      poolY: y + STORY + 0.058,
    });
  }
  return { leds, sconces };
}

function addPlants(plants, floors, artFloor) {
  const spots = [
    { x: -10.2, z: -8.2 },
    { x: 6.4, z: -13.6 },
    { x: -2.8, z: -19.4 },
  ];
  for (let floor = 0; floor < floors; floor++) {
    const ox = (floor % 3) * 0.65;
    const oz = (floor % 4) * 0.32;
    const order = plantOrder(floor);
    let slot = 0;
    for (let i = 0; i < spots.length; i++) {
      const z = spots[i].z - oz;
      // 艺术厅门帘以北不摆植物。门厅那一棵 z 仍在门帘南侧。
      if (floor === artFloor && z < HALL_A) continue;
      const kind = order[slot];
      const pose = plantPose(floor, slot, kind);
      slot++;
      plants.push({
        x: spots[i].x + ox,
        z,
        y: floor * STORY,
        ...pose,
        kind,
        floor,
      });
    }
  }
}

function artSlab(minX, maxX, minY, maxY, minZ, maxZ) {
  return { minX, maxX, minY, maxY, minZ, maxZ };
}

function pushBlock(blocks, box) {
  blocks.push({
    minX: box.minX,
    maxX: box.maxX,
    minZ: box.minZ,
    maxZ: box.maxZ,
    h: box.maxY - box.minY,
    base: box.minY,
  });
}

// 观影台。四排单人沙发，北低南高，两侧楼梯爬到进门通道上方的天棚。
// 天棚比半层高出一截，楼层号不能再用四舍五入，否则人会算到不存在的上一层。
// 喇叭在四角，比原来的天花再高 4 米。天棚南边停在南墙喇叭北侧，不和箱体交上。
function buildViewingStand(floor, room, blocks) {
  const base = floor * STORY;
  const xL = room.xInL + 0.08;
  const xR = room.xInR - 0.08;
  const aisle = 2.28;
  const stairW = 2.05;
  const west0 = xL + aisle;
  const west1 = west0 + stairW;
  const east1 = xR - aisle;
  const east0 = east1 - stairW;
  const tierD = 2.92;
  const walkD = 1.36;
  const approachRun = 1.08;
  const lifts = [0.5, 1.48, 2.46, 3.46];
  const rows = lifts.length;
  const zApproachN = NORTH + 3.6;
  const zTier0 = zApproachN + approachRun;
  const zCanopyN = zTier0 + rows * tierD;
  const zCanopyS = room.zInS - 1.05;
  const deckY = base + lifts[rows - 1];
  const mass = [];
  const soffit = [];
  const carpet = [];
  const rails = [];
  const posts = [];
  const seats = [];
  const tables = [];
  const decks = [];
  const flights = [];
  const nosings = [];
  const empty = {
    mass, soffit, carpet, rails, posts, seats, tables, nosings,
    surfaces: { decks, flights },
    span: null,
  };
  if (east0 - west1 < 8 || zCanopyS - zCanopyN < 2.4) return empty;

  function addBox(list, minX, maxX, minY, maxY, minZ, maxZ) {
    if (maxX - minX < 0.02 || maxY - minY < 0.008 || maxZ - minZ < 0.02) return;
    list.push({ minX, maxX, minY, maxY, minZ, maxZ });
  }

  function addBalustrade(x0, y0, z0, x1, y1, z1) {
    const len = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
    if (len < 0.08) return;
    rails.push({ x0, y0: y0 + 0.94, z0, x1, y1: y1 + 0.94, z1 });
    rails.push({ x0, y0: y0 + 0.46, z0, x1, y1: y1 + 0.46, z1 });
    const n = Math.max(1, Math.round(len / 0.92));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = x0 + (x1 - x0) * t;
      const y = y0 + (y1 - y0) * t;
      const z = z0 + (z1 - z0) * t;
      posts.push({
        minX: x - 0.028,
        maxX: x + 0.028,
        minY: y + 0.02,
        maxY: y + 0.96,
        minZ: z - 0.028,
        maxZ: z + 0.028,
      });
    }
    const steps = Math.max(1, Math.ceil(len / 0.36));
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps;
      const t1 = (i + 1) / steps;
      const ax = x0 + (x1 - x0) * t0;
      const bx = x0 + (x1 - x0) * t1;
      const ay = y0 + (y1 - y0) * t0;
      const by = y0 + (y1 - y0) * t1;
      const az = z0 + (z1 - z0) * t0;
      const bz = z0 + (z1 - z0) * t1;
      const y = Math.min(ay, by);
      pushBlock(blocks, {
        minX: Math.min(ax, bx) - 0.04,
        maxX: Math.max(ax, bx) + 0.04,
        minY: y,
        maxY: y + 1.02,
        minZ: Math.min(az, bz) - 0.04,
        maxZ: Math.max(az, bz) + 0.04,
      });
    }
  }

  // 墙根落在这一层楼板面上。再往下 2 厘米会穿进楼板。
  const floorY = base + 0.04;
  // 楼梯靠观影台的那一侧埋进台身，裙墙和原来的台墙齐，不再另起一道错开的墙。
  const wallBury = 0.012;

  function stairWallX(x0, x1, innerSign) {
    return {
      minX: innerSign < 0 ? x0 - wallBury : x0,
      maxX: innerSign > 0 ? x1 + wallBury : x1,
    };
  }

  // 快跑一帧约 0.56 米（museum.js 的 SPRINT * MAX_STEP），身体半径再向前探。
  // 裙墙顶沿坡让过这段距离。脚还在下面时，墙顶不高于脚面，上台阶不会被绊住。
  const SPRINT_REACH = 0.56 + PLAYER_RADIUS;
  function pushSkirt(x0, x1, z0, z1, solidTop) {
    if (solidTop <= base + 0.02) return;
    pushBlock(blocks, {
      minX: x0,
      maxX: x1,
      minY: base,
      maxY: solidTop,
      minZ: z0,
      maxZ: z1,
    });
  }

  function addSteps(x0, x1, z0, z1, y0, y1, innerSign) {
    const rise = y1 - y0;
    const run = z1 - z0;
    if (rise < 0.08 || run < 0.2) return;
    const n = Math.max(2, Math.round(rise / 0.17));
    const riser = rise / n;
    const tread = run / n;
    const slope = rise / run;
    flights.push({ minX: x0, maxX: x1, z0: z0 - 0.03, z1: z1 + 0.03, y0, y1 });
    const ix0 = x0 + 0.05;
    const ix1 = x1 - 0.05;
    const wall = stairWallX(x0, x1, innerSign);
    for (let s = 0; s < n; s++) {
      const za = z0 + s * tread;
      const zb = za + tread;
      const top = y0 + (s + 1) * riser;
      const prev = y0 + s * riser;
      const treadBottom = Math.max(floorY, prev);
      if (treadBottom > floorY + 0.06) {
        addBox(mass, wall.minX, wall.maxX, floorY, treadBottom - 0.01, za, zb);
      }
      addBox(mass, ix0, ix1, treadBottom, top - 0.035, za, zb);
      addBox(carpet, ix0, ix1, top - 0.042, top, za, zb);
      // 踏步朝下的那条棱。淡蓝灯贴在棱上，南北厚度是原来的一半。
      nosings.push({
        minX: ix0,
        maxX: ix1,
        minY: top + 0.003,
        maxY: top + 0.028,
        minZ: za + 0.0005,
        maxZ: za + 0.0335,
      });
      const along = s * tread;
      const climbed = along > SPRINT_REACH ? slope * (along - SPRINT_REACH) : 0;
      pushSkirt(wall.minX, wall.maxX, za, zb, y0 + climbed);
    }
  }

  function addLanding(x0, x1, z0, z1, y, innerSign, slope) {
    const wall = stairWallX(x0, x1, innerSign);
    decks.push({ minX: x0, maxX: x1, minZ: z0, maxZ: z1, y });
    addBox(mass, wall.minX, wall.maxX, floorY, y - 0.035, z0, z1);
    addBox(carpet, x0, x1, y - 0.042, y, z0, z1);
    const lag = Math.max(0.12, (slope || 0) * SPRINT_REACH);
    pushSkirt(wall.minX, wall.maxX, z0, z1, y - lag);
  }

  for (let i = 0; i < rows; i++) {
    const zN = zTier0 + i * tierD;
    const zS = zN + tierD;
    const y = base + lifts[i];
    // 后一面埋进后一排，立面只留后面那一块，两块墙不叠在同一张面上。
    const zBack = i < rows - 1 ? zS + wallBury : zS;
    addBox(mass, west1, east0, floorY, y - 0.04, zN, zBack);
    addBox(carpet, west1, east0, y - 0.045, y, zN - (i === 0 ? 0.02 : 0), zS);
    decks.push({ minX: west1 - 0.02, maxX: east0 + 0.02, minZ: zN, maxZ: zS, y });
    pushBlock(blocks, {
      minX: west1,
      maxX: east0,
      minY: base,
      maxY: y,
      minZ: zN,
      maxZ: zS,
    });
  }

  addBox(soffit, xL, xR, deckY - 0.16, deckY - 0.04, zCanopyN - wallBury, zCanopyS);
  addBox(carpet, xL, xR, deckY - 0.045, deckY, zCanopyN - 0.02, zCanopyS);
  decks.push({ minX: xL, maxX: xR, minZ: zCanopyN - 0.02, maxZ: zCanopyS, y: deckY });
  pushBlock(blocks, {
    minX: xL,
    maxX: xR,
    minY: deckY - 0.16,
    maxY: deckY,
    minZ: zCanopyN,
    maxZ: zCanopyS,
  });

  addBalustrade(xL + 0.12, deckY, zCanopyS - 0.08, xR - 0.12, deckY, zCanopyS - 0.08);
  addBalustrade(xL + 0.12, deckY, zCanopyN + 0.08, west0 - 0.02, deckY, zCanopyN + 0.08);
  addBalustrade(east1 + 0.02, deckY, zCanopyN + 0.08, xR - 0.12, deckY, zCanopyN + 0.08);

  function buildSide(x0, x1, outerX, innerX, innerSign) {
    const yFirst = base + lifts[0];
    const approach = zTier0 - zApproachN;
    let climbSlope = approach > 0 ? (yFirst - base) / approach : 0;
    addSteps(x0, x1, zApproachN, zTier0, base, yFirst, innerSign);
    addBalustrade(outerX, base, zApproachN, outerX, yFirst, zTier0);
    addBalustrade(innerX, base, zApproachN, innerX, yFirst, zTier0);
    for (let i = 0; i < rows; i++) {
      const zN = zTier0 + i * tierD;
      const zS = zN + tierD;
      const y = base + lifts[i];
      const top = i === rows - 1;
      const zLand = top ? zS : zN + walkD;
      addLanding(x0, x1, zN, zLand, y, innerSign, climbSlope);
      addBalustrade(outerX, y, zN, outerX, y, zLand);
      if (top) continue;
      const yNext = base + lifts[i + 1];
      const stepRun = zS - zLand;
      climbSlope = stepRun > 0 ? (yNext - y) / stepRun : climbSlope;
      addSteps(x0, x1, zLand, zS, y, yNext, innerSign);
      addBalustrade(outerX, y, zLand, outerX, yNext, zS);
      addBalustrade(innerX, y, zLand, innerX, yNext, zS);
    }
  }

  buildSide(west0, west1, west0 + 0.08, west1 - 0.08, 1);
  buildSide(east0, east1, east1 - 0.08, east0 + 0.08, -1);

  const sofaW = 1.18;
  const sofaD = 1.02;
  const tableW = 0.52;
  const tableD = 0.44;
  const tableGap = 0.16;
  const pitch = 3.4;
  // 椅背和后一排踏步之间要容得下人。再窄，从座位往下跳就会卡在立面上。
  const rearAisle = 1.02;
  const cluster = (6 - 1) * pitch + sofaW + tableGap + tableW;
  const origin = (west1 + east0) / 2 - cluster / 2;
  for (let row = 0; row < rows; row++) {
    const zN = zTier0 + row * tierD;
    const y = base + lifts[row];
    const z = zN + tierD - rearAisle - sofaD * 0.5;
    for (let c = 0; c < 6; c++) {
      const x = origin + sofaW * 0.5 + c * pitch;
      const tx = x + sofaW * 0.5 + tableGap + tableW * 0.5;
      // 人面朝银幕（-Z）。坐点在坐垫上。走近点在沙发北沿外，不进这只碰撞盒。
      seats.push({
        x, y, z,
        sitZ: z - 0.05,
        nearZ: z - 1.1,
      });
      tables.push({ x: tx, y, z: z - 0.04 });
      pushBlock(blocks, {
        minX: x - sofaW / 2,
        maxX: x + sofaW / 2,
        minY: y,
        maxY: y + 0.92,
        minZ: z - sofaD / 2,
        maxZ: z + sofaD / 2,
      });
      pushBlock(blocks, {
        minX: tx - tableW / 2,
        maxX: tx + tableW / 2,
        minY: y,
        maxY: y + 0.46,
        minZ: z - 0.04 - tableD / 2,
        maxZ: z - 0.04 + tableD / 2,
      });
    }
  }

  return {
    mass, soffit, carpet, rails, posts, seats, tables, nosings,
    surfaces: { decks, flights },
    span: {
      base,
      deckY,
      zApproachN,
      zTier0,
      zCanopyN,
      zCanopyS,
      west0,
      west1,
      east0,
      east1,
      walkD,
      tierD,
    },
  };
}

// 艺术厅只描述这一层。门帘无碰撞。大屏幕挡人。天花、墙皮、喇叭不挡人。
// 喇叭正面是物体本地 +Z。有 aim 时朝地面中心，否则 yaw 0 朝 +Z（南）。
function describeArt(floor, blocks, cones) {
  const base = floor * STORY;
  const faceN = HALL_A - WALL_T / 2;
  const faceS = HALL_A + WALL_T / 2;
  const walk = base + 0.04;
  // 厅内墙和深灰天棚抬到三倍层高。门帘仍停在原来的天花下沿，不跟着上去。
  const soffit = base + WALL_H * 3 - 0.06;
  const starY = soffit - 0.02;
  const oldSoffit = base + WALL_H - 0.06;
  // 厅内地面和门厅地面的交接线。帘身挂在门洞里，下摆收到这条线的两侧，把接缝盖住。
  const floorJoin = HALL_A - 0.04;
  const curtainZ = floorJoin + 0.068;
  const roomZ0 = NORTH + 0.008;
  const roomZ1 = faceN - 0.01;
  const roomX0 = -INNER + 0.008;
  const roomX1 = INNER - 0.008;
  // 东西内衬凸进厅内 5 厘米。墙皮盖在衬皮前面，四角互相埋进对方，端面不露在厅里。
  const xInL = -INNER + 0.09;
  const xInR = INNER - 0.09;
  const zInN = NORTH + 0.04;
  const zInS = faceN - 0.04;
  const skin = 0.05;
  const bury = 0.04;
  // 墙皮只埋进结构墙 2 厘米，内侧面仍盖住白衬。不穿到楼体外皮。
  const tuck = 0.02;
  // 深灰天棚盖住整厅，南边埋进全高的门墙。上面再垫一块实顶，缝里不再看见天。
  const ceiling = [
    artSlab(xInL - 0.06, xInR + 0.06, starY, starY + 0.012, zInN - 0.06, faceS - 0.02),
  ];
  // 灯罩顶埋进棚底 2 厘米，和展厅射灯同一套灯头。厅内不挂光锥。
  const spotApex = starY + 0.028;
  const spots = [];
  const spotCols = 6;
  const spotRows = 4;
  const spotX0 = xInL + 3.2;
  const spotX1 = xInR - 3.2;
  const spotZ0 = zInN + 4.6;
  const spotZ1 = zInS - 3.2;
  for (let r = 0; r < spotRows; r++) {
    const z = spotZ0 + (spotZ1 - spotZ0) * (r / (spotRows - 1));
    for (let c = 0; c < spotCols; c++) {
      const x = spotX0 + (spotX1 - spotX0) * (c / (spotCols - 1));
      spots.push({ x, z, apex: spotApex });
    }
  }
  // 东西墙各两条斜蓝灯。朝银幕（北）降低，朝进门（南）升高。
  const strips = [];
  function pushStrip(x, yNorth, ySouth) {
    strips.push({
      x0: x,
      y0: base + yNorth,
      z0: zInN + 0.85,
      x1: x,
      y1: base + ySouth,
      z1: zInS - 0.7,
    });
  }
  const westStrip = xInL + 0.07;
  const eastStrip = xInR - 0.07;
  pushStrip(westStrip, 6.4, 10.2);
  pushStrip(westStrip, 8.8, 12.6);
  pushStrip(eastStrip, 6.4, 10.2);
  pushStrip(eastStrip, 8.8, 12.6);
  const lid = [
    artSlab(xInL - 0.08, xInR + 0.08, starY + 0.004, soffit + bury, zInN - 0.08, faceS + 0.02),
  ];
  // 墙皮底埋进楼板。再往下 2 厘米，贴地时不和楼板错开。墙根亮线仍是脚灯打在地面上。
  const wallY0 = walk - 0.14;
  const wallY1 = soffit + bury;
  // 二楼放映间。整个退到门墙后面，厅里只看见墙上一只投光口和一扇窗。
  // 机器在墙后，光从口子穿出去打幕布；口子和窗是在门墙那整块板上现挖的。
  const boothW = 3.2;
  const boothD = 2.4;
  const boothH = 2.45;
  const boothY = base + 5.65;
  const boothFace = faceS + 0.02 - zInS;
  const boothZBack = zInS + boothFace + boothD;
  const lensY = boothY + 0.8;
  const booth = {
    x: 0,
    y: boothY,
    z: zInS,
    zBack: boothZBack,
    face: boothFace,
    w: boothW,
    h: boothH,
    d: boothD,
    // 光从这里出发：门墙内侧那面，投光口中心。
    lens: { x: 0, y: lensY, z: zInS + 0.02 },
    port: { w: 0.4, h: 0.3, y: lensY },
    window: { w: 1.9, h: 0.95, y: boothY + 1.62 },
  };
  // 门墙那面整板在投光口和窗的位置挖空，剩下的分七块。
  const portHalf = booth.port.w / 2;
  const portY0 = booth.port.y - booth.port.h / 2;
  const portY1 = booth.port.y + booth.port.h / 2;
  const winHalf = booth.window.w / 2;
  const winY0 = booth.window.y - booth.window.h / 2;
  const winY1 = booth.window.y + booth.window.h / 2;
  const panelX0 = -DOOR + 0.02;
  const panelX1 = DOOR - 0.02;
  const panelY0 = oldSoffit - 0.04;
  const panelZ0 = zInS;
  const panelZ1 = faceS + 0.02;
  const walls = [
    artSlab(-INNER - tuck, xInL, wallY0, wallY1, NORTH - tuck, zInS + skin),
    artSlab(xInR, INNER + tuck, wallY0, wallY1, NORTH - tuck, zInS + skin),
    artSlab(-INNER - tuck, INNER + tuck, wallY0, wallY1, NORTH - tuck, zInN),
    artSlab(xInL - skin, -DOOR + 0.02, wallY0, wallY1, zInS, faceS + 0.02),
    artSlab(DOOR - 0.02, xInR + skin, wallY0, wallY1, zInS, faceS + 0.02),
    // 门帘仍停在原来的天花下。帘子上面这面墙一直收到厅顶，放映间的口子和窗就开在这里。
    artSlab(panelX0, -winHalf, panelY0, wallY1, panelZ0, panelZ1),
    artSlab(winHalf, panelX1, panelY0, wallY1, panelZ0, panelZ1),
    artSlab(-winHalf, winHalf, panelY0, portY0, panelZ0, panelZ1),
    artSlab(-winHalf, winHalf, portY1, winY0, panelZ0, panelZ1),
    artSlab(-winHalf, winHalf, winY1, wallY1, panelZ0, panelZ1),
    artSlab(-winHalf, -portHalf, portY0, portY1, panelZ0, panelZ1),
    artSlab(portHalf, winHalf, portY0, portY1, panelZ0, panelZ1),
  ];
  // 一层天棚在门墙里的切口。门墙已经全高，天棚南沿埋在墙里，不再另补一条竖边。
  const lips = [
    artSlab(-INNER + 0.02, INNER - 0.02, base + WALL_H - 0.06, base + WALL_H, faceN + 0.012, faceN + 0.055),
  ];
  const curtain = {
    z: curtainZ,
    y0: walk - 0.12,
    y1: oldSoffit - 0.02,
    width: DOOR * 2 + 0.16,
    floorJoin,
  };
  const screenW = 7.11 * 3;
  const screenH = 4 * 3;
  const screenBottom = walk + 0.04;
  const screen = {
    x: 0,
    y: screenBottom + screenH / 2,
    z: NORTH + 0.28,
    w: screenW,
    h: screenH,
    // 没在播时的灰。播完收回这一色。
    idle: 0x5c5b59,
  };
  pushBlock(blocks, artSlab(-screenW / 2, screenW / 2, screenBottom, screenBottom + screenH, screen.z - 0.1, screen.z + 0.05));
  // 脚灯贴在厅内墙皮上。北墙两盏落在屏幕左右边到东西墙的中点；东西墙按整面宽三等分；门两侧墙各居中一盏。
  // 灯心离地半米，光只落在地面。
  const footLift = 0.5;
  const zSpan = zInS - zInN;
  const foots = [
    { role: "foot", x: (xInL - screenW / 2) / 2, z: zInN, y: base, lift: footLift, yaw: 0 },
    { role: "foot", x: (screenW / 2 + xInR) / 2, z: zInN, y: base, lift: footLift, yaw: 0 },
    { role: "foot", x: xInR, z: zInN + zSpan / 3, y: base, lift: footLift, yaw: -Math.PI / 2 },
    { role: "foot", x: xInR, z: zInN + zSpan * 2 / 3, y: base, lift: footLift, yaw: -Math.PI / 2 },
    { role: "foot", x: xInL, z: zInN + zSpan / 3, y: base, lift: footLift, yaw: Math.PI / 2 },
    { role: "foot", x: xInL, z: zInN + zSpan * 2 / 3, y: base, lift: footLift, yaw: Math.PI / 2 },
    { role: "foot", x: (xInL - DOOR) / 2, z: zInS, y: base, lift: footLift, yaw: Math.PI },
    { role: "foot", x: (DOOR + xInR) / 2, z: zInS, y: base, lift: footLift, yaw: Math.PI },
  ];
  // 箱体正面 0.70×1.08，比原来的 0.655×1.008 大一圈；深度从 0.504 收到 0.35。
  // 位置和朝向都不动，所以箱角到东西墙只有 0.518 米：深度不收的话箱体一转就啃进墙皮
  // （原来 0.504 的深度已经插进去 1.4 厘米）。深度让出来的体积由正面凸出的障板、
  // 低音和高音单元补回来，见 js/meshes.js 的 speakerRig。
  const cabW = 0.7;
  const cabH = 1.08;
  const cabD = 0.35;
  const hang = 0.62;
  const margin = 0.6;
  const xL = roomX0 + margin;
  const xR = roomX1 - margin;
  const zN = roomZ0 + margin;
  const zS = roomZ1 - margin;
  // 喇叭从原来的天花下沿再抬高 4 米，仍在天棚下面。
  const ySp = oldSoffit - 0.02 - hang + 4;
  const aimX = 0;
  const aimY = walk;
  const aimZ = (roomZ0 + roomZ1) / 2;
  function corner(id, x, z, feed, gain, delay) {
    const dx = aimX - x;
    const dy = aimY - ySp;
    const dz = aimZ - z;
    const len = Math.hypot(dx, dy, dz) || 1;
    return {
      id, x, y: ySp, z,
      w: cabW, h: cabH, d: cabD,
      aimX, aimY, aimZ,
      ox: dx / len, oy: dy / len, oz: dz / len,
      gain, delay, feed,
    };
  }
  const speakers = [
    corner("FL", xL, zN, "L", 0.7, 0),
    corner("FR", xR, zN, "R", 0.7, 0),
    corner("BL", xL, zS, "RL", 0.46, 0.02),
    corner("BR", xR, zS, "RR", 0.46, 0.02),
  ];
  cones.push(
    { x: -5.5, z: -7.6, y: base },
    { x: 5.5, z: -7.6, y: base },
  );
  const stand = buildViewingStand(floor, { xInL, xInR, zInN, zInS }, blocks);
  artSurfaces = stand.surfaces;
  // 进门后第一面墙是观影台南立面。左右落在厅门两侧，字背贴墙，朝通道挤出。
  const span = stand.span;
  const markY = span ? ((base + 0.04) + (span.deckY - 0.16)) / 2 : 0;
  const markZ = span ? span.zCanopyN + 0.03 : 0;
  return {
    floor,
    baseY: base,
    curtainZ,
    ceiling,
    spots,
    strips,
    lid,
    lips,
    walls,
    curtain,
    foots,
    screen,
    booth,
    speakers,
    stand,
    // 厅内地面和天花只认这只盒子。竖向的门帘不走这里，内外两面各用自己的材质。
    // 东墙、门墙的内侧面。脚灯在这两条墙根收掉，不照进交缝。
    inner: { x0: xInL, x1: xInR, z0: zInN, z1: zInS },
    lit: {
      minX: -INNER - 0.05,
      maxX: INNER + 0.05,
      minZ: NORTH - 0.05,
      maxZ: floorJoin,
      minY: base - 0.08,
      maxY: artWallTopAt(floor) + 0.14,
    },
    // 厅门墙朝门厅的那一面，门东侧居中。字背贴墙，朝南挤出。楼层名仍用 ART_NAME。
    nameSign: {
      text: "趣站放映厅",
      x: (DOOR + INNER) / 2,
      y: base + 2.5,
      z: faceS + 0.03,
      yaw: 0,
      h: 0.78,
      depth: 0.1,
      backlight: true,
    },
    // 观影台下那面墙。左右跟厅门对齐：门左一块，门右一块。字形走 mark。
    marks: span ? [
      {
        text: "<<",
        mark: "<<",
        x: -DOOR,
        y: markY,
        z: markZ,
        yaw: 0,
        h: 0.78,
        depth: 0.1,
        backlight: true,
      },
      {
        text: ">>",
        mark: ">>",
        x: DOOR,
        y: markY,
        z: markZ,
        yaw: 0,
        h: 0.78,
        depth: 0.1,
        backlight: true,
      },
    ] : [],
  };
}

export function buildMuseum(sites, arrange, sortMode) {
  artSurfaces = null;
  const ordered = pickOrdered(sites || [], arrange, sortMode);
  const chosen = ordered.chosen;
  const hangCat = ordered.hangCat;
  const stone = [];
  const white = [];
  const curb = [];
  const liners = [];
  const blocks = [];
  const T = WALL_T;
  const frames = [];
  const cones = [];
  const cursor = { i: 0 };
  let floorCount = 0;
  while (cursor.i < chosen.length && floorCount < 48) {
    const before = cursor.i;
    hangFloor(frames, chosen, cursor, cones, floorCount);
    if (cursor.i === before) break;
    floorCount += 1;
  }
  if (floorCount < 1) floorCount = 1;
  const exhibitFloors = floorCount;
  const artIndex = Math.max(ART_HOME, exhibitFloors);
  floorCount = artIndex + 1;
  const top = (floorCount - 1) * STORY;
  const faceTop = artFaceTop(artIndex);
  const crownTop = artCrownTop(artIndex);
  // 电梯井在 15 层天棚处封死。后窗玻璃只开到 15 层顶（16 楼楼面），16、17 两层的窗洞补成实墙。
  const shaftCeil = top + WALL_H;

  // 两侧墙是双层：靠厅、靠广场各一层，中间留槽。门扇整段待在槽里，不和墙皮交上。
  const parkedLeaf = doorBoxes(1, 0)[0];
  const slotGap = 0.012;
  const pocketClear = 0.07;
  const skinIn = parkedLeaf.minZ - slotGap;
  const skinOut = parkedLeaf.maxZ + slotGap;
  const pocketFar = -parkedLeaf.minX + pocketClear;
  pushBox(stone, -INNER, -pocketFar, SOUTH, SOUTH + T, crownTop);
  pushBox(stone, pocketFar, INNER, SOUTH, SOUTH + T, crownTop);
  pushBox(stone, -pocketFar, -DOOR, SOUTH, skinIn, crownTop);
  pushBox(stone, -pocketFar, -DOOR, skinOut, SOUTH + T, crownTop);
  pushBox(stone, DOOR, pocketFar, SOUTH, skinIn, crownTop);
  pushBox(stone, DOOR, pocketFar, skinOut, SOUTH + T, crownTop);
  for (let f = 0; f < floorCount; f++) {
    const base = f * STORY;
    const next = (f + 1) * STORY;
    const y0 = base + DOOR_H + 0.004;
    pushBox(stone, -pocketFar, -DOOR, skinIn, skinOut, next - y0, "stone", y0);
    pushBox(stone, DOOR, pocketFar, skinIn, skinOut, next - y0, "stone", y0);
  }
  for (let f = 0; f < floorCount; f++) {
    const base = f * STORY;
    pushBox(stone, -DOOR, DOOR, SOUTH, SOUTH + T, STORY - DOOR_H, "stone", base + DOOR_H);
    pushBox(white, -DOOR, DOOR, SOUTH - 0.052, SOUTH - 0.01, STORY - DOOR_H, "white", base + DOOR_H);
  }
  // 15 层往上的两层正面不再留自动门。门洞和门槽补到楼冠，和外墙两侧连成一块。正面不伸出观景台。
  const upperH = crownTop - faceTop;
  pushBox(stone, -DOOR, DOOR, SOUTH, SOUTH + T, upperH, "stone", faceTop);
  pushBox(stone, -pocketFar, -DOOR, skinIn, skinOut, upperH, "stone", faceTop);
  pushBox(stone, DOOR, pocketFar, skinIn, skinOut, upperH, "stone", faceTop);

  const cheek = 0.16;
  const winJamb = (LIFT.carW - LIFT.winW) / 2;
  // 石墙跟到 17 层顶。西侧窗洞只开到 15 层顶（16 楼楼面），再往上是整幅实墙，和下面接上。
  pushBox(stone, -INNER - T, -INNER, NORTH, LIFT.z0 + winJamb, faceTop);
  pushBox(stone, -INNER - T, -INNER, LIFT.z1 - winJamb, SOUTH, faceTop);
  pushBox(stone, -INNER - T, -INNER, NORTH, SOUTH, crownTop - faceTop, "stone", faceTop);
  pushBox(stone, INNER, INNER + T, NORTH, SOUTH, crownTop);
  pushBox(stone, -INNER, INNER, NORTH - T, NORTH, crownTop);
  const corners = [];
  pushBox(corners, -INNER - T, -INNER, SOUTH, SOUTH + T, crownTop);
  pushBox(corners, INNER, INNER + T, SOUTH, SOUTH + T, crownTop);
  pushBox(corners, -INNER - T, -INNER, NORTH - T, NORTH, crownTop);
  pushBox(corners, INNER, INNER + T, NORTH - T, NORTH, crownTop);

  pushBox(curb, INNER + T, PLAZA.maxX + T, SOUTH, SOUTH + T, 0.45, "curb");
  pushBox(curb, PLAZA.minX - T, -INNER - T, SOUTH, SOUTH + T, 0.45, "curb");
  pushBox(curb, PLAZA.maxX, PLAZA.maxX + T, SOUTH + T, PLAZA.maxZ + T, 0.45, "curb");
  pushBox(curb, PLAZA.minX - T, PLAZA.minX, SOUTH + T, PLAZA.maxZ + T, 0.45, "curb");
  pushBox(curb, PLAZA.minX - T, PLAZA.maxX + T, PLAZA.maxZ, PLAZA.maxZ + T, 0.45, "curb");

  const ceilWalls = [];
  for (let f = 0; f < floorCount; f++) {
    const base = f * STORY;
    const h = f === artIndex ? artWallTopAt(f) - base : (f === floorCount - 1 ? WALL_H : STORY);
    const hallList = f === artIndex ? ceilWalls : white;
    // 艺术厅门墙底埋进楼板，底边不悬在走道上面。
    const jambBase = f === artIndex ? base - 0.08 : base;
    const jambH = f === artIndex ? h + 0.08 : h;
    pushBox(hallList, -INNER, -DOOR, HALL_A - T / 2, HALL_A + T / 2, jambH, "white", jambBase);
    pushBox(hallList, DOOR, INNER, HALL_A - T / 2, HALL_A + T / 2, jambH, "white", jambBase);
    pushBox(white, COL_IN, COL_OUT, COL_Z0, COL_Z1, WALL_H, "white", base);
    pushBox(white, -COL_OUT, -COL_IN, COL_Z0, COL_Z1, WALL_H, "white", base);
    if (f === artIndex) continue;
    pushBox(white, -INNER, -DOOR, HALL_B - T / 2, HALL_B + T / 2, h, "white", base);
    pushBox(white, DOOR, INNER, HALL_B - T / 2, HALL_B + T / 2, h, "white", base);
    pushBox(white, 10.1, 10.85, NORTH + 5.6, NORTH + 6.35, WALL_H, "white", base);
    pushBox(white, -10.85, -10.1, NORTH + 5.6, NORTH + 6.35, WALL_H, "white", base);
  }

  // 正面要比门扇再靠大厅 6 厘米，门前那层皮才够 4 厘米，不会被墙盒丢掉。
  const liftFace = LIFT.xDoor + 0.12;
  const liftInner = LIFT.xInner;
  const doorJamb = (LIFT.carW - LIFT.doorW) / 2;
  const leafBox = liftLeaves(0, 0)[0];
  const leafX0 = leafBox.minX;
  const leafX1 = leafBox.maxX;
  const slot = 0.012;
  const pocket = 0.07;
  // 侧墙伸进后墙 2 厘米，端面埋进石墙，不和窗边内墙贴在同一张面上。
  const cheekIn = liftInner - 0.02;
  // 门垛在门扇前后各留一层实墙，中间留槽。两层都厚过 4 厘米，正面才画得出来。
  const skinX0 = leafX1 + 0.004;
  const backX1 = leafX0 - slot;
  const backX0 = LIFT.xDoor - 0.085;
  pushBox(white, cheekIn, liftFace, LIFT.z0 - cheek - 0.02, LIFT.z0 - pocket, shaftCeil, "white");
  pushBox(white, cheekIn, backX1, LIFT.z0 - pocket, LIFT.z0, shaftCeil, "white");
  pushBox(white, skinX0, liftFace, LIFT.z0 - pocket, LIFT.z0, shaftCeil, "white");
  pushBox(white, cheekIn, liftFace, LIFT.z1 + pocket, LIFT.z1 + cheek + 0.02, shaftCeil, "white");
  pushBox(white, cheekIn, backX1, LIFT.z1, LIFT.z1 + pocket, shaftCeil, "white");
  pushBox(white, skinX0, liftFace, LIFT.z1, LIFT.z1 + pocket, shaftCeil, "white");
  pushBox(white, backX0, backX1, LIFT.z0, LIFT.z0 + doorJamb, shaftCeil, "white");
  pushBox(white, skinX0, liftFace, LIFT.z0, LIFT.z0 + doorJamb, shaftCeil, "white");
  pushBox(white, backX0, backX1, LIFT.z1 - doorJamb, LIFT.z1, shaftCeil, "white");
  pushBox(white, skinX0, liftFace, LIFT.z1 - doorJamb, LIFT.z1, shaftCeil, "white");
  blocks.push({
    minX: LIFT.xRear - 0.04,
    maxX: LIFT.xRear + 0.06,
    minZ: LIFT.cz - LIFT.winW / 2,
    maxZ: LIFT.cz + LIFT.winW / 2,
    h: shaftCeil,
  });
  for (let f = 0; f < floorCount; f++) {
    const base = f * STORY;
    const headTop = f === floorCount - 1 ? WALL_H : STORY + 0.036;
    pushBox(white, LIFT.xDoor - 0.06, liftFace, LIFT.cz - LIFT.doorW / 2, LIFT.cz + LIFT.doorW / 2, headTop - DOOR_H - 0.004, "white", base + DOOR_H + 0.004);
  }

  const skin = INNER + T - 0.006;
  liners.push({ minX: -skin, maxX: -DOOR, minZ: SOUTH - 0.052, maxZ: SOUTH - 0.01, h: faceTop });
  liners.push({ minX: DOOR, maxX: skin, minZ: SOUTH - 0.052, maxZ: SOUTH - 0.01, h: faceTop });
  const winJambLiner = (LIFT.carW - LIFT.winW) / 2;
  // 内衬在窗洞边收进 3 厘米，端面不和石墙的窗侧切在同一张面上。
  liners.push({ minX: -INNER - 0.01, maxX: -INNER + 0.05, minZ: NORTH, maxZ: LIFT.z0 + winJambLiner - 0.03, h: faceTop });
  liners.push({ minX: -INNER - 0.01, maxX: -INNER + 0.05, minZ: LIFT.z1 - winJambLiner + 0.03, maxZ: SOUTH - 0.02, h: faceTop });
  liners.push({ minX: INNER - 0.05, maxX: INNER + 0.01, minZ: NORTH, maxZ: SOUTH - 0.02, h: faceTop });
  liners.push({ minX: -skin, maxX: skin, minZ: NORTH - 0.01, maxZ: NORTH + 0.008, h: faceTop });

  const dress = [];
  const bandCorners = [];
  const cap = floorCount > 1 ? STORY - 0.08 : null;
  // 15 层往上再画两层，立面和下面每一层相同。正面不另加观景台。
  const faceFloors = floorCount + 2;
  for (let f = 0; f < faceFloors; f++) {
    const base = f * STORY;
    const storyCap = cap;
    // 最上两层门洞已经封上，竖向线条不再在正中让开一道门。
    const southGap = f < floorCount ? [-2.7, 2.7] : null;
    // 最上两层的窗洞也已经补成实墙，西墙的竖线不再在窗洞处让开。
    const westGap = f < floorCount ? [LIFT.z0 - 0.3, LIFT.z1 + 0.3] : null;
    addFacade(dress, "z", SOUTH + T, 1, -18.35, 18.35, southGap, base, storyCap);
    addFacade(dress, "z", NORTH - T, -1, -18.35, 18.35, null, base, storyCap);
    addFacade(dress, "x", INNER + T, 1, NORTH - 0.2, SOUTH + 0.2, null, base, storyCap);
    addFacade(dress, "x", -INNER - T, -1, NORTH - 0.2, SOUTH + 0.2, westGap, base, storyCap);
    const band = spanY(3.42, 6.32, base, storyCap);
    if (band) {
      const xOut = INNER + T + 0.2;
      const xBand = 18.35;
      const zFront = SOUTH + T + 0.2;
      const zSideS = SOUTH + 0.2;
      const zBack = NORTH - T - 0.2;
      const zSideN = NORTH - 0.2;
      bandCorners.push({ minX: xBand, maxX: xOut, minY: band[0], maxY: band[1], minZ: zSideS, maxZ: zFront });
      bandCorners.push({ minX: -xOut, maxX: -xBand, minY: band[0], maxY: band[1], minZ: zSideS, maxZ: zFront });
      bandCorners.push({ minX: xBand, maxX: xOut, minY: band[0], maxY: band[1], minZ: zBack, maxZ: zSideN });
      bandCorners.push({ minX: -xOut, maxX: -xBand, minY: band[0], maxY: band[1], minZ: zBack, maxZ: zSideN });
    }
  }

  // 后窗是一整块玻璃，只到 15 层顶（16 楼楼面），再往上是补实的石墙。按层切开的话，上下两块之间会留缝，两块叠在同一张面上又会抖。
  dress.push({
    kind: "glass",
    minX: LIFT.xRear + 0.02,
    maxX: LIFT.xRear + 0.06,
    minY: 0.02,
    maxY: faceTop,
    minZ: LIFT.cz - LIFT.winW / 2 - 0.16,
    maxZ: LIFT.cz + LIFT.winW / 2 + 0.16,
  });
  // 落影仍用整块旧屋面。看得见的顶盖是一整块，四角不再留缝。
  const roofLow0 = top + 6.28;
  const roofLow1 = top + 6.72;
  const roofX0 = -19.15;
  const roofX1 = 19.15;
  const roofZ0 = NORTH - 0.85;
  const roofZ1 = SOUTH + T + 0.7;
  dress.push({
    kind: "roof",
    shadowOnly: true,
    minX: roofX0,
    maxX: roofX1,
    minY: roofLow0,
    maxY: roofLow1,
    minZ: roofZ0,
    maxZ: roofZ1,
  });
  const eaveY0 = crownTop;
  const eaveY1 = crownTop + (roofLow1 - roofLow0);
  dress.push({ kind: "roof", minX: roofX0, maxX: roofX1, minY: eaveY0, maxY: eaveY1, minZ: roofZ0, maxZ: roofZ1 });

  const openings = [];
  pushOpening(openings, "z", SOUTH - 0.02, 1, -18.35, 18.35, 2.95, 3.42, [-2.7, 2.7]);
  pushOpening(openings, "z", NORTH + 0.02, -1, -18.35, 18.35, 2.95, 3.42);
  pushOpening(openings, "x", INNER - 0.02, 1, NORTH + 0.2, SOUTH - 0.2, 2.95, 3.42);
  // 电梯和大门之间是实墙，这里不再开一条光缝。
  pushOpening(openings, "x", -INNER + 0.02, -1, NORTH + 0.2, SOUTH - 0.2, 2.95, 3.42, [LIFT.z0 - 0.05, SOUTH + 1]);
  pushOpening(openings, "z", SOUTH - 0.02, 1, -DOOR, DOOR, 0, DOOR_H);

  const beamZ = beamRun(SOUTH, HALL_A, 2).concat(beamRun(HALL_A, HALL_B, 2), beamRun(HALL_B, NORTH, 2));
  for (let f = 0; f < floorCount; f++) {
    for (let i = 0; i < beamZ.length; i++) {
      // 艺术厅天棚不要梁。门厅那一段仍留着。
      if (f === artIndex && beamZ[i] < HALL_A) continue;
      addBeam(dress, beamZ[i], 0.22, f * STORY);
    }
  }
  const handrails = [];
  addStair(blocks, dress, handrails, floorCount);
  for (let f = 1; f < floorCount; f++) addTurnGuard(blocks, dress, handrails, f);
  if (floorCount > 1) addTopClose(blocks, dress, handrails, floorCount - 1);

  const lobes = [];
  for (let f = 1; f < floorCount; f++) {
    const y = f * STORY;
    addDeck(blocks, f);
    lobes.push({ x: 0, z: DECK_CZ, y, r: DECK_R, theta: Math.PI, sweep: Math.PI });
  }

  const stairWall = 0.22;
  const stairHoles = [
    { minX: F1_X0 + 0.12, maxX: F1_X1, minZ: F1_Z0, maxZ: Math.min(F1_Z1, SOUTH - stairWall) },
    { minX: LAND_X0, maxX: Math.min(LAND_X1, INNER - stairWall), minZ: LAND_Z0, maxZ: Math.min(LAND_Z1, SOUTH - stairWall) },
    { minX: F2_X0, maxX: Math.min(F2_X1, INNER - stairWall), minZ: F2_Z0, maxZ: F2_Z1 },
  ];
  // 井道连窗洞一起挖空。楼板外轮廓已经让开这段，这里再切一层，避免旧盒子还留着隔板。
  const shaftHole = { minX: LIFT.xRear - 0.2, maxX: LIFT.xDoor + 0.1, minZ: LIFT.z0 - 0.08, maxZ: LIFT.z1 + 0.08 };
  const outer = { minX: -INNER - 0.02, maxX: INNER + 0.02, minZ: NORTH - 0.02, maxZ: SOUTH + 0.02 };
  const cut = floorCount > 1 ? cutRects(outer, stairHoles.concat([shaftHole])) : [outer];
  const groundCut = cutRects(outer, [shaftHole]);
  const slabs = [];
  const ceils = [];
  const whole = [outer];
  for (let f = 0; f < floorCount; f++) {
    const base = f * STORY;
    if (f === 0) {
      for (let i = 0; i < groundCut.length; i++) {
        const part = groundCut[i];
        slabs.push({ minX: part.minX, maxX: part.maxX, minY: 0.012, maxY: 0.04, minZ: part.minZ, maxZ: part.maxZ });
      }
    }
    if (f < floorCount - 1) {
      const y0 = base + WALL_H - 0.06;
      const mid = base + WALL_H + 0.16;
      const y1 = base + STORY + 0.04;
      for (let i = 0; i < cut.length; i++) {
        const part = cut[i];
        ceils.push({ minX: part.minX, maxX: part.maxX, minY: y0, maxY: mid, minZ: part.minZ, maxZ: part.maxZ });
        slabs.push({ minX: part.minX, maxX: part.maxX, minY: mid, maxY: y1, minZ: part.minZ, maxZ: part.maxZ });
      }
    } else {
      const ceilTop = base + WALL_H;
      for (let i = 0; i < whole.length; i++) {
        const part = whole[i];
        ceils.push({ minX: part.minX, maxX: part.maxX, minY: ceilTop - 0.06, maxY: ceilTop, minZ: part.minZ, maxZ: part.maxZ });
      }
    }
    slabs.push({
      minX: -DOOR + 0.04,
      maxX: DOOR - 0.04,
      minY: base + 0.012,
      maxY: base + 0.04,
      minZ: SOUTH - 0.04,
      maxZ: f === 0 ? SOUTH + T : DECK_CZ,
    });
  }

  // 楼板画成一整块，楼梯孔只有一条边。井道从外轮廓上挖掉，窗洞里没有隔板。
  // 楼梯孔靠墙的角收到墙厚里面，角上不再露楼板。
  // 一层门口收到楼体外皮，不再把室内地面伸到广场上。
  const floorPlates = [];
  const ceilPlates = [];
  floorPlates.push({
    minY: 0.012,
    maxY: 0.04,
    outer: floorOuterPoly(PLAZA.minZ),
    holes: [],
  });
  // 天花和楼板用同一个楼梯孔。孔边上下两截侧面才在同一张面上，不会一深一浅错开一刀。
  const stairCut = stairHolePoly();
  for (let f = 0; f < floorCount; f++) {
    const base = f * STORY;
    if (f < floorCount - 1) {
      const y0 = base + WALL_H - 0.06;
      const mid = base + WALL_H + 0.16;
      const y1 = base + STORY + 0.04;
      ceilPlates.push({
        minY: y0,
        maxY: mid - 0.001,
        outer: roomOuterPoly(true),
        holes: [stairCut],
      });
      floorPlates.push({
        minY: mid,
        maxY: y1,
        outer: floorOuterPoly(DECK_CZ),
        holes: [stairCut],
      });
    } else {
      const ceilTop = base + WALL_H;
      const holes = [];
      if (f === artIndex) {
        // 厅外天棚停在门帘上方。厅内这段挖空，上面才和加高后的空间相通。绕向跟外轮廓一致。
        const xWest = -INNER - 0.02;
        const xEast = INNER + 0.32;
        const zNorth = NORTH - 0.02;
        const zCut = HALL_A - WALL_T / 2 + 0.04;
        holes.push([
          [xWest + 0.04, zCut],
          [xEast - 0.04, zCut],
          [xEast - 0.04, zNorth + 0.04],
          [xWest + 0.04, zNorth + 0.04],
        ]);
      }
      ceilPlates.push({
        minY: ceilTop - 0.06,
        maxY: ceilTop,
        outer: roomOuterPoly(true),
        holes,
      });
      if (f === artIndex) {
        // 井道在这层天棚上封一块板。外轮廓已经把井让出去了，这里补回来。
        ceilPlates.push({
          minY: ceilTop - 0.06,
          maxY: ceilTop,
          outer: [
            [LIFT.xRear + 0.02, LIFT.z1 + 0.04],
            [LIFT.xDoor - 0.02, LIFT.z1 + 0.04],
            [LIFT.xDoor - 0.02, LIFT.z0 - 0.04],
            [LIFT.xRear + 0.02, LIFT.z0 - 0.04],
          ],
          holes: [],
        });
      }
    }
  }

  const plants = [];
  addPlants(plants, floorCount, artIndex);
  for (let f = 1; f < floorCount; f++) addTurnPlant(plants, f);
  const props = addLobbyDress(blocks, floorCount);
  const roomLights = addRoomLights(floorCount);
  const yard = [];
  addPlazaDress(blocks, yard);

  const floorNames = floorTitles(frames, hangCat, floorCount);
  const floorSpans = floorYearSpans(frames, sites, floorCount);
  floorNames[artIndex] = [ART_NAME];

  const zones = [];
  for (let f = 0; f < floorCount; f++) {
    const names = floorNames[f];
    const label = floorLabel(names, f, sortMode, floorSpans[f]);
    zones.push({
      name: label,
      legend: names,
      rank: 3,
      minX: -INNER - 0.3,
      maxX: INNER + 0.3,
      minZ: NORTH - 0.3,
      maxZ: SOUTH + T + 0.3,
      minY: f * STORY - 0.35,
      maxY: f === floorCount - 1 ? artCrownTop(f) : (f + 1) * STORY - 0.15,
    });
    if (f > 0) {
      zones.push({
        name: isArtName(names) ? "观景台 · " + ART_NAME : "观景台 · " + (f + 1) + "楼",
        legend: names,
        rank: 4,
        minX: -DECK_R - 0.45,
        maxX: DECK_R + 0.45,
        minZ: DECK_CZ - 0.3,
        maxZ: DECK_CZ + DECK_R + 0.45,
        minY: f * STORY - 0.35,
        maxY: f * STORY + 2.4,
      });
    }
  }
  zones.push({
    name: "广场",
    legend: [],
    cat: 0,
    rank: 1,
    minX: PLAZA.minX - 0.2,
    maxX: PLAZA.maxX + 0.2,
    minZ: SOUTH - 0.15,
    maxZ: PLAZA.maxZ + 0.2,
    minY: -0.4,
    maxY: 2.3,
  });

  const counts = new Map();
  for (let i = 0; i < ordered.halls.length; i++) counts.set(ordered.halls[i].cat, 0);
  for (let i = 0; i < frames.length; i++) {
    const cat = hangCat[frames[i].siteIndex];
    if (counts.has(cat)) counts.set(cat, counts.get(cat) + 1);
  }
  const legend = [];
  for (let i = 0; i < ordered.halls.length; i++) {
    const hall = ordered.halls[i];
    legend.push({ name: hall.name, cat: hall.cat, count: counts.get(hall.cat) });
  }

  const signs = [
    {
      text: "趣站博物馆",
      x: 0,
      y: DOOR_H + 1.68,
      z: SOUTH + WALL_T + 0.32,
      yaw: 0,
      w: 4.8,
      h: 0.64,
      facade: true,
    },
    {
      text: "入口",
      x: 0,
      y: DOOR_H + 1.02,
      z: SOUTH + WALL_T + 0.32,
      yaw: 0,
      w: 1.4,
      h: 0.4,
      facade: true,
    },
  ];
  for (let f = 0; f < floorCount; f++) {
    signs.push({
      text: (f + 1) + "F",
      x: LIFT.xDoor + 0.14,
      y: f * STORY + DOOR_H + 0.36,
      z: LIFT.cz,
      yaw: Math.PI / 2,
      w: 0.78,
      h: 0.34,
    });
  }
  const art = describeArt(artIndex, blocks, cones);
  if (art.nameSign) signs.push(art.nameSign);
  if (art.marks) {
    for (let i = 0; i < art.marks.length; i++) signs.push(art.marks[i]);
  }

  const walls = stone.concat(corners, white, ceilWalls, curb, blocks);
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    if (w.minX < minX) minX = w.minX;
    if (w.maxX > maxX) maxX = w.maxX;
    if (w.minZ < minZ) minZ = w.minZ;
    if (w.maxZ > maxZ) maxZ = w.maxZ;
  }

  return {
    walls,
    stone,
    corners,
    bandCorners,
    white,
    ceilWalls,
    curb,
    liners,
    blocks,
    frames,
    plants,
    yard,
    cones,
    leds: roomLights.leds,
    sconces: roomLights.sconces,
    dress,
    openings,
    slabs,
    ceils,
    floorPlates,
    ceilPlates,
    extinguishers: props.extinguishers,
    tables: props.tables,
    lobes,
    handrails,
    zones,
    floors: floorCount,
    faceFloors: floorCount + 2,
    art,
    floorNames,
    floorSpans,
    hangCat,
    legend,
    signs,
    // 楼体落影贴外墙，不贴挑出去的屋檐盒子。屋檐另当一层薄板。
    shell: {
      minX: -INNER - T,
      maxX: INNER + T,
      minZ: NORTH - T,
      maxZ: SOUTH + T,
      top: crownTop,
    },
    bounds: { minX, maxX, minZ, maxZ },
    interior: hallInterior(),
    spawn: { x: 0, z: PLAZA_CROSS_Z + 2.8 },
    stair: {
      f1x0: F1_X0,
      f1x1: F1_X1,
      f1z0: F1_Z0,
      f1z1: F1_Z1,
      f2x0: F2_X0,
      f2x1: F2_X1,
      f2z0: F2_Z0,
      f2z1: F2_Z1,
      landX0: LAND_X0,
      landX1: LAND_X1,
      landZ0: LAND_Z0,
      landZ1: LAND_Z1,
      half: HALF,
      run: RUN,
    },
    deck: { x: 0, z: DECK_CZ, r: DECK_R },
  };
}
