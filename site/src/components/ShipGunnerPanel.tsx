// ============================================================================
// THE GUNNER PANEL — the painted targets as THE priority list
// (owner, Nov 26 2026 ~15:44 EST): "I go to Gunner. The painted
// targets are the priority. I click on a painted target — my gun
// should swing right to that target and lock him."
//
// The list is game/ship-fire-control.ts's gunnerPriority (paint
// order — the commander's own sequence). A click is the module's
// judged order (orderGunLock, applied by the host through the
// standing designation → vehLockRef path — the same seed a radar
// tap writes; the fire loop then bears on the locked man first).
// This surface never fires a shot: fire stays manual, per the lock
// law.
//
// THE NEEDLE: the gun's bearing instrument. It reads the ordered
// target's bearing and walks onto it under the module's traverse
// law (stepGunSwing) — an instrument read of the swing order, the
// cockpit dash's own pattern (drawn-in instruments reading live
// truth). ON TARGET + the standing lock is the locked read; a lock
// the judge breaks is spoken on the seat's note line by the host.
// ============================================================================

import { useEffect, useRef, useState } from "react";
import { useT } from "./i18n/I18n";
import { stepGunSwing, type GunnerRow } from "../game/ship-fire-control";
import { PaintDiamond } from "./ShipLogisticsRundown";

export function ShipGunnerPanel({
  rows,
  lockTargetId,
  gunnerPosted,
  onLock,
  onUnlock,
  onClose,
}: {
  rows: GunnerRow[];
  /** The target the gun was ordered onto (the host's order mirror —
   *  the judged lock itself stands in the host's lock ref). */
  lockTargetId: string | null;
  /** THE POST (owner, Nov 30 2026 — the hard-lock closed): the
   *  lock is the posted gunner's serve. No gunner at the post:
   *  the panel reports it plainly and the list cannot be locked
   *  from — the judged order refuses the same way. */
  gunnerPosted: boolean;
  onLock: (row: GunnerRow) => void;
  onUnlock: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const lockedRow = rows.find((r) => r.contact.id === lockTargetId) ?? null;
  const targetBearing = lockedRow ? lockedRow.bearingDeg : null;

  // The needle: walks onto the ordered bearing under the traverse
  // law whenever the order changes (and keeps walking as the
  // target's bearing moves under it).
  const needleRef = useRef(0);
  const [needle, setNeedle] = useState<{ bearing: number; onTarget: boolean }>({
    bearing: 0,
    onTarget: false,
  });
  useEffect(() => {
    if (targetBearing === null) return;
    let raf = 0;
    let last = performance.now();
    const step = (nowMs: number) => {
      const dt = Math.min(0.1, Math.max(0, (nowMs - last) / 1000));
      last = nowMs;
      const s = stepGunSwing(needleRef.current, targetBearing, dt);
      needleRef.current = s.bearingDeg;
      setNeedle({ bearing: s.bearingDeg, onTarget: s.onTarget });
      if (!s.onTarget) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [lockTargetId, targetBearing]);

  return (
    <div
      data-testid="shipfc-gunner"
      className="pointer-events-auto w-[300px] max-w-[86vw] rounded-xl border border-red-200/50 bg-slate-950/92 shadow-2xl backdrop-blur-sm"
    >
      <div className="flex items-center justify-between gap-2 border-b border-red-200/25 px-3 py-2">
        <div className="text-[12px] font-black uppercase tracking-widest text-red-100">
          {t("shipfc.gunner.title", "Gunner — painted priority")}
        </div>
        <button
          type="button"
          data-testid="shipfc-gunner-close"
          onClick={onClose}
          className="rounded-md border border-red-200/40 px-2 py-0.5 text-[11px] font-bold text-red-100"
        >
          {t("shipfc.close", "Close")}
        </button>
      </div>

      <div className="flex items-center justify-between gap-2 border-b border-red-200/25 px-3 py-1.5">
        <span className="text-[11px] font-black uppercase tracking-widest text-slate-300">
          {t("shipfc.gunner.gun", "Gun")}
        </span>
        {lockTargetId ? (
          <>
            <span className="text-[12px] font-black text-amber-100">
              {String(Math.round(needle.bearing)).padStart(3, "0")}°
              {needle.onTarget
                ? ` — ${t("shipfc.gunner.locked", "LOCKED")}`
                : ` — ${t("shipfc.gunner.swinging", "swinging")}`}
            </span>
            <button
              type="button"
              data-testid="shipfc-unlock"
              onClick={onUnlock}
              className="rounded-md border border-slate-300/40 px-2 py-0.5 text-[11px] font-bold text-slate-100"
            >
              {t("shipfc.gunner.unlock", "Unlock")}
            </button>
          </>
        ) : (
          <span className="text-[11px] font-semibold text-slate-400">
            {t("shipfc.gunner.noLock", "No lock — tap a painted target.")}
          </span>
        )}
      </div>

      {!gunnerPosted && (
        <p data-testid="shipfc-gunner-post-empty" className="border-b border-red-200/25 px-3 py-2 text-[12px] font-bold text-red-200">
          {t("shipfc.gunner.postEmpty", "GUNNER POST IS EMPTY — appoint a gunner and he works this list.")}
        </p>
      )}

      <div className="max-h-[46vh] overflow-y-auto px-2 py-2">
        {rows.length === 0 ? (
          <p className="px-1 py-2 text-[12px] font-semibold text-slate-300">
            {t("shipfc.gunner.empty", "Nothing painted. Paint targets down at Logistics first.")}
          </p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {rows.map((row, i) => {
              const locked = row.contact.id === lockTargetId;
              return (
                <li key={row.contact.id}>
                  <button
                    type="button"
                    data-testid={`shipfc-lock-${row.contact.id}`}
                    disabled={!gunnerPosted}
                    onClick={() => onLock(row)}
                    className={`flex w-full items-center gap-2 rounded-lg border px-2 py-1.5 text-left ${
                      locked
                        ? "border-amber-200/70 bg-amber-950/70"
                        : "border-white/10 bg-black/55"
                    }`}
                  >
                    <span className="w-[16px] text-center text-[11px] font-black text-slate-300">
                      {i + 1}
                    </span>
                    <PaintDiamond />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12px] font-bold text-red-100">
                        {row.contact.name}
                        <span className="font-semibold text-slate-300"> · {row.contact.kind}</span>
                      </span>
                      <span className="block text-[11px] font-semibold text-slate-400">
                        {Math.round(row.distM)} m · {String(Math.round(row.bearingDeg)).padStart(3, "0")}°
                        {` · ${Math.max(1, Math.ceil(row.paintLeftMs / 1000))}s`}
                      </span>
                    </span>
                    <span className="text-[11px] font-black tracking-wide text-amber-100">
                      {locked
                        ? needle.onTarget
                          ? t("shipfc.gunner.locked", "LOCKED")
                          : t("shipfc.gunner.swinging", "SWINGING")
                        : t("shipfc.gunner.lock", "LOCK")}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
