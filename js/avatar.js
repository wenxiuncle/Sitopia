import * as THREE from "../vendor/three.module.min.js";
import { FLOOR_TILT, inLiftCar, occupiesHall } from "./layout.js";

let visitorSit = null;

// 坐下不进联机协议。别人的脚落在坐垫上时，由这里判断。
export function setVisitorSit(fn) {
  visitorSit = typeof fn === "function" ? fn : null;
}

// 别人在第一人称里看到的方块人。样子对齐参考海报中间那个：
// 棕发盖住额头、浅色短袖、深色短裤、方头。正面是局部 -Z，鼻子标记在脸前。

const SKIN = "#f0c4a4";
const HAIR = "#6b4632";
const SHIRT = "#f4efe6";
const SHORTS = "#3a312b";
const SHOE = "#5c4032";
const EYE = "#1a1a1a";
const MOUTH = "#2b2420";

const BUBBLE_LIFE = 6000;

let bodySun = { x: 0, y: 1, z: 0.4 };
let bodyRoom = null;
let bodyLook = null;

// 人的影子分三档：室外随太阳强弱、室内柔和的接触影、放映厅里再轻且跟场灯淡出。
// opacity 是每个人自己那份材质上的，站在广场和站在厅里的两个人可以同时不一样。
// 脚底坐标是楼板结构基准；馆内楼板和室外观景台的行走面实际高 0.04。
// 影面原先只抬 0.035，整个落在完成面下面，被不透明的楼板挡住。
// 留 0.06，高于这层完成面又不离脚；广场和较低的踏步、地毯也仍贴在脚下。
export const SHADOW_CLEARANCE = 0.06;

const SHADOW_ROOM = 0.32;
const SHADOW_HALL = 0.26;
const SHADOW_HALL_REST = 0.25;

export function setBodyLight(sun, room, look) {
  bodySun = sun;
  bodyRoom = room;
  bodyLook = look || null;
}

export function bodyShadowLocal(ox, oz, yaw) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return [ox * c - oz * s, ox * s + oz * c];
}

function inRoom(x, y, z) {
  if (!bodyRoom) return false;
  return x > bodyRoom.minX && x < bodyRoom.maxX && z > bodyRoom.minZ && z < bodyRoom.maxZ && y < bodyRoom.maxY;
}

function inArtHall(x, y, z) {
  const hall = bodyLook && bodyLook.hall;
  if (!hall) return false;
  return x > hall.minX && x < hall.maxX && z > hall.minZ && z < hall.maxZ && y > hall.minY && y < hall.maxY;
}

export function placeBodyShadow(visitor, x, y, z, yaw) {
  const shadow = visitor && visitor.shadow;
  if (!shadow) return;
  let ox = 0;
  let oz = 0;
  let spread = 1.2;
  const inside = inRoom(x, y, z);
  if (!inside) {
    const lift = Math.max(bodySun.y, 0.18);
    const shift = Math.min(1.25, 0.62 / lift);
    ox = -bodySun.x * shift;
    oz = -bodySun.z * shift;
    spread = 1.15 + Math.min(0.9, 0.28 / lift);
  }
  const local = bodyShadowLocal(ox, oz, yaw);
  shadow.position.set(local[0], SHADOW_CLEARANCE, local[1]);
  shadow.scale.set(spread, spread, 1);
  let opacity;
  if (!inside) {
    opacity = bodyLook && Number.isFinite(bodyLook.outsideShadow) ? bodyLook.outsideShadow : 0.48;
  } else if (inArtHall(x, y, z)) {
    const house = bodyLook && Number.isFinite(bodyLook.house) ? Math.min(1, Math.max(0, bodyLook.house)) : 1;
    opacity = SHADOW_HALL * (SHADOW_HALL_REST + (1 - SHADOW_HALL_REST) * house);
  } else {
    opacity = SHADOW_ROOM;
  }
  if (shadow.material) shadow.material.opacity = opacity;
}

function sink() {
  return { pos: [], nor: [], col: [], idx: [], count: 0 };
}

function appendBox(dst, w, h, d, cx, cy, cz, color) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const index = geo.index;
  const tint = new THREE.Color(color);
  const base = dst.count;
  for (let i = 0; i < pos.count; i++) {
    dst.pos.push(pos.getX(i) + cx, pos.getY(i) + cy, pos.getZ(i) + cz);
    dst.nor.push(nor.getX(i), nor.getY(i), nor.getZ(i));
    dst.col.push(tint.r, tint.g, tint.b);
  }
  for (let i = 0; i < index.count; i++) dst.idx.push(index.getX(i) + base);
  dst.count += pos.count;
  geo.dispose();
}

