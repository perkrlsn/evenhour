// A sideways swipe on the sea moves to another place.

/** 1 for a leftward swipe (the next place), -1 for a rightward one (the previous), 0 for anything shorter, steeper or vertical. */
export function isPlaceSwipe(dx: number, dy: number): -1 | 0 | 1 {
  if (Math.abs(dx) < 48 || Math.abs(dx) <= 1.5 * Math.abs(dy)) return 0;
  return dx < 0 ? 1 : -1;
}
