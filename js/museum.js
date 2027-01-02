import * as THREE from "../vendor/three.module.min.js";
import { createAmbience } from "./ambience.js";
import { createArtHall } from "./arthall.js";
import { SHADOW_CLEARANCE, createVisitor, placeBodyShadow, poseVisitor, setBodyLight, setVisitorSit } from "./avatar.js";
import { planarBasis, yawFacing } from "./basis.js";
import { watchScrollFade, watchScrollFades } from "./scrollfade.js";
import { enableTouch, mountTouch, releaseStick, setTouchActions, takeTouchJump, touchStick } from "./touch.js";
import { quality } from "./quality.js";
import { CITY_SHADOW_MAX, DAYS, dayIndex, findDay, openingQuads, shapeShadowOpacity, sunVector } from "./day.js";
import { createLift } from "./lift.js";
import {
  DOOR,
  EYE,
  FRAME,
  HALLS,
  LIFT,
  PLAYER_RADIUS,
  STORY,
  WALL_H,
  buildMuseum,
  hangOrder,
  liftFloorLabel,
  retitleFloors,
  blocksLiftDoor,
  doorBoxes,
  doorWantsOpen,
  groundAt,
  hallDoorNear,
  receptionHome,
  hallBlend,
  inLiftCar,
  liftDoorBoxes,
  blocked,
  movePlayer,
  moveAirborne,
  routeArtSeat,
  stairSupport,
  nearLiftHall,
  pullCamera,
  zoneAt,
} from "./layout.js";
import { TRAV_OUTER } from "./travertine-frame.js";
import { hasEnteredName, mountPresence, readSortMode } from "./presence.js";
import { aimRobot, createReceptionState, receptionBody, releaseRobotHeading, rememberRobotHeading, stepReception, stepYaw, turnRobot, yawAt } from "./reception.js";
import { createReception } from "./robot.js";
import { createLobbySetTextures, FLOWER_COLORS } from "./lobby-set-materials.js";
import {
  allowSunIndexLoops,
  attachFramePicture,
  attachSun,
  atlasGrid,
  boxMesh,
  cellUv,
  colliderLines,
  containRect,
  FALLBACK_FRAME_IMAGE,
  usableFrameImage,
  doorRig,
  floorAndCeiling,
  deckRailMesh,
  floorDiscMesh,
  allocFrameFloors,
  writeFrameMeshes,
  finishFrameMeshes,
  createTravertineMaterials,
  groundShadeMaterial,
  frameShadowMaterial,
  frameShadowMesh,
  galleryPlantMeshes,
  handrailMesh,
  labelMeshes,
  lampTexture,
  ledRig,
  lightConeMesh,
  liftRig,
  lobbyPropMeshes,
  lobeMeshes,
  paneMesh,
  plateMesh,
  setFacadeSignNight,
  deckShadowPolys,
  dropShadowMesh,
  placeDropShadows,
  shapeShadowMaterial,
  shapeShadowMesh,
  yardShadowPolys,
  placePlantShadows,
  plantShadowMesh,
  sconceRig,
  softShadowMaterial,
  spotBeamMaterial,
  spotHeadMesh,
  sunPatchMesh,
  wallMesh,
  yardMeshes,
  horizonMeshes,
  artHallMeshes,
} from "./meshes.js";

const WALK = 6.2;
const SPRINT = 11.2;
const JUMP_V = 5.4;
const GRAVITY = 18;
const MAX_STEP = 0.05;
// 抬头低头的上限。第一视角转视角与「上次站的位置」共用这一个值。
const PITCH_MAX = 1.15;
// 自由飞行只在开发机上开：线上地址不认 ?fly=1，也不认 G 键。
// 判断本机用 loopback 主机名，不用 UA——部署出去的代码里这段入口是关着的。
const params = new URLSearchParams(location.search);
const LOCAL_ONLY =
  location.protocol === "file:" ||
  location.hostname === "localhost" ||
  location.hostname === "127.0.0.1" ||
  location.hostname === "0.0.0.0" ||
  location.hostname === "::1" ||
  location.hostname === "[::1]";
const FLY_SPEED = 9;
const FLY_SPRINT = 30;
const FLY_ACCEL = 9;
// 飞行时俯仰放宽到接近垂直，才能从楼顶往下看整馆。
const FLY_PITCH = 1.5;
// 「上次站的位置」只记在本机浏览器里，和昵称、排序这些本机状态放在一起。
const POSE_KEY = "quzhan-museum-pose";
// 这些参数是拿来看某一处画面的调试机位：它们摆出来的机位既不存档，也不从存档出生。
const directPose =
  params.has("selftest") ||
  params.has("preview") ||
  params.has("x") ||
  params.has("z") ||
  params.has("y") ||
  params.has("yaw") ||
  params.has("car") ||
  (LOCAL_ONLY && params.has("fly"));

const view = document.getElementById("view");
const loading = document.getElementById("loading");
const loadingLabel = document.getElementById("loading-label");
const gateCount = document.getElementById("gate-count");
const noticeCount = document.getElementById("notice-count");
const loadingBar = document.getElementById("loading-bar");
const loadingMeter = document.getElementById("loading-meter");
const boot = document.getElementById("boot");
const bootClose = document.getElementById("boot-close");
const where = document.getElementById("where");
const place = document.getElementById("place");
const legendEl = document.getElementById("legend");
const hoverEl = document.getElementById("hover");
const seatHint = document.getElementById("seat-hint");
const crosshair = document.getElementById("crosshair");
const panel = document.getElementById("panel");
const panelHall = document.getElementById("panel-hall");
const panelTitle = document.getElementById("panel-title");
const panelBlurb = document.getElementById("panel-blurb");
const panelDown = document.getElementById("panel-down");
const panelPortal = document.getElementById("panel-portal");
const panelArticle = document.getElementById("panel-article");
const panelClose = document.getElementById("panel-close");
const guestbook = document.getElementById("guestbook");
const guestbookHint = document.getElementById("guestbook-hint");
const guestbookForm = document.getElementById("guestbook-form");
const guestbookText = document.getElementById("guestbook-text");
const guestbookList = document.getElementById("guestbook-list");
const guestbookPage = document.getElementById("guestbook-page");
const guestbookPrev = document.getElementById("guestbook-prev");
const guestbookNext = document.getElementById("guestbook-next");
const guestbookClose = document.getElementById("guestbook-close");
const guestbookTabPlan = document.getElementById("guestbook-tab-plan");
const guestbookTabNotes = document.getElementById("guestbook-tab-notes");
const guestbookPlan = document.getElementById("guestbook-plan");
const guestbookPlanScroll = document.getElementById("guestbook-plan-scroll");
const guestbookNotes = document.getElementById("guestbook-notes");
const guestbookReplying = document.getElementById("guestbook-replying");
const guestbookReplyCancel = document.getElementById("guestbook-reply-cancel");
const NOTE_PAGE = 10;
const NOTES_KEY = "quzhan-museum-notes";
// 带 scroll-fade 的滚动体（汉堡菜单设置 / 帮助 / 消息 / 项目四页、留言簿两页）挂上上下渐隐；
// 电梯卡的 #lift-list 是每次 fillLiftPad() 重建的，在那边单独挂。
watchScrollFades();
const receptionHomePose = receptionHome();
const receptionState = createReceptionState(receptionHomePose);
const receptionFollow = { x: receptionHomePose.x, z: receptionHomePose.z, yaw: receptionHomePose.yaw };
const receptionRender = { x: receptionHomePose.x, z: receptionHomePose.z, yaw: receptionHomePose.yaw };
let reception = null;
let receptionDriver = "";
let sharedNotes = [];
let localNotes = readLocalNotes();
let notesShared = false;
let notePage = 0;
let noteWait = 0;
let replyTo = "";
let hoverRobot = false;
let planSig = "";
let planSeenFloor = -2;
let planPeopleKey = "";
let guestClosing = false;
let guestCloseTimer = 0;
let guestInTimer = 0;
let guestPointerTimer = 0;
let panelClosing = false;
let panelCloseTimer = 0;
let panelInTimer = 0;
let panelPointerTimer = 0;
let remoteFace = null;
let robotLookHeld = false;
let robotAimSent = false;
let robotCardWas = false;
let touchFrame = -1;
let touchSeat = -1;
let framePickDist = Infinity;
const dayNav = document.getElementById("day");
const corner = document.getElementById("corner");
const liftToggle = document.getElementById("lift-toggle");
const liftPad = document.getElementById("lift-pad");
const liftHint = document.getElementById("lift-hint");

const down = new Set();
const fwd = new THREE.Vector3();
const right = new THREE.Vector3();
let sites = [];
let built = null;
let hangArrange = null;
let hangSort = "cat";
let mats = null;
// 第233轮：走楼梯换层途中，新层画框先用这份画芯材质提前亮出来；旧层仍用主材质 matMat。
let frameMatAlt = null;
// 第231轮：画框/框下软影按楼层分组，只显示当前已应用图集的层（frameFloorShown 记录最后显示层）。
// 第233轮：走楼梯离地后 frameIncomingShown 记着「已经提前亮出来的新层」，它临时用 frameMatAlt；
// 旧层 frameFloorShown 继续用主材质/主图集，两层画框和软影一起可见，直到真正到站才交班。
let frameFloors = null;
let frameFloorShown = null;
let frameIncomingShown = -1;
const frameShadeFloors = new Map();
function showFrameFloor(floor, incoming = -1) {
  if (!frameFloors) return;
  frameFloorShown = floor;
  frameIncomingShown = incoming !== floor && frameMatAlt ? incoming : -1;
  frameFloors.showFloors(floor, frameIncomingShown);
  for (const [f, mesh] of frameShadeFloors) mesh.visible = f === floor || f === frameIncomingShown;
}
// 换到还没画好图集的一层时，不能把那一层的画框藏着——整面墙会空，像这层什么都没有。
// 先把这一层亮出来、所有画芯统一指向当前图集的第 0 格占位（纸色或占位图），图集画好后 applyAtlas 再写真图。
function showPendingFrameFloor(floor) {
  if (!mats || !frameFloors || !atlasSlots.length || (frameFloorShown === floor && frameIncomingShown === -1)) return;
  mats.setUv(blankUv());
  showFrameFloor(floor);
}
let baseColors = [];
let hoverColors = [];
let hoverIndex = -1;
let ignoreUntil = 0;
let vx = 0;
let vy = 0;
let vz = 0;
let px = 0;
let py = 0;
let pz = 0;
let airborne = false;
let takeoffY = 0;
let liftPassenger = false;
let ambience = null;
let artHall = null;
let artSky = null;
// 放映厅门帘的开合状态，建厅时从 meshes 那边接过来。
let artCurtain = null;
// 门帘那一截的横向中心（世界坐标）。layout 里帘子是照 door 中线建的，
// 但算横向距离时不能写死 0：万一以后整进给挪了位置，这里跟着 object 走。
let artCurtainX = 0;
const artCurtainAt = new THREE.Vector3();
// 门帘的开合进度（0 关、1 全开）。2026-12-01 用户要求：走进范围就按固定时长
// 一次开到底、停在开位，等离开范围才合上，不再拿「离得多近」当开度。
let curtainPhase = 0;
let curtainWanted = false;
let curtainOpening = false;
let screenHover = false;
let seatHover = false;
let artSeatAim = -1;
let eyeLift = EYE;
let eyeBob = 0;
const seatRide = {
  mode: "",
  index: -1,
  path: null,
  length: 0,
  travel: 0,
  vx: 0,
  vz: 0,
  phase: 0,
  stuck: 0,
  retargets: 0,
  t: 0,
  dur: 0,
  next: "",
  fromX: 0,
  fromZ: 0,
  fromEye: EYE,
  fromYaw: 0,
  fromPitch: 0,
  toX: 0,
  toZ: 0,
  toEye: EYE,
  toYaw: 0,
  toPitch: 0,
  pitchBase: 0,
};
let seatLookX = 0;
let seatLookZ = 0;
let heardGesture = false;
let dayCursor = dayIndex(params.get("time"));
let sunShared = null;
let sunRoles = null;
let skyMesh = null;
let sunMesh = null;
let patchMesh = null;
let beacons = null;
let dayIsNight = false;
let shadowMesh = null;
let coneMat = null;
let discMat = null;

let shapeMat = null;
let shapeMesh = null;
let bodyRoom = null;
// 人物的环境光状态：室外的影跟当天太阳强弱，厅里的场灯跟 house；avatar.js 直接读这份对象。
const bodyLight = { outsideShadow: 0.48, house: 1, hall: null };
let nightCeilMat = null;
let nightCeilPlateMat = null;
let nightBeamMat = null;
let presence = null;
let visitorOut = false;
let navHoldsLook = false;
let doors = null;
let liftDoors = null;
let lift = null;
let doorOpen = [];
let liftOpen = [];
let doorHeld = [];
let liftShared = false;
const liftWish = new Map();
const hallNear = [];
let shownFloor = -1;
let pictureGrid = null;
const imageCache = new Map();
// 图片缓存做成真 LRU：Map 的插入顺序就是新旧顺序（最老在前）。命中、切到该层或图片完成时
// 把条目挪到末尾，超上限时从最老的开始淘汰。值仍是 Promise<ImageBitmap|null>，不 close：
// 图集绘制和上层调用可能还握着位图，交给 GC 回收更稳。
// 淘汰时跳过两类：还没 settle 的（在途/排队，保证同一 URL 只拉一次，不会把正在等的任务踢掉），
// 以及当前层的图（含占位图）：换层回来直接命中，不用重下。
const imagePinned = new Set();
const imageLoading = new Set();
let loadWait = [];
let loadActive = 0;
let loadPumping = false;
const LOAD_CAP = 2;
const FALLBACK_SRC = usableFrameImage(FALLBACK_FRAME_IMAGE);
let liftPadOpen = false;
let liftPassingShown = -2;
// 选层按钮的现状签名：层号+是否已选+电梯正经过哪层。没变就不碰 DOM。
let liftChoiceSig = "";
let doorCall = false;
let revealFloor = -1;
let pictureAim = -1;
// 脚最后真正站定的楼层地面。换层途中它仍是离开的那层：旧层画框保留，直到完全到达新层地面才交班。
let pictureGround = -1;
let prefetchFloor = -2;
let prefetchTimer = 0;
let floorLoaded = -2;
let thirdPerson = false;
let orbiting = false;
let orbitYaw = 0;
let orbitPitch = 0;
// 自由飞行：镜头独立于玩家走位，px/py/pz 不动。
// 联机仍按地面上的玩家位置同步，别人看不到悬空；退出时相机回到人头。
const fly = {
  on: false,
  x: 0,
  y: 0,
  z: 0,
  vx: 0,
  vy: 0,
  vz: 0,
  yaw: 0,
  pitch: 0,
  wasThird: false,
  playerYaw: 0,
  playerPitch: 0,
};
let flyBoot = LOCAL_ONLY && params.has("fly");
let lookReleasedByPage = false;
let blurUnlock = false;
const bodyLook = new THREE.PerspectiveCamera();
const orbitRig = new THREE.PerspectiveCamera();
bodyLook.rotation.order = "YXZ";
orbitRig.rotation.order = "YXZ";
let selfVisitor = null;
let walkPhase = 0;
const lookDir = new THREE.Vector3();
const hoverNdc = new THREE.Vector3();
let solidList = null;
let solidWalls = 0;
let clickShieldUntil = 0;
let escWantsCard = false;
let atlasGridSize = null;
// 两张图集各 61 MB。第 0 张开机就建；第 1 张等第一次换层再建（见 ensureSlot）。
const atlasSlots = [];
let atlasSize = null;
const atlasReady = new Map();
let shownAtlas = -1;
let buildSerial = 0;
let pictureFloor = -2;
let pictureToken = 0;
let pictureDefer = null;
let horizon = null;

const WINDOW_GLOW = {
  dawn: 0xd2c2a6,
  morning: 0xb7c3c8,
  noon: 0xa9b8c0,
  afternoon: 0xc2bba8,
  dusk: 0xe8b56e,
  night: 0xf0d2a0,
};

const SKY_R = 520;
const SUN_FAR = 280;

const renderer = new THREE.WebGLRenderer({
  canvas: view,
  // 抗锯齿在创建上下文时定死。高档仍是 MSAA 4x；低/中档关掉，采样量省一半以上。
  antialias: quality.plan.aa,
  powerPreference: "high-performance",
  // 留一条 alpha 通道：幕布那块「洞」要把画布清成透明，底下的嵌播器才透得出来。
  // 天空还是 `setClearColor` 画的，clear 的 alpha 仍是 1，不会变透。
  alpha: true,
});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = false;
// WebGL2 用循环取灯和城市影子。逐段展开的着色器第一次编译会把进馆卡住。
allowSunIndexLoops(typeof WebGL2RenderingContext !== "undefined" && renderer.getContext() instanceof WebGL2RenderingContext);
document.body.classList.add("opening");

const scene = new THREE.Scene();
const bootNoon = findDay("noon");
renderer.setClearColor(bootNoon.horizon);
scene.background = new THREE.Color(bootNoon.horizon);
scene.fog = new THREE.Fog(bootNoon.horizon, 60, 420);
document.body.style.background = "#" + bootNoon.horizon.toString(16).padStart(6, "0");

const camera = new THREE.PerspectiveCamera(68, 1, 0.1, 900);
camera.rotation.order = "YXZ";

// 视角不跟着窗口一直变：竖向 68° 铺满，窗口比 16:9 更宽时横向视角不再继续变大，
// 收到 16:9 那一档（约 100°）。多出来的宽度靠收紧竖向视角来适配，
// 这样超宽屏左右不再被超广角拉扯，16:9 和更窄的窗口跟改之前一模一样。
const BASE_FOV = 68;
const FOV_ASPECT_CAP = 16 / 9;
const RAD_TO_DEG = 180 / Math.PI;
const BASE_TAN_HALF = Math.tan((BASE_FOV * Math.PI) / 360);
const MAX_TAN_HALF = BASE_TAN_HALF * FOV_ASPECT_CAP;

let loadProgress = 0;
let loadPace = true;
let loadCeil = 0.08;
let paceBoot = false;
let hallReady = false;
let framesReady = false;
let beginHang = () => {};
let nameCommitted = false;
let vistaRun = false;
let vistaBegun = false;
let vistaNow = 0;
let vistaStamp = 0;
let vistaT0 = 0;
let entryView = null;
let parkFresh = null;
const VISTA_LEG = 20000;
const VISTA_STEP = 32;
// 起名后从当前远景滑到出生点。二次缓出：开头快，收尾速度落到零，才接得上静止的出生画面。
const ARRIVE_MS = 2400;
const ARRIVE_STEP = 32;
let arriveFromGate = false;
let arrivalQueued = false;
let arrivalRun = false;
let hallVeiled = false;
// 人已经站进馆里（起名、加载、落地都过了）。没站进去就不写位置存档。
let playerShown = false;
// 这次开机不从广场飞进来，直接落在上次站的地方。
let resumePose = false;
let arrivalStamp = 0;
let arrivalNow = 0;
let arrivalT0 = 0;
const arrivalFromPos = new THREE.Vector3();
const arrivalToPos = new THREE.Vector3();
const arrivalFromQuat = new THREE.Quaternion();
const arrivalToQuat = new THREE.Quaternion();

// 「直达放映厅」那一段。路线是眼前这一帧远景到顶层落点的一条曲线：
// 先升到 15 层的高度，再顺着一段圆弧转到自动门轴线上，沿轴线穿过门，落在自动门和门厅柱子中间。
// 时间轴和上面那次滑行共用 arrivalStamp / arrivalNow，中途不换画法。
const DIRECT_MS = 5000;
// 最高点只比门里眼睛那层高这么点（上一版高出 16 米，镜头顶上就是云）。
const DIRECT_RISE = 3.8;
// 转弯的圆弧半径：半径越小拐得越急，72 米是「看得出在转、又不晃人」的那一档。
const DIRECT_TURN_R = 72;
// 圆弧落回开口轴线的地方（观景台栏杆外一点）。
const DIRECT_GATE_Z = 12;
let gateDirect = false;
let directSpot = null;
let directCurve = null;
let directDoorAt = 0;
const directFromPos = new THREE.Vector3();
const directLookFrom = new THREE.Vector3();
const directLookDoor = new THREE.Vector3();
const directLookIn = new THREE.Vector3();
const directLook = new THREE.Vector3();
const directPos = new THREE.Vector3();
const directDir = new THREE.Vector3();
const directQuat = new THREE.Quaternion();
const directMat = new THREE.Matrix4();
const DIRECT_UP = new THREE.Vector3(0, 1, 0);

// 这些刻度是这一段真正做完时的位置。条跟着刻度走，不再在半路停住再跳到头。
// 外立面一出来就开始画，进度条盖在楼上。画框不占这条。
const LOAD_LIST = 0.10;
const LOAD_ARRANGE = 0.14;
const LOAD_LAYOUT = 0.24;
const LOAD_SHELL = 0.46;
const LOAD_INDOOR = 0.78;

function setLoadProgress(value) {
  const next = Math.max(loadProgress, Math.min(1, value));
  if (Math.abs(next - loadProgress) < 0.0001) return;
  loadProgress = next;
  if (loadingBar) loadingBar.style.transform = "scaleX(" + loadProgress + ")";
  if (loadingMeter) loadingMeter.setAttribute("aria-valuenow", String(Math.round(loadProgress * 100)));
}

function loadSpan(from, to, done, total) {
  const n = total > 0 ? total : 1;
  const u = Math.max(0, Math.min(1, done / n));
  setLoadProgress(from + (to - from) * u);
}

// 等网络时只在这一段里慢慢走，到不了下一段。布置一开始就停，改由每一步自己报进度。
function pumpLoad() {
  if (!loadPace) return;
  if (loadProgress < loadCeil) setLoadProgress(Math.min(loadCeil, loadProgress + 0.0025));
  requestAnimationFrame(pumpLoad);
}

function yieldPaint() {
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      window.setTimeout(resolve, 0);
    });
  });
}

function showFatal(message) {
  loadPace = false;
  loading.classList.remove("is-leaving");
  loading.hidden = false;
  if (loadingLabel) loadingLabel.textContent = message;
  else loading.textContent = message;
}

// 起名卡和更新公告上的展品数就是馆里的展品数，不在页面里写死。先问 data/refresh.json
// 里那一行小字（和清单在同一个提交里更新），清单读到了再用清单本身对一次。以后抓来
// 新展品，这里不用再手改。
function showExhibitCount(value) {
  const count = Math.floor(Number(value));
  if (!(count > 0)) return;
  const text = String(count);
  for (const node of [gateCount, noticeCount]) {
    if (node && node.textContent !== text) node.textContent = text;
  }
}

function askExhibitCount() {
  try {
    fetch("data/refresh.json", { cache: "no-store", signal: AbortSignal.timeout(4000) })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => showExhibitCount(data && data.count))
      .catch(() => {});
  } catch {
    // 老浏览器没有 AbortSignal.timeout 就算了，等清单读到时再对一次数字。
  }
}

askExhibitCount();

// 准星和取景射线对准同一处：画布正中。
// 画布在手机上是 position:fixed; inset:0，画布多大，看得见的那块就多大，
// 画布正中本来就是可见区域正中；再叠一层 visualViewport 的偏移等于重复算，
// 地址栏一动就把准星和射线一起挪几十像素（画面停在旧帧上，看着就像热点偏了）。
// 只挪准星和射线，不动画布位图（反复 setSize 会让 iOS 页面自己放大）。
const aimPoint = { x: 0, y: 0, w: 1, h: 1, left: 0, top: 0 };
const aimNdc = new THREE.Vector2();
const aimProj = new THREE.Vector3();
const aimRayDir = new THREE.Vector3();
const aimVp = new THREE.Vector4();
const aimSize = new THREE.Vector2();
let aimDot = null;
// 上一次取景射线打中画框的地方，换算成离画框中心偏了多少米（?aim=1 时显示）。
const aimHit = { x: 0, y: 0, t: 0 };
let aimKey = "";
let aimDebugEl = null;
let aimMarkEl = null;
let aimFrameLines = "hover none";

function placeAim() {
  const rect = view.getBoundingClientRect();
  const w = rect.width || window.innerWidth || 1;
  const h = rect.height || window.innerHeight || 1;
  const x = w / 2;
  const y = h / 2;
  aimPoint.x = x;
  aimPoint.y = y;
  aimPoint.w = w;
  aimPoint.h = h;
  aimPoint.left = rect.left;
  aimPoint.top = rect.top;
  const key =
    Math.round(x * 2) + "," + Math.round(y * 2) + "," +
    Math.round(w) + "x" + Math.round(h) + "," +
    Math.round(rect.left) + "," + Math.round(rect.top);
  if (key !== aimKey) {
    aimKey = key;
    const root = document.documentElement.style;
    root.setProperty("--aim-x", (rect.left + x).toFixed(1) + "px");
    root.setProperty("--aim-y", (rect.top + y).toFixed(1) + "px");
  }
  paintAimDebug(rect);
}

// 取景射线：从相机穿过准星那一点，跟十字看到的是同一处。
function aimDirection(out) {
  camera.updateMatrixWorld();
  aimNdc.set((aimPoint.x / aimPoint.w) * 2 - 1, 1 - (aimPoint.y / aimPoint.h) * 2);
  return out.set(aimNdc.x, aimNdc.y, 0.5).unproject(camera).sub(camera.position).normalize();
}

// ?aim=1 时在左上角显示可见区域、画布、准星中心的读数，方便实机核对。
function paintAimDebug(rect) {
  if (!params.has("aim")) return;
  rect = rect || view.getBoundingClientRect();
  if (!aimDebugEl) {
    aimDebugEl = document.createElement("pre");
    aimDebugEl.id = "aim-debug";
    aimDebugEl.style.cssText =
      "position:fixed;left:8px;top:8px;z-index:20;margin:0;padding:6px 8px;border-radius:4px;" +
      "font:11px/1.45 ui-monospace,Menlo,monospace;background:rgba(0,0,0,.72);color:#fff;" +
      "pointer-events:none;white-space:pre";
    document.body.appendChild(aimDebugEl);
    // 读数要能对上十字，先把它显出来。
    crosshair.hidden = false;
    crosshair.style.opacity = "1";
  }
  const vv = window.visualViewport;
  const ndcX = (aimPoint.x / aimPoint.w) * 2 - 1;
  const ndcY = 1 - (aimPoint.y / aimPoint.h) * 2;
  const cross = crosshair.getBoundingClientRect();
  const vpr = renderer.getPixelRatio();
  renderer.getViewport(aimVp);
  renderer.getSize(aimSize);
  aimDebugEl.textContent = [
    "canvas " + Math.round(rect.width) + "x" + Math.round(rect.height) + " @" + Math.round(rect.left) + "," + Math.round(rect.top),
    vv
      ? "vv " + Math.round(vv.width) + "x" + Math.round(vv.height) + " @" + Math.round(vv.offsetLeft) + "," + Math.round(vv.offsetTop) + " s" + (vv.scale || 1).toFixed(2)
      : "vv none",
    "aim " + Math.round(aimPoint.x) + "," + Math.round(aimPoint.y) + " ndc " + ndcX.toFixed(3) + "," + ndcY.toFixed(3),
    "cross " + Math.round(cross.left + cross.width / 2) + "," + Math.round(cross.top + cross.height / 2),
    "dpr " + (window.devicePixelRatio || 1).toFixed(2) + " buffer " + renderer.domElement.width + "x" + renderer.domElement.height,
    "ar css " + (rect.width / Math.max(1, rect.height)).toFixed(4) + " buf " + (renderer.domElement.width / Math.max(1, renderer.domElement.height)).toFixed(4),
    "fov " + camera.fov.toFixed(1) + " h " + (2 * Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect) * RAD_TO_DEG).toFixed(1),
    // 视口按 CSS 像素存，three 渲染时再乘 pixelRatio。跟画布尺寸对不上，画面就会整体放大挪位。
    "vp " + Math.round(aimVp.x) + "," + Math.round(aimVp.y) + " " + Math.round(aimVp.z) + "x" + Math.round(aimVp.w) +
      " size " + Math.round(aimSize.x) + "x" + Math.round(aimSize.y) + " pr " + vpr,
    aimFrameLines,
  ].join("\n");
}

// ?aim=1 时在准星射线上放一颗洋红小球：它按定义就投影在准星那一像素上。
// 实机上看它有没有被十字盖住，就能分清是「画面被浏览器挪了」还是「画框数据不对」。
if (params.has("aim")) {
  aimDot = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff2bd1 }));
  aimDot.renderOrder = 999;
  scene.add(aimDot);
}

// ?aim=1 时把内部量摊在左上角，手机上对着看就行（没法开控制台时也能读）。
// 另外在控制台可以直接 __aim() 拿一份同样的 JSON。
if (params.has("aim")) {
  window.__aim = () => {
    const pick = pickFrame();
    return JSON.stringify({
      ready: framesReady,
      n: built ? built.frames.length : -1,
      floors: built ? built.floors : -1,
      floor: playerFloor(),
      cam: [camera.position.x, camera.position.y, camera.position.z].map((v) => +v.toFixed(2)),
      dir: [lookDir.x, lookDir.y, lookDir.z].map((v) => +v.toFixed(3)),
      pick,
      t: framePickDist,
      hit: [+aimHit.x.toFixed(2), +aimHit.y.toFixed(2)],
      aim: [Math.round(aimPoint.x), Math.round(aimPoint.y), Math.round(aimPoint.w), Math.round(aimPoint.h)],
    });
  };
  // 视口 / 位图 / 像素比：视口按 CSS 像素存，渲染时由 three 乘 pixelRatio。
  window.__vp = () => {
    renderer.getViewport(aimVp);
    renderer.getSize(aimSize);
    return JSON.stringify({
      vp: [+aimVp.x.toFixed(1), +aimVp.y.toFixed(1), +aimVp.z.toFixed(1), +aimVp.w.toFixed(1)],
      size: [aimSize.x, aimSize.y],
      buf: [renderer.domElement.width, renderer.domElement.height],
      pr: renderer.getPixelRatio(),
      aspect: +camera.aspect.toFixed(5),
    });
  };
}

// 世界坐标 → 画布里的 CSS 像素。
function aimProject(x, y, z) {
  aimProj.set(x, y, z).project(camera);
  return {
    x: aimPoint.left + (aimProj.x * 0.5 + 0.5) * aimPoint.w,
    y: aimPoint.top + (-aimProj.y * 0.5 + 0.5) * aimPoint.h,
  };
}

// ?aim=1 时把那本画框投回屏幕上画个虚线框：正常应该正好套住墙上那张画框。
// 框没套住、或者画框中心跟十字差出几十像素，就说明取景点和看得见的画框不是一回事。
function paintAimFrame(index) {
  if (!params.has("aim") || !aimDebugEl) return;
  if (index < 0 || !built || !built.frames[index]) {
    aimFrameLines = "hover none";
    if (aimMarkEl) aimMarkEl.hidden = true;
  } else {
    const f = built.frames[index];
    const site = sites[f.siteIndex];
    const half = { w: TRAV_OUTER.w / 2, h: TRAV_OUTER.h / 2 };
    const a = aimProject(f.x - half.w, f.y + half.h, f.z);
    const b = aimProject(f.x + half.w, f.y - half.h, f.z);
    const left = Math.min(a.x, b.x);
    const top = Math.min(a.y, b.y);
    const width = Math.abs(b.x - a.x);
    const height = Math.abs(b.y - a.y);
    const cx = aimPoint.left + aimPoint.x;
    const cy = aimPoint.top + aimPoint.y;
    if (!aimMarkEl) {
      aimMarkEl = document.createElement("div");
      aimMarkEl.id = "aim-mark";
      aimMarkEl.style.cssText =
        "position:fixed;z-index:19;pointer-events:none;border:1px dashed #6cf;box-sizing:border-box";
      document.body.appendChild(aimMarkEl);
    }
    aimMarkEl.hidden = false;
    aimMarkEl.style.left = left.toFixed(1) + "px";
    aimMarkEl.style.top = top.toFixed(1) + "px";
    aimMarkEl.style.width = width.toFixed(1) + "px";
    aimMarkEl.style.height = height.toFixed(1) + "px";
    const dx = left + width / 2 - cx;
    const dy = top + height / 2 - cy;
    aimFrameLines = [
      "hover #" + index + " " + (site ? site.title : ""),
      "box " + Math.round(width) + "x" + Math.round(height) + " d " + dx.toFixed(0) + "," + dy.toFixed(0),
      "hit " + aimHit.x.toFixed(2) + "," + aimHit.y.toFixed(2) + " t " + aimHit.t.toFixed(2) + "m",
      "min " + lookMin().toFixed(2) + "m third " + (thirdPerson ? 1 : 0),
    ].join("\n");
  }
  paintAimDebug(view.getBoundingClientRect());
}

// 每次取景检查之后都刷一遍读数：光标和虚线框跟着画面走，不能只在序号变了才更新。
function paintAimMaybe() {
  if (params.has("aim")) paintAimFrame(hoverIndex);
}

let sizedW = 0;
let sizedH = 0;
// 4K 屏上 DPR 1.25 会把画布撑到 4800×2700，像素数翻倍。总像素封在 3840×2160：
// 1080p、2K 都碰不到这条线，只有 4K 会从 1.25 收到 1.0，抗锯齿仍然保留。
// 这是硬上限：超大窗口下 capDpr 可能低于 0.75，此时允许实际倍率低于低档的 0.75。
const MAX_BUFFER_PIXELS = 3840 * 2160;
resize();
renderer.clear();
setLoadProgress(0.02);
requestAnimationFrame(pumpLoad);

function resize() {
  // 先摆准星：地址栏收起时画布尺寸可能一点没变，准星照样得跟着挪。
  placeAim();
  fitView();
}

// 画面铺多大，只认画布自己的 CSS 盒子。转屏那一刻 window.innerWidth 和
// visualViewport 常常还是上一屏的数字，照它们算出来的位图和盒子对不上，
// 整幅画就被拉扁。
function viewBox() {
  let w = view.clientWidth || 0;
  let h = view.clientHeight || 0;
  if (!w || !h) {
    const rect = view.getBoundingClientRect();
    w = rect.width || window.innerWidth || 1;
    h = rect.height || window.innerHeight || 1;
  }
  return { w: Math.round(w), h: Math.max(1, Math.round(h)) };
}

// 实际渲染倍率：wanted 是先按档位/设备像素比想要的值（不低于 0.75），
// capDpr 是总像素预算给出的硬上限。两者取小，而不是先封顶再把 0.75 这个下限抬回去：
// 这样 4K 屏照旧从 1.25 收到 1.0，1080p/2K 不动；只有超宽/超大的盒子在 capDpr < 0.75 时
// 才会让实际倍率低于 0.75，保证缓冲像素数始终不超过 MAX_BUFFER_PIXELS。
function fitPixelRatio(wanted, boxW, boxH) {
  const capDpr = Math.sqrt(MAX_BUFFER_PIXELS / Math.max(1, boxW * boxH));
  return Math.min(Math.max(0.75, wanted), capDpr);
}

