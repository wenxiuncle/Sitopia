import { DurableObject } from "cloudflare:workers";
import {
  MAX_PEOPLE,
  PEOPLE_CAP,
  VISIT_KEEP_MS,
  VISIT_LIMIT,
  adminPeople,
  beginVisit,
  cleanArrange,
  clearRobotFace,
  blankPerson,
  cleanDay,
  cleanHeight,
  cleanIp,
  cleanMax,
  cleanName,
  cleanSeat,
  setRobotSign,
  signState,
  createVisitBook,
  dayBounds,
  finishVisit,
  attachMusic,
  attachVideos,
  attachDesk,
  blankMusic,
  blankVideos,
  applyVideos,
  videoLines,
  videoPack,
  blankRobot,
  applyMusicDesk,
  foldMusic,
  forgetSolo,
  kickSpan,
  kickUntil,
  musicDesk,
  musicView,
  namedCount,
  onClientMessage,
  onLeave,
  pruneKicks,
  pruneSolo,
  rememberSolo,
  restoreMusic,
  restoreVideos,
  restoreNotes,
  restoreRobot,
  deskView,
  dropNote,
  dropSay,
  syncMusic,
  syncRobot,
  attachLift,
  createSharedLift,
  liftBusy,
  pumpLift,
  restoreSharedLift,
  liftView,
  shanghaiDay,
  visitLeftAt,
  visitView,
  addVisitTrend,
  emptyVisitTrend,
  HIT_KEEP_DAYS,
  SELF_HOSTS,
  buildSourceDaily,
  buildSourceStats,
  shiftDay,
  sourceOf,
} from "../tools/room.mjs";
import { safeEqual } from "../tools/admin-auth.mjs";

const ALLOW = new Set([
  "https://wenxiuncle.github.io",
  "https://sitopia.youquhome.com",
  "http://127.0.0.1:4173",
  "http://localhost:4173",
]);

function allow(origin) {
  return ALLOW.has(origin);
}

const PING_MS = 20000;
const STALE_MS = 90000;

function newId() {
  const bytes = new Uint8Array(3);
  crypto.getRandomValues(bytes);
  let id = "";
  for (let i = 0; i < bytes.length; i++) id += bytes[i].toString(16).padStart(2, "0");
  return id;
}

function clientIp(request, token) {
  const claimed = cleanIp(request.headers.get("X-Sitopia-IP"));
  const mark = request.headers.get("X-Sitopia-Proxy") || "";
  if (token && claimed && safeEqual(mark, token)) return claimed;
  return cleanIp(request.headers.get("CF-Connecting-IP"));
}

function json(body, status, request) {
  const headers = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  };
  if (request) {
    const origin = request.headers.get("Origin") || "";
    if (allow(origin)) {
      headers["access-control-allow-origin"] = origin;
      headers.vary = "Origin";
    }
  }
  return new Response(JSON.stringify(body), { status, headers });
}

// 门户取人数用的只读回包。人数是个徽章，晚半分钟没人看得出来，
// 但每问一次都会把休眠的 DO 叫起来重跑构造函数（SQLite 每次唤醒都在花 rows_read），
// 所以这里宁可多缓存一会儿：30 秒。
const COUNT_TTL_MS = 30000;
let countCachedAt = 0;
let countCachedBody = "";

function countReply(body) {
  return new Response(body, {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "public, max-age=30",
    },
  });
}

async function readJson(request, limit) {
  const text = await request.text();
  if (text.length > (limit || 2048)) return null;
  try {
    const data = JSON.parse(text);
    return data && typeof data === "object" ? data : null;
  } catch {
    return null;
  }
}

let visitsSchemaReady = false;
let hitsSchemaReady = false;

