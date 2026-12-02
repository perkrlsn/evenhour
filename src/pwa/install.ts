// Install hints for the settings panel: iOS has no install button, so Safari visitors get a line of instructions; browsers that
// offer an install prompt (Chrome, Edge, Android) get a button.
export interface IosEnv { userAgent: string; platform: string; maxTouchPoints: number; standalone: boolean | undefined }

/** True only in iOS or iPadOS Safari, not yet installed. Other iOS browsers cannot add to the Home Screen the same way. */
export function showIosHint(env: IosEnv): boolean {
  if (env.standalone === true) return false;
  if (/CriOS|FxiOS|EdgiOS|OPiOS/.test(env.userAgent)) return false;
  const iphoneOrIpad = /iPhone|iPad|iPod/.test(env.userAgent), ipadAsMac = env.platform === 'MacIntel' && env.maxTouchPoints > 1; // iPadOS pretends to be a Mac
  return (iphoneOrIpad || ipadAsMac) && /Safari/.test(env.userAgent);
}

type PromptEvent = Event & { prompt(): Promise<void>; userChoice?: Promise<{ outcome: 'accepted' | 'dismissed' }> };

export function createInstallPrompt(): { capture(e: Event): void; available(): boolean; prompt(): Promise<'accepted' | 'dismissed' | 'unavailable'>; installed(): void } {
  let held: PromptEvent | null = null;
  return {
    capture(e) { e.preventDefault(); held = e as PromptEvent; }, // keep the browser's own mini-bar away: we show our own button
    available: () => held !== null,
    async prompt() {
      const e = held; if (!e) return 'unavailable';
      held = null; // a prompt event can be used only once
      await e.prompt();
      return (await e.userChoice)?.outcome ?? 'dismissed';
    },
    installed() { held = null; },
  };
}
