// LOADOUT TAB — the battle-dressing page (design/loadout.md). Roster rail of
// heroes + leaders, a five-slot mannequin (weapon/armor live; module1/module2
// and relic honestly locked until the module/artifact models land), a stores
// picker for racked forge pieces, and a read-only battle-modifier summary.
//
// Server-authoritative: every equip/unequip posts through the API fns; the
// component only renders `state.forgeItems[].equippedBy` and never invents
// worn state. Battle snapshots carry resolved deltas (engine.resolveHeroEquipment)
// stamped at pledge/commit time — the page shows the same deltas for the
// selected bearer so what you see is what marches.
import { useEffect, useMemo, useState } from "react";
import type { GameState } from "../game/types";
import type { ForgeItem, LoadoutSlot, ForgeGradeId } from "../game/forge";
import { forgeGrade } from "../game/forge";
import { raceText } from "../game/races";
import { useT } from "./i18n/I18n";
import { racePortrait } from "./HeroCard";
import { Sheet, SheetHeader } from "./Sheet";
import HeroGearPanel from "./HeroGearPanel";
import {
  assignedEscortId,
  ESCORT_FIELDS,
  escortCandidates,
  escortFoldedBends,
  escortLane,
  escortSeasoningSummary,
  escortStepFor,
  escortXpOf,
  fieldOfHero,
  type EscortCandidate,
  type EscortFieldId,
} from "../game/escort";
import { sanitizeBarracksHero, trainXpOf } from "../game/war/barracks-hero";
import { keeperXpOf, sanctuaryRecord } from "../game/war/sanctuary";
import { GEAR_BEND_LABELS } from "../game/hero-gear";
import { VehicleFitWindowBody } from "./windows/VehicleFitWindowBody";
import ModifierBench from "./ModifierBench";
import { openWindow } from "../game/windows/window-store";
import type { FitContext, VehicleFitChange, VehicleId } from "../game/vehicle-loadouts";

/** Race portrait WebPs live in public/art/races (correct RaceId spellings). */
const RACE_PORTRAIT = (raceId: string): string => racePortrait(raceId);

/** Downscaled weapon thumbnails: public/art/loadout/weapons/{race}-{family}.webp */
function weaponThumb(item: ForgeItem): string | null {
  const race = item.provenance.race;
  if (!race) return null;
  return `/art/loadout/weapons/${race}-${item.family}.webp`;
}

const SLOT_SILHOUETTE: Record<LoadoutSlot, string> = {
  weapon: "/art/loadout/slot-weapon.webp",
  armor: "/art/loadout/slot-armor.webp",
  module1: "/art/loadout/slot-module.webp",
  module2: "/art/loadout/slot-module.webp",
  relic: "/art/loadout/slot-relic.webp",
};

/** Fallback monogram when a bearer has no race portrait. */
function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export interface LoadoutBearer {
  kind: "hero" | "leader";
  id: string;
}

interface Props {
  state: GameState;
  busy: boolean;
  onEquip: (itemId: string, bearer: LoadoutBearer, slot: LoadoutSlot) => void;
  onUnequip: (itemId: string) => void;
  // HERO GEAR (design/hero-gear.md): the signature armor/modifier panel —
  // optional so other mounts degrade to the forge loadout alone.
  onCraftGear?: (defId: string, grade: ForgeGradeId, requestId: string) => Promise<any>;
  onEquipGear?: (itemId: string, heroId: string) => void;
  onUnequipGear?: (itemId: string) => void;
  // FIELD ASSIGNMENTS = ESCORTS (owner 2026-10-22, game/escort.ts): the
  // desk where heroes are posted to fields — a field's assigned hero IS
  // that field's Escort. Optional so other mounts degrade gracefully.
  onAssignField?: (field: EscortFieldId, heroId: string | null) => void;
  // VEHICLE LOADOUTS (owner Nov 6 2026): the machines' fitting door —
  // the same verbs the in-world window posts (game/vehicle-loadouts).
  // Optional so other mounts degrade to the read-only desk.
  onVehicleFit?: (vehicle: VehicleId, change: VehicleFitChange, ctx: FitContext) => void;
  onKeeperAttend?: (vehicle: VehicleId) => void;
  onMachineRefuel?: (vehicle: VehicleId, fuel: number, battery: number) => void;
  onRecoveryVerb?: (verb: "call-carrier" | "call-refuel" | "tow" | "load-buggy" | "unload-buggy", vehicle?: "ship" | "buggy") => void;
  onUnloadSalvage?: () => void;
  // MODIFIER LINES (Nov 21 2026, game/modifiers.ts): the bench where
  // modifier parts are kept and fitted. Optional like the rest.
  onModifierFit?: (partId: string, hostKind: import("../game/modifiers").ModifierHostKind, hostRef: string) => void;
  onModifierUnfit?: (hostKind: import("../game/modifiers").ModifierHostKind, hostRef: string) => void;
}

