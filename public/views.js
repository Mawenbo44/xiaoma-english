import { training } from "./training.js";
import { pronunciation } from "./pronunciation.js";
import { rates } from "./ui.js";
import { account, chatView, aiButton } from "./ai.js";
import { state as s, legacy } from "./store.js";
import { cards, nav, topics, dict, sample, vocab } from "./lesson.js";
import { esc, I, btn, smallBtn, sound, view, $ } from "./ui.js";
export const key = (word) => word.toLowerCase();
export const starred = (w) => s.stars.some((x) => key(x) === key(w));
export function task() {
  return s.page === "today"
    ? "word" + s.index
    : s.topic === 3
      ? "post" + s.article
      : "topic" + s.topic;
}
export const ui = { filter: "全部", search: "", cn: false };
export function controls() {
  const select = (k, label, items, unit) =>
    `<select aria-label="${label}" data-set="${k}">${items.map((v) => `<option value="${v}" ${v === s[k] ? "selected" : ""}>${v ? v + " " + unit : "连续"}</option>`).join("")}</select>`;
  return `<div class="tabs">${[1, 0.7, 0.5].map((rate, i) => `<button data-rate="${rate}">${["正常", "慢速", "超慢"][i]} ${rate.toFixed(1)}×</button>`).join("")}</div>
 <div class="opts"><label>重复${select("n", "重复次数", [1, 3, 5, 0], "次")}</label><button class="counter" data-act="stop" data-count aria-live="polite" hidden></button><label>间隔${select("gap", "跟读间隔", [2, 4, 6], "秒")}</label></div>
 <div class="audioError" role="status" hidden>暂时无法朗读，可先看文字，检查英语语音包或网络后再点播放。</div>`;
}
function words(text, highlight = "") {
  const pattern = /([a-zA-Z]+(?:['’-][a-zA-Z]+)*)/g;
  const start = highlight ? key(text).indexOf(key(highlight)) : -1;
  let offset = 0;
  return text
    .split(pattern)
    .map((w, i) => {
      const hit =
        start >= 0 && offset >= start && offset < start + highlight.length;
      offset += w.length;
      return i % 2
        ? `<button class="word ${hit ? "key" : ""}" data-word="${esc(w)}">${esc(w)}</button>`
        : esc(w);
    })
    .join("");
}
function recorder(target) {
  return `<div class="recrow">${btn("record", "录音跟读", "pink", "mic")}${btn("listen", "回听录音", "", "today")}</div><p id="note" role="status"></p>${target ? pronunciation(target) : ""}`;
}
function translation(zh) {
  return `<button class="sm" data-act="cn">${ui.cn ? "隐藏" : "显示"}中文</button><p class="under" id="translation" ${ui.cn ? "" : "hidden"}>${zh}</p>`;
}
function answer(label) {
  return `<textarea class="field" id="response" rows="2" aria-label="英文回答" placeholder="试着用英语表达…">${esc(s.drafts[task()] || "")}</textarea>${btn("submit", label, "full lime")}`;
}
function tape(w, m) {
  return `<div class="deck">
 <div class="tape">
 <button class="big ${w.length > 10 ? "long" : ""}" data-term="${w}" aria-label="单独朗读 ${w}">${w}</button><div class="meaning">${m}</div>
 <div class="mechanism"><div class="spools"><div class="reel"></div><div class="equal">${Array.from({ length: 13 }, (_, i) => `<i style="--h:${[9, 16, 26, 13, 21, 31, 15][i % 7]}px;--d:-${i * 0.13}s"></i>`).join("")}</div><div class="reel"></div></div></div>
 <div class="tapeFoot">SIDE A　/　DAILY ENGLISH</div></div>
 <div class="ctrl">${smallBtn("star", "heart", "收藏当前词", "side", starred(w))}${smallBtn("prev", "prev", "上一个", "side", true)}${sound(w, "play")}${smallBtn("next", "next", "下一个", "side", true)}${smallBtn("repeat", "loop", "切换循环次数", "side")}</div></div>`;
}
function today() {
  const [w, m, en, zh] = cards[s.index];
  return `<div class="between"><b>今日跟读</b><span class="counter">${s.index + 1} / 5</span></div>
 <div class="track">${cards.map(([word], i) => `<button aria-label="练习 ${word}" data-card="${i}" class="${s.index === i ? "current" : s.done.includes(i) ? "done" : ""}"></button>`).join("")}</div>
 ${tape(w, m)}${controls()}
 <div class="box" id="example"><div class="between"><h2>放进句子里</h2>${sound(en, "square lime")}</div>
 <div class="line">${words(en, w)}</div>${rates(en)}${translation(zh)}${recorder(en)}</div>
 ${btn("done", s.done.includes(s.index) ? "已练习 · 继续下一词" : "练完了，继续下一词", "full blue", "tick")}
 <div class="box"><h2>换你说一句</h2><p class="under">${zh}</p>${answer("对照参考表达")}${aiButton("correct")}<p class="under">AI 纠错会将本句与题目发送给 DeepSeek。</p></div>`;
}
function row(w, m) {
  return `<div class="between list"><button class="flex cardlink" data-word="${esc(w)}"><b>${esc(w)}</b><div class="muted">${esc(m || "释义待补")}</div></button>${sound(w)}</div>`;
}
function filters(labels, attr, active) {
  return `<div class="filters">${labels.map((l, i) => `<button class="btn ${active === i ? "on" : ""}" data-${attr}="${i}" aria-pressed="${active === i}">${l}</button>`).join("")}</div>`;
}
export const groups = [
  "全部",
  "收藏",
  "日常",
  "口语",
  "AI",
  "公司与产品",
  "商业",
  "文化",
];
export function results() {
  const extra = s.stars
    .filter((w) => !vocab.some(([x]) => key(x) === key(w)))
    .map((w) => [w, lookup(w)]);
  const items = [...vocab, ...extra].filter(
    ([w, m, c]) =>
      (ui.filter === "全部" ||
        (ui.filter === "收藏"
          ? starred(w)
          : ui.filter === (c === "实体" ? "公司与产品" : c))) &&
      key(w + " " + m).includes(key(ui.search.trim())),
  );
  return (
    items.map((v) => row(...v)).join("") ||
    (ui.search
      ? "没有匹配的表达，试试其他关键词。"
      : "轻点磁带上的爱心，收藏想复习的词。")
  );
}
export const lookup = (w) =>
  Object.hasOwn(dict, key(w)) ? dict[key(w)] : "释义待补";
function library() {
  return `<h1>随身词库</h1>${controls()}<input class="field" type="search" id="search" placeholder="搜索英文或中文" aria-label="搜索词库" value="${esc(ui.search)}">${filters(groups, "filter", groups.indexOf(ui.filter))}<div class="box" id="results">${results()}</div>`;
}
function reader() {
  const t = s.article;
  const phrases = [
    "repetitive tasks",
    "focus on",
    "creative work",
    "it turns out",
    "save time",
    "supply chain",
    "AI agent",
    "check orders",
    "context window",
    "Claude Code",
  ].filter((w) => key(t).includes(key(w)));
  return `<div class="between"><h1>读一条短帖</h1>${btn("import", "导入原文", "pink")}</div>${controls()}
 <div class="box"><div class="between"><span class="badge">${t === sample ? "教学示例" : "粘贴原文"}</span><div class="row">全文${sound(t)}</div></div>
 ${t
   .split(/(?<=[.!?])\s+|\n+/)
   .filter((x) => x.trim())
   .map(
     (x) =>
       `<div class="list"><div class="line">${words(x)}</div><div class="between">${rates(x)}${sound(x, "square lime")}</div></div>`,
   )
   .join("")}
 ${t === sample ? "<b>作者用 AI 做什么？</b> " + translation("我原以为 AI 很难用。结果发现，AI 智能体能帮我省时间。我用它核对订单。") : ""}</div>
 ${phrases.length ? `<div class="filters">${phrases.map((w) => `<button data-word="${w}" class="btn yellow">${w}</button>`).join("")}</div>` : ""}
 ${aiButton("translate")}<p class="under">点击翻译会将这篇原文发送给 DeepSeek。</p>
 ${btn("retell", "去教练页复述", "full blue", "coach")}
 <h2 class="section">阅读收藏夹</h2>${[sample, ...s.articles].map((a, i) => `<button class="cardlink list" data-article="${i}">${esc(a.slice(0, 72))}</button>`).join("")}`;
}
function coach() {
  const [en, zh] = topics[s.topic];
  return `<h1>开口练习</h1>${account()}${filters(["AI 与工作", "日常生活", "商业沟通", "短帖复述"], "topic", s.topic)}${controls()}
 ${
   chatView() ||
   `<div class="msg"><div class="between"><b>教练 · 开场问题</b>${sound(en)}</div><div class="line">${words(en)}</div>${rates(en)}<p class="under">${zh}</p>${s.topic === 3 ? `<p>${esc(s.article)}</p>` : ""}</div>
 ${s.attempts
   .filter((a) => a.task === task())
   .slice(-3)
   .map((a) => `<div class="msg mine">${esc(a.text)}</div>`)
   .join("")}
 `
 }
 ${recorder()}
 <textarea class="field" id="response" rows="2" maxlength="800" aria-label="英文回答" placeholder="用英语回答，试试 I use AI to…">${esc(s.drafts[task()] || "")}</textarea>
 ${aiButton("chat")}<div class="aiRow">${aiButton("correct")}${btn("submit", "本地示例")}</div>
 <p class="under">发送或纠错会将回答和相关语境交给 DeepSeek。对话仅在当前页面保留，录音只供回听。本地示例不联网。</p>`;
}
function me() {
  return `<h1>我的学习记录</h1>${s.history?.length ? `<div class="box lime"><b>上次复盘 · ${s.history.at(-1).finished}</b><p>待复习 · ${esc(s.history.at(-1).notes.review)}</p><p>${esc(s.history.at(-1).notes.own)}</p></div>` : ""}${account(true)}
 <div class="box yellow"><b>本课跟读</b><div class="bigstat">${s.done.length} / 5</div>按标记练完的词条统计</div>
 <div class="box pink between"><b>已收藏 ${s.stars.length} 个表达</b>${btn("stars", "查看收藏")}</div>
 <div class="box"><h2>试课纠错 · 示例</h2><p class="under">想表达 AI 可以改善你的工作流程？</p>${row(cards[0][2], "can 后面接动作词 improve，试着换成 my workflow。")}${rates(cards[0][2])}${controls()}</div>
 <div class="box"><h2>自主表达 · ${s.attempts.length} 次</h2>${s.attempts
   .slice(-5)
   .reverse()
   .map((a) => `<p class="list">${esc(a.text)}</p>`)
   .join("")}<p class="under">阅读、听辨、发音和主动运用待测评。</p></div>
 <h2>本机资料</h2><p class="under">仅保存在此浏览器。可迁移收藏和原文，不导入旧版成绩或录音。</p>
 <div class="row">${btn("export", "导出资料", "yellow")}${btn("backup", "导入资料")}</div>
 <input type="file" id="file" accept=".json" hidden>
 ${legacy() ? btn("legacy", "预览旧版收藏", "section") : ""}
 ${s.imported ? '<p class="under">含历史导入内容，未计入测评。</p>' : ""}`;
}
export function render() {
  $("#top").innerHTML =
    `<button class="logo" data-go="today"><i>${I("wave")}</i>小马学英语</button>${btn("plan", "今日计划", "", "menu")}`;
  $(".nav").innerHTML = nav
    .map(
      ([k, l]) =>
        `<button data-go="${k}" class="${k === s.page ? "on" : ""}" ${k === s.page ? 'aria-current="page"' : ""}>${I(k)}${l}</button>`,
    )
    .join("");
  view.innerHTML = s.guided
    ? training({ words, controls, recorder })
    : { today, read: reader, vocab: library, coach, me }[s.page]();
}
