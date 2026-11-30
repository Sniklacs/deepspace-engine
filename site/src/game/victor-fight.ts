// ============================================================================
// THE VICTOR LANDING FIGHT — the judged fight for a rock (space
// follow-ons, Nov 9 2026; design §F1 in the checkpoint).
//
// A Victor rock changes hands the way the design sheet ruled: a
// landing party FIGHTS for it, and only a WON landing fight moves the
// claim (space-belts' resolveVictorClaim is the claim judge; this
// module is the fight judge that hands it a phase). The fight is
// priced by the war layer's own roster power (troops.ts
// rosterPower — tier-weighted, the number the war layer prices
// forces at), never a parallel combat math.
//
// DETERMINISM: the seed is the standing fight's own facts — rock,
// attacker, the holder's claim date, the party's size — hashed the
// ground engine's way (hash01). The same standing fight asked twice
// reads the same verdict; a new claim date is a new fight. The
// settle is server-run once and persisted in the belt ledger, so no
// cross-client agreement is ever needed.
//
// THE SHAPES OF IT:
//   · No garrison stands (unclaimed, or the holder recalled): the
//     landing is UNOPPOSED — phase "won", no losses either side.
//     Taking empty ground is a landing, not a battle.
//   · A garrison stands: power against power, with the seed's
//     fortune band (±15%) laid over both. The loser's losses run
//     deep (a beaten force is mauled); the winner's run shallow,
//     and a winner always keeps at least one head standing when he
//     fielded more than one — a claim is held by somebody.
//   · Losses come off the NEWEST cohorts first — the roster's
//     standing death order, the same tail-first take drawCohorts
//     lifts by (site-dropship.ts).
// ============================================================================

import { hash01 } from "./ground/ground-model";
import { rosterPower, type TroopCohort } from "./war/troops";

export interface VictorFightOutcome {
  /** The phase the claim judge consumes: the attacker's word. */
  phase: "won" | "fallen";
  attackerPower: number;
  defenderPower: number;
  attackerLosses: number;
  defenderLosses: number;
  /** The attacker's party after the fight (empty when he was wiped). */
  attackerSurvivors: TroopCohort[];
  /** The garrison after the fight (empty when it was wiped). */
  defenderSurvivors: TroopCohort[];
  /** True when no garrison stood — a landing, not a battle. */
  unopposed: boolean;
}

function heads(cohorts: readonly TroopCohort[]): number {
  return cohorts.reduce((n, c) => n + c.count, 0);
}

/** Take `lose` heads off a cohort list, newest cohorts first (the
 *  roster's standing death order). A split cohort keeps its id with
 *  its wounded reduced in proportion — drawCohorts' split bookkeeping,
 *  mirrored so a lifted part and a lost part read the same. Returns
 *  the survivors; the input is not mutated. */
export function applyHeadLosses(cohorts: readonly TroopCohort[], lose: number): TroopCohort[] {
  let left = Math.max(0, Math.floor(lose));
  if (left <= 0) return cohorts.map((c) => ({ ...c }));
  const out: TroopCohort[] = cohorts.map((c) => ({ ...c }));
  for (let i = out.length - 1; i >= 0 && left > 0; i--) {
    const c = out[i];
    if (c.count <= left) {
      left -= c.count;
      c.count = 0;
    } else {
      const wounded = c.wounded ?? 0;
      const lostWounded = Math.floor((wounded * left) / c.count);
      c.count -= left;
      if (c.wounded !== undefined) c.wounded = wounded - lostWounded;
      left = 0;
    }
  }
  return out.filter((c) => c.count > 0);
}

/** Judge one landing fight. Pure: same inputs, same verdict, always. */
export function judgeVictorFight(args: {
  rockId: string;
  attackerId: string;
  /** The claim date the standing holder took the rock (0 = unclaimed). */
  holderClaimedAt: number;
  attackerParty: readonly TroopCohort[];
  garrison: readonly TroopCohort[];
}): VictorFightOutcome {
  const attackerPower = rosterPower({ cohorts: [...args.attackerParty], committedWeight: 0, seq: 0 });
  const defenderPower = rosterPower({ cohorts: [...args.garrison], committedWeight: 0, seq: 0 });
  const aHeads = heads(args.attackerParty);
  const dHeads = heads(args.garrison);

  // UNOPPOSED: nobody stands on the rock — the landing itself is the
  // taking. The claim judge still gates the move (phase "won").
  if (dHeads <= 0 || defenderPower <= 0) {
    return {
      phase: "won",
      attackerPower,
      defenderPower,
      attackerLosses: 0,
      defenderLosses: 0,
      attackerSurvivors: args.attackerParty.map((c) => ({ ...c })),
      defenderSurvivors: [],
      unopposed: true,
    };
  }

  // THE FORTUNE BAND: one seed, mirrored — what fortune gives the
  // attacker it takes from the defender, ±15% either way.
  const seed = hash01(`victor-fight:${args.rockId}:${args.attackerId}:${args.holderClaimedAt}:${aHeads}`);
  const fortune = 0.85 + 0.3 * seed;
  const effA = attackerPower * fortune;
  const effD = defenderPower * (2 - fortune);
  const won = effA > effD;

  const winnerEff = won ? effA : effD;
  const loserEff = won ? effD : effA;
  const winnerHeads = won ? aHeads : dHeads;
  const loserHeads = won ? dHeads : aHeads;
  // The beaten side is mauled: 55–90% down, priced by how decisive
  // the power gap read after fortune. The winner bleeds shallow —
  // at most 30% of the loser's relative weight, capped, and never
  // his last head when he fielded more than one.
  const decisiveness = winnerEff / Math.max(1, winnerEff + loserEff);
  const loserLoss = Math.min(loserHeads, Math.round(loserHeads * (0.55 + 0.35 * decisiveness)));
  let winnerLoss = Math.round(winnerHeads * 0.3 * (loserEff / Math.max(1, winnerEff)));
  winnerLoss = Math.min(winnerLoss, Math.max(0, winnerHeads - 1));

  const attackerLosses = won ? winnerLoss : loserLoss;
  const defenderLosses = won ? loserLoss : winnerLoss;
  return {
    phase: won ? "won" : "fallen",
    attackerPower,
    defenderPower,
    attackerLosses,
    defenderLosses,
    attackerSurvivors: applyHeadLosses(args.attackerParty, attackerLosses),
    defenderSurvivors: applyHeadLosses(args.garrison, defenderLosses),
    unopposed: false,
  };
}
