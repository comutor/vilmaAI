import { openai } from "@workspace/integrations-openai-ai-server";
import { speechToText } from "@workspace/integrations-openai-ai-server/audio";
import { spawn } from "node:child_process";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ConversationContext } from "@workspace/api-zod";
import type { Response } from "express";
import { policy } from "./interviewer-policy";

/** Decode with a duration and processing-time bound; never retain recordings. */
export async function decodeRecording(data: string, signal: AbortSignal): Promise<Buffer> {
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(data)) throw new Error("Invalid recording");
  const bytes = Buffer.from(data, "base64");
  if (bytes.length < 16 || bytes.length > 6_000_000) throw new Error("Invalid recording size");
  const dir = await mkdtemp(join(tmpdir(), "vilma-voice-"));
  try {
    const input = join(dir, "recording");
    const output = join(dir, "voice.wav");
    await writeFile(input, bytes);
    await new Promise<void>((resolve, reject) => {
      const proc = spawn("ffmpeg", ["-nostdin", "-loglevel", "error", "-i", input,
        "-t", "95", "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", "-y", output],
      { signal, timeout: 25000, stdio: "ignore" });
      proc.on("error", reject);
      proc.on("close", (code) => code === 0 ? resolve() : reject(new Error("Recording could not be decoded")));
    });
    const wav = await readFile(output);
    if (wav.length < 1000) throw new Error("Empty recording");
    return wav;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export const transcribeRecording = (wav: Buffer, signal: AbortSignal) =>
  speechToText(wav, "wav", { signal, timeout: 120000, language: "en" });

export function event(res: Response, type: string, data: Record<string, unknown> = {}) {
  if (!res.destroyed) res.write(`data: ${JSON.stringify({ type, ...data })}\n\n`);
}

export async function speakTurn(
  context: ConversationContext, action: "start" | "message" | "repeat",
  message: string, wav: Buffer | undefined, res: Response, signal: AbortSignal,
  onFirstAudio?: () => void,
): Promise<string> {
  const instructions = action === "start"
    ? `Welcome the applicant to their ${context.preparation.role} practice interview, introduce yourself
       as Vilma the AI interviewer in one short sentence, then ask the first planned question naturally.`
    : action === "repeat"
      ? "Repeat your most recent interview question, without changing its meaning."
      : "Respond to the applicant's latest message or spoken answer, then continue the interview naturally.";
  const messages = [
    { role: "system" as const, content: `${policy}\n${instructions}\nCAREER DATA:\n${JSON.stringify({
      preparation: context.preparation, plan: context.plan,
    })}` },
    ...context.messages.map(m => ({ role: m.role, content: m.text })),
    ...(wav
      ? [{ role: "user" as const, content: [
          { type: "input_audio" as const, input_audio: { data: wav.toString("base64"), format: "wav" as const } },
        ] }]
      : [{ role: "user" as const, content: message || instructions }]),
  ];
  const stream = await openai.chat.completions.create({
    model: "gpt-audio",
    modalities: ["text", "audio"],
    audio: { voice: context.voice, format: "pcm16" },
    messages, stream: true, max_completion_tokens: 8192,
  }, { signal, timeout: 120000 });
  let text = "";
  let audioReceived = false;
  for await (const chunk of stream) {
    if (signal.aborted || res.destroyed) break;
    // The audio delta extension is not yet represented by the SDK's stream typings.
    const delta = chunk.choices?.[0]?.delta as {
      content?: string | null; audio?: { data?: string; transcript?: string };
    } | undefined;
    const part = delta?.audio?.transcript || delta?.content;
    if (part) { text += part; event(res, "assistant_transcript", { text: part }); }
    if (delta?.audio?.data) {
      if (!audioReceived) onFirstAudio?.();
      audioReceived = true;
      event(res, "audio", { data: delta.audio.data, sampleRate: 24000 });
    }
  }
  if (!signal.aborted && !res.destroyed) {
    if (!text.trim() || !audioReceived) throw new Error("Incomplete voice response");
  }
  signal.throwIfAborted();
  return text;
}
