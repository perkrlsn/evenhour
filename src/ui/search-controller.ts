// Debounces typing, and makes sure only the newest search may report: older, cancelled or aborted ones stay silent.
export interface SearchDeps<T> {
  search(text: string, signal: AbortSignal): Promise<T[]>;
  onResults(items: T[], text: string): void;
  onNone(text: string): void;
  onError(): void;
  delayMs?: number;
}

const isAbort = (e: unknown): boolean => e instanceof DOMException && e.name === 'AbortError';

export function createSearchController<T>(deps: SearchDeps<T>) {
  let timer: ReturnType<typeof setTimeout> | undefined, seq = 0, controller: AbortController | null = null;

  /** Drop any pending or in-flight search: nothing will be reported for it. */
  function cancel(): void { clearTimeout(timer); timer = undefined; controller?.abort(); controller = null; seq++; }

  function input(text: string): void {
    cancel();
    const mine = seq;
    timer = setTimeout(async () => {
      const ctl = controller = new AbortController();
      try {
        const items = await deps.search(text, ctl.signal);
        if (mine !== seq) return;
        if (items.length) deps.onResults(items, text); else deps.onNone(text);
      } catch (e) {
        if (mine !== seq || isAbort(e)) return;
        deps.onError();
      }
    }, deps.delayMs ?? 120);
  }

  return { input, cancel };
}
