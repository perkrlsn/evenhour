import { describe, expect, test } from 'vitest';
import type { KV } from './cache.ts';
import { loadPrefs, savePrefs } from './prefs.ts';

const memory = (init: Record<string, string> = {}): KV => { const d = { ...init }; return { getItem: k => d[k] ?? null, setItem: (k, v) => { d[k] = v; } }; };

describe('weather preferences', () => {
  test('a unit saved by the old default (never picked by the person) is ignored, so a wrong Fahrenheit does not stick', () => {
    const kv = memory({ 'daylight.weather.prefs': '{"enabled":true,"unit":"F"}' });
    expect(loadPrefs(kv, 'en-US', 'Europe/Stockholm')).toEqual({ enabled: true, unit: 'C' });
  });
  test('switching weather off does not freeze the default unit as if it had been chosen', () => {
    const kv = memory(); savePrefs(kv, { ...loadPrefs(kv, 'en-US', 'America/Chicago'), enabled: false });
    expect(loadPrefs(kv, 'en-US', 'Europe/Stockholm')).toEqual({ enabled: false, unit: 'C' });
  });
  test('a unit the person picked stays, wherever they are', () => {
    const kv = memory(); savePrefs(kv, { enabled: true, unit: 'F', unitChosen: true });
    expect(loadPrefs(kv, 'sv-SE', 'Europe/Stockholm')).toEqual({ enabled: true, unit: 'F', unitChosen: true });
  });
  test('an English (US) browser in Sweden defaults to Celsius', () => { expect(loadPrefs(memory(), 'en-US', 'Europe/Stockholm')).toEqual({ enabled: true, unit: 'C' }); });
  test('default on, with the unit from the locale', () => {
    expect(loadPrefs(memory(), 'en-US', 'America/Chicago')).toEqual({ enabled: true, unit: 'F' });
    expect(loadPrefs(memory(), 'sv-SE', 'Europe/Stockholm')).toEqual({ enabled: true, unit: 'C' });
  });
  test('saved choices win over the locale', () => {
    const kv = memory(); savePrefs(kv, { enabled: false, unit: 'C', unitChosen: true });
    expect(loadPrefs(kv, 'en-US', 'America/Chicago')).toEqual({ enabled: false, unit: 'C', unitChosen: true });
  });
  test('a partly saved or corrupt value falls back to defaults field by field', () => {
    expect(loadPrefs(memory({ 'daylight.weather.prefs': '{"enabled":false}' }), 'sv-SE', 'Europe/Stockholm')).toEqual({ enabled: false, unit: 'C' });
    expect(loadPrefs(memory({ 'daylight.weather.prefs': '{"unit":"K","enabled":"yes"}' }), 'en-US', 'America/Chicago')).toEqual({ enabled: true, unit: 'F' });
    for (const bad of ['nope', 'null', '[]', '5']) expect(loadPrefs(memory({ 'daylight.weather.prefs': bad }), 'sv-SE', 'Europe/Stockholm')).toEqual({ enabled: true, unit: 'C' });
  });
  test('a failing storage does not throw', () => {
    expect(() => savePrefs({ getItem: () => null, setItem: () => { throw new Error('quota'); } }, { enabled: true, unit: 'C' })).not.toThrow();
  });
});
