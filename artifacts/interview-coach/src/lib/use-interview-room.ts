import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'wouter';
import { useCreateInterviewFeedback, type ConversationMessage } from '@workspace/api-client-react';
import { actions, getState, uid, useStore, type ConversationLine, type Session } from './store';
import { basePath } from './base';
import { RoomAudio, RoomMicrophone, recordingBase64 } from './room-audio';
import { errMsg } from '@/components/bits';
import { RealtimeRoom } from './realtime-room';
import type { LiveLine } from './realtime-transcript';

export type RoomStatus = 'idle' | 'connecting' | 'listening' | 'recording' | 'thinking' | 'speaking' | 'paused';
type Attempt = {
  sessionId: string; action: 'start' | 'message' | 'repeat'; message?: string; blob?: Blob;
  history: ConversationMessage[]; question: string; assistantId: string; userId?: string; entryIndex?: number; userAt: number;
};

function conversation(s: Session): ConversationLine[] {
  if (s.conversation) return s.conversation;
  // Preserve the whole legacy text interview when resuming it in the new room.
  return s.transcript.flatMap((entry, i) => [
    { id: `${s.id}-q${i}`, role: 'assistant' as const, text: entry.question, at: s.startedAt },
    { id: `${s.id}-a${i}`, role: 'user' as const, text: entry.answer, at: s.startedAt },
  ]);
}

