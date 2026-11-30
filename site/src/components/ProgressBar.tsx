// PROGRESS BAR — the game's ONE bar for timed work (owner 2026-10-17:
// "I still need progress bars in the lab"). The shape was established by
// the ResearchProgress block (2026-10-16, the dead-button bar): a h-2.5
// (10px) track — never the old h-1.5 hairline that barely read as alive —
// filled from the engine's own timestamps by the ONE computation in
// client-utils (researchProgress / deployProgress), always paired with
// percent + time-remaining text so the visual channel is complete alone
// (the Click Law). This file holds the shared track + the shared 1-second
// tick so every timed surface renders the same bar and no surface invents
// its own hairline again.
import { useEffect, useState } from "react";

/** The shared track: fill width is the caller's computed percent, clamped
 *  here so a bad input can never draw outside the track. */
export function ProgressBar({ pct, barClass = "bg-ember", testId }: {
  pct: number;
  barClass?: string;
  testId?: string;
}) {
  const width = Math.min(100, Math.max(0, pct));
  return (
    <div
      data-testid={testId}
      role="progressbar"
      aria-valuenow={Math.round(width)}
      aria-valuemin={0}
      aria-valuemax={100}
      className="h-2.5 overflow-hidden rounded bg-white/10"
    >
      <div className={`h-full rounded ${barClass}`} style={{ width: `${width}%` }} />
    </div>
  );
}

/** A 1-second clock layered over the parent's `now` (the RaidAlarmOverlay /
 *  BattlesTab pattern): a timed block mounts only while its work runs, so
 *  no interval ever runs when nothing is in progress. */
export function useSecondTick(baseNow: number): number {
  const [tick, setTick] = useState(() => Date.now());
  useEffect(() => {
    setTick(Date.now());
    const id = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return Math.max(baseNow, tick);
}
