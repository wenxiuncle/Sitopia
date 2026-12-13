import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { attachLobby } from "./lobby.mjs";
import { adminTokenState, handleLocalAdmin } from "./admin-local.mjs";
import { biliPageDuration } from "./bili-duration.mjs";
import { biliPlayUrl } from "./bili-play.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".gif": "image/gif",
  ".avif": "image/avif",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
};
const port = Number(process.env.PORT) || 4173;

let lobby;
function writeJson(res, status, body) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(body));
}

// 浏览器直接问 B 站会被来源页拦住。本地服务代问分页时长，外链播完才能按时收画面。
function handleBiliDuration(url, res) {
  const bvid = url.searchParams.get("bvid") || "";
  const aid = url.searchParams.get("aid") || "";
  const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
  if (!/^BV[0-9A-Za-z]+$/.test(bvid) && !/^\d{1,16}$/.test(aid)) {
    writeJson(res, 400, { duration: 0 });
    return;
  }
  biliPageDuration(bvid, aid, page).then((duration) => writeJson(res, 200, { duration }));
}

// 本地服务代问 B 站播放地址，幕布的 <video> 直接放：没有片尾推荐页，结束时间也准。
function handleBiliPlay(url, res) {
  const bvid = url.searchParams.get("bvid") || "";
  const aid = url.searchParams.get("aid") || "";
  const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
  if (!/^BV[0-9A-Za-z]+$/.test(bvid) && !/^\d{1,16}$/.test(aid)) {
    writeJson(res, 400, { url: "", duration: 0, quality: 0 });
    return;
  }
  biliPlayUrl(bvid, aid, page).then((info) => writeJson(res, 200, info));
}

const server = http.createServer((req, res) => {
  if (lobby && handleLocalAdmin(req, res, lobby)) return;
  const url = new URL(req.url, "http://127.0.0.1");
  if (url.pathname === "/bili-duration") {
    handleBiliDuration(url, res);
    return;
  }
  if (url.pathname === "/bili-play") {
    handleBiliPlay(url, res);
    return;
  }
  let rel = decodeURIComponent(url.pathname);
  if (rel.endsWith("/")) rel += "index.html";
  const file = path.normalize(path.join(root, rel));
  if (!file.startsWith(root)) {
    res.writeHead(403);
    res.end();
    return;
  }
  const send = (target) => {
    fs.readFile(target, (err, buf) => {
      // 和 Cloudflare Pages 一样：/copyright 找不到时再试 copyright.html
      if (err && !path.extname(target)) return send(target + ".html");
      if (err) {
        res.writeHead(404);
        res.end("not found");
        return;
      }
      const ext = path.extname(target);
      res.writeHead(200, {
        "Content-Type": types[ext] || "application/octet-stream",
        "Cache-Control": "no-cache",
      });
      res.end(buf);
    });
  };
  send(file);
});

lobby = attachLobby(server);

server.listen(port, "127.0.0.1", () => {
  console.log(`http://127.0.0.1:${port}/`);
  const state = adminTokenState();
  if (!state.ready) {
    console.log("后台口令没设置：放一个 .admin-token，或设 MUSEUM_ADMIN_TOKEN，再重启。");
    return;
  }
  console.log(state.source === "env" ? "后台口令来自 MUSEUM_ADMIN_TOKEN。" : "后台口令来自 .admin-token。");
});
