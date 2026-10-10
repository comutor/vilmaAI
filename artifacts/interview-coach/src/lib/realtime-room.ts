import type { RealtimeInterviewInput, RealtimeInterviewConnection } from '@workspace/api-client-react';
import { basePath } from './base';
import { RealtimeTranscript, type LiveLine } from './realtime-transcript';

type LiveStatus = 'connecting' | 'listening' | 'recording' | 'thinking' | 'speaking';
type Callbacks = {
  line: (line: LiveLine) => void;
  status: (status: LiveStatus) => void;
  error: (message: string) => void;
  microphone: (enabled: boolean) => void;
  pending: (count: number) => void;
  transcriptionFailed: () => void;
};

/** Only microphone audio goes on the peer connection. No MediaRecorder or raw audio storage. */
export class RealtimeRoom {
  private peer?: RTCPeerConnection;
  private channel?: RTCDataChannel;
  private stream?: MediaStream;
  private output = new Audio();
  private leaseId?: string;
  private closed = false;
  private ready = false;
  private recording = false;
  private generating = false;
  private playing = false;
  private expiry?: ReturnType<typeof setTimeout>;
  private prefix = `live-${crypto.randomUUID()}-`;
  private ledger: RealtimeTranscript;
  private seeded = new Set<string>();
  private onPageHide = () => this.close();
  private rejectReady?: (error: Error) => void;
  private closing?: Promise<boolean>;

  constructor(private callbacks: Callbacks) {
    this.output.autoplay = true;
    this.output.setAttribute('playsinline', '');
    this.ledger = new RealtimeTranscript(line => callbacks.line({ ...line, id: this.prefix + line.id }));
    window.addEventListener('pagehide', this.onPageHide);
  }
  get connected() { return this.ready && !this.closed && this.channel?.readyState === 'open'; }
  get pending() { return this.ledger.pending.size + (this.recording ? 1 : 0); }
  private updatePending() { this.callbacks.pending(this.pending); }
  private status() {
    if (!this.closed) this.callbacks.status(this.recording ? 'recording' :
      this.playing ? 'speaking' : this.generating ? 'thinking' : 'listening');
  }
  private send(event: object) {
    if (this.channel?.readyState !== 'open') throw new Error('Live voice is disconnected. Reconnect or use typed chat.');
    this.channel.send(JSON.stringify(event));
  }
  private fail(message: string) {
    if (this.closed) return;
    this.rejectReady?.(new Error(message));
    this.close();
    this.callbacks.error(message);
  }

