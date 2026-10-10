import { useEffect, useState } from 'react';
import { Link, Redirect, useLocation } from 'wouter';
import { SignUp, useAuth, useSignUp } from '@clerk/react';
import type { ProfileInput } from '@workspace/api-client-react';
import { AuthFrame, AuthLayout, FormAlert, OrDivider, SocialButtons, friendlyError } from '@/components/auth-layout';
import { Field, PasswordChecklist, PasswordField, ProfileFields } from '@/components/profile-fields';
import { basePath, stripBase } from '@/lib/base';
import { cleanProfile, emptyProfile, loadDraft, passwordOk, saveDraft, validateProfile, type ProfileErrors } from '@/lib/geo';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function CustomSignUp() {
  const { signUp, errors, fetchStatus } = useSignUp();
  const [, setLocation] = useLocation();
  const [profile, setProfile] = useState<ProfileInput>(() => loadDraft() ?? emptyProfile);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [fe, setFe] = useState<ProfileErrors & { email?: string; password?: string; confirm?: string }>({});
  const [err, setErr] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [codeErr, setCodeErr] = useState<string | null>(null);
  const [sentNote, setSentNote] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const busy = fetchStatus === 'fetching';

  const verifying = signUp.status === 'missing_requirements' && signUp.unverifiedFields.includes('email_address');

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  const sendCode = async (resend: boolean) => {
    setCodeErr(null); setSentNote(null);
    const { error } = await signUp.verifications.sendEmailCode();
    if (error) { setCodeErr(friendlyError(error)); return false; }
    setCooldown(30);
    setSentNote(resend ? 'A new code is on its way. Older codes no longer work.' : 'We sent a 6-digit code to your email.');
    return true;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    const found: typeof fe = validateProfile(profile);
    if (!EMAIL_RE.test(email.trim())) found.email = 'Enter a valid email address.';
    if (!passwordOk(password)) found.password = 'Your password does not meet every requirement yet.';
    if (confirm !== password) found.confirm = 'The passwords do not match.';
    setFe(found);
    if (Object.keys(found).length) return;
    const p = cleanProfile(profile);
    saveDraft(p);
    // Names are saved in Neon after verification, independent of Clerk's
    // optional first/last-name field settings.
    const { error } = await signUp.password({ emailAddress: email.trim(), password });
    if (error) { setErr(friendlyError(error)); return; }
    setPassword(''); setConfirm('');
    await sendCode(false);
  };

  const finish = async () => {
    const { error } = await signUp.finalize({
      navigate: ({ decorateUrl }) => {
        const url = decorateUrl(`${basePath}/onboarding`);
        if (url.startsWith('http')) window.location.href = url;
        else setLocation(stripBase(url));
      },
    });
    if (error) setCodeErr(friendlyError(error));
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setCodeErr(null);
    const { error } = await signUp.verifications.verifyEmailCode({ code: code.trim() });
    if (error) { setCodeErr(friendlyError(error)); return; }
    if (signUp.status === 'complete') await finish();
    else setCodeErr('Your email is verified, but the account still needs more details. Start over to try again.');
  };

  const startOver = async () => { setCode(''); setCodeErr(null); setSentNote(null); await signUp.reset(); };

  const social = async (strategy: 'oauth_google' | 'oauth_github') => {
    setErr(null);
    saveDraft(profile);
    const { error } = await signUp.sso({ strategy, redirectUrl: `${basePath}/onboarding`, redirectCallbackUrl: `${basePath}/sign-up/sso-callback` });
    if (error) setErr(`${friendlyError(error)} If this keeps happening, use email and password.`);
  };

  if (verifying) {
    return (
      <AuthLayout eyebrow="One more step" title="Check your inbox." intro="We need to confirm this email belongs to you before your account is created.">
        <h2 className="text-xl font-extrabold">Verify your email</h2>
        <p className="mt-1 text-sm text-muted-foreground">Enter the code sent to <strong data-testid="text-verify-email">{signUp.emailAddress}</strong>. Codes expire after a short time.</p>
        <form onSubmit={verify} noValidate className="mt-5 space-y-4" data-testid="form-verify">
          <Field id="su-code" label="Verification code" error={errors.fields.code?.message}>
            <input id="su-code" data-testid="input-code" className="field mono tracking-[0.4em] text-lg" inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
          </Field>
          {sentNote && <p role="status" data-testid="status-code-sent" className="text-sm font-semibold text-[hsl(var(--accent-foreground))]">{sentNote}</p>}
          <FormAlert message={codeErr} />
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" className="btn btn-hl" disabled={busy || code.length < 6} data-testid="button-verify">{busy ? 'Checking…' : 'Verify and continue'}</button>
            <button type="button" className="btn btn-ghost" disabled={busy || cooldown > 0} onClick={() => void sendCode(true)} data-testid="button-resend">{cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}</button>
          </div>
        </form>
        <button type="button" className="mt-5 text-sm font-bold underline" onClick={() => void startOver()} data-testid="button-start-over">Wrong email? Start over</button>
        <div id="clerk-captcha" />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout eyebrow="Create your account" title="Your first interview starts here." intro="Tell us a little about you, then rehearse at your own pace. Your practice is not shared with employers.">
      <h2 className="text-xl font-extrabold">Create account</h2>
      <div className="mt-4"><SocialButtons onSocial={social} busy={busy} verb="Sign up" /></div>
      <OrDivider />
      <form onSubmit={submit} noValidate className="space-y-5" data-testid="form-sign-up">
        <ProfileFields value={profile} onChange={(n) => { setProfile(n); setFe((f) => ({ ...f, firstName: undefined, lastName: undefined, country: undefined, region: undefined })); }} errors={fe} prefix="su" />
        <Field id="su-email" label="Email" error={fe.email ?? errors.fields.emailAddress?.message}>
          <input id="su-email" data-testid="input-email" type="email" autoComplete="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <PasswordField id="su-password" testid="input-password" label="Create password" autoComplete="new-password" value={password} onChange={setPassword} error={fe.password ?? errors.fields.password?.message} />
        <PasswordField id="su-confirm" testid="input-confirm-password" label="Confirm password" autoComplete="new-password" value={confirm} onChange={setConfirm} error={fe.confirm} />
        <PasswordChecklist password={password} confirm={confirm} />
        <FormAlert message={err} />
        <button type="submit" className="btn btn-hl w-full" disabled={busy} data-testid="button-sign-up">{busy ? 'Creating account…' : 'Create account'}</button>
        <p className="text-xs text-muted-foreground">By continuing you agree to the <Link href="/terms" className="underline">terms</Link> and <Link href="/privacy" className="underline">privacy summary</Link>. Your password is never stored by Vilma.</p>
        <div id="clerk-captcha" />
      </form>
      <p className="mt-5 text-sm text-muted-foreground">Already have an account? <Link href="/sign-in" className="font-bold text-foreground underline" data-testid="link-to-sign-in">Log in</Link></p>
    </AuthLayout>
  );
}

export default function SignUpPage() {
  const [loc] = useLocation();
  const { isSignedIn } = useAuth();
  const custom = loc === '/sign-up' || loc === '/sign-up/';
  if (custom) return isSignedIn ? <Redirect to="/onboarding" /> : <CustomSignUp />;
  return (
    <AuthFrame>
      <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} forceRedirectUrl={`${basePath}/onboarding`} />
    </AuthFrame>
  );
}
