// WindowHost — renders the window manager's windows (owner 2026-10-01).
//
// Mounted in AppShell (the game frame), so windows survive tab switches and
// route changes: the store is the truth, and this host re-renders whatever is
// open whenever it mounts. Windows never auto-close — but since the owner's
// 2026-11-13 window-priority ruling they FOLD to their tray buttons when the
// surface changes (window-store's noteShellSurface, noted by play.tsx), so a
// window never stands open over a surface it doesn't belong to. ALSO mounted by the
// door (components/tutorial/DoorBattle) with ctx=null for the pre-account
// guided battle: the battle windows render there, the shell-bound kinds
// (chat / satellite / comms) do not.
//
// Minimized windows park as FOLDED BUTTONS (owner 2026-11-12 —
// MINUS-TO-BUTTON: "minus folds a window ALL the way down to a small
// button — NO crossbar/bar left showing"). Every parked window —
// battle windows included — stands as one small button in the stack
// at the screen's lower-left; tapping it restores the window exactly.
// This supersedes the Nov 3 2026 tray rule (battle windows' only face
// was their rail tab): the rail tabs still work as a second face, but
// the folded button is now every window's parked face, and an
// important one (a battle window whose battle is live) still FLASHES
// there. Chat is the one exception that predates both rules: its
// minimize collapses to the ChatDock bar (the dock IS chat's
// minimized state — and its door).
import { useSyncExternalStore } from "react";
import { useT } from "../i18n/I18n";
import { Icon } from "../icons";
import {
  subscribeWindows,
  windowSnapshot,
  windowServerSnapshot,
  visibleWindows,
  minimizedWindows,
  closeWindow,
  minimizeWindow,
  restoreWindow,
  isBattleWindowKind,
  type WindowInstance,
  type WindowKind,
} from "../../game/windows/window-store";
import { WindowFrame } from "./WindowFrame";
import { ChatWindowBody } from "./ChatWindowBody";
import { CommsWindowBody } from "./CommsWindowBody";
import type { Act } from "../comms-host";
import { SatelliteResearchBody } from "./SatelliteResearchBody";
import { BattlesWindowBody } from "./BattlesWindowBody";
import { liveFights } from "../../game/nav-badges";
import { rallyBeingCalled } from "../../game/rallies-window";
import { BattleControlsBody } from "./BattleControlsBody";
import { BattleReportWindowBody } from "./BattleReportWindowBody";
import { BattleSquadsBody } from "./BattleSquadsBody";
import { EnemyForcesBody } from "./EnemyForcesBody";
import { VehicleFitWindowBody } from "./VehicleFitWindowBody";
import { ShipLoadoutBody } from "./ShipLoadoutBody";
import { SeatRecoveryBody } from "./SeatRecoveryBody";
import { RallyWindowBody } from "./RallyWindowBody";
import { RalliesWindowBody } from "./RalliesWindowBody";
import { HelpGuideBody, OfficerCourseBody } from "../tutorial/HelpGuide";
import { CommandsWindowBody } from "./CommandsWindowBody";
import type { GameState } from "../../game/types";
import type { FitContext, VehicleFitChange, VehicleId } from "../../game/vehicle-loadouts";

