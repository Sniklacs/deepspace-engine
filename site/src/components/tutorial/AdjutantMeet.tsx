// THE MEET — the Adjutant introduces himself properly (owner directive,
// Nov 1 2026). Story placement (owner ruling, Nov 5 2026): the teacher
// gets a face BEFORE he teaches — prologue → MEET → the guided battle →
// signup/founding. This component is deliberately SELF-CONTAINED: it
// owns nothing but its two beats and one callback, so the sequencing
// seats it between whatever story beat precedes it and whatever follows
// with a one-line phase hand-off in DoorBattle / TutorialHost.
//
// THE EXIT LAW APPLIES TO HIM MOST OF ALL: the ✕ and the Skip stand
// from the first second, both land exactly where finishing lands, and
// finishing OR skipping marks the meet on this device forever
// (game/adjutant.ts) — a returning player never re-meets him. He never
// blocks input: this screen IS the current step of the door flow, and
// every control on it is ≥44px.
import { useState } from "react";
import { adjutantPortrait, markAdjutantMet, type AdjutantRecord } from "../../game/adjutant";
import { usePlayerAdjutant } from "../usePlayerAdjutant";

// The beats, spoken by the PLAYER's adjutant (per-race postings,
// Nov 12 2026): the first beat names the speaker — the name is routed,
// the words are the office's. The second beat is adjutant-generic and
// stands word-for-word for all six.
function beatsFor(adjutant: AdjutantRecord): readonly { line: string }[] {
  return [
  {
    line: `Commander. I'm ${adjutant.def.name} — adjutant, posted to you by the Host. In a moment you'll hear my voice on your channel, walking you through your first drill. Learn it now, so it steadies you then.`,
  },
  {
    line: "From here, I keep your house. I'll walk your Cradle with you and tell you true — and when your colony stands, your first appointment is me, to the Helm at your side. You'll learn how appointments work by doing it. On me.",
  },
  ];
}

export default function AdjutantMeet({ onDone }: { onDone: () => void }) {
  const adjutant = usePlayerAdjutant();
  const BEATS = beatsFor(adjutant);
  const [beat, setBeat] = useState(0);
  const isLast = beat + 1 >= BEATS.length;
  const finish = () => {
    markAdjutantMet();
    onDone();
  };
  return (
    <div
      className="flex min-h-screen items-center justify-center bg-[#070910] px-4 py-8"
      data-testid="adjutant-meet"
      data-adjutant-beat={beat}
    >
      <section className="relative w-[min(94vw,430px)] rounded-2xl border border-amber-200/40 bg-[#0d1420]/95 p-5 shadow-2xl">
        <button
          type="button"
          data-testid="adjutant-meet-skip"
          onClick={finish}
          aria-label="Skip the introduction"
          className="absolute right-2 top-2 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-text-3 hover:bg-white/5 hover:text-text-1"
        >
          ✕
        </button>
        <div className="flex items-center gap-4">
          <img
            src={adjutantPortrait(adjutant)}
            alt={adjutant.def.name}
            data-testid="adjutant-meet-face"
            className="h-24 w-[4.5rem] rounded-xl border border-amber-200/50 object-cover object-top"
          />
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-200/80">
              Your adjutant
            </p>
            <h2 className="mt-0.5 text-2xl font-bold text-text-1">{adjutant.def.name}</h2>
            <p className="text-xs font-semibold uppercase tracking-widest text-text-3">
              {adjutant.hostLine}
            </p>
          </div>
        </div>
        <p className="mt-4 min-h-[5.5rem] text-[15px] leading-relaxed text-text-1" aria-live="polite">
          {BEATS[beat]!.line}
        </p>
        <div className="mt-3 flex items-center gap-2">
          {isLast ? (
            <button
              type="button"
              data-testid="adjutant-meet-done"
              onClick={finish}
              className="min-h-[44px] flex-1 rounded-lg border border-amber-300/50 bg-amber-400/15 px-3 text-sm font-bold text-amber-100 hover:bg-amber-400/25"
            >
              Walk with me →
            </button>
          ) : (
            <button
              type="button"
              data-testid="adjutant-meet-next"
              onClick={() => setBeat(beat + 1)}
              className="min-h-[44px] flex-1 rounded-lg border border-amber-300/50 bg-amber-400/15 px-3 text-sm font-bold text-amber-100 hover:bg-amber-400/25"
            >
              Next →
            </button>
          )}
          <button
            type="button"
            data-testid="adjutant-meet-skip-text"
            onClick={finish}
            className="min-h-[44px] rounded-lg border border-line bg-surf-4 px-3 text-xs font-semibold text-text-2 hover:bg-surf-3 hover:text-text-1"
          >
            Skip
          </button>
        </div>
        <p className="mt-3 text-center text-[11px] text-text-3">
          {beat + 1} / {BEATS.length}
        </p>
      </section>
    </div>
  );
}
