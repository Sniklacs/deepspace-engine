// BATTLE OBSERVER — translates the battle scene's shared UI store into
// tutorial-bus events (guided-battle act). It READS the store the scene and
// the control windows already share; it never writes to it and never issues
// an order. The same differ runs in tests against fabricated snapshots.
//
// What a lesson can honestly observe here:
//   · a squad was selected                       → { name: "squad" }
//   · the judge accepted an order                → { name: "order", orderKind, vector }
//     (kind straight from the ORDERS log — move / hotdrop / jumpdrop; the
//     vector from the squad's bus A0..A4 in the training muster)
//   · the judge REFUSED an order                 → { name: "order-rejected" }
//   · a cover assignment was made                → { name: "cover" }
//   · an enemy unit was focused                  → { name: "focus", leader }
//   · the command mode flipped                   → { name: "mode", orderKind: "manual" | "auto" }
//   · (mastery) the sim speed flipped            → { name: "speed", orderKind: "slow" | "realtime" }
//   · (mastery) the camera height changed        → { name: "camera", orderKind: mode }
//   · (mastery) the zoom changed / map recentered → { name: "zoom" }
//   · (mastery) a turret was opened or re-moded  → { name: "turret" }
//   · (mastery) a squad's fire discipline changed → { name: "firemode" }
//   · (mastery) a squad's stance changed         → { name: "stance" }
//   · (mastery) the siege targeter was placed    → { name: "siege-aim" }
//   · (mastery) the siege master switch flipped  → { name: "siege-hold" }
//   · (mastery) a squad was ASSIGNED a target    → { name: "target-link" }
//   · (mastery) a battle window opened           → { name: "window", orderKind: kind }
//     (from the window-store differ below — the desk is part of the craft)
//   · the comms panel unstashed (the radio opened) → { name: "comms-open" }
//   · the instructor's demo orders (kind "demo") are NEVER reported —
//     a demonstration is not the player's action and teaches nothing.
import type { SceneUIState } from "../war/battle-scene-ui-store";
import { VECTOR_PLAYER } from "../war/battle-scene-model";
import type { ManeuverVector } from "../war/war-types";
import { isBattleWindowKind, windowSnapshot } from "../windows/window-store";

type WindowSnap = ReturnType<typeof windowSnapshot>;
import type { TutEvent } from "./framework";

const VECTOR_BY_SQUAD_ID: Record<string, ManeuverVector> = Object.fromEntries(
  (Object.entries(VECTOR_PLAYER) as [ManeuverVector, number][]).map(([v, p]) => [`A${p}`, v]),
);

export function vectorOfSquadId(squadId: string | null | undefined): ManeuverVector | undefined {
  return squadId ? VECTOR_BY_SQUAD_ID[squadId] : undefined;
}

/** Diff two consecutive scene-UI snapshots into the events that happened
 *  between them, in a stable order (selection → orders → cover → focus →
 *  mode) so a busy tick teaches deterministically. */
