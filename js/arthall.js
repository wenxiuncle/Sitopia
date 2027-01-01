// 趣站放映厅的幕布、曲目，和从二楼放映间打到幕布上的那束光。
// 能拿到视频文件时，画面叠在幕布上，比例按片源真实宽高比留黑边。投光口的光只张到画面四角。
// 只有接口真的给出可跨域读取的音轨时，才改走环绕总线，并且先拆掉 iframe，避免两路一起响。
// B 站、YouTube 播不了文件时用官方播放器，那一层拿不到比例，按 16:9 铺满。

import * as THREE from "../vendor/three.module.min.js";


function epsilon(value) {
  return Math.abs(value) < 1e-10 ? 0 : value;
}

function getCameraCSSMatrix(matrix) {
  const e = matrix.elements;
  return "matrix3d(" +
    epsilon(e[0]) + "," + epsilon(-e[1]) + "," + epsilon(e[2]) + "," + epsilon(e[3]) + "," +
    epsilon(e[4]) + "," + epsilon(-e[5]) + "," + epsilon(e[6]) + "," + epsilon(e[7]) + "," +
    epsilon(e[8]) + "," + epsilon(-e[9]) + "," + epsilon(e[10]) + "," + epsilon(e[11]) + "," +
    epsilon(e[12]) + "," + epsilon(-e[13]) + "," + epsilon(e[14]) + "," + epsilon(e[15]) +
    ")";
}

function getObjectCSSMatrix(matrix) {
  const e = matrix.elements;
  return "translate(-50%,-50%)matrix3d(" +
    epsilon(e[0]) + "," + epsilon(e[1]) + "," + epsilon(e[2]) + "," + epsilon(e[3]) + "," +
    epsilon(-e[4]) + "," + epsilon(-e[5]) + "," + epsilon(-e[6]) + "," + epsilon(-e[7]) + "," +
    epsilon(e[8]) + "," + epsilon(e[9]) + "," + epsilon(e[10]) + "," + epsilon(e[11]) + "," +
    epsilon(e[12]) + "," + epsilon(e[13]) + "," + epsilon(e[14]) + "," + epsilon(e[15]) +
    ")";
}

function firstUrl(raw) {
  const text = (raw || "").trim();
  const found = text.match(/https?:\/\/[^\s]+/i);
  return (found ? found[0] : text).replace(/[，。,.]+$/g, "");
}

function parseBili(raw) {
  const text = firstUrl(raw);
  if (!text) return { error: "先贴一个视频链接。" };
  if (/b23\.tv/i.test(text)) return { error: "B 站短链接在这里打不开，请贴完整的 BV 地址。" };
  const bv = text.match(/BV[0-9A-Za-z]+/);
  const av = text.match(/(?:av|aid=)(\d+)/i);
  const pageMatch = text.match(/[?&]p=(\d+)/);
  const page = pageMatch ? Math.max(1, Number(pageMatch[1]) || 1) : 1;
  if (bv) return { platform: "bili", bvid: bv[0], page };
  if (av) return { platform: "bili", aid: av[1], page };
  return { error: "这不是 B 站视频链接。请贴带 BV 号的地址。" };
}

