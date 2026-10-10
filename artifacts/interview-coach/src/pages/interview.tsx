import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { Mic, MicOff, Video, VideoOff, Volume2, VolumeX, Pause, Play, PhoneOff, MessageSquare, Hand, Download, Loader2, TriangleAlert, X } from 'lucide-react';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Page, Header, Empty } from '@/components/bits';
import { Brand } from '@/components/brand';
import { AiOrb } from '@/components/room/ai-orb';
import { ChatPanel, TranscriptPanel } from '@/components/room/panels';
import { useStore, actions, fmtTime } from '@/lib/store';
import { useInterviewRoom } from '@/lib/use-interview-room';

function Ctl({ on = true, label, onClick, disabled, children, testid }: { on?: boolean; label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode; testid: string }) {
  return <button type="button" onClick={onClick} disabled={disabled} aria-label={label} aria-pressed={!on} title={label} data-testid={testid} className={`room-ctl ${on ? '' : 'room-ctl-off'}`}>{children}</button>;
}

function Room() {
  const room = useInterviewRoom();
  const [, nav] = useLocation();
  const [tab, setTab] = useState<'chat' | 'transcript'>('chat');
  const [panelOpen, setPanelOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const { session, messages, status } = room;
  if (!session) return null;
  const joined = room.joined;
  const spoke = messages.some((m) => m.role === 'user');
  const cameraOff = !room.cameraEnabled || !!room.cameraError;
  const inputBlocked = !joined || room.paused || room.feedbackPending;

  const panel = (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-1 border-b border-white/10 p-2" role="tablist">
        {(['chat', 'transcript'] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} data-testid={`tab-${t}`}
            className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold capitalize ${tab === t ? 'bg-white/12 text-white' : 'text-white/55 hover:text-white'}`}>{t}</button>
        ))}
        <button type="button" onClick={() => setPanelOpen(false)} aria-label="Close panel" className="ml-1 rounded-lg p-2 text-white/60 hover:text-white lg:hidden" data-testid="button-close-panel"><X className="h-4 w-4" /></button>
      </div>
      {tab === 'chat' ? <ChatPanel messages={messages} onSend={room.send} disabled={inputBlocked || (room.busy && !room.realtimeConnected)} /> : <TranscriptPanel messages={messages} onDownload={room.downloadTranscript} />}
    </div>
  );

  return (
    <div className="room flex h-[100dvh] flex-col overflow-hidden">
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-white/10 px-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/" aria-label="Vilma home" data-testid="link-room-home" className="shrink-0"><Brand /></Link>
          <span className="hidden truncate text-sm text-white/60 sm:block" data-testid="text-room-role">{session.preparation.role}</span>
        </div>
        <div className="flex items-center gap-2">
          {joined && <span className="hidden text-xs text-white/60 sm:inline" data-testid="text-voice-connection">
            {room.liveMode ? (room.realtimeConnected ? 'Live voice · speak to interrupt' : 'Live voice disconnected') : 'Turn-based chat'}
          </span>}
          <span className="mono rounded-full bg-white/10 px-3 py-1 text-sm" data-testid="text-timer">{fmtTime(session.elapsed)}</span>
          <button type="button" onClick={() => setLeaving(true)} data-testid="button-leave" className="rounded-full border border-white/20 px-3.5 py-1.5 text-sm font-semibold hover:bg-white/10">Leave</button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1 bg-[hsl(0_0%_8%)]">
          <video ref={room.videoRef} autoPlay muted playsInline data-testid="video-self" className={`absolute inset-0 h-full w-full -scale-x-100 object-cover ${cameraOff ? 'invisible' : ''}`} />
          {cameraOff && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center text-white/60">
              <VideoOff className="h-10 w-10" aria-hidden />
              <p className="text-sm" data-testid="text-camera-state">{room.cameraError ?? 'Your camera is off. Video stays on this device and is never sent.'}</p>
              {room.cameraError && <p className="text-xs">You can still talk or type your answers.</p>}
            </div>
          )}
          <div className="absolute inset-x-0 top-4 flex justify-center"><AiOrb status={status} /></div>

          {room.error && (
            <div role="alert" data-testid="status-room-error" className="absolute inset-x-3 top-40 mx-auto flex max-w-md items-start gap-2 rounded-xl border border-red-400/40 bg-red-950/85 p-3 text-sm backdrop-blur">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-300" /><span className="flex-1">{room.error}</span>
              <button type="button" onClick={() => void room.retry()} data-testid="button-retry" className="font-bold underline">Retry</button>
              {room.liveMode && !room.realtimeConnected && <button type="button" onClick={room.useTurnBasedChat} data-testid="button-turn-based" className="font-bold underline">Use turn-based chat</button>}
            </div>
          )}

          {!joined && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-end bg-black/55 px-5 pb-24 text-center backdrop-blur-sm sm:justify-center sm:pb-0 sm:pt-32" data-testid="panel-lobby">
              <h1 className="display text-2xl sm:text-3xl">{messages.length ? 'Rejoin your interview' : 'Ready when you are'}</h1>
              <p className="mt-2 max-w-md text-sm text-white/70">Joining turns on your microphone and camera if you allow them.</p>
              <button type="button" onClick={() => void room.start()} disabled={room.busy || status === 'connecting'} data-testid="button-join" className="btn btn-hl mt-5 !px-7 !py-3 !text-base">
                {status === 'connecting' ? <><Loader2 className="h-4 w-4 animate-spin" />Connecting</> : 'Join interview'}</button>
            </div>
          )}

          {room.paused && joined && <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/60 text-lg font-semibold" data-testid="overlay-paused">Paused</div>}
          {room.feedbackPending && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-black/75 text-center" data-testid="panel-finishing" aria-busy>
              <Loader2 className="h-8 w-8 animate-spin" /><p className="display text-xl">Writing your feedback</p>
            </div>
          )}
          {room.feedbackError && !room.feedbackPending && (
            <div role="alert" className="absolute inset-x-3 bottom-24 z-20 mx-auto flex max-w-md items-start gap-2 rounded-xl border border-red-400/40 bg-red-950/90 p-3 text-sm" data-testid="status-feedback-error">
              <span className="flex-1">{room.feedbackError} Your transcript is kept here.</span>
              <button type="button" onClick={room.finish} className="font-bold underline" data-testid="button-retry-feedback">Retry</button>
            </div>
          )}

          <div className="absolute inset-x-0 bottom-4 z-10 flex flex-wrap justify-center gap-2.5 px-3">
            <Ctl testid="button-mic" label={room.micEnabled ? 'Mute microphone' : 'Unmute microphone'} on={room.micEnabled} onClick={() => void room.toggleMic()} disabled={!joined}>{room.micEnabled ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}</Ctl>
            <Ctl testid="button-camera" label={room.cameraEnabled ? 'Turn camera off' : 'Turn camera on'} on={room.cameraEnabled} onClick={() => void room.toggleCamera()}>{room.cameraEnabled ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}</Ctl>
            <Ctl testid="button-speaker" label={room.speakerEnabled ? 'Mute Vilma' : 'Unmute Vilma'} on={room.speakerEnabled} onClick={room.toggleSpeaker}>{room.speakerEnabled ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}</Ctl>
            <Ctl testid="button-pause" label={room.paused ? 'Resume' : 'Pause'} on={!room.paused} onClick={room.togglePause} disabled={!joined}>{room.paused ? <Play className="h-5 w-5" /> : <Pause className="h-5 w-5" />}</Ctl>
            {status === 'speaking' && <Ctl testid="button-interrupt" label="Stop Vilma speaking" onClick={room.interrupt}><Hand className="h-5 w-5" /></Ctl>}
            <button type="button" onClick={() => setPanelOpen((o) => !o)} aria-label="Chat and transcript" aria-expanded={panelOpen} data-testid="button-panel" className="room-ctl lg:hidden"><MessageSquare className="h-5 w-5" /></button>
            <Ctl testid="button-end" label="End interview" onClick={() => setLeaving(true)}><PhoneOff className="h-5 w-5" /></Ctl>
          </div>

          {panelOpen && <div className="absolute inset-x-0 bottom-0 top-24 z-30 rounded-t-2xl border-t border-white/15 bg-[hsl(0_0%_8%/.97)] lg:hidden" data-testid="panel-mobile">{panel}</div>}
        </div>
        <aside className="hidden w-[360px] shrink-0 border-l border-white/10 bg-[hsl(0_0%_7%)] lg:flex lg:flex-col" data-testid="panel-side">{panel}</aside>
      </div>

      <AlertDialog open={leaving} onOpenChange={(o) => { setLeaving(o); if (!o) setConfirmDiscard(false); }}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>End this interview?</AlertDialogTitle>
            <AlertDialogDescription>{confirmDiscard ? 'This permanently deletes the transcript and no report is created. Download it first if you want a copy.' : 'Finish to get grounded feedback from your answers, or discard everything.'}</AlertDialogDescription></AlertDialogHeader>
          <div className="flex flex-col gap-2">
            {!confirmDiscard && <button type="button" className="btn btn-hl" disabled={!spoke || room.busy || room.feedbackPending} onClick={() => { setLeaving(false); room.finish(); }} data-testid="button-finish">Finish and get feedback</button>}
            {!spoke && !confirmDiscard && <p className="text-xs text-muted-foreground">Answer at least one question to get feedback.</p>}
            <button type="button" className="btn btn-ghost" disabled={!messages.length} onClick={room.downloadTranscript} data-testid="button-download-dialog"><Download className="h-4 w-4" />Download transcript</button>
            {confirmDiscard
              ? <button type="button" className="btn btn-danger" onClick={() => { room.discard(); nav('/'); }} data-testid="button-confirm-discard">Yes, discard transcript</button>
              : <button type="button" className="btn btn-ghost text-destructive" onClick={() => setConfirmDiscard(true)} data-testid="button-discard">Discard without feedback</button>}
          </div>
          <AlertDialogFooter><AlertDialogCancel data-testid="button-keep-going">Keep practicing</AlertDialogCancel></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default function Interview() {
  const { session, readyPlan } = useStore();
  if (!session) {
    return (<Page><Header eyebrow="Interview" title="No interview in progress" />
      {readyPlan ? (<div className="card-p p-8"><p className="display text-2xl">Your plan for {readyPlan.preparation.role} is ready.</p>
        <button className="btn btn-hl mt-5" onClick={() => { actions.startSession(); }} data-testid="button-start-session">Begin interview</button></div>)
        : <Empty title="Prepare first" body="Vilma needs your résumé and a job description to ask relevant questions." href="/prepare" cta="Go to Prepare" />}</Page>);
  }
  return <Room />;
}
