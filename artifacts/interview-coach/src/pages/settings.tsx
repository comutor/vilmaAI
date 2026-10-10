import { useState } from 'react';
import { Page, Header } from '@/components/bits';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { useStore, actions } from '@/lib/store';

function Confirm({ label, title, body, onYes, id }: { label: string; title: string; body: string; onYes: () => void; id: string }) {
  return (<AlertDialog><AlertDialogTrigger asChild><button className="btn btn-ghost text-destructive" data-testid={`button-${id}`}>{label}</button></AlertDialogTrigger>
    <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{title}</AlertDialogTitle><AlertDialogDescription>{body}</AlertDialogDescription></AlertDialogHeader>
      <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={onYes} data-testid={`button-confirm-${id}`}>Confirm</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>);
}
export default function Settings() {
  const { nickname, reports, session, draft } = useStore();
  const [nick, setNick] = useState(nickname);
  const [saved, setSaved] = useState(false);
  return (
    <Page>
      <Header eyebrow="Settings" title="Privacy and saved data">Interviews and reports sync to your account. Nickname, unused preparation drafts and example reports stay on this device.</Header>
      <div className="space-y-6">
        <section className="card-p p-5"><label className="lbl" htmlFor="nick">Nickname</label>
          <div className="flex gap-2"><input id="nick" className="field max-w-xs" maxLength={30} value={nick} onChange={(e) => { setNick(e.target.value); setSaved(false); }} placeholder="What should Vilma call you?" data-testid="input-nickname" />
            <button className="btn btn-primary" onClick={() => { actions.setNickname(nick.trim()); setSaved(true); }} data-testid="button-save-nickname">{saved ? 'Saved' : 'Save'}</button></div></section>
        <section className="card-p divide-y p-2">
          {[
            { t: 'Preparation', d: draft.resume || draft.jobDescription ? 'Unused résumé, job description and plan drafts are saved locally.' : 'Nothing saved.', c: <Confirm id="clear-prep" label="Clear preparation" title="Clear preparation draft?" body="Your unused résumé text, job description and plan draft are removed from this browser. Copies already included in saved interviews remain until those interviews are deleted." onYes={actions.clearPrep} /> },
            { t: 'Current session', d: session ? 'An interview is in progress.' : 'No session in progress.', c: <Confirm id="discard-session" label="Discard session" title="Discard session?" body="This session and its saved answers are removed from your account and this browser after syncing." onYes={actions.discardSession} /> },
            { t: 'Reports', d: `${reports.length} saved (${reports.filter((r) => r.demo).length} example).`, c: <Confirm id="clear-reports" label="Delete all reports" title="Delete all reports?" body="All listed reports are removed from your account and this browser after syncing. This cannot be undone." onYes={actions.clearReports} /> },
            { t: 'Everything', d: 'Interview sessions and reports, plus this device’s nickname and preparation drafts. Your login and account profile remain.', c: <Confirm id="clear-all" label="Erase practice data" title="Erase all practice data?" body="Saved interviews and reports will be deleted from your account after syncing, and local practice data will be cleared. Your login and profile are kept. This cannot be undone." onYes={() => { actions.clearAll(); setNick(''); }} /> },
          ].map((x) => (<div key={x.t} className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-semibold">{x.t}</p><p className="text-sm text-muted-foreground">{x.d}</p></div>{x.c}</div>))}
        </section>
        <p className="text-xs text-muted-foreground">Camera and screen previews are optional, never recorded, and stop when you leave the interview.</p>
      </div>
    </Page>
  );
}
