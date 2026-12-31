// 馆内桌椅设计 · 无头 Chrome 出图脚本（本地静态服务 + CDP，仅本机离线渲染）
// 用法：
//   node 馆内桌椅设计/_build/capture.mjs hero vase chair rear plan     出正式视图
//   node 馆内桌椅设计/_build/capture.mjs board                        出总览板（需先有正式视图 PNG）
//   node 馆内桌椅设计/_build/capture.mjs preview hero vase            出预览到 _build/preview/
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
const OUT = path.resolve(HERE, "..", "效果图");
const PREVIEW_DIR = path.join(HERE, "preview");
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(PREVIEW_DIR, { recursive: true });

const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml", ".woff2": "font/woff2", ".ttf": "font/ttf",
};

const RAW = process.argv.slice(2);
const PREVIEW = RAW.includes("--preview");
const args = RAW.filter((a) => !a.startsWith("--"));

const FINAL_VIEWS = {
  hero: { w: 1800, h: 1200, file: "01_整体主视角.png" },
  vase: { w: 1500, h: 1100, file: "02_花瓶与洞石台面特写.png" },
  chair: { w: 1500, h: 1100, file: "03_单椅正面软包与椅腿.png" },
  rear: { w: 1500, h: 1100, file: "04_单椅背面胡桃木壳.png" },
  plan: { w: 1600, h: 1100, file: "05_俯视布局与圆桌比例.png" },
  front: { w: 1600, h: 1100, file: "06_正面平视对称构图.png" },
  wide: { w: 1800, h: 1200, file: "07_展厅远景.png" },
};
const PREVIEW_SIZE = { hero: [1200, 800], vase: [1100, 800], chair: [1100, 800], rear: [1100, 800], plan: [1100, 760], front: [1100, 760], wide: [1200, 800], macro_table: [1000, 800], macro_shell: [1000, 800] };

function buildJobs() {
  const jobs = [];
  const want = args.length ? args : ["hero", "vase", "chair", "rear", "plan", "board"];
  for (const a of want) {
    if (a === "board") {
      if (PREVIEW) continue;
      jobs.push({ type: "html", url: "/馆内桌椅设计/_build/board.html", w: 2560, h: 1900, file: path.join(OUT, "00_方案总览.png") });
    } else if (FINAL_VIEWS[a]) {
      if (PREVIEW) {
        const [w, h] = PREVIEW_SIZE[a] || [1100, 800];
        jobs.push({ type: "render", view: a, w, h, file: path.join(PREVIEW_DIR, `preview_${a}.png`) });
      } else {
        const v = FINAL_VIEWS[a];
        jobs.push({ type: "render", view: a, w: v.w, h: v.h, file: path.join(OUT, v.file) });
      }
    } else if (PREVIEW_SIZE[a]) {
      const [w, h] = PREVIEW_SIZE[a];
      jobs.push({ type: "render", view: a, w, h, file: path.join(PREVIEW_DIR, `preview_${a}.png`) });
    } else throw new Error("unknown job " + a);
  }
  return jobs;
}
const jobs = buildJobs();
if (!jobs.length) { console.error("nothing to do"); process.exit(1); }

