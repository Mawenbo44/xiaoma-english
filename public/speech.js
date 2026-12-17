// A single generation owns each utterance and its gap. Invalidate before cancel:
// some engines deliver a synchronous error on cancel, others an asynchronous end.
export class Speech {
  constructor(
    settings,
    notify,
    engine = globalThis.speechSynthesis,
    make = (text) => new SpeechSynthesisUtterance(text),
  ) {
    Object.assign(this, {
      settings,
      notify,
      engine,
      make,
      token: 0,
      phase: "idle",
      text: "",
      round: 0,
    });
  }
  set(phase) {
    this.phase = phase;
    this.notify();
  }
  clear() {
    this.token++;
    clearTimeout(this.timer);
    this.utterance = null;
    this.engine?.cancel();
  }
  stop(phase = "idle") {
    this.clear();
    this.text = "";
    this.set(phase);
  }
  toggle(text) {
    if (text === this.text) return this.stop();
    this.clear();
    this.text = text;
    this.round = 1;
    this.play();
  }
  rate(value) {
    this.settings.speed = value;
    if (this.text && this.phase !== "gap") {
      this.clear();
      this.play();
    } else this.notify();
  }
  play() {
    const id = ++this.token;
    this.set("loading");
    const fail = () => {
      if (id === this.token) this.stop("error");
    };
    try {
      if (!this.engine) return fail();
      const u = (this.utterance = this.make(this.text));
      u.lang = "en-US";
      u.rate = this.settings.speed;
      const voices = this.engine.getVoices?.() || [];
      const local = voices.find(
        (v) => /^en[-_]/i.test(v.lang) && v.localService,
      );
      if (local) {
        u.lang = local.lang;
        u.voice = local;
      }
      this.timer = setTimeout(fail, 12000);
      u.onstart = () => {
        if (id !== this.token) return;
        clearTimeout(this.timer);
        this.set("playing");
      };
      u.onerror = fail;
      u.onend = () => {
        if (id !== this.token) return;
        clearTimeout(this.timer);
        this.onHeard?.(this.text, this.settings.speed);
        if (this.settings.n && this.round >= this.settings.n)
          return this.stop();
        const gapId = ++this.token;
        this.remaining = this.settings.gap;
        const tick = () => {
          if (gapId !== this.token) return;
          if (!this.remaining) {
            this.round++;
            this.play();
            return;
          }
          this.set("gap");
          this.timer = setTimeout(() => {
            this.remaining--;
            tick();
          }, 1000);
        };
        tick();
      };
      this.engine.speak(u);
    } catch {
      fail();
    }
  }
}
