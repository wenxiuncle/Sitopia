import { readFile } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as THREE from "../vendor/three.module.min.js";
import { forwardFromYaw, planarBasis, yawFacing } from "../js/basis.js";
import { bodyShadowLocal, createVisitor, poseVisitor } from "../js/avatar.js";
import { attachLobby } from "./lobby.mjs";
import {
  CEIL_TILT,
  EYE,
  FLOOR_TILT,
  FRAME,
  FRAME_WALL_GAP,
  HALLS,
  LIFT,
  PLAZA,
  PLAYER_RADIUS,
  STORY,
  WALL_H,
  WALL_T,
  GALLERY_PLANT_KINDS,
  buildMuseum,
  blocked,
  doorBoxes,
  doorWantsOpen,
  groundAt,
  hallBlend,
  liftLeaves,
  movePlayer,
  pullCamera,
} from "../js/layout.js";
import { DAYS, dropShadowPose, findDay, floorLamps, groundShadow, lampAt, openingQuads, sunVector } from "../js/day.js";
import { createLift } from "../js/lift.js";
import { atlasGrid, cellUv, containRect, doorRig, FALLBACK_FRAME_IMAGE, floorAndCeiling, FRAME_MAT, frameMeshes, horizonMeshes, liftRig, lobeMeshes, maskPaths, placePlantShadows, plantShadowMesh, spotFixtureTop, usableFrameImage, wallMesh } from "../js/meshes.js";
import { bakeLoop, museumImpulse, syncStep } from "../js/ambience.js";
import { extractBlurb, extractImage, extractPortal, markedDown } from "./fetch-sites.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const failures = [];

function assert(cond, message) {
  if (!cond) failures.push(message);
}

function closeTo(v, x, y, z, message) {
  const ok = Math.abs(v.x - x) < 1e-3 && Math.abs(v.y - y) < 1e-3 && Math.abs(v.z - z) < 1e-3;
  assert(ok, `${message}: got ${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`);
}

function fixture() {
  const sites = [];
  let id = 1;
  for (let i = 0; i < 12; i++) {
    sites.push({
      id: id++,
      title: "其它" + i,
      blurb: "测试介绍",
      portal: "https://example.com/" + id,
      article: "https://youquhome.com/" + id + "/",
      cat: 3,
    });
  }
  const hall = HALLS[0];
  for (let i = 0; i < 250; i++) {
    sites.push({
      id: id++,
      title: hall.name + i,
      blurb: "测试介绍",
      portal: "https://example.com/" + id,
      article: "https://youquhome.com/" + id + "/",
      cat: hall.cat,
    });
  }
  return sites;
}

function indexWalls(walls) {
  const cell = 0.45;
  const map = new Map();
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    const x0 = Math.floor((w.minX - PLAYER_RADIUS) / cell);
    const x1 = Math.floor((w.maxX + PLAYER_RADIUS) / cell);
    const z0 = Math.floor((w.minZ - PLAYER_RADIUS) / cell);
    const z1 = Math.floor((w.maxZ + PLAYER_RADIUS) / cell);
    for (let x = x0; x <= x1; x++) {
      for (let z = z0; z <= z1; z++) {
        const key = x + "," + z;
        let list = map.get(key);
        if (!list) map.set(key, (list = []));
        list.push(w);
      }
    }
  }
  return { map, cell };
}

function blockedFast(x, z, index) {
  const key = Math.floor(x / index.cell) + "," + Math.floor(z / index.cell);
  const list = index.map.get(key);
  if (!list) return false;
  for (let i = 0; i < list.length; i++) {
    const w = list[i];
    if (x > w.minX - PLAYER_RADIUS && x < w.maxX + PLAYER_RADIUS && z > w.minZ - PLAYER_RADIUS && z < w.maxZ + PLAYER_RADIUS) {
      return true;
    }
  }
  return false;
}

function insideZone(x, z, zones) {
  for (let i = 0; i < zones.length; i++) {
    const zone = zones[i];
    if (x >= zone.minX && x <= zone.maxX && z >= zone.minZ && z <= zone.maxZ) return true;
  }
  return false;
}

function flood(built, footY, origin) {
  const cell = 0.45;
  const y = footY || 0;
  const start = origin || built.spawn;
  const minX = built.bounds.minX - 4;
  const maxX = built.bounds.maxX + 4;
  const minZ = built.bounds.minZ - 4;
  const maxZ = built.bounds.maxZ + 4;
  const x0 = Math.floor(minX / cell);
  const z0 = Math.floor(minZ / cell);
  const cols = Math.floor(maxX / cell) - x0 + 1;
  const rows = Math.floor(maxZ / cell) - z0 + 1;
  const seen = new Uint8Array(cols * rows);
  const qx = new Int32Array(cols * rows);
  const qz = new Int32Array(cols * rows);
  let qs = 0;
  let qe = 0;
  const sx = Math.floor(start.x / cell);
  const sz = Math.floor(start.z / cell);
  const push = (x, z) => {
    if (x < x0 || z < z0 || x >= x0 + cols || z >= z0 + rows) return;
    const id = (z - z0) * cols + (x - x0);
    if (seen[id]) return;
    const wx = (x + 0.5) * cell;
    const wz = (z + 0.5) * cell;
    if (blocked(wx, wz, PLAYER_RADIUS, built.walls, y)) {
      seen[id] = 1;
      return;
    }
    seen[id] = 2;
    qx[qe] = x;
    qz[qe] = z;
    qe++;
  };
  push(sx, sz);
  let leaks = 0;
  while (qs < qe) {
    const x = qx[qs];
    const z = qz[qs];
    qs++;
    const wx = (x + 0.5) * cell;
    const wz = (z + 0.5) * cell;
    if (!insideZone(wx, wz, built.zones)) leaks++;
    push(x + 1, z);
    push(x - 1, z);
    push(x, z + 1);
    push(x, z - 1);
  }
  return { seen, cols, rows, x0, z0, cell, leaks };
}

function reachable(flooded, x, z) {
  const gx = Math.floor(x / flooded.cell);
  const gz = Math.floor(z / flooded.cell);
  if (gx < flooded.x0 || gz < flooded.z0) return false;
  const id = (gz - flooded.z0) * flooded.cols + (gx - flooded.x0);
  if (id < 0 || id >= flooded.seen.length) return false;
  return flooded.seen[id] === 2;
}

function checkParser() {
  const kami = '<p>折叠屏终于有点好玩的东西了！</p><p>传送门 <a href="https://kami.maxwase.eu/" target="_blank">https://kami.maxwase.eu/</a></p>';
  const tetra = "<p>经典。</p><!--more--><p>传送门 <a href=\"https://later.example/\">x</a></p>";
  const nbsp = '<p>介绍。</p><p>传送门&nbsp;<a href="https://www.freetetris.org/">https://www.freetetris.org/</a></p>';
  const ad = "<p>全球免费在线小游戏合集</p><p>传送门 榜一大哥位置</p>";
  const dead = '<p>介绍还在。</p><p>传送门 <del>http://www.jellyjumper.com/</del> 已挂</p>';
  assert(extractPortal(kami) === "https://kami.maxwase.eu/", "kami portal");
  assert(extractPortal(nbsp) === "https://www.freetetris.org/", "nbsp portal");
  assert(extractPortal(tetra) === "", "portal after more is ignored");
  assert(extractPortal(ad) === "", "ad slot has no portal");
  assert(extractPortal(dead) === "http://www.jellyjumper.com/", "struck portal is kept");
  const beard = '<p>介绍。</p><p>传送门&nbsp;<a href="http://www.beardsfrombelow.org/" target="_blank">http://www.beardsfrombelow.org/</a>&nbsp;<!--more--></p>';
  assert(extractPortal(beard) === "http://www.beardsfrombelow.org/", "org host ending in w stays");
  const worg = '<p>传送门 <a href="https://s.w.org/images/core/emoji/14/svg/1f600.svg">x</a></p>';
  assert(extractPortal(worg) === "", "w.org host stays blocked");
  const home = '<p>传送门 <a href="https://img.youquhome.com/a.webp">x</a></p>';
  assert(extractPortal(home) === "", "youquhome host stays blocked");
  const wpcom = '<p>传送门 <a href="https://mywp.com/">x</a></p>';
  assert(extractPortal(wpcom) === "https://mywp.com/", "host ending in wp.com stays");
  assert(markedDown(dead) === true, "已挂 is flagged");
  assert(markedDown(kami) === false, "live portal is not flagged");
  assert(extractBlurb(kami).includes("折叠屏"), "blurb keeps opening");
  assert(!extractBlurb(kami).includes("kami.maxwase"), "blurb drops portal url");
  const pic = '<p><img src="https://img.youquhome.com/uploads/2026/09/kami.webp" alt="kami"></p>';
  assert(extractImage(pic) === "https://img.youquhome.com/uploads/2026/09/kami.webp", "opening image");
  const junk = '<img src="https://s.w.org/images/core/emoji/14/svg/1f600.svg" width="20" height="20"><img src="https://img.youquhome.com/a.webp">';
  assert(extractImage(junk) === "https://img.youquhome.com/a.webp", "skip emoji");
  assert(extractImage('<img src="https://img.youquhome.com/uploads/2026/03/emojiparty.jpg">') === "https://img.youquhome.com/uploads/2026/03/emojiparty.jpg", "emoji in the filename stays");
  const late = "<p>无图</p><!--more--><img src=\"https://img.youquhome.com/later.webp\">";
  assert(extractImage(late) === "https://img.youquhome.com/later.webp", "image after more still counts");
  assert(usableFrameImage("https://img.youquhome.com/uploads/2026/09/kami.webp") === "https://img.youquhome.com/uploads/2026/09/kami.webp", "picture host is usable");
  assert(usableFrameImage("https://evil.example/a.webp") === "", "other hosts are not frame images");
  assert(usableFrameImage("http://img.youquhome.com/a.webp") === "", "picture url stays https");
  assert(usableFrameImage(FALLBACK_FRAME_IMAGE) === FALLBACK_FRAME_IMAGE, "fallback picture is usable");
  const wide = containRect(1000, 200, 370, 180);
  assert(Math.abs(wide.w - 370) < 1e-6 && wide.h < 180, "wide image fits inside the frame");
  assert(Math.abs(wide.w / wide.h - 5) < 1e-6, "wide image keeps its ratio");
  assert(Math.abs(wide.x) < 1e-6 && Math.abs(wide.y - (180 - wide.h) / 2) < 1e-6, "wide image stays centered");
  const tall = containRect(200, 1000, 370, 180);
  assert(Math.abs(tall.h - 180) < 1e-6 && tall.w < 370, "tall image fits inside the frame");
  assert(Math.abs(tall.w / tall.h - 0.2) < 1e-6, "tall image keeps its ratio");
  assert(Math.abs(tall.y) < 1e-6 && Math.abs(tall.x - (370 - tall.w) / 2) < 1e-6, "tall image stays centered");
  const shot = containRect(3.7, 1.8, FRAME_MAT.w, FRAME_MAT.h);
  assert(Math.abs(FRAME_MAT.w / FRAME_MAT.h - 3.7 / 1.8) < 1e-9, "picture core keeps the picture ratio");
  assert(Math.abs((FRAME.w - FRAME_MAT.w) / 2 - 0.06) < 1e-9, "left and right frame margin is 6cm");
  assert(Math.abs((FRAME.h - FRAME_MAT.h) / 2 - 0.06) < 1e-9, "top and bottom frame margin is 6cm");
  assert(Math.abs(shot.w - FRAME_MAT.w) < 1e-6 && Math.abs(shot.h - FRAME_MAT.h) < 1e-6, "picture-ratio image fills the core");
  const grid = atlasGrid(101, 4096);
  assert(grid.cols * grid.cellW <= 4096 && grid.rows * grid.cellH <= 4096, "atlas fits");
  assert(grid.cols * grid.rows >= 101, "atlas has a cell per picture");
  assert(Math.abs(grid.cellW / grid.cellH - FRAME_MAT.w / FRAME_MAT.h) < 1e-9, "atlas cell matches the picture");
  // 图集真正落地时按整数像素取整，取整后仍然要正好是画芯比例，否则 370×180 的图上下会露纸色。
  for (const count of [1, 62, 187, 400, 2480]) {
    const real = atlasGrid(count, 4096);
    const tag = "at " + count + " pictures";
    assert(Number.isInteger(real.cellW) && Number.isInteger(real.cellH), "atlas cell is whole pixels " + tag);
    assert(real.cols * real.cellW <= 4096 && real.rows * real.cellH <= 4096, "atlas fits " + tag);
    assert(real.cols * real.rows >= count, "atlas seats every picture " + tag);
    const filled = containRect(3.7, 1.8, real.cellW, real.cellH);
    assert(Math.abs(filled.w - real.cellW) < 1e-9 && Math.abs(filled.h - real.cellH) < 1e-9, "picture-ratio image fills the real cell " + tag);
  }
  checkPictureFacing();
}

