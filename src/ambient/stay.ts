// What it takes to be left on: the screen kept awake, the cog shown on touch, and new versions picked up quietly.
interface Lock { release(): Promise<void>; addEventListener(type: 'release', fn: () => void): void }

/** Holds a screen wake lock while switched on. The browser drops it when the page is hidden: call refresh() on return. */
export function createWakeLock(deps: { request?: () => Promise<Lock>; visible(): boolean }): { set(on: boolean): void; refresh(): void } {
  let on = false, lock: Lock | null = null, asking = false;
  const acquire = (): void => {
    if (!on || lock || asking || !deps.request || !deps.visible()) return;
    asking = true;
    deps.request().then(got => {
      asking = false;
      if (!on) { void got.release().catch(() => undefined); return; }
      lock = got; got.addEventListener('release', () => { if (lock === got) lock = null; });
    }, () => { asking = false; }); // refused (low battery, no permission): the page works without it
  };
  return {
    set(next) { on = next; if (on) acquire(); else if (lock) { const old = lock; lock = null; void old.release().catch(() => undefined); } },
    refresh: acquire,
  };
}

export function createReveal(deps: { onChange(shown: boolean): void; ms?: number }): { poke(): void; clear(): void } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const clear = (): void => { clearTimeout(timer); deps.onChange(false); };
  return { poke() { clearTimeout(timer); deps.onChange(true); timer = setTimeout(clear, deps.ms ?? 5000); }, clear };
}

const MAIN = /\/assets\/main-[^/]*\.js$/;
// Its own few lines, not the worker's: a module shared with the service worker would be split out of sw.js and break it.
const scriptUrls = (html: string, pageUrl: string): string[] => [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/gi)].flatMap(m => {
  try { const u = new URL(m[1]!, pageUrl); return u.origin === new URL(pageUrl).origin ? [u.href] : []; } catch { return []; }
});
/** Does this HTML belong to another build than the running one? Anything that is not our page says no. */
export function isNewVersion(html: string, pageUrl: string, running: string[]): boolean {
  const theirs = scriptUrls(html, pageUrl).filter(u => MAIN.test(u));
  return theirs.length > 0 && running.some(u => MAIN.test(u)) && !theirs.some(u => running.includes(u));
}

export const mayReload = (s: { newer: boolean; idleMs: number; online: boolean; busy: boolean; windowFullscreen: boolean }): boolean =>
  s.newer && s.idleMs >= 600_000 && s.online && !s.busy && !s.windowFullscreen; // windowFullscreen: a browser tab we put in full screen, which a reload would drop
