import crypto from "node:crypto";
import {
  PEOPLE_CAP,
  MAX_PEOPLE,
  adminPeople,
  cleanArrange,
  beginVisit,
  blankPerson,
  cleanDay,
  cleanIp,
  cleanMax,
  cleanSeat,
  createVisitBook,
  finishVisit,
  forgetSolo,
  kickSpan,
  kickUntil,
  namedCount,
  applyMusicDesk,
  attachMusic,
  attachVideos,
  attachDesk,
  blankMusic,
  blankRobot,
  setRobotSign,
  signState,
  applyVideos,
  blankVideos,
  videoLines as videoLinesOf,
  videoPack,
  musicDesk,
  musicView,
  onClientMessage,
  onLeave,
  pruneBook,
  pruneKicks,
  pruneSolo,
  rememberSolo,
  shanghaiDay,
  syncMusic,
  syncRobot,
  attachLift,
  createSharedLift,
  liftShouldRun,
  pumpLift,
  visitLeftAt,
  visitTrend,
  visitsOnDay,
  HIT_KEEP_DAYS,
  SELF_HOSTS,
  buildSourceDaily,
  buildSourceStats,
  shiftDay,
  sourceOf,
  deskView,
  dropNote,
  dropSay,
  clearRobotFace,
} from "./room.mjs";

const GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

