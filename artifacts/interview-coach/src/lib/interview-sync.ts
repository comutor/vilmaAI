import { useSyncExternalStore } from 'react';
import {
  listSavedInterviews, saveInterview, deleteSavedInterview,
  type InterviewRecord, type InterviewSnapshotInput,
} from '@workspace/api-client-react';
import {
  actions, getState, getOwner, subscribePersistence, uid, storageError,
  type AppState, type StoreChange, type Session,
} from './store';

type Pending = InterviewSnapshotInput & { deleting?: boolean };
type Metadata = { versions: Record<string, number>; confirmed: Record<string, string>; pending: Record<string, Pending> };
type SyncState = {
  phase: 'idle' | 'loading' | 'saving' | 'saved' | 'error';
  ready: boolean; pendingCount: number; error: string; warning: string; activeSessions: Session[];
};
let state: SyncState = { phase: 'idle', ready: false, pendingCount: 0, error: '', warning: '', activeSessions: [] };
const listeners = new Set<() => void>();
function publish(patch: Partial<SyncState>) {
  state = { ...state, ...patch };
  listeners.forEach(f => f());
}
export function useInterviewSync() {
  return useSyncExternalStore(f => { listeners.add(f); return () => { listeners.delete(f); }; }, () => state);
}
let retry = () => {};
let remove = (_id: string) => {};
let cached = () => {};
export const retryInterviewSync = () => retry();
export const deleteUnfinishedInterview = (id: string) => remove(id);
export const continueWithCachedInterviews = () => cached();
export const dismissSyncWarning = () => publish({ warning: '' });
const signature = (entry: Pick<InterviewSnapshotInput, 'session' | 'report'>) => {
  const stable = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(stable);
    if (value && typeof value === 'object') return Object.fromEntries(
      Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => [key, stable(item)]),
    );
    return value;
  };
  const json = JSON.stringify(stable({ session: entry.session, report: entry.report }));
  // A compact cache fingerprint, not an authentication or integrity mechanism.
  let a = 2166136261, b = 5381;
  for (let i = 0; i < json.length; i++) {
    a = Math.imul(a ^ json.charCodeAt(i), 16777619);
    b = Math.imul(b, 33) ^ json.charCodeAt(i);
  }
  return `${json.length}:${a >>> 0}:${b >>> 0}`;
};
const message = (error: unknown) => {
  const data = (error as { data?: { error?: string } })?.data;
  return data?.error ?? (error instanceof Error ? error.message : 'Please retry.');
};

/**
 * One identity-scoped writer. Local snapshots and a durable outbox are retained
 * until the server acknowledges them. Versions prevent stale tabs/devices from
 * overwriting newer answers or restoring deleted interviews.
 */