const SLOTS: { id: LoadoutSlot; fits: "assault" | "defence" | null; lockedKey: string }[] = [
  { id: "weapon", fits: "assault", lockedKey: "" },
  { id: "armor", fits: "defence", lockedKey: "" },
  { id: "module1", fits: null, lockedKey: "loadout.lockedModules" },
  { id: "module2", fits: null, lockedKey: "loadout.lockedModules" },
  { id: "relic", fits: null, lockedKey: "loadout.lockedRelic" },
];

export default function LoadoutTab({ state, busy, onEquip, onUnequip, onCraftGear, onEquipGear, onUnequipGear, onAssignField, onVehicleFit, onKeeperAttend, onMachineRefuel, onRecoveryVerb, onUnloadSalvage, onModifierFit, onModifierUnfit }: Props) {
  const t = useT();
  const playerRace = state.race ?? null;
  // Armory scene skin — per-race convention /art/armory/{race}-skin.webp,
  // generic armory banner as fallback (the CradleScene ab19b97 pattern).
  const armorySkin = playerRace ? `/art/armory/${playerRace.trim().toLowerCase()}-skin.webp` : null;
  const [armorySrc, setArmorySrc] = useState(armorySkin ?? "/art/loadout/armory-banner.webp");
  useEffect(() => {
    setArmorySrc(armorySkin ?? "/art/loadout/armory-banner.webp");
  }, [armorySkin]);
  const heroes = useMemo(
    () =>
      (state.prologue?.heroes ?? []).map((h) => ({
        kind: "hero" as const,
        id: h.id,
        name: h.name,
        race: h.race as string | null,
      })),
    [state],
  );
  const leaders = useMemo(
    () =>
      (state.leaders ?? []).map((l) => ({
        kind: "leader" as const,
        id: l.id,
        name: l.name,
        race: playerRace,
      })),
    [state, playerRace],
  );
  const roster = useMemo(() => [...heroes, ...leaders], [heroes, leaders]);

  const [bearerId, setBearerId] = useState<string | null>(null);
  const [slotId, setSlotId] = useState<LoadoutSlot>("weapon");
  // Portrait viewer: tapping a roster portrait opens the large portrait sheet.
  // Row tap still selects the bearer — the two affordances stay separate.
  const [portraitId, setPortraitId] = useState<string | null>(null);
  const bearer: LoadoutBearer | null = useMemo(() => {
    const found = roster.find((r) => r.id === (bearerId ?? roster[0]?.id));
    return found ? { kind: found.kind, id: found.id } : null;
  }, [roster, bearerId]);
  const bearerName = roster.find((r) => r.id === bearer?.id)?.name ?? "";
  const portraitBearer = useMemo(
    () => roster.find((r) => r.id === portraitId) ?? null,
    [roster, portraitId],
  );

  const items = state.forgeItems ?? [];
  const worn = useMemo(() => {
    const out = {} as Partial<Record<LoadoutSlot, ForgeItem>>;
    if (!bearer) return out;
    for (const it of items) {
      const eb = it.equippedBy;
      if (eb && eb.kind === bearer.kind && eb.id === bearer.id) out[eb.slot] = it;
    }
    return out;
  }, [items, bearer]);

  const activeSlot = SLOTS.find((s) => s.id === slotId)!;
  const rack = useMemo(() => {
    if (!activeSlot.fits) return [];
    return items.filter(
      (it) => it.kind === activeSlot.fits && it.location === "cradle" && !it.equippedBy,
    );
  }, [items, activeSlot]);

  // Read-only battle-modifier summary: the same resolved deltas the server
  // stamps into battle snapshots (power/guard in hero-attribute space).
  const mods = useMemo(() => {
    const w = worn.weapon;
    const a = worn.armor;
    return {
      power: (w?.stats.power ?? 0) + (a?.stats.power ?? 0),
      guard: (w?.stats.guard ?? 0) + (a?.stats.guard ?? 0),
      pieces: [w, a].filter(Boolean).length,
    };
  }, [worn]);

  if (roster.length === 0) {
    return (
      <div className="p-6 text-sm text-text-3">{t("loadout.noRoster")}</div>
    );
  }

  return (
    <div>
      {/* armory banner */}
      <div className="relative h-32 overflow-hidden rounded-xl border border-white/10 md:h-40">
        <img
          src={armorySrc}
          onError={() => {
            // Race skin missing? Fall back to the generic armory banner.
            if (armorySrc !== "/art/loadout/armory-banner.webp") setArmorySrc("/art/loadout/armory-banner.webp");
          }}
          alt=""
          aria-hidden
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
        <h2 className="absolute bottom-3 start-4 text-lg font-bold text-amber-100">{t("loadout.title")}</h2>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-[220px_1fr_280px]">
      {/* roster rail */}
      <section aria-label={t("loadout.roster")} className="rounded-xl border border-white/10 bg-white/5 p-3">
        <h3 className="text-sm font-semibold text-text-1">{t("loadout.roster")}</h3>
        <div className="mt-2 space-y-1">
          {roster.map((r) => {
            const portrait = r.race ? RACE_PORTRAIT(r.race) : undefined;
            const selected = bearer?.id === r.id;
            return (
              <div
                key={r.id}
                className={`flex w-full items-center gap-2 rounded-lg px-2 py-2 ${
                  selected ? "bg-amber-400/20" : ""
                }`}
              >
                {/* Portrait button: opens the large portrait viewer. Separate from
                    row selection so tapping the picture never changes the bearer. */}
                <button
                  onClick={() => setPortraitId(r.id)}
                  aria-label={t("loadout.viewPortrait", "View portrait of {name}", { name: r.name })}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-white/10"
                >
                  {portrait ? (
                    <img src={portrait} alt="" aria-hidden className="h-11 w-11 rounded-full object-cover" />
                  ) : (
                    <span
                      aria-hidden
                      className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-base font-bold text-text-2"
                    >
                      {initialsOf(r.name)}
                    </span>
                  )}
                </button>
                <button
                  onClick={() => setBearerId(r.id)}
                  aria-pressed={selected}
                  className={`flex min-w-0 flex-1 items-center gap-2 rounded-lg py-2 text-start text-sm ${
                    selected ? "text-amber-100" : "text-text-2 hover:bg-white/5"
                  }`}
                >
                  <span className="truncate">
                    <span className="me-2 text-xs text-text-3">{r.kind === "hero" ? t("loadout.hero") : t("loadout.leader")}</span>
                    {r.name}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* mannequin */}
      <section aria-label={t("loadout.slots")} className="rounded-xl border border-white/10 bg-white/5 dial-plate">
        <h3 className="text-sm font-semibold text-text-1">
          {t("loadout.dressing")} — {bearerName}
        </h3>
        <div className="mt-3 grid gap-2">
          {SLOTS.map((s) => {
            const it = worn[s.id];
            const locked = s.fits === null;
            const selected = slotId === s.id;
            const art = it ? weaponThumb(it) : SLOT_SILHOUETTE[s.id];
            return (
              <div
                key={s.id}
                className={`flex items-center gap-3 rounded-lg border px-3 py-2 ${
                  selected ? "border-amber-400/60 bg-amber-400/10" : "border-white/10 bg-black/20"
                } ${locked ? "opacity-60" : ""}`}
              >
                {art && (
                  <img
                    src={art}
                    alt=""
                    aria-hidden
                    className={`h-12 w-12 shrink-0 rounded-md object-cover ${it ? "" : "opacity-70"}`}
                  />
                )}
                <button
                  onClick={() => setSlotId(s.id)}
                  disabled={locked}
                  aria-pressed={selected}
                  className="flex-1 text-start"
                >
                  <div className="text-xs uppercase tracking-wider text-text-3">{t(`loadout.slot.${s.id}`)}</div>
                  {locked ? (
                    <div className="text-xs text-text-3">{t(s.lockedKey)}</div>
                  ) : it ? (
                    <div className="text-sm text-text-1">
                      {it.name} <span className="text-xs text-text-3">({t(forgeGrade(it.grade).labelKey)})</span>
                    </div>
                  ) : (
                    <div className="text-sm text-text-3">{t("loadout.empty")}</div>
                  )}
                </button>
                {!locked && it && (
                  <button
                    onClick={() => onUnequip(it.id)}
                    disabled={busy}
                    className="ms-2 rounded-lg border border-white/15 px-2 py-1 text-xs text-text-2 hover:bg-white/10 disabled:opacity-50"
                    aria-label={t("loadout.remove", { name: it.name })}
                  >
                    {t("loadout.removeShort")}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* battle-modifier summary */}
        <div className="mt-4 rounded-lg border border-white/10 bg-black/30 p-3">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-text-3">{t("loadout.mods")}</h4>
          {mods.pieces === 0 ? (
            <p className="mt-1 text-xs text-text-3">{t("loadout.noMods")}</p>
          ) : (
            <p className="mt-1 text-sm text-text-1">
              {t("loadout.modsLine", { power: mods.power, guard: mods.guard })}
            </p>
          )}
          <p className="mt-1 text-xs text-text-3">{t("loadout.modsNote")}</p>
        </div>
      </section>

      {/* stores picker */}
      <section aria-label={t("loadout.stores")} className="rounded-xl border border-white/10 bg-white/5 p-3">
        <h3 className="text-sm font-semibold text-text-1">{t("loadout.stores")}</h3>
        <p className="mt-1 text-xs text-text-3">
          {activeSlot.fits
            ? t("loadout.pickFor", { slot: t(`loadout.slot.${activeSlot.id}`) })
            : t(activeSlot.lockedKey)}
        </p>
        <div className="mt-2 max-h-96 space-y-1 overflow-y-auto">
          {rack.length === 0 && activeSlot.fits && (
            <p className="text-xs text-text-3">{t("loadout.rackEmpty")}</p>
          )}
          {rack.map((it) => {
            const thumb = weaponThumb(it);
            return (
              <button
                key={it.id}
                onClick={() => bearer && onEquip(it.id, bearer, activeSlot.id)}
                disabled={busy || !bearer}
                className="flex w-full items-center gap-2 rounded-lg border border-white/10 bg-black/20 px-2 py-2 text-start hover:border-amber-400/50 disabled:opacity-50"
              >
                {thumb && <img src={thumb} alt="" aria-hidden className="h-10 w-10 shrink-0 rounded-md object-cover" />}
                <span>
                  <div className="text-sm text-text-1">{it.name}</div>
                  <div className="text-xs text-text-3">
                    {t(forgeGrade(it.grade).labelKey)} · +{it.stats.power} {t("loadout.power")} · +{it.stats.guard} {t("loadout.guard")}
                  </div>
                </span>
              </button>
            );
          })}
        </div>
      </section>
      </div>

      {/* HERO GEAR (design/hero-gear.md): the selected hero's signature
          armor + modifier rack and Forge bench. Heroes only — leaders
          have no signature gear. */}
      {bearer?.kind === "hero" && onCraftGear && onEquipGear && onUnequipGear ? (
        <HeroGearPanel
          state={state}
          heroId={bearer.id}
          heroName={bearerName}
          busy={busy}
          onCraftGear={onCraftGear}
          onEquipGear={onEquipGear}
          onUnequipGear={onUnequipGear}
        />
      ) : null}

      {/* FIELD ASSIGNMENTS (owner 2026-10-22): the desk where heroes are
          posted to fields. A field's assigned hero IS that field's
          Escort — the helm Escort holds AUTO in battle; the exploration
          Escort seasons on every run. Assignments stick until manually
          changed here (or caught by the first-entry pop-up). */}
      {onAssignField ? (
        <FieldAssignmentDesk state={state} busy={busy} onAssignField={onAssignField} />
      ) : null}

      {/* MACHINES (owner Nov 6 2026): the Doom Buggy and the ship dress
          on this page too — the SAME fitting body the radial wheel
          opens at the machine, here at base where the cranes lift.
          One truth, two doors. */}
      <VehicleDesk state={state} onVehicleFit={onVehicleFit} onKeeperAttend={onKeeperAttend} onMachineRefuel={onMachineRefuel} onRecoveryVerb={onRecoveryVerb} onUnloadSalvage={onUnloadSalvage} />
      {onModifierFit && onModifierUnfit && (
        <ModifierBench state={state} busy={busy} onFit={onModifierFit} onUnfit={onModifierUnfit} />
      )}

      {/* Portrait viewer: a large look at the hero/leader, opened from the
          roster portrait. Selection is untouched — this is view-only. */}
      {portraitBearer ? (
        <PortraitSheet
          name={portraitBearer.name}
          kind={portraitBearer.kind}
          race={portraitBearer.race}
          onClose={() => setPortraitId(null)}
        />
      ) : null}
    </div>
  );
}

/** Large portrait sheet for one roster bearer (race art or monogram fallback). */
function PortraitSheet({
  name,
  kind,
  race,
  onClose,
}: {
  name: string;
  kind: "hero" | "leader";
  race: string | null;
  onClose: () => void;
}) {
  const t = useT();
  const portrait = race ? RACE_PORTRAIT(race) : undefined;
  const kindLabel = kind === "hero" ? t("loadout.hero") : t("loadout.leader");
  const raceLabel = race ? raceText(t, { id: race }, "name", race) : null;
  const subtitle = raceLabel ? `${kindLabel} · ${raceLabel}` : kindLabel;
  return (
    <Sheet open onClose={onClose} labelledBy="loadout-portrait-title" title={name}>
      <SheetHeader id="loadout-portrait-title" title={name} subtitle={subtitle} onClose={onClose} />
      <div className="flex flex-col items-center px-6 py-8">
        {portrait ? (
          <img
            src={portrait}
            alt=""
            aria-hidden
            className="h-52 w-52 rounded-2xl border border-white/10 object-cover"
          />
        ) : (
          <span
            aria-hidden
            className="flex h-52 w-52 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-6xl font-bold text-text-2"
          >
            {initialsOf(name)}
          </span>
        )}
        <p className="mt-4 text-sm text-text-2">{subtitle}</p>
      </div>
    </Sheet>
  );
}

/**
 * The assignment desk (owner 2026-10-22): heroes posted to fields, one
 * hero per field, one field per hero. A field's assigned hero IS that
 * field's Escort. The desk teaches the specialization doctrine in plain
 * words and shows each hero's seasoning — their lines, their step, and
 * (for the helm) the lane their dressed strength bends — so appointing
 * reads as a strategic choice, not a coin flip.
 */
function FieldAssignmentDesk({
  state,
  busy,
  onAssignField,
}: {
  state: GameState;
  busy: boolean;
  onAssignField: (field: EscortFieldId, heroId: string | null) => void;
}) {
  const t = useT();
  const candidates = escortCandidates(state);
  const [pick, setPick] = useState<Partial<Record<EscortFieldId, string>>>({});

  const seasoningLine = (c: EscortCandidate): string => {
    const s = escortSeasoningSummary(c.unit);
    const xp = escortXpOf(c.unit);
    const step = escortStepFor(xp);
    const stepLine =
      step.nextAt !== null
        ? t("escort.seasoningStep", { xp: Math.round(xp), step: step.step, scale: Math.round(step.scale * 100), next: step.nextAt })
        : t("escort.seasoningStepMax", { xp: Math.round(xp), step: step.step, scale: Math.round(step.scale * 100) });
    if (s.lines.length === 0) return `${t("escort.noSeasoning")} · ${stepLine}`;
    const head = s.wellRounded
      ? t("escort.wellRounded")
      : t("escort.seasonedFast", { line: t(`escort.line.${s.lines[0].line}`) });
    return `${head} · ${stepLine}`;
  };

  // On the Barracks card, a candidate's TRAINING record is the line
  // that decides the post (barracks-hero.ts: musters, formations and
  // Arena practice season it; the Dream bar reads it).
  const barracksRec = sanitizeBarracksHero(state.barracksHero);
  const trainLine = (c: EscortCandidate): string => {
    const xp = trainXpOf(barracksRec, c.id);
    return xp > 0 ? t("barracksHero.heroXp", { xp }) : t("barracksHero.heroNoXp");
  };

  // On the Sanctuary card, a candidate's KEEPER record is the line
  // that decides the post (war/sanctuary.ts: the healed season him,
  // and his bends are read off it).
  const sanctuaryRec = sanctuaryRecord(state);
  const keeperLine = (c: EscortCandidate): string => {
    const xp = keeperXpOf(sanctuaryRec, c.id);
    return xp > 0 ? t("sanctuary.heroXp", { xp }) : t("sanctuary.heroNoXp");
  };

  return (
    <section className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] dial-plate" data-testid="escort-desk">
      <h3 className="text-sm font-semibold tracking-wide text-text-1">{t("escort.title")}</h3>
      <p className="mt-1 text-xs leading-relaxed text-text-2">{t("escort.teach")}</p>
      {candidates.length === 0 ? (
        <p className="mt-3 text-sm text-text-2">{t("escort.noHeroes")}</p>
      ) : (
        ESCORT_FIELDS.map((field) => {
          const currentId = assignedEscortId(state, field);
          const current = currentId ? candidates.find((c) => c.id === currentId) : null;
          const chosen = pick[field] ?? currentId ?? "";
          return (
            <div key={field} className="mt-4 rounded-xl border border-white/10 bg-black/20 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-text-1">
                  {t("escort.ofField", { field: t(`escort.field.${field}`) })}
                </p>
                <p className="text-xs text-text-2" data-testid={`escort-current-${field}`}>
                  {current ? current.name : t("escort.unassigned")}
                </p>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <select
                  data-testid={`escort-select-${field}`}
                  className="btn-std rounded-lg border border-white/15 bg-black/40 text-sm text-text-1"
                  value={chosen}
                  onChange={(e) => setPick((p) => ({ ...p, [field]: e.target.value }))}
                >
                  <option value="">{t("escort.pickHero")}</option>
                  {candidates.map((c) => {
                    const post = fieldOfHero(state, c.id);
                    return (
                      <option key={c.id} value={c.id}>
                        {post && post !== field ? `${c.name} — ${t("escort.ofField", { field: t(`escort.field.${post}`) })}` : c.name}
                      </option>
                    );
                  })}
                </select>
                <button
                  type="button"
                  data-testid={`escort-assign-${field}`}
                  disabled={busy || !chosen || chosen === currentId}
                  onClick={() => chosen && onAssignField(field, chosen)}
                  className="btn-std rounded-lg border border-cyan-300/40 bg-cyan-400/15 text-sm font-semibold text-cyan-100 disabled:opacity-40"
                >
                  {t("escort.assign")}
                </button>
                {currentId ? (
                  <button
                    type="button"
                    data-testid={`escort-clear-${field}`}
                    disabled={busy}
                    onClick={() => {
                      setPick((p) => ({ ...p, [field]: "" }));
                      onAssignField(field, null);
                    }}
                    className="btn-std rounded-lg border border-white/15 text-sm text-text-2 disabled:opacity-40"
                  >
                    {t("escort.clear")}
                  </button>
                ) : null}
              </div>
              <ul className="mt-3 space-y-1.5">
                {candidates.map((c) => {
                  const lane = field === "helm" ? escortLane(escortFoldedBends(state, c.id)) : null;
                  const lanePct = lane
                    ? Math.max(1, Math.round(lane.pct * escortStepFor(escortXpOf(c.unit)).scale))
                    : 0;
                  return (
                    <li key={c.id} className="text-xs leading-relaxed text-text-2">
                      <span className="font-medium text-text-1">{c.name}</span> — {seasoningLine(c)}
                      {lane ? (
                        <>
                          {" · "}
                          {t("escort.whyHelm", { lane: GEAR_BEND_LABELS[lane.key], pct: lanePct })}
                        </>
                      ) : null}
                      {field === "barracks" ? (
                        <>
                          {" · "}
                          {trainLine(c)}
                        </>
                      ) : null}
                      {field === "sanctuary" ? (
                        <>
                          {" · "}
                          {keeperLine(c)}
                        </>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })
      )}
    </section>
  );
}

/**
 * THE MACHINE DESK (owner Nov 6 2026): the Loadout page's door to the
 * vehicle fits. Both machines stand here at base — the cranes lift,
 * so the fitting bodies run with atBase — and every change posts the
 * same server verb the in-world wheel's window posts. One truth,
 * two doors: what you fit here is what the machine wears out there.
 */
function VehicleDesk({
  state,
  onVehicleFit,
  onKeeperAttend,
  onMachineRefuel,
  onRecoveryVerb,
  onUnloadSalvage,
}: {
  state: GameState;
  onVehicleFit?: (vehicle: VehicleId, change: VehicleFitChange, ctx: FitContext) => void;
  onKeeperAttend?: (vehicle: VehicleId) => void;
  onMachineRefuel?: (vehicle: VehicleId, fuel: number, battery: number) => void;
  onRecoveryVerb?: (verb: "call-carrier" | "call-refuel" | "tow" | "load-buggy" | "unload-buggy", vehicle?: "ship" | "buggy") => void;
  onUnloadSalvage?: () => void;
}) {
  const t = useT();
  return (
    <section className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] dial-plate" data-testid="vehicle-desk">
      <h3 className="text-sm font-semibold tracking-wide text-text-1">{t("vehicle.deskTitle")}</h3>
      <p className="mt-1 text-xs leading-relaxed text-text-2">{t("vehicle.deskTeach")}</p>
      {/* THE SHIP'S OWN LOADOUT (ship-loadout build, Nov 21 2026):
          her own window — the as-fitted read over her fitting —
          opens from the desk too (AppShell's WindowHost renders it
          above the shell, the same window every door opens). */}
      <button
        type="button"
        data-testid="ship-loadout-desk-open"
        onClick={() =>
          openWindow("ship-loadout", {
            key: "ship",
            titleKey: "windows.shipLoadoutTitle",
            titleFallback: "Ship loadout",
            props: { atBase: true },
          })
        }
        className="mt-2 min-h-[40px] rounded-lg border border-amber-400/50 bg-amber-400/15 px-3 text-xs font-semibold text-amber-100"
      >
        🚀 {t("windows.shipLoadoutTitle", "Ship loadout")}
      </button>
      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        {(["buggy", "ship"] as VehicleId[]).map((vehicle) => (
          <div key={vehicle} className="flex h-[540px] flex-col overflow-hidden rounded-xl border border-white/10 bg-black/25">
            <VehicleFitWindowBody state={state} vehicle={vehicle} atBase onVehicleFit={onVehicleFit} onKeeperAttend={onKeeperAttend} onMachineRefuel={onMachineRefuel} onRecoveryVerb={onRecoveryVerb} onUnloadSalvage={onUnloadSalvage} />
          </div>
        ))}
      </div>
    </section>
  );
}
