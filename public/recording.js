export class Recording {
  constructor(update) {
    this.update = update;
    this.seq = 0;
    this.phase = "idle";
  }
  status(phase, message = "") {
    this.phase = phase;
    this.message = message;
    this.update();
  }
  release() {
    clearTimeout(this.limit);
    const r = this.recorder;
    this.recorder = null;
    if (r?.state === "recording") r.stop();
    r?.stream.getTracks().forEach((t) => t.stop());
  }
  reset(discard = true) {
    this.seq++;
    this.release();
    this.audio?.pause();
    this.audio = null;
    if (discard && this.url) {
      URL.revokeObjectURL(this.url);
      this.url = null;
    }
    this.status("idle");
  }
  async toggle() {
    if (this.phase === "request") return this.reset();
    if (this.phase === "recording") {
      this.status("saving", "正在准备回听…");
      this.release();
      return;
    }
    if (this.phase === "saving") return;
    this.reset();
    const id = this.seq;
    this.status("request", "等待麦克风权限，可点取消。");
    let stream;
    const fail = () => {
      if (id === this.seq) {
        this.reset();
        this.status(
          "error",
          "录音不可用，请检查麦克风权限，或在下方输入文字。",
        );
      }
    };
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (id !== this.seq) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const chunks = [];
      const mimeType = [
        "audio/webm;codecs=opus",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ].find((t) => MediaRecorder.isTypeSupported?.(t));
      const r = (this.recorder = new MediaRecorder(
        stream,
        mimeType ? { mimeType } : {},
      ));
      r.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      r.onerror = fail;
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (id !== this.seq) return;
        clearTimeout(this.limit);
        if (!chunks.length) return fail();
        this.url = URL.createObjectURL(
          new Blob(chunks, { type: r.mimeType || chunks[0].type }),
        );
        this.status("idle", "已录好，点回听对比。换题后录音会清除。");
      };
      r.start();
      this.status("recording", "录音中 · 最长 60 秒，仅供本次回听。");
      this.limit = setTimeout(() => {
        if (id === this.seq) this.toggle();
      }, 60000);
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      fail();
    }
  }
  listen() {
    if (this.phase === "listening") return this.reset(false);
    if (!this.url) return;
    const a = (this.audio = new Audio(this.url));
    this.status("listening", "正在回听…");
    a.onended = () => {
      if (a === this.audio) this.reset(false);
    };
    a.play().catch(() => {
      if (a === this.audio) this.status("error", "无法回听，请重新录音。");
    });
  }
}
