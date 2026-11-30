// THE WAR BOARD (owner, Nov 26 2026): the battle page's head —
// ONE GLANCE, SEE IT ALL. Every posting is a door to its detail,
// and the glance itself answers "how's my war going":
//   • FIGHTS + RALLIES going on — the MATCHUP (both sides named),
//     force/health PERCENTAGES per side, and a BALANCE BAR whose
//     fill is my side's share of the standing health: winning or
//     losing reads instantly, without opening the detail.
//   • REINFORCEMENT CALLS — aid beacons awaiting an answer.
//   • REINFORCEMENTS — aid locked or arrived: who is coming, with
//     how many, and when they land.
//   • RECENT — the latest resolved fights and how they closed.
// Pure derivation over the battle records — the live health reads
// ride liveCasualties, the same ticking math the detail renders,
// so the glance can never disagree with the detail under it.

import { liveCasualties } from "./battle-engine";
import type { Battle, BattleSide } from "./war-types";

/** Which side of a battle is the viewer's — the standing read
 *  (a rally band marching under a `rally:` id fights as the
 *  attacker for its colonies). */
export function boardSideOf(battle: Battle, myColonyId: string): BattleSide {
  return battle.attacker.colonyId === myColonyId || battle.attacker.colonyId.startsWith("rally:")
    ? "attacker"
    : "defender";
}

/** A side's standing health: committed troops minus the live
 *  ticking toll, as a fraction. A side that committed no troops
 *  (a ghost/scripted force) reads whole — it has nothing to lose. */
export function sideHealth01(battle: Battle, side: BattleSide, now: number): number {
  const troops = side === "attacker" ? battle.attacker.troops : battle.defender.troops;
  if (troops <= 0) return 1;
  const lost = liveCasualties(battle, side, now);
  return Math.max(0, Math.min(1, 1 - lost / troops));
}

export interface FightPosting {
  battleId: string;
  kind: "rally" | "fight";
  zoneName: string;
  attackerName: string;
  defenderName: string;
  mySide: BattleSide;
  attackerHealth01: number;
  defenderHealth01: number;
  myHealth01: number;
  foeHealth01: number;
  /** My share of the two sides' standing health — 0.5 is even,
   *  above is winning, below is losing. The balance bar's fill. */
  balance01: number;
  /** My heroes standing in this fight (the health-bar family's
   *  names ride the posting; a per-hero fill waits on a per-hero
   *  battle truth that does not exist yet — see the checkpoint). */
  myHeroNames: string[];
  aidAwaiting: number;
  startedAt: number;
}

export interface AidCallPosting {
  battleId: string;
  zoneName: string;
  callerName: string;
  callerSide: BattleSide;
  mine: boolean;
}

export interface ReinforcementPosting {
  battleId: string;
  zoneName: string;
  responderName: string;
  troops: number;
  status: "locked" | "arrived";
  arrivalAt: number;
}

export interface RecentPosting {
  battleId: string;
  zoneName: string;
  attackerName: string;
  defenderName: string;
  outcome: "won" | "lost" | "standoff";
  endedAt: number;
}

export interface WarBoardPostings {
  fights: FightPosting[];
  calls: AidCallPosting[];
  reinforcements: ReinforcementPosting[];
  recent: RecentPosting[];
}

export function warBoardPostings(
  battles: Battle[],
  myColonyId: string,
  now: number,
  recentLimit = 5,
): WarBoardPostings {
  const fights: FightPosting[] = [];
  const calls: AidCallPosting[] = [];
  const reinforcements: ReinforcementPosting[] = [];
  const recent: RecentPosting[] = [];

  for (const b of battles) {
    if (b.status === "active") {
      const mySide = boardSideOf(b, myColonyId);
      const attackerHealth01 = sideHealth01(b, "attacker", now);
      const defenderHealth01 = sideHealth01(b, "defender", now);
      const myHealth01 = mySide === "attacker" ? attackerHealth01 : defenderHealth01;
      const foeHealth01 = mySide === "attacker" ? defenderHealth01 : attackerHealth01;
      const total = myHealth01 + foeHealth01;
      fights.push({
        battleId: b.id,
        kind: b.allianceId ? "rally" : "fight",
        zoneName: b.zoneName,
        attackerName: b.attacker.colonyName,
        defenderName: b.defender.colonyName,
        mySide,
        attackerHealth01,
        defenderHealth01,
        myHealth01,
        foeHealth01,
        balance01: total > 0 ? myHealth01 / total : 0.5,
        myHeroNames: (mySide === "attacker" ? b.attacker : b.defender).heroSquad.map((h) => h.name),
        aidAwaiting: b.aidCalls.filter((c) => c.status === "awaiting").length,
        startedAt: b.startedAt,
      });
      for (const c of b.aidCalls) {
        if (c.status === "awaiting") {
          calls.push({
            battleId: b.id,
            zoneName: b.zoneName,
            callerName: c.callerName,
            callerSide: c.callerSide,
            mine: c.callerSide === mySide,
          });
        } else {
          reinforcements.push({
            battleId: b.id,
            zoneName: b.zoneName,
            responderName: c.responder?.colonyName ?? c.callerName,
            troops: c.troops,
            status: c.status,
            arrivalAt: c.arrivalAt,
          });
        }
      }
    } else if (b.status === "resolved" && b.result) {
      const mySide = boardSideOf(b, myColonyId);
      recent.push({
        battleId: b.id,
        zoneName: b.zoneName,
        attackerName: b.attacker.colonyName,
        defenderName: b.defender.colonyName,
        outcome:
          b.result.outcome === "standoff"
            ? "standoff"
            : (b.result.outcome === "attacker_victory") === (mySide === "attacker")
              ? "won"
              : "lost",
        endedAt: b.result.endedAt,
      });
    }
  }

  fights.sort((a, b) => a.startedAt - b.startedAt);
  recent.sort((a, b) => b.endedAt - a.endedAt);
  return { fights, calls, reinforcements, recent: recent.slice(0, recentLimit) };
}
