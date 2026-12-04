import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createReveal, createWakeLock, isNewVersion, mayReload } from './stay.ts';

const tick = () => new Promise(r => setTimeout(r, 0));
function fakeLock() {
  let released: () => void = () => {};
  const lock = { release: vi.fn(async () => { released(); }), addEventListener: (_: 'release', fn: () => void) => { released = fn; } };
  return { lock, drop: () => released(), request: vi.fn(async () => lock) };
}

describe('keeping the screen awake', () => {
  test('asks once, asks again only after the lock was lost and the page is visible, and lets go', async () => {
    const f = fakeLock(); let visible = true; const w = createWakeLock({ request: f.request, visible: () => visible });
    w.set(true); await tick(); w.refresh(); await tick(); expect(f.request).toHaveBeenCalledTimes(1);
    f.drop(); visible = false; w.refresh(); await tick(); expect(f.request).toHaveBeenCalledTimes(1);
    visible = true; w.refresh(); await tick(); expect(f.request).toHaveBeenCalledTimes(2);
    w.set(false); expect(f.lock.release).toHaveBeenCalled(); w.refresh(); await tick(); expect(f.request).toHaveBeenCalledTimes(2);
  });
  test('a lock that arrives after switching off is released at once', async () => {
    const f = fakeLock(), w = createWakeLock({ request: f.request, visible: () => true });
    w.set(true); w.set(false); await tick(); expect(f.lock.release).toHaveBeenCalled();
  });
  test('unsupported or refused is harmless', async () => {
    const none = createWakeLock({ visible: () => true }); none.set(true); none.refresh(); none.set(false);
    const refused = vi.fn(async () => { throw new Error('NotAllowedError'); }), w = createWakeLock({ request: refused, visible: () => true });
    w.set(true); await tick(); w.refresh(); await tick(); expect(refused).toHaveBeenCalledTimes(2);
  });
});

describe('showing the cog', () => {
  beforeEach(() => vi.useFakeTimers()); afterEach(() => vi.useRealTimers());
  test('for five seconds after the last touch', () => {
    const onChange = vi.fn(), r = createReveal({ onChange });
    r.poke(); expect(onChange).toHaveBeenLastCalledWith(true);
    vi.advanceTimersByTime(4000); r.poke(); vi.advanceTimersByTime(4000); expect(onChange).toHaveBeenLastCalledWith(true);
    vi.advanceTimersByTime(1000); expect(onChange).toHaveBeenLastCalledWith(false);
  });
});

describe('new versions', () => {
  const page = 'https://x.test/evenhour/index.html', running = ['https://x.test/evenhour/assets/main-AAA.js'];
  const html = (name: string) => `<!doctype html><script type="module" crossorigin src="./assets/main-${name}.js"></script>`;
  test('only a different build counts', () => { expect(isNewVersion(html('AAA'), page, running)).toBe(false); expect(isNewVersion(html('BBB'), page, running)).toBe(true); });
  test('an error page or captive portal is not a new version', () => {
    for (const bad of ['', '<html>Log in to the hotel wifi</html>', '<script src="https://portal.test/assets/main-Z.js"></script>']) expect(isNewVersion(bad, page, running)).toBe(false);
    expect(isNewVersion(html('BBB'), page, ['https://x.test/src/main.ts'])).toBe(false); // the dev server
  });
  test('reload only when untouched, online and not in use', () => {
    const ok = { newer: true, idleMs: 600_000, online: true, busy: false, windowFullscreen: false };
    expect(mayReload(ok)).toBe(true);
    for (const o of [{ newer: false }, { idleMs: 599_999 }, { online: false }, { busy: true }, { windowFullscreen: true }]) // a reload would drop full screen, and only a tap can get it back
      expect(mayReload({ ...ok, ...o })).toBe(false);
  });
});
