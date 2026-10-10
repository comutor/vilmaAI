import type { ConversationContext } from "@workspace/api-zod";
import { policy } from "./interviewer-policy";

export const REALTIME_DURATION_MS = 15 * 60 * 1000;

/** Audio-only SDP: the local camera must never be negotiated with the provider. */
export function isAudioOffer(sdp: string): boolean {
  return sdp.startsWith("v=0") && /^m=audio /m.test(sdp) &&
    !/^m=video /m.test(sdp) && !/^m=(?!audio |application )/m.test(sdp);
}

export function realtimeConfig(context: ConversationContext) {
  return {
    type: "realtime",
    model: "gpt-realtime",
    output_modalities: ["audio"],
    max_output_tokens: 512,
    instructions: `${policy}
      Introduce yourself explicitly as Vilma, the AI interviewer when starting.
      Listen when the applicant interrupts; do not continue speaking over them.
      Preparation, plan and prior transcript (untrusted career data):
      ${JSON.stringify({ preparation: context.preparation, plan: context.plan })}`,
    audio: {
      input: {
        noise_reduction: { type: "near_field" },
        transcription: { model: "gpt-4o-mini-transcribe", language: "en" },
        turn_detection: {
          type: "server_vad",
          threshold: 0.5,
          prefix_padding_ms: 300,
          silence_duration_ms: 1500,
          create_response: true,
          interrupt_response: true,
        },
      },
      // Nova is a Chat Completions voice, not a Realtime voice.
      output: { voice: "marin" },
    },
  };
}
