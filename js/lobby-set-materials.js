// 展厅门厅电梯旁圆桌套装 · 材质与程序化 Canvas 贴图（不依赖任何外部图片）。
// 生产：createLobbySetTextures() 出五张贴图，交馆内 lit() 材质；离线效果图：createLobbySetMaterials() 出 PBR 摄影棚材质。
import * as THREE from "../vendor/three.module.min.js";

export const PALETTE = [
  { id: "travertine", name: "洞石 · 米白", role: "圆桌面", hex: "#E6DCC9" },
  { id: "walnut", name: "胡桃木 · 烟褐", role: "桌柱 / 椅壳 / 椅腿", hex: "#6B452C" },
  { id: "brass", name: "黄铜 · 暖金", role: "桌柱束环", hex: "#C9A15C" },
  { id: "leather", name: "植鞣革 · 干邑", role: "椅内软包", hex: "#9A5A36" },
  { id: "ceramic", name: "炻器 · 象牙白", role: "小花瓶", hex: "#EFE7D7" },
  { id: "sage", name: "鼠尾草绿", role: "花茎 / 叶片", hex: "#6F8060" },
  { id: "calyx", name: "深鼠尾草绿", role: "花朵与花茎之间的绿花托", hex: "#4F7A4D" },
];

export const FLOWER_COLORS = [
  { id: "red", name: "砖红", hex: "#B8422E" },
  { id: "gold", name: "姜黄", hex: "#D79C2E" },
  { id: "ivory", name: "象牙白", hex: "#F3EAD8" },
  { id: "rose", name: "藕粉", hex: "#CF8A90" },
];

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return c;
}
function toTexture(canvas, anisotropy, { repeat = [1, 1], clamp = false } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  t.wrapS = t.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.needsUpdate = true;
  return t;
}

