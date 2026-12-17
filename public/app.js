import { prepare, heard, timeTraining } from "./course.js";
import { agenda, installTraining, clock, listenStatus } from "./training.js";
import { rates } from "./ui.js";
import { installPronunciation } from "./pronunciation.js";
import { installAI, refresh, aiButton, cancelAI } from "./ai.js";
import { state as s, restore, save, legacy, readBackup } from "./store.js";
import { Speech } from "./speech.js";
import { Recording } from "./recording.js";
import { cards, topics, sample, nav } from "./lesson.js";
import {
  ui,
  task,
  starred,
  key,
  controls,
  lookup,
  results,
  render,
  groups,
} from "./views.js";
import {
  $,
  view,
  sheet,
  esc,
  I,
  toast,
  btn,
  smallBtn,
  sound,
  burst,
} from "./ui.js";
let conflict = false;
let opened,
  backup,
  waiting,
  offlineStorage = false;
const speech = new Speech(s, sync);
const mic = new Recording(sync);
const pronunciation = installPronunciation({ stop, mic, speech, sync });
speech.onHeard = (text, rate) => {
  if (!sheet.open) {
    heard(text, rate);
    listenStatus();
  }
};
const guide = installTraining({ go, stop, draw });

const each = (q, fn) => document.querySelectorAll(q).forEach(fn);
function sync() {
  const { phase, text, round, remaining } = speech;
  document.body.classList.toggle("playing", phase === "playing");
  each("[data-sound]", (b) => {
    const active = b.dataset.sound === text,
      main = b.classList.contains("play");
    b.classList.toggle("activeSound", active);
    b.innerHTML = I(active ? "stop" : main ? "play" : "sound", active || main);
    b.setAttribute(
      "aria-label",
      (active ? "停止 " : "播放 ") + b.dataset.sound.slice(0, 72),
    );
  });
  each("[data-quick]", (b) => {
    const chosen = +b.dataset.quick === s.speed;
    const playing = chosen && b.parentElement.dataset.sentence === text;
    b.classList.toggle("chosen", chosen);
    b.classList.toggle("running", playing);
    b.setAttribute("aria-pressed", String(playing));
    b.innerHTML =
      I(playing ? "stop" : "play", true) +
      Number(b.dataset.quick).toFixed(1) +
      "×";
  });
  const counter = round + " / " + (s.n || "∞");
  each("[data-count]", (el) => {
    el.hidden = !text;
    el.textContent = text
      ? "■ " +
        counter +
        (phase === "gap"
          ? " · 跟读 " + remaining + "s"
          : phase === "loading"
            ? " · 加载"
            : "")
      : "";
    el.setAttribute("aria-label", "停止 " + el.textContent);
  });
  each("[data-term]", (el) =>
    el.setAttribute(
      "aria-label",
      (text === el.dataset.term ? "停止 " : "单独朗读 ") + el.dataset.term,
    ),
  );
  each(".audioError", (x) => (x.hidden = phase !== "error"));
  each(".tabs", (x) =>
    x.style.setProperty("--pos", [1, 0.7, 0.5].indexOf(s.speed)),
  );
  each("[data-rate]", (b) => {
    const on = +b.dataset.rate === s.speed;
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", on);
  });
  each("[data-set]", (b) => (b.value = s[b.dataset.set]));
  const record = $("[data-act=record]"),
    listen = $("[data-act=listen]");
  if (record) {
    const active = mic.phase === "recording";
    const recognize = $("[data-pron=start]");
    if (recognize)
      recognize.disabled = ["request", "recording", "saving"].includes(
        mic.phase,
      );
    record.classList.toggle("record", active);
    record.innerHTML =
      I(active ? "stop" : "mic") +
      (active ? "停止录音" : mic.phase === "request" ? "取消请求" : "录音跟读");
    listen.textContent = mic.phase === "listening" ? "停止回听" : "回听录音";
    listen.prepend(icon("today"));
    listen.disabled = !mic.url;
    $("#note").textContent = mic.message || "";
  }
}
function icon(name) {
  const span = document.createElement("span");
  span.innerHTML = I(name);
  return span;
}
function stop(discard = true) {
  pronunciation.cancel();
  speech.stop();
  mic.reset(discard);
}
function draw() {
  pronunciation.cancel();
  render();
  clock();
  listenStatus();
  sync();
}
function close() {
  cancelAI();
  sheet.close();
  sheet.innerHTML = "";
  speech.stop();
}
function modal(title, body) {
  stop(false);
  sheet.innerHTML = `<div class="between"><h2 class="flex" id="dialogTitle">${esc(title)}</h2>${smallBtn("close", "close", "关闭")}</div>${body}`;
  sheet.setAttribute("aria-labelledby", "dialogTitle");
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
  sync();
}
function go(page, guided = false) {
  pronunciation.cancel();
  s.guided = guided;
  close();
  mic.reset();
  const idx = (p) => nav.findIndex(([id]) => id === p);
  view.style.setProperty("--dir", idx(page) < idx(s.page) ? "-28px" : "28px");
  s.page = page;
  ui.cn = false;
  save();
  draw();
  view.classList.remove("enter");
  void view.offsetWidth;
  view.classList.add("enter");
  window.scrollTo(0, 0);
  $(".filters .on")?.scrollIntoView({ block: "nearest", inline: "nearest" });
}
function flip(i) {
  stop();
  s.index = (i + cards.length) % cards.length;
  save();
  draw();
  $(".tape").classList.add("flip");
  window.scrollTo(0, 0);
}
function star(w) {
  const remove = starred(w);
  s.stars = remove ? s.stars.filter((x) => key(x) !== key(w)) : [...s.stars, w];
  save("favorite", { word: w, remove });
  toast(remove ? "已移出收藏" : "已加入收藏");
}
function word(w) {
  opened = w;
  modal(
    w,
    `<div class="between section"><b>${esc(lookup(w))}</b>${sound(w)}</div>${controls()}${btn("collect", starred(w) ? "移出收藏" : "加入收藏", "full pink", "heart")}${aiButton("word")}`,
  );
}
function submit() {
  const text = $("#response").value.trim();
  if (!text) return toast("先试着用英语回答");
  const a = { text, task: task(), at: Date.now(), speed: s.speed };
  s.attempts.push(a);
  delete s.drafts[task()];
  save("answer", a);
  const ref =
    s.page === "today"
      ? cards[s.index][2]
      : s.topic === 3 && s.article === sample
        ? "The author uses AI to check orders."
        : topics[s.topic][2];
  draw();
  modal(
    "参考表达",
    `<p class="under">你的回答</p><p>${esc(text)}</p><div class="box lime between"><b class="flex">${esc(ref)}</b>${sound(ref)}</div>${rates(ref)}${controls()}<p class="muted">示例供对照，其他自然说法也可以。</p>`,
  );
}
function preview(raw) {
  try {
    backup = readBackup(raw);
    modal(
      "历史资料预览",
      `<p class="under">收藏 ${backup.stars.length} 个表达，原文 ${backup.articles.length} 篇。仅追加新内容。</p><p>${esc(backup.stars.slice(0, 5).join(" · "))}</p><p class="under">${esc(backup.articles[0]?.slice(0, 100) || "")}</p>${btn("merge", "确认导入", "full lime")}`,
    );
  } catch {
    toast("未找到有效的收藏或原文");
  }
}
function setOption(k, v) {
  speech.stop();
  s[k] = v;
  save();
  sync();
}
const ai = installAI({
  modal,
  close,
  draw,
  go,
  stop,
  controls,
  task,
  term: () => opened,
  starred,
});
const actions = {
  ...ai.actions,
  stop: () => speech.stop(),
  pause: () => go("today"),
  plan: () => {
    const previous = s.course;
    prepare();
    if (previous !== s.course) draw();
    modal("今日计划 · 30 分钟", agenda());
  },
  close,
  star() {
    star(cards[s.index][0]);
    draw();
  },
  collect() {
    star(opened);
    close();
    draw();
  },
  next: () => flip(s.index + 1),
  prev: () => flip(s.index - 1),
  done() {
    stop();
    const first = !s.done.includes(s.index);
    if (first) {
      s.done.push(s.index);
      save("completed", { index: s.index });
      burst();
    }
    if (first && s.done.length === 5) {
      draw();
      modal(
        "这组词已练完",
        '<p class="under">读一条英文短帖，看看能认出哪些表达。</p>' +
          btn("toRead", "继续精读", "full lime"),
      );
    } else flip(s.index + 1);
  },
  toRead: () => go("read"),
  repeat() {
    setOption("n", { 1: 3, 3: 5, 5: 0, 0: 1 }[s.n]);
    toast(s.n ? "重复 " + s.n + " 次" : "持续循环");
  },
  cn() {
    ui.cn = !ui.cn;
    $("#translation").hidden = !ui.cn;
    $("[data-act=cn]").textContent = ui.cn ? "隐藏中文" : "显示中文";
  },
  record() {
    pronunciation.cancel();
    speech.stop();
    mic.toggle();
  },
  listen() {
    pronunciation.cancel();
    speech.stop();
    mic.listen();
  },
  import() {
    modal(
      "粘贴帖子或文章",
      `<textarea class="field" id="source" maxlength="5000" rows="6" placeholder="在这里粘贴英文原文…">${esc(s.source || "")}</textarea><p class="under">暂不读取链接。保存后加入本机阅读收藏夹。</p>${btn("load", "保存并精读", "full blue")}`,
    );
  },
  load() {
    const el = $("#source"),
      t = el.value.trim();
    if (!t || /^https?:\/\/\S+$/i.test(t)) {
      el.setCustomValidity("请粘贴英文原文");
      return el.reportValidity();
    }
    s.source = "";
    s.article = t;
    if (t !== sample && !s.articles.includes(t)) s.articles.unshift(t);
    go("read");
  },
  retell() {
    s.topic = 3;
    go("coach");
  },
  stars() {
    ui.filter = "收藏";
    ui.search = "";
    go("vocab");
  },
  submit,
  export() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify({ stars: s.stars, articles: s.articles })], {
        type: "application/json",
      }),
    );
    a.download = "xiaoma.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  },
  backup: () => $("#file").click(),
  legacy: () => preview(legacy()),
  merge() {
    for (const w of backup.stars) if (!starred(w)) s.stars.push(w);
    s.articles = [...new Set([...s.articles, ...backup.articles])].filter(
      (t) => t !== sample,
    );
    s.imported = true;
    save();
    close();
    draw();
    toast("资料已导入");
  },
};
document.addEventListener("click", (e) => {
  const d = e.target.closest("button")?.dataset;
  if (!d) return;
  if (d.ai) ai.click(d.ai);
  else if (d.go) go(d.go);
  else if (d.plan !== undefined || d.choice !== undefined || d.study) guide(d);
  else if (d.pron) {
    if (["request", "recording", "saving"].includes(mic.phase))
      return toast("请先结束录音，保存后再识别");
    pronunciation.click();
  } else if (d.quick) {
    if (["recording", "saving", "request"].includes(mic.phase))
      return toast("请先结束录音");
    pronunciation.cancel();
    mic.reset(false);
    const text = e.target.closest("[data-sentence]").dataset.sentence;
    if (speech.text === text && s.speed !== +d.quick) speech.rate(+d.quick);
    else {
      s.speed = +d.quick;
      speech.toggle(text);
    }
    save();
  } else if (d.act) actions[d.act]();
  else if (d.sound || d.term) {
    if (["recording", "saving", "request"].includes(mic.phase))
      return toast("请先结束录音");
    pronunciation.cancel();
    mic.reset(false);
    speech.toggle(d.sound || d.term);
  } else if (d.rate) {
    speech.rate(+d.rate);
    save();
  } else if (d.word) word(d.word);
  else if (d.card) flip(+d.card);
  else if (d.filter) {
    speech.stop();
    ui.filter = groups[+d.filter];
    const x = $(".filters").scrollLeft;
    draw();
    $(".filters").scrollLeft = x;
  } else if (d.topic) {
    s.topic = +d.topic;
    go("coach");
  } else if (d.article) {
    s.article = [sample, ...s.articles][+d.article];
    go("read");
  }
});
document.addEventListener("input", ({ target: t }) => {
  if (t.id === "source") {
    t.setCustomValidity("");
    s.source = t.value;
    save();
  }
  if (t.id === "response") {
    if (s.guided) s.course.notes.expression = t.value;
    else s.drafts[task()] = t.value;
    save();
  }
  if (t.id === "search") {
    speech.stop();
    ui.search = t.value;
    $("#results").innerHTML = results();
  }
});
document.addEventListener("change", async ({ target: t }) => {
  if (t.dataset.set) setOption(t.dataset.set, +t.value);
  if (t.id === "file" && t.files[0]) {
    const f = t.files[0];
    t.value = "";
    if (f.size > 2e6) return toast("文件超过 2 MB");
    try {
      preview(await f.text());
    } catch {
      toast("无法读取文件");
    }
  }
});
sheet.oncancel = (e) => {
  e.preventDefault();
  close();
};
window.addEventListener("pagehide", () => stop());
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stop(false);
});
window.addEventListener("lessonconflict", () => {
  conflict = true;
  stop(false);
  banner();
  const reload = document.createElement("button");
  reload.className = "btn yellow";
  reload.textContent = "加载最新进度";
  reload.onclick = () => location.reload();
  $("#status").append(reload);
  toast("其他页面已更新进度，本页暂停保存。");
});
function banner() {
  if (conflict) {
    if (!$("#status button"))
      $("#status").textContent =
        "其他页面已更新，本页暂停保存。请先复制未保存的文字。";
    return;
  }
  $("#status").textContent = offlineStorage
    ? "本机存储不可用，刷新后进度会丢失。"
    : !navigator.onLine
      ? "离线练习 · 朗读需设备已安装英语语音包。"
      : "";
}
window.addEventListener("storagefailure", () => {
  offlineStorage = true;
  banner();
});
window.addEventListener("offline", banner);
window.addEventListener("online", banner);
try {
  await restore();
} catch {
  offlineStorage = true;
}
prepare();
timeTraining(sheet, clock);
draw();
banner();
refresh().then(() => {
  if (s.page === "me" && !sheet.open) draw();
});
if ("serviceWorker" in navigator) {
  navigator.serviceWorker
    .register("./sw.js")
    .then((reg) => {
      const offer = () => {
        if (reg.waiting && navigator.serviceWorker.controller) {
          waiting = reg.waiting;
          $("#upgrade").hidden = false;
        }
      };
      offer();
      reg.addEventListener("updatefound", () =>
        reg.installing?.addEventListener("statechange", offer),
      );
      $("#upgrade").onclick = () => {
        stop();
        waiting.postMessage("activate");
      };
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (waiting) location.reload();
      });
    })
    .catch(() => toast("离线缓存不可用，仍可在线练习"));
}
