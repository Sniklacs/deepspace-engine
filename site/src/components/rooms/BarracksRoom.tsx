// BARRACKS — operation 2 (Rooms Integration, Nov 23 2026). Two faces
// on real data, per the checkpoint mapping. NO SQUARES: every Lab
// panel converts to the room's own objects (conversion log in the
// checkpoint).
//
//   CAVE — the iron-ring dial turns the REAL troop roster (TroopsTab's
//     data: war/troops rosterByType/rosterByTier over state.troops).
//     The hologram is the selected troop's own figure (TroopFigure:
//     the Lab cave cut for Draconians, the race's own portrait for
//     every other race — Race-Fit interim, Nov 24 2026); touch-spin
//     by dragging the figure himself — the Draconian Warden carries
//     his true back cut; every other figure has NO back in the game
//     (named gap, carried front, said on the wall).
//     Stats are carved text on the cave wall from real troop numbers
//     (job, range, supply weight, at-home count, tier spread, OFF/DEF
//     from the kind's real weapon family at its built tier). The
//     Bulge pentagon (SVG) is drawn from five real derived numbers;
//     its tap opens the standing drill read (never a cycle — a
//     reading tap holds). The DISTANCE stone cycles figure scale.
//     Radar set in the rock: sweep + the real tower read, tap cycles
//     the range steps.
//   THE LEVEL FLIP (Hans, Nov 23 2026 — "look at all 13 levels… and
//     then we can build them"): a rail of notch stones climbs the
//     cave's left wall, one stone per rung of the REAL ladder
//     (troop-ranks/troop-xp — the game's coded ladder carries 12
//     rungs; the count gap vs the doctrine's 13 is named in the
//     checkpoint, no rung invented). Tap a stone to stand on that
//     stage, or drag the figure himself UP/DOWN to climb/descend
//     (sideways still spins him). The wall carve and the Bulge
//     redraw AT THE STAGE: the XP the stage stands on, how many of
//     yours stand there, and the factors the fight reads (attack,
//     guard divisor, health, speed, Halos, the Aegis at the top).
//     The figure is the kind's one true cut at every rung — per-stage
//     cuts are art owed (named in the checkpoint); his bearing grows
//     a step per rung and his real rank marks are drawn on him (the
//     blue Halos at Elite+, the Aegis ring at the Warmonger).
//   THE MUSTER STONES — building troops IN the Barracks (Hans, same
//     order): tier stones + count stones + a NEED/HAVE/SHORT ledger
//     carved line by line, and the MUSTER stone fires the game's real
//     muster verb (play.tsx's musterTroopsFn — the Troops tab's own
//     door): real cost, real queue (one per type), real garrison cap,
//     real research gates on T2–T4. New cohorts join the real roster
//     at Runt — levels are earned in battle, never bought (the
//     game's own law, troop-xp.ts). A blocked stone is never dead:
//     it carves its reason (locked tier names its research; a busy
//     queue names its ready clock; a short stockpile names the gap).
//   SLEEPING QUARTERS — the second Lab painting as the surface.
//     ARMORY rack: the game's real weapons (armory.ts raceFamilies +
//     state.armory built tiers) hang as tags on the rack; tap a tag
//     or drag the rack to turn it; OFF/DEF read on the weapon's tag.
//     OFFICER'S FIELD SLATE: the mini flick-field on the table's own
//     surface — groups of the first standby formation's real plan
//     (formation-plan defaultPlanForFormation when unsaved), figures
//     dragged on the table, the SAVE stone fires the real
//     saveFormationPlanFn through play.tsx's act() plumbing.
//     POSTS: post stones at the quarters' foot — the game's real
//     appointable posts (escort.ts ESCORT_FIELDS); the bench stands
//     as name stones of the earned roster beside the post; appoint /
//     stand-down fire assignFieldHeroFn (one hero, one post — the
//     game's own rules, enforced server-side). The Lab's
//     OFFICER/DRILL/QUARTERMASTER posts do not exist as such in the
//     game; the six real fields stand instead (named in checkpoint).
//     The Bulge sub-door → Mail (its ruled home). Doors in the walls
//     = camp doors. Leave = the cave mouth (the shell's door).
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as RPointerEvent } from "react";
import OperationsRoomShell from "../OperationsRoomShell";
import type { GameState } from "../../game/types";
import type { Tab } from "../../game/nav-slots";
import {
  TROOP_JOBS, TROOP_RANGE_M, TROOP_TIERS, label, rosterByTier, rosterByType, rosterCount,
  supplyWeight, tierPowerMult, musterCost, musterDurationMs, tierGateLabel, tierUnlocked,
  homeGarrisonCap, type TroopType, type TroopTier,
} from "../../game/war/troops";
import { RANK_LEVEL_COUNT, RANK_MAX, ELITE_RANK, rankName, halosAt } from "../../game/war/troop-ranks";
import {
  TROOP_XP_THRESHOLDS, rankAttackMul, rankDefenseDivisor, rankHealthScale, rankSpeedMul, rankGroupsFor,
  musterAttackMul, musterDefenseDivisor,
} from "../../game/war/troop-xp";
import { cradleTier } from "../../game/engine";
import { getMusterTech } from "../../game/research";
import { troopQueueLedger } from "../../game/queues";
import { raceFamilies, weaponStats, modelName, type WeaponType, type WeaponTier } from "../../game/armory";
import { ESCORT_FIELDS, assignedEscortId, type EscortFieldId } from "../../game/escort";
import { HERO_BY_ID } from "../../game/heroes-data";
import { recommendedFieldsFor } from "../../game/hero-placement";
import { defaultPlanForFormation } from "../../game/formation-plan";
import type { FormationPlan, FormationPlanGroup } from "../../game/formations";
import { radarTowerHeld } from "../../game/ground/ground-radar";
import { BARRACKS_SKINS, BARRACKS_TROOP_CUTS, roomHasLabPainting, roomSkinResolution, troopPortraitUrl } from "../../game/rooms-art";
import TroopFigure from "../TroopFigure";
/** The true 3D hologram — lazy, so three.js loads only when a cave
 *  actually stands a real model (every kind, every race — Nov 29). */
const CaveHologram3D = lazy(() => import("../CaveHologram3D"));
import { WORLD_CONFIG_PUBLIC } from "../../game/world-config";

/** Cave order — the Lab band's order. */
const BAND: TroopType[] = ["warden", "bulwark", "longeye", "reaver", "thunder"];

/** THE CAVE STANDS — every race's every troop kind that has a painted
 *  3D model, standing as a true hologram (Nov 29 2026 widening). The
 *  Grays and Nephilim Wardens point at their proven holo exports;
 *  the rest at the reduced painted GLBs. */
