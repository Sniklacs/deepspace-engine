// TROOPS TAB — the Barracks page (owner 2026-10-04: "don't be afraid to make
// pages"). A dedicated page for building troops: artwork for every troop type,
// what each troop DOES, muster queues with costs and timers, garrison counts.
//
// OWNER UI RULE: every action has a button. The Muster button is ALWAYS
// visible — when requirements aren't met it says what's missing and how to
// fix it, inline, instead of hiding.
import { useEffect, useState } from "react";
import type { GameState } from "../game/types";
import {
  TROOP_TYPES,
  TROOP_JOBS,
  TROOP_TIERS,
  TROOPS_CONFIG,
  homeGarrisonCap,
  label,
  musterCost,
  musterDurationMs,
  rosterByTier,
  rosterByType,
  rosterCount,
  supplyWeight,
  tierGateLabel,
  tierPowerMult,
  tierUnlocked,
  type TroopTier,
  type TroopType,
} from "../game/war/troops";
import { cradleTier } from "../game/engine";
import { ELITE_RANK, rankName } from "../game/war/troop-ranks";
import { rosterRankSpread } from "../game/war/troop-xp";
import { getMusterTech } from "../game/research";
import PageBanner from "./PageBanner";
import { BuildingTierCard } from "./BuildingTierCard";
import SquadsPanel from "./SquadsPanel";
import ReinforcementBinPanel from "./ReinforcementBinPanel";
import { useT } from "./i18n/I18n";

function fmtLeft(ms: number): string {
  if (ms <= 0) return "now";
  const m = Math.floor(ms / 60000);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${m % 60}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

/** Hint shown when a locked tier is tapped (Hans's "nothing without a button"
 *  rule): names the exact research that unlocks it. */
function tierLockHint(tier: TroopTier): string {
  const techId = tierGateLabel(tier);
  const name = techId ? getMusterTech(techId).name : techId;
  return `🔒 Tier ${tier} troops — research «${name}» in the Lab to unlock them.`;
}

/** What each troop does on the battlefield — plain words, not stat soup. */
const TROOP_LORE: Record<TroopType, { tagline: string; body: string; combat: string }> = {
  bulwark: {
    tagline: "The wall",
    body: "Heavy infantry in plate and tower shields. They stand where the line would break and take the beating so nobody else has to. If you need ground held, you need Bulwarks.",
    combat: "−25% casualties on HOLD orders. The backbone of any MAIN vector.",
  },
  reaver: {
    tagline: "The shock",
    body: "Fast assault troops who hit before the enemy knows it's hit. Dual blades, no hesitation. Send them in first to crack a line open — they don't do standing around.",
    combat: "+25% power on ADVANCE orders. Breakthrough specialists.",
  },
  longeye: {
    tagline: "The eyes",
    body: "Marksmen and scouts with long rifles and longer patience. They kill from beyond reach and see the battlefield before it unfolds. A prepared Longeye line is murder.",
    combat: "+25% power on HOLD orders. Ranged denial — screen your flanks with them.",
  },
  thunder: {
    tagline: "The siege",
    body: "Heavy ordnance crews. Each Thunder eats double supplies and counts double in battle — walls, bunkers, and entrenched lines are what they're for. Nothing dug-in survives them.",
    combat: "Supply weight 2 (counts double). +50% against fortifications.",
  },
  warden: {
    tagline: "The engine",
    body: "Combat engineers and escorts. They shield the column, keep the supply lines alive, and make the dangerous maneuvers possible. No Wardens, no back door.",
    combat: "+25% on FLANK orders. REAR entry requires 20% Warden escort.",
  },
};

const TROOP_ART: Record<TroopType, string> = {
  bulwark: "/art/troops/bulwark.webp",
  reaver: "/art/troops/reaver.webp",
  longeye: "/art/troops/longeye.webp",
  thunder: "/art/troops/thunder.webp",
  warden: "/art/troops/warden.webp",
};

/**
 * Per-race class portrait: `/art/troops/{raceId}-{type}.webp` when the
 * player's race has its own skin of the class, else the generic portrait.
 * Same try-race-then-fall-back contract as PageBanner — a missing race
 * file swaps to the generic on error instead of showing a broken image.
 */
function TroopPortrait({
  raceId,
  type,
  alt,
}: {
  raceId?: string | null;
  type: TroopType;
  alt: string;
}) {
  const raceSrc =
    raceId && raceId.trim()
      ? `/art/troops/${raceId.trim().toLowerCase()}-${type}.webp`
      : null;
  const fallback = TROOP_ART[type];
  const [src, setSrc] = useState(raceSrc ?? fallback);
  // Re-arm when the race changes (race/account switch).
  useEffect(() => {
    setSrc(raceSrc ?? fallback);
  }, [fallback, raceSrc]);
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => {
        if (src !== fallback) setSrc(fallback);
      }}
      style={{ objectPosition: TROOP_FOCAL[type] }}
      className="h-64 w-full object-cover sm:h-auto sm:w-44 sm:shrink-0"
    />
  );
}