export class SitopiaLobby extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.log = [];
    this.token = env.ADMIN_TOKEN || "";
    this.maxPeople = MAX_PEOPLE;
    this.arrange = cleanArrange(null);
    this.kicks = {};
    this.music = blankMusic(Date.now());
    this.videos = blankVideos();
    this.musicSavedAt = 0;
    this.robot = blankRobot();
    this.robotSavedAt = 0;
    this.robotWriting = false;
    this.robotDirty = false;
    this.lift = createSharedLift(Date.now());
    this.liftSavedAt = 0;
    this.liftStoredKey = "";
    this.liftAlarmAt = 0;
    this.pingAt = 0;
    this.notes = [];
    this.solo = new Map();
    this.visits = createVisitBook();
    this.visitPruned = 0;
    ctx.blockConcurrencyWhile(async () => {
      const now = Date.now();
      // 一次取齐。休眠中的 DO 每被叫醒一次都会重跑这个构造函数，
      // 而 SQLite 后端每次 get 都是一次查询、都要按行计 rows_read，
      // 所以别十个键一个个 get，也别顺手写回任何东西。
      const store = await ctx.storage.get([
        "log",
        "maxPeople",
        "arrange",
        "kicks",
        "solo",
        "music",
        "videos",
        "robot",
        "notes",
        "lift",
      ]);
      this.log = store.get("log") || [];
      const max = cleanMax(store.get("maxPeople"));
      if (max) this.maxPeople = max;
      this.arrange = cleanArrange(store.get("arrange"));
      this.kicks = pruneKicks(store.get("kicks") || {}, now);
      const saved = store.get("solo") || {};
      const seats = Object.keys(saved);
      for (let i = 0; i < seats.length; i++) {
        const row = saved[seats[i]];
        const seat = cleanSeat(seats[i]);
        if (!seat || !row) continue;
        const stored = {
          seat,
          name: cleanName(row.name),
          ip: cleanIp(row.ip),
          entered: Number(row.entered) || now,
          seen: Number(row.seen) || 0,
          away: !!row.away,
        };
        const y = cleanHeight(row.y);
        if (y != null) stored.y = y;
        const x = Number(row.x);
        const z = Number(row.z);
        if (Number.isFinite(x) && Number.isFinite(z)) {
          stored.x = x;
          stored.z = z;
        }
        this.solo.set(seat, stored);
      }
      this.ensureVisits();
      this.loadOpenVisits();
      const swept = this.sweepSolo(now);
      if (swept) await this.persistSolo();
      this.music = restoreMusic(store.get("music"), now);
      this.videos = restoreVideos(store.get("videos"));
      syncMusic(this.music, this.roster(), this.solo, now);
      // 这里原来有一句 persistMusic(now, true)，也就是每次唤醒都写一次磁盘。
      // 曲目位置是「基准点 + 流逝时间」算出来的，不写回也不会错；
      // 等真的有人在线时 alarm 会落盘。
      this.robot = restoreRobot(store.get("robot"));
      this.notes = restoreNotes(store.get("notes"));
      this.lift = restoreSharedLift(store.get("lift"), Date.now());
    });
  }

  sql(query, ...args) {
    return this.ctx.storage.sql.exec(query, ...args);
  }

  ensureVisits() {
    // 建表和建索引每个 isolate 跑一次就够了。原来每次唤醒都跑四条 DDL，
    // 而唤醒是常态（休眠中的 DO 收到任何事件都会重跑构造函数）。
    if (visitsSchemaReady) return;
    this.sql(
      "CREATE TABLE IF NOT EXISTS visits (" +
      "id INTEGER PRIMARY KEY AUTOINCREMENT," +
      "seat TEXT NOT NULL," +
      "mode TEXT NOT NULL," +
      "name_in TEXT NOT NULL," +
      "name_last TEXT NOT NULL," +
      "ip TEXT NOT NULL DEFAULT ''," +
      "entered INTEGER NOT NULL," +
      "seen INTEGER NOT NULL," +
      "left_at INTEGER NOT NULL DEFAULT 0" +
      ")",
    );
    this.sql("CREATE INDEX IF NOT EXISTS visits_entered ON visits(entered)");
    this.sql("CREATE INDEX IF NOT EXISTS visits_open_seat ON visits(seat, left_at)");
    // 下面这条是关键的：没有它，loadOpenVisits 的 WHERE left_at = 0 只能全表扫，
    // 每唤醒一次就读掉整张 visits 表（表是只增不删的，越扫越贵）。
    this.sql("CREATE INDEX IF NOT EXISTS visits_left ON visits(left_at)");
    visitsSchemaReady = true;
  }

  loadOpenVisits() {
    const rows = this.sql(
      "SELECT id, seat, mode, name_in, name_last, ip, entered, seen FROM visits WHERE left_at = 0 ORDER BY id",
    ).toArray();
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const seat = cleanSeat(row.seat);
      if (!seat) continue;
      const prev = this.visits.open.get(seat);
      if (prev && prev.id) {
        this.sql("UPDATE visits SET left_at = ? WHERE id = ?", Number(prev.seen) || Number(prev.entered) || Date.now(), prev.id);
      }
      const visit = {
        id: Number(row.id) || 0,
        seat,
        mode: row.mode === "solo" ? "solo" : "online",
        nameIn: cleanName(row.name_in),
        nameLast: cleanName(row.name_last),
        ip: cleanIp(row.ip),
        entered: Number(row.entered) || Date.now(),
        seen: Number(row.seen) || Number(row.entered) || 0,
        leftAt: 0,
      };
      this.visits.open.set(seat, visit);
      if (visit.id >= this.visits.seq) this.visits.seq = visit.id + 1;
    }
  }

  pruneVisitStore(now) {
    if (this.visitPruned && now - this.visitPruned < 3600000) return;
    try {
      this.sql("DELETE FROM visits WHERE left_at > 0 AND left_at < ?", now - VISIT_KEEP_MS);
      this.visitPruned = now;
    } catch {
      /* 过期记录下次再删。 */
    }
  }

  // 来路：昵称页每打开一次记一条。同一天同一个地址只留一行，
  // views 累加，src 保留当天第一次来的那条。
  ensureHits() {
    if (hitsSchemaReady) return;
    this.sql(
      "CREATE TABLE IF NOT EXISTS hits (" +
      "day TEXT NOT NULL," +
      "ip TEXT NOT NULL," +
      "src TEXT NOT NULL," +
      "views INTEGER NOT NULL DEFAULT 0," +
      "ts INTEGER NOT NULL DEFAULT 0," +
      "PRIMARY KEY (day, ip)" +
      ")",
    );
    this.sql("CREATE INDEX IF NOT EXISTS hits_day ON hits(day)");
    hitsSchemaReady = true;
  }

  pruneHits(now) {
    if (this.hitPruned && now - this.hitPruned < 3600000) return;
    try {
      this.sql("DELETE FROM hits WHERE day < ?", shiftDay(shanghaiDay(now), -HIT_KEEP_DAYS));
      this.hitPruned = now;
    } catch {
      /* 过期来路下次再删。 */
    }
  }

  hitRows() {
    this.ensureHits();
    return this.sql(
      "SELECT day, src, COUNT(*) AS uv, COALESCE(SUM(views), 0) AS pv FROM hits GROUP BY day, src",
    ).toArray();
  }

  async noteHit(request) {
    const body = await readJson(request, 1024);
    if (!body) return json({ ok: false }, 400);
    const now = Date.now();
    try {
      this.ensureHits();
      const ip = clientIp(request, this.token) || "unknown";
      const day = shanghaiDay(now);
      const src = sourceOf(body.q, body.ref, SELF_HOSTS);
      this.sql(
        "INSERT INTO hits (day, ip, src, views, ts) VALUES (?, ?, ?, 1, ?) " +
        "ON CONFLICT(day, ip) DO UPDATE SET views = hits.views + 1, ts = excluded.ts",
        day,
        ip,
        src,
        now,
      );
      this.pruneHits(now);
    } catch {
      /* 来路没记上，昵称页照常开门。 */
    }
    return json({ ok: true }, 200, request);
  }

  noteArrival(row) {
    try {
      const result = beginVisit(this.visits, row);
      if (!result || !result.changed) return;
      const visit = result.visit;
      if (result.created) {
        try {
          const inserted = this.sql(
            "INSERT INTO visits (seat, mode, name_in, name_last, ip, entered, seen, left_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0) RETURNING id",
            visit.seat,
            visit.mode,
            visit.nameIn,
            visit.nameLast,
            visit.ip,
            visit.entered,
            visit.seen,
          ).toArray();
          visit.id = Number(inserted[0] && inserted[0].id) || 0;
          if (!visit.id) {
            const got = this.sql("SELECT last_insert_rowid() AS id").toArray();
            visit.id = Number(got[0] && got[0].id) || 0;
          }
        } catch (err) {
          this.visits.open.delete(visit.seat);
          throw err;
        }
        return;
      }
      if (!visit.id) return;
      this.sql(
        "UPDATE visits SET name_last = ?, ip = ?, mode = ?, seen = ? WHERE id = ?",
        visit.nameLast,
        visit.ip,
        visit.mode,
        visit.seen,
        visit.id,
      );
    } catch {
      /* 来访没记上，馆里的人照旧。 */
    }
  }

  noteDeparture(seat, leftAt) {
    try {
      const visit = finishVisit(this.visits, seat, leftAt, false);
      if (!visit || !visit.id) return;
      this.sql("UPDATE visits SET left_at = ? WHERE id = ?", visit.leftAt, visit.id);
    } catch {
      /* 离开时间没补上，人已经不在这间。 */
    }
  }

  sweepSolo(now) {
    const expired = [];
    pruneSolo(this.solo, now, expired);
    for (let i = 0; i < expired.length; i++) {
      const row = expired[i];
      this.noteDeparture(row.seat, visitLeftAt(row.seen, now));
    }
    return expired.length;
  }

  // 房间重启后，套接字已经不在、又超过静默时限的来访补上离开。刚醒的连接先留着。
  reconcileVisits(now) {
    const live = new Set();
    for (const seat of this.solo.keys()) live.add(seat);
    const sockets = this.ctx.getWebSockets();
    for (let i = 0; i < sockets.length; i++) {
      const person = sockets[i].deserializeAttachment();
      if (person && !person.gone && person.seat) live.add(person.seat);
    }
    const stale = [];
    for (const [seat, visit] of this.visits.open) {
      if (live.has(seat)) continue;
      const seen = visit.seen || visit.entered || 0;
      if (now - seen < 90000) continue;
      stale.push(seat);
    }
    for (let i = 0; i < stale.length; i++) {
      const visit = this.visits.open.get(stale[i]);
      this.noteDeparture(stale[i], visit && visit.seen ? visit.seen : now);
    }
  }

  room() {
    return { maxPeople: this.maxPeople, kicks: this.kicks, robot: this.robot, notes: this.notes, lift: this.lift };
  }

  async persistLift(now) {
    const at = now || Date.now();
    if (at - this.liftSavedAt < 3000) return;
    if (this.liftStoredKey && this.liftStoredKey === this.lift.key) return;
    const view = liftView(this.lift);
    view.at = this.lift.at;
    await this.ctx.storage.put("lift", view);
    this.liftSavedAt = at;
    this.liftStoredKey = this.lift.key;
  }

  async nudgeLift(now) {
    if (!liftBusy(this.lift)) return;
    if (this.liftAlarmAt && this.liftAlarmAt <= now + 200) return;
    this.liftAlarmAt = now + 100;
    await this.ctx.storage.setAlarm(this.liftAlarmAt);
  }

  async persistRobot(now, force) {
    const at = now || Date.now();
    if (!force && !this.robotDirty && at - this.robotSavedAt < 5000) return;
    // 写入会让出。先记下「还有更新」，正在写的那一笔结束时再把当前速度写进去，避免旧的 20 后写完盖掉新的。
    this.robotDirty = true;
    if (this.robotWriting) return;
    this.robotWriting = true;
    try {
      while (this.robotDirty) {
        this.robotDirty = false;
        const chest = signState(this.robot);
        await this.ctx.storage.put("robot", {
          x: this.robot.x,
          z: this.robot.z,
          yaw: this.robot.yaw,
          sign: chest.sign,
          speed: chest.speed,
        });
      }
      this.robotSavedAt = Date.now();
    } finally {
      this.robotWriting = false;
      if (this.robotDirty) await this.persistRobot(Date.now(), true);
    }
  }

  roster() {
    const people = new Map();
    const sockets = this.ctx.getWebSockets();
    for (let i = 0; i < sockets.length; i++) {
      const person = sockets[i].deserializeAttachment();
      if (person && person.id && !person.gone) people.set(person.id, person);
    }
    return people;
  }

  fanout(current, events) {
    const sockets = this.ctx.getWebSockets();
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      const text = JSON.stringify(ev.obj);
      for (let k = 0; k < sockets.length; k++) {
        const ws = sockets[k];
        if (ev.who === "self" && ws !== current) continue;
        if (ev.who === "others" && ws === current) continue;
        const person = ws.deserializeAttachment();
        if (!person || person.gone) continue;
        try {
          ws.send(text);
        } catch {
          /* 这条连接已经断了，等关闭回调把它清掉。 */
        }
      }
    }
  }

  async persistSolo() {
    this.sweepSolo(Date.now());
    const saved = {};
    for (const [seat, row] of this.solo) {
      saved[seat] = {
        name: row.name,
        ip: row.ip || "",
        entered: row.entered,
        seen: row.seen,
        away: !!row.away,
      };
      const y = cleanHeight(row.y);
      if (y != null) saved[seat].y = y;
      if (Number.isFinite(row.x) && Number.isFinite(row.z)) {
        saved[seat].x = row.x;
        saved[seat].z = row.z;
      }
    }
    await this.ctx.storage.put("solo", saved);
  }

  async persistMusic(now, force) {
    const at = now || Date.now();
    if (!force && at - this.musicSavedAt < 15000) return;
    foldMusic(this.music, at);
    const desk = musicDesk(this.music);
    await this.ctx.storage.put("music", {
      pos: this.music.pos,
      at: this.music.at,
      playing: !!this.music.playing,
      volume: desk.volume,
      tracks: desk.tracks,
    });
    this.musicSavedAt = at;
  }

  async noteMusic(people, now) {
    const at = now || Date.now();
    const ev = syncMusic(this.music, people, this.solo, at);
    if (ev) await this.persistMusic(at, true);
    return ev;
  }

  async beat(request) {
    const msg = await readJson(request);
    if (!msg) return json({ error: "body" }, 400, request);
    const now = Date.now();
    const until = kickUntil(this.kicks, cleanSeat(msg.seat), now);
    if (until) return json({ t: "kick", until }, 403, request);
    const result = rememberSolo(this.solo, msg, now, clientIp(request, this.token));
    if (result.error) return json({ error: result.error }, 400, request);
    this.noteArrival({
      seat: result.row.seat,
      mode: "solo",
      name: result.row.name,
      ip: result.row.ip,
      now,
    });
    this.sweepSolo(now);
    await this.persistSolo();
    const ev = await this.noteMusic(this.roster(), now);
    if (ev) this.fanout(null, [{ who: "all", obj: ev }]);
    else if (this.music.playing) await this.persistMusic(now, false);
    return json({ ok: true, music: musicView(this.music, now), videos: videoPack(this.videos), ...signState(this.robot) }, 200, request);
  }

  async leave(request) {
    const msg = await readJson(request);
    if (!msg) return json({ error: "body" }, 400, request);
    const now = Date.now();
    const seat = cleanSeat(msg.seat);
    this.noteDeparture(seat, now);
    forgetSolo(this.solo, seat);
    await this.persistSolo();
    const ev = await this.noteMusic(this.roster(), now);
    if (ev) this.fanout(null, [{ who: "all", obj: ev }]);
    return json({ ok: true, music: musicView(this.music, now) }, 200, request);
  }

  seatById(id) {
    const sockets = this.ctx.getWebSockets();
    for (let i = 0; i < sockets.length; i++) {
      const person = sockets[i].deserializeAttachment();
      if (person && !person.gone && person.id === id && person.seat) return person.seat;
    }
    return "";
  }

  kickSockets(seat, id, until) {
    const note = JSON.stringify({ t: "kick", until });
    const sockets = this.ctx.getWebSockets();
    for (let i = 0; i < sockets.length; i++) {
      const ws = sockets[i];
      const person = ws.deserializeAttachment();
      if (!person || person.gone) continue;
      const match = (seat && person.seat === seat) || (id && person.id === id);
      if (!match) continue;
      try {
        ws.send(note);
      } catch {
        /* 连接已经断了。 */
      }
      try {
        ws.close(4001, "kicked");
      } catch {
        /* 已经在关。 */
      }
    }
  }

  async admin(request) {
    if (request.headers.get("X-Sitopia-Admin") !== "1") {
      return new Response("forbidden", { status: 403 });
    }
    const url = new URL(request.url);
    if (url.pathname === "/admin/api/state" && request.method === "GET") {
      const now = Date.now();
      this.kicks = pruneKicks(this.kicks, now);
      const swept = this.sweepSolo(now);
      this.reconcileVisits(now);
      if (swept) await this.persistSolo();
      return json({
        max: this.maxPeople,
        cap: PEOPLE_CAP,
        inHall: namedCount(this.roster()),
        now,
        people: adminPeople(this.roster(), this.solo, now),
        ...signState(this.robot),
        videos: videoLines(this.videos),
      }, 200);
    }
    if (url.pathname === "/admin/api/visits" && request.method === "GET") {
      const now = Date.now();
      const swept = this.sweepSolo(now);
      this.reconcileVisits(now);
      this.pruneVisitStore(now);
      if (swept) await this.persistSolo();
      const day = cleanDay(url.searchParams.get("day")) || shanghaiDay(now);
      const bounds = dayBounds(day);
      const rows = this.sql(
        "SELECT mode, name_in, name_last, ip, entered, left_at FROM visits WHERE entered >= ? AND entered < ? ORDER BY entered DESC LIMIT " + (VISIT_LIMIT + 1),
        bounds.start,
        bounds.end,
      ).toArray();
      const truncated = rows.length > VISIT_LIMIT;
      const shown = truncated ? rows.slice(0, VISIT_LIMIT) : rows;
      const visits = [];
      for (let i = 0; i < shown.length; i++) visits.push(visitView(shown[i]));
      const trend = emptyVisitTrend(now);
      const stamps = this.sql(
        "SELECT entered FROM visits WHERE entered >= ? AND entered < ?",
        trend.start,
        trend.end,
      ).toArray();
      for (let i = 0; i < stamps.length; i++) addVisitTrend(trend, stamps[i].entered);
      return json({
        day,
        keepDays: 90,
        now,
        truncated,
        visits,
        trend: trend.points,
      }, 200);
    }
    if (url.pathname === "/admin/api/sources" && request.method === "GET") {
      const days = Number(url.searchParams.get("days")) || 30;
      return json(buildSourceStats(this.hitRows(), Date.now(), days), 200);
    }
    if (url.pathname === "/admin/api/sources/daily" && request.method === "GET") {
      const src = url.searchParams.get("src") || "";
      if (!src) return json({ error: "src" }, 400);
      return json(buildSourceDaily(this.hitRows(), Date.now(), src), 200);
    }
    if (url.pathname === "/admin/api/music" && request.method === "GET") {
      return json(musicDesk(this.music), 200);
    }
    if (url.pathname === "/admin/api/music" && request.method === "POST") {
      const body = await readJson(request, 16384);
      if (!body) return json({ error: "body" }, 400);
      const now = Date.now();
      const view = applyMusicDesk(this.music, body, now);
      if (!view) return json({ error: "range" }, 400);
      await this.persistMusic(now, true);
      this.fanout(null, [{ who: "all", obj: view }]);
      return json(musicDesk(this.music), 200);
    }
    if (url.pathname === "/admin/api/arrange" && request.method === "GET") {
      return json(this.arrange, 200);
    }
    if (url.pathname === "/admin/api/arrange" && request.method === "POST") {
      const body = await readJson(request);
      if (!body) return json({ error: "body" }, 400);
      this.arrange = cleanArrange(body);
      await this.ctx.storage.put("arrange", this.arrange);
      return json(this.arrange, 200);
    }
    if (url.pathname === "/admin/api/max" && request.method === "POST") {
      const body = await readJson(request);
      const n = cleanMax(body && body.n);
      if (!n) return json({ error: "range" }, 400);
      this.maxPeople = n;
      await this.ctx.storage.put("maxPeople", n);
      return json({ max: n, cap: PEOPLE_CAP }, 200);
    }
    if (url.pathname === "/admin/api/board" && request.method === "GET") {
      return json(deskView(this.log, this.notes), 200);
    }
    if (url.pathname === "/admin/api/board" && request.method === "POST") {
      const body = await readJson(request);
      if (!body) return json({ error: "body" }, 400);
      const kind = body.kind;
      const gone = kind === "chat" ? dropSay(this.log, body) : kind === "note" ? dropNote(this.notes, body) : null;
      if (kind !== "chat" && kind !== "note") return json({ error: "kind" }, 400);
      if (!gone) return json({ error: "missing" }, 404);
      await this.ctx.storage.put(kind === "chat" ? "log" : "notes", kind === "chat" ? this.log : this.notes);
      this.fanout(null, [{ who: "all", obj: gone }]);
      return json({ ok: true }, 200);
    }
    if (url.pathname === "/admin/api/kick" && request.method === "POST") {
      const body = await readJson(request);
      if (!body) return json({ error: "body" }, 400);
      const now = Date.now();
      let seat = cleanSeat(body.seat);
      const id = typeof body.id === "string" ? body.id.slice(0, 16) : "";
      if (!seat && id) seat = this.seatById(id);
      if (!seat && !id) return json({ error: "who" }, 400);
      const until = now + kickSpan(body.minutes);
      if (seat) {
        this.kicks[seat] = until;
        this.kicks = pruneKicks(this.kicks, now);
        await this.ctx.storage.put("kicks", this.kicks);
        this.noteDeparture(seat, now);
        forgetSolo(this.solo, seat);
        await this.persistSolo();
        const ev = await this.noteMusic(this.roster(), now);
        if (ev) this.fanout(null, [{ who: "all", obj: ev }]);
      }
      this.kickSockets(seat, id, until);
      return json({ ok: true, until }, 200);
    }
    if (url.pathname === "/admin/api/sign" && request.method === "POST") {
      const body = await readJson(request);
      if (!body) return json({ error: "body" }, 400);
      const saved = setRobotSign(this.robot, body.text, body.speed);
      if (!saved) return json({ error: "speed" }, 400);
      await this.persistRobot(Date.now(), true);
      this.fanout(null, [{ who: "all", obj: { t: "sign", text: saved.sign, speed: saved.speed } }]);
      return json(saved, 200);
    }
    if (url.pathname === "/admin/api/videos" && request.method === "POST") {
      const body = await readJson(request, 12000);
      if (!body) return json({ error: "body" }, 400);
      const view = applyVideos(this.videos, body);
      if (!view) return json({ error: "body" }, 400);
      if (view.error) return json({ error: view.error }, 400);
      await this.ctx.storage.put("videos", { items: this.videos.items });
      this.fanout(null, [{ who: "all", obj: view }]);
      return json({ urls: view.urls, lines: videoLines(this.videos) }, 200);
    }
    return new Response("not found", { status: 404 });
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/lobby/arrange" && request.method === "GET") {
      return json(this.arrange, 200, request);
    }
    if (url.pathname === "/lobby/music" && request.method === "GET") {
      const now = Date.now();
      const swept = this.sweepSolo(now);
      if (swept) await this.persistSolo();
      const ev = await this.noteMusic(this.roster(), now);
      if (ev) this.fanout(null, [{ who: "all", obj: ev }]);
      const view = musicView(this.music, now);
      Object.assign(view, signState(this.robot));
      view.videos = videoPack(this.videos);
      return json(view, 200, request);
    }
    // 只读人数：口径和馆内右上角那个数字一致（namedCount），不占座、不广播、不进名单。
    if (url.pathname === "/lobby/count" && request.method === "GET") {
      return json({ online: namedCount(this.roster()) }, 200);
    }
    if (url.pathname === "/lobby/beat") {
      if (request.method !== "POST") return new Response("method", { status: 405 });
      return this.beat(request);
    }
    if (url.pathname === "/lobby/leave") {
      if (request.method !== "POST") return new Response("method", { status: 405 });
      return this.leave(request);
    }
    if (url.pathname === "/lobby/hit") {
      if (request.method !== "POST") return new Response("method", { status: 405 });
      return this.noteHit(request);
    }
    if (url.pathname.startsWith("/admin/api/")) return this.admin(request);
    if (!allow(request.headers.get("Origin"))) return new Response("forbidden", { status: 403 });
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("sitopia lobby", { status: 200 });
    }
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.ctx.acceptWebSocket(server);
    const person = blankPerson(newId(), Date.now());
    person.ip = clientIp(request, this.token);
    server.serializeAttachment(person);
    const arrived = Date.now();
    const homing = pumpLift(this.lift, this.roster(), arrived);
    if (homing) this.fanout(null, [{ who: "all", obj: homing }]);
    await this.nudgeLift(arrived);
    const pending = await this.ctx.storage.getAlarm();
    if (pending == null) await this.ctx.storage.setAlarm(Date.now() + PING_MS);
    return new Response(null, { status: 101, webSocket: client });
  }

  retireSameSeat(ws, seat) {
    if (!seat) return;
    const sockets = this.ctx.getWebSockets();
    for (let i = 0; i < sockets.length; i++) {
      const other = sockets[i];
      if (other === ws) continue;
      const prev = other.deserializeAttachment();
      if (!prev || prev.gone || prev.seat !== seat) continue;
      prev.gone = true;
      other.serializeAttachment(prev);
      try {
        other.close(4000, "replaced");
      } catch {
        /* 旧连接已经在关。 */
      }
    }
  }

  async webSocketMessage(ws, message) {
    const person = ws.deserializeAttachment();
    if (!person || person.gone) return;
    let msg;
    try {
      const raw = typeof message === "string" ? message : new TextDecoder().decode(message);
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (!msg || typeof msg.t !== "string") return;
    const people = this.roster();
    people.set(person.id, person);
    const now = Date.now();
    const result = onClientMessage(people, this.log, person, msg, now, this.room());
    const turned = syncRobot(this.robot, people);
    if (turned) result.out.push({ who: "all", obj: turned });
    ws.serializeAttachment(person);
    if (person.seat) this.retireSameSeat(ws, person.seat);
    if (msg.t === "hi" && !result.close && person.seat && this.solo.delete(person.seat)) {
      await this.persistSolo();
    }
    if (!result.close) {
      const ev = await this.noteMusic(people, now);
      if (ev) result.out.push({ who: "all", obj: ev });
      const lift = pumpLift(this.lift, people, now);
      if (lift) result.out.push({ who: "all", obj: lift });
      attachMusic(result.out, this.music, now);
      attachVideos(result.out, this.videos);
      attachLift(result.out, this.lift);
      attachDesk(result.out, this.robot, this.notes);
    }
    this.fanout(ws, result.out);
    if (!result.close) await this.nudgeLift(now);
    if (!result.close && person.named && person.seat && (msg.t === "hi" || msg.t === "name")) {
      this.noteArrival({
        seat: person.seat,
        mode: "online",
        name: person.name,
        ip: person.ip,
        now,
      });
    }
    if (msg.t === "say" && result.out.length) await this.ctx.storage.put("log", this.log);
    if (msg.t === "note" && result.out.length) await this.ctx.storage.put("notes", this.notes);
    if (msg.t === "robot" || turned) await this.persistRobot(now, turned ? !this.robot.moving : false);
    if (result.close) {
      const kick = result.out.some((ev) => ev.obj && ev.obj.t === "kick");
      ws.close(kick ? 4001 : 1000, kick ? "kicked" : "full");
    }
  }

  async alarm() {
    const now = Date.now();
    this.liftAlarmAt = 0;
    const riding = pumpLift(this.lift, this.roster(), now);
    if (riding) this.fanout(null, [{ who: "all", obj: riding }]);
    const busy = liftBusy(this.lift);
    if (busy && this.pingAt && now - this.pingAt < PING_MS) {
      await this.persistLift(now);
      this.liftAlarmAt = now + 100;
      await this.ctx.storage.setAlarm(this.liftAlarmAt);
      return;
    }
    this.pingAt = now;
    const sockets = this.ctx.getWebSockets();
    let live = 0;
    for (let i = 0; i < sockets.length; i++) {
      const ws = sockets[i];
      const person = ws.deserializeAttachment();
      if (!person || person.gone) {
        try { ws.close(1000, "gone"); } catch { /* 已经在关。 */ }
        continue;
      }
      // 只有会回 ping 的页面才按静默掐线，免得旧页面在后台被当成掉线。
      if (person.pings && now - (person.seen || 0) > STALE_MS) {
        await this.forget(ws);
        try { ws.close(1001, "stale"); } catch { /* 已经在关。 */ }
        continue;
      }
      if (person.named && person.seat) {
        this.noteArrival({
          seat: person.seat,
          mode: "online",
          name: person.name,
          ip: person.ip,
          now: person.seen || now,
        });
      }
      live += 1;
      try {
        ws.send(JSON.stringify({ t: "ping" }));
      } catch {
        await this.forget(ws);
        try { ws.close(1001, "stale"); } catch { /* 已经在关。 */ }
      }
    }
    this.reconcileVisits(now);
    // 清理过期来访挪到心跳里做（自带一小时节流），
    // 原来只有人打开后台“来访”页才清，于是表只增不删、每次唤醒都要扫一遍。
    this.pruneVisitStore(now);
    this.pruneHits(now);
    const swept = this.sweepSolo(now);
    if (swept) await this.persistSolo();
    const ev = await this.noteMusic(this.roster(), now);
    if (live || ev) await this.persistMusic(now, !!ev);
    if (live || liftBusy(this.lift)) {
      const view = JSON.stringify(musicView(this.music, now));
      const open = this.ctx.getWebSockets();
      for (let i = 0; i < open.length; i++) {
        try { open[i].send(view); } catch { /* 这条连接已经断了。 */ }
      }
      await this.persistLift(now);
      const wait = liftBusy(this.lift) ? 100 : PING_MS;
      this.liftAlarmAt = liftBusy(this.lift) ? now + wait : 0;
      await this.ctx.storage.setAlarm(now + wait);
    }
  }

  async webSocketClose(ws) {
    await this.forget(ws);
  }

  async webSocketError(ws) {
    await this.forget(ws);
  }

  async forget(ws) {
    const person = ws.deserializeAttachment();
    if (!person || person.gone) return;
    const sockets = this.ctx.getWebSockets();
    for (let i = 0; i < sockets.length; i++) {
      if (sockets[i] === ws) continue;
      const other = sockets[i].deserializeAttachment();
      if (!other || other.gone || other.id !== person.id) continue;
      person.gone = true;
      ws.serializeAttachment(person);
      return;
    }
    const people = this.roster();
    people.set(person.id, person);
    const now = Date.now();
    const out = onLeave(people, person);
    const faceOff = clearRobotFace(this.robot, person.id);
    if (faceOff) out.push({ who: "all", obj: faceOff });
    const turned = syncRobot(this.robot, people);
    if (turned) out.push({ who: "all", obj: turned });
    if (person.named && person.seat) this.noteDeparture(person.seat, visitLeftAt(person.seen, now));
    const ev = await this.noteMusic(people, now);
    if (ev) out.push({ who: "all", obj: ev });
    const lift = pumpLift(this.lift, people, now);
    if (lift) out.push({ who: "all", obj: lift });
    ws.serializeAttachment(person);
    this.fanout(ws, out);
    if (turned) await this.persistRobot(now, true);
    if (lift) await this.persistLift(now);
    await this.nudgeLift(now);
  }
}