// 只对尺寸。轮询时每一帧都调它，盒子没变就读两个数走开。
function fitView() {
  const box = viewBox();
  // 尺寸没变就别再 setSize。iOS 上反复改画布位图，页面会自己越放越大。
  if (box.w === sizedW && box.h === sizedH) return;
  sizedW = box.w;
  sizedH = box.h;
  // 高档 dpr=0：跟改之前一样按设备像素比、最多 1.25；低/中档用档位里写死的倍率。
  const wanted = quality.plan.dpr || Math.min(window.devicePixelRatio || 1, 1.25);
  renderer.setPixelRatio(fitPixelRatio(wanted, box.w, box.h));
  renderer.setSize(box.w, box.h, false);
  const aspect = box.w / box.h;
  camera.aspect = aspect;
  // 横向视角封顶：宽高比超过 16:9 就把竖向视角收一点，横向停在 16:9 那一档。
  camera.fov = 2 * Math.atan(Math.min(BASE_TAN_HALF, MAX_TAN_HALF / aspect)) * RAD_TO_DEG;
  camera.updateProjectionMatrix();
  // 盒子变了，准星和取景射线的中心跟着换。
  placeAim();
  if (artHall) artHall.resize(box.w, box.h);
}

// 转屏那一瞬量到的盒子常常还是上一屏的，而且这一次可能再不发 resize：
// 只量一次就一直沿用横屏的位图，竖屏回来画面被左右压扁。转完连量一会儿，
// 盒子真变了才 setSize，所以多量几次不会把页面放大。
let fitGen = 0;
function settleView(ms) {
  const gen = ++fitGen;
  const until = performance.now() + (ms || 1000);
  fitView();
  (function again() {
    if (gen !== fitGen) return;
    fitView();
    if (performance.now() < until) requestAnimationFrame(again);
  })();
}

function setHover(index) {
  if (!mats || index === hoverIndex) return;
  if (hoverIndex >= 0) mats.setColorAt(hoverIndex, baseColors[hoverIndex]);
  hoverIndex = index;
  if (index >= 0) {
    mats.setColorAt(index, hoverColors[index]);
    hoverEl.textContent = sites[built.frames[index].siteIndex].title;
    hoverEl.hidden = false;
  } else {
    hoverEl.hidden = true;
  }
  mats.flushColors();
}

function gateOpen() {
  const gate = document.getElementById("name-gate");
  return !!(gate && !gate.hidden);
}

function showEscCard() {
  escWantsCard = false;
  boot.hidden = false;
  document.body.classList.add("esc-card");
}

function hideEscCard() {
  if (gateOpen()) {
    boot.hidden = false;
    document.body.classList.add("esc-card");
    return;
  }
  document.body.classList.remove("esc-card");
  boot.hidden = true;
}

// 欢迎卡右上角那颗 ×（用户 m00001）：跟点卡片外面一样把卡收起来、接着走。
// 起名卡还开着时不抢指针锁——那里要打字，鼠标一锁就点不了输入框了。
function closeBootCard() {
  escWantsCard = false;
  document.body.classList.remove("esc-card");
  boot.hidden = true;
  if (gateOpen()) return;
  if (document.pointerLockElement !== view) requestWalk();
}

function requestWalk() {
  if (visitorOut) return;
  parkFocus();
  if (document.body.classList.contains("touch-play")) {
    document.body.classList.add("walking");
    return;
  }
  const pending = view.requestPointerLock();
  if (pending && typeof pending.catch === "function") pending.catch(() => {});
}

function releaseLook() {
  if (document.pointerLockElement !== view) return;
  lookReleasedByPage = true;
  document.exitPointerLock();
}

function beginOrbit() {
  if (orbiting || !thirdPerson) return;
  if (document.pointerLockElement !== view) return;
  if (corner.classList.contains("nav-open")) return;
  bodyLook.rotation.copy(camera.rotation);
  bodyLook.rotation.z = 0;
  orbitYaw = camera.rotation.y;
  orbitPitch = camera.rotation.x;
  orbiting = true;
}

function endOrbit() {
  if (!orbiting) return;
  orbiting = false;
  camera.rotation.copy(bodyLook.rotation);
  camera.rotation.z = 0;
}

function lookSource() {
  if (!orbiting) return camera;
  bodyLook.updateMatrixWorld();
  return bodyLook;
}

// 画框卡的开合动画照汉堡菜单卡那套（museum.css 的 #panel.panel-in / .panel-out，参数和写法见
// 交接.md「卡片开合动画（入场 / 退场，可复用）」）：入场放完摘类，退场也要等放完才 hidden，
// 卡片才撑得到动画结束。收尾可能从 animationend 或超时进来，得幂等。
function settlePanelClose() {
  if (!panelClosing) return;
  panelClosing = false;
  clearTimeout(panelCloseTimer);
  panelCloseTimer = 0;
  panel.hidden = true;
  panel.classList.remove("panel-out");
}

// 卡片里子元素自己的动画也会冒上来，只认 target 就是卡片、名字也对得上的那一次。
panel.addEventListener("animationend", (event) => {
  if (event.target !== panel) return;
  if (event.animationName === "panel-fade-out") {
    settlePanelClose();
    return;
  }
  clearTimeout(panelInTimer);
  panelInTimer = 0;
  panel.classList.remove("panel-in");
});

function closePanel(relock) {
  if (panelClosing) return;
  const wasOpen = !panel.hidden;
  if (wasOpen) {
    // 先挂 .panel-out 再收：hidden 一置上卡片就从布局里摘掉，动画根本没机会放。
    // 退场期间卡片还在屏幕上，先掐掉点击；内联的 auto 会压过类的 none，这里一起收。
    panelClosing = true;
    clearTimeout(panelInTimer);
    panelInTimer = 0;
    clearTimeout(panelPointerTimer);
    panelPointerTimer = 0;
    panel.classList.remove("panel-in");
    panel.classList.add("panel-out");
    panel.style.pointerEvents = "none";
    // 系统关了动效时不会来 animationend，直接收；有动效则等放完（380ms 是兜底）。
    if (getComputedStyle(panel).animationName === "none") settlePanelClose();
    else panelCloseTimer = window.setTimeout(settlePanelClose, 380);
  } else {
    panel.hidden = true;
  }
  if (guestbook.hidden) document.body.classList.remove("reading");
  if (!relock || corner.classList.contains("nav-open")) return;
  requestWalk();
}

function interactiveTarget(target) {
  return !!(target && target.closest && target.closest(
    "#panel, #guestbook, #screen-gate, #drawer, #name-gate, #kick-gate, #chat-bar, #lift-pad, #boot, #day, #hud-row, #drawer-toggle, #map-card, #map-switch, #touch-pad, a, button, input, textarea, label",
  ));
}

function enterWalk() {
  hideEscCard();
  if (presence) presence.dismiss();
  closePanel(false);
  closeGuestbook(false);
  if (artHall) artHall.closeDialog();
  requestWalk();
}

function parkFocus() {
  const gate = document.getElementById("name-gate");
  if (gate && !gate.hidden) return;
  const el = document.activeElement;
  if (el && el.closest && el.closest("#chat-bar, #name-gate")) return;
  if (el && el !== view && el !== document.body && el.blur) el.blur();
  view.focus({ preventScroll: true });
}

function readLocalNotes() {
  try {
    const raw = JSON.parse(localStorage.getItem(NOTES_KEY) || "[]");
    if (!Array.isArray(raw)) return [];
    const out = [];
    for (let i = 0; i < raw.length && out.length < 200; i++) {
      const row = raw[i];
      if (!row || !row.text) continue;
      out.push({
        id: String(row.id || i),
        name: String(row.name || "访客").slice(0, 12),
        text: String(row.text).slice(0, 120),
        at: Number(row.at) || 0,
        parent: row.parent ? String(row.parent) : "",
      });
    }
    return out;
  } catch {
    return [];
  }
}

function noteWhen(at) {
  const date = new Date(at || 0);
  if (!Number.isFinite(date.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return (date.getMonth() + 1) + "-" + date.getDate() + " " + pad(date.getHours()) + ":" + pad(date.getMinutes());
}

function noteSource() {
  return notesShared ? sharedNotes : localNotes;
}

const PLAN_NS = "http://www.w3.org/2000/svg";
const PLAN_PITCH = 36;
const PLAN_TOP = 28;
const PLAN_DEPTH = 22;
const PLAN_LABEL = 16;

function planNode(name, attrs) {
  const el = document.createElementNS(PLAN_NS, name);
  if (attrs) {
    const keys = Object.keys(attrs);
    for (let i = 0; i < keys.length; i++) el.setAttribute(keys[i], attrs[keys[i]]);
  }
  return el;
}

function planPoints(points) {
  let text = "";
  for (let i = 0; i < points.length; i++) {
    if (i) text += " ";
    text += points[i][0].toFixed(1) + "," + points[i][1].toFixed(1);
  }
  return text;
}

function planProject(x, z, level) {
  const shell = built.shell;
  const spanX = shell.maxX - shell.minX || 1;
  const spanZ = shell.maxZ - shell.minZ || 1;
  const u = (x - shell.minX) / spanX;
  const v = (shell.maxZ - z) / spanZ;
  const sx = 18 + u * 132 + v * 46;
  const sy = PLAN_TOP + (built.floors - level) * PLAN_PITCH - v * PLAN_DEPTH;
  return [sx, sy];
}

function planQuad(x0, z0, x1, z1, level) {
  return [
    planProject(x0, z1, level),
    planProject(x1, z1, level),
    planProject(x1, z0, level),
    planProject(x0, z0, level),
  ];
}

function planWall(x0, z0, x1, z1, low, high) {
  return [
    planProject(x0, z0, low),
    planProject(x1, z1, low),
    planProject(x1, z1, high),
    planProject(x0, z0, high),
  ];
}

function planClamp(x, z, floor) {
  const shell = built.shell;
  const deck = built.deck;
  const deckReach = deck ? deck.r + 0.8 : 2.4;
  if (z > shell.maxZ) {
    const limit = floor > 0 ? shell.maxZ + deckReach : shell.maxZ + 2.6;
    if (z > limit) z = limit;
  }
  if (z < shell.minZ - 0.6) z = shell.minZ - 0.4;
  if (x < shell.minX - 0.8) x = shell.minX - 0.4;
  if (x > shell.maxX + 0.8) x = shell.maxX + 0.4;
  return { x, z, floor };
}

function planFocus() {
  return planClamp(px, pz, playerFloor());
}

function planOthers() {
  if (!presence || !presence.linked() || presence.solo()) return [];
  const list = presence.others();
  const floors = built.floors || 1;
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const person = list[i];
    if (!person) continue;
    let floor = Math.round((person.y || 0) / STORY);
    if (floor < 0) floor = 0;
    if (floor > floors - 1) floor = floors - 1;
    const at = planClamp(person.x || 0, person.z || 0, floor);
    out.push({
      id: person.id || String(i),
      name: person.name || "访客",
      x: at.x,
      z: at.z,
      floor,
    });
  }
  return out;
}

function planLabel(floor) {
  const names = built.floorNames && built.floorNames[floor];
  const span = built.floorSpans && built.floorSpans[floor];
  return liftFloorLabel(names, floor, hangSort, span);
}

function planSignature() {
  let sig = hangSort + "|" + built.floors + "|" + playerFloor();
  for (let f = 0; f < built.floors; f++) sig += "|" + planLabel(f);
  return sig;
}

function scrollPlanTo(floor) {
  const paneEl = guestbookPlanScroll || guestbookPlan;
  if (!paneEl || !guestbookPlan || guestbookPlan.hidden) return;
  const row = document.getElementById("plan-label-" + floor);
  if (!row) return;
  const pane = paneEl.getBoundingClientRect();
  const box = row.getBoundingClientRect();
  paneEl.scrollTop += box.top - pane.top - pane.height / 2 + box.height / 2;
}

function movePlanYou() {
  const mark = document.getElementById("plan-you");
  if (!mark || !built) return;
  const at = planFocus();
  const point = planProject(at.x, at.z, at.floor);
  mark.setAttribute("transform", "translate(" + point[0].toFixed(1) + " " + point[1].toFixed(1) + ")");
}

function apronPiece() {
  const shell = built.shell;
  return {
    points: [
      planProject(shell.minX, shell.maxZ + 3.2, 0),
      planProject(shell.maxX, shell.maxZ + 3.2, 0),
      planProject(shell.maxX, shell.maxZ, 0),
      planProject(shell.minX, shell.maxZ, 0),
    ],
    fill: "#efeae3",
    stroke: "none",
    width: 0,
  };
}

function doorPiece() {
  const shell = built.shell;
  return {
    points: planWall(-DOOR, shell.maxZ, DOOR, shell.maxZ, 0, 0.55),
    fill: "none",
    stroke: "#2c2926",
    width: 1.4,
  };
}

// 一层楼的斜向画法。示意图和右上角平面图都读这一份。
function floorPieces(f, here) {
  const shell = built.shell;
  const stair = built.stair;
  const deck = built.deck;
  const top = f + 0.92;
  const on = f === here;
  const pieces = [
    {
      points: planWall(shell.minX, shell.minZ, shell.maxX, shell.minZ, f, top),
      fill: on ? "rgba(232, 214, 196, 0.45)" : "rgba(244, 241, 236, 0.72)",
      stroke: "rgba(44, 41, 38, 0.28)",
      width: 1,
    },
    {
      points: planWall(shell.minX, shell.minZ, shell.minX, shell.maxZ, f, top),
      fill: "rgba(236, 232, 226, 0.55)",
      stroke: "rgba(44, 41, 38, 0.28)",
      width: 1,
    },
    {
      points: planWall(shell.maxX, shell.minZ, shell.maxX, shell.maxZ, f, top),
      fill: "rgba(236, 232, 226, 0.4)",
      stroke: "rgba(44, 41, 38, 0.22)",
      width: 1,
    },
    {
      points: planQuad(shell.minX, shell.minZ, shell.maxX, shell.maxZ, f),
      fill: on ? "#f4e2cc" : "rgba(255, 252, 248, 0.82)",
      stroke: on ? "#2c2926" : "rgba(44, 41, 38, 0.45)",
      width: on ? 1.4 : 1,
    },
    {
      points: planQuad(LIFT.xRear, LIFT.z0, LIFT.xDoor, LIFT.z1, f),
      fill: "rgba(183, 207, 224, 0.9)",
      stroke: "#5d7e96",
      width: 1,
    },
  ];
  if (stair) {
    pieces.push({
      points: planQuad(
        Math.min(stair.f1x0, stair.landX0),
        Math.min(stair.f2z0, stair.landZ0),
        Math.max(stair.f2x1, stair.landX1),
        Math.max(stair.f1z1, stair.landZ1),
        f,
      ),
      fill: "rgba(228, 203, 184, 0.95)",
      stroke: "#8c6a52",
      width: 1,
    });
  }
  if (deck && f > 0) {
    const arc = [];
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI * i / 8;
      arc.push(planProject(deck.x + Math.cos(a) * deck.r, deck.z + Math.sin(a) * deck.r, f));
    }
    pieces.push({
      points: arc,
      fill: "none",
      stroke: "rgba(44, 41, 38, 0.35)",
      width: 1,
      open: true,
    });
  }
  return pieces;
}

function appendPiece(svg, piece) {
  svg.appendChild(planNode(piece.open ? "polyline" : "polygon", {
    points: planPoints(piece.points),
    fill: piece.fill || "none",
    stroke: piece.stroke || "none",
    "stroke-width": String(piece.width == null ? 1 : piece.width),
  }));
}

function cornerPieces(here) {
  const pieces = [];
  if (here === 0) pieces.push(apronPiece());
  const floors = floorPieces(here, here);
  for (let i = 0; i < floors.length; i++) pieces.push(floors[i]);
  if (here === 0) pieces.push(doorPiece());
  return pieces;
}

function growBox(box, x, y) {
  if (x < box.minX) box.minX = x;
  if (y < box.minY) box.minY = y;
  if (x > box.maxX) box.maxX = x;
  if (y > box.maxY) box.maxY = y;
}

function piecesBox(pieces) {
  const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (let i = 0; i < pieces.length; i++) {
    const pts = pieces[i].points;
    for (let p = 0; p < pts.length; p++) growBox(box, pts[p][0], pts[p][1]);
  }
  return box;
}

function labelPoints(here) {
  const pts = [];
  const liftMark = planProject((LIFT.xRear + LIFT.xDoor) / 2, LIFT.cz, here + 0.15);
  const lx = Math.max(2, liftMark[0] - 28);
  pts.push([lx, liftMark[1] - 10], [lx + 32, liftMark[1] + 6]);
  const stair = built.stair;
  if (stair) {
    const stairMark = planProject(
      (Math.min(stair.f1x0, stair.landX0) + Math.max(stair.f2x1, stair.landX1)) / 2,
      (Math.min(stair.f2z0, stair.landZ0) + Math.max(stair.f1z1, stair.landZ1)) / 2,
      here + 0.2,
    );
    pts.push([stairMark[0] - 14, stairMark[1] - 10], [stairMark[0] + 28, stairMark[1] + 6]);
  }
  return pts;
}

const CORNER_PAD = 16;

function cornerPlanLayout(w) {
  const here = playerFloor();
  const pieces = cornerPieces(here);
  const box = piecesBox(pieces);
  const labels = labelPoints(here);
  for (let i = 0; i < labels.length; i++) growBox(box, labels[i][0], labels[i][1]);
  const bw = Math.max(1, box.maxX - box.minX);
  const bh = Math.max(1, box.maxY - box.minY);
  const innerW = Math.max(40, w - CORNER_PAD * 2);
  const s = innerW / bw;
  return { here, pieces, box, s, h: bh * s + CORNER_PAD * 2 };
}

function cornerPlanHeight(w) {
  if (!built || !built.shell) return Math.round((w || 180) * 0.46);
  return Math.ceil(cornerPlanLayout(w || 180).h);
}

function paintPiece(ctx, piece, map, s) {
  const pts = piece.points;
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const p = map(pts[i]);
    if (i) ctx.lineTo(p[0], p[1]);
    else ctx.moveTo(p[0], p[1]);
  }
  if (!piece.open) ctx.closePath();
  if (piece.fill && piece.fill !== "none") {
    ctx.fillStyle = piece.fill;
    ctx.fill();
  }
  if (piece.stroke && piece.stroke !== "none" && piece.width) {
    ctx.strokeStyle = piece.stroke;
    ctx.lineWidth = piece.width * s;
    ctx.stroke();
  }
}

function paintPin(ctx, x, y, s, you) {
  const outer = (you ? 6.5 : 5.5) * s;
  const inner = (you ? 2.4 : 2.1) * s;
  const stroke = you ? "#c4503a" : "#3d5c73";
  ctx.beginPath();
  ctx.arc(x, y, outer, 0, Math.PI * 2);
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.lineWidth = (you ? 2 : 1.6) * s;
  ctx.strokeStyle = stroke;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, inner, 0, Math.PI * 2);
  ctx.fillStyle = stroke;
  ctx.fill();
}

function paintCornerPlan(ctx, w) {
  if (!built || !built.shell) return;
  const lay = cornerPlanLayout(w);
  const s = lay.s;
  const box = lay.box;
  const mapPt = (p) => [CORNER_PAD + (p[0] - box.minX) * s, CORNER_PAD + (p[1] - box.minY) * s];
  const pieces = lay.pieces;
  for (let i = 0; i < pieces.length; i++) paintPiece(ctx, pieces[i], mapPt, s);
  const here = lay.here;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.font = (11 * s) + "px \"Segoe UI\", \"PingFang SC\", \"Microsoft YaHei\", sans-serif";
  const liftMark = planProject((LIFT.xRear + LIFT.xDoor) / 2, LIFT.cz, here + 0.15);
  const liftLabel = mapPt([Math.max(2, liftMark[0] - 28), liftMark[1] + 4]);
  ctx.fillStyle = "#3d5c73";
  ctx.fillText("电梯", liftLabel[0], liftLabel[1]);
  const stair = built.stair;
  if (stair) {
    const stairMark = planProject(
      (Math.min(stair.f1x0, stair.landX0) + Math.max(stair.f2x1, stair.landX1)) / 2,
      (Math.min(stair.f2z0, stair.landZ0) + Math.max(stair.f1z1, stair.landZ1)) / 2,
      here + 0.2,
    );
    const stairLabel = mapPt([stairMark[0] - 12, stairMark[1] + 4]);
    ctx.fillStyle = "#6d4c38";
    ctx.fillText("楼梯", stairLabel[0], stairLabel[1]);
  }
  const people = planOthers();
  ctx.font = (12 * s) + "px \"Segoe UI\", \"PingFang SC\", \"Microsoft YaHei\", sans-serif";
  ctx.textAlign = "center";
  for (let i = 0; i < people.length; i++) {
    if (people[i].floor !== here) continue;
    const at = mapPt(planProject(people[i].x, people[i].z, people[i].floor));
    paintPin(ctx, at[0], at[1], s, false);
    ctx.fillStyle = "#3d5c73";
    ctx.fillText(people[i].name, at[0], at[1] - 9 * s);
  }
  const youAt = planFocus();
  const you = mapPt(planProject(youAt.x, youAt.z, youAt.floor));
  paintPin(ctx, you[0], you[1], s, true);
  ctx.font = (11 * s) + "px \"Segoe UI\", \"PingFang SC\", \"Microsoft YaHei\", sans-serif";
  ctx.textAlign = "left";
  ctx.fillStyle = "#c4503a";
  ctx.fillText("你", you[0] + 8 * s, you[1] - 7 * s);
}

function planTextWidth(text) {
  let width = 0;
  const size = PLAN_LABEL;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code <= 32) width += size * 0.4;
    else if (code < 128) width += size * 0.72;
    else width += size;
  }
  return width;
}

function planLabelLift(node, glyphIndex, fallbackText) {
  if (glyphIndex <= 0) return 0;
  try {
    const start = node.getStartPositionOfChar(glyphIndex).x - node.getStartPositionOfChar(0).x;
    if (isFinite(start) && start > 0) return start;
  } catch {}
  try {
    const start = node.getSubStringLength(0, glyphIndex);
    if (isFinite(start) && start > 0) return start;
  } catch {}
  return planTextWidth(fallbackText);
}

function drawMuseumPlan() {
  if (!guestbookPlan || !built || !built.shell) return;
  const shell = built.shell;
  const floors = built.floors;
  const here = playerFloor();
  let labelW = 48;
  for (let f = 0; f < floors; f++) labelW = Math.max(labelW, planTextWidth(planLabel(f)));
  const labelX = 18 + 132 + 46 + 28;
  const width = Math.ceil(labelX + labelW + 16);
  const height = Math.ceil(PLAN_TOP + floors * PLAN_PITCH + 24);
  const svg = planNode("svg", {
    width: String(width),
    height: String(height),
    viewBox: "0 0 " + width + " " + height,
    role: "img",
    "aria-label": "博物馆示意图",
  });
  svg.style.display = "block";
  svg.style.fontFamily = '"Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
  appendPiece(svg, apronPiece());
  const stair = built.stair;
  for (let f = 0; f < floors; f++) {
    const pieces = floorPieces(f, here);
    for (let i = 0; i < pieces.length; i++) appendPiece(svg, pieces[i]);
  }
  const roof = planNode("polygon", {
    points: planPoints([
      planProject(shell.minX - 0.7, shell.maxZ + 0.5, floors - 0.02),
      planProject(shell.maxX + 0.7, shell.maxZ + 0.5, floors - 0.02),
      planProject(shell.maxX + 0.7, shell.minZ - 0.5, floors - 0.02),
      planProject(shell.minX - 0.7, shell.minZ - 0.5, floors - 0.02),
    ]),
    fill: "#e7e2db",
    stroke: "#2c2926",
    "stroke-width": "1.2",
  });
  svg.appendChild(roof);
  appendPiece(svg, doorPiece());
  const liftMark = planProject((LIFT.xRear + LIFT.xDoor) / 2, LIFT.cz, 0.15);
  const liftText = planNode("text", {
    x: String(Math.max(2, liftMark[0] - 28)),
    y: String(liftMark[1] + 4),
    fill: "#3d5c73",
    "font-size": "11",
  });
  liftText.textContent = "电梯";
  svg.appendChild(liftText);
  if (stair) {
    const stairMark = planProject(
      (Math.min(stair.f1x0, stair.landX0) + Math.max(stair.f2x1, stair.landX1)) / 2,
      (Math.min(stair.f2z0, stair.landZ0) + Math.max(stair.f1z1, stair.landZ1)) / 2,
      0.2,
    );
    const stairText = planNode("text", {
      x: String(stairMark[0] - 12),
      y: String(stairMark[1] + 4),
      fill: "#6d4c38",
      "font-size": "11",
    });
    stairText.textContent = "楼梯";
    svg.appendChild(stairText);
  }
  const labelRows = [];
  for (let f = 0; f < floors; f++) {
    const anchor = planProject(shell.maxX, shell.maxZ, f);
    const y = anchor[1].toFixed(1);
    const line = planNode("line", {
      x1: anchor[0].toFixed(1),
      y1: y,
      x2: String(labelX - 8),
      y2: y,
      stroke: f === here ? "#2c2926" : "rgba(44, 41, 38, 0.4)",
      "stroke-width": "1.25",
    });
    svg.appendChild(line);
    const text = planNode("text", {
      id: "plan-label-" + f,
      x: String(labelX),
      y,
      fill: f === here ? "#2c2926" : "#6f6a64",
      "font-size": String(PLAN_LABEL),
      "font-weight": f === here ? "600" : "400",
      "dominant-baseline": "middle",
    });
    const label = planLabel(f);
    text.textContent = label;
    svg.appendChild(text);
    labelRows.push({ line, text, label, pivot: label.indexOf("楼"), lift: 0 });
  }
  svg.appendChild(planNode("g", { id: "plan-people" }));
  const youAt = planFocus();
  const youPoint = planProject(youAt.x, youAt.z, youAt.floor);
  const you = planNode("g", {
    id: "plan-you",
    transform: "translate(" + youPoint[0].toFixed(1) + " " + youPoint[1].toFixed(1) + ")",
  });
  you.appendChild(planNode("circle", { cx: "0", cy: "0", r: "6.5", fill: "#fff", stroke: "#c4503a", "stroke-width": "2" }));
  you.appendChild(planNode("circle", { cx: "0", cy: "0", r: "2.4", fill: "#c4503a" }));
  const youText = planNode("text", { x: "8", y: "-7", fill: "#c4503a", "font-size": "11" });
  youText.textContent = "你";
  you.appendChild(youText);
  svg.appendChild(you);
  const host = guestbookPlanScroll || guestbookPlan;
  host.replaceChildren(svg);

  // 每层名的楼号前缀长短不同（1 楼 / 10 楼），整行左对齐会让「楼」左右错开。
  // 量出「楼」前面的真实字宽，把各行整行平移到同一个「楼」列：数字靠右收齐，
  // 右侧的楼名仍然从同一个位置出发。连接线也跟到各行自己的起点前 8px。
  let labelLift = 0;
  for (const row of labelRows) {
    if (row.pivot > 0) row.lift = planLabelLift(row.text, row.pivot, row.label.slice(0, row.pivot));
    if (row.lift > labelLift) labelLift = row.lift;
  }
  // 卡片宽度已经固定（museum.css 的 #guestbook），这里再量每行调整后的真实字宽，
  // 把 SVG 的 viewBox 收到最右一行字 + 2px，图里不空一截。
  let labelRight = labelX;
  for (const row of labelRows) {
    const startX = labelX + labelLift - row.lift;
    row.text.setAttribute("x", String(startX));
    row.line.setAttribute("x2", String(startX - 8));
    let len = 0;
    if (typeof row.text.getComputedTextLength === "function") len = row.text.getComputedTextLength();
    if (!len) {
      try { len = row.text.getBBox().width; } catch { len = 0; }
    }
    if (len > 0) labelRight = Math.max(labelRight, startX + len);
  }
  if (labelRight > labelX) {
    const tightWidth = Math.ceil(labelRight + 2);
    svg.setAttribute("width", String(tightWidth));
    svg.setAttribute("viewBox", "0 0 " + tightWidth + " " + height);
  }
  planPeopleKey = "";
}

function syncPlanPeople() {
  const group = document.getElementById("plan-people");
  if (!group || !built) return;
  const people = planOthers();
  let key = "";
  for (let i = 0; i < people.length; i++) key += people[i].id + "\t" + people[i].name + "\n";
  if (key !== planPeopleKey) {
    planPeopleKey = key;
    group.replaceChildren();
    for (let i = 0; i < people.length; i++) {
      const node = planNode("g");
      node.appendChild(planNode("circle", {
        cx: "0",
        cy: "0",
        r: "5.5",
        fill: "#fff",
        stroke: "#3d5c73",
        "stroke-width": "1.6",
      }));
      node.appendChild(planNode("circle", { cx: "0", cy: "0", r: "2.1", fill: "#3d5c73" }));
      const label = planNode("text", {
        x: "0",
        y: "-9",
        fill: "#3d5c73",
        "font-size": "12",
        "text-anchor": "middle",
      });
      label.textContent = people[i].name;
      node.appendChild(label);
      group.appendChild(node);
    }
  }
  const nodes = group.children;
  for (let i = 0; i < people.length && i < nodes.length; i++) {
    const point = planProject(people[i].x, people[i].z, people[i].floor);
    nodes[i].setAttribute("transform", "translate(" + point[0].toFixed(1) + " " + point[1].toFixed(1) + ")");
  }
}

function syncMuseumPlan(forceScroll) {
  // 示意图页签藏着时不画、也不量：display:none 下 getComputedTextLength() 是 0，
  // 会把卡片宽度算回固定值。等 showGuestTab("plan") 亮出来再按新签名重画。
  if (!built || !guestbookPlan || guestbook.hidden || guestbookPlan.hidden) return;
  const sig = planSignature();
  const floor = playerFloor();
  if (sig !== planSig) {
    const host = guestbookPlanScroll || guestbookPlan;
    const keep = host.scrollTop;
    planSig = sig;
    drawMuseumPlan();
    syncPlanPeople();
    if (!forceScroll && floor === planSeenFloor) host.scrollTop = keep;
  } else {
    movePlanYou();
    syncPlanPeople();
  }
  if (forceScroll || floor !== planSeenFloor) {
    planSeenFloor = floor;
    scrollPlanTo(floor);
  }
}

function showGuestTab(which) {
  const plan = which !== "notes";
  if (guestbookTabPlan) guestbookTabPlan.setAttribute("aria-selected", plan ? "true" : "false");
  if (guestbookTabNotes) guestbookTabNotes.setAttribute("aria-selected", plan ? "false" : "true");
  if (guestbookPlan) guestbookPlan.hidden = !plan;
  if (guestbookNotes) guestbookNotes.hidden = plan;
  if (plan) syncMuseumPlan(true);
}

function noteFrom(raw) {
  return {
    id: String((raw && raw.id) || ""),
    name: (raw && raw.name) || "访客",
    text: (raw && raw.text) || "",
    at: Number(raw && raw.at) || 0,
    parent: raw && raw.parent ? String(raw.parent) : "",
  };
}

function noteThreads(notes) {
  const ordered = notes.slice().sort((a, b) => (a.at || 0) - (b.at || 0));
  const ids = new Set();
  for (let i = 0; i < ordered.length; i++) ids.add(ordered[i].id);
  const kids = new Map();
  const roots = [];
  for (let i = 0; i < ordered.length; i++) {
    const note = ordered[i];
    const parent = note.parent && ids.has(note.parent) ? note.parent : "";
    if (!parent) {
      roots.push(note);
      continue;
    }
    let list = kids.get(parent);
    if (!list) {
      list = [];
      kids.set(parent, list);
    }
    list.push(note);
  }
  roots.reverse();
  return { roots, kids };
}

function placeReplyForm() {
  if (!guestbookForm || !guestbookList) return;
  if (guestbookReplying) guestbookReplying.hidden = !replyTo;
  const buttons = guestbookList.querySelectorAll(".note-reply");
  for (let i = 0; i < buttons.length; i++) buttons[i].hidden = false;
  if (!replyTo) {
    guestbookList.before(guestbookForm);
    return;
  }
  let host = null;
  const nodes = guestbookList.querySelectorAll("[data-note-id]");
  for (let i = 0; i < nodes.length; i++) {
    if (nodes[i].dataset.noteId === replyTo) {
      host = nodes[i];
      break;
    }
  }
  if (host) {
    host.append(guestbookForm);
    const body = host.querySelector(".note-body");
    const own = body && body.querySelector(".note-reply");
    if (own) own.hidden = true;
  } else guestbookList.before(guestbookForm);
}

function fillNote(note) {
  const li = document.createElement("li");
  li.dataset.noteId = note.id;
  const body = document.createElement("div");
  body.className = "note-body";
  const meta = document.createElement("p");
  meta.className = "note-meta";
  meta.textContent = (note.name || "访客") + " · " + noteWhen(note.at);
  const text = document.createElement("p");
  text.className = "note-text";
  text.textContent = note.text || "";
  const reply = document.createElement("button");
  reply.type = "button";
  reply.className = "note-reply";
  reply.textContent = "回复";
  reply.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    replyTo = note.id;
    placeReplyForm();
    if (guestbookText) guestbookText.focus();
  });
  body.append(meta, text, reply);
  li.append(body);
  return li;
}

function appendThread(parent, note, kids) {
  const li = fillNote(note);
  const replies = kids.get(note.id);
  if (replies && replies.length) {
    const ol = document.createElement("ol");
    ol.className = "note-replies";
    for (let i = 0; i < replies.length; i++) appendThread(ol, replies[i], kids);
    li.append(ol);
  }
  parent.append(li);
}

function renderGuestbook() {
  if (guestbookForm && guestbookList) guestbookList.before(guestbookForm);
  guestbookHint.textContent = notesShared
    ? "写下你对趣站的寄语或感受！你也可以在这里吐槽任何事！"
    : "还没连上展厅。这些话先记在这台浏览器上。";
  const threaded = noteThreads(noteSource());
  const pages = Math.max(1, Math.ceil(threaded.roots.length / NOTE_PAGE));
  if (notePage > pages - 1) notePage = pages - 1;
  if (notePage < 0) notePage = 0;
  const slice = threaded.roots.slice(notePage * NOTE_PAGE, notePage * NOTE_PAGE + NOTE_PAGE);
  guestbookList.replaceChildren();
  if (!slice.length) {
    const empty = document.createElement("li");
    empty.className = "note-empty";
    empty.textContent = "还没有留言。";
    guestbookList.appendChild(empty);
  }
  for (let i = 0; i < slice.length; i++) appendThread(guestbookList, slice[i], threaded.kids);
  guestbookPage.textContent = (notePage + 1) + " / " + pages;
  guestbookPrev.disabled = notePage <= 0;
  guestbookNext.disabled = notePage >= pages - 1;
  placeReplyForm();
}

// 机器人（留言板）卡的开合动画照大屏卡那套（museum.css 的 #guestbook.guest-in / .guest-out，
// 参数和写法见 交接.md「卡片开合动画（入场 / 退场，可复用）」）：入场放完摘类，退场也要
// 等放完才 hidden，卡片才撑得到动画结束。收尾可能从 animationend 或超时进来，得幂等。
function settleGuestbookClose() {
  if (!guestClosing) return;
  guestClosing = false;
  clearTimeout(guestCloseTimer);
  guestCloseTimer = 0;
  guestbook.hidden = true;
  guestbook.classList.remove("guest-out");
}

// 卡片里子元素自己的动画也会冒上来，只认 target 就是卡片、名字也对得上的那一次。
guestbook.addEventListener("animationend", (event) => {
  if (event.target !== guestbook) return;
  if (event.animationName === "guest-fade-out") {
    settleGuestbookClose();
    return;
  }
  clearTimeout(guestInTimer);
  guestInTimer = 0;
  guestbook.classList.remove("guest-in");
});