function youtubeSeconds(text) {
  const start = text.match(/[?&]start=(\d+)/);
  if (start) return Number(start[1]) || 0;
  const stamp = text.match(/[?&#]t=(\d+)(?![0-9hms])/i);
  if (stamp) return Number(stamp[1]) || 0;
  const clock = text.match(/[?&#]t=((?:\d+h)?(?:\d+m)?(?:\d+s)?)/i);
  if (!clock || !clock[1]) return 0;
  const raw = clock[1];
  const h = raw.match(/(\d+)h/i);
  const m = raw.match(/(\d+)m/i);
  const s = raw.match(/(\d+)s/i);
  return (h ? Number(h[1]) * 3600 : 0) + (m ? Number(m[1]) * 60 : 0) + (s ? Number(s[1]) : 0);
}

function parseYouTube(raw) {
  const text = firstUrl(raw);
  if (!text) return { error: "先贴一个视频链接。" };
  const found = text.match(/(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/|v\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i);
  if (!found) return { error: "这不是 YouTube 视频链接。请贴 watch、youtu.be 或 shorts 地址。" };
  return { platform: "youtube", id: found[1], start: youtubeSeconds(text) };
}

function parseLine(raw) {
  const text = firstUrl(raw);
  if (!text) return null;
  if (/bilibili\.com|b23\.tv/i.test(text) || /BV[0-9A-Za-z]{6,}/.test(text) || /(?:^|[/])av\d+/i.test(text) || /aid=\d+/i.test(text)) {
    return parseBili(text);
  }
  if (/youtube\.com|youtu\.be/i.test(text)) return parseYouTube(text);
  return { error: "认不出这条链接。请贴 B 站或 YouTube 的视频地址。" };
}

function trackKey(item) {
  if (!item) return "";
  if (item.platform === "bili") return "bili|" + (item.bvid || item.aid || "") + "|" + (item.page || 1);
  if (item.platform === "youtube") return "youtube|" + item.id;
  return "";
}

// 嵌播器会把标题、UP主、三连、分享、弹幕输入框、进度条、全屏键一起画在画面里。
// ctrl=0 把整层控件收掉（controlWrap 直接 hidden），但只有 URL 带 debug=1 时播放器才解析 ctrl。
// 这是嵌播器的内部开关，B站改版可能失效；失效时只是退回带控件的老样子，画面照常。
// autoplay=0 是暂停那条路用的：嵌播器不认父页面的暂停指令，只能重新装一次，
// 让它自己加载到 t 秒停住——画面就停在那一帧，不是封面也不是黑卡。t=30 与 t=80 实测画面不同，
// 说明嵌播器确实会 seek 到 t 再停（2026-11-22 headless 截图核对）。
function biliSrc(parsed, seconds, muted, still) {
  const t = Math.max(0, Math.floor(seconds || 0));
  const id = parsed.bvid ? "bvid=" + encodeURIComponent(parsed.bvid) : "aid=" + encodeURIComponent(parsed.aid);
  // 触屏上不要它自己起播：手机浏览器里 B 站播放器一被要求自动播，片源请求就判失败，
  // 翻出「非常抱歉 视频可能……无法正常播放」那一整页（2026-11-22 iPhone / 安卓 Chrome 都实测过，
  // 同一支片子在桌面 Chrome 里是好的）。改成 autoplay=0：播放器只把封面和播放键摆出来，
  // 等用户亲手点那一下再取片源——那是嵌播器自己页面里的一次点按，自动播放的规矩就不再拦它，
  // 声音也随之放开。控件必须留着（不能带 ctrl=0），否则连那个播放键都看不见。
  const touch = touchScreen();
  return "https://player.bilibili.com/player.html?" + id +
    "&page=" + (parsed.page || 1) +
    "&t=" + t +
    "&autoplay=" + (still || touch ? "0" : "1") +
    "&danmaku=0&high_quality=1&debug=1" +
    (touch ? "" : "&ctrl=0") +
    (muted ? "&muted=1" : "");
}

// 嵌播器起播时会在画面上画一层信息：底部进度条/音量/全屏、顶部标题条与频道名、分享键、
// 右下"更多视频"卡片。controls=0 收掉底部那条和中间的大播放键（modestbranding/iv_load_policy/
// fs/disablekb 是同一时期的老参数，留着重在语义完整）；顶部标题条、分享键、更多视频卡片是
// 嵌播器自己的信息层，官方没有对应参数（showinfo 2018 年就失效了），起播后三五秒自行淡出。
// 控件不能收：controls=0 连中间那个大播放键一起收掉，起播被浏览器拦下时画面就停在封面上，
// 手指点了没反应——手机上报的「点播放无效」就是这个。桌面照旧收掉（自动播，用不上控件），
// 触屏上留着原生控件：先在封面上点那个大播放键起播，播起来之后控件自己淡出。
function youtubeSrc(parsed, seconds, muted, still) {
  const t = Math.max(0, Math.floor(seconds || parsed.start || 0));
  const origin = location.origin && location.origin !== "null"
    ? "&origin=" + encodeURIComponent(location.origin)
    : "";
  const touch = touchScreen();
  const ctrl = touch ? "&controls=1&fs=0" : "&controls=0&fs=0&disablekb=1";
  // youtube-nocookie：播放前不写 YouTube 的跟踪 cookie；IFrame API 与 origin 参数照旧可用
  // （js/arthall.js 的 message 监听同时认 www.youtube.com 与 www.youtube-nocookie.com 两个来源）。
  return "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(parsed.id) +
    "?autoplay=" + (still || touch ? "0" : "1") + "&rel=0&playsinline=1&enablejsapi=1" + origin + "&start=" + t +
    // cc_load_policy=0 只是老参数的壳：2026-11 实测嵌播器照样把字幕打开，
    // 真正关掉要在挂上播放器以后发 setOption（见 pushFrameCaptions）。
    ctrl + "&modestbranding=1&iv_load_policy=3&cc_load_policy=0" +
    (muted ? "&mute=1" : "");
}

function frameSrc(item, seconds, muted, still) {
  if (!item) return "";
  if (item.platform === "bili") return biliSrc(item, seconds, muted, still);
  if (item.platform === "youtube") return youtubeSrc(item, seconds, muted, still);
  return "";
}

// 触屏。iOS 的自动播放规矩只认「嵌播器自己页面里」的那一次点按，父页面按播放键、
// 在手势里改 iframe 的 src 都不算数——B 站和 YouTube 的播放器就停在封面上那个播放键。
// 手机看片时只能把画面本身变成可点的：幕布那层抬到画布上面，让手指落到播放器里
// （样式见 museum.css 的 `#screen-mount.live`）。桌面照旧压在画布底下，一点不变。
function touchScreen() {
  const root = document.documentElement;
  const body = document.body;
  if ((root && root.classList.contains("touch-play")) || (body && body.classList.contains("touch-play"))) return true;
  if (typeof matchMedia !== "function") return false;
  const coarse = matchMedia("(pointer: coarse)");
  return !!(coarse && coarse.matches);
}

function formatTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m + ":" + (r < 10 ? "0" : "") + r;
}

function hallImpulse(rate) {
  const length = Math.max(8, Math.floor(rate * 0.38));
  const left = new Float32Array(length);
  const right = new Float32Array(length);
  left[0] = 0.4;
  right[0] = 0.4;
  const taps = [
    [0.011, 0.22],
    [0.019, 0.16],
    [0.034, 0.1],
    [0.058, 0.06],
    [0.09, 0.035],
  ];
  for (let i = 0; i < taps.length; i++) {
    const at = Math.min(length - 2, Math.floor(taps[i][0] * rate));
    left[at] += taps[i][1];
    right[at + 1] += taps[i][1] * 0.9;
  }
  let seed = 17;
  for (let i = 1; i < length; i++) {
    seed = (seed * 16807) % 2147483647;
    const n = seed / 2147483647 * 2 - 1;
    const decay = Math.exp(-i / (rate * 0.085));
    left[i] += n * 0.035 * decay;
    right[i] += n * 0.028 * decay;
  }
  return { left, right };
}

function setVec(node, name, x, y, z) {
  const axis = node[name + "X"];
  if (axis) {
    axis.value = x;
    node[name + "Y"].value = y;
    node[name + "Z"].value = z;
    return;
  }
  if (name === "position" && node.setPosition) node.setPosition(x, y, z);
  else if (node.setOrientation) node.setOrientation(x, y, z);
}

function setListener(listener, pos, fwd) {
  if (listener.positionX) {
    listener.positionX.value = pos.x;
    listener.positionY.value = pos.y;
    listener.positionZ.value = pos.z;
    listener.forwardX.value = fwd.x;
    listener.forwardY.value = fwd.y;
    listener.forwardZ.value = fwd.z;
    listener.upX.value = 0;
    listener.upY.value = 1;
    listener.upZ.value = 0;
    return;
  }
  listener.setPosition(pos.x, pos.y, pos.z);
  listener.setOrientation(fwd.x, fwd.y, fwd.z, 0, 1, 0);
}

function makeFeeds(ctx, splitter) {
  const diff = ctx.createGain();
  const inv = ctx.createGain();
  inv.gain.value = -1;
  splitter.connect(diff, 0);
  splitter.connect(inv, 1);
  inv.connect(diff);
  const diffR = ctx.createGain();
  diffR.gain.value = -1;
  diff.connect(diffR);

  const left = ctx.createGain();
  const right = ctx.createGain();
  splitter.connect(left, 0);
  splitter.connect(right, 1);

  const mid = ctx.createGain();
  mid.gain.value = 0.5;
  splitter.connect(mid, 0);
  splitter.connect(mid, 1);

  const lfeIn = ctx.createGain();
  lfeIn.gain.value = 0.5;
  splitter.connect(lfeIn, 0);
  splitter.connect(lfeIn, 1);
  const lfe = ctx.createBiquadFilter();
  lfe.type = "lowpass";
  lfe.frequency.value = 115;
  lfe.Q.value = 0.7;
  lfeIn.connect(lfe);

  return { L: left, R: right, C: mid, LFE: lfe, SL: diff, SR: diffR, RL: diff, RR: diffR };
}

function buildBus(ctx, speakers) {
  const master = ctx.createGain();
  master.gain.value = 0;
  const lowpass = ctx.createBiquadFilter();
  lowpass.type = "lowpass";
  lowpass.frequency.value = 18000;
  lowpass.Q.value = 0.5;
  lowpass.connect(master);

  const dry = ctx.createGain();
  dry.gain.value = 0.82;
  dry.connect(lowpass);

  const wetFilter = ctx.createBiquadFilter();
  wetFilter.type = "lowpass";
  wetFilter.frequency.value = 4200;
  wetFilter.Q.value = 0.6;
  const wet = ctx.createGain();
  wet.gain.value = 0.22;
  wetFilter.connect(wet);
  wet.connect(lowpass);

  const convolver = ctx.createConvolver();
  convolver.normalize = false;
  const ir = hallImpulse(ctx.sampleRate);
  const buffer = ctx.createBuffer(2, ir.left.length, ctx.sampleRate);
  buffer.getChannelData(0).set(ir.left);
  buffer.getChannelData(1).set(ir.right);
  convolver.buffer = buffer;
  convolver.connect(wetFilter);

  const splitter = ctx.createChannelSplitter(2);
  const feeds = makeFeeds(ctx, splitter);
  const aim = new THREE.Object3D();
  for (let i = 0; i < speakers.length; i++) {
    const sp = speakers[i];
    const panner = ctx.createPanner();
    panner.panningModel = "HRTF";
    panner.distanceModel = "inverse";
    panner.refDistance = sp.lfe ? 3.5 : 1.8;
    panner.rolloffFactor = sp.lfe ? 0.35 : 0.9;
    panner.maxDistance = 48;
    panner.coneInnerAngle = sp.lfe ? 360 : 110;
    panner.coneOuterAngle = sp.lfe ? 360 : 200;
    panner.coneOuterGain = sp.lfe ? 1 : 0.28;
    setVec(panner, "position", sp.x, sp.y, sp.z);
    if (Number.isFinite(sp.ox)) {
      setVec(panner, "orientation", sp.ox, sp.oy, sp.oz);
    } else {
      aim.rotation.set(0, sp.yaw || 0, 0);
      aim.updateMatrix();
      const e = aim.matrix.elements;
      setVec(panner, "orientation", e[8], e[9], e[10]);
    }
    let node = feeds[sp.feed];
    if (!node) continue;
    if (sp.delay > 0) {
      const delay = ctx.createDelay(0.05);
      delay.delayTime.value = sp.delay;
      node.connect(delay);
      node = delay;
    }
    const gain = ctx.createGain();
    gain.gain.value = sp.gain == null ? 1 : sp.gain;
    node.connect(gain);
    gain.connect(panner);
    panner.connect(dry);
    if (!sp.lfe) panner.connect(convolver);
  }
  master.connect(ctx.destination);
  return { master, lowpass, input: splitter };
}

async function fetchBiliDuration(parsed) {
  const q = parsed.bvid
    ? "bvid=" + encodeURIComponent(parsed.bvid)
    : "aid=" + encodeURIComponent(parsed.aid);
  const query = "/bili-duration?" + q + "&page=" + (parsed.page || 1);
  const urls = [query, "https://lobby.youquhome.com" + query];
  for (let i = 0; i < urls.length; i++) {
    try {
      const res = await fetch(urls[i], { cache: "no-store", signal: AbortSignal.timeout(4000) });
      if (!res.ok) continue;
      const data = await res.json();
      const duration = Number(data && data.duration) || 0;
      if (duration > 0) return duration;
    } catch {
      // 这一处没有时长，换下一条。
    }
  }
  return 0;
}

// 本地/自建服务带站内 Referer 代问直链：幕布自己的 <video> 放，片尾没有推荐页，结束也准。
// 线上服务在 Cloudflare 出口会被 B 站风控拦住，拿不到就退回官方嵌播器。
//
// 2026-12-05：直链只留给本机调试。线上如果也能拿到直链，就等于绕开 B 站播放器
// （广告、推荐、播放计数都不走平台），不符合平台规则，也和版权页写的
// “线上仅通过官方嵌入播放器播放”对不上。所以线上直接返回空，一次网络都不发。
function directLinkAllowed() {
  const host = location.hostname;
  return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
}

async function lookupBili(parsed) {
  if (!directLinkAllowed()) return { url: "", duration: 0 };
  const q = parsed.bvid ? "bvid=" + encodeURIComponent(parsed.bvid) : "aid=" + encodeURIComponent(parsed.aid);
  const page = parsed.page || 1;
  try {
    const local = await fetch("/bili-play?" + q + "&page=" + page, {
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    });
    if (local.ok) {
      const info = await local.json();
      const url = String((info && info.url) || "");
      const duration = Number(info && info.duration) || 0;
      if (url || duration > 0) return { url, duration };
    }
  } catch {
    // 没有本地服务，继续试浏览器直问。
  }
  try {
    const viewRes = await fetch("https://api.bilibili.com/x/web-interface/view?" + q);
    if (!viewRes.ok) return { url: "", duration: 0 };
    const view = await viewRes.json();
    const pages = view && view.data && view.data.pages;
    if (!pages || !pages.length) return { url: "", duration: 0 };
    const row = pages[(parsed.page || 1) - 1] || pages[0];
    if (!row || !row.cid) return { url: "", duration: 0 };
    const duration = Number(row.duration) || 0;
    const playRes = await fetch("https://api.bilibili.com/x/player/playurl?" + q + "&cid=" + row.cid + "&qn=64&fnval=1");
    if (!playRes.ok) return { url: "", duration };
    const play = await playRes.json();
    const clips = play && play.data && play.data.durl;
    // 多段地址只拿到第一段，文件会在正片中途结束。这种留给官方播放器播完整段。
    const clip = clips && clips.length === 1 ? clips[0] : null;
    const url = clip && clip.url ? clip.url : "";
    return { url: url || "", duration };
  } catch {
    return { url: "", duration: 0 };
  }
}

async function corsOk(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 1200);
  try {
    const res = await fetch(url, {
      mode: "cors",
      headers: { Range: "bytes=0-1" },
      // B 站 CDN 只放行空 Referer 或站内 Referer：探测和正式播放都不带来源页。
      referrerPolicy: "no-referrer",
      signal: ctrl.signal,
    });
    return !!(res && (res.ok || res.status === 206));
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

// 幕布上的颗粒贴图（`museum.css` 的 `#screen-grain`）：128×128，一半像素往白、一半往黑，
// alpha 压在 8–36（均值约 8.6%）。不落成静态文件——一张几十 KB 的噪点图进仓库、进部署清单，
// 只为铺满屏一层 3% 的绒面不值；开厅时现搓一张，几十毫秒。常数想调也就在这几行里。
// 别换成 SVG feTurbulence 或别的滤镜：那要每帧重算，`交接.md` 的流畅合同就破了。
function grainTile() {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let i = 0; i < data.length; i += 4) {
    const v = Math.random() < 0.5 ? 255 : 0;
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
    data[i + 3] = 7 + Math.random() * 21;
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL("image/png");
}

export function createArtHall(art, screenMesh, hooks) {
  const mount = document.getElementById("screen-mount");
  const view = document.getElementById("screen-view");
  const plane = document.getElementById("screen-plane");
  const frame = document.getElementById("screen-frame");
  const video = document.getElementById("screen-video");
  const veil = document.getElementById("screen-veil");
  const veilTime = document.getElementById("screen-veil-time");
  const gate = document.getElementById("screen-gate");
  // 卡片正在往屏幕外收：这 0.32s 里 gate.hidden 还是 false，dialogOpen() 靠这个挡掉，
  // 不然调用方会以为卡还开着（Escape、触屏模态、指针锁、飞行入口都吃这个判定）。
  let gateClosing = false;
  let gateCloseTimer = 0;
  // 位移动画放完再收尾：入场只摘类；退场摘类并真正 hidden。
  // 卡片里子元素自己的动画也会冒到 gate 上，所以只认 target 就是 gate、名字也对得上的那一次。
  if (gate) {
    gate.addEventListener("animationend", (event) => {
      if (event.target !== gate) return;
      if (event.animationName === "gate-fade-out") finishClose();
      else gate.classList.remove("gate-in");
    });
  }
  const form = document.getElementById("screen-add");
  const input = document.getElementById("screen-url");
  const list = document.getElementById("screen-clips");
  // 列表外面那层，上下两道渐隐挂在它身上（见 museum.css 的 .clips-scroll）。
  const clipsWrap = list ? list.closest(".clips-scroll") : null;
  const emptyNote = document.getElementById("screen-empty");
  const error = document.getElementById("screen-error");
  const timeEl = document.getElementById("screen-time");
  const durEl = document.getElementById("screen-dur");
  const seek = document.getElementById("screen-seek");
  // 幕布上那两层「像投上去的」：暗角那层只吃 CSS；颗粒这层要一张贴图，现搓一次挂上去。
  // `?grain=0` 不给贴图、改挂 `#screen-mount.no-grain`，两层的样式一起关掉，方便对照。
  // 探针页 `.backup/probe/hall.html` 里没有这个节点，判空。
  const grain = document.getElementById("screen-grain");
  if (grain) {
    if (new URLSearchParams(location.search).get("grain") === "0") {
      if (mount) mount.classList.add("no-grain");
    } else {
      const tile = grainTile();
      if (tile) grain.style.backgroundImage = "url(" + tile + ")";
    }
  }
  const anchor = new THREE.Object3D();
  const screen = art.screen;
  const pxPerM = 100;
  anchor.position.set(screen.x, screen.y, screen.z);
  anchor.scale.set(0.01, 0.01, 0.01);
  // anchor 是 createArtHall 内部的固定节点，位置和缩放只在上面设这一次；世界矩阵算一次就够，
  // 不再在每帧 present() 里强制更新，也不重复往 CSS 写同一个画面矩阵。
  anchor.updateMatrixWorld(true);
  const objectCss = getObjectCSSMatrix(anchor.matrixWorld);
  // 幕布是满尺寸的白板，画面按片源比例缩进去，空出来的地方就是黑边。
  // 投光口那束光也只张到画面四角，所以两边必须是同一个矩形。
  const picture = { ratio: 16 / 9, w: screen.w, h: screen.h };
  // #screen-plane 的布局尺寸（CSS px 取整，和 offsetWidth/offsetHeight 同口径）。
  // applyAspect 往内联样式写宽高、摊平首帧按屏幕上的实际大小重设，都会同步这两项；
  // 手机摊平后每帧直接读这里，不再读 offsetWidth/offsetHeight 逼浏览器同步排版。
  let planeBoxW = 0;
  let planeBoxH = 0;
  function applyAspect(ratio) {
    const r = Math.min(6, Math.max(0.2, Number(ratio) || 16 / 9));
    let w = screen.w;
    let h = w / r;
    if (h > screen.h) {
      h = screen.h;
      w = h * r;
    }
    picture.ratio = r;
    picture.w = w;
    picture.h = h;
    if (plane) {
      plane.style.width = (w * pxPerM) + "px";
      plane.style.height = (h * pxPerM) + "px";
      planeBoxW = Math.round(w * pxPerM);
      planeBoxH = Math.round(h * pxPerM);
    }
    if (hooks && hooks.onPicture) hooks.onPicture({ w, h });
  }
  applyAspect(16 / 9);
  if (screenMesh && screenMesh.material && screenMesh.material.color && screen.idle != null) {
    screenMesh.material.color.setHex(screen.idle);
  }
  const fwd = new THREE.Vector3();
  const flatV = new THREE.Vector3();
  const flatView = new THREE.Vector3();
  let pickedScreen = false;
  // 播放列表分三份：厅里给的（每台机器一样）、自己加的（只存这台浏览器）、
  // 以及自己删掉的后台条目。删后台条目只写进 hidden，不动后台那一份。
  const CLIPS_KEY = "quzhan-museum-screen-clips";
  // 访客第一次自己加链接时弹一次边界说明；看过就不再拦。
  const ADD_NOTICE_KEY = "quzhan-museum-screen-add-notice";
  // 厅里那一份是完整条目（后台可以写名称和作者），不再只是地址串。
  let roomItems = [];
  let localItems = [];
  let hiddenKeys = [];
  let metaCache = {};
  // 同一条只问一次，卡片反复开关不会连着发同一串请求。
  const metaPending = {};
  // 这一趟已经问过、没问到的也不再问：B 站接口在本机/线上都可能 412，
  // 每开一次卡片重发一遍只会把控制台刷满。
  const metaTried = {};

  let width = window.innerWidth || 1;
  let height = window.innerHeight || 1;
  // 场灯亮度：1 = 熄，0 = 亮。控制权在座位上——坐下就压暗、站起就亮回，
  // 跟放不放片子无关：停映、暂停、播完都不动场灯。
  // 影院关灯不是按开关。压暗走一条起手慢、收手也慢的曲线，两头斜率都是零，
  // 所以第一帧不会"啪"一下掉下来，到底那一下也不会突然停住。亮回去短一点，
  // 让人一按就看见光回来。中途改主意（坐下又站起来）也从当前亮度接着走。
  // 压暗的十档速度，档位越高越快，换档就是改 DIM_SEC 这一个数。
  // 现用第 5 档（1.8 秒）；1:2.4 2:2.25 3:2.1 4:1.95 5:1.8 6:1.65 7:1.5 8:1.35 9:1.2 10:1.05
  const DIM_SEC = 1.8;
  // 亮回不走那十档，单独一个数，别跟着上面一起改。
  const LIFT_SEC = 1.5;
  function easeHouseLight(p) {
    if (!(p > 0)) return 0;
    if (p >= 1) return 1;
    return p * p * p * (p * (p * 6 - 15) + 10);
  }
  // 一条独立的亮度曲线：换向才重新起一条，曲线内按时间算亮度，掉帧也不会走样。
  function lightCurve() {
    let value = 0;
    let to = -1;
    let from = 0;
    let start = 0;
    let span = DIM_SEC;
    return {
      drive(target, nowMs) {
        if (target !== to) {
          from = value;
          to = target;
          start = nowMs;
          span = target > 0 ? DIM_SEC : LIFT_SEC;
        }
        value = from + (to - from) * easeHouseLight((nowMs - start) / 1000 / span);
        return value;
      },
    };
  }
  // 场灯：坐下了走 1（熄），站起来了走 0（亮）。
  const houseLight = lightCurve();
  // 放映：厅里在放片子（暂停也算，画面还留在幕布上）走 1，停映、走出大厅走 0。
  // 这一路只管光束、镜头、幕布反光，不再带着厅里的灯。
  const playLight = lightCurve();
  let token = 0;
  let mode = "idle";
  let paused = false;
  // 手机放映时画面摊成 2D（见 presentFlat）：3D 里的 iframe 点不着。
  let flatPicture = false;
  // 摊平后元素尺寸要不要按屏幕上的实际大小重设——每次重新挂画面只做一次。
  let flatSized = false;
  // 上一帧真正写进 DOM 的画面变换（按「哪个属性最后被写成了什么」记账）。
  // 镜头、幕布、尺寸和摊平状态都没变时，present() 直接跳过；变化时也只重写真的变了的属性，
  // 不把同一个 transform / transform-style / transform-origin 每帧再写一遍。
  let shownViewTransform = null;
  let shownViewStyle = null;
  let shownPlaneOrigin = null;
  let shownPlaneTransform = null;
  // 上一次摆完画面时的输入快照。全部相同 → 画面矩阵与 CSS 串必然相同，不用重算。
  let presented = false;
  const lastInverse = new Float64Array(16);
  const lastProjection = new Float64Array(16);
  let lastWidth = 0;
  let lastHeight = 0;
  let lastPictureW = 0;
  let lastPictureH = 0;
  let lastFlat = false;
  let lastFlatSized = false;
  let playlist = [];
  let index = 0;
  let duration = 0;
  let resumeSec = 0;
  let stamp = 0;
  let scrubbing = false;
  let insideFlag = false;
  let insideNow = false;
  let liveAmbience = null;
  let bus = null;
  let sourceNode = null;
  // B 站文件还在探测时，画面地址可能是空的。这时不要把视频元素拆掉重装播放器。
  let tryingVideo = false;
  let loadGen = 0;
  // 出厅时画面先收起，视频音量在这一段里收到 0，再暂停。
  const LEAVE_FADE = 1.15;
  let leaveAt = 0;
  let leaveFrom = 1;
  // 卡片上的音量。接上喇叭时只拧总增益，避免和元素音量叠成两次。
  let clipVolume = 1;
  let startedAt = 0;
  let ignoreEnd = false;
  // B 站外链不告诉父页面播完了。知道秒数后，在推荐画面淡入前收掉。
  let endTimer = 0;
  const AUTO_KEY = "quzhan-museum-screen-autonext";
  // 上一帧已经写进总增益的电平。每帧都取消再预约会把滑块拧回去。
  let heard = null;
  let volumeTimer = 0;
  // 字幕默认关。嵌播器不认 cc_load_policy=0，只能挂上以后发指令；指令又要等播放器装配完才收，
  // 所以和音量一样隔一会儿重发几遍。装一次只关一次：用户自己在画面里点开字幕，不抢回来。
  let captionTimer = 0;
  let captionsSettled = false;
  // 嵌播器的暂停：YouTube 有官方 IFrame API，发 pauseVideo 就真停在那一帧；
  // B 站嵌播器不给父页面暂停接口，停不住，只能换一个 autoplay=0 的播放器重新装一次，
  // 让它自己停在当前这一秒（`mountFrameStill`）。frameStill 标记幕布上挂的是不是这种「停住帧」。
  let frameState = null;
  let frameStill = false;
  let pauseCheck = 0;

  function elementVolume() {
    return sourceNode ? 1 : clipVolume;
  }

  function fail(msg) {
    if (!error) return;
    error.textContent = msg || "";
    error.hidden = !msg;
  }

  function resize(w, h) {
    width = Math.max(1, w || width);
    height = Math.max(1, h || height);
    if (!view) return;
    view.style.width = width + "px";
    view.style.height = height + "px";
  }

  function clearBodyHole() {
    if (!mount) return;
    // 现在没人再往 mount 上剪洞（occludeBody 已删），清查只在真的还留着内联裁切时写。
    if (mount.style.clipPath) mount.style.clipPath = "";
    if (mount.style.webkitClipPath) mount.style.webkitClipPath = "";
  }

  // 幕布露出来／收起来时告诉外面：画布上那块「洞」（`js/meshes.js` 的 art-screen-hole）
  // 跟着开关。洞关着的时候，画布在画面矩形里照旧不透明，什么也不会透出来。
  // 记住上一次通知的值：tick 每帧都会 showMount/hideMount，状态没换就不再重复写 uniform。
  let mountNotified = null;
  function notifyMount(on) {
    const next = !!on;
    if (next === mountNotified) return;
    mountNotified = next;
    if (hooks && hooks.onMount) hooks.onMount(next);
  }

  // 手机：画面这一层要不要接手指。只在真的挂上片源时开——空幕布、收起来的幕布
  // 不该拦着人转视角看四周。
  function liveMount(on) {
    const live = !!on && touchScreen();
    // 只在类名真的不同时才动 classList（离开大厅时 hideMount 每帧都会走到这里）。
    if (mount && mount.classList.contains("live") !== live) mount.classList.toggle("live", live);
    // 看片时画面摊满整块屏幕，右上角那几块 HUD 的「空盒子」（`#rail` 有 168px 宽、通高，
    // `#day` 的楼层条也有一整块）照样算命中目标，手指落在盒子空白处就传给它们、传不到
    // 播放器上——手机上报的「有时点不到视频里的播放键」就是它。只在看片时给 body 挂个
    // `watching`，CSS 把这些容器放行，里面的按钮仍然能点。
    if (document.body && document.body.classList.contains("watching") !== live) {
      document.body.classList.toggle("watching", live);
    }
    flatPicture = live;
    // 换了一支片（或重挂同一支）就重新按屏幕大小摆一次元素尺寸，下一次 present() 必须重摆。
    if (live) {
      flatSized = false;
      presented = false;
    }
  }

  function hideMount() {
    clearBodyHole();
    liveMount(false);
    hideVeil(true);
    if (mount && !mount.hidden) {
      mount.hidden = true;
      presented = false;
    }
    notifyMount(false);
  }

  function dimPicture() {
    if (plane) plane.style.opacity = "0";
    if (mount) mount.hidden = false;
    // 画面淡出时该看见白板，不是白板底下那块 iframe。
    notifyMount(false);
  }

  function clearPictureDim() {
    if (plane) plane.style.opacity = "";
    notifyMount(true);
  }

  function finishLeaveAudio() {
    if (mode === "video" && video && video.getAttribute("src") && !video.paused) {
      resumeSec = video.currentTime || resumeSec;
      video.pause();
    }
    if (video) video.volume = elementVolume();
    leaveAt = 0;
    clearPictureDim();
    hideMount();
    silenceBus();
  }

  function showMount() {
    let revealed = false;
    if (mount && mount.hidden) {
      mount.hidden = false;
      revealed = true;
    }
    if (plane && plane.hidden) {
      plane.hidden = false;
      revealed = true;
    }
    // 刚露出来这一帧一定把矩阵重新摆一遍（幕布收起期间镜头可能已经动过）。
    if (revealed) presented = false;
    notifyMount(true);
  }

  // 重装期间那层「半透明黑 + 秒数」。它挡的是播放器自己的黑底，别让它读成画面丢了。
  let veilFade = 0;
  let veilGuard = 0;
  let veilGen = 0;

  function clearVeilTimers() {
    if (veilFade) { clearTimeout(veilFade); veilFade = 0; }
    if (veilGuard) { clearTimeout(veilGuard); veilGuard = 0; }
  }

  function showVeil(seconds) {
    if (!veil) return;
    if (veilTime) veilTime.textContent = formatTime(seconds);
    clearVeilTimers();
    if (veil.hidden) {
      // 先从透明摆上去，再让它自己渐显：秒数和细线不要硬弹出来。
      veil.style.opacity = "0";
      veil.hidden = false;
      void veil.offsetWidth;
    }
    veil.style.opacity = "1";
  }

  // immediate 用在「画面已经换掉」的地方（收播放器、换下一首、回播放），那边没有可等的帧。
  function hideVeil(immediate) {
    if (!veil) return;
    // hideMount 每帧都会带着 immediate=true 来收幕；已经收干净（隐藏、透明、没有待触发的计时器）
    // 就别再递增代号、清空计时器、重写样式。
    if (immediate && veil.hidden && !veilFade && !veilGuard && veil.style.opacity === "0") return;
    veilGen += 1;
    clearVeilTimers();
    if (immediate) {
      if (veil.style.opacity !== "0") veil.style.opacity = "0";
      if (!veil.hidden) veil.hidden = true;
      return;
    }
    if (veil.hidden) return;
    veil.style.opacity = "0";
    veilFade = setTimeout(() => { veilFade = 0; if (veil && !veil.hidden) veil.hidden = true; }, 300);
  }

  function clearIframe() {
    clearVolumeTimer();
    clearCaptionTimer();
    captionsSettled = false;
    ignoreEnd = true;
    liveMount(false);
    if (frame && frame.getAttribute("src")) frame.removeAttribute("src");
    if (frame) frame.hidden = true;
    frameState = null;
    frameStill = false;
    ignoreEnd = false;
    hideVeil(true);
  }

  function clearVideo() {
    loadGen += 1;
    ignoreEnd = true;
    if (video) {
      video.pause();
      video.removeAttribute("src");
      video.removeAttribute("crossorigin");
      try { video.load(); } catch { /* 已经拆掉。 */ }
      video.hidden = true;
    }
    ignoreEnd = false;
  }

  function silenceBus() {
    if (!bus || !liveAmbience || !liveAmbience.context) return;
    const ctx = liveAmbience.context();
    if (!ctx) return;
    const now = ctx.currentTime;
    bus.master.gain.cancelScheduledValues(now);
    bus.master.gain.setValueAtTime(0, now);
    heard = 0;
  }

  function setBusLevel(level) {
    if (!bus || !liveAmbience || !liveAmbience.context) return;
    const ctx = liveAmbience.context();
    if (!ctx) return;
    const now = ctx.currentTime;
    bus.master.gain.cancelScheduledValues(now);
    bus.master.gain.setValueAtTime(level, now);
    heard = level;
  }

  function context() {
    if (!liveAmbience || !liveAmbience.context) return null;
    const ctx = liveAmbience.context();
    if (ctx && ctx.state === "suspended") {
      const pending = ctx.resume();
      if (pending && pending.catch) pending.catch(() => {});
    }
    return ctx;
  }

  function ensureBus(ctx) {
    if (bus || !ctx) return bus;
    bus = buildBus(ctx, art.speakers || []);
    return bus;
  }

  function connectVideo(ctx) {
    if (sourceNode || !ctx || !video) return;
    const graph = ensureBus(ctx);
    const node = ctx.createMediaElementSource(video);
    node.connect(graph.input);
    sourceNode = node;
  }

  function aimEars(camera) {
    const ctx = context();
    if (!ctx || !camera) return;
    camera.getWorldDirection(fwd);
    setListener(ctx.listener, camera.position, fwd);
  }

  function hear(camera, live) {
    const ctx = context();
    if (!ctx || !bus) return;
    aimEars(camera);
    const level = live ? clipVolume : 0;
    if (heard !== level) setBusLevel(level);
    const now = ctx.currentTime;
    const freq = live ? 18000 : 280;
    if (bus.lowpass._heardFreq !== freq) {
      bus.lowpass._heardFreq = freq;
      bus.lowpass.frequency.cancelScheduledValues(now);
      bus.lowpass.frequency.setTargetAtTime(freq, now, 0.08);
    }
  }

  function clearVolumeTimer() {
    if (!volumeTimer) return;
    clearTimeout(volumeTimer);
    volumeTimer = 0;
  }

  function postFrame(data) {
    if (!frame || !frame.contentWindow) return;
    try { frame.contentWindow.postMessage(data, "*"); }
    catch { /* 画面还没挂上。 */ }
  }

  // 只有 YouTube 认父页面的暂停指令。B 站播放器内核没有监听父页消息，发什么都不会停。
  function framePausable() {
    const item = currentItem();
    return !!(item && item.platform === "youtube");
  }

  // 官方播放器要先打招呼、再订阅状态，之后才认指令。和音量那条走同一套。
  function postFrameCommand(func, args) {
    const id = "screen-frame";
    postFrame(JSON.stringify({ event: "listening", id, channel: "widget" }));
    postFrame(JSON.stringify({
      event: "command",
      func: "addEventListener",
      args: ["onStateChange"],
      id,
      channel: "widget",
    }));
    postFrame(JSON.stringify({ event: "command", func, args: args || [], id, channel: "widget" }));
  }

  function clearPauseCheck() {
    if (!pauseCheck) return;
    clearTimeout(pauseCheck);
    pauseCheck = 0;
  }

  // 指令发出去不等于停住了。等一会儿还没收到「已暂停」的状态，先补发一次，
  // 再等不到才按停不住处理：重装成停住帧。
  function armPauseCheck(retried) {
    clearPauseCheck();
    const mine = token;
    pauseCheck = setTimeout(() => {
      pauseCheck = 0;
      if (mine !== token || mode !== "iframe" || !paused) return;
      if (frameState === 2) return;
      if (!retried) {
        postFrameCommand("pauseVideo");
        armPauseCheck(true);
        return;
      }
      mountFrameStill(resumeSec);
    }, 900);
  }

  // 官方播放器的声音不进页面里的视频元素。滑块要另写给播放器。
  function pushFrameVolume() {
    if (mode !== "iframe" || !frame || frame.hidden) return;
    const item = currentItem();
    if (!item) return;
    const n = Math.max(0, Math.min(100, Math.round(clipVolume * 100)));
    if (item.platform === "youtube") {
      postFrame(JSON.stringify({ event: "listening", id: "screen-frame", channel: "widget" }));
      postFrame(JSON.stringify({
        event: "command",
        func: "addEventListener",
        args: ["onStateChange"],
        id: "screen-frame",
        channel: "widget",
      }));
      postFrame(JSON.stringify({ event: "command", func: "setVolume", args: [n] }));
      postFrame(JSON.stringify({ event: "command", func: n > 0 ? "unMute" : "mute", args: [] }));
      return;
    }
    if (item.platform === "bili") {
      postFrame("setPlayer-" + JSON.stringify({ type: "changeVolume", value: { volume: n } }));
    }
  }

  function scheduleFrameVolume() {
    clearVolumeTimer();
    pushFrameVolume();
    let n = 0;
    const kick = () => {
      volumeTimer = 0;
      if (mode !== "iframe") return;
      pushFrameVolume();
      n += 1;
      if (n < 5) volumeTimer = setTimeout(kick, 350 * n);
    };
    volumeTimer = setTimeout(kick, 350);
  }

  function clearCaptionTimer() {
    if (!captionTimer) return;
    clearTimeout(captionTimer);
    captionTimer = 0;
  }

  // setOption("captions","track",{}) 是把字幕关掉；setOption 带 languageCode 才是选轨。
  // 只对 YouTube 发，B 站播放器没有这套消息。
  function pushFrameCaptions() {
    if (mode !== "iframe" || !frame || frame.hidden) return;
    const item = currentItem();
    if (!item || item.platform !== "youtube") return;
    postFrameCommand("setOption", ["captions", "track", {}]);
  }

  function scheduleFrameCaptions() {
    clearCaptionTimer();
    captionsSettled = false;
    pushFrameCaptions();
    let n = 0;
    const kick = () => {
      captionTimer = 0;
      if (mode !== "iframe") return;
      pushFrameCaptions();
      n += 1;
      if (n < 6) captionTimer = setTimeout(kick, 400 + 250 * n);
    };
    captionTimer = setTimeout(kick, 400);
  }

  // 天棚比半层高。脚在厅内竖向范围里就算这一层，不能四舍五入到不存在的上一层。
  function onArtStorey(y) {
    const box = art.lit;
    if (box) return y >= box.minY - 0.35 && y <= box.maxY;
    const base = art.baseY || 0;
    return y >= base - 0.45 && y < base + 16;
  }

  function placedInside(player) {
    if (!player) {
      insideFlag = false;
      return false;
    }
    if (!onArtStorey(player.y)) {
      insideFlag = false;
      return false;
    }
    if (insideFlag) {
      if (player.z > art.curtainZ + 0.4) insideFlag = false;
    } else if (player.z < art.curtainZ - 0.15) {
      insideFlag = true;
    }
    return insideFlag;
  }

  // 手机：把画面摊成 2D 放到画布上面。3D 矩阵里的 iframe 点不着——父层是
  // pointer-events:none 又带着 preserve-3d，命中测试会跳过整个子树，手指落不到播放器里。
  // 摊平之后 view 是普通扁平上下文，plane 用带透视项的 matrix3d 就是一张真正的透视四边形：
  // 四个角各归各位，正好压在画布上那块「洞」（幕布画面矩形）的四个角上；不让它再缩进视口——
  // 手机竖屏装不下整块幕布时就是裁掉两侧，画面与幕布始终严丝合缝，右下角也不再跟着视线漂。
  // 点按照样进得去（iOS 只认嵌播器里那一次点按）。
  function presentFlat(camera) {
    let w = picture.w * pxPerM;
    let h = picture.h * pxPerM;
    const hw = picture.w / 2;
    const hh = picture.h / 2;
    const corners = [[-hw, hh], [hw, hh], [-hw, -hh], [hw, -hh]];
    const pts = [];
    for (let i = 0; i < 4; i++) {
      flatV.set(screen.x + corners[i][0], screen.y + corners[i][1], screen.z);
      flatView.copy(flatV).applyMatrix4(camera.matrixWorldInverse);
      // 画面在镜头后面（转身走开时）没法投影，退回 3D 那条路，免得翻出一个假矩形。
      if (flatView.z > -0.2) return false;
      flatV.project(camera);
      pts.push([(flatV.x * 0.5 + 0.5) * width, (-flatV.y * 0.5 + 0.5) * height]);
    }
    // 洞和画面矩形一样大，四角正好压上去时，斜边那半像素的采样会把底下的白板透出来，
    // 看着就是视频四周一圈白线。四个角沿「画面中心 → 角」的方向各推出去 2px，画面压过
    // 板边一点点，白线就没了；2px 在整块幕布上肉眼看不出差别。
    const midX = (pts[0][0] + pts[1][0] + pts[2][0] + pts[3][0]) / 4;
    const midY = (pts[0][1] + pts[1][1] + pts[2][1] + pts[3][1]) / 4;
    for (let i = 0; i < 4; i++) {
      const dx = pts[i][0] - midX;
      const dy = pts[i][1] - midY;
      const len = Math.hypot(dx, dy);
      if (len < 1) continue;
      pts[i][0] += (dx / len) * 2;
      pts[i][1] += (dy / len) * 2;
    }
    // 单位方块 → 四角的射影映射：x = (a11 u + a21 v + a31) / (s u + t v + 1)。
    // 前两个角定 a11/a12；第三、四个角联立解 s、t，解出来八个系数就齐了。
    const p0 = pts[0];
    const p1 = pts[1];
    const p2 = pts[2];
    const p3 = pts[3];
    // 元素尺寸：元素按 100px/米 摆是 2133px 宽，缩放下来播放器自己的播放键只剩十来个
    // 像素，手指够不着。摊平的头一帧把元素改成四角在屏幕上的实际大小（1:1），播放器按
    // 真机尺寸排版，播放键、进度条都是正常大小。手机竖屏整块幕布比视口宽，元素跟着
    // 变宽，超出的两侧裁在视口外——画面中心（播放键）始终在视口里。
    if (!flatSized) {
      flatSized = true;
      const qw = Math.round(Math.max(
        Math.hypot(p1[0] - p0[0], p1[1] - p0[1]),
        Math.hypot(p3[0] - p2[0], p3[1] - p2[1]),
      ));
      const qh = Math.round(Math.max(
        Math.hypot(p2[0] - p0[0], p2[1] - p0[1]),
        Math.hypot(p3[0] - p1[0], p3[1] - p1[1]),
      ));
      if (qw > 80 && qh > 45) {
        plane.style.width = qw + "px";
        plane.style.height = qh + "px";
        planeBoxW = qw;
        planeBoxH = qh;
        w = qw;
        h = qh;
      }
    } else if (planeBoxW > 0 && planeBoxH > 0) {
      // 尺寸在 applyAspect / 摊平首帧写入时就记下了，和 offsetWidth/offsetHeight 一样是取整后的
      // 布局尺寸；不再每帧读 offsetWidth 强迫浏览器先排版再算矩阵。
      w = planeBoxW;
      h = planeBoxH;
    }
    const A = p1[0] - p3[0];
    const B = p2[0] - p3[0];
    const C = p3[0] - p1[0] - p2[0] + p0[0];
    const D = p1[1] - p3[1];
    const E = p2[1] - p3[1];
    const F = p3[1] - p1[1] - p2[1] + p0[1];
    const det = A * E - B * D;
    if (Math.abs(det) < 1e-6) return false;
    const s = (C * E - B * F) / det;
    const t = (A * F - C * D) / det;
    const a11 = p1[0] - p0[0] + s * p1[0];
    const a21 = p2[0] - p0[0] + t * p2[0];
    const a12 = p1[1] - p0[1] + s * p1[1];
    const a22 = p2[1] - p0[1] + t * p2[1];
    applyViewTransform("none");
    applyViewStyle("flat");
    applyPlaneOrigin("0 0");
    // 元素像素坐标要折进分母：u = X / w、v = Y / h。
    applyPlaneTransform("matrix3d(" +
      (a11 / w) + "," + (a12 / w) + ",0," + (s / w) + "," +
      (a21 / h) + "," + (a22 / h) + ",0," + (t / h) + "," +
      "0,0,1,0," +
      p0[0] + "," + p0[1] + ",0,1)");
    return true;
  }

  // 四个样式属性各自记住最后一次亲手写进去的值，同值不重写。只在 present()/presentFlat()
  // 里改这三层元素的 transform 相关属性，所以这份账不会和 DOM 走散。
  function applyViewTransform(value) {
    if (value === shownViewTransform) return;
    shownViewTransform = value;
    view.style.transform = value;
  }
  function applyViewStyle(value) {
    if (value === shownViewStyle) return;
    shownViewStyle = value;
    view.style.transformStyle = value;
  }
  function applyPlaneOrigin(value) {
    if (value === shownPlaneOrigin) return;
    shownPlaneOrigin = value;
    plane.style.transformOrigin = value;
  }
  function applyPlaneTransform(value) {
    if (value === shownPlaneTransform) return;
    shownPlaneTransform = value;
    plane.style.transform = value;
  }

  // 输入快照完全一致时跳过整段重算与样式写入：镜头没动、幕布没动、画布尺寸和画面矩形没变，
  // 写进去的 CSS 矩阵必然和上一帧一模一样。逐项用严格相等比，不用拼字符串当指纹。
  function samePresentation(camera) {
    if (!presented || lastFlat !== flatPicture || lastFlatSized !== flatSized) return false;
    if (lastWidth !== width || lastHeight !== height) return false;
    if (lastPictureW !== picture.w || lastPictureH !== picture.h) return false;
    const inv = camera.matrixWorldInverse.elements;
    const proj = camera.projectionMatrix.elements;
    for (let i = 0; i < 16; i++) {
      if (lastInverse[i] !== inv[i] || lastProjection[i] !== proj[i]) return false;
    }
    return true;
  }
  function rememberPresentation(camera) {
    presented = true;
    lastFlat = flatPicture;
    lastFlatSized = flatSized;
    lastWidth = width;
    lastHeight = height;
    lastPictureW = picture.w;
    lastPictureH = picture.h;
    lastInverse.set(camera.matrixWorldInverse.elements);
    lastProjection.set(camera.projectionMatrix.elements);
  }

  function present(camera) {
    if (!mount || mount.hidden || !view || !plane) return;
    // camera.updateMatrixWorld(true) 会同时刷新 camera.matrixWorldInverse（Camera 的覆写），
    // 以前这里又 copy + invert 了一遍是重复的。anchor 的世界矩阵在创建时已经算好、之后不变。
    camera.updateMatrixWorld(true);
    if (samePresentation(camera)) return;
    if (flatPicture && presentFlat(camera)) {
      rememberPresentation(camera);
      return;
    }
    applyPlaneOrigin("");
    applyViewStyle("");
    const fov = camera.projectionMatrix.elements[5] * (height / 2);
    applyViewTransform("perspective(" + fov + "px) translateZ(" + fov + "px)" +
      getCameraCSSMatrix(camera.matrixWorldInverse) +
      "translate(" + (width / 2) + "px," + (height / 2) + "px)");
    applyPlaneTransform(objectCss);
    rememberPresentation(camera);
  }

  // 这里原来有 bodyBeforeScreen() + occludeBody()：第三人称站到幕布前时，把
  // #screen-mount 剪掉一块跟着人影走的矩形，让身子不被视频盖住。2026-11-26 实测
  // 它帮不上忙，只会添乱：身子是画布里不透明的网格，画布那块「洞」
  // （meshes.js 的 art-screen-hole，只在深度测试通过处清 alpha）本来就绕开了身子，
  // 身子自带压在视频上面的效果；而剪掉的矩形在人身四周露出一圈页面底色（浅蓝），
  // 坐姿相机退不开时这个矩形还会胀满全屏，整块画面就成了纯蓝。
  // 所以整块删掉；clearBodyHole() 留着给 hideMount()/dimPicture() 收尾。

  function currentItem() {
    return playlist[index] || null;
  }

  function currentTimeSec() {
    if (mode === "video" && video && video.getAttribute("src")) return video.currentTime || 0;
    if (stamp) return Math.max(0, (performance.now() - stamp) / 1000);
    return resumeSec;
  }

  function paintProgress() {
    const now = currentTimeSec();
    if (timeEl && !scrubbing) timeEl.textContent = formatTime(now);
    if (durEl) durEl.textContent = duration > 0 ? formatTime(duration) : "—";
    if (seek && !scrubbing) {
      seek.disabled = !(duration > 0);
      seek.value = duration > 0 ? String(Math.max(0, Math.min(1000, Math.round(now / duration * 1000)))) : "0";
    }
  }

  // ── 播放列表 ────────────────────────────────────────────────────
  // 每一条除了平台和 id，还带 title / author / seconds 三个可选字段：
  // 能从网上问到的填上，问不到的留空，界面按平台给个兜底，不挡播放。

  function parseItem(raw) {
    const item = parseLine(raw);
    if (item && item.platform && !item.error) item.url = firstUrl(raw);
    return item;
  }

  function itemUrl(item) {
    if (!item) return "";
    if (item.url) return item.url;
    if (item.platform === "youtube") return "https://www.youtube.com/watch?v=" + item.id;
    if (item.platform === "bili") {
      const base = item.bvid
        ? "https://www.bilibili.com/video/" + item.bvid
        : "https://www.bilibili.com/video/av" + item.aid;
      return base + (item.page > 1 ? "?p=" + item.page : "");
    }
    return "";
  }

  function readStore() {
    let data = null;
    try { data = JSON.parse(localStorage.getItem(CLIPS_KEY) || "null"); }
    catch { data = null; }
    if (!data || typeof data !== "object") return;
    if (Array.isArray(data.local)) {
      for (let i = 0; i < data.local.length; i++) {
        const row = data.local[i];
        const url = typeof row === "string" ? row : (row && typeof row.url === "string" ? row.url : "");
        const item = url ? parseItem(url) : null;
        if (item && !item.error) localItems.push(item);
      }
    }
    if (Array.isArray(data.hidden)) {
      hiddenKeys = data.hidden.filter((key) => typeof key === "string" && key);
    }
    if (data.meta && typeof data.meta === "object") {
      Object.keys(data.meta).forEach((key) => {
        const row = data.meta[key];
        if (!row || typeof row !== "object") return;
        metaCache[key] = {
          title: typeof row.title === "string" ? row.title : "",
          author: typeof row.author === "string" ? row.author : "",
          seconds: Number(row.seconds) > 0 ? Math.round(Number(row.seconds)) : 0,
        };
      });
    }
  }

  // 只留还用得着的元数据，删掉的条目连标题一起清掉，免得越攒越多。
  function saveStore() {
    const keep = {};
    roomItems.forEach((item) => { keep[trackKey(item)] = 1; });
    localItems.forEach((item) => { keep[trackKey(item)] = 1; });
    // 后台已经撤掉的链接，本机那条「别再显示」的记录也没用了。
    // 后台清单还没到（roomItems 空）时先别动 hidden，不然刚删过的条目会冒回来。
    if (roomItems.length) hiddenKeys = hiddenKeys.filter((key) => keep[key]);
    hiddenKeys.forEach((key) => { keep[key] = 1; });
    const meta = {};
    Object.keys(metaCache).forEach((key) => { if (keep[key]) meta[key] = metaCache[key]; });
    metaCache = meta;
    try {
      localStorage.setItem(CLIPS_KEY, JSON.stringify({
        local: localItems.map(itemUrl),
        hidden: hiddenKeys,
        meta: metaCache,
      }));
    } catch { /* 浏览器不许存就只活这一趟。 */ }
  }

  // 补上本地记着的标题、作者、时长。返回副本，别把后台给的那份改花了——
  // 改花了下次比对会以为后台换了单。
  function decorate(item) {
    if (!item) return item;
    const out = Object.assign({}, item);
    const meta = metaCache[trackKey(out)];
    if (!meta) return out;
    if (!out.title && meta.title) out.title = meta.title;
    if (!out.author && meta.author) out.author = meta.author;
    if (!(out.seconds > 0) && meta.seconds > 0) out.seconds = meta.seconds;
    return out;
  }

  function buildPool() {
    const out = [];
    const seen = {};
    const add = (item) => {
      if (!item) return;
      const key = trackKey(item);
      if (!key || seen[key]) return;
      seen[key] = 1;
      if (hiddenKeys.indexOf(key) >= 0) return;
      out.push(item);
    };
    roomItems.forEach(add);
    localItems.forEach(add);
    return out.map(decorate);
  }

  // 列表变了（加、删、后台换单）就重建一次。正在放的那条按 key 找回来，
  // 找不到说明它被撤掉了，先停，再落到同位置的另一条上。
  function refresh() {
    const cur = playlist[index];
    const key = cur ? trackKey(cur) : "";
    playlist = buildPool();
    if (!playlist.length) {
      index = 0;
      if (mode !== "idle") stop();
      paintClips();
      markCurrent();
      paintProgress();
      return;
    }
    let at = key ? playlist.findIndex((it) => trackKey(it) === key) : -1;
    if (at < 0 && key && mode !== "idle") stop();
    if (at < 0) at = Math.min(index, playlist.length - 1);
    index = at;
    paintClips();
    markCurrent();
    paintProgress();
  }

  function clipTitle(item) {
    if (item.title) return item.title;
    if (item.platform === "bili") {
      const id = item.bvid || (item.aid ? "av" + item.aid : "");
      return "B站视频" + (id ? " " + id : "") + (item.page > 1 ? " · 第" + item.page + "集" : "");
    }
    return "YouTube 视频";
  }

  function clipMeta(item) {
    return (item.seconds > 0 ? formatTime(item.seconds) : "时长 —") + " · " + (item.author || "作者未知");
  }

  function clipRow(item, i) {
    const key = trackKey(item);
    const li = document.createElement("li");
    li.className = "clip";
    li.dataset.key = key;
    const pick = document.createElement("button");
    pick.type = "button";
    pick.className = "clip-pick";
    pick.dataset.index = String(i);
    pick.innerHTML = '<span class="clip-play" aria-hidden="true"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3.2 2.1 9.9 6l-6.7 3.9Z" fill="currentColor"/></svg></span>';
    const copy = document.createElement("span");
    copy.className = "clip-copy";
    const title = document.createElement("span");
    title.className = "clip-title";
    title.textContent = clipTitle(item);
    const meta = document.createElement("span");
    meta.className = "clip-meta";
    meta.textContent = clipMeta(item);
    copy.appendChild(title);
    copy.appendChild(meta);
    pick.appendChild(copy);
    const del = document.createElement("button");
    del.type = "button";
    del.className = "clip-del";
    del.dataset.key = key;
    del.title = "删除这条视频";
    del.setAttribute("aria-label", "删除 " + clipTitle(item));
    del.textContent = "×";
    li.appendChild(pick);
    li.appendChild(del);
    return li;
  }

  function paintClips() {
    if (!list) return;
    const top = list.scrollTop;
    list.textContent = "";
    const frag = document.createDocumentFragment();
    for (let i = 0; i < playlist.length; i++) frag.appendChild(clipRow(playlist[i], i));
    list.appendChild(frag);
    if (emptyNote) emptyNote.hidden = playlist.length > 0;
    list.scrollTop = top;
    paintClipsFade();
  }

  // 播放列表上下还有没有没露出来的内容：有就让那一头显渐变，滚到头就收起来（渐变本身写在 museum.css）。
  // 两边各留 1px 容差：scrollTop 和可视高度都是取整过的，正好卡在边上时会来回抖。
  function paintClipsFade() {
    if (!clipsWrap) return;
    const over = list.scrollHeight - list.clientHeight;
    if (over < 2) {
      clipsWrap.classList.remove("more-top", "more-bottom");
      return;
    }
    clipsWrap.classList.toggle("more-top", list.scrollTop > 1);
    clipsWrap.classList.toggle("more-bottom", list.scrollTop < over - 1);
  }

  function paintRow(key) {
    if (!list) return;
    const rows = list.children;
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].dataset.key !== key) continue;
      const item = playlist.find((it) => trackKey(it) === key);
      if (!item) return;
      const title = rows[i].querySelector(".clip-title");
      const meta = rows[i].querySelector(".clip-meta");
      if (title) title.textContent = clipTitle(item);
      if (meta) meta.textContent = clipMeta(item);
      return;
    }
  }

  function markCurrent() {
    if (!list) return;
    const key = playlist[index] ? trackKey(playlist[index]) : "";
    const rows = list.children;
    for (let i = 0; i < rows.length; i++) {
      const on = !!key && rows[i].dataset.key === key;
      rows[i].classList.toggle("on", on);
      if (on) rows[i].setAttribute("aria-current", "true");
      else rows[i].removeAttribute("aria-current");
    }
  }

  function mergeMeta(key, meta) {
    if (!key || !meta) return;
    const cur = metaCache[key] || { title: "", author: "", seconds: 0 };
    const next = {
      title: cur.title || meta.title || "",
      author: cur.author || meta.author || "",
      seconds: cur.seconds > 0 ? cur.seconds : (meta.seconds > 0 ? Math.round(meta.seconds) : 0),
    };
    if (next.title === cur.title && next.author === cur.author && next.seconds === cur.seconds) return;
    metaCache[key] = next;
    saveStore();
    // decorate 返回副本，得把列表里那一条换掉，界面才会显示新标题。
    playlist = playlist.map((item) => (trackKey(item) === key ? decorate(item) : item));
    paintRow(key);
  }

  function rememberSeconds(item, sec) {
    if (!item || !(sec > 0)) return;
    mergeMeta(trackKey(item), { seconds: sec });
  }

  function fetchTimeout(url, ms) {
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    const timer = setTimeout(() => { if (ctrl) ctrl.abort(); }, ms || 6000);
    return fetch(url, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: ctrl ? ctrl.signal : undefined,
    }).then((res) => (res && res.ok ? res.json() : null)).finally(() => clearTimeout(timer));
  }

  function fetchYouTubeMeta(item) {
    const watch = "https://www.youtube.com/watch?v=" + encodeURIComponent(item.id);
    return fetchTimeout("https://www.youtube.com/oembed?format=json&url=" + encodeURIComponent(watch))
      .then((data) => {
        if (!data || !data.title) return null;
        return { title: String(data.title), author: data.author_name ? String(data.author_name) : "" };
      })
      .catch(() => null);
  }

  function fetchBiliMeta(item) {
    const query = item.bvid
      ? "bvid=" + encodeURIComponent(item.bvid)
      : "aid=" + encodeURIComponent(item.aid);
    return fetchTimeout("https://api.bilibili.com/x/web-interface/view?" + query)
      .then((data) => {
        if (!data || Number(data.code) !== 0 || !data.data) return null;
        const info = data.data;
        const pages = Array.isArray(info.pages) ? info.pages : [];
        const page = pages[Math.max(0, (item.page || 1) - 1)] || pages[0] || null;
        return {
          title: info.title ? String(info.title) : "",
          author: info.owner && info.owner.name ? String(info.owner.name) : "",
          seconds: page && page.duration > 0 ? Number(page.duration) : (info.duration > 0 ? Number(info.duration) : 0),
        };
      })
      .catch(() => null);
  }

  // 缺什么补什么。标题问不到就一直是平台兜底，但秒数还能从播放器里补。
  function loadMeta(item) {
    if (!item) return;
    const key = trackKey(item);
    const known = metaCache[key] || {};
    if (!known.title && !metaPending[key] && !metaTried[key]) {
      const ask = item.platform === "youtube"
        ? fetchYouTubeMeta(item)
        : item.platform === "bili"
          ? fetchBiliMeta(item)
          : null;
      if (ask) {
        metaPending[key] = 1;
        metaTried[key] = 1;
        ask.then((meta) => { if (meta) mergeMeta(key, meta); })
          .catch(() => {})
          .finally(() => { delete metaPending[key]; });
      }
    }
    const secKey = "s:" + key;
    if (!(known.seconds > 0) && item.platform === "bili" && !metaTried[secKey]) {
      metaTried[secKey] = 1;
      fetchBiliDuration(item).then((sec) => rememberSeconds(item, sec)).catch(() => {});
    }
  }

  function captureIframeTime() {
    if (!stamp) return;
    resumeSec = Math.max(0, (performance.now() - stamp) / 1000);
    if (duration && resumeSec > duration) resumeSec = duration;
    stamp = 0;
  }

  function mountIframe(seconds) {
    const item = currentItem();
    if (!frame || !item) return;
    const t = Math.max(0, seconds || 0);
    clearVideo();
    frameState = null;
    frameStill = false;
    frame.hidden = false;
    hideVeil(true);
    frame.src = frameSrc(item, t, false);
    stamp = performance.now() - t * 1000;
    scheduleFrameVolume();
    scheduleFrameCaptions();
    // 嵌播拿不到画面比例，按 16:9 铺满。B 站和 YouTube 的播放器本身就是 16:9。
    applyAspect(16 / 9);
    showMount();
    liveMount(true);
    armEndTimer();
  }

  // 暂停时幕布上要留那一帧。YouTube 认 pauseVideo，原地就停住了；B 站嵌播器不认，
  // 只能换一个 autoplay=0 的播放器重新装到这一秒，让它自己停住。

  function mountFrameStill(seconds) {
    const item = currentItem();
    if (!frame || !item) return;
    const t = Math.max(0, seconds || 0);
    clearEndTimer();
    clearVideo();
    frameState = null;
    frameStill = true;
    frame.hidden = false;
    // 先把这层摆上去，隔一两帧再换 src。换 src 那一下主线程正在处理导航，
    // 同一帧里改样式会被压到后面，幕布先黑一段才轮到这里——分两帧就没这个空档。
    const gen = ++veilGen;
    showVeil(t);
    let swapped = false;
    const swap = () => {
      if (swapped || gen !== veilGen || !frame) return;
      swapped = true;
      frame.src = frameSrc(item, t, false, true);
      scheduleFrameCaptions();
      frame.addEventListener("load", () => {
        if (gen !== veilGen) return;
        // load 只说明文档到了，播放器还要再装配一会儿才有画面。
        // 再压一会儿，别一 load 就撤：撤早了正好把黑的那一段露出来。
        setTimeout(() => {
          if (gen === veilGen) hideVeil(false);
        }, 700);
      }, { once: true });
    };
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => requestAnimationFrame(swap));
    // 后台标签页里 rAF 不来，留个死期。
    setTimeout(swap, 120);
    // 万一 load 不来（内核卡住、被拦），到点也把幕布交回去，别留一块假画面。
    veilGuard = setTimeout(() => {
      veilGuard = 0;
      if (gen === veilGen) hideVeil(false);
    }, 4000);
    // 停住的那一帧秒数不走：stamp 归零，currentTimeSec() 就只认 resumeSec。
    stamp = 0;
    resumeSec = t;
    applyAspect(16 / 9);
    showMount();
    liveMount(true);
    paintProgress();
  }

  function clearEndTimer() {
    if (!endTimer) return;
    clearTimeout(endTimer);
    endTimer = 0;
  }

  // B 站墙钟从装上播放器就开始走，比正片早。提前收会把片子掐掉，改成到点后再多等一会儿。
  // YouTube 仍提前最多 0.25 秒，赶在推荐页出现前收掉。
  function endAhead() {
    if (!(duration > 0)) return 0;
    const item = currentItem();
    if (item && item.platform === "bili") return -8;
    return Math.min(0.25, duration / 2);
  }

  function armEndTimer() {
    clearEndTimer();
    if (mode !== "iframe" || paused || !(duration > 0) || !stamp) return;
    const mine = token;
    const wait = Math.max(0, (duration - currentTimeSec() - endAhead()) * 1000);
    const handle = setTimeout(() => {
      if (endTimer === handle) endTimer = 0;
      if (mine !== token || mode !== "iframe" || paused) return;
      onClipDone();
    }, wait);
    endTimer = handle;
  }

  function seekTo(sec) {
    clearEndTimer();
    const t = Math.max(0, Number(sec) || 0);
    resumeSec = duration > 0 ? Math.min(duration, t) : t;
    if (mode === "video" && video && video.getAttribute("src")) {
      try { video.currentTime = resumeSec; } catch { /* 元数据还没到。 */ }
      stamp = performance.now() - resumeSec * 1000;
      paintProgress();
      return;
    }
    if (mode === "iframe" && paused) {
      // 暂停时拖进度：YouTube 让播放器自己跟着跳；B 站挂的是「停住帧」，
      // 只能按新秒数重新装一次（帧还在下就先把 src 收掉，回厅时 tick 重新摆）。
      if (frameStill) {
        if (insideNow) mountFrameStill(resumeSec);
        else clearIframe();
      } else if (frame && frame.getAttribute("src")) {
        postFrameCommand("seekTo", [resumeSec, true]);
        stamp = 0;
      }
      paintProgress();
      return;
    }
    if (mode === "iframe" && !paused && insideNow) mountIframe(resumeSec);
    else stamp = 0;
    paintProgress();
  }

  function startVideo(url, mine) {
    return new Promise((resolve) => {
      if (!video || mine !== token) {
        resolve(false);
        return;
      }
      const gen = loadGen;
      tryingVideo = true;
      // B 站 CDN 只放行空 Referer 或站内 Referer，带上本地来源会被 403。
      video.setAttribute("referrerpolicy", "no-referrer");
      let done = false;
      const finish = (ok) => {
        if (done) return;
        done = true;
        video.removeEventListener("loadedmetadata", onMeta);
        video.removeEventListener("error", onErr);
        // 已经换曲时，视频元素归新曲目，这里不能拆，也不能改探测标记。
        if (mine !== token) {
          resolve(false);
          return;
        }
        tryingVideo = false;
        if (gen !== loadGen) {
          resolve(false);
          return;
        }
        if (!ok && mode !== "video") clearVideo();
        resolve(ok);
      };
      const onErr = () => finish(false);
      const onMeta = () => {
        if (mine !== token || gen !== loadGen) {
          finish(false);
          return;
        }
        let at = currentTimeSec();
        if (duration > 0 && at > duration) at = duration;
        clearIframe();
        mode = "video";
        clearEndTimer();
        if (Number.isFinite(video.duration) && video.duration > 0) {
          duration = video.duration;
          rememberSeconds(currentItem(), duration);
        }
        if (at > 0.35) {
          try { video.currentTime = at; } catch { /* 还不能拖。 */ }
          resumeSec = at;
        }
        video.volume = clipVolume;
        video.hidden = false;
        // 有元数据就知道片源真实比例，黑边按它留。
        if (video.videoWidth > 0 && video.videoHeight > 0) {
          applyAspect(video.videoWidth / video.videoHeight);
        }
        if (video.crossOrigin) {
          try { connectVideo(context()); } catch { /* 跨域音轨接不上时，元素自己出声。 */ }
        }
        if (video) video.volume = elementVolume();
        if (insideNow && !paused) {
          const pending = video.play();
          if (pending && pending.catch) pending.catch(() => {});
        }
        paintProgress();
        finish(true);
      };
      video.addEventListener("loadedmetadata", onMeta);
      video.addEventListener("error", onErr);
      setTimeout(() => finish(false), 7000);
      corsOk(url).then((ok) => {
        if (done || mine !== token || gen !== loadGen) return;
        if (ok) video.crossOrigin = "anonymous";
        else video.removeAttribute("crossorigin");
        video.src = url;
      }).catch(() => finish(false));
    });
  }

  function playIndex(i) {
    if (!playlist.length) return;
    clearEndTimer();
    clearPauseCheck();
    startedAt = performance.now();
    index = (i % playlist.length + playlist.length) % playlist.length;
    const item = playlist[index];
    markCurrent();
    token += 1;
    const mine = token;
    paused = false;
    tryingVideo = false;
    resumeSec = 0;
    stamp = 0;
    duration = 0;
    clearVideo();
    clearIframe();
    silenceBus();
    mode = "iframe";
    if (insideNow) mountIframe(0);
    paintProgress();
    if (item.platform !== "bili") return;
    fetchBiliDuration(item).then((seconds) => {
      if (mine !== token || !(seconds > 0) || duration > 0) return;
      duration = seconds;
      rememberSeconds(item, seconds);
      paintProgress();
      if (mode === "iframe") armEndTimer();
    }).catch(() => {});
    lookupBili(item).then(async (info) => {
      if (mine !== token) return;
      if (info && info.duration && !(duration > 0)) {
        duration = info.duration;
        rememberSeconds(item, info.duration);
        paintProgress();
        if (mode === "iframe") armEndTimer();
      }
      if (!info || !info.url) return;
      const ok = await startVideo(info.url, mine);
      if (mine !== token) return;
      if (!ok && mode !== "video") {
        mode = "iframe";
        if (insideNow && !paused && !(frame && frame.getAttribute("src"))) mountIframe(resumeSec);
      }
    }).catch(() => {});
  }

  // 把输入框里的一条链接加进本机列表。重复的直接提出来，不重复添加。
  function addClip() {
    const raw = input ? input.value.trim() : "";
    if (!raw) {
      fail("先贴一个视频链接。");
      return;
    }
    const item = parseItem(raw);
    if (!item) {
      fail("认不出这条链接。请贴 B 站或 YouTube 的视频地址。");
      return;
    }
    if (item.error) {
      fail(item.error);
      return;
    }
    // 第一次自加链接时把边界说清楚：只存本机、不上传；点取消就不加，输入框留着。
    let noticeSeen = false;
    try { noticeSeen = localStorage.getItem(ADD_NOTICE_KEY) === "1"; } catch {}
    if (!noticeSeen) {
      const ok = window.confirm(
        "你粘贴的链接只保存在这台设备，不会上传，也不会进入放映厅的共享片单。\n\n" +
        "请确认你有权公开播放这条视频；不要添加盗版影视、付费内容或他人未授权作品。\n\n" +
        "继续添加？"
      );
      if (!ok) return;
      try { localStorage.setItem(ADD_NOTICE_KEY, "1"); } catch {}
    }
    const key = trackKey(item);
    if (hiddenKeys.indexOf(key) >= 0) {
      // 之前删掉的后台条目：再加一次就是把它放回来，不用另存一份。
      hiddenKeys = hiddenKeys.filter((it) => it !== key);
      saveStore();
      refresh();
      fail("");
      if (input) input.value = "";
      return;
    }
    if (playlist.some((it) => trackKey(it) === key)) {
      fail("这条已经在播放列表里了。");
      return;
    }
    localItems.push(item);
    saveStore();
    refresh();
    fail("");
    if (input) input.value = "";
    loadMeta(item);
  }

  function removeClip(key) {
    if (!key) return;
    const cur = playlist[index];
    const playing = !!cur && trackKey(cur) === key;
    // 两头都清：自己加的从 local 删，后台那条只在本机记一笔「别再显示」。
    // 同一条既在后台又在 local 时（后台后来也加了这条），两边都要处理，不然删不干净。
    localItems = localItems.filter((it) => trackKey(it) !== key);
    let inRoom = false;
    for (let i = 0; i < roomItems.length; i++) {
      if (trackKey(roomItems[i]) === key) { inRoom = true; break; }
    }
    if (inRoom && hiddenKeys.indexOf(key) < 0) hiddenKeys.push(key);
    saveStore();
    if (playing && mode !== "idle") stop();
    refresh();
    fail("");
  }

  function onPlay() {
    if (!playlist.length) {
      fail("播放列表是空的，先贴一条视频链接。");
      return;
    }
    fail("");
    if (mode !== "idle" && paused) {
      resumePlayback();
      return;
    }
    if (mode !== "idle") return;
    playIndex(index || 0);
  }

  function pausePlayback() {
    if (mode === "idle" || paused) return;
    clearEndTimer();
    if (mode === "video") {
      resumeSec = video ? (video.currentTime || 0) : resumeSec;
      if (video) video.pause();
      paused = true;
    } else if (mode === "iframe") {
      captureIframeTime();
      paused = true;
      if (framePausable()) {
        // 画面留在那一帧，声音和秒数一起停住。
        postFrameCommand("pauseVideo");
        showMount();
        armPauseCheck();
      } else {
        // B 站嵌播器不认父页面的暂停指令：换个 autoplay=0 的播放器重新装到这一秒，
        // 让它自己停住——幕布上还是这条片子的那一帧。
        mountFrameStill(resumeSec);
      }
    }
    silenceBus();
    paintProgress();
  }

  function resumePlayback() {
    if (!playlist.length) {
      onPlay();
      return;
    }
    if (mode === "idle") {
      playIndex(index || 0);
      return;
    }
    paused = false;
    clearPauseCheck();
    if (mode === "video") {
      if (insideNow && video && video.getAttribute("src")) {
        showMount();
        const pending = video.play();
        if (pending && pending.catch) pending.catch(() => {});
      }
    } else if (insideNow) {
      if (frame && frame.getAttribute("src") && !frameStill) {
        // 播放器还挂在幕布上（YouTube 真暂停），从停住那一刻接着放，不用重装。
        // resumeSec 是准的：暂停后拖过进度条就以它为准。
        postFrameCommand("seekTo", [resumeSec, true]);
        postFrameCommand("playVideo");
        stamp = performance.now() - resumeSec * 1000;
        armEndTimer();
      } else {
        // B 站挂的是「停住帧」，要换回会自己播的播放器。
        mountIframe(resumeSec);
      }
    }
    paintProgress();
  }

  function step(dir) {
    if (!playlist.length) {
      fail("播放列表是空的，先贴一条视频链接。");
      return;
    }
    playIndex(index + dir);
  }

  function stop() {
    clearEndTimer();
    clearPauseCheck();
    token += 1;
    mode = "idle";
    paused = false;
    tryingVideo = false;
    resumeSec = 0;
    stamp = 0;
    duration = 0;
    leaveAt = 0;
    clearPictureDim();
    clearVideo();
    clearIframe();
    // 收回 16:9。下一次开演再按新片源的比例重铺。
    applyAspect(16 / 9);
    hideMount();
    silenceBus();
    if (liveAmbience && liveAmbience.duck) liveAmbience.duck(1);
    fail("");
    paintProgress();
  }

  function open() {
    if (!gate) return;
    if (hooks && hooks.onOpen) hooks.onOpen();
    gate.hidden = false;
    // 正收着的时候又打开：撤销退场，别让兜底定时器过一会儿把卡片重新藏起来。
    clearTimeout(gateCloseTimer);
    gateClosing = false;
    gate.classList.remove("gate-out");
    // 先把卡片里的布局都摊完，最后再挂 .gate-in（用户 m00549 报动画卡顿）：
    // paintClips / fitGate 会读写尺寸、写 top 和 height，如果在动画已经开始之后才做，
    // 头几帧会插进一次同步布局，看上去就是起手一顿。顺序反过来，动画一开始就是稳定版式。
    fail("");
    paintClips();
    markCurrent();
    paintProgress();
    fitGate();
    // 高度要等 fitGate 写完再量：列表可视高度变了，上下哪头还有内容也跟着变。
    paintClipsFade();
    // 从停位左边 60px 处淡进来（样式在 museum.css 的 #screen-gate.gate-in）。关着的时候类已经摘过，
    // 这里再摘一次并强制回流，接着挂上，重开时 keyframes 才会从头放，而不是一直停在结束帧。
    gate.classList.remove("gate-in");
    void gate.offsetWidth;
    gate.classList.add("gate-in");
    if (hooks && hooks.releaseLook) hooks.releaseLook();
    // 打开时不去点「粘贴链接」那一格（用户 m00333 要求）：一开卡就闪光标、手机上还弹键盘顶掉半张卡。
    // 要贴链接点一下输入框就行；卡里其它按钮照旧可以 Tab 过去。
  }

  // 退场收尾：动画放完（或没动画、等不到 animationend）才真正把卡片藏掉。幂等，两边都能调。
  function finishClose() {
    if (!gate || !gateClosing) return;
    clearTimeout(gateCloseTimer);
    gateClosing = false;
    gate.hidden = true;
    gate.classList.remove("gate-out");
  }

  function closeDialog() {
    if (!gate || gate.hidden || gateClosing) return;
    // 收起也淡一段：透明度退回 0、同时往左退 60px，再 hidden（样式在 museum.css 的 #screen-gate.gate-out）。
    // 这 0.32s 里 #lower 那条 :has 已经不看这张卡了，左下角同一节奏滑回原位。
    gateClosing = true;
    gate.classList.remove("gate-in");
    gate.classList.add("gate-out");
    // 系统关了动效（prefers-reduced-motion 那条把 animation 归零）时不会来 animationend，直接收。
    if (getComputedStyle(gate).animationName === "none") {
      finishClose();
      return;
    }
    // 动画被打断、页面切后台都可能等不到 animationend，兜一层超时；先到先算，另一路会被幂等挡掉。
    // 380 比动画的 320ms 多留一点余量：小于 320 会在滑到一半时就把卡片 hidden 掉。以后改 duration 记得一起改。
    gateCloseTimer = setTimeout(finishClose, 380);
  }

  // 卡片上边跟右边那张汉堡卡对在同一条线上——它俩都从左上角胶囊下面开始，不是更靠屏幕顶边；
  // 底边也跟汉堡卡（#corner 的底边）对在同一条线上。所以卡片是撑满这两条线的固定高度，
  // 不是「最多这么高」：内容少时多出来的地方全给中间的播放列表，播放键和它下面那些贴着底边。
  // 汉堡卡的顶边量 #dock（= #corner-bar 底下 + 8 的那一行），量不到就用「菜单按钮底 + 8」兜底；
  // 左边贴着屏幕留 CSS 那道边距。高度要按量到的顶边和 #corner 底边现算（窗口转屏、地址栏收起都会变）。
  function fitGate() {
    if (!gate || gate.hidden) return;
    gate.style.left = "";
    gate.style.top = "";
    gate.style.width = "";
    gate.style.height = "";
    gate.style.maxHeight = "";
    const vh = window.innerHeight || 0;
    const dock = document.getElementById("dock");
    const bar = document.getElementById("corner-bar");
    const corner = document.getElementById("corner");
    let top = 0;
    if (dock) {
      const box = dock.getBoundingClientRect();
      if (box.top > 0) top = Math.round(box.top);
    }
    if (!top && bar) {
      const box = bar.getBoundingClientRect();
      if (box.bottom > 0) top = Math.round(box.bottom + 8);
    }
    if (!top) {
      const pill = document.getElementById("place");
      if (pill) {
        const box = pill.getBoundingClientRect();
        if (box.bottom > 0) top = Math.round(box.bottom + 8);
      }
    }
    if (!top) return;
    let bottom = vh - 18;
    if (corner) {
      const box = corner.getBoundingClientRect();
      if (box.bottom > 0) bottom = Math.round(box.bottom);
    }
    gate.style.top = top + "px";
    if (bottom > top) {
      // 高度和 max-height 一起写：手机上 CSS 那条 max-height 扣了安全区，留着的它会把底边收上来，
      // 底边就贴不到汉堡卡了。写死一样的高度，底边正好落在 #corner 底边上。
      const tall = Math.max(200, bottom - top) + "px";
      gate.style.height = tall;
      gate.style.maxHeight = tall;
    }
  }
  window.addEventListener("resize", fitGate);
  // 排在后头：让 fitGate 先把卡片高度写完，再按新的可视高度重算上下两道渐变。
  window.addEventListener("resize", paintClipsFade);

  if (form) {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      addClip();
    });
  }
  if (list) {
    list.addEventListener("click", (event) => {
      const del = event.target.closest(".clip-del");
      if (del) {
        event.preventDefault();
        removeClip(del.dataset.key);
        return;
      }
      const pick = event.target.closest(".clip-pick");
      if (!pick) return;
      const at = Number(pick.dataset.index);
      if (Number.isFinite(at)) playIndex(at);
    });
    list.addEventListener("scroll", paintClipsFade, { passive: true });
    // 列表高度不只会因为窗口变，还会因为下面的播放键那排、自动连播那行冒出来而变；
    // 尺寸一改就重算，省得渐隐停在旧状态上。
    if (typeof ResizeObserver === "function") new ResizeObserver(paintClipsFade).observe(list);
  }
  const playBtn = document.getElementById("screen-play");
  const pauseBtn = document.getElementById("screen-pause");
  const prevBtn = document.getElementById("screen-prev");
  const nextBtn = document.getElementById("screen-next");
  const stopBtn = document.getElementById("screen-stop");
  const closeBtn = document.getElementById("screen-close");
  if (playBtn) playBtn.addEventListener("click", onPlay);
  if (pauseBtn) pauseBtn.addEventListener("click", pausePlayback);
  if (prevBtn) prevBtn.addEventListener("click", () => step(-1));
  if (nextBtn) nextBtn.addEventListener("click", () => step(1));
  if (stopBtn) {
    stopBtn.addEventListener("click", () => {
      stop();
    });
  }
  if (closeBtn) {
    closeBtn.addEventListener("click", () => {
      closeDialog();
      if (hooks && hooks.requestWalk) hooks.requestWalk();
    });
  }
  function autoNextOn() {
    const box = document.getElementById("screen-autonext-box");
    return !!(box && box.checked);
  }

  // 文件播到头，或内嵌页的时长走完。手动暂停不算。
  function playbackEnded() {
    if (ignoreEnd || paused || mode === "idle") return false;
    if (mode === "video" && video && video.getAttribute("src")) {
      if (video.ended) return true;
      const mediaDur = Number(video.duration);
      const dur = mediaDur > 0 && Number.isFinite(mediaDur) ? mediaDur : duration;
      return dur > 0 && (video.currentTime || 0) >= dur - 0.08;
    }
    return mode === "iframe" && duration > 0 && currentTimeSec() >= duration - endAhead();
  }

  // 一首放到头。没勾自动播放就和点「停止」一样收起。列表还在，下一首再继续。
  function onClipDone() {
    if (ignoreEnd || mode === "idle" || paused) return;
    if (performance.now() - startedAt < 400) return;
    if (autoNextOn() && index < playlist.length - 1) {
      playIndex(index + 1);
      return;
    }
    stop();
  }

  function endName(value) {
    return value === "ended" || value === "onEnded" || value === "Ended" || value === "video_media_ended";
  }

  function playerEnded(data) {
    if (data == null) return false;
    if (typeof data === "string") {
      if (endName(data)) return true;
      if (data.indexOf("video_media_ended") >= 0) return true;
      try { return playerEnded(JSON.parse(data)); } catch { return false; }
    }
    if (typeof data !== "object") return false;
    if (data.event === "onStateChange" && Number(data.info) === 0) return true;
    if (data.info && typeof data.info === "object" && Number(data.info.playerState) === 0) return true;
    const name = data.event || data.type || data.action || "";
    if (endName(name)) return true;
    const inner = data.data;
    if (inner && typeof inner === "object" && inner !== data) {
      if (endName(inner.event) || endName(inner.type) || endName(inner.action)) return true;
    }
    return false;
  }

  function parseFrameJson(raw) {
    try { return JSON.parse(raw); } catch { return null; }
  }

  window.addEventListener("message", (event) => {
    if (!frame || event.source !== frame.contentWindow) return;
    const origin = event.origin || "";
    const youtube = origin === "https://www.youtube.com" || origin === "https://www.youtube-nocookie.com";
    const bili = origin === "https://player.bilibili.com";
    if (!youtube && !bili) return;
    // 官方播放器把消息发成 JSON 字符串，不拆开就永远读不到状态。
    const data = typeof event.data === "string" ? parseFrameJson(event.data) : event.data;
    if (youtube && data && typeof data === "object") {
      const raw = data.event === "onStateChange"
        ? data.info
        : data.event === "infoDelivery" && data.info && typeof data.info === "object"
          ? data.info.playerState
          : NaN;
      const state = Number(raw);
      if (Number.isFinite(state)) {
        // 触屏上要用户亲手点播放键才起播，字幕可能到这一刻才被播放器按默认打开；
        // 起播补关一次。只补这一次，之后用户自己点开的字幕不再抢。
        if (state === 1 && !captionsSettled) {
          captionsSettled = true;
          pushFrameCaptions();
        }
        frameState = state;
      }
      // 播放器自己知道时长和标题：第一次播到就记下来，列表里立刻补上。
      const info = data.event === "infoDelivery" && data.info && typeof data.info === "object" ? data.info : null;
      const item = currentItem();
      if (info && item && item.platform === "youtube") {
        const patch = {};
        if (Number(info.duration) > 0) patch.seconds = Math.round(Number(info.duration));
        if (info.videoData && info.videoData.title) patch.title = String(info.videoData.title);
        if (info.videoData && info.videoData.author) patch.author = String(info.videoData.author);
        if (patch.seconds || patch.title || patch.author) mergeMeta(trackKey(item), patch);
      }
    }
    if (!playerEnded(event.data)) return;
    // 墙钟还没靠近结尾时，B 站偶发的结束信号不算数，避免正片被提前收掉。
    if (bili && duration > 0 && currentTimeSec() < duration - 1.5) return;
    onClipDone();
  });

  const autoBox = document.getElementById("screen-autonext-box");
  if (autoBox) {
    try { autoBox.checked = localStorage.getItem(AUTO_KEY) === "1"; }
    catch { /* 读不到就保持不勾。 */ }
    autoBox.addEventListener("change", () => {
      try { localStorage.setItem(AUTO_KEY, autoBox.checked ? "1" : "0"); }
      catch { /* 浏览器不许记。 */ }
    });
  }
  const volume = document.getElementById("screen-volume");
  if (volume) {
    volume.addEventListener("input", () => {
      const next = Number(volume.value);
      clipVolume = Math.max(0, Math.min(1, (Number.isFinite(next) ? next : 100) / 100));
      if (video && !leaveAt) video.volume = elementVolume();
      if (sourceNode && bus && insideNow && mode === "video" && !paused && !leaveAt) setBusLevel(clipVolume);
      else heard = null;
      pushFrameVolume();
    });
  }
  if (seek) {
    seek.addEventListener("input", () => {
      scrubbing = true;
      if (!(duration > 0) || !timeEl) return;
      timeEl.textContent = formatTime(duration * (Number(seek.value) / 1000));
    });
    seek.addEventListener("change", () => {
      scrubbing = false;
      if (!(duration > 0)) return;
      seekTo(duration * (Number(seek.value) / 1000));
    });
  }
  if (video) {
    const clipOver = () => {
      if (mode !== "video" || paused || ignoreEnd) return;
      if (playbackEnded()) onClipDone();
    };
    video.addEventListener("ended", clipOver);
    video.addEventListener("pause", clipOver);
  }

  // 后台播放列表。厅里每台机器一样；自己加的、删的另存一份，只在本机生效。
  // 后台可能给「名称 | 作者 | 链接」这样的条目，也可能只给地址串，两种都收。
  function setLinks(list) {
    const rows = Array.isArray(list) ? list : [];
    const next = [];
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const raw = typeof row === "string" ? row : (row && typeof row.url === "string" ? row.url : "");
      if (!raw) continue;
      const item = parseItem(raw);
      if (!item || item.error) continue;
      if (row && typeof row === "object") {
        if (typeof row.title === "string" && row.title.trim()) item.title = row.title.trim().slice(0, 60);
        if (typeof row.author === "string" && row.author.trim()) item.author = row.author.trim().slice(0, 30);
      }
      next.push(item);
    }
    const same = next.length === roomItems.length &&
      next.every((item, i) => {
        const old = roomItems[i];
        return itemUrl(item) === itemUrl(old) &&
          (item.title || "") === (old.title || "") &&
          (item.author || "") === (old.author || "");
      });
    if (same) return;
    roomItems = next;
    refresh();
  }

  // 卡片打开时才去问标题和时长，没人看就不发这些请求。
  function warmMeta() {
    playlist.forEach((item) => {
      if (!item.title || !(item.seconds > 0)) loadMeta(item);
    });
  }

  readStore();
  resize(width, height);
  hideMount();
  refresh();

  return {
    resize,
    open() {
      open();
      warmMeta();
    },
    closeDialog,
    stop,
    dialogOpen() {
      return !!(gate && !gate.hidden && !gateClosing);
    },
    hoverLabel() {
      if (mode === "idle") {
        if (gate && !gate.hidden) return "";
        return "打开放映厅";
      }
      if (!paused) return "";
      return "点击继续播放";
    },
    // 正在播、并且视线落在这块画面上时，返回画面底边中点。其它时候是 null。
    hoverSpot() {
      if (!pickedScreen || mode === "idle" || paused) return null;
      return { x: screen.x, y: screen.y - screen.h / 2, z: screen.z };
    },
    contains(player) {
      return placedInside(player);
    },
    isInside() {
      return insideFlag;
    },
    pick(camera, dir, minT, player) {
      pickedScreen = false;
      if (!player || !dir) return -1;
      if (!onArtStorey(player.y)) return -1;
      if (player.z > art.curtainZ - 0.05) return -1;
      if (dir.z > -1e-4) return -1;
      const t = (screen.z - camera.position.z) / dir.z;
      if (t < (minT || 0) || t > 22) return -1;
      const hx = camera.position.x + dir.x * t;
      const hy = camera.position.y + dir.y * t;
      if (Math.abs(hx - screen.x) > screen.w / 2 || Math.abs(hy - screen.y) > screen.h / 2) return -1;
      pickedScreen = true;
      return t;
    },
    tick(camera, player, ambience) {
      liveAmbience = ambience || liveAmbience;
      insideNow = placedInside(player);
      if (playbackEnded()) onClipDone();
      if (!insideNow) {
        const clip = mode === "video" && video && video.getAttribute("src") && !paused;
        if (clip && (!video.paused || leaveAt)) {
          if (!leaveAt) {
            leaveAt = performance.now();
            leaveFrom = clipVolume;
            dimPicture();
          }
          const along = Math.min(1, (performance.now() - leaveAt) / (LEAVE_FADE * 1000));
          const faded = leaveFrom * (1 - along);
          if (video) video.volume = sourceNode ? 1 : faded;
          if (sourceNode && bus) setBusLevel(faded);
          aimEars(camera);
          if (along >= 1) finishLeaveAudio();
        } else if (mode === "iframe" && frame && frame.getAttribute("src")) {
          // 内嵌页的声音不经过厅内音量，离开时只能停。人在厅外时正片也不往前走。
          // 暂停中的画面既不出声也不走秒，只把幕布收起来，回来还是那一帧。
          if (paused) {
            hideMount();
            silenceBus();
          } else {
            clearEndTimer();
            captureIframeTime();
            clearIframe();
            if (leaveAt) finishLeaveAudio();
            else {
              hideMount();
              silenceBus();
            }
          }
        } else {
          if (leaveAt) finishLeaveAudio();
          else {
            hideMount();
            silenceBus();
          }
        }
      } else {
        if (leaveAt) {
          leaveAt = 0;
          if (video) video.volume = elementVolume();
          clearPictureDim();
        }
        if (mode === "idle") {
          hideMount();
        } else if (paused) {
          // 暂停不关画面：幕布上留的就是停住的那一帧。场灯也不回亮。
          // 拖过进度或出厅时 src 被收掉的，这里按 resumeSec 重新摆上停住帧。
          if (mode === "iframe" && !tryingVideo && frame && !frame.getAttribute("src")) mountFrameStill(resumeSec);
          showMount();
          present(camera);
        } else {
          if (mode === "iframe" && !tryingVideo && frame && !frame.getAttribute("src")) mountIframe(resumeSec);
          // 播完时元素也会变成暂停。这时不能再 play()，否则最后一帧又被拉起来。
          if (mode === "video" && !paused && video && video.getAttribute("src") && video.paused && !playbackEnded()) {
            const pending = video.play();
            if (pending && pending.catch) pending.catch(() => {});
          }
          showMount();
          present(camera);
          if (bus) hear(camera, mode === "video" && !paused);
        }
      }
      if (gate && !gate.hidden) paintProgress();
      // 场灯只认坐没坐下：坐下压暗、站起亮回。放不放片子、停不停映都不动它。
      // 放映那一路（光束、镜头、幕布反光）还是只看有没有画面：暂停时画面还在幕布上，
      // 就不算停映；停映、走出大厅才收。
      // 两条曲线各自换向才重新起一条，曲线内按时间算亮度，掉帧也不会走样。
      const sitting = !!(player && player.sit);
      const screenLive = insideNow && mode !== "idle";
      const nowMs = performance.now();
      const house = houseLight.drive(sitting ? 1 : 0, nowMs);
      const playing = playLight.drive(screenLive ? 1 : 0, nowMs);
      if (hooks && hooks.onLevel) hooks.onLevel(house, playing);
      if (liveAmbience && liveAmbience.duck) {
        liveAmbience.duck(screenLive ? 0.22 : 1);
      }
    },
    setLinks,
  };
}

