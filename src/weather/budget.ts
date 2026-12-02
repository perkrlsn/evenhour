import type { KV } from './cache.ts';

// How often this browser may talk to the weather service. State lives in storage so reloads and other tabs share it.
const KEY = 'daylight.weather.budget.v1';
const MIN_GAP_MS = 10_000, PER_HOUR = 30, HOUR_MS = 3_600_000, LOCK_MS = 15_000, LADDER_MIN = [5, 15, 60];

interface State { reqs: number[]; fails: number; blockedUntil: number; locks: Record<string, number> }
const fresh = (): State => ({ reqs: [], fails: 0, blockedUntil: 0, locks: {} });
const isState = (s: unknown): s is State => {
  const x = s as State | null;
  return typeof x === 'object' && x !== null && Array.isArray(x.reqs) && x.reqs.every(n => typeof n === 'number')
    && typeof x.fails === 'number' && typeof x.blockedUntil === 'number' && typeof x.locks === 'object' && x.locks !== null;
};

export interface Budget {
  canRequest(): boolean;
  waitMs(): number; // how long until canRequest() would be true (0 if it is now)
  recordRequest(): void;
  recordFailure(retryAfterSec?: number | null): void;
  recordSuccess(): void;
  tryLock(key: string): boolean;
  unlock(key: string): void;
}

export function createBudget(kv: KV, now: () => number): Budget {
  let mem = fresh(); // used when storage is unreadable or unwritable, so a broken storage never means unlimited requests
  const load = (): State => {
    try { const s = JSON.parse(kv.getItem(KEY) ?? 'null') as unknown; if (isState(s)) return s; } catch { /* fall through */ }
    return mem;
  };
  const save = (s: State): void => { mem = s; try { kv.setItem(KEY, JSON.stringify(s)); } catch { /* keep the in-memory copy */ } };
  return {
    canRequest() {
      const s = load(), t = now(), recent = s.reqs.filter(r => r > t - HOUR_MS);
      return t >= s.blockedUntil && recent.length < PER_HOUR && !recent.some(r => r > t - MIN_GAP_MS);
    },
    waitMs() {
      const s = load(), t = now(), recent = s.reqs.filter(r => r > t - HOUR_MS);
      let w = s.blockedUntil - t;
      if (recent.length) w = Math.max(w, Math.max(...recent) + MIN_GAP_MS - t);
      if (recent.length >= PER_HOUR) w = Math.max(w, Math.min(...recent) + HOUR_MS - t);
      return Math.max(0, w);
    },
    recordRequest() { const s = load(), t = now(); save({ ...s, reqs: [...s.reqs.filter(r => r > t - HOUR_MS), t] }); },
    recordFailure(retryAfterSec) {
      const s = load(), step = LADDER_MIN[Math.min(s.fails, LADDER_MIN.length - 1)]! * 60_000;
      const ra = typeof retryAfterSec === 'number' && Number.isFinite(retryAfterSec) && retryAfterSec > 0 ? Math.min(retryAfterSec, 3600) * 1000 : 0;
      save({ ...s, fails: s.fails + 1, blockedUntil: now() + Math.max(step, ra) });
    },
    recordSuccess() { const s = load(); save({ ...s, fails: 0, blockedUntil: 0 }); },
    tryLock(key) {
      const s = load(), t = now();
      if ((s.locks[key] ?? 0) > t) return false;
      save({ ...s, locks: { ...s.locks, [key]: t + LOCK_MS } }); return true;
    },
    unlock(key) { const s = load(), { [key]: _gone, ...rest } = s.locks; save({ ...s, locks: rest }); },
  };
}
