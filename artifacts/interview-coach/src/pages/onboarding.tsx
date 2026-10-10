import { useEffect, useRef, useState } from 'react';
import { Redirect } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { getGetAccountProfileQueryKey, useSaveAccountProfile, type ProfileInput } from '@workspace/api-client-react';
import { Header, Page, SkeletonBlock, errMsg } from '@/components/bits';
import { ProfileForm } from '@/components/profile-form';
import { ProfileLoadError, RequireAuth, useClerkNames, useProfile } from '@/components/gates';
import { clearDraft, loadDraft, validateProfile } from '@/lib/geo';

function Onboarding() {
  const qc = useQueryClient();
  const q = useProfile();
  const names = useClerkNames();
  const save = useSaveAccountProfile();
  const [done, setDone] = useState(false);
  const [manual, setManual] = useState(false);
  const tried = useRef(false);
  const draft = loadDraft();

  const persist = (data: ProfileInput) => {
    save.mutate({ data }, {
      onSuccess: (profile) => {
        clearDraft();
        qc.setQueryData(getGetAccountProfileQueryKey(), { profile });
        void qc.invalidateQueries({ queryKey: getGetAccountProfileQueryKey() });
        setDone(true);
      },
    });
  };
  const persistRef = useRef(persist);
  persistRef.current = persist;

  const loaded = q.isSuccess && !q.data.profile;
  useEffect(() => {
    if (!loaded || tried.current) return;
    tried.current = true;
    const d = loadDraft();
    if (d && Object.keys(validateProfile(d)).length === 0) persistRef.current(d);
    else setManual(true);
  }, [loaded]);

  if (done || (q.isSuccess && q.data.profile)) return <Redirect to="/dashboard" />;
  if (q.isLoading) return <Page><div className="max-w-xl"><SkeletonBlock lines={5} /></div></Page>;
  if (q.isError) return <ProfileLoadError message={errMsg(q.error)} onRetry={() => void q.refetch()} />;

  const autoSaving = !manual && (save.isPending || (!save.isError && draft !== null));
  return (
    <Page>
      <Header eyebrow="Welcome to Vilma" title="Finish setting up your profile">A few details so your account is complete. You can change them any time.</Header>
      <div className="card-p max-w-2xl p-6 md:p-8">
        {autoSaving ? (
          <div role="status" aria-live="polite" data-testid="status-autosave" className="space-y-3"><p className="font-bold">Saving your profile…</p><SkeletonBlock lines={3} /></div>
        ) : (
          <>
            {save.isError && draft && !manual && <p className="mb-4 text-sm text-muted-foreground">Your details are kept below. Retry the save, or edit them first.</p>}
            <ProfileForm
              prefix="onboarding"
              initial={{ ...(draft ?? { firstName: names.firstName, lastName: names.lastName }) }}
              pending={save.isPending}
              error={save.isError ? errMsg(save.error) : null}
              submitLabel="Save and continue"
              onSubmit={persist}
            />
          </>
        )}
      </div>
    </Page>
  );
}

export default function OnboardingPage() {
  return <RequireAuth><Onboarding /></RequireAuth>;
}
