// FORMATION CALL-IN (Hans, Nov 24 2026): the field comms carry a
// PULL UP FORMATIONS command. The battle scene owns no game state —
// play.tsx (which holds the state) feeds this store the player's
// formations and subscribes for call requests, exactly the
// globe-focus-store pattern (one shared door, no prop drilling
// through the scene). The list reads the records' true marks: the
// distinct name (Amendment 3's discipline), the leader, the
// composition, the lock, and the fill ledger (NEED/HAVE/SHORT).
//
// THE HONEST GAP (named in the click-truth checkpoint): no engine
// verb summons a standby formation's embarked troops into a RUNNING
// battle — battles take reinforcements only as roster commits, and a
// formation's bodies are not in the roster. So a CALL here is a
// request play.tsx answers on the comms rail with the truth: the
// formation stands ready, and formations enter a fight at the
// deploy. The surface never fakes a landing.

export interface CallInFormation {
  id: string;
  name: string;
  heroName: string;
  status: string;
  locked: boolean;
  /** Composition read: "3 Reaver · 2 Bulwark" — empty = nothing aboard. */
  composition: string;
  /** Shortage read: "SHORT 2 Reaver" — empty = filled to her design. */
  shortages: string;
}

type Listener = (f: CallInFormation) => void;

let list: CallInFormation[] = [];
const listeners = new Set<Listener>();

/** play.tsx feeds the current list whenever state changes. */
export function feedCallInFormations(next: CallInFormation[]): void {
  list = next;
}

export function callInFormations(): CallInFormation[] {
  return list;
}

/** The scene's CALL stone emits here; play.tsx answers on the rail. */
export function requestFormationCallIn(f: CallInFormation): void {
  for (const l of listeners) l(f);
}

export function subscribeFormationCallIn(l: Listener): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