/* ------------------------------ 洞石桌面 ------------------------------ */
function drawTravertine(S) {
  const c = makeCanvas(S, S);
  const ctx = c.getContext("2d");
  const rnd = mulberry32(20261231);
  ctx.fillStyle = "#e7e0d3";
  ctx.fillRect(0, 0, S, S);
  // 大尺度柔和云斑（矿物沉积的冷暖差，像石灰华切开后的石质底）
  for (let i = 0; i < 64; i++) {
    const x = rnd() * S, y = rnd() * S, r = 60 + rnd() * 310;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const light = rnd() > 0.46;
    const a = 0.07 + rnd() * 0.16;
    g.addColorStop(0, light ? `rgba(252,248,240,${a})` : `rgba(186,170,146,${a})`);
    g.addColorStop(0.55, light ? `rgba(246,240,229,${a * 0.45})` : `rgba(176,159,134,${a * 0.42})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // 几块较大的沉积石核（不规则、边缘虚化）
  for (let i = 0; i < 9; i++) {
    const cx = rnd() * S, cy = rnd() * S, rad = 26 + rnd() * 70;
    ctx.save();
    ctx.filter = `blur(${(8 + rnd() * 14).toFixed(1)}px)`;
    ctx.fillStyle = rnd() > 0.4 ? `rgba(205,189,163,${0.16 + rnd() * 0.14})` : `rgba(248,243,232,${0.2 + rnd() * 0.16})`;
    ctx.beginPath();
    for (let a = 0; a <= 24; a++) {
      const t = (a / 24) * Math.PI * 2;
      const rr = rad * (0.6 + 0.4 * Math.sin(t * 2 + i) * 0.5 + 0.35 * rnd());
      const px = cx + Math.cos(t) * rr * 1.5, py = cy + Math.sin(t) * rr * 0.72;
      if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // 极淡的横向沉积纹（只留若隐若现的几道，不能像木纹）
  ctx.save();
  ctx.lineCap = "round";
  let y = -10;
  while (y < S + 30) {
    const spacing = 20 + rnd() * 62;
    const amp = 2 + rnd() * 7;
    const f1 = (0.7 + rnd() * 1.5) * Math.PI / S;
    const f2 = (2.5 + rnd() * 4) * Math.PI / S;
    const ph1 = rnd() * Math.PI * 2, ph2 = rnd() * Math.PI * 2;
    const dark = rnd() > 0.42;
    const alpha = 0.025 + rnd() * 0.055;
    const width = 1.0 + rnd() * (dark ? 6 : 9);
    ctx.strokeStyle = dark ? `rgba(158,140,116,${alpha})` : `rgba(255,252,245,${alpha})`;
    ctx.lineWidth = width;
    ctx.filter = `blur(${(1.2 + rnd() * 2.6).toFixed(2)}px)`;
    ctx.beginPath();
    for (let x = -30; x <= S + 30; x += 12) {
      const yy = y + amp * Math.sin(x * f1 + ph1) + amp * 0.3 * Math.sin(x * f2 + ph2);
      if (x === -30) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.stroke();
    y += spacing;
  }
  ctx.restore();
  // 少量斜向矿物细脉（不规则走向，斜穿而非平行）
  ctx.save();
  for (let i = 0; i < 14; i++) {
    let x = rnd() * S - S * 0.2, yy = rnd() * S;
    const slope = (rnd() - 0.5) * 1.1;
    ctx.strokeStyle = rnd() > 0.45 ? `rgba(150,134,112,${0.05 + rnd() * 0.08})` : `rgba(255,253,247,${0.08 + rnd() * 0.1})`;
    ctx.lineWidth = 0.7 + rnd() * 2.6;
    ctx.filter = `blur(${(0.5 + rnd() * 1.2).toFixed(2)}px)`;
    ctx.beginPath();
    for (let s = 0; s <= 46; s++) {
      const px = x + s * (S / 40), py = yy + s * slope * (S / 46) + Math.sin(s * 0.45 + i) * (4 + rnd() * 5);
      if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.restore();
  // 细短的孔道（洞石的小孔）：拉长的椭圆小孔，走向略有差异
  for (let i = 0; i < 1500; i++) {
    const x = rnd() * S, y = rnd() * S;
    const w = 0.8 + rnd() * 4.6, h = 0.4 + rnd() * 1.15;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((rnd() - 0.5) * 0.3);
    ctx.fillStyle = rnd() > 0.24 ? `rgba(142,121,96,${0.08 + rnd() * 0.2})` : `rgba(254,249,238,${0.14 + rnd() * 0.22})`;
    ctx.beginPath(); ctx.ellipse(0, 0, w, h, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // 极细颗粒
  for (let i = 0; i < 9000; i++) {
    const x = rnd() * S, y = rnd() * S;
    ctx.fillStyle = rnd() > 0.5 ? `rgba(255,252,244,${0.04 + rnd() * 0.08})` : `rgba(120,104,84,${0.03 + rnd() * 0.07})`;
    ctx.fillRect(x, y, 1 + rnd() * 1.2, 1 + rnd() * 1.2);
  }
  return c;
}

/* ------------------------------ 胡桃木 ------------------------------ */
function drawWalnut(S) {
  const c = makeCanvas(S, S);
  const ctx = c.getContext("2d");
  const rnd = mulberry32(887766);
  const W = S, H = S;
  ctx.fillStyle = "#6b452c";
  ctx.fillRect(0, 0, W, H);
  // 宽色带（沿 v 方向 = 画布竖直方向）；横向重复绘制保证圆周接缝连续
  for (let i = 0; i < 26; i++) {
    const x0 = rnd() * W, bw = 18 + rnd() * 120;
    const light = rnd() > 0.45;
    const a = 0.05 + rnd() * 0.12;
    for (const dx of [-W, 0, W]) {
      const x = x0 + dx;
      const g = ctx.createLinearGradient(x - bw, 0, x + bw, 0);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(0.5, light ? `rgba(186,134,88,${a})` : `rgba(48,27,15,${a})`);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(x - bw, 0, bw * 2, H);
    }
  }
  // 木纹细线：轻微起伏的竖直纹
  const drawStrand = (x0, color, alpha, lw, wobble, freq) => {
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = lw;
    ctx.beginPath();
    const p1 = rnd() * Math.PI * 2, p2 = rnd() * Math.PI * 2;
    const f1 = 0.006 + rnd() * 0.005, f2 = freq || (0.012 + rnd() * 0.014);
    for (let y = -10; y <= H + 10; y += 12) {
      const x = x0 + wobble * Math.sin(y * f1 + p1) + wobble * 0.35 * Math.sin(y * f2 + p2);
      if (y === -10) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  };
  for (let i = 0; i < 190; i++) {
    const dark = rnd() > 0.38;
    drawStrand(
      rnd() * W,
      dark ? "#2f1b10" : "#b18358",
      0.04 + rnd() * 0.2,
      0.5 + rnd() * 1.9,
      2 + rnd() * 9,
    );
  }
  for (let i = 0; i < 46; i++) {
    drawStrand(rnd() * W, rnd() > 0.5 ? "#2a160c" : "#9c6e45", 0.16 + rnd() * 0.2, 1.2 + rnd() * 2.6, 3 + rnd() * 8);
  }
  // 导管细孔（短小深色竖划）
  for (let i = 0; i < 2400; i++) {
    const x = rnd() * W, y = rnd() * H, l = 1.5 + rnd() * 9;
    ctx.strokeStyle = `rgba(35,19,10,${0.06 + rnd() * 0.2})`;
    ctx.lineWidth = 0.5 + rnd() * 1.0;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rnd() - 0.5) * 1.2, y + l);
    ctx.stroke();
  }
  // 整体柔光
  const sheen = ctx.createLinearGradient(0, 0, W, 0);
  sheen.addColorStop(0, "rgba(255,215,170,0.05)");
  sheen.addColorStop(0.5, "rgba(255,215,170,0.0)");
  sheen.addColorStop(1, "rgba(255,215,170,0.05)");
  ctx.fillStyle = sheen; ctx.fillRect(0, 0, W, H);
  return c;
}

/* ------------------------------ 黄铜拉丝 ------------------------------ */
function drawBrass(W = 512, H = 256) {
  const c = makeCanvas(W, H);
  const ctx = c.getContext("2d");
  const rnd = mulberry32(424242);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#c9a160");
  g.addColorStop(0.45, "#e2c180");
  g.addColorStop(1, "#b88f52");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 900; i++) {
    const y = rnd() * H;
    const x = rnd() * W;
    const len = 60 + rnd() * 452;
    ctx.strokeStyle = rnd() > 0.5 ? `rgba(255,240,200,${0.03 + rnd() * 0.15})` : `rgba(92,62,24,${0.03 + rnd() * 0.12})`;
    ctx.lineWidth = 0.4 + rnd() * 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y); ctx.lineTo(x + len, y + (rnd() - 0.5) * 1.4);
    ctx.stroke();
    if (x + len > W) { ctx.beginPath(); ctx.moveTo(x - W, y); ctx.lineTo(x + len - W, y); ctx.stroke(); }
  }
  return c;
}

/* ------------------------------ 干邑植鞣革 ------------------------------ */
function drawLeather(S = 512) {
  const c = makeCanvas(S, S);
  const ctx = c.getContext("2d");
  const rnd = mulberry32(119977);
  ctx.fillStyle = "#9a5a36";
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 26; i++) {
    const x = rnd() * S, y = rnd() * S, r = 40 + rnd() * 130;
    const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
    const light = rnd() > 0.45;
    gr.addColorStop(0, light ? `rgba(214,146,96,${0.05 + rnd() * 0.09})` : `rgba(72,34,18,${0.05 + rnd() * 0.09})`);
    gr.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = gr; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // 细密皮纹：小圆粒与浅弧
  for (let i = 0; i < 5200; i++) {
    const x = rnd() * S, y = rnd() * S, rx = 0.8 + rnd() * 2.2, ry = 0.6 + rnd() * 1.6;
    ctx.strokeStyle = rnd() > 0.45 ? `rgba(55,26,12,${0.10 + rnd() * 0.18})` : `rgba(230,170,120,${0.06 + rnd() * 0.12})`;
    ctx.lineWidth = 0.5 + rnd() * 0.55;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rnd() * Math.PI, 0, Math.PI * (1.0 + rnd() * 0.7));
    ctx.stroke();
  }
  return c;
}

/* ------------------------------ 象牙白炻器 ------------------------------ */
function drawCeramic(S = 512) {
  const c = makeCanvas(S, S);
  const ctx = c.getContext("2d");
  const rnd = mulberry32(556677);
  ctx.fillStyle = "#f0e8d9";
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 22; i++) {
    const x = rnd() * S, y = rnd() * S, r = 40 + rnd() * 150;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const light = rnd() > 0.5;
    g.addColorStop(0, light ? `rgba(255,251,242,${0.06 + rnd() * 0.08})` : `rgba(206,190,164,${0.05 + rnd() * 0.09})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // 铁斑小点：手工炻器的温润手感
  for (let i = 0; i < 380; i++) {
    const x = rnd() * S, y = rnd() * S, r = 0.4 + rnd() * 1.5;
    ctx.fillStyle = rnd() > 0.3 ? `rgba(126,100,72,${0.1 + rnd() * 0.3})` : `rgba(255,252,244,${0.25 + rnd() * 0.3})`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  return c;
}

// 生产与效果图共用的五张程序化贴图。生产在启动时调用一次，各层家具实例共用。
export function createLobbySetTextures({ anisotropy = 8 } = {}) {
  const aniso = Math.min(16, anisotropy || 1);
  const travertine = toTexture(drawTravertine(1024), aniso, { clamp: true });
  const walnut = toTexture(drawWalnut(1024), aniso);
  const brass = toTexture(drawBrass(512, 256), aniso);
  brass.wrapT = THREE.ClampToEdgeWrapping;
  const leather = toTexture(drawLeather(512), aniso, { repeat: [2, 2] });
  const ceramic = toTexture(drawCeramic(512), aniso, { repeat: [2, 1] });
  return { travertine, walnut, brass, leather, ceramic };
}

export function createLobbySetMaterials({ anisotropy = 8 } = {}) {
  const textures = createLobbySetTextures({ anisotropy });
  const { travertine: travertineTex, walnut: walnutTex, brass: brassTex, leather: leatherTex, ceramic: ceramicTex } = textures;

  const travertine = new THREE.MeshPhysicalMaterial({
    name: "travertine", map: travertineTex, color: 0xe2d9c9, roughness: 0.54, metalness: 0,
    clearcoat: 0.07, clearcoatRoughness: 0.6, envMapIntensity: 0.7,
  });
  const walnut = new THREE.MeshPhysicalMaterial({
    name: "walnut", map: walnutTex, color: 0xffffff, roughness: 0.5, metalness: 0,
    clearcoat: 0.16, clearcoatRoughness: 0.48, envMapIntensity: 0.7,
  });
  const walnutShell = walnut.clone();
  walnutShell.name = "walnut-shell";
  walnutShell.color = new THREE.Color(0xffffff);
  walnutShell.roughness = 0.46;
  const walnutLeg = walnut.clone();
  walnutLeg.name = "walnut-leg";
  walnutLeg.color = new THREE.Color(0xf2e6da);
  walnutLeg.roughness = 0.5;

  const brass = new THREE.MeshStandardMaterial({
    name: "brass", map: brassTex, color: 0xffffff, metalness: 1.0, roughness: 0.3, envMapIntensity: 1.3,
  });
  const leather = new THREE.MeshPhysicalMaterial({
    name: "leather", map: leatherTex, color: 0xd8bfae, roughness: 0.58, metalness: 0,
    clearcoat: 0.07, clearcoatRoughness: 0.64, sheen: 0.18, sheenColor: new THREE.Color(0xc98f68), envMapIntensity: 0.62,
  });
  const ceramic = new THREE.MeshPhysicalMaterial({
    name: "ceramic", map: ceramicTex, color: 0xffffff, roughness: 0.36, metalness: 0,
    clearcoat: 0.32, clearcoatRoughness: 0.28, envMapIntensity: 0.85, side: THREE.DoubleSide,
  });
  const stem = new THREE.MeshStandardMaterial({ name: "stem", color: 0x6f8060, roughness: 0.74, side: THREE.DoubleSide });
  const calyx = new THREE.MeshStandardMaterial({
    name: "calyx", color: new THREE.Color("#4f7a4d"), roughness: 0.64, side: THREE.DoubleSide, envMapIntensity: 0.55,
  });

  const mats = {
    travertine, walnut, "walnut-shell": walnutShell, "walnut-leg": walnutLeg, brass, leather, ceramic, stem, calyx,
  };
  for (const f of FLOWER_COLORS) {
    mats[`petal-${f.id}`] = new THREE.MeshPhysicalMaterial({
      name: `petal-${f.id}`, color: new THREE.Color(f.hex), vertexColors: true, roughness: 0.52, metalness: 0,
      clearcoat: 0.1, clearcoatRoughness: 0.55, sheen: 0.45, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xffffff),
      side: THREE.DoubleSide, envMapIntensity: 0.8, emissive: new THREE.Color(f.hex), emissiveIntensity: 0.1,
    });
  }
  mats.leaf = new THREE.MeshStandardMaterial({
    name: "leaf", color: new THREE.Color("#6f8262"), vertexColors: true, roughness: 0.62, side: THREE.DoubleSide, envMapIntensity: 0.6,
  });
  return mats;
}

export function disposeLobbySetMaterials(mats) {
  const maps = new Set();
  for (const m of Object.values(mats)) {
    if (m.map) maps.add(m.map);
    m.dispose();
  }
  for (const map of maps) map.dispose();
}