/**
 * Per-troop object-position focal points for the phone crop.
 * On narrow screens the card art renders in a wide landscape slot with
 * object-cover; without a focal point the crop anchors at the top and a
 * portrait soldier reads as just a helmet (owner 2026-10-05). Values were
 * picked by reading each portrait: face/torso band of the subject.
 */
const TROOP_FOCAL: Record<TroopType, string> = {
  bulwark: "center 32%",
  reaver: "center 30%",
  longeye: "center 28%",
  thunder: "center 48%",
  warden: "center 25%",
};

interface TroopsTabProps {
  state: GameState;
  now: number;
  onMuster: (type: TroopType, count: number, tier?: TroopTier) => void;
  /** Standing-squad editing (owner Oct 22 2026): rename + composition,
   *  wired in play.tsx like onMuster. Optional — without them the
   *  Squads panel still reads, its saves just go nowhere. */
  onRenameSquad?: (vector: import("../game/war/war-types").ManeuverVector, name: string) => void;
  onSetSquadComposition?: (vector: import("../game/war/war-types").ManeuverVector, picks: import("../game/war/deploy-loadout").DeploymentPick[]) => void;
  /** SQUAD PRESETS (owner Nov 26 2026): the preset book's door,
   *  forwarded to the Squads panel like the other squad saves. */
  onSquadPreset?: (change: import("../game/war/squad-presets").SquadPresetChange) => void;
  /** THE REINFORCEMENT BIN (owner Nov 26 2026): the held pool's
   *  doors, wired in play.tsx to reinforcementBinFn. Optional —
   *  without them the bin panel still reads. */
  onBinStageSquad?: (vector: import("../game/war/war-types").ManeuverVector) => void;
  onBinPullSquad?: (squadId: string) => void;
  onBinSetSupplyDefault?: (enabled: boolean) => void;
  onBinSetDestination?: (destination: import("../game/war/reinforcement-bin").BinDestination) => void;
  onBinSetWaypoint?: (point: { x: number; z: number } | null) => void;
  onBinGatherToBin?: () => void;
  onAssignBarracksHero?: (heroId: string | null) => void;
  /** BUILDING TIERS: raise the Barracks' tier; the gate's Go walks to the Cradle. */
  onBuildTier?: (id: import("../game/building-tiers").ColonyBuildingId) => void;
  onGoCradle?: () => void;
  /** The Dream gate's Go path out of the Barracks: leave for the Arena. */
  onGoToArena?: () => void;
  /** WAR ROOM DOOR (owner's locked room, Oct 24 2026): the Barracks
   *  is where the roster lives and where the Arena's muster note sends
   *  players — so the room's second standing door stands here, at the
   *  top of the page: a commander who just mustered troops is exactly
   *  the player who next needs formations and the Playbook. The room
   *  itself stays hosted by the Arena panel (one room, many doors);
   *  this files the open request and switches. Absent → no door. */
  onOpenWarRoom?: () => void;
  /** A locked tier's "Go to Muster research" (owner, Oct 20 2026 — THE
   *  BUTTON IS ALWAYS THERE): leaves for the Lab, landed on the Muster
   *  research line the hint names. Optional: without it the hint stands
   *  alone, as it did before the Go buttons. */
  onGoToResearch?: () => void;
}

