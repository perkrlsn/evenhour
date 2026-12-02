// When the moon tooltip is open. It shows on mouse hover, on keyboard focus, or when tapped/clicked open, and it can always
// be dismissed with Escape (WCAG 1.4.13): a dismissed tip stays closed until the pointer has left and returned, or focus has
// moved away and back. Leaving by pointer closes after a short delay so the pointer can cross onto the tip itself.

export interface TooltipOptions { closeDelayMs?: number; onChange: (open: boolean) => void }

export function createTooltip({ closeDelayMs = 150, onChange }: TooltipOptions) {
  let hovered = false, focused = false, pinned = false, dismissed = false, shown = false, timer: ReturnType<typeof setTimeout> | undefined;

  const wanted = (): boolean => (hovered || focused || pinned) && !dismissed;
  function emit(): void { const now = wanted(); if (now !== shown) { shown = now; onChange(now); } }
  function settle(): void { if (!hovered && !focused && !pinned) dismissed = false; } // a fresh visit may open it again

  return {
    isOpen: (): boolean => shown,
    hoverIn(): void { clearTimeout(timer); hovered = true; emit(); },
    hoverOut(): void { clearTimeout(timer); timer = setTimeout(() => { hovered = false; settle(); emit(); }, closeDelayMs); },
    focusIn(): void { focused = true; emit(); },
    focusOut(): void { focused = false; settle(); emit(); },
    /** A click or tap: opens it, or dismisses it when it is already showing (even if the pointer is still resting on it). */
    toggle(): void { if (wanted()) { pinned = false; dismissed = true; } else { pinned = true; dismissed = false; } emit(); },
    escape(): void { pinned = false; dismissed = true; emit(); },
    /** Tapping elsewhere. */
    closeAll(): void { clearTimeout(timer); hovered = false; focused = false; pinned = false; dismissed = false; emit(); }
  };
}
