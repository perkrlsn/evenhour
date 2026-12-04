// The worker is registered as a classic script, so the build must not split anything out of it. It does as soon as the page
// and the worker import the same module, which makes sw.js start with an `import` and fail to load.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

function reachable(entry: string, seen = new Set<string>()): Set<string> {
  if (seen.has(entry) || !existsSync(fileURLToPath(entry))) return seen;
  seen.add(entry);
  for (const m of readFileSync(fileURLToPath(entry), 'utf8').matchAll(/^(?:import|export)\s+(?!type\b)[^'\n]*?from\s+'(\.[^']+\.ts)'|^import\s+'(\.[^']+\.ts)'/gm))
    reachable(new URL((m[1] ?? m[2])!, entry).href, seen);
  return seen;
}

describe('the service worker stays a single file', () => {
  test('it shares no module with the page', () => {
    const page = reachable(new URL('../main.ts', import.meta.url).href), worker = reachable(new URL('./sw.ts', import.meta.url).href);
    expect(page.size).toBeGreaterThan(10); expect(worker.size).toBeGreaterThan(1);
    expect([...worker].filter(m => page.has(m))).toEqual([]);
  });
});
