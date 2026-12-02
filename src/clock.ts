// The current local time at a place (not the viewer's), and its UTC offset.
export interface Clock { time: string; date: string }

export function formatClock(date: Date, tz: string): Clock {
  const p: Record<string, string> = {};
  for (const x of new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date))
    p[x.type] = x.value;
  return { time: `${p.hour}:${p.minute}`, date: `${p.weekday} ${p.day} ${p.month}` };
}

/** "UTC+1", "UTC−5", "UTC+5:30", "UTC". */
export function utcOffset(date: Date, tz: string): string {
  const name = new Intl.DateTimeFormat('en', { timeZone: tz, timeZoneName: 'longOffset' }).formatToParts(date).find(x => x.type === 'timeZoneName')?.value ?? 'GMT';
  const m = /GMT([+−-])(\d\d):(\d\d)/.exec(name);
  if (!m || (parseInt(m[2]!, 10) === 0 && m[3] === '00')) return 'UTC';
  return `UTC${m[1] === '+' ? '+' : '−'}${parseInt(m[2]!, 10)}${m[3] === '00' ? '' : ':' + m[3]}`;
}