const INITIAL_TIERS: Record<TroopType, TroopTier> = {
  bulwark: 1, reaver: 1, longeye: 1, thunder: 1, warden: 1,
};

export default function TroopsTab({ state, now, onMuster, onGoToResearch, onRenameSquad, onSetSquadComposition, onSquadPreset, onAssignBarracksHero, onGoToArena, onOpenWarRoom, onBuildTier, onGoCradle, onBinStageSquad, onBinPullSquad, onBinSetSupplyDefault, onBinSetDestination, onBinSetWaypoint, onBinGatherToBin }: TroopsTabProps) {
  const t = useT();
  const home = state.troops?.home ?? null;
  const roster = home?.roster ?? null;
  const queue = home?.musterQueue ?? [];
  const byType = roster ? rosterByType(roster) : null;
  const byTier = roster ? rosterByTier(roster) : null;
  const total = roster ? rosterCount(roster) : 0;
  const cap = homeGarrisonCap(cradleTier(state));
  const supplies = Math.floor(state.resources?.supplies ?? 0);
  const techs = state.techsResearched ?? [];
  const upkeepPerHour = (total * TROOPS_CONFIG.upkeepSuppliesPerTroopPerHour).toFixed(1);

  // Quantity boxes open EMPTY (owner 2026-10-20: pre-filled numerals —
  // above all the leading zero — are a touchscreen trap; you had to type
  // your number, then go back and delete what was pre-filled). The old
  // defaults ride as placeholders; blank parses as 0 at the point of use.
  const [counts, setCounts] = useState<Record<TroopType, string>>({
    bulwark: "",
    reaver: "",
    longeye: "",
    thunder: "",
    warden: "",
  });
  const [tiers, setTiers] = useState<Record<TroopType, TroopTier>>(INITIAL_TIERS);
  const [hint, setHint] = useState<Record<TroopType, string | null>>({
    bulwark: null,
    reaver: null,
    longeye: null,
    thunder: null,
    warden: null,
  });

  function tryMuster(type: TroopType) {
    const n = Math.trunc(Number(counts[type]));
    const tier = tiers[type];
    if (!(n > 0)) {
      setHint((h) => ({ ...h, [type]: t("troops.hintCount", "Enter how many to muster first.") }));
      return;
    }
    if (!tierUnlocked(techs, tier)) {
      setHint((h) => ({ ...h, [type]: tierLockHint(tier) }));
      return;
    }
    if (queue.some((o) => o.type === type)) {
      setHint((h) => ({ ...h, [type]: t("troops.hintQueue", "A {label} muster is already training — one queue per type.", { label: label(type) }) }));
      return;
    }
    const queuedCount = queue.reduce((s, o) => s + o.count, 0);
    if (total + queuedCount + n > cap) {
      setHint((h) => ({ ...h, [type]: t("troops.hintCap", "Garrison cap is {cap} — no room for {n} more. Raise your Cradle tier or spend troops.", { cap, n }) }));
      return;
    }
    const cost = musterCost(type, n, tier);
    if (supplies < cost) {
      setHint((h) => ({ ...h, [type]: t("troops.hintSupplies", "Need {cost} supplies — you have {have}. Run explorations or claim devotion.", { cost, have: supplies }) }));
      return;
    }
    setHint((h) => ({ ...h, [type]: null }));
    onMuster(type, n, tier);
  }

  return (
    <div className="space-y-4 pb-8" data-testid="troops-tab">
      <PageBanner
        image="/art/pages/barracks-banner.webp"
        raceId={state.race}
        skinDir="troops"
        focal="center 0%"
        title={t("troops.title", "Barracks")}
        sub={t("troops.sub", "Raise your army. Every soldier is real — mustered, fed, and counted.")}
      />

      {/* BUILDING TIERS (§6): the Barracks' own house card. */}
      {onBuildTier && (
        <BuildingTierCard state={state} now={now} buildingId="barracks" onRaise={() => onBuildTier("barracks")} onGoCradle={onGoCradle} />
      )}

      {/* WAR ROOM DOOR (Oct 24 2026): high on the page, clear of the
          fixed bottom band that stole the Arena door's taps. */}
      {onOpenWarRoom && (
        <button
          type="button"
          onClick={onOpenWarRoom}
          data-testid="troops-war-room-door"
          className="btn-primary-std flex w-full items-center gap-3 rounded-xl border border-amber-400/40 bg-zinc-900/60 text-left hover:border-amber-300/70"
        >
          <span aria-hidden className="text-xl">🛡️</span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-amber-100">
              {t("troops.warRoomDoor", "War Room")}
            </span>
            <span className="block text-xs text-zinc-400">
              {t("troops.warRoomDoorSub", "Formations, the Playbook, and the Wall — plan the war from your roster.")}
            </span>
          </span>
          <span aria-hidden className="text-amber-200">→</span>
        </button>
      )}

      {/* Garrison overview */}
      <section className="rounded-xl border border-zinc-700/60 bg-zinc-900/60 dial-plate" aria-label={t("troops.garrison", "Garrison")}>
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-bold text-amber-100">{t("troops.garrison", "Garrison")}</h2>
          <p className="text-sm text-zinc-300">
            <span className="font-bold text-white">{total}</span>
            {" / "}
            <span>{cap}</span>
            <span className="text-zinc-500"> {t("troops.troops", "troops")}</span>
          </p>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-zinc-800">
          <div
            className="h-full rounded-full bg-amber-500/80"
            style={{ width: `${cap > 0 ? Math.min(100, (total / cap) * 100) : 0}%` }}
          />
        </div>
        <div className="mt-3 grid grid-cols-5 gap-2">
          {TROOP_TYPES.map((type) => (
            <div key={type} className="rounded-lg bg-zinc-800/60 p-2 text-center">
              <p className="text-xs text-zinc-400">{label(type)}</p>
              <p className="text-base font-bold text-white">{byType ? byType[type] : 0}</p>
            </div>
          ))}
        </div>
        {/* Seasoning — the garrison's earned rank spread (troop XP
            ladder, design/troop-experience.md). Read off the real
            cohort records: what the army has earned, rung by rung. */}
        {roster && total > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5" data-testid="troops-seasoning">
            <span className="text-xs font-semibold text-zinc-300">{t("troops.seasoning", "Seasoning")}</span>
            {rosterRankSpread(roster)
              .map((count, level) => ({ count, level }))
              .filter((g) => g.count > 0)
              .reverse()
              .map((g) => (
                <span
                  key={g.level}
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    g.level >= ELITE_RANK ? "bg-sky-400/20 text-sky-200" : "bg-zinc-800 text-zinc-400"
                  }`}
                >
                  {g.count} × {rankName(g.level)}
                </span>
              ))}
          </div>
        )}
        <p className="mt-3 text-xs text-zinc-400">
          {t("troops.upkeep", "Upkeep: {rate} supplies/hour. Troops eat — a dry stockpile starts desertions after 24h.", { rate: upkeepPerHour })}
        </p>
        <p className="mt-1 text-xs text-zinc-500">
          {t("troops.supplies", "Your supplies: {n}", { n: supplies.toLocaleString() })}
        </p>
      </section>

      {/* Standing squads — names, compositions, development (owner Oct 22 2026) */}
      <SquadsPanel state={state} now={now} onRenameSquad={onRenameSquad} onSetSquadComposition={onSetSquadComposition} onSquadPreset={onSquadPreset} onAssignBarracksHero={onAssignBarracksHero} onGoToArena={onGoToArena} />

      {/* THE REINFORCEMENT BIN — the held pool + standing orders (owner Nov 26 2026) */}
      <ReinforcementBinPanel state={state} now={now} onStageSquad={onBinStageSquad} onPullSquad={onBinPullSquad} onSetSupplyDefault={onBinSetSupplyDefault} onSetDestination={onBinSetDestination} onSetWaypoint={onBinSetWaypoint} onGatherToBin={onBinGatherToBin} />

      {/* Muster queues */}
      <section className="rounded-xl border border-zinc-700/60 bg-zinc-900/60 dial-plate" aria-label={t("troops.training", "Training")}>
        <h2 className="text-lg font-bold text-amber-100">{t("troops.training", "Training")}</h2>
        {queue.length === 0 ? (
          <p className="mt-2 text-sm text-zinc-400">
            {t("troops.noQueues", "No musters training. Pick a troop below and muster — queues run one per type, in parallel.")}
          </p>
        ) : (
          <ul className="mt-2 space-y-2">
            {queue.map((o) => {
              const span = Math.max(1, o.completesAt - o.startedAt);
              const done = Math.min(1, Math.max(0, (now - o.startedAt) / span));
              return (
                <li key={o.id} className="rounded-lg bg-zinc-800/60 p-3">
                  <div className="flex items-baseline justify-between">
                    <p className="text-sm font-bold text-white">
                      {o.count} × {label(o.type)} <span className="text-xs font-semibold text-emerald-300">T{o.tier ?? 1}</span>
                    </p>
                    <p className="text-xs text-zinc-400">
                      {t("troops.readyIn", "ready in {time}", { time: fmtLeft(o.completesAt - now) })}
                    </p>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-zinc-700">
                    <div className="h-full rounded-full bg-emerald-500/80" style={{ width: `${done * 100}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Troop cards */}
      <section className="space-y-4" aria-label={t("troops.recruit", "Recruit")}>
        <h2 className="text-lg font-bold text-amber-100">{t("troops.recruit", "Recruit")}</h2>
        {TROOP_TYPES.map((type) => {
          const lore = TROOP_LORE[type];
          const weight = supplyWeight(type);
          const tier = tiers[type];
          const perTroop = musterCost(type, 1, tier);
          const perTime = fmtLeft(musterDurationMs(1, tier));
          const queuedForType = queue.some((o) => o.type === type);
          const tierBreak = byTier ? byTier[type] : null;
          return (
            <article key={type} className="overflow-hidden rounded-xl border border-zinc-700/60 bg-zinc-900/60" data-testid={`troop-card-${type}`}>
              <div className="flex flex-col sm:flex-row">
                <TroopPortrait
                  raceId={state.race}
                  type={type}
                  alt={t("troops.artAlt", "{label} troop artwork", { label: label(type) })}
                />
                <div className="flex-1 p-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-base font-black text-white">
                      {label(type)}{" "}
                      <span className="text-xs font-normal text-amber-300/90">· {lore.tagline}</span>
                    </h3>
                    <p className="shrink-0 text-xs text-zinc-400">
                      {tierBreak ? (
                        <span>
                          {t("troops.have", "have {n}", { n: byType ? byType[type] : 0 })}
                          <span className="ml-1 text-zinc-500">
                            {TROOP_TIERS.filter((tr) => tierBreak[tr] > 0)
                              .map((tr) => `T${tr} ×${tierBreak[tr]}`)
                              .join(" · ")}
                          </span>
                        </span>
                      ) : (
                        t("troops.have", "have {n}", { n: byType ? byType[type] : 0 })
                      )}
                    </p>
                  </div>
                  <p className="mt-1 text-xs font-semibold text-sky-300">{TROOP_JOBS[type]}</p>
                  <p className="mt-2 text-sm text-zinc-300">{lore.body}</p>
                  <p className="mt-1 text-xs text-emerald-300/90">⚔ {lore.combat}</p>
                  <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg bg-zinc-800/60 p-2">
                      <dt className="text-[10px] uppercase tracking-wide text-zinc-500">{t("troops.weight", "Supply wt.")}</dt>
                      <dd className="text-sm font-bold text-white">{weight}</dd>
                    </div>
                    <div className="rounded-lg bg-zinc-800/60 p-2">
                      <dt className="text-[10px] uppercase tracking-wide text-zinc-500">{t("troops.costEach", "Cost each")}</dt>
                      <dd className="text-sm font-bold text-white">{perTroop} 📦</dd>
                    </div>
                    <div className="rounded-lg bg-zinc-800/60 p-2">
                      <dt className="text-[10px] uppercase tracking-wide text-zinc-500">{t("troops.timeEach", "Time each")}</dt>
                      <dd className="text-sm font-bold text-white">{perTime}</dd>
                    </div>
                  </dl>
                  {/* Tier selector — T1 always open; T2+ gated on muster research.
                      Locked tiers stay tappable: they say what to research, per
                      Hans's "nothing without a button" rule. */}
                  <div className="mt-3" role="group" aria-label={`Muster tier for ${label(type)}`}>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase tracking-wide text-zinc-500">{t("troops.tier", "Tier")}</span>
                      <span className="text-[10px] text-emerald-300/90">⚔ ×{tierPowerMult(tier)} battle power</span>
                    </div>
                    <div className="mt-1 flex gap-1.5">
                      {TROOP_TIERS.map((tr) => {
                        const unlocked = tierUnlocked(techs, tr);
                        const selected = tier === tr;
                        return (
                          <button
                            key={tr}
                            type="button"
                            onClick={() => {
                              if (unlocked) {
                                setTiers((s) => ({ ...s, [type]: tr }));
                                setHint((h) => ({ ...h, [type]: null }));
                              } else {
                                setHint((h) => ({ ...h, [type]: tierLockHint(tr) }));
                              }
                            }}
                            aria-pressed={selected}
                            data-testid={`tier-${type}-${tr}`}
                            className={`flex-1 rounded-lg border px-2 py-1.5 text-xs font-bold ${
                              selected
                                ? "border-amber-400 bg-amber-500/20 text-amber-200"
                                : unlocked
                                  ? "border-zinc-700 bg-zinc-800/60 text-zinc-300 hover:border-zinc-500"
                                  : "border-zinc-800 bg-zinc-900/60 text-zinc-600"
                            }`}
                          >
                            {unlocked ? `T${tr}` : `🔒 T${tr}`}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <label className="sr-only" htmlFor={`muster-count-${type}`}>
                      {t("troops.countLabel", "How many {label} to muster", { label: label(type) })}
                    </label>
                    <input
                      id={`muster-count-${type}`}
                      type="number"
                      min={1}
                      max={2000}
                      value={counts[type]}
                      placeholder={type === "thunder" || type === "warden" ? "25" : "50"}
                      onChange={(e) => {
                        setCounts((c) => ({ ...c, [type]: e.target.value }));
                        setHint((h) => ({ ...h, [type]: null }));
                      }}
                      className="w-24 rounded-lg border border-zinc-700 bg-zinc-800 px-2 py-2 text-sm text-white"
                      inputMode="numeric"
                    />
                    <button
                      type="button"
                      onClick={() => tryMuster(type)}
                      data-testid={`muster-${type}`}
                      className="flex-1 rounded-lg bg-amber-600 px-4 py-2 text-sm font-bold text-white hover:bg-amber-500 active:bg-amber-700"
                    >
                      {queuedForType
                        ? t("troops.mustering", "Training…")
                        : t("troops.musterTier", "Muster T{tier} {label}", { tier, label: label(type) })}
                    </button>
                  </div>
                  {hint[type] && (
                    <p role="status" className="mt-2 rounded-lg border border-amber-500/40 bg-amber-950/40 px-3 py-2 text-xs text-amber-200">
                      {hint[type]}
                    </p>
                  )}
                  {/* The lock hint names the research; the Go button walks
                      there (owner, Oct 20 2026 — one line, then a Go). */}
                  {onGoToResearch && hint[type] && TROOP_TIERS.some((tr) => hint[type] === tierLockHint(tr)) && (
                    <button
                      type="button"
                      onClick={onGoToResearch}
                      data-testid={`go-research-${type}`}
                      className="btn-std mt-2 w-full rounded-xl border border-amber-300/40 bg-amber-400/15 text-sm font-bold text-amber-100 hover:bg-amber-400/25"
                    >
                      {t("troops.goResearch", "Go to Muster research →")}
                    </button>
                  )}
                  {!hint[type] && (
                    <p className="mt-2 text-xs text-zinc-500">
                      {t("troops.costLineTier", "T{tier}: {cost} supplies · {time} — paid up front, linear builds, no discounts.", {
                        tier,
                        cost: musterCost(type, Math.max(1, Math.trunc(Number(counts[type])) || 0), tier).toLocaleString(),
                        time: fmtLeft(musterDurationMs(Math.max(1, Math.trunc(Number(counts[type])) || 0), tier)),
                      })}
                    </p>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
}
