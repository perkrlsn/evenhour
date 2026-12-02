import { describe, expect, test, vi } from 'vitest';
import { registerServiceWorker } from './register.ts';

describe('registerServiceWorker', () => {
  test('does nothing in development', async () => {
    const register = vi.fn(async () => ({})); expect(await registerServiceWorker({ prod: false, nav: { serviceWorker: { register } } })).toBe(false); expect(register).not.toHaveBeenCalled();
  });
  test('does nothing where service workers do not exist', async () => { expect(await registerServiceWorker({ prod: true, nav: {} })).toBe(false); });
  test('registers ./sw.js with scope ./ in production', async () => {
    const register = vi.fn(async () => ({})); expect(await registerServiceWorker({ prod: true, nav: { serviceWorker: { register } } })).toBe(true);
    expect(register).toHaveBeenCalledWith('./sw.js', { scope: './' });
  });
  test('a failed registration is not an error for the page', async () => {
    expect(await registerServiceWorker({ prod: true, nav: { serviceWorker: { register: async () => { throw new Error('blocked'); } } } })).toBe(false);
  });
});
