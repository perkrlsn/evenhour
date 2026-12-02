import { describe, expect, test, vi } from 'vitest';
import { createInstallPrompt, showIosHint } from './install.ts';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
const IPAD_AS_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15';

describe('showIosHint', () => {
  test('iPhone Safari that is not installed: show it', () => { expect(showIosHint({ userAgent: IPHONE, platform: 'iPhone', maxTouchPoints: 5, standalone: false })).toBe(true); });
  test('already installed (standalone): hide it', () => { expect(showIosHint({ userAgent: IPHONE, platform: 'iPhone', maxTouchPoints: 5, standalone: true })).toBe(false); });
  test('Chrome, Firefox and Edge on iOS: hide it', () => {
    for (const tag of ['CriOS/123.0', 'FxiOS/124.0', 'EdgiOS/123.0']) expect(showIosHint({ userAgent: IPHONE + ' ' + tag, platform: 'iPhone', maxTouchPoints: 5, standalone: false })).toBe(false);
  });
  test('an iPad that reports itself as a Mac counts, a real Mac does not', () => {
    expect(showIosHint({ userAgent: IPAD_AS_MAC, platform: 'MacIntel', maxTouchPoints: 5, standalone: false })).toBe(true);
    expect(showIosHint({ userAgent: IPAD_AS_MAC, platform: 'MacIntel', maxTouchPoints: 0, standalone: undefined })).toBe(false);
  });
  test('Android and desktop: hide it', () => {
    expect(showIosHint({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/123.0 Mobile Safari/537.36', platform: 'Linux armv8l', maxTouchPoints: 5, standalone: undefined })).toBe(false);
  });
});

describe('createInstallPrompt', () => {
  const fake = (outcome: 'accepted' | 'dismissed') => { const prompt = vi.fn(async () => {}); return { prompt, userChoice: Promise.resolve({ outcome }), preventDefault: vi.fn() } as unknown as Event & { prompt: () => Promise<void> }; };
  test('nothing to offer until the browser offers it', async () => { const p = createInstallPrompt(); expect(p.available()).toBe(false); expect(await p.prompt()).toBe('unavailable'); });
  test('captures the event, keeps the browser from showing its own bar, and prompts once', async () => {
    const p = createInstallPrompt(), e = fake('accepted'); p.capture(e);
    expect(p.available()).toBe(true); expect((e as unknown as { preventDefault: () => void }).preventDefault).toHaveBeenCalled();
    expect(await p.prompt()).toBe('accepted'); expect((e as unknown as { prompt: () => void }).prompt).toHaveBeenCalledTimes(1); expect(p.available()).toBe(false); expect(await p.prompt()).toBe('unavailable');
  });
  test('a dismissed prompt is reported as dismissed', async () => { const p = createInstallPrompt(); p.capture(fake('dismissed')); expect(await p.prompt()).toBe('dismissed'); });
  test('installed() clears it', () => { const p = createInstallPrompt(); p.capture(fake('accepted')); p.installed(); expect(p.available()).toBe(false); });
});