function closeGuestbook(relock) {
  if (guestClosing) return;
  const wasOpen = !guestbook.hidden;
  if (wasOpen) {
    // 先挂 .guest-out 再收：hidden 一置上卡片就从布局里摘掉，动画根本没机会放。
    // 退场期间卡片还在屏幕上，先掐掉点击；内联的 auto 会压过类的 none，这里一起收。
    guestClosing = true;
    clearTimeout(guestInTimer);
    guestInTimer = 0;
    clearTimeout(guestPointerTimer);
    guestPointerTimer = 0;
    guestbook.classList.remove("guest-in");
    guestbook.classList.add("guest-out");
    guestbook.style.pointerEvents = "none";
    // 系统关了动效时不会来 animationend，直接收；有动效则等放完（380ms 是兜底）。
    if (getComputedStyle(guestbook).animationName === "none") settleGuestbookClose();
    else guestCloseTimer = window.setTimeout(settleGuestbookClose, 380);
  } else {
    guestbook.hidden = true;
  }
  if (wasOpen && !hoverRobot && presence && presence.linked() && presence.sendRobotFaceOff) presence.sendRobotFaceOff();
  if (panel.hidden) document.body.classList.remove("reading");
  if (!relock || corner.classList.contains("nav-open")) return;
  requestWalk();
}

function openGuestbook(which) {
  if (!panel.hidden) closePanel(false);
  renderGuestbook();
  // 上一段退场可能还没收尾：定时器清掉、类一起摘，卡片从第 0 帧重新放；本来就已经开着
  // （再点一次机器人）就不重放，只换页签。
  const replay = guestbook.hidden || guestClosing;
  clearTimeout(guestCloseTimer);
  clearTimeout(guestInTimer);
  guestCloseTimer = 0;
  guestInTimer = 0;
  guestClosing = false;
  if (replay) guestbook.classList.remove("guest-out", "guest-in");
  guestbook.hidden = false;
  document.body.classList.add("reading");
  showGuestTab(which === "notes" ? "notes" : "plan");
  if (replay) {
    // 布局都摊完了再挂 .guest-in（同大屏卡的 open()，先挂会从错的尺寸上起手）。
    void guestbook.offsetWidth;
    guestbook.classList.add("guest-in");
    if (getComputedStyle(guestbook).animationName === "none") {
      // 系统关了动效时不会来 animationend，别把 will-change 和「关掉糊底」留在卡片上。
      guestbook.classList.remove("guest-in");
    } else {
      // 中途被打断也可能等不到 animationend，兜一层超时；先到先算，另一条路由幂等挡掉。
      guestInTimer = window.setTimeout(() => {
        guestInTimer = 0;
        guestbook.classList.remove("guest-in");
      }, 380);
    }
  }
  guestbook.style.pointerEvents = "none";
  clearTimeout(guestPointerTimer);
  ignoreUntil = performance.now() + 420;
  guestPointerTimer = window.setTimeout(() => {
    guestPointerTimer = 0;
    guestbook.style.pointerEvents = "auto";
  }, 420);
  releaseLook();
}

function submitNote(event) {
  event.preventDefault();
  const text = guestbookText.value.replace(/[\u0000-\u001f]/g, "").trim().slice(0, 120);
  if (!text) return;
  const now = Date.now();
  if (now < noteWait) return;
  noteWait = now + 2500;
  const parent = replyTo;
  if (presence && presence.postNote(text, parent)) {
    guestbookText.value = "";
    replyTo = "";
    placeReplyForm();
    return;
  }
  localNotes.push({
    id: "local-" + now,
    name: (presence && presence.name()) || "访客",
    text,
    at: now,
    parent,
  });
  while (localNotes.length > 200) localNotes.shift();
  try {
    localStorage.setItem(NOTES_KEY, JSON.stringify(localNotes));
  } catch {
    /* 记不住就只留在这一页。 */
  }
  guestbookText.value = "";
  replyTo = "";
  if (!parent) notePage = 0;
  renderGuestbook();
}

function applySign(text, speed) {
  if (reception && typeof text === "string") reception.setSign(text, speed);
}

function onRobotMessage(view) {
  if (!view) return;
  applySign(view.sign, view.speed);
  const was = receptionDriver;
  receptionDriver = view.driver || "";
  const mine = presence && presence.myId();
  const linked = presence && presence.linked();
  const driving = !linked || !receptionDriver || mine === receptionDriver;
  // 司机这一页自己在走，房间回放慢一拍。卡片还开着时更不能把坐标盖掉，否则一关卡片就跳回旧位置。
  const holdPose = driving && was === receptionDriver && (was || robotLookHeld);
  if (holdPose) return;
  if (!driving || was !== receptionDriver) {
    const watching = driving && robotLookHeld;
    if (!watching) {
      receptionState.x = view.x;
      receptionState.z = view.z;
      receptionState.yaw = view.yaw;
      receptionState.face = view.yaw;
      receptionState.hold = 0;
      if (driving) {
        receptionRender.x = view.x;
        receptionRender.z = view.z;
        receptionRender.yaw = view.yaw;
      }
    }
    receptionFollow.x = view.x;
    receptionFollow.z = view.z;
    receptionFollow.yaw = view.yaw;
  }
}

function onNotesMessage(payload) {
  if (payload && payload.t === "note-drop") {
    const id = payload.id;
    sharedNotes = sharedNotes.filter((note) => note.id !== id);
    if (!guestbook.hidden) renderGuestbook();
    return;
  }
  notesShared = true;
  if (Array.isArray(payload)) {
    sharedNotes = [];
    for (let i = 0; i < payload.length; i++) sharedNotes.push(noteFrom(payload[i]));
    notePage = 0;
  } else if (payload && payload.text) {
    const note = noteFrom(payload);
    sharedNotes.push(note);
    if (sharedNotes.length > 200) sharedNotes.shift();
    if (!note.parent) notePage = 0;
  }
  if (!guestbook.hidden) renderGuestbook();
}

function onDeskUnlink() {
  receptionDriver = "";
  notesShared = false;
  liftShared = false;
  liftWish.clear();
  if (lift) lift.releaseFollow();
  if (!guestbook.hidden) renderGuestbook();
}

function lookMin() {
  let minT = 0.15;
  if (thirdPerson) {
    const gap = Math.hypot(camera.position.x - px, camera.position.y - (py + EYE), camera.position.z - pz);
    if (gap > minT) minT = gap - 0.25;
  }
  return minT;
}

function placeVideoHover(on) {
  const spot = on && artHall && artHall.hoverSpot ? artHall.hoverSpot() : null;
  document.body.classList.toggle("video-aim", !!spot);
  if (!spot) {
    hoverEl.style.left = "";
    hoverEl.style.top = "";
    hoverEl.style.bottom = "";
    return;
  }
  hoverNdc.set(spot.x, spot.y, spot.z).project(camera);
  // 标签跟着画布量，不要按 window.innerHeight：iOS 上那个是可见高度，比画布矮。
  const w = aimPoint.w;
  const h = aimPoint.h;
  const behind = hoverNdc.z < -1 || hoverNdc.z > 1;
  let sx = behind ? w / 2 : (hoverNdc.x * 0.5 + 0.5) * w;
  let sy = behind ? h - 28 : (-hoverNdc.y * 0.5 + 0.5) * h + 12;
  if (sx < 24) sx = 24;
  if (sx > w - 24) sx = w - 24;
  if (sy > h - 28) sy = h - 28;
  if (sy < 12) sy = 12;
  hoverEl.style.left = (aimPoint.left + sx) + "px";
  hoverEl.style.top = (aimPoint.top + sy) + "px";
  hoverEl.style.bottom = "auto";
}

function hoverUnderCrosshair() {
  hoverEl.style.left = "";
  hoverEl.style.top = "";
  hoverEl.style.bottom = "";
}

function aimHover() {
  const index = pickFrame();
  const robotDist = reception ? reception.pick(camera.position, lookDir, lookMin()) : -1;
  const seatDist = pickArtSeat();
  const screenDist = artHall ? artHall.pick(camera, lookDir, lookMin(), { x: px, y: py, z: pz }) : -1;
  const onSeat = seatDist >= 0 && (screenDist < 0 || seatDist <= screenDist) && (robotDist < 0 || seatDist < robotDist);
  if (onSeat && seatRide.mode !== "walk" && seatRide.mode !== "pose") {
    if (hoverIndex >= 0) setHover(-1);
    const seats = artSeats();
    const near = seats && seatInReach(seats[artSeatAim]);
    const showSeat = near && !(seatRide.mode === "seated" && artSeatAim === seatRide.index);
    hoverEl.textContent = showSeat ? "坐下" : "";
    hoverEl.hidden = !showSeat;
    seatHover = showSeat;
    screenHover = false;
    hoverRobot = false;
    hoverUnderCrosshair();
    placeVideoHover(false);
    return;
  }
  // 坐下不占用画框序号。看开后 setHover(-1) 发现序号已是 -1 会直接返回，提示要在这里收掉。
  if (seatHover) {
    seatHover = false;
    hoverEl.textContent = "";
    hoverEl.hidden = true;
  }
  const onScreen = screenDist >= 0 && screenDist < framePickDist && (robotDist < 0 || screenDist < robotDist);
  if (onScreen) {
    if (hoverIndex >= 0) setHover(-1);
    const seated = seatRide.mode === "seated";
    hoverEl.textContent = seated ? artHall.hoverLabel() : "坐到座位上";
    hoverEl.hidden = !hoverEl.textContent;
    screenHover = true;
    hoverRobot = false;
    if (seated) placeVideoHover(true);
    else {
      hoverUnderCrosshair();
      placeVideoHover(false);
    }
    return;
  }
  placeVideoHover(false);
  if (screenHover) {
    screenHover = false;
    hoverEl.hidden = true;
  }
  const onRobot = robotDist >= 0 && robotDist < framePickDist;
  if (onRobot) {
    if (hoverIndex >= 0) setHover(-1);
    hoverEl.textContent = "倔强小趣";
    hoverEl.hidden = false;
    hoverRobot = true;
    return;
  }
  if (hoverRobot) {
    hoverRobot = false;
    hoverEl.hidden = true;
  }
  setHover(index);
}

function crowdHere() {
  const people = [{ x: px, z: pz, y: py }];
  if (presence) {
    const others = presence.others();
    for (let i = 0; i < others.length; i++) people.push(others[i]);
  }
  return people;
}

function guestStillHere(id) {
  if (!presence || !id) return false;
  const others = presence.others();
  for (let i = 0; i < others.length; i++) {
    if (others[i] && others[i].id === id) return true;
  }
  return false;
}

function onRobotFace(msg) {
  if (!msg) return;
  const mine = presence && presence.myId();
  if (mine && msg.id === mine) return;
  if (msg.off) {
    if (remoteFace && msg.id === remoteFace.id) remoteFace = null;
    return;
  }
  if (!Number.isFinite(msg.x) || !Number.isFinite(msg.z)) return;
  remoteFace = { id: msg.id || "", x: msg.x, z: msg.z };
}

function showReception(now) {
  if (!reception) return;
  reception.group.visible = true;
  updateReception(0.016, now || performance.now());
}

function followRobotPos(dt, allowSnap) {
  const gap = Math.hypot(receptionFollow.x - receptionRender.x, receptionFollow.z - receptionRender.z);
  // 刚进馆、人还没看见它走到哪，差得远可以一次对齐。卡片开着时不能对齐，关上就会跳。
  if (allowSnap && gap > 1.6) {
    receptionRender.x = receptionFollow.x;
    receptionRender.z = receptionFollow.z;
    return;
  }
  if (gap < 0.004) {
    receptionRender.x = receptionFollow.x;
    receptionRender.z = receptionFollow.z;
    return;
  }
  const k = 1 - Math.exp(-Math.min(dt, 0.05) * 8);
  receptionRender.x += (receptionFollow.x - receptionRender.x) * k;
  receptionRender.z += (receptionFollow.z - receptionRender.z) * k;
}

function pinRobotFollow() {
  receptionFollow.x = receptionRender.x;
  receptionFollow.z = receptionRender.z;
  receptionFollow.yaw = receptionRender.yaw;
}

function updateReception(dt, now) {
  if (!reception) return;
  const card = !guestbook.hidden;
  const cardShut = robotCardWas && !card;
  robotCardWas = card;
  const linked = presence && presence.linked();
  const mine = presence && presence.myId();
  // 没连上、房间还没指定司机、或司机就是这一页，才由这里往前走。
  const driving = !visitorOut && !document.hidden && (!linked || !receptionDriver || mine === receptionDriver);
  if (remoteFace && !guestStillHere(remoteFace.id)) remoteFace = null;
  // 视线中心落在机器人身上时，它停步并转向这名玩家。卡片开着时同样停。
  const lookHere = hoverRobot && !visitorOut && document.body.classList.contains("touch-play");
  const watchGuest = !!(driving && !card && !lookHere && remoteFace);
  const attending = ((card || lookHere) && driving) || watchGuest;
  if (attending) {
    if (!robotLookHeld) rememberRobotHeading(receptionState);
    const tx = (card || lookHere) ? px : remoteFace.x;
    const tz = (card || lookHere) ? pz : remoteFace.z;
    aimRobot(receptionState, tx, tz);
    turnRobot(receptionState, dt);
    receptionRender.x = receptionState.x;
    receptionRender.z = receptionState.z;
    receptionRender.yaw = receptionState.yaw;
    pinRobotFollow();
    if (linked && mine && mine === receptionDriver) presence.sendRobot(receptionState);
    robotLookHeld = true;
  } else if (driving && !card) {
    if (robotLookHeld) {
      releaseRobotHeading(receptionState);
      robotLookHeld = false;
    }
    stepReception(receptionState, dt, crowdHere());
    receptionRender.x = receptionState.x;
    receptionRender.z = receptionState.z;
    receptionRender.yaw = receptionState.yaw;
    pinRobotFollow();
    if (linked && mine && mine === receptionDriver) presence.sendRobot(receptionState);
  } else if (card || lookHere) {
    if (linked && presence.sendRobotFace) presence.sendRobotFace(px, pz);
    robotAimSent = true;
    // 卡片盖住时也跟着房间里的位置走，只把朝向转到看卡片的人。关上才不会从冻住的旧坐标跳过去。
    followRobotPos(dt, false);
    const face = yawAt(receptionRender.x, receptionRender.z, px, pz);
    if (face != null) receptionRender.yaw = stepYaw(receptionRender.yaw, face, dt);
  } else {
    followRobotPos(dt, !cardShut);
    // 朝向跟现场同一套慢转。位置可以快追，朝向不能跟着追。
    // 两个人同时开着卡片时，这一页先对着自己转；关上后若一下子对齐房间朝向，转身就会很快。
    receptionRender.yaw = stepYaw(receptionRender.yaw, receptionFollow.yaw, dt);
  }
  if (robotAimSent && !card && !lookHere) {
    robotAimSent = false;
    if (linked && presence && presence.sendRobotFaceOff) presence.sendRobotFaceOff();
  }
  reception.place(receptionRender, now, card || watchGuest || lookHere);
  if (card) {
    syncMuseumPlan(false);
  }
}

// 介绍文字不跟清单一起下发（清单那份要给首屏省字），点开画框时才取 data/blurbs.json。
// 取不到就当没有介绍：面板照旧打开，原文和传送门不受影响。
let blurbMap = null;
let blurbPending = null;
let blurbWantId = 0;

function loadBlurbs() {
  if (blurbMap) return Promise.resolve(blurbMap);
  if (blurbPending) return blurbPending;
  blurbPending = fetch("data/blurbs.json")
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      blurbMap = data && data.blurbs && typeof data.blurbs === "object" ? data.blurbs : {};
      return blurbMap;
    })
    .catch(() => {
      blurbMap = {};
      return blurbMap;
    })
    .finally(() => {
      blurbPending = null;
    });
  return blurbPending;
}

function fillBlurb(site) {
  blurbWantId = site.id;
  const inline = typeof site.blurb === "string" ? site.blurb : "";
  if (inline) {
    panelBlurb.hidden = false;
    panelBlurb.textContent = inline;
    return;
  }
  if (blurbMap) {
    const text = blurbMap[site.id] || "";
    panelBlurb.hidden = !text;
    panelBlurb.textContent = text;
    return;
  }
  panelBlurb.hidden = true;
  panelBlurb.textContent = "";
  const want = site.id;
  loadBlurbs().then((map) => {
    if (blurbWantId !== want || panel.hidden) return;
    const text = map[want] || "";
    panelBlurb.hidden = !text;
    panelBlurb.textContent = text;
  });
}

function openFrame(index) {
  if (!guestbook.hidden) closeGuestbook(false);
  const siteIndex = built.frames[index].siteIndex;
  const site = sites[siteIndex];
  const cat = built.hangCat ? built.hangCat[siteIndex] : site.cat;
  const hall = HALLS.find((item) => item.cat === cat);
  panelHall.textContent = hall ? hall.name : "";
  panelTitle.textContent = site.title;
  fillBlurb(site);
  panelDown.hidden = !site.down;
  if (site.portal) {
    panelPortal.hidden = false;
    panelPortal.href = site.portal;
  } else {
    panelPortal.hidden = true;
    panelPortal.removeAttribute("href");
  }
  panelArticle.href = site.article;
  // 上一段退场可能还没收尾：定时器清掉、类一起摘，卡片从第 0 帧重新放；本来就已经开着
  // （再点另一个画框）就不重放，只换内容。
  const replay = panel.hidden || panelClosing;
  clearTimeout(panelCloseTimer);
  clearTimeout(panelInTimer);
  panelCloseTimer = 0;
  panelInTimer = 0;
  panelClosing = false;
  if (replay) panel.classList.remove("panel-out", "panel-in");
  panel.hidden = false;
  document.body.classList.add("reading");
  if (replay) {
    // 布局都摊完了再挂 .panel-in（同留言卡的 openGuestbook()，先挂会从错的位置上起手）。
    void panel.offsetWidth;
    panel.classList.add("panel-in");
    if (getComputedStyle(panel).animationName === "none") {
      panel.classList.remove("panel-in");
    } else {
      panelInTimer = window.setTimeout(() => {
        panelInTimer = 0;
        panel.classList.remove("panel-in");
      }, 380);
    }
  }
  panel.style.pointerEvents = "none";
  clearTimeout(panelPointerTimer);
  ignoreUntil = performance.now() + 420;
  panelPointerTimer = window.setTimeout(() => {
    panelPointerTimer = 0;
    panel.style.pointerEvents = "auto";
  }, 420);
  releaseLook();
}

function pickFrame() {
  if (!built || !framesReady) {
    framePickDist = Infinity;
    return -1;
  }
  aimDirection(lookDir);
  const ox = camera.position.x;
  const oy = camera.position.y;
  const oz = camera.position.z;
  const minT = lookMin();
  const floor = viewFloor();
  let best = -1;
  let bestT = 7;
  const frames = built.frames;
  for (let i = 0; i < frames.length; i++) {
    const frame = frames[i];
    if (frame.floor !== floor) continue;
    const denom = frame.nx * lookDir.x + frame.nz * lookDir.z;
    if (denom > -1e-4) continue;
    const t = ((frame.x - ox) * frame.nx + (frame.z - oz) * frame.nz) / denom;
    if (t < minT || t >= bestT) continue;
    const hy = oy + lookDir.y * t;
    // 洞石地层的碑式外包：上边 62mm、下边 88mm；行心沿用 layout.js 的 frame.y。
    if (Math.abs(hy - frame.y) > TRAV_OUTER.h * 0.5) continue;
    const hx = ox + lookDir.x * t;
    const hz = oz + lookDir.z * t;
    const along = Math.abs(frame.nz) > 0.5 ? Math.abs(hx - frame.x) : Math.abs(hz - frame.z);
    if (along > TRAV_OUTER.w * 0.5) continue;
    best = i;
    bestT = t;
    aimHit.x = Math.abs(frame.nz) > 0.5 ? hx - frame.x : hz - frame.z;
    aimHit.y = hy - frame.y;
    aimHit.t = t;
  }
  framePickDist = best >= 0 ? bestT : Infinity;
  // 瞄上画框就开始取介绍文字，等手点下去多半已经到了。
  if (best >= 0 && !blurbMap && !blurbPending) loadBlurbs();
  return best;
}

function resetPose() {
  if (seatRide.mode === "seated" || seatRide.mode === "pose") leaveSeatScreen();
  clearArtSeat();
  px = built.spawn.x;
  pz = built.spawn.z;
  py = 0;
  vx = 0;
  vy = 0;
  vz = 0;
  airborne = false;
  takeoffY = 0;
  liftPassenger = false;
  camera.rotation.set(0, 0, 0);
  camera.position.set(px, py + EYE, pz);
  closePanel();
  closeLiftPad();
}

function paintLegend(names) {
  const items = legendEl.children;
  const on = names || [];
  for (let i = 0; i < items.length; i++) {
    items[i].classList.toggle("on", on.indexOf(items[i].dataset.name) >= 0);
  }
}

function updatePlace() {
  if (fly.on) {
    if (place.textContent !== "飞行模式") {
      place.textContent = "飞行模式";
      paintLegend(null);
    }
    return;
  }
  const zone = zoneAt(px, pz, built.zones, py);
  const name = zone ? zone.name : "馆内";
  if (place.textContent !== name) {
    place.textContent = name;
    paintLegend(zone && zone.legend);
  }
}

let hoverClock = 0;

function playerFloor() {
  let floor = Math.round(py / STORY);
  if (floor < 0) floor = 0;
  if (built && floor >= built.floors) floor = built.floors - 1;
  return floor;
}

// 图集和取景按镜头所在层选；飞行时人还站在原处，不能拿 playerFloor。
function viewFloor() {
  const feet = fly.on ? fly.y - EYE : py;
  let floor = Math.round(feet / STORY);
  if (floor < 0) floor = 0;
  if (built && floor >= built.floors) floor = built.floors - 1;
  return floor;
}

function othersInCar() {
  const people = presence && presence.others ? presence.others() : [];
  let n = 0;
  for (let i = 0; i < people.length; i++) {
    const person = people[i];
    if (!inLiftCar(person.x, person.z)) continue;
    if (Math.abs((person.y || 0) - lift.y) > 0.85) continue;
    n += 1;
  }
  return n;
}

function liftOpenVisual(floor) {
  if (!lift || Math.abs(lift.y - floor * STORY) > 0.22) return 0;
  return lift.door;
}

function liftOpenSolid(floor) {
  const open = liftOpenVisual(floor);
  const inside = lift && inLiftCar(px, pz) && Math.abs(py - lift.y) < 0.9;
  if (!inside && othersInCar() >= LIFT.capacity) return 0;
  return open;
}

function collide() {
  if (!solidList) {
    solidList = built.walls.slice();
    solidWalls = solidList.length;
  }
  solidList.length = solidWalls;
  for (let f = 0; f < built.floors; f++) {
    const leaves = doorBoxes(doorOpen[f] || 0, f);
    solidList.push(leaves[0], leaves[1]);
    const shut = liftDoorBoxes(liftOpenSolid(f), f);
    for (let i = 0; i < shut.length; i++) solidList.push(shut[i]);
  }
  if (reception) {
    const body = receptionBody(receptionRender.x, receptionRender.z);
    if (!blocked(px, pz, PLAYER_RADIUS, [body], py)) solidList.push(body);
  }
  return solidList;
}

function insideLift() {
  return !!(lift && inLiftCar(px, pz) && Math.abs(py - lift.y) < 0.9);
}

function atLiftDoor() {
  if (!built) return false;
  return nearLiftHall(px, pz) && Math.abs(py - playerFloor() * STORY) < 1.2;
}

// 门洞和轿厢、大厅门口连成一片。标签不要在跨过门扇的那一截灭掉。
function inLiftMouth(x, z) {
  const half = LIFT.doorW / 2 + 0.35;
  if (Math.abs(z - LIFT.cz) >= half) return false;
  return x > LIFT.xRear + 0.2 && x < LIFT.xDoor + 1.7;
}

function liftLabelOn() {
  if (!built) return false;
  if (insideLift()) return true;
  if (Math.abs(py - playerFloor() * STORY) > 1.2) return false;
  return atLiftDoor() || inLiftMouth(px, pz);
}

// 人还停在门上时不算进了电梯。完全进到轿厢里，门才可以关。
function holdingLiftDoor() {
  if (!lift) return false;
  if (blocksLiftDoor(px, pz, py, lift.y)) return true;
  if (!presence) return false;
  const people = presence.others();
  for (let i = 0; i < people.length; i++) {
    const person = people[i];
    if (blocksLiftDoor(person.x, person.z, person.y || 0, lift.y)) return true;
  }
  return false;
}

function personOpensDoor(x, z, y, floor) {
  if (Math.abs(y - floor * STORY) >= 1.35) return false;
  return doorWantsOpen(x, z, doorHeld[floor]);
}

function floorDoorWanted(floor) {
  if (personOpensDoor(px, pz, py, floor)) return true;
  if (!presence) return false;
  const people = presence.others();
  for (let i = 0; i < people.length; i++) {
    const person = people[i];
    if (personOpensDoor(person.x, person.z, person.y || 0, floor)) return true;
  }
  return false;
}

function feetOn() {
  if (lift && inLiftCar(px, pz) && Math.abs(py - lift.y) < 0.2) return lift.y;
  const support = built ? groundAt(px, pz, py, built.floors, built.walls) : null;
  if (support == null) return py <= 0.04 ? 0 : null;
  return support;
}

function tryJump() {
  if (seatBusy() || airborne || !built) return;
  if (lift && inLiftCar(px, pz) && lift.phase === "moving") return;
  const feet = feetOn();
  if (feet == null || Math.abs(py - feet) > 0.12) return;
  airborne = true;
  takeoffY = feet;
  vy = JUMP_V;
}

// 地面查询只认脚附近约一米的楼板。sample 高出落点就不算，免得把人吸到头顶那一层。
function surfaceBelow(sample) {
  if (!built) return null;
  let land = groundAt(px, pz, sample, built.floors, built.walls);
  if (lift && inLiftCar(px, pz)) {
    const cab = lift.y;
    if (land == null || (cab <= sample + 0.08 && cab >= land - 0.05)) land = cab;
  }
  if (land != null && land > sample + 0.08) return null;
  return land;
}

function fallStep(vy0, py0, dt) {
  let nextVy = vy0 - GRAVITY * dt;
  if (nextVy < -12) nextVy = -12;
  return { vy: nextVy, py: py0 + nextVy * dt };
}

// 脚已经插进踏步时，先托回这级台阶。落点查询超过大约一掌就不再认这面，人会从井里掉下去。
function holdStair(prev) {
  const probe = Math.max(prev, py);
  let ramp = stairSupport(px, pz, probe, built.floors);
  if (ramp == null) ramp = stairSupport(px, pz, probe + 0.8, built.floors);
  if (ramp == null || py >= ramp - 0.001) return false;
  if (ramp - py >= STORY * 0.5) return false;
  py = ramp;
  if (vy <= 0) {
    vy = 0;
    airborne = false;
  }
  return true;
}

function settleFeet(dt) {
  const inCar = !!(lift && inLiftCar(px, pz));
  const gap = inCar ? Math.abs(py - lift.y) : Infinity;
  // 切到别的页面时，房间里的轿厢仍会开到目标层。人还在轿厢里就跟着落在那一层，不要从井道掉回一楼。
  const passenger = inCar && (liftPassenger || gap < 1.15 || lift.phase === "moving");
  const carried = liftPassenger && gap >= 1.15;
  if (passenger && (lift.phase === "moving" || !airborne || carried)) {
    airborne = false;
    vy = 0;
    py = lift.y;
    liftPassenger = true;
    return;
  }
  if (!inCar) liftPassenger = false;
  if (!airborne) {
    const support = groundAt(px, pz, py, built.floors, built.walls);
    // 小落差沿台阶、坡道贴地；走出台沿或家具边沿则转入自由落体。
    if (support != null && py <= support + 0.35) {
      py = support;
      return;
    }
    // 脚下已没有能跟的面：竖直速度从 0 开始，由与跳跃相同的重力逐帧加速，
    // 不再用固定 9 m/s 追着下层落点下降。takeoffY 留给腾空滑动识别起脚平台。
    airborne = true;
    takeoffY = py;
    vy = 0;
  }
  const next = fallStep(vy, py, dt);
  vy = next.vy;
  const prev = py;
  py = next.py;
  let land = surfaceBelow(prev);
  if (land == null) land = surfaceBelow(py);
  if (land == null && takeoffY != null) land = surfaceBelow(takeoffY);
  if (land != null && vy <= 0 && prev >= land - 0.02 && py <= land) {
    py = land;
    vy = 0;
    airborne = false;
    return;
  }
  if (holdStair(prev)) return;
  if (py <= 0) {
    py = 0;
    vy = 0;
    airborne = false;
  }
}

function closeLiftPad() {
  if (!liftPadOpen) return;
  liftPadOpen = false;
  if (liftPad) liftPad.hidden = true;
  if (liftToggle) liftToggle.setAttribute("aria-expanded", "false");
}

/* 右栏 overflow 会裁掉 fixed。手机把选层卡片挂到 body，电脑仍留在栏里。 */
function placeTouchLiftPad() {
  if (!liftPad || !document.body.classList.contains("touch-play")) return;
  if (liftPad.parentElement !== document.body) document.body.appendChild(liftPad);
}

function openLiftPad() {
  if (!liftPad || liftPadOpen) return;
  placeTouchLiftPad();
  liftPadOpen = true;
  liftPassingShown = -2;
  liftPad.hidden = false;
  alignLiftFloorLabels();
  if (liftToggle) liftToggle.setAttribute("aria-expanded", "true");
  down.clear();
  releaseLook();
}

/* 各层「楼」前的数字有一位、两位，空一格的字面也不同；以「楼」字实际落下的位置为准，
   把靠左的行首向右缩到最右的那一枚，让卡片里所有方案的「楼」共用一条竖线。
   只设首行缩进 text-indent，不补空格、不改 liftFloorLabel 的文案，也不动按钮宽高。 */
function alignLiftFloorLabels() {
  if (!liftPad || !liftPadOpen) return;
  const list = liftPad.querySelector("#lift-list");
  if (!list || !list.children.length) return;
  const rows = [];
  let anchor = -Infinity;
  for (let i = 0; i < list.children.length; i++) {
    const button = list.children[i];
    button.style.textIndent = "";
    const node = button.firstChild;
    if (!node || node.nodeType !== Node.TEXT_NODE) continue;
    const pivot = node.data.indexOf("楼");
    if (pivot < 1) continue;
    /* 量的是渲染后的字形框（含实际字距），不是按字号估的假宽度；卡片关着时框为 0，整张跳过。 */
    const range = document.createRange();
    range.setStart(node, pivot);
    range.setEnd(node, pivot + 1);
    const box = range.getBoundingClientRect();
    if (!(box.width > 0 && box.height > 0)) continue;
    rows.push({ button, left: box.left });
    if (box.left > anchor) anchor = box.left;
  }
  for (let i = 0; i < rows.length; i++) {
    const shift = anchor - rows[i].left;
    if (shift > 0.01) rows[i].button.style.textIndent = shift.toFixed(2) + "px";
  }
}

function fillLiftPad() {
  if (!liftPad) return;
  /* 卡片底部那道博物馆光带是 HTML 里写死的；这里整块重建楼层按钮，先把它摘出来留住。 */
  const band = liftPad.querySelector(".p-light");
  liftPad.replaceChildren();
  // 按钮重建过，旧的签名作废，下一帧按新按钮重画一遍。
  liftChoiceSig = "";
  const list = document.createElement("div");
  list.id = "lift-list";
  list.className = "scroll-fade";
  liftPad.append(list);
  if (band) liftPad.append(band);
  for (let f = built.floors - 1; f >= 0; f--) {
    const button = document.createElement("button");
    button.type = "button";
    const names = built.floorNames[f];
    button.dataset.floor = String(f);
    button.setAttribute("aria-pressed", "false");
    button.textContent = liftFloorLabel(names, f, hangSort, built.floorSpans && built.floorSpans[f]);
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      if (!lift) return;
      const chosen = liftChosen(f);
      if (ambience) ambience.press();
      pushLift(f, !chosen);
      paintLiftChoices();
      /* 选完楼层就把选层卡收起来；触屏和桌面一个样，别一直挡在角上。收起后接着走。 */
      requestWalk();
      closeLiftPad();
    });
    list.appendChild(button);
  }
  // 新列表刚建出来：#lift-list 每次重建，渐隐得重新挂一次。
  watchScrollFade(list);
}

function liftChosen(floor) {
  const wish = liftWish.get(floor);
  if (wish && performance.now() - wish.at < 1600) return wish.on;
  if (wish) liftWish.delete(floor);
  return !!(lift && lift.has(floor));
}

function pushLift(floor, on) {
  if (!lift || !built) return;
  let target = floor | 0;
  if (target < 0) target = 0;
  if (target >= built.floors) target = built.floors - 1;
  if (presence && presence.linked()) presence.sendLift(target, !!on);
  if (liftShared) {
    liftWish.set(target, { on: !!on, at: performance.now() });
    return;
  }
  if (on) lift.call(target);
  else lift.cancel(target);
}

function onLiftMessage(view) {
  if (!lift || !view) return;
  lift.adopt(view, performance.now());
  liftShared = true;
  for (const [floor, wish] of liftWish) {
    if (lift.has(floor) === wish.on) liftWish.delete(floor);
  }
}

function onDoorKey() {
  if (!lift || !built) return;
  if (insideLift()) {
    if (lift.phase === "moving") return;
    if (ambience) ambience.press();
    pushLift(lift.current, true);
    return;
  }
  if (!atLiftDoor()) return;
  if (ambience) ambience.press();
  doorCall = true;
  pushLift(playerFloor(), true);
}

function liftShownFloor() {
  const level = lift.y / STORY;
  const rounded = Math.round(level);
  let shown = Math.abs(level - rounded) > 0.18 ? (lift.dir < 0 ? Math.floor(level) : Math.ceil(level)) : rounded;
  if (shown < 0) shown = 0;
  if (built && shown >= built.floors) shown = built.floors - 1;
  return shown;
}

function paintLiftChoices() {
  const list = document.getElementById("lift-list");
  if (!list || !lift) return;
  const passing = lift.phase === "moving" ? liftShownFloor() : -1;
  const buttons = list.children;
  // 先算签名。按钮状态没变就整段跳过，省掉每帧 30 次 classList 写和样式重算。
  let sig = passing + "|";
  for (let i = 0; i < buttons.length; i++) {
    sig += liftChosen(Number(buttons[i].dataset.floor)) ? "1" : "0";
  }
  if (sig === liftChoiceSig) return;
  liftChoiceSig = sig;
  for (let i = 0; i < buttons.length; i++) {
    const button = buttons[i];
    const floor = Number(button.dataset.floor);
    const on = liftChosen(floor);
    const here = floor === passing;
    button.classList.toggle("chosen", on);
    button.classList.toggle("passing", here);
    const pressed = on ? "true" : "false";
    if (button.getAttribute("aria-pressed") !== pressed) button.setAttribute("aria-pressed", pressed);
    if (here) {
      if (button.getAttribute("aria-current") !== "true") button.setAttribute("aria-current", "true");
    } else if (button.hasAttribute("aria-current")) {
      button.removeAttribute("aria-current");
    }
  }
  if (passing !== liftPassingShown) {
    liftPassingShown = passing;
    if (passing >= 0 && liftPadOpen) {
      const current = list.querySelector("button.passing");
      if (current) current.scrollIntoView({ block: "nearest" });
    }
  }
}

