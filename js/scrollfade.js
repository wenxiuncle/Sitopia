// 会滚的东西，上下两头各淡出一截，跟放映厅大屏卡播放列表（index.html 的 .clips-scroll +
// js/arthall.js 的 paintClipsFade）一个做法：mask 擦内容，不是往上盖白。
//
// 用法：滚动体在 index.html 里带 scroll-fade 类，本文件给它在「两头还有没露出来的内容」时挂
// .more-top / .more-bottom（样式的四个变量在 museum.css 里，跟 .clips-scroll 共用一组）。
// 类挂在滚动体自己身上，渐隐就钉在卡片两头，内容滚动时不动。
//
// 判据跟 paintClipsFade() 一样：scrollHeight - clientHeight 小于 2 时两头都不淡；
// scrollTop 大于 1 就算顶上还有内容；scrollTop 离底超过 1 就算底下还有内容。
// 内容会变（消息一条条进来、楼层表重建），所以除了 scroll 事件还看尺寸和子节点。

const PAD = 1;
// 每个元素只挂一次：滚到底、内容变、卡片开合都会重复走到这里。
const watchers = new WeakMap();

function paint(el) {
  const over = el.scrollHeight - el.clientHeight;
  if (over < 2) {
    el.classList.remove("more-top", "more-bottom");
    return;
  }
  el.classList.toggle("more-top", el.scrollTop > PAD);
  el.classList.toggle("more-bottom", el.scrollTop < over - PAD);
}

// 给一个滚动体挂上。重复调用同一个元素不会重复挂。
export function watchScrollFade(el) {
  if (!el || watchers.has(el)) return;
  const report = () => paint(el);
  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(report) : null;
  const mo = typeof MutationObserver === "function" ? new MutationObserver(report) : null;
  el.addEventListener("scroll", report, { passive: true });
  // 卡片本身尺寸变（窗口缩放、手机横竖屏）时重算。
  if (ro) ro.observe(el);
  // 内容变（消息进来、留言翻页、电梯楼层重建）时重算。
  if (mo) mo.observe(el, { childList: true, subtree: true, characterData: true });
  watchers.set(el, { report, ro, mo });
  paint(el);
}

export function unwatchScrollFade(el) {
  const w = el && watchers.get(el);
  if (!w) return;
  el.removeEventListener("scroll", w.report);
  w.ro?.disconnect();
  w.mo?.disconnect();
  watchers.delete(el);
  el.classList.remove("more-top", "more-bottom");
}

// 页面上静态带 scroll-fade 的都挂上。
export function watchScrollFades(root = document) {
  for (const el of root.querySelectorAll(".scroll-fade")) watchScrollFade(el);
}
