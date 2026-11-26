// VehicleFitWindowBody — THE FITTING WINDOW (owner design, Nov 6
// 2026): tap the machine, the wheel opens, LOADOUT opens this — the
// vehicle, its slots, and an INVENTORY BOX you put things into from
// what you own, "just like EVE." One component, two doors: the EVE
// window at the machine (in the field — the refit gates stand) and
// the Loadout page's machine desk (at base — the cranes lift). Same
// fit record, same verbs, same refusals: every tap is dry-run against
// the colony's own state through game/vehicle-loadouts.ts FIRST, so
// a refusal shows its NEED / HAVE / SHORT ledger in place, beside the
// still-present button (Button-Is-Always-There); a pass posts through
// the host's server door, which re-runs the same verb authoritatively.
import { useMemo, useState } from "react";
import type { GameState } from "../../game/types";
import { useT } from "../i18n/I18n";
import {
  applyVehicleFit,
  ensureVehicleFits,
  holderShipClass,
  integralGunKind,
  keeperOf,
  mountBacked,
  rackCount,
  rackReadiness,
  type FitContext,
  type FitResult,
  type VehicleFitChange,
  type VehicleFitHolder,
  type VehicleId,
} from "../../game/vehicle-loadouts";
import { EXTRACTOR_PACK_KIND, TURRET_PACK_KINDS, packCount, turretPackSpec, turretPackStateOf } from "../../game/turret-packs";
import { noteTutEvent } from "../../game/tutorial/framework";
import { BUGGY_HP_MAX, BUGGY_PLATING_MAX_TIER, BUGGY_PLATING_SOAK_PER_TIER, BUGGY_PLATING_SPEED_PER_TIER, mountProfileFor } from "../../game/ground/vehicles";
import { buggyArtSrcFor } from "../../game/ground/buggy-skins";
import { SHIP_HP_MAX, SHIP_HULL, SHIP_HULL_MAX_TIER, SHIP_HULL_PER_TIER, SHIP_HULL_SPEED_PER_TIER, shipGunProfileFor } from "../../game/ground/ship-flight";
import { BUGGY_TANK, SHIP_TANK, createMachinePower, machineSilent } from "../../game/vehicle-power";

import { ensureSalvage, salvageItemName, salvageItemStateLine } from "../../game/salvage";
import { gunClassAllowed, gunClassGateLine, weaponDef } from "../../game/weapons";
import { ARMOR_KINDS, armorPoolMax } from "../../game/armor";
import { SHIP_TOOL_KINDS } from "../../game/ship-tool-seam";
import { escortCandidates } from "../../game/escort";
import { openWindow } from "../../game/windows/window-store";
import { CrewSeatsPanel } from "./CrewSeatsPanel";
import { RackContainerPanel } from "./RackContainerPanel";
import { savedCrewAssignment, simulateFitChanges, stageCrewPick } from "../../game/crew-seats";

/** THE LOADOUT RUN'S EARS (tutorial, Nov 12 2026): the lesson's rack
 *  steps complete on the real load/unload. This window's dry-run
 *  verdict is the server's own (see the header: the verb is
 *  deterministic, the verdict identical), so a passed dry-run is the
 *  honest moment to report the act. The SHIP's rack only — the
 *  lesson teaches the ship's container. */
function noteRackForSchool(vehicle: VehicleId, change: VehicleFitChange): void {
  if (vehicle !== "ship") return;
  if (change.type === "load-rack") {
    if (change.item.type === "pack" && change.item.id === EXTRACTOR_PACK_KIND) {
      noteTutEvent({ name: "rack", orderKind: "load-extractor" });
    } else if (change.item.type === "pack") {
      noteTutEvent({ name: "rack", orderKind: "load-turret" });
    }
  } else if (change.type === "unload-rack") {
    noteTutEvent({ name: "rack", orderKind: "unload" });
  }
}

export type VehicleFitSection = "gun" | "armor" | "rack" | "crew" | "keeper" | "presets" | "tool";

const SECTIONS: VehicleFitSection[] = ["gun", "armor", "rack", "crew", "keeper", "presets"];
/** The ship's sections carry the TOOL seat too (salvage build,
 *  Nov 22 2026) — the buggy has no tool seat and never shows it. */
const SHIP_SECTIONS: VehicleFitSection[] = [...SECTIONS, "tool"];

/** Dry-run a change against a clone of the colony's fitting-relevant
 *  state: the verb is deterministic, so the verdict (and its ledger)
 *  is exactly the one the server will give. */
function dryRunFit(state: GameState, vehicle: VehicleId, change: VehicleFitChange, ctx: FitContext): FitResult {
  const slice: VehicleFitHolder = {
    vehicleFits: state.vehicleFits,
    resources: { ...state.resources },
    turretPacks: state.turretPacks,
    leaders: state.leaders,
    earnedHeroes: state.earnedHeroes,
    prologue: state.prologue,
    pilotSkills: state.pilotSkills,
    mechSkills: state.mechSkills,
    salvage: state.salvage,
    // The yard record rides the dry-run too (weapons & armor wave):
    // the gun-class gate must judge the same hull here as the
    // server will, or a frigate's lawful fit reads refused.
    worldMap: state.worldMap,
  };
  const clone = structuredClone(slice) as VehicleFitHolder;
  return applyVehicleFit(clone, vehicle, change, ctx);
}

function shipArtSrc(state: GameState): string {
  const race = state.race ? String(state.race) : null;
  return race ? `/art/ships/${race}-frigate.webp` : "/art/ships/frigate-v3.webp";
}

