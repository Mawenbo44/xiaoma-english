import { esc, btn, sound, rates, toast, burst, $ } from "./ui.js";
import {
  lesson,
  complete,
  total,
  weekly,
  duration,
  dateKey,
  lessons,
} from "./course.js";
import { plan } from "./lesson.js";
import { state as s, save } from "./store.js";
import { aiButton } from "./ai.js";

export function agenda() {
  const c = s.course;
  const finished = !!c.finished;
  return `<div class="lessonIntro"><b>第 ${c.lesson + 1} 课 · ${lesson().title}</b>
 <p>本周 ${weekly()} / 5 天 · 已练 ${duration(total())} · ${c.done.length} / 5 项</p>
 <div class="marks">${plan.map((_, i) => `<i class="${c.done.includes(i) ? "filled" : ""}"></i>`).join("")}</div></div>
 ${plan.map(([t, , m], i) => `<button class="taskLink ${c.step === i ? "current" : ""}" data-plan="${i}"><strong>${c.done.includes(i) ? "✓" : i + 1}</strong><span class="flex">${t}<small>${c.done.includes(i) ? "已完成" : c.step === i ? "当前任务" : "待练习"}</small></span>${m} 分钟</button>`).join("")}
 <p class="under">每周 5 天 · 建议用时 30 分钟，可暂停或换项。${c.date !== dateKey() ? "先继续上次未完成的课程。" : ""}</p>
 <button class="btn full blue" data-plan="${finished ? 5 : c.step}">${finished ? "查看本课复盘" : (total() || c.done.length ? "继续" : "开始") + " · " + plan[c.step][0]}</button>`;
}
function choice(i, items, correct) {
  const c = s.course;
  const pick = c.tries[i].at(-1);
  return `<div class="answers">${items.map((v, k) => `<button data-choice="${k}" class="btn full ${pick === k ? (k === correct ? "lime" : "pink") : ""}">${v}${pick === k ? (k === correct ? " ✓" : " · 再试试") : ""}</button>`).join("")}</div>`;
}
function sentence(t, words) {
  return `<div class="studySentence"><div class="line">${words(t)}</div>${rates(t)}</div>`;
}
function check(id, label) {
  return `<label class="confirm"><input type="checkbox" data-check="${id}" ${s.course.checks[id] ? "checked" : ""}>${esc(label)}</label>`;
}
function fallback(text) {
  const c = s.course;
  return c.fallback[c.step]
    ? `<p class="under">文字辅助 · ${esc(text)}</p>`
    : `<button class="muted" data-study="fallback">无法听音？改用文字练习</button>`;
}
function warm(l) {
  const c = s.course,
    ok = c.tries[0].at(-1) === l.right;
  return `<div class="box yellow"><h2>先听，再选含义</h2><p class="under">不看拼写，听听这个表达是什么意思。</p>
 <div class="ear">${sound(l.word, "play")}</div></div>
 ${fallback(l.word)}
 ${choice(0, l.choices, l.right)}
 <p class="under">${ok ? l.word + " · " + l.choices[l.right] : c.tries[0].length ? "再听一次，注意重读的部分。" : "需要帮助时可以切换到慢速。"}</p>`;
}
function read(l, words) {
  const attempts = s.course.tries[1],
    ok = attempts.at(-1) === l.answer;
  return `<div class="box"><div class="between"><span class="badge">教学示例</span>${sound(l.post)}</div>
 ${l.post
   .split(/(?<=[.?!]) /)
   .map((x) => sentence(x, words))
   .join("")}
 <details data-help><summary>查看中文提示</summary>${l.zh}</details></div>
 <h2>${l.question}</h2>${choice(1, l.options, l.answer)}
 ${ok ? `<div class="box lime">答对了！回到原文，找出 <b>${l.hint}</b>。${check("reread", "我已重读并找到依据")}</div>` : attempts.length ? `<p>先找找 <b>${l.hint}</b> 在哪一句。</p>` : ""}`;
}
function shadow(l, words, recorder) {
  return `<div class="box"><h2>① 听整句</h2>${sentence(l.example, words)}
 <h2>② 拆成短语</h2>${l.chunks.map((x) => `<div class="between list"><b class="flex">${x}</b>${sound(x)}</div>`).join("")}
 <h2 class="section">③ 跟读，再听原速</h2>
 ${recorder(l.example)}
 ${rates(l.example)}
 <p id="heard" class="under"></p>
 ${fallback(l.example)}
 ${check("readAloud", "我已开口跟读")}</div>`;
}
function express(l, recorder) {
  return `<div class="box"><h2>用自己的经历回答</h2><p class="line">${l.prompt}</p>${rates(l.prompt)}
 <p class="under">再试一次 · ${l.mission}</p>
 ${recorder()}
 <textarea id="response" class="field" maxlength="800" placeholder="输入你的英文回答…">${esc(s.course.notes.expression || "")}</textarea>
 ${aiButton("correct")}<p class="under">可选 · 只发送文字和题目，不上传录音。</p>
 <details data-help><summary>对照参考表达</summary><p>${l.model}</p>${rates(l.model)}</details>
 ${check("spoken", "我已口头完成回答和迁移练习")}</div>`;
}
function review(l) {
  return `<div class="box"><h2>记住这三件事</h2><p class="under">易错点 · ${l.tip}</p>${check("tip", "我能说出要注意的地方")}
 <p class="under">独立表达 · ${l.mission}</p>
 <textarea class="field" maxlength="800" data-note="own" placeholder="不看示例，自己写一句…">${esc(s.course.notes.own || "")}</textarea>
 <label>下次想复习什么？<input class="field" data-note="review" maxlength="200" placeholder="例如 ${l.word}" value="${esc(s.course.notes.review || "")}"></label></div>`;
}
function summary(l) {
  const c = s.course;
  return `<h1>本课完成！</h1><div class="box lime"><h2>${l.title}</h2><p>本周 ${weekly()} / 5 天 · 有效练习 ${duration(total())}</p></div>
 <div class="box"><b>我的独立表达</b><p class="line">${esc(c.notes.own)}</p>${rates(c.notes.own)}
 <p class="under">${l.tip}</p><b>下次复习 · ${esc(c.notes.review)}</b></div>
 <p class="under">下次训练 · ${lessons[(c.lesson + 1) % lessons.length].title}。同一天可以重练，不重复计天。</p>
 ${btn("plan", "回顾五项训练", "full blue")}`;
}
export function training({ words, controls, recorder }) {
  const c = s.course,
    l = lesson(),
    i = c.step;
  if (i === 5) return summary(l);
  const body = [
    () => warm(l),
    () => read(l, words),
    () => shadow(l, words, recorder),
    () => express(l, recorder),
    () => review(l),
  ][i]();
  return `<div class="between"><span class="badge">第 ${i + 1} / 5 项</span><b class="counter" id="practiceClock"></b>${btn("pause", "暂停")}</div>
 <h1>${i === 1 ? "读一条短帖" : plan[i][0]}</h1>
 <p class="under">${l.title} · 建议 ${plan[i][2]} 分钟</p>
 ${controls()}${body}
 <p class="under" role="status" id="guideHint"></p>
 <button class="btn full blue" data-study="next">${c.done.length === 4 && !c.done.includes(i) ? "完成并查看复盘" : "完成这项，继续"}</button>
 ${btn("plan", "切换训练项", "full section")}`;
}
export function clock() {
  if ($("#practiceClock"))
    $("#practiceClock").textContent = duration(s.course.seconds[s.course.step]);
}
export function listenStatus() {
  const c = s.course,
    l = lesson();
  if ($("#heard"))
    $("#heard").textContent =
      (c.heard[l.example]?.includes(1) ? "✓ 已听原速" : "请点 1.0× 听原速") +
      " · 已听短语 " +
      l.chunks.filter((x) => c.heard[x]).length +
      "/2";
}
function required() {
  const c = s.course,
    i = c.step,
    l = lesson();
  if (i === 0) {
    if (!c.heard[l.word] && !c.fallback[0])
      return "请先听完单词，或选择文字辅助。";
    if (c.tries[0].at(-1) !== l.right) return "选出刚才听到的含义。";
  }
  if (i === 1 && (c.tries[1].at(-1) !== l.answer || !c.checks.reread))
    return "请先回答问题，再回到原文确认依据。";
  if (i === 2) {
    if (
      !c.fallback[2] &&
      (!c.heard[l.example]?.includes(1) || !l.chunks.every((t) => c.heard[t]))
    )
      return "请听完两个短语和原速整句，或使用文字辅助。";
    if (!c.checks.readAloud) return "跟读后请勾选确认。";
  }
  if (i === 3 && !c.checks.spoken && !/[a-z]/i.test(c.notes.expression || ""))
    return "请用英文输入，或完成口述后勾选确认。";
  if (
    i === 4 &&
    (!c.checks.tip ||
      !/[a-z]/i.test(c.notes.own || "") ||
      !c.notes.review?.trim())
  )
    return "请确认易错点，写下独立表达和复习内容。";
}
export function installTraining({ go, stop, draw }) {
  function start(i) {
    go(plan[i]?.[1] || "me", true);
    window.scrollTo(0, 0);
  }
  document.addEventListener("change", (e) => {
    if (e.target.dataset.check) {
      s.course.checks[e.target.dataset.check] = e.target.checked;
      save();
    }
  });
  document.addEventListener(
    "toggle",
    (e) => {
      if (e.target.hasAttribute("data-help") && e.target.open) {
        s.course.checks["help" + s.course.step] = true;
        save();
      }
    },
    true,
  );
  document.addEventListener("input", (e) => {
    if (e.target.dataset.note) {
      s.course.notes[e.target.dataset.note] = e.target.value;
      save();
    }
  });
  return function handle(d) {
    const c = s.course;
    if (d.plan !== undefined) {
      c.step = +d.plan;
      start(c.step);
      return;
    }
    if (d.study === "next") {
      const reason = required();
      if (reason) {
        $("#guideHint").textContent = reason;
        toast(reason);
        return;
      }
      stop();
      c.step = complete();
      start(c.step);
      if (c.step === 5) burst();
      return;
    }
    if (d.choice !== undefined) {
      if (c.step === 0 && !c.heard[lesson().word] && !c.fallback[0])
        return toast("先听完单词，或选择文字辅助。");
      c.tries[c.step].push(+d.choice);
    } else if (d.study === "fallback") c.fallback[c.step] = true;
    stop(false);
    save();
    draw();
  };
}
