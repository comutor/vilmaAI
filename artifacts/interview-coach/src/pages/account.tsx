import { useState } from 'react';
import { useClerk } from '@clerk/react';
import { useQueryClient } from '@tanstack/react-query';
import { getGetAccountProfileQueryKey, useSaveAccountProfile, type AccountProfile } from '@workspace/api-client-react';
import { Header, Page, errMsg } from '@/components/bits';
import { ProfileForm } from '@/components/profile-form';
import { Field } from '@/components/profile-fields';
import { RequireProfile, useProfile } from '@/components/gates';
import { basePath } from '@/lib/base';
import { useToast } from '@/hooks/use-toast';

function AccountInner({ profile }: { profile: AccountProfile }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { signOut } = useClerk();
  const save = useSaveAccountProfile();
  const [saved, setSaved] = useState(false);
  return (
    <Page>
      <Header eyebrow="Account" title="Your profile" action={<button type="button" className="btn btn-ghost" data-testid="button-signout-account" onClick={() => void signOut({ redirectUrl: basePath || '/' })}>Sign out</button>}>
        These details are saved to your Vilma account. Your interview history stays in this browser.
      </Header>
      <div className="card-p max-w-2xl p-6 md:p-8">
        <ProfileForm
          prefix="account"
          initial={profile}
          pending={save.isPending}
          error={save.isError ? errMsg(save.error) : null}
          submitLabel="Save changes"
          extra={
            <Field id="account-email" label="Email" hint="Managed by your sign-in provider, so it cannot be changed here.">
              <input id="account-email" data-testid="input-account-email" className="field bg-muted/60" value={profile.email} readOnly aria-readonly="true" />
            </Field>
          }
          footerNote={saved && !save.isPending && !save.isError ? <span role="status" data-testid="status-saved" className="text-sm font-semibold text-[hsl(var(--accent-foreground))]">Saved</span> : null}
          onSubmit={(data) => {
            setSaved(false);
            save.mutate({ data }, {
              onSuccess: (p) => {
                qc.setQueryData(getGetAccountProfileQueryKey(), { profile: p });
                void qc.invalidateQueries({ queryKey: getGetAccountProfileQueryKey() });
                setSaved(true);
                toast({ title: 'Profile saved' });
              },
            });
          }}
        />
      </div>
    </Page>
  );
}

function Loaded() {
  const q = useProfile();
  const p = q.data?.profile;
  return p ? <AccountInner key={p.updatedAt} profile={p} /> : null;
}

export default function AccountPage() {
  return <RequireProfile><Loaded /></RequireProfile>;
}
