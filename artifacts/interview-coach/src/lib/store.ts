import { useSyncExternalStore } from 'react';
import type { PreparationInput, InterviewPlan, StoredSession, StoredReport, StoredConversationLine } from '@workspace/api-client-react';

export type Style = PreparationInput['style'];
export type Draft = { resume: string; jobDescription: string; role: string; style: Style; questionCount: number; resumeName: string };
export type ConversationLine = StoredConversationLine;
export type Session = StoredSession;
export type Report = StoredReport & { demo?: boolean };
export type AppState = {
  nickname: string; draft: Draft; readyPlan: { plan: InterviewPlan; preparation: PreparationInput } | null;
  session: Session | null; reports: Report[];
};

let KEY = 'vilma:v1';
let owner: string | null = null;
const emptyDraft: Draft = { resume: '', jobDescription: '', role: '', style: 'behavioral', questionCount: 5, resumeName: '' };
const initial: AppState = { nickname: '', draft: emptyDraft, readyPlan: null, session: null, reports: [] };

function load(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return initial;
    const p = JSON.parse(raw);
    return { ...initial, ...p, draft: { ...emptyDraft, ...(p.draft ?? {}) }, reports: Array.isArray(p.reports) ? p.reports : [] };
  } catch { return initial; }
}
let state: AppState = load();
const subs = new Set<() => void>();
export type StoreChange = 'update' | 'hydrate' | 'discard' | 'report' | 'deleteReport' | 'clearReports' | 'clearAll';
const persistListeners = new Set<(next: AppState, previous: AppState, change: StoreChange) => void>();
export const subscribePersistence = (listener: (next: AppState, previous: AppState, change: StoreChange) => void) => {
  persistListeners.add(listener);
  return () => { persistListeners.delete(listener); };
};
export const getOwner = () => owner;
export let storageError = false;
function set(next: AppState, change: StoreChange = 'update') {
  const previous = state;
  state = next;
  try { localStorage.setItem(KEY, JSON.stringify(state)); storageError = false; } catch { storageError = true; }
  subs.forEach((f) => f());
  persistListeners.forEach(listener => listener(next, previous, change));
}
export function useStore(): AppState {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => state);
}
export const getState = () => state;
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export const actions = {
  switchUser: (userId: string | null) => {
    if (owner === userId) return;
    owner = userId;
    KEY = userId ? `vilma:v1:account:${userId}` : 'vilma:v1';
    state = load();
    storageError = false;
    subs.forEach((f) => f());
  },
  setNickname: (nickname: string) => set({ ...state, nickname }),
  updateDraft: (d: Partial<Draft>) => set({ ...state, draft: { ...state.draft, ...d } }),
  setReadyPlan: (plan: InterviewPlan, preparation: PreparationInput) => set({ ...state, readyPlan: { plan, preparation } }),
  startSession: () => {
    const r = state.readyPlan; if (!r || !r.plan.questions.length) return false;
    set({ ...state, session: { id: uid(), startedAt: Date.now(), preparation: r.preparation, plan: r.plan, transcript: [], currentQuestion: r.plan.questions[0], elapsed: 0, awaitingNext: false, finished: false } });
    return true;
  },
  patchSession: (p: Partial<Session>) => { if (state.session) set({ ...state, session: { ...state.session, ...p } }); },
  discardSession: () => set({ ...state, session: null }, 'discard'),
  addReport: (r: Report) => set({ ...state, reports: [r, ...state.reports.filter(x => x.id !== r.id)], session: null }, 'report'),
  deleteReport: (id: string) => set({ ...state, reports: state.reports.filter((r) => r.id !== id) }, 'deleteReport'),
  clearReports: () => set({ ...state, reports: [] }, 'clearReports'),
  clearPrep: () => set({ ...state, draft: emptyDraft, readyPlan: null }),
  clearAll: () => set({ ...initial }, 'clearAll'),
  hydrateInterviews: (reports: Report[], session: Session | null) => set({
    ...state, reports, session,
    readyPlan: session ? { plan: session.plan, preparation: session.preparation } : state.readyPlan,
  }, 'hydrate'),
  resumeSession: (session: Session) => set({
    ...state, session, readyPlan: { plan: session.plan, preparation: session.preparation },
  }),
  addDemo: () => { if (!state.reports.some((r) => r.demo)) set({ ...state, reports: [demoReport(), ...state.reports] }); },
};

export const avgScore = (r: Report) => r.feedback.skills.length ? r.feedback.skills.reduce((a, s) => a + s.score, 0) / r.feedback.skills.length : 0;
export const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const styleLabel: Record<Style, string> = { behavioral: 'Behavioral', technical: 'Technical', case: 'Case', introduction: 'Introduction' };

function demoReport(): Report {
  const q = ['Tell me about a time you led a group project through a disagreement.', 'What drew you to the Junior Data Analyst role at Harbourline?'];
  const a = ['In my capstone course our team of four split on whether to use survey data or scraped data. I set up a short call, asked each person to state what they were worried about, and we agreed to pilot both on a small sample. The survey route won, and we finished two days early.', 'I like turning messy numbers into a decision someone can act on. At my campus food bank I built a spreadsheet that cut over-ordering, and Harbourline seems to do the same at larger scale.'];
  const preparation: PreparationInput = { resume: 'Example résumé: Economics student, capstone team lead, food bank volunteer analyst. (Illustrative example text.)', jobDescription: 'Example job description: Junior Data Analyst at Harbourline, reporting, SQL, stakeholder communication.', role: 'Junior Data Analyst', style: 'behavioral', questionCount: 3 };
  return {
    id: 'demo-example', demo: true, createdAt: Date.now() - 86400000, duration: 412, preparation,
    plan: { summary: 'Example plan.', competencies: ['Teamwork', 'Motivation'], strengths: [], focusAreas: [], questions: q },
    transcript: q.map((question, i) => ({ question, answer: a[i] })),
    feedback: {
      summary: 'This is an illustrative example report, not your data. The answers had a clear shape and concrete detail; the main growth area is naming measurable results.',
      skills: [
        { skill: 'Structure', score: 4, feedback: 'You moved from situation to action to outcome without wandering.', evidence: 'I set up a short call, asked each person to state what they were worried about…', exercise: 'Retell one story in exactly four sentences: context, task, action, result.' },
        { skill: 'Specific evidence', score: 3, feedback: 'The food bank example is vivid, but the size of the impact is missing.', evidence: 'I built a spreadsheet that cut over-ordering', exercise: 'Add one number or comparison to each story: how much, how many, how fast.' },
        { skill: 'Role motivation', score: 3, feedback: 'Your reason is sincere; connect it to something particular about the employer.', evidence: 'Harbourline seems to do the same at larger scale.', exercise: 'Write two facts you learned about the company and tie each to a skill of yours.' },
      ],
      strengths: ['Calm, organized storytelling', 'Honest, specific team example'],
      improvements: ['Quantify outcomes', 'Be more specific about why this company'],
      drills: ['Retell your capstone story with one number in the result.', 'Draft a 30-second answer to "Why us?" naming two company specifics.'],
      answerOutline: ['Situation in one sentence', 'Your specific action', 'Measurable result', 'What you would repeat'],
    },
  };
}
