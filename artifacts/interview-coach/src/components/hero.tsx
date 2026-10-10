import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'wouter';
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play, FileText, Check } from 'lucide-react';

type Slide = { id: string; kicker: string; title: string; body: string; panel: ReactNode };

const Ex = () => <span className="mono rounded-full bg-white/10 px-2 py-0.5 text-[10px] uppercase tracking-wider text-white/70">Example</span>;

const slides: Slide[] = [
  { id: 'know', kicker: 'Know the role', title: 'Questions built from your résumé and the job post.',
    body: 'Paste both and Vilma asks what an interviewer reading them would ask, so you stop rehearsing generic answers.',
    panel: (
      <div className="space-y-3">
        <div className="flex items-center justify-between"><span className="flex items-center gap-2 text-sm font-bold"><FileText className="h-4 w-4" />Question 2 of 6</span><Ex /></div>
        <p className="text-xl font-bold leading-snug">Your résumé mentions a group project. What was your part, and what would you change?</p>
        <div className="flex flex-wrap gap-2 text-xs"><span className="rounded-full bg-white/10 px-3 py-1">Teamwork</span><span className="rounded-full bg-white/10 px-3 py-1">Ownership</span></div>
      </div>) },
  { id: 'answer', kicker: 'Find the words', title: 'Practice where mistakes are free.',
    body: 'Answer one question at a time in writing, at your own pace. Choose behavioral, technical, case, or introduction practice and your question count.',
    panel: (
      <div className="space-y-3">
        <div className="flex items-center justify-between"><span className="text-sm font-bold">Your answer</span><Ex /></div>
        <div className="rounded-xl bg-white/[0.07] p-4 text-sm leading-relaxed text-white/85">I led the data section of our capstone. We missed a deadline once, so I set up weekly check-ins and we delivered the next milestone early...</div>
        <div className="flex gap-2 text-xs text-white/60"><span>Written practice</span><span aria-hidden>·</span><span>Behavioral interview</span></div>
      </div>) },
  { id: 'score', kicker: 'See what to fix', title: 'A 1 to 5 skill rubric with quotes from your own answers.',
    body: 'Feedback points to the exact lines you wrote, so you know what worked and what to tighten.',
    panel: (
      <div className="space-y-3">
        <div className="flex items-center justify-between"><span className="text-sm font-bold">Skill rubric</span><Ex /></div>
        {[['Structure', 4.0], ['Specific evidence', 3.0], ['Clarity', 4.5]].map(([k, v]) => (
          <div key={k as string}><div className="mb-1 flex justify-between text-sm"><span>{k}</span><span className="mono font-medium">{(v as number).toFixed(1)}</span></div>
            <div className="h-2 rounded-full bg-white/10"><div className="h-full rounded-full bg-[hsl(152_62%_45%)]" style={{ width: `${((v as number) / 5) * 100}%` }} /></div></div>))}
      </div>) },
  { id: 'retry', kicker: 'Retry and improve', title: 'Drills for the answers that need another go.',
    body: 'Turn each weak spot into a short practice round, then watch your own progress build over sessions.',
    panel: (
      <div className="space-y-3">
        <div className="flex items-center justify-between"><span className="text-sm font-bold">Next drill</span><Ex /></div>
        <p className="font-bold">Add one number to your project story.</p>
        <ul className="space-y-2 text-sm text-white/80">
          <li className="flex gap-2"><Check className="h-4 w-4 mt-0.5 text-[hsl(152_62%_55%)]" />Say what you owned</li>
          <li className="flex gap-2"><Check className="h-4 w-4 mt-0.5 text-[hsl(152_62%_55%)]" />Name the result</li>
          <li className="flex gap-2"><span className="mt-0.5 h-4 w-4 rounded-full border border-white/30" />Add a measurable detail</li>
        </ul>
      </div>) },
];

export function Hero({ cta }: { cta: { href: string; label: string } }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hold, setHold] = useState(false);
  const reduced = useRef(typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const n = slides.length;
  const go = (d: number) => setI((x) => (x + d + n) % n);
  useEffect(() => {
    if (paused || hold || reduced.current) return;
    const t = setInterval(() => setI((x) => (x + 1) % n), 6500);
    return () => clearInterval(t);
  }, [paused, hold, n, i]);
  const s = slides[i];
  return (
    <section aria-roledescription="carousel" aria-label="What Vilma helps you do" className="dark-panel overflow-hidden"
      onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)} onFocus={() => setHold(true)} onBlur={() => setHold(false)} data-testid="hero">
      <div className="grid gap-8 p-6 md:grid-cols-2 md:gap-10 md:p-12">
        <div className="flex flex-col justify-between gap-8">
          <div role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${n}`} aria-live={paused || reduced.current ? 'polite' : 'off'} key={s.id}>
            <p className="mono text-xs uppercase tracking-[0.18em] text-[hsl(152_62%_55%)]">{s.kicker}</p>
            <h1 className="mt-3 text-3xl font-extrabold leading-[1.08] tracking-tight md:text-5xl" data-testid="hero-title">{s.title}</h1>
            <p className="mt-4 max-w-md leading-relaxed text-white/70">{s.body}</p>
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <Link href={cta.href} className="btn btn-hl" data-testid="button-primary-cta">{cta.label}<ArrowRight className="h-4 w-4" /></Link>
              <span className="text-xs text-white/50">For students. Coaching, not screening.</span>
            </div>
            <div className="mt-6 flex items-center gap-2">
              <button type="button" onClick={() => go(-1)} aria-label="Previous slide" data-testid="hero-prev" className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"><ChevronLeft className="h-4 w-4" /></button>
              <button type="button" onClick={() => go(1)} aria-label="Next slide" data-testid="hero-next" className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"><ChevronRight className="h-4 w-4" /></button>
              <button type="button" onClick={() => setPaused((p) => !p)} aria-label={paused ? 'Play slideshow' : 'Pause slideshow'} data-testid="hero-pause" className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20">{paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}</button>
              <div className="ml-2 flex items-center gap-1.5" role="group" aria-label="Choose slide">
                {slides.map((x, k) => (
                  <button key={x.id} type="button" onClick={() => setI(k)} aria-label={`Go to slide ${k + 1}: ${x.kicker}`} aria-current={k === i} data-testid={`hero-dot-${k}`}
                    className={`h-2 rounded-full transition-all ${k === i ? 'w-6 bg-white' : 'w-2 bg-white/30 hover:bg-white/50'}`} />
                ))}
              </div>
            </div>
          </div>
        </div>
        <div className="flex items-center">
          <div key={s.id} className="w-full animate-in fade-in slide-in-from-right-4 duration-500 rounded-2xl border border-white/10 bg-white/[0.04] p-5 md:p-7" data-testid="hero-panel">{s.panel}</div>
        </div>
      </div>
    </section>
  );
}
