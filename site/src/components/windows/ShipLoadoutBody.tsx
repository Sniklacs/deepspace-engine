// ShipLoadoutBody — THE SHIP'S OWN LOADOUT (ship-loadout build,
// Nov 21 2026). The modular law gives the command ship her own
// surface: the buggy keeps the shared fitting body; the ship stands
// here alone. Three parts, one window:
//   1. THE READ — the ship as fitted, spelled out one fact per line
//      (game/ship-loadout-read.ts: class, gun, MASS, fitted top
//      speed, hull, power, hold, rack, stations). The read invents
//      nothing — every number is the fit judges' own arithmetic.
//   2. MODIFIER LINES — the fitted modifier lines the modifier
//      system seats on her (game/ship-modifier-seam.ts — the one
//      named seam; in this tree the seam reads empty, post-merge it
//      lists the bench's fitted parts; fitting stays the bench's
//      door, this surface displays).
//   3. THE FITTING — the standing VehicleFitWindowBody for the ship:
//      same fit record, same verbs, same ledgers as every other
//      door. One truth, now with a ship-shaped home.
import { useMemo } from "react";
import type { GameState } from "../../game/types";
import { useT } from "../i18n/I18n";
import { shipLoadoutRead } from "../../game/ship-loadout-read";
import { ensureSalvage, holdUnitsOf, salvageItemLine } from "../../game/salvage";
import { shipModifierLinesOf, shipMassMultOf } from "../../game/ship-modifier-seam";
import { turretPackSpec } from "../../game/turret-packs";
import { VehicleFitWindowBody, type RecoveryDoorVerb } from "./VehicleFitWindowBody";
import { ShipStage } from "./ShipStage";
import type { FitContext, VehicleFitChange, VehicleId } from "../../game/vehicle-loadouts";

export interface ShipLoadoutBodyProps {
  state: GameState;
  /** The machine's real motion when the window was opened at her
   *  side (the vehicle-fit window's own prop, handed through). */
  moving?: boolean;
  /** The door's context: the Loadout desk opens her at base (the
   *  Cradle's cranes); the ground and helm doors open her in the
   *  field. Handed through to the fitting body unchanged. */
  atBase?: boolean;
  /** Which fitting section stands open first (a GO door lands on
   *  its seat — the salvage gate's GO lands on the tool seat). */
  initialSection?: string;
  onVehicleFit?: (vehicle: VehicleId, change: VehicleFitChange, ctx: FitContext) => void;
  onKeeperAttend?: (vehicle: VehicleId) => void;
  onMachineRefuel?: (vehicle: VehicleId, fuel: number, battery: number) => void;
  onRecoveryVerb?: (verb: RecoveryDoorVerb) => void;
  /** UNLOAD THE SALVAGE HOLD — handed through to the fitting
   *  body's Tool section (the keeping door stands there at base). */
  onUnloadSalvage?: () => void;
}

/** Mass and speed read in whole numbers unless a fraction is real
 *  (cargo runs in hundredths) — then one decimal, no trailing noise. */
