import { Router, type IRouter } from "express";
import { StreamInterviewConversationBody, StreamInterviewVoiceBody } from "@workspace/api-zod";
import { decodeRecording, event, speakTurn, transcribeRecording } from "../lib/interviewer";
import { completeInterviewTurn } from "../lib/interview-turn";

const router: IRouter = Router();
for (const voice of [false, true]) {
  router.post(voice ? "/coach/voice" : "/coach/conversation", async (req, res): Promise<void> => {
    const parsed = voice ? StreamInterviewVoiceBody.safeParse(req.body)
      : StreamInterviewConversationBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "The conversation or recording is incomplete. Your transcript is still available." });
      return;
    }
    const data = parsed.data;
    const plain = "action" in data ? data : undefined;
    if (JSON.stringify({ ...data, ...("audio" in data ? { audio: "" } : {}) }).length > 160000 ||
      (plain?.action === "message" && !plain.message?.trim())) {
      res.status(400).json({ error: "The conversation is too long or the message is empty. Finish this interview and start a new one." });
      return;
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 150000);
    res.on("close", () => controller.abort());
    res.status(200).set({
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
      "Connection": "keep-alive",
    });
    res.flushHeaders();
    const heartbeat = setInterval(() => { if (!res.destroyed) res.write(": keep-alive\n\n"); }, 10000);
    const started = performance.now();
    const timings: { decodeMs?: number; transcriptMs?: number; firstAudioMs?: number } = {};
    try {
      let wav: Buffer | undefined;
      if ("audio" in data) {
        wav = await decodeRecording(data.audio, controller.signal);
        timings.decodeMs = Math.round(performance.now() - started);
      }
      const recording = wav;
      const text = await completeInterviewTurn({
        signal: controller.signal,
        respond: () => speakTurn(data, plain?.action ?? "message", plain?.message ?? "", recording, res,
          controller.signal, () => { timings.firstAudioMs = Math.round(performance.now() - started); }),
        transcribe: recording ? () => transcribeRecording(recording, controller.signal) : undefined,
        publishTranscript: text => {
          timings.transcriptMs = Math.round(performance.now() - started);
          event(res, "user_transcript", { text });
        },
      });
      event(res, "done", { text });
      // Durations only: never log audio, résumé text, answers or transcript content.
      req.log.info({ ...timings, totalMs: Math.round(performance.now() - started), voice },
        "Interview turn timings");
    } catch (error) {
      controller.abort();
      if (!res.destroyed) {
        const issue = error as { name?: string; status?: number; code?: string };
        req.log.warn({
          kind: issue.name,
          providerStatus: issue.status,
          code: issue.code && /^[a-zA-Z0-9_.-]+$/.test(issue.code) ? issue.code : undefined,
        }, "Conversational voice response failed");
        event(res, "error", { message: "Vilma could not complete this response. Check your connection and retry. Your transcript is kept." });
      }
    } finally {
      clearTimeout(timeout); clearInterval(heartbeat);
      res.end();
    }
  });
}
export default router;
