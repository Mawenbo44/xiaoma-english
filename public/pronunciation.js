import { esc, rates, $ } from "./ui.js";
import { aiButton } from "./ai.js";

const tokenize = (t) =>
  t
    .toLowerCase()
    .replace(/\ba[. ]+i\b/g, "ai")
    .replace(/\bwork flow\b/g, "workflow")
    .replaceAll("’", "'")
    .match(/[a-z]+(?:'[a-z]+)*/g) || [];

// Align words so a single omission doesn't shift every following word.
export function compare(target, actual) {
  const a = tokenize(target),
    b = tokenize(actual);
  const d = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => i + j),
  );
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + Number(a[i - 1] !== b[j - 1]),
      );
    }
  let i = a.length,
    j = b.length;
  const changes = [];
  while (i || j) {
    if (i && j && a[i - 1] === b[j - 1]) {
      i--;
      j--;
      continue;
    }
    if (i && j && d[i][j] === 1 + d[i - 1][j - 1])
      changes.unshift([a[--i], b[--j]]);
    else if (i && d[i][j] === 1 + d[i - 1][j]) changes.unshift([a[--i], null]);
    else changes.unshift([null, b[--j]]);
  }
  return changes;
}
export function pronunciation(target) {
  return `<details id="pron" data-target="${esc(target)}"><summary>发音练习 · 识别跟读</summary>
 <p class="under">点下方按钮，重新读一遍。浏览器可能将语音发送至其识别服务。本站不上传录音给 DeepSeek。</p>
 <button class="btn full yellow" data-pron="start">开始识别</button>
 <div id="heardText" role="status"></div>
 <p class="under">识别可能有误，仅供对照，不能判断音素准确度。</p>
 <p class="under">获取建议时，只发送原句和识别文字。</p>${aiButton("pronounce")}</details>`;
}
export function installPronunciation({ stop, sync }) {
  let current, timeout;
  function cancel() {
    const r = current;
    current = null;
    clearTimeout(timeout);
    if (r) {
      r.abort();
      if ($("#heardText")) $("#heardText").textContent = "识别已取消。";
      if ($("[data-pron=start]"))
        $("[data-pron=start]").textContent = "重新识别";
    }
  }
  function click() {
    if (current) {
      cancel();
      return;
    }
    stop(false);
    const target = $("#pron").dataset.target,
      box = $("#heardText"),
      button = $("[data-pron=start]");
    delete box.dataset.transcript;
    const Recognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      box.textContent =
        "本浏览器不支持语音识别。可录音回听，再点下方按钮获取原句发音要点。";
      return;
    }
    let r;
    function finish(message) {
      if (current !== r) return;
      current = null;
      clearTimeout(timeout);
      button.textContent = "重新识别";
      box.innerHTML = message;
      sync();
    }
    try {
      r = current = new Recognition();
      r.lang = "en-US";
      r.continuous = false;
      r.interimResults = false;
      r.onresult = (e) => {
        if (current !== r) return;
        const transcript = e.results[0][0].transcript.trim().slice(0, 500);
        if (!tokenize(transcript).length)
          return finish("未识别出英语，请再读一遍。");
        box.dataset.transcript = transcript;
        const changes = compare(target, transcript);
        finish(
          `<p>识别为 · ${esc(transcript)}</p>${changes.length ? changes.map(([want, got]) => `<div class="list">${want ? "<b>" + esc(want) + "</b> · " + (got ? "听成 " + esc(got) : "未识别到") : "多识别出 " + esc(got)}${want ? rates(want) : ""}</div>`).join("") : "<p>识别文字与原句一致。试着用正常语速再读一次。</p>"}`,
        );
      };
      r.onerror = (e) =>
        finish(
          e.error === "not-allowed"
            ? "麦克风权限被拒绝。可先听示范。"
            : "没有识别成功，请检查网络和设备权限，或录音回听。",
        );
      r.onend = () => finish("没有听清，请再试。");
      button.textContent = "取消识别";
      box.textContent = "正在听，请读出上面的句子…";
      timeout = setTimeout(cancel, 20000);
      r.start();
    } catch {
      current = null;
      clearTimeout(timeout);
      button.textContent = "重试";
      box.textContent = "本机无法启动识别，可录音回听。";
    }
  }
  document.addEventListener(
    "toggle",
    (e) => {
      if (e.target.id === "pron" && !e.target.open) cancel();
    },
    true,
  );
  return { cancel, click };
}