function onFloorKey() {
  if (!lift || !built || !insideLift()) return;
  if (!liftPadOpen) {
    openLiftPad();
    return;
  }
  /* 再按一次 F 就把选层卡收起来，顺手把指针锁拿回来接着走。 */
  down.clear();
  closeLiftPad();
  requestWalk();
}

function syncLiftHud() {
  if (!liftToggle || !lift) return;
  const inside = insideLift();
  if (!atLiftDoor()) doorCall = false;
  if (!inside && liftPadOpen) closeLiftPad();
  const showStatus = liftLabelOn();
  liftToggle.hidden = !showStatus;
  if (liftPad) liftPad.hidden = !liftPadOpen;
  const shown = liftShownFloor();
  const arrow = lift.dir > 0 && lift.phase === "moving" ? " ▲" : lift.dir < 0 && lift.phase === "moving" ? " ▼" : "";
  const label = (shown + 1) + "F" + arrow;
  if (liftToggle.textContent !== label) liftToggle.textContent = label;
  paintLiftChoices();
}

// 轿厢和大厅门口中间有一截两边的判断都够不着，提示会在过门时灭掉。
function crossingLiftDoor() {
  if (!built || insideLift() || atLiftDoor()) return false;
  const onFoot = Math.abs(py - playerFloor() * STORY) < 1.2;
  const inCarY = lift && Math.abs(py - lift.y) < 0.9;
  if (!onFoot && !inCarY) return false;
  if (Math.abs(pz - LIFT.cz) >= LIFT.doorW / 2 + 0.12) return false;
  return px > LIFT.xDoor - 0.55 && px < LIFT.xDoor + 0.08;
}

function syncLiftHint() {
  if (!liftHint) return;
  let text = "";
  if (fly.on) text = "WASD 平移 · Space 升 · C 降 · Shift 加速 · G 退出飞行";
  else if (hoverIndex < 0 && (insideLift() || crossingLiftDoor())) text = "按 E 开门\n按 F 选层";
  else if (hoverIndex < 0 && atLiftDoor()) text = "按 E 叫电梯";
  if (!text) {
    liftHint.hidden = true;
    return;
  }
  if (liftHint.textContent !== text) liftHint.textContent = text;
  liftHint.hidden = false;
}

// 准星外边那圈彩环跟着瞄准的东西变色（颜色写在 museum.css）。
// 只看现成的悬停状态，不另算一次射线；电梯没有实体投靶，提示亮着就算「能操作电梯」。
// 收起时别立刻删 data-aim：颜色是挂在它上面的，删早了环会在淡出半路掉回默认红。
// 先挂 data-aim-idle 把环收掉、颜色留着，等淡出走完（380ms）再一起清。
let aimIdleTimer = 0;
function syncAimTarget() {
  if (!crosshair) return;
  let kind = "";
  if (seatHover) kind = "seat";
  else if (screenHover) kind = "screen";
  else if (hoverRobot) kind = "robot";
  else if (hoverIndex >= 0) kind = "frame";
  else if (!fly.on && liftHint && !liftHint.hidden) kind = "lift";
  if (kind) {
    clearTimeout(aimIdleTimer);
    aimIdleTimer = 0;
    if (crosshair.hasAttribute("data-aim-idle")) crosshair.removeAttribute("data-aim-idle");
    if (crosshair.dataset.aim !== kind) crosshair.dataset.aim = kind;
    return;
  }
  if (!crosshair.dataset.aim || crosshair.hasAttribute("data-aim-idle")) return;
  crosshair.setAttribute("data-aim-idle", "");
  clearTimeout(aimIdleTimer);
  aimIdleTimer = setTimeout(() => {
    aimIdleTimer = 0;
    if (!crosshair.hasAttribute("data-aim-idle")) return;
    crosshair.removeAttribute("data-aim-idle");
    delete crosshair.dataset.aim;
  }, 380);
}

function poseSelf(pulled) {
  if (!selfVisitor) return;
  selfVisitor.group.visible = pulled.dist > 0.9;
  selfVisitor.group.position.set(px, py, pz);
  planarBasis(lookSource(), fwd, right);
  const sit = selfSitAmount();
  // 坐下以后人固定朝银幕（座位正面是 -Z），第三人称转视角只是绕着人看，不带着人转。
  // 坐下、站起那两段按 sit 把人慢慢转正，跟 js/avatar.js 里别的访客坐下的做法一致。
  let yaw = yawFacing(fwd);
  if (sit > 0) yaw += shortAngle(yaw, 0) * sit;
  selfVisitor.group.rotation.y = yaw;
  placeBodyShadow(selfVisitor, px, py, pz, yaw);
  if (airborne && selfVisitor.shadow) {
    const ground = built ? groundAt(px, pz, takeoffY, built.floors, built.walls) : null;
    const feet = ground == null ? takeoffY : ground;
    selfVisitor.shadow.position.y = feet - py + SHADOW_CLEARANCE;
  }
  // 自动走到座位这一段，step() 里全局 vx/vz 被清掉了，腿要按座位的速度迈。
  const speed = seatRide.mode === "walk" ? Math.hypot(seatRide.vx, seatRide.vz) : Math.hypot(vx, vz);
  if (!airborne && speed > 0.2) walkPhase += speed * 0.02;
  poseVisitor(selfVisitor.parts, walkPhase, !airborne && speed > 0.2 ? 1 : 0, sit);
  if (airborne && sit < 0.2) {
    const rise = Math.min(1, Math.max(0, py - takeoffY) / 0.35);
    selfVisitor.parts.legL.rotation.x = 0.45 * rise;
    selfVisitor.parts.legR.rotation.x = 0.45 * rise;
    selfVisitor.parts.armL.rotation.x = -0.35 * rise;
    selfVisitor.parts.armR.rotation.x = -0.35 * rise;
  }
}

function placeCamera() {
  if (fly.on) {
    camera.position.set(fly.x, fly.y, fly.z);
    camera.rotation.set(fly.pitch, fly.yaw, 0);
    if (selfVisitor) selfVisitor.group.visible = false;
    return;
  }
  const eyeY = py + eyeLift + eyeBob;
  const aimY = py + eyeLift * 0.7;
  // 坐着的时候退相机得从头顶起退。平常那个取景点（py + 眼高*0.7）比座椅靠背低，
  // 正好落在自己这张沙发那一块碰撞盒里，射线一出发就撞盒子（hit≈0 → travel 0.2），
  // 于是第三人称只退 0.2 米、身子被 poseSelf 藏掉——坐姿按 V 什么都看不到。
  // 抬到眼睛高度以上就出了盒子（坐垫顶 py+0.92），后排沙发背照样挡。
  // 坐下那 1.15 秒也照样抬：按眼高算比例，从 aimY 匀到眼睛以上。
  // 不用 selfSitAmount()：站起来时它按人离座位的远近算，人会先停一下、再滑出去，
  // 取景点跟着先高后低再回弹；按眼高算是一条平滑的下降线，眼睛没升到站姿高度之前，
  // 取景点也一直在沙发盒顶上方（eyeLift=1.08 时取景点 1.53，站直时 1.13，盒顶 0.92）。
  const lift = Math.min(1, Math.max(0, (EYE - eyeLift) / (EYE - SIT_EYE)));
  const seatPullY = aimY + (py + eyeLift + SEAT_PULL_LIFT - aimY) * lift;
  if (thirdPerson && orbiting) {
    orbitRig.rotation.set(orbitPitch, orbitYaw, 0);
    orbitRig.updateMatrixWorld();
    orbitRig.getWorldDirection(lookDir);
    const pulled = pullCamera(px, seatPullY, pz, lookDir.x, lookDir.y, lookDir.z, 3.2, collide());
    let top = py + WALL_H - 0.45;
    if (insideLift()) top = Math.min(top, py + LIFT.cabH - 0.35);
    camera.position.set(pulled.x, Math.min(top, Math.max(py + 0.28, pulled.y)), pulled.z);
    camera.up.set(0, 1, 0);
    camera.lookAt(px, aimY, pz);
    poseSelf(pulled);
    return;
  }
  if (!thirdPerson) {
    camera.position.set(px, eyeY, pz);
    if (selfVisitor) selfVisitor.group.visible = false;
    return;
  }
  camera.updateMatrixWorld();
  camera.getWorldDirection(lookDir);
  const pulled = pullCamera(px, seatPullY, pz, lookDir.x, lookDir.y, lookDir.z, 3.2, collide());
  let top = py + WALL_H - 0.45;
  if (insideLift()) top = Math.min(top, py + LIFT.cabH - 0.35);
  camera.position.set(pulled.x, Math.min(top, Math.max(py + 0.28, pulled.y)), pulled.z);
  poseSelf(pulled);
}

// 进飞行时镜头从当前机位接着走，不改玩家站的地方。
// 返回 false 表示现在不能进（起名卡还挂着、坐着、放映厅对话框开着、被踢了）。
function beginFly() {
  if (!LOCAL_ONLY || fly.on || !built || !hallReady) return false;
  if (visitorOut || seatBusy() || insideLift()) return false;
  if (artHall && artHall.dialogOpen()) return false;
  const gate = document.getElementById("name-gate");
  if (gate && !gate.hidden) return false;
  endOrbit();
  fly.wasThird = thirdPerson;
  fly.playerYaw = camera.rotation.y;
  fly.playerPitch = camera.rotation.x;
  fly.x = camera.position.x;
  fly.y = camera.position.y;
  fly.z = camera.position.z;
  fly.yaw = camera.rotation.y;
  fly.pitch = Math.max(-FLY_PITCH, Math.min(FLY_PITCH, camera.rotation.x));
  fly.vx = 0;
  fly.vy = 0;
  fly.vz = 0;
  fly.on = true;
  thirdPerson = false;
  vx = 0;
  vy = 0;
  vz = 0;
  airborne = false;
  down.clear();
  if (hoverIndex >= 0) setHover(-1);
  if (hoverRobot) {
    hoverRobot = false;
    hoverEl.hidden = true;
  }
  if (screenHover) {
    screenHover = false;
    hoverEl.hidden = true;
  }
  if (seatHover) {
    seatHover = false;
    hoverEl.textContent = "";
    hoverEl.hidden = true;
  }
  placeVideoHover(false);
  syncTouchActions(false);
  document.body.classList.add("flying");
  if (selfVisitor) selfVisitor.group.visible = false;
  return true;
}

function endFly() {
  if (!fly.on) return;
  fly.on = false;
  document.body.classList.remove("flying");
  // 退出时回到进飞行前的朝向和第三人称，人还在原来站的地方。
  thirdPerson = fly.wasThird;
  camera.rotation.set(fly.playerPitch, fly.playerYaw, 0);
  camera.position.set(px, py + EYE, pz);
  fly.vx = 0;
  fly.vy = 0;
  fly.vz = 0;
  vx = 0;
  vy = 0;
  vz = 0;
  airborne = false;
  down.clear();
}

// WASD 沿镜头全 3D 方向平移，Space 升，C 降，Shift 加速。
// 不做碰撞也不落地：这是看整馆用的机位，不是另一套走法。
function flyMove(dt) {
  camera.rotation.set(fly.pitch, fly.yaw, 0);
  camera.updateMatrixWorld();
  camera.getWorldDirection(fwd);
  right.crossVectors(fwd, camera.up);
  if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
  else right.normalize();
  let ix = 0;
  let iy = 0;
  let iz = 0;
  if (down.has("KeyW") || down.has("ArrowUp")) { ix += fwd.x; iy += fwd.y; iz += fwd.z; }
  if (down.has("KeyS") || down.has("ArrowDown")) { ix -= fwd.x; iy -= fwd.y; iz -= fwd.z; }
  if (down.has("KeyD") || down.has("ArrowRight")) { ix += right.x; iz += right.z; }
  if (down.has("KeyA") || down.has("ArrowLeft")) { ix -= right.x; iz -= right.z; }
  if (down.has("Space")) iy += 1;
  if (down.has("KeyC")) iy -= 1;
  const len = Math.hypot(ix, iy, iz);
  if (len > 1) {
    ix /= len;
    iy /= len;
    iz /= len;
  }
  const speed = down.has("ShiftLeft") || down.has("ShiftRight") ? FLY_SPRINT : FLY_SPEED;
  const rate = 1 - Math.exp(-dt * FLY_ACCEL);
  fly.vx += (ix * speed - fly.vx) * rate;
  fly.vy += (iy * speed - fly.vy) * rate;
  fly.vz += (iz * speed - fly.vz) * rate;
  fly.x += fly.vx * dt;
  fly.y += fly.vy * dt;
  fly.z += fly.vz * dt;
  // 留一点余量：能贴地看，也别让人一按就掉进无限空处。
  if (fly.y < -2) {
    fly.y = -2;
    if (fly.vy < 0) fly.vy = 0;
  }
  if (fly.y > 160) {
    fly.y = 160;
    if (fly.vy > 0) fly.vy = 0;
  }
}

function footSurface() {
  if (lift && inLiftCar(px, pz) && Math.abs(py - lift.y) < 1.3) return "indoor";
  const support = groundAt(px, pz, py, built.floors, built.walls);
  if (support == null) return "air";
  const slab = Math.round(support / STORY) * STORY;
  if (Math.abs(support - slab) > 0.12) return "stair";
  if (hallBlend(px, pz, built.interior) >= 0.42) return "indoor";
  return "plaza";
}

function liftNear() {
  if (!lift) return 0;
  if (inLiftCar(px, pz) && Math.abs(py - lift.y) < 1.3) return 1;
  const horiz = Math.hypot(px - LIFT.cx, pz - LIFT.cz);
  const dy = Math.abs(py - lift.y);
  return Math.exp(-horiz * 0.22) * Math.exp(-dy * 0.32);
}

const SIT_EYE = 1.08;
// 坐着按 V：退相机的起点 = 眼睛高度 + 这一点。
// 只抬到眼睛高度（py+1.08）就够出开自己那张沙发的碰撞盒（坐垫顶 py+0.92；不抬的话
// 射线从盒子里面出发，pullCamera 只肯给 0.2 米），但机位还在自己椅背的高度上，
// 退出去只看得到一个头顶；再抬这些，整张沙发带人就都进画面了（2026-11-26 截图比过）。
const SEAT_PULL_LIFT = 0.45;
const SEAT_WALK = 2.05;
// 贴着这张沙发的前、左、右或后面才坐下。再远就不自动绕过去。
const SEAT_REACH = 1.5;
const SEAT_HALF_X = 0.72;
const SEAT_HALF_Z = 0.62;
const SEAT_PATH_MAX = 7;

function smoother(t) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function shortAngle(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

function dampAngle(from, to, dt, k) {
  return from + shortAngle(from, to) * (1 - Math.exp(-k * dt));
}

function onArtStorey() {
  const box = built && built.art && built.art.lit;
  if (!box) return false;
  return py >= box.minY - 0.45 && py <= box.maxY + 0.2;
}

function artSeats() {
  const stand = built && built.art && built.art.stand;
  return stand && stand.seats ? stand.seats : null;
}

function seatBusy() {
  return seatRide.mode !== "";
}

function syncSeatHint() {
  if (seatHint) {
    const show = seatRide.mode === "seated" && !(artHall && artHall.dialogOpen());
    seatHint.hidden = !show;
  }
  if (presence && presence.setTabHintHold) presence.setTabHintHold(seatRide.mode === "seated");
}

function clearArtSeat() {
  seatRide.mode = "";
  seatRide.path = null;
  seatRide.next = "";
  seatRide.vx = 0;
  seatRide.vz = 0;
  eyeBob = 0;
  eyeLift = EYE;
  vx = 0;
  vz = 0;
  syncSeatHint();
}

function rayAabb(ox, oy, oz, dx, dy, dz, minX, minY, minZ, maxX, maxY, maxZ, maxT) {
  let t0 = 0;
  let t1 = maxT;
  const mins = [minX, minY, minZ];
  const maxs = [maxX, maxY, maxZ];
  const origin = [ox, oy, oz];
  const dir = [dx, dy, dz];
  for (let a = 0; a < 3; a++) {
    if (Math.abs(dir[a]) < 1e-8) {
      if (origin[a] < mins[a] || origin[a] > maxs[a]) return null;
      continue;
    }
    let near = (mins[a] - origin[a]) / dir[a];
    let far = (maxs[a] - origin[a]) / dir[a];
    if (near > far) {
      const swap = near;
      near = far;
      far = swap;
    }
    if (near > t0) t0 = near;
    if (far < t1) t1 = far;
    if (t0 > t1) return null;
  }
  // 眼睛在盒子里时 t0 是 0，仍要放过，坐下后才能点到银幕。贴得很近的点击要算上。
  return t0 > 0.04 ? t0 : null;
}

function raySeatSphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, radius, maxT) {
  const lx = ox - cx;
  const ly = oy - cy;
  const lz = oz - cz;
  const c = lx * lx + ly * ly + lz * lz - radius * radius;
  if (c < 0) return null;
  const b = lx * dx + ly * dy + lz * dz;
  const disc = b * b - c;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  return t > 0.04 && t < maxT ? t : null;
}

function pickArtSeat() {
  artSeatAim = -1;
  if (!onArtStorey()) return -1;
  const seats = artSeats();
  if (!seats) return -1;
  aimDirection(lookDir);
  const ox = camera.position.x;
  const oy = camera.position.y;
  const oz = camera.position.z;
  const dx = lookDir.x;
  const dy = lookDir.y;
  const dz = lookDir.z;
  let best = -1;
  let bestT = 8;
  for (let i = 0; i < seats.length; i++) {
    const s = seats[i];
    let t = rayAabb(
      ox, oy, oz, dx, dy, dz,
      s.x - 0.78, s.y + 0.02, s.z - 0.74,
      s.x + 0.78, s.y + 1.2, s.z + 0.64,
      bestT,
    );
    if (t == null) t = raySeatSphere(ox, oy, oz, dx, dy, dz, s.x, s.y + 0.55, s.z, 0.96, bestT);
    if (t == null) continue;
    best = i;
    bestT = t;
  }
  artSeatAim = best;
  return best >= 0 ? bestT : -1;
}

function seatGap(seat, x, z) {
  const dx = Math.abs(x - seat.x) - SEAT_HALF_X;
  const dz = Math.abs(z - seat.z) - SEAT_HALF_Z;
  const ox = dx > 0 ? dx : 0;
  const oz = dz > 0 ? dz : 0;
  return Math.hypot(ox, oz);
}

function seatInReach(seat) {
  if (!seat) return false;
  if (Math.abs(seat.y - py) > 0.55) return false;
  return seatGap(seat, px, pz) <= SEAT_REACH;
}

