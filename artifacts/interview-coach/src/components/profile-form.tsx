import { useState, type ReactNode } from 'react';
import type { ProfileInput } from '@workspace/api-client-react';
import { cleanProfile, emptyProfile, validateProfile, type ProfileErrors } from '@/lib/geo';
import { ProfileFields } from '@/components/profile-fields';
import { ErrorNote } from '@/components/bits';

export function ProfileForm({ initial, onSubmit, pending, error, submitLabel, prefix, extra, footerNote }: {
  initial?: Partial<ProfileInput>; onSubmit: (p: ProfileInput) => void; pending: boolean; error?: string | null; submitLabel: string; prefix: string; extra?: ReactNode; footerNote?: ReactNode;
}) {
  const [v, setV] = useState<ProfileInput>({ ...emptyProfile, ...initial });
  const [errs, setErrs] = useState<ProfileErrors>({});
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const found = validateProfile(v);
    setErrs(found);
    if (Object.keys(found).length) return;
    onSubmit(cleanProfile(v));
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-5" data-testid={`form-${prefix}`}>
      {extra}
      <ProfileFields value={v} onChange={(n) => { setV(n); setErrs({}); }} errors={errs} prefix={prefix} />
      {Object.keys(errs).length > 0 && <p role="alert" className="text-sm font-semibold text-destructive">Fix the highlighted fields to continue.</p>}
      {error && <ErrorNote title="We could not save your profile" message={error} />}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="btn btn-hl" disabled={pending} data-testid={`button-save-${prefix}`}>{pending ? 'Saving…' : error ? 'Retry save' : submitLabel}</button>
        {footerNote}
      </div>
    </form>
  );
}
