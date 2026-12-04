// A one-time note that the sky can be dragged. Gone after the first drag or a few seconds of being seen, for good.
import type { KV } from '../weather/cache.ts';

const KEY = 'daylight.scrubHint', TICK_MS = 1000;

export function createHint(deps: { kv: KV; visible(): boolean; onChange(shown: boolean): void; showMs?: number }): { start(): void; dismiss(): void } {
  let shown = false, seenMs = 0, timer: ReturnType<typeof setInterval> | undefined;
  const dismiss = (): void => {
    clearInterval(timer);
    try { deps.kv.setItem(KEY, '1'); } catch { /* private mode: it may show again next time */ }
    if (shown) { shown = false; deps.onChange(false); }
  };
  return {
    start() {
      try { if (deps.kv.getItem(KEY)) return; } catch { /* unreadable: show it */ }
      shown = true; deps.onChange(true);
      timer = setInterval(() => { if (deps.visible() && (seenMs += TICK_MS) >= (deps.showMs ?? 8000)) dismiss(); }, TICK_MS);
    },
    dismiss,
  };
}
