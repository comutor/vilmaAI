import { type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'wouter';
import { AlertTriangle, Info } from 'lucide-react';

export function Page({ children }: { children: ReactNode }) {
  return <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}>{children}</motion.div>;
}
export function Header({ eyebrow, title, children, action }: { eyebrow: string; title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        <p className="mono text-xs uppercase tracking-[0.18em] text-muted-foreground mb-2">{eyebrow}</p>
        <h1 className="display text-4xl md:text-5xl font-semibold leading-[1.05]">{title}</h1>
        {children && <p className="mt-3 text-muted-foreground text-[1.02rem] leading-relaxed">{children}</p>}
      </div>
      {action}
    </header>
  );
}
export function ErrorNote({ title, message, onRetry }: { title: string; message: string; onRetry?: () => void }) {
  return (
    <div role="alert" data-testid="status-error" className="flex gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
      <AlertTriangle className="h-5 w-5 text-destructive shrink-0" />
      <div className="flex-1">
        <p className="font-semibold text-destructive">{title}</p>
        <p className="mt-1 text-foreground/80">{message}</p>
        {onRetry && <button className="btn btn-ghost mt-3" onClick={onRetry} data-testid="button-retry">Try again</button>}
      </div>
    </div>
  );
}
export function Demo() {
  return <span className="mono inline-block rounded bg-accent px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-accent-foreground" data-testid="badge-demo">Example</span>;
}
export function Empty({ title, body, href, cta }: { title: string; body: string; href?: string; cta?: string }) {
  return (
    <div className="card-p p-10 text-center" data-testid="empty-state">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-accent/70"><Info className="h-5 w-5" /></div>
      <h3 className="display text-2xl font-semibold">{title}</h3>
      <p className="mx-auto mt-2 max-w-md text-muted-foreground">{body}</p>
      {href && <Link href={href} className="btn btn-primary mt-6" data-testid="link-empty-cta">{cta}</Link>}
    </div>
  );
}
export function Bar({ value, max = 5 }: { value: number; max?: number }) {
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted" role="img" aria-label={`${value.toFixed(1)} out of ${max}`}>
      <motion.div className="h-full origin-left rounded-full bg-primary" initial={{ scaleX: 0 }} animate={{ scaleX: value / max }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }} style={{ width: '100%' }} />
    </div>
  );
}
export function SkeletonBlock({ lines = 3 }: { lines?: number }) {
  return <div className="space-y-2.5" aria-busy="true">{Array.from({ length: lines }).map((_, i) => <div key={i} className="h-4 animate-pulse rounded bg-muted" style={{ width: `${95 - i * 14}%` }} />)}</div>;
}
export const errMsg = (e: unknown) => {
  const m = (e as { message?: string })?.message;
  return m ? m : 'Vilma could not reach the coaching service. Check your connection and try again.';
};
