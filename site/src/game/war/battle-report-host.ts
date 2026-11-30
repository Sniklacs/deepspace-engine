// BATTLE REPORT HOST — the registry seam between a resolved battle
// scene and its after-action report WINDOW (defect fix, Nov 19 2026).
//
// The report used to be a fixed sheet rendered inside BattleScene —
// un-draggable, un-scrollable, its right edge sliding under the side
// rail (the owner's photographs). The Window Law makes it a window
// like every other information surface, and windows render in the
// WindowHost, far from the scene that owns the report's verbs (retry,
// re-challenge, save replay/formation, exit — all scene-local
// closures) and its live mirrors (the comms key moments, the sim
// clock). So, exactly as the tutorial's demo driver does for the
// order judge, the scene REGISTERS a report record while its battle
// stands resolved, and the window body reads the record by battleId.
// The scene unregisters when the battle leaves (unmount, retry,
// re-challenge); a window that outlives its record renders the honest
// "report is gone" line and can be closed — never a dead panel.

export interface BattleReportSaveArgs {
  name: string;
  withReplay: boolean;
  dest: "personal" | "doctrine";
}

export interface BattleReportRecord {
  battleId: string;
  /** Who holds the field — the sheet's verdict line. */
  verdict: "attacker" | "defender";
  attackerName: string;
  /** The battle's own name — the save form's default formation name. */
  sceneName: string;
  /** Duels auto-save their replay ("Auto-saved" on the tile). */
  pvp: boolean;
  /** Live reads (the scene's mirrors move until it unmounts). */
  durationS: () => number;
  keyMoments: () => readonly { id: number; atS: number; message: string }[];
  replayId: () => string | null;
  replaySaved: () => boolean;
  canSaveFormation: boolean;
  canSaveDoctrine: boolean;
  actions: {
    retry: () => void;
    rechallenge: () => void;
    saveReplay: () => void;
    watchReplay: () => void;
    saveFormation: (args: BattleReportSaveArgs) => void;
    exit: () => void;
  };
}

const records = new Map<string, BattleReportRecord>();
const listeners = new Set<() => void>();
let version = 0;

function emit(): void {
  version += 1;
  for (const fn of [...listeners]) {
    try {
      fn();
    } catch {
      /* a listener must never break the scene that registered */
    }
  }
}

export function registerBattleReport(rec: BattleReportRecord): void {
  records.set(rec.battleId, rec);
  emit();
}

export function unregisterBattleReport(battleId: string): void {
  if (records.delete(battleId)) emit();
}

export function battleReportRecord(battleId: string | undefined): BattleReportRecord | null {
  return battleId ? records.get(battleId) ?? null : null;
}

export function subscribeBattleReports(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function battleReportsVersion(): number {
  return version;
}