  async connect(context: Omit<RealtimeInterviewInput, 'sdp'>) {
    this.callbacks.status('connecting');
    const pc = new RTCPeerConnection();
    this.peer = pc;
    const ready = new Promise<void>((resolve, reject) => {
      this.rejectReady = reject;
      this.channel = pc.createDataChannel('oai-events');
      this.channel.onmessage = ({ data }) => {
        if (this.closed) return;
        try {
          const event = JSON.parse(data);
          if (event.type === 'session.created') {
            this.ready = true;
            resolve();
          } else this.event(event);
        } catch {
          this.fail('The live voice event could not be read. Reconnect; conversation text is kept.');
        }
      };
      this.channel.onclose = () => this.fail('Live voice disconnected. Reconnect or type your answer. Conversation text is kept; unfinished audio is not saved.');
      this.channel.onerror = () => this.fail('The live voice connection failed. Reconnect or continue with typed chat.');
    });
    // Attach a rejection handler immediately, even while the HTTP handshake is pending.
    void ready.catch(() => {});
    pc.onconnectionstatechange = () => {
      if (['failed', 'disconnected', 'closed'].includes(pc.connectionState)) {
        this.fail('Live voice disconnected. Reconnect or type your answer. Conversation text is kept; unfinished audio is not saved.');
      }
    };
    pc.ontrack = ({ track }) => {
      if (this.closed) return;
      this.output.srcObject = new MediaStream([track]);
      void this.output.play().catch(() => {
        this.callbacks.error('Audio playback was blocked. Turn the speaker off and on to hear Vilma.');
      });
    };
    try {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false,
        });
        if (this.closed) { stream.getTracks().forEach(t => t.stop()); throw new Error('Connection cancelled.'); }
        this.stream = stream;
        for (const track of stream.getAudioTracks()) {
          track.enabled = false; // Do not capture a turn until history is restored.
          pc.addTrack(track, stream);
          track.onended = () => {
            this.callbacks.microphone(false);
            this.callbacks.error('The microphone stopped. Reconnect to enable it again, or use typed chat.');
          };
        }
        this.callbacks.microphone(true);
      } catch (error) {
        if (this.closed) throw error;
        // A denied microphone still permits typed messages and AI audio.
        pc.addTransceiver('audio', { direction: 'recvonly' });
        this.callbacks.microphone(false);
      }
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      const response = await fetch(`${basePath}/api/coach/realtime`, {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        // Do not abort this handshake on close: receive the lease ID and hang it up.
        body: JSON.stringify({ ...context, sdp: offer.sdp }),
        signal: AbortSignal.timeout(30000),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Live voice could not connect.');
      const connection = result as RealtimeInterviewConnection;
      this.leaseId = connection.leaseId;
      if (this.closed) { this.hangup(); return; }
      await pc.setRemoteDescription({ type: 'answer', sdp: connection.sdp });
      const timeout = setTimeout(() => this.rejectReady?.(new Error('Live voice timed out while connecting.')), 15000);
      try { await ready; } finally { clearTimeout(timeout); }
      if (this.closed) return;
      // Replay text only; prior audio is never cached or resent.
      context.messages.forEach((message, i) => {
        const id = `seed_${i}`;
        this.seeded.add(id);
        this.send({
          type: 'conversation.item.create',
          item: { id, type: 'message', role: message.role,
            content: [{ type: message.role === 'user' ? 'input_text' : 'output_text', text: message.text }] },
        });
      });
      // A restored question is already visible and in the provider's context.
      // Generating it again duplicates the transcript on every resume/reconnect.
      if (!context.messages.length || context.messages.at(-1)?.role === 'user') {
        this.send({
          type: 'response.create',
          response: { instructions: context.messages.length
            ? 'Continue this practice conversation using the restored transcript. Respond to the latest applicant answer without repeating previous interview questions.'
            : 'Welcome the applicant briefly, introduce yourself as Vilma the AI interviewer, and ask the first planned question.' },
        });
      }
      this.setMicrophone(true);
      this.expiry = setTimeout(() => {
        this.fail('This 15-minute live connection ended. Your text is kept. Reconnect or finish for feedback.');
      }, Math.max(0, connection.expiresAt - Date.now()));
      this.status();
    } catch (error) {
      if (!this.closed) {
        this.close();
        throw error;
      }
    }
  }

  private event(event: Record<string, any>) {
    const id = event.item_id ?? event.item?.id;
    if (id && this.seeded.has(id)) return;
    switch (event.type) {
      case 'input_audio_buffer.speech_started':
        this.recording = true;
        this.ledger.interrupt();
        if (id) this.ledger.reserve(id, 'user');
        // Realtime WebRTC automatically clears/truncates unplayed output on VAD interruption.
        this.playing = false;
        this.updatePending(); this.status();
        break;
      case 'input_audio_buffer.speech_stopped':
        this.recording = false;
        if (id) this.ledger.pending.add(id);
        this.updatePending(); this.status();
        break;
      case 'input_audio_buffer.committed':
        if (id) { this.ledger.reserve(id, 'user'); this.ledger.pending.add(id); }
        this.updatePending();
        break;
      case 'conversation.item.input_audio_transcription.delta':
        if (id && typeof event.delta === 'string') this.ledger.text(id, 'user', event.delta, true);
        break;
      case 'conversation.item.input_audio_transcription.completed':
        if (id && typeof event.transcript === 'string') this.ledger.text(id, 'user', event.transcript, false);
        this.ledger.pending.delete(id);
        this.updatePending();
        break;
      case 'conversation.item.input_audio_transcription.failed':
        this.ledger.pending.delete(id);
        this.callbacks.transcriptionFailed();
        this.callbacks.error('An answer could not be transcribed. Type the missing answer before requesting feedback.');
        this.updatePending();
        break;
      case 'response.created':
        this.generating = true; this.status();
        break;
      case 'response.output_item.added':
        if (id && event.item?.role === 'assistant') this.ledger.reserve(id, 'assistant');
        break;
      case 'response.output_audio_transcript.delta':
        if (id && typeof event.delta === 'string') this.ledger.text(id, 'assistant', event.delta, true);
        break;
      case 'response.output_audio_transcript.done':
        if (id && typeof event.transcript === 'string') this.ledger.text(id, 'assistant', event.transcript, false);
        break;
      case 'output_audio_buffer.started':
        this.playing = true; this.status();
        break;
      case 'output_audio_buffer.stopped':
      case 'output_audio_buffer.cleared':
        this.playing = false; this.status();
        break;
      case 'response.done':
        this.generating = false; this.status();
        if (event.response?.status === 'failed') this.callbacks.error('Vilma could not finish this reply. Reconnect or use typed chat; your text is kept.');
        break;
      case 'error':
        // A cancel crossing response.done is harmless; no raw provider text goes to logs.
        if (event.error?.code !== 'response_cancel_not_active') this.fail('Live voice reported an error. Reconnect or continue with typed chat; your text is kept.');
        break;
    }
  }

  message(text: string) {
    this.interrupt();
    // Provider item IDs have a 32-character maximum, unlike local transcript IDs.
    const id = `typed_${crypto.randomUUID().replaceAll('-', '').slice(0, 24)}`;
    this.ledger.text(id, 'user', text, false);
    this.send({ type: 'conversation.item.create',
      item: { id, type: 'message', role: 'user', content: [{ type: 'input_text', text }] } });
    this.send({ type: 'response.create' });
  }
  interrupt() {
    if (!this.connected) return;
    this.ledger.interrupt();
    if (this.generating) this.send({ type: 'response.cancel' });
    if (this.playing) this.send({ type: 'output_audio_buffer.clear' });
    this.generating = false; this.playing = false; this.status();
  }
  setMicrophone(enabled: boolean) {
    for (const track of this.stream?.getAudioTracks() ?? []) track.enabled = enabled;
    if (!enabled && this.connected && !this.recording) this.send({ type: 'input_audio_buffer.clear' });
  }
  get hasMicrophone() { return !!this.stream?.getAudioTracks().some(t => t.readyState === 'live'); }
  setSpeaker(enabled: boolean) {
    this.output.muted = !enabled;
    if (enabled && this.output.srcObject) void this.output.play().catch(() => this.callbacks.error('Audio playback is unavailable. Reconnect or use typed chat.'));
  }
  private hangup(): Promise<boolean> {
    const leaseId = this.leaseId;
    if (!leaseId) return Promise.resolve(true);
    if (this.closing) return this.closing;
    this.closing = fetch(`${basePath}/api/coach/realtime/close`, {
      method: 'POST', credentials: 'same-origin', keepalive: true,
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ leaseId }),
      signal: AbortSignal.timeout(12000),
    }).then(response => {
      if (response.ok) this.leaseId = undefined;
      return response.ok;
    }).catch(() => false).finally(() => { this.closing = undefined; });
    // Retain the lease ID after a failed close so Retry can confirm shutdown.
    return this.closing;
  }
  close(): Promise<boolean> {
    if (this.closed) return this.hangup();
    this.closed = true; this.ready = false;
    clearTimeout(this.expiry);
    window.removeEventListener('pagehide', this.onPageHide);
    this.rejectReady?.(new Error('Live voice connection closed.'));
    this.stream?.getTracks().forEach(t => { t.onended = null; t.stop(); });
    this.channel?.close(); this.peer?.close();
    this.output.pause(); this.output.srcObject = null;
    return this.hangup();
  }
}
