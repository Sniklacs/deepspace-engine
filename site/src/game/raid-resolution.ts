// RAID RESOLUTION — defender-judged fights + honest loot (Nov 3 2026).
//
// The old cross-world fight was judged entirely on the ATTACKER's server
// against a visit souvenir (approxTroops ?? 1000) and a hash that invented
// the defender's stores. The defender's real garrison never fought, yet
// the defender lost real resources on the invented verdict — and the
// attacker banked loot fields (battery, kits, shots) the defender never
// lost: minted from nothing.
//
// This module is the defender's side of the truth, in two pure functions
// over the defender's own GameState:
//
//   buildDefenderCard(state)  — the real fight card: the colony's actual
//     garrison (home roster, by type) and its actual stores at risk.
//     Computed ONLY by the defender's side: the api layer for a
//     same-world defender, the /api/raid-grounding endpoint (which
//     requires a filed raid warning) for a cross-world one.
//
//   applyRaidResultToDefender(state, result) — applies a verdict to the
//     defender's real state: bleeds the real garrison by the battle's
//     defender losses, deducts EXACTLY the loot the attacker is credited
//     (capped at what the colony actually holds — the returned applied
//     amounts are what the attacker's server settles on), and writes the
//     transaction record onto the incoming-raid alert. Idempotent: a
//     re-delivered result returns the stored record and takes nothing
//     twice.
//
// LOOT RULE (owner, locked): cargo only. The pool is the defender's
// resource stockpile — equipped modules are never in it, artifacts never
// change hands in a raid. The nine RaidLoot fields map onto the nine
// stockpile fields (loot "fuel" is the stockpile's "gas").

import type { GameState } from "./types";
import { noteMilestoneEvent } from "./milestones";
import { EMPTY_RAID_LOOT, garrisonComposition, type RaidLoot } from "./raids";
import type { DefenderGroundingCard, RaidResultPayload } from "./raid-protocol";
import { removeTroopsNewestFirst, rosterByType, rosterCount } from "./war/troops";
import { colonyTotalStrength, judgeRaidDefenderCompensation } from "./war/compensation";
import { ensureWorldMap, type KnownColony } from "./worldmap";
import { sendMail } from "./mailbox";
import { mailReportFromRaidResult } from "./battle-report-mail";
import { subColonyDefenderStocks, subColonySpotId } from "./subcolony-defense";
import { bleedSubColonyTroops, seizeSubColony } from "./subcolonies";
import { kittyBalance, kittyDebit } from "./subcolony-kitty";
import { destroyFieldedTurret } from "./turret-packs";

/** RaidLoot field → the defender stockpile field it draws from. */
export const LOOT_RESOURCE_KEYS = {
  supplies: "supplies",
  embers: "embers",
  fuel: "gas",
  battery: "battery",
  medkit: "medkit",
  mechkit: "mechkit",
  armorkit: "armorkit",
  hazmat: "hazmat",
  shots: "shots",
} as const;

export const RAID_LOOT_FIELDS = Object.keys(LOOT_RESOURCE_KEYS) as (keyof RaidLoot)[];

/** The lootable stores in a colony's stockpile right now (all real). */
export function storesFromResources(resources: GameState["resources"]): RaidLoot {
  const out = { ...EMPTY_RAID_LOOT };
  for (const f of RAID_LOOT_FIELDS) {
    out[f] = Math.max(0, Math.floor(resources[LOOT_RESOURCE_KEYS[f]] ?? 0));
  }
  return out;
}

/** Coerce an untrusted value into a complete RaidLoot (missing/bad fields
 *  read as zero — a malformed claim takes nothing, invents nothing). */
export function coerceRaidLoot(x: unknown): RaidLoot {
  const out = { ...EMPTY_RAID_LOOT };
  if (!x || typeof x !== "object") return out;
  const rec = x as Record<string, unknown>;
  for (const f of RAID_LOOT_FIELDS) {
    const v = rec[f];
    out[f] = typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
  }
  return out;
}

/** Build the defender's real fight card from their own save.
 *  The garrison is the home roster — the troops physically at the colony
 *  (troops committed to the defender's own raids already left the roster
 *  when they committed; the muster queue has not arrived yet and does
 *  not fight). In this battle model a colony's defenses ARE its garrison:
 *  there is no separate per-colony turret state feeding raid battles. */