const TROOP_HOLO_3D: Partial<Record<string, Partial<Record<TroopType, string>>>> = {
  watchers: {
    warden: "/art/troops/watchers-warden-holo.glb",
    bulwark: "/art/troops/watchers-bulwark-holo.glb",
    longeye: "/art/troops/watchers-longeye-holo.glb",
    reaver: "/art/troops/watchers-reaver-holo.glb",
    thunder: "/art/troops/watchers-thunder-holo.glb",
  },
  grays: {
    warden: "/art/troops/grays-warden-holo.glb",
    bulwark: "/art/troops/grays-bulwark-holo.glb",
    longeye: "/art/troops/grays-longeye-holo.glb",
    reaver: "/art/troops/grays-reaver-holo.glb",
    thunder: "/art/troops/grays-thunder-holo.glb",
  },
  nephilim: {
    warden: "/art/troops/nephilim-warden-holo.glb",
    bulwark: "/art/troops/nephilim-bulwark-holo.glb",
    longeye: "/art/troops/nephilim-longeye-holo.glb",
    reaver: "/art/troops/nephilim-reaver-holo.glb",
    thunder: "/art/troops/nephilim-thunder-holo.glb",
  },
  anunnaki: {
    warden: "/art/troops/anunnaki-warden-holo.glb",
    bulwark: "/art/troops/anunnaki-bulwark-holo.glb",
    longeye: "/art/troops/anunnaki-longeye-holo.glb",
    reaver: "/art/troops/anunnaki-reaver-holo.glb",
    thunder: "/art/troops/anunnaki-thunder-holo.glb",
  },
  ashtar: {
    warden: "/art/troops/ashtar-warden-holo.glb",
    bulwark: "/art/troops/ashtar-bulwark-holo.glb",
    longeye: "/art/troops/ashtar-longeye-holo.glb",
    reaver: "/art/troops/ashtar-reaver-holo.glb",
    thunder: "/art/troops/ashtar-thunder-holo.glb",
  },
  draconians: {
    warden: "/art/troops/draconians-warden-holo.glb",
    bulwark: "/art/troops/draconians-bulwark-holo.glb",
    longeye: "/art/troops/draconians-longeye-holo.glb",
    reaver: "/art/troops/draconians-reaver-holo.glb",
    thunder: "/art/troops/draconians-thunder-holo.glb",
  },
};
/** Each troop kind's weapon family (the same five war roles). */
const FAMILY_OF: Record<TroopType, WeaponType> = {
  bulwark: "frontline", reaver: "assault", longeye: "precision", thunder: "siege", warden: "engine",
};
const CUT_OF: Record<TroopType, string> = {
  warden: BARRACKS_TROOP_CUTS.wardenFront, bulwark: BARRACKS_TROOP_CUTS.bulwark,
  longeye: BARRACKS_TROOP_CUTS.longeye, reaver: BARRACKS_TROOP_CUTS.reaver, thunder: BARRACKS_TROOP_CUTS.thunder,
};
const DISTANCES = [
  { name: "NEAR · FULL", scale: 1 },
  { name: "FIELD · 220", scale: 0.62 },
  { name: "FAR · 110", scale: 0.4 },
] as const;
const RADAR_STEPS = ["×1", "×2", "×4"] as const;
const FIELD_LABEL: Record<EscortFieldId, string> = {
  helm: "the Helm", exploration: "Exploration", barracks: "the Barracks",
  sanctuary: "the Sanctuary", lab: "the Lab", beachhead: "the Beachhead",
};

export default function BarracksRoom({
  state, now, raceId, onLeave, onNavigate, onOpenMailbox, onAssignField, onSaveFormationPlan, onMuster,
  onQueueTroops, onDropQueuedTroops, onClearTroopQueue,
}: {
  state: GameState;
  now: number;
  raceId?: string | null;
  onLeave: () => void;
  onNavigate: (tab: Tab) => void;
  onOpenMailbox: () => void;
  onAssignField: (field: EscortFieldId, heroId: string | null) => void;
  onSaveFormationPlan: (formationId: string, plan: FormationPlan) => void;
  /** The game's real muster verb — play.tsx wires musterTroopsFn,
   *  the same door the Troops tab fires. */
  onMuster: (type: TroopType, count: number, tier?: TroopTier) => void;
  /** THE BUILD QUEUE (Hans, Nov 26 2026) — play.tsx wires queuesFn:
   *  line a muster up behind the running lines; it starts (and is
   *  charged) when its line frees, inside the 24-hour queue clock. */
  onQueueTroops?: (type: TroopType, count: number, tier?: TroopTier) => void;
  onDropQueuedTroops?: (itemId: string) => void;
  onClearTroopQueue?: () => void;
}) {
  const [face, setFace] = useState<"cave" | "quarters">("cave");
  const labPainting = roomHasLabPainting("barracks", raceId);
  /** The skin this stage actually stands on — a "race-family"
   *  source means the race's troops banner stands in as a holding
   *  skin for the owed cave painting, and the room names it on a
   *  plate (the Shipyard pattern, never silently). */
  const skin = roomSkinResolution("barracks", raceId);
  const skinRace = (raceId ?? WORLD_CONFIG_PUBLIC.raceLock ?? "").trim().toLowerCase();
  const skinRaceName = skinRace ? skinRace.charAt(0).toUpperCase() + skinRace.slice(1) : "";
  return (
    <OperationsRoomShell room="barracks" raceId={raceId} title="Barracks"
      sub={face === "cave" ? "The Cave — the band lives here" : "Sleeping Quarters — rack, slate and posts"} onLeave={onLeave}>
      {face === "quarters" && labPainting ? (
        <img src={BARRACKS_SKINS.quarters} alt="" aria-hidden="true" draggable={false}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover" />
      ) : null}
      {face === "cave"
        ? <Cave state={state} now={now} onMuster={onMuster} onQueueTroops={onQueueTroops} onDropQueuedTroops={onDropQueuedTroops} onClearTroopQueue={onClearTroopQueue} onToQuarters={() => setFace("quarters")} />
        : <Quarters state={state} onToCave={() => setFace("cave")} onNavigate={onNavigate}
            onOpenMailbox={onOpenMailbox} onAssignField={onAssignField} onSaveFormationPlan={onSaveFormationPlan} />}
      {/* HOLDING SKIN PLATE — stands only where the race's troops
          banner stands in for the owed cave painting; the true Lab
          painting needs no plate. */}
      {skin.source === "race-family" ? (
        <p className="pointer-events-none absolute left-1/2 top-[1.5%] w-[88%] -translate-x-1/2 text-center text-[11px] font-semibold text-white/70"
          data-testid="barracks-holding-skin" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
          Holding skin — the {skinRaceName} troops banner stands in for the barracks until her own cave painting is drawn.
        </p>
      ) : null}
    </OperationsRoomShell>
  );
}

// ============================================================================
// THE CAVE
// ============================================================================
/** Muster counts the count-stones offer — the band raised by hand. */
const MUSTER_COUNTS = [5, 10, 25, 50, 100] as const;

