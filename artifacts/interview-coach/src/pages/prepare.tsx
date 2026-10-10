import { useRef, useState } from 'react';
import { useLocation } from 'wouter';
import { Upload, Loader2, Sparkles, ArrowRight, X } from 'lucide-react';
import { useCreateInterviewPlan, type PreparationInput } from '@workspace/api-client-react';
import { Page, Header, ErrorNote, errMsg } from '@/components/bits';
import { useStore, actions, styleLabel, type Style } from '@/lib/store';
import { extractText } from '@/lib/pdf';

const styles: { v: Style; d: string }[] = [
  { v: 'behavioral', d: 'Stories about past situations' },
  { v: 'technical', d: 'Skills and problem solving' },
  { v: 'case', d: 'Reason through a scenario' },
  { v: 'introduction', d: 'Tell me about yourself' },
];

export default function Prepare() {
  const { draft, readyPlan, session } = useStore();
  const [, nav] = useLocation();
  const [busy, setBusy] = useState<'resume' | 'jd' | null>(null);
  const [fileErr, setFileErr] = useState('');
  const [formErr, setFormErr] = useState('');
  const plan = useCreateInterviewPlan();
  const rf = useRef<HTMLInputElement>(null);
  const jf = useRef<HTMLInputElement>(null);

  const upload = async (f: File | undefined, which: 'resume' | 'jd') => {
    if (!f) return;
    setFileErr(''); setBusy(which);
    try {
      const t = await extractText(f);
      if (which === 'resume') actions.updateDraft({ resume: t, resumeName: f.name });
      else actions.updateDraft({ jobDescription: t });
    } catch (e) { setFileErr(`${which === 'resume' ? 'Résumé' : 'Job description'}: ${(e as Error).message}`); }
    finally { setBusy(null); if (rf.current) rf.current.value = ''; if (jf.current) jf.current.value = ''; }
  };

  const submit = () => {
    setFormErr('');
    const d = draft;
    if (d.resume.trim().length < 30) return setFormErr('Your résumé text needs at least 30 characters.');
    if (d.resume.length > 24000) return setFormErr('Résumé text is over the 24,000 character limit. Trim it down.');
    if (d.jobDescription.trim().length < 30) return setFormErr('The job description needs at least 30 characters.');
    if (d.jobDescription.length > 16000) return setFormErr('Job description is over the 16,000 character limit. Trim it down.');
    if (d.role.trim().length < 2) return setFormErr('Enter the role you are interviewing for.');
    const data: PreparationInput = { resume: d.resume.trim(), jobDescription: d.jobDescription.trim(), role: d.role.trim(), style: d.style, questionCount: d.questionCount };
    plan.mutate({ data }, { onSuccess: (p) => actions.setReadyPlan(p, data) });
  };
  const begin = () => { if (session && !confirm('Starting a new interview replaces your session in progress. Continue?')) return; if (actions.startSession()) nav('/interview'); };

  return (
    <Page>
      <Header eyebrow="Step one" title={<>Prepare your <span className="hl">notebook</span></>}>Give Vilma your résumé and the role. The more specific the posting, the more specific your questions.</Header>
      <div className="grid gap-6 md:grid-cols-2">
        <section className="card-p p-5">
          <div className="flex items-center justify-between"><label className="lbl" htmlFor="resume">Résumé text</label>
            <button className="btn btn-ghost !py-1.5 !text-xs" onClick={() => rf.current?.click()} disabled={busy === 'resume'} data-testid="button-upload-resume">
              {busy === 'resume' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}{busy === 'resume' ? 'Scanning…' : 'PDF or TXT'}</button></div>
          <input ref={rf} type="file" accept=".pdf,.txt,application/pdf,text/plain" hidden onChange={(e) => upload(e.target.files?.[0], 'resume')} data-testid="input-resume-file" />
          {draft.resumeName && <p className="mb-2 flex items-center gap-1 text-xs text-muted-foreground">Extracted from {draft.resumeName}. Edit anything below. <button aria-label="Clear" onClick={() => actions.updateDraft({ resume: '', resumeName: '' })}><X className="h-3 w-3" /></button></p>}
          <textarea id="resume" className="field min-h-[260px] text-sm" placeholder="Paste your résumé, or upload a file. Only the text is kept, never the file." value={draft.resume} onChange={(e) => actions.updateDraft({ resume: e.target.value })} data-testid="input-resume" />
          <p className="mt-1 text-right mono text-[11px] text-muted-foreground">{draft.resume.length.toLocaleString()} / 24,000</p>
        </section>
        <section className="card-p p-5">
          <div className="flex items-center justify-between"><label className="lbl" htmlFor="jd">Job description</label>
            <button className="btn btn-ghost !py-1.5 !text-xs" onClick={() => jf.current?.click()} disabled={busy === 'jd'} data-testid="button-upload-jd">
              {busy === 'jd' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}TXT</button></div>
          <input ref={jf} type="file" accept=".txt,text/plain" hidden onChange={(e) => upload(e.target.files?.[0], 'jd')} data-testid="input-jd-file" />
          <textarea id="jd" className="field min-h-[260px] text-sm" placeholder="Paste the job posting, or any practice focus you want to add." value={draft.jobDescription} onChange={(e) => actions.updateDraft({ jobDescription: e.target.value })} data-testid="input-jd" />
          <p className="mt-1 text-right mono text-[11px] text-muted-foreground">{draft.jobDescription.length.toLocaleString()} / 16,000</p>
        </section>
      </div>
      {fileErr && <div className="mt-4"><ErrorNote title="File could not be read" message={fileErr} /></div>}

      <section className="card-p mt-6 grid gap-6 p-5 md:grid-cols-5">
        <div className="md:col-span-2">
          <label className="lbl" htmlFor="role">Role</label>
          <input id="role" className="field" placeholder="e.g. Junior Data Analyst" value={draft.role} onChange={(e) => actions.updateDraft({ role: e.target.value })} data-testid="input-role" />
          <label className="lbl mt-5" htmlFor="qc">Questions: <span className="mono text-foreground" data-testid="text-qcount">{draft.questionCount}</span></label>
          <input id="qc" type="range" min={3} max={10} value={draft.questionCount} onChange={(e) => actions.updateDraft({ questionCount: Number(e.target.value) })} className="w-full accent-[hsl(var(--primary))]" data-testid="input-qcount" />
          <div className="mono flex justify-between text-[10px] text-muted-foreground"><span>3</span><span>10</span></div>
        </div>
        <div className="md:col-span-3">
          <p className="lbl">Interview style</p>
          <div className="grid grid-cols-2 gap-2" role="radiogroup">
            {styles.map((s) => { const on = draft.style === s.v; return (
              <button key={s.v} role="radio" aria-checked={on} onClick={() => actions.updateDraft({ style: s.v })} data-testid={`button-style-${s.v}`}
                className={`rounded-xl border p-3 text-left transition-all ${on ? 'border-primary bg-primary text-primary-foreground shadow-md' : 'border-input hover:bg-muted'}`}>
                <span className="block font-semibold">{styleLabel[s.v]}</span><span className={`text-xs ${on ? 'opacity-80' : 'text-muted-foreground'}`}>{s.d}</span></button>); })}
          </div>
        </div>
      </section>

      <div className="mt-6 space-y-4">
        {formErr && <ErrorNote title="Almost there" message={formErr} />}
        {plan.isError && <ErrorNote title="Vilma could not build your plan" message={errMsg(plan.error)} onRetry={submit} />}
        <button className="btn btn-primary" onClick={submit} disabled={plan.isPending} data-testid="button-build-plan">
          {plan.isPending ? <><Loader2 className="h-4 w-4 animate-spin" />Reading your materials…</> : <><Sparkles className="h-4 w-4" />Build my interview plan</>}</button>
      </div>

      {plan.isPending && <div className="card-p mt-6 p-6" aria-busy="true"><div className="h-5 w-1/3 animate-pulse rounded bg-muted" /><div className="mt-4 space-y-2"><div className="h-4 animate-pulse rounded bg-muted" /><div className="h-4 w-4/5 animate-pulse rounded bg-muted" /></div></div>}

      {readyPlan && !plan.isPending && (
        <section className="card-p mt-8 p-6" data-testid="section-plan">
          <p className="mono text-xs uppercase tracking-[0.18em] text-muted-foreground">Your plan · {readyPlan.preparation.role}</p>
          <p className="display mt-2 text-2xl leading-snug">{readyPlan.plan.summary}</p>
          <div className="mt-6 grid gap-6 md:grid-cols-3">
            {([['Competencies', readyPlan.plan.competencies], ['Strengths to show', readyPlan.plan.strengths], ['Focus areas', readyPlan.plan.focusAreas]] as const).map(([t, l]) => (
              <div key={t}><p className="lbl">{t}</p><ul className="space-y-1.5 text-sm">{l.map((x, i) => <li key={i} className="flex gap-2"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[hsl(var(--margin))]" />{x}</li>)}</ul></div>))}
          </div>
          <p className="lbl mt-6">{readyPlan.plan.questions.length} questions queued</p>
          <button className="btn btn-hl" onClick={begin} data-testid="button-begin-interview">Begin interview<ArrowRight className="h-4 w-4" /></button>
        </section>
      )}
    </Page>
  );
}
