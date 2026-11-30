// BattleReportMail — the Bulge Room battle-reports face, living in
// the in-game mail (rooms integration item 13, Hans Nov 23 2026).
//
// The Lab face's cream mail palette stays — this is a mail surface,
// not a camp room. What crosses from the Lab:
//   · side-by-side totals, worded plainly
//   · pentagon against pentagon, drawn from the real numbers
//     (game/battle-report-mail.ts BULGE_AXES — five derived stats;
//     the Lab's Kinetic/Beam/Pulse/Explosive/Chorus axes and its
//     Shield/Armor/Hull stacks do not exist in the game's filed
//     data, so they are NOT drawn — named gap, not invented)
//   · squads as STANDING FIGURES (the game's real troop art) in a
//     line, never square tiles — tap a figure for its drill-down
//   · owner-only coaching (never in the share copy)
//   · SHARE — facts only, via the clipboard pattern the War Room
//     and Alliance Doctrines already use, with honest feedback
//   · THE BENCH — condition on a notched slide-rule lever, hero
//     level on a round dial; the projection is labelled REHEARSAL —
//     NOT THE FILED RESULT, everywhere it appears.
import { useMemo, useState } from "react";
import type { GameState } from "../game/types";
import type { BattleReportOrigin } from "../game/battle-report-link";
import BattleReportDoor from "./BattleReportDoor";
import BattleReportBattleView from "./BattleReportBattleView";
import {
  BENCH_CONDITION_ORDER,
  BENCH_CONDITIONS,
  benchProjection,
  bulgeDent,
  reportHasShapes,
  shareTextForReport,
  type BenchCondition,
  type BulgeShape,
  type MailBattleReport,
  type MailReportSide,
  type MailReportSquad,
} from "../game/battle-report-mail";

const CREAM = {
  paper: "#f3e9d2",
  paperDeep: "#e9dcbc",
  ink: "#2e2a1e",
  inkSoft: "#5c543a",
  line: "#b8a678",
  you: "#7a4a12",
  foe: "#7c2d2d",
};

function Pentagon({
  mine,
  foe,
  mineLabel,
  foeLabel,
  labels,
}: {
  mine: BulgeShape;
  foe: BulgeShape;
  mineLabel: string;
  foeLabel: string;
  labels: readonly string[];
}) {
  const cx = 110;
  const cy = 104;
  const R = 78;
  const pt = (shape: BulgeShape, i: number): [number, number] => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    const r = (shape[i] / 100) * R;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  };
  const ring = (f: number) =>
    [0, 1, 2, 3, 4]
      .map((i) => {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
        return `${cx + R * f * Math.cos(a)},${cy + R * f * Math.sin(a)}`;
      })
      .join(" ");
  const poly = (shape: BulgeShape) => shape.map((_, i) => pt(shape, i).join(",")).join(" ");
  return (
    <svg viewBox="0 0 220 208" className="mx-auto w-full max-w-[300px]" role="img" aria-label={`Pentagon: ${mineLabel} against ${foeLabel}`}>
      {[0.25, 0.5, 0.75, 1].map((f) => (
        <polygon key={f} points={ring(f)} fill="none" stroke={CREAM.line} strokeWidth="0.7" opacity="0.7" />
      ))}
      {[0, 1, 2, 3, 4].map((i) => {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
        return (
          <text
            key={i}
            x={cx + (R + 14) * Math.cos(a)}
            y={cy + (R + 14) * Math.sin(a) + 3}
            textAnchor="middle"
            fontSize="8.5"
            fill={CREAM.inkSoft}
            fontWeight="700"
          >
            {labels[i]}
          </text>
        );
      })}
      <polygon points={poly(foe)} fill={CREAM.foe} fillOpacity="0.18" stroke={CREAM.foe} strokeWidth="1.6" strokeDasharray="4 2" />
      <polygon points={poly(mine)} fill={CREAM.you} fillOpacity="0.28" stroke={CREAM.you} strokeWidth="2" />
    </svg>
  );
}

