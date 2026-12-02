// Plain-language facts about the moon tonight: what the phase means, how lit it is, how old it is, and when the next
// full and new moon are (found by scanning the phase curve; no tables).
import { moonPhase } from './astro.ts';
import { phaseName } from './format.ts';

const SYNODIC_DAYS = 29.530588;
const DAY_MS = 86_400_000;

export type PhaseKind = 'full' | 'new';

/** The next moment (strictly after `from`) the moon is full or new. */
export function nextPhase(from: Date, kind: PhaseKind): Date {
  const target = kind === 'full' ? 0.5 : 0;
  const delta = (ms: number): number => { const d = moonPhase(new Date(ms)).fraction - target; return d - Math.round(d); }; // -0.5..0.5
  const step = 6 * 3_600_000, t0 = from.getTime();
  let prev = t0, prevD = delta(prev);
  for (let t = t0 + step; t <= t0 + 32 * DAY_MS; t += step) {
    const d = delta(t);
    if (prevD < 0 && d >= 0) { // the phase just passed the target (a wrap would go from +0.5 to -0.5 instead)
      let lo = prev, hi = t;
      for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (delta(mid) < 0) lo = mid; else hi = mid; }
      return new Date((lo + hi) / 2);
    }
    prev = t; prevD = d;
  }
  return new Date(t0 + SYNODIC_DAYS * DAY_MS); // unreachable in practice
}

const BLURBS: Record<string, string> = {
  'New moon': "The moon sits between Earth and the sun, so the side facing us is dark. It's practically invisible tonight.",
  'Waxing crescent': 'A thin sliver that grows a little each night. Look for it low in the west just after sunset.',
  'First quarter': 'Half of the moon is lit and getting fuller. It is usually high in the sky at sunset and sets around midnight.',
  'Waxing gibbous': 'More than half lit and growing toward the full moon. It is usually up in the afternoon and for much of the evening.',
  'Full moon': 'The whole face is lit. The moon usually rises as the sun sets and stays up all night.',
  'Waning gibbous': 'More than half lit, now shrinking after the full moon. It usually rises in the evening and stays up past midnight.',
  'Last quarter': 'Half of the moon is lit and shrinking toward the new moon. It usually rises around midnight and is up in the morning sky.',
  'Waning crescent': 'A thin sliver that shrinks each night. Look for it low in the east just before sunrise.'
};

export interface NextPhase { date: string; inDays: number }
export interface MoonInfo {
  name: string; blurb: string; litPercent: number; waxing: boolean; ageDays: number;
  next: { full: NextPhase; new: NextPhase };
}

function upcoming(from: Date, kind: PhaseKind, tz: string): NextPhase {
  const when = nextPhase(from, kind);
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, day: 'numeric', month: 'short' }).formatToParts(when);
  const day = parts.find(p => p.type === 'day')!.value, month = parts.find(p => p.type === 'month')!.value;
  return { date: `${day} ${month}`, inDays: Math.round((when.getTime() - from.getTime()) / DAY_MS) };
}

export function moonInfo(date: Date, tz: string): MoonInfo {
  const ph = moonPhase(date), name = phaseName(ph.fraction);
  return {
    name, blurb: BLURBS[name]!, litPercent: Math.round(ph.illumination * 100), waxing: ph.fraction < 0.5,
    ageDays: Math.round(ph.fraction * SYNODIC_DAYS * 10) / 10,
    next: { full: upcoming(date, 'full', tz), new: upcoming(date, 'new', tz) }
  };
}
