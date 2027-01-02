import * as THREE from "../vendor/three.module.min.js";
import { buildGalleryPlantGeometry, GALLERY_PLANT_KINDS } from "./gallery-plants.js";
import { treeGeometry, treeKind, treePose, treeShadowParts } from "./plaza-trees.js";
import { buildBenchGeometry } from "./plaza-bench.js";
import { buildPlazaFlowerGeometry } from "./plaza-flowers.js";
import { buildLobbySetGeometries } from "./lobby-set.js";
import {
  LAMP_AMBI,
  LAMP_AMBI_FAR,
  LAMP_AMBI_NEAR,
  LAMP_ATTEN,
  LAMP_BIAS,
  LAMP_CLAMP,
  LAMP_CONE_IN,
  LAMP_CONE_OUT,
  LAMP_DIRECT,
  LAMP_FILL,
  LAMP_GAIN,
  LAMP_LED_CONE,
  LAMP_LED_DIRECT,
  LAMP_LED_WASH,
  LAMP_SCONCE_DIRECT,
  LAMP_SCONCE_WASH,
  LAMP_ART_FILL,
  LAMP_FOOT_DIRECT,
  LAMP_FOOT_FAR,
  LAMP_FOOT_NEAR,
  LAMP_WASH_IN,
  LAMP_WASH_OUT,
  LAMP_WRAP,
  LAMP_SOFFIT_FADE,
  LAMP_SOFFIT_KEEP,
  LAMP_SEALED_SOFFIT,
  LAMP_SOUTH_HOLD,
  LAMP_SOUTH_SPILL,
  LAMP_PACK_XZ,
  LAMP_PACK_Y,
  LAMPS_PER_FLOOR,
  CAST_EDGE,
  CITY_SHADOW_MAX,
  SHADOW_IN,
  SHADOW_OUT,
  castBox,
  castCylinder,
  dropShadowPose,
  floorLamps,
  lightBlocked,
  packLamp,
  projectShadowXZ,
  shadowHull,
  softenCastSun,
} from "./day.js";
import { CEIL_TILT, DOOR, DOOR_H, FLOOR_TILT, FRAME, FRAME_MARGIN, HALL_A, HALL_B, INNER, LIFT, NORTH, PLAZA, PLAZA_CROSS_Z, PLAZA_PATH, SOUTH, STAIR_LAMP_H, STAIR_LAMP_R, STAIR_LIGHT, STORY, WALL_H, doorBoxes, liftLeaves } from "./layout.js";
import { TRAV_BOTTOM, TRAV_OUTER, buildTravertineGeometries, makeTravertineEnvironment, makeTravertineTextures } from "./travertine-frame.js";

const dummy = new THREE.Object3D();

// 画芯是画框向内收一圈边距。格子跟画芯走。整张原图按自身比例放进格子，不裁切、不拉伸。
export const FRAME_MAT = {
  w: FRAME.w - FRAME_MARGIN * 2,
  h: FRAME.h - FRAME_MARGIN * 2,
};

function commit(mesh) {
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  return mesh;
}

export function wallMesh(walls, material) {
  if (!walls.length) return null;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, walls.length);
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    const h = w.h == null ? WALL_H : w.h;
    const base = w.base || 0;
    dummy.position.set((w.minX + w.maxX) / 2, base + h / 2, (w.minZ + w.maxZ) / 2);
    dummy.scale.set(w.maxX - w.minX, h, w.maxZ - w.minZ);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  return commit(mesh);
}

export function boxMesh(boxes, material) {
  if (!boxes.length) return null;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, boxes.length);
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    dummy.position.set((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, (b.minZ + b.maxZ) / 2);
    dummy.scale.set(b.maxX - b.minX, b.maxY - b.minY, b.maxZ - b.minZ);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  return commit(mesh);
}

/**
 * 洞石地层材质套件（第215轮定稿、第216轮上线）。全部画框共用这一套：
 * 石体 / 黄铜底盒 / 刻字面片都是 MeshStandardMaterial，自带程序化 PMREM 环境；
 * 再挂 attachSun(role room)，让石面继续吃现场射灯的明暗。group 里没有 THREE 灯光。
 */
export function createTravertineMaterials(renderer, shared, role, anisotropy = 8) {
  const envMap = makeTravertineEnvironment(renderer);
  const tex = makeTravertineTextures(anisotropy);
  const stone = new THREE.MeshStandardMaterial({
    name: "trav-stone", map: tex.map,
    roughness: 0.9, metalness: 0, envMap, envMapIntensity: 1.2,
  });
  const plaque = new THREE.MeshStandardMaterial({
    name: "trav-plaque", color: 0xd9b166, roughness: 0.28, metalness: 1.0, envMap, envMapIntensity: 1.15,
  });
  const plaqueFace = new THREE.MeshStandardMaterial({
    name: "trav-plaque-face", map: tex.plaqueFace, roughness: 0.38, metalness: 0.68, envMap, envMapIntensity: 1.05,
  });
  attachSun(stone, shared, role, { physical: true, stoneGrade: true });
  for (const m of [plaque, plaqueFace]) attachSun(m, shared, role, { physical: true });
  attachPlaqueNumbers(plaqueFace, tex.digits, tex.plaqueLayout);
  return { stone, plaque, plaqueFace, envMap, textures: tex };
}

export function allocFrameMeshes(frames, borderMat, matMat, kit, plaqueNumbers = null) {
  const mat = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(FRAME_MAT.w, FRAME_MAT.h),
    matMat,
    frames.length,
  );
  // 没有 kit 的旧路径保留给 tools/selftest.mjs 的旧调用；馆内走 kit（洞石地层）。
  if (!kit) {
    const border = new THREE.InstancedMesh(new THREE.BoxGeometry(FRAME.w, FRAME.h, FRAME.d), borderMat, frames.length);
    return { border, mat };
  }
  const geo = buildTravertineGeometries();
  // 铭牌流水号：frames[i] 的索引就是挂画顺序，编号取 i+1（全馆 0001–2513）。
  // 切排序只改 siteIndex、不动位置，编号天然仍是按挂画顺序递增。
  // 按层拆组后传入的是每帧的全局流水号（第231轮），缺省仍取 i+1。
  const plaqueNos = new THREE.InstancedBufferAttribute(new Float32Array(frames.length), 1);
  for (let i = 0; i < frames.length; i++) plaqueNos.array[i] = plaqueNumbers ? plaqueNumbers[i] : i + 1;
  geo.plaqueFace.setAttribute("aPlaqueNo", plaqueNos);
  const stone = new THREE.InstancedMesh(geo.stone, kit.stone, frames.length);
  const plaque = new THREE.InstancedMesh(geo.plaque, kit.plaque, frames.length);
  const plaqueFace = new THREE.InstancedMesh(geo.plaqueFace, kit.plaqueFace, frames.length);
  stone.name = "travertine-stone";
  plaque.name = "travertine-plaque";
  plaqueFace.name = "travertine-plaque-face";
  return { stone, plaque, plaqueFace, mat };
}

export function writeFrameMeshes(frames, meshes, from, to) {
  const color = new THREE.Color();
  const end = Math.min(frames.length, to);
  if (meshes.stone) {
    // 洞石地层：局部原点就是贴墙的框背，正面 +z；画芯潜进内口凹槽 46.6mm，仍在墙外。
    // 墙位 f.z 仍是旧画框盒心（第226轮起在真实墙面外 30mm），所以局部框背世界位置 = f.z - f.nz * FRAME.d/2，正好落在墙面上。
    const backShift = FRAME.d / 2;
    const stick = TRAV_OUTER.pictureZ - backShift;
    for (let i = from; i < end; i++) {
      const f = frames[i];
      const rotY = f.nz < 0 ? Math.PI : 0;
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(f.x, f.y, f.z - f.nz * backShift);
      dummy.updateMatrix();
      meshes.stone.setMatrixAt(i, dummy.matrix);
      meshes.plaque.setMatrixAt(i, dummy.matrix);
      meshes.plaqueFace.setMatrixAt(i, dummy.matrix);
      dummy.position.set(f.x, f.y, f.z + f.nz * stick);
      dummy.updateMatrix();
      meshes.mat.setMatrixAt(i, dummy.matrix);
      color.set(f.color);
      meshes.mat.setColorAt(i, color);
    }
    return;
  }
  const border = meshes.border;
  const mat = meshes.mat;
  const stick = FRAME.d / 2 + 0.012;
  for (let i = from; i < end; i++) {
    const f = frames[i];
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.position.set(f.x, f.y, f.z);
    dummy.updateMatrix();
    border.setMatrixAt(i, dummy.matrix);
    dummy.rotation.set(0, f.nz < 0 ? Math.PI : 0, 0);
    dummy.position.set(f.x, f.y, f.z + f.nz * stick);
    dummy.updateMatrix();
    mat.setMatrixAt(i, dummy.matrix);
    color.set(f.color);
    mat.setColorAt(i, color);
  }
}

export function finishFrameMeshes(meshes) {
  if (meshes.mat.instanceColor) meshes.mat.instanceColor.needsUpdate = true;
  if (meshes.stone) {
    commit(meshes.stone);
    commit(meshes.plaque);
    commit(meshes.plaqueFace);
  } else {
    commit(meshes.border);
  }
  commit(meshes.mat);
  return meshes;
}

export function frameMeshes(frames, borderMat, matMat, kit) {
  const meshes = allocFrameMeshes(frames, borderMat, matMat, kit);
  writeFrameMeshes(frames, meshes, 0, frames.length);
  return finishFrameMeshes(meshes);
}

// 第231轮：画框按楼层拆成独立 InstancedMesh 组，平时只显示当前层（换层时由馆里切换可见性）。
// 画芯图集只画当前层，其它层的画芯本来是占位纸色、洞石/铜牌/铭牌在馆内又看不到别层，
// 所以只有一个层的组可见时，画面与整馆一起画一致，但顶点数和实例提交量按层摊薄。
// 第233轮：走楼梯换层途中要同时亮「离开的旧层」和「正在进入的新层」。旧层继续用主材质 matMat，
// 新层临时改用同一套着色逻辑的第二份画芯材质 incomingMat（图集纹理与 frameUv 各自独立），到站后再并回主材质。
// 每个组仍只有 4 个 InstancedMesh；全局多出的只有馆里那一份 incomingMat，不给单件展品建材质。
// 返回的 facade 保有原来 mats 用到的接口：material / setColorAt / flushColors / setUv。
export function allocFrameFloors(frames, borderMat, matMat, kit, incomingMat = null) {
  const buckets = new Map();
  for (let i = 0; i < frames.length; i++) {
    const floor = frames[i].floor;
    let bucket = buckets.get(floor);
    if (!bucket) {
      bucket = { floor, indices: [], frames: [] };
      buckets.set(floor, bucket);
    }
    bucket.indices.push(i);
    bucket.frames.push(frames[i]);
  }
  const groups = [];
  const groupOf = new Int32Array(frames.length).fill(-1);
  const localOf = new Int32Array(frames.length).fill(-1);
  for (const bucket of buckets.values()) {
    const plaqueNumbers = bucket.indices.map((i) => i + 1);
    const meshes = allocFrameMeshes(bucket.frames, borderMat, matMat, kit, plaqueNumbers);
    const slot = groups.length;
    for (let k = 0; k < bucket.indices.length; k++) {
      groupOf[bucket.indices[k]] = slot;
      localOf[bucket.indices[k]] = k;
    }
    groups.push({
      floor: bucket.floor, indices: bucket.indices, frames: bucket.frames, meshes, uv: null,
      mode: "primary", primaryUv: null, altUv: null,
    });
  }
  // 全馆图集 uv（长度 frames.length*4）按楼层切片成局部数组。主层与途中进入层各存一份，
  // 谁在用哪份由 g.mode 决定；切换材质时把对应那份写回 geometry 上唯一的 frameUv 实例属性。
  const sliceUv = (g, source) => {
    const out = new Float32Array(g.frames.length * 4);
    for (let k = 0; k < g.frames.length; k++) {
      const o = g.indices[k] * 4;
      const d = k * 4;
      out[d] = source[o];
      out[d + 1] = source[o + 1];
      out[d + 2] = source[o + 2];
      out[d + 3] = source[o + 3];
    }
    return out;
  };
  const ensureAttr = (g) => {
    if (g.uv) return g.uv;
    const attr = new THREE.InstancedBufferAttribute(new Float32Array(g.frames.length * 4), 4);
    attr.setUsage(THREE.DynamicDrawUsage);
    g.meshes.mat.geometry.setAttribute("frameUv", attr);
    g.uv = attr;
    return attr;
  };
  const writeUv = (g, local) => {
    const attr = ensureAttr(g);
    attr.array.set(local);
    attr.needsUpdate = true;
  };
  const useMode = (g, mode) => {
    const alt = mode === "alt" && !!incomingMat;
    g.mode = alt ? "alt" : "primary";
    g.meshes.mat.material = alt ? incomingMat : matMat;
    if (!g.uv) return;
    const local = alt ? g.altUv : g.primaryUv;
    if (local) g.uv.array.set(local);
    g.uv.needsUpdate = true;
  };
  // 只改可见性与材质归属，不重算 uv；单层与「旧层 + 进入层」共用这一处。
  const showFloors = (primaryFloor, incomingFloor = -1) => {
    for (const g of groups) {
      const alt = !!incomingMat && g.floor === incomingFloor && incomingFloor !== primaryFloor;
      const on = g.floor === primaryFloor || alt;
      useMode(g, alt ? "alt" : "primary");
      const m = g.meshes;
      if (m.stone) {
        m.stone.visible = on;
        m.plaque.visible = on;
        m.plaqueFace.visible = on;
      } else {
        m.border.visible = on;
      }
      m.mat.visible = on;
    }
  };
  const facade = {
    material: matMat,
    incomingMaterial: incomingMat,
    groups,
    // 平时只让某一层的画框可见；floor 不在 frames 里（如 -1）时全部隐藏。
    showFloor(floor) {
      showFloors(floor, -1);
    },
    // 换层途中：primaryFloor 继续用主材质/主图集，incomingFloor 临时切到 incomingMat。
    // incomingFloor 与 primaryFloor 相同或为 -1 时退回单层。
    showFloors,
    // 全馆图集 uv（长度 frames.length*4）按楼层切片，写进各组自己的 frameUv 实例属性。
    // 首次调用时建属性（等价于旧版 prepareAtlases 里 geometry.setAttribute 那一步）。
    // 正在用 incomingMat 的组只更新主层缓存，不覆盖它当前显示的进入层 uv。
    setUv(source) {
      for (const g of groups) {
        g.primaryUv = sliceUv(g, source);
        if (g.mode !== "alt") writeUv(g, g.primaryUv);
      }
    },
    // 只给某一层（正在进入的新层）准备独立的 uv；此刻它若正用 incomingMat 就立即生效。
    setAltUv(floor, source) {
      for (const g of groups) {
        if (g.floor !== floor) continue;
        g.altUv = sliceUv(g, source);
        if (g.mode === "alt") writeUv(g, g.altUv);
      }
    },
    // 仍按全馆下标的帧序号上色，内部换算到所在层的组内下标。
    setColorAt(index, color) {
      const slot = groupOf[index];
      if (slot < 0) return;
      groups[slot].meshes.mat.setColorAt(localOf[index], color);
    },
    flushColors() {
      for (const g of groups) {
        if (g.meshes.mat.instanceColor) g.meshes.mat.instanceColor.needsUpdate = true;
      }
    },
  };
  return facade;
}

// 整张原图放进画芯。比画芯宽则上下留白，比画芯高则左右留白。
export function containRect(srcW, srcH, dstW, dstH) {
  const srcRatio = srcW / srcH;
  const dstRatio = dstW / dstH;
  if (srcRatio >= dstRatio) {
    const w = dstW;
    const h = dstW / srcRatio;
    return { x: 0, y: (dstH - h) / 2, w, h };
  }
  const h = dstH;
  const w = dstH * srcRatio;
  return { x: (dstW - w) / 2, y: 0, w, h };
}

// 图集格子要用整数像素，取整又不能改掉画芯比例：格子比画芯窄一点点，
// 370×180 的图按宽铺满时上下就会各露出一行纸色，看着像没铺满。
export function atlasGrid(count, maxSize) {
  const limit = Math.max(64, maxSize || 4096);
  const need = Math.max(1, count);
  for (let cellH = 360; cellH >= 18; cellH -= 18) {
    const cellW = Math.round((cellH * FRAME_MAT.w) / FRAME_MAT.h);
    if (cellW > limit) continue;
    const cols = Math.max(1, Math.floor(limit / cellW));
    const rows = Math.ceil(need / cols);
    if (rows * cellH <= limit) return { cols, rows, cellW, cellH };
  }
  const cellH = 18;
  const cellW = Math.round((cellH * FRAME_MAT.w) / FRAME_MAT.h);
  const cols = Math.max(1, Math.floor(limit / cellW));
  return { cols, rows: Math.ceil(need / cols), cellW, cellH };
}

const FRAME_EXT = /\.(webp|jpe?g|png|gif|avif)$/i;

// 没配图，或配图拉不下来时，画芯共用这一张。地址仍要过 usableFrameImage。
export const FALLBACK_FRAME_IMAGE = "https://img.youquhome.com/wupeitu.webp";

// 画芯只收图片站的 https 地址。本地 data/frames 仍可用，给还没改地址的清单兜底。
export function usableFrameImage(src) {
  if (!src || typeof src !== "string") return "";
  if (/^data\/frames\/\d+\.(webp|jpe?g|png|gif|avif)$/i.test(src)) return src;
  let url;
  try {
    url = new URL(src);
  } catch {
    return "";
  }
  if (url.protocol !== "https:") return "";
  if (!/(^|\.)youquhome\.com$/i.test(url.hostname)) return "";
  if (!FRAME_EXT.test(url.pathname)) return "";
  return url.href;
}

export function cellUv(col, row, cols, rows) {
  const u = col / cols;
  const v = 1 - (row + 1) / rows;
  const su = 1 / cols;
  const sv = 1 / rows;
  return [u, v, su, sv];
}

// 全馆每层楼梯角的四款低面数植栽：每款一个 InstancedMesh，几何自带顶点色（盆、土、枝、叶全在一体）。
export function galleryPlantMeshes(plants, material) {
  const groups = new Map();
  for (const p of plants) {
    const kind = p.kind;
    if (!groups.has(kind)) groups.set(kind, { geometry: buildGalleryPlantGeometry(kind), plants: [] });
    groups.get(kind).plants.push(p);
  }
  const meshes = [];
  for (const kind of GALLERY_PLANT_KINDS) {
    const group = groups.get(kind);
    if (!group) continue;
    const mesh = new THREE.InstancedMesh(group.geometry, material, group.plants.length);
    for (let i = 0; i < group.plants.length; i++) {
      const p = group.plants[i];
      dummy.rotation.order = "XYZ";
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(p.s);
      dummy.position.set(p.x, p.y || 0, p.z);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.name = "gallery-plants-" + kind;
    meshes.push(commit(mesh));
  }
  return meshes;
}

const SPOT_R = 1.85;
const SPOT_BASE = 0.048;
// 天花底面在 WALL_H - 0.06。灯罩顶埋进底面 2 厘米，和梁一样不留缝。
const SPOT_APEX_GAP = 0.008;

function spotApex(baseY) {
  return (baseY || 0) + WALL_H - 0.032;
}

function spotConeHeight() {
  return spotApex(0) - SPOT_BASE;
}

export function spotFixtureTop(baseY) {
  return spotApex(baseY) - SPOT_APEX_GAP;
}

let spotPool = null;

// 光斑圆盘的贴图。**不能用 canvas 渐变**：WebKit（iPhone 上 Safari 和 Chrome 都是它）在画渐变时
// 会无条件撒一层逐像素、逐通道的 ±1 噪声（webkit.org bug 310678：为了不让渐变抖动「呼吸」，
// 连纯色渐变也撒），这层噪声在 128px 的小贴图上被放大三倍铺到地面，手机上就是一片彩色小噪点。
// 这里直接算字节，绕过浏览器的渐变光栅器，贴图内容完全由这里决定。
function spotPoolTexture() {
  if (spotPool) return spotPool;
  const size = 256;
  const stops = [
    [0, 1],
    [0.42, 0.92],
    [0.72, 0.38],
    [1, 0],
  ];
  const data = new Uint8Array(size * size * 4);
  const half = size / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x + 0.5 - half) / half;
      const ny = (y + 0.5 - half) / half;
      const r = Math.sqrt(nx * nx + ny * ny);
      let a = 0;
      if (r < 1) {
        a = stops[stops.length - 1][1];
        for (let i = 1; i < stops.length; i++) {
          if (r <= stops[i][0]) {
            const p0 = stops[i - 1][0];
            const p1 = stops[i][0];
            const k = p1 > p0 ? (r - p0) / (p1 - p0) : 1;
            a = stops[i - 1][1] + (stops[i][1] - stops[i - 1][1]) * k;
            break;
          }
        }
      }
      const o = (y * size + x) * 4;
      data[o] = 255;
      data[o + 1] = 255;
      data[o + 2] = 255;
      data[o + 3] = Math.round(Math.min(1, Math.max(0, a)) * 255);
    }
  }
  spotPool = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  spotPool.colorSpace = THREE.SRGBColorSpace;
  spotPool.magFilter = THREE.LinearFilter;
  spotPool.minFilter = THREE.LinearMipmapLinearFilter;
  spotPool.generateMipmaps = true;
  spotPool.needsUpdate = true;
  return spotPool;
}

export function spotHeadMesh(cones, shadeMat, lampMat) {
  if (!cones.length) return null;
  const shadeH = 0.1;
  const lampH = 0.03;
  const shade = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.16, shadeH, 14, 1), shadeMat, cones.length);
  const lamp = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.055, 0.055, lampH, 12, 1), lampMat, cones.length);
  const root = new THREE.Group();
  for (let i = 0; i < cones.length; i++) {
    const apex = spotApex(cones[i].y);
    const bottom = apex - shadeH - SPOT_APEX_GAP;
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.position.set(cones[i].x, bottom + shadeH * 0.5, cones[i].z);
    dummy.updateMatrix();
    shade.setMatrixAt(i, dummy.matrix);
    dummy.position.set(cones[i].x, bottom - lampH * 0.5 - 0.004, cones[i].z);
    dummy.updateMatrix();
    lamp.setMatrixAt(i, dummy.matrix);
  }
  root.add(commit(shade), commit(lamp));
  return root;
}