/** "25m" / "2h 05m" / "1d 3h" — the muster clocks, carved plain. */
function fmtSpan(ms: number): string {
  if (ms <= 0) return "now";
  const m = Math.floor(ms / 60000);
  if (m < 60) return `${Math.max(1, m)}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${String(m % 60).padStart(2, "0")}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

function Cave({ state, now, onMuster, onQueueTroops, onDropQueuedTroops, onClearTroopQueue, onToQuarters }: {
  state: GameState;
  now: number;
  onMuster: (type: TroopType, count: number, tier?: TroopTier) => void;
  onQueueTroops?: (type: TroopType, count: number, tier?: TroopTier) => void;
  onDropQueuedTroops?: (itemId: string) => void;
  onClearTroopQueue?: () => void;
  onToQuarters: () => void;
}) {
  const [idx, setIdx] = useState(0);
  const [facing, setFacing] = useState(0); // degrees, drag-spin on the figure himself
  // THE BULGE DRILL: tapping the pentagon opens its standing drill
  // read (Hans, Nov 23 2026 — a reading tap HOLDS; it never cycles,
  // never advances, never throws the information away). The wall
  // pentagon itself no longer changes size on tap — that cycling was
  // the defect he graded "worthless."
  const [bulgeOpen, setBulgeOpen] = useState(false);
  const [distIdx, setDistIdx] = useState(0);
  const [radarIdx, setRadarIdx] = useState(0);
  // THE FLIP: the ladder rung the commander is standing on.
  const [stage, setStage] = useState(0);
  // THE MUSTER STONES: chosen tier + count, and the carved word the
  // stones answer with (a fired muster, or the reason one can't fire).
  const [mTier, setMTier] = useState<TroopTier>(1);
  const [mCount, setMCount] = useState<number>(25);
  const [note, setNote] = useState<string | null>(null);
  const kind = BAND[idx];
  const roster = state.troops?.home.roster ?? null;
  const byType = roster ? rosterByType(roster) : null;
  const byTier = roster ? rosterByTier(roster) : null;
  const count = byType ? byType[kind] : 0;
  const tiers = byTier ? byTier[kind] : { 1: 0, 2: 0, 3: 0, 4: 0 };
  // The colony's race, resolved the way the standing surfaces resolve
  // a null state.race (CommandOverview / CradleOverview): the player's
  // race, else this race-locked world's own race, else the default.
  const race = state.race ?? WORLD_CONFIG_PUBLIC.raceLock ?? "watchers";
  const fam = FAMILY_OF[kind];
  const builtTier = (state.armory?.[fam]?.tier ?? 0) as number;
  const wstats = weaponStats(fam, Math.max(1, Math.min(4, builtTier)) as WeaponTier);
  const avgTier = count > 0 ? (tiers[1] * 1 + tiers[2] * 2 + tiers[3] * 3 + tiers[4] * 4) / count : 1;
  const towerHeld = useMemo(
    () => (state.beachheads ?? []).some((bh) => radarTowerHeld(bh, state.gameId ?? "")),
    [state.beachheads, state.gameId],
  );

  // ---- THE LADDER, read for this kind --------------------------------
  // How many of this kind stand on each rung (all tiers together).
  const atStage = useMemo(() => {
    const out = new Array<number>(RANK_LEVEL_COUNT).fill(0);
    if (!roster) return out;
    for (const tr of TROOP_TIERS) {
      for (const g of rankGroupsFor(roster, kind, tr)) out[g.rank] += g.count;
    }
    return out;
  }, [roster, kind]);
  /** The rung most of this kind stand on — where the flip opens. */
  const homeStage = useMemo(() => {
    let best = 0;
    for (let l = 1; l < RANK_LEVEL_COUNT; l++) if (atStage[l] > atStage[best]) best = l;
    return best;
  }, [atStage]);
  // On the first standing, the flip opens where this kind stands.
  useEffect(() => { setStage(homeStage); }, [kind]); // eslint-disable-line react-hooks/exhaustive-deps
  const standingHere = atStage[stage] ?? 0;
  const stageHalos = halosAt(stage);
  const fx = (n: number) => `×${n.toFixed(2)}`;

  // ---- THE MUSTER, read whole ---------------------------------------
  const techs = state.techsResearched ?? [];
  const supplies = Math.floor(state.resources?.supplies ?? 0);
  const queue = state.troops?.home.musterQueue ?? [];
  const queuedOrder = queue.find((o) => o.type === kind) ?? null;
  const queuedCount = queue.reduce((s, o) => s + o.count, 0);
  const totalHome = roster ? rosterCount(roster) : 0;
  const cap = homeGarrisonCap(cradleTier(state));
  const roomLeft = cap - totalHome - queuedCount;
  const mCost = musterCost(kind, mCount, mTier);
  const mMs = musterDurationMs(mCount, mTier);
  const shortSupplies = Math.max(0, mCost - supplies);
  const tierOpen = tierUnlocked(techs, mTier);
  const gateTechId = tierGateLabel(mTier);
  const gateName = gateTechId ? getMusterTech(gateTechId).name : null;

  // RACE-FIT (interim, Nov 24 2026): the band stands on the race's
  // own portrait where one resolves (TroopFigure); the Lab cave cuts
  // stand only for Draconians. The Warden's true back belongs to the
  // Lab set — on a portrait world no back was drawn for any kind, so
  // his front is carried around like the other four (said on the
  // wall below, in the portrait set's own words).
  const portrait = troopPortraitUrl(kind, race);
  // THE TRUE MODELS (Nov 25–26 2026; EVERY KIND, EVERY RACE —
  // Nov 29 2026, Hans: "all the skins need to be added"): the painted
  // troops stand in their caves as real 3D holograms. The Nephilim
  // and Grays Wardens keep their proven holo exports; every other
  // kind and race stands on its painted model's reduced GLB, copied
  // in from the troop model line. A kind with no model yet keeps the
  // flat road below.
  const holo3dUrl = TROOP_HOLO_3D[race]?.[kind] ?? null;
  const isHolo3D = holo3dUrl !== null;
  const hasBack = portrait === null && kind === "warden";
  const showBack = hasBack && facing > 120 && facing < 240;
  const squash = Math.abs(Math.cos((facing * Math.PI) / 180));
  const figDrag = useRef<{ x: number; last: number; y: number; accY: number } | null>(null);
  const dialDrag = useRef<{ x: number; acc: number } | null>(null);

  // Bulge pentagon — five axes, every one a real number of this kind
  // AT THE STAGE the commander stands on: his power and speed climb
  // the ladder, Numbers counts his own standing on this rung.
  const axes = [
    { name: "Power", v: Math.min(1, (supplyWeight(kind) * tierPowerMult(Math.round(avgTier)) * rankAttackMul(stage)) / 9) },
    { name: "Range", v: TROOP_RANGE_M[kind] / 1000 },
    { name: "Numbers", v: count > 0 ? standingHere / count : 0 },
    { name: "Speed", v: rankSpeedMul(stage) / 1.5 },
    { name: "Rank", v: rankAttackMul(stage) / 1.4 },
  ];
  // Pentagon geometry: shape radius 34 in a widened frame
  // (viewBox -28 -16 156 132) so the vertices AND their labels stand
  // INSIDE the drawing. The shipped geometry drew radius 62–80 in a
  // 100-unit frame — the pentagon and its words were clipped off the
  // edges before anyone tried to read them.
  const bulgeScale = 34;
  const pts = axes.map((a, i) => {
    const ang = (i / 5) * Math.PI * 2 - Math.PI / 2;
    return `${50 + Math.cos(ang) * a.v * bulgeScale},${50 + Math.sin(ang) * a.v * bulgeScale}`;
  }).join(" ");
  /** Pentagon ring points at any radius — wall and drill share them. */
  const ringAt = (scale: number) => axes.map((_, i) => {
    const ang = (i / 5) * Math.PI * 2 - Math.PI / 2;
    return `${50 + Math.cos(ang) * scale},${50 + Math.sin(ang) * scale}`;
  }).join(" ");

  const pickKind = (i: number) => {
    setIdx(i);
    setFacing(0);
    setNote(null);
    // The flip opens where most of the new kind stand.
    const r = state.troops?.home.roster ?? null;
    if (r) {
      const counts = new Array<number>(RANK_LEVEL_COUNT).fill(0);
      for (const tr of TROOP_TIERS) for (const g of rankGroupsFor(r, BAND[i], tr)) counts[g.rank] += g.count;
      let best = 0;
      for (let l = 1; l < RANK_LEVEL_COUNT; l++) if (counts[l] > counts[best]) best = l;
      setStage(best);
    } else setStage(0);
  };
  const step = (d: number) => pickKind((idx + d + BAND.length) % BAND.length);

  /** The MUSTER stone's answer — fires the real verb, or carves why not. */
  const fireMuster = () => {
    if (!tierOpen) {
      setNote(`Tier ${mTier} is locked — research «${gateName ?? gateTechId}» in the Lab to open it.`);
      return;
    }
    if (queuedOrder) {
      setNote(`A ${label(kind)} muster is already training — ready in ${fmtSpan(queuedOrder.completesAt - now)}. One queue per kind.`);
      return;
    }
    if (shortSupplies > 0) {
      setNote(`SHORT — ${shortSupplies.toLocaleString()} more supplies and the stone fires. Run explorations or claim devotion.`);
      return;
    }
    if (mCount > roomLeft) {
      setNote(`No room — the garrison cap is ${cap} and ${Math.max(0, roomLeft)} places stand open. Raise the Cradle or spend troops.`);
      return;
    }
    setNote(`Mustering — ${mCount} ${label(kind)} at Tier ${mTier} take their places in ${fmtSpan(mMs)}. They join as Runts; their levels are earned in battle.`);
    onMuster(kind, mCount, mTier);
  };

  /** THE LINE-UP stone (Hans, Nov 26 2026) — the same pick, queued:
   *  the order stands in the build line and starts when its kind's
   *  line frees; supplies are charged when it STARTS, never now, so
   *  a short purse lines up anyway and the line holds with its reason
   *  carved on the ledger until the purse fills. */
  const fireQueue = () => {
    if (!onQueueTroops) return;
    if (!tierOpen) {
      setNote(`Tier ${mTier} is locked — research «${gateName ?? gateTechId}» in the Lab to open it.`);
      return;
    }
    setNote(`Lined up — ${mCount} ${label(kind)} at Tier ${mTier} stand in the build queue. They start when the line frees; the queue's clock holds ${queueLedger.workSpan} of work, room for ${queueLedger.roomSpan} more.`);
    onQueueTroops(kind, mCount, mTier);
  };
  const queueLedger = troopQueueLedger(state, now);

  return (
    <>
      {/* ghost figures at the cave edges — tap to step the band */}
      {(["prev", "next"] as const).map((side) => {
        const g = BAND[(idx + (side === "prev" ? -1 : 1) + BAND.length) % BAND.length];
        return (
          <button key={side} type="button" data-testid={`cave-ghost-${side}`}
            aria-label={`Turn the band to the ${label(g)}`}
            onClick={() => step(side === "prev" ? -1 : 1)}
            className={`absolute bottom-[24%] w-[13%] touch-manipulation bg-transparent opacity-45 active:opacity-80 ${side === "prev" ? "left-[1.5%]" : "right-[1.5%]"}`}>
            <TroopFigure kind={g} raceId={race} draconianSrc={CUT_OF[g]} className="block w-full" />
          </button>
        );
      })}

      {/* THE NOTCH RAIL — one stone per rung of the ladder, climbing
          the cave's left wall (Runt at the foot, Warmonger at the
          top). Tap a stone to stand on that stage. */}
      <div className="absolute left-[0.8%] top-[43%] flex h-[36%] flex-col-reverse items-center justify-between"
        data-testid="cave-notch-rail" role="group" aria-label="The ladder — notch stones, one per level">
        {Array.from({ length: RANK_LEVEL_COUNT }, (_, l) => (
          <button key={l} type="button" data-testid={`cave-notch-${l}`}
            aria-label={`Stand on ${rankName(l)} — level ${l + 1} of ${RANK_LEVEL_COUNT}`}
            aria-pressed={stage === l}
            onClick={() => setStage(l)}
            className="touch-manipulation bg-transparent p-0.5">
            <span aria-hidden="true" className="block rounded-full"
              style={{
                width: stage === l ? 13 : 8, height: stage === l ? 13 : 8,
                background: stage === l ? "#ffb35c" : l >= ELITE_RANK ? "rgba(125,211,252,.55)" : "rgba(255,255,255,.28)",
                boxShadow: stage === l ? "0 0 10px rgba(255,150,60,.9)" : l >= ELITE_RANK ? "0 0 6px rgba(125,211,252,.5)" : undefined,
              }} />
          </button>
        ))}
        <span aria-hidden="true" className="text-[9px] font-bold uppercase tracking-widest text-white/45"
          style={{ writingMode: "vertical-rl", textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>the ladder</span>
      </div>

      {/* THE HOLOGRAM — touch-spin by dragging the figure himself;
          drag him UP or DOWN to climb and descend the ladder */}
      <div className="absolute bottom-[17.5%] left-[6%] w-[38%] max-w-[300px] touch-none select-none"
        data-testid="cave-hologram"
        onPointerDown={(e: RPointerEvent<HTMLDivElement>) => { figDrag.current = { x: e.clientX, last: e.clientX, y: e.clientY, accY: 0 }; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); }}
        onPointerMove={(e: RPointerEvent<HTMLDivElement>) => {
          if (!figDrag.current) return;
          const dx = e.clientX - figDrag.current.last; figDrag.current.last = e.clientX;
          setFacing((f) => ((f + dx * 0.9) % 360 + 360) % 360);
          figDrag.current.accY += figDrag.current.y - e.clientY; figDrag.current.y = e.clientY;
          if (Math.abs(figDrag.current.accY) > 34) {
            const d = figDrag.current.accY > 0 ? 1 : -1;
            setStage((s) => Math.min(RANK_MAX, Math.max(0, s + d)));
            figDrag.current.accY = 0;
          }
        }}
        onPointerUp={() => { figDrag.current = null; }}>
        {/* His real rank marks, drawn on the hologram: the blue Halos
            at Elite and above; the Aegis ring at the Warmonger. */}
        {stageHalos > 0 && (
          <svg aria-hidden="true" viewBox="0 0 100 30" className="pointer-events-none absolute -top-3 left-1/2 z-10 w-[62%] -translate-x-1/2"
            style={{ filter: "drop-shadow(0 0 6px rgba(125,211,252,.8))" }}>
            {Array.from({ length: stageHalos }, (_, i) => (
              <ellipse key={i} cx="50" cy={8 + i * 7} rx={34 - i * 5} ry="5.5" fill="none" stroke="rgba(125,211,252,.9)" strokeWidth="2.4" />
            ))}
          </svg>
        )}
        {stage >= RANK_MAX && (
          <span aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 rounded-full"
            style={{ boxShadow: "inset 0 0 34px rgba(255,179,92,.4), 0 0 26px rgba(255,179,92,.30)" }} />
        )}
        {holo3dUrl ? (
          <Suspense fallback={null}>
            <CaveHologram3D
              modelUrl={holo3dUrl}
              facing={facing}
              fallbackSrc={portrait ?? CUT_OF[kind]}
              alt={`${label(kind)} hologram — drag him to turn him, drag up or down to climb the ladder`}
              className="block w-full"
              style={{
                transform: `scale(${DISTANCES[distIdx].scale * (0.9 + (stage / RANK_MAX) * 0.18)})`,
                transformOrigin: "bottom center",
                filter: "drop-shadow(0 0 18px rgba(96,180,255,.45)) drop-shadow(0 8px 10px rgba(0,0,0,.6))",
              }} />
          </Suspense>
        ) : (
          <TroopFigure kind={kind} raceId={race} draconianSrc={CUT_OF[kind]}
            srcOverride={showBack ? BARRACKS_TROOP_CUTS.wardenBack : undefined}
            alt={`${label(kind)} hologram — drag him to turn him, drag up or down to climb the ladder`}
            className="block w-full"
            style={{
              transform: `scale(${DISTANCES[distIdx].scale * (0.9 + (stage / RANK_MAX) * 0.18)}) scaleX(${0.25 + 0.75 * squash})`,
              transformOrigin: "bottom center",
              filter: "drop-shadow(0 0 18px rgba(96,180,255,.45)) drop-shadow(0 8px 10px rgba(0,0,0,.6))",
            }} />
        )}
        <p className="mt-1 text-center text-[11px] font-bold text-amber-100/85" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
          {rankName(stage)} · level {stage + 1} of {RANK_LEVEL_COUNT}
        </p>
        <p className="text-center text-[11px] text-sky-200/70" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
          drag him sideways to turn him · up or down to climb the ladder
          {isHolo3D ? " — a true model stands here now: turn him all the way around, he has a real back" : hasBack ? "" : portrait !== null
            ? " — no back was drawn for his race's portrait set; his front is carried around (named on the wall)"
            : " — no back cut was ever drawn for this kind; his front is carried around (named on the wall)"}
        </p>
      </div>

      {/* STATS CARVED ON THE WALL — text in the rock, right of the figure */}
      <div className="absolute right-[6.5%] top-[14.8%] w-[42.5%] max-w-[340px]" data-testid="cave-carve">
        <p className="text-xl font-black uppercase tracking-wide text-amber-50" style={{ textShadow: "0 2px 10px rgba(0,0,0,.95)" }}>{label(kind)}</p>
        <p className="text-[13px] font-semibold text-sky-200/90" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>{TROOP_JOBS[kind]}</p>
        {/* THE STAGE CARVE — the rung he stands on, and what it is worth */}
        <p className="mt-1.5 text-[13px] font-bold text-amber-100" data-testid="cave-stage-carve" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
          {rankName(stage)} — level {stage + 1} of {RANK_LEVEL_COUNT}
          {stageHalos > 0 ? <span className="text-sky-200"> · {stageHalos} Halo{stageHalos > 1 ? "s" : ""}</span> : null}
        </p>
        <p className="text-[12px] leading-snug text-white/75" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
          {stage === 0
            ? "Where every soldier starts — battle XP is the only road up."
            : `Stands on ${TROOP_XP_THRESHOLDS[stage].toLocaleString()} battle XP, fought for and survived.`}
          {stage >= RANK_MAX ? " Carries the Shield of Aegis — twice his health, spent before he bleeds." : ""}
        </p>
        <dl className="mt-2 space-y-0.5 text-[14px] leading-snug text-white/90" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
          <div className="flex justify-between gap-2"><dt>Yours here</dt><dd className="font-bold text-amber-100">{standingHere}</dd></div>
          {/* Attack and Guard compose the SELECTED muster tier (the
              fight's own damage composition — musterAttackMul /
              musterDefenseDivisor in troop-xp.ts): tap T2 below and
              these two move to ×1.5, T3 ×2.2, T4 ×3.2. Health and
              Speed stay rank-only — combat never tier-scales them. */}
          <div className="flex justify-between gap-2"><dt>Attack</dt><dd className="font-bold text-white">{fx(musterAttackMul(stage, mTier))}</dd></div>
          <div className="flex justify-between gap-2"><dt>Guard ÷</dt><dd className="font-bold text-white">{fx(musterDefenseDivisor(stage, mTier))}</dd></div>
          <div className="flex justify-between gap-2"><dt>Health</dt><dd className="font-bold text-white">{fx(rankHealthScale(stage))}</dd></div>
          <div className="flex justify-between gap-2"><dt>Speed</dt><dd className="font-bold text-white">{fx(rankSpeedMul(stage))}</dd></div>
          <div className="flex justify-between gap-2"><dt>At home</dt><dd className="font-bold text-white">{count}</dd></div>
          <div className="flex justify-between gap-2"><dt>Tiers</dt><dd className="font-bold text-white">{[1, 2, 3, 4].filter((t) => tiers[t as 1] > 0).map((t) => `T${t} ×${tiers[t as 1]}`).join(" · ") || "—"}</dd></div>
          <div className="flex justify-between gap-2"><dt>Range · weight</dt><dd className="font-bold text-white">{TROOP_RANGE_M[kind]} m · {supplyWeight(kind)}</dd></div>
          <div className="flex justify-between gap-2"><dt>OFF · {raceFamilies(race)[FAMILY_ORDER(fam)]?.name ?? fam}</dt><dd className="font-bold text-white">{wstats.power}</dd></div>
          <div className="flex justify-between gap-2"><dt>DEF · guard</dt><dd className="font-bold text-white">{wstats.guard}</dd></div>
          <div className="flex justify-between gap-2"><dt>Weapon tier built</dt><dd className="font-bold text-white">{builtTier > 0 ? `T${builtTier}` : "not built"}</dd></div>
        </dl>
      </div>

      {/* THE BULGE — stands on the wall over the figure's shoulder,
          the one stretch of cave wall nothing else works (the drive
          shots convicted two earlier spots: inside the carve it
          overflowed the panel; under the carve it collided with the
          muster stones). Its words stand on a dark rock backing with
          outlined type. TAP = the drill read opens and STAYS (never
          a cycle, never an advance). */}
      <div className="absolute left-[18.5%] top-[22%] w-[132px] text-center" data-testid="cave-bulge-stand">
        <button type="button" data-testid="cave-bulge" aria-label="The Bulge — tap to read it standing"
          onClick={() => setBulgeOpen(true)}
          className="touch-manipulation bg-transparent">
          <svg viewBox="-28 -16 156 132" className="block w-full" style={{ filter: "drop-shadow(0 2px 8px rgba(0,0,0,.8))" }} aria-hidden="true">
            <ellipse cx="50" cy="50" rx="52" ry="50" fill="rgba(8,6,4,.62)" />
            <polygon points={ringAt(bulgeScale)} fill="none" stroke="rgba(255,255,255,.3)" strokeWidth="0.7" />
            <polygon points={ringAt(bulgeScale * 0.55)} fill="none" stroke="rgba(255,255,255,.14)" strokeWidth="0.6" />
            <polygon points={pts} fill="rgba(255,150,60,.38)" stroke="#ffb35c" strokeWidth="1.4" />
            {axes.map((a, i) => {
              const ang = (i / 5) * Math.PI * 2 - Math.PI / 2;
              const lx = 50 + Math.cos(ang) * 47, ly = 50 + Math.sin(ang) * 47;
              const anchor = lx > 58 ? "start" : lx < 42 ? "end" : "middle";
              return (
                <text key={a.name} x={lx} y={ly} textAnchor={anchor} dominantBaseline="middle"
                  fill="#ffe9c4" stroke="rgba(0,0,0,.9)" strokeWidth="0.4" paintOrder="stroke" fontSize="10.5" fontWeight="700">
                  {a.name} {Math.round(a.v * 100)}
                </text>
              );
            })}
          </svg>
        </button>
        <p className="text-[11px] font-semibold leading-tight text-amber-100/75" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
          tap the Bulge — the read stands until you put it back
        </p>
      </div>

      {/* THE BULGE DRILL — the pentagon's standing read, on a basalt
          slab in the cave's own skin. Opened by the pentagon's tap;
          closed ONLY by its own back stone. Nothing here advances
          the band, the flip, or the room — the information stays. */}
      {bulgeOpen && (
        <div className="absolute inset-x-[3%] top-[13%] z-30 max-h-[80%] overflow-y-auto px-4 py-3"
          data-testid="cave-bulge-drill"
          style={{
            background: "linear-gradient(168deg, rgba(26,20,13,.97), rgba(10,8,5,.98))",
            borderRadius: "26px 34px 24px 30px / 30px 24px 34px 26px",
            boxShadow: "inset 0 0 30px rgba(0,0,0,.85), 0 6px 30px rgba(0,0,0,.7)",
          }}>
          <p className="text-center text-[17px] font-black uppercase tracking-wide text-amber-50" style={{ textShadow: "0 2px 10px rgba(0,0,0,.95)" }}>
            {label(kind)} — the Bulge
          </p>
          <p className="text-center text-[13px] font-semibold text-sky-200/90" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
            at {rankName(stage)} · level {stage + 1} of {RANK_LEVEL_COUNT}
          </p>
          <svg viewBox="-28 -16 156 132" className="mx-auto block" style={{ width: "min(270px, 82%)" }} aria-hidden="true">
            <polygon points={ringAt(bulgeScale)} fill="none" stroke="rgba(255,255,255,.3)" strokeWidth="0.7" />
            <polygon points={ringAt(bulgeScale * 0.55)} fill="none" stroke="rgba(255,255,255,.14)" strokeWidth="0.6" />
            <polygon points={pts} fill="rgba(255,150,60,.38)" stroke="#ffb35c" strokeWidth="1.4" />
            {axes.map((a, i) => {
              const ang = (i / 5) * Math.PI * 2 - Math.PI / 2;
              const lx = 50 + Math.cos(ang) * 47, ly = 50 + Math.sin(ang) * 47;
              const anchor = lx > 58 ? "start" : lx < 42 ? "end" : "middle";
              return (
                <text key={a.name} x={lx} y={ly} textAnchor={anchor} dominantBaseline="middle"
                  fill="#ffe9c4" stroke="rgba(0,0,0,.9)" strokeWidth="0.4" paintOrder="stroke" fontSize="10.5" fontWeight="700">
                  {a.name} {Math.round(a.v * 100)}
                </text>
              );
            })}
          </svg>
          {/* The five axes in plain words — one fact per line, at a
              size a healing eye reads standing in the room. */}
          <dl className="mx-auto mt-1 max-w-[340px] space-y-1 text-[15px] leading-snug text-white/90" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
            <div className="flex justify-between gap-3"><dt>Power</dt><dd className="font-bold text-amber-100">strike weight ×{(supplyWeight(kind) * tierPowerMult(Math.round(avgTier)) * rankAttackMul(stage)).toFixed(1)}</dd></div>
            <div className="flex justify-between gap-3"><dt>Range</dt><dd className="font-bold text-amber-100">{TROOP_RANGE_M[kind]} m</dd></div>
            <div className="flex justify-between gap-3"><dt>Numbers</dt><dd className="font-bold text-amber-100">{standingHere} of your {count} stand here</dd></div>
            <div className="flex justify-between gap-3"><dt>Speed</dt><dd className="font-bold text-amber-100">{fx(rankSpeedMul(stage))} of a Runt's pace, and climbing</dd></div>
            <div className="flex justify-between gap-3"><dt>Rank</dt><dd className="font-bold text-amber-100">attack {fx(rankAttackMul(stage))} · guard ÷{rankDefenseDivisor(stage).toFixed(2)} · health {fx(rankHealthScale(stage))}</dd></div>
            <div className="flex justify-between gap-3"><dt>Stage XP</dt><dd className="font-bold text-amber-100">{TROOP_XP_THRESHOLDS[stage].toLocaleString()} battle XP</dd></div>
            <div className="flex justify-between gap-3"><dt>At home</dt><dd className="font-bold text-amber-100">{count} · tiers {[1, 2, 3, 4].filter((t) => tiers[t as 1] > 0).map((t) => `T${t} ×${tiers[t as 1]}`).join(" · ") || "—"}</dd></div>
          </dl>
          <button type="button" data-testid="cave-bulge-close" onClick={() => setBulgeOpen(false)}
            className="mx-auto mt-3 block touch-manipulation px-5 py-2 text-[14px] font-black uppercase tracking-widest text-amber-100 active:translate-y-0.5"
            style={{
              borderRadius: "46% 54% 52% 48% / 58% 44% 56% 42%",
              background: "radial-gradient(ellipse at 50% 30%, rgba(255,138,60,.25), rgba(16,11,6,.9) 74%)",
              boxShadow: "inset 0 0 12px rgba(0,0,0,.8)",
              textShadow: "0 2px 8px rgba(0,0,0,.95)",
            }}>
            ← Back to the wall
          </button>
        </div>
      )}

      {/* RADAR SET IN THE ROCK (Lab: left 3.5%, top 24%) — tap cycles range */}
      <button type="button" data-testid="cave-radar" aria-label={`Cave radar — range ${RADAR_STEPS[radarIdx]}, tap to cycle`}
        onClick={() => setRadarIdx((i) => (i + 1) % RADAR_STEPS.length)}
        className="absolute left-[3.5%] top-[24%] aspect-square w-[16%] max-w-28 touch-manipulation rounded-full bg-transparent"
        style={{ boxShadow: "inset 0 0 24px rgba(45,212,191,.3)", background: "radial-gradient(circle, rgba(8,30,28,.5), transparent 72%)" }}>
        <span aria-hidden="true" className="absolute inset-0 animate-[spin_5s_linear_infinite] rounded-full" style={{ background: "conic-gradient(from 0deg, rgba(45,212,191,.35), transparent 22%)" }} />
        <span className="absolute inset-0 flex items-center justify-center text-[11px] font-bold text-teal-100/90" style={{ textShadow: "0 1px 6px rgba(0,0,0,.9)" }}>
          {towerHeld ? RADAR_STEPS[radarIdx] : "no tower"}
        </span>
      </button>

      {/* THE IRON-RING DIAL — drag turns the band, tap steps one man */}
      <div className="absolute bottom-[2.5%] left-1/2 flex -translate-x-1/2 flex-col items-center" data-testid="cave-dial">
        <div role="button" tabIndex={0} aria-label="The iron ring — drag to turn the band, tap to step"
          className="flex h-24 w-24 touch-none items-center justify-center rounded-full"
          style={{ border: "5px solid rgba(190,160,110,.65)", boxShadow: "inset 0 0 22px rgba(0,0,0,.75), 0 0 18px rgba(255,150,60,.25)", background: "radial-gradient(circle, rgba(30,24,16,.65), rgba(8,6,4,.85))" }}
          onPointerDown={(e: RPointerEvent<HTMLDivElement>) => { dialDrag.current = { x: e.clientX, acc: 0 }; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); }}
          onPointerMove={(e: RPointerEvent<HTMLDivElement>) => {
            if (!dialDrag.current) return;
            dialDrag.current.acc += e.clientX - dialDrag.current.x; dialDrag.current.x = e.clientX;
            if (Math.abs(dialDrag.current.acc) > 46) { step(dialDrag.current.acc > 0 ? 1 : -1); dialDrag.current.acc = 0; }
          }}
          onPointerUp={() => { if (dialDrag.current && Math.abs(dialDrag.current.acc) < 6) step(1); dialDrag.current = null; }}>
          <span aria-hidden="true" className="text-2xl text-amber-200/90">⟳</span>
        </div>
        <div className="mt-1 flex gap-3">
          {BAND.map((k, i) => (
            <button key={k} type="button" aria-label={`Turn to the ${label(k)}`} data-testid={`cave-claw-${k}`}
              onClick={() => pickKind(i)}
              className="touch-manipulation bg-transparent px-1 text-[11px] font-bold uppercase tracking-wider"
              style={{ color: i === idx ? "#ffd9a0" : "rgba(255,255,255,.5)", textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
              {label(k)}
            </button>
          ))}
        </div>
      </div>

      {/* DISTANCE stone — cycles the figure's scale */}
      <button type="button" data-testid="cave-distance" aria-label="Distance stone — cycle the figure's scale"
        onClick={() => setDistIdx((i) => (i + 1) % DISTANCES.length)}
        className="absolute bottom-[13%] left-[3%] touch-manipulation bg-transparent text-left text-[12px] font-bold uppercase tracking-widest text-white/80"
        style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
        Distance<br />{DISTANCES[distIdx].name}
      </button>

      {/* THE MUSTER STONES — build troops here, in the Barracks.
          Tier stones, count stones, the NEED/HAVE/SHORT ledger carved
          line by line, and the MUSTER stone on the real verb. */}
      <div className="absolute bottom-[1.8%] right-[2%] w-[41%] max-w-[330px]" data-testid="cave-muster">
        <p className="text-right text-[11px] font-bold uppercase tracking-widest text-amber-100/85" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
          Muster the {label(kind)}
        </p>
        {/* tier stones — locked tiers stay standing and name their gate */}
        <div className="mt-1 flex items-center justify-end gap-2" role="group" aria-label="Muster tier">
          <span className="text-[10px] uppercase tracking-widest text-white/50" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>Tier</span>
          {TROOP_TIERS.map((tr) => {
            const open = tierUnlocked(techs, tr);
            const sel = mTier === tr;
            return (
              <button key={tr} type="button" data-testid={`cave-tier-${tr}`} aria-pressed={sel}
                aria-label={open ? `Tier ${tr}` : `Tier ${tr} — locked, research ${getMusterTech(tierGateLabel(tr) ?? "")?.name ?? ""} in the Lab`}
                onClick={() => {
                  setMTier(tr);
                  setNote(open ? null : `Tier ${tr} is locked — research «${getMusterTech(tierGateLabel(tr) ?? "")?.name ?? tierGateLabel(tr)}» in the Lab to open it.`);
                }}
                className="touch-manipulation bg-transparent px-1 text-[13px] font-black"
                style={{ color: sel ? "#ffb35c" : open ? "rgba(255,255,255,.75)" : "rgba(255,255,255,.35)", textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
                {open ? `T${tr}` : `🔒T${tr}`}
              </button>
            );
          })}
        </div>
        <p className="text-right text-[10px] text-emerald-200/80" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>tier power ×{tierPowerMult(mTier)}</p>
        {/* count stones */}
        <div className="mt-0.5 flex items-center justify-end gap-2" role="group" aria-label="How many to muster">
          <span className="text-[10px] uppercase tracking-widest text-white/50" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>Raise</span>
          {MUSTER_COUNTS.map((n) => (
            <button key={n} type="button" data-testid={`cave-count-${n}`} aria-pressed={mCount === n}
              onClick={() => { setMCount(n); setNote(null); }}
              className="touch-manipulation bg-transparent px-1 text-[13px] font-black"
              style={{ color: mCount === n ? "#ffb35c" : "rgba(255,255,255,.7)", textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
              {n}
            </button>
          ))}
        </div>
        {/* THE LEDGER — one fact per line, carved before the stone fires */}
        <dl className="mt-1 space-y-0 text-right text-[12px] leading-snug text-white/85" data-testid="cave-muster-ledger"
          style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
          <div>NEED — {mCost.toLocaleString()} supplies</div>
          <div>HAVE — {supplies.toLocaleString()} supplies</div>
          <div style={{ color: shortSupplies > 0 ? "#fca5a5" : undefined }}>
            {shortSupplies > 0 ? `SHORT — ${shortSupplies.toLocaleString()} supplies` : "SHORT — none"}
          </div>
          <div>ROOM — {Math.max(0, roomLeft).toLocaleString()} of {cap.toLocaleString()} places open</div>
          <div>READY — {fmtSpan(mMs)} of training, then they join as Runts</div>
        </dl>
        {queuedOrder ? (
          <p className="mt-1 text-right text-[12px] font-semibold text-emerald-200/90" data-testid="cave-muster-queue"
            style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
            Training — {queuedOrder.count} × {label(kind)} T{queuedOrder.tier ?? 1} · ready in {fmtSpan(queuedOrder.completesAt - now)}
            <span aria-hidden="true" className="mt-0.5 block h-1 overflow-hidden rounded-full bg-white/15">
              <span className="block h-full bg-emerald-400/80" style={{ width: `${Math.min(100, Math.max(0, ((now - queuedOrder.startedAt) / Math.max(1, queuedOrder.completesAt - queuedOrder.startedAt)) * 100))}%` }} />
            </span>
          </p>
        ) : null}
        <button type="button" data-testid="cave-muster-fire" onClick={fireMuster}
          className="mt-1.5 w-full touch-manipulation py-2 text-center text-[13px] font-black uppercase tracking-widest text-amber-100 active:translate-y-0.5"
          style={{
            borderRadius: "46% 54% 52% 48% / 58% 44% 56% 42%",
            background: "radial-gradient(ellipse at 50% 30%, rgba(255,138,60,.28), rgba(16,11,6,.88) 74%)",
            boxShadow: "inset 0 0 14px rgba(0,0,0,.8), 0 0 14px rgba(255,150,60,.22)",
            textShadow: "0 2px 8px rgba(0,0,0,.95)",
          }}>
          ⚒ Muster {mCount} {label(kind)} · T{mTier}
        </button>
        {onQueueTroops ? (
          <button type="button" data-testid="cave-muster-queue-fire" onClick={fireQueue}
            className="mt-1 w-full touch-manipulation py-1.5 text-center text-[12px] font-black uppercase tracking-widest text-sky-100 active:translate-y-0.5"
            style={{
              borderRadius: "46% 54% 52% 48% / 58% 44% 56% 42%",
              background: "radial-gradient(ellipse at 50% 30%, rgba(80,170,255,.25), rgba(8,10,16,.88) 74%)",
              boxShadow: "inset 0 0 14px rgba(0,0,0,.8), 0 0 14px rgba(90,170,255,.20)",
              textShadow: "0 2px 8px rgba(0,0,0,.95)",
            }}>
            📚 Line up {mCount} {label(kind)} · T{mTier}
          </button>
        ) : null}
        {queueLedger.items.length > 0 ? (
          <div className="mt-1 text-right text-[12px] leading-snug text-white/85" data-testid="cave-build-queue"
            style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
            <p className="font-bold uppercase tracking-widest text-sky-100/85 text-[11px]">Build queue — {queueLedger.workSpan} lined up · room {queueLedger.roomSpan}</p>
            {queueLedger.items.map((item) => (
              <p key={item.id} className="flex items-baseline justify-end gap-2">
                <span>{item.count} × {item.label} T{item.tier} · {item.span}</span>
                {onDropQueuedTroops ? (
                  <button type="button" aria-label={`Drop ${item.count} ${item.label} from the build queue`}
                    onClick={() => onDropQueuedTroops(item.id)}
                    className="touch-manipulation bg-transparent px-1 font-black text-white/60">✕</button>
                ) : null}
              </p>
            ))}
            {queueLedger.waitingReason ? (
              <p className="font-semibold text-amber-200/95">⏸ {queueLedger.waitingReason}</p>
            ) : null}
            {onClearTroopQueue ? (
              <button type="button" onClick={onClearTroopQueue}
                className="touch-manipulation bg-transparent text-[11px] font-bold uppercase tracking-widest text-white/55">
                Clear the line
              </button>
            ) : null}
          </div>
        ) : null}
        {note ? (
          <p role="status" data-testid="cave-muster-note" className="mt-1 text-right text-[12px] leading-snug text-amber-100/95"
            style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>{note}</p>
        ) : null}
      </div>

      {/* SLEEPING QUARTERS door — on the left wall, above the radar
          (was Lab: right 3%, bottom 12.5%. The right wall now carries
          the carve, the Bulge, and the muster stones; the drive shots
          showed the door colliding with all three, so it crossed the
          cave — a door on the wall, clear of every reading surface) */}
      <button type="button" data-testid="cave-quarters-door" onClick={onToQuarters}
        className="absolute left-[2%] top-[11%] w-[19%] max-w-32 touch-manipulation bg-transparent py-2 text-left text-[13px] font-bold uppercase tracking-widest text-amber-100/90 active:translate-y-0.5"
        style={{ textShadow: "0 2px 10px rgba(0,0,0,.95)" }}>
        Sleeping<br />Quarters →
      </button>
    </>
  );
}

function FAMILY_ORDER(fam: WeaponType): number {
  return (["frontline", "assault", "precision", "siege", "engine"] as WeaponType[]).indexOf(fam);
}

// ============================================================================
// SLEEPING QUARTERS
// ============================================================================
function Quarters({
  state, onToCave, onNavigate, onOpenMailbox, onAssignField, onSaveFormationPlan,
}: {
  state: GameState;
  onToCave: () => void;
  onNavigate: (tab: Tab) => void;
  onOpenMailbox: () => void;
  onAssignField: (field: EscortFieldId, heroId: string | null) => void;
  onSaveFormationPlan: (formationId: string, plan: FormationPlan) => void;
}) {
  const race = state.race ?? WORLD_CONFIG_PUBLIC.raceLock ?? "watchers";
  const families = raceFamilies(race);
  const [rackIdx, setRackIdx] = useState(0);
  const fam = families.length ? families[((rackIdx % families.length) + families.length) % families.length] : null;
  const famTier = fam ? ((state.armory?.[fam.id]?.tier ?? 0) as number) : 0;
  const famStats = fam ? weaponStats(fam.id, Math.max(1, Math.min(4, famTier)) as WeaponTier) : null;

  const [post, setPost] = useState<EscortFieldId>("barracks");
  const holder = assignedEscortId(state, post);
  const bench = useMemo(() => {
    const earned = (state.earnedHeroes ?? []).map((h) => h.id);
    return earned.sort((a, b) => {
      const ra = recommendedFieldsFor(a).find((r) => r.field === post)?.rank ?? 99;
      const rb = recommendedFieldsFor(b).find((r) => r.field === post)?.rank ?? 99;
      return ra - rb;
    });
  }, [state.earnedHeroes, post]);

  return (
    <>
      {/* ARMORY RACK — weapons hang as tags on the rack (Lab hotspot:
          right −1%, top 12.8%); tap a tag, or the ‹ › knobs, to turn it */}
      <div className="absolute right-[1%] top-[10%] w-[52%] max-w-[380px]" data-testid="quarters-rack">
        <p className="text-right text-[11px] font-bold uppercase tracking-widest text-amber-100/80" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>The Armory rack</p>
        <div className="mt-1 flex items-start justify-end gap-1.5">
          <button type="button" aria-label="Turn the rack back" data-testid="rack-prev" onClick={() => setRackIdx((i) => i - 1)}
            className="touch-manipulation bg-transparent px-1 text-lg text-amber-100/85" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>‹</button>
          {families.map((f, i) => {
            const sel = fam?.id === f.id;
            const t = (state.armory?.[f.id]?.tier ?? 0) as number;
            return (
              <button key={f.id} type="button" data-testid={`rack-tag-${f.id}`} aria-pressed={sel}
                onClick={() => setRackIdx(i)}
                className="touch-manipulation bg-transparent text-center"
                style={{ transform: sel ? "translateY(4px)" : undefined }}>
                <span aria-hidden="true" className="mx-auto block h-3 w-px bg-amber-200/50" />
                <span className="block max-w-[64px] text-[11px] font-bold leading-tight"
                  style={{ color: sel ? "#ffd9a0" : "rgba(255,255,255,.65)", textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
                  {f.icon} {f.name}
                </span>
                <span className="block text-[10px] text-white/55" style={{ textShadow: "0 1px 6px rgba(0,0,0,.9)" }}>{t > 0 ? `T${t}` : "unbuilt"}</span>
              </button>
            );
          })}
          <button type="button" aria-label="Turn the rack forward" data-testid="rack-next" onClick={() => setRackIdx((i) => i + 1)}
            className="touch-manipulation bg-transparent px-1 text-lg text-amber-100/85" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>›</button>
        </div>
        {fam && famStats ? (
          <p className="mt-1 text-right text-[12px] leading-snug text-white/85" data-testid="rack-read"
            style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
            {modelName(race, fam, Math.max(1, Math.min(4, famTier)) as WeaponTier)} — OFF {famStats.power} · DEF {famStats.guard} · precision {famStats.precision} · logistics {famStats.logistics}
            <span className="block text-white/60">{fam.role}{famTier === 0 ? " — not built yet; the Armory tab raises her" : ""}</span>
          </p>
        ) : (
          <p className="mt-1 text-right text-[12px] text-white/70" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>No weapon families are catalogued for this race yet.</p>
        )}
      </div>

      <FieldSlate state={state} raceId={race} onSaveFormationPlan={onSaveFormationPlan} onNavigate={onNavigate} />

      {/* POSTS — stones at the quarters' foot; the bench stands beside
          the chosen post as name stones of the earned roster */}
      <div className="absolute inset-x-[2%] bottom-[1.3%]" data-testid="quarters-posts">
        <div className="flex flex-wrap items-end gap-x-4 gap-y-1">
          {ESCORT_FIELDS.map((f) => {
            const h = assignedEscortId(state, f);
            const sel = post === f;
            return (
              <button key={f} type="button" data-testid={`post-stone-${f}`} aria-pressed={sel}
                onClick={() => setPost(f)}
                className="touch-manipulation bg-transparent text-left">
                <span className="block text-[11px] font-bold uppercase tracking-widest"
                  style={{ color: sel ? "#ffd9a0" : "rgba(255,255,255,.6)", textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>{FIELD_LABEL[f]}</span>
                <span className="block text-[12px] text-white/85" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
                  {h ? (HERO_BY_ID[h]?.name ?? h) : "stands empty"}
                </span>
              </button>
            );
          })}
          <button type="button" data-testid="quarters-bulge-door" onClick={onOpenMailbox}
            className="touch-manipulation bg-transparent text-left text-[12px] font-semibold text-sky-200/90 underline decoration-dotted underline-offset-4"
            style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
            Bulge · Battle Reports →
          </button>
          <button type="button" data-testid="quarters-cave-door" onClick={onToCave}
            className="touch-manipulation bg-transparent text-left text-[12px] font-bold uppercase tracking-widest text-amber-100/90"
            style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
            ← The Cave
          </button>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1" data-testid="post-bench">
          <span className="text-[11px] uppercase tracking-widest text-white/55" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
            Bench for {FIELD_LABEL[post]} — best first:
          </span>
          {bench.length === 0 ? (
            <span className="text-[12px] text-white/70" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>No heroes earned yet — the bench stands empty.</span>
          ) : bench.map((id) => {
            const rank = recommendedFieldsFor(id).find((r) => r.field === post);
            const isHolder = holder === id;
            return (
              <button key={id} type="button" data-testid={`bench-hero-${id}`}
                onClick={() => onAssignField(post, isHolder ? null : id)}
                className="touch-manipulation bg-transparent text-[13px] font-semibold"
                style={{ color: isHolder ? "#ffd9a0" : "rgba(255,255,255,.85)", textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
                {HERO_BY_ID[id]?.name ?? id}{rank ? ` · #${rank.rank} of ${rank.depth}` : ""}{isHolder ? " — holds it (tap to stand down)" : ""}
              </button>
            );
          })}
        </div>
      </div>

      {/* wall doors — camp doors in the quarters' walls */}
      <nav className="absolute left-[2%] top-[10%] flex flex-col gap-1.5" aria-label="Camp doors" data-testid="quarters-doors">
        {([["room-command", "Command Center"], ["room-forge", "Forge"], ["room-formation", "Formation"]] as [Tab, string][]).map(([t, n]) => (
          <button key={t} type="button" onClick={() => onNavigate(t)}
            className="touch-manipulation bg-transparent text-left text-[13px] font-semibold uppercase tracking-wider text-white/70 active:text-amber-200"
            style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
            {n} →
          </button>
        ))}
      </nav>
    </>
  );
}

// ============================================================================
// THE OFFICER'S FIELD SLATE — the flick-field on the table's own surface
// (Lab: left 4%–right 4%, bottom 8.4%). Groups of the first standby
// formation's real plan; drag a figure on the table; the SAVE stone
// fires saveFormationPlanFn. No boxed panel — the table IS the field.
// ============================================================================
function FieldSlate({
  state, raceId, onSaveFormationPlan, onNavigate,
}: {
  state: GameState;
  raceId?: string | null;
  onSaveFormationPlan: (formationId: string, plan: FormationPlan) => void;
  onNavigate: (tab: Tab) => void;
}) {
  const formation = (state.formations?.formations ?? []).find((f) => f.status === "standby") ?? (state.formations?.formations ?? [])[0] ?? null;
  const [groups, setGroups] = useState<FormationPlanGroup[] | null>(null);
  const [dirty, setDirty] = useState(false);
  const live = groups ?? (formation ? (formation.plan?.groups ?? defaultPlanForFormation(formation, Date.now()).groups) : []);
  const fieldRef = useRef<HTMLDivElement | null>(null);
  const dragId = useRef<string | null>(null);

  if (!formation) {
    return (
      <div className="absolute inset-x-[4%] bottom-[16%] text-center" data-testid="field-slate-empty">
        <p className="text-sm text-white/85" style={{ textShadow: "0 2px 10px rgba(0,0,0,.95)" }}>
          The Field Slate stands empty — no formation has been made yet.
        </p>
        <button type="button" onClick={() => onNavigate("room-formation")}
          className="mt-1 touch-manipulation bg-transparent text-sm font-semibold text-amber-200 underline decoration-dotted underline-offset-4"
          style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
          Make one on the Formation field →
        </button>
      </div>
    );
  }

  const move = (e: RPointerEvent<HTMLDivElement>) => {
    if (!dragId.current || !fieldRef.current) return;
    const r = fieldRef.current.getBoundingClientRect();
    const x = Math.min(1.5, Math.max(0, ((e.clientX - r.left) / r.width) * 1.5));
    const y = Math.min(1.5, Math.max(0, ((e.clientY - r.top) / r.height) * 1.5));
    setGroups((gs) => (gs ?? live).map((g) => (g.id === dragId.current ? { ...g, x, y } : g)));
    setDirty(true);
  };

  return (
    <div className="absolute inset-x-[4%] bottom-[15%]" data-testid="field-slate">
      <div className="flex items-baseline justify-between gap-2 px-1">
        <p className="text-[12px] font-bold uppercase tracking-widest text-amber-100/85" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
          Officer's Field Slate — {formation.name}
        </p>
        <button type="button" data-testid="field-slate-save" disabled={!dirty}
          onClick={() => { onSaveFormationPlan(formation.id, { groups: live, updatedAt: Date.now() }); setDirty(false); }}
          className="touch-manipulation bg-transparent text-[13px] font-bold uppercase tracking-widest disabled:opacity-40"
          style={{ color: "#ffd9a0", textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
          {dirty ? "Carve it in — save the plan" : "Plan as filed"}
        </button>
      </div>
      <div ref={fieldRef} className="relative h-[19vh] touch-none"
        onPointerMove={move} onPointerUp={() => { dragId.current = null; }}>
        {live.map((g) => (
          <div key={g.id} role="button" tabIndex={0} aria-label={`${g.count} ${label(g.type)} — drag on the slate`}
            data-testid={`slate-group-${g.id}`}
            className="absolute w-[9%] max-w-12 -translate-x-1/2 -translate-y-1/2 touch-none"
            style={{ left: `${(g.x / 1.5) * 100}%`, top: `${(g.y / 1.5) * 100}%` }}
            onPointerDown={(e: RPointerEvent<HTMLDivElement>) => { dragId.current = g.id; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); }}>
            <TroopFigure kind={g.type} raceId={raceId} className="block w-full" style={{ filter: "drop-shadow(0 3px 5px rgba(0,0,0,.65))" }} />
            <span className="block text-center text-[10px] font-bold text-white/90" style={{ textShadow: "0 1px 6px rgba(0,0,0,.95)" }}>{g.count} · {g.role.replaceAll("_", " ").toLowerCase()}</span>
          </div>
        ))}
        <p className="pointer-events-none absolute bottom-0 left-1 text-[11px] text-white/60" style={{ textShadow: "0 2px 8px rgba(0,0,0,.95)" }}>
          Flick a figure across the slate — the arrangement IS the formation.
        </p>
      </div>
    </div>
  );
}
