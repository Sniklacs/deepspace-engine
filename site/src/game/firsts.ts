// ============================================================================
// FIRSTS — the jumpstart rewards (owner, Nov 9 2026).
//
// "We need more smaller rewards so we can keep the embers rolling —
// rewards being tapped and opened like almost every achievement.
// First research done, first turret built, first turret pack, first
// hero appointment — basically a first of everything." THE PURPOSE
// is the jumpstart: a new player gets a good stab at things inside
// the FIRST 24 HOURS without having to explore so much right off the
// bat; the big scaled systems take over after that.
//
// SHAPE. A first is a SMALL one-time deed reward: it pays once, the
// first time the deed truly happens, through the ONE rewards pipe
// (awardScaledReward → unclaimedRewards, claimed ONLY at the Trading
// Post — the standing law, unchanged). Bases are pencils inside the
// owner's ordinary band, sized near the daily check-in (10, the
// smallest live source) — 5–25 at scale 1, floating with the market
// scale by the Dent Rule like every reward.
//
// THE COMPLEMENT RULE. The MILESTONE LADDERS (game/milestones.ts)
// already pay the first rung of their lifetime counts — first relic
// (25), first turret PLACED (15), first research (20), first sub-
// colony (40), first battle, first expedition… A first a ladder
// already pays is NOT in this catalogue: no deed is ever paid twice
// for being first. This catalogue is exactly the complement — the
// firsts no ladder counts (appointing a hero, building a pack,
// flying, naming a relic, setting a waypoint…) — and the checkpoint
// carries the full candidate table with its verdicts.
//
// EXACTLY-ONCE. The heroEventIds stamp discipline (game/hero-earn.ts,
// game/down-accrual.ts): noteFirst checks GameState.firstsPaid for
// the id, STAMPS it before paying, and only then awards — so any
// number of replays, retries, reloads or double-calls can never pay
// a first twice. The stamp records the amount paid (the paper trail
// beside rewardLog's capped one).
//
// HOOKS. Every hook in this build sits at a deed's one clean server
// point — the verb that provably completes the deed (a fit applied,
// a crate opened, a jump delivered). noteFirst is called with the
// state already in hand at that point; the deed's own persistence
// carries the stamp home. A first with no clean server point is NOT
// faked from the client: it is a SEAM, named in the checkpoint (the
// buggy seat and target painting, tonight).
//
// The defs are DATA (the milestones pattern): id, base, i18n name
// key — the owner re-prices the whole jumpstart from this one table.
// ============================================================================

import type { GameState } from "./types";
import { awardScaledReward } from "./rewards";

// ---- the catalogue (DATA — re-price the jumpstart from here) ----------------

export interface FirstDef {
  /** Stable id — the firstsPaid stamp key, the reward reason suffix
   *  ("first.<id>"), and the i18n key stem (first.name.<id>). Never
   *  rename a shipped id: the stamps on every save key on it. */
  id: string;
  /** Ember base at scale 1 — a pencil inside the ordinary band,
   *  sized near the check-in (10). Floats with the market scale. */
  embers: number;
  /** English deed name (fallback — surfaces read first.name.<id>).
   *  Reads as the deed, past tense: the bare-text line speaks
   *  "First flight — +12 Embers" from it. */
  name: string;
}