export interface VehicleFitWindowBodyProps {
  state: GameState;
  vehicle: VehicleId;
  /** Which section stands open first (the wheel's spokes land here). */
  initialSection?: string;
  /** At base (the Loadout page door) or in the field (the window at
   *  the machine — refit gates stand). */
  atBase?: boolean;
  /** The machine's real motion when the window was opened at her
   *  side (scene joinery, Nov 6 2026 — the wheel carries it through
   *  the window props): the fit verb's moving gate reads it, so a
   *  machine caught rolling refuses refits in this window too. */
  moving?: boolean;
  onVehicleFit?: (vehicle: VehicleId, change: VehicleFitChange, ctx: FitContext) => void;
  onKeeperAttend?: (vehicle: VehicleId) => void;
  /** Load fuel/battery from the stores into her tanks (burn-cascade
   *  build — machineRefuelFn at the host). One pack per tap. */
  onMachineRefuel?: (vehicle: VehicleId, fuel: number, battery: number) => void;
  /** RECOVERY (Nov 9 2026 — recoveryVerbFn at the host): the carrier
   *  call, the tow, and the buggy's load/unload aboard the ship. The
   *  server judges every gate; a shut door answers in plain words. */
  onRecoveryVerb?: (verb: RecoveryDoorVerb) => void;
  /** UNLOAD THE SALVAGE HOLD (salvage build, Nov 22 2026): the
   *  keeping door — stands in the ship's Tool section at base and
   *  posts through unloadSalvageFn at the host. */
  onUnloadSalvage?: () => void;
}

export type RecoveryDoorVerb = "call-carrier" | "call-refuel" | "tow" | "load-buggy" | "unload-buggy";

