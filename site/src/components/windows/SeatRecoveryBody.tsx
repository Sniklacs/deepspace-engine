// SeatRecoveryBody — THE SEAT'S RECOVERY WINDOW (pilot-recovery fix,
// Nov 21 2026). The defect, Hans-confirmed twice in one day: a pilot
// seated in a dry ship could not FIND Call Carrier / Tow / Refuel —
// the verbs stood only inside the fitting body's power section, two
// windows deep behind labels that never said rescue, and the cockpit
// dash's dead line ("She's dry — load packs from the stores, or
// walk") carried no button at all. Findability Law: if a man has to
// hunt for it, it's broken.
//
// This body is the seat's own door to the SAME judges — nothing new
// is judged here. Refuel posts machineRefuelFn through the shell ctx
// (whole packs from the colony stores, loaded where she stands — no
// base gate); Call a refuel ship, Call carrier and Tow post
// recoveryVerbFn through the same ctx the fitting window uses (the
// tow and the refuel run carry the seat's machine — a tow from the
// ship's seat tows the SHIP). Every button stands always
// (Button Law): the server's refusals speak their gate in plain
// words through the shell's flash, and a landed call speaks its
// confirmation into the colony log — the newest log line is this
// window's receipt line, in the game's own voice.
//
// The ledger is the seated machine's own tanks, one fact per line:
// what she holds, what her tanks take, what the stores hold.
import { useEffect, useRef, useState } from "react";
import type { GameState } from "../../game/types";
import { useT } from "../i18n/I18n";
import { BUGGY_TANK, SHIP_TANK, createMachinePower } from "../../game/vehicle-power";
import type { VehicleId } from "../../game/vehicle-loadouts";
import { shipName } from "../../game/worldmap";
import { COLONY_TOW_COST_SUPPLIES, REFUEL_RUN_COST_SUPPLIES } from "../../game/recovery";

export interface SeatRecoveryBodyProps {
  state: GameState;
  /** The seat the door was tapped from — the machine being served. */
  seat: VehicleId;
  onMachineRefuel?: (vehicle: VehicleId, fuel: number, battery: number) => void;
  onRecoveryVerb?: (verb: "call-carrier" | "call-refuel" | "tow" | "load-buggy" | "unload-buggy", vehicle?: VehicleId) => void;
}

