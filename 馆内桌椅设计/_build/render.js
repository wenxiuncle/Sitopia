// 展厅门厅圆桌套装 · 效果图渲染（与生产共用模型与材质源；摄影棚布景不参与生产绘制）
import * as THREE from "../../vendor/three.module.min.js";
import { buildLobbySetGeometries, summarizeParts, SET_BUDGET } from "../3D模型/lobby-set-models.mjs";
import { createLobbySetMaterials, disposeLobbySetMaterials } from "../3D模型/lobby-set-materials.mjs";

const canvas = document.getElementById("gl");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, alpha: false });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const MAX_ANISO = Math.min(16, renderer.capabilities.getMaxAnisotropy());

/* ---------------- 程序化摄影棚环境（等距柱状 canvas → PMREM） ---------------- */
function buildEnvironment() {
  const W = 2048, H = 1024;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0.0, "#cfc4b2");
  g.addColorStop(0.28, "#b9ad9b");
  g.addColorStop(0.47, "#93897b");
  g.addColorStop(0.52, "#6e6558");
  g.addColorStop(0.76, "#4a4137");
  g.addColorStop(1.0, "#2b2621");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const soft = (x, y, rx, ry, r, gg, b, a) => {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.translate(x, y); ctx.scale(1, ry / rx);
    const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    gr.addColorStop(0, `rgba(${r},${gg},${b},${a})`);
    gr.addColorStop(0.55, `rgba(${r},${gg},${b},${a * 0.45})`);
    gr.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  };
  // 主光：左前上方大柔光箱（暖白）
  soft(470, 250, 380, 180, 255, 242, 220, 1.0);
  // 辅光：右上方偏冷天光
  soft(1420, 230, 360, 150, 222, 232, 255, 0.62);
  // 顶部灯带
  soft(980, 130, 380, 62, 255, 246, 230, 0.55);
  // 右前暖反射
  soft(1900, 470, 180, 230, 255, 206, 150, 0.34);
  // 地平线暖反（给金属下缘一点暖色）
  soft(1024, 560, 1000, 100, 255, 224, 186, 0.10);
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromEquirectangular(tex);
  tex.dispose();
  pmrem.dispose();
  return rt.texture;
}

/* ---------------- 幕景材质（只属于效果图布景，不计入模型预算） ---------------- */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function makeCanvas(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }

function drawFloorTexture(S = 1024) {
  const c = makeCanvas(S, S), ctx = c.getContext("2d"), r = rng(1010);
  ctx.fillStyle = "#c7bcab"; ctx.fillRect(0, 0, S, S);
  // 温灰米色石灰石/水磨石地面：大块柔和云斑 + 细碎骨料
  for (let i = 0; i < 60; i++) {
    const x = r() * S, y = r() * S, rad = 60 + r() * 240;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    const light = r() > 0.5;
    g.addColorStop(0, light ? `rgba(232,222,206,${0.05 + r() * 0.08})` : `rgba(140,126,108,${0.03 + r() * 0.06})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 5200; i++) {
    const x = r() * S, y = r() * S, s = 0.5 + r() * 1.9;
    const light = r() > 0.45;
    ctx.fillStyle = light ? `rgba(240,232,218,${0.06 + r() * 0.2})` : `rgba(110,98,84,${0.04 + r() * 0.15})`;
    ctx.beginPath(); ctx.ellipse(x, y, s, s * (0.5 + r() * 0.7), r() * Math.PI, 0, Math.PI * 2); ctx.fill();
  }
  for (let i = 0; i < 16000; i++) {
    ctx.fillStyle = r() > 0.5 ? "rgba(245,238,226,0.05)" : "rgba(80,70,58,0.04)";
    ctx.fillRect(r() * S, r() * S, 1.5, 1.5);
  }
  return c;
}
function drawWallTexture(S = 512) {
  const c = makeCanvas(S, S), ctx = c.getContext("2d"), r = rng(2020);
  ctx.fillStyle = "#e9e1d3"; ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 16; i++) {
    const x = r() * S, y = r() * S, rad = 50 + r() * 170;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    const light = r() > 0.45;
    g.addColorStop(0, light ? `rgba(255,249,238,${0.05 + r() * 0.06})` : `rgba(196,182,160,${0.04 + r() * 0.05})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 14000; i++) {
    ctx.fillStyle = r() > 0.5 ? "rgba(255,252,244,0.07)" : "rgba(120,106,88,0.035)";
    ctx.fillRect(r() * S, r() * S, 1.2, 1.2);
  }
  return c;
}

function makeContactShadowTexture() {
  const S = 256, c = makeCanvas(S, S), ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, "rgba(30,22,16,0.85)");
  g.addColorStop(0.35, "rgba(30,22,16,0.52)");
  g.addColorStop(0.7, "rgba(30,22,16,0.16)");
  g.addColorStop(1, "rgba(30,22,16,0)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ---------------- 场景与灯光 ---------------- */
const state = { mats: null, env: null, scene: null, camera: null, parts: [], summary: null, owned: [], partsGroup: null, decals: [] };

function buildScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xd9d0c0);
  scene.environment = state.env;
  scene.environmentIntensity = 0.58;

  // 地面
  const floorTex = new THREE.CanvasTexture(drawFloorTexture(1024));
  floorTex.colorSpace = THREE.SRGBColorSpace;
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(7, 7);
  floorTex.anisotropy = MAX_ANISO;
  const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, color: 0xffffff, roughness: 0.66, metalness: 0, envMapIntensity: 0.55 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(36, 36), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0;
  floor.receiveShadow = true;
  floor.name = "floor";
  scene.add(floor);
  state.owned.push(floorTex, floorMat);

  // 背墙（暖白灰泥）
  const wallTex = new THREE.CanvasTexture(drawWallTexture(512));
  wallTex.colorSpace = THREE.SRGBColorSpace;
  wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping;
  wallTex.repeat.set(10, 5);
  wallTex.anisotropy = MAX_ANISO;
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, color: 0xffffff, roughness: 0.9, metalness: 0, envMapIntensity: 0.45 });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(30, 12), wallMat);
  wall.position.set(0, 6, -1.62);
  wall.receiveShadow = true;
  wall.name = "wall";
  scene.add(wall);
  state.owned.push(wallTex, wallMat);

  // 地面与墙之间的极窄阴影压条（现代展厅的干净收口）
  const seamMat = new THREE.MeshBasicMaterial({ color: 0x6e6254, transparent: true, opacity: 0.22, depthWrite: false });
  const seam = new THREE.Mesh(new THREE.PlaneGeometry(30, 0.014), seamMat);
  seam.rotation.x = -Math.PI / 2;
  seam.position.set(0, 0.001, -1.615);
  scene.add(seam);
  state.owned.push(seamMat);

  // 接缝柔和落地假阴影（仅效果图布景）
  const csTex = makeContactShadowTexture();
  const csMat = new THREE.MeshBasicMaterial({ map: csTex, transparent: true, opacity: 0.28, depthWrite: false, toneMapped: false });
  state.owned.push(csTex, csMat);
  const addCS = (x, z, rx, rz, ry = 0) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), csMat);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = ry;
    m.scale.set(rx, rz, 1);
    m.position.set(x, 0.0015, z);
    m.renderOrder = 1;
    m.userData.isDecal = true;
    state.decals.push(m);
    scene.add(m);
  };
  addCS(0, 0.0, 0.78, 0.78); // 桌柱圆足
  addCS(-1.14, 0.0, 0.62, 0.54); // 椅子整体落影
  addCS(1.14, 0.0, 0.62, 0.54);

  // 模型
  const group = new THREE.Group();
  group.name = "lobby-set";
  state.parts = buildLobbySetGeometries();
  state.summary = summarizeParts(state.parts);
  for (const p of state.parts) {
    const mat = state.mats[p.material];
    if (!mat) throw new Error("missing material " + p.material);
    const mesh = new THREE.Mesh(p.geometry, mat);
    mesh.name = p.id;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = { part: p.id, group: p.group, label: p.label };
    group.add(mesh);
  }
  scene.add(group);
  state.partsGroup = group;

  // 灯光
  const hemi = new THREE.HemisphereLight(0xfff4e4, 0x8d7d6b, 0.4);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xffecd2, 2.45);
  key.position.set(-2.4, 3.6, 3.3);
  key.target.position.set(0.1, 0.45, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096);
  key.shadow.camera.left = -2.8;
  key.shadow.camera.right = 2.8;
  key.shadow.camera.top = 2.4;
  key.shadow.camera.bottom = -1.6;
  key.shadow.camera.near = 0.5;
  key.shadow.camera.far = 14;
  key.shadow.bias = -0.00025;
  key.shadow.normalBias = 0.012;
  key.shadow.radius = 3.0;
  scene.add(key, key.target);

  const fill = new THREE.DirectionalLight(0xdce7ff, 0.4);
  fill.position.set(2.9, 1.5, 3.1);
  fill.target.position.set(0, 0.5, 0);
  scene.add(fill, fill.target);

  const rim = new THREE.DirectionalLight(0xffe2bb, 0.92);
  rim.position.set(1.5, 2.5, -1.1);
  rim.target.position.set(0.1, 0.7, 0);
  scene.add(rim, rim.target);

  // 背景墙上的柔和暖光池
  const wash = new THREE.SpotLight(0xffe5c4, 34, 0, 0.72, 1.0, 2.0);
  wash.position.set(-0.7, 2.9, 2.6);
  wash.target.position.set(-0.1, 0.95, -1.62);
  scene.add(wash, wash.target);

  // 右侧轻微补光（让右椅壳的胡桃木纹理有层次）
  const side = new THREE.SpotLight(0xfff1dd, 14, 0, 0.55, 1.0, 2.0);
  side.position.set(2.2, 1.9, 1.6);
  side.target.position.set(1.15, 0.5, 0);
  scene.add(side, side.target);

  state.scene = scene;
  state.camera = new THREE.PerspectiveCamera(30, 1.5, 0.05, 80);
}