export function eventsFromSceneSnapshots(prev: SceneUIState | null, next: SceneUIState): TutEvent[] {
  if (!prev) return [];
  const events: TutEvent[] = [];

  if (next.selectedSquadId && next.selectedSquadId !== prev.selectedSquadId) {
    events.push({ name: "squad", vector: vectorOfSquadId(next.selectedSquadId) });
  }

  const prevOrderIds = new Set(prev.orderLog.map((e) => e.id));
  const squadIdByName = new Map(next.squads.map((s) => [s.name, s.id]));
  // orderLog is newest-first; emit oldest-new first so a lesson sees the
  // sequence the player lived.
  const fresh = next.orderLog.filter((e) => !prevOrderIds.has(e.id)).reverse();
  for (const entry of fresh) {
    if (entry.kind === "comms") continue;
    // The instructor's demonstration (kind "demo") is not the player's
    // action — it must never satisfy a lesson step (tutorial-rebuild,
    // Nov 11 2026). The school knows the demo happened because the
    // current step IS the demo step, ended by the demo runner itself.
    if (entry.kind === "demo") continue;
    if (entry.verdict === "accepted") {
      events.push({
        name: "order",
        orderKind: entry.kind ?? "move",
        vector: vectorOfSquadId(squadIdByName.get(entry.squadName)),
        // The logged destination rides along (Nov 19 2026): a step
        // can wait for one specific order — the spoken charge
        // ("CHARGE THE LINE") — among all orders of its kind.
        dest: entry.dest,
      });
    } else {
      events.push({ name: "order-rejected" });
    }
  }

  const prevCover = prev.squadCover;
  const coverMade = Object.entries(next.squadCover).some(
    ([id, covered]) => covered != null && prevCover[id] !== covered,
  );
  if (coverMade) events.push({ name: "cover" });

  if (next.focusTargetId && next.focusTargetId !== prev.focusTargetId) {
    const unit = next.enemyUnitIntel.find((u) => u.id === next.focusTargetId);
    events.push({ name: "focus", leader: unit?.leader === true });
  }

  if (next.manual !== prev.manual) {
    events.push({ name: "mode", orderKind: next.manual ? "manual" : "auto" });
  }

  // The comms panel is scene state, not a window-store window: its
  // unstash IS the commander opening his radio (comms lesson,
  // tutorial-rebuild Nov 11 2026).
  if (prev.commsStashed && !next.commsStashed) {
    events.push({ name: "comms-open" });
  }

  // --- mastery surface diffs -------------------------------------------
  // Each of these is a real control the commander touched; a record entry
  // APPEARING counts as a touch (the stance/fire/turret maps are only ever
  // written by their setters, with real values). Scene resets clear the
  // maps — a spurious diff there can only fire into a step that is not
  // current yet, and the machine ignores non-matching events by design.

  if (next.battleSpeed !== prev.battleSpeed) {
    events.push({ name: "speed", orderKind: next.battleSpeed });
  }

  if (next.cameraMode !== prev.cameraMode) {
    events.push({ name: "camera", orderKind: next.cameraMode });
  }

  if (next.zoomLevel !== prev.zoomLevel || next.mapNonce !== prev.mapNonce) {
    events.push({ name: "zoom" });
  }

  const turretTouched =
    (next.gunnerId !== null && next.gunnerId !== prev.gunnerId) ||
    Object.keys(next.turretModes).some((id) => next.turretModes[id] !== prev.turretModes[id]);
  if (turretTouched) events.push({ name: "turret" });

  const fireTouched = Object.keys(next.squadFireMode).some(
    (id) => (next.squadFireMode[id] ?? "free") !== (prev.squadFireMode[id] ?? "free"),
  );
  if (fireTouched) events.push({ name: "firemode" });

  const stanceTouched = Object.keys(next.squadStance).some((id) => {
    const a = prev.squadStance[id] ?? {};
    const b = next.squadStance[id] ?? {};
    return a.weaponsHold !== b.weaponsHold || a.holdPosition !== b.holdPosition;
  });
  if (stanceTouched) events.push({ name: "stance" });

  if (!prev.siegeAim && next.siegeAim) events.push({ name: "siege-aim" });

  if (next.siegeHoldAll !== prev.siegeHoldAll) events.push({ name: "siege-hold" });

  const linkGained = Object.keys(next.squadTargets).some((id) => {
    const before = prev.squadTargets[id] ?? [];
    return (next.squadTargets[id] ?? []).some((t) => !before.includes(t));
  });
  if (linkGained) events.push({ name: "target-link" });

  return events;
}

/** Diff two window-store snapshots into tutorial events (mastery act):
 *  a BATTLE window that opens — or is restored from the tray — is the
 *  commander summoning their desk, and the lesson hears it. Chat and
 *  satellite windows are not battle craft and are never reported. Same
 *  contract as the scene differ: pure, and a null prev teaches nothing. */
export function eventsFromWindowSnapshots(prev: WindowSnap | null, next: WindowSnap): TutEvent[] {
  if (!prev) return [];
  const events: TutEvent[] = [];
  for (const w of next.windows) {
    if (w.minimized || !isBattleWindowKind(w.kind)) continue;
    const was = prev.windows.find((p) => p.id === w.id);
    if (!was || was.minimized) events.push({ name: "window", orderKind: w.kind });
  }
  return events;
}