export function useInterviewRoom() {
  const { session, readyPlan } = useStore();
  const [, navigate] = useLocation();
  const [status, setStatus] = useState<RoomStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [deviceError, setDeviceError] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [joined, setJoined] = useState(false);
  const [paused, setPaused] = useState(false);
  const [micEnabled, setMicEnabled] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [speakerEnabled, setSpeakerEnabled] = useState(true);
  const [liveMode, setLiveMode] = useState(true);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const live = useRef<RealtimeRoom | null>(null);
  const livePending = useRef(0);
  const missingTranscript = useRef(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoStream = useRef<MediaStream | null>(null);
  const cameraGeneration = useRef(0);
  const audio = useRef(new RoomAudio());
  const microphone = useRef(new RoomMicrophone());
  const controller = useRef<AbortController | null>(null);
  const attemptRef = useRef<Attempt | null>(null);
  const running = useRef(false);
  const responseDone = useRef(false);
  const resumeMicrophone = useRef(false);
  const feedback = useCreateInterviewFeedback();
  const handleAudio = useRef<(blob: Blob) => void>(() => {});
  const hasSession = !!session;

  useEffect(() => {
    if (!hasSession || !joined || paused || feedback.isPending) return;
    const timer = setInterval(() => {
      const s = getState().session;
      if (s) actions.patchSession({ elapsed: s.elapsed + 1 });
    }, 1000);
    return () => clearInterval(timer);
  }, [hasSession, joined, paused, feedback.isPending]);

  const releaseMedia = () => {
    live.current?.close(); live.current = null;
    cameraGeneration.current++;
    videoStream.current?.getTracks().forEach(t => t.stop());
    videoStream.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    microphone.current.close();
    audio.current.stop();
  };

  useEffect(() => {
    return () => {
      controller.current?.abort(); running.current = false;
      releaseMedia(); audio.current.close();
    };
  }, [session?.id]);

  useEffect(() => {
    if (liveMode || !joined || !micEnabled || busy || paused || feedback.isPending) {
      microphone.current.stop(); return;
    }
    try {
      setStatus('listening');
      microphone.current.listen(blob => handleAudio.current(blob), () => setStatus('recording'));
    } catch {
      setDeviceError('The microphone stopped working. Turn it off and on, or use typed chat.');
      setMicEnabled(false);
    }
    return () => microphone.current.stop();
  }, [liveMode, joined, micEnabled, busy, paused, feedback.isPending]);

  const publishLiveLine = (sessionId: string, line: LiveLine) => {
    const s = getState().session;
    if (!s || s.id !== sessionId) return;
    const lines = conversation(s);
    const next = lines.some(m => m.id === line.id)
      ? lines.map(m => m.id === line.id ? { ...m, text: line.text } : m)
      : [...lines, { ...line, at: Date.now() }];
    let question = '';
    const entries: Session['transcript'] = [];
    for (const item of next) {
      if (item.role === 'assistant' && item.text.trim()) question = item.text;
      if (item.role === 'user' && item.text.trim()) entries.push({ question, answer: item.text });
    }
    // Includes partial text immediately, using the existing account-scoped cache and Neon outbox.
    actions.patchSession({ conversation: next, transcript: entries, currentQuestion: question || s.currentQuestion });
  };

  const connectLive = async (enableMicrophone = true) => {
    const s = getState().session;
    if (!s) return;
    if (conversation(s).filter(m => m.text.trim()).length >= 38 || s.transcript.length >= 19) {
      setError('This session has reached its conversation limit. Finish for feedback, then start another.');
      setBusy(false); setStatus('idle');
      return;
    }
    if (livePending.current > 0) missingTranscript.current = true;
    setError(null); setStatus('connecting'); setBusy(true);
    setRealtimeConnected(false); setMicEnabled(false);
    const previous = live.current;
    if (previous && !await previous.close()) {
      setError('The previous voice connection is still closing. Wait a moment and retry, or use turn-based chat.');
      setBusy(false); setStatus('idle'); setRealtimeConnected(false); setMicEnabled(false);
      return;
    }
    if (getState().session?.id !== s.id || live.current !== previous) return;
    livePending.current = 0;
    const connection = new RealtimeRoom({
      line: line => { if (live.current === connection) publishLiveLine(s.id, line); },
      status: next => {
        if (live.current !== connection) return;
        setStatus(next); setBusy(['connecting', 'thinking', 'speaking'].includes(next));
      },
      error: message => {
        if (live.current !== connection) return;
        setError(message);
        if (!connection.connected) {
          if (livePending.current > 0) missingTranscript.current = true;
          livePending.current = 0;
          setRealtimeConnected(false); setMicEnabled(false); setBusy(false); setStatus('idle');
        }
      },
      microphone: enabled => { if (live.current === connection) setMicEnabled(enabled); },
      pending: count => {
        if (live.current !== connection) return;
        livePending.current = count;
        if (!count && (getState().session?.transcript.length ?? 0) >= 19) {
          connection.close();
          setRealtimeConnected(false); setMicEnabled(false); setBusy(false); setStatus('idle');
          setError('This session has reached its conversation limit. Finish for feedback, then start another.');
        }
      },
      transcriptionFailed: () => { if (live.current === connection) missingTranscript.current = true; },
    });
    live.current = connection;
    setLiveMode(true); setPaused(false); setJoined(true); setError(null);
    setStatus('connecting'); setBusy(true);
    microphone.current.close(); audio.current.stop();
    try {
      connection.setSpeaker(speakerEnabled);
      await connection.connect({
        preparation: s.preparation, plan: s.plan, voice: 'nova',
        messages: conversation(s).filter(m => m.text.trim()).map(({ role, text }) => ({ role, text })),
      });
      if (live.current !== connection || getState().session?.id !== s.id) return;
      if (connection.connected) {
        connection.setMicrophone(enableMicrophone);
        setMicEnabled(enableMicrophone && connection.hasMicrophone);
        setRealtimeConnected(true);
        if (!connection.hasMicrophone) setDeviceError('Microphone access is unavailable. You can type your answers and still hear Vilma.');
        else setDeviceError(null);
      }
    } catch (e) {
      if (live.current !== connection) return;
      setError(e instanceof Error ? e.message : 'Live voice could not connect. Reconnect or use turn-based chat.');
      setRealtimeConnected(false); setMicEnabled(false); setBusy(false); setStatus('idle');
    }
  };

  const appendUser = (attempt: Attempt, text: string) => {
    const s = getState().session;
    if (!s || s.id !== attempt.sessionId) return;
    const lines = conversation(s);
    const id = attempt.userId ?? uid();
    attempt.userId = id;
    const line: ConversationLine = { id, role: 'user', text, at: attempt.userAt };
    const previous = lines.findIndex(m => m.id === id);
    // Parallel transcription can arrive after Vilma has started replying.
    // Insert the applicant's answer before this attempt's assistant turn.
    const assistantIndex = lines.findIndex(m => m.id === attempt.assistantId);
    const insertion = assistantIndex < 0 ? lines.length : assistantIndex;
    const next = previous < 0
      ? [...lines.slice(0, insertion), line, ...lines.slice(insertion)]
      : lines.map(m => m.id === id ? line : m);
    const entries = [...s.transcript];
    if (attempt.entryIndex === undefined) {
      attempt.entryIndex = entries.length;
      entries.push({ question: attempt.question, answer: text });
    } else {
      entries[attempt.entryIndex] = { question: attempt.question, answer: text };
    }
    actions.patchSession({ conversation: next, transcript: entries });
  };

  const run = async (attempt: Attempt) => {
    if (running.current || getState().session?.id !== attempt.sessionId) return;
    running.current = true;
    responseDone.current = false;
    attemptRef.current = attempt;
    setJoined(true); setError(null); setBusy(true);
    setStatus(attempt.action === 'start' ? 'connecting' : 'thinking');
    microphone.current.stop(); audio.current.stop();
    const abort = new AbortController();
    controller.current = abort;
    const s = getState().session!;
    // A retry replaces only its incomplete assistant turn, not the applicant's answer.
    actions.patchSession({ conversation: conversation(s).filter(m => m.id !== attempt.assistantId) });
    if (attempt.message && attempt.action === 'message' && !attempt.userId) appendUser(attempt, attempt.message);
    let fullText = '';
    let done = false;
    try {
      await audio.current.unlock();
      const payload = {
        preparation: s.preparation, plan: s.plan, messages: attempt.history, voice: 'nova',
        ...(attempt.blob ? { audio: await recordingBase64(attempt.blob) }
          : { action: attempt.action, message: attempt.message ?? '' }),
      };
      const response = await fetch(`${basePath}/api/coach/${attempt.blob ? 'voice' : 'conversation'}`, {
        method: 'POST', credentials: 'same-origin', signal: abort.signal,
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(data?.error || `The interview service returned ${response.status}. Please retry.`);
      }
      if (!response.body) throw new Error('This browser cannot stream the interview response.');
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      const consume = (block: string) => {
        const raw = block.split('\n').find(line => line.startsWith('data: '))?.slice(6);
        if (!raw || getState().session?.id !== attempt.sessionId) return;
        const event = JSON.parse(raw) as { type: string; text?: string; data?: string; message?: string };
        if (event.type === 'error') throw new Error(event.message || 'The AI response was interrupted.');
        if (event.type === 'user_transcript' && event.text) appendUser(attempt, event.text);
        if (event.type === 'assistant_transcript' && event.text) {
          fullText += event.text;
          const current = getState().session!;
          const line: ConversationLine = { id: attempt.assistantId, role: 'assistant', text: fullText, at: Date.now() };
          const lines = conversation(current);
          actions.patchSession({ conversation: lines.some(m => m.id === line.id)
            ? lines.map(m => m.id === line.id ? line : m) : [...lines, line] });
        }
        if (event.type === 'audio' && event.data) {
          if (audio.current.enabled) setStatus('speaking');
          audio.current.push(event.data);
        }
        if (event.type === 'done') {
          done = true;
          responseDone.current = true;
          actions.patchSession({ currentQuestion: event.text || fullText, awaitingNext: false });
        }
      };
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true });
        let end: number;
        while ((end = buffer.indexOf('\n\n')) >= 0) {
          consume(buffer.slice(0, end)); buffer = buffer.slice(end + 2);
        }
      }
      if (!done) throw new Error('The connection ended before Vilma finished. Your conversation is saved; retry this turn.');
      audio.current.drained(() => {
        if (abort.signal.aborted || getState().session?.id !== attempt.sessionId) return;
        running.current = false; attemptRef.current = null;
        setBusy(false); setStatus('idle');
      });
    } catch (e) {
      audio.current.stop();
      if (!abort.signal.aborted && getState().session?.id === attempt.sessionId) {
        setError(e instanceof Error ? e.message : 'The voice connection failed. Please retry.');
        setBusy(false); setStatus('idle'); running.current = false;
      }
    }
  };

  const newAttempt = (action: Attempt['action'], message?: string, blob?: Blob): Attempt | null => {
    const s = getState().session;
    if (!s) return null;
    const lines = conversation(s).filter(m => m.text.trim());
    if (lines.length >= 38 || s.transcript.length >= 19) {
      setError('This practice session has reached its conversation limit. Finish for feedback, then start another.');
      return null;
    }
    return {
      sessionId: s.id, action, message, blob, assistantId: uid(), userAt: Date.now(),
      history: lines.map(({ role, text }) => ({ role, text })),
      question: [...lines].reverse().find(m => m.role === 'assistant')?.text || s.currentQuestion,
    };
  };
  handleAudio.current = blob => { const attempt = newAttempt('message', undefined, blob); if (attempt) void run(attempt); };

  const openMicrophone = async () => {
    try {
      await microphone.current.open(); setMicEnabled(true); setDeviceError(null);
    } catch {
      setMicEnabled(false);
      setDeviceError('Microphone access is unavailable. Allow it in your browser or use typed chat.');
    }
  };
  const start = async () => {
    if (running.current || !getState().session) return;
    setPaused(false);
    // Unlock audio on the actual button gesture, before the permissions prompt.
    try { await audio.current.unlock(); } catch { setError('Audio playback is unavailable. Try a recent browser.'); return; }
    if (liveMode) {
      if (!videoStream.current) await toggleCamera();
      await connectLive();
      return;
    }
    setStatus('connecting');
    setJoined(true);
    setBusy(true);
    const joiningId = getState().session?.id;
    await openMicrophone();
    if (!videoStream.current) await toggleCamera();
    const s = getState().session;
    if (!s || s.id !== joiningId) { releaseMedia(); return; }
    const attempt = newAttempt(conversation(s).length ? 'repeat' : 'start');
    if (attempt) await run(attempt);
    else { setBusy(false); setStatus('idle'); }
  };
  const send = async (text: string) => {
    if (live.current?.connected && !paused && text.trim()) {
      const s = getState().session;
      if (!s || s.transcript.length >= 19) { setError('Finish this practice session for feedback, then start another.'); return; }
      missingTranscript.current = false;
      setError(null);
      live.current.message(text.trim().slice(0, 10000));
      return;
    }
    if (running.current || paused || !text.trim()) return;
    const attempt = newAttempt('message', text.trim().slice(0, 10000));
    if (attempt) { missingTranscript.current = false; await run(attempt); }
  };
  const toggleMic = async () => {
    if (liveMode) {
      if (!live.current?.connected || !live.current.hasMicrophone) {
        setError('Reconnect to enable your microphone, or use typed chat.'); return;
      }
      live.current.setMicrophone(!micEnabled);
      setMicEnabled(!micEnabled); setDeviceError(null);
      return;
    }
    if (micEnabled) { microphone.current.close(); setMicEnabled(false); setDeviceError(null); }
    else await openMicrophone();
  };
  const toggleCamera = async () => {
    setCameraError(null);
    if (videoStream.current) {
      cameraGeneration.current++; videoStream.current.getTracks().forEach(t => t.stop());
      videoStream.current = null; setCameraEnabled(false);
      if (videoRef.current) videoRef.current.srcObject = null;
      return;
    }
    const generation = ++cameraGeneration.current;
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera not supported');
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      if (generation !== cameraGeneration.current) { stream.getTracks().forEach(t => t.stop()); return; }
      videoStream.current = stream; setCameraEnabled(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch {
      videoStream.current?.getTracks().forEach(t => t.stop());
      videoStream.current = null; setCameraEnabled(false);
      setCameraError('Camera access is unavailable. You can continue with voice or typed chat.');
    }
  };
  const interrupt = () => {
    if (live.current?.connected) { live.current.interrupt(); return; }
    controller.current?.abort(); audio.current.stop(); microphone.current.stop();
    running.current = false; setBusy(false); setStatus('idle');
  };
  const toggleSpeaker = () => {
    const enabled = !speakerEnabled;
    live.current?.setSpeaker(enabled);
    audio.current.enabled = enabled;
    if (!enabled) audio.current.stop();
    // Muting a fully streamed response must not leave the room busy forever.
    if (!enabled && responseDone.current) {
      attemptRef.current = null; running.current = false;
      setBusy(false); setStatus('idle');
    }
    setSpeakerEnabled(enabled);
  };
  const togglePause = () => {
    if (liveMode) {
      if (!paused) {
        if (livePending.current) {
          setError('Wait for your current answer to finish transcribing before pausing.'); return;
        }
        resumeMicrophone.current = micEnabled;
        live.current?.interrupt(); void live.current?.close();
        // Keep the closed connection until Resume has confirmed provider shutdown.
        setRealtimeConnected(false); setMicEnabled(false); setBusy(false); setStatus('paused');
        setPaused(true);
      } else {
        void connectLive(resumeMicrophone.current);
      }
      return;
    }
    if (!paused) {
      resumeMicrophone.current = micEnabled;
      interrupt(); microphone.current.close(); setMicEnabled(false); setStatus('paused');
    } else {
      if (resumeMicrophone.current) void openMicrophone();
      setStatus('idle');
    }
    setPaused(!paused);
  };
  const finish = () => {
    const s = getState().session;
    if (livePending.current > 0 || missingTranscript.current) {
      setError(missingTranscript.current
        ? 'Type any missing answer before requesting feedback. Unfinished audio is not saved.'
        : 'Your answer is still being transcribed. Wait a moment before requesting feedback.');
      return;
    }
    const pending = attemptRef.current;
    if (s && pending?.sessionId === s.id && pending.blob && !pending.userId) {
      setError(running.current
        ? 'Your last answer is still being transcribed. Wait a moment before requesting feedback.'
        : 'Retry your last spoken turn before requesting feedback so its answer is included.');
      return;
    }
    if (!s || !s.transcript.length || feedback.isPending) {
      if (s && !s.transcript.length) setError('Give at least one answer before requesting feedback.');
      return;
    }
    interrupt(); releaseMedia(); setMicEnabled(false); setCameraEnabled(false); setPaused(true);
    feedback.mutate({ data: { preparation: s.preparation, plan: s.plan, transcript: s.transcript } }, {
      onSuccess: result => {
        if (getState().session?.id !== s.id) return;
        const id = s.id;
        actions.addReport({
          id, createdAt: Date.now(), preparation: s.preparation, plan: s.plan,
          transcript: s.transcript, conversation: conversation(s), feedback: result, duration: s.elapsed,
        });
        navigate(`/feedback/${id}`);
      },
    });
  };
  const discard = () => { interrupt(); releaseMedia(); actions.discardSession(); navigate('/prepare'); };
  const retry = async () => {
    if (liveMode) { await connectLive(); return; }
    if (paused) setPaused(false);
    if (attemptRef.current) await run(attemptRef.current);
    else await start();
  };
  const useTurnBasedChat = () => {
    if (livePending.current > 0) missingTranscript.current = true;
    live.current?.close(); live.current = null;
    livePending.current = 0;
    setLiveMode(false); setRealtimeConnected(false); setMicEnabled(false);
    setError(null); setDeviceError(null); setBusy(false); setStatus('idle');
  };
  const downloadTranscript = () => {
    const s = getState().session;
    if (!s) return;
    const body = [
      `Vilma AI interview practice — ${s.preparation.role}`,
      `Started: ${new Date(s.startedAt).toLocaleString()}`, '',
      ...conversation(s).map(m => `${m.role === 'assistant' ? 'Vilma (AI)' : 'Applicant'}:\n${m.text}\n`),
    ].join('\n');
    const url = URL.createObjectURL(new Blob([body], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url; link.download = 'vilma-interview-transcript.txt'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return {
    session, readyPlan, joined, messages: session ? conversation(session) : [], status: paused ? 'paused' as const : status,
    error: error ?? deviceError, cameraError, micEnabled, cameraEnabled, speakerEnabled, paused, busy,
    liveMode, realtimeConnected, useTurnBasedChat,
    feedbackPending: feedback.isPending, feedbackError: feedback.isError ? errMsg(feedback.error) : null,
    videoRef, start, send, toggleMic, toggleCamera, toggleSpeaker, togglePause, interrupt, finish, discard, retry, downloadTranscript,
  };
}
