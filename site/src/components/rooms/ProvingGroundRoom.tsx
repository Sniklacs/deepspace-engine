// PROVING GROUND — the range (Rooms Integration foundation shell;
// the TACTICS TRIAL wired in Nov 29 2026 on the owner's order: "run
// it on the proving grounds and look at it — run it up and build it").
//
// SCOPE, PLAINLY (flagged in the follow-formation checkpoint): the
// room's SKIN is still owed — no artwork was ever drawn for this
// room. What stands here is the working TRIAL instrument inside the
// shared shell, built to the recorded Proving Ground design
// (Nov 24 2026): SELECT a squad, don't lay one out · the player
// sets the troop level himself · manual AND automatic adversary ·
// quick runs · a report with suggestions · NO XP from bloodless
// practice (the trial is pure — game/ground/tactics-trial.ts).
//
// THE TRIAL: one squad, one adversary setup, the same ground — the
// skirmish runs once under each of the four tactics, and the ledger
// compares them: damage dealt · damage taken · survivors · time ·
// ground held or given. The replay canvas plays a run back from
// the top of the range so the difference is SEEN — the kite giving
// ground, the rush closing, the wall standing — not just read.
import { useEffect, useRef, useState } from "react";
import OperationsRoomShell from "../OperationsRoomShell";
import {
  runTacticsTrial, trialSuggestions, TRIAL_HERO,
  type TrialRun, type TrialSetup,
} from "../../game/ground/tactics-trial";
import { TACTIC_IDS, TACTIC_READ, type Tactic } from "../../game/ground/ground-party";
import { TROOP_TYPES, type TroopType } from "../../game/war/troops";

const KIND_LABEL: Record<TroopType, string> = {
  bulwark: "Bulwark", reaver: "Reaver", longeye: "Longeye", thunder: "Thunder", warden: "Warden",
};

function groundText(m: number): string {
  if (Math.abs(m) < 1) return "held its ground";
  return m > 0 ? `took ${m.toFixed(0)} m` : `gave ${Math.abs(m).toFixed(0)} m`;
}

function Chip({ on, onClick, children, testId }: {
  on: boolean; onClick: () => void; children: React.ReactNode; testId?: string;
}) {
  return (
    <button type="button" data-testid={testId} aria-pressed={on} onClick={onClick}
      className={`min-h-[40px] rounded-lg border px-3 text-[13px] font-semibold active:scale-[0.97] ${on ? "border-amber-200/70 bg-amber-900/70 text-amber-50" : "border-emerald-200/25 bg-black/50 text-emerald-50/85"}`}>
      {children}
    </button>
  );
}

