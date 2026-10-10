import assert from "node:assert/strict";
import { test } from "node:test";
import { isAudioOffer, realtimeConfig, REALTIME_DURATION_MS } from "./realtime-session";

test("only audio and data are negotiated, never camera video", () => {
  assert.equal(isAudioOffer("v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n"), true);
  assert.equal(isAudioOffer("v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\n"), false);
  assert.equal(isAudioOffer("v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n"), false);
  assert.equal(isAudioOffer("invalid"), false);
});

test("Realtime preserves approved silence, interruption, identity and local camera policy", () => {
  const config = realtimeConfig({
    preparation: { resume: "Career details", jobDescription: "Job details", role: "Engineer", style: "behavioral", questionCount: 3 },
    plan: { summary: "Practice", competencies: [], strengths: [], focusAreas: [], questions: ["Tell me about yourself"] },
    messages: [], voice: "nova",
  });
  assert.equal(config.audio.input.turn_detection.silence_duration_ms, 1500);
  assert.equal(config.audio.input.turn_detection.interrupt_response, true);
  assert.equal(config.audio.input.turn_detection.create_response, true);
  assert.match(config.instructions, /AI interviewer/);
  assert.match(config.instructions, /camera is only a local preview/);
  assert.match(config.instructions, /English by default/);
  assert.match(config.instructions, /only when the applicant explicitly asks/);
  assert.match(config.instructions, /return to English/);
  assert.equal(config.audio.input.transcription.language, "en");
  assert.equal(config.audio.output.voice, "marin");
  assert.equal(REALTIME_DURATION_MS, 900000);
});

