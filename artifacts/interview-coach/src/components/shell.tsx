import { type ReactNode, useEffect, useState } from 'react';
import { Link, Redirect, useLocation } from 'wouter';
import { Menu, X } from 'lucide-react';
import { useAuth, useClerk } from '@clerk/react';
import { useStore } from '@/lib/store';
import { Brand } from '@/components/brand';
import { Footer } from '@/components/footer';
import { InterviewSyncStatus } from '@/components/interview-sync';

const nav = [
  { href: '/', label: 'Practice' },
  { href: '/prepare', label: 'Prepare' },
  { href: '/interview', label: 'Interview' },
  { href: '/history', label: 'History' },
  { href: '/progress', label: 'Progress' },
  { href: '/settings', label: 'Settings' },
];

export function Shell({ children }: { children: ReactNode }) {
  const [loc] = useLocation();
  const { session } = useStore();
  const [open, setOpen] = useState(false);
  const { isSignedIn, isLoaded } = useAuth();
  const { signOut } = useClerk();
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  const out = () => { void signOut({ redirectUrl: base || '/' }); };
  const auth = /^\/(sign-in|sign-up)(\/|$)/.test(loc);
  const immersive = auth || (isSignedIn && !!session && loc.startsWith('/interview'));
  const active = (h: string) => (h === '/' ? loc === '/' || loc === '/dashboard' : loc.startsWith(h));
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [loc]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open]);
  const link = (n: (typeof nav)[number], mobile: boolean) => {
    const on = active(n.href);
    return (
      <Link key={n.href} href={n.href} data-testid={`link-nav-${n.label.toLowerCase()}`} aria-current={on ? 'page' : undefined}
        className={`relative flex items-center gap-2 font-semibold transition-colors ${mobile ? 'rounded-xl px-4 py-3 text-base' : 'rounded-full px-3.5 py-1.5 text-sm'} ${on ? 'bg-white text-[hsl(0_0%_8%)]' : 'text-white/75 hover:bg-white/10 hover:text-white'}`}>
        {n.label}
        {n.href === '/interview' && session && <span className="h-2 w-2 rounded-full bg-[hsl(var(--destructive))]" aria-label="Session in progress" />}
      </Link>
    );
  };
  if (isLoaded && !isSignedIn && !auth && loc !== '/terms' && loc !== '/privacy') return <Redirect to="/sign-in" />;
  if (immersive) return <div className="min-h-[100dvh]">{!auth && <InterviewSyncStatus room />}{children}</div>;
  return (
    <div className="min-h-[100dvh] flex flex-col">
      <header className="fixed inset-x-0 top-0 z-50 h-16 bg-[hsl(0_0%_7%)] text-white border-b border-white/10">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-4 px-4 md:px-8">
          <Link href="/" data-testid="link-brand" aria-label="Vilma home" className="rounded-lg"><Brand /></Link>
          <nav aria-label="Primary" className="ml-auto hidden lg:flex items-center gap-1">{isSignedIn && nav.map((n) => link(n, false))}</nav>
          <div className="hidden lg:flex items-center gap-2">
            {isLoaded && (isSignedIn ? (<>
              <Link href="/account" data-testid="link-account" className="rounded-full px-3.5 py-1.5 text-sm font-semibold text-white/85 hover:bg-white/10">Account</Link>
              <button type="button" onClick={out} data-testid="button-signout" className="rounded-full border border-white/25 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-white/10">Sign out</button>
            </>) : (<>
              <Link href="/sign-in" data-testid="link-login" className="rounded-full px-3.5 py-1.5 text-sm font-semibold text-white/85 hover:bg-white/10">Log in</Link>
              <Link href="/sign-up" data-testid="link-create-account" className="rounded-full bg-[hsl(var(--go))] px-3.5 py-1.5 text-sm font-bold text-black hover:bg-[hsl(152_55%_64%)]">Create account</Link>
            </>))}
          </div>
          <button type="button" className="lg:hidden flex h-10 w-10 items-center justify-center rounded-full bg-white/10" aria-expanded={open} aria-controls="mobile-menu"
            aria-label={open ? 'Close menu' : 'Open menu'} onClick={() => setOpen((o) => !o)} data-testid="button-menu">
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
        {open && (
          <nav id="mobile-menu" aria-label="Mobile" className="lg:hidden absolute inset-x-0 top-16 max-h-[calc(100dvh-4rem)] overflow-y-auto bg-[hsl(0_0%_7%)] border-t border-white/10 p-3 shadow-xl">
            <div className="flex flex-col gap-1">{isSignedIn && nav.map((n) => link(n, true))}
              <div className="mt-2 flex flex-col gap-1 border-t border-white/10 pt-3">
                {isLoaded && (isSignedIn ? (<>
                  <Link href="/account" data-testid="link-account-mobile" className="rounded-xl px-4 py-3 text-base font-semibold text-white/85 hover:bg-white/10">Account</Link>
                  <button type="button" onClick={out} data-testid="button-signout-mobile" className="rounded-xl px-4 py-3 text-left text-base font-semibold text-white/85 hover:bg-white/10">Sign out</button>
                </>) : (<>
                  <Link href="/sign-in" data-testid="link-login-mobile" className="rounded-xl px-4 py-3 text-base font-semibold text-white/85 hover:bg-white/10">Log in</Link>
                  <Link href="/sign-up" data-testid="link-create-account-mobile" className="rounded-xl bg-[hsl(var(--go))] px-4 py-3 text-base font-bold text-black">Create account</Link>
                </>))}
              </div>
            </div>
          </nav>
        )}
      </header>
      <main className="flex-1 min-w-0 pt-16">
        <div className="mx-auto max-w-6xl px-4 md:px-8 py-8 md:py-12">{isSignedIn && <InterviewSyncStatus />}{children}</div>
      </main>
      <Footer />
    </div>
  );
}