// 图集左缘画在较小的 U。正反两面站在画前时，这一侧都要落在画面左边。
function checkPictureFacing() {
  const cell = cellUv(1, 0, 10, 11);
  assert(cell[2] > 0 && cell[3] > 0, "atlas cell keeps picture orientation");
  const mat = new THREE.MeshBasicMaterial();
  const drawnLeft = cell[0];
  const drawnRight = cell[0] + cell[2];
  const drawnBottom = cell[1];
  const drawnTop = cell[1] + cell[3];
  for (const nz of [1, -1]) {
    const frames = [{ x: 0, y: 1.5, z: -10, nx: 0, nz, siteIndex: 0, color: "#ffffff" }];
    const meshes = frameMeshes(frames, mat, mat);
    meshes.mat.updateMatrixWorld(true);
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 50);
    camera.position.set(0, 1.5, -10 + nz * 2);
    camera.lookAt(0, 1.5, -10);
    camera.updateMatrixWorld(true);
    const geo = meshes.mat.geometry;
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const inst = new THREE.Matrix4();
    meshes.mat.getMatrixAt(0, inst);
    let leftX = 0;
    let leftN = 0;
    let rightX = 0;
    let rightN = 0;
    let topY = 0;
    let topN = 0;
    let botY = 0;
    let botN = 0;
    for (let i = 0; i < pos.count; i++) {
      const world = new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(inst);
      const ndc = world.project(camera);
      const atlasU = cell[0] + uv.getX(i) * cell[2];
      const atlasV = cell[1] + uv.getY(i) * cell[3];
      if (Math.abs(atlasU - drawnLeft) < 1e-5) {
        leftX += ndc.x;
        leftN += 1;
      }
      if (Math.abs(atlasU - drawnRight) < 1e-5) {
        rightX += ndc.x;
        rightN += 1;
      }
      if (Math.abs(atlasV - drawnTop) < 1e-5) {
        topY += ndc.y;
        topN += 1;
      }
      if (Math.abs(atlasV - drawnBottom) < 1e-5) {
        botY += ndc.y;
        botN += 1;
      }
    }
    const face = nz < 0 ? "back" : "front";
    assert(leftN === 2 && rightN === 2 && leftX / leftN < rightX / rightN, `${face} picture is mirrored`);
    assert(topN === 2 && botN === 2 && topY / topN > botY / botN, `${face} picture is upside down`);
  }
}

function walkToDoor(walls) {
  let z = 15.5;
  for (let i = 0; i < 80; i++) {
    const next = movePlayer(0, z, 0, -0.35, PLAYER_RADIUS, walls);
    if (next.z === z) return z;
    z = next.z;
  }
  return z;
}