// 普通展厅射灯的体积光。旧做法是给一只透明圆锥壳上色：视线里的斜面亮度相同，
// 所以它像一块斜插的玻璃。这里只把圆锥当边界，真正的亮度沿视线在锥内做体积积分：
// 穿过越多含尘埃的空气越亮，越靠灯越有光，越靠锥缘越淡。没有阴影贴图，也不读屏。
const SPOT_BEAM_VERT = `
  varying vec3 vBeamHit;
  varying vec3 vBeamApex;
  varying float vBeamH;
  void main() {
#ifdef USE_INSTANCING
    mat4 beamWorld = modelMatrix * instanceMatrix;
#else
    mat4 beamWorld = modelMatrix;
#endif
    vec4 world = beamWorld * vec4(position, 1.0);
    vBeamHit = world.xyz;
    vBeamApex = (beamWorld * vec4(0.0, 0.5, 0.0, 1.0)).xyz;
    vBeamH = length((beamWorld * vec4(0.0, 0.5, 0.0, 0.0)).xyz);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;
const SPOT_BEAM_FRAG = `
  uniform float uTime;
  uniform float uGain;
  uniform float uSteps;
  uniform float uRadius;
  varying vec3 vBeamHit;
  varying vec3 vBeamApex;
  varying float vBeamH;

  float sbHash(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }
  float sbNoise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(sbHash(i), sbHash(i + vec3(1.0, 0.0, 0.0)), f.x),
          mix(sbHash(i + vec3(0.0, 1.0, 0.0)), sbHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
      mix(mix(sbHash(i + vec3(0.0, 0.0, 1.0)), sbHash(i + vec3(1.0, 0.0, 1.0)), f.x),
          mix(sbHash(i + vec3(0.0, 1.0, 1.0)), sbHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
  }

  void main() {
    vec3 ro = cameraPosition;
    vec3 toHit = vBeamHit - ro;
    float tExit = length(toHit);
    if (tExit < 0.02) discard;
    vec3 rd = toHit / tExit;
    float H = vBeamH;
    float slope = uRadius / H;
    vec3 A = vBeamApex;
    vec3 q = ro - A;
    float s0 = -q.y;

    // 解视线与无限延长光锥的交点；s 从灯口 0 到地面 1。
    float a = rd.x * rd.x + rd.z * rd.z - slope * slope * rd.y * rd.y;
    float b = 2.0 * (q.x * rd.x + q.z * rd.z + slope * slope * s0 * rd.y);
    float c = q.x * q.x + q.z * q.z - slope * slope * s0 * s0;
    bool inside = c <= 0.0 && s0 > 0.0 && s0 < H;
    float t0 = 0.0;
    if (!inside) {
      if (c > 0.0) {
        if (a <= 0.000001) discard;
        float disc = b * b - 4.0 * a * c;
        if (disc <= 0.0) discard;
        float root = sqrt(disc);
        t0 = (-b - root) / (2.0 * a);
        if (t0 < 0.0) t0 = (-b + root) / (2.0 * a);
      }
    }
    float t1 = tExit;
    if (abs(rd.y) > 0.0001) {
      float ta = s0 / rd.y;
      float tb = (s0 - H) / rd.y;
      t0 = max(t0, min(ta, tb));
      t1 = min(t1, max(ta, tb));
    }
    if (t1 <= t0 + 0.002) discard;

    // 双面只为让相机走进光里时仍能看见；从外面看只让近壳写入一次，避免内外壳叠两遍。
    if (!gl_FrontFacing && !inside) discard;

    float span = t1 - t0;
    float stepLen = span / max(uSteps, 1.0);
    float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    vec3 tint = vec3(1.0, 0.875, 0.735);
    vec3 acc = vec3(0.0);
    for (int i = 0; i < 16; i++) {
      if (float(i) >= uSteps) break;
      float t = t0 + (float(i) + jitter) * stepLen;
      vec3 p = ro + rd * t;
      float s = (A.y - p.y) / H;
      if (s <= 0.0 || s >= 1.0) continue;
      vec2 radial = p.xz - A.xz;
      float rho = length(radial) / (slope * H * s);
      if (rho >= 1.0) continue;
      // 径向软肩：边缘连续地融进空气，不出现壳的轮廓线。
      float body = smoothstep(1.0, 0.12, rho);
      // 灯口附近空气被照得最亮，越落向地面越淡；同时保留一点整束的可见度。
      float lit = mix(0.12, 1.0, pow(1.0 - s, 1.55));
      // 前向散射：迎着灯看更亮，从灯背后看更淡。
      vec3 across = p - A;
      across.y = abs(across.y) < 0.001 ? 0.001 : across.y;
      float toward = 0.5 - 0.5 * dot(rd, normalize(across));
      float phase = mix(0.34, 1.0, toward);
      vec3 dustSpace = vec3(p.x * 1.25, p.y * 0.82 - uTime * 0.012, p.z * 1.25) + vec3(uTime * 0.006, 0.0, -uTime * 0.004);
      float dust = sbNoise(dustSpace) * 0.7 + sbNoise(dustSpace * 2.3 + 7.1) * 0.3;
      float haze = 0.76 + 0.24 * dust;
      acc += tint * (body * lit * phase * haze * stepLen);
    }
    // 输出走加色混合，只加亮背后的材质；不遮住画面，也不写深度。
    gl_FragColor = vec4(acc * uGain + vec3((jitter - 0.5) / 255.0), 1.0);
  }
`;

export function spotBeamMaterial() {
  // 射灯体积光步数：高档不覆盖，沿用老规矩（桌面 12、粗指针 8）；中/低档由 js/quality.js 在进场前写 8 / 6。
  const forced = Number(globalThis.__sitopiaSpotSteps);
  const steps = forced > 0 ? Math.min(16, forced) : (coarsePointer() ? 8 : 12);
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uGain: { value: 0.15 },
      uSteps: { value: steps },
      uRadius: { value: SPOT_R },
    },
    vertexShader: SPOT_BEAM_VERT,
    fragmentShader: SPOT_BEAM_FRAG,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

export function lightConeMesh(cones, material) {
  if (!cones.length) return null;
  const coneH = spotConeHeight();
  const geometry = new THREE.ConeGeometry(SPOT_R, 1, 32, 1, false);
  const mesh = new THREE.InstancedMesh(geometry, material, cones.length);
  for (let i = 0; i < cones.length; i++) {
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, coneH, 1);
    dummy.position.set(cones[i].x, spotApex(cones[i].y) - coneH / 2, cones[i].z);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  const done = commit(mesh);
  done.renderOrder = 2;
  return done;
}

const LED_R = STAIR_LAMP_R;
const LED_H = STAIR_LAMP_H;

// 圆盘贴在上方平台的天花底面，整圆在楼梯孔北缘之外。光池落在正下方的地面。
export function ledRig(leds, rimMat, glowMat, poolMat) {
  if (!leds || !leds.length) return null;
  const root = new THREE.Group();
  const rim = new THREE.InstancedMesh(new THREE.CylinderGeometry(LED_R, LED_R, LED_H, 28), rimMat, leds.length);
  const glow = new THREE.InstancedMesh(new THREE.CylinderGeometry(LED_R * 0.84, LED_R * 0.84, 0.01, 28), glowMat, leds.length);
  const pool = new THREE.InstancedMesh(new THREE.CircleGeometry(1.45, 28), poolMat, leds.length);
  if (!poolMat.map) {
    poolMat.map = spotPoolTexture();
    poolMat.needsUpdate = true;
  }
  for (let i = 0; i < leds.length; i++) {
    const led = leds[i];
    const cy = (led.y || 0) + led.lift;
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.position.set(led.x, cy, led.z);
    dummy.updateMatrix();
    rim.setMatrixAt(i, dummy.matrix);
    dummy.position.set(led.x, cy - LED_H * 0.5 - 0.002, led.z);
    dummy.updateMatrix();
    glow.setMatrixAt(i, dummy.matrix);
    dummy.rotation.set(FLOOR_TILT, 0, 0);
    dummy.position.set(led.x, led.poolY, led.z);
    dummy.updateMatrix();
    pool.setMatrixAt(i, dummy.matrix);
  }
  pool.renderOrder = 1;
  root.add(commit(rim), commit(glow), commit(pool));
  return root;
}

const rodUp = new THREE.Vector3(0, 1, 0);
const rodDir = new THREE.Vector3();

function placeRod(mesh, index, ax, ay, az, bx, by, bz, thick) {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const len = Math.hypot(dx, dy, dz) || 1e-4;
  const girth = thick || 1;
  rodDir.set(dx / len, dy / len, dz / len);
  dummy.position.set((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);
  dummy.scale.set(girth, len, girth);
  dummy.quaternion.setFromUnitVectors(rodUp, rodDir);
  dummy.updateMatrix();
  mesh.setMatrixAt(index, dummy.matrix);
  dummy.quaternion.identity();
  dummy.rotation.set(0, 0, 0);
  dummy.scale.set(1, 1, 1);
}

// 南墙欧式双头壁灯：圆背板、曲臂、蜡烛和敞口灯罩朝厅内。整体按灯罩中心放大一倍。
export function sconceRig(lamps, brassMat, shadeMat, washMat, poolMat) {
  if (!lamps || !lamps.length) return null;
  const root = new THREE.Group();
  const n = lamps.length;
  const candleMat = new THREE.MeshBasicMaterial({ color: 0xf4eee4 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xf0d7a4, side: THREE.DoubleSide });
  const crystalMat = new THREE.MeshBasicMaterial({ color: 0xd5e7ee });
  const plate = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.055, 0.055, 0.016, 20), brassMat, n);
  const urn = new THREE.InstancedMesh(new THREE.SphereGeometry(0.026, 14, 10), brassMat, n);
  const bird = new THREE.InstancedMesh(new THREE.SphereGeometry(0.018, 10, 8), brassMat, n);
  const head = new THREE.InstancedMesh(new THREE.SphereGeometry(0.01, 8, 6), brassMat, n);
  const stem = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.12, 5), brassMat, n);
  const drop = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.009, 0.02, 0.15, 10), crystalMat, n);
  const finial = new THREE.InstancedMesh(new THREE.SphereGeometry(0.013, 8, 6), brassMat, n);
  const shadeH = 0.11;
  const shades = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.038, 0.074, shadeH, 16, 1, true), shadeMat, n * 2);
  const mouths = new THREE.InstancedMesh(new THREE.CircleGeometry(0.062, 16), glowMat, n * 2);
  const trimTop = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.042, 0.042, 0.008, 14), brassMat, n * 2);
  const trimBot = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.078, 0.078, 0.008, 14), brassMat, n * 2);
  const candles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.011, 0.011, 0.05, 8), candleMat, n * 2);
  const cups = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.02, 0.014, 0.018, 8), brassMat, n * 2);
  const arms = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.007, 0.007, 1, 6), brassMat, n * 4);
  const gems = new THREE.InstancedMesh(new THREE.SphereGeometry(0.011, 6, 5), crystalMat, n * 5);
  const wash = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.92, 0.72), washMat, n);
  const pool = new THREE.InstancedMesh(new THREE.CircleGeometry(1.25, 24), poolMat, n);
  if (!washMat.map) {
    washMat.map = spotPoolTexture();
    washMat.needsUpdate = true;
  }
  if (!poolMat.map) {
    poolMat.map = spotPoolTexture();
    poolMat.needsUpdate = true;
  }
  const sides = [-1, 1];
  const S = 2;
  function put(mesh, index, ox, oy, oz, lx, ly, lz, rx, ry, rz, sx, sy, sz) {
    dummy.rotation.set(rx || 0, ry || 0, rz || 0);
    dummy.scale.set((sx == null ? 1 : sx) * S, (sy == null ? 1 : sy) * S, (sz == null ? 1 : sz) * S);
    dummy.position.set(ox + lx * S, oy + ly * S, oz + lz * S);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
    dummy.quaternion.identity();
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
  }
  for (let i = 0; i < n; i++) {
    const lamp = lamps[i];
    const y = (lamp.y || 0) + lamp.lift;
    const face = lamp.mountZ;
    const x = lamp.x;
    put(plate, i, x, y, face, 0, -0.1, -0.012, Math.PI / 2, 0, 0);
    put(urn, i, x, y, face, 0, -0.055, -0.042);
    put(bird, i, x, y, face, 0, 0.01, -0.055, 0, 0, 0, 0.85, 0.62, 1.25);
    put(head, i, x, y, face, 0, 0.048, -0.078);
    put(stem, i, x, y, face, 0.012, 0.09, -0.05);
    put(drop, i, x, y, face, 0, -0.22, -0.034);
    put(finial, i, x, y, face, 0, -0.308, -0.034);
    put(wash, i, x, y, face, 0, 0, -0.006, 0, Math.PI, 0);
    dummy.rotation.set(FLOOR_TILT, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.position.set(lamp.poolX, lamp.poolY, lamp.poolZ);
    dummy.updateMatrix();
    pool.setMatrixAt(i, dummy.matrix);
    dummy.rotation.set(0, 0, 0);
    const blossoms = [
      [0.0, 0.06, -0.045],
      [0.02, 0.11, -0.04],
      [-0.012, 0.145, -0.048],
    ];
    for (let b = 0; b < blossoms.length; b++) {
      const p = blossoms[b];
      put(gems, i * 5 + b, x, y, face, p[0], p[1], p[2]);
    }
    for (let s = 0; s < sides.length; s++) {
      const side = sides[s];
      const idx = i * 2 + s;
      const lx = side * 0.16;
      const lz = -0.145;
      put(shades, idx, x, y, face, lx, 0, lz);
      put(mouths, idx, x, y, face, lx, -shadeH * 0.5 + 0.008, lz, CEIL_TILT, 0, 0);
      put(trimTop, idx, x, y, face, lx, shadeH * 0.5, lz);
      put(trimBot, idx, x, y, face, lx, -shadeH * 0.5, lz);
      put(candles, idx, x, y, face, lx, -0.082, lz);
      put(cups, idx, x, y, face, lx, -0.116, lz);
      const rootX = x + side * 0.028 * S;
      const elbowX = x + side * 0.1 * S;
      const cupX = x + lx * S;
      const armZ = face + lz * S;
      placeRod(arms, i * 4 + s * 2, rootX, y - 0.05 * S, face - 0.04 * S, elbowX, y - 0.1 * S, face - 0.09 * S, S);
      placeRod(arms, i * 4 + s * 2 + 1, elbowX, y - 0.1 * S, face - 0.09 * S, cupX, y - 0.116 * S, armZ, S);
      put(gems, i * 5 + 3 + s, x, y, face, side * 0.1, -0.128, -0.09);
    }
  }
  wash.renderOrder = 2;
  pool.renderOrder = 1;
  mouths.renderOrder = 2;
  root.add(
    commit(plate), commit(urn), commit(bird), commit(head), commit(stem),
    commit(drop), commit(finial), commit(arms), commit(cups), commit(candles),
    commit(shades), commit(mouths), commit(trimTop), commit(trimBot),
    commit(gems), commit(wash), commit(pool),
  );
  return root;
}

export function floorDiscMesh(cones, material) {
  if (!cones.length) return null;
  if (!material.map) {
    material.map = spotPoolTexture();
    material.needsUpdate = true;
  }
  const mesh = new THREE.InstancedMesh(new THREE.CircleGeometry(SPOT_R, 32), material, cones.length);
  for (let i = 0; i < cones.length; i++) {
    dummy.rotation.set(FLOOR_TILT, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.position.set(cones[i].x, (cones[i].y || 0) + SPOT_BASE + 0.006, cones[i].z);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  const done = commit(mesh);
  done.renderOrder = 1;
  return done;
}

export function floorAndCeiling(bounds, floorMat, ceilMat, interior, roomMat) {
  const sx = bounds.maxX - bounds.minX + 8;
  const sz = bounds.maxZ - bounds.minZ + 8;
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cz = (bounds.minZ + bounds.maxZ) / 2;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), floorMat);
  floor.rotation.x = FLOOR_TILT;
  floor.position.set(cx, 0, cz);
  floor.receiveShadow = false;
  let ceil = null;
  let roomFloor = null;
  if (interior) {
    const rw = interior.maxX - interior.minX;
    const rd = interior.maxZ - interior.minZ;
    const rx = (interior.minX + interior.maxX) / 2;
    const rz = (interior.minZ + interior.maxZ) / 2;
    roomFloor = new THREE.Mesh(new THREE.PlaneGeometry(rw, rd), roomMat || floorMat);
    roomFloor.rotation.x = FLOOR_TILT;
    roomFloor.position.set(rx, 0.018, rz);
    roomFloor.receiveShadow = false;
    ceil = new THREE.Mesh(new THREE.PlaneGeometry(rw, rd), ceilMat);
    ceil.rotation.x = CEIL_TILT;
    ceil.position.set(rx, WALL_H, rz);
    ceil.receiveShadow = false;
  }
  return { floor, ceil, roomFloor };
}

function glslNum(n) {
  const text = String(n);
  return text.includes(".") || text.includes("e") ? text : text + ".0";
}

// WebGL2 可以循环取灯、按下标取城市影子。WebGL1 有的显卡编不过，仍逐段展开。
// 展开后再乘上每一种材质，第一次进馆会在主线程里连着卡几十秒。
let sunIndexLoops = false;

export function allowSunIndexLoops(on) {
  sunIndexLoops = !!on;
}

function sunVariant(role) {
  const cast = role && role.cast && role.cast.value > 0.5 ? "c" : "";
  const lamp = role && role.lamps && role.lamps.value > 0.5 ? "l" : "";
  // 地面材质才吃门外暖灯溢光。源码多一段自然要单独编、单独缓存，不能和同 role 的墙面混用。
  const spill = role && role.spill && role.spill.value > 0.5 ? "s" : "";
  return (sunIndexLoops ? "w" : "u") + cast + lamp + spill;
}

function lampSamples(acc) {
  const packX = glslNum(LAMP_PACK_XZ * 2);
  const packZ = glslNum(LAMP_PACK_XZ);
  const packY = glslNum(LAMP_PACK_Y);
  const body = (indexExpr) => `{
      vec4 L = texture2D(uLamps, vec2((${indexExpr} + 0.5) * uLampInv.x, rowV));
      if (L.a > 0.25) {
        vec3 lampPos = vec3(L.r * ${packX} - ${packZ}, L.g * ${packY}, L.b * ${packX} - ${packZ});
        vec3 toL = lampPos - vSunW;
        float dist2 = dot(toL, toL);
        float dist = sqrt(max(dist2, 1e-6));
        vec3 ldir = toL / dist;
        float wrap = clamp(dot(nrm, ldir) * ${glslNum(LAMP_WRAP)} + ${glslNum(LAMP_BIAS)}, 0.0, 1.0);
        if (L.a < 0.5) {
          float pool = smoothstep(${glslNum(LAMP_FOOT_FAR)}, ${glslNum(LAMP_FOOT_NEAR)}, dist);
          float below = smoothstep(-0.08, 0.42, ldir.y);
          float upFace = smoothstep(0.45, 0.85, nrm.y);
          // 脚灯那摊光在四面墙根一样收：贴着墙的 0.02–0.16 米压暗，
          // 光池才会离墙留出一小段，四堵墙的墙根看起来是同一种落法。
          float seam = 1.0;
          float wallGap = min(min(vSunW.x - uArtSeam.x, uArtSeam.y - vSunW.x),
            min(vSunW.z - uArtSeam.z, uArtSeam.w - vSunW.z));
          if (wallGap > 0.0 && wallGap < 0.2) seam = smoothstep(0.02, 0.16, wallGap);
          ${acc} += below * pool * ${glslNum(LAMP_FOOT_DIRECT)} * upFace * seam;
        } else if (!footOnly) {
          float aim = max(ldir.y, 0.0);
          float down = smoothstep(${glslNum(LAMP_CONE_IN)}, ${glslNum(LAMP_CONE_OUT)}, aim);
          float atten = 1.0 / (1.0 + dist2 * ${glslNum(LAMP_ATTEN)});
          float ambi = smoothstep(${glslNum(LAMP_AMBI_FAR)}, ${glslNum(LAMP_AMBI_NEAR)}, dist) * ${glslNum(LAMP_AMBI)};
          float add = wrap * down * atten * ${glslNum(LAMP_DIRECT)};
          if (L.a < 0.9) {
            float face = smoothstep(${glslNum(LAMP_WASH_IN)}, ${glslNum(LAMP_WASH_OUT)}, wrap);
            if (L.a > 0.7) {
              float wide = smoothstep(${glslNum(LAMP_CONE_IN)}, ${glslNum(LAMP_LED_CONE)}, aim);
              add = wrap * wide * atten * ${glslNum(LAMP_LED_DIRECT)} + face * atten * ${glslNum(LAMP_LED_WASH)};
            } else {
              add = wrap * down * atten * ${glslNum(LAMP_SCONCE_DIRECT)} + face * atten * ${glslNum(LAMP_SCONCE_WASH)};
            }
          }
          ${acc} += add + ambi;
        }
      }
    }`;
  if (sunIndexLoops) return `for (int i = 0; i < int(uLampN); i++) ${body("float(i)")}`;
  const parts = [];
  for (let i = 0; i < LAMPS_PER_FLOOR; i++) parts.push(body(i + ".0"));
  return parts.join("\n");
}

function cityMaskLines() {
  if (sunIndexLoops) {
    // uCity[i].z 会被编成 i.z，下标是整数，编不过。先取出整格再取分量。
    return `for (int i = 0; i < int(uCityN); i++) {
      vec4 city = uCity[i];
      mask = max(mask, volumeMask(p, dir, vec2(city.x, city.z), vec2(city.y, city.w), uCityH[i]));
    }`;
  }
  const lines = [];
  for (let i = 0; i < CITY_SHADOW_MAX; i++) {
    lines.push(
      `mask = max(mask, volumeMask(p, dir, vec2(uCity[${i}].x, uCity[${i}].z), vec2(uCity[${i}].y, uCity[${i}].w), uCityH[${i}]));`,
    );
  }
  return lines.join("\n");
}

// 没接放映厅调光的那一片材质共用这只 uniform，值恒为 1。
const UNIT_DIM = { value: 1 };
// 不吃幕布反光的材质共用这只 uniform，值恒为 0：厅里那摊反光只给地面和观影台。
const NO_WASH = { value: 0 };

// ── 普通展厅的新光：只挂在普通地台和普通天棚上 ──────────────────────────────
// 不铺贴图，也不开阴影贴图或后处理。石面完全是世界坐标的算术；光只改写原有
// MeshBasic 材质的 outgoingLight（已经过真实灯具 uLamps 的照射），所以放映厅、
// 馆外、天空、广场、人物和其它所有没有显式挂 gallery 的材质一位都不变。
// 白墙、墙框不叠这里的手绘冷暖：它们继续吃原有灯照，避免同一面墙上下分色，
// 也让展墙和楼梯井的南、东墙保持同一种材质反应。
// 命名统一带 gy / uGallery，免得和阳光、灯具已有的 GLSL 重名。
const GALLERY_TILE = 1.0;

// 无贴图的梯度噪声。返回值约 [-1,1]，四个八度已经够做石纹的大块云斑与褶曲，
// 不再叠更细的倍频；细颗粒的强度按屏幕像素覆盖的地面宽度衰减，远处不会闪。
function galleryNoiseGLSL() {
  return `
vec2 gyHash(vec2 p, float seed) {
  vec3 p3 = fract(vec3(p.xy, seed) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yxz + 33.33);
  return fract((p3.xxy + p3.yxx) * p3.zyx).xy;
}
float gyNoise(float px, float py, float seed) {
  vec2 p = vec2(px, py);
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(gyHash(i, seed) * 2.0 - 1.0, f);
  float b = dot(gyHash(i + vec2(1.0, 0.0), seed) * 2.0 - 1.0, f - vec2(1.0, 0.0));
  float c = dot(gyHash(i + vec2(0.0, 1.0), seed) * 2.0 - 1.0, f - vec2(0.0, 1.0));
  float d = dot(gyHash(i + vec2(1.0, 1.0), seed) * 2.0 - 1.0, f - vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y) * 1.41;
}
float gyFbm2(float px, float py, float seed) {
  vec2 p = vec2(px, py);
  float total = gyNoise(p.x, p.y, seed);
  float norm = 1.0;
  float amp = 0.5;
  vec2 q = p * 2.02 + vec2(7.13, -3.71);
  total += amp * gyNoise(q.x, q.y, seed + 131.0);
  norm += amp;
  return total / norm;
}
float gyFbm3(float px, float py, float seed) {
  vec2 p = vec2(px, py);
  float total = gyNoise(p.x, p.y, seed);
  float norm = 1.0;
  float amp = 0.5;
  vec2 q = p * 2.02 + vec2(7.13, -3.71);
  total += amp * gyNoise(q.x, q.y, seed + 131.0);
  norm += amp;
  amp = 0.25;
  q = p * 4.0804 + vec2(14.26, -7.42);
  total += amp * gyNoise(q.x, q.y, seed + 262.0);
  norm += amp;
  return total / norm;
}
float gyFbm4(float px, float py, float seed) {
  vec2 p = vec2(px, py);
  float total = gyNoise(p.x, p.y, seed);
  float norm = 1.0;
  float amp = 0.5;
  vec2 q = p * 2.02 + vec2(7.13, -3.71);
  total += amp * gyNoise(q.x, q.y, seed + 131.0);
  norm += amp;
  amp = 0.25;
  q = p * 4.0804 + vec2(14.26, -7.42);
  total += amp * gyNoise(q.x, q.y, seed + 262.0);
  norm += amp;
  amp = 0.125;
  q = p * 8.242408 + vec2(21.39, -11.13);
  total += amp * gyNoise(q.x, q.y, seed + 393.0);
  norm += amp;
  return total / norm;
}
`;
}

// 1 m × 1 m 一块的暖灰程序石。返回显示域 RGB（0..1），由调用处转回线性工作域。
// 每块砖：独立的取石偏移 + 可选镜像、云斑、矿物色温、烟灰色石英脉、浅色方解石细丝；
// 边缘有很轻的磨圆暗边、2 mm 半缝（4 mm 灰缝）。石纹到砖边即止，不跨缝，
// 但照明是连续的：玻璃质砖缝与石面接受同一片现场灯光，所以远看还是一整片地面。
function galleryStoneGLSL() {
  const T = glslNum(GALLERY_TILE);
  // 现场灯具在朝上的地面已经由原 lampSamples 求和。这里把它的相对强弱当作
  // 连续光池的驱动：背光处有较亮的漫射底光，灯下的增益则柔和收顶。
  return `
vec3 gyStoneDisplay(vec2 wp, float rawLamp) {
  const float T = ${T};
  vec2 g = wp / T + vec2(0.5);
  vec2 ti = floor(g);
  vec2 l = (g - ti) * T;
  vec2 hOff = gyHash(ti, 1201.0);
  vec2 hMir = gyHash(ti, 1301.0);
  vec2 hTone = gyHash(ti, 1409.0);
  // 同一块板内是一个连续的坐标补丁；翻面、平移都只属于这一块。
  float Xw = (l.x - 0.5 * T) * (hMir.x > 0.5 ? -1.0 : 1.0) + (hOff.x - 0.5) * 9.5;
  float Zw = (l.y - 0.5 * T) * (hMir.y > 0.5 ? -1.0 : 1.0) + (hOff.y - 0.5) * 9.5;

  // 屏幕像素在地面上的世界足迹。细纹和砖缝都靠它抗锯齿，跟相机朝向、远近无关。
  float fwX = max(fwidth(wp.x), 1e-5);
  float fwZ = max(fwidth(wp.y), 1e-5);
  float footprint = max(fwX, fwZ);
  float grainFade = 1.0 - smoothstep(0.025, 0.070, footprint);

  // —— 石基质：暖灰底，低对比的云斑 ——
  float cloud = gyFbm4(Xw * 0.78 + 13.1, Zw * 0.78 + 6.7, 301.0);
  float cloud2 = gyFbm4(Xw * 2.45 + 4.2, Zw * 2.45 + 9.8, 517.0);
  float cloud3 = gyFbm3(Xw * 6.6 + 3.3, Zw * 6.6 + 2.1, 541.0);
  float grain = gyNoise(Xw * 64.0 + 1.3, Zw * 64.0 + 5.8, 811.0);
  float grain2 = gyNoise(Xw * 117.0 + 8.3, Zw * 117.0 + 2.8, 829.0);
  // 云斑只做很轻的明暗；展厅的材质语言是柔和低对比，不追照片级石头的重花。
  float mottling = 1.0 + 0.118 * cloud + 0.052 * cloud2 + 0.028 * cloud3 * grainFade;
  mottling += (0.042 * grain + 0.020 * grain2) * grainFade;
  vec3 albedo = vec3(180.0, 175.0, 165.0) / 255.0 * mottling;
  float tintField = gyFbm3(Xw * 1.15 + 2.9, Zw * 1.15 + 5.4, 967.0);
  albedo.r *= 1.0 + 0.018 * tintField;
  albedo.b *= 1.0 - 0.025 * tintField;

  // —— 主脉：各向异性域扭曲把一族流纹折成烟灰色矿脉 ——
  float warpX = gyFbm4(Xw * 0.52 + 8.3, Zw * 0.52 + 1.7, 41.0);
  float warpZ = gyFbm4(Xw * 0.52 + 2.1, Zw * 0.52 + 9.4, 97.0);
  float U = Xw + 0.28 * warpX + 0.10 * warpZ;
  float V = Zw + 0.29 * warpZ - 0.06 * warpX;
  float a = 0.84 * U + 0.54 * V;
  float b = -0.54 * U + 0.84 * V;
  float turb = gyFbm4(a * 0.98 + 7.0, b * 1.10 + 3.0, 173.0);
  float turbFine = gyFbm3(a * 2.7 + 1.0, b * 1.9 + 4.0, 211.0);
  float phase1 = 2.08 * a + 0.86 * turb + 0.25 * turbFine;
  float s1 = abs(sin(3.14159265 * phase1));
  float swell = gyFbm3(a * 0.46 + 5.1, b * 0.78 + 1.2, 223.0);
  float width1 = 0.030 + 0.076 * smoothstep(-0.12, 0.32, swell);
  float wax = gyFbm3(a * 0.62 + 3.6, b * 1.04 + 8.4, 271.0);
  float amp1 = 0.34 + 0.66 * smoothstep(-0.24, 0.30, wax);
  float q1 = s1 / width1;
  float halo1 = exp(-q1 * q1 / 12.96);
  float core1 = exp(-q1 * q1);
  float nucleus1 = exp(-q1 * q1 / 0.1156);
  float echoD = (s1 - 0.072) / (width1 * 0.29);
  float echo1 = exp(-echoD * echoD);
  float veinTex = 1.0 + (0.10 * grain + 0.05 * grain2) * grainFade;
  // 墨色只到浅烟灰的程度：看得清流纹，但不压过墙面和画框。
  float veinA = clamp(amp1 * (0.085 * halo1 + 0.175 * core1 + 0.100 * nucleus1 + 0.040 * echo1), 0.0, 0.42);
  veinA = clamp(veinA * veinTex, 0.0, 0.50);
  albedo = mix(albedo, vec3(112.0, 106.0, 96.0) / 255.0, veinA);

  // —— 次脉：更细、更稀的一组冷灰丝，斜穿主流纹 ——
  float c = -0.42 * U + 0.91 * V;
  float d2 = 0.91 * U + 0.42 * V;
  float turb2 = gyFbm4(c * 1.22 + 2.2, d2 * 1.22 + 6.1, 389.0);
  float phase2 = 1.94 * c + 0.82 * turb2;
  float s2 = abs(sin(3.14159265 * phase2));
  float wax2 = gyFbm3(c * 0.72 + 1.4, d2 * 0.95 + 8.2, 449.0);
  float amp2 = 0.24 + 0.76 * smoothstep(-0.12, 0.36, wax2);
  float swell2 = gyFbm3(c * 0.55 + 6.8, d2 * 0.52 + 3.3, 457.0);
  float width2 = 0.017 + 0.036 * smoothstep(-0.10, 0.32, swell2);
  float q2 = s2 / width2;
  float core2 = exp(-q2 * q2);
  float halo2 = exp(-q2 * q2 / 10.24);
  float veinB = clamp(amp2 * (0.042 * halo2 + 0.105 * core2), 0.0, 0.16);
  albedo = mix(albedo, vec3(128.0, 128.0, 123.0) / 255.0, veinB);

  // 少量浅色方解石细丝，让暗脉里还能透出一点亮，而不是全是黑线。
  float wispD = (s1 - 0.105) / (width1 * 0.18);
  float brightWisp = clamp(amp1 * exp(-wispD * wispD) * 0.090, 0.0, 0.070);
  albedo = mix(albedo, vec3(218.0, 212.0, 198.0) / 255.0, brightWisp);

  // —— 每一块的采石/烧成差异：只是一点点的明度、冷暖，不拼成花棋盘 ——
  float tileGain = 0.975 + 0.050 * hTone.x;
  float tileWarmth = hTone.y - 0.5;
  albedo *= tileGain;
  albedo.r *= 1.0 + 0.024 * tileWarmth;
  albedo.b *= 1.0 - 0.032 * tileWarmth;

  // 磨圆的砖棱：靠边最后 8 mm 很轻地收暗。
  float edge = min(min(l.x, T - l.x), min(l.y, T - l.y));
  albedo *= 1.0 - 0.035 * exp(-edge / 0.008);

  // —— 2 mm 半缝、砖两侧合成 4 mm 凹缝，解析抗锯齿 ——
  float distX = min(l.x, T - l.x);
  float distZ = min(l.y, T - l.y);
  float covX = clamp((0.002 + 0.5 * fwX - distX) / fwX, 0.0, 1.0);
  float covZ = clamp((0.002 + 0.5 * fwZ - distZ) / fwZ, 0.0, 1.0);
  float joint = covX + covZ - covX * covZ;
  joint *= 1.0 - 0.32 * smoothstep(0.008, 0.024, footprint);
  albedo = mix(albedo, vec3(132.0, 125.0, 115.0) / 255.0, joint);

  // —— 照明：抬亮的漫射底光 + 现场灯位驱动的暖白光池 ——
  // 用的是朝上石面已经采到的现场灯光强度 rawLamp；底光先把无灯与弱灯处从灰黑里托起来，
  // 再由灯池平滑补上暖白。指数收顶让灯位越亮加得越少、越趋近固定上限，
  // 背光与灯下只差一段柔和的暖冷和明暗，不会在灯下继续堆成烧白的强对比。
  // 光池跟着世界坐标与真实灯位走，不是屏幕固定光斑，也没有单灯的硬边。
  float glow = 1.0 - exp(-rawLamp * 2.5);
  vec3 light = vec3(0.620, 0.625, 0.635)
             + vec3(0.400, 0.360, 0.280) * glow;
  return clamp(albedo * light, 0.0, 1.0);
}
`;
}

function galleryMainGLSL(mode) {
  if (mode === "floor") {
    // plateMat 也供电梯轿厢地面、各层观景台顶面、门口外半截门槛和楼板外沿使用。
    // 内墙围出的真正厅内楼板（轿厢底部单独让开）才换程序石；轿厢仍吃室内灯，
    // 其余朝上的厅外楼板面（观景台、外门槛、外圈板沿）只吃当前时辰的自然光。
    const cabDeep = LIFT.carW - 0.08;
    return `
    bool gyInCab = vSunW.x > ${glslNum(LIFT.xInner + 0.05)} && vSunW.x < ${glslNum(LIFT.xDoor - 0.13)}
      && abs(vSunW.z - ${glslNum(LIFT.cz)}) < ${glslNum(cabDeep / 2 + 0.02)};
    // 室内判定须盖住外墙脚下的楼板：楼板伸进外墙皮，墙脚抗锯齿采到的那部分
    // 朝上板面仍属室内楼板；误判成室外会丢掉室内灯照、换自然日光，在墙脚合成亮线。
    // xWest/xEast/zNorth/wallZ 与 layout.js floorOuterPoly 同步；观景台与轮廓外的门槛舌仍是室外。
    // 正面南门洞（|x|<DOOR、z≥SOUTH）的外半截门槛是敞露的室外台面，不随墙脚圈进室内。
    bool gyIndoors = vSunW.x > ${glslNum(-INNER - 0.02)} && vSunW.x < ${glslNum(INNER + 0.32)}
      && vSunW.z > ${glslNum(NORTH - 0.02)} && vSunW.z < ${glslNum(SOUTH + 0.32)}
      && !(vSunW.z >= ${glslNum(SOUTH)} && abs(vSunW.x) < ${glslNum(DOOR)});
    // 程序石只铺普通展层（放映厅在 uGalleryTop 之上，仍走原地面）；厅外朝上的板面不限层高，
    // 最高一层观景台也在 uGalleryTop 之上，所以外面那一支不能套进这个层高范围。
    bool gyGalleryY = vSunW.y < uGalleryTop - 0.25;
    if (gyGalleryY && nrm.y > 0.90 && gyIndoors && !gyInCab) {
      // 显示域石色 → 近似 sRGB 逆变换，之后由 three 的 colorspace_fragment 正常输出。
      outgoingLight = pow(gyStoneDisplay(vSunW.xz, lamp), vec3(2.2));
    } else if (nrm.y > 0.90 && !gyIndoors) {
      // 厅门外的台面、外门槛和外圈板沿头顶是天空：丢掉上面那套室内灯结果，
      // 按室外 open 材质的自然光配方（当日 tint × fill/gain × 太阳朝向）重算。
      // 夜里因此是淡月蓝灰而不是厅灯暖灰，白天吃 fillOpen/gainOpen 随太阳转亮。
      float skyNdl = max(dot(nrm, normalize(uSunDir)), 0.0);
      outgoingLight = diffuseColor.rgb * uSunTint * (uOutdoorFill + uOutdoorGain * skyNdl);
      // 自然光之外只叠一层厅内暖灯从本层南门漫出来的余光；墙、栏杆和天空不吃。
      outgoingLight += diffuseColor.rgb * gyDoorLampSpill(vSunW);
    }`;
  }
  if (mode === "ceiling") {
    // 天棚吃的是浅灰白墙反上来的漫射光：只留很低的中性微暖（R:G:B≈1:0.94:0.89），
    // 不再用奶油黄/橙色染顶。它只在天棚靠墙、靠层间隔墙的一两米内出现，中庭顶仍是深炭灰；
    // 梁不在这个材质里，继续做剪影，于是这层很淡的反光在梁后自然退远。
    return `
    float gyOuterX = max(${glslNum(INNER)} - abs(vSunW.x), 0.0);
    float gyOuterZ = max(min(vSunW.z - (${glslNum(NORTH)}), ${glslNum(SOUTH)} - vSunW.z), 0.0);
    // 两道厅间隔墙只在 x∈[-2.2,2.2] 留门洞；洞口上方没有墙可以反光。
    float gyJamb = smoothstep(${glslNum(DOOR)}, ${glslNum(DOOR + 1.1)}, abs(vSunW.x));
    float gyHx = exp(-gyOuterX / 1.25);
    float gyHz = exp(-gyOuterZ / 1.25);
    float gyHa = exp(-abs(vSunW.z - (${glslNum(HALL_A)})) / 1.05) * gyJamb;
    float gyHb = exp(-abs(vSunW.z - (${glslNum(HALL_B)})) / 1.05) * gyJamb;
    float gyBounce = 1.0 - (1.0 - gyHx) * (1.0 - gyHz) * (1.0 - gyHa) * (1.0 - gyHb);
    outgoingLight += vec3(0.018, 0.017, 0.016) * gyBounce;`;
  }
  throw new Error("未知的展厅光层：" + mode);
}

// 各层门厅石地面的自然光加份：只在 patchSunShader 给程序石地面挂门口光时生效，其它材质仍按各自底材吃光。
const DOOR_FLOOR_GAIN = 2.8;

// 入口自然光向厅内自然淡出的距离曲线：从南门内面向北到肩部沿用原有的距门渐弱曲线，
// 过了肩部不再截断，改接平方反比的拖尾继续向深处渐淡，只在无穷远趋近于零，没有固定消失位置。
// 肩部仍是原曲线的 10.4875 m（南门内面到第一道墙与柱列中点），现在只定衰减曲线的形状，不是照射边界。
const DOOR_DAY_SHOULDER = 10.4875;
// 肩部之后每远 Δ 米，能量乘 1/(1 + Δ²/30)，与 doorNear 同一个柔和尺度；在肩部值与斜率都连续。
const DOOR_DAY_TAIL = 30;

// 厅灯从每层南门漏到门外朝上台面的余光：不是第二套太阳，不改自然光底色或其它材质。
// 几何固定为门槛最亮、沿南向指数渐淡、向两侧随距离摊开；颜色和档位由 day.js 的
// doorSpillTint / doorSpill 按时辰写入：清晨到午后关闭，黄昏原暖色减半，夜晚全量并取冷暖之间的柔暖香槟米灰。
// 单位是线性能量，乘地面底色。
const DOOR_SPILL_REACH = 4.2;
const DOOR_SPILL_SPREAD = 0.38;
function doorLampSpillGLSL() {
  return `// 门外厅灯余晖：dz 是离本层南门面（z=${SOUTH}）往广场方向的米数；颜色与档位随当日时辰变。
vec3 gyDoorLampSpill(vec3 wp) {
  float dz = wp.z - ${glslNum(SOUTH)};
  float d = max(dz, 0.0);
  float fade = exp(-d / ${glslNum(DOOR_SPILL_REACH)});
  float halfW = ${glslNum(DOOR)} + d * ${glslNum(DOOR_SPILL_SPREAD)};
  float side = 1.0 - smoothstep(halfW * 0.55, halfW, abs(wp.x));
  float mouth = smoothstep(-0.02, 0.0, dz);
  return uDoorSpillTint * (uDoorSpillLevel * fade * side * mouth);
}
`;
}

// 顶点前缀里已经声明了 normal，这里不再声明。
function patchSunShader(shader, shared, role, extra) {
  const useCast = !!(role && role.cast && role.cast.value > 0.5);
  const useLamps = !!(role && role.lamps && role.lamps.value > 0.5);
  const useSpill = !!(role && role.spill && role.spill.value > 0.5);
  const gallery = (extra && extra.gallery) || "";
  const avatar = !!(extra && extra.avatar);
  // 洞石专用展示调色：只进石体的片元程序，铜牌与别的 Standard 材质不跟着变。
  const stoneGrade = !!(extra && extra.stoneGrade);
  shader.uniforms.uSunDir = role.dir || shared.dir;
  shader.uniforms.uSunTint = role.tint || shared.tint;
  shader.uniforms.uDoorTint = shared.doorTint;
  shader.uniforms.uDoorLevel = shared.doorLevel;
  shader.uniforms.uDoorFloors = shared.doorFloors;
  shader.uniforms.uBlock = shared.block;
  shader.uniforms.uRoof = shared.roof;
  shader.uniforms.uCity = shared.city;
  shader.uniforms.uCityH = shared.cityH;
  shader.uniforms.uSlab = shared.slab;
  shader.uniforms.uSlabY = shared.slabY;
  shader.uniforms.uShade = shared.shade;
  shader.uniforms.uFill = role.fill;
  shader.uniforms.uGain = role.gain;
  shader.uniforms.uCast = role.cast;
  shader.uniforms.uRoom = shared.roomBox;
  shader.uniforms.uLamps = shared.lamps;
  shader.uniforms.uLampInv = shared.lampInv;
  shader.uniforms.uStory = shared.story;
  shader.uniforms.uLampTint = shared.lampTint;
  shader.uniforms.uDoorSpillTint = shared.doorSpillTint;
  shader.uniforms.uDoorSpillLevel = shared.doorSpillLevel;
  shader.uniforms.uLampMode = role.lamps;
  shader.uniforms.uArtBox = shared.artBox;
  shader.uniforms.uArtY = shared.artY;
  shader.uniforms.uArtSeam = shared.artSeam;
  shader.uniforms.uFootFill = role.footFill || shared.artFill;
  // 放映厅熄灯时按材质压低整块光。别的厅没有这只 uniform，默认 1。
  shader.uniforms.uHallDim = (extra && extra.dim) || UNIT_DIM;
  // 厅里的家具整块都在厅内，压暗就压整件；人身上那份材质全馆共用，站到厅外的
  // 不能跟着黑。传了 `dimInside` 就只压厅的盒子里面那部分，人走出门厅自己亮回来。
  shader.uniforms.uDimInside = { value: extra && extra.dimInside ? 1.0 : 0.0 };
  // 幕布反光只给厅里该吃它的面：地面、观影台。别的材质不传就恒为 0，
  // 免得整间厅连幕布边上那堵墙一起被刷亮。
  shader.uniforms.uScreenK = (extra && extra.screenK) || NO_WASH;
  // 整馆只有一块地面，厅里那块得单独压；厅外的地面一点不受影响。
  shader.uniforms.uHallFloor = (extra && extra.hallFloor) || UNIT_DIM;
  shader.uniforms.uScreenPos = shared.screenPos;
  shader.uniforms.uScreenN = shared.screenN;
  shader.uniforms.uScreenGlow = shared.screenGlow;
  shader.uniforms.uScreenHalf = shared.screenHalf;
  // 同一个幕布反光，三种面按三种份量给：地面/观影台吃整份（`uScreenBase`，默认 1），
  // 东西侧墙和天棚各吃一小份，靠各自材质显式传进来。没传就是 0，一点都不吃。
  shader.uniforms.uScreenBase = { value: extra && extra.screenBase !== undefined ? extra.screenBase : 1 };
  shader.uniforms.uScreenSide = { value: (extra && extra.screenSide) || 0 };
  shader.uniforms.uScreenLid = { value: (extra && extra.screenLid) || 0 };
  if (gallery) shader.uniforms.uGalleryTop = shared.galleryTop;
  if (gallery === "floor") {
    shader.uniforms.uOutdoorFill = (extra && extra.outdoorFill) || role.fill;
    shader.uniforms.uOutdoorGain = (extra && extra.outdoorGain) || role.gain;
  }
  if (sunIndexLoops) {
    shader.uniforms.uLampN = { value: LAMPS_PER_FLOOR };
    shader.uniforms.uCityN = { value: CITY_SHADOW_MAX };
  }
  const vertex = shader.vertexShader.replace(
    "#include <begin_vertex>",
    `#include <begin_vertex>
    vec3 sunN = normal;
    #ifdef USE_INSTANCING
      mat3 sunIM = mat3(instanceMatrix);
      sunN /= vec3(dot(sunIM[0], sunIM[0]), dot(sunIM[1], sunIM[1]), dot(sunIM[2], sunIM[2]));
      sunN = sunIM * sunN;
      vSunW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
    #else
      vSunW = (modelMatrix * vec4(transformed, 1.0)).xyz;
    #endif
    sunN = mat3(modelMatrix) * sunN;
    vSunN = normalize(sunN);`,
  );
  if (vertex === shader.vertexShader) throw new Error("阳光顶点着色器没有对上");
  shader.vertexShader = "varying vec3 vSunN;\nvarying vec3 vSunW;\n" + vertex;
  // Basic 的 outgoingLight 是 reflectedLight.indirectDiffuse；Standard/Physical 是
  // totalDiffuse + totalSpecular + totalEmissiveRadiance（洞石画框用）。两者都接受同一段灯照/阳光系数。
  const BASIC_OUT = "vec3 outgoingLight = reflectedLight.indirectDiffuse;";
  const PHYSICAL_OUT = "vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;";
  const outgoingAnchor = shader.fragmentShader.includes(BASIC_OUT) ? BASIC_OUT : shader.fragmentShader.includes(PHYSICAL_OUT) ? PHYSICAL_OUT : "";
  if (!outgoingAnchor) throw new Error("阳光片元着色器没有对上");
  let fragment = shader.fragmentShader.replace(
    outgoingAnchor,
    `${outgoingAnchor}
    vec3 nrm = normalize(vSunN);
    bool useLamp = uLampMode > 0.5;
    if (uLampMode > 2.5) {
      useLamp = vSunW.y > -0.2;
    } else if (uLampMode > 1.5) {
      useLamp = vSunW.y > -0.2 && vSunW.y < uRoof - 1.0 && vSunW.x > uRoom.x && vSunW.x < uRoom.y && vSunW.z > uRoom.z && vSunW.z < uRoom.w;
    }
    float shade;
    vec3 sunTint = uSunTint;
    // 普通展厅的新光层要读现场灯具的照射量；不受灯照的材质保持 0。
    float lamp = 0.0;
    if (useLamp) {
      float rows = uLampInv.y > 0.0 ? (1.0 / uLampInv.y) : 1.0;
      float u = (vSunW.y + 0.05) / uStory;
      float fy = clamp(floor(u), 0.0, rows - 1.0);
      float southW = 0.0;
      if (abs(vSunW.z - ${glslNum(STAIR_LIGHT.cornerZ)}) < 0.2 && vSunW.x < ${glslNum(STAIR_LIGHT.maxX)}) {
        float west = ${glslNum(STAIR_LIGHT.minX)} - vSunW.x;
        southW = west <= ${glslNum(LAMP_SOUTH_HOLD)} ? 1.0 : 1.0 - smoothstep(${glslNum(LAMP_SOUTH_HOLD)}, ${glslNum(LAMP_SOUTH_HOLD + LAMP_SOUTH_SPILL)}, west);
      }
      float eastW = 0.0;
      if (abs(vSunW.x - ${glslNum(STAIR_LIGHT.cornerX)}) < 0.2 && vSunW.z < ${glslNum(STAIR_LIGHT.cornerZ)} + 0.08) {
        float north = ${glslNum(STAIR_LIGHT.minZ)} - vSunW.z;
        eastW = north <= ${glslNum(LAMP_SOUTH_HOLD)} ? 1.0 : 1.0 - smoothstep(${glslNum(LAMP_SOUTH_HOLD)}, ${glslNum(LAMP_SOUTH_HOLD + LAMP_SOUTH_SPILL)}, north);
      }
      vec3 rimInfo = stairRimInfo(vSunW.xz);
      float rimDist = rimInfo.x;
      float inVoid = stairVoid(vSunW.xz);
      float storyY = mod(max(vSunW.y, 0.0), uStory);
      float soffitDown = max(-nrm.y, 0.0);
      bool faceDown = nrm.y < -0.45;
      // 顶层厅外天棚在楼梯口是封上的。这一小片仍落在井口投影里，按旁边的天棚抬亮。
      if (faceDown && abs(storyY - ${glslNum(WALL_H - 0.06)}) < ${glslNum(LAMP_SEALED_SOFFIT)}) inVoid = 0.0;
      bool highSoffit = faceDown && inVoid < 0.5 && storyY > ${glslNum(WALL_H - LAMP_SOFFIT_KEEP)};
      if (faceDown && inVoid < 0.5 && !highSoffit) {
        float near = 1.0 - smoothstep(0.04, ${glslNum(LAMP_SOFFIT_FADE)}, rimDist);
        nrm = normalize(mix(nrm, vec3(rimInfo.y, 0.0, rimInfo.z), near));
      }
      bool upright = abs(nrm.y) < 0.55;
      bool onRim = upright && rimDist < ${glslNum(STAIR_LIGHT.rim)};
      bool footOnly = uLampMode > 2.5;
      if (!footOnly && abs(nrm.y) > 0.72) {
        footOnly = vSunW.x > uArtBox.x && vSunW.x < uArtBox.y && vSunW.z > uArtBox.z && vSunW.z < uArtBox.w && vSunW.y > uArtY.x && vSunW.y < uArtY.y;
      }
      float rowV = (fy + 0.5) * uLampInv.y;
      ${useLamps ? lampSamples("lamp") : ""}
      float sideW = max(southW, eastW);
      if (onRim) sideW = 1.0;
      if (!footOnly && !(faceDown && inVoid > 0.5) && upright && sideW > 0.0) {
        float next = floor(u) + 1.0;
        float frac = u - floor(u);
        if (next > 0.5 && next < rows - 0.5 && frac > 0.0) {
          float w = frac * frac * (3.0 - 2.0 * frac);
          rowV = (next + 0.5) * uLampInv.y;
          float upper = 0.0;
          ${useLamps ? lampSamples("upper") : ""}
          lamp = mix(lamp, upper, w * sideW);
        }
      }
      if (footOnly) {
        float footBase = uLampMode > 2.5 ? uFootFill : ${glslNum(LAMP_ART_FILL)};
        shade = min(footBase + ${glslNum(LAMP_GAIN)} * lamp, ${glslNum(LAMP_CLAMP)});
      } else {
        shade = min(${glslNum(LAMP_FILL)} + ${glslNum(LAMP_GAIN)} * lamp, ${glslNum(LAMP_CLAMP)});
        float ceilLift = smoothstep(${glslNum(WALL_H - 1.15)}, ${glslNum(WALL_H - 0.28)}, storyY);
        float liftN = max(-nrm.y, 0.0);
        if (faceDown && inVoid > 0.5) ceilLift = 0.0;
        else if (highSoffit) liftN = soffitDown;
        else if (faceDown) ceilLift *= smoothstep(0.06, ${glslNum(LAMP_SOFFIT_FADE)}, rimDist);
        shade = mix(shade, max(shade, 0.94), liftN * ceilLift);
      }
      sunTint = uLampTint;
    } else {
      float ndl = max(dot(nrm, normalize(uSunDir)), 0.0);
      shade = uFill + uGain * ndl;
      if (uCast > 0.5) {
        vec2 p = vSunW.xz;
        vec2 dir = uSunDir.xz;
        vec2 lo = vec2(uBlock.x, uBlock.z);
        vec2 hi = vec2(uBlock.y, uBlock.w);
        bool under = p.x > lo.x && p.x < hi.x && p.y > lo.y && p.y < hi.y;
        float mask = under ? 0.0 : volumeMask(p, dir, lo, hi, uRoof);
        if (!under && uSlabY > 1.0) {
          vec2 at = p + dir * (uSlabY / max(uSunDir.y, 0.05));
          float ix = min(at.x - uSlab.x, uSlab.y - at.x);
          float iz = min(at.y - uSlab.z, uSlab.w - at.y);
          float slabSlack = -min(ix, iz);
          mask = max(mask, 1.0 - smoothstep(${SHADOW_IN}, ${SHADOW_OUT}, slabSlack));
        }
        ${useCast ? cityMaskLines() : ""}
        shade *= mix(1.0, uShade, mask);
      }
    }
    outgoingLight *= sunTint * shade;
    ${stoneGrade ? `{
      // 洞石展示色（对齐定稿效果图 03_洞石地层）：设计稿的洞石是暖米金 / 浅麦色，亮面实测中位
      // 约 RGB(218,199,164)，阴面约 (188,160,122)，纹理里留深色石孔。展厅低照度里原贴图直接
      // 乘灯量会压成黄褐，所以只对石体在出光后补这一段：少收一点饱和、提亮、调成暖米金，再走
      // ACES 压高光。石孔、射灯明暗都保留（凹凸图自第219轮起已去掉），铭牌不参与。改数后须回顶楼普通厅实拍对色。
      vec3 travC = outgoingLight;
      float travL = dot(travC, vec3(0.2126, 0.7152, 0.0722));
      travC = mix(vec3(travL), travC, 0.90);
      travC = travC * vec3(1.470, 1.425, 1.240) + vec3(0.160, 0.118, 0.086);
      travC = clamp((travC * (2.51 * travC + 0.03)) / (travC * (2.43 * travC + 0.59) + 0.14), 0.0, 1.0);
      outgoingLight = travC;
    }` : ""}
    ${avatar ? `{
      // 人物比建筑更怕"一块平色"：天光/灯越是从上方来，头顶与肩面越亮，朝下和背光处收深；
      // 室内再按现场灯量拉开明暗，暗角里不发光。只改人物专用 program，墙、地、家具一位不动。
      float avUp = smoothstep(-0.9, 1.0, nrm.y);
      float avForm = mix(0.77, 1.10, avUp);
      if (useLamp) {
        avForm *= mix(0.86, 1.05, smoothstep(0.0, 1.05, min(lamp, 1.2)));
      } else {
        avForm *= mix(0.92, 1.03, clamp((uFill + uGain) * 0.82, 0.0, 1.0));
      }
      outgoingLight *= avForm;
    }` : ""}
    // 厅的盒子：熄灯压暗和幕布反光都要用它，算一次就够。
    bool inHall = vSunW.x > uArtBox.x && vSunW.x < uArtBox.y &&
      vSunW.z > uArtBox.z && vSunW.z < uArtBox.w &&
      vSunW.y > uArtY.x && vSunW.y < uArtY.y;
    // 厅里的家具整块都在厅内，压暗压整件；人物那份材质全馆共用，传了 uDimInside
    // 的只在盒子里跟着暗，走到门厅、别的厅、广场一点不受影响。
    outgoingLight *= (uDimInside > 0.5 && !inHall) ? 1.0 : uHallDim;
    ${avatar ? `{
      // 放映厅的墙、顶把自然光挡在外面，人物进门还要再收一档；场灯熄到很暗以后这档自动让位，
      // 免得在已经只剩 5% 的厅里把人再乘黑，幕布反光仍按原路单独落在脸上。
      float avHallOff = smoothstep(0.06, 0.42, uHallDim);
      if (inHall) outgoingLight *= mix(1.0, 0.72, avHallOff);
    }` : ""}
    // 全馆共用一块地面。放映厅熄灯时，只压厅里这一片，厅外的走道照旧。
    if (uHallFloor < 0.999) {
      bool inHallFloor = vSunW.x > uArtBox.x && vSunW.x < uArtBox.y &&
        vSunW.z > uArtBox.z && vSunW.z < uArtBox.w &&
        vSunW.y > uArtY.x - 0.5 && vSunW.y < uArtY.y;
      if (inHallFloor) outgoingLight *= uHallFloor;
    }
    // 放映厅幕布把画面打在厅里。只在厅内那只盒子里算，别把整栋楼刷亮。
    if (uScreenGlow.r + uScreenGlow.g + uScreenGlow.b > 0.0005) {
      if (inHall) {
        vec3 toScreen = uScreenPos - vSunW;
        float screenD2 = max(dot(toScreen, toScreen), 0.09);
        vec3 screenDir = toScreen * inversesqrt(screenD2);
        float screenFace = max(dot(nrm, screenDir), 0.0);
        // 幕布面朝厅里，点从厅内往幕布看的方向正好跟它相反。
        float screenFront = smoothstep(-0.15, 0.35, -dot(screenDir, uScreenN));
        // 21 米宽、12 米高的幕布不是点光：余弦别压到二次，衰减也放缓成 1/d，
        // 观影台靠后那几排还留得下一层亮，不是只有幕布脚下一圈。
        float screenWash = (0.35 + 0.65 * screenFace) * screenFront / (1.0 + 0.22 * sqrt(screenD2));
        // 东西侧墙和天棚要另算。它们离幕布中心永远有十七八米，按中心算出来只是一层
        // 死板的均匀亮，看不出"靠幕布那头更亮"。所以先取幕布这块 21×12 矩形上离它
        // 最近的一点（x、y 各自夹进幕布范围内，z 就是幕布面），再按到那一点的距离收：
        // 侧墙靠幕布那头约 7 米，往门厅走能到 24 米，差三倍多，梯度才出得来。
        vec3 nearPt = vec3(
          clamp(vSunW.x, -uScreenHalf.x, uScreenHalf.x),
          clamp(vSunW.y, uScreenPos.y - uScreenHalf.y, uScreenPos.y + uScreenHalf.y),
          uScreenPos.z
        );
        vec3 nearDir = nearPt - vSunW;
        float nearD2 = max(dot(nearDir, nearDir), 0.16);
        float nearD = sqrt(nearD2);
        vec3 nearN = nearDir / nearD;
        // 侧墙只认法线朝 ±x 的面：幕布自己那堵墙和门墙是 ±z，不吃这一份。分母里的
        // 0.25 是把 1/d 收快一点，好让"近的那头亮、往门厅走越来越淡"看得出来。
        // 侧墙横着接到北墙，不能跟地面/天棚共用下面那条 0.5 米的 screenGap：远看
        // 那半米不足两三个像素，幕布反光会在东西墙紧贴北角处顶到最亮，再撞上全黑的
        // 北墙，从顶到底看成两条漏光。侧墙自己从北墙退开 3.6 米再起亮，墙角先并进
        // 北墙的暗里，往厅里才慢慢亮起来；原来的 1/d 渐淡照旧。地面/天棚和没有放映厅
        // 的情况都不变。
        float wallGap = uArtSeam.z > 100.0 ? 1.0 : smoothstep(0.06, 3.6, vSunW.z - uArtSeam.z);
        float wallK = wallGap * uScreenSide * step(0.6, abs(nrm.x)) * (0.35 + 0.65 * max(dot(nrm, nearN), 0.0)) / (1.0 + 0.25 * nearD);
        // 天棚只认朝下的法线。它受的本来就是擦着幕布上沿漏过去的那点光，按距离平方
        // 收，往厅里几米就退干净。沿北墙的退让跟东西侧墙共用 wallGap：天棚反光从北墙
        // 退到跟侧墙同一排再渐亮，不再贴着幕布上沿先亮；nearD 那条只管压住两片几何
        // 相交处的白线。
        float lidK = wallGap * uScreenLid * max(-nrm.y, 0.0) * smoothstep(0.0, 1.5, nearD) / (1.0 + 0.02 * nearD2);
        // 跟脚灯墙根同一个道理：这层光离幕布那堵墙（厅的北墙）还留一小段再起来。
        // 地面、幕布等还靠 screenGap 贴北墙 6 厘米到半米先暗下去；东西侧墙与天棚
        // 另由 wallGap 退开 3.6 米（外面仍同乘 screenGap），远看才跟北墙的暗接得上。
        // 北墙内侧面就是 uArtSeam.z；没有放映厅时它是哨兵值，那就不收边（保持原样）。
        float screenGap = uArtSeam.z > 100.0 ? 1.0 : smoothstep(0.06, 0.5, vSunW.z - uArtSeam.z);
        outgoingLight += uScreenGlow * (0.35 + 2.2 * diffuseColor.rgb) *
          (uScreenBase * screenWash + wallK + lidK) * screenGap * uScreenK;
      }
    }
    ${gallery ? `{
    // 普通展层的室内地面/天棚，以及楼板材质在厅外朝上的观景台（含顶层）走这套。白墙、墙框、楼梯井南/东墙和放映厅都走原有灯照：
    // 不再有按层高叠在墙面上的暖色渐变，楼梯井的连续墙不会被切成上下两截。
    bool gyZone = ${gallery === "floor" ? "vSunW.y > -0.2" : "vSunW.y > -0.2 && vSunW.y < uGalleryTop - 0.25"};
    if (gyZone) {
      ${galleryMainGLSL(gallery)}
    }
    }` : ""}
    // 入口自然光：每一层的南侧厅门都照一楼的规矩，从玻璃门内向北沿距离自然淡出。
    // 这份加色只铺在朝上的受光面（地面、台面及人物朝上的面），按各自固有色吃光；
    // 天棚、顶板等朝下的面，以及墙、门框、柱子、帘布等竖面都不接这份加色，
    // 保持它们自己原有的灯位明暗，不在背门或侧向的面上凭空叠出光斑。
    // 用几何原始法线 vSunN 判断，别用灯照里为天棚边缘临时改过的 nrm；0.5..0.9 渐隐，
    // 曲面物件到竖面之间不留一条硬分界，水平朝上的面（法线 y=1）照旧吃满。
    // 灯照、石砖、墙框、家具和机器人不改原算法，光只在厅门那一层的高度内，不漏到相邻层或室外；同一层的厅内不再设人为北界。
    // 按楼层把世界高度换回门口高度：第一层是原值，上面各层用同一个 0..WALL_H 范围。
    float doorRow = floor((vSunW.y + 0.04) / uStory);
    float doorY = vSunW.y - doorRow * uStory;
    float doorUpFace = smoothstep(0.5, 0.9, normalize(vSunN).y);
    if (uDoorLevel > 0.0005 && doorUpFace > 0.0005 && doorRow >= 0.0 && doorRow < uDoorFloors &&
        doorY > -0.04 && doorY < ${glslNum(WALL_H + 0.08)} &&
        abs(vSunW.x) < ${glslNum(INNER + 0.03)} && vSunW.z < ${glslNum(SOUTH + 0.005)}) {
      // 门口暖/冷色来自当前时辰的太阳色，强弱来自 doorGain。
      // 深度先按原曲线在门下渐弱；到肩部后接平方反比的长尾继续渐淡，能量趋零，不在旧北界处截断。
      float doorRun = max(${glslNum(SOUTH)} - vSunW.z, 0.0);
      float doorReach = max(1.0 - doorRun / ${glslNum(DOOR_DAY_SHOULDER)}, 0.0);
      float doorDepth = mix(0.24, 1.0, pow(doorReach, 1.45));
      float doorTail = max(doorRun - ${glslNum(DOOR_DAY_SHOULDER)}, 0.0);
      doorDepth /= 1.0 + doorTail * doorTail / ${glslNum(DOOR_DAY_TAIL)};
      float doorHalf = ${glslNum(DOOR)} + 0.74 * doorRun;
      float doorSide = 1.0 - smoothstep(doorHalf * 0.80, doorHalf * 1.35, abs(vSunW.x));
      float doorWide = mix(0.42, 1.0, 1.0 - smoothstep(${glslNum(DOOR)}, ${glslNum(INNER * 0.78)}, abs(vSunW.x)));
      vec3 doorTo = vec3(-vSunW.x, ${glslNum(DOOR_H * 0.6)} - doorY, ${glslNum(SOUTH)} - vSunW.z);
      float doorD2 = dot(doorTo, doorTo);
      vec3 doorL = doorTo * inversesqrt(max(doorD2, 0.04));
      float doorNear = 1.0 / (1.0 + doorD2 / 30.0);
      float doorFront = max(dot(nrm, doorL), 0.0) * doorNear;
      float doorWrap = 0.5 + 0.5 * dot(nrm, doorL);
      // 门口一带先亮：本地的散射底光跟着 doorSide，让南墙、背门的面和天棚也吃到；
      // doorWide 的宽底光只负责把厅两侧的家具、柱脚和墙边也压上一层很淡的自然光。
      float doorSoft = 0.06 + 0.045 * clamp(doorWrap, 0.0, 1.0);
      float doorLocal = doorSide * (0.14 + 0.24 * doorFront);
      float doorEnergy = doorDepth * uDoorLevel * (doorWide * doorSoft + doorLocal) * doorUpFace;
      vec3 doorTake = diffuseColor.rgb;
      float doorGain = 1.0;
      ${gallery === "floor" ? `
      // 石砖地已被程序石色接管，不再用底材 diffuseColor 估光；直接让门口天光落在已经算好的
      // 石面上，并按向上、贴地的本层地面加一份，门内越近越亮，仍是同一盏随天色的自然光。
      float doorFloorK = smoothstep(0.90, 0.99, nrm.y) * (1.0 - smoothstep(0.12, 0.35, doorY));
      doorTake = mix(doorTake, outgoingLight, doorFloorK);
      doorGain = mix(1.0, ${glslNum(DOOR_FLOOR_GAIN)}, doorFloorK);` : ""}
      outgoingLight += uDoorTint * doorTake * doorEnergy * doorGain;
    }${useSpill ? `
    // 地面材质：朝上的朝外地面和台面吃一层厅灯溢光；立面、顶底和灯罩不吃。
    if (nrm.y > 0.5) outgoingLight += diffuseColor.rgb * gyDoorLampSpill(vSunW);` : ""}`,
  );
  if (fragment === shader.fragmentShader) throw new Error("阳光片元着色器没有对上");
  // 幕布反光在暗厅里落到东西墙、天棚、地面上只有两三级的落差（实测：一个 pulse
  // 周期里同一块像素只跨 1.7–2.8 级），八位输出量化出来的等亮阶就会沿墙面爬成
  // 一圈圈以幕布为中心的同心带。这层反光又跟着 pulse 动（2–5 秒一次的假切镜，
  // 加上 1.3/2.9/4.7 Hz 的底噪），那些台阶于是一层层往内外滑——看上去就是墙面
  // 上起了水波纹，而不是整个厅一起明暗。光量本身没错，错在台阶：这里在输出空间
  // 给吃幕布反光的材质加半级白噪声，把硬阶拆成颗粒过渡。
  // 别改成 material.dithering：本项目这套材质是 MeshBasicMaterial，r170 的 basic
  // 片元里没有 <dithering_fragment>，那个开关对它一点作用都没有。
  const washBand = !!(extra && (extra.screenK || extra.screenSide || extra.screenLid));
  if (washBand) {
    fragment = fragment.replace(
      "#include <colorspace_fragment>",
      `#include <colorspace_fragment>
    // 只在厅内、反光亮着、且这一面真吃反光的时候抖；别的像素一位都不动。
    if (inHall && uScreenK > 0.0001 && uScreenGlow.r > 0.0) {
      float bandHash = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
      gl_FragColor.rgb += vec3((bandHash - 0.5) / 255.0);
    }`,
    );
    if (fragment.indexOf("bandHash") < 0) throw new Error("幕布反光的抖动没有挂上 colorspace_fragment");
  }
  // 门外暖灯溢光函数只给吃溢光的地面材质（含普通石地台的室外分支）；石纹仍只给 floor 那一个 program。
  const galleryCode = (useSpill || gallery === "floor" ? doorLampSpillGLSL() : "")
    + (gallery
      ? "uniform float uGalleryTop;\n" + (gallery === "floor"
        ? "uniform float uOutdoorFill;\nuniform float uOutdoorGain;\n" + galleryNoiseGLSL() + galleryStoneGLSL()
        : "")
      : "");
  shader.fragmentShader = `uniform vec3 uSunDir;
uniform vec3 uSunTint;
uniform vec3 uDoorTint;
uniform float uDoorLevel;
uniform float uDoorFloors;
uniform vec4 uBlock;
uniform float uRoof;
uniform vec4 uCity[${CITY_SHADOW_MAX}];
uniform float uCityH[${CITY_SHADOW_MAX}];
${sunIndexLoops ? "uniform float uCityN;\nuniform float uLampN;" : ""}
uniform vec4 uSlab;
uniform float uSlabY;
uniform float uShade;
uniform float uFill;
uniform float uGain;
uniform float uCast;
uniform vec4 uRoom;
uniform sampler2D uLamps;
uniform vec2 uLampInv;
uniform float uStory;
uniform vec3 uLampTint;
uniform vec3 uDoorSpillTint;
uniform float uDoorSpillLevel;
uniform float uLampMode;
uniform vec4 uArtBox;
uniform vec2 uArtY;
uniform vec4 uArtSeam;
uniform float uFootFill;
uniform float uHallDim;
uniform float uDimInside;
uniform float uScreenK;
uniform float uHallFloor;
uniform vec3 uScreenPos;
uniform vec3 uScreenN;
uniform vec3 uScreenGlow;
uniform vec2 uScreenHalf;
uniform float uScreenBase;
uniform float uScreenSide;
uniform float uScreenLid;
varying vec3 vSunN;
varying vec3 vSunW;
float segDist(vec2 p, vec2 a, vec2 b) {
  vec2 ab = b - a;
  float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
  return length(p - (a + ab * t));
}
vec3 stairRimInfo(vec2 p) {
  float dist = segDist(p, vec2(${glslNum(STAIR_LIGHT.lipX0)}, ${glslNum(STAIR_LIGHT.lipZ)}), vec2(${glslNum(STAIR_LIGHT.lipX1)}, ${glslNum(STAIR_LIGHT.lipZ)}));
  vec2 faceN = vec2(0.0, 1.0);
  float d = segDist(p, vec2(${glslNum(STAIR_LIGHT.runX)}, ${glslNum(STAIR_LIGHT.runZ0)}), vec2(${glslNum(STAIR_LIGHT.runX)}, ${glslNum(STAIR_LIGHT.runZ1)}));
  if (d < dist) { dist = d; faceN = vec2(1.0, 0.0); }
  d = segDist(p, vec2(${glslNum(STAIR_LIGHT.endX0)}, ${glslNum(STAIR_LIGHT.endZ)}), vec2(${glslNum(STAIR_LIGHT.endX1)}, ${glslNum(STAIR_LIGHT.endZ)}));
  if (d < dist) { dist = d; faceN = vec2(0.0, 1.0); }
  d = segDist(p, vec2(${glslNum(STAIR_LIGHT.westX)}, ${glslNum(STAIR_LIGHT.westZ0)}), vec2(${glslNum(STAIR_LIGHT.westX)}, ${glslNum(STAIR_LIGHT.westZ1)}));
  if (d < dist) { dist = d; faceN = vec2(1.0, 0.0); }
  return vec3(dist, faceN);
}
float stairVoid(vec2 p) {
  bool west = p.x > ${glslNum(STAIR_LIGHT.holeX0)} && p.x < ${glslNum(STAIR_LIGHT.holeX1)} && p.y > ${glslNum(STAIR_LIGHT.holeLip)} && p.y < ${glslNum(STAIR_LIGHT.holeSouth)};
  bool east = p.x >= ${glslNum(STAIR_LIGHT.holeX1)} && p.x < ${glslNum(STAIR_LIGHT.holeEast)} && p.y > ${glslNum(STAIR_LIGHT.holeNorth)} && p.y < ${glslNum(STAIR_LIGHT.holeSouth)};
  return (west || east) ? 1.0 : 0.0;
}
float volumeMask(vec2 p, vec2 dir, vec2 lo, vec2 hi, float roof) {
  if (roof < 1.0) return 0.0;
  float reach = roof * length(dir) / max(uSunDir.y, 0.05) + ${glslNum(SHADOW_OUT)};
  vec2 mid = (lo + hi) * 0.5;
  vec2 ext = (hi - lo) * 0.5 + vec2(reach);
  if (abs(p.x - mid.x) > ext.x || abs(p.y - mid.y) > ext.y) return 0.0;
  if (p.x > lo.x && p.x < hi.x && p.y > lo.y && p.y < hi.y) return 0.0;
  float t0 = 0.0;
  float t1 = 1e6;
  bool miss = false;
  if (abs(dir.x) < 1e-5) {
    if (p.x < lo.x || p.x > hi.x) miss = true;
  } else {
    float a = (lo.x - p.x) / dir.x;
    float b = (hi.x - p.x) / dir.x;
    if (a > b) { float s = a; a = b; b = s; }
    t0 = max(t0, a);
    t1 = min(t1, b);
  }
  if (abs(dir.y) < 1e-5) {
    if (p.y < lo.y || p.y > hi.y) miss = true;
  } else {
    float a = (lo.y - p.y) / dir.y;
    float b = (hi.y - p.y) / dir.y;
    if (a > b) { float s = a; a = b; b = s; }
    t0 = max(t0, a);
    t1 = min(t1, b);
  }
  if (miss || t1 < max(t0, 0.0)) return 0.0;
  float enter = max(t0, 0.0);
  float yHit = uSunDir.y * enter;
  float slack = ((yHit - roof) / max(uSunDir.y, 0.05)) * length(dir);
  return 1.0 - smoothstep(${SHADOW_IN}, ${SHADOW_OUT}, slack);
}
` + galleryCode + fragment;
}

export function attachSun(material, shared, role, extra) {
  material.onBeforeCompile = (shader) => patchSunShader(shader, shared, role, extra);
  // 吃幕布反光的材质比同 role 不吃的那种多挂了一段抖动，源码不一样，缓存键必须
  // 分开——不然两种材质会共用同一个 program，先编译的那个会把另一个的方案顶掉。
  const washed = !!(extra && (extra.screenK || extra.screenSide || extra.screenLid));
  // 新展厅光层按材质分工（墙/框/地/顶）编译，缓存键也必须分开；否则同 role 的
  // 相邻材质可能共用先编译的那个 program，后挂上的灯层会被顶掉。
  const gallery = (extra && extra.gallery) || "";
  const avatar = !!(extra && extra.avatar);
  // 洞石专用展示调色：只进石体的片元程序，铜牌与别的 Standard 材质不跟着变。
  const stoneGrade = !!(extra && extra.stoneGrade);
  // Basic 与 Standard/Physical 的片元源码不同、注入锚点不同，缓存键必须分开。
  const physical = !!(extra && extra.physical);
  material.customProgramCacheKey = () => "museum-sun-24" + sunVariant(role) + (washed ? "-wash" : "") + (gallery ? "-gal-" + gallery : "") + (avatar ? "-avatar" : "") + (physical ? "-phys" : "") + (stoneGrade ? "-trav-grade2" : "");
}

// 画芯共用一张图集。frameUv 是格子偏移和缩放。
// 朝 -Z 的平面已经绕 Y 转过 180°，U 不再反转，否则墙背面左右镜像。
export function attachFramePicture(material, shared, role) {
  material.onBeforeCompile = (shader) => {
    patchSunShader(shader, shared, role);
    if (!material.map) return;
    const next = shader.vertexShader.replace(
      "#include <uv_vertex>",
      "#include <uv_vertex>\n#ifdef USE_MAP\n\tvMapUv = frameUv.xy + MAP_UV * frameUv.zw;\n#endif",
    );
    if (next === shader.vertexShader) throw new Error("画框贴图坐标没有对上");
    shader.vertexShader = "attribute vec4 frameUv;\n" + next;
  };
  material.customProgramCacheKey = () => "museum-sun-frame-24" + sunVariant(role);
}

// 铭牌流水号：底图只画馆名，四位数字在片元里按实例属性 aPlaqueNo 从数字图集刻上。
// 这样 2513 块铭牌仍共用一枚黄铜面片的几何与材质，不增加 draw call / 贴图尺寸。
export function attachPlaqueNumbers(material, texture, layout) {
  const prevCompile = material.onBeforeCompile;
  const prevKey = material.customProgramCacheKey;
  material.onBeforeCompile = (shader) => {
    if (prevCompile) prevCompile.call(material, shader);
    shader.uniforms.uPlaqueDigits = { value: texture };
    shader.uniforms.uPlaqueLayout = {
      value: new THREE.Vector4(layout.numStartX, layout.slotW, layout.cellW, 1 / (layout.cellW * 10)),
    };
    let vs = shader.vertexShader.replace(
      "#include <project_vertex>",
      "#include <project_vertex>\n\tvPlaqueNo = aPlaqueNo;",
    );
    if (vs === shader.vertexShader) throw new Error("铭牌编号顶点着色器没有对上");
    shader.vertexShader = "attribute float aPlaqueNo;\nvarying float vPlaqueNo;\n" + vs;
    let fs = shader.fragmentShader.replace(
      "#include <map_fragment>",
      "#include <map_fragment>\n" +
      "\tfloat no = clamp(floor(vPlaqueNo + 0.5), 0.0, 9999.0);\n" +
      "\tfloat px = vMapUv.x * 1056.0;\n" +
      "\tfloat lx = px - uPlaqueLayout.x;\n" +
      "\tfloat sw = uPlaqueLayout.y;\n" +
      "\tfloat cw = uPlaqueLayout.z;\n" +
      "\tif (lx >= 0.0 && lx < sw * 4.0) {\n" +
      "\t\tfloat idx = floor(lx / sw);\n" +
      "\t\tfloat inSlot = lx - idx * sw;\n" +
      "\t\tfloat place = pow(10.0, 3.0 - idx);\n" +
      "\t\tfloat digit = floor(mod(no / place, 10.0));\n" +
      "\t\tfloat ax = digit * cw + cw * 0.5 + (inSlot - sw * 0.5);\n" +
      "\t\tvec4 glyph = texture2D(uPlaqueDigits, vec2(ax * uPlaqueLayout.w, vMapUv.y));\n" +
      "\t\tdiffuseColor.rgb = mix(diffuseColor.rgb, glyph.rgb, glyph.a);\n" +
      "\t}",
    );
    if (fs === shader.fragmentShader) throw new Error("铭牌编号片元着色器没有对上");
    shader.fragmentShader = "uniform sampler2D uPlaqueDigits;\nuniform vec4 uPlaqueLayout;\nvarying float vPlaqueNo;\n" + fs;
  };
  material.customProgramCacheKey = () => (prevKey ? prevKey.call(material) : "") + "-plaque-no";
  material.needsUpdate = true;
}

export function sunPatchMesh(count) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 12), 3));
  geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(count * 16), 4));
  const index = [];
  for (let i = 0; i < count; i++) {
    const base = i * 4;
    index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  geo.setIndex(index);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return mesh;
}

export function plantShadowMesh(plants, material) {
  if (!plants.length) return null;
  const mesh = new THREE.InstancedMesh(new THREE.CircleGeometry(0.36, 10), material, plants.length);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return commit(mesh);
}

export function dropShadowMesh(count, material) {
  if (!count) return null;
  const mesh = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 14), material, count);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return commit(mesh);
}

export function placeDropShadows(mesh, items, sun) {
  for (let i = 0; i < items.length; i++) {
    const pose = dropShadowPose(items[i], sun);
    dummy.rotation.order = "YXZ";
    dummy.rotation.set(FLOOR_TILT, pose.yaw, 0);
    dummy.scale.set(pose.across, pose.along, 1);
    dummy.position.set(pose.x, pose.y, pose.z);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  dummy.rotation.order = "XYZ";
  mesh.instanceMatrix.needsUpdate = true;
}

export function placePlantShadows(mesh, plants, spread) {
  const k = spread || 1;
  for (let i = 0; i < plants.length; i++) {
    const plant = plants[i];
    dummy.rotation.order = "XYZ";
    dummy.rotation.set(FLOOR_TILT, 0, 0);
    dummy.scale.set(plant.s * k, plant.s * k, 1);
    dummy.position.set(plant.x, (plant.y || 0) + 0.058, plant.z);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
}

// 画框的贴墙软影：只占下沿外很窄的一段，像框体凸出墙面后落下的一线接触阴影。
// 以前是 30 厘米高的深色矩形拖尾，上边缘又硬又齐，远看像每张画下面贴着灰胶带。
// 第220轮起影面宽度收到与画框外沿同宽（FRAME.w）；两侧在框宽以内就淡到零，
// 并随影尾渐次内收，形成圆缓的收口，不再在画框左右露出一截比框还宽的灰边。
const FRAME_SHADE = {
  width: FRAME.w,
  height: 0.18,
  overlap: 0.005,
  // 影面贴在真实墙面外 2mm，避开与墙面同面闪烁。第226轮起框背与墙齐平，
  // 影面不能再随框背退进墙里，否则整片软影会被墙吃掉（北墙还会被内衬盖住）。
  lift: 0.002,
  // 第234轮起影深跟随所在墙面灯照缩放（相对原 0.36 不透明度）：只有填充光时退到 dim，
  // 灯照顶满时到 bright。调影深只动这两个数，别改影面尺寸或基础贴图。
  dim: 0.12,
  bright: 1.30,
};

let frameBlob = null;

function frameShadowMap() {
  if (frameBlob) return frameBlob;
  const cols = 256;
  const rows = 128;
  const canvas = document.createElement("canvas");
  canvas.width = cols;
  canvas.height = rows;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(cols, rows);
  const top = FRAME_SHADE.overlap / FRAME_SHADE.height;
  for (let py = 0; py < rows; py++) {
    // v=0 是画框下边沿，v=1 是这片淡影消失的地方。
    const v = Math.min(1, Math.max(0, (((py + 0.5) / rows) - top) / (1 - top)));
    // 下沿贴得最深，往下缓和地化开；比旧曲线略长一点的柔尾，让接触线不那么生硬。
    const down = Math.pow(1 - v, 2.05);
    // 横向只用画框自身的宽度：u=0 是框宽中线，u=1 是框的左右外沿。
    // 两端在框宽以内从 inner 起用 smoothstep 淡到零；越往下 inner 越往中间收，
    // 半影跟着收成圆角，不会越过外沿，也不会在尾端拖出直角。
    const inner = 0.93 - 0.24 * Math.pow(v, 0.9);
    // 最外一列像素的中心正好落在 u=1，采样到画框外沿时透明度就是 0，没有硬边。
    const span = 1 - 1 / cols;
    for (let px = 0; px < cols; px++) {
      const u = Math.min(1, Math.abs(((px + 0.5) / cols - 0.5) * 2) / span);
      const t = Math.min(1, Math.max(0, (u - inner) / (1 - inner)));
      const edge = 1 - t * t * (3 - 2 * t);
      const o = (py * cols + px) * 4;
      img.data[o] = 255;
      img.data[o + 1] = 255;
      img.data[o + 2] = 255;
      img.data[o + 3] = Math.round(255 * down * edge);
    }
  }
  ctx.putImageData(img, 0, 0);
  frameBlob = new THREE.CanvasTexture(canvas);
  frameBlob.colorSpace = THREE.NoColorSpace;
  frameBlob.generateMipmaps = false;
  frameBlob.minFilter = THREE.LinearFilter;
  frameBlob.magFilter = THREE.LinearFilter;
  frameBlob.needsUpdate = true;
  return frameBlob;
}

// 画框软影脚下的墙面受灯量：只读墙体同一张灯图集，按影面世界位置所在楼层取行，
// 用 patchSunShader() 同一条灯量公式求和。脚灯（L.a <= 0.5）在墙面不贡献照亮，跳过。
// 13 盏展开写，WebGL1 / WebGL2 都能编译；结果只用来缩放影深，不参与真实遮挡。
function frameShadowLampGLSL() {
  const parts = [];
  for (let i = 0; i < LAMPS_PER_FLOOR; i++) {
    parts.push(`{
      vec4 L = texture2D(uLamps, vec2(${glslNum(i + 0.5)} * uLampInv.x, rowV));
      if (L.a > 0.5) {
        vec3 lampPos = vec3(L.r * ${glslNum(LAMP_PACK_XZ * 2)} - ${glslNum(LAMP_PACK_XZ)}, L.g * ${glslNum(LAMP_PACK_Y)}, L.b * ${glslNum(LAMP_PACK_XZ * 2)} - ${glslNum(LAMP_PACK_XZ)});
        vec3 toL = lampPos - vWallPos;
        float dist2 = dot(toL, toL);
        float dist = sqrt(max(dist2, 1e-6));
        vec3 ldir = toL / dist;
        float wrap = clamp(dot(nrm, ldir) * ${glslNum(LAMP_WRAP)} + ${glslNum(LAMP_BIAS)}, 0.0, 1.0);
        float aim = max(ldir.y, 0.0);
        float down = smoothstep(${glslNum(LAMP_CONE_IN)}, ${glslNum(LAMP_CONE_OUT)}, aim);
        float atten = 1.0 / (1.0 + dist2 * ${glslNum(LAMP_ATTEN)});
        float ambi = smoothstep(${glslNum(LAMP_AMBI_FAR)}, ${glslNum(LAMP_AMBI_NEAR)}, dist) * ${glslNum(LAMP_AMBI)};
        float add = wrap * down * atten * ${glslNum(LAMP_DIRECT)};
        if (L.a < 0.9) {
          float face = smoothstep(${glslNum(LAMP_WASH_IN)}, ${glslNum(LAMP_WASH_OUT)}, wrap);
          if (L.a > 0.7) {
            float wide = smoothstep(${glslNum(LAMP_CONE_IN)}, ${glslNum(LAMP_LED_CONE)}, aim);
            add = wrap * wide * atten * ${glslNum(LAMP_LED_DIRECT)} + face * atten * ${glslNum(LAMP_LED_WASH)};
          } else {
            add = wrap * down * atten * ${glslNum(LAMP_SCONCE_DIRECT)} + face * atten * ${glslNum(LAMP_SCONCE_WASH)};
          }
        }
        lamp += add + ambi;
      }
    }`);
  }
  return parts.join("\n");
}

export function frameShadowMaterial(shared) {
  // 第234轮轻量版：同一张 256×128 遮罩、同一片 0.18m 影面、同一个基础透明度，不写深度。
  // 只把片元不透明度乘上所在墙面的灯照权重：暗处退淡，灯下略实，和墙面冷暖明暗保持同源。
  // 不新增几何、纹理、渲染通道或阴影贴图；每层画框共用这一份材质与灯图集 uniform。
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: frameShadowMap() },
      uLamps: shared.lamps,
      uLampInv: shared.lampInv,
      uStory: shared.story,
      // 暖灰不是纯黑；贴图给出位置/软边，uOpacity 是满强度处的基准，再由灯照在 dim..bright 间缩放。
      uColor: { value: new THREE.Color(0x30251f) },
      uOpacity: { value: 0.36 },
    },
    vertexShader: `
      varying vec2 vShadeUv;
      varying vec3 vWallPos;
      varying vec3 vWallNrm;
      void main() {
        vShadeUv = uv;
        #ifdef USE_INSTANCING
          mat4 wm = modelMatrix * instanceMatrix;
          vec3 wn = mat3(instanceMatrix) * normal;
        #else
          mat4 wm = modelMatrix;
          vec3 wn = normal;
        #endif
        vec4 wp = wm * vec4(position, 1.0);
        vWallPos = wp.xyz;
        vWallNrm = normalize(mat3(modelMatrix) * wn);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform sampler2D uLamps;
      uniform vec2 uLampInv;
      uniform float uStory;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vShadeUv;
      varying vec3 vWallPos;
      varying vec3 vWallNrm;
      void main() {
        float a = texture2D(uMap, vShadeUv).a;
        vec3 nrm = normalize(vWallNrm);
        float rows = uLampInv.y > 0.0 ? 1.0 / uLampInv.y : 1.0;
        float fy = clamp(floor((vWallPos.y + 0.05) / uStory), 0.0, rows - 1.0);
        float rowV = (fy + 0.5) * uLampInv.y;
        float lamp = 0.0;
        ${frameShadowLampGLSL()}
        // 与 patchSunShader() 同一条灯量→墙亮度曲线；只含填充光时 lit=0，灯照顶到上限时 lit=1。
        float shade = min(${glslNum(LAMP_FILL)} + ${glslNum(LAMP_GAIN)} * lamp, ${glslNum(LAMP_CLAMP)});
        float lit = clamp((shade - ${glslNum(LAMP_FILL)}) / ${glslNum(LAMP_CLAMP - LAMP_FILL)}, 0.0, 1.0);
        float strength = mix(${glslNum(FRAME_SHADE.dim)}, ${glslNum(FRAME_SHADE.bright)}, lit);
        gl_FragColor = vec4(uColor, a * uOpacity * strength);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
  });
}

export function frameShadowMesh(frames, material, from = 0, to = frames.length, mesh = null) {
  if (!frames.length) return mesh;
  const end = Math.min(frames.length, to);
  if (!mesh) {
    const geo = new THREE.PlaneGeometry(FRAME_SHADE.width, FRAME_SHADE.height);
    mesh = new THREE.InstancedMesh(geo, material, frames.length);
    mesh.renderOrder = 1;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
  }
  for (let i = from; i < end; i++) {
    const f = frames[i];
    dummy.rotation.order = "XYZ";
    dummy.rotation.set(0, f.nz < 0 ? Math.PI : 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.position.set(
      f.x,
      // 洞石地层底边比旧 6cm 等宽框低 28mm（下边宽 88mm），软影跟着下沿走。
      f.y - (FRAME_MAT.h / 2 + TRAV_BOTTOM) + FRAME_SHADE.overlap - FRAME_SHADE.height / 2,
      // 以贴墙的框背为基准，向观众一侧抬 2mm：影面落在真实饰面上（北墙是内衬面），紧接画框下沿。
      f.z - f.nz * (FRAME.d / 2 - FRAME_SHADE.lift),
    );
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  if (end >= frames.length) {
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }
  return mesh;
}

let shadowBlob = null;

export function softShadowMap() {
  if (shadowBlob) return shadowBlob;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const glow = ctx.createRadialGradient(64, 64, 6, 64, 64, 64);
  glow.addColorStop(0, "rgba(0,0,0,1)");
  glow.addColorStop(0.38, "rgba(0,0,0,0.72)");
  glow.addColorStop(0.72, "rgba(0,0,0,0.28)");
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 128, 128);
  shadowBlob = new THREE.CanvasTexture(canvas);
  shadowBlob.colorSpace = THREE.SRGBColorSpace;
  // 远了走 mip 会把软边平均成透明，影子还没出雾就没了。
  shadowBlob.generateMipmaps = false;
  shadowBlob.minFilter = THREE.LinearFilter;
  shadowBlob.magFilter = THREE.LinearFilter;
  shadowBlob.needsUpdate = true;
  return shadowBlob;
}

let castBlob = null;

export function castShadowMap() {
  if (castBlob) return castBlob;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const glow = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  glow.addColorStop(0, "rgba(0,0,0,1)");
  glow.addColorStop(CAST_EDGE, "rgba(0,0,0,1)");
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 128, 128);
  castBlob = new THREE.CanvasTexture(canvas);
  castBlob.colorSpace = THREE.SRGBColorSpace;
  castBlob.generateMipmaps = false;
  castBlob.minFilter = THREE.LinearFilter;
  castBlob.magFilter = THREE.LinearFilter;
  castBlob.needsUpdate = true;
  return castBlob;
}

export function castShadowMaterial(opacity) {
  return new THREE.MeshBasicMaterial({
    color: 0x1a1614,
    map: castShadowMap(),
    transparent: true,
    depthWrite: false,
    opacity,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
}

// 不写深度。同一高度上再比一次深度，软边和地面会跟着走动闪。
// 树冠和树干、椅面和椅腿先合成一块，软边只铺在实心外面。
export function shapeShadowMaterial(opacity) {
  return new THREE.MeshBasicMaterial({
    color: 0x1a1614,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    opacity,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
}

export function shapeShadowMesh(polys, material) {
  if (!polys || !polys.length) return null;
  const skirt = 0.16;
  const usable = [];
  for (let i = 0; i < polys.length; i++) {
    if (polys[i] && polys[i].length >= 3) usable.push(polys[i]);
  }
  if (!usable.length) return null;
  let tris = 0;
  for (let i = 0; i < usable.length; i++) tris += (usable[i].length - 2) + usable[i].length * 2;
  const pos = new Float32Array(tris * 9);
  const col = new Float32Array(tris * 12);
  let v = 0;
  // 贴着广场路面。再高会切进树干、椅腿和矮篱。圆盘在 0.016，这里只高出几毫米。
  const y = 0.02;
  const push = (x, z, a) => {
    pos[v * 3] = x;
    pos[v * 3 + 1] = y;
    pos[v * 3 + 2] = z;
    col[v * 4] = 1;
    col[v * 4 + 1] = 1;
    col[v * 4 + 2] = 1;
    col[v * 4 + 3] = a;
    v += 1;
  };
  for (let p = 0; p < usable.length; p++) {
    const poly = usable[p];
    // 凸包在 xz 上逆时针，按 (0, i, i+1) 法线朝下，广场上看不见。反绕成 (0, i+1, i)，正面才朝上。
    for (let i = 1; i < poly.length - 1; i++) {
      push(poly[0][0], poly[0][1], 1);
      push(poly[i + 1][0], poly[i + 1][1], 1);
      push(poly[i][0], poly[i][1], 1);
    }
  }
  for (let p = 0; p < usable.length; p++) {
    const poly = usable[p];
    const n = poly.length;
    const off = new Array(n);
    for (let i = 0; i < n; i++) {
      const prev = poly[(i + n - 1) % n];
      const cur = poly[i];
      const next = poly[(i + 1) % n];
      const outward = (a, b) => {
        const dx = b[0] - a[0];
        const dz = b[1] - a[1];
        const len = Math.hypot(dx, dz) || 1;
        return [dz / len, -dx / len];
      };
      const n0 = outward(prev, cur);
      const n1 = outward(cur, next);
      let ox = n0[0] + n1[0];
      let oz = n0[1] + n1[1];
      const ol = Math.hypot(ox, oz) || 1;
      off[i] = [cur[0] + (ox / ol) * skirt, cur[1] + (oz / ol) * skirt];
      // 贴楼的那条边不再往楼里扩。软边钻进楼板，墙根会留一条缝，影子就像没挨上楼。
      if (poly.sealZ != null && off[i][1] < poly.sealZ) off[i][1] = poly.sealZ;
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      push(poly[i][0], poly[i][1], 1);
      push(poly[j][0], poly[j][1], 1);
      push(off[j][0], off[j][1], 0);
      push(poly[i][0], poly[i][1], 1);
      push(off[j][0], off[j][1], 0);
      push(off[i][0], off[i][1], 0);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 4));
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

export function softShadowMaterial(opacity, contact) {
  const material = new THREE.MeshBasicMaterial({
    color: 0x1a1614,
    map: softShadowMap(),
    transparent: true,
    depthWrite: false,
    opacity,
  });
  if (contact) {
    material.fog = false;
    material.polygonOffset = true;
    material.polygonOffsetFactor = -2;
    material.polygonOffsetUnits = -8;
  }
  return material;
}

let groundShade = null;

// 馆内接地影用的淡影密度。它没有旧 softShadowMap 的长平台和灰边：越靠外越快地融进地面，
// 适合小块脚底接触；大一些的投影再用低透明度叠出半影。颜色由材质统一给暖灰褐。
function groundShadeMap() {
  if (groundShade) return groundShade;
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const half = size / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x + 0.5 - half) / half;
      const ny = (y + 0.5 - half) / half;
      const r2 = nx * nx + ny * ny;
      const a = r2 < 1 ? Math.pow(1 - r2, 2.15) : 0;
      const o = (y * size + x) * 4;
      data[o] = 255;
      data[o + 1] = 255;
      data[o + 2] = 255;
      data[o + 3] = Math.round(a * 255);
    }
  }
  groundShade = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  groundShade.colorSpace = THREE.NoColorSpace;
  groundShade.magFilter = THREE.LinearFilter;
  groundShade.minFilter = THREE.LinearMipmapLinearFilter;
  groundShade.generateMipmaps = true;
  groundShade.needsUpdate = true;
  return groundShade;
}

export function groundShadeMaterial(opacity) {
  return new THREE.MeshBasicMaterial({
    color: 0x382a22,
    map: groundShadeMap(),
    transparent: true,
    depthWrite: false,
    opacity,
    fog: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -6,
  });
}

export function lampTexture(cones) {
  const rows = floorLamps(cones, STORY, WALL_H - 0.032);
  const floors = Math.max(1, rows.length);
  const cols = LAMPS_PER_FLOOR;
  const data = new Float32Array(cols * floors * 4);
  for (let f = 0; f < floors; f++) {
    const list = rows[f] || [];
    for (let i = 0; i < list.length && i < cols; i++) {
      const packed = packLamp(list[i].x, list[i].y, list[i].z);
      const o = (f * cols + i) * 4;
      data[o] = packed[0];
      data[o + 1] = packed[1];
      data[o + 2] = packed[2];
      data[o + 3] = list[i].kind || 1;
    }
  }
  const tex = new THREE.DataTexture(data, cols, floors, THREE.RGBAFormat, THREE.FloatType);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return { tex, cols, floors };
}

function solidBox(box, material) {
  const w = box.maxX - box.minX;
  const h = box.maxY - box.minY;
  const d = box.maxZ - box.minZ;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set((box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2, (box.minZ + box.maxZ) / 2);
  return mesh;
}

// 地面会盖住门底约 4 厘米。底框加高这一截，露在地面上的宽度才和左右、上框一样。
const FRAME_T = 0.06;
const FLOOR_COVER = 0.04;

function framedLeaf(group, glassMat, frameMat, span, depth, h, glassAxis, sink) {
  const t = FRAME_T;
  const cover = sink == null ? FLOOR_COVER : sink;
  const glassSpan = Math.max(0.05, span - t * 2);
  const glassH = Math.max(0.05, h - cover - t * 2);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(glassSpan + 0.012, glassH + 0.012), glassMat);
  if (glassAxis === "z") glass.rotation.y = Math.PI / 2;
  glass.position.y = cover / 2;
  glass.renderOrder = 2;
  group.add(glass);
  const side = (at) => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(glassAxis === "z" ? depth : t, h, glassAxis === "z" ? t : depth),
      frameMat,
    );
    if (glassAxis === "z") mesh.position.set(0, 0, at);
    else mesh.position.set(at, 0, 0);
    return mesh;
  };
  const edge = span / 2 - t / 2;
  const capSpan = Math.max(0.02, span - t * 2);
  const cap = (y, ch) => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(glassAxis === "z" ? depth : capSpan, ch, glassAxis === "z" ? capSpan : depth),
      frameMat,
    );
    mesh.position.y = y;
    return mesh;
  };
  const bottomH = cover + t;
  group.add(
    side(-edge),
    side(edge),
    cap(h / 2 - t / 2, t),
    cap(-h / 2 + bottomH / 2, bottomH),
  );
}

