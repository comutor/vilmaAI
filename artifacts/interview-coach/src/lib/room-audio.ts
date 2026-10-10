/** AI-generated PCM playback. No browser text-to-speech or stored recordings. */
export class RoomAudio {
  private context: AudioContext | null = null;
  private sources = new Set<AudioBufferSourceNode>();
  private nextAt = 0;
  private remainder: number | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  enabled = true;

  async unlock() {
    if (!this.context || this.context.state === 'closed') this.context = new AudioContext();
    if (this.context.state === 'suspended') await this.context.resume();
  }

  push(base64: string) {
    if (!this.enabled || !this.context) return;
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length + (this.remainder === null ? 0 : 1));
    let off = 0;
    if (this.remainder !== null) bytes[off++] = this.remainder;
    for (let i = 0; i < binary.length; i++) bytes[off + i] = binary.charCodeAt(i);
    const n = Math.floor(bytes.length / 2);
    this.remainder = bytes.length % 2 ? bytes[bytes.length - 1] : null;
    if (!n) return;
    const buffer = this.context.createBuffer(1, n, 24000);
    const samples = buffer.getChannelData(0);
    const view = new DataView(bytes.buffer);
    for (let i = 0; i < n; i++) samples[i] = view.getInt16(i * 2, true) / 32768;
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.context.destination);
    this.sources.add(source);
    source.onended = () => { this.sources.delete(source); source.disconnect(); };
    const start = Math.max(this.context.currentTime + 0.08, this.nextAt);
    source.start(start);
    this.nextAt = start + buffer.duration;
  }

  drained(callback: () => void) {
    if (this.timer) clearTimeout(this.timer);
    const ms = this.enabled && this.context ? Math.max(0, this.nextAt - this.context.currentTime) * 1000 : 0;
    this.timer = setTimeout(callback, ms + 120);
  }

  stop() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    for (const source of this.sources) { try { source.stop(); } catch { /* Already ended. */ } }
    this.sources.clear();
    this.nextAt = 0; this.remainder = null;
  }

  close() {
    this.stop();
    if (this.context) void this.context.close();
    this.context = null;
  }
}

/** Automatic turn boundaries after speech + 1.5 seconds of silence. */
export class RoomMicrophone {
  private stream: MediaStream | null = null;
  private context: AudioContext | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private recorder: MediaRecorder | null = null;
  private interval: ReturnType<typeof setInterval> | null = null;
  private generation = 0;
  private openEpoch = 0;

  async open() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      throw new Error('Voice recording is not supported here. Use typed chat or a recent browser.');
    }
    if (!this.stream) {
      const epoch = this.openEpoch;
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      });
      if (epoch !== this.openEpoch) {
        stream.getTracks().forEach(t => t.stop());
        throw new Error('Microphone request cancelled');
      }
      this.stream = stream;
    }
    if (!this.context) {
      this.context = new AudioContext();
      this.source = this.context.createMediaStreamSource(this.stream);
      this.analyser = this.context.createAnalyser();
      this.analyser.fftSize = 2048;
      this.source.connect(this.analyser); // Never connect the microphone to the speakers.
    }
    await this.context.resume();
  }

  listen(onAudio: (blob: Blob) => void, onRecording: () => void) {
    this.stop();
    if (!this.stream || !this.analyser) return;
    const generation = this.generation;
    const mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus']
      .find(t => MediaRecorder.isTypeSupported(t));
    const recorder = new MediaRecorder(this.stream, mime ? { mimeType: mime } : undefined);
    this.recorder = recorder;
    const chunks: Blob[] = [];
    const data = new Float32Array(this.analyser.fftSize);
    let speechFrames = 0;
    let hasSpeech = false;
    let lastSpeech = Date.now();
    const began = Date.now();
    let deliver = false;
    recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    recorder.onstop = () => {
      if (generation !== this.generation) return;
      const blob = new Blob(chunks, { type: recorder.mimeType || mime || 'audio/webm' });
      if (deliver && blob.size >= 1000) onAudio(blob);
      else this.listen(onAudio, onRecording);
    };
    recorder.start(250);
    this.interval = setInterval(() => {
      if (!this.analyser || recorder.state !== 'recording') return;
      this.analyser.getFloatTimeDomainData(data);
      let sum = 0;
      for (const sample of data) sum += sample * sample;
      const level = Math.sqrt(sum / data.length);
      if (level > 0.02) {
        lastSpeech = Date.now();
        if (++speechFrames >= 3 && !hasSpeech) { hasSpeech = true; onRecording(); }
      }
      const now = Date.now();
      if ((hasSpeech && now - lastSpeech > 1500) || now - began > (hasSpeech ? 90000 : 20000)) {
        deliver = hasSpeech;
        if (this.interval) clearInterval(this.interval);
        this.interval = null;
        recorder.stop();
      }
    }, 80);
  }

  stop() {
    this.generation++;
    if (this.interval) clearInterval(this.interval);
    this.interval = null;
    if (this.recorder?.state === 'recording') this.recorder.stop();
    this.recorder = null;
  }

  close() {
    this.openEpoch++;
    this.stop();
    this.source?.disconnect();
    this.stream?.getTracks().forEach(track => track.stop());
    if (this.context) void this.context.close();
    this.stream = null; this.context = null; this.analyser = null; this.source = null;
  }
}

export function recordingBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('The microphone recording could not be read.'));
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.readAsDataURL(blob);
  });
}
