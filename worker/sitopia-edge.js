// sitopia.youquhome.com 的入口壳。
// 展厅本体已经搬到 Sitopia Project 账号的 Pages 项目 `sitopia`（sitopia-a0f.pages.dev）。
// 但 youquhome.com 这个 zone 还在 Youquhome 账号，跨账号 CNAME 会被 Cloudflare 拒
// （Error 1014 CNAME Cross-User Banned），所以这个域名不能直接指过去。
// 这台 Worker 先把请求接住，再自己去取新站，对外地址仍是 sitopia.youquhome.com。
//
// 回退：删掉这台 Worker / 它的 route，流量会自动回到 Youquhome 账号里原来的
// Pages 项目 `sitopia`（sitopia-osj.pages.dev），那个项目不删。

const UPSTREAM = "sitopia-a0f.pages.dev";

export default {
  async fetch(request) {
    const url = new URL(request.url);
    url.protocol = "https:";
    url.hostname = UPSTREAM;
    const res = await fetch(new Request(url, request));
    const out = new Response(res.body, res);
    out.headers.set("x-sitopia-edge", UPSTREAM);
    return out;
  },
};
