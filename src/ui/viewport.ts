// Keeping the on-screen keyboard from squeezing the scene.

/**
 * Should the canvas be refitted for this resize? A width change always is (rotation, a resized window). A height-only change while a
 * field has focus is the keyboard opening or closing, which must cover the scene and not shrink it, so it is ignored.
 */
export function shouldRefit(prev: { w: number; h: number }, next: { w: number; h: number }, editing: boolean): boolean {
  if (next.w !== prev.w) return true;
  return next.h !== prev.h && !editing;
}

/** How tall the suggestion list may be so that it ends above the keyboard: from `listTop` to the bottom of the visible area, minus a margin. */
export function listMaxHeight(visual: { height: number; offsetTop: number }, listTop: number, cap = 288, margin = 8): number {
  const room = visual.height + visual.offsetTop - listTop - margin;
  return Number.isFinite(room) ? Math.max(96, Math.min(cap, Math.floor(room))) : cap;
}

/**
 * The height the scene should cover. `probe` is the measured height of the page (100% normally, the large viewport in an installed app);
 * an installed iOS app can report a window shorter than the screen, which would leave a blank strip at the bottom.
 */
export function fullHeight(probe: number, inner: number): number { return Number.isFinite(probe) && probe > inner ? probe : inner; }

/**
 * The page's root background. iOS paints the areas outside the page (under the status bar, under the home indicator) with the root
 * background colour, but only when it is one solid colour; a gradient makes it fall back to white or grey. So: a plain hex colour.
 */
export function pageBackground(seaBottom: string): string { return typeof seaBottom === 'string' && /^#[0-9a-f]{6}$/i.test(seaBottom) ? seaBottom : '#1b2250'; }