function nearestArtSeat() {
  const seats = artSeats();
  if (!seats) return -1;
  let best = -1;
  let bestD = SEAT_REACH + 0.001;
  for (let i = 0; i < seats.length; i++) {
    const s = seats[i];
    if (!seatInReach(s)) continue;
    const d = seatGap(s, px, pz);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

// 别人的脚落在坐垫上就当成坐下。走近点离坐点约一米，站在过道里不会被看成坐下。
function seatSitBlend(x, y, z) {
  const seats = artSeats();
  if (!seats) return 0;
  let best = 0;
  for (let i = 0; i < seats.length; i++) {
    const s = seats[i];
    if (Math.abs(y - s.y) > 0.28) continue;
    const d = Math.hypot(x - s.x, z - s.sitZ);
    if (d >= 0.45) continue;
    const u = 1 - d / 0.45;
    if (u > best) best = u;
  }
  return best;
}
setVisitorSit(seatSitBlend);

function selfSitAmount() {
  if (seatRide.mode === "seated") return 1;
  if (seatRide.mode === "pose" && seatRide.toEye < seatRide.fromEye - 0.02) {
    const t = seatRide.dur > 0 ? seatRide.t / seatRide.dur : 1;
    return smoother(Math.max(0, (t - 0.18) / 0.82));
  }
  return seatSitBlend(px, py, pz);
}

// 场灯只认"坐没坐下"，不认眼睛高度：坐下的动作一起头就算坐下，站起一抬身就算站起，
// 这样灯和身子是同一下动的。走路途中（walk）不算坐下；被 clearArtSeat 打断则算站起，
// 灯会亮回来。`seatRide.toEye < fromEye` 正好区分坐下的 pose 和站起的 pose。
function seatSitting() {
  if (seatRide.mode === "seated") return true;
  if (seatRide.mode !== "pose") return false;
  return seatRide.toEye < seatRide.fromEye - 0.02;
}

function screenGaze(x, z) {
  const screen = built.art && built.art.screen;
  if (!screen) return 0;
  const aimY = screen.y - screen.h * 0.22;
  const dist = Math.hypot(screen.x - x, screen.z - z) || 1;
  let pitch = Math.atan2(aimY - (py + SIT_EYE), dist);
  if (pitch > 0.42) pitch = 0.42;
  if (pitch < -0.2) pitch = -0.2;
  return pitch;
}

function pathMeters(path) {
  let n = 0;
  for (let i = 1; i < path.length; i++) {
    n += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
  }
  return n;
}

function sampleSeatPath(dist) {
  const path = seatRide.path;
  if (!path || !path.length) {
    seatLookX = px;
    seatLookZ = pz;
    return;
  }
  if (dist <= 0) {
    seatLookX = path[0].x;
    seatLookZ = path[0].z;
    return;
  }
  let left = dist;
  for (let i = 1; i < path.length; i++) {
    const dx = path[i].x - path[i - 1].x;
    const dz = path[i].z - path[i - 1].z;
    const seg = Math.hypot(dx, dz);
    if (left <= seg || i === path.length - 1) {
      const t = seg < 1e-5 ? 1 : Math.min(1, left / seg);
      seatLookX = path[i - 1].x + dx * t;
      seatLookZ = path[i - 1].z + dz * t;
      return;
    }
    left -= seg;
  }
}

function closestTravel() {
  const path = seatRide.path;
  if (!path || path.length < 2) return 0;
  let best = 0;
  let bestD = Infinity;
  let walked = 0;
  for (let i = 1; i < path.length; i++) {
    const ax = path[i - 1].x;
    const az = path[i - 1].z;
    const dx = path[i].x - ax;
    const dz = path[i].z - az;
    const seg = Math.hypot(dx, dz) || 1e-5;
    let t = ((px - ax) * dx + (pz - az) * dz) / (seg * seg);
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const x = ax + dx * t;
    const z = az + dz * t;
    const d = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (d < bestD) {
      bestD = d;
      best = walked + seg * t;
    }
    walked += seg;
  }
  return best;
}

function armSeatPose(toX, toZ, toEye, toYaw, toPitch, dur, next) {
  seatRide.mode = "pose";
  seatRide.t = 0;
  seatRide.dur = dur;
  seatRide.next = next;
  seatRide.fromX = px;
  seatRide.fromZ = pz;
  seatRide.fromEye = eyeLift;
  seatRide.fromYaw = camera.rotation.y;
  seatRide.fromPitch = camera.rotation.x;
  seatRide.toX = toX;
  seatRide.toZ = toZ;
  seatRide.toEye = toEye;
  seatRide.toYaw = toYaw;
  seatRide.toPitch = toPitch;
  seatRide.vx = 0;
  seatRide.vz = 0;
  eyeBob = 0;
}

function armSitDown() {
  const seats = artSeats();
  const seat = seats && seats[seatRide.index];
  if (!seat) {
    clearArtSeat();
    return;
  }
  armSeatPose(seat.x, seat.sitZ, SIT_EYE, 0, screenGaze(seat.x, seat.sitZ), 1.15, "seated");
}

function alreadyInFront(seat, x, z, y) {
  return z < seat.z - 0.4
    && Math.abs(x - seat.x) < 1.05
    && Math.hypot(seat.x - x, seat.nearZ - z) <= 1.4
    && Math.abs(seat.y - y) <= 0.35;
}

function seatFrontClear(x0, z0, x1, z1, y) {
  const walls = collide();
  if (blocked(x1, z1, PLAYER_RADIUS, walls, y)) return false;
  const dist = Math.hypot(x1 - x0, z1 - z0);
  const steps = Math.max(1, Math.ceil(dist / 0.16));
  for (let s = 1; s < steps; s++) {
    const t = s / steps;
    if (blocked(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, PLAYER_RADIUS, walls, y)) return false;
  }
  return true;
}

// 先走到沙发北侧。后排过道太窄时，先横到侧面再绕到前面，不穿沙发。
function routeToSeatFront(seat, x, z, y) {
  const direct = routeArtSeat(built, x, z, y, seat.x, seat.nearZ, seat.y);
  if (direct) return direct;
  const hops = [
    [seat.x - 1.25, seat.z + 0.9],
    [seat.x + 1.25, seat.z + 0.9],
  ];
  let best = null;
  let bestLen = Infinity;
  for (let i = 0; i < hops.length; i++) {
    const hx = hops[i][0];
    const hz = hops[i][1];
    const same = Math.hypot(hx - x, hz - z) < 0.2;
    if (!same && !seatFrontClear(x, z, hx, hz, y)) continue;
    const leg = routeArtSeat(built, hx, hz, y, seat.x, seat.nearZ, seat.y);
    if (!leg || !leg.length) continue;
    const path = same ? leg.slice() : [{ x, z, y }, { x: hx, z: hz, y }];
    if (!same) {
      for (let p = 1; p < leg.length; p++) path.push(leg[p]);
    }
    const len = pathMeters(path);
    if (len < bestLen) {
      bestLen = len;
      best = path;
    }
  }
  return best;
}

function beginArtSeat(index) {
  if (!onArtStorey() || airborne) return false;
  const seats = artSeats();
  const seat = seats && seats[index];
  if (!seat) return false;
  if (seatRide.mode === "seated" && seatRide.index === index) return true;
  if (!seatInReach(seat)) return false;
  const leaving = seatRide.mode === "seated" || seatRide.mode === "pose";
  const fromSeat = leaving ? seats[seatRide.index] : null;
  const x0 = fromSeat ? fromSeat.x : px;
  const z0 = fromSeat ? fromSeat.nearZ : pz;
  const y0 = fromSeat ? fromSeat.y : py;
  let path = routeToSeatFront(seat, x0, z0, y0);
  if (!path || pathMeters(path) > SEAT_PATH_MAX) {
    if (!alreadyInFront(seat, x0, z0, y0)) return false;
    path = [];
  }
  seatRide.index = index;
  seatRide.path = path;
  seatRide.length = pathMeters(path);
  seatRide.travel = 0;
  seatRide.vx = 0;
  seatRide.vz = 0;
  seatRide.stuck = 0;
  seatRide.retargets = 0;
  seatRide.phase = 0;
  seatRide.pitchBase = camera.rotation.x;
  if (fromSeat && (Math.hypot(px - x0, pz - z0) > 0.12 || eyeLift < EYE - 0.05)) {
    const face = yawAt(px, pz, x0, z0);
    armSeatPose(x0, z0, EYE, face == null ? camera.rotation.y : face, seatRide.pitchBase, 0.78, path.length ? "walk" : "sit");
    return true;
  }
  if (!path.length) {
    armSitDown();
    return true;
  }
  seatRide.mode = "walk";
  seatRide.next = "";
  syncSeatHint();
  return true;
}

function leaveSeatScreen() {
  if (!artHall) return;
  artHall.stop();
  if (artHall.dialogOpen()) artHall.closeDialog();
}

function beginStandUp() {
  const seats = artSeats();
  const seat = seats && seats[seatRide.index];
  if (!seat) {
    leaveSeatScreen();
    clearArtSeat();
    return;
  }
  leaveSeatScreen();
  armSeatPose(seat.x, seat.nearZ, EYE, 0, seatRide.pitchBase || camera.rotation.x, 0.82, "");
}

function onSeatKey() {
  if (!built || !built.art) return false;
  if (seatRide.mode === "seated") {
    beginStandUp();
    return true;
  }
  if (seatRide.mode === "pose") {
    if (seatRide.next === "") return true;
    if (seatRide.next === "seated" || eyeLift < EYE - 0.08) beginStandUp();
    else clearArtSeat();
    return true;
  }
  if (seatRide.mode === "walk") {
    clearArtSeat();
    return true;
  }
  if (insideLift() || !onArtStorey() || airborne) return false;
  const seats = artSeats();
  const aimed = pickArtSeat();
  let index = -1;
  if (aimed >= 0) {
    if (!(seats && seatInReach(seats[artSeatAim]))) return false;
    index = artSeatAim;
  } else {
    index = nearestArtSeat();
  }
  if (index < 0) return false;
  return beginArtSeat(index);
}

function advanceArtSeat(dt) {
  if (seatRide.mode === "pose") {
    seatRide.t += dt;
    const t = seatRide.dur > 0 ? seatRide.t / seatRide.dur : 1;
    const u = smoother(t);
    const drop = smoother(Math.max(0, (t - 0.18) / 0.82));
    const sitting = seatRide.toEye < seatRide.fromEye - 0.02;
    const moveU = sitting ? u : drop;
    const eyeU = sitting ? drop : u;
    px = seatRide.fromX + (seatRide.toX - seatRide.fromX) * moveU;
    pz = seatRide.fromZ + (seatRide.toZ - seatRide.fromZ) * moveU;
    eyeLift = seatRide.fromEye + (seatRide.toEye - seatRide.fromEye) * eyeU;
    camera.rotation.y = seatRide.fromYaw + shortAngle(seatRide.fromYaw, seatRide.toYaw) * u;
    const dip = Math.sin(Math.min(1, Math.max(0, t)) * Math.PI) * (sitting ? -0.16 : -0.08);
    camera.rotation.x = seatRide.fromPitch + shortAngle(seatRide.fromPitch, seatRide.toPitch) * u + dip;
    if (t < 1) {
      syncSeatHint();
      return;
    }
    px = seatRide.toX;
    pz = seatRide.toZ;
    eyeLift = seatRide.toEye;
    camera.rotation.y = seatRide.toYaw;
    camera.rotation.x = seatRide.toPitch;
    const next = seatRide.next;
    if (next === "seated" || next === "sit") {
      if (next === "sit") {
        armSitDown();
        return;
      }
      seatRide.mode = "seated";
      seatRide.path = null;
      vx = 0;
      vz = 0;
    } else if (next === "walk" && seatRide.path && seatRide.path.length) {
      seatRide.mode = "walk";
      seatRide.travel = 0;
      seatRide.stuck = 0;
      seatRide.vx = 0;
      seatRide.vz = 0;
    } else {
      clearArtSeat();
      return;
    }
    syncSeatHint();
    return;
  }
  if (seatRide.mode === "seated") {
    const seats = artSeats();
    const seat = seats && seats[seatRide.index];
    if (seat) {
      px = seat.x;
      pz = seat.sitZ;
      py = seat.y;
    }
    eyeLift = SIT_EYE;
    eyeBob = 0;
    vx = 0;
    vz = 0;
    syncSeatHint();
    return;
  }
  if (seatRide.mode !== "walk") return;
  sampleSeatPath(seatRide.travel + 0.42);
  const dx = seatLookX - px;
  const dz = seatLookZ - pz;
  const dist = Math.hypot(dx, dz);
  const face = dist > 0.05 ? yawAt(px, pz, seatLookX, seatLookZ) : null;
  const yawGap = face == null ? 0 : Math.abs(shortAngle(camera.rotation.y, face));
  const remain = Math.max(0, seatRide.length - seatRide.travel);
  let want = SEAT_WALK;
  if (seatRide.travel < 0.35) want *= Math.max(0.25, seatRide.travel / 0.35);
  if (remain < 0.7) want *= Math.max(0.28, remain / 0.7);
  if (yawGap > 0.7) want *= 0.25;
  const turning = seatRide.travel < 0.04 && yawGap > 0.4;
  if (turning) want = 0;
  const rate = 1 - Math.exp(-dt * 9);
  if (dist > 1e-4 && want > 0) {
    seatRide.vx += ((dx / dist) * want - seatRide.vx) * rate;
    seatRide.vz += ((dz / dist) * want - seatRide.vz) * rate;
  } else {
    seatRide.vx += (0 - seatRide.vx) * rate;
    seatRide.vz += (0 - seatRide.vz) * rate;
  }
  const beforeX = px;
  const beforeZ = pz;
  const moved = movePlayer(px, pz, seatRide.vx * dt, seatRide.vz * dt, PLAYER_RADIUS, collide(), py);
  px = moved.x;
  pz = moved.z;
  const stepped = Math.hypot(px - beforeX, pz - beforeZ);
  seatRide.travel = closestTravel();
  if (face != null) camera.rotation.y = dampAngle(camera.rotation.y, face, dt, turning ? 7 : 5.5);
  const speed = Math.hypot(seatRide.vx, seatRide.vz);
  if (speed > 0.25 && !turning) seatRide.phase += (dt * speed) / 0.62;
  const bobGate = Math.min(1, speed / 0.9) * (remain < 0.45 ? remain / 0.45 : 1);
  eyeBob = Math.sin(seatRide.phase * Math.PI * 2) * 0.02 * bobGate;
  eyeLift = EYE;
  if (want > 0.2 && stepped < 0.012) seatRide.stuck += dt;
  else seatRide.stuck = 0;
  if (seatRide.stuck > 0.55) {
    seatRide.stuck = 0;
    seatRide.retargets += 1;
    if (seatRide.retargets > 2) {
      clearArtSeat();
      return;
    }
    const seats = artSeats();
    const seat = seats && seats[seatRide.index];
    if (!seat) {
      clearArtSeat();
      return;
    }
    const again = routeToSeatFront(seat, px, pz, py);
    if (!again || pathMeters(again) > SEAT_PATH_MAX) {
      if (alreadyInFront(seat, px, pz, py)) armSitDown();
      else clearArtSeat();
      return;
    }
    seatRide.path = again;
    seatRide.length = pathMeters(again);
    seatRide.travel = 0;
    if (!again.length) armSitDown();
    return;
  }
  if (remain < 0.1 && Math.hypot(seatRide.vx, seatRide.vz) < 0.45) armSitDown();
  syncSeatHint();
}

function applyLook(dx, dy) {
  if (corner.classList.contains("nav-open")) return;
  if (fly.on) {
    fly.yaw -= dx * 0.0022;
    fly.pitch -= dy * 0.0022;
    if (fly.pitch > FLY_PITCH) fly.pitch = FLY_PITCH;
    if (fly.pitch < -FLY_PITCH) fly.pitch = -FLY_PITCH;
    return;
  }
  if (orbiting) {
    orbitYaw -= dx * 0.0022;
    orbitPitch -= dy * 0.0022;
    if (orbitPitch > 1.15) orbitPitch = 1.15;
    if (orbitPitch < -1.05) orbitPitch = -1.05;
    return;
  }
  camera.rotation.y -= dx * 0.0022;
  camera.rotation.x -= dy * 0.0022;
  if (camera.rotation.x > PITCH_MAX) camera.rotation.x = PITCH_MAX;
  if (camera.rotation.x < -PITCH_MAX) camera.rotation.x = -PITCH_MAX;
}

function touchModal() {
  if (!guestbook.hidden || !panel.hidden) return true;
  if (artHall && artHall.dialogOpen()) return true;
  const gate = document.getElementById("name-gate");
  if (gate && !gate.hidden) return true;
  const kick = document.getElementById("kick-gate");
  if (kick && !kick.hidden) return true;
  return openingNow();
}

function openAway(url) {
  if (!url) return;
  const link = document.createElement("a");
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function frameBeforePlayer() {
  if (!built || !framesReady || hoverIndex < 0) return -1;
  const aimed = built.frames[hoverIndex];
  if (!aimed || aimed.floor !== playerFloor()) return -1;
  return hoverIndex;
}

function artTouchActions() {
  if (!onArtStorey() || !artHall) return null;
  const seated = seatRide.mode === "seated";
  const moving = seatRide.mode === "pose" || seatRide.mode === "walk";
  aimDirection(lookDir);
  const screenDist = artHall.pick(camera, lookDir, lookMin(), { x: px, y: py, z: pz });
  if (seated || moving) {
    const list = [];
    if (seated && screenDist >= 0) {
      const label = artHall.hoverLabel();
      list.push({ id: "screen", label: label || "画面" });
    }
    list.push({ id: "stand", label: "起身" });
    return list;
  }
  const seats = artSeats();
  const seatDist = pickArtSeat();
  let index = -1;
  if (seatDist >= 0 && seats && seatInReach(seats[artSeatAim])) index = artSeatAim;
  else index = nearestArtSeat();
  if (index < 0) return null;
  touchSeat = index;
  return [{ id: "sit", label: "坐下" }];
}

function syncTouchActions(active) {
  if (!document.body.classList.contains("touch-play")) return;
  if (!active) {
    touchFrame = -1;
    touchSeat = -1;
    setTouchActions(null);
    return;
  }
  touchFrame = -1;
  let actions = null;
  const aimedFrame = frameBeforePlayer();
  if (aimedFrame >= 0) {
    touchSeat = -1;
    const site = sites[built.frames[aimedFrame].siteIndex];
    const list = [];
    if (site && site.portal) list.push({ id: "portal", label: "进入这个趣站" });
    if (site && site.article) list.push({ id: "article", label: "看原文" });
    if (list.length) {
      touchFrame = aimedFrame;
      actions = list;
    }
  } else if (insideLift()) {
    touchSeat = -1;
    actions = [{ id: "door", label: "开门" }, { id: "floors", label: "选楼层" }];
  } else if (hoverRobot) {
    touchSeat = -1;
    actions = [{ id: "plan", label: "博物馆示意图" }, { id: "notes", label: "访客留言簿" }];
  } else {
    const art = artTouchActions();
    if (art) actions = art;
    else if (atLiftDoor()) {
      touchSeat = -1;
      actions = [{ id: "call", label: "呼叫电梯" }];
    } else touchSeat = -1;
  }
  setTouchActions(actions);
}

function onTouchAction(id) {
  noteGesture();
  if (id === "portal" || id === "article") {
    const index = touchFrame >= 0 ? touchFrame : frameBeforePlayer();
    if (index < 0 || !built) return;
    const site = sites[built.frames[index].siteIndex];
    if (!site) return;
    openAway(id === "portal" ? site.portal : site.article);
    return;
  }
  if (id === "call" || id === "door") {
    onDoorKey();
    return;
  }
  if (id === "floors") {
    onFloorKey();
    return;
  }
  if (id === "plan" || id === "notes") {
    openGuestbook(id === "notes" ? "notes" : "plan");
    return;
  }
  if (id === "sit") {
    const index = touchSeat >= 0 ? touchSeat : nearestArtSeat();
    if (index >= 0) beginArtSeat(index);
    return;
  }
  if (id === "stand") {
    if (seatRide.mode === "seated") beginStandUp();
    else if (seatRide.mode === "pose" || seatRide.mode === "walk") onSeatKey();
    return;
  }
  if (id === "screen" && artHall && seatRide.mode === "seated") artHall.open();
}

// 门帘自动开合：走进门洞 7 米内就触发，帘子按固定时长一次收到开位，然后停在开位；
// 等走出去（多留 0.4 米余量，免得站在边界上抖）才照同一条曲线合上。
// 开帘这一程一旦启动就走满：半路退出去也先把帘子开完，再从开位合上，不会停在半开。
// 距离按「到门洞那一截」算，不是到帘子中心：从门厅侧面那条道走过去（离门八米、
// 横着一大截），帘子不会自己裂开一条缝。
const CURTAIN_OPEN_RANGE = 7;
const CURTAIN_LEAVE_RANGE = 7.4;
const CURTAIN_OPEN_SEC = 0.7;
function curtainDistanceAt(x, z, y) {
  const spot = built && built.art && built.art.curtain;
  if (!spot) return Infinity;
  // 只认放映厅那一层：别的层站在同样的 x/z 上，帘子不动。
  if (Math.abs(y - (spot.y0 + 0.12)) > 2.2) return Infinity;
  const across = Math.max(0, Math.abs(x - artCurtainX) - DOOR);
  return Math.hypot(across, z - spot.z);
}

// 联机时别人的位置也要让帘子让开：跟自动门 `floorDoorWanted` 一个规矩——
// 谁离门洞最近就用谁那一份。别人的位置在 crowd 里已经做过插值（`js/avatar.js`
// 的 `update`），所以看着是溜过去的，不是一跳一跳。
function curtainDistanceNow() {
  let d = curtainDistanceAt(px, pz, py);
  if (presence) {
    const people = presence.others();
    for (let i = 0; i < people.length; i += 1) {
      const person = people[i];
      const one = curtainDistanceAt(person.x, person.z, person.y || 0);
      if (one < d) d = one;
    }
  }
  return d;
}

function stepCurtain(dt) {
  const state = artCurtain && artCurtain.userData.open;
  if (!state) return;
  const d = curtainDistanceNow();
  if (d <= CURTAIN_OPEN_RANGE) {
    curtainWanted = true;
    curtainOpening = true;
  } else if (d > CURTAIN_LEAVE_RANGE) {
    curtainWanted = false;
  }
  const step = dt / CURTAIN_OPEN_SEC;
  if (curtainOpening) {
    curtainPhase = Math.min(1, curtainPhase + step);
    if (curtainPhase >= 1) curtainOpening = false;
  } else if (!curtainWanted) {
    curtainPhase = Math.max(0, curtainPhase - step);
  }
  // 取这一程的起止两端缓动：t=0 和 t=1 两处斜率为 0，开合不会一顿一顿。
  const t = curtainPhase;
  state.uniforms.uCurtainOpen.value = t * t * (3 - 2 * t);
}

function step(dt, now) {
  if (flyBoot && built && hallReady && beginFly()) flyBoot = false;
  let doorsMoved = false;
  // 各门共用同一个 dt，指数只算一次；原先每层各调一次 Math.exp。
  const doorRate = 1 - Math.exp(-dt * 8);
  for (let f = 0; f < built.floors; f++) {
    const want = floorDoorWanted(f);
    doorHeld[f] = want;
    hallNear[f] = hallDoorNear(px, py, pz, f);
    const aim = want ? 1 : 0;
    const before = doorOpen[f] || 0;
    let next = before + (aim - before) * doorRate;
    if (next < 0.0008) next = 0;
    else if (next > 0.9992) next = 1;
    if (next !== before) {
      doorOpen[f] = next;
      doorsMoved = true;
    }
  }
  // 全部门都停稳的帧不再进 doorRig；开合中的层由 rig 内部的 shown 缓存逐层比对。
  if (doors && doorsMoved) doors.update(doorOpen);
  if (artCurtain && artCurtain.userData.open) stepCurtain(dt);
  if (lift) {
    if (liftShared) lift.present(now);
    else {
      lift.releaseFollow();
      lift.tick(dt, holdingLiftDoor());
    }
    if (liftDoors) {
      for (let f = 0; f < built.floors; f++) liftOpen[f] = liftOpenVisual(f);
      liftDoors.update(liftOpen, lift.y);
    }
  }
  const touchOn = document.body.classList.contains("touch-play");
  const modal = touchOn && touchModal();
  if (touchOn && (modal || corner.classList.contains("nav-open"))) releaseStick();
  const locked = (document.pointerLockElement === view || (touchOn && !modal)) && !corner.classList.contains("nav-open") && !visitorOut;
  document.body.classList.toggle("walking", locked);
  const riding = seatBusy();
  const touchJump = takeTouchJump();
  if (touchJump && !fly.on && locked && !riding) tryJump();
  if (!locked) {
    vx = 0;
    vz = 0;
    if (fly.on) {
      fly.vx = 0;
      fly.vy = 0;
      fly.vz = 0;
    }
    if (hoverIndex >= 0) setHover(-1);
    if (hoverRobot) {
      hoverRobot = false;
      hoverEl.hidden = true;
    }
    if (screenHover) {
      screenHover = false;
      hoverEl.hidden = true;
    }
    if (seatHover) {
      seatHover = false;
      hoverEl.textContent = "";
      hoverEl.hidden = true;
    }
    placeVideoHover(false);
    syncTouchActions(false);
  } else if (fly.on) {
    flyMove(dt);
    if (hoverIndex >= 0) setHover(-1);
    if (!hoverEl.hidden) hoverEl.hidden = true;
  } else if (!riding) {
    planarBasis(lookSource(), fwd, right);
    let ix = 0;
    let iz = 0;
    let keyed = false;
    if (down.has("KeyW") || down.has("ArrowUp")) { ix += fwd.x; iz += fwd.z; keyed = true; }
    if (down.has("KeyS") || down.has("ArrowDown")) { ix -= fwd.x; iz -= fwd.z; keyed = true; }
    if (down.has("KeyD") || down.has("ArrowRight")) { ix += right.x; iz += right.z; keyed = true; }
    if (down.has("KeyA") || down.has("ArrowLeft")) { ix -= right.x; iz -= right.z; keyed = true; }
    const pad = touchStick();
    if (pad.x || pad.y) {
      ix += fwd.x * pad.y + right.x * pad.x;
      iz += fwd.z * pad.y + right.z * pad.x;
    }
    const len = Math.hypot(ix, iz);
    if (len > 1 || (keyed && len > 0)) { ix /= len; iz /= len; }
    const speed = down.has("ShiftLeft") || down.has("ShiftRight") ? SPRINT : WALK;
    const rate = 1 - Math.exp(-dt * 12);
    vx += (ix * speed - vx) * rate;
    vz += (iz * speed - vz) * rate;
    const foot = airborne ? takeoffY : py;
    const inCar = !!(lift && inLiftCar(px, pz));
    const moved = airborne && !inCar
      ? moveAirborne(px, pz, vx * dt, vz * dt, PLAYER_RADIUS, collide(), foot, fallStep(vy, py, dt).py, built.floors)
      : movePlayer(px, pz, vx * dt, vz * dt, PLAYER_RADIUS, collide(), foot);
    px = moved.x;
    pz = moved.z;
    if (now >= hoverClock) {
      hoverClock = now + 120;
      aimHover();
      paintAimMaybe();
      syncTouchActions(true);
    }
  } else {
    vx = 0;
    vz = 0;
    if (now >= hoverClock) {
      hoverClock = now + 120;
      aimHover();
      paintAimMaybe();
      syncTouchActions(true);
    }
  }
  if (!fly.on && riding) advanceArtSeat(dt);
  else {
    eyeLift = EYE;
    eyeBob = 0;
  }
  if (!fly.on) settleFeet(dt);
  if (seatRide.mode === "seated") {
    const seats = artSeats();
    const seat = seats && seats[seatRide.index];
    if (seat) py = seat.y;
  }
  placeCamera();
  updatePlace();
  syncLiftHud();
  syncLiftHint();
  syncAimTarget();
  trackPictures();
  updateReception(dt, now);
  if (presence) {
    presence.update(dt, now);
    if (lift) presence.rideLift(lift.y, lift.phase === "moving");
  }
  if (ambience && built) {
    const indoors = hallBlend(px, pz, built.interior);
    ambience.hear(artHall && artHall.isInside() ? 0 : indoors);
    ambience.place({
      outdoor: 1 - indoors,
      surface: footSurface(),
      speed: fly.on || airborne ? 0 : Math.hypot(vx, vz),
      day: DAYS[dayCursor].id,
      dt,
      liftY: lift ? lift.y : 0,
      liftPhase: lift ? lift.phase : "idle",
      liftNear: liftNear(),
      hallHeld: doorHeld,
      hallNear,
    });
  }
  if (artHall) artHall.tick(camera, { x: px, y: py, z: pz, third: thirdPerson, sit: seatSitting() }, ambience);
}

function openingNow() {
  return document.body.classList.contains("opening");
}

function noteGesture() {
  heardGesture = true;
  if (ambience && !openingNow()) ambience.unlock();
}

const fpsReadout = document.getElementById("fps");
const lagReadout = document.getElementById("lag");
let fpsCount = 0;
let fpsStamp = 0;
let lagText = "";
let lagNext = 0;

function noteFps(now) {
  if (!fpsReadout) return;
  fpsCount += 1;
  if (!fpsStamp) fpsStamp = now;
  const span = now - fpsStamp;
  if (span < 400) return;
  fpsReadout.textContent = Math.round((fpsCount * 1000) / span) + " 帧";
  fpsCount = 0;
  fpsStamp = now;
}

// 这个数字是联机延迟：大厅 WebSocket 一个来回的时间，由 js/presence.js 每 2.5 秒量一次。
// 以前这里是对本站打一个不可缓存的 HEAD，量的是浏览器到 Cloudflare 边缘的往返——
// 既是另一件事，又每隔两秒往源站打一次请求。没连上大厅显示破折号，单机模式不显示。
function noteRtt(now) {
  if (!lagReadout || document.hidden || now < lagNext) return;
  lagNext = now + 500;
  const solo = presence ? presence.solo() : false;
  const live = presence ? presence.linked() : false;
  const ms = presence ? presence.rtt() : 0;
  const text = solo ? "" : (live && ms > 0 ? "延迟 " + ms + " ms" : "延迟 —");
  if (text === lagText) return;
  lagText = text;
  lagReadout.textContent = text;
  lagReadout.hidden = !text;
}

/* ── 手机竖屏顶栏：楼层、在线、延迟、帧数、汉堡挤在一行会叠在一起 ──
   空间不够时先把延迟和帧数收起来（样式在 museum.css 的 #corner.top-bar-tight），
   横过来或屏幕变宽再放回去。收起来的两个被改成绝对定位藏在角上（看不见、不占这一行的
   宽度），但 offsetWidth 仍然是它们本来的宽度，所以每次都能现量，不用缓存旧数字。 */
const whereReadout = document.getElementById("where");
const barReadout = document.getElementById("corner-bar");
let topBarTick = 0;

function fitTopBar() {
  if (!corner || !barReadout) return;
  if (!document.body.classList.contains("touch-play")) {
    corner.classList.remove("top-bar-tight");
    return;
  }
  // 汉堡卡还没摆出来（开始页、加载中）时不量，等它出现再量。
  const barW = barReadout.offsetWidth;
  if (!barW) return;
  const gap = 8;
  const tight = corner.classList.contains("top-bar-tight");
  let need = barW;
  if (whereReadout && !whereReadout.hidden) need += whereReadout.offsetWidth + gap * 2;
  // 收起来的时候 barW 里没有它们，得把宽度加回来才是这一行的真实需要。
  if (tight) {
    if (lagReadout && !lagReadout.hidden) need += lagReadout.offsetWidth + gap;
    if (fpsReadout && !fpsReadout.hidden) need += fpsReadout.offsetWidth + gap;
  }
  const box = corner.getBoundingClientRect();
  const left = whereReadout && !whereReadout.hidden ? whereReadout.getBoundingClientRect().left : 12;
  // 右边贴着安全区、左边贴着楼层胶囊，这两条边之间才是这一行能用的地方。留 4px 余量。
  corner.classList.toggle("top-bar-tight", need + 4 > box.right - left);
}

function queueTopBar() {
  if (topBarTick) return;
  topBarTick = requestAnimationFrame(() => {
    topBarTick = 0;
    fitTopBar();
  });
}

// 文字一变（在线人数、延迟数字、帧数位数、楼层名）宽度就变，所以直接盯这几块和汉堡卡本身。
if (typeof ResizeObserver === "function") {
  const topBarWatch = new ResizeObserver(queueTopBar);
  for (const el of [corner, barReadout, whereReadout, lagReadout, fpsReadout]) {
    if (el) topBarWatch.observe(el);
  }
}
window.addEventListener("resize", queueTopBar);
window.addEventListener("orientationchange", queueTopBar);
// 切回前台时尺寸可能已经变了（转屏、地址栏收起），补量一次。
document.addEventListener("visibilitychange", queueTopBar);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(queueTopBar);
queueTopBar();

function makeBeacons(roofs) {
  const list = Array.isArray(roofs) ? roofs.filter((item) => item && !item.shadowOnly) : [];
  if (!list.length) return null;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < list.length; i++) {
    const box = list[i];
    if (box.minX < minX) minX = box.minX;
    if (box.maxX > maxX) maxX = box.maxX;
    if (box.minZ < minZ) minZ = box.minZ;
    if (box.maxZ > maxZ) maxZ = box.maxZ;
  }
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0x3a0a08, fog: false });
  const glow = new THREE.MeshBasicMaterial({
    color: 0xff2200,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  });
  const spots = [
    [minX - 0.2, minZ - 0.2],
    [maxX + 0.2, minZ - 0.2],
    [minX - 0.2, maxZ + 0.2],
    [maxX + 0.2, maxZ + 0.2],
  ];
  const topAt = (x, z) => {
    let best = null;
    let bestD = Infinity;
    for (let i = 0; i < list.length; i++) {
      const box = list[i];
      const cx = Math.max(box.minX, Math.min(box.maxX, x));
      const cz = Math.max(box.minZ, Math.min(box.maxZ, z));
      const dist = (cx - x) * (cx - x) + (cz - z) * (cz - z);
      if (dist < bestD - 1e-6 || (Math.abs(dist - bestD) < 1e-6 && (!best || box.maxY > best.maxY))) {
        bestD = dist;
        best = box;
      }
    }
    return best ? best.maxY + 0.45 : 0;
  };
  for (let i = 0; i < spots.length; i++) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), mat);
    lamp.position.set(spots[i][0], topAt(spots[i][0], spots[i][1]), spots[i][1]);
    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.58, 8, 6), glow);
    halo.position.copy(lamp.position);
    group.add(lamp, halo);
  }
  group.visible = false;
  return { group, mat, glow };
}

function paintBeacons(now) {
  if (!beacons) return;
  const phase = now % 1300;
  const blink = dayIsNight && (phase < 120 || (phase > 240 && phase < 360));
  beacons.group.visible = dayIsNight;
  beacons.mat.color.setHex(blink ? 0xff2a18 : 0xc41410);
  beacons.glow.opacity = blink ? 0.45 : 0.14;
}

function veilHallBodies(on) {
  hallVeiled = !!on;
  if (presence && presence.holdHall) presence.holdHall(hallVeiled);
}

let sizeTick = 0;
let lastFrameAt = 0;

function animate(now) {
  // 转屏、切后台回来的时候，事件可能一个都没来。半秒对一次画布盒子，
  // 画面就不会长期停在「位图还是上一屏」的压扁状态。
  if (++sizeTick >= 30) {
    sizeTick = 0;
    fitView();
  }
  // 落地后的第一帧先揭开。update 在这一帧的 render 之前，人已经在真实位置。
  if (hallVeiled) veilHallBodies(false);
  // 三档一致（第232轮起高档也节流）：白卡打开、看画或看留言时，3D 只是背景，降到 30 帧；卡里的动画、滚动不受影响。
  if (quality.plan.idleFps > 0 && document.body.classList.contains("reading")) {
    if (now - lastFrameAt < 1000 / quality.plan.idleFps - 1) {
      requestAnimationFrame(animate);
      return;
    }
  }
  lastFrameAt = now;
  noteFps(now);
  noteRtt(now);
  paintBeacons(now);
  const dt = Math.min(MAX_STEP, seconds(now));
  step(dt, now);
  if (aimDot) aimDot.position.copy(camera.position).addScaledVector(aimDirection(aimRayDir), 1.2);
  if (horizon) horizon.drift(now);
  if (artSky) artSky.tick(now);
  if (coneMat && coneMat.uniforms) coneMat.uniforms.uTime.value = now * 0.001;
  renderer.render(scene, camera);
  if (params.has("selftest") && !animate.done) {
    const ready = document.documentElement.dataset.frames === "ready";
    const waited = now - (animate.started || (animate.started = now));
    if (ready || waited > 8000) {
      animate.done = true;
      publishSelfTest();
    }
  }
  requestAnimationFrame(animate);
}

let lastNow = 0;
function seconds(now) {
  if (!lastNow) lastNow = now;
  const dt = (now - lastNow) / 1000;
  lastNow = now;
  return dt;
}

function publishSelfTest() {
  planarBasis(camera, fwd, right);
  const gl = renderer.getContext();
  const pixel = new Uint8Array(4);
  const w = gl.drawingBufferWidth;
  const h = gl.drawingBufferHeight;
  gl.readPixels((w / 2) | 0, (h / 2) | 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  const info = renderer.info.render;
  const pre = document.createElement("pre");
  pre.id = "selftest";
  pre.textContent = JSON.stringify({
    calls: info.calls,
    triangles: info.triangles,
    frames: built.frames.length,
    pictures: Number(document.documentElement.dataset.pictures || 0),
    day: DAYS[dayCursor].id,
    pixel: [pixel[0], pixel[1], pixel[2], pixel[3]],
    fwd: [fwd.x, fwd.y, fwd.z],
  });
  document.body.appendChild(pre);
}

function bind() {
  // 昵称框里从右往左拖选，松开时落点在画面上。这次不能当成点画面走进去。
  let suppressWalkClick = false;
  let draggingField = false;
  document.addEventListener("pointerdown", (event) => {
    if (draggingField) return;
    const target = event.target;
    const onField = event.button === 0 && !!(target && target.closest && target.closest("input, textarea"));
    if (!onField) suppressWalkClick = false;
    draggingField = onField;
    if (onField) suppressWalkClick = true;
  }, true);
  const releaseFieldDrag = () => {
    draggingField = false;
  };
  document.addEventListener("pointerup", releaseFieldDrag, true);
  document.addEventListener("pointercancel", releaseFieldDrag, true);
  view.addEventListener("click", () => {
    if (performance.now() < ignoreUntil) return;
    if (document.pointerLockElement !== view) return;
    const index = pickFrame();
    const robotDist = reception ? reception.pick(camera.position, lookDir, lookMin()) : -1;
    const seatDist = pickArtSeat();
    const screenDist = artHall ? artHall.pick(camera, lookDir, lookMin(), { x: px, y: py, z: pz }) : -1;
    if (seatDist >= 0 && (screenDist < 0 || seatDist < screenDist) && (robotDist < 0 || seatDist < robotDist)) {
      beginArtSeat(artSeatAim);
    } else if (screenDist >= 0 && screenDist < framePickDist && (robotDist < 0 || screenDist < robotDist)) {
      if (seatRide.mode === "seated") artHall.open();
    } else if (robotDist >= 0 && robotDist < framePickDist) openGuestbook();
    else if (index >= 0) openFrame(index);
  });
  document.addEventListener("click", (event) => {
    if (openingNow()) return;
    noteGesture();
    if (document.body.classList.contains("touch-play")) return;
    const selecting = suppressWalkClick;
    if (selecting) suppressWalkClick = false;
    if (performance.now() < ignoreUntil) return;
    const gate = document.getElementById("name-gate");
    if (gate && !gate.hidden) return;
    if (selecting || interactiveTarget(event.target)) return;
    if (performance.now() < clickShieldUntil) return;
    if (document.pointerLockElement === view) return;
    enterWalk();
  }, true);
  // 点卡片以外就收卡。上面那条只在「没有指针锁」时才走 enterWalk，触屏一进馆就提前 return，
  // 指针还锁着的时候也到不了，所以卡片自己再兜一条：只要点不在卡片里就收。
  document.addEventListener("click", (event) => {
    if (panel.hidden) return;
    if (performance.now() < ignoreUntil) return;
    if (event.target && event.target.closest && event.target.closest("#panel")) return;
    closePanel(!interactiveTarget(event.target));
  }, true);
  document.addEventListener("mousemove", (event) => {
    if (openingNow()) return;
    if (draggingField) return;
    if (corner.classList.contains("nav-open")) return;
    if (document.pointerLockElement !== view) return;
    applyLook(event.movementX, event.movementY);
  });
  // 整页都不吃 Ctrl+滚轮：浏览器缩放会把画布、准星和指针锁一起放大，取景和点选跟着偏。
  // 进馆前的起名卡也一起禁（用户 2026-11-28 明确要求），页面上哪一处都不该被这一下放大。
  // 必须带 passive: false——Chrome 对 document 上的 wheel 默认按被动监听处理，漏了就拦不住缩放。
  document.addEventListener("wheel", (event) => {
    if (!event.ctrlKey) return;
    event.preventDefault();
  }, { passive: false });
  document.addEventListener("click", (event) => {
    if (performance.now() > clickShieldUntil) return;
    const target = event.target;
    if (!target || target === view) return;
    event.preventDefault();
    event.stopPropagation();
  }, true);
  document.addEventListener("keydown", (event) => {
    if (openingNow()) {
      const field = event.target;
      if (field && field.closest && field.closest("#name-gate")) return;
      event.preventDefault();
      return;
    }
    noteGesture();
    if (event.code === "Tab") return;
    if (event.code === "Escape" && artHall && artHall.dialogOpen()) {
      event.preventDefault();
      artHall.closeDialog();
      requestWalk();
      return;
    }
    const typing = event.target;
    if (typing && typing.closest && typing.closest("input, textarea, select")) return;
    if (typing && typing !== view && typing !== document.body && typing.blur && document.pointerLockElement === view) {
      if (typing.closest && typing.closest("button, a")) typing.blur();
    }
    if (event.code === "AltLeft" || event.code === "AltRight") {
      if (event.repeat) return;
      if (thirdPerson) {
        event.preventDefault();
        beginOrbit();
      }
      return;
    }
    if (event.code === "Space") {
      const locked = document.pointerLockElement === view && !corner.classList.contains("nav-open") && !visitorOut;
      if (!locked) return;
      event.preventDefault();
      if (fly.on) {
        down.add("Space");
        return;
      }
      if (event.repeat) return;
      tryJump();
      return;
    }
    if (fly.on && event.code === "KeyC") {
      event.preventDefault();
      down.add(event.code);
      return;
    }
    if (event.code === "KeyE") {
      if (event.repeat) return;
      event.preventDefault();
      if (fly.on) return;
      onDoorKey();
      return;
    }
    if (event.code === "KeyF") {
      if (event.repeat) return;
      event.preventDefault();
      if (fly.on) return;
      if (onSeatKey()) return;
      onFloorKey();
      return;
    }
    if (event.code === "KeyG") {
      if (event.repeat) return;
      event.preventDefault();
      if (!LOCAL_ONLY) return;
      if (fly.on) endFly();
      else beginFly();
      return;
    }
    if (event.code === "KeyV") {
      if (event.repeat) return;
      event.preventDefault();
      if (fly.on) return;
      if (thirdPerson) endOrbit();
      thirdPerson = !thirdPerson;
      if (thirdPerson && event.altKey) beginOrbit();
      return;
    }
    if (event.code === "KeyM") {
      if (event.repeat) return;
      event.preventDefault();
      if (ambience) ambience.toggle();
      return;
    }
    if (event.code === "KeyR") {
      if (fly.on) endFly();
      resetPose();
      return;
    }
    if (event.code === "BracketLeft" || event.code === "BracketRight") {
      if (event.repeat) return;
      event.preventDefault();
      selectDay(dayCursor + (event.code === "BracketRight" ? 1 : -1));
      return;
    }
    if (event.code === "Escape") {
      if (event.repeat) return;
      escWantsCard = true;
      if (!panel.hidden) closePanel(false);
      if (!guestbook.hidden) closeGuestbook(false);
      if (document.pointerLockElement !== view) showEscCard();
      return;
    }
    if (event.repeat) return;
    down.add(event.code);
  });
  document.addEventListener("keyup", (event) => {
    if ((event.code === "AltLeft" || event.code === "AltRight") && !event.altKey) endOrbit();
    down.delete(event.code);
  });
  document.addEventListener("pointerlockchange", () => {
    if (document.pointerLockElement === view) {
      lookReleasedByPage = false;
      blurUnlock = false;
      hideEscCard();
      return;
    }
    endOrbit();
    const fromEsc = !lookReleasedByPage && !blurUnlock && document.hasFocus();
    lookReleasedByPage = false;
    blurUnlock = false;
    clickShieldUntil = performance.now() + 200;
    if (fromEsc || escWantsCard) showEscCard();
    else hideEscCard();
    // 锁定松开后，画布上的系统指针会停在一张被放大的糊图上。先换成按钮那种指针，下一帧再回到箭头，浏览器才会重新取清晰的原生光标。
    view.style.cursor = "pointer";
    requestAnimationFrame(() => {
      view.style.cursor = "auto";
    });
  });
  window.addEventListener("blur", () => {
    blurUnlock = true;
    endOrbit();
    down.clear();
  });
  bootClose.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    closeBootCard();
  });
  panelClose.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    closePanel(true);
  });
  guestbookClose.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    closeGuestbook(true);
  });
  if (guestbookTabPlan) {
    guestbookTabPlan.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      showGuestTab("plan");
    });
  }
  if (guestbookTabNotes) {
    guestbookTabNotes.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      showGuestTab("notes");
    });
  }
  guestbookForm.addEventListener("submit", submitNote);
  if (guestbookReplyCancel) {
    guestbookReplyCancel.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      replyTo = "";
      placeReplyForm();
    });
  }
  guestbookPrev.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    notePage -= 1;
    renderGuestbook();
  });
  guestbookNext.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    notePage += 1;
    renderGuestbook();
  });
  window.addEventListener("resize", resize);
  // 转屏当下量到的盒子常是上一屏的：晚一点再量几遍，盒子稳定了才算数。
  window.addEventListener("orientationchange", () => settleView(1200));
  if (screen.orientation && screen.orientation.addEventListener) {
    screen.orientation.addEventListener("change", () => settleView(1200));
  }
  if (typeof ResizeObserver === "function") {
    // 画布盒子的变化不一定带 resize（地址栏收放、转屏后的重排），这里直接盯着它。
    const boxWatch = new ResizeObserver(() => requestAnimationFrame(resize));
    boxWatch.observe(view);
  }
  // 切到别的应用里转好屏再回来，常常一个 resize 都没有。
  // 人从这一页离开的那一刻，把站的地方记下来：手机切后台走 hidden，关页、刷新走 pagehide。
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) savePose();
    else settleView(400);
  });
  window.addEventListener("pagehide", savePose);
  window.addEventListener("pageshow", () => settleView(400));
  document.addEventListener("pointerdown", () => {
    if (!document.body.classList.contains("touch-play")) return;
    noteGesture();
    // 地址栏可能刚收起，可见高度变了却不一定发 resize，这里再量一次。
    placeAim();
  }, true);
  mountTouch({
    onLook(dx, dy) {
      if (openingNow()) return;
      if (!document.body.classList.contains("walking")) return;
      applyLook(dx * 2, dy * 2);
    },
    onAction: onTouchAction,
    onResize: resize,
  });
}

function markDay(index) {
  const buttons = dayNav.children;
  for (let i = 0; i < buttons.length; i++) buttons[i].classList.toggle("on", i === index);
}

function selectDay(index) {
  dayCursor = (index + DAYS.length) % DAYS.length;
  markDay(dayCursor);
  if (built) applyDay(DAYS[dayCursor]);
}

function lit(color, which, extra, units) {
  const mat = new THREE.MeshBasicMaterial(Object.assign({ color }, extra || {}));
  attachSun(mat, sunShared, sunRoles[which], units);
  return mat;
}

function paintSky(day) {
  const pos = skyMesh.geometry.attributes.position;
  const col = skyMesh.geometry.attributes.color;
  const horizon = new THREE.Color(day.horizon);
  const zenith = new THREE.Color(day.zenith);
  const mix = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const ny = pos.getY(i) / SKY_R;
    const k = Math.pow(Math.min(1, Math.max(0, (ny - 0.02) / 0.98)), 0.85);
    mix.copy(horizon).lerp(zenith, k);
    col.setXYZ(i, mix.r, mix.g, mix.b);
  }
  col.needsUpdate = true;
}

function writeQuad(pos, col, index, quad, y, color) {
  for (let k = 0; k < 4; k++) {
    const vi = index * 4 + k;
    if (!quad) {
      pos.setXYZ(vi, 0, 0, 0);
      col.setXYZW(vi, 0, 0, 0, 0);
      continue;
    }
    pos.setXYZ(vi, quad.pts[k][0], y, quad.pts[k][1]);
    col.setXYZW(vi, color.r, color.g, color.b, k < 2 ? quad.near : quad.far);
  }
}

function writePatches(day, sun) {
  const limits = {
    minX: built.interior.minX + 0.15,
    maxX: built.interior.maxX - 0.15,
    minZ: built.interior.minZ + 0.15,
    maxZ: built.interior.maxZ - 0.15,
  };
  const quads = openingQuads(built.openings, sun, limits, day.streakGain);
  const pos = patchMesh.geometry.attributes.position;
  const col = patchMesh.geometry.attributes.color;
  const color = new THREE.Color(day.streak);
  for (let i = 0; i < quads.length; i++) {
    const quad = quads[i];
    for (let k = 0; k < 4; k++) {
      const vi = i * 4 + k;
      if (!quad) {
        pos.setXYZ(vi, 0, 0, 0);
        col.setXYZW(vi, 0, 0, 0, 0);
        continue;
      }
      pos.setXYZ(vi, quad.pts[k][0], 0.045, quad.pts[k][1]);
      col.setXYZW(vi, color.r, color.g, color.b, k < 2 ? quad.near : quad.far);
    }
  }
  pos.needsUpdate = true;
  col.needsUpdate = true;
}

function fillCityShadows(blocks) {
  const boxes = sunShared.city.value;
  const heights = sunShared.cityH.value;
  const n = Math.min(blocks ? blocks.length : 0, boxes.length);
  for (let i = 0; i < boxes.length; i++) {
    if (i < n) {
      const block = blocks[i];
      boxes[i].set(block.minX, block.maxX, block.minZ, block.maxZ);
      heights[i] = block.top;
    } else {
      boxes[i].set(0, 0, 0, 0);
      heights[i] = 0;
    }
  }
}

function castBlockers() {
  const list = [];
  if (built && built.shell) {
    const shell = built.shell;
    list.push({ minX: shell.minX, maxX: shell.maxX, minZ: shell.minZ, maxZ: shell.maxZ, top: shell.top });
  }
  const blocks = horizon && horizon.blocks;
  if (blocks) {
    for (let i = 0; i < blocks.length; i++) list.push(blocks[i]);
  }
  return list;
}

// 观景台悬在厅门外，夜晚会把整块楼板投成压在广场/露台正中的巨大暗椭圆，
// 既不合夜间安静的月光，也吞掉门外本来就弱的厅灯余光；按需求夜晚整栋不投它。
// 院树和绿篱的月光影仍投；白天观景台照旧投影。
function placeShapeShadows(sun, day) {
  if (!shapeMat || !built) return;
  const deck = day && day.id === "night" ? [] : deckShadowPolys(built.lobes, sun);
  const polys = yardShadowPolys(built.yard, sun, castBlockers()).concat(deck);
  const next = shapeShadowMesh(polys, shapeMat);
  if (shapeMesh) {
    scene.remove(shapeMesh);
    shapeMesh.geometry.dispose();
  }
  shapeMesh = next;
  if (shapeMesh) {
    if (parkFresh) parkFresh(shapeMesh);
    else scene.add(shapeMesh);
  }
}

