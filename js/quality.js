// 画质档位。只有三种取值，外加一个「自动」：
//   high —— 交互浏览保持原来的显示：抗锯齿开着、DPR 沿用 min(devicePixelRatio,1.25)、
//           放映光束沿用老规矩（桌面 28 / 触屏 8 步，雾纹查表见 meshes.js）、射灯体积光沿用老规矩（桌面 12 / 粗指针 8 步）、
//           图集预取全开；白卡 / 看画卡 / 留言卡打开时 3D 背景也降到 30 帧（第232轮，卡内动画和滚动不受影响）。
//   mid  —— 低配笔记本：关抗锯齿、DPR 1.0、放映光束 16 步、射灯体积光 8 步、不预取、开卡时降到 30 帧、每帧最多铺 3 条纸带。
//   low  —— 老机器：在 mid 基础上再降 DPR 到 0.75、放映光束 8 步、射灯体积光 6 步、图片缓存收紧到 320 张、每帧最多铺 1 条纸带。
// 档位存在本机，切换后整页重进一次——抗锯齿和放映光束步数是 WebGL 上下文/着色器编译期定死的，
// 运行时改不了；重进一次比做出半新半旧的状态稳。
// 注意两套步数别混：beam 是放映厅里放映机那束光（meshes.js 的 beamRig），
// spot 是普通展厅 138 个射灯锥的体积光（meshes.js 的 spotBeamMaterial）。
// 两套的 0 都表示「高档不覆盖，走 meshes.js 原来的默认值」，只有中/低档才写死步数。
const KEY = "sitopia.quality.v1";
const MODES = ["high", "mid", "low"];

const PLANS = {
  // 高配交互浏览仍是原样：dpr 0 表示沿用 min(devicePixelRatio,1.25)，beam/spot 0 表示沿用 meshes.js 默认。cache 1200 张是上限，
  // 走遍 15 层也不会再把所有位图都攥在手里；胸牌 16ms 一重绘，和 60Hz 屏上「每帧重绘」看起来一样。
  // idleFps 30 只在 body.reading（白卡 / 看画 / 留言）时生效，交互浏览与放映仍每帧满速。
  high: { dpr: 0, aa: true, beam: 0, spot: 0, prefetch: true, cache: 1200, idleFps: 30, robotMs: 16, paperBands: 4 },
  mid: { dpr: 1, aa: false, beam: 16, spot: 8, prefetch: false, cache: 480, idleFps: 30, robotMs: 100, paperBands: 3 },
  low: { dpr: 0.75, aa: false, beam: 8, spot: 6, prefetch: false, cache: 320, idleFps: 30, robotMs: 125, paperBands: 1 },
};

// 只按浏览器自报的硬件量级判，不测帧率：第一次进馆的几秒里帧率本来就不稳，
// 拿它判档会让同一台机器每次进馆画质都不一样。
function autoMode() {
  const nav = typeof navigator !== "undefined" ? navigator : {};
  const mem = Number(nav.deviceMemory) || 0;
  const cores = Number(nav.hardwareConcurrency) || 0;
  const touch = Number(nav.maxTouchPoints) > 0;
  if ((mem && mem <= 2) || (cores && cores <= 2) || (touch && mem && mem <= 3)) return "low";
  if ((mem && mem <= 4) || (cores && cores <= 4)) return "mid";
  return "high";
}

function storedMode() {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "auto" || MODES.indexOf(v) >= 0) return v;
  } catch {
    /* 隐私模式下读不到，按自动。 */
  }
  return "auto";
}

let mode = storedMode();
// 本机调试用：?quality=low 强制一档，不写进本机设置。
try {
  const forced = new URLSearchParams(location.search).get("quality");
  if (MODES.indexOf(forced) >= 0) mode = forced;
} catch {
  /* 没有 location 就当没传。 */
}

const resolved = mode === "auto" ? autoMode() : mode;
const plan = PLANS[resolved];

// 老模块里没有 import，靠这三个全局值读档位：meshes.js 的放映光束步数、射灯体积光步数，
// 以及 robot.js 的胸牌重绘间隔。
globalThis.__sitopiaBeamSteps = plan.beam;
globalThis.__sitopiaSpotSteps = plan.spot;
globalThis.__sitopiaRobotMs = plan.robotMs;
if (typeof document !== "undefined") {
  document.documentElement.classList.add("q-" + resolved);
  document.documentElement.dataset.quality = resolved;
}

function apply(next) {
  if (next === mode) return;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* 存不下就只影响这次。 */
  }
  location.reload();
}

function markUI() {
  const box = document.getElementById("quality-switch");
  if (!box) return;
  const radios = box.querySelectorAll('input[name="quality"]');
  for (let i = 0; i < radios.length; i++) {
    radios[i].checked = radios[i].value === mode;
    radios[i].addEventListener("change", () => {
      if (radios[i].checked) apply(radios[i].value);
    });
  }
}

export const quality = {
  mode,
  resolved,
  plan,
  get auto() {
    return mode === "auto";
  },
  // 必在拿到画布之后调；DOM 已经在 module 执行前解析完，直接绑。
  initUI: markUI,
  set: apply,
};
