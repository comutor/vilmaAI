export type LiveLine = { id: string; role: 'user' | 'assistant'; text: string };

/** Event IDs make duplicate completions idempotent; placeholders preserve late-STT order. */
export class RealtimeTranscript {
  readonly lines = new Map<string, LiveLine>();
  readonly pending = new Set<string>();
  private interrupted = new Set<string>();
  private assistantId?: string;
  constructor(private publish: (line: LiveLine) => void) {}

  reserve(id: string, role: LiveLine['role']) {
    if (!this.lines.has(id)) {
      const line = { id, role, text: '' };
      this.lines.set(id, line);
      this.publish(line);
    }
    if (role === 'assistant') this.assistantId = id;
  }

  text(id: string, role: LiveLine['role'], text: string, delta: boolean) {
    if (this.interrupted.has(id)) return;
    this.reserve(id, role);
    const line = { id, role, text: delta ? this.lines.get(id)!.text + text : text };
    this.lines.set(id, line);
    this.publish(line);
  }

  interrupt() {
    if (!this.assistantId) return;
    this.interrupted.add(this.assistantId);
    // Preserve already displayed words, never replace them with an unplayed completion.
    this.assistantId = undefined;
  }
}