function fmtNum(n: number): string {
  const r = Math.round(n * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

function Row({ label, value, testId }: { label: string; value: string; testId?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-0.5" data-testid={testId}>
      <span className="text-[11px] uppercase tracking-wider text-text-3">{label}</span>
      <span className="text-right text-xs font-medium text-text-1">{value}</span>
    </div>
  );
}

export function ShipLoadoutBody({ state, moving, atBase, initialSection, onVehicleFit, onKeeperAttend, onMachineRefuel, onRecoveryVerb, onUnloadSalvage }: ShipLoadoutBodyProps) {
  const t = useT();
  const read = useMemo(
    () => shipLoadoutRead(state, { massMult: shipMassMultOf(state) }),
    [state],
  );
  const modLines = useMemo(() => shipModifierLinesOf(state), [state]);
  /** SALVAGE (Nov 22 2026): the hold she carries home + the gear
   *  locker at home — read from the colony's salvage ledger. */
  const salvage = useMemo(() => ensureSalvage(state), [state]);

  const heroName = useMemo(() => {
    const map = new Map<string, string>();
    for (const l of state.leaders ?? []) map.set(l.id, l.name);
    for (const h of state.prologue?.heroes ?? []) map.set(h.id, h.name);
    for (const h of state.earnedHeroes ?? []) if (h.id && h.name) map.set(h.id, h.name);
    return (id: string | null) => (id ? (map.get(id) ?? id) : null);
  }, [state]);

  const gunName = read.gunKind
    ? (turretPackSpec(read.gunKind)?.name ?? read.gunKind)
    : null;
  const clsName = read.cls.charAt(0).toUpperCase() + read.cls.slice(1);

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="ship-loadout-body">
      {/* THE TURNTABLE STAGE (loadout-stage build, Nov 22 2026):
          she stands here in her race's skin and turns under the
          player's hand; what she wears is what she shows — the
          pieces ride the same fit record the ledger below reads. */}
      <ShipStage state={state} read={read} />
      {/* THE READ — the ship as fitted, one fact per line */}
      <div className="border-b border-white/10 px-3 py-2" data-testid="ship-loadout-read">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-amber-100">
          🚀 {t("shiploadout.title", "As she stands")} — {clsName}
        </h4>
        <div className="mt-1 divide-y divide-white/5">
          <Row
            label={t("shiploadout.class", "Class")}
            value={read.hullName !== clsName ? `${read.hullName} (${clsName})` : clsName}
            testId="ship-loadout-class"
          />
          {read.bendLine ? (
            <Row label={t("shiploadout.bend", "Bend")} value={read.bendLine} testId="ship-loadout-bend" />
          ) : null}
          <Row
            label={t("shiploadout.gun", "Gun")}
            value={
              gunName
                ? t("shiploadout.gunFitted", "{name} fitted", { name: gunName })
                : t("shiploadout.gunOwn", "Her own hull gun")
            }
            testId="ship-loadout-gun"
          />
          {read.fitGunKind && !read.gunKind ? (
            <p className="py-0.5 text-[11px] text-red-200" data-testid="ship-loadout-gun-unbacked">
              {t("shiploadout.gunUnbacked", "The fitted gun's pack is gone — she fights on her own gun.")}
            </p>
          ) : null}
          {/* THE CATALOGUE CARD + THE ARMOR KIND (weapons & armor
              wave): the fitted gun's class / word / bent range, and
              the skin she wears — the same numbers the judges price. */}
          {read.gunKind && read.gunClass ? (
            <Row
              label={t("shiploadout.gunCard", "Gun card")}
              value={`${t(`vehicle.cls.${read.gunClass}`)} · ${t(`vehicle.dmg.${read.gunDamageKind}`)} · ${read.gunRangeM} m${read.gunDmg !== null ? ` · ${read.gunDmg.toFixed(3)}` : ""}`}
              testId="ship-loadout-gun-card"
            />
          ) : null}
          <Row
            label={t("shiploadout.armor", "Armor")}
            value={t("shiploadout.armorLine", "{kind} · Tier {tier}", { kind: t(`vehicle.kind.${read.armorKind}`), tier: String(read.hullTier) })}
            testId="ship-loadout-armor"
          />
          {read.armorPoolMax > 0 ? (
            <Row
              label={t("shiploadout.pool", "Soak pool")}
              value={t("shiploadout.poolLine", "{n} pts", { n: String(read.armorPoolMax) })}
              testId="ship-loadout-pool"
            />
          ) : null}
          {/* THE SHIELD (loadout-stage build): the line stands ONLY
              when a generator is fitted — an unshielded ship shows
              no shield line, never a fake one. The words are the
              one read everywhere: Shield — have X of Y (the pool
              as left, from her record; at the desk before she has
              stood with it, her whole pool). */}
          {read.shieldPoolMax > 0 ? (
            <Row
              label={t("shiploadout.shield", "Shield")}
              value={t("shiploadout.shieldLine", "have {now} of {max} — {name}", {
                now: String(read.shieldNowPts ?? read.shieldPoolMax),
                max: String(read.shieldPoolMax),
                name: read.shieldName ?? "",
              })}
              testId="ship-loadout-shield"
            />
          ) : null}
          <Row label={t("shiploadout.hullTier", "Hull tier")} value={String(read.hullTier)} />
          <Row
            label={t("shiploadout.hull", "Hull")}
            value={
              read.hullNowPts !== null
                ? `${read.hullNowPts} / ${read.hullMaxPts}`
                : t("shiploadout.hullNotStanding", "Not standing yet — {max} when she stands", { max: String(read.hullMaxPts) })
            }
            testId="ship-loadout-hull"
          />
          <Row
            label={t("shiploadout.speed", "Top speed")}
            value={t("shiploadout.speedMph", "{n} mph", { n: fmtNum(read.topSpeedMph) })}
            testId="ship-loadout-speed"
          />
          {/* MASS — the wormhole stat, part by part (ship-mass.ts) */}
          <Row label={t("shiploadout.massHull", "Mass — hull")} value={fmtNum(read.mass.hull)} />
          <Row label={t("shiploadout.massGun", "Mass — gun")} value={fmtNum(read.mass.gun)} />
          <Row label={t("shiploadout.massPlating", "Mass — plating")} value={fmtNum(read.mass.plating)} />
          {read.mass.shield > 0 ? (
            <Row label={t("shiploadout.massShield", "Mass — shield")} value={fmtNum(read.mass.shield)} testId="ship-loadout-mass-shield" />
          ) : null}
          <Row label={t("shiploadout.massCargo", "Mass — cargo")} value={fmtNum(read.mass.cargo)} />
          <Row label={t("shiploadout.massBuggy", "Mass — buggy aboard")} value={fmtNum(read.mass.buggy)} />
          <Row
            label={t("shiploadout.massTotal", "Mass, all told")}
            value={fmtNum(read.mass.total)}
            testId="ship-loadout-mass"
          />
          <Row
            label={t("shiploadout.power", "Power")}
            value={
              read.power
                ? t("shiploadout.powerLine", "Fuel {fuel} / {tankFuel} · Battery {battery} / {tankBattery}", {
                    fuel: fmtNum(read.power.fuel),
                    tankFuel: String(read.tankFuel),
                    battery: fmtNum(read.power.battery),
                    tankBattery: String(read.tankBattery),
                  })
                : t("shiploadout.powerNotStanding", "No tanks read until she stands")
            }
            testId="ship-loadout-power"
          />
          <Row
            label={t("shiploadout.hold", "Hold")}
            value={
              read.holdUnits !== null
                ? t("shiploadout.holdUnits", "{units} / {cap} units aboard", { units: String(read.holdUnits), cap: String(read.holdCapacity) })
                : t("shiploadout.holdCap", "{cap} units", { cap: String(read.holdCapacity) })
            }
            testId="ship-loadout-hold"
          />
          <Row
            label={t("shiploadout.rack", "Rack")}
            value={t("shiploadout.rackLine", "{items} / {cap} aboard", { items: String(read.rackItems), cap: String(read.rackCapacity) })}
          />
          {/* THE TOOL SEAT (Hans's ruling, Nov 21 2026): tool/utility
              modules sit HERE, not in the gun seat and not as rack
              cargo. The fitting verb lives in the fitting body
              below (its Tool section — the seam's contract, landed
              by the salvage build). */}
          <Row
            label={t("shiploadout.tool", "Tool module")}
            value={
              read.toolKind === "salvage"
                ? t("shiploadout.toolSalvage", "Salvage module fitted")
                : read.toolKind === "mining"
                  ? t("shiploadout.toolMining", "Mining module fitted")
                  : t("shiploadout.toolNone", "None fitted")
            }
            testId="ship-loadout-tool"
          />
        </div>
        {/* her stations, one line each */}
        <div className="mt-1.5" data-testid="ship-loadout-stations">
          {read.stations.map((s) => (
            <Row
              key={s.station}
              label={
                s.station === "pilot"
                  ? t("vehicle.crew.pilot", "Pilot")
                  : t(`vehicle.stations.${s.station}`, s.station)
              }
              value={heroName(s.heroId) ?? t("shiploadout.stationEmpty", "Empty")}
            />
          ))}
        </div>
      </div>

      {/* MODIFIER LINES — the seam's display (fitting is the bench's door) */}
      <div className="border-b border-white/10 px-3 py-2" data-testid="ship-loadout-modlines">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-text-3">
          {t("shiploadout.modTitle", "Modifier lines")}
        </h4>
        {modLines.length === 0 ? (
          <p className="mt-1 text-[11px] text-text-3">{t("shiploadout.modNone", "No modifier lines fitted.")}</p>
        ) : (
          <ul className="mt-1 space-y-1">
            {modLines.map((l) => (
              <li key={l.id} className="text-[11px] text-text-2">
                <span className="font-medium text-text-1">{l.name}</span> — {l.effect}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* SALVAGE — the hold she carries + the locker at home
          (Nov 22 2026). One fact per line: what she worked off the
          wrecks and fields, and what already came home. The unload
          door itself stands in the fitting body's Tool section at
          base (the keeping is fitting-desk work). */}
      <div className="border-b border-white/10 px-3 py-2" data-testid="ship-loadout-salvage">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-text-3">
          {t("shiploadout.salvageTitle", "Salvage")}
        </h4>
        <Row
          label={t("shiploadout.salvageHold", "Salvage hold")}
          value={t("shiploadout.salvageHoldLine", "{n} / {cap} units aboard", { n: String(holdUnitsOf(state)), cap: String(read.holdCapacity) })}
          testId="ship-loadout-salvage-hold"
        />
        {salvage.hold.map((item) => (
          <p key={item.id} className="py-0.5 text-[11px] text-text-2">{salvageItemLine(item)}</p>
        ))}
        <Row
          label={t("shiploadout.gearLocker", "Gear locker")}
          value={t("shiploadout.gearLockerLine", "{n} pieces at home", { n: String(salvage.gear.length) })}
          testId="ship-loadout-gear-locker"
        />
        {salvage.gear.map((item) => (
          <p key={item.id} className="py-0.5 text-[11px] text-text-2">{salvageItemLine(item)}</p>
        ))}
      </div>

      {/* THE FITTING — the standing body, the same verbs and ledgers.
          CONTEXT IS THE DOOR'S TRUTH: the Loadout desk's door passes
          atBase (the Cradle's cranes — stores draw, gates sleep);
          the ground and helm doors pass field context, exactly like
          the veh-fit doors standing beside them — two doors on one
          surface never disagree about where the work happens. */}
      <VehicleFitWindowBody
        state={state}
        vehicle="ship"
        initialSection={initialSection}
        atBase={atBase}
        moving={moving}
        onVehicleFit={onVehicleFit}
        onKeeperAttend={onKeeperAttend}
        onMachineRefuel={onMachineRefuel}
        onRecoveryVerb={onRecoveryVerb}
        onUnloadSalvage={onUnloadSalvage}
      />
    </div>
  );
}
