import { Link, useLocation, useRoute } from 'wouter';
import { Trash2, Repeat } from 'lucide-react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Page, Header, Bar, Demo, Empty } from '@/components/bits';
import { useStore, actions, avgScore, fmtTime, styleLabel } from '@/lib/store';
import { SafeText } from '@/components/room/safe-text';

export default function Feedback() {
  const [, p] = useRoute('/feedback/:id');
  const [, nav] = useLocation();
  const { reports, draft } = useStore();
  const r = reports.find((x) => x.id === p?.id);
  if (!r) return <Page><Header eyebrow="Feedback" title="Report not found" /><Empty title="This report is not in your notebook" body="It may have been deleted, or it was saved in a different browser." href="/history" cta="Open history" /></Page>;
  const f = r.feedback;
  const retry = (focus: string) => {
    actions.updateDraft({ resume: draft.resume || r.preparation.resume, role: r.preparation.role, style: r.preparation.style, questionCount: r.preparation.questionCount, jobDescription: `${r.preparation.jobDescription}\n\nPractice focus: ${focus}` });
    nav('/prepare');
  };
  return (
    <Page>
      <Header eyebrow={`${styleLabel[r.preparation.style]} · ${new Date(r.createdAt).toLocaleDateString()} · ${fmtTime(r.duration)}`} title={<>{r.preparation.role} {r.demo && <Demo />}</>}
        action={!r.demo || true ? (
          <AlertDialog><AlertDialogTrigger asChild><button className="btn btn-ghost" data-testid="button-delete-report"><Trash2 className="h-4 w-4" />Delete</button></AlertDialogTrigger>
            <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Delete this report?</AlertDialogTitle><AlertDialogDescription>It will be removed from your account and this browser after syncing. This cannot be undone.</AlertDialogDescription></AlertDialogHeader>
              <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction data-testid="button-confirm-delete" onClick={() => { actions.deleteReport(r.id); nav('/history'); }}>Delete</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>) : null}>
        {r.demo ? 'This is an illustrative example, not your practice data.' : 'A learner skill rubric from 1 to 5 for this practice session. It is coaching, not a prediction of any hiring outcome.'}
      </Header>
      <section className="card-p p-6"><div className="flex items-start gap-6"><div className="text-center"><p className="display text-5xl font-semibold" data-testid="text-average">{avgScore(r).toFixed(1)}</p><p className="lbl !mb-0">skill avg</p></div>
        <p className="display text-xl leading-snug" data-testid="text-summary">{f.summary}</p></div></section>

      <h2 className="display mt-10 mb-4 text-2xl font-semibold">Skills, with evidence</h2>
      <div className="space-y-4">{f.skills.map((s, i) => (
        <article key={i} className="card-p p-5" data-testid={`card-skill-${i}`}>
          <div className="flex items-center justify-between gap-4"><h3 className="font-semibold">{s.skill}</h3><span className="mono">{s.score}/5</span></div>
          <div className="mt-2"><Bar value={s.score} /></div>
          <p className="mt-3 text-sm leading-relaxed">{s.feedback}</p>
          <blockquote className="mt-3 border-l-2 border-[hsl(var(--go))] bg-secondary/60 py-2 pl-3 text-sm italic">“{s.evidence}”</blockquote>
          <p className="mt-3 text-sm"><span className="lbl !mb-0 inline">Try: </span>{s.exercise}</p>
        </article>))}</div>

      <div className="mt-10 grid gap-6 md:grid-cols-2">
        {([['Strengths', f.strengths], ['To improve', f.improvements]] as const).map(([t, l]) => (
          <section key={t} className="card-p p-5"><h2 className="display text-xl font-semibold mb-3">{t}</h2><ul className="space-y-2 text-sm">{l.map((x, i) => <li key={i} className="flex gap-2"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />{x}</li>)}</ul></section>))}
      </div>

      <h2 className="display mt-10 mb-4 text-2xl font-semibold">Drills to retry</h2>
      <ul className="space-y-3">{f.drills.map((d, i) => (
        <li key={i} className="card-p flex flex-wrap items-center justify-between gap-3 p-4"><span className="flex-1 text-sm">{d}</span>
          <button className="btn btn-hl !py-2" onClick={() => retry(d)} data-testid={`button-drill-${i}`}><Repeat className="h-4 w-4" />Practice this</button></li>))}</ul>

      {f.answerOutline.length > 0 && <section className="card-p mt-10 p-5"><h2 className="display text-xl font-semibold mb-3">A stronger answer outline</h2>
        <ol className="list-decimal space-y-1.5 pl-5 text-sm">{f.answerOutline.map((x, i) => <li key={i}>{x}</li>)}</ol></section>}

      <h2 className="display mt-10 mb-4 text-2xl font-semibold">Transcript</h2>
      {r.conversation?.length ? <div className="space-y-4" data-testid="report-conversation">
        {r.conversation.map((m) => <div key={m.id} className="card-p p-5">
          <p className="lbl">{m.role === 'assistant' ? 'Vilma (AI interviewer)' : 'You'} · {new Date(m.at).toLocaleTimeString()}</p>
          <SafeText text={m.text} />
        </div>)}
      </div> : <div className="space-y-4">{r.transcript.map((t, i) => (
        <div key={i} className="card-p p-5" data-testid={`transcript-${i}`}><p className="lbl">Question {i + 1}</p><p className="display text-lg">{t.question}</p>
          <p className="lbl mt-4">Your answer</p><p className="whitespace-pre-wrap text-sm leading-relaxed">{t.answer}</p></div>))}</div>}
      <div className="mt-8 flex gap-3"><Link href="/history" className="btn btn-ghost" data-testid="link-back-history">All sessions</Link><Link href="/progress" className="btn btn-primary" data-testid="link-to-progress">Compare progress</Link></div>
    </Page>
  );
}
