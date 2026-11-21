// hero-pack.ts — THE HERO'S PACK (owner, Nov 20 2026).
//
// "I need to be carrying supplies in my backpack in order to
// shoot my gun — that's just all there is to it." The hero's
// personal gun eats from the pack: one round fired, one supply
// gone. No supplies in the pack, the gun does not shoot — the
// fire button stands anyway and its press speaks the gate
// (Button Law), with the load door one tap away in the Command
// panel.
//
// The ledger is two pockets of one truth: the colony's home
// stores (the ground session's mirror of the host's supplies
// count — every GroundView host passes it) and what the hero
// has loaded onto his own back. Loading moves stores → pack
// (the same load pattern the supply ships use); firing moves
// pack → gone. The mirror settles home with the fight's other
// reports — this module is the gun-rule layer, pure and
// testable: no DOM, no server, no invented numbers.

export interface HeroPack {
  /** Home stores as this ground session holds them. */
  stores: number;
  /** Supplies on the hero's back — the gun's only feed. */
  pack: number;
}

export function createHeroPack(stores: number): HeroPack {
  return { stores: Math.max(0, Math.floor(stores)), pack: 0 };
}

/** Move up to `amount` supplies from stores into the pack;
 *  returns what actually moved (never more than stores hold).
 *  Pass Infinity for "all of it" (the load door's ALL chip). */
export function loadPack(pack: HeroPack, amount: number): number {
  const want = Math.floor(amount);
  const moved = Math.max(0, Math.min(want, pack.stores));
  pack.stores -= moved;
  pack.pack += moved;
  return moved;
}

/** One round leaves the pack. False — and nothing moves —
 *  when the pack is empty: the gun does not shoot. */
export function debitPack(pack: HeroPack): boolean {
  if (pack.pack < 1) return false;
  pack.pack -= 1;
  return true;
}