function StandingFigure({
  squad,
  selected,
  onTap,
}: {
  squad: MailReportSquad;
  selected: boolean;
  onTap: () => void;
}) {
  const [src, setSrc] = useState(`/art/troops/${squad.kind}.webp`);
  return (
    <button
      type="button"
      onClick={onTap}
      data-testid={`report-squad-${squad.kind}`}
      className="flex w-[64px] flex-none flex-col items-center gap-0.5"
      aria-pressed={selected}
    >
      <img
        src={src}
        alt={squad.name}
        loading="lazy"
        onError={() => {
          if (!src.endsWith("/warden.webp")) setSrc("/art/troops/warden.webp");
        }}
        className={`h-[76px] w-auto object-contain drop-shadow-[0_2px_2px_rgba(0,0,0,0.45)] ${selected ? "scale-110" : "opacity-90"}`}
      />
      <span className={`text-center text-[10px] font-bold leading-tight ${selected ? "underline" : ""}`} style={{ color: CREAM.ink }}>
        {squad.name}
      </span>
      <span className="text-[10px]" style={{ color: CREAM.inkSoft }}>
        {squad.troops} men
      </span>
    </button>
  );
}

function SideTotals({
  side,
  align,
  axes,
}: {
  side: MailReportSide;
  align: "left" | "right";
  axes: readonly string[];
}) {
  const bd = bulgeDent(side.shape);
  return (
    <div className={align === "right" ? "text-right" : ""}>
      <p className="text-[13px] font-bold" style={{ color: CREAM.ink }}>
        {side.colonyName}
      </p>
      <p className="text-[11px] leading-relaxed" style={{ color: CREAM.inkSoft }}>
        {side.troops} troops · power {side.power}
        <br />
        lost {side.casualties} · kills {side.kills} · stood {side.survivabilityPct}%
      </p>
      {side.heroNames.length ? (
        <p className="text-[11px]" style={{ color: CREAM.inkSoft }}>
          Heroes:{" "}
          {side.heroNames
            .map((n, i) =>
              typeof side.heroLevels?.[i] === "number" ? `${n} (L${side.heroLevels[i]})` : n,
            )
            .join(", ")}
        </p>
      ) : null}
      {side.defenseStacks ? (
        <p className="text-[11px]" style={{ color: CREAM.inkSoft }}>
          Shield {side.defenseStacks.shield} · Armor {side.defenseStacks.armor} · Hull{" "}
          {side.defenseStacks.hull}
        </p>
      ) : null}
      <p className="mt-1 text-[11px]" style={{ color: CREAM.ink }}>
        Bulge: <b>{axes[bd.hi]} {side.shape[bd.hi]}%</b> · Dent: {axes[bd.lo]} {side.shape[bd.lo]}%
      </p>
    </div>
  );
}

