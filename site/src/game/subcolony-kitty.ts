// THE KITTY — a sub colony's own supply pool (owner, Nov 4 2026).
//
// Hans: "just roll in that one thousand supplies a day that you are
// supplying that sub colony with — rolls into the turrets. We'll just
// itemize that in as basically a kitty, and that kitty holds the
// supplies that runs the turrets." And, same sitting: "The Kitty does
// not have a cap because the Kitty has to feed soldiers."
//
// WHAT IT IS: the receiving pool for the EXISTING ship-supplies flow
// (subcolonies.ts, Hans's Oct 3 2026 build — the parent colony pays:
// shipSubColonySupplies debits the parent's stores 1,000 and the
// shipment LANDS HERE). The kitty replaces the old binary paid/hungry
// state with a real balance and an itemized ledger:
//   INFLOW  — shipments from the parent (+1,000 each, reason "shipment")
//   OUTFLOW — the garrison's daily upkeep (−1,000/day, reason "upkeep",
//             drawn by settleSubColonyKittyUpkeep in subcolonies.ts)
//   OUTFLOW — every turret shot on the sub colony's ground, per gun
//             (reason "turret-shot", priced by supply-runs'
//             turretFeedPerShot — the ground fight's own table)
//   OUTFLOW — raid loot taken from the place (reason "loot",
//             applied defender-side by the raid verdict — the kitty
//             is the place's stock under the LOOT RULE)
// NO CAP, by ruling: nothing in this module clamps a credit or a
// balance, ever. A dry kitty is a silent place: guns refuse (NO FEED)
// and the upkeep settle leaves the due date past, which is what the
// existing 48h starve clock reads. The balance is the HOLDER'S ALONE —
// it is never part of any public/raid read (subcolony-defense.ts owns
// that wall).
//
// This module is a LEAF: it reads the colony structurally (only the
// `subKitty` field) so subcolonies.ts and subcolony-defense.ts can
// both build on it without an import cycle.

/** One itemized flow in or out of the kitty. `delta` is signed
 *  (credits positive, debits negative); `gun` names the turret kind
 *  on a "turret-shot" line. */
export interface KittyLedgerLine {
  at: number;
  delta: number;
  reason: "shipment" | "upkeep" | "turret-shot" | "loot";
  gun?: string;
}

/** The pool itself, living on the KnownColony record (worldmap.ts). */
export interface SubColonyKitty {
  balance: number;
  ledger: KittyLedgerLine[];
}

/** Ledger retention — newest last, capped like every in-save ledger.
 *  The cap is on HISTORY, never on the balance. */
export const KITTY_LEDGER_MAX = 60;

/** The structural slice of a colony record this module touches. */
export interface KittyHolder {
  subKitty?: SubColonyKitty | null;
}

export function emptyKitty(): SubColonyKitty {
  return { balance: 0, ledger: [] };
}

/** The colony's kitty, seeded on first touch (additive + idempotent,
 *  the house pattern for late fields). */
export function ensureKitty(colony: KittyHolder): SubColonyKitty {
  const k = colony.subKitty;
  if (!k || typeof k.balance !== "number" || !Array.isArray(k.ledger)) {
    colony.subKitty = emptyKitty();
    return colony.subKitty;
  }
  return k;
}

/** The balance (0 when no kitty has been seeded — a pre-kitty save
 *  reads as an empty pool, never as an invented one). */
export function kittyBalance(colony: KittyHolder): number {
  const b = colony.subKitty?.balance;
  return typeof b === "number" && Number.isFinite(b) && b > 0 ? b : 0;
}

function pushLine(kitty: SubColonyKitty, line: KittyLedgerLine): void {
  kitty.ledger.push(line);
  if (kitty.ledger.length > KITTY_LEDGER_MAX) {
    kitty.ledger.splice(0, kitty.ledger.length - KITTY_LEDGER_MAX);
  }
}

/** Credit the pool. NO CAP (ruling): any positive amount lands whole. */
export function kittyCredit(
  colony: KittyHolder,
  amount: number,
  reason: KittyLedgerLine["reason"],
  at: number,
): number {
  const kitty = ensureKitty(colony);
  const amt = Math.max(0, Math.floor(amount) || 0);
  if (amt <= 0) return kitty.balance;
  kitty.balance += amt;
  pushLine(kitty, { at, delta: amt, reason });
  return kitty.balance;
}

/**
 * Debit the pool — ALL OR NOTHING: a debit the balance cannot cover
 * is refused whole (returns false, balance untouched, NO ledger
 * line). The Supply Law never half-pays a shot or a day's upkeep, and
 * the balance never goes negative.
 */
export function kittyDebit(
  colony: KittyHolder,
  amount: number,
  reason: KittyLedgerLine["reason"],
  at: number,
  gun?: string,
): boolean {
  const kitty = ensureKitty(colony);
  const amt = Math.max(0, Math.floor(amount) || 0);
  if (amt <= 0) return true;
  if (kitty.balance < amt) return false;
  kitty.balance -= amt;
  pushLine(kitty, { at, delta: -amt, reason, ...(gun ? { gun } : {}) });
  return true;
}

/** True when the pool can pay `amount` right now (the Fed read). */
export function kittyCanPay(colony: KittyHolder, amount: number): boolean {
  return kittyBalance(colony) >= Math.max(0, Math.floor(amount) || 0);
}