export default function ProvingGroundRoom({ raceId, onLeave }: { raceId?: string | null; onLeave: () => void }) {
  const [kind, setKind] = useState<TroopType>("reaver");
  const [tier, setTier] = useState(1);
  const [advMode, setAdvMode] = useState<"automatic" | "manual">("manual");
  const [advKind, setAdvKind] = useState<TroopType>("reaver");
  const [advCount, setAdvCount] = useState(3);
  const [advTier, setAdvTier] = useState(1);
  const [runs, setRuns] = useState<TrialRun[] | null>(null);
  const [replayTactic, setReplayTactic] = useState<Tactic>("aggressive-offense");
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const replay = runs?.find((r) => r.tactic === replayTactic) ?? null;

  const runTrial = () => {
    const setup: TrialSetup = {
      squadKind: kind, squadTier: tier,
      adversary: { mode: advMode, kind: advKind, count: advCount, tier: advTier },
      seedKey: "proving-ground-trial",
    };
    setRuns(runTacticsTrial(setup));
    setFrame(0);
    setPlaying(true);
  };

  // The replay clock: one trace sample (0.2 s of the fight) per tick.
  useEffect(() => {
    if (!playing || !replay) return;
    const id = setInterval(() => {
      setFrame((f) => {
        if (f + 1 >= replay.trace.frames.length) { setPlaying(false); return f; }
        return f + 1;
      });
    }, 100);
    return () => clearInterval(id);
  }, [playing, replay]);

  // The range replay: top-down, the squad emerald from the south,
  // the adversary red from the north, the commander's post amber.
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv || !replay) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const W = cv.width, H = cv.height;
    const X = (x: number) => 8 + ((x + 48) / 96) * (W - 16);
    const Y = (z: number) => H - 8 - ((z - 28) / 114) * (H - 16);
    ctx.fillStyle = "#0a1410";
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(252,211,77,0.25)";
    ctx.setLineDash([5, 5]);
    ctx.beginPath(); ctx.moveTo(8, Y(110)); ctx.lineTo(W - 8, Y(110)); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#f59e0b";
    ctx.beginPath();
    ctx.moveTo(X(TRIAL_HERO.x), Y(TRIAL_HERO.z) - 5);
    ctx.lineTo(X(TRIAL_HERO.x) - 4, Y(TRIAL_HERO.z) + 4);
    ctx.lineTo(X(TRIAL_HERO.x) + 4, Y(TRIAL_HERO.z) + 4);
    ctx.closePath(); ctx.fill();
    const bodies = replay.trace.frames[Math.min(frame, replay.trace.frames.length - 1)] ?? [];
    bodies.forEach((b, i) => {
      const squad = i < 3;
      ctx.beginPath();
      ctx.arc(X(b.x), Y(b.z), squad ? 4.5 : 4, 0, Math.PI * 2);
      if (b.alive) {
        ctx.fillStyle = squad ? "#34d399" : "#f87171";
        ctx.fill();
      } else {
        ctx.strokeStyle = squad ? "rgba(52,211,153,0.4)" : "rgba(248,113,113,0.4)";
        ctx.stroke();
      }
    });
  }, [replay, frame]);

  return (
    <OperationsRoomShell room="proving-ground" raceId={raceId} title="Proving Ground" sub="The range — the Tactics Trial" onLeave={onLeave}>
      <div className="absolute inset-0 overflow-y-auto">
        <div className="mx-auto w-[min(94vw,44rem)] px-3 pb-10 pt-16" style={{ textShadow: "0 2px 10px rgba(0,0,0,.9)" }}>
          <p className="text-center text-[15px] leading-relaxed text-amber-100/90">
            One squad. One adversary. The same ground, four times — once under each tactic.
            Bloodless practice: no XP, nothing spent, nothing kept but the lesson.
          </p>

          {/* SELECT the squad — never lay one out (recorded design) */}
          <h3 className="mt-5 text-[12px] font-bold uppercase tracking-wide text-emerald-100/80">Your squad — three rifles</h3>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {TROOP_TYPES.map((k) => (
              <Chip key={k} on={kind === k} onClick={() => setKind(k)} testId={`pg-squad-kind-${k}`}>{KIND_LABEL[k]}</Chip>
            ))}
          </div>
          <h3 className="mt-4 text-[12px] font-bold uppercase tracking-wide text-emerald-100/80">Troop level — you set it</h3>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {[1, 2, 3, 4].map((lv) => (
              <Chip key={lv} on={tier === lv} onClick={() => setTier(lv)} testId={`pg-squad-tier-${lv}`}>Level {lv}</Chip>
            ))}
          </div>

          {/* The adversary: the game's own patrol, or your own pick */}
          <h3 className="mt-4 text-[12px] font-bold uppercase tracking-wide text-emerald-100/80">The adversary</h3>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <Chip on={advMode === "automatic"} onClick={() => setAdvMode("automatic")} testId="pg-adv-automatic">Automatic — the Chorus patrol</Chip>
            <Chip on={advMode === "manual"} onClick={() => setAdvMode("manual")} testId="pg-adv-manual">Manual — your pick</Chip>
          </div>
          {advMode === "manual" && (
            <>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {TROOP_TYPES.map((k) => (
                  <Chip key={k} on={advKind === k} onClick={() => setAdvKind(k)} testId={`pg-adv-kind-${k}`}>{KIND_LABEL[k]}</Chip>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="text-[13px] text-emerald-50/85">How many:</span>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Chip key={n} on={advCount === n} onClick={() => setAdvCount(n)} testId={`pg-adv-count-${n}`}>{n}</Chip>
                ))}
              </div>
            </>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-[13px] text-emerald-50/85">Adversary level:</span>
            {[1, 2, 3, 4].map((lv) => (
              <Chip key={lv} on={advTier === lv} onClick={() => setAdvTier(lv)} testId={`pg-adv-tier-${lv}`}>Level {lv}</Chip>
            ))}
          </div>

          <button type="button" data-testid="pg-run-trial" onClick={runTrial}
            className="mt-5 min-h-[52px] w-full rounded-xl border border-amber-200/60 bg-amber-800/80 text-[16px] font-bold text-amber-50 active:scale-[0.99]">
            Run the trial — all four tactics
          </button>

          {runs && (
            <>
              {/* THE COMPARISON LEDGER — plain language, no digging */}
              <h3 className="mt-6 text-[12px] font-bold uppercase tracking-wide text-emerald-100/80">The ledger — same fight, four postures</h3>
              <div className="mt-1.5 overflow-x-auto rounded-xl border border-emerald-200/20 bg-black/55">
                <table className="w-full text-left text-[13px] text-emerald-50/90">
                  <thead>
                    <tr className="border-b border-emerald-200/20 text-[11px] uppercase tracking-wide text-emerald-100/60">
                      <th className="px-3 py-2">Tactic</th>
                      <th className="px-3 py-2">Damage dealt</th>
                      <th className="px-3 py-2">Damage taken</th>
                      <th className="px-3 py-2">Standing</th>
                      <th className="px-3 py-2">Time</th>
                      <th className="px-3 py-2">Ground</th>
                    </tr>
                  </thead>
                  <tbody>
                    {runs.map((r) => (
                      <tr key={r.tactic} className="border-b border-emerald-200/10 last:border-0">
                        <td className="px-3 py-2 font-bold text-emerald-50">{TACTIC_READ[r.tactic].name}</td>
                        <td className="px-3 py-2">{r.damageDealt.toFixed(1)} — {r.adversaryDown} of {r.adversaryCount} down</td>
                        <td className="px-3 py-2">{r.damageTaken.toFixed(1)} of 3</td>
                        <td className="px-3 py-2">{r.survivors} of 3</td>
                        <td className="px-3 py-2">{r.finished ? `${r.timeS.toFixed(0)} s` : "ran the clock"}</td>
                        <td className="px-3 py-2">{groundText(r.groundM)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-3 space-y-1">
                {trialSuggestions(runs).map((s, i) => (
                  <p key={i} className="text-[13px] leading-snug text-amber-100/85">• {s}</p>
                ))}
              </div>

              {/* THE REPLAY — watch the posture, don't just read it */}
              <h3 className="mt-6 text-[12px] font-bold uppercase tracking-wide text-emerald-100/80">Watch a run</h3>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {TACTIC_IDS.map((id) => (
                  <Chip key={id} on={replayTactic === id} onClick={() => { setReplayTactic(id); setFrame(0); setPlaying(true); }} testId={`pg-replay-${id}`}>
                    {TACTIC_READ[id].name}
                  </Chip>
                ))}
              </div>
              <canvas ref={canvasRef} width={360} height={270} data-testid="pg-replay-canvas"
                className="mt-2 w-full max-w-[420px] rounded-xl border border-emerald-200/20" />
              <div className="mt-2 flex max-w-[420px] items-center gap-2">
                <button type="button" data-testid="pg-replay-play"
                  onClick={() => {
                    if (replay && frame + 1 >= replay.trace.frames.length) setFrame(0);
                    setPlaying((p) => !p);
                  }}
                  className="min-h-[40px] shrink-0 rounded-lg border border-emerald-200/30 bg-black/50 px-3 text-[13px] font-semibold text-emerald-50">
                  {playing ? "Pause" : "Play"}
                </button>
                <input type="range" min={0} max={replay ? replay.trace.frames.length - 1 : 0} value={frame}
                  onChange={(e) => { setPlaying(false); setFrame(Number(e.target.value)); }}
                  className="w-full" aria-label="Replay position" />
              </div>
              <p className="mt-1 text-[11px] text-emerald-100/50">
                Emerald: your squad. Red: the adversary. Amber: your post. Rings are the fallen.
              </p>
            </>
          )}
        </div>
      </div>
    </OperationsRoomShell>
  );
}