export function startInterviewSync(userId: string) {
  let stopped = false;
  let running = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let preferred: string | undefined;
  const controller = new AbortController();
  const key = `vilma:interview-sync:${userId}`;
  let metadata: Metadata = { versions: {}, confirmed: {}, pending: {} };
  const records = new Map<string, InterviewRecord>();
  const active = () => !stopped && getOwner() === userId;
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.versions && parsed.confirmed && parsed.pending) metadata = parsed;
    }
  } catch {
    // The actual interview snapshots are separately cached; recover from those.
    publish({ warning: 'Your sync cache could not be read. We will recover from saved interview snapshots.' });
  }
  const cache = () => {
    try { localStorage.setItem(key, JSON.stringify(metadata)); }
    catch {
      publish({ warning: 'This browser could not cache pending changes. Keep this page open until “Saved to account” appears.' });
    }
  };
  const count = () => Object.keys(metadata.pending).length;
  const queue = (id: string, session: Session | null, report: InterviewSnapshotInput['report'], deleting = false) => {
    const entry: Pending = { expectedVersion: metadata.versions[id] ?? 0, session, report, deleting };
    if (!deleting && signature(entry) === metadata.confirmed[id] && !metadata.pending[id]) return;
    metadata.pending[id] = entry;
    if (deleting) delete metadata.confirmed[id];
  };
  const effective = () => {
    const combined = new Map(records);
    for (const [id, pending] of Object.entries(metadata.pending)) {
      combined.set(id, {
        id, version: pending.expectedVersion, updatedAt: new Date().toISOString(),
        status: pending.deleting ? 'deleted' : pending.report ? 'completed' : 'active',
        session: pending.session, report: pending.report,
      });
    }
    return [...combined.values()];
  };
  const applyView = () => {
    if (!active()) return;
    const all = effective();
    const reports = all.flatMap(r => r.status === 'completed' && r.report ? [r.report] : [])
      .sort((a, b) => b.createdAt - a.createdAt);
    const sessions = all.flatMap(r => r.status === 'active' && r.session ? [r.session] : [])
      .sort((a, b) => b.startedAt - a.startedAt);
    const currentId = preferred ?? getState().session?.id;
    let session = sessions.find(s => s.id === currentId) ?? sessions[0] ?? null;
    const localSession = getState().session;
    if (session && localSession?.id === session.id && localSession.elapsed > session.elapsed) {
      session = { ...session, elapsed: localSession.elapsed };
    }
    preferred = undefined;
    // Example reports stay browser-only and never become real account data.
    actions.hydrateInterviews([...reports, ...getState().reports.filter(r => r.demo)], session);
    publish({ activeSessions: sessions, pendingCount: count() });
  };
  const resolveConflict = (id: string, current: InterviewRecord | null) => {
    const pending = metadata.pending[id];
    if (!pending) return;
    delete metadata.pending[id];
    if (current) {
      records.set(id, current);
      metadata.versions[id] = current.version;
      metadata.confirmed[id] = signature(current);
    }
    if (current?.status === 'deleted') {
      publish({ warning: 'An interview deleted on another device was removed here too. Its old cache was not re-uploaded.' });
    } else if (current && signature(pending) === signature(current)) {
      // Retrying an acknowledged request is idempotent, including deletion.
    } else if (pending.deleting) {
      publish({ warning: 'An interview changed on another device, so deletion was not applied. Review it and delete again if needed.' });
    } else {
      const copyId = uid();
      queue(copyId, pending.session ? { ...pending.session, id: copyId } : null,
        pending.report ? { ...pending.report, id: copyId } : null);
      preferred = pending.session ? copyId : undefined;
      publish({ warning: 'Another device saved a newer version. Your unsynced changes were preserved as a separate interview.' });
    }
    cache();
    if (storageError) publish({ warning: 'The browser cache could not be saved. Keep this page open until account sync finishes; your saved account data remains in Neon.' });
    applyView();
  };
  const accept = (record: InterviewRecord) => {
    records.set(record.id, record);
    metadata.versions[record.id] = record.version;
    metadata.confirmed[record.id] = signature(record);
  };
  const loadRemote = async () => {
    const remote = await listSavedInterviews({ signal: controller.signal });
    if (!active()) return;
    records.clear();
    for (const record of remote) {
      const pending = metadata.pending[record.id];
      if (pending && (pending.expectedVersion !== record.version || record.status === 'deleted')) {
        resolveConflict(record.id, record);
      }
      accept(record);
    }
    cache();
    applyView();
    publish({ ready: true });
  };
  const flush = async (refresh: boolean) => {
    if (!active() || running) return;
    running = true;
    if (timer) { clearTimeout(timer); timer = undefined; }
    publish({ phase: state.ready ? 'saving' : 'loading', error: '', pendingCount: count() });
    try {
      if (refresh || !state.ready) await loadRemote();
      // A streaming session may enqueue a newer snapshot while a write is in flight.
      // Drain a bounded batch; leave later edits for the next scheduled batch.
      for (let writes = 0; writes < 8 && active(); writes++) {
        const next = Object.entries(metadata.pending)[0];
        if (!next) break;
        const [id, pending] = next;
        try {
          const options = { signal: controller.signal };
          const saved = pending.deleting
            ? await deleteSavedInterview(id, { expectedVersion: pending.expectedVersion }, options)
            : await saveInterview(id, {
              expectedVersion: pending.expectedVersion, session: pending.session, report: pending.report,
            }, options);
          if (!active()) return;
          accept(saved);
          if (metadata.pending[id] === pending) delete metadata.pending[id];
          else if (metadata.pending[id]) metadata.pending[id].expectedVersion = saved.version;
          cache();
          applyView();
        } catch (error) {
          if (!active()) return;
          const apiError = error as { status?: number; data?: { current?: InterviewRecord | null } };
          if (apiError.status === 409) {
            resolveConflict(id, apiError.data?.current ?? null);
            continue;
          }
          throw error;
        }
      }
      if (active()) publish({ phase: count() ? 'saving' : 'saved', error: '', pendingCount: count() });
    } catch (error) {
      if (active()) publish({
        phase: 'error', error: `Account sync failed. ${message(error)} Your pending changes remain on this device.`,
        pendingCount: count(),
      });
    } finally {
      running = false;
      if (active() && count() && state.phase !== 'error') schedule();
    }
  };
  const schedule = (immediate = false) => {
    if (!active() || running) return;
    if (immediate && timer) { clearTimeout(timer); timer = undefined; }
    if (!timer) timer = setTimeout(() => { timer = undefined; void flush(false); }, immediate ? 0 : 1500);
  };
  // Migrate only this signed-in account's cache. Legacy guest data is never claimed.
  const local = getState();
  for (const report of local.reports.filter(r => !r.demo)) {
    records.set(report.id, { id: report.id, version: metadata.versions[report.id] ?? 0,
      status: 'completed', session: null, report, updatedAt: new Date(report.createdAt).toISOString() });
    if (!metadata.pending[report.id]) {
      const { demo: _demo, ...snapshot } = report;
      queue(report.id, null, snapshot);
    }
  }
  if (local.session) {
    records.set(local.session.id, { id: local.session.id, version: metadata.versions[local.session.id] ?? 0,
      status: 'active', session: local.session, report: null, updatedAt: new Date(local.session.startedAt).toISOString() });
    if (!metadata.pending[local.session.id]) queue(local.session.id, local.session, null);
  }
  cache();
  publish({ phase: 'loading', ready: false, error: '', activeSessions: [], pendingCount: count() });

  const unsubscribe = subscribePersistence((next: AppState, previous: AppState, change: StoreChange) => {
    if (!active() || change === 'hydrate') return;
    const snapshotChanged = (a: Session | null, b: Session | null) =>
      JSON.stringify(a && { ...a, elapsed: Math.floor(a.elapsed / 15) }) !==
      JSON.stringify(b && { ...b, elapsed: Math.floor(b.elapsed / 15) });
    if (change === 'update' && !snapshotChanged(next.session, previous.session) && next.reports === previous.reports) return;
    if (next.session && snapshotChanged(next.session, previous.session)) queue(next.session.id, next.session, null);
    for (const report of next.reports.filter(r => !r.demo)) {
      if (JSON.stringify(previous.reports.find(r => r.id === report.id)) !== JSON.stringify(report)) {
        const { demo: _demo, ...snapshot } = report;
        queue(report.id, null, snapshot);
      }
    }
    if (change === 'discard' && previous.session) queue(previous.session.id, null, null, true);
    if (change === 'deleteReport' || change === 'clearReports') {
      for (const report of previous.reports.filter(r => !r.demo && !next.reports.some(n => n.id === r.id))) {
        queue(report.id, null, null, true);
      }
    }
    if (change === 'clearAll') {
      for (const record of effective().filter(r => r.status !== 'deleted')) queue(record.id, null, null, true);
    }
    cache();
    // Update resumable-session UI without writing stale server data back over the store.
    publish({ activeSessions: effective().flatMap(r => r.status === 'active' && r.session ? [r.session] : []),
      phase: count() ? 'saving' : state.phase, pendingCount: count() });
    if (count()) schedule(change !== 'update');
  });
  const refresh = () => void flush(true);
  retry = refresh;
  cached = () => { if (active()) { applyView(); publish({ ready: true }); } };
  remove = id => { if (active()) { queue(id, null, null, true); cache(); applyView(); schedule(true); } };
  const visible = () => { if (document.visibilityState === 'visible') refresh(); };
  window.addEventListener('online', refresh);
  window.addEventListener('focus', refresh);
  document.addEventListener('visibilitychange', visible);
  const interval = setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, 60000);
  void flush(true);
  return () => {
    stopped = true;
    controller.abort();
    if (timer) clearTimeout(timer);
    clearInterval(interval);
    unsubscribe();
    window.removeEventListener('online', refresh);
    window.removeEventListener('focus', refresh);
    document.removeEventListener('visibilitychange', visible);
    retry = () => {};
    remove = () => {};
    cached = () => {};
    publish({ phase: 'idle', ready: false, activeSessions: [], pendingCount: 0, error: '', warning: '' });
  };
}
