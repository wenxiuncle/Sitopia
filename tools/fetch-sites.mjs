import { access, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ASSIGN_IDS, HALLS, buildMuseum } from "../js/layout.js";
import { usableFrameImage } from "../js/meshes.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outFile = path.join(root, "data", "sites.json");
const blurbFile = path.join(root, "data", "blurbs.json");
const logFile = path.join(root, "data", "fetch-log.txt");
const endpoint = "https://youquhome.com/wp-json/wp/v2/posts";
const UA = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
  Accept: "application/json",
};

const BAD_HOST = /(^|\.)(youquhome\.com|gravatar\.com|wordpress\.(?:org|com)|wp\.com|w\.org|schema\.org|gmpg\.org|googleapis\.com|gstatic\.com|doubleclick\.net)$/i;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function decodeText(s) {
  return s
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&#x0*27;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => {
      const c = Number(n);
      return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => {
      const c = parseInt(n, 16);
      return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : "";
    })
    .replace(/\s+/g, " ")
    .trim();
}

function tidyUrl(href) {
  return href.replace(/&amp;/gi, "&").replace(/[),.;，。]+$/g, "").trim();
}

function hrefs(html) {
  const out = [];
  const re = /<a\b[^>]*?\bhref\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/gi;
  let m;
  while ((m = re.exec(html))) {
    const href = tidyUrl(m[1] || m[2] || m[3] || "");
    if (/^https?:\/\//i.test(href)) out.push(href);
  }
  return out;
}

function struckUrls(html) {
  const out = [];
  const re = /<del>\s*(https?:\/\/[^<\s]+)\s*<\/del>/gi;
  let m;
  while ((m = re.exec(html))) out.push(tidyUrl(m[1]));
  return out;
}

function bareUrls(html) {
  const out = [];
  const re = /https?:\/\/[^\s<"'，。]+/gi;
  let m;
  while ((m = re.exec(html))) out.push(tidyUrl(m[0]));
  return out;
}

function hostOk(href) {
  try {
    return !BAD_HOST.test(new URL(href).hostname);
  } catch {
    return false;
  }
}

function opening(html) {
  const more = html.search(/<!--\s*more\s*-->/i);
  const head = more >= 0 ? html.slice(0, more) : html.slice(0, 12000);
  const idx = head.indexOf("传送门");
  const windows = [];
  if (idx >= 0) {
    windows.push(head.slice(idx, idx + 2500));
    windows.push(head.slice(Math.max(0, idx - 600), idx));
  }
  windows.push(head);
  return { head, idx, windows };
}

function firstOk(urls) {
  for (let i = 0; i < urls.length; i++) if (hostOk(urls[i])) return urls[i];
  return "";
}

export function extractPortal(html) {
  const { windows } = opening(html);
  for (let i = 0; i < windows.length; i++) {
    const chunk = windows[i];
    const hit = firstOk(hrefs(chunk)) || firstOk(struckUrls(chunk)) || firstOk(bareUrls(chunk));
    if (hit) return hit;
  }
  return "";
}

export function markedDown(html) {
  const { head, idx } = opening(html);
  const chunk = idx >= 0 ? head.slice(idx, idx + 500) : "";
  return /已挂/.test(chunk);
}

const SKIP_IMG = /gravatar\.com|wp-includes|s\.w\.org|\/emoji\/|smilies|pixel\.gif|spacer|data:image|doubleclick|googlesyndication/i;

function attr(tag, name) {
  const re = new RegExp("\\b" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))", "i");
  const found = re.exec(tag);
  if (!found) return "";
  return (found[1] || found[2] || found[3] || "").replace(/&amp;/gi, "&").trim();
}

function srcOf(tag) {
  const direct = attr(tag, "src") || attr(tag, "data-src") || attr(tag, "data-lazy-src");
  if (/^https?:\/\//i.test(direct)) return direct;
  const set = attr(tag, "srcset");
  const first = (set.split(",")[0] || "").trim().split(/\s+/)[0] || "";
  return /^https?:\/\//i.test(first) ? first : "";
}

export function extractImage(html) {
  const re = /<img\b[^>]*>/gi;
  let found;
  while ((found = re.exec(html))) {
    const tag = found[0];
    const src = srcOf(tag);
    if (!src || SKIP_IMG.test(src)) continue;
    const w = Number(attr(tag, "width") || 0);
    const h = Number(attr(tag, "height") || 0);
    if (w > 0 && h > 0 && w < 48 && h < 48) continue;
    return src;
  }
  return "";
}

export function extractBlurb(html) {
  const more = html.search(/<!--\s*more\s*-->/i);
  let head = more >= 0 ? html.slice(0, more) : html.slice(0, 4000);
  head = head.replace(/<figure[\s\S]*?<\/figure>/gi, " ").replace(/<img\b[^>]*>/gi, " ");
  let text = decodeText(head);
  text = text.replace(/传送门\s*https?:\/\/\S+/g, " ").replace(/传送门/g, " ");
  text = text.replace(/已挂/g, " ");
  text = text.replace(/\s+/g, " ").trim();
  if (text.length > 150) {
    const cut = text.slice(0, 150);
    const p = Math.max(cut.lastIndexOf("。"), cut.lastIndexOf("！"), cut.lastIndexOf("？"), cut.lastIndexOf("!"), cut.lastIndexOf("?"));
    text = p >= 40 ? cut.slice(0, p + 1) : cut.replace(/\s+\S*$/, "") + "…";
  }
  return text;
}

async function getJson(url, emptyOn400) {
  let last;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(90000) });
      if (res.status === 400 && emptyOn400) return { items: [], pages: 0 };
      if (res.status === 429 || res.status >= 500) {
        last = new Error("HTTP " + res.status);
        await sleep(700 * attempt);
        continue;
      }
      if (!res.ok) throw new Error("HTTP " + res.status + " " + url);
      const pages = Number(res.headers.get("x-wp-totalpages") || 0);
      const items = await res.json();
      return { items, pages };
    } catch (err) {
      last = err;
      await sleep(700 * attempt);
    }
  }
  throw last;
}

