import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createSearchController } from './search-controller.ts';

const deferred = <T>() => { let resolve!: (v: T) => void, reject!: (e: unknown) => void; const promise = new Promise<T>((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

function setup(search: (text: string, signal: AbortSignal) => Promise<string[]>) {
  const events: string[] = [];
  const c = createSearchController<string>({
    search, delayMs: 120,
    onResults: (items, text) => events.push(`results:${text}:${items.join(',')}`),
    onNone: text => events.push(`none:${text}`), onError: () => events.push('error')
  });
  return { c, events };
}

describe('createSearchController', () => {
  test('debounces: rapid input runs one search, for the last text', async () => {
    const search = vi.fn(async (t: string) => [t.toUpperCase()]); const { c, events } = setup(search);
    c.input('po'); vi.advanceTimersByTime(50); c.input('por'); vi.advanceTimersByTime(119);
    expect(search).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(search).toHaveBeenCalledTimes(1); expect(events).toEqual(['results:por:POR']);
  });
  test('ignores a slow response that arrives after a newer search', async () => {
    const first = deferred<string[]>(), second = deferred<string[]>();
    const search = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise); const { c, events } = setup(search);
    c.input('po'); await vi.advanceTimersByTimeAsync(120);
    c.input('por'); await vi.advanceTimersByTimeAsync(120);
    second.resolve(['B']); await Promise.resolve(); first.resolve(['A']); await vi.runAllTimersAsync();
    expect(events).toEqual(['results:por:B']);
  });
  test('cancel() drops a pending search and ignores an in-flight response', async () => {
    const slow = deferred<string[]>(); const search = vi.fn().mockReturnValue(slow.promise); const { c, events } = setup(search);
    c.input('po'); c.cancel(); await vi.advanceTimersByTimeAsync(500);
    expect(search).not.toHaveBeenCalled();
    c.input('por'); await vi.advanceTimersByTimeAsync(120); c.cancel(); slow.resolve(['X']); await vi.runAllTimersAsync();
    expect(events).toEqual([]);
  });
  test('an empty result is reported as none, a failure as one error, and an abort is silent', async () => {
    const { c, events } = setup(async t => { if (t === 'qq') return []; if (t === 'xx') throw new Error('offline'); throw new DOMException('Aborted', 'AbortError'); });
    c.input('qq'); await vi.advanceTimersByTimeAsync(120);
    c.input('xx'); await vi.advanceTimersByTimeAsync(120);
    c.input('yy'); await vi.advanceTimersByTimeAsync(120);
    expect(events).toEqual(['none:qq', 'error']);
  });
  test('a newer failure is not reported for an older request', async () => {
    const first = deferred<string[]>(); const search = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValueOnce(['ok']); const { c, events } = setup(search);
    c.input('po'); await vi.advanceTimersByTimeAsync(120); c.input('por'); await vi.advanceTimersByTimeAsync(120);
    first.reject(new Error('late failure')); await vi.runAllTimersAsync();
    expect(events).toEqual(['results:por:ok']);
  });
});
