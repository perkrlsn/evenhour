import { describe, expect, test } from 'vitest';
import { createBudget } from './budget.ts';
import type { KV } from './cache.ts';

const memory = (init: Record<string, string> = {}): KV => { const d = { ...init }; return { getItem: k => d[k] ?? null, setItem: (k, v) => { d[k] = v; } }; };
const S = 1000, MIN = 60 * S, HOUR = 60 * MIN;

describe('rate limit', () => {
  test('no second request within 10 seconds', () => {
    let t = 0; const b = createBudget(memory(), () => t);
    expect(b.canRequest()).toBe(true); b.recordRequest();
    t = 9 * S; expect(b.canRequest()).toBe(false); t = 10 * S; expect(b.canRequest()).toBe(true);
  });
  test('at most 30 an hour, allowed again once the hour rolls', () => {
    let t = 0; const b = createBudget(memory(), () => t);
    for (let i = 0; i < 30; i++) { expect(b.canRequest()).toBe(true); b.recordRequest(); t += 11 * S; }
    expect(b.canRequest()).toBe(false);
    t = HOUR + 11 * S; expect(b.canRequest()).toBe(true);
  });
});

describe('waitMs: how long until a request would be allowed', () => {
  test('0 when allowed, the rest of the gap, the backoff, or the time until the hourly window frees a slot', () => {
    let t = 0; const b = createBudget(memory(), () => t);
    expect(b.waitMs()).toBe(0); b.recordRequest(); t = 4 * S; expect(b.waitMs()).toBe(6 * S);
    t = 20 * S; b.recordFailure(); expect(b.waitMs()).toBe(5 * MIN);
    const c = createBudget(memory(), () => t); for (let i = 0; i < 30; i++) { t = i * 11 * S; c.recordRequest(); }
    t = 330 * S; expect(c.waitMs()).toBe(HOUR - 330 * S);
  });
});

describe('backoff', () => {
  test('5, 15, then 60 minutes, and it stays at 60', () => {
    let t = 0; const b = createBudget(memory(), () => t);
    for (const [mins] of [[5], [15], [60], [60]] as const) {
      b.recordFailure(); t += mins * MIN - S; expect(b.canRequest()).toBe(false); t += S; expect(b.canRequest()).toBe(true);
    }
  });
  test('success resets the ladder', () => {
    let t = 0; const b = createBudget(memory(), () => t);
    b.recordFailure(); t += 5 * MIN; b.recordFailure(); t += 15 * MIN; b.recordSuccess(); b.recordFailure();
    t += 5 * MIN - S; expect(b.canRequest()).toBe(false); t += S; expect(b.canRequest()).toBe(true);
  });
  test('Retry-After longer than the step wins; garbage is ignored', () => {
    let t = 0; let b = createBudget(memory(), () => t);
    b.recordFailure(900); t = 14 * MIN; expect(b.canRequest()).toBe(false); t = 15 * MIN; expect(b.canRequest()).toBe(true);
    for (const bad of [Number.NaN, -5, 0, null, undefined]) { t = 0; b = createBudget(memory(), () => t); b.recordFailure(bad as number); t = 5 * MIN; expect(b.canRequest()).toBe(true); }
    t = 0; b = createBudget(memory(), () => t); b.recordFailure(999999); t = HOUR - S; expect(b.canRequest()).toBe(false); t = HOUR; expect(b.canRequest()).toBe(true);
  });
});

describe('two tabs and the lock', () => {
  test('a second tab sees requests, failures and locks', () => {
    let t = 0; const kv = memory(); const a = createBudget(kv, () => t), b = createBudget(kv, () => t);
    a.recordRequest(); expect(b.canRequest()).toBe(false);
    expect(a.tryLock('59.3,18.1')).toBe(true); expect(b.tryLock('59.3,18.1')).toBe(false); expect(b.tryLock('0,0')).toBe(true);
    a.recordFailure(); t = 11 * S; expect(b.canRequest()).toBe(false);
  });
  test('unlock frees it, and an expired lock can be retaken', () => {
    let t = 0; const kv = memory(); const a = createBudget(kv, () => t), b = createBudget(kv, () => t);
    a.tryLock('k'); a.unlock('k'); expect(b.tryLock('k')).toBe(true);
    t = 16 * S; expect(a.tryLock('k')).toBe(true);
  });
});

test('corrupt storage starts fresh and a failing setItem does not throw', () => {
  for (const bad of ['nope', '[]', '{"reqs":"x"}', 'null']) { const b = createBudget(memory({ 'daylight.weather.budget.v1': bad }), () => 0); expect(b.canRequest()).toBe(true); }
  const b = createBudget({ getItem: () => null, setItem: () => { throw new Error('quota'); } }, () => 0);
  expect(() => { b.recordRequest(); b.recordFailure(); b.tryLock('k'); }).not.toThrow();
});