function bake(dst) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(dst.pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(dst.nor, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(dst.col, 3));
  geo.setIndex(dst.idx);
  return geo;
}

function buildBody() {
  const dst = sink();
  appendBox(dst, 0.38, 0.28, 0.22, 0, 0.74, 0, SHORTS);
  appendBox(dst, 0.46, 0.4, 0.24, 0, 1.06, 0, SHIRT);
  appendBox(dst, 0.14, 0.08, 0.14, 0, 1.3, 0, SKIN);
  appendBox(dst, 0.44, 0.42, 0.42, 0, 1.54, 0, SKIN);
  appendBox(dst, 0.48, 0.12, 0.46, 0, 1.78, 0.03, HAIR);
  appendBox(dst, 0.46, 0.16, 0.12, 0, 1.68, -0.22, HAIR);
  appendBox(dst, 0.07, 0.095, 0.04, -0.1, 1.53, -0.24, EYE);
  appendBox(dst, 0.07, 0.095, 0.04, 0.1, 1.53, -0.24, EYE);
  appendBox(dst, 0.1, 0.03, 0.03, 0, 1.42, -0.24, MOUTH);
  return bake(dst);
}

function buildArm() {
  const dst = sink();
  appendBox(dst, 0.16, 0.16, 0.16, 0, -0.08, 0, SHIRT);
  appendBox(dst, 0.13, 0.28, 0.13, 0, -0.28, 0, SKIN);
  appendBox(dst, 0.14, 0.12, 0.13, 0, -0.46, 0, SKIN);
  return bake(dst);
}

function buildLeg() {
  const dst = sink();
  appendBox(dst, 0.16, 0.5, 0.16, 0, -0.26, 0, SKIN);
  appendBox(dst, 0.18, 0.1, 0.28, 0, -0.54, -0.04, SHOE);
  return bake(dst);
}

