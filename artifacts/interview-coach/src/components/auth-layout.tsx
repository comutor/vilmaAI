import { type ReactNode } from 'react';
import { Link } from 'wouter';
import { Brand } from '@/components/brand';
import { SiGithub, SiGoogle } from 'react-icons/si';

export function AuthLayout({ eyebrow, title, intro, children }: { eyebrow: string; title: string; intro: string; children: ReactNode }) {
  return (
    <div className="auth-dark min-h-[100dvh] grid lg:grid-cols-[minmax(0,5fr)_minmax(0,11fr)]">
      <aside className="relative overflow-hidden border-b border-white/10 px-6 py-6 lg:border-b-0 lg:border-r lg:px-10 lg:py-8 flex flex-col">
        <div className="auth-dots pointer-events-none absolute inset-0 hidden lg:block" aria-hidden />
        <Link href="/" data-testid="link-auth-home" aria-label="Vilma home" className="relative z-10 inline-flex w-fit"><Brand /></Link>
        <div className="relative z-10 my-auto py-6 lg:py-0 lg:text-center">
          <p className="mono text-xs uppercase tracking-widest text-[hsl(152_55%_62%)]">{eyebrow}</p>
          <h1 className="display mt-3 text-2xl lg:text-3xl leading-tight">{title}</h1>
          <p className="mt-3 hidden text-sm text-white/60 leading-relaxed lg:block">{intro}</p>
        </div>
        <p className="relative z-10 hidden text-xs text-white/50 lg:block"><Link href="/privacy" className="underline">Privacy policy</Link></p>
      </aside>
      <section className="flex min-w-0 px-5 py-10 sm:px-8 lg:py-14">
        <div className="mx-auto my-auto w-full max-w-[420px] rise">{children}</div>
      </section>
    </div>
  );
}

export function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <div className="auth-dark min-h-[100dvh] px-4 py-6">
      <Link href="/" data-testid="link-auth-home" aria-label="Vilma home" className="inline-flex w-fit"><Brand /></Link>
      <div className="flex justify-center py-6">{children}</div>
    </div>
  );
}

export function SocialButtons({ onSocial, busy, verb }: { onSocial: (s: 'oauth_google' | 'oauth_github') => void; busy: boolean; verb: string }) {
  return (
    <div className="grid grid-cols-2 gap-2.5" data-testid="group-social">
      <button type="button" aria-label={`${verb} with Google`} disabled={busy} onClick={() => onSocial('oauth_google')} data-testid="button-google" className="btn btn-ghost w-full"><SiGoogle className="h-4 w-4" />Google</button>
      <button type="button" aria-label={`${verb} with GitHub`} disabled={busy} onClick={() => onSocial('oauth_github')} data-testid="button-github" className="btn btn-ghost w-full"><SiGithub className="h-4 w-4" />GitHub</button>
    </div>
  );
}

export function OrDivider() {
  return <div className="my-5 flex items-center gap-3 text-xs font-bold uppercase tracking-widest text-muted-foreground"><span className="h-px flex-1 bg-border" />or with email<span className="h-px flex-1 bg-border" /></div>;
}

export function FormAlert({ message, id }: { message: string | null; id?: string }) {
  if (!message) return null;
  return <p id={id} role="alert" data-testid="status-form-error" className="rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-sm font-medium text-destructive">{message}</p>;
}

export function friendlyError(e: unknown): string {
  const x = e as { code?: string; longMessage?: string; message?: string } | null;
  switch (x?.code) {
    case 'verification_expired': return 'That code has expired. Send a new code and try again.';
    case 'form_code_incorrect': return 'That code is not right. Check the email and try again.';
    case 'too_many_requests': return 'Too many attempts. Wait a minute, then try again.';
    case 'form_identifier_exists': return 'An account with this email already exists. Log in instead.';
    case 'form_identifier_not_found': return 'We could not find an account with that email.';
    case 'form_password_incorrect': return 'That password is incorrect.';
    case 'form_password_pwned': return 'That password has appeared in a data breach. Choose a different one.';
    case 'session_exists': return 'You are already signed in.';
    default: return x?.longMessage ?? x?.message ?? 'Something went wrong. Check your connection and try again.';
  }
}