/** What window content needs from the game. Provided by play.tsx via AppShell. */
export interface WindowCtx {
  state: GameState;
  now: number;
  onBeginResearch: (techId: string, leaderId: string) => void;
  /** Auth token + server-action poster for the comms window's host
   *  (owner 2026-10-23) — comms executions fire through the same real
   *  doors the battle view and the debrief use. Absent = no host:
   *  hails stay honest, field orders explain they can't start here. */
  token?: string;
  onAction?: Act;
  /** VEHICLE LOADOUTS (Nov 6 2026): the fitting window's doors — a fit
   *  change and the keeper's attend, posted through the same server
   *  fns the Loadout page uses (one truth, two doors). Absent = the
   *  window renders read-only truth and says so. */
  onVehicleFit?: (vehicle: VehicleId, change: VehicleFitChange, ctx: FitContext) => void;
  onKeeperAttend?: (vehicle: VehicleId) => void;
  onMachineRefuel?: (vehicle: VehicleId, fuel: number, battery: number) => void;
  onRecoveryVerb?: (verb: "call-carrier" | "call-refuel" | "tow" | "load-buggy" | "unload-buggy", vehicle?: VehicleId) => void;
  /** UNLOAD THE SALVAGE HOLD (salvage build, Nov 22 2026): the
   *  keeping door in the ship's fitting surfaces. */
  onUnloadSalvage?: () => void;
  /** THE BATTLE DOOR (owner 2026-11-12): the Battles window's Join —
   *  play.tsx switches to the Battles tab, whose list consumes the
   *  entry request (game/battle-entry.ts) and raises the battle's
   *  fullscreen scene. Absent = rows render without a join door. */
  onEnterBattle?: (battleId: string) => void;
  /** THE OFFICER'S COURSE (owner, Nov 22 2026): lay in / drop /
   *  clear the helm officer's queue, posted through the same
   *  officerCourseFn door wherever the course is touched (the
   *  suggestion strip, the course window, the help window). Absent
   *  = the course renders read-only. */
  onOfficerCourse?: (op: "set" | "drop" | "clear", techId?: string) => void;
}

function WindowContent({ win, ctx }: { win: WindowInstance; ctx: WindowCtx | null }) {
  switch (win.kind) {
    case "chat":
      return <ChatWindowBody windowId={win.id} />;
    case "satellite-research": {
      if (!ctx) return null;
      const nodeId = win.props.nodeId ?? win.key;
      return (
        <SatelliteResearchBody
          state={ctx.state}
          now={ctx.now}
          nodeId={nodeId}
          onBeginResearch={ctx.onBeginResearch}
        />
      );
    }
    case "battle-controls":
      return <BattleControlsBody />;
    case "battle-squads":
      return <BattleSquadsBody />;
    case "battle-enemy-forces":
      return <EnemyForcesBody />;
    case "battle-report":
      // THE AFTER-ACTION REPORT (Nov 19 2026): a window now, not the
      // fixed sheet — its body reads the scene's report registry, so
      // it renders with or without a shell ctx (the guided battle's
      // door host included).
      return <BattleReportWindowBody win={win} />;
    case "comms":
      if (!ctx) return null;
      return <CommsWindowBody state={ctx.state} token={ctx.token} onAction={ctx.onAction} />;
    case "battles":
      // THE BATTLES WINDOW (owner 2026-11-12): with a shell ctx it
      // lists the account's live battles from the same state the
      // Battles tab reads; without one (the door's host) it renders
      // the guided-battle row alone — the only battle there is there.
      return <BattlesWindowBody windowId={win.id} ctx={ctx} />;
    case "commands":
      // THE COMMANDS WINDOW (owner 2026-11-11): its body reads only
      // device-local data (the standard list + the personal book), so
      // it renders with or without a shell ctx — readable mid-battle,
      // in the guided battle included.
      return <CommandsWindowBody />;
    case "vehicle-panel":
      // Hosted by GroundView (see the visible filter below) — this
      // host never renders its content.
      return null;
    case "belt-stand":
      // Hosted by GroundView (see the visible filter below) — this
      // host never renders its content.
      return null;
    case "sector-scan":
      // Hosted by GroundView (see the visible filter below) — the
      // scan's guts are the ground's live flight truth (the belt
      // frame, the berth book), which no shell ctx carries.
      return null;
    case "vehicle-fit": {
      if (!ctx) return null;
      const vehicle = win.props.vehicleId === "ship" ? "ship" : "buggy";
      return (
        <VehicleFitWindowBody
          state={ctx.state}
          vehicle={vehicle}
          initialSection={win.props.vehicleSection}
          moving={win.props.vehicleMoving}
          onVehicleFit={ctx.onVehicleFit}
          onKeeperAttend={ctx.onKeeperAttend}
          onMachineRefuel={ctx.onMachineRefuel}
          onRecoveryVerb={ctx.onRecoveryVerb}
          onUnloadSalvage={ctx.onUnloadSalvage}
        />
      );
    }
    case "ship-loadout": {
      // THE SHIP'S OWN LOADOUT (ship-loadout build, Nov 21 2026):
      // the as-fitted read over the ship's fitting body — the same
      // ctx doors the vehicle-fit window posts through.
      if (!ctx) return null;
      return (
        <ShipLoadoutBody
          state={ctx.state}
          moving={win.props.vehicleMoving}
          atBase={win.props.atBase === true}
          initialSection={win.props.vehicleSection}
          onVehicleFit={ctx.onVehicleFit}
          onKeeperAttend={ctx.onKeeperAttend}
          onMachineRefuel={ctx.onMachineRefuel}
          onRecoveryVerb={ctx.onRecoveryVerb}
          onUnloadSalvage={ctx.onUnloadSalvage}
        />
      );
    }
    case "seat-recovery": {
      // THE SEAT'S RECOVERY (pilot-recovery fix, Nov 21 2026): the
      // stranded pilot's window — Refuel / Call carrier / Tow for the
      // machine he is SITTING in (the seat rides the open's props),
      // posting through the same ctx doors as the fitting window.
      if (!ctx) return null;
      return (
        <SeatRecoveryBody
          state={ctx.state}
          seat={win.props.seatVehicle === "buggy" ? "buggy" : "ship"}
          onMachineRefuel={ctx.onMachineRefuel}
          onRecoveryVerb={ctx.onRecoveryVerb}
        />
      );
    }
    case "rally":
      // THE RALLY WINDOW (owner 2026-11-11, merge wiring 2026-11-12):
      // the live muster in a Window-Law frame — shell-only (it reads
      // the account's rally store through ctx).
      if (!ctx) return null;
      return (
        <RallyWindowBody
          state={ctx.state}
          now={ctx.now}
          rallyId={win.props.rallyId ?? win.key}
          token={ctx.token}
          onAction={ctx.onAction}
        />
      );
    case "rallies":
      // THE RALLIES WINDOW (owner 2026-11-20): the hub over every
      // rally standing — shell-only like the per-rally window (it
      // reads the account's rally store through ctx). In the door's
      // ctx-less host it stays unrendered: no account stands there,
      // and no rallies exist to list.
      if (!ctx) return null;
      return <RalliesWindowBody windowId={win.id} ctx={ctx} />;
    case "help-guide":
      // THE HELP GUIDE (owner, Nov 22 2026): the officer's search
      // window — the destination index, player-opened only. The
      // body works without ctx (search + direct run on the bus);
      // ctx adds the standing course line.
      return <HelpGuideBody windowId={win.id} ctx={ctx} />;
    case "officer-course":
      // THE OFFICER'S COURSE (owner, Nov 22 2026): the queue ledger.
      // Shell-only — it reads the colony's real course record.
      if (!ctx) return null;
      return <OfficerCourseBody ctx={ctx} />;
  }
}

