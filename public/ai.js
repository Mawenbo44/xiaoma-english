import { esc, btn, sound, I, $, toast } from "./ui.js";
import { state as s, save } from "./store.js";
import { topics, cards } from "./lesson.js";

const sessionKey = "xiaoma-session";
let session = "",
  usage,
  active;
try {
  session = sessionStorage.getItem(sessionKey) || "";
} catch {}
const conversations = new Map();
const threadKey = () =>
  s.topic === 3 ? "article:" + s.article : "topic:" + s.topic;
const thread = () => conversations.get(threadKey()) || [];
export const connected = () => !!session;
const money = (n) => "¥" + (n / 1e6).toFixed(n >= 1e6 ? 2 : 4);
function clear() {
  session = "";
  usage = null;
  try {
    sessionStorage.removeItem(sessionKey);
  } catch {}
  conversations.clear();
}
async function request(path, body, signal) {
  let r;
  try {
    r = await fetch("/api/" + path, {
      method: body ? "POST" : "GET",
      cache: "no-store",
      signal: signal || AbortSignal.timeout?.(8000),
      headers: {
        "X-Xiaoma": "1",
        "Content-Type": "application/json",
        "X-Session": session,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw Error("网络暂不可用，仍可使用本地练习。");
  }
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== "login") clear();
  if (!r.ok || !Object.keys(data).length)
    throw Error(
      typeof data.detail === "string"
        ? data.detail
        : "服务暂不可用，请稍后再试。",
    );
  return data;
}
export async function refresh() {
  if (!session) return;
  const id = session;
  try {
    const u = await request("usage");
    if (session === id) usage = u;
  } catch {}
}
const label = {
  chat: "发送给教练",
  correct: "AI 纠错",
  word: "AI 释义与例句",
  translate: "AI 翻译全文",
};
export function aiButton(kind) {
  return (
    '<button class="btn full aiAction" data-ai="' +
    kind +
    '">' +
    I("coach") +
    label[kind] +
    "</button>"
  );
}
export function account(full = false) {
  const live = connected();
  const status = live ? "私人账号已登录" : "登录后解锁私人教练";
  return `<section class="aiPanel">
 <div class="between"><div><div class="aiName"><i></i>DeepSeek</div><div class="aiSub">${status}</div></div>
 ${live ? btn(full ? "logout" : "usage", full ? "退出登录" : usage ? usage.calls + " / " + usage.cap + " 次" : "今日用量", "yellow") : btn("signin", "登录", "yellow")}</div>
 ${
   full && live && usage
     ? `<div class="usage"><div class="between">今日调用<b>${usage.calls} / ${usage.cap} 次</b></div>
 <progress value="${usage.calls}" max="${usage.cap}"></progress>
 <div class="between">估算费用<b>${money(usage.cost)} / ${money(usage.budget)}</b></div>
 <progress value="${usage.cost}" max="${usage.budget}"></progress>
 <div class="aiSub">${usage.tokens} tokens · 上海时间零点重置</div>
 <div class="aiSub">按高峰未命中价估算，以平台账单为准。${usage.held ? "含 " + usage.held + " 次未结算预留。" : ""}</div>${btn("refreshUsage", "刷新用量")}</div>`
     : ""
 }
 </section>`;
}
function phrase(text) {
  return `<div class="between"><b class="flex" lang="en">${esc(text)}</b>${sound(text, "square yellow")}</div>`;
}
function correction(x) {
  return `<div class="improvement"><strong>可以这样说</strong>${phrase(x.improved)}<p>${esc(x.note)}</p></div>`;
}
export function chatView() {
  const rows = thread(),
    last = rows.at(-1);
  if (!last) return "";
  return `<div class="conversation">${
    rows.length > 1
      ? `<details><summary>前面的对话 · ${rows.length - 1} 轮</summary>${rows
          .slice(0, -1)
          .map(
            (x) =>
              `<p class="msg mine">${esc(x.answer)}</p><p class="msg">${esc(x.reply)} ${esc(x.question)}</p>`,
          )
          .join("")}</details>`
      : ""
  }
 <div class="msg mine">${esc(last.answer)}</div>
 <div class="msg" id="followup"><div class="between"><b>教练 · 第 ${rows.length} 轮</b>${btn("resetChat", "重新开始")}</div>
 ${phrase(last.reply)}${correction(last)}
 ${phrase(last.question)}<p class="under">${esc(last.hint)}</p></div></div>`;
}
export function cancelAI() {
  if (!active) return;
  active.abort();
  active = null;
}
export function installAI({
  modal,
  close,
  draw,
  go,
  stop,
  controls,
  task,
  term,
  starred,
}) {
  let retry, afterLogin;
  function login(next) {
    afterLogin = next;
    modal(
      "登录私人教练",
      `<form id="loginForm">
 <p class="under">仅限项目所有者。请使用预览登录密码。</p>
 <input type="hidden" autocomplete="username" value="owner">
 <label>私人密码<input id="password" class="field" type="password" autocomplete="current-password" maxlength="128" required placeholder="输入登录密码"></label>
 <p class="loginError" role="alert"></p><button class="btn full blue" type="submit">登录</button>
 <p class="under">登录有效期 12 小时。仅在使用 AI 时发送所需文字，录音不会上传。</p></form>`,
    );
  }
  document.addEventListener("submit", async (e) => {
    if (e.target.id !== "loginForm") return;
    e.preventDefault();
    const form = e.target,
      button = form.querySelector("button");
    if (button.disabled) return;
    button.disabled = true;
    button.textContent = "正在登录…";
    try {
      const res = await request("login", {
        password: form.querySelector("input[type=password]").value,
      });
      if (!form.isConnected) return;
      session = res.session;
      usage = res.usage;
      try {
        sessionStorage.setItem(sessionKey, session);
      } catch {}
      close();
      draw();
      if (afterLogin) afterLogin();
      else toast("私人教练已登录");
    } catch (err) {
      form.querySelector("[role=alert]").textContent = err.message;
      button.disabled = false;
      button.textContent = "登录";
    }
  });
  const actions = {
    signin: () => login(),
    usage: () => go("me"),
    async refreshUsage() {
      await refresh();
      if (s.page === "me") draw();
    },
    async logout() {
      retry = afterLogin = null;
      cancelAI();
      const result = request("logout", {});
      clear();
      close();
      draw();
      try {
        await result;
        toast("已退出，当前对话已清除");
      } catch {
        toast("已清除本机登录，服务端会话将在到期后失效");
      }
    },
    resetChat() {
      stop();
      conversations.delete(threadKey());
      draw();
    },
    retryAI() {
      retry?.();
    },
    confirmAI() {
      retry?.();
    },
  };
  function input(kind) {
    if (kind === "word") {
      const context =
        s.page === "read"
          ? s.article
              .split(/(?<=[.!?])\s+|\n+/)
              .find((x) => x.toLowerCase().includes(term().toLowerCase())) || ""
          : s.page === "today"
            ? cards[s.index][2]
            : s.page === "coach"
              ? topics[s.topic][0]
              : "";
      return { text: term(), context };
    }
    if (kind === "translate") return { text: s.article };
    const text = $("#response").value.trim();
    if (!text) {
      toast("先输入一句英语");
      $("#response").focus();
      return;
    }
    if (text.length > 800) {
      toast("每次最多 800 个字符，请分段练习");
      return;
    }
    if (kind === "correct")
      return {
        text,
        context:
          s.page === "today"
            ? cards[s.index][3]
            : thread().at(-1)?.question || topics[s.topic][0],
      };
    return {
      text,
      context: topics[s.topic][0] + (s.topic === 3 ? "\n" + s.article : ""),
      history: thread()
        .slice(-3)
        .map(({ answer, question }) => ({ answer, question })),
    };
  }
  async function run(kind, payload) {
    if (active) return;
    retry = () => run(kind, payload);
    if (!connected())
      return login(() =>
        modal(
          label[kind],
          `<p class="under">将把所选文字和相关语境发送给 DeepSeek。</p>${btn("confirmAI", "确认发送", "full blue")}`,
        ),
      );
    if (
      ["chat", "correct"].includes(kind) &&
      $("#response")?.value.trim() !== payload.text
    )
      return toast("内容已变更，请重新提交");
    const controller = new AbortController();
    active = controller;
    modal(
      label[kind],
      '<div class="thinking" role="status"><i></i>DeepSeek 正在回答…</div><p class="under">关闭后停止等待，已发出的请求可能计费。</p>',
    );
    const clock = setTimeout(() => controller.abort(), 55000);
    try {
      const data = await request(
        "learn",
        { id: crypto.randomUUID(), kind, ...payload },
        controller.signal,
      );
      if (active !== controller) return;
      usage = data.usage;
      const x = data.result;
      active = null;
      retry = afterLogin = null;
      close();
      if (kind === "chat") {
        const rows = thread();
        rows.push({ ...x, answer: payload.text });
        conversations.set(threadKey(), rows);
        delete s.drafts[task()];
        save();
        draw();
        $("#followup").scrollIntoView({ block: "center" });
        return;
      }
      if (kind === "correct") {
        modal(
          "表达建议",
          `<p class="under">你的原句</p><p>${esc(payload.text)}</p>${correction(x)}${controls()}`,
        );
      } else if (kind === "word") {
        modal(
          payload.text,
          `<p class="under">DeepSeek · 语境释义</p><div class="between"><b class="flex">${esc(x.meaning)}</b>${sound(payload.text)}</div><div class="improvement">${phrase(x.example)}<p>${esc(x.translation)}</p></div>${controls()}${btn("collect", starred(payload.text) ? "移出收藏" : "加入收藏", "full pink", "heart")}`,
        );
      } else
        modal(
          "全文翻译",
          `<div class="translated">${esc(x.translation)}</div><details><summary>对照英文原文</summary><p>${esc(payload.text)}</p></details>`,
        );
      draw();
    } catch (err) {
      if (active !== controller) return;
      active = null;
      draw();
      modal(
        "暂未取得回答",
        `<p class="under">${esc(err.message)}</p>${btn("retryAI", session ? "重试" : "重新登录", "full blue")}`,
      );
    } finally {
      clearTimeout(clock);
    }
  }
  return {
    actions,
    click(kind) {
      const payload = input(kind);
      if (payload) run(kind, payload);
    },
  };
}
