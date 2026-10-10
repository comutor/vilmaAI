import { Link } from 'wouter';
import { ArrowRight, FileText, MessageSquare, ClipboardCheck, Play } from 'lucide-react';
import { Page, Demo } from '@/components/bits';
import { Hero } from '@/components/hero';
import { useStore, actions, avgScore, fmtTime, styleLabel } from '@/lib/store';

export default function Dashboard() {
  const { nickname, session, readyPlan, reports } = useStore();
  const real = reports.filter((r) => !r.demo);
  const demo = reports.find((r) => r.demo);
  const latest = real[0];
  const time = real.reduce((a, r) => a + r.duration, 0);
  const hour = new Date().getHours();
  const hi = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const primary = session ? { href: '/interview', label: 'Resume your interview' } : readyPlan ? { href: '/interview', label: 'Begin your interview' } : { href: '/prepare', label: 'Start preparing' };
  return (
    <Page>
      <Hero cta={primary} />
      <p className="mt-6 mb-4 text-sm font-medium text-muted-foreground" data-testid="text-greeting">{hi}{nickname ? `, ${nickname}` : ''}. Here is where you are.</p>

      <section className="grid gap-4 md:grid-cols-3" data-testid="section-stats">
        {[['Sessions completed', String(real.length)], ['Latest skill average', latest ? `${avgScore(latest).toFixed(1)} / 5` : 'none yet'], ['Time practiced', real.length ? fmtTime(time) : '0:00']].map(([k, v]) => (
          <div key={k} className="card-p p-5"><p className="lbl">{k}</p><p className="display text-4xl font-semibold" data-testid={`stat-${k.split(' ')[0].toLowerCase()}`}>{v}</p></div>
        ))}
      </section>
      <p className="mt-2 text-xs text-muted-foreground">Statistics count only sessions you completed here. Example sessions are never included.</p>

      <section className="mt-10 grid gap-6 md:grid-cols-5">
        <div className="md:col-span-3">
          <h2 className="display text-2xl font-semibold mb-4">Your next three steps</h2>
          <ol className="space-y-3">
            {[
              { i: FileText, t: 'Prepare', d: readyPlan ? `Plan ready for ${readyPlan.preparation.role}.` : 'Add your résumé and the job description. Pick a style and length.', h: '/prepare', done: !!readyPlan },
              { i: MessageSquare, t: 'Interview', d: session ? 'A session is in progress.' : 'Have a spoken conversation with Vilma, or use typed chat.', h: '/interview', done: !!session },
              { i: ClipboardCheck, t: 'Review', d: 'A 1 to 5 skill rubric with quotes from your own answers and drills to retry.', h: real[0] ? `/feedback/${real[0].id}` : '/history', done: real.length > 0 },
            ].map((s, n) => (
              <li key={s.t}><Link href={s.h} className="card-p group flex items-center gap-4 p-4 transition-transform hover:-translate-y-0.5" data-testid={`link-step-${s.t.toLowerCase()}`}>
                <span className={`flex h-10 w-10 items-center justify-center rounded-full mono text-sm ${s.done ? 'bg-primary text-primary-foreground' : 'bg-accent text-accent-foreground'}`}>{n + 1}</span>
                <span className="flex-1"><span className="font-semibold">{s.t}</span><span className="block text-sm text-muted-foreground">{s.d}</span></span>
                <s.i className="h-4 w-4 text-muted-foreground group-hover:text-foreground" />
              </Link></li>
            ))}
          </ol>
        </div>
        <div className="md:col-span-2">
          <h2 className="display text-2xl font-semibold mb-4">Recent sessions</h2>
          {real.length === 0 ? (
            <div className="card-p p-6" data-testid="empty-recent">
              <p className="font-semibold">Nothing practiced yet.</p>
              <p className="mt-1 text-sm text-muted-foreground">Your completed sessions will appear here, saved privately in this browser.</p>
              {!demo && <button className="btn btn-ghost mt-4" onClick={actions.addDemo} data-testid="button-load-demo"><Play className="h-4 w-4" />Load an example report</button>}
            </div>
          ) : (
            <ul className="space-y-2">{real.slice(0, 4).map((r) => (
              <li key={r.id}><Link href={`/feedback/${r.id}`} className="card-p flex items-center justify-between p-4 hover:-translate-y-0.5 transition-transform" data-testid={`link-recent-${r.id}`}>
                <span><span className="block font-semibold">{r.preparation.role}</span><span className="text-xs text-muted-foreground">{styleLabel[r.preparation.style]} · {new Date(r.createdAt).toLocaleDateString()}</span></span>
                <span className="mono text-lg">{avgScore(r).toFixed(1)}</span>
              </Link></li>))}</ul>
          )}
          {demo && (
            <Link href={`/feedback/${demo.id}`} className="card-p mt-3 flex items-center justify-between border-dashed p-4" data-testid="link-demo-report">
              <span className="text-sm font-medium">Example report</span><Demo />
            </Link>
          )}
        </div>
      </section>
    </Page>
  );
}
