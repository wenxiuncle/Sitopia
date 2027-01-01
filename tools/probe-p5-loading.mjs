// P5 离线自检：带哈希的发布目录、长缓存头、铺纸带带宽。
// 只读仓库；临时目录建在系统 temp 下，跑完自己清掉。不联网、不开浏览器、不发版。
// 用法：node tools/probe-p5-loading.mjs
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import vm from "node:vm";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = (data) => createHash("sha256").update(data).digest("hex");
const short = (data) => sha(data).slice(0, 12);
let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) passed += 1;
  else {
    failed += 1;
    console.log("FAIL " + name + (detail ? " — " + detail : ""));
  }
}
const read = (rel) => readFile(path.join(ROOT, rel));

async function walk(dir, rel = "") {
  const out = [];
  for (const ent of await readdir(path.join(dir, rel), { withFileTypes: true })) {
    const next = rel ? rel + "/" + ent.name : ent.name;
    if (ent.isDirectory()) out.push(...(await walk(dir, next)));
    else out.push(next);
  }
  return out.sort();
}
const digestOf = async (file) => sha(await readFile(file));

const ROOT_FILES = [
  "404.html", "copyright.html", "manifest.json", "favicon.ico", "apple-touch-icon.png",
  "icon-192.png", "icon-512.png", "logo.svg", "og-cover.jpg", "robots.txt", "sitemap.xml", "CNAME", "_headers",
];
const originalIndex = (await read("index.html")).toString("utf8");

// ---------- 1. 铺纸带：三档每帧上限 + 覆盖范围 / 资源释放 ----------
const museumSrc = (await read("js/museum.js")).toString("utf8");
const sig = "async function uploadPaper(";
const start = museumSrc.indexOf(sig);
check("museum.js 能定位 uploadPaper", start >= 0);
let end = museumSrc.indexOf("{", start);
let depth = 0;
for (; end < museumSrc.length; end++) {
  if (museumSrc[end] === "{") depth += 1;
  else if (museumSrc[end] === "}") {
    depth -= 1;
    if (depth === 0) break;
  }
}
const uploadCode = museumSrc.slice(start, end + 1);
check("uploadPaper 源码提取完整", end > start && uploadCode.includes("bandCap") && uploadCode.endsWith("}"));