export function buildDefenderCard(state: GameState, now: number): DefenderGroundingCard {
  const roster = state.troops?.home?.roster;
  const byType = roster
    ? rosterByType(roster)
    : { bulwark: 0, reaver: 0, longeye: 0, thunder: 0, warden: 0 };
  const garrisonCount = roster ? rosterCount(roster) : 0;
  return {
    targetColonyId: state.gameId ?? "",
    ownerName: state.playerName ?? "Commander",
    garrisonCount,
    garrisonByType: byType,
    composition: garrisonComposition(byType),
    stores: storesFromResources(state.resources),
    groundedAt: now,
  };
}

export interface RaidVerdictApplication {
  /** The loot actually deducted from this defender — the exact amounts
   *  the attacker's server settles its credit on (symmetric transfer). */
  appliedLoot: RaidLoot;
  /** Garrison troops the verdict actually cost this colony. */
  defenderLossesApplied: number;
  /** True when this result was already applied before (re-delivery):
   *  the stored record was returned and nothing was taken twice. */
  alreadyApplied: boolean;
  /** Sub-colony verdicts: kitty feed the fight's shots actually drew
   *  from the real pool on application. */
  kittyFireApplied?: number;
  /** Sub-colony verdicts: fight draw the live kitty could not cover
   *  when the verdict landed (upkeep had drawn since grounding) —
   *  forgiven, never negative, never invented. */
  kittyFireUnpaid?: number;
  /** Sub-colony verdicts: the place fell and was seized. */
  seized?: boolean;
}

// ============================================================================
// SUB-COLONY TARGETS (Nov 4 2026) — a raid on a sub colony meets its
// garrison LIVE. The target id on the wire is the HUSK's colony id,
// not the owner's gameId, so the defender's side resolves the target
// against its OWN worldmap: the record it claimed, with its real
// garrison, its real guns, and its real kitty.
// ============================================================================

/** This save's own sub-colony record answering a raid target id —
 *  the record THIS player claimed under that colony id. Null when
 *  the place is not theirs (gone, seized away, or never claimed). */
export function ownSubColony(
  state: GameState,
  targetColonyId: string,
  now: number = Date.now(),
): { key: string; colony: KnownColony } | null {
  const wm = ensureWorldMap(state, now);
  const me = state.gameId ?? "";
  for (const [key, colony] of Object.entries(wm.known)) {
    if (
      colony.id === targetColonyId &&
      colony.status === "sub_colony" &&
      colony.subClaim?.claimedBy === me
    ) {
      return { key, colony };
    }
  }
  return null;
}

/** The defender card for a SUB-COLONY target, built from the real
 *  place (subColonyDefenderStocks): the resident garrison in its
 *  real composition, the standing guns on their real ground, and
 *  the place's only stock — its kitty — as both the loot pool and
 *  the battery's feed stock. Nothing invented, nothing approximated. */
export function buildSubColonyDefenderCard(
  state: GameState,
  key: string,
  now: number,
): DefenderGroundingCard | null {
  const stocks = subColonyDefenderStocks(state, key);
  if (!stocks) return null;
  const wm = ensureWorldMap(state, now);
  const colony = wm.known[key];
  if (!colony) return null;
  const spotId = subColonySpotId(key);
  const turrets = (state.turretPacks?.fielded ?? [])
    .filter((f) => f.spotId === spotId)
    .map((f) => ({
      id: f.id,
      kind: f.kind,
      status: f.status,
      ...(f.groundPos ? { x: f.groundPos.x, z: f.groundPos.z } : {}),
    }));
  const kitty = Math.max(0, Math.floor(stocks.kittyBalance));
  return {
    targetColonyId: colony.id,
    ownerName: state.playerName ?? "Commander",
    garrisonCount: stocks.garrisonTotal,
    garrisonByType: stocks.garrisonByType,
    composition: garrisonComposition(stocks.garrisonByType),
    stores: { ...EMPTY_RAID_LOOT, supplies: kitty },
    groundedAt: now,
    subColony: {
      key,
      sectionId: stocks.sectionId,
      stands: stocks.stands,
      turrets,
      kittyFeed: kitty,
      ...(stocks.garrisonDefected ? { garrisonDefected: true } : {}),
    },
  };
}

/** The defender card for ANY raid target on this save: the main
 *  colony when the target is the defender themselves, the sub
 *  colony card when the target is one of their places, null when
 *  nothing real answers the target id. */
export function buildDefenderCardForTarget(
  state: GameState,
  targetColonyId: string,
  now: number,
): DefenderGroundingCard | null {
  if (targetColonyId === (state.gameId ?? "")) return buildDefenderCard(state, now);
  const sub = ownSubColony(state, targetColonyId, now);
  return sub ? buildSubColonyDefenderCard(state, sub.key, now) : null;
}