const BODY_GEO = buildBody();
const ARM_GEO = buildArm();
const LEG_GEO = buildLeg();
const SHADOW_GEO = new THREE.CircleGeometry(0.28, 16);

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bubbleTexture(text) {
  const chars = Array.from(text);
  const lines = [];
  for (let i = 0; i < chars.length && lines.length < 3; i += 16) {
    lines.push(chars.slice(i, i + 16).join(""));
  }
  if (chars.length > 48) lines[2] = lines[2].slice(0, 15) + "…";
  const measure = document.createElement("canvas").getContext("2d");
  measure.font = "28px Microsoft YaHei, PingFang SC, sans-serif";
  let width = 48;
  for (let i = 0; i < lines.length; i++) {
    width = Math.max(width, Math.ceil(measure.measureText(lines[i]).width) + 36);
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = 28 + lines.length * 34 + 22;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "rgba(255,252,248,0.96)";
  roundRect(ctx, 2, 2, width - 4, canvas.height - 22, 12);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(width / 2 - 8, canvas.height - 22);
  ctx.lineTo(width / 2, canvas.height - 4);
  ctx.lineTo(width / 2 + 8, canvas.height - 22);
  ctx.fill();
  ctx.fillStyle = "#2c2926";
  ctx.font = "28px Microsoft YaHei, PingFang SC, sans-serif";
  ctx.textBaseline = "top";
  for (let i = 0; i < lines.length; i++) ctx.fillText(lines[i], 18, 14 + i * 34);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return { texture, width, height: canvas.height };
}

export function createVisitor(material, shadowMaterial) {
  const group = new THREE.Group();
  group.name = "visitor";
  const body = new THREE.Mesh(BODY_GEO, material);
  const armL = new THREE.Group();
  armL.position.set(-0.32, 1.22, 0);
  armL.add(new THREE.Mesh(ARM_GEO, material));
  const armR = new THREE.Group();
  armR.position.set(0.32, 1.22, 0);
  armR.add(new THREE.Mesh(ARM_GEO, material));
  const legL = new THREE.Group();
  legL.position.set(-0.1, 0.61, 0);
  legL.add(new THREE.Mesh(LEG_GEO, material));
  const footL = new THREE.Object3D();
  footL.name = "footL";
  footL.position.set(0, -0.59, -0.04);
  legL.add(footL);
  const legR = new THREE.Group();
  legR.position.set(0.1, 0.61, 0);
  legR.add(new THREE.Mesh(LEG_GEO, material));
  const nose = new THREE.Object3D();
  nose.name = "nose";
  nose.position.set(0, 1.54, -0.36);
  group.add(body, armL, armR, legL, legR, nose);
  let shadow = null;
  if (shadowMaterial) {
    // 每人一份透明材质（贴图仍是同一张）：室外 / 室内 / 放映厅要各用各的影深。
    shadow = new THREE.Mesh(SHADOW_GEO, shadowMaterial.clone());
    shadow.rotation.x = FLOOR_TILT;
    shadow.position.y = SHADOW_CLEARANCE;
    group.add(shadow);
  }
  return { group, parts: { body, armL, armR, legL, legR }, shadow };
}

// amount 为 0 时站直。phase 在 π/2 且 amount 为 1 时，左脚迈向局部 -Z。
// sit 为 0 到 1：人坐下，髋落到坐垫上，两条腿朝局部 -Z 伸到沙发前面。
export function poseVisitor(parts, phase, amount, sit) {
  const u = sit > 0 ? (sit > 1 ? 1 : sit) : 0;
  const step = Math.sin(phase) * 0.65 * amount * (1 - u);
  const drop = 0.22 * u;
  if (parts.body) parts.body.position.y = -drop;
  parts.armL.position.y = 1.22 - drop;
  parts.armR.position.y = 1.22 - drop;
  parts.legL.position.y = 0.61 - drop;
  parts.legR.position.y = 0.61 - drop;
  const bend = 1.2 * u;
  parts.legL.rotation.x = step + bend;
  parts.legR.rotation.x = -step + bend;
  parts.armL.rotation.x = -step * 0.85 + 0.45 * u;
  parts.armR.rotation.x = step * 0.85 + 0.45 * u;
}

function dropBubble(row) {
  if (!row.bubble) return;
  row.visitor.group.remove(row.bubble);
  row.bubble.material.map.dispose();
  row.bubble.material.dispose();
  row.bubble = null;
}

export function createCrowd(scene, material, shadowMaterial) {
  const people = new Map();
  // 点「进入」后镜头还在往下飞，这一段不跑 update。人模若停在原点，原点正在一楼中心，在线的人会叠成一个。
  let veilHall = false;

  function showBody(row) {
    const y = row.feet || 0;
    row.visitor.group.position.set(row.x, y, row.z);
    row.visitor.group.rotation.y = row.yaw;
    placeBodyShadow(row.visitor, row.x, y, row.z, row.yaw);
    row.visitor.group.visible = !(veilHall && occupiesHall(row.x, row.z));
  }

  function ensure(person, snap) {
    let row = people.get(person.id);
    if (!row) {
      const visitor = createVisitor(material, shadowMaterial);
      // 先藏着再摆位置。欢迎包若赶在玩家循环之前到达，不能有一帧停在原点。
      visitor.group.visible = false;
      scene.add(visitor.group);
      row = {
        id: person.id,
        name: person.name || "",
        visitor,
        x: person.x,
        z: person.z,
        feet: person.y || 0,
        yaw: person.yaw || 0,
        tx: person.x,
        tz: person.z,
        tFeet: person.y || 0,
        ty: person.yaw || 0,
        lx: person.x,
        lz: person.z,
        phase: Math.random() * Math.PI * 2,
        swing: 0,
        bubble: null,
        bubbleUntil: 0,
        riding: false,
      };
      people.set(person.id, row);
      snap = true;
    }
    row.name = person.name || row.name;
    row.tx = person.x;
    row.tz = person.z;
    row.tFeet = person.y || 0;
    row.ty = person.yaw || 0;
    const gap = Math.hypot((person.x || 0) - row.x, (person.z || 0) - row.z);
    const rise = Math.abs((person.y || 0) - (row.feet || 0));
    if (gap > 6 || rise > 2) snap = true;
    if (snap) {
      row.x = person.x;
      row.z = person.z;
      row.feet = row.tFeet;
      row.yaw = row.ty;
      row.lx = person.x;
      row.lz = person.z;
    }
    if (snap || veilHall) showBody(row);
    return row;
  }

  return {
    upsert(person, snap) {
      ensure(person, snap);
    },
    remove(id) {
      const row = people.get(id);
      if (!row) return;
      dropBubble(row);
      scene.remove(row.visitor.group);
      if (row.visitor.shadow) row.visitor.shadow.material.dispose();
      people.delete(id);
    },
    clear() {
      for (const id of Array.from(people.keys())) this.remove(id);
    },
    say(id, text, now) {
      const row = people.get(id);
      if (!row || !text) return;
      dropBubble(row);
      const drawn = bubbleTexture(text);
      const material = new THREE.SpriteMaterial({
        map: drawn.texture,
        transparent: true,
        depthWrite: false,
        sizeAttenuation: true,
      });
      const sprite = new THREE.Sprite(material);
      const worldW = Math.min(1.7, drawn.width / 200);
      sprite.scale.set(worldW, worldW * drawn.height / drawn.width, 1);
      sprite.center.set(0.5, 0);
      sprite.position.set(0, 1.9, 0);
      // 3.6：压在幕布那块「洞」（3.5）之后画。气泡不写深度，压在画面矩形上时会被洞清掉
      // 一块；排在它后面就没事。又在那束光（4）之前，光柱照旧叠在最上面。
      sprite.renderOrder = 3.6;
      row.visitor.group.add(sprite);
      row.bubble = sprite;
      row.bubbleUntil = now + BUBBLE_LIFE;
    },
    update(dt, now) {
      const k = 1 - Math.exp(-dt * 12);
      for (const row of people.values()) {
        const beforeX = row.x;
        const beforeZ = row.z;
        row.x += (row.tx - row.x) * k;
        row.z += (row.tz - row.z) * k;
        row.feet += ((row.tFeet || 0) - (row.feet || 0)) * k;
        const turn = Math.atan2(Math.sin(row.ty - row.yaw), Math.cos(row.ty - row.yaw));
        row.yaw += turn * k;
        const moving = Math.hypot(row.x - beforeX, row.z - beforeZ) > 0.0015;
        if (moving) row.phase += dt * 10;
        const sit = visitorSit ? visitorSit(row.x, row.feet || 0, row.z) : 0;
        if (sit > 0.2) {
          const face = Math.atan2(Math.sin(-row.yaw), Math.cos(-row.yaw));
          row.yaw += face * sit;
        }
        row.swing += ((moving && sit < 0.35 ? 1 : 0) - row.swing) * (1 - Math.exp(-dt * 8));
        poseVisitor(row.visitor.parts, row.phase, row.swing, sit);
        const idle = Math.sin(now * 0.002 + row.phase) * 0.01 * (1 - sit);
        row.visitor.group.position.set(row.x, (row.feet || 0) + idle, row.z);
        row.visitor.group.rotation.y = row.yaw;
        if (row.bubble) row.bubble.position.y = 1.9 - 0.24 * sit;
        row.visitor.group.visible = !(veilHall && occupiesHall(row.x, row.z));
        placeBodyShadow(row.visitor, row.x, row.feet || 0, row.z, row.yaw);
        if (row.bubble && now > row.bubbleUntil) dropBubble(row);
      }
    },
    rename(id, name) {
      const row = people.get(id);
      if (!row || !name) return;
      row.name = name;
    },
    // 轿厢里的人跟这一台一起升降。网络位置慢半拍时也不要留在路过的楼层上。
    ride(cabY, moving) {
      if (!Number.isFinite(cabY)) return;
      for (const row of people.values()) {
        const inCar = inLiftCar(row.x, row.z);
        const near = Math.abs((row.feet || 0) - cabY) < 1.35 || Math.abs((row.tFeet || 0) - cabY) < 1.35;
        row.riding = inCar && (near || (row.riding && moving));
        if (!row.riding) continue;
        row.feet = cabY;
        row.tFeet = cabY;
        row.visitor.group.position.y = cabY;
        placeBodyShadow(row.visitor, row.x, cabY, row.z, row.yaw);
      }
    },
    list() {
      const out = [];
      for (const row of people.values()) out.push({ id: row.id, name: row.name, x: row.x, y: row.feet || 0, z: row.z, yaw: row.yaw });
      return out;
    },
    // 降落镜头期间为真：展厅里的人不画。广场上的人仍留在真实位置。
    holdHall(on) {
      veilHall = !!on;
      for (const row of people.values()) showBody(row);
    },
  };
}