async function fetchCategory(cat, after) {
  const posts = [];
  let pages = 1;
  for (let page = 1; page <= pages && page <= 80; page++) {
    let url = `${endpoint}?categories=${cat}&per_page=40&page=${page}&orderby=date&order=desc&_fields=id,date,date_gmt,link,title,content,categories`;
    if (after) url += `&after=${encodeURIComponent(after)}`;
    const { items, pages: reported } = await getJson(url, page > 1);
    if (reported) pages = reported;
    if (!items.length) break;
    for (let i = 0; i < items.length; i++) posts.push(items[i]);
    await appendLog(`${cat} page ${page}/${pages} +${items.length}\n`);
    if (items.length < 40) break;
    await sleep(60);
  }
  return posts;
}

async function appendLog(line) {
  await mkdir(path.dirname(logFile), { recursive: true });
  const { appendFile } = await import("node:fs/promises");
  await appendFile(logFile, line);
}

function knownCats(categories) {
  const found = [];
  const list = Array.isArray(categories) ? categories : [];
  for (let i = 0; i < list.length; i++) {
    const n = Number(list[i]);
    for (let h = 0; h < HALLS.length; h++) {
      if (HALLS[h].cat === n && found.indexOf(n) < 0) found.push(n);
    }
  }
  return found;
}

function toSite(post, cat) {
  const html = post.content && post.content.rendered ? post.content.rendered : "";
  const title = decodeText(post.title && post.title.rendered ? post.title.rendered : "");
  const site = {
    id: post.id,
    title,
    blurb: extractBlurb(html),
    portal: extractPortal(html),
    article: post.link,
    cat,
  };
  if (typeof post.date === "string" && post.date) site.date = post.date;
  if (typeof post.date_gmt === "string" && post.date_gmt) site.gmt = post.date_gmt;
  const cats = knownCats(post.categories);
  if (cats.length) site.cats = cats;
  const image = usableFrameImage(extractImage(html));
  if (image) site.image = image;
  if (markedDown(html)) site.down = true;
  return site;
}

function gmtMinusOne(gmt) {
  const ms = Date.parse(gmt.endsWith("Z") ? gmt : gmt + "Z");
  if (Number.isNaN(ms)) return gmt;
  return new Date(ms - 1000).toISOString().slice(0, 19);
}

