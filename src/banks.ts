// Heights of the two cloud banks along the horizon, as a function of the sky's height (`hy`) and cloud cover (0 clear, 1 overcast).
// They are deliberately low in fair weather: tall banks hid most of the setting sun. Cover is what weather will drive later.
export interface BankSpec { base: number; amp: number }

export function bankLevels(hy: number, cover: number): { far: BankSpec; near: BankSpec } {
  return {
    far: { base: hy * (0.04 + 0.06 * cover), amp: hy * (0.05 + 0.08 * cover) },   // behind the sun and moon
    near: { base: hy * (0.025 + 0.05 * cover), amp: hy * (0.03 + 0.06 * cover) }  // in front of them, lower still
  };
}

/** The tallest a bank can get. */
export const maxHeight = (b: BankSpec): number => b.base + b.amp;

/** How opaque the near bank (the one in front of the sun and moon) is: thin haze in fair weather so a setting sun glows through it, nearly solid in overcast. */
export function nearBankAlpha(cover: number): number {
  const c = Math.max(0, Math.min(1, cover));
  return 0.38 + 0.5 * c;
}

/** The cover that drives the banks. Capped low: overcast weather shows in the dimmed sun and moon and the extra streak clouds, not in tall haze that hides the sunset. */
export const bankCover = (cover: number): number => (Number.isFinite(cover) ? Math.max(0, Math.min(0.3, cover)) : 0);