function applyDay(day) {
  const sun = sunVector(day);
  sunShared.dir.value.set(sun.x, sun.y, sun.z);
  sunShared.tint.value.set(day.tint);
  sunShared.doorTint.value.set(day.sun);
  sunShared.doorLevel.value = day.doorGain;
  sunShared.doorSpillTint.value.set(day.doorSpillTint || 0x000000);
  sunShared.doorSpillLevel.value = day.doorSpill || 0;
  // 馆内只吃天花灯。室外的墙和地面仍跟这一时辰的太阳；门口进厅的自然光单算。
  sunRoles.room.tint.value.set(day.tint);
  sunRoles.glass.tint.value.set(day.tint);
  sunShared.shade.value = day.shade;
  sunRoles.ground.fill.value = day.fillGround;
  sunRoles.ground.gain.value = day.gainGround;
  sunRoles.open.fill.value = day.fillOpen;
  sunRoles.open.gain.value = day.gainOpen;
  sunRoles.room.fill.value = day.fillRoom;
  sunRoles.room.gain.value = day.gainRoom;
  sunRoles.glass.fill.value = day.fillGlass;
  sunRoles.glass.gain.value = day.gainGlass;
  const skyline = new THREE.Color(day.horizon);
  scene.background.copy(skyline);
  scene.fog.color.copy(skyline);
  renderer.setClearColor(skyline);
  document.body.style.background = skyline.getStyle();
  document.body.classList.toggle("dark-sky", day.id === "night");
  dayIsNight = day.id === "night";
  paintSky(day);
  sunMesh.material.color.set(day.sun);
  sunMesh.position.set(sun.x, sun.y, sun.z).multiplyScalar(SUN_FAR);
  sunMesh.scale.setScalar(day.disc);
  setFacadeSignNight(day.id === "night" || day.id === "dusk");
  if (nightCeilMat) nightCeilMat.color.setHex(0x2c2c31);
  if (nightCeilPlateMat) nightCeilPlateMat.color.setHex(0x2c2c31);
  if (nightBeamMat) nightBeamMat.color.setHex(0x1c1c20);
  if (shapeMat) shapeMat.opacity = shapeShadowOpacity(day, sun);
  placeShapeShadows(sun, day);
  if (horizon && horizon.glow) horizon.glow.color.set(WINDOW_GLOW[day.id] || WINDOW_GLOW.noon);
  // 门口光斑是室外太阳投进来的。馆内改由天花灯照，地面不再铺这条亮带。
  writePatches({ streak: 0x000000, streakGain: 0 }, sun);
  if (bodyRoom) {
    bodyLight.outsideShadow = shapeShadowOpacity(day, sun);
    setBodyLight(sun, bodyRoom, bodyLight);
  }
}

function captureView() {
  return {
    px, py, pz,
    pos: camera.position.clone(),
    rot: camera.rotation.clone(),
  };
}

function restoreView(saved) {
  px = saved.px;
  py = saved.py;
  pz = saved.pz;
  camera.position.copy(saved.pos);
  camera.rotation.copy(saved.rot);
  camera.updateMatrixWorld();
}

/* ------------------------------------------------------------ 上次站的位置 */
// 关页前站的地方记在本机。下次开机直接落在那里，不用再从广场走一遍。
// 布局改过、原来站的地方进了墙里或脚下没了楼板，就退回出生点。

function readSavedPose() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(POSE_KEY) || "null");
  } catch {
    return null;
  }
  if (!saved || typeof saved !== "object") return null;
  const x = Number(saved.x);
  const y = Number(saved.y);
  const z = Number(saved.z);
  const yaw = Number(saved.yaw);
  const pitch = Number(saved.pitch);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
  if (!Number.isFinite(yaw) || !Number.isFinite(pitch)) return null;
  return { x, y, z, yaw, pitch };
}

// 存档里那个点还站不站得住：脚下有楼板、人不在墙里。站不住就整份作废。
function applySavedPose() {
  if (!built) return false;
  const saved = readSavedPose();
  if (!saved) return false;
  if (saved.y < -0.5 || saved.y > built.floors * STORY + 0.5) return false;
  // 和 settleFeet 一样拿脚底去问楼板：差出一掌宽就是楼层变了或站在半空。
  const support = groundAt(saved.x, saved.z, saved.y, built.floors, built.walls);
  if (support == null || Math.abs(support - saved.y) > 0.45) return false;
  if (blocked(saved.x, saved.z, PLAYER_RADIUS, built.walls, support)) return false;
  px = saved.x;
  pz = saved.z;
  py = support;
  const pitch = Math.min(PITCH_MAX, Math.max(-PITCH_MAX, saved.pitch));
  camera.position.set(px, py + EYE, pz);
  camera.rotation.set(pitch, saved.yaw, 0);
  camera.updateMatrixWorld();
  return true;
}

// 关页、切到后台时记一次。电梯轿厢、座位动画、跳在半空、飞行段落里都不记：
// 那些地方跨层或悬空，回来站不住，宁可留住上一次踩在地上的位置。
function savePose() {
  if (!built || !playerShown) return;
  if (arrivalRun || openingNow()) return;
  if (seatBusy() || airborne) return;
  if (lift && inLiftCar(px, pz)) return;
  try {
    localStorage.setItem(POSE_KEY, JSON.stringify({
      x: px,
      y: py,
      z: pz,
      yaw: camera.rotation.y,
      pitch: camera.rotation.x,
    }));
  } catch {
    /* 记不住就这次先不记。 */
  }
}

function openingDay() {
  return findDay("noon");
}

// 南立面远景。e 从 0 到 1，摄像机沿广场外由西向东横移，始终看着楼。
// 站得远一点：整个楼体连同门前那段广场一起看全（开始页左边一片面板，剩下这半幅要够宽）。
const VISTA_BACK = 104;
function placeApproach(e) {
  const shell = built.shell;
  const lookY = Math.max(8, Math.min(shell.top * 0.46, 40));
  const y = Math.max(10, Math.min(lookY * 0.62, 26));
  const z = shell.maxZ + VISTA_BACK;
  const x = -34 + 68 * e;
  camera.position.set(x, y, z);
  camera.lookAt(0, lookY * 0.92, shell.maxZ - 6);
  camera.updateMatrixWorld();
}

function advanceVista(t) {
  if (!vistaStamp) {
    vistaStamp = t;
    if (!vistaNow) vistaNow = t;
    return vistaNow;
  }
  let dt = t - vistaStamp;
  vistaStamp = t;
  if (!(dt > 0)) dt = 0;
  // 某一帧被布置堵住时，只停在原地，不按墙上的时钟往前跳。
  if (dt > VISTA_STEP) dt = VISTA_STEP;
  vistaNow += dt;
  return vistaNow;
}

function vistaE(now) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return 0.5;
  const elapsed = Math.max(0, now - vistaT0);
  const leg = Math.floor(elapsed / VISTA_LEG);
  const u = (elapsed % VISTA_LEG) / VISTA_LEG;
  const eased = 0.5 - 0.5 * Math.cos(Math.PI * u);
  return leg % 2 === 0 ? eased : 1 - eased;
}

function easeOutArrive(u) {
  const t = u < 0 ? 0 : u > 1 ? 1 : u;
  const inv = 1 - t;
  return 1 - inv * inv;
}

// 「直达放映厅」那一路的速度曲线：两头各用 22% 的时间加减速，中间匀速，不冲。
// 匀速段速度取 1/(1-a)，三段面积加起来正好是 1，所以终点仍是 u=1。
const EASE_FLY_EDGE = 0.22;
function easeFly(u) {
  const t = u < 0 ? 0 : u > 1 ? 1 : u;
  const a = EASE_FLY_EDGE;
  const v = 1 / (1 - a);
  if (t < a) return (v * t * t) / (2 * a);
  if (t <= 1 - a) return (v * a) / 2 + v * (t - a);
  const left = 1 - t;
  return 1 - (v * left * left) / (2 * a);
}

function advanceArrival(t) {
  if (!arrivalStamp) {
    arrivalStamp = t;
    if (!arrivalNow) arrivalNow = t;
    return arrivalNow;
  }
  let dt = t - arrivalStamp;
  arrivalStamp = t;
  if (!(dt > 0)) dt = 0;
  // 某一帧被室内网格堵住时，只停在半路，不按墙上的时钟甩到出生点。
  if (dt > ARRIVE_STEP) dt = ARRIVE_STEP;
  arrivalNow += dt;
  return arrivalNow;
}

function placeArrival(e) {
  camera.position.lerpVectors(arrivalFromPos, arrivalToPos, e);
  camera.quaternion.slerpQuaternions(arrivalFromQuat, arrivalToQuat, e);
  camera.updateMatrixWorld();
}

function paintOpening() {
  const day = openingDay();
  const sun = sunVector(day);
  if (sunShared) {
    sunShared.dir.value.set(sun.x, sun.y, sun.z);
    sunShared.tint.value.set(day.tint);
    sunShared.doorTint.value.set(day.sun);
    sunShared.doorLevel.value = day.doorGain;
    sunShared.doorSpillTint.value.set(day.doorSpillTint || 0x000000);
    sunShared.doorSpillLevel.value = day.doorSpill || 0;
    sunShared.shade.value = day.shade;
  }
  if (sunRoles) {
    sunRoles.room.tint.value.set(day.tint);
    sunRoles.glass.tint.value.set(day.tint);
    sunRoles.ground.fill.value = day.fillGround;
    sunRoles.ground.gain.value = day.gainGround;
    sunRoles.open.fill.value = day.fillOpen;
    sunRoles.open.gain.value = day.gainOpen;
    sunRoles.room.fill.value = day.fillRoom;
    sunRoles.room.gain.value = day.gainRoom;
    sunRoles.glass.fill.value = day.fillGlass;
    sunRoles.glass.gain.value = day.gainGlass;
  }
  const skyline = new THREE.Color(day.horizon);
  scene.background.copy(skyline);
  scene.fog.color.copy(skyline);
  renderer.setClearColor(skyline);
  document.body.style.background = skyline.getStyle();
  document.body.classList.remove("dark-sky");
  dayIsNight = false;
  if (skyMesh) paintSky(day);
  if (sunMesh) {
    sunMesh.material.color.set(day.sun);
    sunMesh.position.set(sun.x, sun.y, sun.z).multiplyScalar(SUN_FAR);
    sunMesh.scale.setScalar(day.disc);
  }
  setFacadeSignNight(false);
  if (horizon && horizon.glow) horizon.glow.color.set(WINDOW_GLOW.noon);
}

function drawVista(t) {
  const now = advanceVista(t);
  if (!vistaT0) vistaT0 = now;
  placeApproach(vistaE(now));
  if (horizon) horizon.drift(now);
  if (beacons) beacons.group.visible = false;
  try { renderer.render(scene, camera); } catch { /* 这一帧画失败就等下一帧。 */ }
}

function vistaFrame(t) {
  if (!vistaRun) return;
  drawVista(t || performance.now());
  if (vistaRun) requestAnimationFrame(vistaFrame);
}

function showVistaStill() {
  paintOpening();
  placeApproach(0);
  renderer.setRenderTarget(null);
  try { renderer.render(scene, camera); } catch { /* 远景第一帧失败也继续。 */ }
}

function startVista() {
  if (vistaRun) return;
  if (!vistaBegun) {
    vistaBegun = true;
    vistaNow = 0;
    vistaStamp = 0;
    vistaT0 = 0;
    paintOpening();
  } else {
    vistaStamp = 0;
  }
  renderer.setRenderTarget(null);
  vistaRun = true;
  vistaFrame(performance.now());
}

function stopVista() {
  vistaRun = false;
  vistaStamp = 0;
}

function nextFrame() {
  return new Promise((resolve) => requestAnimationFrame(resolve));
}

async function shown() {
  // 远景还没开时也要让出一帧，否则布置会在第一次开镜之前把主线程占死。
  if (!vistaRun && !paceBoot) return;
  await nextFrame();
}

async function bootMark(value) {
  setLoadProgress(value);
  await shown();
}

// 一批做完就让一帧。单批不超过大约 6 毫秒，镜头才不会一顿一顿。
async function paceRanges(total, visit, markFrom, markTo) {
  if (!total) {
    setLoadProgress(markTo);
    await shown();
    return;
  }
  let i = 0;
  while (i < total) {
    const t0 = performance.now();
    const from = i;
    let n = 0;
    while (i < total && (n < 16 || performance.now() - t0 < 6)) {
      i += 1;
      n += 1;
    }
    visit(from, i);
    loadSpan(markFrom, markTo, i, total);
    await shown();
  }
}

const warmedKeys = new Set();

function freshMeshes() {
  const list = [];
  scene.traverse((obj) => {
    if (!(obj.isMesh || obj.isPoints || obj.isLine || obj.isSprite)) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const keys = [];
    for (let m = 0; m < mats.length; m++) {
      const mat = mats[m];
      if (!mat) continue;
      const key = mat.uuid + ":" + (obj.isInstancedMesh ? "i" : "o");
      if (!warmedKeys.has(key)) keys.push(key);
    }
    if (!keys.length) return;
    for (let k = 0; k < keys.length; k++) warmedKeys.add(keys[k]);
    list.push(obj);
  });
  return list;
}

// 一次只编一个网格的着色器。整场景 compile() 会在主线程里同步链接全部程序，
// 没有并行编译扩展时会停很久，偶发就再也不回到昵称卡片。
async function warmFresh(markFrom, markTo, intoView) {
  const list = freshMeshes();
  // 楼先于天空。第一帧就能看见外立面，清屏天色只留到这一下之前。
  if (intoView) list.sort((a, b) => (b.renderOrder || 0) - (a.renderOrder || 0));
  if (intoView) {
    for (let i = 0; i < list.length; i++) list[i].visible = false;
  }
  if (!list.length) {
    setLoadProgress(markTo);
    if (intoView && !vistaRun) showVistaStill();
    await shown();
    return;
  }
  const probe = new THREE.Scene();
  if (scene.fog) probe.fog = scene.fog;
  const prevTarget = renderer.getRenderTarget();
  const viewSize = new THREE.Vector2();
  // setViewport 收的是 CSS 像素，渲染时 three 自己再乘 pixelRatio。
  // 这里取 getDrawingBufferSize 会把位图尺寸再存进视口，等于乘两次 pixelRatio：
  // 画面整体放大 1.25 倍、往左下角贴，准星和射线还在正中，手机上就成了「热点偏下偏左」。
  renderer.getSize(viewSize);
  try {
    for (let i = 0; i < list.length; i++) {
      const obj = list[i];
      const parent = obj.parent;
      const index = parent ? parent.children.indexOf(obj) : -1;
      const vis = obj.visible;
      const culled = obj.frustumCulled;
      if (parent) parent.remove(obj);
      probe.add(obj);
      obj.visible = true;
      obj.frustumCulled = false;
      // 画到屏幕左下角一个像素，着色器才和远景是同一份。整幅清掉的话，加载画面会闪一下。
      renderer.setRenderTarget(null);
      renderer.setScissorTest(true);
      renderer.setScissor(0, 0, 1, 1);
      renderer.setViewport(0, 0, 1, 1);
      try { renderer.render(probe, camera); }
      catch { /* 这一支编不过也继续。 */ }
      finally {
        renderer.setScissorTest(false);
        renderer.setViewport(0, 0, viewSize.x, viewSize.y);
        renderer.setRenderTarget(prevTarget);
      }
      probe.remove(obj);
      obj.visible = vis;
      obj.frustumCulled = culled;
      if (parent) {
        const kids = parent.children;
        const at = index >= 0 && index <= kids.length ? index : kids.length;
        kids.splice(at, 0, obj);
        obj.parent = parent;
      }
      if (intoView) {
        obj.visible = true;
        // 远景还没开时，编完一个就整幅画出来。进度条后面先是楼，不是空天。
        if (!vistaRun) showVistaStill();
      }
      loadSpan(markFrom, markTo, i + 1, list.length);
      await shown();
    }
  } finally {
    if (intoView) {
      for (let i = 0; i < list.length; i++) list[i].visible = true;
    }
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, viewSize.x, viewSize.y);
    renderer.setRenderTarget(prevTarget);
  }
}

// 整馆着色器一起提交。支持并行编译时主线程只轮询，不在每一次绘制里等着编完。
async function warmScene(markFrom, markTo) {
  const gl = renderer.getContext();
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  if (!parallel) {
    await warmFresh(markFrom, markTo, false);
    return;
  }
  let finished = false;
  let failed = false;
  try {
    renderer.compileAsync(scene, camera).then(() => {
      finished = true;
    }, () => {
      failed = true;
    });
  } catch {
    failed = true;
  }
  const started = performance.now();
  while (!finished && !failed && performance.now() - started < 12000) {
    const u = Math.min(0.98, (performance.now() - started) / 2000);
    loadSpan(markFrom, markTo, u, 1);
    await nextFrame();
  }
  if (!finished) await warmFresh(markFrom, markTo, false);
  setLoadProgress(markTo);
}

function knownVisitor() {
  return hasEnteredName() || params.has("noname") || nameCommitted;
}

function refreshLiftNames() {
  const list = document.getElementById("lift-list");
  if (!list || !built) return;
  const buttons = list.children;
  for (let i = 0; i < buttons.length; i++) {
    const button = buttons[i];
    if (!button.dataset || button.dataset.floor == null || button.dataset.floor === "") continue;
    const f = Number(button.dataset.floor);
    const names = built.floorNames[f];
    button.textContent = liftFloorLabel(names, f, hangSort, built.floorSpans && built.floorSpans[f]);
  }
  alignLiftFloorLabels();
}

function rehangFrames() {
  // 画框要进馆后才挂上。这时改排序就先记下，挂完再排，不整页重来。
  if (!built || !sites || !mats) return;
  const ordered = hangOrder(sites, hangArrange, hangSort);
  if (!ordered || ordered.chosen.length !== built.frames.length) {
    location.reload();
    return;
  }
  for (let i = 0; i < ordered.chosen.length; i++) built.frames[i].siteIndex = ordered.chosen[i];
  built.hangCat = ordered.hangCat;
  retitleFloors(built, hangSort, sites);
  if (!panel.hidden) closePanel(false);
  if (hoverIndex >= 0) setHover(-1);
  refreshLiftNames();
  // 换排序时重画本层：先把途中提前亮出的新层收起来，回到只剩主层，免得旧槽纹理被重画时还挂在 incoming 上。
  if (frameFloors && frameFloorShown !== null) showFrameFloor(frameFloorShown);
  atlasReady.clear();
  prefetchFloor = -2;
  floorLoaded = -2;
  pictureAim = -1;
  revealFloor = -1;
  // 图集按旧顺序画在这一层。pictureFloor 还指着本层时，startBuild 会当成正在画而直接跳过。
  pictureFloor = -2;
  pictureDefer = null;
  place.textContent = "";
  trackPictures();
}