/** Apply a raid verdict to the defender's own real state.
 *  Mutates `state`: garrison bleed, stockpile deduction, the transaction
 *  record on the incoming-raid alert, and the mailbox battle report.
 *  The klaxon stand-down (this save's raidAlarm + allies' alarms) stays
 *  with the caller — it spans saves, this function owns one. */
export function applyRaidResultToDefender(
  state: GameState,
  result: RaidResultPayload,
  now: number,
): RaidVerdictApplication {
  const wm = ensureWorldMap(state, now);
  let alert = wm.incomingRaids.find((r) => r.raidId === result.raidId);

  // Idempotent re-delivery: the verdict is already on the books — return
  // the stored record, take nothing twice.
  if (alert?.verdictAppliedAt != null) {
    return {
      appliedLoot: alert.lootTaken ?? { ...EMPTY_RAID_LOOT },
      defenderLossesApplied: alert.defenderLossesApplied ?? 0,
      alreadyApplied: true,
    };
  }

  // SUB-COLONY TARGET: the verdict lands on the PLACE — its garrison,
  // its guns, its kitty — never on the home roster or home stores.
  const sub = ownSubColony(state, result.targetColonyId, now);
  if (sub) {
    const applied = applySubColonyVerdict(state, result, now, wm, alert, sub);
    // MILESTONE (Nov 6 2026): the place was attacked and its defense
    // answered — counted once, here, on first application only (the
    // alreadyApplied door above returned early). A raid that stood
    // down never engaged, so it is not an answer.
    if (!result.stoodDown) noteMilestoneEvent(state, "defenseResponses");
    return applied;
  }

  const claimed = coerceRaidLoot(result.lootTaken);
  const resources = state.resources as unknown as Record<string, number>;

  // Symmetric deduction: per field, never more than the colony holds.
  // What is deducted here is EXACTLY what the attacker is credited —
  // the caller returns these amounts and the attacker's server settles
  // its loot on them.
  const appliedLoot = { ...EMPTY_RAID_LOOT };
  if (!result.stoodDown) {
    for (const f of RAID_LOOT_FIELDS) {
      const key = LOOT_RESOURCE_KEYS[f];
      const balance = Math.max(0, Math.floor(resources[key] ?? 0));
      const take = Math.min(claimed[f], balance);
      if (take > 0) {
        resources[key] = (resources[key] ?? 0) - take;
        appliedLoot[f] = take;
      }
    }
  }

  // The garrison that fought takes the battle's losses — newest cohorts
  // first, the same order the sub-colony bleed uses.
  let defenderLossesApplied = 0;
  const rosterBeforeBleed = state.troops?.home?.roster ? rosterCount(state.troops.home.roster) : 0;
  if (!result.stoodDown && result.defenderLosses > 0) {
    const roster = state.troops?.home?.roster;
    if (roster) {
      const want = Math.min(Math.floor(result.defenderLosses), rosterCount(roster));
      if (want > 0) {
        const removed = removeTroopsNewestFirst(roster, want);
        defenderLossesApplied = (Object.values(removed) as number[]).reduce((n, c) => n + (c ?? 0), 0);
      }
    }
  }

  // The transaction record — one per raid, on the defender's books. A
  // result that arrives without a filed warning (the warning POST was
  // lost in flight) still gets its record: the raid demonstrably
  // happened and was grounded, so the books must show it.
  if (!alert) {
    alert = {
      raidId: result.raidId,
      attackerWorldId: result.attackerWorldId,
      attackerWorldName: result.attackerWorldId,
      attackerNames: [...(result.attackerNames ?? [])],
      targetColonyId: result.targetColonyId,
      shipCount: 0,
      troopCount: 0,
      landsAt: result.resolvedAt,
      launchedAt: result.resolvedAt,
      seen: false,
    };
    wm.incomingRaids.push(alert);
  }
  alert.resolved = true;
  alert.won = result.won;
  alert.lootTaken = appliedLoot;
  alert.verdictAppliedAt = now;
  alert.defenderLossesApplied = defenderLossesApplied;

  // COMPENSATION (owner Nov 26 2026, doors 3 + 1): the defender's own
  // losses are judged here, once (the alreadyApplied door above makes
  // re-delivery a no-op) — a colony wiped with everything at risk is
  // answered under the defense door; a one-sided crushing under the
  // mismatch door. The committed read is the verdict's stamped
  // fight-start count when it rides, else this roster as it stood
  // before the bleed.
  if (!result.stoodDown && defenderLossesApplied > 0) {
    judgeRaidDefenderCompensation(state, {
      raidId: result.raidId,
      attackerLabel: (result.attackerNames || []).join(", ") || "raiders",
      attackerCommitted: result.attackerCommitted,
      defenderCommitted: result.defenderCommitted ?? rosterBeforeBleed,
      defenderLossesApplied,
      totalStrength: colonyTotalStrength(state) + defenderLossesApplied,
      attackerWon: result.won,
      now,
    });
  }

  // Mailbox battle report — the applied truth, matching the verdict.
  const names = (result.attackerNames || []).join(", ") || "raiders";
  if (result.stoodDown) {
    sendMail(state, {
      from: "system",
      subject: `⚔️ Raid turned back: ${names}`,
      body: `The raiders turned back before engaging — no fight, no losses, nothing taken.`,
      category: "battle",
      sentAt: now,
    });
  } else {
    const outcome = result.won
      ? `They broke through and looted your stores.`
      : `Your defenses held — they were repelled.`;
    sendMail(state, {
      from: "system",
      subject: `⚔️ Raid ${result.won ? "lost" : "repelled"}: ${names}`,
      body: `${outcome} Your losses: ${defenderLossesApplied} troops. Loot taken: ${appliedLoot.supplies} supplies, ${appliedLoot.embers} embers.`,
      category: "battle",
      sentAt: now,
      // The Bulge face's structured report (item 13), built from the
      // APPLIED truth — the loot actually deducted and the losses
      // actually bled above, not the attacker's claimed payload.
      report: mailReportFromRaidResult({
        ...result,
        lootTaken: appliedLoot,
        defenderLosses: defenderLossesApplied,
      }),
    });
  }

  // MILESTONE (Nov 6 2026): an attack on this colony was answered —
  // counted once, on first application (re-delivery returned early
  // above). A stood-down raid never engaged: not an answer.
  if (!result.stoodDown) noteMilestoneEvent(state, "defenseResponses");
  return { appliedLoot, defenderLossesApplied, alreadyApplied: false };
}

