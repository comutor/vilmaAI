import { Link, useLocation } from 'wouter';
import { Trash2 } from 'lucide-react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Page, Header, Empty, Demo } from '@/components/bits';
import { useStore, actions, avgScore, fmtTime, styleLabel } from '@/lib/store';
import { useInterviewSync, deleteUnfinishedInterview } from '@/lib/interview-sync';

export default function HistoryPage() {
  const { reports } = useStore();
  const { activeSessions } = useInterviewSync();
  const [, navigate] = useLocation();
  return (
    <Page>
      <Header eyebrow="History" title="Past sessions" action={reports.length > 0 ? (
        <AlertDialog><AlertDialogTrigger asChild><button className="btn btn-ghost text-destructive" data-testid="button-clear-history"><Trash2 className="h-4 w-4" />Clear all</button></AlertDialogTrigger>
          <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Clear all history?</AlertDialogTitle><AlertDialogDescription>All listed reports will be removed from your account and this browser. Other devices update when they sync. This cannot be undone.</AlertDialogDescription></AlertDialogHeader>
            <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={actions.clearReports} data-testid="button-confirm-clear">Clear all</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>) : undefined}>
        Saved privately to your account. Sessions follow you across devices after syncing.</Header>
      {activeSessions.length > 0 && <section className="mb-8" aria-label="Unfinished interviews">
        <h2 className="display mb-4 text-xl">Continue an interview</h2>
        <div className="space-y-3">{activeSessions.map(session => <div className="card-p flex flex-wrap items-center justify-between gap-3 p-4" key={session.id}>
          <div><h3 className="font-semibold">{session.preparation.role}</h3><p className="text-sm text-muted-foreground">
            {new Date(session.startedAt).toLocaleDateString()} · {session.transcript.length} answers · {fmtTime(session.elapsed)}
          </p></div>
          <div className="flex gap-2">
            <button className="btn btn-hl" data-testid={`button-resume-${session.id}`} onClick={() => { actions.resumeSession(session); navigate('/interview'); }}>Resume</button>
            <AlertDialog><AlertDialogTrigger asChild><button className="btn btn-ghost text-destructive" data-testid={`button-discard-${session.id}`}>Discard</button></AlertDialogTrigger>
              <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Discard this interview?</AlertDialogTitle><AlertDialogDescription>Its saved answers and transcript will be removed from your account and this browser.</AlertDialogDescription></AlertDialogHeader>
                <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction data-testid={`button-confirm-discard-${session.id}`} onClick={() => deleteUnfinishedInterview(session.id)}>Discard</AlertDialogAction></AlertDialogFooter>
              </AlertDialogContent></AlertDialog>
          </div>
        </div>)}</div>
      </section>}
      {reports.length === 0 ? <Empty title="Your history is blank" body="Finish a practice interview and the report will be filed here." href="/prepare" cta="Prepare a session" /> : (
        <ul className="space-y-3">{reports.map((r) => (
          <li key={r.id} className="card-p flex items-center gap-2 pr-3">
            <Link href={`/feedback/${r.id}`} className="flex flex-1 items-center justify-between gap-4 p-4" data-testid={`link-report-${r.id}`}>
              <span><span className="flex items-center gap-2 font-semibold">{r.preparation.role} {r.demo && <Demo />}</span>
                <span className="text-xs text-muted-foreground">{styleLabel[r.preparation.style]} · {r.transcript.length} answers · {fmtTime(r.duration)} · {new Date(r.createdAt).toLocaleString()}</span></span>
              <span className="mono text-lg">{avgScore(r).toFixed(1)}</span></Link>
            <AlertDialog><AlertDialogTrigger asChild><button aria-label="Delete report" className="rounded-lg p-2 hover:bg-muted" data-testid={`button-delete-${r.id}`}><Trash2 className="h-4 w-4" /></button></AlertDialogTrigger>
              <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Delete this report?</AlertDialogTitle><AlertDialogDescription>{r.preparation.role} will be removed from your account and this browser after syncing.</AlertDialogDescription></AlertDialogHeader>
                <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => actions.deleteReport(r.id)} data-testid={`button-confirm-delete-${r.id}`}>Delete</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
          </li>))}</ul>)}
    </Page>
  );
}
