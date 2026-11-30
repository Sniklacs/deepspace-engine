// OPERATION STANDS (owner, Nov 30 2026 — the Operations reshape):
// ONE pure derivation that plants every operation going on in the
// colony AT ITS SITE in the Operations tear, watched live — the
// expedition stand (game/ops-expedition-stands, Nov 26) generalised
// to every kind of operation the colony runs. The room paints this
// list; it composes the game's own reads (expeditionStands,
// battlesWindowRows, operationRows, crossingsOf, openRallies) the
// way opsBoard composes them — it never re-judges them.
//
// A stand carries: where it plants (a zone in the tear, the colony's
// own node, or the tear's far edge for work on foreign ground), what
// it is (glyph + label + the force/work detail), the REAL troop
// skins the operation itself names (figures — only where the record
// names troop kinds; a stand never borrows a skin the operation
// doesn't carry), its clock, and the door payload its kind calls
// for (JOIN a battle, RESPOND to an inbound, GO TO THE PARTY).
//
// What is NOT here, named plainly: RESUPPLY RUNS — no verb, record
// or derivation for a resupply run exists anywhere in game/ today,
// so no stand is invented for one. Wreck sites likewise live
// server-side (wreck-ledger); only the gleaning crews working them
// stand here, as fight/work stands from operationRows.
import type { GameState } from "./types";
import type { RoomTroopKind } from "./rooms-art";
import { expeditionStands } from "./ops-expedition-stands";
import { activeBattles, battlesWindowRows, operationRows } from "./battles-window";
import { crossingsOf, type CrossingKind } from "./crossings";
import { openRallies } from "./war/rallies";
import { allianceOf } from "./war/alliances";
import { TROOP_TYPES, type TroopType } from "./war/troops";
import { TECH_TREE } from "./research";
import type { RaidParty } from "./raids";

export type OperationStandKind =
  | "expedition"
  | "battle"
  | "incoming"
  | "chorus-origin"
  | "rally"
  | "crossing"
  | "fight"
  | "homework";

export interface OperationStand {
  id: string;
  kind: OperationStandKind;
  /** Plant at this zone's site in the tear. */
  zoneId?: string;
  /** Plant at the colony's own node (incoming raids, home work). */
  atColony?: boolean;
  /** Plant on the tear's far edge (crossings, fights abroad — the
   *  ground they stand on is not in this tear). */
  atEdge?: boolean;
  glyph: string;
  label: string;
  detail?: string;
  /** The operation's own troop kinds, where its record names them —
   *  the real skins. Empty where the record names none. */
  figures: RoomTroopKind[];
  /** The stand's clock, in ms (until home / touchdown / launch /
   *  done). Absent where the operation carries no clock. */
  msLeft?: number;
  /** The clock's verb, carved before the time: "back in", "lands
   *  in", "launches in", "left", "arrives in", "ready in". */
  clockWord?: string;
  /** 0..1 along the operation's course, where it has one. */
  progress01?: number;
  /** War-red dressing (battles, inbound, Chorus). */
  hot?: boolean;
  /** JOIN door payload (kind "battle"). */
  battleId?: string;
  /** RESPOND / GO TO THE PARTY door payload (kinds "incoming",
   *  "fight", and raid crossings). */
  raidId?: string;
  /** The crossing's own kind (kind "crossing") — the transit line's
   *  route keys on it: raid legs ride the party door, a solo flight
   *  rides the destination-sheet door, a rally rides the muster
   *  door (TransitLine.tsx's route, carried here whole). */
  crossingKind?: CrossingKind;
  /** The solo crossing's destination world (kind "crossing") —
   *  the crossing-return payload for its sheet door. */
  toWorldId?: string;
  /** RESPOND's own fields (kind "incoming"). */
  respond?: { nodeName: string; landsAt: number };
}

const KIND_SET = new Set<string>(TROOP_TYPES);

/** A raid party's own skins: the troop kinds it actually carries,
 *  heaviest first, at most two cuts standing for the party. */