export default function BattleReportMail({
  report,
  state,
  mailMessageId,
}: {
  report: MailBattleReport;
  /** The game state, when the host can give it (the Mailbox can):
   *  the battle door resolves the battle's read from it. Absent =
   *  no door (the face still reads whole). */
  state?: GameState;
  /** The mail message carrying this report — the back path's memory. */
  mailMessageId?: string;
}) {
  const hasShapes = reportHasShapes(report);
  // Axis labels ride the report: REAL axes (Kinetic/Beam/Pulse/
  // Explosive/Chorus) when the filing carried real damage-by-family
  // data, else the derived labels, named by what they are.
  const axes: readonly string[] =
    report.axisLabels ?? ["Power", "Numbers", "Stood", "Kills", "Hardware"];
  const mySide: "attacker" | "defender" = report.mySide ?? "attacker";
  const mine = mySide === "attacker" ? report.attacker : report.defender;
  const foe = mySide === "attacker" ? report.defender : report.attacker;
  /** The battle view's origin, when this report's battle door is
   *  open. The view stacks above the mail; Back clears this and the
   *  message stands open exactly as it was. Battle-built reports
   *  carry shapeSource; raid-wire reports (a raidId, no battle) do
   *  not, and stand no battle door. */
  const [battleOrigin, setBattleOrigin] = useState<BattleReportOrigin | null>(null);
  const isBattleReport = report.shapeSource != null;
  const [sel, setSel] = useState<{ side: "attacker" | "defender"; idx: number } | null>(null);
  const [condition, setCondition] = useState<BenchCondition>("fresh");
  const [heroDelta, setHeroDelta] = useState(0);
  const [shareState, setShareState] = useState<"idle" | "copied" | "failed">("idle");

  const selSquad: MailReportSquad | null = sel
    ? (sel.side === "attacker" ? report.attacker : report.defender).squads[sel.idx] ?? null
    : null;
  const selSideName = sel
    ? (sel.side === "attacker" ? report.attacker : report.defender).colonyName
    : null;

  const bench = useMemo(
    () => benchProjection(mine.colonyName, mine.shape, foe.colonyName, foe.shape, condition, heroDelta),
    [mine, foe, condition, heroDelta],
  );

  const doShare = () => {
    const text = shareTextForReport(report);
    if (!navigator.clipboard?.writeText) {
      setShareState("failed");
      return;
    }
    navigator.clipboard
      .writeText(text)
      .then(() => setShareState("copied"))
      .catch(() => setShareState("failed"));
  };

  return (
    <div
      data-testid="battle-report-mail"
      className="mt-2 rounded-md p-3"
      style={{ background: CREAM.paper, color: CREAM.ink, border: `1.5px solid ${CREAM.line}` }}
    >
      <p className="text-center text-[13px] font-bold tracking-wide">
        {report.zoneName}
        {report.winnerName ? ` — ${report.winnerName} held the ground` : " — standoff"}
      </p>
      <p className="text-center text-[11px] italic" style={{ color: CREAM.inkSoft }}>
        the report is the solution to the next fight. find the bulge. mind the dent.
      </p>

      {/* Side-by-side totals */}
      <div className="mt-3 grid grid-cols-2 gap-3">
        <SideTotals side={report.attacker} align="left" axes={axes} />
        <SideTotals side={report.defender} align="right" axes={axes} />
      </div>
      {report.lootLines?.length ? (
        <p className="mt-2 text-center text-[11px]" style={{ color: CREAM.inkSoft }}>
          Loot: {report.lootLines.join(" · ")}
        </p>
      ) : null}

      {hasShapes ? (
        <>
          <Pentagon mine={mine.shape} foe={foe.shape} mineLabel={mine.colonyName} foeLabel={foe.colonyName} labels={axes} />
          <p className="text-center text-[10px]" style={{ color: CREAM.inkSoft }}>
            solid: {mine.colonyName} · dashed: {foe.colonyName}
          </p>

          {/* Standing figures — tap for the drill-down */}
          {(["attacker", "defender"] as const).map((sideKey) => {
            const side = sideKey === "attacker" ? report.attacker : report.defender;
            if (!side.squads.length) return null;
            return (
              <div key={sideKey} className="mt-3">
                <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: CREAM.inkSoft }}>
                  {side.colonyName} — the line
                </p>
                <div className="mt-1 flex gap-1 overflow-x-auto pb-1">
                  {side.squads.map((sq, idx) => (
                    <StandingFigure
                      key={`${sideKey}-${sq.kind}-${idx}`}
                      squad={sq}
                      selected={sel?.side === sideKey && sel?.idx === idx}
                      onTap={() => setSel(sel?.side === sideKey && sel?.idx === idx ? null : { side: sideKey, idx })}
                    />
                  ))}
                </div>
              </div>
            );
          })}

          {selSquad ? (
            <div className="mt-2 p-2" style={{ background: CREAM.paperDeep, borderTop: `1.5px dashed ${CREAM.line}` }} data-testid="report-squad-drill">
              <p className="text-[12px] font-bold">
                {selSquad.name} — {selSideName}
              </p>
              <p className="text-[11px] leading-relaxed" style={{ color: CREAM.inkSoft }}>
                {selSquad.troops} troops · {selSquad.sharePct}% of the force
                {typeof selSquad.casualties === "number" ? ` · lost ${selSquad.casualties}` : ""}
                {selSquad.job ? (
                  <>
                    <br />
                    {selSquad.job}
                  </>
                ) : null}
                {selSquad.weaponKind ? (
                  <>
                    <br />
                    Weapon: {selSquad.weaponKind} · range {selSquad.rangeM} m · supply weight {selSquad.supplyWeight}
                  </>
                ) : null}
                <br />
                Matchup: across the field, {foe.colonyName} bulges on{" "}
                {axes[bulgeDent(foe.shape).hi]} at{" "}
                {foe.shape[bulgeDent(foe.shape).hi]}%.
              </p>
            </div>
          ) : null}
        </>
      ) : (
        <p className="mt-3 text-center text-[11px]" style={{ color: CREAM.inkSoft }}>
          This report was filed from a raid wire that carries losses and loot only — no troop
          counts or power were filed with it, so no pentagon is drawn.
        </p>
      )}

      {/* Coaching — owner only, never shared */}
      {report.coaching.length ? (
        <div className="mt-3" style={{ borderTop: `1.5px solid ${CREAM.line}` }}>
          <p className="mt-2 text-[11px] font-bold uppercase tracking-wide">Coaching — yours alone</p>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-[12px] leading-snug">
            {report.coaching.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* SHARE — facts only */}
      <div className="mt-3 flex items-center gap-2" style={{ borderTop: `1.5px solid ${CREAM.line}`, paddingTop: 8 }}>
        <button
          type="button"
          onClick={doShare}
          data-testid="report-share"
          className="px-3 py-1.5 text-[12px] font-bold"
          style={{ background: CREAM.ink, color: CREAM.paper, borderRadius: 3 }}
        >
          Share the facts
        </button>
        <span className="text-[11px]" style={{ color: CREAM.inkSoft }}>
          {shareState === "copied"
            ? "Copied — facts only, no coaching."
            : shareState === "failed"
              ? "Copy did not go through on this device."
              : "A shared copy carries the facts only. It never carries the coaching."}
        </span>
      </div>

      {/* THE BENCH — rehearsal only */}
      {hasShapes ? (
        <div className="mt-3 p-2" style={{ background: CREAM.paperDeep, border: `1.5px solid ${CREAM.line}` }} data-testid="report-bench">
          <p className="text-[12px] font-bold uppercase tracking-wide">
            The Bench — rehearsal, not the filed result
          </p>
          <p className="text-[11px] italic" style={{ color: CREAM.inkSoft }}>
            tweak it. step it. ask what one more hero level would have done.
          </p>
          {/* Condition — a notched slide-rule lever, not square chips */}
          <div className="mt-3">
            <p className="text-[11px] font-bold" style={{ color: CREAM.inkSoft }}>
              Kit condition — {mine.colonyName}
            </p>
            <div className="relative mt-4 h-2 rounded-full" style={{ background: CREAM.line }}>
              {BENCH_CONDITION_ORDER.map((c, i) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCondition(c)}
                  aria-pressed={condition === c}
                  data-testid={`bench-cond-${c}`}
                  className="absolute top-1/2 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-[13px]"
                  style={{
                    left: `${i * 50}%`,
                    background: condition === c ? CREAM.ink : CREAM.paper,
                    color: condition === c ? CREAM.paper : CREAM.ink,
                    border: `2px solid ${CREAM.ink}`,
                  }}
                >
                  {condition === c ? "●" : "○"}
                </button>
              ))}
            </div>
            <div className="mt-2 flex justify-between text-[10px] font-bold" style={{ color: CREAM.inkSoft }}>
              {BENCH_CONDITION_ORDER.map((c) => (
                <span key={c}>{BENCH_CONDITIONS[c].label}</span>
              ))}
            </div>
          </div>
          {/* Hero level — the round dial */}
          <div className="mt-3 flex items-center gap-3">
            <p className="text-[11px] font-bold" style={{ color: CREAM.inkSoft }}>
              Hero level
            </p>
            <button
              type="button"
              aria-label="Lower hero level"
              onClick={() => setHeroDelta((d) => Math.max(-3, d - 1))}
              className="flex h-10 w-10 items-center justify-center rounded-full text-lg font-bold"
              style={{ background: CREAM.ink, color: CREAM.paper }}
            >
              −
            </button>
            <span className="min-w-16 text-center text-[13px] font-bold">
              {heroDelta === 0 ? "As filed" : heroDelta > 0 ? `+${heroDelta} levels` : `${heroDelta} levels`}
            </span>
            <button
              type="button"
              aria-label="Raise hero level"
              onClick={() => setHeroDelta((d) => Math.min(3, d + 1))}
              className="flex h-10 w-10 items-center justify-center rounded-full text-lg font-bold"
              style={{ background: CREAM.ink, color: CREAM.paper }}
            >
              +
            </button>
          </div>
          <p className="mt-2 text-[12px] leading-snug" data-testid="bench-projection">
            {bench.line}
          </p>
          <p className="mt-1 text-[10px] font-bold uppercase tracking-wide" style={{ color: CREAM.foe }}>
            Rehearsal — not the filed result
          </p>
        </div>
      ) : null}

      {/* THE BATTLE DOOR (owner, Nov 29 2026): this report opens its
          battle in the battle design — the fight itself, read against
          these very lines. Back returns to this message. */}
      {isBattleReport && state ? (
        <div className="mt-3 border-t pt-2 text-center" style={{ borderColor: CREAM.line }}>
          <BattleReportDoor
            state={state}
            battleId={report.battleId}
            origin={{ surface: "mail", mailMessageId }}
            onOpen={setBattleOrigin}
            idPrefix="mail"
            tone="cream"
          />
        </div>
      ) : null}
      {battleOrigin && state ? (
        <BattleReportBattleView state={state} origin={battleOrigin} onBack={() => setBattleOrigin(null)} />
      ) : null}
    </div>
  );
}