// 有 gmt 就从最新一篇的前一秒接着拉。老清单没有逐篇时间时，用上次整包的日期。
export function sinceCursor(data) {
  const sites = data && data.sites ? data.sites : [];
  let max = "";
  for (let i = 0; i < sites.length; i++) {
    const gmt = sites[i] && sites[i].gmt;
    if (typeof gmt === "string" && gmt > max) max = gmt;
  }
  if (max) return gmtMinusOne(max);
  const day = data && data.fetched;
  if (typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day)) return day + "T00:00:00";
  return "";
}

export function mergeFresh(sites, fresh) {
  const next = sites.slice();
  const order = [];
  for (let i = 0; i < ASSIGN_IDS.length; i++) {
    const hall = HALLS.find((item) => item.id === ASSIGN_IDS[i]);
    if (hall) order.push(hall.cat);
  }
  for (let h = 0; h < order.length; h++) {
    const cat = order[h];
    const group = [];
    for (let i = 0; i < fresh.length; i++) if (fresh[i].cat === cat) group.push(fresh[i]);
    if (!group.length) continue;
    let at = -1;
    for (let i = 0; i < next.length; i++) {
      if (next[i].cat === cat) {
        at = i;
        break;
      }
    }
    if (at < 0) {
      at = next.length;
      for (let i = 0; i < next.length; i++) {
        if (order.indexOf(next[i].cat) > h) {
          at = i;
          break;
        }
      }
    }
    for (let i = 0; i < group.length; i++) next.splice(at + i, 0, group[i]);
  }
  return next;
}

async function fillFrameImages(sites) {
  const built = buildMuseum(sites);
  const wanted = [];
  const seen = new Set();
  for (let i = 0; i < built.frames.length; i++) {
    const site = sites[built.frames[i].siteIndex];
    if (!site || seen.has(site.id)) continue;
    seen.add(site.id);
    wanted.push(site);
  }
  let got = 0;
  let missing = 0;
  for (let i = 0; i < wanted.length; i += 20) {
    const slice = wanted.slice(i, i + 20);
    const ids = slice.map((site) => site.id).join(",");
    const url = `${endpoint}?include=${ids}&per_page=${slice.length}&_fields=id,content`;
    const { items } = await getJson(url);
    const list = Array.isArray(items) ? items : [];
    const byId = new Map();
    for (let n = 0; n < list.length; n++) byId.set(list[n].id, list[n]);
    for (let n = 0; n < slice.length; n++) {
      const site = slice[n];
      const post = byId.get(site.id);
      const html = post && post.content && post.content.rendered ? post.content.rendered : "";
      const remote = usableFrameImage(extractImage(html));
      if (!remote) {
        delete site.image;
        missing++;
        continue;
      }
      site.image = remote;
      got++;
    }
    console.log(`images ${Math.min(i + 20, wanted.length)}/${wanted.length}`);
    await sleep(80);
  }
  return { got, missing };
}

async function keepImages(sites) {
  let old;
  try {
    old = JSON.parse(await readFile(outFile, "utf8"));
  } catch {
    return;
  }
  const map = new Map();
  const list = old.sites || [];
  for (let i = 0; i < list.length; i++) {
    const image = usableFrameImage(list[i] && list[i].image);
    if (!image) continue;
    if (/^https:\/\//i.test(image)) {
      map.set(list[i].id, image);
      continue;
    }
    try {
      await access(path.join(root, image));
      map.set(list[i].id, image);
    } catch {
      // 本地文件已经不在。
    }
  }
  for (let i = 0; i < sites.length; i++) {
    if (sites[i].image) continue;
    const image = map.get(sites[i].id);
    if (image) sites[i].image = image;
  }
}

async function refreshFrameImages() {
  const data = JSON.parse(await readFile(outFile, "utf8"));
  const result = await fillFrameImages(data.sites);
  data.frameImages = result.got;
  await writePack(data);
  console.log(`frame images ${result.got} missing ${result.missing}`);
  console.log(outFile);
}

async function readExisting() {
  try {
    return JSON.parse(await readFile(outFile, "utf8"));
  } catch {
    return null;
  }
}

async function collect(after) {
  const byCat = new Map();
  for (let i = 0; i < HALLS.length; i++) {
    const hall = HALLS[i];
    const posts = await fetchCategory(hall.cat, after);
    byCat.set(hall.cat, posts);
    console.log(`${hall.name} ${posts.length}`);
  }
  return byCat;
}