function checkDoors() {
  const closed = doorBoxes(0);
  const open = doorBoxes(1);
  const cz = (closed[0].minZ + closed[0].maxZ) / 2;
  assert(blocked(0, cz, PLAYER_RADIUS, closed), "closed doors block the middle");
  assert(!blocked(0, cz, PLAYER_RADIUS, open), "open doors leave the middle clear");
  assert(open[0].maxX < closed[0].minX + 0.05, "left leaf slides left");
  assert(open[1].minX > closed[1].maxX - 0.05, "right leaf slides right");
  const shut = walkToDoor(closed);
  assert(shut > 3.5 && shut < 6, `closed door stops outside, z=${shut}`);
  const passed = walkToDoor(open);
  assert(passed < 0, `open door lets the player in, z=${passed}`);
  // 感应半径按门板算，不用绝对坐标：门挪过一次，这三条就一起失效了。
  assert(doorWantsOpen(0, 15.5, false) === false, "spawn leaves the door shut");
  assert(doorWantsOpen(0, cz + 3, false) === true, "approach opens the door");
  assert(doorWantsOpen(0, cz + 5, true) === true, "door stays open a little past the sensor");
  assert(doorWantsOpen(0, cz + 5, false) === false, "sensor lets go and the door shuts");
  assert(doorWantsOpen(0, cz + 7, true) === false, "door shuts once the player is clear");
  const biased = new THREE.MeshBasicMaterial({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const rig = doorRig(biased, biased);
  rig.update(0);
  const shutX = (closed[0].minX + closed[0].maxX) / 2;
  const shutZ = (closed[0].minZ + closed[0].maxZ) / 2;
  assert(Math.abs(rig.leaves[0].position.x - shutX) < 1e-6, "left mesh matches the closed collider");
  assert(rig.leaves.every((leaf) => leaf.visible), "closed front door is drawn");
  rig.update(0.5);
  assert(rig.leaves.every((leaf) => leaf.visible && Math.abs(leaf.scale.x - 1) < 1e-6 && Math.abs(leaf.scale.z - 1) < 1e-6), "half-open front door stays whole");
  assert(rig.leaves.every((leaf) => Math.abs(leaf.position.z - shutZ) < 1e-6), "half-open front door stays in the slot");
  rig.update(1);
  const openX = (open[0].minX + open[0].maxX) / 2;
  const openRight = (open[1].minX + open[1].maxX) / 2;
  assert(Math.abs(rig.leaves[0].position.x - openX) < 1e-6, "left mesh matches the open collider");
  assert(Math.abs(rig.leaves[1].position.x - openRight) < 1e-6, "right mesh matches the open collider");
  assert(rig.leaves[0].position.x < shutX, "left mesh moves toward -X");
  assert(rig.leaves[1].position.x > 0, "right mesh moves toward +X");
  assert(rig.leaves.every((leaf) => leaf.visible && Math.abs(leaf.scale.x - 1) < 1e-6), "open front door stays visible");
  assert(Math.abs(open[0].maxX - closed[0].minX) < 1e-6, "open left leaf meets the left jamb");
  assert(Math.abs(open[1].minX - closed[1].maxX) < 1e-6, "open right leaf meets the right jamb");
  assert(Math.abs(open[0].maxX - open[0].minX - (closed[0].maxX - closed[0].minX)) < 1e-9, "open front door keeps its width");
  let frontMat = null;
  let frontClipped = false;
  rig.leaves[0].traverse((obj) => {
    if (!obj.material) return;
    if (!frontMat) frontMat = obj.material;
    if (obj.material.clippingPlanes && obj.material.clippingPlanes.length) frontClipped = true;
  });
  assert(frontMat && frontMat.polygonOffset === false, "open front door is not pulled through the wall");
  assert(!frontClipped, "open front door is not clipped away");
  const seam = closed[1].minX - closed[0].maxX;
  assert(seam > 0 && seam < 0.012, `closed door seam ${seam}`);

  const glass = new THREE.MeshBasicMaterial();
  const frame = new THREE.MeshBasicMaterial();
  const rigLift = liftRig(glass, frame, frame, frame, 1);
  const liftLeavesMesh = () => rigLift.root.children.filter((child) => child.userData.span);
  const shutLeaf = liftLeaves(0, 0)[0];
  const shutSlot = (shutLeaf.minX + shutLeaf.maxX) / 2;
  rigLift.update([0], 0);
  assert(liftLeavesMesh().every((leaf) => leaf.visible), "closed lift door is drawn");
  assert(Math.abs(liftLeavesMesh()[0].position.x - shutSlot) < 1e-4, "closed lift door sits in the slot");
  rigLift.update([0.5], 0);
  assert(Math.abs(liftLeavesMesh()[0].position.x - shutSlot) < 1e-4, "half-open lift door stays in the slot");
  assert(liftLeavesMesh().every((leaf) => leaf.visible), "half-open lift door is still drawn");
  rigLift.update([1], 0);
  const parked = liftLeavesMesh();
  assert(parked.length === 2 && parked.every((leaf) => leaf.visible), "open lift door stays visible");
  assert(parked.every((leaf) => Math.abs(leaf.position.x - shutSlot) < 1e-4), "open lift door stays in the slot");
  const zs = parked.map((leaf) => leaf.position.z).sort((a, b) => a - b);
  assert(zs[0] < LIFT.cz - 0.4 && zs[1] > LIFT.cz + 0.4, "open lift door slides aside");
  let doorMat = null;
  parked[0].traverse((obj) => {
    if (obj.material && doorMat == null) doorMat = obj.material;
  });
  assert(doorMat && doorMat.polygonOffset === false, "open lift door is not pulled through the front wall");
  const openingLo = LIFT.cz - LIFT.doorW / 2;
  const openingHi = LIFT.cz + LIFT.doorW / 2;
  const reach = parked.map((leaf) => {
    const half = leaf.userData.span * 0.5;
    return [leaf.position.z - half, leaf.position.z + half];
  });
  const leftEdge = Math.max(...reach.map((span) => span[1]).filter((z) => z <= LIFT.cz + 1e-4));
  const rightEdge = Math.min(...reach.map((span) => span[0]).filter((z) => z >= LIFT.cz - 1e-4));
  assert(Math.abs(leftEdge - openingLo) < 1e-4, "open lift door meets the left frame");
  assert(Math.abs(rightEdge - openingHi) < 1e-4, "open lift door meets the right frame");
  let clipped = false;
  parked[0].traverse((obj) => {
    if (obj.material && obj.material.clippingPlanes && obj.material.clippingPlanes.length) clipped = true;
  });
  assert(!clipped, "open lift door is not clipped away");
}

function checkMotion(built) {
  const camera = new THREE.PerspectiveCamera(68, 1, 0.1, 900);
  camera.rotation.order = "YXZ";
  camera.rotation.set(0, 0, 0);
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  planarBasis(camera, forward, right);
  closeTo(forward, 0, 0, -1, "default forward");
  closeTo(right, 1, 0, 0, "default right");
  camera.rotation.y = Math.PI / 2;
  planarBasis(camera, forward, right);
  closeTo(forward, -1, 0, 0, "yaw +90 forward");
  closeTo(right, 0, 0, -1, "yaw +90 right");

  camera.rotation.set(0, 0, 0);
  planarBasis(camera, forward, right);
  let moved = movePlayer(built.spawn.x, built.spawn.z, forward.x * 0.4, forward.z * 0.4, PLAYER_RADIUS, built.walls);
  assert(moved.z < built.spawn.z - 0.2 && Math.abs(moved.x - built.spawn.x) < 1e-6, "W from spawn walks toward -Z");

  let x = PLAZA.maxX - 1.6;
  let z = built.spawn.z;
  for (let i = 0; i < 40; i++) {
    const next = movePlayer(x, z, 0.5, 0, PLAYER_RADIUS, built.walls);
    x = next.x;
    z = next.z;
  }
  assert(x < PLAZA.maxX - PLAYER_RADIUS + 0.08, "east plaza wall stops the player");
  assert(z === built.spawn.z, "sliding on X keeps Z");

  x = built.spawn.x;
  z = built.spawn.z;
  for (let i = 0; i < 200 && z > 0.2; i++) {
    const next = movePlayer(x, z, 0, -0.35, PLAYER_RADIUS, built.walls);
    if (next.z === z) break;
    x = next.x;
    z = next.z;
  }
  assert(z < 1 && z > -1, "front door leads into the foyer");
  for (let i = 0; i < 12; i++) {
    const next = movePlayer(x, z, 0.35, 0, PLAYER_RADIUS, built.walls);
    if (next.x === x) break;
    x = next.x;
    z = next.z;
  }
  assert(x > 3 && x < 6, "foyer has room beside the aisle");
  for (let i = 0; i < 90; i++) {
    const next = movePlayer(x, z, 0, -0.35, PLAYER_RADIUS, built.walls);
    if (next.z === z) break;
    x = next.x;
    z = next.z;
  }
  assert(z < -8.8 && z > -10.2, "first wall stops the player after the foyer");

  const floor = new THREE.Object3D();
  floor.rotation.x = FLOOR_TILT;
  const floorNormal = new THREE.Vector3(0, 0, 1).applyQuaternion(floor.quaternion);
  assert(floorNormal.y > 0.9, "floor faces up");
  const ceil = new THREE.Object3D();
  ceil.rotation.x = CEIL_TILT;
  const ceilNormal = new THREE.Vector3(0, 0, 1).applyQuaternion(ceil.quaternion);
  assert(ceilNormal.y < -0.9, "ceiling faces down");
  assert(EYE > 1 && EYE < 3.2, "eye height is inside the room");
  assert(PLAYER_RADIUS > FRAME.d / 2 + 0.04 + 0.12, "eye stops before the frame clips the near plane");
}

function checkDay(built) {
  const roof = built.dress.find((item) => item.kind === "roof");
  const roofY = (roof.minY + roof.maxY) / 2;
  const noon = sunVector(findDay("noon"));
  const dawn = sunVector(findDay("dawn"));
  const dusk = sunVector(findDay("dusk"));
  assert(noon.z > 0.25 && noon.y > 0.75, "noon lights the south front from above");
  assert(dawn.x > 0.75 && dawn.y < 0.45 && dawn.y > 0.05, "dawn is a low eastern sun");
  assert(dusk.x < -0.75 && dusk.y < 0.4 && dusk.y > 0.05, "dusk is a low western sun");
  const frontZ = PLAZA.minZ;
  assert(groundShadow(built.spawn.x, built.spawn.z, noon, roof, roofY, frontZ) < 0.15, "noon spawn stays in the sun");
  assert(groundShadow(built.spawn.x, built.spawn.z, dawn, roof, roofY, frontZ) < 0.15, "dawn spawn stays in the sun");
  assert(groundShadow(0, 8, dusk, roof, roofY, frontZ) > 0.5, "dusk shadow reaches the ground in front of the hall");
  assert(groundShadow(0, frontZ + 0.3, noon, roof, roofY, frontZ) === 0, "the facade apron stays unshaded");
  assert(groundShadow(1.4, frontZ + 1.1, sunVector(findDay("afternoon")), roof, roofY, frontZ) === 0, "the viewing deck near the hall stays unshaded");
  let west = 0;
  for (let z = -20; z <= 16; z += 2) {
    if (groundShadow(-30, z, dawn, roof, roofY, frontZ) > 0.5) west++;
  }
  assert(west > 2, "dawn shadow falls west of the hall");
  let east = 0;
  for (let z = -16; z <= 2; z += 2) {
    if (groundShadow(28, z, dusk, roof, roofY, frontZ) > 0.5) east++;
  }
  assert(east > 2, "dusk shadow reaches the east side");
  assert(built.openings.length === 6, `sun openings ${built.openings.length}`);
  assert(!built.openings.some((opening) => opening.nx < 0 && opening.maxZ > -2), "light slit between the lift and the door");
  const limits = {
    minX: built.interior.minX + 0.15,
    maxX: built.interior.maxX - 0.15,
    minZ: built.interior.minZ + 0.15,
    maxZ: built.interior.maxZ - 0.15,
  };
  const quads = openingQuads(built.openings, dawn, limits, 1);
  for (let i = 0; i < quads.length; i++) {
    const quad = quads[i];
    if (!quad) continue;
    for (let k = 0; k < quad.pts.length; k++) {
      const point = quad.pts[k];
      assert(point[0] <= limits.maxX + 1e-6 && point[0] >= limits.minX - 1e-6, "streak stays inside x");
      assert(point[1] <= limits.maxZ + 1e-6 && point[1] >= limits.minZ - 1e-6, "streak stays inside z");
    }
  }
  const lamps = floorLamps(built.cones.concat(built.leds, built.sconces), STORY, WALL_H - 0.032);
  assert(lamps[0] && lamps[0].length >= 4, "ground floor has its own ceiling lamps");
  for (let i = 0; i < lamps.length; i++) {
    if (!lamps[i]) continue;
    assert(lamps[i].length <= 13, "lamp row fits one texture line");
  }
  const oneSpot = lampAt([[{ x: 0, y: 5.02, z: 0, kind: 1 }]], 0, 0.08, 0, 0, 1, 0, STORY);
  assert(oneSpot > 0.8 && oneSpot < 0.9, `spotlight is a step brighter but not blown out ${oneSpot.toFixed(3)}`);
  const oneLed = [[{ x: 0, y: 3, z: 0, kind: 0.8 }]];
  const ledFloor = lampAt(oneLed, 0, 0.2, 0, 0, 1, 0, STORY);
  const ledWall = lampAt(oneLed, 1.4, 2.2, 0, -1, 0, 0, STORY);
  assert(ledFloor > 0.62 && ledFloor < 0.86, `ceiling light is softer ${ledFloor.toFixed(3)}`);
  assert(ledWall > 0.58 && ledWall < ledFloor + 0.12, `ceiling light still reaches a nearby wall ${ledWall.toFixed(3)}`);
  const oneSconce = [[{ x: 0, y: 2.15, z: 0, kind: 0.6 }]];
  const sconceWall = lampAt(oneSconce, 0.25, 2.15, 0.08, 0, 0, -1, STORY);
  const sconceFar = lampAt(oneSconce, 3.2, 2.15, 0.08, 0, 0, -1, STORY);
  const sconceFloor = lampAt(oneSconce, 0, 0.1, -1.05, 0, 1, 0, STORY);
  assert(sconceWall > sconceFar + 0.12, "wall lamp washes the wall beside it");
  assert(sconceFloor > sconceFar, "wall lamp lights the floor in front");
  let bright = 0;
  let dim = 10;
  for (let x = -14; x <= 14; x += 2) {
    for (let z = -20; z <= 2; z += 2) {
      const shade = lampAt(lamps, x, 0.08, z, 0, 1, 0, STORY);
      if (shade > bright) bright = shade;
      if (shade < dim) dim = shade;
    }
  }
  assert(bright > dim + 0.08, "ceiling lamps brighten the floor under them");
  const lamp = lamps[0][0];
  const litFace = lampAt(lamps, lamp.x, lamp.y - 2.4, lamp.z, 0, 1, 0, STORY);
  const darkFace = lampAt(lamps, lamp.x, lamp.y - 2.4, lamp.z, 0, -1, 0, STORY);
  assert(litFace > darkFace + 0.05, "ceiling lamps light upward faces more than downward ones");
  const tree = { x: 12, z: 14, y: 0.04, rx: 1.2, rz: 1.2, h: 3.4 };
  assert(dropShadowPose(tree, dawn).x < tree.x, "dawn shadow falls west");
  assert(dropShadowPose(tree, dusk).x > tree.x, "dusk shadow falls east");
  const parked = dropShadowPose({ x: 3, z: -2, y: 5.4, rx: 0.4, rz: 0.4, h: 0.8 }, null);
  assert(parked.x === 3 && parked.z === -2 && parked.yaw === 0, "indoor shadow sits under the object");
  const local = bodyShadowLocal(0, -1.2, 0);
  assert(Math.abs(local[0]) < 1e-6 && local[1] < -1, "a south sun puts the body shadow to the north");
  for (const name of ["清晨", "正午", "黄昏"]) {
    const quadsAt = openingQuads(built.openings, sunVector(findDay(name)), limits, 1);
    for (let i = 0; i < quadsAt.length; i++) {
      const opening = built.openings[i];
      const door = opening.nz > 0 && opening.minY < 0.05 && opening.maxX < 3 && opening.minX > -3;
      assert(!(door && quadsAt[i]), `${name} door does not leak onto the foyer floor`);
      const quad = quadsAt[i];
      if (!quad) continue;
      for (let k = 0; k < quad.pts.length; k++) {
        const point = quad.pts[k];
        assert(!(point[0] < limits.minX + 0.45 && point[1] > limits.maxZ - 0.45), `${name} light is pinned in the foyer corner`);
      }
    }
  }
  assert(DAYS.map((day) => day.name).join(",") === "清晨,上午,正午,午后,黄昏,夜晚", "day names");
}

function boxesOverlap(a, b) {
  const aBase = a.base || 0;
  const bBase = b.base || 0;
  const aTop = aBase + (a.h == null ? WALL_H : a.h);
  const bTop = bBase + (b.h == null ? WALL_H : b.h);
  if (aTop <= bBase + 1e-4 || bTop <= aBase + 1e-4) return false;
  return a.minX < b.maxX - 1e-4 && a.maxX > b.minX + 1e-4 && a.minZ < b.maxZ - 1e-4 && a.maxZ > b.minZ + 1e-4;
}

function checkFrontPocket(built, label) {
  const walls = built.stone.concat(built.white, built.liners, built.corners, built.blocks);
  const floors = [0];
  if (built.floors > 1) floors.push(1);
  for (let n = 0; n < floors.length; n++) {
    const floor = floors[n];
    for (let t = 0; t <= 10; t++) {
      const leaves = doorBoxes(t / 10, floor);
      for (let i = 0; i < leaves.length; i++) {
        let hit = false;
        for (let w = 0; w < walls.length; w++) {
          if (boxesOverlap(walls[w], leaves[i])) hit = true;
        }
        assert(!hit, `${label} front door floor ${floor} t=${t / 10} leaf ${i} clips a wall`);
      }
    }
  }
  const parked = doorBoxes(1, 0);
  for (let i = 0; i < parked.length; i++) {
    const leaf = parked[i];
    const covers = (wall, side) => {
      if ((wall.base || 0) > 0.02) return false;
      if (wall.minX > leaf.minX + 0.02 || wall.maxX < leaf.maxX - 0.02) return false;
      const depth = wall.maxZ - wall.minZ;
      if (depth <= 0.04) return false;
      if (side === "in") return wall.maxZ <= leaf.minZ + 1e-4 && leaf.minZ - wall.maxZ < 0.03;
      return wall.minZ >= leaf.maxZ - 1e-4 && wall.minZ - leaf.maxZ < 0.03;
    };
    const back = built.stone.filter((wall) => covers(wall, "in"));
    const front = built.stone.filter((wall) => covers(wall, "out"));
    assert(back.length === 1 && front.length === 1, `${label} front door side ${i} is not a double wall (${back.length}/${front.length})`);
    const plug = built.stone.some((wall) => {
      const base = wall.base || 0;
      const depth = wall.maxZ - wall.minZ;
      return base > leaf.h && base < leaf.h + 0.02
        && wall.minX <= leaf.minX + 0.001 && wall.maxX >= leaf.maxX - 0.001
        && wall.minZ < leaf.maxZ && wall.maxZ > leaf.minZ
        && depth > 0.04 && depth < (leaf.maxZ - leaf.minZ) + 0.05;
    });
    assert(plug, `${label} front door pocket stays open above the leaf`);
  }
}

function checkBuild(sites, label) {
  const built = buildMuseum(sites);
  const cats = new Set(HALLS.map((hall) => hall.cat));
  const rank = new Map(HALLS.map((hall, index) => [hall.cat, index]));
  let want = 0;
  for (let i = 0; i < sites.length; i++) if (cats.has(sites[i].cat)) want++;
  assert(built.frames.length === want, `${label} frame count ${built.frames.length} != ${want}`);
  let prevRank = -1;
  let prevIndex = -1;
  let prev = null;
  let backA = 0;
  let backB = 0;
  const onFloor = new Map();
  for (let i = 0; i < built.frames.length; i++) {
    const frame = built.frames[i];
    const cat = sites[frame.siteIndex].cat;
    const place = rank.get(cat);
    assert(place != null && place >= prevRank, `${label} frames left the category order`);
    if (place === prevRank) assert(frame.siteIndex > prevIndex, `${label} frames left the date order`);
    prevRank = place;
    prevIndex = frame.siteIndex;
    prev = frame;
    onFloor.set(frame.floor, (onFloor.get(frame.floor) || 0) + 1);
    if (frame.floor === 0 && frame.nz < 0 && frame.z < -9.6 && frame.z > -11.2) backA++;
    if (frame.floor === 0 && frame.nz < 0 && frame.z < -21.6 && frame.z > -23.2) backB++;
  }
  const floorCounts = Array.from(onFloor.entries()).sort((a, b) => a[0] - b[0]);
  const full = floorCounts.length ? floorCounts[0][1] : 0;
  if (floorCounts.length > 1) {
    for (let i = 0; i < floorCounts.length - 1; i++) {
      assert(floorCounts[i][1] === full, `${label} floor ${floorCounts[i][0]} left space ${floorCounts[i][1]} != ${full}`);
    }
    assert(floorCounts[floorCounts.length - 1][1] <= full, `${label} top floor overfilled`);
  }
  prev = null;
  for (let i = 0; i < built.frames.length; i++) {
    const frame = built.frames[i];
    const place = rank.get(sites[frame.siteIndex].cat);
    if (prev && place > rank.get(sites[prev.siteIndex].cat) && frame.floor !== prev.floor) {
      assert((onFloor.get(prev.floor) || 0) === full, `${label} category opened a new floor with room left`);
    }
    prev = frame;
  }
  if (full > 100) {
    assert(backA >= 18 && backB >= 18, `${label} middle walls are missing back frames`);
    for (const [floor, count] of onFloor) {
      if (count !== full) continue;
      let northN = 0;
      let northMin = Infinity;
      let northMax = -Infinity;
      for (let i = 0; i < built.frames.length; i++) {
        const frame = built.frames[i];
        if (frame.floor !== floor || frame.nz <= 0 || frame.z >= -32) continue;
        northN++;
        if (frame.x < northMin) northMin = frame.x;
        if (frame.x > northMax) northMax = frame.x;
      }
      assert(northN === 42 && northMin < -13.5 && northMin > -15.2 && northMax > 13.5 && northMax < 15.2, `${label} floor ${floor} north wall side margin ${northMin}..${northMax} n=${northN}`);
    }
  }
  assert(Math.abs(FRAME_MAT.w / FRAME_MAT.h - 3.7 / 1.8) < 1e-9, `${label} picture core ratio`);
  assert(Math.abs((FRAME.w - FRAME_MAT.w) / 2 - 0.06) < 1e-9 && Math.abs((FRAME.h - FRAME_MAT.h) / 2 - 0.06) < 1e-9, `${label} frame margin`);
  const rows = new Map();
  for (let i = 0; i < built.frames.length; i++) {
    const frame = built.frames[i];
    const rel = (frame.y - frame.floor * STORY).toFixed(3);
    if (!rows.has(frame.floor)) rows.set(frame.floor, new Set());
    rows.get(frame.floor).add(rel);
  }
  for (const [floor, set] of rows) {
    assert(set.size >= 1 && set.size <= 3, `${label} floor ${floor} frame rows ${set.size}`);
    if ((onFloor.get(floor) || 0) === full && full > 40) assert(set.size === 3, `${label} full floor ${floor} rows ${set.size}`);
  }
  assert(!built.dress.some((item) => item.kind === "wash"), `${label} frames hang on the bare wall`);
  assert(!blocked(built.spawn.x, built.spawn.z, PLAYER_RADIUS, built.walls), `${label} spawn is inside a wall`);
  assert(hallBlend(built.spawn.x, built.spawn.z, built.interior) === 0, `${label} plaza is quiet`);
  const midZ = (built.interior.minZ + built.interior.maxZ) / 2;
  assert(hallBlend(0, midZ, built.interior) === 1, `${label} hall is in the music`);
  assert(hallBlend(LIFT.cx, LIFT.cz, built.interior) === 1, `${label} cab keeps the music`);
  assert(hallBlend(0, built.interior.maxZ + 3, built.interior) === 0, `${label} deck is quiet`);
  const lip = hallBlend(0, built.interior.maxZ + 0.15, built.interior);
  assert(lip > 0.05 && lip < 0.45, `${label} doorway eases the music in, got ${lip}`);
  assert(hallBlend(built.interior.minX - 4, midZ, built.interior) === 0, `${label} west yard is quiet`);
  let doorInner = null;
  for (let i = 0; i < built.stone.length; i++) {
    const wall = built.stone[i];
    if (wall.minZ > 2 && wall.maxZ < 6 && wall.maxX < 0 && wall.minX < -10) doorInner = wall.minZ;
  }
  let firstNear = -Infinity;
  for (let i = 0; i < built.white.length; i++) {
    const wall = built.white[i];
    if (wall.maxX - wall.minX < 8 || wall.maxZ >= doorInner || wall.maxZ <= firstNear) continue;
    firstNear = wall.maxZ;
  }
  const foyerGap = doorInner - firstNear;
  assert(Math.abs(foyerGap - 13.8) < 0.05, `${label} foyer gap ${foyerGap}`);
  if (label === "fixture") checkDoors();
  checkFrontPocket(built, label);

  const scene = new THREE.Scene();
  const borderMat = new THREE.MeshLambertMaterial();
  const matMat = new THREE.MeshLambertMaterial();
  const meshes = frameMeshes(built.frames, borderMat, matMat);
  scene.add(meshes.mat);
  meshes.mat.updateMatrixWorld(true);
  const raycaster = new THREE.Raycaster();
  const samples = [0, Math.floor(built.frames.length / 2), built.frames.length - 1];
  for (let s = 0; s < samples.length; s++) {
    const index = samples[s];
    const frame = built.frames[index];
    const origin = new THREE.Vector3(frame.x, frame.y, frame.z + frame.nz * 0.55);
    const dir = new THREE.Vector3(0, 0, -frame.nz);
    raycaster.set(origin, dir);
    const hits = raycaster.intersectObject(meshes.mat, false);
    assert(hits.length > 0 && hits[0].instanceId === index, `${label} raycast frame ${index}`);
    const foot = frame.y - 1;
    const into = blocked(frame.x, frame.z - frame.nz * 0.2, 0.02, built.walls, foot);
    const approachZ = frame.z + frame.nz * 0.75;
    const approachFree = !blocked(frame.x, approachZ, PLAYER_RADIUS, built.walls, foot);
    assert(into, `${label} frame ${index} is not mounted on a wall`);
    assert(approachFree, `${label} frame ${index} approach is blocked`);
    const skins = built.white.concat(built.stone, built.liners);
    const back = frame.z - frame.nz * (FRAME.d / 2);
    let faceGap = Infinity;
    for (let w = 0; w < skins.length; w++) {
      const wall = skins[w];
      if (frame.x < wall.minX + 0.02 || frame.x > wall.maxX - 0.02) continue;
      if (wall.maxZ - wall.minZ > 0.85) continue;
      const face = frame.nz > 0 ? wall.maxZ : wall.minZ;
      const gap = frame.nz > 0 ? back - face : face - back;
      if (gap < -0.002) continue;
      if (gap < faceGap) faceGap = gap;
    }
    assert(faceGap <= FRAME_WALL_GAP + 0.004 && faceGap > 0.004, `${label} frame ${index} stands off the wall by ${faceGap}`);
  }

  let minGap = Infinity;
  for (let i = 0; i < built.frames.length; i++) {
    const a = built.frames[i];
    for (let j = i + 1; j < Math.min(built.frames.length, i + 20); j++) {
      const b = built.frames[j];
      if (a.nz !== b.nz || Math.abs(a.z - b.z) > 0.2) continue;
      const gap = Math.abs(a.x - b.x);
      if (gap > 0 && gap < minGap) minGap = gap;
    }
  }
  assert(minGap > FRAME.w * 0.92, `${label} frames overlap ${minGap.toFixed(3)}`);

  for (let i = 0; i < built.plants.length; i++) {
    const plant = built.plants[i];
    assert(!blocked(plant.x, plant.z, 0.05, built.walls, plant.y || 0), `${label} plant ${i} inside a wall`);
  }

  const level = floorAndCeiling(
    built.bounds,
    new THREE.MeshLambertMaterial(),
    new THREE.MeshLambertMaterial(),
    built.interior,
    new THREE.MeshLambertMaterial(),
  );
  scene.add(level.floor);
  if (level.ceil) scene.add(level.ceil);
  scene.add(wallMesh(built.walls, new THREE.MeshLambertMaterial()));
  level.floor.updateMatrixWorld(true);
  const floorNormal = new THREE.Vector3(0, 0, 1).applyQuaternion(level.floor.quaternion);
  assert(floorNormal.y > 0.9, `${label} built floor faces up`);

  // 一楼保留三盆旧盆栽（数字 kind 0/1/2）；二楼起每层只在楼梯角放一盆四款低面数植栽之一（字符串 kind）。
  const lobbyKinds = new Set();
  const galleryByFloor = new Map();
  let legacyOutsideLobby = 0;
  for (let i = 0; i < built.plants.length; i++) {
    const plant = built.plants[i];
    if (plant.floor === 0) {
      assert(Number.isInteger(plant.kind), `${label} lobby plant ${i} lost its legacy kind`);
      lobbyKinds.add(plant.kind);
      continue;
    }
    if (typeof plant.kind !== "string") legacyOutsideLobby++;
    else galleryByFloor.set(plant.floor, (galleryByFloor.get(plant.floor) || []).concat(plant.kind));
  }
  assert(built.plants.length === built.floors + 2, `${label} plants ${built.plants.length} != lobby 3 + one per upper floor`);
  assert(lobbyKinds.size === 3, `${label} lobby plants repeat a kind`);
  assert(legacyOutsideLobby === 0, `${label} upper floors still contain ${legacyOutsideLobby} legacy plants`);
  assert(galleryByFloor.size === Math.max(0, built.floors - 1), `${label} upper floors with a gallery plant ${galleryByFloor.size}`);
  const allGalleryKinds = new Set();
  const plantCounts = {};
  for (let floor = 1; floor < built.floors; floor++) {
    const at = galleryByFloor.get(floor) || [];
    assert(at.length === 1, `${label} floor ${floor + 1} has ${at.length} stair-corner plants`);
    assert(GALLERY_PLANT_KINDS.includes(at[0]), `${label} floor ${floor + 1} has unknown gallery plant ${at[0]}`);
    assert(galleryByFloor.get(floor - 1) == null || floor === 1 || galleryByFloor.get(floor - 1)[0] !== at[0], `${label} floors ${floor} and ${floor + 1} repeat a plant`);
    allGalleryKinds.add(at[0]);
    plantCounts[at[0]] = (plantCounts[at[0]] || 0) + 1;
  }
  if (built.floors > 1) {
    const corner = built.plants.filter((plant) => plant.floor >= 1);
    assert(corner.every((plant) => plant.x > 12 && Math.abs(plant.z - 0.2) < 1e-9 && Math.abs(plant.y - plant.floor * STORY) < 1e-9), `${label} gallery plant left the stair corner`);
    assert(allGalleryKinds.size === GALLERY_PLANT_KINDS.length, `${label} shuffled gallery plants use ${allGalleryKinds.size} of ${GALLERY_PLANT_KINDS.length} kinds`);
    assert(Math.max(...Object.values(plantCounts)) - Math.min(...Object.values(plantCounts)) <= 1, `${label} gallery plant shuffle is lopsided ${JSON.stringify(plantCounts)}`);
  }
  assert(built.yard && built.yard.filter((item) => item.kind === "tree").length >= 12, `${label} plaza trees`);
  assert(built.yard.every((item) => Math.abs(item.x) > 6 || item.z > 12), `${label} plaza dress blocks the door`);
  const liftFace = LIFT.xDoor + 0.12;
  const liftInner = LIFT.xRear + WALL_T;
  const cheeks = built.white.filter((wall) => wall.minX < liftInner + 0.001 && wall.minX > liftInner - 0.04 && Math.abs(wall.maxX - liftFace) < 1e-6 && wall.maxX - wall.minX > 2);
  assert(cheeks.length === 2, `${label} lift cheeks ${cheeks.length}`);
  const jambLeaf = liftLeaves(0, 0)[0];
  const jambSkinX = jambLeaf.maxX + 0.004;
  const jambSkins = built.white.filter((wall) => Math.abs(wall.minX - jambSkinX) < 1e-4 && Math.abs(wall.maxX - liftFace) < 1e-4 && wall.maxZ - wall.minZ > 0.5 && !(wall.base > 0));
  assert(jambSkins.length === 2, `${label} lift front wall ${jambSkins.length}`);
  assert(LIFT.capacity === 10 && LIFT.carW >= 3.4 && LIFT.carD >= 2.4 && Math.abs(LIFT.doorW - 1.8) < 0.02 && LIFT.winW > LIFT.doorW + 0.3 && LIFT.cabH >= 3.9 && LIFT.cabH < WALL_H - 0.6, `${label} lift is not the widened 10-person car`);
  assert(LIFT.cz < -1 && LIFT.cz > -6, `${label} lift is not mid-lobby ${LIFT.cz}`);
  assert(blocked(LIFT.xDoor, LIFT.z0 - 0.08, 0.05, built.walls, 0), `${label} lift side is open`);
  assert(blocked(LIFT.xDoor, LIFT.z0 - 0.08, 0.05, built.walls, STORY), `${label} lift side stops at the ground`);
  assert(!blocked(LIFT.xDoor + 0.35, LIFT.cz, 0.05, built.walls, 0), `${label} lift door is a solid wall`);
  assert(blocked(LIFT.xRear - 0.02, LIFT.cz, 0.05, built.walls, STORY), `${label} lift rear glass can be walked through`);
  const shutDoor = liftLeaves(0, 1);
  const openDoor = liftLeaves(1, 1);
  assert(shutDoor.length === 2, `${label} lift has a second door`);
  assert(blocked(LIFT.xDoor, LIFT.cz, 0.05, shutDoor, STORY), `${label} closed front door can be walked through`);
  assert(!blocked(LIFT.xDoor, LIFT.cz, 0.05, openDoor, STORY), `${label} open front door stays shut`);
  assert(built.dress.some((item) => item.kind === "glass" && item.minX < LIFT.xRear + 0.08 && item.maxX > LIFT.xRear - 0.08 && item.minY < STORY + 1 && item.maxY > STORY + 2.2 && item.maxZ - item.minZ > LIFT.doorW + 0.2), `${label} rear wall is not glass`);
  assert(groundAt(LIFT.xRear - 0.6, LIFT.cz, STORY, built.floors) == null, `${label} rear balcony is still there`);
  if (built.floors > 1) {
    const stair = built.stair;
    const zMid = (stair.f1z0 + stair.f1z1) / 2;
    const xMid = (stair.f2x0 + stair.f2x1) / 2;
    assert(stair.f1x0 > 6, `${label} stair mouth is too close to the door ${stair.f1x0}`);
    assert(stair.f1x1 - stair.f1x0 > 4 && stair.f1z1 - stair.f1z0 > 2.4, `${label} stair is still narrow`);
    const yStart = groundAt(stair.f1x0 + 0.2, zMid, 0.05, built.floors);
    const yClimb = groundAt((stair.f1x0 + stair.f1x1) / 2, zMid, stair.half * 0.6, built.floors);
    const yLand = groundAt((stair.landX0 + stair.landX1) / 2, (stair.landZ0 + stair.landZ1) / 2, stair.half, built.floors);
    const yBack = groundAt(xMid, (stair.f2z0 + stair.f2z1) / 2, stair.half + 0.4, built.floors);
    const yTop = groundAt(xMid, stair.f2z0 + 0.2, STORY - 0.05, built.floors);
    assert(Math.abs(yStart) < 0.25, `${label} stair does not start on the ground ${yStart}`);
    assert(yClimb > yStart + 0.7, `${label} first flight does not rise east ${yClimb}`);
    assert(Math.abs(yLand - stair.half) < 0.25, `${label} stair has no corner landing ${yLand}`);
    assert(yBack > yLand + 0.4 && yTop > yBack, `${label} second flight does not rise north`);
    assert(Math.abs(yTop - STORY) < 0.25, `${label} stair does not arrive on the next floor ${yTop}`);
    let x = xMid;
    let z = stair.f2z0 + 0.25;
    let left = false;
    for (let i = 0; i < 8; i++) {
      const next = movePlayer(x, z, 0, -0.28, PLAYER_RADIUS, built.walls, STORY);
      if (next.z < z - 0.05) left = true;
      x = next.x;
      z = next.z;
    }
    assert(left && Math.abs(groundAt(x, z, STORY, built.floors) - STORY) < 0.08, `${label} stair sticks at floor 2`);
    if (built.floors > 2) {
      const yUpper = groundAt(stair.f1x0 + 0.25, zMid, STORY + 0.05, built.floors);
      const yThird = groundAt(xMid, stair.f2z0 + 0.2, STORY * 2 - 0.05, built.floors);
      assert(Math.abs(yUpper - STORY) < 0.25, `${label} floor 2 has no onward stair ${yUpper}`);
      assert(Math.abs(yThird - STORY * 2) < 0.25, `${label} stair does not reach floor 3 ${yThird}`);
      x = xMid;
      z = stair.f2z0 + 0.25;
      left = false;
      for (let i = 0; i < 8; i++) {
        const next = movePlayer(x, z, 0, -0.28, PLAYER_RADIUS, built.walls, STORY * 2);
        if (next.z < z - 0.05) left = true;
        x = next.x;
        z = next.z;
      }
      assert(left, `${label} stair sticks at floor 3`);
    }
    assert(built.dress.some((item) => item.kind === "wood"), `${label} stair has no wood rail`);
    const landX = (stair.landX0 + stair.landX1) / 2;
    const landZ = (stair.landZ0 + stair.landZ1) / 2;
    assert(built.slabs.some((slab) => slab.maxY < 0.08 && slab.minX <= landX && slab.maxX >= landX && slab.minZ <= landZ && slab.maxZ >= landZ), `${label} ground under the stair is missing`);
    assert(built.white.some((wall) => wall.minX < -1 && wall.maxX > 1 && wall.base > 2.4 && wall.base < 3.2 && wall.minZ > 3.5 && wall.minZ < 4.05), `${label} inside of the door head is not white`);
    assert(built.dress.some((item) => item.kind === "glass" && item.minY > STORY && item.minY < STORY + 0.2 && item.minX > 12), `${label} floor 2 stair corner has no glass rail`);
    assert(built.dress.some((item) => item.kind === "glass" && item.minY > STORY && item.minY < STORY + 0.2 && item.maxX > 14 && item.maxX < 17 && item.minZ < -3), `${label} corner glass stops short of the stair mouth`);
    assert(built.signs.some((sign) => sign.text === "1F" && sign.x > LIFT.xDoor), `${label} lift door has no floor mark`);
    const facadeTitle = built.signs.find((sign) => sign.text === "趣站博物馆");
    const facadeEntry = built.signs.find((sign) => sign.text === "入口");
    assert(facadeTitle && facadeEntry && facadeEntry.y < facadeTitle.y, `${label} facade title and entry are out of order`);
    assert(built.plants.some((plant) => plant.floor === 1 && plant.x > 12), `${label} floor 2 stair corner has no plant`);
    assert(built.handrails.some((rail) => rail.y0 > STORY + 0.5 && rail.y0 < STORY + 1.4 && rail.x0 > 12), `${label} floor 2 stair corner has no wood rail`);
    const steps = built.dress.filter((item) => item.kind === "step");
    assert(steps.length > 0 && steps.every((item) => item.maxY - item.minY < 0.1), `${label} stair treads are solid`);
    const deck = built.deck;
    const onDeck = groundAt(0, deck.z + 2.2, STORY, built.floors);
    const outer = groundAt(0, deck.z + deck.r - 0.6, STORY, built.floors);
    assert(onDeck != null && Math.abs(onDeck - STORY) < 0.05, `${label} upper door has no deck ${onDeck}`);
    assert(outer != null && Math.abs(outer - STORY) < 0.05, `${label} semicircle deck is missing ${outer}`);
    assert(groundAt(0, deck.z + deck.r + 1.4, STORY, built.floors) == null, `${label} viewing deck has no edge`);
    assert(groundAt(-7.5, 6.5, STORY, built.floors) == null, `${label} viewing deck reaches the side`);
    assert(blocked(0, deck.z + deck.r, 0.2, built.walls, STORY), `${label} viewing rail does not stop the player`);
    assert(!blocked(0, deck.z - 1.1, 0.2, built.walls, STORY), `${label} viewing rail blocks the foyer`);
    assert(built.lobes.length === built.floors - 1, `${label} lobes ${built.lobes.length}`);
  }

  const flooded = flood(built);
  assert(flooded.leaks === 0, `${label} walkable leak cells ${flooded.leaks}`);
  let missed = 0;
  for (let i = 0; i < built.frames.length; i += 7) {
    const frame = built.frames[i];
    if (frame.floor !== 0) continue;
    if (!reachable(flooded, frame.x, frame.z + frame.nz * 0.75)) missed++;
  }
  assert(missed === 0, `${label} unreachable frames ${missed}`);
  if (built.floors > 1) {
    const up = flood(built, STORY, { x: 0, z: 0 });
    assert(up.leaks === 0, `${label} upper leak cells ${up.leaks}`);
    assert(reachable(up, 0, 6.5), `${label} upper deck is cut off`);
    assert(!reachable(up, 0, 16), `${label} upper floor walks onto the plaza air`);
    let upperMiss = 0;
    for (let i = 0; i < built.frames.length; i += 11) {
      const frame = built.frames[i];
      if (frame.floor !== 1) continue;
      if (!reachable(up, frame.x, frame.z + frame.nz * 0.75)) upperMiss++;
    }
    assert(upperMiss === 0, `${label} unreachable upper frames ${upperMiss}`);
  }
  checkMotion(built);
  if (label === "fixture") {
    checkDay(built);
    checkDress(built);
  }
  return built;
}

function checkDress(built) {
  const beams = built.dress.filter((item) => item.kind === "beam");
  assert(beams.length > 0, "ceiling beams");
  for (let i = 0; i < beams.length; i++) {
    const beam = beams[i];
    const floor = Math.round((beam.maxY - WALL_H) / STORY);
    const soffit = floor * STORY + WALL_H - 0.06;
    assert(beam.maxY > soffit && beam.maxY < soffit + 0.04, "beam stays against the ceiling");
  }
  const lamp = spotFixtureTop(0);
  assert(lamp > WALL_H - 0.06 && lamp < WALL_H - 0.02, "spotlight sits against the ceiling");
  assert(Math.abs(spotFixtureTop(STORY) - (STORY + lamp)) < 1e-6, "upper spotlight follows its ceiling");
  const north = built.cones.filter((item) => Math.round((item.y || 0) / STORY) === 0 && item.z < -25);
  assert(north.length === 2, `north wall spotlights ${north.length}`);
  north.sort((a, b) => a.x - b.x);
  const northSpan = north[1].x - north[0].x;
  assert(Math.abs(northSpan - 12) < 0.15, `north spotlights are a third of the wall apart ${northSpan.toFixed(2)}`);
  assert(Math.abs((north[0].x + north[1].x) / 2) < 0.5, "north spotlights stay centered");
  assert(Math.abs(north[0].z - north[1].z) < 0.01, "north spotlights share a line");
  assert(north[0].x > -18 * 0.5 && north[1].x < 18 * 0.5, "north spotlights moved inward");
  assert(built.leds.length === 0, "ceiling discs are not hung");
  const tableLamps = built.sconces.filter((item) => item.place === "table");
  const stairLamps = built.sconces.filter((item) => item.place === "stair");
  assert(tableLamps.length === built.floors, "each floor has a wall lamp by the table");
  assert(stairLamps.length === Math.max(0, built.floors - 1), "top floor does not hang a second stair lamp");
  const table = built.tables[0];
  const sconce = tableLamps[0];
  assert(Math.abs(sconce.x - table.x) < 0.3, "wall lamp lines up with the table");
  assert(sconce.z > table.z && sconce.z < table.z + 1.4, "wall lamp is on the wall beside the table");
  assert(Math.abs(sconce.lift - 2.96) < 0.02, "table lamp moved up half a meter");
  const stairLamp = stairLamps[0];
  const turnX = (built.stair.landX0 + built.stair.landX1) / 2 - 0.7;
  assert(Math.abs(stairLamp.x - turnX) < 0.05, "stair lamp sits 0.7 m west of the landing center");
  assert(stairLamp.z > built.stair.landZ1 - 0.35 && stairLamp.z < built.stair.landZ1, "stair lamp is on the south wall");
  assert(Math.abs(stairLamp.lift - 6.28) < 0.02, "stair lamp light sits with the fixture");
  const topStairLamp = stairLamps[stairLamps.length - 1];
  assert(Math.abs(topStairLamp.x - turnX) < 0.05, "highest stair lamp keeps the west shift");
  assert(Math.abs(topStairLamp.lift - 6.28) < 0.02, "the lamp in the top stairwell is the one from the floor below");
  assert(Math.round(topStairLamp.y / STORY) === built.floors - 2, "the closed top floor does not hang its own stair lamp");
  const poolX = built.stair.landX0 - 1.2;
  const poolZ = built.stair.landZ0 - 0.7;
  assert(Math.abs(stairLamp.poolX - poolX) < 0.05 && Math.abs(stairLamp.poolZ - poolZ) < 0.05, "stair lamp pool sits beside the opening");
  assert(Math.abs(stairLamp.poolY - (STORY + 0.058)) < 0.01, "stair lamp pool follows the lamp upstairs");
  assert(Math.abs(topStairLamp.poolY - ((built.floors - 1) * STORY + 0.058)) < 0.01, "upper stair lamp pool sits on the top floor");
  const lampRows = floorLamps(built.cones.concat(built.leds, built.sconces), STORY, WALL_H - 0.032);
  const sconcesOnly = lampRows.map((row) => (row || []).filter((item) => item.kind < 0.9));
  const wallShade = lampAt(lampRows, stairLamp.x, 2.4, stairLamp.mountZ, 0, 0, -1, STORY);
  const wallSconce = lampAt(sconcesOnly, stairLamp.x, 2.4, stairLamp.mountZ, 0, 0, -1, STORY);
  assert(wallShade > wallSconce + 0.02, `stair south wall takes ceiling spotlights ${wallShade.toFixed(3)} ${wallSconce.toFixed(3)}`);
  const eastZ = (built.stair.f2z0 + built.stair.f2z1) / 2;
  const eastShade = lampAt(lampRows, built.stair.f2x1, 2.4, eastZ, -1, 0, 0, STORY);
  const eastSconce = lampAt(sconcesOnly, built.stair.f2x1, 2.4, eastZ, -1, 0, 0, STORY);
  assert(eastShade > eastSconce + 0.02, `stair east wall takes ceiling spotlights ${eastShade.toFixed(3)} ${eastSconce.toFixed(3)}`);
  const upstairs = floorLamps(built.cones.concat(built.leds, built.sconces), STORY, WALL_H - 0.032)[1];
  assert(upstairs && upstairs.length <= 13, "upstairs lamps stay inside the floor budget");
  assert(upstairs.some((item) => item.kind === 0.6 && Math.abs(item.x - turnX) < 0.2 && Math.abs(item.y - 6.28) < 0.05), "stair wall lamp is filed on the floor it hangs over");
  const deckTop = new THREE.MeshBasicMaterial({ color: 0x86898d });
  const deckShell = new THREE.MeshBasicMaterial({ color: 0xe5e0d6 });
  const deck = lobeMeshes([{ x: 0, z: 4.4, y: STORY, r: 2, theta: Math.PI, sweep: Math.PI }], deckTop, deckShell);
  const deckMesh = deck.children[0];
  assert(deckMesh.material[0] === deckTop && deckMesh.material[1] === deckShell, "deck top and shell are separate colors");
  const deckPos = deckMesh.geometry.attributes.position;
  const deckNormal = deckMesh.geometry.attributes.normal;
  const deckGroups = deckMesh.geometry.groups;
  const deckN = new THREE.Vector3();
  deckMesh.updateMatrix();
  function deckFaceY(group) {
    let y = 0;
    const end = group.start + group.count;
    for (let i = group.start; i < end; i += 3) {
      deckN.fromBufferAttribute(deckNormal, i).transformDirection(deckMesh.matrix);
      y += deckN.y;
    }
    return y / (group.count / 3);
  }
  assert(deckGroups.length === 3 && deckGroups[0].materialIndex === 0 && deckGroups[1].materialIndex === 1 && deckGroups[2].materialIndex === 1, "deck top, bottom and sides keep their groups");
  assert(deckFaceY(deckGroups[0]) > 0.9, "deck top color faces up");
  assert(deckFaceY(deckGroups[1]) < -0.9, "deck bottom color faces down");
  assert(deckPos.count > deckGroups[2].start, "deck sides are the rim");
  const shadePlants = [
    { x: 1.2, z: -4, y: 0, s: 1.1 },
    { x: 2, z: -6, y: STORY, s: 1 },
  ];
  const shadeMesh = plantShadowMesh(shadePlants, new THREE.MeshBasicMaterial());
  placePlantShadows(shadeMesh, shadePlants, 1.7);
  const shadeY = shadeMesh.instanceMatrix.array[13];
  const shadeY2 = shadeMesh.instanceMatrix.array[16 + 13];
  assert(shadeY > 0.05 && shadeY < 0.08, "plant shadow sits on the floor");
  assert(Math.abs(shadeY2 - (STORY + shadeY)) < 1e-4, "upper plant shadow follows its floor");
  const paint = new THREE.MeshBasicMaterial();
  const dressed = horizonMeshes({
    grass: paint, water: paint, path: paint, disc: paint, plaster: paint,
    roof: paint, glass: paint, glow: paint, hill: paint, cloud: paint,
  });
  const approach = dressed.root.getObjectByName("plaza-approach");
  assert(approach != null, "plaza approach");
  const approachNorth = approach.position.z - approach.geometry.parameters.height / 2;
  let apronSouth = -Infinity;
  const apron = built.floorPlates[0].outer;
  for (let i = 0; i < apron.length; i++) if (apron[i][1] > apronSouth) apronSouth = apron[i][1];
  assert(Math.abs(apronSouth - PLAZA.minZ) < 0.001, "door apron stops at the facade");
  assert(approachNorth < apronSouth && approachNorth > apronSouth - 0.05, "plaza cross tucks under the door apron");
  const rails = built.dress.filter((item) => item.kind === "glass" && item.maxY - item.minY > 0.7 && item.maxY - item.minY < 1.2);
  assert(rails.length > 0, "stair-corner glass");
  for (let i = 0; i < rails.length; i++) {
    const rail = rails[i];
    const floor = Math.round(rail.minY / STORY);
    const foot = floor * STORY + 0.04;
    assert(rail.minY < foot, "stair glass meets the floor");
  }
  const cans = built.extinguishers.filter((item) => item.y < 0.01);
  assert(cans.some((item) => item.x > 7.98 && item.x < 8.16), "extinguisher nearer the column");
}

function checkFacing() {
  const samples = [
    new THREE.Vector3(0, 0, -1),
    new THREE.Vector3(0, 0, 1),
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(-1, 0, 0),
    new THREE.Vector3(0.6, 0, -0.8).normalize(),
  ];
  const back = new THREE.Vector3();
  for (let i = 0; i < samples.length; i++) {
    const dir = samples[i];
    forwardFromYaw(yawFacing(dir), back);
    assert(back.dot(dir) > 0.999, "yaw round trip " + i);
  }

  const material = new THREE.MeshBasicMaterial({ vertexColors: true });
  const visitor = createVisitor(material);
  visitor.group.updateMatrixWorld(true);
  const nose = new THREE.Vector3();
  visitor.group.getObjectByName("nose").getWorldPosition(nose);
  assert(nose.z < -0.2 && Math.abs(nose.x) < 1e-3, "visitor face points -Z at yaw 0");

  const ahead = new THREE.Vector3(1, 0, 0);
  visitor.group.rotation.y = yawFacing(ahead);
  visitor.group.updateMatrixWorld(true);
  visitor.group.getObjectByName("nose").getWorldPosition(nose);
  const face = nose.clone().setY(0);
  face.normalize();
  assert(face.dot(ahead) > 0.95, "visitor face follows yawFacing");

  visitor.group.rotation.y = 0;
  poseVisitor(visitor.parts, Math.PI / 2, 1);
  visitor.group.updateMatrixWorld(true);
  const hip = new THREE.Vector3();
  const foot = new THREE.Vector3();
  visitor.parts.legL.getWorldPosition(hip);
  visitor.group.getObjectByName("footL").getWorldPosition(foot);
  assert(foot.z < hip.z - 0.05, "left step reaches forward -Z");
}

function openClient(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const queue = [];
    const pending = [];
    const fail = (err) => reject(err);
    ws.addEventListener("error", () => fail(new Error("socket error")));
    ws.addEventListener("message", (event) => {
      queue.push(JSON.parse(event.data));
      flush();
    });
    function flush() {
      for (let i = 0; i < pending.length; i++) {
        const job = pending[i];
        const index = queue.findIndex((msg) => msg.t === job.type);
        if (index < 0) continue;
        pending.splice(i, 1);
        i -= 1;
        clearTimeout(job.timer);
        job.resolve(queue.splice(index, 1)[0]);
      }
    }
    const api = {
      send(obj) { ws.send(JSON.stringify(obj)); },
      wait(type) {
        return new Promise((resolveWait, rejectWait) => {
          const timer = setTimeout(() => rejectWait(new Error("timeout " + type)), 2000);
          pending.push({ type, resolve: resolveWait, reject: rejectWait, timer });
          flush();
        });
      },
      has(type) { return queue.some((msg) => msg.t === type); },
      close() { ws.close(); },
    };
    ws.addEventListener("open", () => resolve(api));
  });
}

