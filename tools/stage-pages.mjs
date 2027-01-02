// 组装 Cloudflare Pages 的发布目录。
//
// 用法：node tools/stage-pages.mjs <空目录>
//
// 只往给定目录里写，不改仓库里的源码，也不删任何已有东西（目录非空就拒绝）。
// 做的事：
//   1. 把 js/、museum.css、vendor/three.module.min.js 复制成带内容哈希的文件，放进 assets/；
//      复制 JS 时把相对 import 改写成带哈希的依赖文件名（依赖先算，导入方哈希跟着变）。
//   2. 改写发布目录里的 index.html，样式和入口模块指向带哈希的文件。
//   3. 按发布白名单复制根静态文件、textures/、data/（不含 frames）、audio/，带上 _headers。
// 这样 /assets/* 才能安全地设一年 immutable：文件内容一变，文件名就变，旧缓存不会拿到新内容。
// textures/ 是运行时按固定路径读的原图（如展厅地面的 gallery-stone-1024.png），文件名不带哈希，
// 所以在 _headers 里要求浏览器每次走缓存校验，换了烘焙贴图能及时拿到新图而不是吃旧缓存。
import { createHash } from "node:crypto";
import { cp, mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outArg = process.argv[2];
if (!outArg) {
  console.error("用法：node tools/stage-pages.mjs <空目录>");
  process.exit(2);
}
const OUT = path.resolve(process.cwd(), outArg);
const existing = await stat(OUT).catch(() => null);
if (existing) {
  if (!existing.isDirectory()) throw new Error("发布目录路径不是目录：" + OUT);
  if ((await readdir(OUT)).length) throw new Error("发布目录必须为空（不会覆盖或清理已有文件）：" + OUT);
} else {
  await mkdir(OUT, { recursive: true });
}

const digest = (data) => createHash("sha256").update(data).digest("hex").slice(0, 12);
const emitted = new Map();
const visiting = new Set();

function emittedName(rel, hash) {
  const p = path.posix.parse(rel);
  return `${p.dir}/${p.name}.${hash}${p.ext}`;
}

function resolveImport(fromRel, spec) {
  const target = path.posix.normalize(path.posix.join(path.posix.dirname(fromRel), spec));
  if (target.startsWith("../") || path.posix.isAbsolute(target)) throw new Error(`${fromRel} 的导入越出仓库：${spec}`);
  if (target === "vendor/three.module.min.js" || /^js\/[^/]+\.js$/.test(target)) return target;
  throw new Error(`${fromRel} 有未纳入哈希清单的导入：${spec}`);
}

// JS 的静态 import / export-from / 动态 import("./x.js") 都改写成最终带哈希的相对路径。
const IMPORT_RE = /\b(from|import)(\s*\(?\s*)(["'])(\.{1,2}\/[^"']+\.js)\3/g;

async function emitModule(rel) {
  if (emitted.has(rel)) return emitted.get(rel);
  if (visiting.has(rel)) throw new Error("模块导入成环，无法按依赖顺序算哈希：" + rel);
  visiting.add(rel);
  const source = await readFile(path.join(ROOT, rel), "utf8");
  const deps = [];
  IMPORT_RE.lastIndex = 0;
  for (const m of source.matchAll(IMPORT_RE)) deps.push({ m, spec: m[4] });
  let text = source;
  if (deps.length) {
    // 从后往前替换，前面的下标不受影响。
    for (let i = deps.length - 1; i >= 0; i--) {
      const { m, spec } = deps[i];
      const depRel = resolveImport(rel, spec);
      const dep = await emitModule(depRel);
      // 相对路径要相对于「带哈希文件自己所在的目录」算，而不是源码里的 js/。
      let nextSpec = path.posix.relative(path.posix.dirname("assets/" + rel), dep.rel);
      if (!nextSpec.startsWith(".")) nextSpec = "./" + nextSpec;
      const at = m.index;
      const prefix = m[1] + m[2] + m[3];
      text = text.slice(0, at) + prefix + nextSpec + m[3] + text.slice(at + m[0].length);
    }
  }
  const hash = digest(Buffer.from(text, "utf8"));
  const relOut = "assets/" + emittedName(rel, hash);
  const result = { rel: relOut, hash, deps: deps.map((d) => resolveImport(rel, d.spec)), text };
  emitted.set(rel, result);
  visiting.delete(rel);
  return result;
}

const jsDir = path.join(ROOT, "js");
const jsNames = (await readdir(jsDir)).filter((n) => n.endsWith(".js")).sort();
if (!jsNames.length) throw new Error("js/ 下没有找到脚本");
for (const name of jsNames) await emitModule("js/" + name);
await emitModule("vendor/three.module.min.js");

for (const [sourceRel, info] of emitted) {
  const bytes = Buffer.from(info.text, "utf8");
  if (digest(bytes) !== info.hash) throw new Error("哈希复算不一致：" + sourceRel);
  const target = path.join(OUT, info.rel);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, bytes);
}

const css = await readFile(path.join(ROOT, "museum.css"));
const cssRel = "assets/museum." + digest(css) + ".css";
await mkdir(path.dirname(path.join(OUT, cssRel)), { recursive: true });
await writeFile(path.join(OUT, cssRel), css);

const entry = emitted.get("js/museum.js");
let html = await readFile(path.join(ROOT, "index.html"), "utf8");
const cssFrom = 'href="museum.css"';
const entryFrom = 'src="js/museum.js"';
const cssTo = `href="${cssRel}"`;
const entryTo = `src="${entry.rel}"`;
if (html.split(cssFrom).length !== 2) throw new Error("index.html 里的样式引用不是唯一一处，拒绝盲改");
if (html.split(entryFrom).length !== 2) throw new Error("index.html 里的入口模块不是唯一一处，拒绝盲改");
html = html.replace(cssFrom, cssTo).replace(entryFrom, entryTo);
await writeFile(path.join(OUT, "index.html"), html);

const ROOT_FILES = [
  "404.html",
  "copyright.html",
  "manifest.json",
  "favicon.ico",
  "apple-touch-icon.png",
  "icon-192.png",
  "icon-512.png",
  "logo.svg",
  "og-cover.jpg",
  "robots.txt",
  "sitemap.xml",
  "CNAME",
  "_headers",
];
for (const name of ROOT_FILES) await cp(path.join(ROOT, name), path.join(OUT, name));
await cp(path.join(ROOT, "audio"), path.join(OUT, "audio"), { recursive: true });
// 普通展厅石纹（tools/bake-gallery-stone.py 产出）；固定文件名，靠 _headers 的 must-revalidate 更新。
await cp(path.join(ROOT, "textures"), path.join(OUT, "textures"), { recursive: true });
await cp(path.join(ROOT, "data"), path.join(OUT, "data"), {
  recursive: true,
  filter: (src) => path.basename(src) !== "frames",
});

console.log(`staged ${emitted.size} hashed scripts + 1 stylesheet into ${OUT}`);
console.log(`entry: ${entry.rel}`);
console.log(`css:   ${cssRel}`);