/** Apply a raid verdict to a SUB-COLONY place on this save (the
 *  defender-side half of the sub-colony assault). The fight was
 *  judged against the place's real defense; this lands it on the
 *  real record, in the Supply Law's order — the guns' feed is
 *  settled first, then the garrison's blood, then the loot, and
 *  only then the fall:
 *    1. KITTY FIRE DEBITS — per gun, exactly the fight's recorded
 *       draw (shots × the per-shot price), itemized in the kitty
 *       ledger under the gun's kind. Whole-or-nothing per gun: a
 *       draw the live kitty cannot cover (upkeep drew between
 *       grounding and verdict) is recorded unpaid — the shots
 *       stand, the pool never goes negative, nothing is invented.
 *    2. GARRISON BLEED — bleedSubColonyTroops, exactly the battle's
 *       defender losses, newest cohorts first.
 *    3. LOOT — supplies only, out of the kitty (ledger reason
 *       "loot"): the kitty IS the place's stock under the LOOT
 *       RULE (cargo only; the place holds nothing else — every
 *       other claimed field applies 0).
 *    4. THE FALL — won + decisive runs the EXISTING seizure on the
 *       defender's own record; the place's standing guns are
 *       destroyed in the overrun first (this tree's fielded record
 *       carries no wreck state — see the checkpoint's seam note).
 *  The transaction record + mailbox report mirror the main path. */
