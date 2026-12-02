export interface RegisterDeps { prod: boolean; nav: { serviceWorker?: { register(url: string, opts: { scope: string }): Promise<unknown> } } }

/** Registers the service worker (production only). A failure is never the page's problem. Resolves to whether it registered. */
export async function registerServiceWorker({ prod, nav }: RegisterDeps): Promise<boolean> {
  if (!prod || !nav.serviceWorker) return false;
  try { await nav.serviceWorker.register('./sw.js', { scope: './' }); return true; } catch { return false; }
}
