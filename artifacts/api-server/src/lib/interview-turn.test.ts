import assert from "node:assert/strict";
import { test } from "node:test";
import { completeInterviewTurn } from "./interview-turn";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

test("reply starts without waiting for transcription; completion waits for both", async () => {
  const transcript = deferred<string>();
  const events: string[] = [];
  const result = completeInterviewTurn({
    signal: new AbortController().signal,
    transcribe: () => transcript.promise,
    respond: async () => { events.push("first-audio"); return "What was the outcome?"; },
    publishTranscript: text => events.push(text),
  }).then(reply => { events.push("done"); return reply; });
  await Promise.resolve();
  assert.deepEqual(events, ["first-audio"]);
  transcript.resolve("  I led the project.  ");
  assert.equal(await result, "What was the outcome?");
  assert.deepEqual(events, ["first-audio", "I led the project.", "done"]);
});

test("an early transcript does not complete the turn before the reply", async () => {
  const reply = deferred<string>();
  const events: string[] = [];
  const result = completeInterviewTurn({
    signal: new AbortController().signal,
    transcribe: async () => "My answer",
    respond: () => reply.promise,
    publishTranscript: text => events.push(text),
  }).then(text => { events.push("done"); return text; });
  await Promise.resolve();
  assert.deepEqual(events, ["My answer"]);
  reply.resolve("A follow-up question");
  assert.equal(await result, "A follow-up question");
  assert.deepEqual(events, ["My answer", "done"]);
});

test("typed turns do not need transcription", async () => {
  assert.equal(await completeInterviewTurn({
    signal: new AbortController().signal,
    respond: async () => "Thanks. What changed?",
    publishTranscript: () => assert.fail("Typed input must not be transcribed"),
  }), "Thanks. What changed?");
});

test("unusable transcripts fail explicitly, rather than completing without an answer", async () => {
  for (const text of ["   ", "a".repeat(10001)]) {
    await assert.rejects(completeInterviewTurn({
      signal: new AbortController().signal,
      respond: async () => "A reply",
      transcribe: async () => text,
      publishTranscript: () => assert.fail("An invalid transcript must not be published"),
    }), /No usable speech/);
  }
});

test("cancellation prevents late transcripts from being published", async () => {
  const transcript = deferred<string>();
  const controller = new AbortController();
  const result = completeInterviewTurn({
    signal: controller.signal,
    respond: async () => "A reply",
    transcribe: () => transcript.promise,
    publishTranscript: () => assert.fail("An aborted answer must not be published"),
  });
  controller.abort();
  transcript.resolve("A late answer");
  await assert.rejects(result, { name: "AbortError" });
});

test("model failure does not leave an unhandled transcription rejection", async () => {
  const transcript = deferred<string>();
  const controller = new AbortController();
  const result = completeInterviewTurn({
    signal: controller.signal,
    respond: async () => { throw new Error("Model unavailable"); },
    transcribe: () => transcript.promise,
    publishTranscript: () => assert.fail("A failed turn must not publish a late answer"),
  });
  await assert.rejects(result, /Model unavailable/);
  controller.abort();
  transcript.reject(new Error("Transcription cancelled"));
  await new Promise(resolve => setImmediate(resolve));
});