export function VehicleFitWindowBody({ state, vehicle, initialSection, atBase, moving, onVehicleFit, onKeeperAttend, onMachineRefuel, onRecoveryVerb, onUnloadSalvage }: VehicleFitWindowBodyProps) {
  const t = useT();
  const [section, setSection] = useState<VehicleFitSection>(
    SHIP_SECTIONS.includes(initialSection as VehicleFitSection) ? (initialSection as VehicleFitSection) : "gun",
  );
  const [result, setResult] = useState<FitResult | null>(null);
  const [presetName, setPresetName] = useState("");
  /** The preset row being renamed, and its draft name (saved-loadouts
   *  build, Nov 26 2026 — the book's rename door). */
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [shipSrc, setShipSrc] = useState(() => shipArtSrc(state));

  const ctx: FitContext = useMemo(() => ({ atBase: atBase === true, moving: moving === true }), [atBase, moving]);
  const fits = useMemo(() => ensureVehicleFits(state), [state]);
  const fit = vehicle === "buggy" ? fits.buggy : fits.ship;
  /** The command ship's hull class (weapons & armor wave): the gun
   *  rows read their class gate off it — a lawful fit and a gated
   *  one are both shown, the gate in one line (the Button Law). */
  const shipCls = useMemo(() => holderShipClass(state), [state]);
  const packs = useMemo(() => turretPackStateOf(state), [state]);
  const readiness = useMemo(() => rackReadiness(state, vehicle), [state, vehicle]);
  const backed = useMemo(() => mountBacked(state, vehicle), [state, vehicle]);
  const keeperId = keeperOf(state, vehicle);
  /** The gear locker (salvage build): recovered instances that fit
   *  as themselves — guns, plating, tool modules. */
  const locker = useMemo(() => ensureSalvage(state).gear, [state]);
  const sections = vehicle === "ship" ? SHIP_SECTIONS : SECTIONS;

  const doChange = (change: VehicleFitChange) => {
    if (!onVehicleFit) {
      setResult({ ok: false, error: t("vehicle.readOnly") });
      return;
    }
    const r = dryRunFit(state, vehicle, change, ctx);
    setResult(r);
    if (r.ok) {
      onVehicleFit(vehicle, change, ctx);
      noteRackForSchool(vehicle, change);
    }
  };

  /** THE CREW SAVE (owner, Nov 12 2026): the seats panel stages its
   *  picks and hands the whole diff here. The sequence is PROVEN
   *  against a clone through the standing seat verbs first — any
   *  refusal shows here and NOTHING posts; a clean proof posts each
   *  change through the same server door every other fit change
   *  uses, in one go. */
  const doSaveCrew = (v: VehicleId, changes: VehicleFitChange[]) => {
    if (!onVehicleFit) {
      setResult({ ok: false, error: t("vehicle.readOnly") });
      return;
    }
    if (changes.length === 0) return;
    const verdict = simulateFitChanges(state, v, changes, ctx);
    if (!verdict.ok) {
      setResult(verdict);
      return;
    }
    for (const change of changes) onVehicleFit(v, change, ctx);
    setResult({ ok: true, note: t("vehicle.seats.saved", "Crew saved ✓") });
    // THE LOADOUT RUN'S EAR (tutorial, Nov 12 2026): the lesson's
    // crew step completes only on a save that lands with the ship's
    // two working seats filled — fold the posted changes through the
    // same move semantics the verbs apply (stageCrewPick) over the
    // saved assignment, and report only when pilot AND engineer both
    // stand in the result.
    if (v === "ship") {
      let assignment = savedCrewAssignment(state, v);
      for (const change of changes) {
        if (change.type === "seat") assignment = stageCrewPick(assignment, "pilot", change.heroId);
        else if (change.type === "seat-station") assignment = stageCrewPick(assignment, change.station, change.heroId);
      }
      if (assignment.pilot && assignment.engineer) noteTutEvent({ name: "crew", orderKind: "saved" });
    }
  };

  const vehicleName = vehicle === "buggy" ? t("vehicle.buggy") : t("vehicle.ship");
  // The colony's own race skin (buggy-skins' one resolver) — the fit
  // window shows the same machine the ground draws.
  const art = vehicle === "buggy" ? buggyArtSrcFor(state.race, "side") : shipSrc;
  const maxTier = vehicle === "buggy" ? BUGGY_PLATING_MAX_TIER : SHIP_HULL_MAX_TIER;
  const roster = useMemo(() => {
    const heroes = escortCandidates(state).map((c) => ({ id: c.id, name: c.name, kind: "hero" as const, specialty: null as string | null }));
    const leaders = (state.leaders ?? []).map((l) => ({ id: l.id, name: l.name, kind: "leader" as const, specialty: (l as { specialty?: string }).specialty ?? null }));
    const seen = new Set<string>();
    return [...heroes, ...leaders].filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)));
  }, [state]);

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid={`vehicle-fit-${vehicle}`}>
      {/* the machine herself — painted art, never a programmer shape */}
      <div className="flex items-center gap-3 border-b border-white/10 px-3 py-2">
        <img
          src={art}
          onError={vehicle === "ship" && shipSrc !== "/art/ships/frigate-v3.webp" ? () => setShipSrc("/art/ships/frigate-v3.webp") : undefined}
          alt=""
          aria-hidden
          className="h-16 w-24 shrink-0 rounded-lg border border-white/10 object-cover"
        />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-bold text-amber-100">{vehicleName}</div>
          <div className={`mt-0.5 inline-block rounded px-1.5 py-0.5 text-[11px] font-semibold ${readiness.status === "racked" ? "bg-emerald-400/15 text-emerald-200" : "bg-red-400/15 text-red-200"}`}>
            {readiness.status === "racked" ? t("vehicle.racked") : `${t("vehicle.missing")} — ${readiness.missing.map((l) => `${l.label} ${l.short}`).join(" · ")}`}
          </div>
          <div className="mt-0.5 text-[11px] text-text-3">{atBase ? t("vehicle.baseNote") : t("vehicle.fieldNote")}</div>
        </div>
      </div>

      {/* RECOVERY — THE PLAINLY-LABELED DOOR AT THE WINDOW'S TOP
          (pilot-recovery fix, strand 3, Nov 21 2026): this body's
          power ledger, refuel buttons and recovery block live in
          the KEEPER tab — a crew-readiness word — and a stranded
          pilot who opened her window on the ground found gun
          fittings and no Refuel anywhere (the owner's own report,
          twice in one day). This door stands above the tabs, on
          every tab, in plain words, and opens the seat-recovery
          window for THIS machine: Refuel / Call carrier / Tow, the
          same judges, unburied. The keeper tab's blocks stand as
          they were — one truth, more doors. */}
      <div className="border-b border-white/10 px-3 py-2">
        <button
          type="button"
          data-testid="vehicle-recovery-open"
          onClick={() => openWindow("seat-recovery", {
            key: vehicle,
            titleKey: "windows.seatRecoveryTitle",
            titleFallback: "Recovery",
            props: { seatVehicle: vehicle },
          })}
          className="flex min-h-[44px] w-full items-center rounded-lg border border-amber-300/50 bg-amber-400/10 px-3 text-left text-sm font-bold text-amber-100"
        >
          🆘 {t("seatRecovery.button", "Recovery")} — {vehicle === "ship" ? t("seatRecovery.panelHintShip", "refuel, call the carrier, tow") : t("seatRecovery.panelHintBuggy", "refuel, call the ship, tow")}
        </button>
        {/* HER TANKS AT A GLANCE (stranded-recovery fix, Nov 22 2026):
            the plain line at the window's head — have X of Y per
            tank, EMPTY at zero, which source she's burning — so a
            man reads his fuel state without digging the keeper tab. */}
        {(() => {
          const rec = state.vehicleMachines?.[vehicle] ?? null;
          if (!rec) return null;
          const tank = vehicle === "buggy" ? BUGGY_TANK : SHIP_TANK;
          const power = rec.power ?? createMachinePower(state.race);
          const fmt = (v: number) => String(Math.round(v * 10) / 10);
          return (
            <p className="mt-1.5 text-[11px] font-semibold text-sky-100/80" data-testid="vehicle-fit-tanks">
              {t("cockpit.tankLine", "Fuel {f} of {ft}{fe} · Battery {b} of {bt}{be}", {
                f: fmt(power.fuel),
                ft: String(tank.fuel),
                fe: power.fuel <= 0 ? ` — ${t("tank.empty", "EMPTY")}` : "",
                b: fmt(power.battery),
                bt: String(tank.battery),
                be: power.battery <= 0 ? ` — ${t("tank.empty", "EMPTY")}` : "",
              })}
              {" · "}{t("seatRecovery.burningLine", "Burning now: {what}", { what: power.active === "battery" ? t("ground.supply.battery", "Battery") : t("ground.supply.fuel", "Fuel") })}
            </p>
          );
        })()}
      </div>

      {/* section tabs */}
      <div className="flex flex-wrap gap-1 border-b border-white/10 px-3 py-2" role="tablist" aria-label={t("vehicle.windowTitle")}>
        {sections.map((s) => (
          <button
            key={s}
            role="tab"
            aria-selected={section === s}
            data-testid={`vehicle-tab-${s}`}
            onClick={() => setSection(s)}
            className={`min-h-[36px] rounded-lg border px-2.5 text-xs font-semibold ${section === s ? "border-amber-400/60 bg-amber-400/15 text-amber-100" : "border-white/10 text-text-2 hover:bg-white/5"}`}
          >
            {t(`vehicle.tab.${s}`)}
          </button>
        ))}
      </div>

      {/* the last verdict — refusals carry their ledger in place */}
      {result ? (
        <div className={`mx-3 mt-2 rounded-lg border px-3 py-2 ${result.ok ? "border-emerald-300/30 bg-emerald-400/10" : "border-red-300/30 bg-red-400/10"}`} data-testid="vehicle-fit-result">
          <p className="text-xs text-text-1">{result.ok ? result.note : result.error}</p>
          {result.ledger && result.ledger.length > 0 ? (
            <table className="mt-1.5 w-full text-[11px] text-text-2">
              <thead>
                <tr className="text-left text-text-3">
                  <th className="pr-2 font-medium"></th>
                  <th className="pr-2 font-medium">{t("vehicle.need")}</th>
                  <th className="pr-2 font-medium">{t("vehicle.have")}</th>
                  <th className="font-medium">{t("vehicle.short")}</th>
                </tr>
              </thead>
              <tbody>
                {result.ledger.map((l, i) => (
                  <tr key={i}>
                    <td className="pr-2">{l.label}</td>
                    <td className="pr-2">{l.need}</td>
                    <td className="pr-2">{l.have}</td>
                    <td className={l.short > 0 ? "font-semibold text-red-200" : ""}>{l.short}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
        </div>
      ) : null}

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        {section === "gun" ? (
          <div className="space-y-1.5">
            {/* her own gun — always there, always fittable */}
            <GunRow
              name={t(vehicle === "buggy" ? "vehicle.ownGun.buggy" : "vehicle.ownGun.ship")}
              sub={vehicle === "buggy" ? t("vehicle.profileLine", { dmg: "0.05", range: "120" }) : t("vehicle.profileShipLine", { dmg: "0.045" })}
              fitted={!fit.gunKind || fit.gunKind === integralGunKind(vehicle)}
              fittedLabel={t("vehicle.fitted")}
              fitLabel={t("vehicle.fit")}
              testId="vehicle-gun-integral"
              onFit={() => doChange({ type: "fit-gun", kind: null })}
            />
            {fit.gunKind && !backed ? (
              <p className="rounded-lg border border-red-300/30 bg-red-400/10 px-2 py-1.5 text-[11px] text-red-100" data-testid="vehicle-backing-gone">{t("vehicle.backingGone")}</p>
            ) : null}
            {TURRET_PACK_KINDS.map((kind) => {
              const spec = turretPackSpec(kind);
              const buggyProfile = vehicle === "buggy" ? mountProfileFor(kind) : null;
              const shipProfile = vehicle === "ship" ? shipGunProfileFor(kind) : null;
              const onRack = rackCount(fit, "pack", kind);
              const held = packCount(packs, kind);
              // THE CATALOGUE CARD (weapons & armor wave): class +
              // damage word lead the row; a gun this hull may not
              // carry keeps its Fit button and speaks its gate in
              // one line (the Button Law) — the dry-run and the
              // server refuse with the same words.
              const def = weaponDef(kind);
              const card = def ? `${t(`vehicle.cls.${def.cls}`)} · ${t(`vehicle.dmg.${def.kind}`)} · ` : "";
              const gate = vehicle === "ship" && def && !gunClassAllowed(shipCls, kind) ? gunClassGateLine(shipCls, kind) : null;
              return (
                <GunRow
                  key={kind}
                  name={spec?.name ?? kind}
                  sub={
                    gate ??
                    (buggyProfile
                      ? `${card}${t("vehicle.profileLine", { dmg: buggyProfile.dmg.toFixed(3), range: String(buggyProfile.rangeM) })} · ${t("vehicle.onRack", { n: String(onRack) })} · ${t("vehicle.packsHeld", { n: String(held) })}`
                      : shipProfile
                        ? `${card}${t("vehicle.profileShipLine", { dmg: shipProfile.dmg.toFixed(3) })} · ${t("vehicle.onRack", { n: String(onRack) })} · ${t("vehicle.packsHeld", { n: String(held) })}`
                        : t("vehicle.noGunForFigures"))
                  }
                  fitted={fit.gunKind === kind}
                  fittedLabel={t("vehicle.fitted")}
                  fitLabel={t("vehicle.fit")}
                  testId={`vehicle-gun-${kind}`}
                  onFit={() => doChange({ type: "fit-gun", kind })}
                />
              );
            })}
          </div>
        ) : null}

        {section === "gun" ? (
          <div className="mt-1.5 space-y-1.5">
            {/* SALVAGED GUNS (salvage build, Nov 22 2026): locker
                instances fit as themselves — a remnant fires at
                half rate, full damage (the judge prices it). */}
            {fit.gunInstance ? (
              <div className="flex items-center gap-2 rounded-lg border border-amber-400/60 bg-amber-400/10 px-2.5 py-2" data-testid="vehicle-gun-instance">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium text-text-1">{salvageItemName(fit.gunInstance)}</span>
                  <span className="block text-[11px] text-text-3">{salvageItemStateLine(fit.gunInstance)} · {t("vehicle.fromSalvage")}</span>
                </span>
                <button data-testid="vehicle-gun-instance-unfit" onClick={() => doChange({ type: "fit-gear-gun", itemId: null })} className="min-h-[36px] shrink-0 rounded-lg border border-cyan-300/40 bg-cyan-400/15 px-2.5 text-xs font-semibold text-cyan-100">
                  {t("vehicle.unfit")}
                </button>
              </div>
            ) : null}
            {locker.filter((i) => i.kind === "gun").map((item) => {
              const def = weaponDef(item.ref);
              const card = def ? `${t(`vehicle.cls.${def.cls}`)} · ${t(`vehicle.dmg.${def.kind}`)} · ` : "";
              const gate = vehicle === "ship" && def && !gunClassAllowed(shipCls, item.ref) ? gunClassGateLine(shipCls, item.ref) : null;
              return (
                <GunRow
                  key={item.id}
                  name={salvageItemName(item)}
                  sub={gate ?? `${card}${salvageItemStateLine(item)} · ${t("vehicle.fromSalvage")}`}
                  fitted={false}
                  fittedLabel={t("vehicle.fitted")}
                  fitLabel={t("vehicle.fit")}
                  testId={`vehicle-gun-gear-${item.id}`}
                  onFit={() => doChange({ type: "fit-gear-gun", itemId: item.id })}
                />
              );
            })}
          </div>
        ) : null}

        {section === "armor" ? (
          <div className="space-y-1.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-text-3">{t(vehicle === "buggy" ? "vehicle.armorName.buggy" : "vehicle.armorName.ship")}</h4>
            {/* THE KIND (weapons & armor wave — spec §3): one kind
                per fit, each answering one damage word. A salvaged
                piece wears its own skin (plate) — the kind rows
                stand down while one is fitted. Kind changes are
                yard work: the verb refuses in the field, in place. */}
            {!fit.platingInstance ? (
              <div className="space-y-1.5" data-testid="vehicle-armor-kinds">
                <h5 className="text-[11px] font-semibold uppercase tracking-wider text-text-3">{t("vehicle.kindTitle")}</h5>
                {ARMOR_KINDS.map((kind) => {
                  const pool = armorPoolMax(kind, fit.tier);
                  return (
                    <GunRow
                      key={kind}
                      name={t(`vehicle.kind.${kind}`)}
                      sub={`${t(`vehicle.kindLine.${kind}`)}${pool > 0 ? ` · ${t("vehicle.poolLine", { pool: String(pool) })}` : ""}`}
                      fitted={fit.platingKind === kind}
                      fittedLabel={t("vehicle.fitted")}
                      fitLabel={t("vehicle.fit")}
                      testId={`vehicle-kind-${kind}`}
                      onFit={() => doChange({ type: "fit-plating", tier: fit.tier, kind })}
                    />
                  );
                })}
              </div>
            ) : null}
            {Array.from({ length: maxTier + 1 }, (_, tier) => {
              const speedPct = Math.round((1 - (vehicle === "buggy" ? BUGGY_PLATING_SPEED_PER_TIER : SHIP_HULL_SPEED_PER_TIER) * tier) * 100);
              const sub =
                vehicle === "buggy"
                  ? `${t("vehicle.speedLine", { pct: `${speedPct}%` })} · ${t("vehicle.soakLine", { pct: String(Math.round(BUGGY_PLATING_SOAK_PER_TIER * tier * 100)) })}`
                  : `${t("vehicle.speedLine", { pct: `${speedPct}%` })} · ${t("vehicle.hullLine", { hull: String(Math.round(SHIP_HP_MAX * (1 + SHIP_HULL_PER_TIER * tier))) })}`;
              return (
                <GunRow
                  key={tier}
                  name={t("vehicle.tierLine", { tier: String(tier) })}
                  sub={sub}
                  fitted={fit.tier === tier}
                  fittedLabel={t("vehicle.fitted")}
                  fitLabel={t("vehicle.fit")}
                  testId={`vehicle-tier-${tier}`}
                  onFit={() => doChange({ type: "fit-plating", tier })}
                />
              );
            })}
          </div>
        ) : null}

        {section === "armor" ? (
          <div className="mt-1.5 space-y-1.5">
            {/* SALVAGED PLATING (salvage build): locker armor
                instances fit as themselves — a remnant protects
                at half (the judges price it). */}
            {fit.platingInstance ? (
              <div className="flex items-center gap-2 rounded-lg border border-amber-400/60 bg-amber-400/10 px-2.5 py-2" data-testid="vehicle-plating-instance">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium text-text-1">{salvageItemName(fit.platingInstance)}</span>
                  <span className="block text-[11px] text-text-3">{salvageItemStateLine(fit.platingInstance)} · {t("vehicle.fromSalvage")}</span>
                </span>
                <button data-testid="vehicle-plating-instance-unfit" onClick={() => doChange({ type: "fit-gear-plating", itemId: null })} className="min-h-[36px] shrink-0 rounded-lg border border-cyan-300/40 bg-cyan-400/15 px-2.5 text-xs font-semibold text-cyan-100">
                  {t("vehicle.unfit")}
                </button>
              </div>
            ) : null}
            {locker.filter((i) => i.kind === "armor").map((item) => (
              <GunRow
                key={item.id}
                name={salvageItemName(item)}
                sub={`${salvageItemStateLine(item)} · ${t("vehicle.fromSalvage")}`}
                fitted={false}
                fittedLabel={t("vehicle.fitted")}
                fitLabel={t("vehicle.fit")}
                testId={`vehicle-plating-gear-${item.id}`}
                onFit={() => doChange({ type: "fit-gear-plating", itemId: item.id })}
              />
            ))}
          </div>
        ) : null}

        {section === "tool" && vehicle === "ship" ? (
          <div className="space-y-1.5" data-testid="vehicle-tool-seat">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-text-3">{t("vehicle.toolTitle")}</h4>
            <p className="text-[11px] text-text-3">{t("vehicle.toolLine")}</p>
            {SHIP_TOOL_KINDS.map((kind) => {
              const held = locker.filter((i) => i.kind === "tool" && i.ref === kind);
              const fitted = fits.ship.toolKind === kind;
              const name = kind === "salvage" ? t("vehicle.tool.salvage") : t("vehicle.tool.mining");
              return (
                <div key={kind} className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 ${fitted ? "border-amber-400/60 bg-amber-400/10" : "border-white/10 bg-black/20"}`}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium text-text-1">{name}</span>
                    <span className="block text-[11px] text-text-3">
                      {fitted
                        ? `${t("vehicle.fitted")}${fits.ship.toolInstance?.remnant ? ` · ${t("vehicle.remnantTool")}` : ""}`
                        : held.length > 0
                          ? t("vehicle.toolHeld", { n: String(held.length) })
                          : t("vehicle.toolNone")}
                    </span>
                  </span>
                  {fitted ? (
                    <button data-testid={`vehicle-tool-unfit-${kind}`} onClick={() => doChange({ type: "fit-tool", kind: null })} className="min-h-[36px] shrink-0 rounded-lg border border-cyan-300/40 bg-cyan-400/15 px-2.5 text-xs font-semibold text-cyan-100">
                      {t("vehicle.unfit")}
                    </button>
                  ) : (
                    <button data-testid={`vehicle-tool-fit-${kind}`} onClick={() => doChange({ type: "fit-tool", kind })} className="min-h-[36px] shrink-0 rounded-lg border border-cyan-300/40 bg-cyan-400/15 px-2.5 text-xs font-semibold text-cyan-100">
                      {t("vehicle.fit")}
                    </button>
                  )}
                </div>
              );
            })}
            {/* THE KEEPING (salvage build): at base, the salvage
                hold unloads into the colony's ledgers from this
                same desk. The door stands always at base; an empty
                hold answers in plain words from the server. */}
            {atBase ? (
              <button
                type="button"
                data-testid="vehicle-unload-salvage"
                disabled={!onUnloadSalvage}
                onClick={() => onUnloadSalvage?.()}
                className="flex min-h-[44px] w-full items-center justify-center rounded-md border border-emerald-300/50 bg-emerald-400/10 px-3 font-semibold text-emerald-100 disabled:opacity-50"
              >
                {t("vehicle.unloadSalvage", "Unload salvage hold")}
              </button>
            ) : null}
          </div>
        ) : null}

        {section === "rack" ? (
          <RackContainerPanel state={state} vehicle={vehicle} fit={fit} packs={packs} doChange={doChange} />
        ) : null}

        {section === "crew" ? (
          <CrewSeatsPanel state={state} vehicle={vehicle} roster={roster} onSaveCrew={doSaveCrew} />
        ) : null}

        {section === "keeper" ? (
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-text-3">{t("vehicle.keeperTitle")}</h4>
            {keeperId ? (
              <>
                <p className="mt-1.5 text-xs text-text-2">{roster.find((p) => p.id === keeperId)?.name ?? keeperId}</p>
                <p className="mt-0.5 text-[11px] text-text-3">{t("vehicle.keeperAsks", { n: String(readiness.asks) })}</p>
                <button
                  data-testid="vehicle-keeper-attend"
                  disabled={!onKeeperAttend}
                  onClick={() => onKeeperAttend?.(vehicle)}
                  className="mt-2 min-h-[40px] rounded-lg border border-amber-400/50 bg-amber-400/15 px-3 text-xs font-semibold text-amber-100 disabled:opacity-40"
                >
                  {t("vehicle.keeperAttend")}
                </button>
              </>
            ) : (
              <p className="mt-1.5 text-xs text-text-2">{t("vehicle.keeperNone")}</p>
            )}
            <h5 className="mt-4 text-xs font-semibold uppercase tracking-wider text-text-3">{t("vehicle.readiness")}</h5>
            <table className="mt-1.5 w-full text-[11px] text-text-2">
              <thead>
                <tr className="text-left text-text-3">
                  <th className="pr-2 font-medium"></th>
                  <th className="pr-2 font-medium">{t("vehicle.need")}</th>
                  <th className="pr-2 font-medium">{t("vehicle.have")}</th>
                  <th className="font-medium">{t("vehicle.short")}</th>
                </tr>
              </thead>
              <tbody>
                {readiness.lines.map((l, i) => (
                  <tr key={i}>
                    <td className="pr-2">{l.label}</td>
                    <td className="pr-2">{l.need}</td>
                    <td className="pr-2">{l.have}</td>
                    <td className={l.short > 0 ? "font-semibold text-red-200" : ""}>{l.short}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {/* HER POWER (burn-cascade build): the tanks aboard, the
                stores behind them, and the load doors — the ledger
                the dead-machine refusal names. A record without a
                power block predates the burn and reads at her
                as-delivered factory fill, the spawn seam's own law. */}
            <h5 className="mt-4 text-xs font-semibold uppercase tracking-wider text-text-3">{t("vehicle.powerTitle", "Power — her tanks")}</h5>
            {(() => {
              const rec = state.vehicleMachines?.[vehicle] ?? null;
              if (!rec) {
                return <p className="mt-1.5 text-xs text-text-2">{t("vehicle.powerNotStanding", "She isn't standing anywhere yet — take her out first, then load her where she stands.")}</p>;
              }
              const tank = vehicle === "buggy" ? BUGGY_TANK : SHIP_TANK;
              const power = rec.power ?? createMachinePower(state.race);
              const fmt = (v: number) => String(Math.round(v * 10) / 10);
              return (
                <>
                  <table className="mt-1.5 w-full text-[11px] text-text-2">
                    <tbody>
                      <tr>
                        <td className="pr-2">⛽ {t("ground.supply.fuel", "Fuel")}</td>
                        <td className="pr-2">{fmt(power.fuel)} / {tank.fuel}</td>
                        <td>{t("vehicle.powerStores", "stores hold {n}", { n: String(Math.floor(state.resources.gas)) })}</td>
                      </tr>
                      <tr>
                        <td className="pr-2">🔋 {t("ground.supply.battery", "Battery")}</td>
                        <td className="pr-2">{fmt(power.battery)} / {tank.battery}</td>
                        <td>{t("vehicle.powerStores", "stores hold {n}", { n: String(Math.floor(state.resources.battery)) })}</td>
                      </tr>
                    </tbody>
                  </table>
                  <p className="mt-1 text-[11px] text-text-3">
                    {t("vehicle.powerActive", "Burning now: {src}", { src: power.active === "battery" ? t("ground.supply.battery", "Battery") : t("ground.supply.fuel", "Fuel") })}
                    {machineSilent(power) ? ` · ${t("ground.supply.silent", "silent")}` : ""}
                  </p>
                  {/* HER HULL (vehicle hit points, Nov 12 2026): the
                      standing record's damage, in the owner's points
                      — the same read the cockpit dash carries, so
                      the desk and the seat never disagree. */}
                  {(() => {
                    const max =
                      vehicle === "buggy"
                        ? BUGGY_HP_MAX
                        : Math.round(SHIP_HP_MAX * (1 + SHIP_HULL_PER_TIER * Math.max(0, Math.min(SHIP_HULL_MAX_TIER, Math.floor(fit.tier) || 0))));
                    const pts =
                      vehicle === "buggy"
                        ? Math.round(Math.max(0, Math.min(1, rec.hull01 ?? 1)) * BUGGY_HP_MAX)
                        : Math.round(Math.max(0, rec.hull01 ?? SHIP_HULL) * SHIP_HP_MAX);
                    const frac = max > 0 ? Math.max(0, Math.min(1, pts / max)) : 0;
                    return (
                      <div className="mt-2" data-testid="vehicle-hull-read">
                        <p className="text-[11px] text-text-2">
                          🛡 {t("vehicle.hullLine", "Hull {hull}", { hull: `${pts} / ${max}` })}
                          {pts <= 0 ? <span className="ml-1.5 font-semibold text-red-300">{t("defense.wrecked", "Wrecked")}</span> : null}
                        </p>
                        <span className="mt-1 block h-[5px] w-full overflow-hidden rounded bg-white/15">
                          <span
                            className={`block h-full ${pts <= 0 ? "bg-red-500" : frac <= 0.25 ? "bg-red-400" : frac <= 0.5 ? "bg-amber-300" : "bg-emerald-300"}`}
                            style={{ width: `${Math.round(frac * 100)}%` }}
                          />
                        </span>
                      </div>
                    );
                  })()}
                  <div className="mt-2 flex gap-2">
                    <button
                      data-testid="vehicle-load-fuel"
                      disabled={!onMachineRefuel}
                      onClick={() => onMachineRefuel?.(vehicle, 1, 0)}
                      className="min-h-[40px] rounded-lg border border-amber-400/50 bg-amber-400/15 px-3 text-xs font-semibold text-amber-100 disabled:opacity-40"
                    >
                      {t("vehicle.loadFuel", "Load a fuel pack")}
                    </button>
                    <button
                      data-testid="vehicle-load-battery"
                      disabled={!onMachineRefuel}
                      onClick={() => onMachineRefuel?.(vehicle, 0, 1)}
                      className="min-h-[40px] rounded-lg border border-cyan-300/40 bg-cyan-400/15 px-3 text-xs font-semibold text-cyan-100 disabled:opacity-40"
                    >
                      {t("vehicle.loadBattery", "Load a battery cell")}
                    </button>
                  </div>
                </>
              );
            })()}
            <h5 className="mt-4 text-xs font-semibold uppercase tracking-wider text-text-3">{t("vehicle.keeperTitle")}</h5>
            {fits.keeperLog.filter((e) => e.vehicle === vehicle).length === 0 ? (
              <p className="mt-1.5 text-[11px] text-text-3">{t("vehicle.keeperLogEmpty")}</p>
            ) : (
              <ul className="mt-1.5 space-y-1">
                {fits.keeperLog.filter((e) => e.vehicle === vehicle).slice(-6).reverse().map((e, i) => (
                  <li key={i} className="rounded-lg border border-white/10 bg-black/20 px-2.5 py-1.5 text-[11px] text-text-2">
                    <span className="font-semibold text-text-1">{e.stage === "draw" ? "DRAW" : e.stage === "fuel" ? "FUEL" : `ASK ${e.askNumber ?? ""}`}</span> — {e.detail}
                  </li>
                ))}
              </ul>
            )}
            {/* RECOVERY (Nov 9 2026; game/recovery.ts): the carrier and
                the tow. The ship comes TO the buggy; a wreck is towed
                home; a standing buggy loads aboard and travels. Every
                button stands always — the server's judges refuse in
                plain words when a door is shut (Button Law). */}
            <h5 className="mt-4 text-xs font-semibold uppercase tracking-wider text-text-3">{t("recovery.title", "Recovery — the carrier & the tow")}</h5>
            {(() => {
              const recovery = state.recovery ?? null;
              const now = Date.now();
              const eta = (ms: number) => {
                const s = Math.max(1, Math.ceil(ms / 1000));
                const m = Math.floor(s / 60);
                return m > 0 ? `${m}m ${s - m * 60}s` : `${s}s`;
              };
              const transit = recovery?.transit ?? null;
              const extraction = recovery?.extraction ?? null;
              const aboard = recovery?.buggyAboardShip != null;
              const btn = "min-h-[40px] rounded-lg border border-sky-300/40 bg-sky-400/15 px-3 text-xs font-semibold text-sky-100 disabled:opacity-40";
              return (
                <>
                  {transit && (
                    <p className="mt-1.5 text-[11px] text-sky-200" data-testid="recovery-transit-line">
                      {transit.kind === "tow"
                        ? t("recovery.towRolling", "The tow is rolling — home in {eta}.", { eta: eta(transit.settleAt - now) })
                        : t("recovery.carrierRolling", "The ship is coming — {eta} out.", { eta: eta(transit.arriveAt - now) })}
                    </p>
                  )}
                  {extraction && (
                    <p className="mt-1.5 text-[11px] text-red-200" data-testid="recovery-extraction-line">
                      {t("recovery.extractionRolling", "Extraction is rolling for a fallen hero — home in {eta}. His spilled cargo lies in the field.", { eta: eta(extraction.arriveAt - now) })}
                    </p>
                  )}
                  {aboard && (
                    <p className="mt-1.5 text-[11px] text-text-2" data-testid="recovery-aboard-line">
                      {t("recovery.aboard", "The buggy rides aboard the command ship.")}
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap gap-2">
                    {vehicle === "ship" ? (
                      <button
                        data-testid="recovery-call-carrier"
                        disabled={!onRecoveryVerb}
                        onClick={() => onRecoveryVerb?.("call-carrier")}
                        className={btn}
                      >
                        {t("recovery.callShip", "Call the ship to me")}
                      </button>
                    ) : (
                      <button
                        data-testid="recovery-tow"
                        disabled={!onRecoveryVerb}
                        onClick={() => onRecoveryVerb?.("tow")}
                        className={btn}
                      >
                        {t("recovery.towBuggy", "Tow the wreck home")}
                      </button>
                    )}
                    {/* BUGGY LOAD (Nov 14 2026): load/unload belong to
                        BOTH windows — the buggy rides in the SHIP's
                        hold, and a player standing at his ship found
                        no door here at all (the diagnostic's first
                        conviction). Same verbs, same server judges. */}
                    <button
                      data-testid="recovery-load-buggy"
                      disabled={!onRecoveryVerb}
                      onClick={() => onRecoveryVerb?.("load-buggy")}
                      className={btn}
                    >
                      {t("recovery.loadBuggy", "Load aboard the ship")}
                    </button>
                    <button
                      data-testid="recovery-unload-buggy"
                      disabled={!onRecoveryVerb}
                      onClick={() => onRecoveryVerb?.("unload-buggy")}
                      className={btn}
                    >
                      {t("recovery.unloadBuggy", "Unload from the ship")}
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        ) : null}

        {section === "presets" ? (
          <div>
            <div className="flex gap-2">
              <input
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                placeholder={t("vehicle.presetName")}
                aria-label={t("vehicle.presetName")}
                data-testid="vehicle-preset-name"
                className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-white/15 bg-black/40 px-2 text-sm text-text-1"
              />
              <button
                data-testid="vehicle-preset-save"
                onClick={() => presetName.trim() && doChange({ type: "save-preset", name: presetName.trim() })}
                className="min-h-[40px] shrink-0 rounded-lg border border-cyan-300/40 bg-cyan-400/15 px-3 text-xs font-semibold text-cyan-100"
              >
                {t("vehicle.presetSave")}
              </button>
            </div>
            {Object.keys(fit.presets).length === 0 ? (
              <p className="mt-3 text-xs text-text-3">{t("vehicle.presetsEmpty")}</p>
            ) : (
              <ul className="mt-3 space-y-1">
                {Object.entries(fit.presets).map(([name, preset]) => (
                  <li key={name} className="rounded-lg border border-white/10 bg-black/20 px-2.5 py-1.5">
                    {renaming === name ? (
                      <span className="flex items-center gap-1">
                        <input
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          aria-label={t("vehicle.presetName")}
                          data-testid={`vehicle-preset-rename-input-${name}`}
                          className="min-h-[32px] min-w-0 flex-1 rounded-lg border border-white/15 bg-black/40 px-2 text-xs text-text-1"
                        />
                        <button
                          data-testid={`vehicle-preset-rename-save-${name}`}
                          onClick={() => {
                            if (renameDraft.trim()) doChange({ type: "rename-preset", name, to: renameDraft.trim() });
                            setRenaming(null);
                          }}
                          className="min-h-[32px] shrink-0 rounded-lg border border-cyan-300/40 bg-cyan-400/15 px-2 text-[11px] font-semibold text-cyan-100"
                        >
                          {t("vehicle.presetRenameSave", "Save name")}
                        </button>
                        <button
                          data-testid={`vehicle-preset-rename-cancel-${name}`}
                          onClick={() => setRenaming(null)}
                          className="min-h-[32px] shrink-0 rounded-lg border border-white/15 px-2 text-[11px] text-text-2 hover:bg-white/10"
                        >
                          {t("vehicle.presetCancel", "Cancel")}
                        </button>
                      </span>
                    ) : (
                      <span className="flex items-center justify-between gap-2">
                        <span className="min-w-0">
                          <span className="block truncate text-xs text-text-1">{name}</span>
                          <span className="block truncate text-[10px] text-text-3">
                            {t("vehicle.presetSummary", "{gun} · Tier {tier} · {n} racked", {
                              gun: preset.gunKind
                                ? (turretPackSpec(preset.gunKind)?.name ?? preset.gunKind)
                                : t("vehicle.presetOwnGun", "Integral gun"),
                              tier: String(preset.tier),
                              n: String(preset.rack.reduce((sum, e) => sum + e.qty, 0)),
                            })}
                          </span>
                        </span>
                        <span className="flex shrink-0 gap-1">
                          <button
                            data-testid={`vehicle-preset-apply-${name}`}
                            onClick={() => doChange({ type: "apply-preset", name })}
                            className="min-h-[32px] rounded-lg border border-amber-400/50 bg-amber-400/15 px-2 text-[11px] font-semibold text-amber-100"
                          >
                            {t("vehicle.presetApply")}
                          </button>
                          <button
                            data-testid={`vehicle-preset-rename-${name}`}
                            onClick={() => { setRenaming(name); setRenameDraft(name); }}
                            className="min-h-[32px] rounded-lg border border-white/15 px-2 text-[11px] text-text-2 hover:bg-white/10"
                          >
                            {t("vehicle.presetRename", "Rename")}
                          </button>
                          <button
                            data-testid={`vehicle-preset-delete-${name}`}
                            onClick={() => doChange({ type: "delete-preset", name })}
                            className="min-h-[32px] rounded-lg border border-white/15 px-2 text-[11px] text-text-2 hover:bg-white/10"
                          >
                            {t("vehicle.presetDelete")}
                          </button>
                        </span>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** The pilot line's second half (Nov 6 2026): where the hero
 *  stands on the XP curve the multipliers climb — read through
 *  pilotProgressOf, the same numbers the awarding verb grows, so
 *  the window never shows a progress the judge doesn't honor. */
function GunRow({ name, sub, fitted, fittedLabel, fitLabel, testId, onFit }: {
  name: string;
  sub: string;
  fitted: boolean;
  fittedLabel: string;
  fitLabel: string;
  testId: string;
  onFit: () => void;
}) {
  return (
    <div className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 ${fitted ? "border-amber-400/60 bg-amber-400/10" : "border-white/10 bg-black/20"}`}>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-medium text-text-1">{name}</span>
        <span className="block text-[11px] text-text-3">{sub}</span>
      </span>
      {fitted ? (
        <span className="shrink-0 rounded bg-amber-400/20 px-2 py-1 text-[11px] font-semibold text-amber-100">{fittedLabel}</span>
      ) : (
        <button data-testid={testId} onClick={onFit} className="min-h-[36px] shrink-0 rounded-lg border border-cyan-300/40 bg-cyan-400/15 px-2.5 text-xs font-semibold text-cyan-100">
          {fitLabel}
        </button>
      )}
    </div>
  );
}