export function SeatRecoveryBody({ state, seat, onMachineRefuel, onRecoveryVerb }: SeatRecoveryBodyProps) {
  const t = useT();
  const now = Date.now();
  const eta = (ms: number) => {
    const s = Math.max(1, Math.ceil(ms / 1000));
    const m = Math.floor(s / 60);
    return m > 0 ? `${m}m ${s - m * 60}s` : `${s}s`;
  };
  const fmt = (v: number) => String(Math.round(v * 10) / 10);

  const rec = state.vehicleMachines?.[seat] ?? null;
  const tank = seat === "buggy" ? BUGGY_TANK : SHIP_TANK;
  const power = rec ? (rec.power ?? createMachinePower(state.race)) : null;

  const recovery = state.recovery ?? null;
  const transit = recovery?.transit ?? null;
  const extraction = recovery?.extraction ?? null;
  const aboard = recovery?.buggyAboardShip != null;

  // WHO ANSWERS (stranded-recovery fix, Nov 22 2026): this preview
  // mirrors the server judge (game/recovery.ts — callRefuel /
  // callTow) so the window speaks the answerer and the colony's
  // price BEFORE the tap lands; the server's word stays final and
  // its receipt confirms it. His logistics first — the command ship
  // for the buggy, his roster Tender for the ship — and the
  // colony's logistics when his fleet cannot answer.
  const roster = state.worldMap?.shipyard?.ships ?? [];
  const cmdShipRec = state.vehicleMachines?.ship ?? null;
  const cmdPower = cmdShipRec ? (cmdShipRec.power ?? createMachinePower(state.race)) : null;
  const cmdCanAnswer = !!cmdShipRec && cmdShipRec.mode !== "down" && !!cmdPower && (cmdPower.fuel > 0 || cmdPower.battery > 0);
  const tenderShip = seat === "ship" ? (roster.slice(1).find((s) => s.class === "tender" && s.status === "ready") ?? null) : null;
  const cmdName = roster[0]?.name ?? shipName(state.race ?? "", roster[0]?.class ?? "scout");
  const refuelAnswerer: "own" | "tender" | "colony" =
    seat === "buggy" ? (cmdCanAnswer ? "own" : "colony") : tenderShip ? "tender" : "colony";
  const towAnswerer: "own" | "tender" | "colony" =
    seat === "ship" ? (tenderShip ? "tender" : "colony") : cmdCanAnswer ? "own" : "colony";

  // THE RECEIPT: a tap arms the watch; the first new colony-log line
  // after it is the call's own confirmation, spoken here in the
  // window. A refuel writes no log line — its receipt is the ledger
  // itself moving, spoken in the logistics voice.
  const logHead = state.log?.[0] ?? null;
  const [receipt, setReceipt] = useState<string | null>(null);
  const pendingRef = useRef<{ log: string | null; fuel: number; battery: number } | null>(null);
  useEffect(() => {
    const p = pendingRef.current;
    if (!p) return;
    if (logHead && logHead !== p.log) {
      setReceipt(logHead);
      pendingRef.current = null;
    } else if (power && (power.fuel !== p.fuel || power.battery !== p.battery)) {
      setReceipt(t("logi.refueled", "Took aboard a fuel pack and a cell from the stores."));
      pendingRef.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logHead, power?.fuel, power?.battery]);
  const armReceipt = () => {
    pendingRef.current = { log: logHead, fuel: power?.fuel ?? -1, battery: power?.battery ?? -1 };
  };

  const btn =
    "flex min-h-[52px] w-full flex-col items-start justify-center rounded-lg border px-3 py-2 text-left disabled:opacity-40";
  const btnTitle = "text-sm font-black tracking-wide";
  const btnSub = "mt-0.5 text-[11px] font-normal leading-snug opacity-85";

  return (
    <div className="flex min-h-0 flex-1 flex-col px-3 py-2" data-testid="seat-recovery-body">
      {/* HER TANKS — the seated machine's ledger, one fact per line */}
      {rec && power ? (
        <div className="text-[12px] leading-relaxed text-text-2" data-testid="seat-recovery-tanks">
          <div>
            ⛽ {t("ground.supply.fuel", "Fuel")} — {t("seatRecovery.haveLine", "have {have} of {tank}", { have: fmt(power.fuel), tank: String(tank.fuel) })}
            {power.fuel <= 0 && <span className="font-black text-red-300"> · {t("tank.empty", "EMPTY")}</span>}
            {" · "}{t("seatRecovery.storesLine", "stores hold {n}", { n: String(Math.floor(state.resources.gas)) })}
          </div>
          <div>
            🔋 {t("ground.supply.battery", "Battery")} — {t("seatRecovery.haveLine", "have {have} of {tank}", { have: fmt(power.battery), tank: String(tank.battery) })}
            {power.battery <= 0 && <span className="font-black text-red-300"> · {t("tank.empty", "EMPTY")}</span>}
            {" · "}{t("seatRecovery.storesLine", "stores hold {n}", { n: String(Math.floor(state.resources.battery)) })}
          </div>
          <div className="text-text-3">
            {t("vehicle.powerActive", "Burning now: {src}", { src: power.active === "battery" ? t("ground.supply.battery", "Battery") : t("ground.supply.fuel", "Fuel") })}
          </div>
        </div>
      ) : (
        <p className="text-[12px] text-text-2" data-testid="seat-recovery-not-standing">
          {t("vehicle.powerNotStanding", "She isn't standing anywhere yet — take her out first, then load her where she stands.")}
        </p>
      )}

      {/* WHAT'S ALREADY ROLLING — the fitting body's own status words */}
      {transit && (
        <p className="mt-2 text-[11px] text-sky-200" data-testid="seat-recovery-transit-line">
          {transit.kind === "refuel"
            ? t("seatRecovery.refuelRolling", "The refuel ship is coming — {eta} out.", { eta: eta(transit.settleAt - now) })
            : transit.kind === "tow"
              ? transit.targetVehicle === "ship"
                ? t("seatRecovery.towRollingShip", "The tow is rolling — your ship is home in {eta}.", { eta: eta(transit.settleAt - now) })
                : t("recovery.towRolling", "The tow is rolling — home in {eta}.", { eta: eta(transit.settleAt - now) })
              : t("recovery.carrierRolling", "The ship is coming — {eta} out.", { eta: eta(transit.arriveAt - now) })}
        </p>
      )}
      {extraction && (
        <p className="mt-2 text-[11px] text-red-200" data-testid="seat-recovery-extraction-line">
          {t("recovery.extractionRolling", "Extraction is rolling for a fallen hero — home in {eta}. His spilled cargo lies in the field.", { eta: eta(extraction.arriveAt - now) })}
        </p>
      )}
      {aboard && (
        <p className="mt-2 text-[11px] text-text-2" data-testid="seat-recovery-aboard-line">
          {t("recovery.aboard", "The buggy rides aboard the command ship.")}
        </p>
      )}

      {/* WHO ANSWERS (stranded-recovery fix, Nov 22 2026): the line
          names who ACTUALLY answers a recovery run for this machine
          — his Tender when she stands ready, the command ship for
          the buggy, and the colony's logistics when his fleet
          cannot. (The wave-1 line named the command hull herself
          even when she was the stranded one; the judge never
          dispatched her. This preview mirrors the judge.) */}
      <p className="mt-3 text-[11px] text-text-2" data-testid="seat-recovery-answering">
        {seat === "ship"
          ? tenderShip
            ? t("seatRecovery.answeringTender", "The {name} answers — a Tender: recovery is her designed work.", { name: tenderShip.name })
            : t("seatRecovery.answeringColonyShip", "The colony's logistics answers recovery for this ship.")
          : cmdCanAnswer
            ? t("seatRecovery.answering", "The {name} answers the call.", { name: cmdName })
            : t("seatRecovery.answeringColonyBuggy", "The colony's logistics answers recovery for this buggy.")}
      </p>

      {/* THE DOORS — plain words a tired man reads at a glance. The
          headline door stands first (Hans, Nov 22 2026: "how hard
          is it just to have call a fuel refuel ship"): a ship comes
          to HER, whoever answers — and the answerer and the price
          are spoken on the button before the tap. */}
      <div className="mt-3 flex flex-col gap-2">
        <button
          type="button"
          data-testid="seat-recovery-call-refuel"
          disabled={!onRecoveryVerb}
          onClick={() => { armReceipt(); onRecoveryVerb?.("call-refuel", seat); }}
          className={`${btn} border-emerald-300/50 bg-emerald-400/15 text-emerald-50`}
        >
          <span className={btnTitle}>⛽ {t("seatRecovery.callRefuelShip", "Call a refuel ship")}</span>
          <span className={btnSub}>
            {refuelAnswerer === "own"
              ? t("seatRecovery.refuelShipHintOwn", "The {name} flies out and fills her tanks where she stands.", { name: cmdName })
              : refuelAnswerer === "tender"
                ? t("seatRecovery.refuelShipHintTender", "Your logistics — the {name} — flies out and fills her tanks where she stands.", { name: tenderShip?.name ?? "" })
                : t("seatRecovery.refuelShipHintColony", "The colony's logistics flies out and fills her tanks where she stands — {cost} supplies.", { cost: String(REFUEL_RUN_COST_SUPPLIES) })}
          </span>
        </button>
        <button
          type="button"
          data-testid="seat-recovery-refuel"
          disabled={!onMachineRefuel}
          onClick={() => { armReceipt(); onMachineRefuel?.(seat, 1, 1); }}
          className={`${btn} border-amber-300/50 bg-amber-400/15 text-amber-50`}
        >
          <span className={btnTitle}>⛽ {t("seatRecovery.refuel", "Refuel")}</span>
          <span className={btnSub}>{t("seatRecovery.refuelHint", "Load one fuel pack and one battery cell from the colony stores into her tanks — she loads where she stands.")}</span>
        </button>
        <button
          type="button"
          data-testid="seat-recovery-call-carrier"
          disabled={!onRecoveryVerb}
          onClick={() => { armReceipt(); onRecoveryVerb?.("call-carrier"); }}
          className={`${btn} border-sky-300/50 bg-sky-400/15 text-sky-50`}
        >
          <span className={btnTitle}>🛩️ {t("seatRecovery.callCarrier", "Call carrier")}</span>
          <span className={btnSub}>
            {seat === "buggy"
              ? t("seatRecovery.callCarrierHintBuggy", "The command ship flies to you and sets down beside you.")
              : t("seatRecovery.callCarrierHintShip", "She flies to your buggy — or to where you last stood on foot.")}
          </span>
        </button>
        <button
          type="button"
          data-testid="seat-recovery-tow"
          disabled={!onRecoveryVerb}
          onClick={() => { armReceipt(); onRecoveryVerb?.("tow", seat); }}
          className={`${btn} border-red-300/50 bg-red-400/15 text-red-50`}
        >
          <span className={btnTitle}>🚁 {t("seatRecovery.tow", "Tow")}</span>
          <span className={btnSub}>
            {seat === "ship"
              ? towAnswerer === "tender"
                ? t("seatRecovery.towHintShipTender", "The {name} fetches her home — dry or wrecked, she doesn't have to fly.", { name: tenderShip?.name ?? "" })
                : t("seatRecovery.towHintShipColony", "The colony's logistics fetches her home — dry or wrecked, she doesn't have to fly — for {cost} supplies.", { cost: String(COLONY_TOW_COST_SUPPLIES) })
              : towAnswerer === "colony"
                ? t("seatRecovery.towHintBuggyColony", "Your ship can't fetch her — the colony's logistics tows the wreck home for {cost} supplies.", { cost: String(COLONY_TOW_COST_SUPPLIES) })
                : t("seatRecovery.towHint", "The ship fetches a wrecked buggy and carries her home.")}
          </span>
        </button>
      </div>

      {/* THE RECEIPT — the call's own confirmation, in the game's voice */}
      {receipt && (
        <p className="mt-3 rounded-md border border-emerald-200/30 bg-emerald-950/50 px-2 py-1.5 text-[11px] font-semibold text-emerald-100" data-testid="seat-recovery-receipt">
          {receipt}
        </p>
      )}
    </div>
  );
}