function doorLeaf(box, glassMat, frameMat) {
  const group = new THREE.Group();
  framedLeaf(group, glassMat, frameMat, box.maxX - box.minX, box.maxZ - box.minZ, box.h, "x");
  return group;
}

// 扇页位置直接抄 doorBoxes 的中心，避免网格和碰撞各算一遍。
function placeLeaf(leaf, box) {
  leaf.position.set((box.minX + box.maxX) / 2, (box.base || 0) + box.h / 2, (box.minZ + box.maxZ) / 2);
}

// 门扇整段留在墙槽里。材质若往镜头偏，会穿出盖住槽的那层墙。
function slotDoorMaterials(glassMat, frameMat) {
  const next = (material) => {
    const copy = material.clone();
    copy.onBeforeCompile = material.onBeforeCompile;
    copy.customProgramCacheKey = material.customProgramCacheKey;
    copy.polygonOffset = false;
    copy.polygonOffsetFactor = 0;
    copy.polygonOffsetUnits = 0;
    return copy;
  };
  return { glass: next(glassMat), frame: next(frameMat) };
}

export function doorRig(glassMat, frameMat, floors) {
  const count = floors || 1;
  const root = new THREE.Group();
  const leaves = [];
  const doorMats = slotDoorMaterials(glassMat, frameMat);
  for (let f = 0; f < count; f++) {
    const boxes = doorBoxes(0, f);
    const pair = [doorLeaf(boxes[0], doorMats.glass, doorMats.frame), doorLeaf(boxes[1], doorMats.glass, doorMats.frame)];
    pair[0].userData.span = boxes[0].maxX - boxes[0].minX;
    pair[1].userData.span = boxes[1].maxX - boxes[1].minX;
    placeLeaf(pair[0], boxes[0]);
    placeLeaf(pair[1], boxes[1]);
    root.add(pair[0], pair[1]);
    leaves.push(pair[0], pair[1]);
  }
  // 门扇的矩阵只由开度决定：开度没变的层不重算碰撞盒、不重写变换。首帧用 NaN，
  // 保证每一层至少摆一次；静止时整馆只剩一次数组比较，门一个像素不动。
  const shown = new Array(count).fill(NaN);
  return {
    root,
    leaves,
    update(open) {
      const list = Array.isArray(open) ? open : null;
      for (let f = 0; f < count; f++) {
        const value = list ? list[f] || 0 : f === 0 ? open : 0;
        if (value === shown[f]) continue;
        shown[f] = value;
        const boxes = doorBoxes(value, f);
        for (let i = 0; i < 2; i++) {
          const leaf = leaves[f * 2 + i];
          leaf.visible = true;
          leaf.scale.set(1, 1, 1);
          placeLeaf(leaf, boxes[i]);
        }
      }
    },
  };
}