function encodeFrame(opcode, payload) {
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function encodeText(text) {
  return encodeFrame(0x1, Buffer.from(text));
}

function closeSocket(socket, code, reason) {
  const why = Buffer.from(String(reason || ""));
  const payload = Buffer.alloc(2 + why.length);
  payload.writeUInt16BE(code, 0);
  why.copy(payload, 2);
  try {
    socket.write(encodeFrame(0x8, payload));
    socket.end();
  } catch {
    socket.destroy();
  }
}

export function attachLobby(server) {
  const people = new Map();
  const log = [];
  const solo = new Map();
  const visits = createVisitBook();
  // 来路：key 是「日期|地址」，同一个地址一天只有一行，views 累加。
  const hits = new Map();
  let arrange = cleanArrange(null);
  const room = { maxPeople: MAX_PEOPLE, kicks: {}, music: blankMusic(Date.now()), videos: blankVideos(), robot: blankRobot(), notes: [], lift: createSharedLift(Date.now()) };

  function touchMusic(now) {
    const at = now || Date.now();
    settleSolo(at);
    syncMusic(room.music, people, solo, at);
    const view = musicView(room.music, at);
    broadcast(view);
    return view;
  }

  function settleSolo(now) {
    const expired = [];
    pruneSolo(solo, now, expired);
    for (let i = 0; i < expired.length; i++) {
      const row = expired[i];
      finishVisit(visits, row.seat, visitLeftAt(row.seen, now));
    }
    return expired.length;
  }

  function arrive(person, mode, now) {
    if (!person || !person.named || !person.seat) return;
    beginVisit(visits, {
      seat: person.seat,
      mode,
      name: person.name,
      ip: person.ip,
      now: now || Date.now(),
    });
  }

  function depart(seat, seen, now) {
    finishVisit(visits, seat, visitLeftAt(seen, now || Date.now()));
  }

  function send(socket, obj) {
    if (socket.destroyed) return;
    try {
      socket.write(encodeText(JSON.stringify(obj)));
    } catch {
      socket.destroy();
    }
  }

  function broadcast(obj, exceptId) {
    const frame = encodeText(JSON.stringify(obj));
    for (const person of people.values()) {
      if (person.id === exceptId || person.socket.destroyed) continue;
      try {
        person.socket.write(frame);
      } catch {
        person.socket.destroy();
      }
    }
  }

  function deliver(person, result) {
    const drop = result.drop || [];
    for (let i = 0; i < drop.length; i++) {
      const prev = drop[i];
      if (!prev || !prev.socket || prev.socket.destroyed) continue;
      prev.socket.destroy();
    }
    for (let i = 0; i < result.out.length; i++) {
      const ev = result.out[i];
      if (ev.who === "self") send(person.socket, ev.obj);
      else if (ev.who === "others") broadcast(ev.obj, person.id);
      else broadcast(ev.obj);
    }
    if (result.close) {
      const kick = result.out.some((ev) => ev.obj && ev.obj.t === "kick");
      closeSocket(person.socket, kick ? 4001 : 1000, kick ? "kicked" : "full");
    }
  }

  function drop(person) {
    if (!person || person.gone) return;
    // 身份已经交给新连接时，旧套接字关掉不能再广播离开。
    if (people.get(person.id) !== person) {
      person.gone = true;
      return;
    }
    const out = onLeave(people, person);
    const faceOff = clearRobotFace(room.robot, person.id);
    if (faceOff) out.push({ who: "all", obj: faceOff });
    const turned = syncRobot(room.robot, people);
    if (turned) out.push({ who: "all", obj: turned });
    if (person.named && person.seat) depart(person.seat, person.seen, Date.now());
    const at = Date.now();
    const music = syncMusic(room.music, people, solo, at);
    if (music) out.push({ who: "all", obj: music });
    const lift = pumpLift(room.lift, people, at);
    if (lift) out.push({ who: "all", obj: lift });
    for (let i = 0; i < out.length; i++) broadcast(out[i].obj);
    if (!person.socket.destroyed) person.socket.destroy();
  }

  function onText(person, raw) {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (!msg || typeof msg.t !== "string") return;
    const now = Date.now();
    const result = onClientMessage(people, log, person, msg, now, room);
    const turned = syncRobot(room.robot, people);
    if (turned) result.out.push({ who: "all", obj: turned });
    if (msg.t === "hi" && !result.close && person.seat) solo.delete(person.seat);
    const music = syncMusic(room.music, people, solo, now);
    if (music) result.out.push({ who: "all", obj: music });
    const lift = pumpLift(room.lift, people, now);
    if (lift) result.out.push({ who: "all", obj: lift });
    attachMusic(result.out, room.music, now);
    attachVideos(result.out, room.videos);
    attachLift(result.out, room.lift);
    attachDesk(result.out, room.robot, room.notes);
    if (!result.close && person.named && person.seat && (msg.t === "hi" || msg.t === "name")) {
      arrive(person, "online", now);
    }
    deliver(person, result);
  }

  function adopt(socket) {
    const person = blankPerson(crypto.randomBytes(3).toString("hex"), Date.now());
    person.socket = socket;
    person.buf = null;
    socket.on("data", (chunk) => {
      person.buf = person.buf ? Buffer.concat([person.buf, chunk]) : chunk;
      if (person.buf.length > 65536) {
        socket.destroy();
        return;
      }
      for (;;) {
        if (!person.buf || person.buf.length < 2) return;
        const b0 = person.buf[0];
        const b1 = person.buf[1];
        if ((b0 & 0x70) !== 0 || (b0 & 0x80) === 0) {
          socket.destroy();
          return;
        }
        const opcode = b0 & 0x0f;
        let len = b1 & 0x7f;
        let off = 2;
        if (len === 126) {
          if (person.buf.length < 4) return;
          len = person.buf.readUInt16BE(2);
          off = 4;
        } else if (len === 127) {
          if (person.buf.length < 10) return;
          const big = person.buf.readBigUInt64BE(2);
          if (big > 16384n) {
            socket.destroy();
            return;
          }
          len = Number(big);
          off = 10;
        }
        if (len > 16384) {
          socket.destroy();
          return;
        }
        const masked = (b1 & 0x80) !== 0;
        if (!masked) {
          socket.destroy();
          return;
        }
        if (person.buf.length < off + 4 + len) return;
        const mask = person.buf.subarray(off, off + 4);
        const payload = Buffer.from(person.buf.subarray(off + 4, off + 4 + len));
        for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
        person.buf = person.buf.subarray(off + 4 + len);
        if (opcode === 0x8) {
          socket.end();
          return;
        }
        if (opcode === 0x9) {
          person.seen = Date.now();
          try {
            socket.write(encodeFrame(0xa, payload));
          } catch {
            socket.destroy();
          }
          continue;
        }
        if (opcode === 0xa) {
          // 页面在后台时走动停了，浏览器仍会回 pong。算作还在，免得掐线重连，别人看见离开又进入。
          person.seen = Date.now();
          continue;
        }
        if (opcode === 0x1) onText(person, payload.toString("utf8"));
      }
    });
    socket.on("close", () => drop(person));
    socket.on("error", () => drop(person));
    people.set(person.id, person);
    return person;
  }

  function onUpgrade(req, socket) {
    let pathname = "";
    try {
      pathname = new URL(req.url, "http://127.0.0.1").pathname;
    } catch {
      socket.destroy();
      return;
    }
    if (pathname !== "/lobby") {
      socket.destroy();
      return;
    }
    const key = req.headers["sec-websocket-key"];
    if (!key || Array.isArray(key)) {
      socket.destroy();
      return;
    }
    const accept = crypto.createHash("sha1").update(key + GUID).digest("base64");
    const person = adopt(socket);
    person.ip = cleanIp(String(req.socket.remoteAddress || "").replace(/^::ffff:/, ""));
    socket.write(
      "HTTP/1.1 101 Switching Protocols\r\n" +
      "Upgrade: websocket\r\n" +
      "Connection: Upgrade\r\n" +
      "Sec-WebSocket-Accept: " + accept + "\r\n\r\n",
    );
  }

  server.on("upgrade", onUpgrade);
  const liftTimer = setInterval(() => {
    if (!liftShouldRun(room.lift, people)) return;
    const view = pumpLift(room.lift, people, Date.now());
    if (view) broadcast(view);
  }, 100);
  liftTimer.unref();

  const timer = setInterval(() => {
    const now = Date.now();
    const ping = encodeFrame(0x9, Buffer.alloc(0));
    for (const person of people.values()) {
      if (now - person.seen > 45000) {
        person.socket.destroy();
        continue;
      }
      if (person.socket.destroyed) continue;
      try {
        person.socket.write(ping);
      } catch {
        person.socket.destroy();
      }
    }
    if (people.size || solo.size) touchMusic(now);
  }, 20000);
  timer.unref();

  return {
    close() {
      clearInterval(liftTimer);
      clearInterval(timer);
      server.off("upgrade", onUpgrade);
      for (const person of Array.from(people.values())) person.socket.destroy();
    },
    beat(msg, ip) {
      const now = Date.now();
      const until = kickUntil(room.kicks, cleanSeat(msg && msg.seat), now);
      if (until) return { status: 403, body: { t: "kick", until } };
      const result = rememberSolo(solo, msg, now, cleanIp(ip));
      if (result.error) return { status: 400, body: { error: result.error } };
      beginVisit(visits, {
        seat: result.row.seat,
        mode: "solo",
        name: result.row.name,
        ip: result.row.ip,
        now,
      });
      settleSolo(now);
      const music = syncMusic(room.music, people, solo, now);
      if (music) broadcast(music);
      return { status: 200, body: { ok: true, music: musicView(room.music, now), videos: videoPack(room.videos), ...signState(room.robot) } };
    },
    leave(msg) {
      const now = Date.now();
      const seat = cleanSeat(msg && msg.seat);
      finishVisit(visits, seat, now);
      forgetSolo(solo, seat);
      const music = syncMusic(room.music, people, solo, now);
      if (music) broadcast(music);
      return { status: 200, body: { ok: true, music: musicView(room.music, now) } };
    },
    music() {
      const now = Date.now();
      settleSolo(now);
      const music = syncMusic(room.music, people, solo, now);
      if (music) broadcast(music);
      const view = musicView(room.music, now);
      Object.assign(view, signState(room.robot));
      view.videos = videoPack(room.videos);
      return view;
    },
    musicSettings() {
      return musicDesk(room.music);
    },
    setMusic(body) {
      const view = applyMusicDesk(room.music, body, Date.now());
      if (!view) return null;
      broadcast(view);
      return musicDesk(room.music);
    },
    desk() {
      return deskView(log, room.notes);
    },
    dropDesk(body) {
      const kind = body && body.kind;
      const gone = kind === "chat" ? dropSay(log, body) : kind === "note" ? dropNote(room.notes, body) : null;
      if (!gone) return null;
      broadcast(gone);
      return gone;
    },
    state() {
      const now = Date.now();
      room.kicks = pruneKicks(room.kicks, now);
      settleSolo(now);
      return {
        max: room.maxPeople,
        cap: PEOPLE_CAP,
        inHall: namedCount(people),
        now,
        people: adminPeople(people, solo, now),
        ...signState(room.robot),
        videos: videoLinesOf(room.videos),
      };
    },
    setVideos(text) {
      const view = applyVideos(room.videos, { text });
      if (!view || view.error) return view;
      broadcast(view);
      return view;
    },
    videoLines() {
      return videoLinesOf(room.videos);
    },
    setSign(text, speed) {
      const saved = setRobotSign(room.robot, text, speed);
      if (!saved) return null;
      broadcast({ t: "sign", text: saved.sign, speed: saved.speed });
      return saved;
    },
    visits(day) {
      const now = Date.now();
      settleSolo(now);
      pruneBook(visits, now);
      const clean = cleanDay(day) || shanghaiDay(now);
      const page = visitsOnDay(visits, clean, 500);
      return {
        day: clean,
        keepDays: 90,
        now,
        truncated: page.truncated,
        visits: page.visits,
        trend: visitTrend(visits, now),
      };
    },
    hit(body, ip) {
      const now = Date.now();
      const who = cleanIp(ip) || "unknown";
      const day = shanghaiDay(now);
      const key = day + "|" + who;
      const row = hits.get(key);
      if (row) {
        row.views += 1;
        row.ts = now;
      } else {
        hits.set(key, {
          day,
          src: sourceOf(body && body.q, body && body.ref, SELF_HOSTS),
          views: 1,
          ts: now,
        });
      }
      const keep = shiftDay(day, -HIT_KEEP_DAYS);
      for (const [old, item] of hits) if (item.day < keep) hits.delete(old);
      return { status: 200, body: { ok: true } };
    },
    sources(days) {
      const grouped = new Map();
      for (const row of hits.values()) {
        const key = row.day + "|" + row.src;
        let acc = grouped.get(key);
        if (!acc) {
          acc = { day: row.day, src: row.src, uv: 0, pv: 0 };
          grouped.set(key, acc);
        }
        acc.uv += 1;
        acc.pv += row.views;
      }
      return buildSourceStats(Array.from(grouped.values()), Date.now(), Number(days) || 30);
    },
    sourcesDaily(src) {
      const grouped = new Map();
      for (const row of hits.values()) {
        const key = row.day + "|" + row.src;
        let acc = grouped.get(key);
        if (!acc) {
          acc = { day: row.day, src: row.src, uv: 0, pv: 0 };
          grouped.set(key, acc);
        }
        acc.uv += 1;
        acc.pv += row.views;
      }
      return buildSourceDaily(Array.from(grouped.values()), Date.now(), src);
    },
    arrange() {
      return arrange;
    },
    setArrange(body) {
      arrange = cleanArrange(body);
      return arrange;
    },
    setMax(n) {
      const clean = cleanMax(n);
      if (!clean) return 0;
      room.maxPeople = clean;
      return clean;
    },
    kick(body) {
      const now = Date.now();
      let seat = cleanSeat(body && body.seat);
      const id = body && typeof body.id === "string" ? body.id.slice(0, 16) : "";
      if (!seat && id) {
        for (const person of people.values()) {
          if (!person.gone && person.id === id && person.seat) {
            seat = person.seat;
            break;
          }
        }
      }
      if (!seat && !id) return 0;
      const until = now + kickSpan(body && body.minutes);
      if (seat) {
        room.kicks[seat] = until;
        finishVisit(visits, seat, now);
        forgetSolo(solo, seat);
      }
      for (const person of Array.from(people.values())) {
        if (person.gone || !person.socket || person.socket.destroyed) continue;
        const match = (seat && person.seat === seat) || (id && person.id === id);
        if (!match) continue;
        send(person.socket, { t: "kick", until });
        closeSocket(person.socket, 4001, "kicked");
      }
      return until;
    },
  };
}