async function checkPublicLobby() {
  const source = await readFile(path.join(root, "js", "presence.js"), "utf8");
  assert(source.includes('const PUBLIC_LOBBY = "wss://lobby.youquhome.com/lobby"'), "public lobby goes through the youquhome proxy");
  assert(source.includes("quzhan-museum-seat"), "a tab keeps one seat across reconnects");
  const proxy = await readFile(path.join(root, "worker", "youqu-proxy.js"), "utf8");
  assert(proxy.includes("sitopia-lobby.adhesive-quarter.workers.dev"), "proxy still forwards to the cloudflare room");
  const worker = await readFile(path.join(root, "worker", "lobby.js"), "utf8");
  assert(worker.includes('"https://sitopia.youquhome.com"'), "custom domain may enter the cloudflare room");
  assert(worker.includes('"https://wenxiuncle.github.io"'), "github pages may enter the cloudflare room");
}

async function checkLobby() {
  const server = http.createServer((req, res) => {
    res.writeHead(404);
    res.end();
  });
  const lobby = attachLobby(server);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  const url = "ws://127.0.0.1:" + port + "/lobby";
  const a = await openClient(url);
  const b = await openClient(url);
  a.send({ t: "hi", name: "  甲\n  " });
  const welcomeA = await a.wait("welcome");
  assert(welcomeA.name === "甲" && welcomeA.n === 1 && welcomeA.people.length === 0, "first arrival");
  b.send({ t: "hi", name: "甲" });
  const welcomeB = await b.wait("welcome");
  const join = await a.wait("join");
  assert(welcomeB.n === 2 && welcomeB.name !== "甲" && welcomeB.people.length === 1, "second arrival count");
  assert(join.n === 2 && join.name === welcomeB.name && join.id === welcomeB.id, "join notice");
  b.send({ t: "say", text: "你好\n世界" });
  const said = await a.wait("say");
  const echo = await b.wait("say");
  assert(said.text === "你好世界" && said.name === welcomeB.name, "chat text");
  assert(echo.id === said.id && echo.text === said.text, "sender hears the line");
  await new Promise((resolve) => setTimeout(resolve, 500));
  b.send({ t: "move", x: 999, z: 0, yaw: 0 });
  b.send({ t: "say", text: "还在" });
  const still = await a.wait("say");
  assert(still.text === "还在" && !a.has("move"), "wild move dropped");
  b.send({ t: "move", x: 1.25, z: -3.5, yaw: Math.PI });
  const moved = await a.wait("move");
  assert(moved.id === welcomeB.id && Math.abs(moved.x - 1.25) < 1e-6 && Math.abs(moved.z + 3.5) < 1e-6, "move relay");
  b.send({ t: "away" });
  const hid = await a.wait("bye");
  assert(hid.n === 1 && hid.id === welcomeB.id && hid.name === welcomeB.name, "hide leaves once");
  b.send({ t: "move", x: 2, z: -1, yaw: 0.4 });
  b.send({ t: "say", text: "人在外面" });
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert(!a.has("move") && !a.has("say"), "hidden player stays quiet");
  b.send({ t: "back" });
  const back = await a.wait("join");
  assert(back.n === 2 && back.id === welcomeB.id && back.name === welcomeB.name, "return enters once");
  b.send({ t: "name", name: "乙" });
  const renamed = await a.wait("name");
  const renameEcho = await b.wait("name");
  assert(renamed.name === "乙" && renamed.id === welcomeB.id, "rename relay");
  assert(renameEcho.name === "乙", "rename echo");
  const c = await openClient(url);
  c.send({ t: "hi", name: "丙", away: true });
  const welcomeC = await c.wait("welcome");
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert(welcomeC.away === true && welcomeC.n === 2 && !a.has("join"), "hidden entry does not announce");
  c.send({ t: "back" });
  const cJoin = await a.wait("join");
  assert(cJoin.name === "丙" && cJoin.n === 3, "activate announces entry");
  c.send({ t: "away" });
  const cBye = await a.wait("bye");
  assert(cBye.name === "丙" && cBye.n === 2, "second hide leaves");
  c.close();
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert(!a.has("bye") && !a.has("join"), "closing while away stays gone");
  b.close();
  const bye = await a.wait("bye");
  assert(bye.n === 1 && bye.id === welcomeB.id, "leave notice");
  a.close();
  lobby.close();
  await new Promise((resolve) => server.close(resolve));
}