// 电梯门的宽在 Z，厚在 X。大厅门的 doorLeaf 宽在 X，拿来做电梯门会把玻璃挤成一条。
function shaftLeaf(box, glassMat, frameMat) {
  const group = new THREE.Group();
  const h = box.h - FLOOR_COVER;
  framedLeaf(group, glassMat, frameMat, box.maxZ - box.minZ, box.maxX - box.minX, h, "z", 0);
  return group;
}

export function liftRig(glassMat, frameMat, cabMat, ceilMat, floors, floorMat) {
  const count = floors || 1;
  const root = new THREE.Group();
  const leaves = [];
  const doorMats = slotDoorMaterials(glassMat, frameMat);
  for (let f = 0; f < count; f++) {
    const boxes = liftLeaves(0, f);
    for (let i = 0; i < boxes.length; i++) {
      const leaf = shaftLeaf(boxes[i], doorMats.glass, doorMats.frame);
      leaf.userData.span = boxes[i].maxZ - boxes[i].minZ;
      placeLeaf(leaf, boxes[i]);
      root.add(leaf);
      leaves.push(leaf);
    }
  }
  // 轿厢从加厚后墙的内侧起算。前缘停在门垛内侧面以里，不蹭到正面墙。
  // 楼板材质会往镜头偏，轿厢地面若沿用，升降时会被拉进正面墙。
  const cabRear = LIFT.xInner + 0.08;
  const cabFront = LIFT.xDoor - 0.16;
  const wide = Math.max(0.4, cabFront - cabRear);
  const cabX = (cabRear + cabFront) / 2;
  const deep = LIFT.carW - 0.08;
  const sideH = LIFT.cabH - 0.06;
  const cabFloorMat = (floorMat || cabMat).clone();
  cabFloorMat.onBeforeCompile = (floorMat || cabMat).onBeforeCompile;
  cabFloorMat.customProgramCacheKey = (floorMat || cabMat).customProgramCacheKey;
  cabFloorMat.polygonOffset = false;
  cabFloorMat.polygonOffsetFactor = 0;
  cabFloorMat.polygonOffsetUnits = 0;
  const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(wide, 0.07, deep), cabFloorMat);
  const cabCeil = new THREE.Mesh(new THREE.BoxGeometry(wide, 0.05, deep), ceilMat);
  const cabSideL = new THREE.Mesh(new THREE.BoxGeometry(wide, sideH, 0.06), cabMat);
  const cabSideR = new THREE.Mesh(new THREE.BoxGeometry(wide, sideH, 0.06), cabMat);
  root.add(cabFloor, cabCeil, cabSideL, cabSideR);
  // 各层门扇只看本层开度，轿厢四件只看 carY。没变的部分原地不动：
  // 停靠时整组不写；行驶时只有轿厢跟随，靠站开合时才摆对应那层的两扇门。
  const shown = new Array(count).fill(NaN);
  let shownCarY = NaN;
  return {
    root,
    update(open, carY) {
      const list = Array.isArray(open) ? open : [];
      for (let f = 0; f < count; f++) {
        const t = list[f] || 0;
        if (t === shown[f]) continue;
        shown[f] = t;
        const boxes = liftLeaves(t, f);
        for (let i = 0; i < boxes.length; i++) {
          const leaf = leaves[f * boxes.length + i];
          leaf.visible = true;
          leaf.scale.set(1, 1, 1);
          placeLeaf(leaf, boxes[i]);
          // 底边落在楼板面上。门扇比碰撞盒矮一截，顶仍齐门洞，下面不再穿进地板。
          leaf.position.y += FLOOR_COVER / 2;
        }
      }
      if (carY === shownCarY) return;
      shownCarY = carY;
      const zOff = LIFT.carW / 2 - 0.03;
      cabFloor.position.set(cabX, carY + 0.04, LIFT.cz);
      cabCeil.position.set(cabX, carY + LIFT.cabH + 0.025, LIFT.cz);
      cabSideL.position.set(cabX, carY + 0.05 + sideH / 2, LIFT.cz - zOff);
      cabSideR.position.set(cabX, carY + 0.05 + sideH / 2, LIFT.cz + zOff);
    },
  };
}

