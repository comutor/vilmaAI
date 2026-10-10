import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RealtimeRoom } from './realtime-room';
import type { RealtimeInterviewInput } from '@workspace/api-client-react';

test('live mic stays available during speech, idle interrupts are safe, and resume waits for close without repeating text', async () => {
  const names = ['Audio', 'RTCPeerConnection', 'navigator', 'window', 'MediaStream'] as const;
  const originals = names.map(name => Object.getOwnPropertyDescriptor(globalThis, name));
  const originalFetch = globalThis.fetch;
  const peers: FakePeer[] = [];
  const tracks: { enabled: boolean; readyState: string; onended: unknown; stop: () => void }[] = [];
  class FakeAudio {
    autoplay = false;
    muted = false;
    srcObject: unknown;
    setAttribute() {}
    async play() {}
    pause() {}
  }
  class FakePeer {
    connectionState = 'connected';
    onconnectionstatechange: unknown;
    ontrack: unknown;
    channel = {
      readyState: 'open', onmessage: undefined as undefined | ((event: { data: string }) => void),
      onclose: undefined, onerror: undefined,
      sent: [] as Record<string, any>[],
      send: (data: string) => { this.channel.sent.push(JSON.parse(data)); },
      close: () => { this.channel.readyState = 'closed'; },
    };
    constructor() { peers.push(this); }
    createDataChannel() { return this.channel; }
    addTrack() {}
    addTransceiver() { assert.fail('A microphone should be available'); }
    async createOffer() { return { sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n' }; }
    async setLocalDescription() {}
    async setRemoteDescription() { queueMicrotask(() => this.event({ type: 'session.created' })); }
    close() {}
    event(event: object) { this.channel.onmessage?.({ data: JSON.stringify(event) }); }
  }
  const globals = {
    Audio: FakeAudio, RTCPeerConnection: FakePeer, MediaStream: class {},
    window: { addEventListener() {}, removeEventListener() {} },
    navigator: { mediaDevices: { async getUserMedia(constraints: { video: boolean }) {
      assert.equal(constraints.video, false);
      const track = { enabled: true, readyState: 'live', onended: null as unknown,
        stop() { this.readyState = 'ended'; } };
      tracks.push(track);
      return { getAudioTracks: () => [track], getTracks: () => [track] };
    } } },
  };
  names.forEach(name => Object.defineProperty(globalThis, name, { configurable: true, value: globals[name] }));
  let finishClose: (() => void) | undefined;
  let deferClose = false;
  globalThis.fetch = async (input) => {
    if (String(input).endsWith('/close')) {
      if (deferClose) await new Promise<void>(resolve => { finishClose = resolve; });
      return new Response(null, { status: 204 });
    }
    return Response.json({ sdp: 'v=0', leaseId: 'test-lease', expiresAt: Date.now() + 60000 });
  };
  const lines: { role: string; text: string }[] = [];
  const errors: string[] = [];
  let pending = 0;
  const callbacks = {
    line: (line: { role: string; text: string }) => { lines.push(line); },
    status: () => {}, error: (message: string) => { errors.push(message); }, microphone: () => {},
    pending: (count: number) => { pending = count; },
    transcriptionFailed: () => { assert.fail('Unexpected transcription failure'); },
  };
  const rooms: RealtimeRoom[] = [];
  const context = { messages: [] } as unknown as Omit<RealtimeInterviewInput, 'sdp'>;
  try {
    const room = new RealtimeRoom(callbacks); rooms.push(room);
    await room.connect(context);
    const peer = peers[0];
    assert.equal(room.connected, true);
    assert.equal(peer.channel.sent.filter(e => e.type === 'response.create').length, 1);
    room.interrupt();
    assert.equal(peer.channel.sent.some(e => e.type === 'output_audio_buffer.clear'), false);
    room.message('My project involved data analysis.');
    assert.ok(peer.channel.sent.filter(e => e.type === 'conversation.item.create').every(e => e.item.id.length <= 32));
    assert.equal(peer.channel.sent.filter(e => e.type === 'response.create').length, 2);
    peer.event({ type: 'response.created' });
    peer.event({ type: 'response.output_audio_transcript.delta', item_id: 'reply', delta: 'Tell me ' });
    peer.event({ type: 'output_audio_buffer.started' });
    assert.equal(tracks[0].enabled, true, 'AI playback must not disable the applicant microphone');
    peer.event({ type: 'input_audio_buffer.speech_started', item_id: 'spoken' });
    assert.equal(pending, 1);
    peer.event({ type: 'response.output_audio_transcript.done', item_id: 'reply', transcript: 'Tell me about your career.' });
    assert.equal(lines.some(line => line.text === 'Tell me about your career.'), false);
    peer.event({ type: 'input_audio_buffer.speech_stopped', item_id: 'spoken' });
    peer.event({ type: 'conversation.item.input_audio_transcription.completed', item_id: 'spoken', transcript: 'I worked on a survey.' });
    assert.equal(pending, 0);
    assert.ok(lines.some(line => line.text === 'I worked on a survey.'));
    deferClose = true;
    const closed = room.close();
    assert.equal(tracks[0].readyState, 'ended');
    let resolved = false;
    void closed.then(() => { resolved = true; });
    await Promise.resolve();
    assert.equal(resolved, false, 'Resume must await confirmed provider hangup');
    finishClose!(); deferClose = false;
    assert.equal(await closed, true);
    assert.equal(await room.close(), true);
    const resumed = new RealtimeRoom(callbacks); rooms.push(resumed);
    await resumed.connect({ ...context, messages: [
      { role: 'user', text: 'I worked on a survey.' },
      { role: 'assistant', text: 'What was your contribution?' },
    ] });
    assert.equal(peers[1].channel.sent.filter(e => e.type === 'conversation.item.create').length, 2);
    assert.equal(peers[1].channel.sent.some(e => e.type === 'response.create'), false,
      'A restored assistant question must not be generated again');
    assert.deepEqual(errors, []);
  } finally {
    finishClose?.(); deferClose = false;
    await Promise.all(rooms.map(room => room.close()));
    globalThis.fetch = originalFetch;
    names.forEach((name, i) => {
      if (originals[i]) Object.defineProperty(globalThis, name, originals[i]!);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
});