function preflight(request) {
  const origin = request.headers.get("Origin") || "";
  const headers = { allow: "POST, OPTIONS" };
  if (!allow(origin)) return new Response("forbidden", { status: 403, headers });
  headers["access-control-allow-origin"] = origin;
  headers["access-control-allow-methods"] = "POST, OPTIONS";
  headers["access-control-allow-headers"] = "content-type";
  headers["access-control-max-age"] = "86400";
  headers.vary = "Origin";
  return new Response(null, { status: 204, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const upgrade = request.headers.get("Upgrade");
    const websocket = upgrade && upgrade.toLowerCase() === "websocket";
    if (url.pathname === "/lobby/arrange") {
      if (request.method !== "GET") return new Response("method", { status: 405 });
      if (!allow(request.headers.get("Origin"))) return new Response("forbidden", { status: 403 });
      const stub = env.LOBBY.get(env.LOBBY.idFromName("hall"));
      return stub.fetch(request);
    }
    if (url.pathname === "/lobby/music") {
      if (request.method !== "GET") return new Response("method", { status: 405 });
      if (!allow(request.headers.get("Origin"))) return new Response("forbidden", { status: 403 });
      const stub = env.LOBBY.get(env.LOBBY.idFromName("hall"));
      return stub.fetch(request);
    }
    // 公开只读人数，给门户的徽章用。不查 Origin：这条不是给浏览器跨域调的，
    // 门户由服务端来取。人数变化很慢，先看 isolate 里的 30 秒 memo，
    // 再看 Cache API（workers.dev 上常常不生效），都落了空才叫醒 DO。
    if (url.pathname === "/lobby/count") {
      if (request.method !== "GET") return new Response("method", { status: 405 });
      const now = Date.now();
      if (countCachedBody && now - countCachedAt < COUNT_TTL_MS) return countReply(countCachedBody);
      const key = new Request(url.origin + "/lobby/count", { method: "GET" });
      try {
        const hit = await caches.default.match(key);
        if (hit) {
          const body = await hit.text();
          countCachedAt = now;
          countCachedBody = body;
          return countReply(body);
        }
      } catch {
        /* 缓存不可用就直接问。 */
      }
      const stub = env.LOBBY.get(env.LOBBY.idFromName("hall"));
      const live = await stub.fetch(key);
      if (!live.ok) return new Response("error", { status: 502 });
      const body = await live.text();
      countCachedAt = now;
      countCachedBody = body;
      try {
        await caches.default.put(key, countReply(body));
      } catch {
        /* 记不住就下次再问。 */
      }
      return countReply(body);
    }
    // 来路：昵称页用 sendBeacon 报一次。不查 Origin（beacon 本来就不等回执），
    // 真正干活的是 DO 里的 noteHit，这里只负责把请求送到同一个房间实例。
    if (url.pathname === "/lobby/hit") {
      if (request.method !== "POST") return new Response("method", { status: 405 });
      const stub = env.LOBBY.get(env.LOBBY.idFromName("hall"));
      return stub.fetch(request);
    }
    if (url.pathname === "/lobby/beat" || url.pathname === "/lobby/leave") {
      if (request.method === "OPTIONS") return preflight(request);
      if (request.method !== "POST") return new Response("method", { status: 405 });
      if (!allow(request.headers.get("Origin"))) return new Response("forbidden", { status: 403 });
      const stub = env.LOBBY.get(env.LOBBY.idFromName("hall"));
      return stub.fetch(request);
    }
    if (url.pathname.startsWith("/admin/api/")) {
      const token = env.ADMIN_TOKEN || "";
      const given = request.headers.get("X-Sitopia-Admin") || "";
      if (!token || !safeEqual(given, token)) return new Response("forbidden", { status: 403 });
      const headers = new Headers(request.headers);
      headers.set("X-Sitopia-Admin", "1");
      const init = { method: request.method, headers };
      if (request.method !== "GET" && request.method !== "HEAD") {
        init.body = request.body;
        init.duplex = "half";
      }
      const stub = env.LOBBY.get(env.LOBBY.idFromName("hall"));
      return stub.fetch(new Request(request.url, init));
    }
    if (url.pathname !== "/lobby") return new Response("not found", { status: 404 });
    if (!websocket) {
      return new Response("sitopia lobby", {
        status: 200,
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }
    if (!allow(request.headers.get("Origin"))) return new Response("forbidden", { status: 403 });
    const stub = env.LOBBY.get(env.LOBBY.idFromName("hall"));
    return stub.fetch(request);
  },
};