const DECK_THICK = 0.22;

function deckShape(radius) {
  const shape = new THREE.Shape();
  const n = 40;
  shape.moveTo(Math.cos(Math.PI) * radius, Math.sin(Math.PI) * radius);
  for (let i = 1; i <= n; i++) {
    const a = Math.PI + (Math.PI * i) / n;
    shape.lineTo(Math.cos(a) * radius, Math.sin(a) * radius);
  }
  return shape;
}

function writeXZPath(path, points) {
  const last = points.length - 1;
  path.moveTo(points[last][0], -points[last][1]);
  for (let i = last - 1; i >= 0; i--) path.lineTo(points[i][0], -points[i][1]);
  return path;
}

function edgeDist2(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1e-6;
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const ex = px - (ax + dx * t);
  const ey = py - (ay + dy * t);
  return ex * ex + ey * ey;
}

// 挤出时洞和外圈侧面在同一组。只把贴着洞边的三角留在第二种材质上。
function tintHoleSides(geo, holes) {
  if (!holes || !holes.length) return false;
  const pos = geo.getAttribute("position");
  const nor = geo.getAttribute("normal");
  const uv = geo.getAttribute("uv");
  const cap = geo.groups[0];
  const side = geo.groups[1];
  if (!cap || !side) return false;
  const tris = [];
  let holeN = 0;
  for (let i = side.start; i < side.start + side.count; i += 3) {
    let x = 0;
    let y = 0;
    for (let k = 0; k < 3; k++) {
      x += pos.getX(i + k);
      y += pos.getY(i + k);
    }
    x /= 3;
    y /= 3;
    let hole = false;
    for (let h = 0; h < holes.length && !hole; h++) {
      const ring = holes[h];
      for (let e = 0; e < ring.length; e++) {
        const a = ring[e];
        const b = ring[(e + 1) % ring.length];
        if (edgeDist2(x, y, a[0], -a[1], b[0], -b[1]) < 0.0004) {
          hole = true;
          break;
        }
      }
    }
    if (hole) holeN += 1;
    tris.push({ i, hole });
  }
  if (!holeN) return false;
  if (holeN === tris.length) return true;
  const copyRange = (attr) => {
    const item = attr.itemSize;
    const src = attr.array;
    const chunk = new src.constructor(side.count * item);
    chunk.set(src.subarray(side.start * item, (side.start + side.count) * item));
    return chunk;
  };
  const posChunk = copyRange(pos);
  const norChunk = copyRange(nor);
  const uvChunk = uv ? copyRange(uv) : null;
  const order = [];
  for (let t = 0; t < tris.length; t++) if (!tris[t].hole) order.push(tris[t]);
  for (let t = 0; t < tris.length; t++) if (tris[t].hole) order.push(tris[t]);
  const writeBack = (attr, chunk) => {
    const item = attr.itemSize;
    const dst = attr.array;
    let cursor = side.start;
    for (let t = 0; t < order.length; t++) {
      const from = (order[t].i - side.start) * item;
      dst.set(chunk.subarray(from, from + 3 * item), cursor * item);
      cursor += 3;
    }
    attr.needsUpdate = true;
  };
  writeBack(pos, posChunk);
  writeBack(nor, norChunk);
  if (uv) writeBack(uv, uvChunk);
  const outerCount = (tris.length - holeN) * 3;
  const holeCount = holeN * 3;
  geo.clearGroups();
  geo.addGroup(cap.start, side.start - cap.start + outerCount, 0);
  geo.addGroup(side.start + outerCount, holeCount, 1);
  return true;
}

// 一层楼板或天花是一块挤出的板。洞的绕向和外轮廓相反，楼梯孔才是空的。
// sideMaterial 只铺楼梯孔的竖边。盖板、外圈和井道仍用 material，孔边上下才不会一深一浅。
export function plateMesh(plates, material, sideMaterial) {
  if (!plates || !plates.length) return null;
  const root = new THREE.Group();
  for (let i = 0; i < plates.length; i++) {
    const plate = plates[i];
    const shape = writeXZPath(new THREE.Shape(), plate.outer);
    const holes = plate.holes || [];
    for (let h = 0; h < holes.length; h++) shape.holes.push(writeXZPath(new THREE.Path(), holes[h]));
    const depth = Math.max(0.008, plate.maxY - plate.minY);
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1 });
    const split = sideMaterial && tintHoleSides(geo, holes);
    const mesh = new THREE.Mesh(geo, split ? [material, sideMaterial] : material);
    mesh.rotation.x = FLOOR_TILT;
    mesh.position.y = plate.minY;
    mesh.frustumCulled = false;
    root.add(mesh);
  }
  return root;
}

// 挤出盖板先写下底再写上盖，两半一样厚，侧面另成一组。
// 上盖用馆内地面，下底和侧面用外墙。绕 X 转 -90° 后，本地 +Z 朝上。
function paintDeckFaces(geo) {
  const lid = geo.groups[0];
  const side = geo.groups[1];
  const half = lid.count / 2;
  geo.clearGroups();
  geo.addGroup(lid.start + half, half, 0);
  geo.addGroup(lid.start, half, 1);
  geo.addGroup(side.start, side.count, 1);
}

export function lobeMeshes(lobes, topMat, shellMat) {
  if (!lobes.length) return null;
  const root = new THREE.Group();
  const shell = shellMat || topMat;
  for (let i = 0; i < lobes.length; i++) {
    const lobe = lobes[i];
    const geo = new THREE.ExtrudeGeometry(deckShape(lobe.r), { depth: DECK_THICK, bevelEnabled: false });
    paintDeckFaces(geo);
    const mesh = new THREE.Mesh(geo, [topMat, shell]);
    mesh.rotation.x = FLOOR_TILT;
    mesh.position.set(lobe.x, lobe.y + 0.04 - DECK_THICK, lobe.z);
    mesh.frustumCulled = false;
    root.add(mesh);
  }
  return root;
}

export function handrailMesh(rails, material) {
  if (!rails || !rails.length) return null;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.055, 0.055), material, rails.length);
  const dir = new THREE.Vector3();
  const axis = new THREE.Vector3(1, 0, 0);
  for (let i = 0; i < rails.length; i++) {
    const rail = rails[i];
    dir.set(rail.x1 - rail.x0, rail.y1 - rail.y0, rail.z1 - rail.z0);
    const len = dir.length();
    dir.multiplyScalar(1 / len);
    dummy.position.set((rail.x0 + rail.x1) / 2, (rail.y0 + rail.y1) / 2, (rail.z0 + rail.z1) / 2);
    dummy.scale.set(len, rail.sy || 1, rail.sz || 1);
    dummy.quaternion.setFromUnitVectors(axis, dir);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  return commit(mesh);
}

// CircleGeometry 经 rotation.x = -PI/2 后，本地 (cos θ, sin θ) 落到世界 (cos θ, 0, -sin θ)。
// θ 从 π 到 2π 时弧在大门外侧。栏杆长轴是本地 +X，rotation.y = atan2(-dz, dx) 才沿着这条弧。
export function deckRailMesh(lobes, glassMat, railMat) {
  if (!lobes.length) return null;
  const segments = 36;
  const count = lobes.length * segments;
  const glass = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.84, 0.035), glassMat, count);
  const rail = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.05, 0.06), railMat, count);
  let n = 0;
  for (let i = 0; i < lobes.length; i++) {
    const lobe = lobes[i];
    for (let s = 0; s < segments; s++) {
      const a0 = lobe.theta + (lobe.sweep * s) / segments;
      const a1 = lobe.theta + (lobe.sweep * (s + 1)) / segments;
      const x0 = lobe.x + Math.cos(a0) * lobe.r;
      const z0 = lobe.z - Math.sin(a0) * lobe.r;
      const x1 = lobe.x + Math.cos(a1) * lobe.r;
      const z1 = lobe.z - Math.sin(a1) * lobe.r;
      const dx = x1 - x0;
      const dz = z1 - z0;
      const len = Math.hypot(dx, dz);
      const yaw = Math.atan2(-dz, dx);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(len, 1, 1);
      dummy.position.set((x0 + x1) / 2, lobe.y + 0.5, (z0 + z1) / 2);
      dummy.updateMatrix();
      glass.setMatrixAt(n, dummy.matrix);
      dummy.position.y = lobe.y + 0.96;
      dummy.updateMatrix();
      rail.setMatrixAt(n, dummy.matrix);
      n += 1;
    }
  }
  glass.renderOrder = 3;
  const root = new THREE.Group();
  root.add(commit(glass), commit(rail));
  return root;
}

// 玻璃用一张平面。薄盒子的正反两面几乎贴在一起，走动时会闪。
export function paneMesh(boxes, material) {
  if (!boxes.length) return null;
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), material, boxes.length);
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    const sx = b.maxX - b.minX;
    const sy = b.maxY - b.minY;
    const sz = b.maxZ - b.minZ;
    dummy.position.set((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, (b.minZ + b.maxZ) / 2);
    if (sx <= sy && sx <= sz) {
      dummy.rotation.set(0, Math.PI / 2, 0);
      dummy.scale.set(sz, sy, 1);
    } else if (sz <= sx && sz <= sy) {
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(sx, sy, 1);
    } else {
      dummy.rotation.set(FLOOR_TILT, 0, 0);
      dummy.scale.set(sx, sz, 1);
    }
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  return commit(mesh);
}

function pathArea(path) {
  let area = 0;
  for (let i = 0; i < path.length; i++) {
    const p = path[i];
    const q = path[(i + 1) % path.length];
    area += p[0] * q[1] - q[0] * p[1];
  }
  return area / 2;
}

function pathHolds(path, x, y) {
  let inside = false;
  for (let i = 0, j = path.length - 1; i < path.length; j = i++) {
    const yi = path[i][1];
    const yj = path[j][1];
    const xi = path[i][0];
    const xj = path[j][0];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi) inside = !inside;
  }
  return inside;
}

// 像素台阶切一刀斜角，再丢掉贴着弦的碎点。只给厅外那块背光字用。
function roundClosed(path) {
  const count = path.length;
  if (count < 4) return path;
  const next = [];
  for (let i = 0; i < count; i++) {
    const a = path[i];
    const b = path[(i + 1) % count];
    next.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
    next.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
  }
  const slim = simplifyPath(next, 0.85);
  return slim.length >= 4 ? slim : path;
}

function simplifyPath(path, epsilon) {
  if (path.length < 4) return path;
  function keep(start, end, out) {
    let far = 0;
    let index = -1;
    const ax = path[start][0];
    const ay = path[start][1];
    const bx = path[end][0];
    const by = path[end][1];
    const abx = bx - ax;
    const aby = by - ay;
    const ab = abx * abx + aby * aby || 1;
    for (let i = start + 1; i < end; i++) {
      const px = path[i][0] - ax;
      const py = path[i][1] - ay;
      const t = Math.max(0, Math.min(1, (px * abx + py * aby) / ab));
      const dx = px - abx * t;
      const dy = py - aby * t;
      const dist = dx * dx + dy * dy;
      if (dist > far) {
        far = dist;
        index = i;
      }
    }
    if (far > epsilon * epsilon && index > 0) {
      keep(start, index, out);
      out.push(path[index]);
      keep(index, end, out);
    }
  }
  const out = [path[0]];
  keep(0, path.length - 1, out);
  out.push(path[path.length - 1]);
  return out;
}

// 像素边界。实心在左手边，翻到 Y 朝上之后外轮廓是逆时针，孔是顺时针。
export function maskPaths(mask, w, h) {
  const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x] > 0;
  const next = new Map();
  function add(x0, y0, x1, y1) {
    const key = x0 + "," + y0;
    const list = next.get(key);
    if (list) list.push([x1, y1]);
    else next.set(key, [[x1, y1]]);
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!on(x, y)) continue;
      const south = h - (y + 1);
      const north = h - y;
      if (!on(x, y + 1)) add(x, south, x + 1, south);
      if (!on(x + 1, y)) add(x + 1, south, x + 1, north);
      if (!on(x, y - 1)) add(x + 1, north, x, north);
      if (!on(x - 1, y)) add(x, north, x, south);
    }
  }
  const paths = [];
  for (const [key, outs] of next) {
    while (outs.length) {
      const start = key.split(",");
      let x = Number(start[0]);
      let y = Number(start[1]);
      const path = [[x, y]];
      let guard = 0;
      let closed = false;
      while (guard < w * h * 8) {
        guard += 1;
        const step = (next.get(x + "," + y) || []).shift();
        if (!step) break;
        x = step[0];
        y = step[1];
        if (x === path[0][0] && y === path[0][1]) {
          closed = true;
          break;
        }
        path.push([x, y]);
      }
      if (closed && path.length > 6) paths.push(path);
    }
  }
  const kept = [];
  for (let i = 0; i < paths.length; i++) {
    const slim = simplifyPath(paths[i], 1.15);
    if (Math.abs(pathArea(slim)) < 8) continue;
    kept.push(slim);
  }
  kept.sort((a, b) => Math.abs(pathArea(b)) - Math.abs(pathArea(a)));
  const shapes = [];
  for (let i = 0; i < kept.length; i++) {
    const path = kept[i];
    let depth = 0;
    let parent = -1;
    let parentArea = Infinity;
    const probe = path[0];
    for (let j = 0; j < i; j++) {
      if (!pathHolds(kept[j], probe[0], probe[1])) continue;
      depth += 1;
      const area = Math.abs(pathArea(kept[j]));
      if (area < parentArea) {
        parentArea = area;
        parent = j;
      }
    }
    if (depth % 2 === 0) shapes.push({ pts: path, holes: [], index: i });
    else if (parent >= 0) {
      for (let s = 0; s < shapes.length; s++) {
        if (shapes[s].index === parent) shapes[s].holes.push(path);
      }
    }
  }
  return shapes;
}

function rasterMask(text, px, weight) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const font = (weight || 600) + " " + px + "px Songti SC, SimSun, STSong, serif";
  ctx.font = font;
  const width = Math.max(8, Math.ceil(ctx.measureText(text).width) + Math.round(px * 0.35));
  const height = Math.max(8, Math.ceil(px * 1.4));
  canvas.width = width;
  canvas.height = height;
  ctx.font = font;
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, width / 2, height * 0.54);
  const image = ctx.getImageData(0, 0, width, height);
  const mask = new Uint8Array(width * height);
  for (let i = 0; i < mask.length; i++) mask[i] = image.data[i * 4 + 3] > 96 ? 1 : 0;
  return { mask, width, height, canvas };
}

function shapeFromPath(path) {
  const shape = new THREE.Shape();
  shape.moveTo(path[0][0], path[0][1]);
  for (let i = 1; i < path.length; i++) shape.lineTo(path[i][0], path[i][1]);
  return shape;
}

function centerPaths(shapes) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  function take(path) {
    for (let i = 0; i < path.length; i++) {
      if (path[i][0] < minX) minX = path[i][0];
      if (path[i][0] > maxX) maxX = path[i][0];
      if (path[i][1] < minY) minY = path[i][1];
      if (path[i][1] > maxY) maxY = path[i][1];
    }
  }
  for (let i = 0; i < shapes.length; i++) {
    take(shapes[i].pts);
    for (let h = 0; h < shapes[i].holes.length; h++) take(shapes[i].holes[h]);
  }
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  function shift(path) {
    const out = [];
    for (let i = 0; i < path.length; i++) out.push([path[i][0] - cx, path[i][1] - cy]);
    return out;
  }
  for (let i = 0; i < shapes.length; i++) {
    shapes[i].pts = shift(shapes[i].pts);
    for (let h = 0; h < shapes[i].holes.length; h++) shapes[i].holes[h] = shift(shapes[i].holes[h]);
  }
  return {
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
    cx,
    cy,
  };
}

const letterMat = new THREE.MeshBasicMaterial({ color: 0x2c2926, fog: false });
const facadeMat = new THREE.MeshBasicMaterial({ color: 0x2c2926, fog: false });
// 厅外背光字跟着雾走。关掉雾的话，远处黑字会一直是实心的，抠在发灰的楼面上。
const backFaceMat = new THREE.MeshBasicMaterial({ color: 0x141210 });
const backEdgeMat = new THREE.MeshBasicMaterial({ color: 0x6b5436 });

// 滑动窗口盒式模糊，横竖各三遍近似高斯。把距离场的折脊揉开，只留一片匀开的软光。
function boxBlurH(src, dst, w, h, r) {
  const inv = 1 / (r * 2 + 1);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = 0;
    for (let k = -r; k <= r; k++) if (k >= 0 && k < w) sum += src[row + k];
    for (let x = 0; x < w; x++) {
      dst[row + x] = sum * inv;
      const add = x + r + 1;
      const sub = x - r;
      if (add < w) sum += src[row + add];
      if (sub >= 0) sum -= src[row + sub];
    }
  }
}

function boxBlurV(src, dst, w, h, r) {
  const inv = 1 / (r * 2 + 1);
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let k = -r; k <= r; k++) if (k >= 0 && k < h) sum += src[k * w + x];
    for (let y = 0; y < h; y++) {
      dst[y * w + x] = sum * inv;
      const add = y + r + 1;
      const sub = y - r;
      if (add < h) sum += src[add * w + x];
      if (sub >= 0) sum -= src[sub * w + x];
    }
  }
}

// 一维距离变换：每个位置换成到最近字形格子的平方距离。横竖各做一次得到欧氏距离场。
function edt1d(f, n, out, v, z) {
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * (q - v[k]));
    while (s <= z[k]) {
      k--;
      s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * (q - v[k]));
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const dx = q - v[k];
    out[q] = dx * dx + f[v[k]];
  }
}

// 字模铺一层发虚的暖白，贴在立体字背面。正面挡住字心，笔画之间和外面露出光。
// 一层是距离场里的轮廓光：紧贴字形处最亮，往外按指数慢慢沉入墙色。
// 另一层是扩散：把等距线的尖角细棱揉成连续软光，再用软肩曝光收住高光。
// spread / curve / ceiling 控制扩散半径、软肩曲线和峰值：名牌和方向字都收窄到贴着各自的字形发光。
function letterHalo(raster, box, gain, reach, spread, curve, ceiling) {
  const W = raster.width;
  const H = raster.height;
  const mask = raster.mask;
  const INF = 1e12;
  const amp = 0.95;
  const q = 2;
  // 尾巴要留到看不见为止，不能到了平面边还剩一格亮色；距离场也要算满整张光晕。
  const pad = Math.ceil(Math.round(H * 1.42) / q);
  const bw = Math.ceil(W / q);
  const bh = Math.ceil(H / q);
  const w = bw + pad * 2;
  const h = bh + pad * 2;
  const FW = w * q;
  const FH = h * q;
  const N = FW * FH;
  const OFF = pad * q;
  const tau = reach == null ? 30 : reach;
  const maxLen = Math.max(FW, FH);
  const line = new Float64Array(maxLen);
  const squared = new Float64Array(maxLen);
  const v = new Int32Array(maxLen);
  const z = new Float64Array(maxLen + 1);
  const rows = new Float64Array(N);
  for (let y = 0; y < FH; y++) {
    const row = y * FW;
    const ly = y - OFF;
    const inside = ly >= 0 && ly < H;
    for (let x = 0; x < FW; x++) {
      const lx = x - OFF;
      line[x] = inside && lx >= 0 && lx < W && mask[ly * W + lx] ? 0 : INF;
    }
    edt1d(line, FW, squared, v, z);
    for (let x = 0; x < FW; x++) rows[row + x] = squared[x];
  }
  const dist2 = new Float64Array(N);
  for (let x = 0; x < FW; x++) {
    for (let y = 0; y < FH; y++) line[y] = rows[y * FW + x];
    edt1d(line, FH, squared, v, z);
    for (let y = 0; y < FH; y++) dist2[y * FW + x] = squared[y];
  }
  const base = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let yy = 0; yy < q; yy++) {
        const row = (y * q + yy) * FW + x * q;
        for (let xx = 0; xx < q; xx++) {
          const d = dist2[row + xx];
          sum += d === 0 ? 1 : amp * Math.exp(-Math.sqrt(d) / tau);
        }
      }
      base[y * w + x] = sum / (q * q);
    }
  }
  // 距离变换的等距线在笔画弯角会折成细棱；把亮度场再柔柔地晕开一道，抹掉放射的硬线。
  // spread 是半分辨率下的滑动窗口半径：越小，光越贴着每一笔，字与字之间越不会糊成一片。
  const soft = spread == null ? 12 : spread;
  const temp = new Float32Array(w * h);
  for (let pass = 0; pass < 3; pass++) {
    boxBlurH(base, temp, w, h, soft);
    boxBlurV(temp, base, w, h, soft);
  }
  // 方向字的光比厅外名牌暗：gain 只把光的颜色压暗，不改光斑的形状。
  const k = gain == null ? 1 : gain;
  // 扩散会压低贴着字边的峰值。按本张光的实际峰值做软肩曝光：最近处仍亮到暖白，
  // 往外平缓回落，但不会像线性拉亮那样亮成一大块死白。
  let peak = 0;
  for (let i = 0; i < base.length; i++) if (base[i] > peak) peak = base[i];
  const knee = curve == null ? 1.7 : curve;
  const shoulder = 1 - Math.exp(-knee);
  const pixels = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const exposed = (1 - Math.exp(-knee * base[i] / peak)) / shoulder;
      const v = Math.min(1, Math.max(0, exposed * (ceiling == null ? 0.975 : ceiling)));
      // 暗处偏琥珀，贴近灯芯才提白；不是整层一个死色。
      let t = (v - 0.45) / 0.5;
      t = t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
      // 低位有序抖动：暗处每级只差一点亮度，不抖的话渐变外沿会析出等高线。
      let noise = (0.06711056 * x + 0.00583715 * y) % 1;
      noise = 52.9829189 * noise;
      noise -= Math.floor(noise);
      const o = i * 4;
      pixels[o] = Math.round(255 * k);
      pixels[o + 1] = Math.round((238 + 12 * t) * k);
      pixels[o + 2] = Math.round((216 + 24 * t) * k);
      pixels[o + 3] = Math.min(255, Math.max(0, Math.round(v * 255 + noise - 0.5)));
    }
  }
  // 直接传原始像素，不经 Canvas 的预乘存储；低透明区的暖色才不会被压灰。
  const tex = new THREE.DataTexture(pixels, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = true;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(w * q, h * q), mat);
  plane.position.set(bw * q / 2 - box.cx, bh * q / 2 - box.cy, 0);
  plane.renderOrder = 2;
  return plane;
}

// 黑字铺在挤出正面之前。用字体自己的抗锯齿，并留下缩小用的 mip。硬切的像素边在远处会结成一块黑斑。
function letterInk(raster, box, z) {
  const canvas = document.createElement("canvas");
  canvas.width = raster.width;
  canvas.height = raster.height;
  const ctx = canvas.getContext("2d");
  if (raster.canvas) ctx.drawImage(raster.canvas, 0, 0);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = "#141210";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(raster.width, raster.height), mat);
  plane.position.set(raster.width / 2 - box.cx, raster.height / 2 - box.cy, z);
  plane.renderOrder = 4;
  return plane;
}

export function setFacadeSignNight(glow) {
  facadeMat.color.set(glow ? 0xb0aba2 : 0x2c2926);
}

function offsetSeg(ax, ay, bx, by, dist) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * dist;
  const ny = (dx / len) * dist;
  return { ax: ax + nx, ay: ay + ny, bx: bx + nx, by: by + ny };
}

function lineHit(a, b) {
  const dax = a.bx - a.ax;
  const day = a.by - a.ay;
  const dbx = b.bx - b.ax;
  const dby = b.by - b.ay;
  const det = dax * dby - day * dbx;
  if (Math.abs(det) < 1e-8) return [a.bx, a.by];
  const t = ((b.ax - a.ax) * dby - (b.ay - a.ay) * dbx) / det;
  return [a.ax + dax * t, a.ay + day * t];
}

function polyArea(poly) {
  let area = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    area += p[0] * q[1] - q[0] * p[1];
  }
  return area / 2;
}

function ensureCcw(poly) {
  if (polyArea(poly) < 0) poly.reverse();
  return poly;
}

// 等宽折线。端头垂直于笔画，尖角用交点，不另加圆角。
function chevronBand(pts, width) {
  const hw = width / 2;
  const leftS = [];
  const rightS = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    leftS.push(offsetSeg(a[0], a[1], b[0], b[1], hw));
    rightS.push(offsetSeg(a[0], a[1], b[0], b[1], -hw));
  }
  const left = [[leftS[0].ax, leftS[0].ay]];
  const right = [[rightS[0].ax, rightS[0].ay]];
  for (let i = 1; i < pts.length - 1; i++) {
    left.push(lineHit(leftS[i - 1], leftS[i]));
    right.push(lineHit(rightS[i - 1], rightS[i]));
  }
  const lastL = leftS[leftS.length - 1];
  const lastR = rightS[rightS.length - 1];
  left.push([lastL.bx, lastL.by]);
  right.push([lastR.bx, lastR.by]);
  return ensureCcw(left.concat(right.reverse()));
}

