// DEMO DRIVER — the seam between the tutorial's demonstration runner
// and the ONE battle scene that can perform (owner ruling, Nov 11 2026:
// inside the tutorial Vaskar SHOWS first — he opens the boxes, clicks
// the things, moves a squad — then the player does it).
//
// The battle scene's order judge (issueOrder) is local to BattleScene:
// there is no global order door to call, by design. So while a GUIDED
// scene is mounted, BattleScene registers this driver — its own real
// selection setter and its own issueOrder, reached through a ref — and
// unregisters on unmount. The runner (GuidedBattle) performs through
// the driver; any other surface, and any unmounted moment, simply has
// no driver, and a demonstration honestly degrades to highlight-only.
//
// THE WAKE SEAM: demoMove passes through issueOrder with the demo flag,
// so the move is judged by the exact doctrine the player's taps face —
// but its log entry is kind "demo", which isWakeOrder excludes and the
// tutorial observer ignores. The drill therefore still wakes only on
// the PLAYER's first accepted order, and the demo squad's move can
// never satisfy the player's own move step. The driver exists only in
// the training scene: BattleScene registers it solely when
// scene.guided is set, so no live battle can ever be driven by it.

export interface TutDemoDriver {
  /** The live squad id carrying this maneuver vector (MAIN, FLANK_LEFT…)
   *  on the attacker's side, or null if there is none on the field. */
  squadIdForVector(vector: string): string | null;
  /** World-fraction centroid of a squad's living units. */
  squadCentroid(squadId: string): { x: number; y: number } | null;
  /** Select a squad through the scene's own selection setter (the same
   *  store the tap layer writes). */
  selectSquad(squadId: string): void;
  /** Issue a demonstration move through the scene's real judge door.
   *  Returns the judge's verdict: true = accepted and moving. */
  demoMove(squadId: string, dest: { x: number; y: number }): boolean;
  /** Speak a line through the scene's real comms door (Nov 19 2026) —
   *  the same dispatch a player's own typed line takes: comms router,
   *  battle lane, the judge, receipts and all. With `asAdjutant`, the
   *  line is first posted as the adjutant's own comms bubble — the
   *  comms lesson's demonstration, where the tutor gives the order in
   *  his voice and a squad answers in theirs. The player's tap
   *  fallback in the same lesson uses the same door without the
   *  bubble: the order is then the player's own, logged as such. */
  voiceOrder(text: string, asAdjutant?: boolean): void;
}

let driver: TutDemoDriver | null = null;

export function registerTutDemoDriver(next: TutDemoDriver | null): void {
  driver = next;
}

/** The registered driver, or null — no guided scene mounted, no
 *  performance possible; the caller degrades to pointing. */
export function tutDemoDriver(): TutDemoDriver | null {
  return driver;
}