async function buildScene(data, arrange) {
  paceBoot = true;
  sites = data.sites;
  hangArrange = arrange;
  hangSort = readSortMode();
  const hangAtBoot = hangSort;
  await bootMark(LOAD_ARRANGE);
  built = buildMuseum(sites, hangArrange, hangSort);
  resetPose();
  // 调试机位优先；否则接上次站的地方。接上了，下面的 entryView 就是回来的落点。
  resumePose = directPose ? false : applySavedPose();
  if (params.has("preview") && built.frames.length) {
    const frame = built.frames[Math.min(24, built.frames.length - 1)];
    px = frame.x;
    pz = frame.z + frame.nz * 4.8;
    py = frame.y - EYE;
    camera.position.set(px, py + EYE, pz);
    camera.lookAt(frame.x, frame.y, frame.z);
  }
  if (params.has("x")) px = Number(params.get("x"));
  if (params.has("z")) pz = Number(params.get("z"));
  if (params.has("y")) py = Number(params.get("y"));
  if (params.has("x") || params.has("z") || params.has("y")) camera.position.set(px, py + EYE, pz);
  if (params.has("yaw")) {
    camera.rotation.y = Number(params.get("yaw")) * Math.PI / 180;
    camera.rotation.x = Number(params.get("pitch") || 0) * Math.PI / 180;
  }
  entryView = captureView();
  await bootMark(0.2);
  const lamps = lampTexture(built.cones.concat(built.leds, built.sconces, (built.art && built.art.foots) || []));
  // 普通展厅地面石纹：离线烘焙的 1024²（4 m × 4 m，16 块 1 m 砖），整馆只用这一张。
  // 贴图保存的是显示域反照率，所以必须 NoColorSpace 原样读入；着色器最后再乘灯并转线性。
  // 三线性 mipmap 负责远处石纹的平滑收细，各向异性过滤按档位收一点，低配不多吃采样。
  const galleryStone = await new THREE.TextureLoader().loadAsync("textures/gallery-stone-1024.png");
  galleryStone.colorSpace = THREE.NoColorSpace;
  galleryStone.wrapS = THREE.RepeatWrapping;
  galleryStone.wrapT = THREE.RepeatWrapping;
  galleryStone.magFilter = THREE.LinearFilter;
  galleryStone.minFilter = THREE.LinearMipmapLinearFilter;
  galleryStone.generateMipmaps = true;
  galleryStone.anisotropy = Math.min(quality.resolved === "high" ? 8 : 4, renderer.capabilities.getMaxAnisotropy());
  bodyRoom = {
    minX: Math.min(built.interior.minX, LIFT.xRear) - 0.35,
    maxX: built.interior.maxX + 0.25,
    minZ: built.interior.minZ - 0.2,
    maxZ: built.interior.maxZ + 0.7,
    maxY: 1e9,
  };
  sunShared = {
    dir: { value: new THREE.Vector3(0, 1, 0) },
    tint: { value: new THREE.Color(0xffffff) },
    // 每层厅门进厅的自然光：颜色跟当日太阳，强度跟 doorGain，由 applyDay / paintOpening 写入；
    // doorFloors 是实际有南侧自动门的室内楼层数（含一楼，顶冠装饰层不在内）。
    doorTint: { value: new THREE.Color(0x000000) },
    doorLevel: { value: 0 },
    // 门外朝上地面的厅灯余晖：颜色和强度跟当日时辰，由 applyDay / paintOpening 写入；日间关闭。
    doorSpillTint: { value: new THREE.Color(0x000000) },
    doorSpillLevel: { value: 0 },
    doorFloors: { value: built.floors },
    block: { value: new THREE.Vector4() },
    roof: { value: 6.5 },
    city: { value: Array.from({ length: CITY_SHADOW_MAX }, () => new THREE.Vector4()) },
    cityH: { value: new Float32Array(CITY_SHADOW_MAX) },
    shade: { value: 0.42 },
    slab: { value: new THREE.Vector4() },
    slabY: { value: 0 },
    lamps: { value: lamps.tex },
    lampInv: { value: new THREE.Vector2(1 / lamps.cols, 1 / lamps.floors) },
    story: { value: STORY },
    lampTint: { value: new THREE.Color(0xfff4e4) },
    roomBox: { value: new THREE.Vector4(bodyRoom.minX, bodyRoom.maxX, bodyRoom.minZ, bodyRoom.maxZ) },
    artBox: { value: new THREE.Vector4(1, -1, 0, 0) },
    artY: { value: new THREE.Vector2(0, -1) },
    artSeam: { value: new THREE.Vector4(1e3, -1e3, 1e3, -1e3) },
    artFill: { value: 0.12 },
    // 大屏画面在厅里那点反光。没播的时候是零。
    screenPos: { value: new THREE.Vector3() },
    screenN: { value: new THREE.Vector3(0, 0, 1) },
    // 幕布半宽半高：侧墙和天棚要靠它夹出幕布矩形上离自己最近的那一点。
    screenHalf: { value: new THREE.Vector2() },
    screenGlow: { value: new THREE.Color(0x000000) },
    // 普通展厅新光层的最高世界高度：放映厅（最高一层）整层保留原有材质与灯效。
    galleryTop: { value: (built.art && Number.isFinite(built.art.floor) ? built.art.floor : built.floors - 1) * STORY },
    // 普通地台的石材反照率（离线烘焙，见 tools/bake-gallery-stone.py）；只有 gallery="floor" 的着色器用它。
    stoneMap: { value: galleryStone },
  };
  if (built.art && built.art.lit) {
    const box = built.art.lit;
    sunShared.artBox.value.set(box.minX, box.maxX, box.minZ, box.maxZ);
    sunShared.artY.value.set(box.minY, box.maxY);
    // 人物脚边的软影跟着人进厅：进盒才换成厅内更轻的接触影，并随场灯暗下去。
    bodyLight.hall = { minX: box.minX, maxX: box.maxX, minZ: box.minZ, maxZ: box.maxZ, minY: box.minY, maxY: box.maxY };
  }
  if (built.art && built.art.inner) {
    const face = built.art.inner;
    sunShared.artSeam.value.set(face.x0, face.x1, face.z0, face.z1);
  }
  const role = () => ({ fill: { value: 1 }, gain: { value: 0 }, cast: { value: 0 }, lamps: { value: 0 } });
  const artRole = (fill, mode) => {
    const row = role();
    row.lamps.value = mode == null ? 3 : mode;
    row.footFill = { value: fill };
    return row;
  };
  sunRoles = {
    // 天棚那块平板：只吃幕布反光，灯一盏不吃（footFill 给满，免得被当成厅里的脚灯面压暗）。
    ceiling: Object.assign(role(), { footFill: { value: 1 } }),
    ground: role(),
    open: role(),
    room: role(),
    glass: role(),
    body: role(),
    artWall: artRole(0.42),
    artCurtain: artRole(0.32),
  };
  sunRoles.room.tint = { value: new THREE.Color(0xfff4e4) };
  sunRoles.glass.tint = { value: new THREE.Color(0xffffff) };
  sunRoles.body.fill = sunRoles.open.fill;
  sunRoles.body.gain = sunRoles.open.gain;
  sunRoles.room.lamps.value = 1;
  sunRoles.glass.lamps.value = 2;
  sunRoles.body.lamps.value = 2;
  sunRoles.ground.cast.value = 1;
  // 只有地面吃厅门外的厅灯余晖；墙面、壳体和天棚虽然共用这套光，但各自 role 不吃。
  sunRoles.ground.spill = { value: 1 };
  const roofs = built.dress.filter((item) => item.kind === "roof");
  const roof = roofs.find((item) => item.shadowOnly) || roofs[0];
  const shell = built.shell;
  sunShared.block.value.set(shell.minX, shell.maxX, shell.minZ, shell.maxZ);
  sunShared.roof.value = shell.top;
  sunShared.slab.value.set(roof.minX, roof.maxX, roof.minZ, roof.maxZ);
  sunShared.slabY.value = roof.maxY;
  bodyRoom.maxY = sunShared.roof.value - 1;

  const skyGeo = new THREE.SphereGeometry(SKY_R, 20, 12);
  skyGeo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(skyGeo.attributes.position.count * 3), 3));
  skyMesh = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
  }));
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -2;
  sunMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), new THREE.MeshBasicMaterial({ fog: false, depthWrite: false }));
  sunMesh.frustumCulled = false;
  sunMesh.renderOrder = -1;
  scene.add(skyMesh, sunMesh);
  await bootMark(LOAD_LAYOUT);

  const stoneColor = 0xe5e0d6;
  const stoneMat = lit(stoneColor, "open");
  // 白墙和墙框只用原有的多楼层灯具衰减：浅灰白底能保留自身的冷暖，展墙与楼梯井连续墙
  // 也不会被额外的按层渐变切开。地面、天棚的新光层在下面各自的材质上显式挂 gallery。
  const whiteMat = lit(0xf7f5f2, "room");
  const curbMat = lit(0xc8c4bb, "open");
  // 全馆共用一块地面（`floorAndCeiling` 那一张大平原）。放映厅熄灯时只压厅里那一片，
  // 所以这只 uniform 挂在面上、由着色器按厅的盒子判断，不按材质整体改色。
  // 另外单独给 `screenK`：幕布反光是在压暗之后才加的，只压底色的话，幕布正下方那摊还是亮的。
  // 地面、观影台、扶手栏杆共用这一只系数，坐下熄灯时压到 0.012；反光本身跟着 `screenGlow` 走，停映就归零。
  const hallFloorDim = { value: 1 };
  // 这只系数只认"满亮给多少"，恒等于 0.08，别再写成 0.08 + 0.92*(1-house)。
  // 反光量 `screenGlow` 已经按放映 `play` 起落了，这里再乘一个 (1-house)，两层乘出来
  // 在半亮处会鼓出一个包（反光那一项在 0.5 级约是尽头的 3.7 倍）：东西侧墙熄灯时先亮一下再暗，
  // 亮回时也先亮一下才落回，用户报的就是这个。两头的取值不变，满亮处仍是 0.08。
  const SCREEN_WASH = 0.08;
  const screenWash = { value: SCREEN_WASH };
  // 东西侧墙和天棚吃的是同一盏灯的另外两小份（着色器里分别按 ±x 法线、朝下法线认面）。
  // 墙 0.6、天棚 0.24，是照"比地面明显小一截、靠幕布那头还能看出点梯度"量出来的：
  // 靠幕布这头墙约比地面暗三分之二，门厅那头只剩一成多；天棚从同一排再起亮，
  // 峰值跟墙相近，往里退得更快。
  const SCREEN_WALL = 0.6;
  const SCREEN_LID = 0.24;
  // 四只音箱只吃半份：它们离幕布那道边才七米，又是四只大平箱，满份时朝厅心那一面
  // 比旁边的墙还亮，在暗厅里先跳出来的就是这四个方块。0.5 是把 `screenK` 整份减半，
  // 地面 wash 和 `screenSide` 那一份同比往下走，「朝厅心亮、背面暗」的形状不变。
  const SPEAKER_WASH = 0.5;
  // 墙根脚灯（灯壳 + 灯罩）那份幕布反光：跟墙面/地面同一份（1 倍）。
  // 灯壳离地半米，朝厅心那面吃的是脚下地面反上来的光，不是墙面那份掠射擦光；
  // 它比旁边的墙面亮一档，是因为同时吃到地面那份 screenBase 和侧墙那份 screenSide。
  // 实测（熄灯放片，灯罩上半个面 0–255）：不接 7/8/10；1 倍 15/16/17；1.6 倍 20/21/23；2.5 倍 26/27/29。
  // 同帧参照：墙面 6、灯前地面 14。1 倍正好跟灯前地面同档，2.5 倍快到地面两倍、像灯自己会亮，没留。
  const FOOT_WASH = 1;
  // 幕布反光跟光束同一口气，但整间厅的面积比一束光大，摆幅只给一半多点；
  // 要"看得出"就往上加，1 是跟光束同幅（容易像呼吸灯）。
  const SCREEN_PULSE = 0.55;
  const floorMat = lit(0xc5c8cc, "ground", null, { hallFloor: hallFloorDim, screenK: screenWash });
  // 深灰 0x3e4248 朝白走到一半是 0x9fa1a4。再往回收大约四分之一。
  const storyFloor = 0x86898d;
  const roomMat = lit(stoneColor, "room");
  const ceilMat = lit(0x2c2c31, "room");
  // ceilMat 只给外壳和旧路径；普通厅真实天棚是下面的 ceilPlateMat。
  nightCeilMat = ceilMat;
  // 全馆画框统一「洞石地层」（第215轮定稿，第216轮上线）：石体 + 黄铜铭牌，不再用统调暖灰边条。
  const frameKit = createTravertineMaterials(renderer, sunShared, sunRoles.room, renderer.capabilities.getMaxAnisotropy());
  const matMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  attachFramePicture(matMat, sunShared, sunRoles.room);
  // 第233轮：走楼梯换层途中给「新层」用的第二份画芯材质；与 matMat 同着色逻辑，只在过场时临时挂到新层组上。
  frameMatAlt = new THREE.MeshBasicMaterial({ color: 0xffffff });
  attachFramePicture(frameMatAlt, sunShared, sunRoles.room);
  const leafMat = lit(0x7f957c, "room");
  // 每层楼梯角的四款低面数植栽：顶点色自带盆、土、枝、叶，叶片用单三角双面呈现。
  const galleryPlantMat = lit(0xffffff, "room", { vertexColors: true, side: THREE.DoubleSide });
  const latticeMat = lit(0x7a4036, "open");
  const finMat = lit(0x5c3028, "open");
  const grooveMat = lit(0xd4cfc4, "open");
  const roofMat = lit(0xe7e2d8, "open");
  const beamMat = lit(0x1c1c20, "room");
  nightBeamMat = beamMat;
  const glassMat = lit(0xb5d0de, "glass", {
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  // 正门和电梯门都整扇留在墙槽里，材质不往镜头偏，否则会穿出盖住槽的墙皮。
  const doorGlass = lit(0xc5dde8, "glass", {
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const doorFrame = lit(0x4c5550, "room");
  // 体积散射的光锥：由 spotBeamMaterial 沿视线积分，走进光里仍看得见；不写深度、不加到阳光下。
  coneMat = spotBeamMaterial();
  discMat = new THREE.MeshBasicMaterial({
    color: 0xfff3e4,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const stone = wallMesh(built.stone, stoneMat);
  // 角柱只留常数项往镜头偏一点，斜率必须为 0：负斜率在掠射角和远处会把角柱外皮
  // 从放映厅墙缝里推出来，暗场时北墙与侧墙交角上就是一条白线。
  const cornerMat = lit(0xe5e0d6, "open", {
    polygonOffset: true,
    polygonOffsetFactor: 0,
    polygonOffsetUnits: -1,
  });
  const cornerMesh = wallMesh(built.corners, cornerMat);
  const bandMat = lit(0x7a4036, "open", {
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const bandMesh = boxMesh(built.bandCorners, bandMat);
  const curb = wallMesh(built.curb, curbMat);
  if (stone) scene.add(stone);
  if (cornerMesh) scene.add(cornerMesh);
  if (bandMesh) scene.add(bandMesh);
  if (curb) scene.add(curb);
  const level = floorAndCeiling(built.bounds, floorMat, ceilMat, null, roomMat);
  scene.add(level.floor);
  await bootMark(LOAD_SHELL);
  // 后补的楼先藏着。着色器等楼摆完一起编，不在这里逐个画进屏幕。
  const held = [];
  const hold = (obj) => {
    if (!obj) return;
    obj.traverse((child) => {
      if (child.isMesh || child.isPoints || child.isLine || child.isSprite) child.visible = false;
    });
    scene.add(obj);
    held.push(obj);
  };
  const plazaMark = 0xa8adb2;
  const pathMat = lit(plazaMark, "ground", {
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  horizon = horizonMeshes({
    grass: lit(0x6f8b58, "ground"),
    water: lit(0x5e93a6, "open"),
    path: pathMat,
    disc: lit(plazaMark, "ground", {
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
    plaster: lit(0xffffff, "open"),
    roof: lit(0xffffff, "open"),
    glass: lit(0x6d8494, "open"),
    glow: new THREE.MeshBasicMaterial({
      color: WINDOW_GLOW.noon,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    hill: lit(0xffffff, "open"),
    cloud: lit(0xf7f4ee, "open", { transparent: true, opacity: 0.78, depthWrite: false }),
  });
  fillCityShadows(horizon.blocks);
  hold(horizon.root);
  await bootMark(0.5);
  const yard = yardMeshes(
    built.yard,
    lit(0xffffff, "open", { vertexColors: true }),
    lit(0xffffff, "open", { vertexColors: true }),
    lit(0xffffff, "open", { vertexColors: true }),
    quality.resolved,
  );
  if (yard) hold(yard);
  const stepMat = lit(0xd9d0c4, "room");
  const railMat = lit(0x5e6764, "open");
  const woodMat = lit(0xa67c52, "room");
  const byKind = {
    lattice: latticeMat,
    fin: finMat,
    groove: grooveMat,
    roof: roofMat,
    beam: beamMat,
    glass: glassMat,
    step: stepMat,
    rail: railMat,
    wood: woodMat,
  };
  const kinds = ["lattice", "fin", "groove", "roof", "beam", "glass", "step", "rail", "wood"];
  for (let k = 0; k < kinds.length; k++) {
    const kind = kinds[k];
    const items = built.dress.filter((item) => item.kind === kind && !(kind === "roof" && item.shadowOnly));
    const mesh = kind === "glass" ? paneMesh(items, byKind[kind]) : boxMesh(items, byKind[kind]);
    if (mesh) {
      if (kind === "glass") mesh.renderOrder = 3;
      hold(mesh);
    }
    loadSpan(0.5, 0.56, k + 1, kinds.length);
    await shown();
  }
  // 楼板（也就是厅里走的那层地面）才是放映厅的地面；`floorMat` 是底下的灰色大平原。
  // 楼板全楼共用一套材质，所以压暗交给着色器按厅的盒子判断，只压放映厅这一片。
  // 只留常数偏移，别再乘深度斜率：楼板和墙根几乎平行视线的角度看过去，斜率项会把
  // 楼板往镜头这边推出一整像素，压到东墙墙皮上，墙根就多出一条发白的缝。常数偏移
  // 已经够压住同面的 z-fighting，不乘斜率就不会在墙根翻出来。
  // 普通厅的地台：保留原角色/真实灯具，由 gallery="floor" 在着色器里把朝上的
  // 普通展层地面换成一张离线烘焙的暖灰石纹（4 m × 4 m，16 块 1 m 砖）；放映厅在 uGalleryTop 之上走原路。
  // 厅外朝上的楼板面（各层观景台顶面、门口外半截门槛、外圈板沿）在 gallery="floor" 里
  // 改用室外 open 的 fill/gain 与当日 tint，只吃自然光；室内烘焙石纹、轿厢和室内灯照不受影响。
  const plateMat = lit(storyFloor, "room", {
    // 楼板不再做负多边形偏移。那 1 个深度单位会把地面顶到墙皮前，
    // 在北墙、东墙、西墙的墙根各压出一条比地面还亮的细白线（远看尤其明显）。
    // 楼板和墙皮本来就是相交的整块几何，不靠偏移也分得开。
  }, {
    hallFloor: hallFloorDim,
    screenK: screenWash,
    gallery: "floor",
    outdoorFill: sunRoles.open.fill,
    outdoorGain: sunRoles.open.gain,
  });
  // 普通厅的天棚：深炭灰底不变，只在靠墙/层间隔墙处叠一层克制的暖色漫反射光晕。
  const ceilPlateMat = lit(0x2c2c31, "room", {
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  }, { gallery: "ceiling" });
  nightCeilPlateMat = ceilPlateMat;
  // 楼板逐层挤出，避免十几层叠在同一帧里把进度条冻住。
  const storySlabs = new THREE.Group();
  const storyCeils = new THREE.Group();
  const plateCount = Math.max(built.floorPlates.length, built.ceilPlates.length);
  for (let p = 0; p < plateCount; p++) {
    if (p < built.floorPlates.length) {
      const slab = plateMesh([built.floorPlates[p]], plateMat);
      if (slab) storySlabs.add(slab);
    }
    if (p < built.ceilPlates.length) {
      const ceil = plateMesh([built.ceilPlates[p]], ceilPlateMat, plateMat);
      if (ceil) storyCeils.add(ceil);
    }
    if ((p + 1) % 4 === 0) await shown();
  }
  if (storySlabs.children.length) hold(storySlabs);
  if (storyCeils.children.length) hold(storyCeils);
  // 电梯旁整套圆桌椅：洞石/胡桃木/黄铜/植鞣革/炻器沿用效果图的程序化贴图，
  // 花与花托沿用效果图的色板和顶点明暗；经馆内 lit() 吃每层真实灯光。
  const lobbyTex = createLobbySetTextures({ anisotropy: renderer.capabilities.getMaxAnisotropy() });
  const lobbyMat = (color, map, extra) => lit(color, "room", Object.assign({ map }, extra || {}));
  const lobbyFlowers = {};
  for (const f of FLOWER_COLORS) {
    lobbyFlowers[`petal-${f.id}`] = lobbyMat(new THREE.Color(f.hex), null, { vertexColors: true, side: THREE.DoubleSide });
  }
  const props = lobbyPropMeshes(built.extinguishers, built.tables, Object.assign(lobbyFlowers, {
    red: lit(0xc52828, "room"),
    metal: lit(0x2a2c2e, "room"),
    label: lit(0xf3f0ea, "room"),
    travertine: lobbyMat(0xf4eee3, lobbyTex.travertine),
    walnut: lobbyMat(0xf1e6dc, lobbyTex.walnut),
    "walnut-shell": lobbyMat(0xffffff, lobbyTex.walnut),
    "walnut-leg": lobbyMat(0xf6ede4, lobbyTex.walnut),
    brass: lobbyMat(0xfff1d6, lobbyTex.brass),
    leather: lobbyMat(0xe6d2c2, lobbyTex.leather),
    ceramic: lobbyMat(0xfffaf0, lobbyTex.ceramic, { side: THREE.DoubleSide }),
    stem: lobbyMat(0x6f8060, null, { side: THREE.DoubleSide }),
    calyx: lobbyMat(0x4f7a4d, null, { side: THREE.DoubleSide }),
    leaf: lobbyMat(0x6f8262, null, { vertexColors: true, side: THREE.DoubleSide }),
  }));
  if (props) hold(props);
  const deckShellMat = lit(stoneColor, "open", {
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const lobes = lobeMeshes(built.lobes, plateMat, deckShellMat);
  if (lobes) hold(lobes);
  const hands = handrailMesh(built.handrails, woodMat);
  if (hands) hold(hands);
  const labels = labelMeshes(built.signs);
  if (labels) hold(labels);
  const deckRail = deckRailMesh(built.lobes, glassMat, railMat);
  if (deckRail) hold(deckRail);
  doorOpen = new Array(built.floors).fill(0);
  liftOpen = new Array(built.floors).fill(0);
  doorHeld = new Array(built.floors).fill(false);
  doors = doorRig(doorGlass, doorFrame, built.floors);
  doors.update(doorOpen);
  hold(doors.root);
  lift = createLift(built.floors, STORY);
  liftDoors = liftRig(doorGlass, doorFrame, roomMat, ceilMat, built.floors, plateMat);
  liftDoors.update(liftOpen, 0);
  hold(liftDoors.root);
  fillLiftPad();
  if (params.has("car") && lift) {
    const level = Number(params.get("car"));
    if (Number.isFinite(level)) {
      lift.place(level);
      if (!params.has("y")) {
        py = lift.y;
        if (entryView) {
          entryView.py = py;
          entryView.pos.y = py + EYE;
        }
      }
    }
  }
  const inner = wallMesh(built.white.concat(built.liners), whiteMat);
  if (inner) hold(inner);
  // 厅内四面墙和门墙都用原来的深灰。门墙不再走大厅天花那一路，避免比东西北亮一截。
  // 放映厅这一套材质跟着场灯暗；门墙外皮另建一套同样的，免得门厅那面也跟着黑。
  const hallDim = { value: 1 };
  // 厅内墙皮已经埋进结构墙与内衬之间，不靠负 polygonOffset 盖住别的面。
  // 负偏移在低分辨率、无抗锯齿的仰视掠射角会把整面深灰墙往前推，穿过东、西外墙立面。
  const artWallMat = lit(0x2c2c31, "artWall", {}, { dim: hallDim, screenK: screenWash, screenBase: 0, screenSide: SCREEN_WALL });
  // 门厅这面的白皮整块埋在门墙盒子里，两者不共面，不需要 polygonOffset。
  // 原来跟着门墙写 -2：掠射角下这块端面被推到门墙前面，熄灯后门两侧各印
  // 出一条从门帘上沿到天棚的亮线。门墙自己的 -2 保留。
  const jambMat = lit(0x2c2c31, "artWall", {});
  const ceilInner = wallMesh(built.ceilWalls || [], jambMat);
  if (ceilInner) hold(ceilInner);
  // 幕布反光的色调：0xcfcfd7 是用户从冷到暖 10 段里挑的第 5 段，中性。
  // 换色调只动这一个 hex，10 段对照表见 `交接.md`。
  const screenGlowBase = new THREE.Color(0xcfcfd7);
  const screenBase = built.art ? new THREE.Color(built.art.screen.idle) : null;
  if (built.art) {
    // 音箱那五块材质专用的幕布反光系数：满份的一半，见上面 `SPEAKER_WASH`。
    const speakerWash = { value: SCREEN_WASH * SPEAKER_WASH };
    // 墙根脚灯专用：跟墙面/地面同一份（见上面 `FOOT_WASH`）。灯壳离地半米，正前方就是
    // 被幕布照亮的观影台，它吃的是脚下那圈地面反射回来的光，不是墙面上那份擦光。
    const footWash = { value: SCREEN_WASH * FOOT_WASH };
    // 厅内这块顶棚单独建一个材质：全楼共用的 ceilMat 不能跟着这一厅熄灯。
    const artCeilMat = lit(0x2c2c31, "room", null, { screenK: screenWash, screenBase: 0, screenLid: SCREEN_LID });
    const artRig = artHallMeshes(built.art, {
      // 墙和门帘内侧只吃脚灯。天花是深灰，不吃脚灯。门帘朝门厅的那一面仍走大厅的灯。
      walls: artWallMat,
      lid: artCeilMat,
      lips: artCeilMat,
      // 天棚那块平板原来自己建一块不吃灯、也不吃幕布反光的黑面，放片时一点光都收不到，
      // 所以墙根那圈退让在天棚上根本看不出来。给它同一块底色，只加天棚那一小份反光。
      ceiling: lit(0x0f0e0e, "ceiling", { fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, { screenK: screenWash, screenBase: 0, screenLid: SCREEN_LID }),
      curtain: lit(0xffffff, "room", { vertexColors: true }),
      curtainIn: lit(0xffffff, "artCurtain", { vertexColors: true }, { dim: hallDim }),
      screen: new THREE.MeshBasicMaterial({ color: built.art.screen.idle }),
      frame: new THREE.MeshBasicMaterial({ color: 0x2c2e34 }),
      // 音响原来是一片平涂死黑：放片时脚灯那几面墙、栏杆、沙发都被幕布擦亮，只有这四个
      // 方块一点光都不吃，看着像贴在厅角的黑剪影。改成跟沙发、栏杆同一路：吃幕布反光
      // （含北墙 0.06–0.5 米那道退让），也按 `hallDim` 跟着场灯暗。
      // 只挂 `screenK` 还不够：那是地面/观影台那一份（0.08），箱体离幕布那道边只有七米，
      // 朝厅心那一面跟东西侧墙是同一档光，所以再按侧墙的份量给一份 `screenSide`。
      // 认面靠 `step(0.6, abs(nrm.x))`：箱体、障板和压环朝厅心那一面 |nrm.x|≈0.79，落在这一档里。
      // 2026-11-24 第十四轮把一只盒子改成「箱体 + 障板 + 低音 + 高音」，拆出四个色阶：
      // 箱体最深、障板亮一档、压环最亮、锥盆最暗。它们吃的是同一份幕布反光，浅色吃得多
      // （`uScreenGlow` 那一项带 `2.2 * diffuseColor`），所以单元自己就有一圈明暗。
      // 网罩（grille）没了：单元直接露在外面，再盖一层平贴的深色板就看不出锥盆了。
      speaker: lit(0x141518, "artWall", null, { dim: hallDim, screenK: speakerWash, screenSide: SCREEN_WALL }),
      speakerBaffle: lit(0x23262b, "artWall", null, { dim: hallDim, screenK: speakerWash, screenSide: SCREEN_WALL }),
      speakerRim: lit(0x3a3e46, "artWall", null, { dim: hallDim, screenK: speakerWash, screenSide: SCREEN_WALL }),
      speakerCone: lit(0x0b0c0e, "artWall", null, { dim: hallDim, screenK: speakerWash, screenSide: SCREEN_WALL }),
      speakerCap: lit(0x2a2e35, "artWall", null, { dim: hallDim, screenK: speakerWash, screenSide: SCREEN_WALL }),
      // 墙根脚灯的灯壳（0x5e636a）和灯罩（0x32363c）原来是两块平涂：熄灯只在自己身上
      // 乘一个 6%，放片时幕布把两边的墙、栏杆、沙发都擦亮了，灯壳还是死的，看着像贴在
      // 墙上的剪影。改成跟墙面同一路：按 `hallDim` 跟着场灯暗（跟墙面同一个 0.05），
      // 也吃幕布反光。暖光和灯心还是光源，留在 fade 表里跟着场灯灭到零。
      // 用 `open` 这一路（fill 1、不吃灯）是为了亮灯时的底色跟原来一模一样，只多出「暗」
      // 和「幕布反光」这两层；`screenBase` 留默认的 1，四面的灯都吃得到一份底光，
      // 东西墙那四盏再按侧墙的份量加一份 `screenSide`。北墙那两盏贴着幕布那面墙，
      // 照旧被 `screenGap`（0.06–0.5 米退让）收掉，跟旁边的墙一致。
      footShell: lit(0x5e636a, "open", null, { dim: hallDim, screenK: footWash, screenSide: SCREEN_WALL }),
      footCap: lit(0x32363c, "open", null, { dim: hallDim, screenK: footWash, screenSide: SCREEN_WALL }),
      // 台身和台面（地毯）都吃幕布反光：从幕布那边看过去，一排排立面正是被幕布擦亮的地方。
      mass: lit(0x2a2c30, "artWall", null, { dim: hallDim, screenK: screenWash }),
      soffit: lit(0x32343a, "artWall", null, { dim: hallDim }),
      carpet: lit(0x2a2f40, "artWall", {
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }, { dim: hallDim, screenK: screenWash }),
      // 扶手栏杆（观影台的立柱 stand.posts 和横杆 stand.rails 都是这套）也吃幕布光，
      // 但它们细、面积小，不吃会像几根黑线插在亮起来的地毯上。
      rail: lit(0x5c6168, "artWall", null, { dim: hallDim, screenK: screenWash }),
      // 放映间两个洞的框：跟栏杆同一路光，颜色再暗一档（每通道约九成）。
      // 开演熄灯不归这里管，仍由 artBoothRig 的 fade 表把框压到 6%。
      boothRim: lit(0x53575e, "artWall", null, { screenK: screenWash }),
      // 沙发和小桌子也在幕布光里：皮面、坐垫、抱枕、桌面板、桌腿一起收这层光。
      leather: lit(0x5a2430, "artWall", null, { dim: hallDim, screenK: screenWash }),
      cushion: lit(0x743844, "artWall", null, { dim: hallDim, screenK: screenWash }),
      pillow: lit(0x8a5160, "artWall", null, { dim: hallDim, screenK: screenWash }),
      bronze: lit(0x1c1e22, "artWall", null, { dim: hallDim, screenK: screenWash }),
      stone: lit(0x8a8f96, "artWall", null, { dim: hallDim, screenK: screenWash }),
    });
    hold(artRig.root);
    artSky = artRig.sky;
    artCurtain = artRig.curtain || null;
    if (artCurtain) {
      artCurtain.updateWorldMatrix(true, false);
      artCurtainX = artCurtain.getWorldPosition(artCurtainAt).x;
    }
    const artScreen = built.art.screen;
    sunShared.screenPos.value.set(artScreen.x, artScreen.y, artScreen.z);
    sunShared.screenHalf.value.set(artScreen.w * 0.5, artScreen.h * 0.5);
    artHall = createArtHall(built.art, artRig.screen, {
      releaseLook,
      requestWalk,
      // 片源比例变了，投光口那束光跟着收到画面四角；幕布那块「洞」也收到同一个矩形。
      onPicture(rect) {
        if (artRig.light) artRig.light.setRect(rect.w, rect.h);
        if (artRig.hole) artRig.hole.scale.set(rect.w, rect.h, 1);
      },
      // 幕布露出来（播放、暂停留着那一帧）就开洞，收起来就补上。
      onMount(shown) {
        if (artRig.hole) artRig.hole.material.uniforms.uOn.value = shown ? 1 : 0;
      },
      // 两路各管各的：`house` 是场灯，只认坐下/站起；`play` 是放映，只认有没有画面。
      // 停映只收 play，场灯留在原地不动；坐下熄的只是场灯，放映口那点光不会跟着亮。
      onLevel(house, play) {
        hallDim.value = 0.05 + 0.95 * (1 - house);
        // 厅里那片地面比墙还暗：0xc5c8cc 本来就亮，压到 5% 也还是灰的，得压得更狠。
        hallFloorDim.value = 0.012 + 0.988 * (1 - house);
        // 人物自己的影比墙面晚最多一帧，读到的是同一条场灯曲线（每帧由 artHallRig 调）。
        bodyLight.house = Math.min(1, Math.max(0, house));
        // 幕布反光的份量不在这里跟着 play 收（恒定 `SCREEN_WASH`，见材质那一段）。
        // 反光本身已经乘了 play，这里再乘 (1-house) 会在半亮处鼓包：熄灯时东西侧墙
        // 先亮一下再暗，亮回时先亮一下再落回。只压底色，别压反光。
        if (artRig.light) artRig.light.setLevel(house, play);
        // 幕布反光跟光束同一口气：画面平均亮度一变，洒在楼板、座椅、侧墙上的那层也跟着变。
        // 读不到画面像素，沿用 `pulseAt()` 的合成节奏；摆幅由 SCREEN_PULSE 收着。
        // 这层是画面发出来的光，所以只认 play：停了片就没有，跟场灯亮不亮无关。
        const screenPulse = artRig.light ? artRig.light.pulse : 1;
        sunShared.screenGlow.value
          .copy(screenGlowBase)
          .multiplyScalar(play * 0.9 * (1 + (screenPulse - 1) * SCREEN_PULSE));
        // 画面外的幕布和边框是墙面一样的东西，跟着场灯暗；停映后场灯若仍熄着，
        // 白板不能自己亮起来——所以这里认 house，不认 play。
        if (screenBase && artRig.screen && artRig.screen.material && artRig.screen.material.color) {
          artRig.screen.material.color.copy(screenBase).multiplyScalar(0.22 + 0.78 * (1 - house));
        }
      },
      onOpen() {
        closePanel(false);
        closeGuestbook(false);
        screenHover = false;
        seatHover = false;
        hoverEl.textContent = "";
        hoverEl.hidden = true;
        placeVideoHover(false);
      },
    });
  }
  await bootMark(0.6);
  for (let h = 0; h < held.length; h++) {
    held[h].traverse((child) => {
      if (child.isMesh || child.isPoints || child.isLine || child.isSprite) child.visible = true;
    });
  }
  const parked = [];
  const stage = (obj) => {
    if (!obj) return;
    // 远景不画这些。进馆之后再亮，着色器已经编过。
    if (!directPose && !hallReady) {
      obj.visible = false;
      parked.push(obj);
    }
    scene.add(obj);
  };
  async function hangFrames() {
    paceBoot = true;
    try {
      await shown();
      if (!built.frames.length) {
        framesReady = true;
        return;
      }
      // 第231轮：每层一组画框（洞石/铜牌/铭牌/画芯各一个 InstancedMesh），按层切换可见性。
      frameFloors = allocFrameFloors(built.frames, null, matMat, frameKit, frameMatAlt);
      frameFloorShown = null;
      for (const group of frameFloors.groups) {
        await paceRanges(group.frames.length, (from, to) => {
          writeFrameMeshes(group.frames, group.meshes, from, to);
        }, 1, 1);
        finishFrameMeshes(group.meshes);
        stage(group.meshes.stone);
        stage(group.meshes.plaque);
        stage(group.meshes.plaqueFace);
        stage(group.meshes.mat);
      }
      mats = frameFloors;
      const white = new THREE.Color("#f7f3ec");
      baseColors = new Array(built.frames.length);
      hoverColors = new Array(built.frames.length);
      await paceRanges(built.frames.length, (from, to) => {
        for (let i = from; i < to; i++) {
          baseColors[i] = new THREE.Color(built.frames[i].color);
          hoverColors[i] = baseColors[i].clone().lerp(white, 0.55);
        }
      }, 1, 1);
      framesReady = true;
      // 软影的浓淡跟随所在墙面的现场灯照，读取的是 sunShared 里同一张灯图集。
      const indoorShadow = frameShadowMaterial(sunShared);
      // 框下软影也按层分组，随画框一起只显示当前层。
      for (const group of frameFloors.groups) {
        const shade = frameShadowMesh(group.frames, indoorShadow, 0, group.frames.length, null);
        if (!shade) continue;
        frameShadeFloors.set(group.floor, shade);
        stage(shade);
      }
      await shown();
      try { await prepareAtlases(); }
      catch (err) { console.error(err); }
      await warmFresh(1, 1, false);
      if (hangSort !== hangAtBoot) rehangFrames();
    } finally {
      paceBoot = false;
    }
  }
  beginHang = () => {
    if (beginHang.started) return;
    beginHang.started = true;
    hangFrames().catch((err) => console.error(err));
  };
  if (built.plants.length) {
    // 全馆每层只在楼梯角用四款低面数植栽，一楼旧盆栽和其它层的旧植被都已撤下。
    for (const mesh of galleryPlantMeshes(built.plants, galleryPlantMat)) stage(mesh);
    // 盆栽只留紧贴盆底的接地阴，不再在周围摊一圈 60 厘米宽的灰环。
    const plantShade = groundShadeMaterial(0.52);
    shadowMesh = plantShadowMesh(built.plants, plantShade);
    if (shadowMesh) {
      placePlantShadows(shadowMesh, built.plants, 0.96);
      stage(shadowMesh);
    }
  }
  await bootMark(0.7);
  // 馆内家具的影子分成三层，而不是每件物体脚下一个同样深的圆斑：
  // 1) 接触层只跟地面/物体真正相接的盆底、灭火器底座、桌柱脚和椅腿，小而清楚；
  // 2) 桌面被靠墙上方的双头壁灯照到，两个灯心各自把圆形桌面投成向厅内偏移的柔和半影；
  // 3) 椅背/椅座只留很淡的投影，方向由靠墙壁灯投出，向外、向厅内偏，不再正下黑晕。
  const tableCasts = [];
  const chairCasts = [];
  const contacts = [];
  for (let i = 0; i < built.extinguishers.length; i++) {
    const item = built.extinguishers[i];
    contacts.push({ x: item.x, z: item.z, rx: 0.19, rz: 0.19, y: item.y + 0.056 });
  }
  for (let i = 0; i < built.tables.length; i++) {
    const table = built.tables[i];
    const y = table.y + 0.057;
    // 桌面高约0.887、半径0.8；壁灯灯心高2.866，在桌面中心靠墙一侧0.738、左右错开0.32。
    // 点光投影放大1.448倍：每盏灯的半影中心相对桌心横移∓0.143、向厅内(北)移0.331。
    for (const side of [-1, 1]) {
      tableCasts.push({
        x: table.x - side * 0.143,
        z: table.z - 0.331,
        y,
        rx: 1.158,
        rz: 1.158,
      });
    }
    // 单柱落地的窄接触阴：车旋圆足最宽半径 0.262，椭圆略放宽接住外撇的脚沿。
    contacts.push({ x: table.x, z: table.z, rx: 0.295, rz: 0.295, y });
    for (const side of [-1, 1]) {
      const cx = table.x + side * 1.14;
      // 新单椅四只锥脚：内前/外前两脚的足心在椅心内侧 0.242、外侧 0.188，前后错开 0.238/0.226。
      for (const z of [-0.238, 0.238]) contacts.push({ x: cx - side * 0.242, z: table.z + z, rx: 0.052, rz: 0.048, y });
      for (const z of [-0.226, 0.226]) contacts.push({ x: cx + side * 0.188, z: table.z + z, rx: 0.052, rz: 0.048, y });
      // 弯壳单椅座位受同一侧近灯投影：比旧方椅窄、浅，向北与椅外侧各偏一点。
      chairCasts.push({ x: cx + side * 0.19, z: table.z - 0.145, y, rx: 0.37, rz: 0.33 });
      // 弧背的斜投影沿背宽拉长，朝远离壁灯的方向倾斜。
      chairCasts.push({
        x: cx + side * 0.37,
        z: table.z - 0.27,
        y,
        rx: 0.265,
        rz: 0.43,
        yaw: side * 0.635,
      });
    }
  }
  const tableCastShade = groundShadeMaterial(0.19);
  const tableCastMesh = dropShadowMesh(tableCasts.length, tableCastShade);
  if (tableCastMesh) {
    placeDropShadows(tableCastMesh, tableCasts, null);
    stage(tableCastMesh);
  }
  const chairCastShade = groundShadeMaterial(0.105);
  const chairCastMesh = dropShadowMesh(chairCasts.length, chairCastShade);
  if (chairCastMesh) {
    placeDropShadows(chairCastMesh, chairCasts, null);
    stage(chairCastMesh);
  }
  const contactShadow = groundShadeMaterial(0.46);
  const indoorDropMesh = dropShadowMesh(contacts.length, contactShadow);
  if (indoorDropMesh) {
    placeDropShadows(indoorDropMesh, contacts, null);
    stage(indoorDropMesh);
  }
  await shown();
  shapeMat = shapeShadowMaterial(shapeShadowOpacity(DAYS[dayCursor], sunVector(DAYS[dayCursor])));
  patchMesh = sunPatchMesh(built.openings.length);
  stage(patchMesh);
  await shown();
  beacons = makeBeacons(built.dress.filter((item) => item.kind === "roof"));
  if (beacons) scene.add(beacons.group);
  const cones = lightConeMesh(built.cones, coneMat);
  const discs = floorDiscMesh(built.cones, discMat);
  const heads = spotHeadMesh(
    built.cones,
    beamMat,
    lit(0xd5cfc6, "room"),
  );
  if (cones) stage(cones);
  if (discs) stage(discs);
  if (heads) stage(heads);
  await shown();
  const ledGlow = new THREE.MeshBasicMaterial({ color: 0xe8c98a });
  const ledPool = new THREE.MeshBasicMaterial({
    color: 0xf0ddb8,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const sconceShade = new THREE.MeshBasicMaterial({ color: 0xf0d7a4, side: THREE.DoubleSide });
  const sconceWash = new THREE.MeshBasicMaterial({
    color: 0xf0d2a4,
    transparent: true,
    opacity: 0.15,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const sconcePool = new THREE.MeshBasicMaterial({
    color: 0xf3ddb4,
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const leds = ledRig(built.leds, lit(0xc8bba6, "room"), ledGlow, ledPool);
  const sconces = sconceRig(built.sconces, lit(0xa67c3d, "room"), sconceShade, sconceWash, sconcePool);
  if (leds) stage(leds);
  if (sconces) stage(sconces);
  if (params.has("debug")) scene.add(colliderLines(built.walls));
  await bootMark(LOAD_INDOOR);

  legendEl.replaceChildren();
  for (let i = 0; i < built.legend.length; i++) {
    const item = built.legend[i];
    const li = document.createElement("li");
    li.dataset.name = item.name;
    li.textContent = `${item.name} · ${item.count}`;
    legendEl.appendChild(li);
  }

  await shown();
  parkFresh = stage;
  applyDay(openingDay());
  parkFresh = null;
  await shown();
  const visitorMat = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xffffff });
  // 这身衣服和厅里的家具用法不一样：全馆的人物共用这一份材质，站在广场、别的厅里的
  // 人也穿着它。所以场灯只按厅的盒子压（`dimInside`），出了盒子一点不暗；幕布反光
  // 本来就在盒子里才算，给它和地面同一份份量，坐进厅里看片时身上也有一层。
  // 人物专用 `avatar` 分支：按朝向和现场灯量做冷暖明暗的“体积”，进放映厅再轻压一档；
  // 墙、地、家具和别的材质不走这段。`dimInside` 仍只管熄灯时厅里那部分。
  attachSun(visitorMat, sunShared, sunRoles.body, { dim: hallDim, dimInside: true, screenK: screenWash, avatar: true });
  const visitorShadow = softShadowMaterial(0.5);
  selfVisitor = createVisitor(visitorMat, visitorShadow);
  selfVisitor.group.visible = false;
  scene.add(selfVisitor.group);
  await shown();
  reception = createReception(scene, sunShared, sunRoles.body);
  reception.place(receptionRender, performance.now());
  // 远景不画接待机器人。着色器留到后面逐个编，不在这里整场景画一帧。
  reception.group.visible = false;
  await shown();
  presence = mountPresence({
    scene,
    material: visitorMat,
    shadowMaterial: visitorShadow,
    zones: built.zones,
    paintPlan: paintCornerPlan,
    planHeight: cornerPlanHeight,
    onReleaseLook: releaseLook,
    getPose: () => {
      planarBasis(lookSource(), fwd, right);
      return { x: px, z: pz, y: py, yaw: yawFacing(fwd) };
    },
    onTyping: (active) => {
      if (active) down.clear();
    },
    onGate: (open, mode) => {
      if (open) {
        nameCommitted = false;
        showEscCard();
      } else {
        nameCommitted = true;
        hideEscCard();
        if (directPose) {
          if (hallReady) reveal();
          return;
        }
        // 卡片先拿掉。远景停在这一帧，滑行从这里出发，不从下一帧的横移出发。
        gateDirect = mode === "direct";
        arriveFromGate = true;
        stopVista();
        if (hallReady) scheduleArrival();
      }
    },
    onKick: (active) => {
      visitorOut = !!active;
      if (active) {
        if (fly.on) endFly();
        releaseLook();
      }
    },
    onMusic: (view) => {
      if (view && typeof view.sign === "string") applySign(view.sign, view.speed);
      if (ambience) ambience.follow(view);
    },
    onSign: applySign,
    onVideos: (urls) => {
      if (artHall && artHall.setLinks) artHall.setLinks(urls);
    },
    onRobot: onRobotMessage,
    onRobotFace,
    onNotes: onNotesMessage,
    onUnlink: onDeskUnlink,
    onLift: onLiftMessage,
    onExclusive: (which) => {
      if (which === "roster") closeLiftPad();
    },
    onSort: (mode) => {
      if (mode !== "cat" && mode !== "time") return;
      if (mode === hangSort) return;
      hangSort = mode;
      rehangFrames();
    },
    onNav: (open) => {
      parkFocus();
      if (open) {
        down.clear();
        if (document.pointerLockElement === view) {
          navHoldsLook = true;
          clickShieldUntil = performance.now() + 200;
          releaseLook();
        }
        return;
      }
      if (!navHoldsLook) return;
      navHoldsLook = false;
      requestWalk();
    },
  });
  const nameGate = document.getElementById("name-gate");
  const holdGate = !!(nameGate && !nameGate.hidden);
  if (holdGate) {
    nameGate.classList.remove("is-shown");
    nameGate.hidden = true;
  }
  resize();
  shownFloor = playerFloor();
  if (params.get("person") === "3") thirdPerson = true;
  if (params.has("nav")) {
    const toggle = document.getElementById("drawer-toggle");
    if (toggle) toggle.click();
  }
  ambience = createAmbience();
  await shown();
  // 楼已经摆完。有并行编译就在后台编，进度条继续走；没有再逐个画到一个像素上。
  await warmScene(LOAD_INDOOR, 1);
  if (directPose) showVistaStill();
  else if (!vistaRun) startVista();
  setLoadProgress(1);
  await shown();
  function settleHall() {
    loadPace = false;
    paceBoot = false;
    hallReady = true;
    for (let i = 0; i < parked.length; i++) parked[i].visible = true;
    // parked 恢复会把所有画框/软影组一起点亮；这里重新按当前层收回来。
    if (frameFloors && frameFloorShown !== null) showFrameFloor(frameFloorShown, frameIncomingShown);
    stopVista();
    applyDay(DAYS[dayCursor]);
    renderer.setRenderTarget(null);
    resize();
    setLoadProgress(1);
    loading.classList.remove("name-hold", "is-leaving");
    loading.hidden = true;
  }

  function fadeLoadingOut() {
    if (!loading || loading.hidden) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      loading.classList.remove("name-hold", "is-leaving");
      loading.hidden = true;
      return;
    }
    loading.classList.add("is-leaving");
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      loading.hidden = true;
      loading.classList.remove("is-leaving", "name-hold");
    };
    const timer = window.setTimeout(finish, 1100);
    loading.addEventListener("transitionend", function onEnd(event) {
      if (event.target !== loading || event.propertyName !== "opacity") return;
      window.clearTimeout(timer);
      loading.removeEventListener("transitionend", onEnd);
      finish();
    });
  }

  function showOpeningGate() {
    if (!holdGate || !nameGate) return;
    nameGate.classList.remove("is-shown");
    nameGate.hidden = false;
    const nameInput = document.getElementById("name-input");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const revealGate = () => {
      if (nameGate.hidden) return;
      nameGate.classList.add("is-shown");
      if (!nameInput) return;
      try { nameInput.focus({ preventScroll: true }); }
      catch { nameInput.focus(); }
    };
    if (reduced) revealGate();
    else requestAnimationFrame(revealGate);
  }

  // 夜空加载层淡出后，昵称和南立面远景一起出现。横移从西边重新起。
  function unveilOpening() {
    loadPace = false;
    paceBoot = false;
    if (!vistaRun) startVista();
    vistaT0 = vistaNow;
    fadeLoadingOut();
    showOpeningGate();
  }

  function showPlayHud() {
    playerShown = true;
    document.body.classList.remove("opening");
    hideEscCard();
    where.hidden = false;
    crosshair.hidden = false;
    if (enableTouch()) requestWalk();
    if (gateOpen()) {
      const input = document.getElementById("name-input");
      if (input) input.focus();
    }
    if (heardGesture && ambience) ambience.unlock();
    if (presence && presence.syncTabHint) presence.syncTabHint();
  }

  function presentPlayer() {
    showReception(performance.now());
    showPlayHud();
    trackPictures();
    requestAnimationFrame(animate);
  }

  function reveal() {
    if (reveal.done || arrivalQueued) return;
    reveal.done = true;
    settleHall();
    if (entryView) restoreView(entryView);
    presentPlayer();
  }

  function beginArrival() {
    if (reveal.done) return;
    reveal.done = true;
    settleHall();
    // 「直达放映厅」：不看上次站在哪儿，一律飞到顶层落点。
    if (gateDirect) {
      beginDirectArrival();
      return;
    }
    // 接着上次站的地方开机：人已经在馆里，不必再从南立面飞进去（穿墙也难看）。
    if (resumePose) {
      if (entryView) restoreView(entryView);
      presentPlayer();
      return;
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!entryView || reduced) {
      if (entryView) restoreView(entryView);
      presentPlayer();
      return;
    }
    arrivalFromPos.copy(camera.position);
    arrivalFromQuat.copy(camera.quaternion);
    arrivalToPos.copy(entryView.pos);
    arrivalToQuat.setFromEuler(entryView.rot);
    const samePlace = arrivalFromPos.distanceToSquared(arrivalToPos) < 0.0025
      && Math.abs(arrivalFromQuat.dot(arrivalToQuat)) > 0.9995;
    if (samePlace) {
      restoreView(entryView);
      presentPlayer();
      return;
    }
    const held = performance.now();
    if (horizon) horizon.drift(held);
    paintBeacons(held);
    // 往下飞的这几帧不画展厅里的人。欢迎包刚到时人模还没进玩家循环，不能先露在一楼。
    veilHallBodies(true);
    // 室内网格和真实时辰先画在原地。这一下若偏慢，时钟还没走，镜头不会跳。
    try { renderer.render(scene, camera); } catch { /* 这一帧画失败就等下一帧。 */ }
    const t = performance.now();
    arrivalStamp = t;
    arrivalNow = t;
    arrivalT0 = t;
    arrivalRun = true;
    requestAnimationFrame(arrivalFrame);
  }

  function arrivalFrame(t) {
    if (!arrivalRun) return;
    const now = advanceArrival(t || performance.now());
    const u = Math.min(1, (now - arrivalT0) / ARRIVE_MS);
    if (horizon) horizon.drift(now);
    paintBeacons(now);
    if (u >= 1) {
      arrivalRun = false;
      showReception(now);
      // 不用插值收尾。最后一帧就是出生姿态，下一帧玩家循环接上才没有一跳。
      if (entryView) restoreView(entryView);
      showPlayHud();
      try { renderer.render(scene, camera); } catch { /* 这一帧画失败就等下一帧。 */ }
      trackPictures();
      requestAnimationFrame(animate);
      return;
    }
    placeArrival(easeOutArrive(u));
    try { renderer.render(scene, camera); } catch { /* 这一帧画失败就等下一帧。 */ }
    if (arrivalRun) requestAnimationFrame(arrivalFrame);
  }

  function scheduleArrival() {
    if (reveal.done || arrivalQueued) return;
    arrivalQueued = true;
    // 先让昵称卡片从画面上消失，再开室内。这两帧镜头不动。
    requestAnimationFrame(() => {
      requestAnimationFrame(beginArrival);
    });
  }

  function arriveFromLoad() {
    if (reveal.done || arrivalQueued) return;
    // 加载画面就停在刚画完的这一帧。下一帧再开室内，滑行从这一机位出发。
    stopVista();
    arrivalQueued = true;
    requestAnimationFrame(beginArrival);
  }

  // 落点：15 层自动门和门厅柱子正中间。门洞的 z 取两扇门的中点（开门状态下就是门洞正中）。
  function directLanding() {
    const floor = built.art ? built.art.floor : built.floors - 1;
    const base = floor * STORY;
    const leaf = doorBoxes(0, floor)[0];
    const doorZ = (leaf.minZ + leaf.maxZ) / 2;
    const pillar = built.extinguishers && built.extinguishers[floor * 2];
    const pillarZ = pillar ? pillar.z : doorZ - 7.4;
    return {
      floor,
      base,
      x: 0,
      doorZ,
      z: (doorZ + pillarZ) / 2,
      deckZ: built.deck.z,
      deckR: built.deck.r,
    };
  }

  // 人站进落点：这一层的图集按这一层取，自动门开到最大，门后那一层也能画。
  function standAtDirectSpot() {
    const spot = directSpot;
    if (!spot) return;
    px = spot.x;
    py = spot.base;
    pz = spot.z;
    vx = 0;
    vy = 0;
    vz = 0;
    airborne = false;
    takeoffY = spot.base;
    liftPassenger = false;
    camera.position.set(px, py + EYE, pz);
    camera.rotation.set(0, 0, 0);
    camera.updateMatrixWorld();
    if (doors && doorOpen) {
      doorOpen[spot.floor] = 1;
      doors.update(doorOpen);
    }
  }

  // 路线上的控制点。上升段→转弯段→进门段，转弯那段按真圆弧取点（圆心的半径固定），
  // 所以转过去的弧度是圆的；上升段的最后一段顺着圆弧入口的切线接进去，接头不留折角。
  function directRoute(from, spot) {
    const eyeY = spot.base + EYE;
    const apex = eyeY + DIRECT_RISE;
    const zA = DIRECT_GATE_Z;
    const R = DIRECT_TURN_R;
    // 从哪一侧起飞就往轴线那一侧收；圆弧入口离轴线多远，跟着起飞点偏出去多远走。
    const side = from.x < 0 ? -1 : 1;
    const off = Math.min(Math.abs(from.x) * 0.42, R * 0.34, 20);
    const arc = off < 0.6 ? 0 : Math.acos(1 - off / R);
    const enterX = -side * R * (Math.cos(arc) - 1);
    const enterZ = zA + R * Math.sin(arc);
    // 顺着圆弧入口的切线往回退一段，当上升段最后那个点，接上去就是顺的。
    const back = 24;
    const lastX = enterX + side * Math.sin(arc) * back;
    const lastZ = enterZ + Math.cos(arc) * back;
    const pts = [new THREE.Vector3(from.x, from.y, from.z)];
    const bow = side * 3;
    for (const t of [0.34, 0.68]) {
      const k = t * t * (3 - 2 * t);
      pts.push(new THREE.Vector3(
        from.x + (lastX - from.x) * t + bow * Math.sin(Math.PI * t),
        from.y + (apex - 2 - from.y) * k,
        from.z + (lastZ - from.z) * t,
      ));
    }
    pts.push(new THREE.Vector3(lastX, apex - 2, lastZ));
    if (arc > 0.06) {
      for (let i = 1; i <= 6; i++) {
        const k = i / 6;
        const phi = arc * (1 - k);
        pts.push(new THREE.Vector3(
          -side * R * (Math.cos(phi) - 1),
          apex - (apex - (eyeY + 0.85)) * Math.pow(k, 1.4),
          zA + R * Math.sin(phi),
        ));
      }
    }
    // 贴着观景台上空落到门洞那条线，再顺着轴线穿进去。
    pts.push(new THREE.Vector3(0, eyeY + 0.6, zA - 4.5));
    pts.push(new THREE.Vector3(0, eyeY, spot.z));
    return pts;
  }

  // 从眼前这一帧远景飞到顶层落点。不管上次站在馆里哪儿，终点都是同一个出生点。
  function beginDirectArrival() {
    const spot = directLanding();
    directSpot = spot;
    const eyeY = spot.base + EYE;
    // 先算站位：这一层的门会滑开，图集也在飞的这几秒里开始备。
    px = spot.x;
    py = spot.base;
    pz = spot.z;
    vx = 0;
    vy = 0;
    vz = 0;
    airborne = false;
    takeoffY = spot.base;
    liftPassenger = false;
    trackPictures();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      gateDirect = false;
      standAtDirectSpot();
      presentPlayer();
      return;
    }
    camera.updateMatrixWorld();
    directFromPos.copy(camera.position);
    // 开头仍朝着现在看楼的方向，镜头不先扭一下，飞起来再抬头。
    camera.getWorldDirection(directDir);
    directLookFrom.copy(directFromPos).addScaledVector(directDir, 90);
    directCurve = new THREE.CatmullRomCurve3(
      directRoute(directFromPos, spot),
      false,
      "centripetal",
      0.5,
    );
    // 先排一次弧长表，飞的时候按等速走，不按控制点密度忽快忽慢。
    directCurve.getLengths(directCurve.arcLengthDivisions);
    directLookDoor.set(0, spot.base + 1, spot.doorZ);
    directLookIn.set(0, eyeY, spot.z - 12);
    const held = performance.now();
    if (horizon) horizon.drift(held);
    paintBeacons(held);
    veilHallBodies(true);
    try { renderer.render(scene, camera); } catch { /* 这一帧画失败就等下一帧。 */ }
    const t = performance.now();
    arrivalStamp = t;
    arrivalNow = t;
    arrivalT0 = t;
    directDoorAt = t;
    arrivalRun = true;
    requestAnimationFrame(directFrame);
  }

  function placeDirect(u) {
    const e = easeFly(u);
    directCurve.getPointAt(e, directPos);
    camera.position.copy(directPos);
    // 升的这段保持原来的朝向（注视点跟着机位一起抬，别对着广场往下看），
    // 飞到高处再把视线圆滑地转到自动门上，穿进去以后顺回正前方。
    directLookFrom.copy(directPos).addScaledVector(directDir, 90);
    let k1 = (u - 0.30) / 0.34;
    k1 = k1 < 0 ? 0 : k1 > 1 ? 1 : k1;
    let k2 = (u - 0.80) / 0.20;
    k2 = k2 < 0 ? 0 : k2 > 1 ? 1 : k2;
    directLook.lerpVectors(directLookFrom, directLookDoor, k1 * k1 * (3 - 2 * k1));
    directLook.lerp(directLookIn, k2 * k2 * (3 - 2 * k2));
    directMat.lookAt(camera.position, directLook, DIRECT_UP);
    directQuat.setFromRotationMatrix(directMat);
    camera.quaternion.copy(directQuat);
    camera.updateMatrixWorld();
  }

  // 飞的时候 player 主循环还没接上，这一层的门自己朝开滑。
  function stepDirectDoor(now) {
    if (!doors || !doorOpen || !directSpot) return;
    let dt = (now - directDoorAt) / 1000;
    directDoorAt = now;
    if (!(dt > 0)) dt = 0;
    if (dt > 0.05) dt = 0.05;
    const f = directSpot.floor;
    let v = doorOpen[f] || 0;
    v += (1 - v) * (1 - Math.exp(-dt * 8));
    if (v > 0.9992) v = 1;
    doorOpen[f] = v;
    doors.update(doorOpen);
  }

  function directFrame(t) {
    if (!arrivalRun) return;
    const now = advanceArrival(t || performance.now());
    const u = Math.min(1, (now - arrivalT0) / DIRECT_MS);
    if (horizon) horizon.drift(now);
    paintBeacons(now);
    stepDirectDoor(now);
    if (u >= 1) {
      arrivalRun = false;
      gateDirect = false;
      showReception(now);
      // 最后一帧就是落点姿态，主循环接上才没有一跳。
      standAtDirectSpot();
      showPlayHud();
      try { renderer.render(scene, camera); } catch { /* 这一帧画失败就等下一帧。 */ }
      trackPictures();
      requestAnimationFrame(animate);
      return;
    }
    placeDirect(u);
    try { renderer.render(scene, camera); } catch { /* 这一帧画失败就等下一帧。 */ }
    if (arrivalRun) requestAnimationFrame(directFrame);
  }

  hallReady = true;
  if (directPose) {
    if (holdGate && !hasEnteredName()) showOpeningGate();
    reveal();
    return;
  }
  if (arriveFromGate) {
    stopVista();
    scheduleArrival();
    return;
  }
  if (holdGate) {
    unveilOpening();
    return;
  }
  if (hasEnteredName()) {
    arriveFromLoad();
    return;
  }
  if (knownVisitor()) reveal();
  else unveilOpening();
}

// 场景画完再传图。这一帧剩下的时间不够，就只传一格，避免图片出现前掉帧。
const FRAME_MS = 14;

function afterFrame() {
  return new Promise((resolve) => {
    requestAnimationFrame((now) => {
      window.setTimeout(() => resolve(now), 0);
    });
  });
}

function runSliced(token, step, budget = FRAME_MS) {
  const tick = (frameStart) => {
    if (token !== buildSerial) return;
    const limit = performance.now() + Math.max(0, budget - (performance.now() - frameStart));
    let steps = 0;
    while (steps < 8) {
      if (!step()) return;
      steps += 1;
      if (performance.now() >= limit) break;
    }
    afterFrame().then(tick);
  };
  afterFrame().then(tick);
}

function dropQueued() {
  const keep = [];
  for (let i = 0; i < loadWait.length; i++) {
    const job = loadWait[i];
    if (job.token === buildSerial) keep.push(job);
    else {
      if (imageCache.get(job.url) === job.pending) imageCache.delete(job.url);
      imageLoading.delete(job.pending);
      job.resolve(null);
    }
  }
  loadWait = keep;
}

function pumpLoads() {
  if (loadPumping) return;
  loadPumping = true;
  while (loadActive < LOAD_CAP && loadWait.length) {
    const job = loadWait.shift();
    if (job.token !== buildSerial) {
      if (imageCache.get(job.url) === job.pending) imageCache.delete(job.url);
      imageLoading.delete(job.pending);
      job.resolve(null);
      continue;
    }
    loadActive += 1;
    const finish = (value) => {
      loadActive -= 1;
      job.resolve(value);
      loadPumping = false;
      pumpLoads();
    };
    fetch(job.url, { mode: "cors" })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!blob || typeof createImageBitmap !== "function") return null;
        return createImageBitmap(blob);
      })
      .then((bmp) => finish(bmp && bmp.width > 0 ? bmp : null))
      .catch(() => finish(null));
  }
  loadPumping = false;
}

function touchImage(url) {
  const pending = imageCache.get(url);
  if (!pending) return;
  imageCache.delete(url);
  imageCache.set(url, pending);
}

// 换到/开始建某层时调用：当前层的全部配图和占位图受保护，并把已缓存的那部分刷成最近使用。
// 即使图集已经缓存、startBuild 会提前返回，也要先调用它更新保护集合。
function pinFloorImages(floor) {
  imagePinned.clear();
  const jobs = floorPictureJobs(floor);
  for (let i = 0; i < jobs.length; i++) {
    imagePinned.add(jobs[i].src);
    touchImage(jobs[i].src);
  }
  if (FALLBACK_SRC) {
    imagePinned.add(FALLBACK_SRC);
    touchImage(FALLBACK_SRC);
  }
  trimImageCache();
}

function trimImageCache() {
  const cap = quality.plan.cache;
  if (!cap) return;
  // Map 迭代顺序从最老到最新；在迭代中删除当前项是安全的。
  // 受保护条目跳过，直到剩下的可淘汰条目让总数回到上限以内；保护条目本身永不因超限被踢。
  for (const [url, pending] of imageCache) {
    if (imageCache.size <= cap) break;
    if (imageLoading.has(pending) || imagePinned.has(url)) continue;
    imageCache.delete(url);
  }
}

function loadImage(url) {
  const cached = imageCache.get(url);
  if (cached) {
    touchImage(url);
    return cached;
  }
  let resolve;
  const pending = new Promise((done) => {
    resolve = done;
  });
  const job = { url, resolve, token: buildSerial, pending };
  imageCache.set(url, pending);
  imageLoading.add(pending);
  trimImageCache();
  loadWait.push(job);
  pumpLoads();
  return pending.then((bmp) => {
    // 只认自己这一条 pending：同 URL 若已被新一次加载替换，旧任务收尾不能删掉新条目。
    imageLoading.delete(pending);
    if (imageCache.get(url) === pending) {
      if (bmp) touchImage(url);
      else imageCache.delete(url);
    }
    trimImageCache();
    return bmp;
  });
}

function markPictures(count) {
  document.documentElement.dataset.frames = "ready";
  document.documentElement.dataset.pictures = String(count);
}

function floorPictureJobs(floor) {
  const jobs = [];
  if (!built || floor < 0 || floor >= built.floors) return jobs;
  const frames = built.frames;
  for (let i = 0; i < frames.length; i++) {
    if (frames[i].floor !== floor) continue;
    const site = sites[frames[i].siteIndex];
    const src = usableFrameImage(site && site.image);
    if (src) jobs.push({ index: i, src });
  }
  return jobs;
}

function blankUv() {
  const uv = new Float32Array(built.frames.length * 4);
  const cell = cellUv(0, 0, atlasGridSize.cols, atlasGridSize.rows);
  for (let i = 0; i < built.frames.length; i++) uv.set(cell, i * 4);
  return uv;
}

function allocAtlasTexture(w, h) {
  const texture = new THREE.Texture({ width: w, height: h });
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.flipY = true;
  // 只分配显存。dataReady 保持为假，渲染器才不会把占位对象整张传上去。
  texture.source.dataReady = false;
  texture.needsUpdate = true;
  try { renderer.initTexture(texture); }
  catch { /* 分配失败也继续，画芯先留白。 */ }
  texture.needsUpdate = false;
  texture.source.dataReady = false;
  return texture;
}

function paperStrip(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { alpha: false, willReadFrequently: true });
  ctx.fillStyle = "#f7f5f2";
  ctx.fillRect(0, 0, width, height);
  const texture = new THREE.Texture(canvas);
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = true;
  return texture;
}

async function uploadPaper(texture, w, h) {
  const stripH = Math.min(64, h);
  // 每帧最多铺几条：高档保持原来的 4 条；中/低档少排几条，把纸色上传摊到更多帧里，减少低配机开机那一下的长任务。
  // 总字节数不变，只影响铺完要几帧，不改图集内容或画面。
  const bandCap = Math.max(1, Math.min(4, Number(quality.plan.paperBands) || 4));
  const full = paperStrip(w, stripH);
  const tailH = h % stripH;
  const tail = tailH ? paperStrip(w, tailH) : null;
  let y = 0;
  try {
    while (y < h) {
      const frameStart = await afterFrame();
      const limit = performance.now() + Math.max(0, FRAME_MS - (performance.now() - frameStart));
      let bands = 0;
      do {
        const row = Math.min(stripH, h - y);
        const src = row === stripH ? full : tail;
        try {
          renderer.copyTextureToTexture(src, texture, null, { x: 0, y: h - y - row });
        } catch {
          return;
        }
        y += row;
        bands += 1;
      } while (y < h && bands < bandCap && performance.now() < limit);
    }
  } finally {
    full.dispose();
    if (tail) tail.dispose();
  }
}

function ensureScratch(cellW, cellH) {
  const prev = atlasSlots.scratch;
  if (prev && prev.w === cellW && prev.h === cellH) return prev;
  if (prev && prev.texture) prev.texture.dispose();
  const canvas = document.createElement("canvas");
  canvas.width = cellW;
  canvas.height = cellH;
  const ctx = canvas.getContext("2d", { alpha: false, willReadFrequently: true });
  const texture = new THREE.Texture(canvas);
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = true;
  const scratch = { canvas, ctx, texture, w: cellW, h: cellH };
  atlasSlots.scratch = scratch;
  return scratch;
}

async function prepareAtlases() {
  let most = 1;
  for (let f = 0; f < built.floors; f++) {
    const n = floorPictureJobs(f).length;
    if (n > most) most = n;
  }
  const maxSize = Math.min(renderer.capabilities.maxTextureSize || 4096, 4096);
  const grid = atlasGrid(most + 1, maxSize);
  atlasGridSize = grid;
  const w = grid.cols * grid.cellW;
  const h = grid.rows * grid.cellH;
  atlasSize = { w, h };
  // 图集在进馆之后才铺。这里只让帧，不再推加载条。不建整张画布，避免回读时卡顿。
  // 只建第 0 张。第 1 张等第一次换层再建，开机少传 61 MB 纸色。
  await afterFrame();
  const first = { texture: allocAtlasTexture(w, h), w, h };
  atlasSlots[0] = first;
  await uploadPaper(first.texture, w, h);
  ensureScratch(grid.cellW, grid.cellH);
  mats.setUv(blankUv());
  mats.material.map = atlasSlots[0].texture;
  mats.material.needsUpdate = true;
  if (frameMatAlt) {
    frameMatAlt.map = atlasSlots[0].texture;
    frameMatAlt.needsUpdate = true;
  }
  const white = new THREE.Color("#ffffff");
  if (built.frames.length) mats.setColorAt(0, white);
  await nextFrame();
  for (let i = 0; i < built.frames.length; i++) {
    baseColors[i].copy(white);
    hoverColors[i].copy(white);
    mats.setColorAt(i, white);
    if ((i + 1) % 64 === 0) await nextFrame();
  }
  mats.flushColors();
  shownAtlas = 0;
  pictureGrid = grid;
  await nextFrame();
  flushPictureDefer();
}

// 第 1 张图集按需建。建的时候只分配显存、不传纸色：这一张每次换层都会被整格重画，
// 用到的格子都有内容，没用的格子没人指过去。真遇到「这一层一张图都没有」，
// commitPlain 会先补纸色再切过去。
async function ensureSlot(slot) {
  if (atlasSlots[slot]) return atlasSlots[slot];
  await afterFrame();
  if (atlasSlots[slot]) return atlasSlots[slot];
  const size = atlasSize || { w: 0, h: 0 };
  const holder = { texture: allocAtlasTexture(size.w, size.h), w: size.w, h: size.h };
  atlasSlots[slot] = holder;
  return holder;
}

function ensurePaper(holder) {
  if (holder.paper) return Promise.resolve();
  holder.paper = true;
  return uploadPaper(holder.texture, holder.w, holder.h);
}

function applyAtlas(pack) {
  if (!mats) return;
  mats.setUv(pack.uv);
  if (mats.material.map !== pack.texture) mats.material.map = pack.texture;
  // 图集内容换成哪一层，画框与框下软影就只显示哪一层。
  showFrameFloor(pack.floor);
  pictureGrid = atlasGridSize;
  shownAtlas = pack.slot;
  markPictures(pack.count);
}

// 走楼梯离地后，把「正在进入的新层」用第二份画芯材质亮出来；旧层主材质、主图集、主 uv 一概不动。
// 新层还没缓存就先用当前主图集的第 0 格（纸色/占位图）亮出整层画框与软影，已有缓存则直接上真图。
function showIncomingFrameFloor(floor) {
  if (!mats || !frameFloors || !atlasSlots.length || !frameMatAlt) return;
  const base = frameFloorShown;
  if (base === null || base === floor || !mats.material.map) return;
  const pack = atlasReady.get(floor);
  mats.setAltUv(floor, pack ? pack.uv : blankUv());
  const texture = pack ? pack.texture : mats.material.map;
  if (frameMatAlt.map !== texture) {
    frameMatAlt.map = texture;
    frameMatAlt.needsUpdate = true;
  }
  showFrameFloor(base, floor);
}

// 途中新层的图集画完了：只把它升级成真图，旧层继续留在原地；真正到站后走 applyAtlas 才交班。
function applyIncomingAtlas(pack) {
  if (!mats || !frameMatAlt || frameIncomingShown !== pack.floor || frameFloorShown === pack.floor) return;
  mats.setAltUv(pack.floor, pack.uv);
  if (frameMatAlt.map !== pack.texture) {
    frameMatAlt.map = pack.texture;
    frameMatAlt.needsUpdate = true;
  }
}

function claimSlot() {
  const slot = shownAtlas === 0 ? 1 : 0;
  for (const [floor, pack] of atlasReady) {
    if (pack.slot === slot) atlasReady.delete(floor);
  }
  return slot;
}

function drawContain(ctx, img, ox, oy, cellW, cellH) {
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  if (srcW < 1 || srcH < 1) return;
  const fit = containRect(srcW, srcH, cellW, cellH);
  ctx.drawImage(img, 0, 0, srcW, srcH, ox + fit.x, oy + fit.y, fit.w, fit.h);
}

function paintCell(scratch, img) {
  scratch.ctx.fillStyle = "#f7f5f2";
  scratch.ctx.fillRect(0, 0, scratch.w, scratch.h);
  if (img) drawContain(scratch.ctx, img, 0, 0, scratch.w, scratch.h);
}

function paintIntoSlot(token, floor, pictures, fallback) {
  if (token !== buildSerial) return;
  if (!mats || !atlasSlots.length) {
    pictureDefer = { token, floor, pictures, fallback };
    return;
  }
  const slot = claimSlot();
  // 第 1 张图集要等第一次换层才建。建是异步的（让一帧），所以整段搬进闭包。
  const paint = (holder) => {
    if (token !== buildSerial) return;
    const grid = atlasGridSize;
    const uv = blankUv();
    const scratch = ensureScratch(grid.cellW, grid.cellH);
    // 第 0 格是占位图。没配图或没拉下来的画框都指着它，不各占一格。
    const cells = [{ col: 0, row: 0, img: fallback || null }];
    for (let i = 0; i < pictures.length; i++) {
      const cell = i + 1;
      const col = cell % grid.cols;
      const row = Math.floor(cell / grid.cols);
      cells.push({ col, row, img: pictures[i].img });
      uv.set(cellUv(col, row, grid.cols, grid.rows), pictures[i].index * 4);
    }
    let cursor = 0;
    // 每帧只给 8ms：换层时人在电梯里，宁可多花几帧铺完，也别让画面一卡一卡。
    runSliced(token, () => {
      if (cursor >= cells.length) {
        const pack = { floor, texture: holder.texture, uv, slot, count: pictures.length };
        atlasReady.set(floor, pack);
        if (revealFloor === floor) applyAtlas(pack);
        else applyIncomingAtlas(pack);
        return false;
      }
      const cell = cells[cursor];
      paintCell(scratch, cell.img);
      try {
        renderer.copyTextureToTexture(scratch.texture, holder.texture, null, {
          x: cell.col * scratch.w,
          y: holder.h - (cell.row + 1) * scratch.h,
        });
      } catch {
        /* 这一格传不上去就留底色。 */
      }
      cursor += 1;
      return true;
    }, 8);
  };
  const holder = atlasSlots[slot];
  if (holder) paint(holder);
  else ensureSlot(slot).then(paint);
}

// 当前层的图一旦都进了缓存，稍后再预取相邻的一层。只进缓存，不画进图集。
function prefetchAround(floor) {
  // 低/中档不预取上下层：少拉几百张图，低配机和窄带宽都轻一点；换到那层再按需拉。
  if (!quality.plan.prefetch) return;
  if (prefetchFloor === floor) return;
  prefetchFloor = floor;
  // 只预一层（优先楼上），并且等本层落定 1.2 秒、电梯没在动再拉。
  // 换层那一刻网络和显卡都在忙，预取插进来只会把当层拖慢。
  window.clearTimeout(prefetchTimer);
  prefetchTimer = window.setTimeout(() => {
    prefetchTimer = 0;
    if (!built || prefetchFloor !== floor) return;
    // 电梯还在动就先不拉，交还标记让下一帧重新排；别让这一层永远轮不到预取。
    if (lift && lift.phase === "moving") {
      prefetchFloor = -2;
      return;
    }
    const next = floor + 1 < built.floors ? floor + 1 : floor - 1;
    if (next < 0) return;
    const jobs = floorPictureJobs(next);
    for (let i = 0; i < jobs.length; i++) loadImage(jobs[i].src);
  }, 1200);
}

function flushPictureDefer() {
  const pending = pictureDefer;
  if (!pending || pending.token !== buildSerial || !mats || !atlasSlots.length) return;
  pictureDefer = null;
  if (pending.plain) commitPlain(pending.floor);
  else paintIntoSlot(pending.token, pending.floor, pending.pictures, pending.fallback);
}

function startBuild(floor, showWhenDone) {
  if (!built || floor < 0 || floor >= built.floors) return;
  // 先更新 LRU 的当前层保护集合，再走缓存命中或新建图集（缓存命中的提前返回也要保护当前层）。
  pinFloorImages(floor);
  if (showWhenDone) revealFloor = floor;
  const cached = atlasReady.get(floor);
  if (cached) {
    floorLoaded = floor;
    if (revealFloor === floor) applyAtlas(cached);
    if (showWhenDone || revealFloor === floor) prefetchAround(floor);
    return;
  }
  if (pictureFloor === floor && pictureToken === buildSerial) return;
  pictureFloor = floor;
  pictureDefer = null;
  const token = ++buildSerial;
  pictureToken = token;
  dropQueued();
  const jobs = floorPictureJobs(floor);
  const pictures = [];
  let fallback = null;
  let left = jobs.length + (FALLBACK_SRC ? 1 : 0);
  if (!left) {
    floorLoaded = floor;
    commitPlain(floor);
    if (showWhenDone || revealFloor === floor) prefetchAround(floor);
    return;
  }
  const finish = () => {
    if (token !== buildSerial) return;
    left -= 1;
    if (left > 0) return;
    floorLoaded = floor;
    if (showWhenDone || revealFloor === floor) prefetchAround(floor);
    if (!pictures.length && !fallback) {
      commitPlain(floor);
      return;
    }
    paintIntoSlot(token, floor, pictures, fallback);
  };
  if (FALLBACK_SRC) {
    loadImage(FALLBACK_SRC).then((img) => {
      if (token !== buildSerial) return;
      fallback = img;
      finish();
    });
  }
  for (let i = 0; i < jobs.length; i++) {
    loadImage(jobs[i].src).then((img) => {
      if (token !== buildSerial) return;
      if (img) pictures.push({ index: jobs[i].index, img });
      finish();
    });
  }
}

function commitPlain(floor) {
  if (!mats || !atlasSlots.length) {
    pictureDefer = { token: buildSerial, floor, plain: true };
    return;
  }
  const slot = claimSlot();
  const commit = (holder) => {
    const pack = { floor, texture: holder.texture, uv: blankUv(), slot, count: 0 };
    atlasReady.set(floor, pack);
    if (revealFloor === floor) applyAtlas(pack);
    else {
      applyIncomingAtlas(pack);
      markPictures(0);
    }
  };
  const holder = atlasSlots[slot];
  if (holder && holder.paper) {
    commit(holder);
    return;
  }
  // 空层直接铺纸色：第 1 张图集如果是刚建的，一个格子都还没画过。
  ensureSlot(slot).then((created) => ensurePaper(created)).then(() => commit(atlasSlots[slot]));
}

// 换层画框的交接：离开旧层地面就开始备新层的图，但旧层画框留到脚完全落到新层地面才换。
// pictureGround 只在脚贴到某层楼面（或轿厢到站落地）时更新；同一层的家具顶面、观影台坐席不改它。
const PICTURE_GROUND_EPS = 0.01;
const PICTURE_RAMP_EPS = 0.05;

// 已经站在（或落回）某一层地面：把该层画框亮出来；图集没好先亮占位画框，画完再换真图。
function settleFloorPictures(floor) {
  shownFloor = floor;
  if (pictureAim !== floor) {
    pictureAim = floor;
    revealFloor = floor;
    if (!atlasReady.has(floor)) showPendingFrameFloor(floor);
    startBuild(floor, true);
    if (floorLoaded === floor) prefetchAround(floor);
    return;
  }
  revealFloor = floor;
  const pack = atlasReady.get(floor);
  if (pack && mats) {
    if (mats.material.map !== pack.texture || frameFloorShown !== floor || frameIncomingShown !== -1) applyAtlas(pack);
  } else if (!pack) {
    // 电梯到站时新层图集可能还没画完：立刻先亮出该层的占位画框，别留白墙。
    showPendingFrameFloor(floor);
  }
  if (floorLoaded === floor) prefetchAround(floor);
}

// 离开地面去新层的路上：开始备新层，旧层画框先不换。提前把 revealFloor 让出来，画完那刻不会误切主层。
// showIncoming：走楼梯时新层要当场亮出来（占位或缓存真图）；电梯仍只在后台备图，到站落地才显示。
function aimFloorPictures(floor, showIncoming = false) {
  if (floor < 0 || floor >= built.floors) return;
  if (floor !== pictureAim) {
    pictureAim = floor;
    revealFloor = -1;
    startBuild(floor, false);
  }
  // 缓存命中或零张图的同步完成不会经过 paintIntoSlot/commitPlain，这里补亮；已经亮着就每帧只做一次判断。
  if (showIncoming && frameIncomingShown !== floor && frameFloorShown !== floor) showIncomingFrameFloor(floor);
}

function trackPictures() {
  if (!built) return;
  beginHang();
  if (fly.on) {
    // 本机自由飞行看整馆：镜头独立于脚，仍按镜头所在层即时切换。
    const seen = viewFloor();
    pictureGround = seen;
    settleFloorPictures(seen);
    return;
  }
  const inCar = !!(lift && inLiftCar(px, pz));
  // 轿厢正在行驶时即使高度恰好掠过某层楼面，也不算到站；到站时 phase 会离开 moving 且高度贴地。
  const riding = inCar && lift.phase === "moving";
  const nearest = Math.round(py / STORY);
  const onGround = nearest >= 0 && nearest < built.floors && Math.abs(py - nearest * STORY) <= PICTURE_GROUND_EPS;
  // 腾空下落时脚高可能恰好掠过某个楼层高度，必须真正落地（airborne 已清除）才算到达。
  if (onGround && !riding && !airborne) {
    pictureGround = nearest;
    settleFloorPictures(nearest);
    return;
  }
  // 腾空（跳跃/下落）期间不换层，落在哪层地面再按落点交班。
  if (airborne) return;
  if (inCar) {
    // 电梯已经选好下一停靠层（可能跨多层）：离开地面就备它，到站落地才换图。
    aimFloorPictures(lift.dest);
    return;
  }
  // 步行上下楼：只有正在楼梯/坡道面上（不是家具顶面）才算换层途中。
  const prev = pictureGround;
  if (prev >= 0) {
    const ramp = stairSupport(px, pz, py, built.floors);
    if (ramp != null && Math.abs(ramp - py) <= PICTURE_RAMP_EPS) {
      if (py > prev * STORY) {
        // 上楼：脚一离开旧层地面，就立刻加载并显示上一层（旧层留到踩到新层地面）；顶层观影台没有更上一层，保持顶层。
        if (prev + 1 < built.floors) aimFloorPictures(prev + 1, true);
        else settleFloorPictures(prev);
        return;
      }
      if (py < prev * STORY) {
        // 下楼：脚一离开旧层地面，就立刻加载并显示下一层。
        if (prev - 1 >= 0) aimFloorPictures(prev - 1, true);
        return;
      }
    }
    // 同一层的家具顶面、坐席等：仍按脚最后站定的那一层处理，不触发换层。
    settleFloorPictures(prev);
  }
}

for (let i = 0; i < DAYS.length; i++) {
  const button = document.createElement("button");
  button.type = "button";
  // 菜单里的控件不走 Tab 序，跟其他按钮一致。
  button.tabIndex = -1;
  button.textContent = DAYS[i].name;
  button.addEventListener("click", () => selectDay(i));
  dayNav.appendChild(button);
}
markDay(dayCursor);
bind();
quality.initUI();
resize();

function arrangeAddress() {
  const host = location.hostname;
  if (host === "127.0.0.1" || host === "localhost") return location.origin + "/lobby/arrange";
  const custom = new URLSearchParams(location.search).get("lobby");
  if (custom && /^(https?|wss?):\/\//.test(custom)) {
    const base = custom.replace(/^ws/i, "http").replace(/\/lobby\/?$/, "");
    return base.replace(/\/$/, "") + "/lobby/arrange";
  }
  return "https://lobby.youquhome.com/lobby/arrange";
}

function loadArrange() {
  return fetch(arrangeAddress(), { cache: "no-store", signal: AbortSignal.timeout(4000) })
    .then((res) => (res.ok ? res.json() : null))
    .catch(() => null);
}

fetch("data/sites.json")
  .then((res) => {
    if (!res.ok) throw new Error("sites.json " + res.status);
    return res.json();
  })
  .then((data) => {
    showExhibitCount(Array.isArray(data.sites) ? data.sites.length : data.count);
    setLoadProgress(LOAD_LIST);
    loadCeil = 0.13;
    return yieldPaint().then(() => loadArrange().then((arrange) => ({ data, arrange })));
  })
  .then((packed) => {
    loadPace = false;
    setLoadProgress(LOAD_ARRANGE);
    return yieldPaint().then(() => buildScene(packed.data, packed.arrange));
  })
  .catch((err) => {
    const missed = err && String(err.message || "").indexOf("sites.json") >= 0;
    showFatal(missed ? "展品清单没有读到。请先运行 node tools/fetch-sites.mjs" : "展厅没有布置完。请刷新再试。");
  });


