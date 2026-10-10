import { useEffect, useRef, useState } from 'react';
import { Download, Send } from 'lucide-react';
import { SafeText, hasLink } from '@/components/room/safe-text';

export type Msg = { id: string; role: 'user' | 'assistant'; text: string; at: number };
const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export function ChatPanel({ messages, onSend, disabled }: { messages: Msg[]; onSend: (t: string) => Promise<void>; disabled: boolean }) {
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [messages.length]);
  const submit = () => {
    const t = text.trim().slice(0, 4000);
    if (!t || disabled) return;
    setText('');
    void onSend(t);
  };
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4" data-testid="list-chat">
        {messages.length === 0 && <p className="text-sm text-white/55">Messages appear here once the interview starts. You can type instead of speaking at any time.</p>}
        {messages.map((m) => (
          <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[88%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${m.role === 'user' ? 'bg-[hsl(152_45%_28%)] text-white' : 'bg-white/10 text-white/95'}`}>
              <SafeText text={m.text} />
              {m.role === 'assistant' && hasLink(m.text) && <p className="mt-1.5 text-[11px] text-white/50">Suggested resources. Vilma cannot browse the web, so check each link yourself.</p>}
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>
      <div className="flex gap-2 border-t border-white/10 p-3">
        <textarea rows={1} value={text} maxLength={4000} onChange={(e) => setText(e.target.value)} disabled={disabled} aria-label="Type a message" data-testid="input-chat"
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }}
          placeholder="Type an answer or question" className="max-h-28 min-h-[44px] flex-1 resize-none rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-sm text-white outline-none placeholder:text-white/40 focus:border-[hsl(152_55%_50%)] disabled:opacity-50" />
        <button type="button" onClick={submit} disabled={disabled || !text.trim()} aria-label="Send message" data-testid="button-send-chat" className="room-ctl !h-11 !w-11 shrink-0"><Send className="h-4 w-4" /></button>
      </div>
    </div>
  );
}

export function TranscriptPanel({ messages, onDownload }: { messages: Msg[]; onDownload: () => void }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5">
        <p className="text-xs text-white/55">Full transcript, stored only in this browser.</p>
        <button type="button" onClick={onDownload} disabled={!messages.length} data-testid="button-download-transcript" className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20 disabled:opacity-40"><Download className="h-3.5 w-3.5" />Download</button>
      </div>
      <ol className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4" data-testid="list-transcript">
        {messages.length === 0 && <li className="text-sm text-white/55">Nothing said yet.</li>}
        {messages.map((m) => (
          <li key={m.id} className="text-sm leading-relaxed">
            <p className="mono mb-0.5 text-[11px] uppercase tracking-wider text-white/45">{m.role === 'user' ? 'You' : 'Vilma'} &middot; {clock(m.at)}</p>
            <SafeText text={m.text} />
          </li>
        ))}
      </ol>
    </div>
  );
}