/* ---------------- 视图 ---------------- */
const VIEWS = {
  hero: { pos: [2.42, 1.47, 4.95], look: [0.0, 0.565, -0.04], fov: 28.5, exposure: 0.95 },
  front: { pos: [0.0, 1.02, 5.1], look: [0.0, 0.56, 0.0], fov: 27, exposure: 0.95 },
  vase: { pos: [0.82, 1.13, 1.36], look: [0.0, 0.965, 0.0], fov: 24, exposure: 0.98 },
  chair: { pos: [0.66, 0.80, 2.08], look: [1.16, 0.40, 0.0], fov: 27.5, exposure: 0.96, only: ["chair-right"] },
  rear: { pos: [2.78, 0.94, 1.52], look: [1.04, 0.50, 0.0], fov: 27, exposure: 0.95 },
  plan: { pos: [0.0, 6.7, 0.02], look: [0.0, 0.30, 0.0], fov: 24, exposure: 0.86 },
  macro_table: { pos: [0.98, 1.06, 1.08], look: [0.44, 0.75, 0.26], fov: 24, exposure: 0.95 },
  macro_shell: { pos: [1.86, 0.72, 1.04], look: [1.16, 0.55, -0.08], fov: 24, exposure: 0.95 },
  wide: { pos: [3.05, 1.68, 5.75], look: [0.0, 0.62, -0.25], fov: 29, exposure: 0.95 },
};

async function setView(name, w, h) {
  const v = VIEWS[name];
  if (!v) throw new Error("unknown view " + name);
  const { camera, scene } = state;
  // 细节产品照可用 only 隔离单件（例如单椅特写），其余道具与落地假阴影一并隐藏
  const isolated = Array.isArray(v.only) && v.only.length > 0;
  if (state.partsGroup) {
    for (const mesh of state.partsGroup.children) {
      mesh.visible = !isolated || v.only.some((p) => mesh.name.startsWith(p));
    }
  }
  for (const d of state.decals) d.visible = !isolated;
  camera.fov = v.fov;
  camera.aspect = w / h;
  camera.position.set(...v.pos);
  camera.lookAt(...v.look);
  camera.updateProjectionMatrix();
  renderer.toneMappingExposure = v.exposure;
  renderer.setPixelRatio(1);
  renderer.setSize(w, h, false);
  canvas.style.width = w + "px";
  canvas.style.height = h + "px";
  renderer.shadowMap.needsUpdate = true;
  renderer.compile(scene, camera);
  renderer.render(scene, camera);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  renderer.render(scene, camera);
  const info = renderer.info.render;
  return {
    ok: true, name, width: w, height: h,
    propTriangles: state.summary.total,
    propMeshes: state.parts.length,
    sceneTriangles: info.triangles, calls: info.calls,
  };
}

function init() {
  state.env = buildEnvironment();
  state.mats = createLobbySetMaterials({ anisotropy: MAX_ANISO });
  buildScene();
  window.__setView = setView;
  window.__views = Object.keys(VIEWS);
  window.__summary = state.summary;
  window.__budget = SET_BUDGET;
  window.__renderer = renderer;
  window.__ready = true;
}

try {
  init();
} catch (e) {
  window.__error = String((e && e.stack) || e);
  console.error(e);
}