export function WindowHost({ ctx }: { ctx: WindowCtx | null }) {
  const t = useT();
  useSyncExternalStore(subscribeWindows, windowSnapshot, windowServerSnapshot);
  // THE DOOR (Nov 1): with no shell ctx (the pre-account guided battle —
  // DoorBattle mounts this host with ctx=null), the BATTLE windows still
  // render: their bodies read the battle scene's own store and never
  // touch ctx. The kinds that do need the game (chat, satellite research,
  // comms) stay shell-only. In-shell (ctx present) nothing changes.
  // THE MACHINES WINDOW (Nov 10 2026): the "vehicle-panel" kind's
  // FRAME is hosted by GroundView itself — its content is ground-local
  // truth (the seat's live handlers, HUD refs, throttle lever) that no
  // shell ctx carries — so this host renders no frame for it. THE
  // BELT WINDOW (Nov 11 2026) rides the same law: "belt-stand" is
  // GroundView-hosted for the same reason (the stand's guts are the
  // ground's belt HUD truth), and this host must render NO frame for
  // it either — an unfiltered pass here stacked an EMPTY second frame
  // over the ground's real one and buried its rows (belt drive run
  // 13–16's elementsFromPoint dumps name the host's win-body as the
  // cover). Its
  // MINIMIZED face still parks in the tray below like every other
  // non-battle window: the bar is the shell's, the window is the
  // ground's, and GroundView sweeps the kind shut on entry so a tray
  // chip can never resurrect it uninvited on a fresh ground.
  // The Commands window renders without a ctx too (device-local body) —
  // it is NOT a battle kind (it never parks or gets parked by the battle
  // windows), it simply stays readable in the pre-account guided battle.
  const renderableSansCtx = (kind: WindowKind) => isBattleWindowKind(kind) || kind === "commands" || kind === "battles" || kind === "battle-report";
  const visible = (ctx ? visibleWindows() : visibleWindows().filter((w) => renderableSansCtx(w.kind)))
    .filter((w) => w.kind !== "vehicle-panel" && w.kind !== "belt-stand" && w.kind !== "sector-scan");
  const minimized = ctx ? minimizedWindows() : minimizedWindows().filter((w) => renderableSansCtx(w.kind));
  // MINUS-TO-BUTTON (owner 2026-11-12): EVERY parked window folds to
  // its small button in the stack — battle windows included (this
  // supersedes the Nov 3 2026 rule that kept them out of the tray;
  // their rail tabs remain a second face that opens/folds/restores
  // the same instances). The stack is a stack of buttons, not a bar:
  // no strip stands when nothing is parked, and each button is as
  // small as a button can be while carrying its window's name.
  const trayMinimized = minimized;
  // A folded button FLASHES only on a real signal (owner 2026-11-12:
  // "important ones still flash"): the Battles hub while any battle
  // is live, and a battle window pinned to a battle that is live
  // right now — both read from the same state the Battles tab reads.
  // Every other kind has no urgency signal and never flashes.
  const foldedUrgent = (win: WindowInstance): boolean => {
    if (!ctx) return false;
    if (win.kind === "battles") return liveFights(ctx.state) > 0;
    if (win.kind === "rallies") return rallyBeingCalled(ctx.state, Date.now());
    if (isBattleWindowKind(win.kind) && win.props.battleId) {
      return (ctx.state.battles ?? []).some((b) => b.id === win.props.battleId && b.status === "active");
    }
    return false;
  };
  return (
    <>
      {visible.map((win) => (
        // The contents-wrapper marks the SHELL-hosted frames (the
        // ground's own hosts render theirs bare): while a ground
        // stands, CSS lifts these frames above the ground's control
        // band — the stick's home, the fire cluster, the ground's
        // own doors (owner 2026-11-13, window-priority: a window
        // standing over the movement stick is the ground's version
        // of "close it to play"). display:contents — the frame's
        // fixed geometry is untouched.
        <div key={win.id} style={{ display: "contents" }} data-shell-windows="">
        <WindowFrame
          win={win}
          onMinimize={() => {
            // Chat's minimize collapses to the ChatDock bar (always
            // mounted — the dock is chat's minimized state and door);
            // every other kind folds ALL the way to its small button
            // in the stack below (minus-to-button, owner 2026-11-12).
            if (win.kind === "chat") closeWindow(win.id);
            else minimizeWindow(win.id);
          }}
          onClose={() => closeWindow(win.id)}
        >
          <WindowContent win={win} ctx={ctx} />
        </WindowFrame>
        </div>
      ))}
      {trayMinimized.length > 0 && (
        <div
          role="toolbar"
          aria-label={t("windows.trayLabel", "Minimized windows")}
          data-testid="window-tray"
          className="win-tray"
        >
          {trayMinimized.map((win) => (
            <button
              key={win.id}
              type="button"
              onClick={() => restoreWindow(win.id)}
              data-testid={`window-tray-${win.id}`}
              data-flash={foldedUrgent(win) ? "yes" : undefined}
              className={`win-tray-chip${foldedUrgent(win) ? " win-fold-flash" : ""}`}
              aria-label={t("windows.restore", "Restore {title}", { title: t(win.titleKey, win.titleFallback) })}
            >
              <Icon name={win.kind === "satellite-research" ? "globe" : win.kind === "battle-controls" ? "gamepad" : win.kind === "battle-squads" ? "shield" : win.kind === "battle-enemy-forces" ? "sword" : win.kind === "battle-report" ? "scroll" : win.kind === "battles" ? "sword" : win.kind === "rallies" ? "march" : win.kind === "comms" ? "beacon" : win.kind === "seat-recovery" ? "beacon" : win.kind === "vehicle-panel" ? "gear" : "chat"} size={13} aria-hidden="true" />
              <span className="max-w-28 truncate">{t(win.titleKey, win.titleFallback)}</span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}