function polyBounds(polys) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < polys.length; i++) {
    const poly = polys[i];
    for (let p = 0; p < poly.length; p++) {
      const x = poly[p][0];
      const y = poly[p][1];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  return { minX, maxX, minY, maxY, w: maxX - minX, h: maxY - minY };
}

// << >> 用折线，不走字体像素。圆角只收汉字的像素台阶，用在尖括号上会把笔画收糊，字和光对不齐。
function chevronMark(kind, px) {
  if (kind !== "<<" && kind !== ">>") return null;
  const stroke = px * 0.2;
  const half = px * 0.34;
  const span = px * 0.42;
  const gap = px * 0.12;
  const one = (apex) => chevronBand([[apex + span, half], [apex, 0], [apex + span, -half]], stroke);
  let polys = [one(0), one(span + gap)];
  let box = polyBounds(polys);
  const fit = px / box.h;
  polys = polys.map((poly) => poly.map((p) => [(p[0] - box.minX) * fit, (p[1] - box.minY) * fit]));
  if (kind === ">>") {
    box = polyBounds(polys);
    polys = polys.map((poly) => poly.map((p) => [box.w - p[0], p[1]]));
  }
  for (let i = 0; i < polys.length; i++) ensureCcw(polys[i]);
  box = polyBounds(polys);
  const marginX = Math.round(px * 0.18);
  const width = Math.max(8, Math.ceil(box.w + marginX * 2));
  const height = Math.max(8, Math.ceil(px * 1.4));
  const ox = (width - box.w) / 2 - box.minX;
  const oy = (height - box.h) / 2 - box.minY;
  const shapes = [];
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#fff";
  for (let i = 0; i < polys.length; i++) {
    const pts = [];
    ctx.beginPath();
    for (let p = 0; p < polys[i].length; p++) {
      const x = polys[i][p][0] + ox;
      const y = polys[i][p][1] + oy;
      pts.push([x, y]);
      if (p === 0) ctx.moveTo(x, height - y);
      else ctx.lineTo(x, height - y);
    }
    ctx.closePath();
    ctx.fill();
    shapes.push({ pts, holes: [] });
  }
  const image = ctx.getImageData(0, 0, width, height);
  const mask = new Uint8Array(width * height);
  for (let i = 0; i < mask.length; i++) mask[i] = image.data[i * 4 + 3] > 96 ? 1 : 0;
  return { raster: { mask, width, height, canvas }, shapes };
}

function solidSign(sign) {
  try {
    const px = sign.backlight ? 176 : (sign.h > 0.5 ? 64 : 48);
    const built = sign.mark ? chevronMark(sign.mark, px) : null;
    const raster = built ? built.raster : rasterMask(sign.text, px, sign.backlight ? 700 : 600);
    const shapes = built ? built.shapes : maskPaths(raster.mask, raster.width, raster.height);
    if (!shapes.length) return null;
    if (sign.backlight && !built) {
      for (let i = 0; i < shapes.length; i++) {
        shapes[i].pts = roundClosed(shapes[i].pts);
        for (let h = 0; h < shapes[i].holes.length; h++) shapes[i].holes[h] = roundClosed(shapes[i].holes[h]);
      }
    }
    const box = centerPaths(shapes);
    const scale = sign.h / box.height;
    const group = new THREE.Group();
    const depth = (sign.depth || 0.045) / scale;
    const faceMat = sign.backlight ? backFaceMat : (sign.facade ? facadeMat : letterMat);
    for (let i = 0; i < shapes.length; i++) {
      const shape = shapeFromPath(shapes[i].pts);
      for (let h = 0; h < shapes[i].holes.length; h++) {
        const hole = new THREE.Path();
        const pts = shapes[i].holes[h];
        hole.moveTo(pts[0][0], pts[0][1]);
        for (let p = 1; p < pts.length; p++) hole.lineTo(pts[p][0], pts[p][1]);
        shape.holes.push(hole);
      }
      const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, steps: 1, curveSegments: 1 });
      const mesh = sign.backlight
        ? new THREE.Mesh(geo, [faceMat, backEdgeMat])
        : new THREE.Mesh(geo, faceMat);
      mesh.renderOrder = 3;
      group.add(mesh);
    }
    if (sign.backlight) {
      // 名牌收窄扩散范围；方向字沿用同样贴字的光形，但维持较暗一档的亮度。
      // gain .68 补回收窄后少掉的亮面积，不把次要字牌提到名牌的亮度级。
      const halo = sign.mark
        ? letterHalo(raster, box, 0.68, 40, 5, 2.2, 0.94)
        : letterHalo(raster, box, 1, 18, 5, 2.2, 0.94);
      // 字背离门墙只有 1 厘米。光卡片按像素塞到墙里会被深度测试吃掉，收到字背后面 4 毫米。
      halo.position.z = -0.004 / scale;
      group.add(halo);
      group.add(letterInk(raster, box, depth + 0.35));
    }
    group.scale.set(scale, scale, scale);
    group.position.set(sign.x, sign.y, sign.z);
    group.rotation.y = sign.yaw || 0;
    return group;
  } catch {
    return null;
  }
}

export function labelMeshes(signs) {
  if (!signs || !signs.length) return null;
  const root = new THREE.Group();
  for (let i = 0; i < signs.length; i++) {
    const mesh = solidSign(signs[i]);
    if (mesh) root.add(mesh);
  }
  return root;
}

function paintInstances(geo, material, count, place, tint) {
  if (!count) return null;
  const mesh = new THREE.InstancedMesh(geo, material, count);
  const color = new THREE.Color();
  for (let i = 0; i < count; i++) {
    place(i);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    if (tint) {
      color.copy(tint(i));
      mesh.setColorAt(i, color);
    }
  }
  if (tint && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return commit(mesh);
}

// 圆桌套装使用 js/lobby-set.js 的几何（与效果图/离线校验同一份），每层各一套实例。
let lobbySetGeometries = null;
function lobbySetParts() {
  if (!lobbySetGeometries) lobbySetGeometries = buildLobbySetGeometries();
  return lobbySetGeometries;
}

// 灭火器与整套圆桌椅都是重复的小物体，各用一份实例，不给每层单独材质。
export function lobbyPropMeshes(extinguishers, tables, mats) {
  const root = new THREE.Group();
  const cans = extinguishers || [];
  const sets = tables || [];
  if (cans.length) {
    const aisle = (i) => (cans[i].x > 0 ? -1 : 1);
    const foot = (i) => cans[i].y + 0.046;
    root.add(paintInstances(new THREE.CylinderGeometry(0.078, 0.09, 0.04, 12), mats.metal, cans.length, (i) => {
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(cans[i].x, foot(i) + 0.02, cans[i].z);
    }));
    root.add(paintInstances(new THREE.CylinderGeometry(0.068, 0.074, 0.4, 14), mats.red, cans.length, (i) => {
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(cans[i].x, foot(i) + 0.236, cans[i].z);
    }));
    root.add(paintInstances(new THREE.CylinderGeometry(0.034, 0.068, 0.05, 12), mats.red, cans.length, (i) => {
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(cans[i].x, foot(i) + 0.452, cans[i].z);
    }));
    root.add(paintInstances(new THREE.CylinderGeometry(0.02, 0.02, 0.04, 8), mats.metal, cans.length, (i) => {
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(cans[i].x, foot(i) + 0.492, cans[i].z);
    }));
    root.add(paintInstances(new THREE.BoxGeometry(0.078, 0.016, 0.028), mats.metal, cans.length, (i) => {
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(cans[i].x, foot(i) + 0.516, cans[i].z);
    }));
    root.add(paintInstances(new THREE.CylinderGeometry(0.015, 0.015, 0.012, 8), mats.metal, cans.length, (i) => {
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(cans[i].x, foot(i) + 0.53, cans[i].z);
    }));
    root.add(paintInstances(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 6), mats.metal, cans.length, (i) => {
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(cans[i].x + aisle(i) * 0.096, foot(i) + 0.3, cans[i].z);
    }));
    root.add(paintInstances(new THREE.CylinderGeometry(0.01, 0.012, 0.05, 6), mats.metal, cans.length, (i) => {
      dummy.rotation.set(0, 0, Math.PI / 2);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(cans[i].x + aisle(i) * 0.12, foot(i) + 0.2, cans[i].z);
    }));
    root.add(paintInstances(new THREE.BoxGeometry(0.01, 0.09, 0.055), mats.label, cans.length, (i) => {
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(cans[i].x + aisle(i) * 0.08, foot(i) + 0.26, cans[i].z);
    }));
  }
  if (!sets.length) return root.children.length ? root : null;
  // 套装几何以地面 y=0 为底；桌锚点 table.y 比楼板顶面低 0.056，实例抬到旧家具落地高度。
  const floorLift = 0.056;
  for (const part of lobbySetParts()) {
    const material = mats[part.material];
    if (!material) throw new Error("lobby set material missing: " + part.material);
    root.add(paintInstances(part.geometry, material, sets.length, (i) => {
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(sets[i].x, sets[i].y + floorLift, sets[i].z);
    }));
  }
  return root;
}

export function colliderLines(walls) {
  const pts = [];
  const y = 0.07;
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    pts.push(
      w.minX, y, w.minZ, w.maxX, y, w.minZ,
      w.maxX, y, w.minZ, w.maxX, y, w.maxZ,
      w.maxX, y, w.maxZ, w.minX, y, w.maxZ,
      w.minX, y, w.maxZ, w.minX, y, w.minZ,
    );
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  return new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x2456b0 }));
}

function paintBoxes(list, material) {
  if (!list.length) return null;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, list.length);
  const color = new THREE.Color();
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(b.w, b.h, b.d);
    dummy.position.set(b.x, b.y, b.z);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    if (b.color != null) {
      color.setHex(b.color);
      mesh.setColorAt(i, color);
    }
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return commit(mesh);
}