function raidFigures(raid: RaidParty | undefined): RoomTroopKind[] {
  if (!raid) return [];
  const totals = new Map<TroopType, number>();
  for (const perMember of Object.values(raid.troops ?? {})) {
    for (const [kind, n] of Object.entries(perMember ?? {})) {
      if (n && KIND_SET.has(kind)) {
        const k = kind as TroopType;
        totals.set(k, (totals.get(k) ?? 0) + n);
      }
    }
  }
  return [...totals.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([k]) => k as RoomTroopKind);
}

function raidTroopTotal(raid: RaidParty | undefined): number {
  if (!raid) return 0;
  let total = 0;
  for (const perMember of Object.values(raid.troops ?? {})) {
    for (const n of Object.values(perMember ?? {})) total += n ?? 0;
  }
  return total;
}

/** Every operation standing in the colony right now, composed from
 *  the game's own reads. Pure: (state, now) in, stands out. */
export function operationStands(state: GameState, now: number): OperationStand[] {
  const stands: OperationStand[] = [];
  const raids = state.worldMap?.raids ?? [];
  const raidById = new Map(raids.map((r) => [r.id, r]));

  // — Expeditions out: the proven stand, absorbed unchanged. —
  for (const e of expeditionStands(state.expeditions ?? [], now)) {
    stands.push({
      id: `exp-${e.id}`,
      kind: "expedition",
      zoneId: e.zoneId,
      glyph: "🔭",
      label: e.label,
      detail: `${e.scientists} sci`,
      figures: [],
      msLeft: e.leftMs,
      clockWord: "back in",
      progress01: e.progress01,
    });
  }

  // — Battles on his own fronts: both forces, the clock, JOIN. —
  const rowsById = new Map(battlesWindowRows(state, now).map((r) => [r.id, r]));
  for (const b of activeBattles(state)) {
    const row = rowsById.get(b.id);
    const heroes = (b.attacker.heroSquad?.length ?? 0) + (b.defender.heroSquad?.length ?? 0);
    stands.push({
      id: `battle-${b.id}`,
      kind: "battle",
      zoneId: b.zoneId,
      glyph: "⚔",
      label: `${b.attacker.colonyName} vs ${b.defender.colonyName}`,
      detail: `${Math.trunc(b.attacker.troops)} ⚔ ${Math.max(0, Math.trunc(b.defender.troops))}${row ? ` · ${row.chip}` : ""}${heroes > 0 ? ` · ${heroes} hero${heroes === 1 ? "" : "es"}` : ""}`,
      figures: [],
      msLeft: row?.remainingMs,
      clockWord: "left",
      hot: true,
      battleId: b.id,
    });
  }

  // — Incoming raids + Chorus strikes at the colony's own node. —
  const incoming = (state.worldMap?.incomingRaids ?? []).filter((a) => !a.resolved);
  const strikes = state.chorusStrikes ?? [];
  const strikeByRaid = new Map(strikes.filter((s) => !s.settledAt).map((s) => [s.raidId, s]));
  for (const a of incoming) {
    const strike = strikeByRaid.get(a.raidId);
    stands.push({
      id: `incoming-${a.raidId}`,
      kind: "incoming",
      atColony: true,
      glyph: strike ? "🔥" : "🚨",
      label: strike
        ? `CHORUS STRIKE — grade ${strike.grade}`
        : `Incoming raid — ${a.attackerNames.join(", ") || a.attackerWorldName}`,
      detail: `${a.shipCount} ships · ${a.troopCount} troops`,
      figures: [],
      msLeft: Math.max(0, a.landsAt - now),
      clockWord: "lands in",
      hot: true,
      raidId: a.raidId,
      respond: { nodeName: a.targetOwnerName ?? "the colony", landsAt: a.landsAt },
    });
  }

  // — Chorus origins: the strike stood where it marches FROM, its
  // grade and force named — today it renders as nothing at all. —
  for (const a of incoming) {
    const strike = strikeByRaid.get(a.raidId);
    if (!strike) continue;
    stands.push({
      id: `chorus-origin-${strike.id}`,
      kind: "chorus-origin",
      zoneId: strike.originZoneId,
      glyph: "🔥",
      label: "Chorus strike — marching from here",
      detail: `grade ${strike.grade} · ${Math.trunc(strike.force.troops)} troops`,
      figures: [],
      msLeft: Math.max(0, strike.landsAt - now),
      clockWord: "strikes in",
      hot: true,
    });
  }

  // — Rallies: the flag, the countdown, the pledges — a stand, not
  // a bare glyph. Figures come from the pledges' own deployments
  // where a member picked one (its groups name real troop kinds). —
  const alliance = allianceOf(state, state.gameId ?? "");
  if (alliance) {
    for (const r of openRallies(state, alliance.id)) {
      const pledgedTroops = r.pledges.reduce((a, p) => a + p.troops, 0);
      const kinds: RoomTroopKind[] = [];
      for (const p of r.pledges) {
        for (const g of p.deployment?.groups ?? []) {
          if (KIND_SET.has(g.type) && !kinds.includes(g.type as RoomTroopKind)) {
            kinds.push(g.type as RoomTroopKind);
          }
        }
      }
      stands.push({
        id: `rally-${r.id}`,
        kind: "rally",
        zoneId: r.target.zoneId,
        glyph: "⚑",
        label: r.name,
        detail: `${r.pledges.length} pledge${r.pledges.length === 1 ? "" : "s"} · ${pledgedTroops} troops`,
        figures: kinds.slice(0, 2),
        msLeft: r.launchAt > now ? r.launchAt - now : undefined,
        clockWord: r.launchAt > now ? "launches in" : undefined,
      });
    }
  }

  // — Crossings: ships and parties in flight, stood at the tear's
  // far edge with their course as a filling bar. —
  for (const c of crossingsOf(state, now)) {
    const raid = c.raidId ? raidById.get(c.raidId) : undefined;
    const glyph = c.kind === "solo" ? "🚀" : c.kind === "rally" ? "⚑" : c.kind === "raid-back" ? "↩" : "⚔";
    const label =
      c.kind === "solo"
        ? `You — bound for ${c.toName}`
        : c.kind === "rally"
          ? `${c.rallyName ?? "Rally"} — crossing to ${c.toName}`
          : c.kind === "raid-back"
            ? `${c.purpose === "glean" ? "Glean" : "Raid"} party — homeward to ${c.toName}`
            : `${c.purpose === "glean" ? "Glean" : "Raid"} party — bound for ${c.toName}${c.targetLabel ? ` · ${c.targetLabel}` : ""}`;
    stands.push({
      id: `crossing-${c.id}`,
      kind: "crossing",
      atEdge: true,
      glyph,
      label,
      detail: raid ? `${raidTroopTotal(raid)} troops aboard` : undefined,
      figures: raidFigures(raid),
      msLeft: c.msLeft,
      clockWord: "arrives in",
      progress01: c.progress,
      raidId: c.raidId,
      crossingKind: c.kind,
      toWorldId: c.toWorldId,
    });
  }

  // — Fights abroad: boots on foreign ground (and gleaning crews at
  // their husk) — the GO TO THE PARTY door lands here. —
  for (const f of operationRows(state, now)) {
    if (f.phase !== "fight" && f.phase !== "work") continue;
    const raid = f.raidId ? raidById.get(f.raidId) : undefined;
    stands.push({
      id: `fight-${f.key}`,
      kind: "fight",
      atEdge: true,
      glyph: f.phase === "work" ? "⛏" : "⚔",
      label: `Boots abroad — ${f.kind} on ${f.targetWorldName}`,
      detail: f.targetLabel ?? undefined,
      figures: raidFigures(raid),
      msLeft: f.phase === "work" ? f.msLeft : undefined,
      clockWord: f.phase === "work" ? "of work left" : undefined,
      hot: f.phase === "fight",
      raidId: f.raidId,
    });
  }

  stands.push(...homeWorkStands(state, now));
  return stands;
}

