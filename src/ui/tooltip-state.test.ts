import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createTooltip } from './tooltip-state.ts';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });
const make = () => { const calls: boolean[] = []; const tip = createTooltip({ closeDelayMs: 150, onChange: o => calls.push(o) }); return { tip, calls }; };

describe('hover', () => {
  test('opens on hover and closes shortly after the pointer leaves (so it can cross onto the tip itself)', () => {
    const { tip } = make(); tip.hoverIn(); expect(tip.isOpen()).toBe(true);
    tip.hoverOut(); vi.advanceTimersByTime(100); expect(tip.isOpen()).toBe(true);
    vi.advanceTimersByTime(60); expect(tip.isOpen()).toBe(false);
  });
  test('coming back within the delay keeps it open', () => {
    const { tip } = make(); tip.hoverIn(); tip.hoverOut(); vi.advanceTimersByTime(100); tip.hoverIn(); vi.advanceTimersByTime(500); expect(tip.isOpen()).toBe(true);
  });
});

describe('dismissing with Escape (WCAG 1.4.13)', () => {
  test('Escape closes a hovered tip and it stays closed until the pointer leaves and returns', () => {
    const { tip } = make(); tip.hoverIn(); tip.escape(); expect(tip.isOpen()).toBe(false);
    tip.hoverIn(); expect(tip.isOpen()).toBe(false);          // still resting on it: stays dismissed
    tip.hoverOut(); vi.advanceTimersByTime(200); tip.hoverIn(); expect(tip.isOpen()).toBe(true); // a fresh visit opens it again
  });
  test('Escape closes a keyboard-focused tip; blurring and focusing again opens it', () => {
    const { tip } = make(); tip.focusIn(); expect(tip.isOpen()).toBe(true); tip.escape(); expect(tip.isOpen()).toBe(false);
    tip.focusOut(); tip.focusIn(); expect(tip.isOpen()).toBe(true);
  });
  test('Escape also closes a tip opened by a tap', () => { const { tip } = make(); tip.toggle(); expect(tip.isOpen()).toBe(true); tip.escape(); expect(tip.isOpen()).toBe(false); });
});

describe('click / tap toggle', () => {
  test('a tap opens it, and a second tap closes it', () => { const { tip } = make(); tip.toggle(); expect(tip.isOpen()).toBe(true); tip.toggle(); expect(tip.isOpen()).toBe(false); });
  test('a tap-opened tip stays open when the pointer is elsewhere, until tapping outside', () => {
    const { tip } = make(); tip.toggle(); tip.hoverOut(); vi.advanceTimersByTime(500); expect(tip.isOpen()).toBe(true);
    tip.closeAll(); expect(tip.isOpen()).toBe(false);
  });
  test('clicking while hovering closes it (the click is a dismissal), and it reopens on the next visit', () => {
    const { tip } = make(); tip.hoverIn(); expect(tip.isOpen()).toBe(true); tip.toggle(); expect(tip.isOpen()).toBe(false);
    tip.hoverOut(); vi.advanceTimersByTime(200); tip.hoverIn(); expect(tip.isOpen()).toBe(true);
  });
});

describe('state reporting', () => {
  test('onChange fires only when the open state actually changes', () => {
    const { tip, calls } = make(); tip.hoverIn(); tip.focusIn(); tip.hoverOut(); vi.advanceTimersByTime(300); tip.focusOut(); expect(calls).toEqual([true, false]);
  });
  test('open while either hovered or focused', () => {
    const { tip } = make(); tip.focusIn(); tip.hoverIn(); tip.hoverOut(); vi.advanceTimersByTime(300); expect(tip.isOpen()).toBe(true); tip.focusOut(); expect(tip.isOpen()).toBe(false);
  });
});
