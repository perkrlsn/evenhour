import { describe, expect, test } from 'vitest';
import type { KV } from './weather/cache.ts';
import { MAX_PLACES, addPlace, findPlace, loadPlaces, placeLine, removePlace, savePlaces, selectPlace, setHere, stepPlace } from './places.ts';
import type { NamedPlace, Places } from './places.ts';

const memory = (init: Record<string, string> = {}): KV & { data: Record<string, string> } => { const data = { ...init }; return { data, getItem: k => data[k] ?? null, setItem: (k, v) => { data[k] = v; } }; };
const P = (label: string, name?: string): NamedPlace => ({ lat: 59.3, lon: 18.1, tz: 'Europe/Stockholm', label, ...(name === undefined ? {} : { name }) });
const of = (...labels: string[]): Places => ({ list: labels.map(l => P(l)), current: 0 });
const labels = (p: Places): string[] => p.list.map(x => x.label);

describe('placeLine', () => {
  test('a name goes before the city; no name, or a blank one, shows the label', () => {
    expect(placeLine(P('Sapporo, Japan', 'Mum'))).toBe('Mum · Sapporo'); expect(placeLine(P('Sapporo, Japan'))).toBe('Sapporo, Japan');
    expect(placeLine(P('Sapporo, Japan', '  '))).toBe('Sapporo, Japan'); expect(placeLine(P('Stockholm', 'Home'))).toBe('Home · Stockholm');
  });
});

describe('loadPlaces', () => {
  test('reads what was saved', () => {
    const kv = memory(), p: Places = { list: [P('A'), P('B', 'Bee')], current: 1 }; savePlaces(kv, p);
    expect(loadPlaces(kv)).toEqual(p);
  });
  test('an older single saved place becomes the first', () => {
    expect(loadPlaces(memory({ 'daylight.loc': JSON.stringify(P('Old, Place')) }))).toEqual({ list: [P('Old, Place')], current: 0 });
  });
  test('nothing stored gives null', () => { expect(loadPlaces(memory())).toBeNull(); });
  test('broken storage never throws; broken entries are dropped and current is kept in range', () => {
    for (const bad of ['nope', 'null', '[]', '5', '{"list":3}', '{"list":[{"lat":"x"}]}', '{"list":[]}']) expect(loadPlaces(memory({ 'daylight.places': bad })), bad).toBeNull();
    const mixed = loadPlaces(memory({ 'daylight.places': JSON.stringify({ list: [P('A'), { lat: 999, lon: 0, tz: 'x', label: 'bad' }, P('C')], current: 9 }) }))!;
    expect(labels(mixed)).toEqual(['A', 'C']); expect(mixed.current).toBe(1);
    for (const current of [-3, 'x', null, 1.5]) expect(loadPlaces(memory({ 'daylight.places': JSON.stringify({ list: [P('A'), P('B')], current }) }))!.current).toBeGreaterThanOrEqual(0);
  });
  test('stored places beat an older saved one, and unusable ones fall back to it', () => {
    const loc = JSON.stringify(P('Old'));
    expect(labels(loadPlaces(memory({ 'daylight.places': JSON.stringify(of('New')), 'daylight.loc': loc }))!)).toEqual(['New']);
    expect(labels(loadPlaces(memory({ 'daylight.places': 'nope', 'daylight.loc': loc }))!)).toEqual(['Old']);
  });
  test('names are trimmed and cut to 24 characters', () => {
    const p = loadPlaces(memory({ 'daylight.places': JSON.stringify({ list: [P('A', '  ' + 'x'.repeat(40) + ' ')], current: 0 }) }))!;
    expect(p.list[0]!.name).toBe('x'.repeat(24));
  });
});

describe('changing the list', () => {
  test('adding makes the new place current and stops at the limit', () => {
    let p = of('A'); p = addPlace(p, P('B', ' Bee ')); expect(labels(p)).toEqual(['A', 'B']); expect(p.current).toBe(1); expect(p.list[1]!.name).toBe('Bee');
    for (let i = 0; i < 10; i++) p = addPlace(p, P('X' + i)); expect(p.list).toHaveLength(MAX_PLACES);
    expect(addPlace(p, P('more'))).toBe(p);
  });
  test('removing keeps the same place current, or moves to a neighbour, and never removes the last', () => {
    const p = { ...of('A', 'B', 'C', 'D'), current: 2 };
    expect(removePlace(p, 0)).toMatchObject({ current: 1 }); expect(labels(removePlace(p, 0))[1]).toBe('C');
    expect(removePlace(p, 3).current).toBe(2); expect(labels(removePlace(p, 2))).toEqual(['A', 'B', 'D']); expect(removePlace(p, 2).current).toBe(2);
    expect(removePlace({ ...p, current: 3 }, 3).current).toBe(2);
    expect(removePlace(of('A'), 0)).toEqual(of('A')); expect(removePlace(p, 9)).toBe(p); expect(removePlace(p, -1)).toBe(p);
  });
  test('stepping wraps both ways and stays put with one place', () => {
    const p = of('A', 'B', 'C'); expect(stepPlace(p, -1).current).toBe(2); expect(stepPlace({ ...p, current: 2 }, 1).current).toBe(0);
    expect(stepPlace(of('A'), 1).current).toBe(0); expect(selectPlace(p, 2).current).toBe(2); expect(selectPlace(p, 7)).toBe(p);
  });
  test('a place already in the list is found, even if the coordinates differ a little', () => {
    const p = of('A', 'B'); expect(findPlace(p, { ...P('x'), lat: 59.32, lon: 18.12 })).toBe(0); expect(findPlace(p, { ...P('x'), lat: 51.5, lon: -0.1 })).toBe(-1);
  });
  test('the "here" place is updated by geolocation, never duplicated, and keeps its name', () => {
    const here = (lat: number): NamedPlace => ({ lat, lon: 10, tz: 'Europe/Stockholm', label: 'Your location', here: true });
    let p = addPlace(of('A'), here(50)); expect(p.list).toHaveLength(2);
    const moved = setHere({ ...p, list: [p.list[0]!, { ...p.list[1]!, name: 'Me' }], current: 0 }, here(55));
    expect(moved.list).toHaveLength(2); expect(moved.list[1]).toMatchObject({ lat: 55, here: true, name: 'Me' }); expect(moved.current).toBe(1);
    p = setHere(of('A'), here(50)); expect(p.list).toHaveLength(2); expect(p.current).toBe(1);
  });
  test('geolocation at a place already in the list selects it; at the limit with no here place nothing changes', () => {
    const near: NamedPlace = { lat: 59.31, lon: 18.08, tz: 'Europe/Stockholm', label: 'Your location', here: true };
    expect(setHere({ ...of('A', 'B'), current: 1 }, near).current).toBe(0);
    const full: Places = { list: Array.from({ length: MAX_PLACES }, (_, i) => ({ ...P('X' + i), lat: i * 10 })), current: 0 };
    expect(setHere(full, { ...near, lat: 5, lon: 100 })).toBe(full);
  });
  test('the "here" mark survives saving and loading, and nothing else is let through', () => {
    const kv = memory(); savePlaces(kv, { list: [{ ...P('A'), here: true }], current: 0 }); expect(loadPlaces(kv)!.list[0]!.here).toBe(true);
    expect(loadPlaces(memory({ 'daylight.places': JSON.stringify({ list: [{ ...P('A'), here: 'yes', extra: 1 }], current: 0 }) }))!.list[0]).toEqual(P('A'));
  });
});