function assignPosts(byCat, seen) {
  const sites = [];
  for (let i = 0; i < ASSIGN_IDS.length; i++) {
    const hall = HALLS.find((item) => item.id === ASSIGN_IDS[i]);
    const posts = byCat.get(hall.cat) || [];
    for (let p = 0; p < posts.length; p++) {
      if (seen.has(posts[p].id)) continue;
      const site = toSite(posts[p], hall.cat);
      if (!site.title || !site.article) continue;
      seen.add(posts[p].id);
      sites.push(site);
    }
  }
  return sites;
}

// 介绍文字单独一份：首屏的 sites.json 只留逛楼要用的字（两千多条介绍能到四百多 KB），
// 点开画框时才去取 blurbs.json。两份都由这里写，免得哪天只改了其中一份。
// previous 是上一版 blurbs.json：这一轮没带介绍的老条目（比如 --images 只补配图时）要留着。
export function splitBlurbs(data, previous) {
  const map = Object.create(null);
  const old = previous && previous.blurbs && typeof previous.blurbs === "object" ? previous.blurbs : null;
  if (old) {
    const keys = Object.keys(old);
    for (let i = 0; i < keys.length; i++) map[keys[i]] = old[keys[i]];
  }
  const sites = [];
  for (let i = 0; i < data.sites.length; i++) {
    const site = data.sites[i];
    const text = typeof site.blurb === "string" ? site.blurb : "";
    if (text) map[site.id] = text;
    const copy = { ...site };
    delete copy.blurb;
    sites.push(copy);
  }
  // 已经不在清单里的 id 不往下留，免得这份文件只涨不跌。
  const blurbs = {};
  let count = 0;
  for (let i = 0; i < sites.length; i++) {
    const key = String(sites[i].id);
    const text = map[key];
    if (!text) continue;
    blurbs[key] = text;
    count++;
  }
  return {
    sites: { ...data, sites },
    blurbs: { source: data.source, fetched: data.fetched, count, blurbs },
  };
}

async function readBlurbs() {
  try {
    return JSON.parse(await readFile(blurbFile, "utf8"));
  } catch {
    return null;
  }
}

async function writePack(data) {
  const split = splitBlurbs(data, await readBlurbs());
  // 先写介绍再写清单：清单里没有 blurb 了，介绍这份先落盘，画框上才总有字。
  const blurbTmp = blurbFile + ".tmp";
  await writeFile(blurbTmp, JSON.stringify(split.blurbs));
  await rename(blurbTmp, blurbFile);
  const tmp = outFile + ".tmp";
  await writeFile(tmp, JSON.stringify(split.sites));
  await rename(tmp, outFile);
  console.log(`blurbs ${split.blurbs.count}`);
}

function pack(sites) {
  let missingPortal = 0;
  for (let i = 0; i < sites.length; i++) if (!sites[i].portal) missingPortal++;
  return {
    source: "https://youquhome.com/",
    fetched: new Date().toISOString().slice(0, 10),
    count: sites.length,
    missingPortal,
    sites,
  };
}

async function main() {
  const full = process.argv.includes("--full");
  await mkdir(path.dirname(outFile), { recursive: true });
  await writeFile(logFile, `start ${new Date().toISOString()}\n`);
  const existing = await readExisting();
  const cursor = !full && existing ? sinceCursor(existing) : "";
  if (cursor) {
    console.log(`since ${cursor}`);
    const seen = new Set();
    const old = existing.sites || [];
    for (let i = 0; i < old.length; i++) seen.add(old[i].id);
    const fresh = assignPosts(await collect(cursor), seen);
    console.log(`new ${fresh.length}`);
    if (!fresh.length) {
      console.log("unchanged");
      return;
    }
    const sites = mergeFresh(old, fresh);
    const data = pack(sites);
    await writePack(data);
    console.log(`sites ${sites.length} missingPortal ${data.missingPortal}`);
    console.log(outFile);
    return;
  }
  console.log(full ? "full" : "full, no cursor");
  const sites = assignPosts(await collect(""), new Set());
  await keepImages(sites);
  const data = pack(sites);
  await writePack(data);
  console.log(`sites ${sites.length} missingPortal ${data.missingPortal}`);
  console.log(outFile);
}

const entry = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (entry && path.resolve(fileURLToPath(import.meta.url)) === entry) {
  const run = process.argv.includes("--images") ? refreshFrameImages : main;
  run().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