async function checkSeat() {
  const server = http.createServer((req, res) => {
    res.writeHead(404);
    res.end();
  });
  const lobby = attachLobby(server);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  const url = "ws://127.0.0.1:" + port + "/lobby";
  const seat = "0123456789abcdef";
  const a = await openClient(url);
  const b = await openClient(url);
  a.send({ t: "hi", name: "甲", seat: "fedcba9876543210" });
  await a.wait("welcome");
  b.send({ t: "hi", name: "乙", seat });
  const welcomeB = await b.wait("welcome");
  const joinB = await a.wait("join");
  assert(joinB.id === welcomeB.id && joinB.seat === seat, "seat is announced once");
  b.send({ t: "move", x: 2, y: 1, z: -4, yaw: 0.3 });
  const moved = await a.wait("move");
  assert(moved.id === welcomeB.id && Math.abs(moved.y - 1) < 1e-6, "seat pose");
  const b2 = await openClient(url);
  b2.send({ t: "hi", name: "乙", seat });
  const welcomeB2 = await b2.wait("welcome");
  assert(welcomeB2.resume === true && welcomeB2.id === welcomeB.id, "same seat keeps one id");
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert(!a.has("join") && !a.has("bye"), "reconnect stays one person");
  const b3 = await openClient(url);
  b3.send({ t: "hi", name: "乙", seat });
  const welcomeB3 = await b3.wait("welcome");
  assert(welcomeB3.id === welcomeB.id && welcomeB3.resume === true, "third socket still one id");
  await new Promise((resolve) => setTimeout(resolve, 80));
  b3.send({ t: "move", x: 4, y: 5.4, z: -6, yaw: -0.4 });
  const movedAgain = await a.wait("move");
  assert(movedAgain.id === welcomeB.id && Math.abs(movedAgain.x - 4) < 1e-6 && Math.abs(movedAgain.y - 5.4) < 1e-6, "later socket moves the same person");
  b.close();
  b2.close();
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert(!a.has("bye"), "replaced sockets stay quiet");
  const c = await openClient(url);
  c.send({ t: "hi", name: "丙", seat: "abcdeffedcba9876" });
  const welcomeC = await c.wait("welcome");
  assert(welcomeC.people.length === 2, "watcher and resumed person");
  assert(welcomeC.people.filter((person) => person.id === welcomeB.id).length === 1, "snapshot lists the seat once");
  assert(welcomeC.people.some((person) => person.seat === seat), "snapshot keeps the seat");
  b3.close();
  const bye = await a.wait("bye");
  assert(bye.id === welcomeB.id && bye.name === "乙", "the live socket is the one that leaves");
  c.close();
  a.close();
  lobby.close();
  await new Promise((resolve) => server.close(resolve));
}