/** HOME WORK — the colony working at home: research on the bench,
 *  armory builds rising, production jobs running, the colony's
 *  queues. All of it already lives in state; none of it rendered in
 *  Operations before this reshape. These stands plant at the Cradle. */
export function homeWorkStands(state: GameState, now: number): OperationStand[] {
  const stands: OperationStand[] = [];

  for (const j of state.researchJobs ?? []) {
    if (j.status !== "researching") continue;
    const tech = TECH_TREE.find((x) => x.id === j.techId);
    stands.push({
      id: `hw-research-${j.id}`,
      kind: "homework",
      atColony: true,
      glyph: "🔬",
      label: `Research — ${tech?.name ?? j.techId}`,
      figures: [],
      msLeft: Math.max(0, j.startedAt + j.durationMs - (j.timeTokenMs ?? 0) - now),
      clockWord: "left",
      progress01: Math.max(0, Math.min(1, (now - j.startedAt) / Math.max(1, j.durationMs))),
    });
  }

  for (const [family, b] of Object.entries(state.armoryBuilds ?? {})) {
    const name = family.replace(/[_-]+/g, " ");
    stands.push({
      id: `hw-armory-${family}`,
      kind: "homework",
      atColony: true,
      glyph: "⚒",
      label: `Armory — ${name} rises to tier ${b.targetTier}`,
      detail: b.queuedTargetTier ? `tier ${b.queuedTargetTier} queued behind it` : undefined,
      figures: [],
      msLeft: Math.max(0, b.doneAt - (b.timeTokenMs ?? 0) - now),
      clockWord: "left",
    });
  }

  for (const j of state.production?.jobs ?? []) {
    stands.push({
      id: `hw-prod-${j.id}`,
      kind: "homework",
      atColony: true,
      glyph: j.forgeBurn ? "🔥" : "⚙",
      label: j.name,
      figures: [],
      msLeft: Math.max(0, j.readyAt - now),
      clockWord: "ready in",
    });
  }

  const q = state.queues;
  if (q) {
    if (q.troops.length > 0) {
      const total = q.troops.reduce((a, x) => a + x.count, 0);
      const kinds: RoomTroopKind[] = [];
      for (const x of q.troops) {
        if (!kinds.includes(x.type as RoomTroopKind)) kinds.push(x.type as RoomTroopKind);
      }
      stands.push({
        id: "hw-queue-troops",
        kind: "homework",
        atColony: true,
        glyph: "🛡",
        label: `Troop line — ${total} mustering`,
        detail: q.troopsWaitingReason,
        figures: kinds.slice(0, 2),
      });
    }
    if (q.research.items.length > 0) {
      const head = TECH_TREE.find((x) => x.id === q.research.items[0]);
      stands.push({
        id: "hw-queue-research",
        kind: "homework",
        atColony: true,
        glyph: "🔬",
        label: `Research stack — ${q.research.items.length} waiting`,
        detail: q.research.waitingReason ?? (head ? `head: ${head.name}` : undefined),
        figures: [],
      });
    }
    if (q.exploration.items.length > 0) {
      stands.push({
        id: "hw-queue-exploration",
        kind: "homework",
        atColony: true,
        glyph: "🧭",
        label: `Exploration line — ${q.exploration.items.length} waiting`,
        detail: q.exploration.waitingReason,
        figures: [],
      });
    }
  }

  return stands;
}

/** The site stands grouped at their zones — a zone can hold several
 *  operations; each stands on its own. */
export function opStandsByZone(stands: OperationStand[]): Map<string, OperationStand[]> {
  const byZone = new Map<string, OperationStand[]>();
  for (const s of stands) {
    if (!s.zoneId) continue;
    const list = byZone.get(s.zoneId);
    if (list) list.push(s);
    else byZone.set(s.zoneId, [s]);
  }
  return byZone;
}