// 广场树形与落影包络都在 plaza-trees.js；长椅本体在 plaza-bench.js；花坛整盆在 plaza-flowers.js。
// 花坛沿用 yard 里旧的 hedge 槽位，但已是带花木的整盆模型；影子直接取实际顶点轮廓，顶高跟模型走。
const YARD_FLOWER_GEOMETRY = buildPlazaFlowerGeometry();
YARD_FLOWER_GEOMETRY.computeBoundingBox();
const YARD_HEDGE_H = YARD_FLOWER_GEOMETRY.boundingBox.max.y;
const YARD_FLOWER_POINTS = (() => {
  const pos = YARD_FLOWER_GEOMETRY.attributes.position;
  const seen = new Set();
  const points = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const key = `${Math.round(x * 1e5)},${Math.round(y * 1e5)},${Math.round(z * 1e5)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    points.push([x, y, z]);
  }
  return points;
})();
const BENCH_SEAT = { y: 0.44, lx: 0, lz: 0.02, hx: 1.28, hy: 0.035, hz: 0.23 };
const BENCH_BACK = { y: 0.66, lx: 0, lz: -0.2, hx: 1.28, hy: 0.21, hz: 0.03 };
const BENCH_LEG = { y: 0.21, lx: 1.12, lz: 0.02, hx: 0.04, hy: 0.21, hz: 0.23 };

function pushPoly(out, poly) {
  if (poly && poly.length >= 3) out.push(poly);
}

function benchPoly(x, z, yaw, part, sun, blockers, blockSun) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const cx = x + part.lx * c + part.lz * s;
  const cz = z - part.lx * s + part.lz * c;
  return castBox(cx, part.y, cz, part.hx, part.hy, part.hz, yaw, sun, blockers, blockSun);
}

function yardTop(item) {
  if (item.kind === "tree") {
    const kind = treeKind(item);
    return treeShadowParts(kind).probeY * treePose(kind, item.x, item.z).sy;
  }
  if (item.kind === "hedge") return YARD_HEDGE_H;
  return BENCH_BACK.y + BENCH_BACK.hy;
}

// 树冠和树干、椅面和椅腿合成一块。分开铺在同一高度上会互相闪。
function unionHull(parts) {
  const pts = [];
  for (let i = 0; i < parts.length; i++) {
    const poly = parts[i];
    if (!poly) continue;
    for (let k = 0; k < poly.length; k++) pts.push(poly[k]);
  }
  return shadowHull(pts);
}

function polyBox(poly) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    if (p[0] < minX) minX = p[0];
    if (p[0] > maxX) maxX = p[0];
    if (p[1] < minZ) minZ = p[1];
    if (p[1] > maxZ) maxZ = p[1];
  }
  return { minX, maxX, minZ, maxZ };
}

// 正门前这一段空地。清晨太阳低，东侧的树影会扫过门口，几块叠在亮地上显得乱。
const DOOR_APRON = { minX: -3.4, maxX: 3.4, minZ: PLAZA.minZ, maxZ: 14 };

function hitsDoorApron(poly) {
  if (!poly || poly.length < 3) return false;
  const box = polyBox(poly);
  return box.maxX > DOOR_APRON.minX && box.minX < DOOR_APRON.maxX && box.maxZ > DOOR_APRON.minZ && box.minZ < DOOR_APRON.maxZ;
}

function liftCastSun(sun, y) {
  const horiz = Math.hypot(sun.x, sun.z) || 1e-4;
  const flat = Math.sqrt(Math.max(0, 1 - y * y));
  return { x: (sun.x / horiz) * flat, y, z: (sun.z / horiz) * flat };
}

// 叶团按实例的朝向/缩放变换后，朝太阳取轮廓一圈，再投到地面。
// 松的云片和悬铃木的宽伞冠都不再是一个球壳。
function castTreeLobe(item, pose, part, castSun, blockers, sun) {
  const c = Math.cos(pose.yaw);
  const s = Math.sin(pose.yaw);
  const ax = part.rx * pose.sx;
  const ay = part.ry * pose.sy;
  const az = part.rz * pose.sz;
  const wy = part.y * pose.sy;
  // 世界太阳方向变到椭球本地标架（含实例缩放），再取轮廓的基。
  let nx = ax * (c * castSun.x - s * castSun.z);
  let ny = ay * castSun.y;
  let nz = az * (s * castSun.x + c * castSun.z);
  const nl = Math.hypot(nx, ny, nz) || 1;
  nx /= nl; ny /= nl; nz /= nl;
  let hx = 0, hy = 1, hz = 0;
  if (Math.abs(ny) > 0.85) { hx = 1; hy = 0; }
  let e1x = ny * hz - nz * hy;
  let e1y = nz * hx - nx * hz;
  let e1z = nx * hy - ny * hx;
  const e1l = Math.hypot(e1x, e1y, e1z) || 1;
  e1x /= e1l; e1y /= e1l; e1z /= e1l;
  const e2x = ny * e1z - nz * e1y;
  const e2y = nz * e1x - nx * e1z;
  const e2z = nx * e1y - ny * e1x;
  const pts = [];
  const steps = 14;
  const cx = item.x + c * part.x + s * part.z;
  const cz = item.z - s * part.x + c * part.z;
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const ct = Math.cos(t), st = Math.sin(t);
    const ox = ax * (e1x * ct + e2x * st);
    const oy = ay * (e1y * ct + e2y * st);
    const oz = az * (e1z * ct + e2z * st);
    const p = projectShadowXZ(cx + c * ox + s * oz, wy + oy, cz - s * ox + c * oz, castSun, blockers, sun);
    if (p) pts.push(p);
  }
  return shadowHull(pts);
}

function castFlowerbed(item, castSun, blockers, sun) {
  const yaw = item.yaw || 0;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const pts = [];
  for (let i = 0; i < YARD_FLOWER_POINTS.length; i++) {
    const p = YARD_FLOWER_POINTS[i];
    const x = item.x + p[0] * c + p[2] * s;
    const z = item.z - p[0] * s + p[2] * c;
    const hit = projectShadowXZ(x, p[1], z, castSun, blockers, sun);
    if (hit) pts.push(hit);
  }
  return shadowHull(pts);
}

function yardItemPoly(item, castSun, blockers, sun) {
  if (item.kind === "tree") {
    const kind = treeKind(item);
    const pose = treePose(kind, item.x, item.z);
    const parts = treeShadowParts(kind);
    const cast = [];
    for (let i = 0; i < parts.lobes.length; i++) {
      pushPoly(cast, castTreeLobe(item, pose, parts.lobes[i], castSun, blockers, sun));
    }
    const c = Math.cos(pose.yaw);
    const s = Math.sin(pose.yaw);
    const tr = parts.trunk;
    pushPoly(
      cast,
      castCylinder(
        item.x + c * tr.x + s * tr.z,
        item.z - s * tr.x + c * tr.z,
        tr.y0 * pose.sy,
        tr.y1 * pose.sy,
        tr.r0 * pose.sx,
        tr.r1 * pose.sx,
        castSun,
        6,
        blockers,
        sun,
      ),
    );
    return unionHull(cast);
  }
  if (item.kind === "hedge") {
    return castFlowerbed(item, castSun, blockers, sun);
  }
  if (item.kind === "bench") {
    const yaw = item.yaw || 0;
    return unionHull([
      benchPoly(item.x, item.z, yaw, BENCH_SEAT, castSun, blockers, sun),
      benchPoly(item.x, item.z, yaw, BENCH_BACK, castSun, blockers, sun),
      benchPoly(item.x, item.z, yaw, { ...BENCH_LEG, lx: -BENCH_LEG.lx }, castSun, blockers, sun),
      benchPoly(item.x, item.z, yaw, BENCH_LEG, castSun, blockers, sun),
    ]);
  }
  return null;
}

// 树冠、树干、矮篱、长椅各自按网格投到地面。长椅带朝向，不跟太阳转成一条椭圆。
// 黄昏把仰角托住，影子仍朝太阳的反方向，只是不再铺成一整条。被楼挡住的不再投影。
// 影子若扫进正门前的空地，再把仰角抬高，收到物体旁边，不在门口叠成几块。
export function yardShadowPolys(items, sun, blockers) {
  const polys = [];
  if (!items || !sun) return polys;
  const castSun = softenCastSun(sun);
  const lifts = [0.48, 0.62, 0.78];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (lightBlocked(item.x, yardTop(item), item.z, sun, blockers)) continue;
    let cast = castSun;
    let poly = yardItemPoly(item, cast, blockers, sun);
    if (hitsDoorApron(poly)) {
      for (let s = 0; s < lifts.length; s++) {
        cast = liftCastSun(sun, lifts[s]);
        poly = yardItemPoly(item, cast, blockers, sun);
        if (!hitsDoorApron(poly)) break;
      }
    }
    pushPoly(polys, poly);
  }
  return polys;
}

// 凸多边形切掉 z 小于 zMin 的部分，绕向不变。
function clipMinZ(poly, zMin) {
  if (!poly || poly.length < 3) return [];
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const prev = poly[(i + poly.length - 1) % poly.length];
    const cur = poly[i];
    const prevIn = prev[1] >= zMin;
    const curIn = cur[1] >= zMin;
    if (curIn !== prevIn) {
      const dz = cur[1] - prev[1];
      const t = dz === 0 ? 0 : (zMin - prev[1]) / dz;
      out.push([prev[0] + (cur[0] - prev[0]) * t, zMin]);
    }
    if (curIn) out.push(cur);
  }
  return out.length >= 3 ? out : [];
}

// 观景台是朝广场的半圆板。只把最低一层投到板外的广场上。
// 上面几层落在下一层台面上。都铺到地面会叠成一片，还压进一层楼板里，跟着走动闪。
// 实边收到楼体外皮。软边不再往楼里扩，否则会钻进楼板，墙根反而留一条亮缝。
// 太阳从楼后照来、投影整块离开墙根、又还在观景台正前方时，把门宽那条边留在墙上，影子才连着楼。
// 低太阳扫到楼侧、只剩一条薄片、又不盖住观景台自己时，那条碎片不铺。
export function deckShadowPolys(lobes, sun) {
  const polys = [];
  if (!lobes || !sun || !lobes.length) return polys;
  let lobe = lobes[0];
  for (let i = 1; i < lobes.length; i++) {
    if (lobes[i].y < lobe.y) lobe = lobes[i];
  }
  const n = 28;
  const top = lobe.y + 0.04;
  const bot = top - DECK_THICK;
  const pts = [];
  for (let s = 0; s <= n; s++) {
    const a = Math.PI + (Math.PI * s) / n;
    const x = lobe.x + Math.cos(a) * lobe.r;
    const z = lobe.z - Math.sin(a) * lobe.r;
    pts.push(projectShadowXZ(x, top, z, sun));
    pts.push(projectShadowXZ(x, bot, z, sun));
  }
  let hull = shadowHull(pts);
  if (hull.length < 3) return polys;
  const wallZ = lobe.z;
  const deckX0 = lobe.x - lobe.r;
  const deckX1 = lobe.x + lobe.r;
  const thrown = polyBox(hull);
  const overDeck = thrown.maxX > deckX0 && thrown.minX < deckX1;
  if (overDeck && thrown.minZ > wallZ + 0.15) {
    pts.push([deckX0, wallZ], [deckX1, wallZ]);
    hull = shadowHull(pts);
  }
  const poly = clipMinZ(hull, wallZ);
  if (poly.length < 3) return polys;
  const kept = polyBox(poly);
  const thin = kept.maxZ - kept.minZ < 0.9;
  const onDeck = kept.maxX > deckX0 - 0.4 && kept.minX < deckX1 + 0.4;
  if (thin && !onDeck) return polys;
  poly.sealZ = wallZ;
  pushPoly(polys, poly);
  return polys;
}

export function yardMeshes(items, treeMat, hedgeMat, benchMat, detail = "high") {
  if (!items || !items.length) return null;
  const trees = { plane: [], pine: [] };
  const hedges = [];
  const benches = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.kind === "tree") trees[treeKind(item)].push(item);
    else if (item.kind === "hedge") hedges.push(item);
    else benches.push(item);
  }
  const root = new THREE.Group();
  // 每个品种一份当前档位的合并几何、一个 InstancedMesh、一份顶点色材质；不逐棵建网格。
  for (const species of ["plane", "pine"]) {
    const list = trees[species];
    if (!list.length) continue;
    const geometry = treeGeometry(species, detail);
    const mesh = new THREE.InstancedMesh(geometry, treeMat, list.length);
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      const pose = treePose(species, t.x, t.z);
      dummy.rotation.set(0, pose.yaw, 0);
      dummy.scale.set(pose.sx, pose.sy, pose.sz);
      dummy.position.set(t.x, 0, t.z);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.name = geometry.name;
    root.add(commit(mesh));
  }
  if (hedges.length) {
    const mesh = new THREE.InstancedMesh(YARD_FLOWER_GEOMETRY, hedgeMat, hedges.length);
    for (let i = 0; i < hedges.length; i++) {
      const h = hedges[i];
      dummy.rotation.set(0, h.yaw || 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(h.x, 0, h.z);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.name = "plaza-flowerbed";
    root.add(commit(mesh));
  }
  if (benches.length) {
    // 整把归栖长椅（铸铁侧架、卷涡扶手、柚木色座背板条与黄铜细部）共用当前画质的一份几何、一次绘制。
    // 与广场树同一画质参数：高/中/低只影响几何，材质、位姿与落影包络不随档位改变。
    const benchGeom = buildBenchGeometry(detail);
    const mesh = new THREE.InstancedMesh(benchGeom, benchMat, benches.length);
    for (let i = 0; i < benches.length; i++) {
      const b = benches[i];
      dummy.rotation.set(0, b.yaw || 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(b.x, 0, b.z);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.name = "plaza-bench" + (detail === "mid" || detail === "low" ? "-" + detail : "");
    root.add(commit(mesh));
  }
  return root;
}

function flat(material, w, d, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
  mesh.rotation.x = FLOOR_TILT;
  mesh.position.set(x, y, z);
  return mesh;
}

function hash01(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function sheet(material, pts, y) {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], -pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], -pts[i][1]);
  shape.closePath();
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), material);
  mesh.rotation.x = FLOOR_TILT;
  mesh.position.y = y;
  return mesh;
}

function pushWindows(dark, lit, body, axis, face, seed) {
  const span = axis === "z" ? body.d : body.w;
  const floors = Math.max(2, Math.round(body.h / 3.15));
  const cols = Math.max(2, Math.min(5, Math.floor((span - 0.9) / 1.85)));
  const winW = Math.min(0.92, (span / cols) - 0.72);
  const pitch = (body.h - 1.15) / floors;
  const winH = Math.min(1.15, pitch - 0.55);
  if (winW < 0.42 || winH < 0.5) return;
  const awake = hash01(seed) > 0.2;
  for (let f = 0; f < floors; f++) {
    const y = body.y0 + 0.72 + (f + 0.5) * pitch;
    const floorOn = awake && hash01(seed + (f + 1) * 5.3) > 0.4;
    for (let c = 0; c < cols; c++) {
      const along = -span / 2 + (c + 0.5) * (span / cols);
      const on = floorOn && hash01(seed + f * 17 + c * 3.1) > 0.42;
      const pane = {
        x: axis === "z" ? body.x + face * (body.w / 2 + 0.045) : body.x + along,
        y,
        z: axis === "z" ? body.z + along : body.z + face * (body.d / 2 + 0.045),
        w: axis === "z" ? 0.045 : winW,
        h: winH,
        d: axis === "z" ? winW : 0.045,
      };
      (on ? lit : dark).push(pane);
    }
  }
}

function keepOut(x, z, w, d) {
  const x0 = x - w / 2;
  const x1 = x + w / 2;
  const z0 = z - d / 2;
  const z1 = z + d / 2;
  const hit = (ax0, ax1, az0, az1) => x1 > ax0 && x0 < ax1 && z1 > az0 && z0 < az1;
  if (hit(-21, 21, -39, 7)) return true;
  return hit(PLAZA.minX - 1, PLAZA.maxX + 1, 3, PLAZA.maxZ + 1);
}

// 馆外全是盒子、锥和几片面。云每帧只改横坐标。
export function horizonMeshes(mats) {
  const root = new THREE.Group();
  root.add(flat(mats.grass, 780, 780, 0, -0.04, 0));
  root.add(sheet(mats.water, [
    [-12, 86], [-28, 108], [-24, 148], [-4, 178], [14, 170],
    [28, 142], [22, 110], [6, 84],
  ], 0.02));
  root.add(sheet(mats.water, [
    [-250, 214], [-168, 236], [-40, 222], [28, 258], [150, 228],
    [248, 252], [236, 338], [40, 312], [-80, 346], [-246, 318],
  ], 0.018));
  const z1 = PLAZA_PATH.z1;
  const crossZ = PLAZA_CROSS_Z;
  // 北端压进楼体外皮 2 厘米，盖住门口楼板的下沿，中间不留一条广场原色。圆心仍用原来的交点。
  const north = PLAZA.minZ - 0.02;
  const approach = flat(mats.path, 3.6, z1 - north, 0, 0.012, (north + z1) / 2);
  approach.name = "plaza-approach";
  root.add(approach);
  root.add(flat(mats.path, PLAZA.maxX - PLAZA.minX - 14, 3.6, 0, 0.012, crossZ));
  const disc = new THREE.Mesh(new THREE.CircleGeometry(5.4, 28), mats.disc);
  disc.rotation.x = FLOOR_TILT;
  disc.position.set(0, 0.016, crossZ);
  root.add(disc);

  const plaster = [0xc4553a, 0xd8c7a6, 0x7f8c9a, 0xc9844a, 0x6f7f72, 0xb08968, 0x4e6270, 0xe0d2b8, 0x7a5b78, 0xa33b32, 0x9aa58b, 0x5c6a78];
  const roofs = [0x6e3a32, 0x4a5560, 0x8a5a3a, 0x3e4a44, 0x705848, 0x5c5348];
  const rows = [
    { x: 30, z: -33, n: 3, axis: "z", gap: 12, w: 8.5, d: 9, h: 12, face: -1 },
    { x: -30, z: -33, n: 3, axis: "z", gap: 12, w: 8.5, d: 9, h: 12, face: 1 },
    { x: 52, z: 6, n: 4, axis: "z", gap: 12, w: 9, d: 8, h: 13, face: -1 },
    { x: -52, z: 6, n: 4, axis: "z", gap: 12, w: 9, d: 8, h: 13, face: 1 },
    { x: -37, z: 60, n: 6, axis: "x", gap: 15, w: 11, d: 9, h: 12, face: -1 },
    { x: -40, z: 90, n: 6, axis: "x", gap: 16, w: 12, d: 10, h: 18, face: -1 },
    { x: -36, z: -62, n: 5, axis: "x", gap: 16, w: 12, d: 10, h: 18, face: 1 },
    { x: -40, z: -96, n: 5, axis: "x", gap: 18, w: 13, d: 11, h: 24, face: 1 },
    { x: 96, z: -24, n: 4, axis: "z", gap: 20, w: 14, d: 12, h: 26, face: -1 },
    { x: -96, z: -24, n: 4, axis: "z", gap: 20, w: 14, d: 12, h: 26, face: 1 },
    { x: -52, z: 136, n: 5, axis: "x", gap: 24, w: 16, d: 14, h: 30, face: -1 },
    { x: -48, z: -140, n: 5, axis: "x", gap: 24, w: 16, d: 14, h: 32, face: 1 },
  ];
  const bodies = [];
  const caps = [];
  const peaksRoof = [];
  const darkWins = [];
  const litWins = [];
  const blocks = [];
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    for (let i = 0; i < row.n; i++) {
      const x = row.axis === "x" ? row.x + i * row.gap : row.x;
      const z = row.axis === "z" ? row.z + i * row.gap : row.z;
      const seed = r * 40 + i * 7 + 3;
      let w = row.w * (0.78 + hash01(seed) * 0.4);
      let d = row.d * (0.76 + hash01(seed + 1) * 0.42);
      let h = row.h * (0.55 + hash01(seed + 2) * 0.72);
      const style = Math.floor(hash01(seed + 3) * 5);
      if (style === 3) {
        w *= 0.58;
        d *= 0.58;
        h *= 1.42;
      } else if (style === 2) {
        h *= 0.7;
      }
      if (keepOut(x, z, w, d)) continue;
      if (z > PLAZA.maxZ && Math.abs(x) < 36) continue;
      const color = plaster[Math.floor(hash01(seed + 4) * plaster.length)];
      const roofColor = roofs[Math.floor(hash01(seed + 5) * roofs.length)];
      const mass = { x, z, w, d, h, y0: 0 };
      if (style === 1) {
        const lower = h * 0.58;
        const upperH = h * 0.42;
        bodies.push({ x, y: lower / 2 + 0.02, z, w, h: lower, d, color });
        bodies.push({
          x, y: lower + upperH / 2, z,
          w: w * 0.66, h: upperH, d: d * 0.66, color,
        });
        caps.push({ x, y: h + 0.16, z, w: w * 0.72, h: 0.28, d: d * 0.72, color: roofColor });
        pushWindows(darkWins, litWins, { x, z, w, d, h: lower, y0: 0 }, row.axis, row.face, seed + 11);
        pushWindows(darkWins, litWins, {
          x, z, w: w * 0.66, d: d * 0.66, h: upperH, y0: lower,
        }, row.axis, row.face, seed + 29);
      } else {
        bodies.push({ x, y: h / 2 + 0.02, z, w, h, d, color });
        if (style === 4) {
          const annexH = h * 0.46;
          const back = -row.face;
          const ax = row.axis === "z" ? x + back * w * 0.32 : x;
          const az = row.axis === "z" ? z : z + back * d * 0.32;
          bodies.push({
            x: ax, y: annexH / 2 + 0.02, z: az,
            w: w * 0.62, h: annexH, d: d * 0.62, color,
          });
        }
        if (style === 2) {
          const roofH = Math.min(3.6, Math.max(1.5, Math.min(w, d) * 0.42));
          peaksRoof.push({ x, y: h + roofH / 2, z, w, h: roofH, d, color: roofColor });
        } else {
          caps.push({ x, y: h + 0.18, z, w: w + 0.3, h: 0.32, d: d + 0.3, color: roofColor });
        }
        pushWindows(darkWins, litWins, mass, row.axis, row.face, seed + 11);
      }
      blocks.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, top: h });
    }
  }
  const shell = paintBoxes(bodies, mats.plaster);
  const roof = paintBoxes(caps, mats.roof);
  const glass = paintBoxes(darkWins, mats.glass);
  const glowMesh = paintBoxes(litWins, mats.glow);
  if (shell) root.add(shell);
  if (roof) root.add(roof);
  if (glass) root.add(glass);
  if (glowMesh) root.add(glowMesh);
  if (peaksRoof.length) {
    const pitched = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 4), mats.roof, peaksRoof.length);
    const tint = new THREE.Color();
    for (let i = 0; i < peaksRoof.length; i++) {
      const cap = peaksRoof[i];
      dummy.rotation.set(0, Math.PI / 4, 0);
      dummy.scale.set(cap.w * 0.72, cap.h, cap.d * 0.72);
      dummy.position.set(cap.x, cap.y, cap.z);
      dummy.updateMatrix();
      pitched.setMatrixAt(i, dummy.matrix);
      tint.setHex(cap.color);
      pitched.setColorAt(i, tint);
    }
    pitched.instanceColor.needsUpdate = true;
    root.add(commit(pitched));
  }

  const peaks = [
    [0, 312, 58, 44, 0x8d8a82],
    [-108, 296, 42, 30, 0x7f8b78],
    [116, 288, 48, 34, 0x918c84],
    [-48, 152, 16, 9, 0x6f8a62],
    [56, 156, 14, 8, 0x7a946c],
    [-214, 36, 36, 22, 0x8a8e86],
    [224, 18, 40, 24, 0x80887c],
    [-156, -214, 48, 30, 0x8a887e],
    [148, -224, 44, 28, 0x7d8874],
    [0, -256, 56, 36, 0x918c84],
  ];
  const hills = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 6), mats.hill, peaks.length);
  const color = new THREE.Color();
  for (let i = 0; i < peaks.length; i++) {
    const p = peaks[i];
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(p[2], p[3], p[2]);
    dummy.position.set(p[0], p[3] / 2 - 2, p[1]);
    dummy.updateMatrix();
    hills.setMatrixAt(i, dummy.matrix);
    color.setHex(p[4]);
    hills.setColorAt(i, color);
  }
  hills.instanceColor.needsUpdate = true;
  root.add(commit(hills));

  const homes = [
    [-70, 64, 168, 62, 10, 26],
    [36, 58, 214, 74, 11, 30],
    [-16, 78, 126, 44, 8, 18],
    [150, 118, 40, 40, 8, 18],
    [-160, 128, 70, 36, 7, 16],
    [8, 108, 48, 48, 8, 20],
    [96, 136, 160, 42, 8, 18],
    [-46, 146, 210, 34, 7, 16],
  ];
  const clouds = [];
  const puff = new THREE.SphereGeometry(1, 7, 5);
  for (let i = 0; i < homes.length; i++) {
    const home = homes[i];
    const mesh = new THREE.Mesh(puff, mats.cloud);
    mesh.position.set(home[0], home[1], home[2]);
    mesh.scale.set(home[3], home[4], home[5]);
    clouds.push(mesh);
    root.add(mesh);
  }
  return {
    root,
    glow: mats.glow,
    blocks,
    drift(now) {
      const shift = now * 0.00035;
      for (let i = 0; i < clouds.length; i++) {
        const x = homes[i][0] + shift;
        clouds[i].position.x = ((x + 260) % 520) - 260;
      }
    },
  };
}

function addArtBoxes(root, list, material) {
  const mesh = boxMesh(list || [], material);
  if (mesh) root.add(mesh);
  return mesh;
}

const CURTAIN_HI = new THREE.Color(0xc41628);
const CURTAIN_MID = new THREE.Color(0x8e1020);
const CURTAIN_LO = new THREE.Color(0x3c0812);
const CURTAIN_HEM = new THREE.Color(0x100206);

function curtainTint(out, ridge, v, heading) {
  const t = Math.min(1, Math.max(0, ridge));
  if (t < 0.55) out.copy(CURTAIN_LO).lerp(CURTAIN_MID, t / 0.55);
  else out.copy(CURTAIN_MID).lerp(CURTAIN_HI, (t - 0.55) / 0.45);
  if (v < 0.18) out.lerp(CURTAIN_HEM, (1 - v / 0.18) * 0.92);
  if (heading && v > 0.78) out.lerp(CURTAIN_HEM, ((v - 0.78) / 0.22) * 0.4);
  return out;
}

// 一张布的两面。朝外的那一面，褶皱凸起处更亮。
function pleatGeometry(spec) {
  const width = spec.width;
  const y0 = spec.y0;
  const y1 = spec.y1;
  const rows = spec.rows;
  // 一褶至少八个点。只取两个点时，采样正好落在正弦的零点上，整面布是平的。
  // 开合要把中缝那一条拆开，`uFrom`/`uTo` 让左右两半各取整幅布的一半：褶子的相位按
  // 整幅算，合上时两半在 x=0 上严丝合缝，看着还是一片。
  const uFrom = spec.uFrom == null ? 0 : spec.uFrom;
  const uTo = spec.uTo == null ? 1 : spec.uTo;
  const cols = Math.max(1, Math.round(spec.pleats * 8 * (uTo - uFrom)));
  const face = spec.face;
  const side = spec.side || 0;
  const height = Math.max(0.2, y1 - y0);
  const count = (cols + 1) * rows;
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const nrm = new Float32Array(count * 3);
  // 开合形变要用的两样：往哪一边推（左 -1 / 右 +1 / 不动 0），以及原始的 dz/dx。
  const sdw = new Float32Array(count);
  const slp = new Float32Array(count);
  const color = new THREE.Color();
  const tau = Math.PI * 2;
  for (let r = 0; r < rows; r++) {
    const tv = rows === 1 ? 0 : r / (rows - 1);
    const amp = spec.amp0 + (spec.amp1 - spec.amp0) * tv;
    for (let c = 0; c <= cols; c++) {
      const u = uFrom + (uTo - uFrom) * (c / cols);
      const phase = u * spec.pleats * tau;
      const wave = Math.sin(phase) * 0.84 + Math.sin(phase * 2 + 0.7) * 0.16;
      const dWave = Math.cos(phase) * 0.84 + Math.cos(phase * 2 + 0.7) * 0.32;
      const dzdx = dWave * (spec.pleats * tau / width) * amp;
      let y = y0 + tv * height;
      if (spec.scallop) y += (1 - tv) * spec.scallop * Math.sin(u * spec.scallops * tau);
      let z = spec.z + wave * amp + spec.gap;
      let slope = dzdx;
      if (spec.sealZ != null && spec.hemSpan > 0) {
        const dist = y - y0;
        const k = Math.min(1, Math.max(0, dist / spec.hemSpan));
        const ease = k * k * (3 - 2 * k);
        const keep = spec.hemKeep == null ? 0.2 : spec.hemKeep;
        const sealed = spec.sealZ + wave * amp * keep;
        z = sealed + (z - sealed) * ease;
        slope = dzdx * keep + (dzdx - dzdx * keep) * ease;
      }
      const i3 = (r * (cols + 1) + c) * 3;
      pos[i3] = (u - 0.5) * width;
      pos[i3 + 1] = y;
      pos[i3 + 2] = z;
      const nx = -face * slope;
      const nz = face;
      const len = Math.hypot(nx, nz) || 1;
      nrm[i3] = nx / len;
      nrm[i3 + 1] = 0;
      nrm[i3 + 2] = nz / len;
      curtainTint(color, 0.5 + 0.5 * wave * face, tv, spec.heading);
      col[i3] = color.r;
      col[i3 + 1] = color.g;
      col[i3 + 2] = color.b;
      sdw[i3 / 3] = side;
      slp[i3 / 3] = slope;
    }
  }
  const index = [];
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      const b = a + 1;
      const d = a + cols + 1;
      const e = d + 1;
      if (face > 0) index.push(a, b, e, a, e, d);
      else index.push(a, e, b, a, d, e);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
  geo.setAttribute("aCurtainSide", new THREE.BufferAttribute(sdw, 1));
  geo.setAttribute("aCurtainSlope", new THREE.BufferAttribute(slp, 1));
  geo.setIndex(index);
  geo.computeBoundingSphere();
  return geo;
}

// 门帘开合的五个形参，2026-12-01 由用户在预览页上定下来：
// 地面开口 2.60、腰线 0.86、开口曲线 1.20、两侧内收 2.25、前鼓 0。
// 2.60 是滑杆上限，实际开口被 uCurtainLimit 压成 4.4 / (2.60 × 2.25) ≈ 0.752 倍，
// 落到地上是 1.96 米、肩高 1.83 米——和预览页量出来的那组数一致。
const CURTAIN_OPEN = { gap: 2.6, waist: 0.86, power: 1.2, fall: 2.25, bulge: 0 };

// 顶点着色器里的开合。uOpen 为 0 时整段跳过，法线还是烘在几何里的那条，
// 没开帘的时候和加这一层之前逐像素相同。
// 变形只往两边推、往厅内带一点点，顶点不会跑出建几何时算的包围球（只有原地往里收）。
const CURTAIN_WARP = `{
  float cw = uCurtainOpen;
  if (cw > 0.0001) {
    // 窗宽方向从头到尾是一整片布，e 是「离中缝还剩多少」：中缝 1，门套那头 0。
    float e = clamp(1.0 - abs(position.x) / uCurtainHalf, 0.0, 1.0);
    float yw = uCurtainY0 + uCurtainWaist * (uCurtainY1 - uCurtainY0);
    // 腰线以上不动，越往下挑开得越宽；prof 两端导数为 0，腰线那里不会留一道硬边。
    float t = clamp((yw - position.y) / max(yw - uCurtainY0, 0.0001), 0.0, 1.0);
    float prof = t * t * (3.0 - 2.0 * t);
    float w = min(pow(prof, uCurtainPower) * cw, uCurtainLimit);
    float g = pow(e, uCurtainFall);
    float gt = pow(e, uCurtainFall + 0.6);
    // 布面沿 x 被收拢的倍率。法线要按形变之后的切向重算，不然褶皱上的明暗会跟着
    // 原法线留在原地，出现假光。
    float dg = -uCurtainFall * pow(max(e, 0.0001), uCurtainFall - 1.0) * aCurtainSide / uCurtainHalf;
    float dgt = -(uCurtainFall + 0.6) * pow(max(e, 0.0001), uCurtainFall - 0.4) * aCurtainSide / uCurtainHalf;
    transformed.x += aCurtainSide * 0.5 * uCurtainGap * w * g;
    transformed.z += uCurtainBulge * w * gt;
    float tx = 1.0 + aCurtainSide * 0.5 * uCurtainGap * w * dg;
    float tz = aCurtainSlope + uCurtainBulge * w * dgt;
    sunN = uCurtainFace * normalize(vec3(-tz, 0.0, tx));
  }
}`;

// 把开合挂到门帘的两块 lit 材质上。阳光那一套先把顶点和法线搬进顶点着色器，
// 这里接在它后面，改写它刚算好的 transformed 和 sunN。
function attachCurtainOpen(material, state, face) {
  if (!material || material.userData.curtainOpen) return;
  material.userData.curtainOpen = state;
  const prevCompile = material.onBeforeCompile;
  const prevKey = material.customProgramCacheKey;
  // 朝门厅的那一面和朝厅内的那一面，法线方向差一个符号；其余形参两块材质共用。
  const faceUniform = { value: face };
  material.onBeforeCompile = (shader) => {
    if (prevCompile) prevCompile(shader);
    Object.assign(shader.uniforms, state.uniforms);
    shader.uniforms.uCurtainFace = faceUniform;
    const head = "attribute float aCurtainSide;\nattribute float aCurtainSlope;\n" +
      "uniform float uCurtainFace;\nuniform float uCurtainOpen;\nuniform float uCurtainGap;\n" +
      "uniform float uCurtainWaist;\nuniform float uCurtainPower;\nuniform float uCurtainFall;\n" +
      "uniform float uCurtainBulge;\nuniform float uCurtainLimit;\nuniform float uCurtainY0;\n" +
      "uniform float uCurtainY1;\nuniform float uCurtainHalf;\n";
    const before = head + shader.vertexShader;
    const next = before.replace("vec3 sunN = normal;", "vec3 sunN = normal;\n" + CURTAIN_WARP);
    if (next === before) throw new Error("门帘开合的顶点着色器没有对上");
    shader.vertexShader = next;
  };
  // 顶点着色器多了形变，程序缓存键要和别的 `room` 材质分开。
  material.customProgramCacheKey = () => (prevKey ? prevKey() : "curtain") + "-open-1";
}

function curtainMesh(curtain, outsideMat, insideMat) {
  if (!curtain) return null;
  const width = curtain.width;
  const pleats = Math.max(24, Math.round(width / 0.092));
  const y0 = curtain.y0;
  const y1 = curtain.y1;
  const band = Math.min(0.48, (y1 - y0) * 0.1);
  const group = new THREE.Group();
  group.name = "art-curtain";
  // 门洞净宽：布比门洞两边各多 8 厘米，埋进套子里。
  const doorW = DOOR * 2;
  const state = {
    uniforms: {
      uCurtainOpen: { value: 0 },
      uCurtainGap: { value: CURTAIN_OPEN.gap },
      uCurtainWaist: { value: CURTAIN_OPEN.waist },
      uCurtainPower: { value: CURTAIN_OPEN.power },
      uCurtainFall: { value: CURTAIN_OPEN.fall },
      uCurtainBulge: { value: CURTAIN_OPEN.bulge },
      // 收拢到极限时布面的切向会翻过去。这一只把开口卡在布面刚好收平的那一档。
      uCurtainLimit: { value: doorW / Math.max(CURTAIN_OPEN.gap * CURTAIN_OPEN.fall, 1e-4) },
      uCurtainY0: { value: y0 },
      uCurtainY1: { value: y1 },
      uCurtainHalf: { value: width / 2 },
    },
  };
  group.userData.open = state;
  attachCurtainOpen(outsideMat, state, 1);
  attachCurtainOpen(insideMat, state, -1);
  // 两半的 u 各取整幅布的一半；帘头不跟着开（整段在腰线以上，形变在那儿本来就是 0），
  // 仍旧一整片建出来。
  const halves = [{ side: 1, uFrom: 0.5, uTo: 1 }, { side: -1, uFrom: 0, uTo: 0.5 }];
  const build = (spec) => {
    spec.width = width;
    spec.z = curtain.z;
    if (spec.seal && Number.isFinite(curtain.floorJoin)) {
      // 朝厅内的下摆收到接缝北侧，朝门厅的收到南侧。整条下摆都压过这条线。
      spec.sealZ = curtain.floorJoin + (spec.face > 0 ? 0.06 : -0.06);
      spec.hemSpan = 0.6;
      spec.hemKeep = 0.22;
    }
    const material = spec.face < 0 && insideMat ? insideMat : outsideMat;
    const mesh = new THREE.Mesh(pleatGeometry(spec), material);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    group.add(mesh);
  };
  for (const face of [1, -1]) {
    for (const half of halves) {
      build({
        y0, y1, pleats, amp0: 0.078, amp1: 0.04, rows: 48, face, seal: true,
        gap: face > 0 ? 0.012 : -0.012, side: half.side, uFrom: half.uFrom, uTo: half.uTo,
      });
    }
    build({
      y0: y1 - band, y1, pleats: pleats + 16, amp0: 0.05, amp1: 0.034, rows: 12, face,
      gap: face > 0 ? 0.034 : -0.034, scallop: 0.055, scallops: 8, heading: true, side: 0,
    });
  }
  return group;
}

// 半圆脚灯：上半深灰，下半暖光。灯心朝厅内。地面只留着色器里的那一层光，不再另贴黄圆。
// `mats` 里可以带 `footShell` / `footCap`：博物馆把那两块换成挂了阳光着色器的 lit 材质，
// 灯壳和灯罩才能跟着场灯一起暗（`uHallDim`）、放片时也吃幕布反光。不传就还是原来的平涂。
function footlightRig(lamps, mats) {
  if (!lamps || !lamps.length) return null;
  const n = lamps.length;
  const shellFromMats = !!(mats && mats.footShell);
  const capFromMats = !!(mats && mats.footCap);
  const shellMat = (mats && mats.footShell) || new THREE.MeshBasicMaterial({ color: 0x5e636a });
  const capMat = (mats && mats.footCap) || new THREE.MeshBasicMaterial({ color: 0x32363c });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xffe2b4 });
  const ledMat = new THREE.MeshBasicMaterial({ color: 0xfffaf3 });
  // 墙皮往镜头拉了 -2，楼板拉了 -1。脚灯贴在墙根，离远看这层偏移会把灯盖住。
  // 灯要比这两层更靠近镜头。
  function pullForward(mat) {
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = -4;
    mat.polygonOffsetUnits = -8;
  }
  pullForward(shellMat);
  pullForward(capMat);
  pullForward(glowMat);
  pullForward(ledMat);
  const shellGeo = new THREE.CylinderGeometry(0.094, 0.094, 0.034, 28);
  shellGeo.rotateX(Math.PI / 2);
  shellGeo.translate(0, 0, 0.017);
  const capGeo = new THREE.CircleGeometry(0.08, 24, 0, Math.PI);
  capGeo.translate(0, 0, 0.035);
  const glowGeo = new THREE.CircleGeometry(0.08, 24, Math.PI, Math.PI);
  glowGeo.translate(0, 0, 0.036);
  const ledGeo = new THREE.CircleGeometry(0.012, 12);
  ledGeo.translate(0, -0.016, 0.04);
  const shell = new THREE.InstancedMesh(shellGeo, shellMat, n);
  const cap = new THREE.InstancedMesh(capGeo, capMat, n);
  const glow = new THREE.InstancedMesh(glowGeo, glowMat, n);
  const led = new THREE.InstancedMesh(ledGeo, ledMat, n);
  for (let i = 0; i < n; i++) {
    const lamp = lamps[i];
    const y = (lamp.y || 0) + (lamp.lift || 0);
    const yaw = lamp.yaw || 0;
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.position.set(lamp.x, y, lamp.z);
    dummy.updateMatrix();
    shell.setMatrixAt(i, dummy.matrix);
    cap.setMatrixAt(i, dummy.matrix);
    glow.setMatrixAt(i, dummy.matrix);
    led.setMatrixAt(i, dummy.matrix);
  }
  const shellMesh = commit(shell);
  const capMesh = commit(cap);
  const glowMesh = commit(glow);
  const ledMesh = commit(led);
  shellMesh.renderOrder = 2;
  capMesh.renderOrder = 2;
  glowMesh.renderOrder = 2;
  ledMesh.renderOrder = 2;
  const root = new THREE.Group();
  root.add(shellMesh, capMesh, glowMesh, ledMesh);
  // 开演熄灯时这几样要陪着厅一起暗。材料交给放映厅那一组（`artBoothRig` 的 fade 表）统一调，
  // 别在这里再挂一套亮度。灯壳和灯罩如果是从博物馆换的 lit 材质，亮度已经归 `uHallDim` 管，
  // fade 表那边就不能再乘一遍（会暗成两层），所以把这两个旗子一起带过去。
  root.userData.materials = {
    shell: shellMat,
    cap: capMat,
    glow: glowMat,
    led: ledMat,
    shellDimmed: shellFromMats,
    capDimmed: capFromMats,
  };
  return root;
}

// 放映厅天棚。板的范围仍在 layout.js。深灰平板，不再铺星空。
function darkCeiling(list, mat) {
  // 材料可以由外面给（博物馆给的是本厅专用的那块顶棚材质，熄灯只暗这一厅）；不传就现建一块。
  const m = mat || new THREE.MeshBasicMaterial({
    color: 0x0f0e0e,
    fog: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const root = new THREE.Group();
  const slabs = list || [];
  for (let i = 0; i < slabs.length; i++) {
    const slab = slabs[i];
    const w = slab.maxX - slab.minX;
    const d = slab.maxZ - slab.minZ;
    if (w < 0.2 || d < 0.2) continue;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m);
    mesh.name = "art-ceiling";
    mesh.rotation.x = CEIL_TILT;
    mesh.position.set((slab.minX + slab.maxX) / 2, slab.minY, (slab.minZ + slab.maxZ) / 2);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    root.add(mesh);
  }
  // 开演时这块顶棚也跟着暗下去，交给放映厅那一组调。
  root.userData.ceilingMat = m;
  return root;
}

// 棚顶射灯。只要灯罩和灯心，不挂光锥。挂点用每盏自己的 apex。
function artSpotRig(spots) {
  if (!spots || !spots.length) return null;
  const shadeMat = new THREE.MeshBasicMaterial({ color: 0x1c1c20, fog: false });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff3e0, fog: false });
  const shadeH = 0.1;
  const lampH = 0.03;
  const shade = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.16, shadeH, 14, 1), shadeMat, spots.length);
  const lamp = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.055, 0.055, lampH, 12, 1), lampMat, spots.length);
  for (let i = 0; i < spots.length; i++) {
    const apex = spots[i].apex;
    const bottom = apex - shadeH - SPOT_APEX_GAP;
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.position.set(spots[i].x, bottom + shadeH * 0.5, spots[i].z);
    dummy.updateMatrix();
    shade.setMatrixAt(i, dummy.matrix);
    dummy.position.set(spots[i].x, bottom - lampH * 0.5 - 0.004, spots[i].z);
    dummy.updateMatrix();
    lamp.setMatrixAt(i, dummy.matrix);
  }
  const root = new THREE.Group();
  root.name = "art-spots";
  const shadeMesh = commit(shade);
  const lampMesh = commit(lamp);
  root.add(shadeMesh, lampMesh);
  // 开演时灯罩压暗、灯头只余一点暖色，但不是把灯拆走：罩子还在，只是暗成一个轮廓。
  root.userData.lamp = lampMesh;
  root.userData.shade = shadeMesh;
  return root;
}

// 沿墙的斜灯带。局部 X 顺着灯带，Y 离开墙面，Z 是灯带的宽。
function placeWallStrip(mesh, index, strip, thick, wide) {
  const dx = strip.x1 - strip.x0;
  const dy = strip.y1 - strip.y0;
  const dz = strip.z1 - strip.z0;
  const len = Math.hypot(dx, dy, dz) || 1;
  const dir = new THREE.Vector3(dx / len, dy / len, dz / len);
  const into = strip.x0 < 0 ? 1 : -1;
  const normal = new THREE.Vector3(into, 0, 0);
  normal.addScaledVector(dir, -normal.dot(dir));
  if (normal.lengthSq() < 1e-8) normal.set(into, 0, 0);
  normal.normalize();
  const side = new THREE.Vector3().crossVectors(dir, normal).normalize();
  const basis = new THREE.Matrix4().makeBasis(dir, normal, side);
  dummy.position.set((strip.x0 + strip.x1) * 0.5, (strip.y0 + strip.y1) * 0.5, (strip.z0 + strip.z1) * 0.5);
  dummy.quaternion.setFromRotationMatrix(basis);
  dummy.scale.set(len, thick, wide);
  dummy.updateMatrix();
  mesh.setMatrixAt(index, dummy.matrix);
  dummy.quaternion.identity();
  dummy.rotation.set(0, 0, 0);
  dummy.scale.set(1, 1, 1);
}

function wallStripRig(strips) {
  if (!strips || !strips.length) return null;
  const n = strips.length;
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xd6ecff,
    fog: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const bandMat = new THREE.MeshBasicMaterial({
    color: 0x3d8cff,
    fog: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const haloMat = new THREE.MeshBasicMaterial({
    color: 0x2a6dff,
    transparent: true,
    opacity: 0.4,
    depthWrite: false,
    fog: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const core = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), coreMat, n);
  const band = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), bandMat, n);
  const halo = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), haloMat, n);
  for (let i = 0; i < n; i++) {
    placeWallStrip(core, i, strips[i], 0.02, 0.04);
    placeWallStrip(band, i, strips[i], 0.026, 0.09);
    placeWallStrip(halo, i, strips[i], 0.034, 0.28);
  }
  const root = new THREE.Group();
  root.name = "art-wall-strips";
  const coreMesh = commit(core);
  const bandMesh = commit(band);
  const haloMesh = commit(halo);
  coreMesh.renderOrder = 3;
  bandMesh.renderOrder = 3;
  haloMesh.renderOrder = 3;
  root.add(haloMesh, bandMesh, coreMesh);
  return root;
}

function standRailMesh(rails, material) {
  if (!rails || !rails.length || !material) return null;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.046, 0.052), material, rails.length);
  const dir = new THREE.Vector3();
  const axis = new THREE.Vector3(1, 0, 0);
  for (let i = 0; i < rails.length; i++) {
    const rail = rails[i];
    dir.set(rail.x1 - rail.x0, rail.y1 - rail.y0, rail.z1 - rail.z0);
    const len = dir.length() || 1;
    dir.multiplyScalar(1 / len);
    dummy.position.set((rail.x0 + rail.x1) / 2, (rail.y0 + rail.y1) / 2, (rail.z0 + rail.z1) / 2);
    dummy.scale.set(len, 1, 1);
    dummy.quaternion.setFromUnitVectors(axis, dir);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  return commit(mesh);
}

function addStandPart(root, geo, material, count, place) {
  const mesh = paintInstances(geo, material, count, (i) => {
    dummy.quaternion.identity();
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    place(i);
  });
  if (mesh) root.add(mesh);
}

// 单人沙发朝北（-Z）。占位和碰撞在 layout.js，这里的外形收在那只盒子里。
function loungeMeshes(root, stand, mats) {
  const seats = stand.seats || [];
  const tables = stand.tables || [];
  if (!seats.length || !mats.leather) return;
  const n = seats.length;
  const at = (i, lx, ly, lz) => {
    const seat = seats[i];
    dummy.position.set(seat.x + lx, seat.y + ly, seat.z + lz);
  };
  addStandPart(root, new THREE.CylinderGeometry(0.03, 0.042, 0.16, 10), mats.bronze, n * 4, (i) => {
    const leg = i % 4;
    const seat = Math.floor(i / 4);
    const lx = leg < 2 ? -0.46 : 0.46;
    const lz = leg % 2 === 0 ? -0.36 : 0.36;
    at(seat, lx, 0.08, lz);
  });
  addStandPart(root, new THREE.BoxGeometry(1.02, 0.07, 0.78), mats.bronze, n, (i) => at(i, 0, 0.2, 0.02));
  addStandPart(root, new THREE.BoxGeometry(1.08, 0.05, 0.72), mats.leather, n, (i) => at(i, 0, 0.255, -0.02));
  addStandPart(root, new THREE.BoxGeometry(0.96, 0.12, 0.66), mats.cushion, n, (i) => at(i, 0, 0.33, -0.04));
  addStandPart(root, new THREE.BoxGeometry(0.9, 0.035, 0.6), mats.cushion, n, (i) => at(i, 0, 0.4, -0.05));
  addStandPart(root, new THREE.BoxGeometry(0.1, 0.32, 0.84), mats.leather, n * 2, (i) => {
    const side = i % 2 === 0 ? -1 : 1;
    at(Math.floor(i / 2), side * 0.52, 0.38, 0);
  });
  addStandPart(root, new THREE.BoxGeometry(0.12, 0.05, 0.86), mats.cushion, n * 2, (i) => {
    const side = i % 2 === 0 ? -1 : 1;
    at(Math.floor(i / 2), side * 0.52, 0.55, 0);
  });
  addStandPart(root, new THREE.BoxGeometry(0.045, 0.18, 0.58), mats.cushion, n * 2, (i) => {
    const side = i % 2 === 0 ? -1 : 1;
    at(Math.floor(i / 2), side * 0.45, 0.4, -0.06);
  });
  addStandPart(root, new THREE.BoxGeometry(1.02, 0.56, 0.08), mats.leather, n, (i) => at(i, 0, 0.6, 0.42));
  addStandPart(root, new THREE.BoxGeometry(0.78, 0.38, 0.07), mats.cushion, n, (i) => at(i, 0, 0.64, 0.35));
  addStandPart(root, new THREE.BoxGeometry(0.34, 0.2, 0.08), mats.pillow, n, (i) => at(i, 0.02, 0.46, 0.28));
  if (!tables.length || !mats.stone) return;
  const tn = tables.length;
  const tableAt = (i, lx, ly, lz) => {
    const table = tables[i];
    dummy.position.set(table.x + lx, table.y + ly, table.z + lz);
  };
  addStandPart(root, new THREE.BoxGeometry(0.5, 0.028, 0.44), mats.stone, tn, (i) => tableAt(i, 0, 0.432, 0));
  addStandPart(root, new THREE.BoxGeometry(0.42, 0.028, 0.36), mats.bronze, tn, (i) => tableAt(i, 0, 0.402, 0));
  addStandPart(root, new THREE.BoxGeometry(0.028, 0.38, 0.028), mats.bronze, tn * 4, (i) => {
    const leg = i % 4;
    const table = Math.floor(i / 4);
    const lx = leg < 2 ? -0.19 : 0.19;
    const lz = leg % 2 === 0 ? -0.15 : 0.15;
    tableAt(table, lx, 0.2, lz);
  });
}

// 观影台地毯。斜纹按世界坐标铺，踏步和台面接得上。只画朝上的面，立面仍是纯色。
function attachCarpetWeave(material) {
  if (!material || material.userData.carpetWeave) return;
  material.userData.carpetWeave = true;
  const prevCompile = material.onBeforeCompile;
  const prevKey = material.customProgramCacheKey;
  material.onBeforeCompile = (shader) => {
    if (prevCompile) prevCompile(shader);
    const next = shader.fragmentShader.replace(
      "outgoingLight *= sunTint * shade;",
      `outgoingLight *= sunTint * shade;
      if (vSunN.y > 0.55) {
        float weave = vSunW.x * 4.2 + vSunW.z * 5.6;
        float fw = fwidth(weave);
        float band = fract(weave);
        float ridge = smoothstep(0.02 - fw, 0.22 + fw, band) * (1.0 - smoothstep(0.62 - fw, 0.92 + fw, band));
        vec3 groove = outgoingLight * vec3(0.66, 0.62, 0.52);
        outgoingLight = mix(groove, outgoingLight, ridge);
      }`,
    );
    if (next === shader.fragmentShader) throw new Error("观影台地毯纹没有对上");
    shader.fragmentShader = next;
  };
  material.customProgramCacheKey = () => (prevKey ? prevKey() : "carpet") + "-weave-1";
}

function viewingStandMeshes(stand, mats) {
  if (!stand || !mats) return null;
  attachCarpetWeave(mats.carpet);
  const root = new THREE.Group();
  root.name = "viewing-stand";
  const boxes = [
    [stand.mass, mats.mass],
    [stand.soffit, mats.soffit],
    [stand.carpet, mats.carpet],
    [stand.posts, mats.rail],
  ];
  for (let i = 0; i < boxes.length; i++) {
    const mesh = boxMesh(boxes[i][0] || [], boxes[i][1]);
    if (mesh) root.add(mesh);
  }
  const rails = standRailMesh(stand.rails, mats.rail);
  if (rails) root.add(rails);
  const nosings = stand.nosings || [];
  if (nosings.length) {
    const nosingMat = new THREE.MeshBasicMaterial({
      color: 0x8eb8f0,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      fog: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    const lip = boxMesh(nosings, nosingMat);
    if (lip) {
      lip.name = "art-stair-lights";
      lip.renderOrder = 3;
      root.add(lip);
    }
  }
  loungeMeshes(root, stand, mats);
  return root.children.length ? root : null;
}

// ---- 二楼放映间：机器、投光口和大屏上那束光 ----

const BEAM_VERT = `
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

// 一束从投光口张到画面四角的体积光。只画体积里的雾，不加亮幕布本身。
// 亮度和衰减照参考站那套：每步 1/(0.5+d²)，逆光看最亮，白得一尘不染。
const BEAM_FRAG = `
uniform vec4 uPlane[5];
uniform vec3 uLens;
uniform vec3 uTint;
uniform vec4 uRect;
uniform float uScreenZ;
uniform float uLevel;
uniform float uTime;
uniform float uSteps;
uniform float uGain;
uniform float uPulse;
uniform sampler3D uNoise;
varying vec3 vWorld;
out vec4 beamOut;

// 雾纹查预先生成的 32³ 噪声表：还是原来的格点、smoothstep 权重和三线性插值，
// 把每步 8 次 beamHash 现算换成一次硬件线性采样（表坐标先过 smoothstep 就等价）。
// 表可平铺、由 IntegerHash 生成，和原散列一样是均匀随机格点；只省功耗，不改雾的形态。
float beamNoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return texture(uNoise, (i + f + 0.5) / 32.0).r;
}

void main() {
  vec3 rayO = cameraPosition;
  vec3 rayD = normalize(vWorld - rayO);
  float tIn = 0.0;
  float tOut = 1e5;
  for (int i = 0; i < 5; i++) {
    vec3 planeN = uPlane[i].xyz;
    float den = dot(planeN, rayD);
    float off = dot(planeN, rayO) + uPlane[i].w;
    if (den > 1e-5) tOut = min(tOut, -off / den);
    else if (den < -1e-5) tIn = max(tIn, -off / den);
    else if (off > 0.0) discard;
  }
  tIn = max(tIn, 0.0);
  if (tOut <= tIn + 0.02) discard;
  float span = tOut - tIn;
  float stepLen = span / max(uSteps, 1.0);
  // 起点抖一下，步数少也不出横条。逐像素散列，别用会排成细网格的固定图案。
  // 抖幅收到 0.6：采样点仍散得开，颗粒却比满幅细一档；步数同时加了一截。
  float jitter = 0.5 + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.6;
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 28; i++) {
    if (float(i) >= uSteps) break;
    vec3 p = rayO + rayD * (tIn + (float(i) + jitter) * stepLen);
    // 这一步的光打到画面上的哪里：出了画面就淡掉，不张到白幕上。
    float s = (uScreenZ - uLens.z) / (p.z - uLens.z);
    vec2 q = uLens.xy + (p.xy - uLens.xy) * s;
    vec2 uv = (q - uRect.xy) / uRect.zw + 0.5;
    float edge = smoothstep(0.0, 0.03, min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y)));
    float d = distance(p, uLens);
    // 慢慢飘的雾。
    vec3 drift = vec3(uTime * 0.01, uTime * 0.03, -uTime * 0.02);
    float haze = 0.45 + 0.55 * beamNoise(p * 1.3 + drift);
    float fall = 1.0 / (0.5 + d * d * 0.3);
    // 贴到幕布上收干净，幕布上不留一层白。
    float nearScreen = smoothstep(0.0, 0.8, p.z - uScreenZ);
    // 走到光里的时候别糊一墙白。
    float seen = smoothstep(0.4, 2.0, distance(p, rayO));
    // 逆着光看最亮，顺着光看过去只剩一点。
    float toward = 0.5 - 0.5 * dot(rayD, normalize(p - uLens));
    acc += uTint * haze * fall * edge * nearScreen * seen * (0.12 + 0.88 * toward) * stepLen;
  }
  // 这一束是从投光口往外缓落的一整片渐变，pulse 又是整束一起乘的：八位输出把渐变切成
  // 一道道等亮的轮廓（haze 的雾纹还把这些轮廓吹成会摆的波浪），pulse 一动，整片轮廓就往
  // 外扫，看着像水波纹。加半级白噪把轮廓磨成颗粒：明暗照样跟着 pulse 走，边看不见了。
  float bandHash = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  vec3 beamColor = acc * uLevel * uGain * uPulse + vec3((bandHash - 0.5) / 255.0);
  beamOut = vec4(beamColor, 1.0);
}`;

const BOOTH_TRIM = 0x24272d;
const MACHINE_DARK = 0x0d0f12;
const MACHINE_LENS = 0xffe3bb;

function coarsePointer() {
  return !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
}

// 放映间。整个在门墙后面，厅里只看见墙上一个投光口和一扇窗；
// 里面是一层暗匣子——只从窗孔里看得到内壁，匣子本身在楼顶空腔里，没人看得见。
function boothShell(booth, linerMat, glassMat, trimMat, rimMat) {
  const root = new THREE.Group();
  root.name = "art-booth";
  const x0 = booth.x - booth.w / 2;
  const x1 = booth.x + booth.w / 2;
  const y0 = booth.y;
  const y1 = booth.y + booth.h;
  const zIn = booth.z + booth.face;
  const zBack = booth.zBack;
  const t = 0.08;
  const boxes = [
    { minX: x0, maxX: x1, minY: y0, maxY: y0 + t, minZ: zIn, maxZ: zBack },
    { minX: x0, maxX: x1, minY: y1 - t, maxY: y1, minZ: zIn, maxZ: zBack },
    { minX: x0, maxX: x0 + t, minY: y0, maxY: y1, minZ: zIn, maxZ: zBack },
    { minX: x1 - t, maxX: x1, minY: y0, maxY: y1, minZ: zIn, maxZ: zBack },
    { minX: x0, maxX: x1, minY: y0, maxY: y1, minZ: zBack - t, maxZ: zBack },
  ];
  const shell = boxMesh(boxes, linerMat);
  if (shell) root.add(shell);
  const halfP = booth.port.w / 2;
  const portY0 = booth.port.y - booth.port.h / 2;
  const portY1 = booth.port.y + booth.port.h / 2;
  const halfW = booth.window.w / 2;
  const winY0 = booth.window.y - booth.window.h / 2;
  const winY1 = booth.window.y + booth.window.h / 2;
  // 口沿和窗框：磨亮的钢口，十二厘米宽，站在厅对头也看得见这两个洞。
  // 两件要紧的事：框往厅里凸出五厘米（凸得太浅，侧着看就被四十六厘米深的洞口吃掉）；
  // 框的内边往洞口里再咬进一点半厘米（正好贴住墙板断面，也免得和断面共面打架）。
  const rim = 0.12;
  const lap = 0.015;
  const rz0 = booth.z - 0.05;
  const rz1 = booth.z + 0.01;
  const portRimTop = Math.min(portY1 + rim, winY0 - rim - 0.01);
  const winRimBottom = Math.max(winY0 - rim, portY1 + rim + 0.01);
  const rimBoxes = [
    { minX: booth.x - halfP - rim, maxX: booth.x - halfP + lap, minY: portY0 - rim, maxY: portRimTop, minZ: rz0, maxZ: rz1 },
    { minX: booth.x + halfP - lap, maxX: booth.x + halfP + rim, minY: portY0 - rim, maxY: portRimTop, minZ: rz0, maxZ: rz1 },
    { minX: booth.x - halfP, maxX: booth.x + halfP, minY: portY0 - rim, maxY: portY0 + lap, minZ: rz0, maxZ: rz1 },
    { minX: booth.x - halfP, maxX: booth.x + halfP, minY: portY1 - lap, maxY: portRimTop, minZ: rz0, maxZ: rz1 },
    { minX: booth.x - halfW - rim, maxX: booth.x - halfW + lap, minY: winRimBottom, maxY: winY1 + rim, minZ: rz0, maxZ: rz1 },
    { minX: booth.x + halfW - lap, maxX: booth.x + halfW + rim, minY: winRimBottom, maxY: winY1 + rim, minZ: rz0, maxZ: rz1 },
    { minX: booth.x - halfW, maxX: booth.x + halfW, minY: winRimBottom, maxY: winY0 + lap, minZ: rz0, maxZ: rz1 },
    { minX: booth.x - halfW, maxX: booth.x + halfW, minY: winY1 - lap, maxY: winY1 + rim, minZ: rz0, maxZ: rz1 },
  ];
  const rimMesh = boxMesh(rimBoxes, rimMat || trimMat);
  if (rimMesh) root.add(rimMesh);
  // 窗玻璃。加法一层薄雾，机器在后面仍是剪影。
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(booth.window.w, booth.window.h), glassMat);
  glass.position.set(booth.x, booth.window.y, booth.z + booth.face * 0.5);
  root.add(glass);
  return root;
}

// 胶片盘的盘片：外圈 + 中心轴孔 + 六只圆孔，挤一点厚度，斜着看也有盘沿。
function reelFlangeGeometry(radius, thickness) {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, radius, 0, Math.PI * 2, false);
  const axle = new THREE.Path();
  axle.absarc(0, 0, radius * 0.2, 0, Math.PI * 2, true);
  shape.holes.push(axle);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const hole = new THREE.Path();
    hole.absarc(Math.cos(a) * radius * 0.62, Math.sin(a) * radius * 0.62, radius * 0.19, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 24,
    steps: 1,
  });
  geo.translate(0, 0, -thickness / 2);
  return geo;
}