function checkLift() {
  const lift = createLift(4, STORY);
  lift.call(2);
  let guard = 0;
  while ((lift.current !== 2 || lift.phase !== "open") && guard < 900) {
    lift.tick(0.05, false);
    guard += 1;
  }
  assert(guard < 900 && lift.current === 2 && lift.door > 0.95 && lift.phase === "open", "lift opens on the called floor");
  const parked = lift.y;
  for (let i = 0; i < 80; i++) lift.tick(0.05, true);
  assert(lift.phase !== "moving" && Math.abs(lift.y - parked) < 1e-6, "a person in the doorway keeps the lift put");
  for (let i = 0; i < 120; i++) lift.tick(0.05, false);
  lift.call(0);
  guard = 0;
  while ((lift.current !== 0 || lift.phase !== "open") && guard < 900) {
    lift.tick(0.05, false);
    guard += 1;
  }
  assert(lift.current === 0 && lift.y < 0.05 && lift.door > 0.95, "lift returns to the ground floor and opens");
  const fine = createLift(13, STORY);
  fine.call(0);
  for (let i = 0; i < 120; i++) fine.tick(1 / 60, false);
  fine.call(5);
  guard = 0;
  while ((fine.current !== 5 || fine.phase !== "open") && guard < 4000) {
    fine.tick(1 / 60, false);
    guard += 1;
  }
  assert(guard < 4000 && fine.current === 5 && fine.door > 0.95, "lift opens after a ride at frame rate");
  const y = lift.y;
  lift.call(3);
  lift.tick(0.05, false);
  assert(lift.phase !== "moving" && Math.abs(lift.y - y) < 1e-6, "lift does not leave while the door is open");
  const once = createLift(3, STORY);
  let opens = 0;
  let prev = once.phase;
  once.call(0);
  if (prev !== "opening" && once.phase === "opening") opens += 1;
  prev = once.phase;
  for (let i = 0; i < 500; i++) {
    once.tick(1 / 60, false);
    if (prev !== "opening" && once.phase === "opening") opens += 1;
    prev = once.phase;
  }
  assert(opens === 1 && once.phase === "idle" && once.door < 0.02, `door cycles twice (${opens}, ${once.phase}, ${once.door})`);
  const ride = createLift(8, STORY);
  ride.call(6);
  let passed = false;
  let aimed = true;
  guard = 0;
  while (!(ride.current === 6 && ride.phase === "open") && guard < 5000) {
    ride.tick(1 / 60, false);
    if (ride.phase === "moving") {
      if (ride.dest !== 6) aimed = false;
      if (ride.y > STORY * 1.2 && ride.y < STORY * 4) passed = true;
    }
    guard += 1;
  }
  assert(aimed && passed && ride.dest === 6, "moving lift keeps the destination floor");
  const stay = createLift(6, STORY);
  stay.call(4);
  assert(stay.has(4) && !stay.has(1), "call marks only the chosen floor");
  stay.cancel(4);
  assert(!stay.has(4), "cancel removes the floor");
  for (let i = 0; i < 180; i++) stay.tick(1 / 60, false);
  assert(stay.current === 0 && stay.y < 0.05 && stay.phase !== "moving", "cancel before leaving stays put");
  const back = createLift(6, STORY);
  back.call(4);
  for (let i = 0; i < 8; i++) back.tick(1 / 60, false);
  back.cancel(4);
  for (let i = 0; i < 400; i++) back.tick(1 / 60, false);
  assert(back.current === 0 && back.y < STORY * 0.2 && back.phase !== "moving", "a short start returns home");
  const drop = createLift(8, STORY);
  drop.call(6);
  guard = 0;
  while ((drop.phase !== "moving" || drop.y < STORY * 1.4) && guard < 2000) {
    drop.tick(1 / 60, false);
    guard += 1;
  }
  assert(drop.phase === "moving" && drop.y > STORY && drop.has(6), "left the ground before cancel");
  drop.cancel(6);
  assert(!drop.has(6), "cancel clears the floor in motion");
  guard = 0;
  let settled = false;
  while (guard < 2000) {
    drop.tick(1 / 60, false);
    guard += 1;
    if (drop.phase === "open" || drop.phase === "idle") {
      settled = Math.abs(drop.y / STORY - Math.round(drop.y / STORY)) < 0.02;
      break;
    }
  }
  assert(settled && !drop.has(6) && drop.phase !== "moving", "cancelled ride finishes on a floor");
  const both = createLift(8, STORY);
  both.call(3);
  both.call(6);
  both.cancel(3);
  guard = 0;
  while ((both.current !== 6 || both.phase !== "open") && guard < 5000) {
    both.tick(1 / 60, false);
    guard += 1;
  }
  assert(guard < 5000 && both.current === 6 && both.phase === "open" && !both.has(3) && !both.has(6), "the other floor still gets the car");
}

