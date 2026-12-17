import { sample, plan } from "./lesson.js";
import { state as s, save } from "./store.js";

// Each session follows one short post from recognition to independent use.
export const lessons = [
  {
    title: "用 AI 帮忙工作",
    word: "workflow",
    choices: ["工作地点", "工作流程", "工作时间"],
    right: 1,
    post: sample,
    zh: "我原以为 AI 很难用。结果发现，AI 智能体能帮我省时间。我用它核对订单。",
    question: "作者用 AI 做什么？",
    options: ["核对订单", "安排会议", "购买商品"],
    answer: 0,
    chunks: ["I use it", "to check orders."],
    hint: "check orders",
    example: "I use it to check orders.",
    prompt: "What do you use AI for?",
    mission: "向同事解释你怎样用 AI 回复客户。",
    model: "I use AI to reply to customers.",
    tip: "用 use … to do 表达用途，to 后用动词原形。",
  },
  {
    title: "约朋友喝咖啡",
    word: "available",
    choices: ["有空的", "昂贵的", "拥挤的"],
    right: 0,
    post: "I am busy this morning. I am available after lunch. Let’s meet at the café at two.",
    zh: "今天上午我很忙。午饭后我有空。我们两点在咖啡馆见吧。",
    question: "两人打算什么时候见面？",
    options: ["午饭前", "上午十点", "下午两点"],
    answer: 2,
    chunks: ["I am available", "after lunch."],
    hint: "at two",
    example: "I am available after lunch.",
    prompt: "When are you available?",
    mission: "告诉朋友你周五晚饭后有空。",
    model: "I am available after dinner on Friday.",
    tip: "available 前要用 be 动词，如 I am available。",
  },
  {
    title: "确认发货时间",
    word: "ship",
    choices: ["退款", "签收", "发货"],
    right: 2,
    post: "Your order is ready. We can ship it tomorrow. You will get it on Friday.",
    zh: "您的订单准备好了。我们明天可以发货。您会在周五收到。",
    question: "订单什么时候发出？",
    options: ["今天", "明天", "周五"],
    answer: 1,
    chunks: ["We can ship it", "tomorrow."],
    hint: "ship it tomorrow",
    example: "We can ship it tomorrow.",
    prompt: "When can you ship the order?",
    mission: "回复客户，说明我们周一能发货。",
    model: "We can ship it on Monday.",
    tip: "具体星期前加 on，tomorrow 前不加 on。",
  },
  {
    title: "听懂日常请求",
    word: "borrow",
    choices: ["借入", "归还", "出售"],
    right: 0,
    post: "My phone is almost dead. Can I borrow your charger? I will give it back after lunch.",
    zh: "我手机快没电了。我能借用你的充电器吗？午饭后我就还你。",
    question: "说话的人想借什么？",
    options: ["手机", "耳机", "充电器"],
    answer: 2,
    chunks: ["Can I borrow", "your charger?"],
    hint: "your charger",
    example: "Can I borrow your charger?",
    prompt: "What would you like to borrow?",
    mission: "礼貌地向同事借一支笔。",
    model: "Can I borrow your pen?",
    tip: "borrow 表示借入，lend 表示借出。",
  },
  {
    title: "用工具节省时间",
    word: "save time",
    choices: ["准时", "节省时间", "花时间"],
    right: 1,
    post: "I used to type every note. Now I use a voice tool. It helps me save time.",
    zh: "我以前每条笔记都要打字。现在我用语音工具。它能帮我省时间。",
    question: "作者换了什么做笔记的方式？",
    options: ["语音工具", "手写", "拍照"],
    answer: 0,
    chunks: ["It helps me", "save time."],
    hint: "a voice tool",
    example: "It helps me save time.",
    prompt: "What helps you save time?",
    mission: "说说模板怎样帮你更快地回复邮件。",
    model: "A template helps me reply to emails faster.",
    tip: "主语是 it 或 a template 时，注意 helps 的词尾 s。",
  },
];
export const dateKey = (date = new Date()) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" }).format(date);
export function week(date) {
  const day = new Date(date + "T00:00:00Z");
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
}
export function prepare(today = dateKey()) {
  s.history ??= [];
  if (!s.course || (s.course.finished && s.course.finished !== today)) {
    s.course = {
      date: today,
      lesson: s.history.length % lessons.length,
      step: 0,
      done: [],
      seconds: plan.map(() => 0),
      heard: {},
      tries: [[], []],
      answers: {},
      checks: {},
      notes: {},
      fallback: {},
    };
    s.guided = false;
    save();
  }
}
export const lesson = () => lessons[s.course.lesson];
export const weekly = () =>
  new Set(
    s.history
      .filter((d) => week(d.finished) === week(dateKey()))
      .map((d) => d.finished),
  ).size;
export const total = () => s.course.seconds.reduce((a, b) => a + b, 0);
export const duration = (n) =>
  [Math.floor(n / 60), n % 60].map((v) => String(v).padStart(2, "0")).join(":");
export function complete() {
  const c = s.course;
  if (!c.done.includes(c.step)) {
    c.done.push(c.step);
    if (c.done.length === 5) {
      c.finished = dateKey();
      s.history.push(structuredClone(c));
    }
    save("training", { day: c.date, lesson: c.lesson, step: c.step });
  }
  for (let n = 1; n <= 5; n++) {
    const next = (c.step + n) % 5;
    if (!c.done.includes(next)) return next;
  }
  return 5;
}
export function heard(text, rate) {
  if (!s.guided || s.course.step >= 5) return;
  const c = s.course,
    l = lesson();
  if (c.step === 0 && text === l.word) c.firstRate ??= rate;
  c.heard[text] ??= [];
  if (!c.heard[text].includes(rate)) {
    c.heard[text].push(rate);
    save();
  }
}
export function timeTraining(sheet, display) {
  let last = performance.now(),
    interaction = last,
    remainder = 0;
  const tick = () => {
    const now = performance.now(),
      delta = now - last;
    if (delta <= 0) return;
    last = now;
    if (
      !s.guided ||
      document.hidden ||
      sheet.open ||
      s.course.step >= 5 ||
      s.course.finished ||
      now - interaction > 90000 ||
      delta > 2500
    )
      return;
    remainder += delta;
    const elapsed = Math.floor(remainder / 1000);
    if (!elapsed) return;
    remainder -= elapsed * 1000;
    const before = total();
    s.course.seconds[s.course.step] += elapsed;
    display();
    if (Math.floor(before / 5) !== Math.floor(total() / 5)) save();
  };
  for (const ev of ["pointerdown", "keydown", "scroll"])
    document.addEventListener(
      ev,
      () => {
        interaction = performance.now();
      },
      { passive: true },
    );
  document.addEventListener("visibilitychange", () => {
    last = interaction = performance.now();
    if (document.hidden) save();
  });
  window.addEventListener("pagehide", () => save());
  setInterval(tick, 250);
}