export const FIRSTS: readonly FirstDef[] = [
  // ---- the owner's named firsts (Nov 9 2026) ----
  // First hero APPOINTED — the diplomacy verb's appoint (a diplomat
  // seated). The heroes ladder counts EARNED heroes, never this.
  { id: "hero-appointed", embers: 15, name: "First hero appointed" },
  // First turret PACK BUILT — the Armory's first pack build lands in
  // inventory (resolvePackBuilds inside ensureTurretPacks). The
  // turrets ladder counts packs PLACED, never built.
  { id: "pack-built", embers: 15, name: "First turret pack built" },
  // ---- the complement (tonight's list, verified against the tree) ----
  // First flight — the pilot heartbeat's first landed award (every
  // award source is a flight deed: minutes, touchdowns, ship kills).
  { id: "flight", embers: 15, name: "First flight" },
  // First site walked — the first successful site entry (enterSiteFn).
  { id: "site-walked", embers: 10, name: "First site walked" },
  // First extractor planted — sitePlantExtractorFn's judge lands it.
  { id: "extractor-planted", embers: 15, name: "First extractor planted" },
  // First crate opened — the crate verb's "open" (owner opens by right).
  { id: "crate-opened", embers: 10, name: "First crate opened" },
  // First relic NAMED — the Naming: renameRelic cooks a relic with its
  // three-word name. (The relics LADDER pays first relic HELD — a
  // different, earlier deed; naming is the complement.)
  { id: "relic-named", embers: 20, name: "First relic named" },
  // First pack hauled — the crate verb's "haul": a crate riding a
  // vehicle's rack as one entry.
  { id: "pack-hauled", embers: 10, name: "First pack hauled" },
  // First tow / carrier called — recoveryVerbFn's call-carrier | tow.
  { id: "tow-called", embers: 15, name: "First tow called" },
  // First waypoint set — a waypoint book lands non-empty through
  // waypointsSyncFn (the presence-posture record the nav build made).
  { id: "waypoint-set", embers: 10, name: "First waypoint set" },
  // First market listing POSTED — market.ts listItem. The market
  // ladder counts trades CLOSED at the Post, never postings.
  { id: "listing-posted", embers: 10, name: "First listing posted" },
  // First Oracle met — the cross-server gate's first meeting
  // (noteCrossServerBattle) or the seventh door (meetUnboundOracle).
  { id: "oracle-met", embers: 20, name: "First Oracle met" },
  // First stance set — the diplomacy verb's set (any world, any stance).
  { id: "stance-set", embers: 10, name: "First stance set" },
  // First voice comms opened — the first voiceSync that stands the
  // caller in a room (voice-server's heartbeat is the join's proof).
  { id: "comms-opened", embers: 10, name: "First comms opened" },
  // First belt rock mined — proven the only way the server can prove
  // it: mined ore arriving home through beltUnloadFn (units > 0).
  { id: "rock-mined", embers: 20, name: "First belt rock mined" },
  // First ship fitted — applyVehicleFitFn lands a fit on the SHIP
  // (buggy fits are the same verb's other chair, not this deed).
  { id: "ship-fitted", embers: 15, name: "First ship fitted" },
  // First jump flown — jumpShipFn departs only on delivered:true.
  { id: "jump-flown", embers: 25, name: "First jump flown" },
];

export const FIRST_BY_ID: Readonly<Record<string, FirstDef>> = Object.fromEntries(
  FIRSTS.map((f) => [f.id, f]),
);

export type FirstId = (typeof FIRSTS)[number]["id"];

// ---- the stamp + the verb -----------------------------------------------------

/** Read-only view of the stamp book (readers never mint it). */
export function firstsPaidOf(st: GameState): Record<string, number> {
  const cur = st.firstsPaid;
  if (!cur || typeof cur !== "object") return {};
  return cur;
}

/** Has this first already paid on this save? */
export function firstPaid(st: GameState, id: string): boolean {
  return typeof firstsPaidOf(st)[id] === "number";
}

/** THE VERB — note that a first happened, at the deed's one clean
 *  server point. Stamps BEFORE paying (the heroEventIds discipline),
 *  then pays through the one scaled pipe at the caller's market
 *  scale (hook surfaces that hold no market reading pass the neutral
 *  1 — the rewards.ts pattern). Returns the Embers paid (0 when the
 *  first already paid, the id is unknown, or the band refused) — the
 *  caller persists its state as it already does for the deed itself;
 *  surfacing the paid line rides publicState's firsts block. */
export function noteFirst(
  st: GameState,
  id: string,
  scale: number = 1,
  now: number = Date.now(),
): number {
  const def = FIRST_BY_ID[id];
  if (!def) return 0;
  if (!st.firstsPaid || typeof st.firstsPaid !== "object") st.firstsPaid = {};
  if (typeof st.firstsPaid[id] === "number") return 0;
  // Stamp first — even if a pathological scale made the verb refuse,
  // the deed happened exactly once and must never be re-judged.
  st.firstsPaid[id] = 0;
  const paid = awardScaledReward(st, def.embers, `first.${id}`, scale, "ordinary", now);
  st.firstsPaid[id] = paid;
  return paid;
}

// ---- the checklist read (the Hall's jumpstart menu) ---------------------------

export interface FirstProgress {
  id: string;
  /** English deed name (fallback — surfaces read first.name.<id>). */
  name: string;
  /** Ember BASE at scale 1 (the live payment floats; the menu says so). */
  embers: number;
  /** Paid (done) — the stamp stands. */
  done: boolean;
  /** Embers actually paid when done (post-scale, as stamped). */
  paidEmbers: number | null;
}

/** Every first, done or waiting — the checklist the Hall shows: done
 *  ones lit, the rest named with their price, so a new player SEES
 *  the jumpstart menu. Pure read over the stamp book. */
export function firstsChecklistOf(st: GameState): FirstProgress[] {
  const paid = firstsPaidOf(st);
  return FIRSTS.map((def) => {
    const stamp = paid[def.id];
    const done = typeof stamp === "number";
    return {
      id: def.id,
      name: def.name,
      embers: def.embers,
      done,
      paidEmbers: done ? stamp : null,
    };
  });
}

/** How many firsts still wait — the menu's remaining count. */
export function firstsRemainingOf(st: GameState): number {
  return firstsChecklistOf(st).filter((f) => !f.done).length;
}
