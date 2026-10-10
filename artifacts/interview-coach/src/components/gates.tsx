import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Redirect } from 'wouter';
import { useAuth, useUser } from '@clerk/react';
import { useQueryClient } from '@tanstack/react-query';
import { getGetAccountProfileQueryKey, useGetAccountProfile } from '@workspace/api-client-react';
import { actions } from '@/lib/store';
import { ErrorNote, Page, SkeletonBlock, errMsg } from '@/components/bits';
import { SavedInterviewsGate } from '@/components/interview-sync';

export function Splash({ label = 'Loading Vilma' }: { label?: string }) {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-background" role="status" aria-live="polite" data-testid="status-splash">
      <div className="text-center"><div className="mx-auto h-9 w-9 animate-pulse rounded-full bg-[hsl(var(--go))]" /><p className="mt-4 text-sm font-semibold text-muted-foreground">{label}</p></div>
    </div>
  );
}

// Keeps browser practice data and cached API data scoped to the signed-in identity.
// Children render only after the store has switched to the current user.
export function IdentityGate({ children }: { children: ReactNode }) {
  const { isLoaded, userId } = useAuth();
  const qc = useQueryClient();
  const current = isLoaded ? (userId ?? null) : undefined;
  const [synced, setSynced] = useState<string | null | undefined>(undefined);
  const prev = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (current === undefined) return;
    if (prev.current !== undefined && prev.current !== current) qc.clear();
    prev.current = current;
    actions.switchUser(current);
    setSynced(current);
  }, [current, qc]);
  if (current === undefined || synced !== current) return <Splash />;
  return <>{children}</>;
}

export function useProfile() {
  const { isSignedIn } = useAuth();
  return useGetAccountProfile({ query: { enabled: !!isSignedIn, queryKey: getGetAccountProfileQueryKey(), retry: false } });
}

export function ProfileLoadError({ onRetry, message }: { onRetry: () => void; message: string }) {
  return <Page><div className="max-w-xl"><ErrorNote title="We could not load your profile" message={message} onRetry={onRetry} /></div></Page>;
}

function ProfileLoading() {
  return <Page><div className="max-w-xl" role="status" aria-label="Loading your profile"><SkeletonBlock lines={5} /></div></Page>;
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return <ProfileLoading />;
  if (!isSignedIn) return <Redirect to="/sign-in" />;
  return <>{children}</>;
}

function ProfileCheck({ children }: { children: ReactNode }) {
  const q = useProfile();
  if (q.isLoading) return <ProfileLoading />;
  if (q.isError) return <ProfileLoadError message={errMsg(q.error)} onRetry={() => void q.refetch()} />;
  if (!q.data?.profile) return <Redirect to="/onboarding" />;
  return <SavedInterviewsGate>{children}</SavedInterviewsGate>;
}

// Signed-in users must have a completed profile.
export function RequireProfile({ children }: { children: ReactNode }) {
  return <RequireAuth><ProfileCheck>{children}</ProfileCheck></RequireAuth>;
}

// Practice tools require sign-in and a completed profile.
export function CoachGate({ children }: { children: ReactNode }) {
  return <RequireProfile>{children}</RequireProfile>;
}

export function useClerkNames() {
  const { user } = useUser();
  return { firstName: user?.firstName ?? '', lastName: user?.lastName ?? '' };
}