function checkPull() {
  const open = pullCamera(0, 1.6, 0, 0, 0, -1, 3, []);
  assert(Math.abs(open.x) < 1e-6 && Math.abs(open.z - 3) < 1e-6, "camera backs away from look -Z");
  const side = pullCamera(0, 1.6, 0, 1, 0, 0, 3, []);
  assert(side.x < -2.5 && Math.abs(side.z) < 1e-6, "camera backs away from look +X");
  const wall = { minX: -1, maxX: 1, minZ: 1, maxZ: 1.5, h: 3, base: 0 };
  const stopped = pullCamera(0, 1.6, 0, 0, 0, -1, 4, [wall]);
  assert(stopped.z < 1 && stopped.z > 0.4, "camera stops before the wall behind");
}

function checkMask() {
  const w = 9;
  const h = 9;
  const mask = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const on = x >= 1 && x < 8 && y >= 1 && y < 8;
      const hole = x >= 3 && x < 6 && y >= 3 && y < 6;
      if (on && !hole) mask[y * w + x] = 1;
    }
  }
  const shapes = maskPaths(mask, w, h);
  assert(shapes.length === 1 && shapes[0].holes.length === 1, "outline keeps its hole");
  const area = (path) => {
    let sum = 0;
    for (let i = 0; i < path.length; i++) {
      const p = path[i];
      const q = path[(i + 1) % path.length];
      sum += p[0] * q[1] - q[0] * p[1];
    }
    return sum / 2;
  };
  assert(area(shapes[0].pts) > 0 && area(shapes[0].holes[0]) < 0, "outer winds CCW and the hole winds CW");
}