/* ---------------- 静态服务 ---------------- */
const server = http.createServer((req, res) => {
  try {
    const u = new URL(req.url, "http://x");
    let p = decodeURIComponent(u.pathname);
    if (p === "/") p = "/馆内桌椅设计/_build/render.html";
    const abs = path.resolve(ROOT, "." + p);
    if (!abs.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) { res.writeHead(404); res.end("not found: " + p); return; }
    res.writeHead(200, { "Content-Type": MIME[path.extname(abs).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-store" });
    fs.createReadStream(abs).pipe(res);
  } catch (e) { res.writeHead(500); res.end(String(e)); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const webPort = server.address().port;

/* ---------------- 启动 Chrome ---------------- */
const CHROME = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("Chrome/Edge not found");
const dbgPort = 9300 + Math.floor(Math.random() * 500);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "quzhan-lobbyset-"));
const chrome = spawn(CHROME, [
  "--headless=new", `--remote-debugging-port=${dbgPort}`, `--user-data-dir=${profile}`,
  "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--hide-scrollbars", "--mute-audio",
  "--use-angle=default", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--disable-dev-shm-usage",
  "--force-color-profile=srgb", "--window-size=1400,1000", "about:blank",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitJson(url, tries = 100) {
  for (let i = 0; i < tries; i++) {
    try { const r = await fetch(url); if (r.ok) return await r.json(); } catch (e) { /* retry */ }
    await sleep(250);
  }
  throw new Error("debug endpoint not reachable: " + url);
}

let ws, msgId = 0; const pending = new Map();
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++msgId;
    pending.set(id, { resolve, reject, method });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error("page exception: " + JSON.stringify(r.exceptionDetails).slice(0, 1600));
  return r.result.value;
}
async function waitFor(expr, timeoutMs = 180000, label = "") {
  const t0 = Date.now();
  for (;;) {
    const v = await evaluate(expr);
    if (v === true) return;
    if (typeof v === "string" && v.startsWith("ERR:")) throw new Error(label + " " + v);
    if (Date.now() - t0 > timeoutMs) throw new Error("timeout waiting " + label);
    await sleep(300);
  }
}

const log = { startedAt: new Date().toISOString(), preview: PREVIEW, jobs: [] };
const logFile = path.join(HERE, PREVIEW ? "preview-log.json" : "render-log.json");
try {
  const list = await waitJson(`http://127.0.0.1:${dbgPort}/json/list`);
  const page = list.find((t) => t.type === "page");
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener("open", res); ws.addEventListener("error", rej); });
  ws.addEventListener("message", (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id); pending.delete(m.id);
      if (m.error) p.reject(new Error(p.method + ": " + JSON.stringify(m.error))); else p.resolve(m.result);
    }
  });
  await send("Page.enable");
  await send("Runtime.enable");

  let onRender = false;
  for (const job of jobs) {
    const t0 = Date.now();
    if (job.type === "render") {
      if (!onRender) {
        await send("Emulation.setDeviceMetricsOverride", { width: job.w, height: job.h, deviceScaleFactor: 1, mobile: false });
        await send("Page.navigate", { url: `http://127.0.0.1:${webPort}${encodeURI("/馆内桌椅设计/_build/render.html")}` });
        await waitFor("window.__error ? ('ERR:'+window.__error) : (window.__ready === true)", 180000, "render page init");
        onRender = true;
      }
      await send("Emulation.setDeviceMetricsOverride", { width: job.w, height: job.h, deviceScaleFactor: 1, mobile: false });
      const info = await evaluate(`window.__setView(${JSON.stringify(job.view)}, ${job.w}, ${job.h})`);
      await sleep(500);
      const shot = await send("Page.captureScreenshot", { format: "png", fromSurface: true, captureBeyondViewport: false });
      fs.writeFileSync(job.file, Buffer.from(shot.data, "base64"));
      const line = { view: job.view, file: path.relative(ROOT, job.file), size: [job.w, job.h], propTriangles: info.propTriangles, propMeshes: info.propMeshes, sceneTriangles: info.sceneTriangles, calls: info.calls, ms: Date.now() - t0 };
      log.jobs.push(line);
      console.log("OK", job.view, `${job.w}x${job.h}`, "props:", info.propTriangles, "tris /", info.propMeshes, "meshes; scene calls:", info.calls, `${Date.now() - t0}ms`);
    } else {
      onRender = false;
      await send("Emulation.setDeviceMetricsOverride", { width: job.w, height: job.h, deviceScaleFactor: 1, mobile: false });
      await send("Page.navigate", { url: `http://127.0.0.1:${webPort}${encodeURI(job.url)}` });
      await waitFor("window.__boardReady === true ? true : (typeof window.__boardReady === 'string' ? window.__boardReady : false)", 90000, "board ready");
      await sleep(500);
      const shot = await send("Page.captureScreenshot", { format: "png", fromSurface: true, captureBeyondViewport: false });
      fs.writeFileSync(job.file, Buffer.from(shot.data, "base64"));
      log.jobs.push({ view: "board", file: path.relative(ROOT, job.file), size: [job.w, job.h], ms: Date.now() - t0 });
      console.log("OK board", `${job.w}x${job.h}`, `${Date.now() - t0}ms`);
    }
  }
  log.ok = true;
} catch (e) {
  log.error = String((e && e.stack) || e);
  console.error("FAILED:", log.error);
  process.exitCode = 1;
} finally {
  try { fs.writeFileSync(logFile, JSON.stringify(log, null, 1)); } catch (e) { /* ignore */ }
  try { ws && ws.close(); } catch (e) { /* ignore */ }
  try { chrome.kill(); } catch (e) { /* ignore */ }
  await sleep(600);
  try { server.close(); } catch (e) { /* ignore */ }
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* ignore */ }
  process.exit(process.exitCode || 0);
}