// 一台老式 35 毫米机：机箱、灯箱、镜头筒、两只卷盘。卷盘随放映转。整台在门墙背后，镜头对着投光口。
function projectorRig(booth, darkMat, trimMat, lensMat) {
  const root = new THREE.Group();
  root.name = "art-projector";
  const bx = booth.x;
  const zIn = booth.z + booth.face;
  const bodyZ = zIn + 0.45;
  const lensY = booth.lens.y;
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.6, 0.62), darkMat);
  body.position.set(bx, lensY - 0.04, bodyZ);
  root.add(body);
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.34, 0.3), trimMat);
  lamp.position.set(bx, lensY + 0.42, bodyZ + 0.12);
  root.add(lamp);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.16, 18), trimMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(bx, lensY, zIn + 0.1);
  root.add(barrel);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.05, 32), lensMat);
  glass.position.set(bx, lensY, zIn + 0.012);
  glass.rotation.y = Math.PI;
  root.add(glass);
  // 镜头口的一小圈柔光。留在投光口后面，不往口外铺，免得糊掉口形。
  const lensHalo = new THREE.Mesh(
    new THREE.PlaneGeometry(0.22, 0.22),
    new THREE.MeshBasicMaterial({
      map: spotPoolTexture(),
      color: MACHINE_LENS,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    }),
  );
  lensHalo.position.set(bx, lensY, zIn + 0.006);
  lensHalo.renderOrder = 2;
  root.add(lensHalo);
  // 两只卷盘，一前一后、左右对齐，盘心落在机器中心上方；小盘在后。
  // 前后各让 30 cm，盘心抬到灯箱顶面以上，盘片和轴套都不会切进灯箱。
  const reels = [];
  const reelY = lensY + 0.66;
  const reelZ = bodyZ;
  const arms = [
    { z: reelZ - 0.30, r: 0.28 },
    { z: reelZ + 0.30, r: 0.24 },
  ];
  for (let i = 0; i < arms.length; i++) {
    const arm = arms[i];
    const hub = new THREE.Group();
    hub.position.set(bx, reelY, arm.z);
    const flange = new THREE.Mesh(reelFlangeGeometry(arm.r, 0.035), darkMat);
    flange.rotation.y = Math.PI / 2;
    hub.add(flange);
    const rimRing = new THREE.Mesh(new THREE.TorusGeometry(arm.r, 0.012, 8, 40), trimMat);
    rimRing.rotation.y = Math.PI / 2;
    hub.add(rimRing);
    // 中心轴套，压住中心孔边。
    const axleHub = new THREE.Mesh(new THREE.CylinderGeometry(arm.r * 0.23, arm.r * 0.23, 0.06, 20), trimMat);
    axleHub.rotation.z = Math.PI / 2;
    hub.add(axleHub);
    root.add(hub);
    reels.push(hub);
  }
  // 台面。机器摆在上面，镜头正好对着口。
  const table = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.9), trimMat);
  table.position.set(bx, lensY - 0.38, bodyZ + 0.1);
  root.add(table);
  return { root, reels, lensHalo };
}

// 放映光束雾纹的格点表：32³、单通道、固定种子逐格散列（不是运行时随机，换机换次图案不变）。
// 三维纹理开硬件线性过滤 + RepeatWrapping，着色器里的 smoothstep 坐标负责还原老噪声的软边。
function beamNoiseTexture() {
  const size = 32;
  const data = new Uint8Array(size * size * size);
  for (let i = 0; i < data.length; i++) {
    let h = (i + 0x9e3779b9) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
    h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
    data[i] = ((h ^ (h >>> 16)) >>> 24) & 255;
  }
  const tex = new THREE.Data3DTexture(data, size, size, size);
  tex.format = THREE.RedFormat;
  tex.type = THREE.UnsignedByteType;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.wrapR = THREE.RepeatWrapping;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}

// 光从投光口张到画面四角。画面换比例时只改这 5 个点。
function beamRig(art) {
  const booth = art.booth;
  const screen = art.screen;
  const positions = new Float32Array(15);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 1, 1, 2, 3, 1, 3, 4]);
  const planes = [];
  for (let i = 0; i < 5; i++) planes.push(new THREE.Vector4());
  // 光束步数：高档沿用老规矩（桌面 28、触屏 8），低/中档由 js/quality.js 在进场前写进全局值。
  const forcedSteps = Number(globalThis.__sitopiaBeamSteps) || 0;
  const coarse = coarsePointer();
  const uniforms = {
    uPlane: { value: planes },
    uLens: { value: new THREE.Vector3(booth.lens.x, booth.lens.y, booth.lens.z) },
    // 白光。取不到画面颜色，就老老实实给一束白的。
    uTint: { value: new THREE.Color(1.0, 1.0, 1.0) },
    uRect: { value: new THREE.Vector4(screen.x, screen.y, screen.w, screen.h) },
    uScreenZ: { value: screen.z },
    uLevel: { value: 0 },
    uTime: { value: 0 },
    uSteps: { value: forcedSteps || (coarse ? 8 : 28) },
    uGain: { value: 0.42 },
    // 读不到画面像素，就用这口气代替"片子变了"：低频闪烁 + 每几秒一次的假切镜。
    uPulse: { value: 1 },
    uNoise: { value: beamNoiseTexture() },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: BEAM_VERT,
    fragmentShader: BEAM_FRAG,
    glslVersion: THREE.GLSL3,
    transparent: true,
    // 颜色照旧加法叠，但 alpha 一动不动：幕布那块「洞」得留着透明，视频才透得出来。
    // 叠在视频上的这层光就是画布的 RGB 直接加到下面的 iframe 上，和单独一层加法一样。
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendEquationAlpha: THREE.AddEquation,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    depthWrite: false,
    side: THREE.BackSide,
    fog: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "art-beam";
  mesh.renderOrder = 4;
  const apex = uniforms.uLens.value;
  const corner = new THREE.Vector3();
  const edgeA = new THREE.Vector3();
  const edgeB = new THREE.Vector3();
  const normal = new THREE.Vector3();

  function setRect(w, h) {
    const halfW = Math.max(0.05, w) / 2;
    const halfH = Math.max(0.05, h) / 2;
    const cz = screen.z - 0.02;
    const corners = [
      [screen.x - halfW, screen.y - halfH],
      [screen.x + halfW, screen.y - halfH],
      [screen.x + halfW, screen.y + halfH],
      [screen.x - halfW, screen.y + halfH],
    ];
    positions[0] = apex.x;
    positions[1] = apex.y;
    positions[2] = apex.z;
    for (let i = 0; i < 4; i++) {
      positions[3 + i * 3] = corners[i][0];
      positions[4 + i * 3] = corners[i][1];
      positions[5 + i * 3] = cz;
    }
    geometry.attributes.position.needsUpdate = true;
    geometry.computeBoundingSphere();
    // 4 张侧面 + 1 张幕布面。里面那侧 dot(n, p) + w <= 0。
    for (let i = 0; i < 4; i++) {
      const a = corners[i];
      const b = corners[(i + 1) % 4];
      edgeA.set(a[0] - apex.x, a[1] - apex.y, cz - apex.z);
      edgeB.set(b[0] - apex.x, b[1] - apex.y, cz - apex.z);
      normal.crossVectors(edgeA, edgeB).normalize();
      planes[i].set(normal.x, normal.y, normal.z, -normal.dot(apex));
    }
    planes[4].set(0, 0, -1, cz);
    uniforms.uRect.value.set(screen.x, screen.y, Math.max(0.05, w), Math.max(0.05, h));
    uniforms.uScreenZ.value = cz;
  }

  setRect(screen.w, screen.h);
  return { mesh, uniforms, setRect };
}

function artBoothRig(art, mats, spotsLamp, spotsShade, ceilMat, footMats) {
  const booth = art.booth;
  if (!booth) return null;
  const query = typeof location === "undefined" ? "" : location.search;
  if (/[?&]booth=0/.test(query)) return null;
  const root = new THREE.Group();
  root.name = "art-booth-rig";
  const darkMat = new THREE.MeshBasicMaterial({ color: MACHINE_DARK });
  const trimMat = new THREE.MeshBasicMaterial({ color: BOOTH_TRIM });
  // 窗框口沿和观影台栏杆同一路光照（材料从 museum.js 的 mats.boothRim 传进来），
  // 颜色比栏杆 0x5c6168 暗一档：每通道约九成，取 0x53575e。
  const rimMat = mats && mats.boothRim;
  // 匣子内壁。双面，从窗孔里看进去才有东西；比机器略亮一点，机器才是剪影。
  const wallDark = new THREE.MeshBasicMaterial({ color: 0x14161b, side: THREE.DoubleSide, fog: false });
  const lensMat = new THREE.MeshBasicMaterial({ color: MACHINE_LENS });
  const glassMat = new THREE.MeshBasicMaterial({
    color: 0x9fc0d8,
    transparent: true,
    opacity: 0.13,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
  root.add(boothShell(booth, wallDark, glassMat, trimMat, rimMat));
  const machine = projectorRig(booth, darkMat, trimMat, lensMat);
  root.add(machine.root);
  // 机房后墙的一点暖光，窗后那台机器才有轮廓。
  const backGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 0.9),
    new THREE.MeshBasicMaterial({
      map: spotPoolTexture(),
      color: 0xffc98a,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  backGlow.position.set(booth.x, booth.lens.y + 0.75, booth.zBack - 0.13);
  backGlow.rotation.y = Math.PI;
  backGlow.renderOrder = 1;
  root.add(backGlow);
  // 开演时陪厅一起暗下去的那几样：幕布边框、厅内顶棚、射灯罩、两个口子的钢框。
  // （音响和网罩不在这一串里了，它们改走墙面那套 `uHallDim`。）
  // 这些材料都是本厅自己建的（顶棚那块原本是全楼共用的 ceilMat，博物馆那边换成了本厅专用的一个），改色不会波及别处。
  const fade = [];
  const fadeAdd = (mat, floor) => {
    if (!mat || !mat.color) return;
    for (let i = 0; i < fade.length; i++) if (fade[i].mat === mat) return;
    const stop = typeof floor === "number" ? floor : 0.06;
    fade.push({ mat, base: mat.color.clone(), floor: stop });
  };
  if (mats) {
    // 顶棚边板留在半亮：厅里全黑就看不出还有多高、灯还挂在哪儿。
    fadeAdd(mats.lid, 0.45);
    fadeAdd(mats.lips, 0.45);
    fadeAdd(mats.frame);
    // 音响和网罩不在这儿压了：它们换成了挂在阳光着色器上的 lit 材质，场灯暗到哪儿
    // 由 `uHallDim` 管（跟墙面同一个 0.05），再在这儿乘一遍会暗成两层。
  }
  // 钢框也得跟着暗：厅里所有东西都压到 6%，只留它亮着，远看就是两圈发光的边。
  fadeAdd(rimMat);
  // 灯罩留 30%：0x1c1c20 压到 30% 约 0x0b0b0e 的黑灰，暗处只剩一个灯的轮廓。
  if (spotsShade) fadeAdd(spotsShade.material, 0.3);
  // 灯心（那颗黄色的灯头）留 1%：开演值约 0x1a1815，只剩一点暖色，看着就是灭了的黄灯头。
  if (spotsLamp) fadeAdd(spotsLamp.material, 0.01);
  // 墙根脚灯：屏幕两侧那两盏正对着观众，厅一暗它们就是墙上两粒暖光。
  // 灯壳、灯罩已经换成吃阳光着色器的 lit 材质（博物馆传进来的 `footShell` / `footCap`），
  // 跟墙面同一个 `uHallDim` 往下压，放片时也吃幕布反光，所以这里不再 fade；
  // 只有在没换材质的老路子上才补一道 6%。暖光和灯心本身就是光源，跟着场灯一路灭到零。
  if (footMats) {
    if (!footMats.shellDimmed) fadeAdd(footMats.shell);
    if (!footMats.capDimmed) fadeAdd(footMats.cap);
    fadeAdd(footMats.glow, 0);
    fadeAdd(footMats.led, 0);
  }
  // 顶板 0x0f0e0e 本来就比墙面的 0x2c2c31 深，下限不能照抄墙那一档，但也不能只压一半：
  // 0.58 时场灯一关顶板约 9/255、四周墙约 2/255，抬头反倒成了厅里最亮的一块面。
  // 0.11 落到约 1.7/255，压在墙下面；代价是抬头几乎全黑，0.3 的射灯罩会比顶板亮出来。
  if (ceilMat) fadeAdd(ceilMat, 0.11);

  const beamOn = !/[?&]beam=0/.test(query);
  let beam = null;
  if (beamOn) {
    beam = beamRig(art);
    root.add(beam.mesh);
  }

  let level = 0;
  // 这一帧的"片子节奏"。光束和镜头已经在吃它；幕布反光也读同一份，别在别处再合成一套。
  let pulseNow = 1;
  let last = typeof performance === "undefined" ? 0 : performance.now();
  let spinFeed = 0;
  let spinTake = 0;
  // 光束跟着"片子"抖：几路不同步的快闪，外加每两三秒一次很短的假切镜。
  // 切镜是片门"啪"一下，起落快、里面再抖两下，不是慢慢呼吸。
  let cutAt = -1;
  let cutStart = -1e9;
  let cutDur = 1;
  let cutPeak = 0;
  function pulseAt(nowMs) {
    if (cutAt < 0) {
      // 头一次开演先不切，让光稳一会儿再进节奏。
      cutAt = nowMs + 1600 + Math.random() * 2200;
    } else if (nowMs >= cutAt) {
      cutAt = nowMs + 2200 + Math.random() * 2600;
      cutStart = nowMs;
      cutDur = 90 + Math.random() * 150;
      cutPeak = (Math.random() < 0.62 ? -1 : 1) * (0.12 + Math.random() * 0.22);
    }
    const t = nowMs * 0.001;
    let p = 1
      + 0.022 * Math.sin(t * 8.3)
      + 0.016 * Math.sin(t * 17.9 + 1.3)
      + 0.011 * Math.sin(t * 29.7 + 2.4);
    const e = (nowMs - cutStart) / cutDur;
    if (e > 0 && e < 1) {
      const win = Math.sin(Math.PI * e);
      const gate = 0.55 + 0.45 * Math.cos(Math.PI * 4 * e);
      p *= 1 + cutPeak * Math.pow(win, 0.4) * gate;
    }
    return p < 0.62 ? 0.62 : p > 1.14 ? 1.14 : p;
  }

  // 两路亮度各管各的：`k` 是场灯（坐下熄、站起亮），`playK` 是放映（有没有画面）。
  // 不传 `playK` 就当成同一路，两样一起动——老的调用方式不用改。
  function setLevel(k, playK) {
    const next = Math.min(1, Math.max(0, k || 0));
    const play = playK === undefined ? next : Math.min(1, Math.max(0, playK || 0));
    const now = typeof performance === "undefined" ? 0 : performance.now();
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    if (Math.abs(next - level) > 0.0015) level = next;
    // 片速慢，两只卷盘同向走片；小盘转得快一点。停映就不转。
    spinFeed -= dt * 2.2 * play;
    spinTake -= dt * 2.6 * play;
    machine.reels[0].rotation.x = spinFeed;
    machine.reels[1].rotation.x = spinTake;
    // 这口气同时管着光束和镜头的亮：光闪的时候，放映口那点亮也跟着闪。
    const pulse = play > 0.004 ? pulseAt(now) : 1;
    pulseNow = pulse;
    if (beam) {
      beam.uniforms.uLevel.value = play;
      beam.uniforms.uTime.value = now * 0.001;
      beam.uniforms.uPulse.value = pulse;
      beam.mesh.visible = play > 0.004;
    }
    backGlow.material.opacity = 0.14 + 0.36 * play;
    lensMat.color.setHex(MACHINE_LENS).multiplyScalar((0.3 + 0.7 * play) * (0.9 + 0.1 * pulse));
    machine.lensHalo.material.opacity = (0.05 + 0.3 * play) * (0.88 + 0.12 * pulse);
    // 厅里那几样：地面已在墙皮着色器里跟着 uHallDim 走，这里补上音响、边框、顶棚边板、射灯灯心。
    // 这几样属于厅里的灯，只认场灯那一路（`level`），放映停不停都不动。
    // 每样各自有个下限：到那儿就不再暗，免得跟黑背景（或者跟顶板）分不开。
    for (let i = 0; i < fade.length; i++) {
      const f = fade[i];
      f.mat.color.copy(f.base).multiplyScalar(f.floor + (1 - f.floor) * (1 - level));
    }
  }

  function setRect(w, h) {
    if (beam) beam.setRect(w, h);
  }

  // `pulse` 给幕布反光读：那层光跟光束是同一盏灯，节奏也该是同一拍。
  return {
    root,
    setRect,
    setLevel,
    get pulse() {
      return pulseNow;
    },
  };
}

// 放映厅四角的音箱：箱体 + 一块前凸的障板 + 低音、高音两只单元。
// 本地 +Z 是正面（朝着厅心和地面），整只挂在原点；朝向交给外面的 lookAt 一次定完。
// 尺寸由 art.speakers 给，几何只建一份，另外三只 clone 出去共用。
function speakerRig(w, h, d, mats) {
  const rig = new THREE.Group();
  rig.add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.speaker));

  // 障板比箱体小一圈，背面埋进箱体 1 厘米、正面凸出 4 厘米：正面和侧面之间因此有一道台阶，
  // 明暗在这里断一次，远看才不是一只光板盒子；也免得和箱体正面共面打架。
  const baffle = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, h * 0.92, 0.05), mats.speakerBaffle);
  baffle.position.set(0, 0, d / 2 + 0.015);
  rig.add(baffle);

  const face = d / 2 + 0.04;                              // 障板正面
  addDriver(rig, mats, 0, -h * 0.12, face, w * 0.35);     // 低音
  addDriver(rig, mats, 0, h * 0.235, face, w * 0.135);    // 高音
  return rig;
}

// 一只单元：压环 + 锥盆 + 防尘帽，都从障板正面往外鼓一点，不全平贴在上面。
// 圆柱的轴本来是 +Y，转 90° 才朝 +Z；锥盆后口埋进障板，别悬在半空。
function addDriver(parent, mats, x, y, faceZ, r) {
  const tube = Math.max(0.012, r * 0.095);                // 压环管径
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r - tube, tube, 6, 28), mats.speakerRim);
  rim.position.set(x, y, faceZ + tube * 0.4);
  parent.add(rim);

  const depth = Math.max(0.02, r * 0.26);                 // 锥盆轴向长度
  const cone = new THREE.Mesh(
    new THREE.CylinderGeometry(r * 0.86, r * 0.58, depth, 28, 1, false),
    mats.speakerCone,
  );
  cone.rotation.x = Math.PI / 2;
  cone.position.set(x, y, faceZ + depth / 2 - 0.012);
  parent.add(cone);

  const capR = Math.max(0.012, r * 0.27);
  const capH = Math.max(0.012, r * 0.09);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(capR, capR, capH, 20), mats.speakerCap);
  cap.rotation.x = Math.PI / 2;
  cap.position.set(x, y, faceZ + depth - 0.016 + capH / 2);
  parent.add(cap);
}

// 艺术厅的天花、墙皮、门帘、屏幕、脚灯和喇叭。屏幕画面本身不带边，边框在画面北侧。
export function artHallMeshes(art, mats) {
  const root = new THREE.Group();
  const ceiling = darkCeiling(art.ceiling, mats.ceiling);
  if (ceiling.children.length) root.add(ceiling);
  const spots = artSpotRig(art.spots);
  if (spots) root.add(spots);
  const strips = wallStripRig(art.strips);
  if (strips) root.add(strips);
  addArtBoxes(root, art.walls, mats.walls);
  addArtBoxes(root, art.lid, mats.lid || mats.lips || mats.walls);
  addArtBoxes(root, art.lips, mats.lips || mats.walls);
  const curtain = curtainMesh(art.curtain, mats.curtain, mats.curtainIn);
  if (curtain) root.add(curtain);
  const foots = footlightRig(art.foots, mats);
  if (foots) root.add(foots);
  const screen = art.screen;
  const picture = new THREE.Mesh(new THREE.PlaneGeometry(screen.w, screen.h), mats.screen);
  picture.position.set(screen.x, screen.y, screen.z);
  picture.name = "art-screen";
  root.add(picture);
  // 幕布上那块「洞」：嵌播器和直链视频都在画布底下的 DOM 里，这块几何只在画面矩形里
  // 把颜色和 alpha 一起清成 0（NoBlending + vec4(0)）。它挡得住的地方才清：椅背、栏杆、
  // 那束光在前面，深度测试不过，那几处画布照旧不透明，于是前景物体逐像素盖住视频。
  // 不用 visible 开关：进馆后有一遍把 hold 里的东西一律设成可见。
  const holeMat = new THREE.ShaderMaterial({
    uniforms: { uOn: { value: 0 } },
    vertexShader: "void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform float uOn; void main() { if (uOn < 0.5) discard; gl_FragColor = vec4(0.0); }",
    transparent: true,
    blending: THREE.NoBlending,
    depthWrite: false,
    // 和白板严格共面，只把深度值往前让一点：polygonOffset 不动几何，所以洞口和画面矩形
    // 永远严丝合缝。靠"往前挪几毫米"会随视距胀出一圈，站到幕布近前就把画面外的白板也清掉。
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -4,
    side: THREE.DoubleSide,
    fog: false,
  });
  const hole = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), holeMat);
  hole.position.set(screen.x, screen.y, screen.z);
  hole.scale.set(screen.w, screen.h, 1);
  // 3.5：压在灯带（3）之后、那束光（4）之前，前景的透明物和光各就各位。
  hole.renderOrder = 3.5;
  hole.name = "art-screen-hole";
  root.add(hole);
  const bezel = new THREE.Mesh(
    new THREE.BoxGeometry(screen.w + 0.16, screen.h + 0.16, 0.04),
    mats.frame,
  );
  bezel.position.set(screen.x, screen.y, screen.z - 0.045);
  root.add(bezel);
  const speakers = (art.speakers || []).filter((sp) => sp.w && sp.h && sp.d);
  if (speakers.length) {
    // 四只同一个造型，几何和材质只建一份，其余三只 clone 共用。
    const rig = speakerRig(speakers[0].w, speakers[0].h, speakers[0].d, mats);
    for (let i = 0; i < speakers.length; i++) {
      const sp = speakers[i];
      const cab = i === 0 ? rig : rig.clone();
      cab.position.set(sp.x, sp.y, sp.z);
      if (Number.isFinite(sp.aimX)) {
        // 障板和单元在本地 +Z。普通物体的 lookAt 已把 +Z 指向目标，再转 180° 会背对地面中心。
        cab.lookAt(sp.aimX, sp.aimY, sp.aimZ);
      } else {
        cab.rotation.y = sp.yaw || 0;
      }
      root.add(cab);
    }
  }
  const stand = viewingStandMeshes(art.stand, mats);
  if (stand) root.add(stand);
  // 放映间、机器、投光口和那束光。位置和口子尺寸都只认 art.booth。
  // 另外四样一起交过去：射灯的灯心、射灯罩、厅内顶板、墙根脚灯的材料，开演时跟着厅各自暗到自己的下限。
  const light = artBoothRig(
    art,
    mats,
    spots && spots.userData ? spots.userData.lamp : null,
    spots && spots.userData ? spots.userData.shade : null,
    ceiling.userData ? ceiling.userData.ceilingMat : null,
    foots && foots.userData ? foots.userData.materials : null,
  );
  if (light) root.add(light.root);
  return { root, screen: picture, sky: null, light, hole, curtain };
}
