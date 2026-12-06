// Ambient mode shows each of your places in turn.

/** Time to move on to the next place? A minute on each, paused for five minutes after a touch. */
export function shouldCycle(s: { ambient: boolean; count: number; sinceSwitchMs: number; sinceTouchMs: number; hidden: boolean }): boolean {
  return s.ambient && s.count >= 2 && !s.hidden && s.sinceSwitchMs >= 60_000 && s.sinceTouchMs >= 300_000;
}
