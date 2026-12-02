// Arbitrates between things that can set the location at different times: the user's picks always beat a slower
// automatic request (browser geolocation), and among picks the latest one wins.
export function createChoiceGate() {
  let version = 0;
  return {
    /** Call when the user starts a choice; only the returned token's completion should be applied. */
    begin: (): number => ++version,
    isCurrent: (token: number): boolean => token === version,
    /** For an automatic request: remember the state when it started... */
    snapshot: (): number => version,
    /** ...and apply its result only if the user has not chosen anything since. */
    isUnchanged: (snapshot: number): boolean => snapshot === version
  };
}
