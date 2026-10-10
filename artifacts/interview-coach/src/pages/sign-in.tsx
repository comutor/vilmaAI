import { useState } from 'react';
import { Link, Redirect, useLocation } from 'wouter';
import { SignIn, useAuth, useSignIn } from '@clerk/react';
import { AuthFrame, AuthLayout, FormAlert, OrDivider, SocialButtons, friendlyError } from '@/components/auth-layout';
import { Field, PasswordField } from '@/components/profile-fields';
import { basePath, stripBase } from '@/lib/base';

function CustomSignIn() {
  const { signIn, errors, fetchStatus } = useSignIn();
  const [, setLocation] = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [needsMore, setNeedsMore] = useState(false);
  const busy = fetchStatus === 'fetching';

  const finalize = async () => {
    const { error } = await signIn.finalize({
      navigate: ({ session, decorateUrl }) => {
        if (session?.currentTask) { setNeedsMore(true); return; }
        const url = decorateUrl(`${basePath}/onboarding`);
        if (url.startsWith('http')) window.location.href = url;
        else setLocation(stripBase(url));
      },
    });
    if (error) setErr(friendlyError(error));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null); setNeedsMore(false);
    const { error } = await signIn.password({ emailAddress: email.trim(), password });
    if (error) { setErr(friendlyError(error)); return; }
    if (signIn.status === 'complete') { setPassword(''); await finalize(); }
    else setNeedsMore(true);
  };

  const social = async (strategy: 'oauth_google' | 'oauth_github') => {
    setErr(null);
    const { error } = await signIn.sso({ strategy, redirectUrl: `${basePath}/onboarding`, redirectCallbackUrl: `${basePath}/sign-in/sso-callback` });
    if (error) setErr(`${friendlyError(error)} If this keeps happening, use email and password.`);
  };

  return (
    <AuthLayout eyebrow="Welcome back" title="Pick up where you left off." intro="Log in to your Vilma account to keep rehearsing, review your coaching and get ready for the real thing.">
      <h2 className="text-xl font-extrabold">Log in</h2>
      <div className="mt-4"><SocialButtons onSocial={social} busy={busy} verb="Continue" /></div>
      <OrDivider />
      <form onSubmit={submit} noValidate className="space-y-4" data-testid="form-sign-in">
        <Field id="si-email" label="Email" error={errors.fields.identifier?.message}>
          <input id="si-email" data-testid="input-email" type="email" autoComplete="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <PasswordField id="si-password" testid="input-password" label="Password" autoComplete="current-password" value={password} onChange={setPassword} error={errors.fields.password?.message} />
        <FormAlert message={err} />
        {needsMore && (
          <div role="alert" data-testid="status-more-steps" className="rounded-xl border border-border bg-muted/60 p-3 text-sm">
            Your account needs an extra security step. <Link href="/sign-in/secure" className="font-bold underline" data-testid="link-secure-signin">Continue on the secure form</Link>.
          </div>
        )}
        <button type="submit" className="btn btn-primary w-full" disabled={busy || !email || !password} data-testid="button-sign-in">{busy ? 'Logging in…' : 'Log in'}</button>
      </form>
      <p className="mt-5 text-sm text-muted-foreground">New to Vilma? <Link href="/sign-up" className="font-bold text-foreground underline" data-testid="link-to-sign-up">Create an account</Link></p>
    </AuthLayout>
  );
}

export default function SignInPage() {
  const [loc] = useLocation();
  const { isSignedIn } = useAuth();
  const custom = loc === '/sign-in' || loc === '/sign-in/';
  if (custom) return isSignedIn ? <Redirect to="/onboarding" /> : <CustomSignIn />;
  // Built-in flow: OAuth callbacks, second factors and anything the custom form cannot finish.
  return (
    <AuthFrame>
      <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} forceRedirectUrl={`${basePath}/onboarding`} />
    </AuthFrame>
  );
}
