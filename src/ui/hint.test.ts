import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { KV } from '../weather/cache.ts';
import { createHint } from './hint.ts';

const memory = (): KV => { const d: Record<string, string> = {}; return { getItem: k => d[k] ?? null, setItem: (k, v) => { d[k] = v; } }; };
let visible = true;
const make = (kv: KV = memory()) => { const onChange = vi.fn(); return { onChange, hint: createHint({ kv, visible: () => visible, onChange }) }; };

beforeEach(() => { vi.useFakeTimers(); visible = true; }); afterEach(() => vi.useRealTimers());

describe('the first-visit hint', () => {
  test('shows, then leaves after 8 seconds of visible page', () => {
    const { hint, onChange } = make(); hint.start(); expect(onChange).toHaveBeenLastCalledWith(true);
    vi.advanceTimersByTime(7000); expect(onChange).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1000); expect(onChange).toHaveBeenLastCalledWith(false);
  });
  test('hidden time does not count', () => {
    const { hint, onChange } = make(); hint.start(); visible = false; vi.advanceTimersByTime(60_000); expect(onChange).toHaveBeenCalledTimes(1);
    visible = true; vi.advanceTimersByTime(8000); expect(onChange).toHaveBeenLastCalledWith(false);
  });
  test('a first drag dismisses it at once', () => { const { hint, onChange } = make(); hint.start(); hint.dismiss(); expect(onChange).toHaveBeenLastCalledWith(false); });
  test('it never comes back', () => {
    for (const end of ['time', 'drag'] as const) {
      const kv = memory(), a = make(kv); a.hint.start(); if (end === 'time') vi.advanceTimersByTime(8000); else a.hint.dismiss();
      const b = make(kv); b.hint.start(); expect(b.onChange).not.toHaveBeenCalled();
    }
  });
  test('dragging before it ever showed also counts', () => { const kv = memory(); make(kv).hint.dismiss(); const b = make(kv); b.hint.start(); expect(b.onChange).not.toHaveBeenCalled(); });
  test('storage that throws is harmless', () => {
    const { hint, onChange } = make({ getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); } });
    hint.start(); vi.advanceTimersByTime(8000); expect(onChange.mock.calls).toEqual([[true], [false]]);
  });
});
