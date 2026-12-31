// 离线几何校验：三角面预算、索引/法线/退化面、包围盒。
// 运行：node 馆内桌椅设计/_build/verify.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as THREE from "../../vendor/three.module.min.js";
import {
  buildLobbySetGeometries,
  summarizeParts,
  geometryTriangles,
  SET_BUDGET,
  DESIGN_SPEC,
  FLOWER_LAYOUT,
} from "../3D模型/lobby-set-models.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const parts = buildLobbySetGeometries();
const summary = summarizeParts(parts);

const problems = [];
const box = new THREE.Box3();
let degenerate = 0;
let totalVerts = 0;
const perPart = [];

for (const p of parts) {
  const g = p.geometry;
  const pos = g.getAttribute("position");
  const nor = g.getAttribute("normal");
  const idx = g.getIndex();
  totalVerts += pos.count;
  if (!idx) problems.push(`${p.id}: no index`);
  if (!nor) problems.push(`${p.id}: no normal`);
  if (g.getAttribute("uv") == null) problems.push(`${p.id}: no uv`);
  const arr = pos.array;
  for (let i = 0; i < arr.length; i++) {
    if (!Number.isFinite(arr[i])) { problems.push(`${p.id}: NaN position`); break; }
  }
  if (nor) {
    for (let i = 0; i < nor.array.length; i++) if (!Number.isFinite(nor.array[i])) { problems.push(`${p.id}: NaN normal`); break; }
  }
  g.computeBoundingBox();
  box.union(g.boundingBox);
  let deg = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), ab = new THREE.Vector3(), ac = new THREE.Vector3(), cr = new THREE.Vector3();
  for (let t = 0; t < idx.count; t += 3) {
    const ia = idx.getX(t), ib = idx.getX(t + 1), ic = idx.getX(t + 2);
    if (ia >= pos.count || ib >= pos.count || ic >= pos.count) { problems.push(`${p.id}: index out of range`); break; }
    a.fromBufferAttribute(pos, ia); b.fromBufferAttribute(pos, ib); c.fromBufferAttribute(pos, ic);
    ab.subVectors(b, a); ac.subVectors(c, a); cr.crossVectors(ab, ac);
    if (cr.lengthSq() < 1e-14) deg++;
  }
  degenerate += deg;
  perPart.push({
    id: p.id,
    label: p.label,
    group: p.group,
    material: p.material,
    triangles: geometryTriangles(g),
    vertices: pos.count,
    degenerateTriangles: deg,
  });
}

if (summary.total > SET_BUDGET) problems.push(`total ${summary.total} > budget ${SET_BUDGET}`);
if (degenerate > 0) problems.push(`${degenerate} degenerate triangle(s)`);

const out = {
  budget: SET_BUDGET,
  total: summary.total,
  remaining: summary.remaining,
  withinBudget: summary.withinBudget,
  vertices: totalVerts,
  rawVertices: parts.reduce((s, p) => s + p.geometry.getAttribute("position").count, 0),
  degenerateTriangles: degenerate,
  partsCount: parts.length,
  byGroup: summary.byGroup,
  byMaterial: summary.byMaterial,
  bbox: {
    min: box.min.toArray().map((v) => +v.toFixed(4)),
    max: box.max.toArray().map((v) => +v.toFixed(4)),
    size: box.getSize(new THREE.Vector3()).toArray().map((v) => +v.toFixed(4)),
  },
  spec: DESIGN_SPEC,
  flowerLayout: FLOWER_LAYOUT,
  perPart,
  problems,
  pass: problems.length === 0,
};
fs.writeFileSync(path.join(here, "verify-result.json"), JSON.stringify(out, null, 2), "utf8");

console.log(`总三角面 ${out.total} / ${out.budget}（余 ${out.remaining}），顶点 ${out.rawVertices}（每材质独立索引），分件 ${out.partsCount}`);
console.table(summary.byGroup);
console.table(summary.byMaterial);
console.log("bbox", JSON.stringify(out.bbox));
console.log("degenerate", degenerate, "problems", problems);
console.log(summary.list.map((x) => `${x.id.padEnd(24)} ${String(x.triangles).padStart(4)}  ${String(x.vertices).padStart(4)}  ${x.material}`).join("\n"));
process.exit(out.pass ? 0 : 1);