function applySubColonyVerdict(
  state: GameState,
  result: RaidResultPayload,
  now: number,
  wm: ReturnType<typeof ensureWorldMap>,
  alert: ReturnType<typeof ensureWorldMap>["incomingRaids"][number] | undefined,
  sub: { key: string; colony: KnownColony },
): RaidVerdictApplication {
  const { key, colony } = sub;
  const appliedLoot = { ...EMPTY_RAID_LOOT };
  let defenderLossesApplied = 0;
  let kittyFireApplied = 0;
  let kittyFireUnpaid = 0;
  let seized = false;
  const fight = result.subColonyFight;

  if (!result.stoodDown) {
    // 1. The guns' feed — the fight already happened on the card's
    // authority; settle its draw against the real pool.
    if (fight) {
      for (const g of fight.shotsByGun ?? []) {
        const drawn = Math.max(0, Math.floor(g.drawn ?? 0));
        if (drawn <= 0) continue;
        if (kittyDebit(colony, drawn, "turret-shot", now, g.kind)) {
          kittyFireApplied += drawn;
        } else {
          kittyFireUnpaid += drawn;
        }
      }
    }

    // 2. The garrison that fought takes the battle's losses.
    if (result.defenderLosses > 0) {
      const removed = bleedSubColonyTroops(colony, result.defenderLosses);
      defenderLossesApplied = (Object.values(removed) as number[]).reduce((n, c) => n + (c ?? 0), 0);
    }

    // 3. Loot — the kitty is the place's stock; supplies only.
    const claimed = coerceRaidLoot(result.lootTaken);
    if (claimed.supplies > 0) {
      const take = Math.min(claimed.supplies, kittyBalance(colony));
      if (take > 0 && kittyDebit(colony, take, "loot", now)) {
        appliedLoot.supplies = take;
      }
    }

    // 4. The fall — the existing seizure, on the defender's record.
    if (result.won && fight?.decisive && fight.attackerLeaderId) {
      const spotId = subColonySpotId(key);
      const packs = state.turretPacks;
      if (packs) {
        for (const t of [...packs.fielded]) {
          if (t.spotId === spotId) destroyFieldedTurret(packs, t.id);
        }
      }
      const sz = seizeSubColony(
        state,
        key,
        fight.attackerLeaderId,
        result.attackerNames?.[0] ?? "Raiders",
        now,
      );
      seized = sz.ok;
    }
  }

  // The transaction record — one per raid, on the defender's books
  // (same shape as the main path; synthesized when the warning was
  // lost in flight, because the raid demonstrably happened).
  if (!alert) {
    alert = {
      raidId: result.raidId,
      attackerWorldId: result.attackerWorldId,
      attackerWorldName: result.attackerWorldId,
      attackerNames: [...(result.attackerNames ?? [])],
      targetColonyId: result.targetColonyId,
      shipCount: 0,
      troopCount: 0,
      landsAt: result.resolvedAt,
      launchedAt: result.resolvedAt,
      seen: false,
    };
    wm.incomingRaids.push(alert);
  }
  alert.resolved = true;
  alert.won = result.won;
  alert.lootTaken = appliedLoot;
  alert.verdictAppliedAt = now;
  alert.defenderLossesApplied = defenderLossesApplied;

  // Mailbox battle report — the applied truth, in plain words.
  const names = (result.attackerNames || []).join(", ") || "raiders";
  const place = colony.ownerName || "your sub colony";
  if (result.stoodDown) {
    sendMail(state, {
      from: "system",
      subject: `⚔️ Raid turned back: ${names}`,
      body: `The raiders turned back before engaging your sub colony at ${place} — no fight, no losses, nothing taken.`,
      category: "battle",
      sentAt: now,
    });
  } else {
    const lines: string[] = [];
    lines.push(
      result.won
        ? `They broke through at your sub colony (${place}).`
        : `Your sub colony's defenses held (${place}) — they were repelled.`,
    );
    if (fight?.garrisonDefected) {
      lines.push(`Your garrison had already defected — only the guns answered.`);
    }
    lines.push(`Garrison losses: ${defenderLossesApplied} troops.`);
    const shots = (fight?.shotsByGun ?? []).reduce((n, g) => n + (g.shots ?? 0), 0);
    if (shots > 0) {
      lines.push(`Your turrets fired ${shots} shots, drawing ${kittyFireApplied} supplies from the kitty.`);
    }
    if (kittyFireUnpaid > 0) {
      lines.push(`${kittyFireUnpaid} supplies of that draw could not be covered when the verdict landed — the kitty had been drawn since the fight was grounded.`);
    }
    if (fight?.kittyDriedAtRound != null) {
      lines.push(`On round ${fight.kittyDriedAtRound} the kitty ran dry — your guns fell silent. NO FEED.`);
    }
    if (appliedLoot.supplies > 0) {
      lines.push(`Loot taken: ${appliedLoot.supplies} supplies from the kitty.`);
    }
    sendMail(state, {
      from: "system",
      subject: `⚔️ Raid ${result.won ? "lost" : "repelled"} at your sub colony: ${names}`,
      body: lines.join(" "),
      category: "battle",
      sentAt: now,
      // The Bulge face's structured report (item 13), from the APPLIED
      // truth — kitty loot actually taken, garrison losses actually bled.
      report: {
        ...mailReportFromRaidResult({
          ...result,
          lootTaken: appliedLoot,
          defenderLosses: defenderLossesApplied,
        }),
        zoneName: `Your sub colony (${place})`,
      },
    });
  }

  return {
    appliedLoot,
    defenderLossesApplied,
    alreadyApplied: false,
    kittyFireApplied,
    kittyFireUnpaid,
    seized,
  };
}
