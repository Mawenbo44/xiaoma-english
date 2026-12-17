const $ = (q) => document.querySelector(q),
  view = $("#view"),
  sheet = $("#sheet"),
  esc = (x) =>
    String(x).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
const paths = {
  play: "M7 4v16l13-8z",
  stop: "M5 5h14v14H5z",
  prev: "M5 5v14M19 5 8 12l11 7z",
  next: "M19 5v14M5 5l11 7-11 7z",
  loop: "M3 11V8a3 3 0 0 1 3-3h13l-3-3m3 3-3 3M21 13v3a3 3 0 0 1-3 3H5l3 3m-3-3 3-3",
  heart: "M12 21 3 12C-2 5 7 0 12 6c5-6 14-1 9 6z",
  sound: "M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q7 7 0 14",
  mic: "M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0m-7 7v4m-4 0h8",
  read: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
  today:
    "M3 12V9a9 9 0 0 1 18 0v6M3 12h5v8H5a2 2 0 0 1-2-2zm18 0h-5v8h3a2 2 0 0 0 2-2z",
  vocab: "M4 6h14v15H4zM7 3h14v15M8 11h6m-6 4h4",
  coach:
    "M4 4h16q2 0 2 2v10q0 2-2 2h-8l-6 4v-4H4q-2 0-2-2V6q0-2 2-2zM8 10v2m4-4v6m4-4v2",
  me: "M7 7a5 5 0 1 0 10 0 5 5 0 1 0-10 0M3 22a9 8 0 0 1 18 0z",
  close: "M6 6l12 12M6 18 18 6",
  wave: "M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4",
  menu: "M3 5h18M3 12h18M3 19h18",
  tick: "M4 12l5 5L20 6",
};
function I(k, fill = false) {
  return (
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="' +
    (fill ? "currentColor" : "none") +
    '" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    paths[k] +
    '"/></svg>'
  );
}
let toastId;
function toast(t) {
  const el = $("#toast");
  el.textContent = t;
  el.style.display = "block";
  clearTimeout(toastId);
  toastId = setTimeout(() => (el.style.display = "none"), 2300);
}
function btn(a, t, cls = "", ic = "") {
  return (
    '<button class="btn ' +
    cls +
    '" data-act="' +
    a +
    '">' +
    (ic ? I(ic) : "") +
    t +
    "</button>"
  );
}
function smallBtn(a, k, t, cls = "square", fill = false) {
  return (
    '<button class="' +
    cls +
    '" data-act="' +
    a +
    '" aria-label="' +
    t +
    '">' +
    I(k, fill) +
    "</button>"
  );
}
function sound(t, cls = "square yellow") {
  return (
    '<button class="' +
    cls +
    '" data-sound="' +
    esc(t) +
    '" aria-label="播放 ' +
    esc(t) +
    '">' +
    I("sound") +
    "</button>"
  );
}
function burst() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (let i = 0; i < 23; i++) {
    let e = document.createElement("i");
    e.className = "particle";
    e.style.cssText =
      "--x:" +
      (Math.random() * 440 - 220) +
      "px;--y:" +
      (Math.random() * 510 - 340) +
      "px;background:" +
      ["#ff533e", "#5347ff", "#ffdc39", "#ff91c3"][i % 4];
    document.body.append(e);
    setTimeout(() => e.remove(), 920);
  }
}
export { $, view, sheet, esc, I, toast, btn, smallBtn, sound, burst };

// Quick play is bound to this sentence, even when another item is speaking.
export function rates(text) {
  return `<div class="rates" data-sentence="${esc(text)}">${[1, 0.7, 0.5].map((n) => `<button data-quick="${n}" aria-label="以 ${n.toFixed(1)} 倍朗读 ${esc(text.slice(0, 72))}">${I("play", true)}${n.toFixed(1)}×</button>`).join("")}</div>`;
}