async function runUpload(cap, w, h) {
  const frames = [];
  let frame = -1;
  let stripCount = 0;
  const strips = [];
  const calls = [];
  const sandbox = {
    quality: { plan: { paperBands: cap } },
    paperStrip(width, height) {
      stripCount += 1;
      const t = { rows: height, width, disposed: 0, dispose() { this.disposed += 1; } };
      strips.push(t);
      return t;
    },
    async afterFrame() {
      frame += 1;
      frames[frame] = [];
      return 0;
    },
    FRAME_MS: 14,
    performance: { now: () => 0 },
    renderer: {
      copyTextureToTexture(src, dst, mip, box) {
        const row = { frame, rows: src.rows, destY: box.y, width: box.x === 0 ? w : -1 };
        frames[frame].push(row);
        calls.push(row);
      },
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(uploadCode, sandbox);
  await sandbox.uploadPaper({ id: "atlas" }, w, h);
  return { frames, strips, calls, stripCount };
}

function verifyUpload(label, result, cap, w, h) {
  const { frames, calls, strips, stripCount } = result;
  const total = calls.reduce((n, c) => n + c.rows, 0);
  check(`${label} 总行数等于图集高度`, total === h, `total=${total}`);
  const covered = new Uint8Array(h);
  let bad = 0;
  for (const c of calls) {
    if (c.width !== w) bad += 1;
    for (let i = c.destY; i < c.destY + c.rows; i++) {
      if (i < 0 || i >= h || covered[i]) bad += 1;
      else covered[i] = 1;
    }
  }
  check(`${label} 行区间无重叠无越界全覆盖`, bad === 0 && covered.every((v) => v === 1), `bad=${bad}`);
  check(`${label} 每帧不超过档位上限`, frames.every((f) => f.length >= 1 && f.length <= cap), `counts=${frames.map((f) => f.length).join(",")}`);
  check(`${label} 没有多余空帧`, frames.every((f) => f.length > 0));
  check(`${label} 每个条带恰好 dispose 一次`, strips.every((s) => s.disposed === 1) && strips.filter((s) => s.rows === Math.min(64, h)).length >= 1, `strips=${stripCount}`);
  return frames.map((f) => f.length);
}

for (const [mode, cap] of [["high", 4], ["mid", 3], ["low", 1]]) {
  globalThis.location = new URL(`http://localhost/?quality=${mode}`);
  globalThis.localStorage = { getItem: () => null, setItem() {} };
  const mod = await import(pathToFileURL(path.join(ROOT, "js/quality.js")).href + `?p5=${mode}-${Date.now()}`);
  const plan = mod.quality.plan;
  check(`quality ${mode} 选中且 paperBands=${cap}`, mod.quality.resolved === mode && plan.paperBands === cap, JSON.stringify(plan));
  check(`quality ${mode} 旧字段未被改坏`, plan.aa === (mode === "high") && plan.prefetch === (mode === "high") && plan.cache === { high: 1200, mid: 480, low: 320 }[mode]);
  const r256 = await runUpload(cap, 1024, 256);
  const counts = verifyUpload(`铺纸带 ${mode} 256 行`, r256, cap, 1024, 256);
  const expect = { high: [4], mid: [3, 1], low: [1, 1, 1, 1] }[mode];
  check(`铺纸带 ${mode} 256 行帧分布为 ${expect.join("+")}`, counts.join(",") === expect.join(","), counts.join(","));
  const r300 = await runUpload(cap, 512, 300);
  verifyUpload(`铺纸带 ${mode} 300 行（带尾部条带）`, r300, cap, 512, 300);
  check(`铺纸带 ${mode} 300 行只用 full 与 tail 两种源条带`, r300.stripCount === 2 && r300.calls.some((c) => c.rows === 44) && r300.strips.every((s) => s.disposed === 1));
}

// 拷贝中途出错：不往上抛，且条带仍被 dispose。
{
  let disposed = 0;
  const sandbox = {
    quality: { plan: { paperBands: 2 } }, FRAME_MS: 14, performance: { now: () => 0 },
    paperStrip(_w, rows) { return { rows, dispose() { disposed += 1; } }; },
    async afterFrame() { return 0; },
    renderer: { copyTextureToTexture() { throw new Error("loss"); } },
  };
  vm.createContext(sandbox);
  vm.runInContext(uploadCode, sandbox);
  let threw = false;
  try { await sandbox.uploadPaper({}, 64, 200); } catch { threw = true; }
  check("铺纸带拷贝失败不抛出且释放两条带", threw === false && disposed === 2, `threw=${threw} disposed=${disposed}`);
}

// ---------- 2. 质量档位默认值（未强制时的自动分档不回归） ----------
check("quality.js 默认 high 铺纸带仍是 4", (await read("js/quality.js")).toString("utf8").includes("paperBands: 4"), "");

// ---------- 3. 组装器：两次独立组装一致、内容哈希正确、引用全部可解析 ----------
const tool = path.join(ROOT, "tools", "stage-pages.mjs");
const tmp = await mkdtemp(path.join(os.tmpdir(), "sitopia-p5-"));
let dirA;
let dirB;
try {
  dirA = path.join(tmp, "site-a");
  dirB = path.join(tmp, "site-b");
  const runA = spawnSync(process.execPath, [tool, dirA], { cwd: ROOT, encoding: "utf8" });
  const runB = spawnSync(process.execPath, [tool, dirB], { cwd: ROOT, encoding: "utf8" });
  check("组装器第一次退出码 0", runA.status === 0, `${runA.status} ${runA.stderr || ""}`.trim());
  check("组装器第二次退出码 0", runB.status === 0, `${runB.status} ${runB.stderr || ""}`.trim());
  check("组装器输出入口与样式路径", /entry: assets\/js\/museum\.[0-9a-f]{12}\.js/.test(runA.stdout) && /css:\s+assets\/museum\.[0-9a-f]{12}\.css/.test(runA.stdout), runA.stdout.trim());

  const filesA = await walk(dirA);
  const filesB = await walk(dirB);
  check("两次组装文件清单完全相同", filesA.join("\n") === filesB.join("\n"));
  let same = filesA.length === filesB.length && filesA.length > 0;
  for (const rel of filesA) if ((await digestOf(path.join(dirA, rel))) !== (await digestOf(path.join(dirB, rel)))) same = false;
  check("两次组装每个文件字节完全相同", same);

  // 白名单：只允许根清单、index.html、assets/、audio/、data/（不含 frames）。
  const topAllowed = new Set([...ROOT_FILES, "index.html", "assets", "audio", "data"]);
  check("发布目录顶层只有白名单项", filesA.every((f) => topAllowed.has(f.split("/")[0])), filesA.filter((f) => !topAllowed.has(f.split("/")[0])).join(","));
  // 只允许 assets/js、assets/vendor 这种带哈希的子目录；源码 js/、vendor/ 不能在顶层。
  for (const bad of ["tools", "worker", "backup", "_trash", ".git", "frames"]) {
    check(`发布目录不含 ${bad}`, !filesA.some((f) => f.split("/").includes(bad)), filesA.filter((f) => f.split("/").includes(bad)).slice(0, 3).join(","));
  }
  check("发布目录顶层不含源码 js/ 或 vendor/", !filesA.some((f) => f.startsWith("js/") || f.startsWith("vendor/")) && !filesA.includes("js") && !filesA.includes("vendor"));
  check("脚本只在 assets/js 与 assets/vendor 下且全部带哈希", filesA.filter((f) => f.startsWith("assets/") && f.endsWith(".js")).every((f) => /^assets\/(js|vendor)\/[^/]+\.[0-9a-f]{12}\.js$/.test(f)));
  check("发布目录根没有未哈希的 museum.css / museum.js", !filesA.includes("museum.css") && !filesA.includes("museum.js"));
  for (const name of ROOT_FILES) check(`根文件 ${name} 原样带入`, filesA.includes(name) && (await digestOf(path.join(dirA, name))) === (await digestOf(path.join(ROOT, name))));
  check("原 index.html 不被组装器改写", (await read("index.html")).toString("utf8") === originalIndex && originalIndex.includes('href="museum.css"') && originalIndex.includes('src="js/museum.js"'));

  // 数据与音频按白名单原样带入。
  const srcData = (await walk(path.join(ROOT, "data"))).filter((f) => !f.split("/").includes("frames"));
  const outData = filesA.filter((f) => f.startsWith("data/")).map((f) => f.slice(5));
  check("data/ 文件清单一致（排除 frames）", srcData.join("\n") === outData.join("\n"));
  let dataSame = true;
  for (const rel of srcData) if ((await digestOf(path.join(ROOT, "data", rel))) !== (await digestOf(path.join(dirA, "data", rel)))) dataSame = false;
  check("data/ 每个文件字节一致", dataSame);
  const srcAudio = await walk(path.join(ROOT, "audio"));
  const outAudio = filesA.filter((f) => f.startsWith("audio/")).map((f) => f.slice(6));
  check("audio/ 文件清单一致", srcAudio.join("\n") === outAudio.join("\n"));
  let audioSame = true;
  for (const rel of srcAudio) if ((await digestOf(path.join(ROOT, "audio", rel))) !== (await digestOf(path.join(dirA, "audio", rel)))) audioSame = false;
  check("audio/ 每个文件字节一致", audioSame);

  // 脚本与样式：文件名里的 12 位哈希必须等于文件内容 sha256 前 12 位。
  const srcJs = (await readdir(path.join(ROOT, "js"))).filter((n) => n.endsWith(".js"));
  const assets = filesA.filter((f) => f.startsWith("assets/"));
  const scripts = assets.filter((f) => f.endsWith(".js"));
  const styles = assets.filter((f) => f.endsWith(".css"));
  check("脚本数量 = js/ 数量 + three vendor", scripts.length === srcJs.length + 1, `scripts=${scripts.length} src=${srcJs.length}`);
  check("只产出一份样式", styles.length === 1 && /^assets\/museum\.[0-9a-f]{12}\.css$/.test(styles[0]), styles.join(","));
  let hashOk = true;
  for (const rel of assets) {
    const m = /\.([0-9a-f]{12})\.(?:js|css)$/.exec(rel);
    if (!m || short(await readFile(path.join(dirA, rel))) !== m[1]) {
      hashOk = false;
      check(`资产哈希 ${rel}`, false, m ? m[1] : "文件名没有 12 位哈希");
    }
  }
  check("全部带哈希资产的内容与文件名一致", hashOk);
  check("样式内容与源 museum.css 字节一致", (await digestOf(path.join(dirA, styles[0]))) === (await digestOf(path.join(ROOT, "museum.css"))));

  // 改写后的 index：入口与样式都指向带哈希文件，且只各一处。
  const html = await readFile(path.join(dirA, "index.html"), "utf8");
  const entryScripts = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/g)].map((m) => m[1]);
  const cssHrefs = [...html.matchAll(/<link\b[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+)"[^>]*>/g)].map((m) => m[1]);
  check("发布 index 不再引用未哈希样式/入口", !html.includes('href="museum.css"') && !html.includes('src="js/museum.js"'));
  check("发布 index 只有一个模块入口且入口存在", entryScripts.length === 1 && /^assets\/js\/museum\.[0-9a-f]{12}\.js$/.test(entryScripts[0]) && filesA.includes(entryScripts[0]), entryScripts.join(","));
  check("发布 index 只有一个样式且样式存在", cssHrefs.length === 1 && cssHrefs[0] === styles[0] && filesA.includes(cssHrefs[0]), cssHrefs.join(","));
  check("发布 index 其余内容与源只差两处引用", html === originalIndex.replace('href="museum.css"', `href="${styles[0]}"`).replace('src="js/museum.js"', `src="${entryScripts[0]}"`));

  // 发布后的每个模块：所有相对 import 都能解析到实际存在的带哈希文件。
  let importCount = 0;
  let importOk = true;
  const seenTargets = new Set();
  for (const rel of scripts) {
    if (!rel.startsWith("assets/js/")) continue;
    const text = await readFile(path.join(dirA, rel), "utf8");
    const re = /\b(?:from|import)\s*\(?\s*["'](\.{1,2}\/[^"']+\.js)["']/g;
    if (rel.includes("/three.module.min.")) {
      check("vendor 的 three 没有相对 import", [...text.matchAll(re)].length === 0);
      continue;
    }
    for (const m of text.matchAll(re)) {
      importCount += 1;
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(rel), m[1]));
      seenTargets.add(target);
      if (!filesA.includes(target) || !/\.[0-9a-f]{12}\.js$/.test(target)) {
        importOk = false;
        check(`导入可解析 ${rel} → ${m[1]}`, false, target);
      }
    }
  }
  check("发布后的 import 全部指向存在的带哈希文件", importOk && importCount > 20, `imports=${importCount}`);
  check("依赖图覆盖到 three vendor", [...seenTargets].some((t) => t.startsWith("assets/vendor/")), "");
  check("JS 源码 import 保持原样（未原地改写）", museumSrc.includes('from "./quality.js"') && museumSrc.includes('from "./arthall.js"'));
  check("入口源码没有残留被改写成哈希路径", !museumSrc.includes("museum.7a394c7eb898.js") && !museumSrc.includes("assets/js/quality."));

  // 目录非空：拒绝覆盖，且不动里面已有文件。
  const beforeRefuse = await digestOf(path.join(dirA, "index.html"));
  const refuse = spawnSync(process.execPath, [tool, dirA], { cwd: ROOT, encoding: "utf8" });
  check("目录非空时组装器拒绝执行", refuse.status !== 0 && /发布目录必须为空/.test(refuse.stderr || ""), `status=${refuse.status} err=${(refuse.stderr || "").slice(0, 120)}`);
  check("拒绝后已有发布目录未被改动", (await digestOf(path.join(dirA, "index.html"))) === beforeRefuse);
  const noArg = spawnSync(process.execPath, [tool], { cwd: ROOT, encoding: "utf8" });
  check("缺输出目录参数时退出码 2", noArg.status === 2 && /用法/.test(noArg.stderr || ""), `status=${noArg.status}`);

  // ---------- 4. _headers ----------
  const headersText = (await read("_headers")).toString("utf8");
  const sections = new Map();
  let cur = null;
  for (const raw of headersText.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    if (line.startsWith("/")) {
      cur = { path: line, headers: {} };
      sections.set(line, cur);
    } else if (cur && line.includes(":")) {
      const at = line.indexOf(":");
      cur.headers[line.slice(0, at).trim().toLowerCase()] = line.slice(at + 1).trim();
    }
  }
  const cc = (p) => (sections.get(p)?.headers || {})["cache-control"] || "";
  check("/assets/* 一年 immutable", cc("/assets/*") === "public, max-age=31536000, immutable", cc("/assets/*"));
  for (const p of ["/", "/index.html", "/data/*"]) check(`${p} 必须回源验证`, cc(p) === "public, max-age=0, must-revalidate", cc(p));
  check("/audio/* 一天 + 后台续期", cc("/audio/*") === "public, max-age=86400, stale-while-revalidate=604800", cc("/audio/*"));
  check("源没有给未哈希 js/css/vendor 设长缓存", !["/js/*", "/museum.css", "/vendor/*", "/*"].some((p) => sections.has(p)), [...sections.keys()].join(","));

  // ---------- 5. 自动发布工作流与交接文档不再走旧清单 ----------
  const wfRaw = (await read(".github/workflows/refresh-frames.yml")).toString("utf8");
  const wf = wfRaw.replace(/\\\s*\r?\n/g, " ").replace(/\s+/g, " ");
  check("自动发布先组装再 wrangler 部署", /rm -rf \/tmp\/site[\s\S]*node tools\/stage-pages\.mjs \/tmp\/site[\s\S]*wrangler@4\.169\.1 pages deploy \/tmp\/site --project-name sitopia --branch main --commit-dirty=true/.test(wf));
  check("自动发布不再逐个 cp 源码清单", !/cp index\.html/.test(wf) && !/cp museum\.css/.test(wf) && !/cp -R js\//.test(wf));
  check("工作流仍用原 secret 与账户", wf.includes("CLOUDFLARE_API_TOKEN") && wf.includes("04bc6bb60f89d062ab7e8aabdae77c6d"));
  const handoff = (await read("交接.md")).toString("utf8");
  check("交接.md 写明组装器命令与禁止手工原样拷源码", handoff.includes("node tools/stage-pages.mjs <临时目录>") && handoff.includes("不要再手工拷"));
  check("交接.md 不再保留旧的逐文件手工清单", !handoff.includes("把 `index.html`、`404.html`、`copyright.html`、`museum.css`"));
} finally {
  if (tmp && path.resolve(tmp).startsWith(path.resolve(os.tmpdir()))) await rm(tmp, { recursive: true, force: true });
}

console.log(`P5 offline probe: ${passed} checks, ${failed} failed`);
process.exit(failed ? 1 : 0);
