import { sample, plan } from "./lesson.js";
let db,
  stale = false;
export const state = {
  plan,
  speed: 1,
  n: 1,
  gap: 2,
  index: 0,
  stars: [],
  done: [],
  articles: [],
  attempts: [],
  drafts: {},
  page: "today",
  topic: 0,
  article: sample,
};
function query(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
export async function restore() {
  const req = indexedDB.open("xiaoma-lesson", 1);
  req.onupgradeneeded = () => {
    for (const name of ["lesson", "pending"])
      req.result.createObjectStore(name);
  };
  db = await query(req);
  const saved = await query(
    db.transaction("lesson").objectStore("lesson").get("first"),
  );
  if (saved) Object.assign(state, saved);
  else save();
}
export function save(type, detail = {}) {
  if (!db || stale) return;
  const tx = db.transaction(["lesson", "pending"], "readwrite");
  tx.onabort = () => window.dispatchEvent(new Event("storagefailure"));
  // Compare and commit in a single serialized transaction. Capture before
  // awaiting IndexedDB so adjacent keystrokes have separate revisions.
  const lesson = tx.objectStore("lesson");
  const previous = state.revision;
  state.revision = crypto.randomUUID();
  const snapshot = structuredClone(state);
  const read = lesson.get("first");
  read.onsuccess = () => {
    if (read.result?.revision !== previous) {
      if (!stale) {
        stale = true;
        window.dispatchEvent(new Event("lessonconflict"));
      }
      return;
    }
    lesson.put(snapshot, "first");
    if (type) {
      const event = {
        id: crypto.randomUUID(),
        type,
        at: Date.now(),
        speed: snapshot.speed,
        ...detail,
      };
      tx.objectStore("pending").put(event, event.id);
    }
  };
}
export function legacy() {
  try {
    return localStorage.getItem("fluent-tape3");
  } catch {
    return null;
  }
}
export function readBackup(raw) {
  const data = JSON.parse(raw);
  if (!data || Array.isArray(data) || typeof data !== "object") throw Error();
  const clean = {};
  for (const [key, max] of [
    ["stars", 200],
    ["articles", 5000],
  ]) {
    const arr = data[key] ?? [];
    if (
      !Array.isArray(arr) ||
      arr.length > 1000 ||
      arr.some((v) => typeof v !== "string" || !v.trim() || v.length > max)
    )
      throw Error();
    clean[key] = [...new Set(arr)];
  }
  if (!clean.articles.length && !clean.stars.length) throw Error();
  return clean;
}
