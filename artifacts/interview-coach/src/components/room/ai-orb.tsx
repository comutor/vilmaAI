import { Sparkles } from 'lucide-react';

export type RoomStatus = 'idle' | 'connecting' | 'listening' | 'recording' | 'thinking' | 'speaking' | 'paused';

export const statusLabel: Record<RoomStatus, string> = {
  idle: 'Ready', connecting: 'Connecting', listening: 'Listening', recording: 'Hearing you',
  thinking: 'Thinking', speaking: 'Speaking', paused: 'Paused',
};

export function AiOrb({ status, size = 112 }: { status: RoomStatus; size?: number }) {
  return (
    <div className="flex flex-col items-center gap-2" data-testid="status-ai">
      <div className={`orb-${status} relative`} style={{ width: size, height: size }}>
        <span className="orb-ring" aria-hidden />
        <div className="flex h-full w-full items-center justify-center rounded-full border border-white/15 bg-[radial-gradient(circle_at_30%_25%,hsl(152_35%_30%),hsl(0_0%_9%)_75%)] shadow-2xl">
          <Sparkles className="h-1/3 w-1/3 text-white/80" aria-hidden />
        </div>
      </div>
      <span className="rounded-full bg-black/55 px-3 py-1 text-xs font-semibold text-white backdrop-blur" role="status" aria-live="polite" data-testid="text-voice-status">
        Vilma &middot; {statusLabel[status]}
      </span>
    </div>
  );
}