function roomEnergy(ir, t0, t1) {
  const i0 = Math.floor(t0 * ir.rate);
  const i1 = Math.floor(t1 * ir.rate);
  let sum = 0;
  for (let i = i0; i < i1; i++) sum += ir.left[i] * ir.left[i] + ir.right[i] * ir.right[i];
  return sum / Math.max(1, i1 - i0);
}

function checkRoom() {
  const ir = museumImpulse(44100);
  assert(ir.left.length === ir.right.length && ir.left.length > 44100 * 2, "room impulse lasts through the tail");
  const early = roomEnergy(ir, 0, 0.015);
  const taps = roomEnergy(ir, 0.02, 0.09);
  const body = roomEnergy(ir, 0.15, 0.4);
  const tail = roomEnergy(ir, 1.7, 2.05);
  assert(early < taps * 0.02, "room stays quiet before the first reflection");
  assert(taps > 0 && body > 0, "room has early sound and a tail");
  assert(tail < body * 0.2, "room tail dies away");
  let peak = 0;
  let bad = false;
  for (let i = 0; i < ir.left.length; i++) {
    if (!Number.isFinite(ir.left[i]) || !Number.isFinite(ir.right[i])) bad = true;
    const a = Math.abs(ir.left[i]);
    const b = Math.abs(ir.right[i]);
    if (a > peak) peak = a;
    if (b > peak) peak = b;
  }
  assert(!bad && peak > 0.2 && peak <= 0.63, `room impulse stays in range, peak ${peak}`);
  const n = 1000;
  const ramp = new Float32Array(n);
  const flat = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    ramp[i] = i;
    flat[i] = 1;
  }
  const fade = 100;
  const out = bakeLoop([ramp, flat], fade);
  assert(out[0].length === n - fade, "loop trims the overlap");
  assert(Math.abs(out[0][0] - ramp[n - fade]) < 1e-4, "loop starts on the outgoing tail");
  assert(Math.abs(out[0][fade] - ramp[fade]) < 1e-4, "loop joins the unfaded body");
  assert(Math.abs(out[1][0] - 1) < 1e-4 && Math.abs(out[1][fade] - 1) < 1e-4, "constant channel stays put");
}

// 手机上卡顿是这么来的：audio 跳一次要一两百毫秒（走网络更久），跳完又比房间
// 落后，逐帧对齐就会一直跳。这套判断只在进厅、换曲这些事上动一次。
function checkMusicSync() {
  const tracks = [
    { file: "a.mp3", ms: 60000 },
    { file: "b.mp3", ms: 60000 },
  ];
  const el = (over) => ({ index: 0, playing: true, starting: false, seeking: false, ended: false, readyState: 4, timeMs: 10000, durationMs: 60000, ...over });
  const room = (pos) => ({ playing: true, pos });

  assert(syncStep(room(10000), el(), tracks, 0, 0).act === "hold", "in step, leaves the clip alone");
  assert(syncStep(room(10500), el(), tracks, 1000, 0).act === "hold", "a slow start is not drift");
  assert(syncStep(room(30000), el(), tracks, 40000, 0).act === "start", "a gross drift restarts once");
  assert(syncStep(room(31000), el({ starting: true }), tracks, 41000, 40000).act === "hold", "a restart is not doubled");
  assert(syncStep(room(32000), el(), tracks, 50000, 40000).act === "hold", "the cooldown holds off another restart");
  const paused = syncStep(room(32000), el({ playing: false }), tracks, 50000, 40000);
  assert(paused.act === "start" && paused.into === 32000, "a paused clip resumes at the room position");
  assert(syncStep(room(32000), el({ seeking: true }), tracks, 50000, 40000).act === "hold", "a seek in flight is left alone");
  assert(syncStep(room(57000), el({ ended: true, timeMs: 60000 }), tracks, 70000, 0).act === "hold", "a finished clip waits at the boundary");
  assert(syncStep(room(62000), el({ timeMs: 57000 }), tracks, 70000, 0).act === "hold", "the last seconds play out");
  assert(syncStep(room(62000), el({ timeMs: 30000 }), tracks, 70000, 0).act === "start", "a stale clip is replaced");
  const wrapped = syncStep(room(500), el({ ended: true, timeMs: 60000 }), tracks, 70000, 0);
  assert(wrapped.act === "start" && wrapped.into === 500, "a one-track list starts over after it ends");
  assert(syncStep({ playing: false, pos: 0 }, el(), tracks, 0, 0).act === "quiet", "a silent room stays quiet");
}

checkRoom();
checkMusicSync();
checkFacing();
checkPull();
checkMask();
checkLift();
checkParser();
const fixtureSites = fixture();
checkBuild(fixtureSites, "fixture");

if (!process.argv.includes("--fixture")) {
  const dataPath = path.join(root, "data", "sites.json");
  try {
    const data = JSON.parse(await readFile(dataPath, "utf8"));
    if (data.sites && data.sites.length > 100) checkBuild(data.sites, "archive");
    else failures.push("sites.json is too small to be the archive");
    const blurbs = JSON.parse(await readFile(path.join(root, "data", "blurbs.json"), "utf8"));
    const map = blurbs.blurbs || {};
    if (Object.keys(map).length < 100) failures.push("blurbs.json is too small to be the blurbs");
    // 清单里已经没有 blurb 了：介绍要在 blurbs.json 里查得到，点开画框才不会空着。
    const sites = data.sites || [];
    let missing = 0;
    for (let i = 0; i < sites.length; i++) {
      if (!sites[i].blurb && !map[String(sites[i].id)]) missing++;
    }
    if (missing > Math.round(sites.length * 0.02)) {
      failures.push(`blurbs.json misses ${missing} of ${sites.length} sites`);
    }
  } catch (err) {
    failures.push("sites.json unreadable: " + err.message);
  }
}

try {
  await checkPublicLobby();
  await checkLobby();
  await checkSeat();
} catch (err) {
  failures.push("lobby: " + err.message);
}

if (failures.length) {
  console.log(failures.join("\n"));
  process.exit(1);
}
console.log("selftest ok");
