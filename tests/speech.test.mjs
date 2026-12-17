import { test } from "node:test";
import assert from "node:assert/strict";
import { Speech } from "../public/speech.js";
function setup(t, n = 3) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const calls = [];
  const speech = new Speech(
    { speed: 0.5, n, gap: 4 },
    () => {},
    {
      cancel() {
        calls.at(-1)?.onerror();
      },
      speak(u) {
        calls.push(u);
        u.onstart();
      },
    },
    (text) => ({ text }),
  );
  speech.toggle("Improve");
  return {
    speech,
    calls,
    wait(ms = 4000) {
      for (let i = 0; i < ms; i += 1000) t.mock.timers.tick(1000);
    },
  };
}
test("M1-03 3 utterances with exactly two 4s gaps", (t) => {
  const { calls, speech, wait } = setup(t);
  for (let i = 0; i < 2; i++) {
    calls[i].onend();
    assert.equal(speech.phase, "gap");
    wait(3000);
    assert.equal(speech.remaining, 1);
    assert.equal(calls.length, i + 1);
    wait(1000);
  }
  calls[2].onend();
  assert.equal(speech.phase, "idle");
  wait(10000);
  assert.equal(calls.length, 3);
  assert.ok(
    calls.every(
      (u) => u.rate === 0.5 && u.text === "Improve" && u.lang === "en-US",
    ),
  );
});
test("M1-04 speed changes restart only current round, cancel stale callbacks", (t) => {
  const { calls, speech, wait } = setup(t);
  calls[0].onend();
  wait();
  speech.rate(0.7);
  assert.equal(speech.round, 2);
  assert.equal(calls[2].rate, 0.7);
  calls[1].onend();
  calls[1].onerror();
  assert.equal(speech.phase, "playing");
  calls[2].onend();
  speech.rate(1);
  wait();
  assert.equal(speech.round, 3);
  assert.equal(calls[3].rate, 1);
  calls[3].onend();
  wait();
  assert.equal(calls.length, 4);
});
test("M1-04 interrupt infinite loop and repeat tap", (t) => {
  const { calls, speech, wait } = setup(t, 0);
  calls[0].onend();
  wait();
  calls[1].onend();
  speech.toggle("Workflow");
  speech.toggle("Workflow");
  calls[2].onend();
  wait(12000);
  assert.equal(calls.length, 3);
  assert.equal(speech.phase, "idle");
});
test("unsupported voice errors remain retryable", (t) => {
  const { calls, speech } = setup(t);
  calls[0].onerror();
  assert.equal(speech.phase, "error");
  speech.toggle("Improve");
  assert.equal(speech.phase, "playing");
});
