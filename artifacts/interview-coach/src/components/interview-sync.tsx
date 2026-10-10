import { useEffect, type ReactNode } from 'react';
import { useAuth } from '@clerk/react';
import { Cloud, CloudOff, Loader2, X } from 'lucide-react';
import { ErrorNote, Page, SkeletonBlock } from '@/components/bits';
import { useGetAccountProfile, getGetAccountProfileQueryKey } from '@workspace/api-client-react';
import {
  startInterviewSync, useInterviewSync, retryInterviewSync,
  continueWithCachedInterviews, dismissSyncWarning,
} from '@/lib/interview-sync';

export function InterviewSyncProvider({ children }: { children: ReactNode }) {
  const { userId } = useAuth();
  const profile = useGetAccountProfile({ query: { enabled: !!userId, queryKey: getGetAccountProfileQueryKey(), retry: false } });
  const profileId = profile.data?.profile?.id;
  useEffect(() => {
    if (!userId || profileId !== userId) return;
    return startInterviewSync(userId);
  }, [userId, profileId]);
  return <>{children}</>;
}

export function SavedInterviewsGate({ children }: { children: ReactNode }) {
  const sync = useInterviewSync();
  if (!sync.ready) {
    if (sync.phase === 'error') return <Page><div className="max-w-xl">
      <ErrorNote title="We could not load your saved interviews" message={sync.error} onRetry={retryInterviewSync} />
      <button className="btn btn-ghost mt-4" onClick={continueWithCachedInterviews} data-testid="button-use-interview-cache">
        Continue with this device’s cache
      </button>
      <p className="mt-2 text-sm text-muted-foreground">Other devices’ interviews will not appear until account sync succeeds.</p>
    </div></Page>;
    return <Page><div role="status" aria-label="Loading saved interviews"><SkeletonBlock lines={5} /></div></Page>;
  }
  return <>{children}</>;
}

export function InterviewSyncStatus({ room = false }: { room?: boolean }) {
  const sync = useInterviewSync();
  if (sync.phase === 'idle' || (room && !sync.error && !sync.warning)) return null;
  const failed = sync.phase === 'error';
  return <div className={room
    ? 'fixed z-[70] bottom-24 left-4 right-4 mx-auto max-w-lg rounded-lg border bg-card p-3 shadow-xl'
    : 'mb-5 rounded-lg border border-border bg-card px-3 py-2 text-sm'} data-testid="status-interview-sync">
    <div className="flex flex-wrap items-center gap-2">
      {failed ? <CloudOff className="h-4 w-4 text-destructive" /> :
        sync.phase === 'saving' || sync.phase === 'loading' ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /> :
          <Cloud className="h-4 w-4 hl" />}
      <span className={failed ? 'text-destructive' : 'text-muted-foreground'}>
        {failed ? 'Account sync needs attention' : sync.phase === 'saved' ? 'Saved to your account' :
          sync.phase === 'loading' ? 'Loading your saved interviews…' : 'Saving interview changes…'}
      </span>
      {sync.pendingCount > 0 && <span className="mono text-xs text-muted-foreground">{sync.pendingCount} pending</span>}
      {failed && <button className="ml-auto font-semibold underline underline-offset-4" onClick={retryInterviewSync} data-testid="button-retry-interview-sync">Retry sync</button>}
    </div>
    {sync.error && <p role="alert" className="mt-2 text-sm text-muted-foreground">{sync.error}</p>}
    {sync.warning && <div className="mt-2 flex items-start gap-2 text-sm text-muted-foreground" role="status">
      <p className="flex-1">{sync.warning}</p><button aria-label="Dismiss sync notice" onClick={dismissSyncWarning}><X className="h-4 w-4" /></button>
    </div>}
  </div>;
}
