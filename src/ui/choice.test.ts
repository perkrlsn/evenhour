import { expect, test } from 'vitest';
import { createChoiceGate } from './choice.ts';

test('only the latest choice is current', () => {
  const gate = createChoiceGate();
  const a = gate.begin(), b = gate.begin();
  expect(gate.isCurrent(a)).toBe(false); expect(gate.isCurrent(b)).toBe(true);
});
test('an automatic request started earlier is superseded by a later user choice', () => {
  const gate = createChoiceGate();
  const auto = gate.snapshot(); gate.begin(); // user picks a city while the permission prompt is open
  expect(gate.isUnchanged(auto)).toBe(false);
});
test('an automatic request is applied when the user chose nothing in between', () => {
  const gate = createChoiceGate(); expect(gate.isUnchanged(gate.snapshot())).toBe(true);
});
