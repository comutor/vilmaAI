type InterviewTasks = {
  respond: () => Promise<string>;
  transcribe?: () => Promise<string>;
  publishTranscript: (text: string) => void;
  signal: AbortSignal;
};

/**
 * Audio replies can begin before the transcript arrives. Completion still waits
 * for both, so the next turn and saved feedback never omit the applicant's answer.
 */
export async function completeInterviewTurn(tasks: InterviewTasks): Promise<string> {
  tasks.signal.throwIfAborted();
  const transcription = tasks.transcribe
    ? tasks.transcribe().then(raw => {
        tasks.signal.throwIfAborted();
        const text = raw.trim();
        if (!text || text.length > 10000) throw new Error("No usable speech");
        tasks.publishTranscript(text);
      })
    : Promise.resolve();
  const [reply] = await Promise.all([tasks.respond(), transcription]);
  tasks.signal.throwIfAborted();
  return reply;
}
