import { Link } from 'wouter';
import { Page, Header, Empty, Bar } from '@/components/bits';
import { useStore, avgScore } from '@/lib/store';

export default function Progress() {
  const { reports } = useStore();
  const real = reports.filter((r) => !r.demo).slice().reverse();
  if (real.length === 0) return <Page><Header eyebrow="Progress" title="Compare your practice" />
    <Empty title="No sessions to compare yet" body="Progress uses only sessions you completed here. Example reports are excluded." href="/prepare" cta="Prepare a session" /></Page>;
  const skills = new Map<string, { id: string; score: number }[]>();
  real.forEach((r) => r.feedback.skills.forEach((s) => { const k = s.skill.trim(); skills.set(k, [...(skills.get(k) ?? []), { id: r.id, score: s.score }]); }));
  return (
    <Page>
      <Header eyebrow="Progress" title="Skills across sessions">Scores come from the 1 to 5 coaching rubric and shift with each role and style, so read them as direction, not a ranking.</Header>
      <section className="card-p p-5"><h2 className="display text-xl font-semibold mb-4">Session averages</h2>
        <ul className="space-y-3">{real.map((r, i) => (<li key={r.id} className="grid grid-cols-[5rem_1fr_2.5rem] items-center gap-3 text-sm"><Link href={`/feedback/${r.id}`} className="mono underline-offset-2 hover:underline" data-testid={`link-progress-${r.id}`}>#{i + 1} {new Date(r.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</Link><Bar value={avgScore(r)} /><span className="mono text-right">{avgScore(r).toFixed(1)}</span></li>))}</ul></section>
      <h2 className="display mt-10 mb-4 text-2xl font-semibold">By skill</h2>
      <div className="grid gap-4 md:grid-cols-2">{[...skills.entries()].map(([name, pts]) => {
        const d = pts.length > 1 ? pts[pts.length - 1].score - pts[0].score : null;
        return (<div key={name} className="card-p p-5" data-testid={`card-trend-${name}`}><div className="flex items-center justify-between"><h3 className="font-semibold">{name}</h3>
          <span className="mono text-xs text-muted-foreground">{d === null ? 'one session' : d > 0 ? `+${d} since first` : d < 0 ? `${d} since first` : 'steady'}</span></div>
          <div className="mt-4 flex h-20 items-end gap-1.5">{pts.map((p, i) => <div key={i} className="flex-1 rounded-t bg-primary/85" style={{ height: `${(p.score / 5) * 100}%` }} title={`${p.score}/5`} />)}</div>
          <p className="mono mt-2 text-[11px] text-muted-foreground">oldest to newest · {pts.map((p) => p.score).join(' · ')}</p></div>);
      })}</div>
    </Page>
  );
}
