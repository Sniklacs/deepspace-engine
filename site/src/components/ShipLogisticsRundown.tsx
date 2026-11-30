// ============================================================================
// THE LOGISTICS RUNDOWN — the surface the Logistics station opens
// (owner, Nov 26 2026 ~15:44 EST): "Logistics gave me a rundown of
// all the red targets on the field — who's who's what. I want to
// paint these targets down."
//
// Every red target in the ship's awareness stands here — who he is,
// his class, his distance and bearing — and the commander paints
// him down (or lifts the paint) row by row. The judgment lives in
// game/ship-fire-control.ts (rundownOf / paintShipTarget, on
// target-paint.ts's own constants); this surface only renders the
// rows it is handed and speaks the verbs it is given. A painted man
// wears the battle board's own mark: the red diamond
// (BattleScene — rgba(248,113,113), a rotated square), same dialect.
// ============================================================================

import { useT } from "./i18n/I18n";
import type { RundownRow } from "../game/ship-fire-control";

/** The battle board's painted mark, as a standing glyph. */
export function PaintDiamond({ size = 9 }: { size?: number }) {
  return (
    <span
      aria-hidden
      className="inline-block shrink-0 border-[1.5px]"
      style={{
        width: size,
        height: size,
        transform: "rotate(45deg)",
        borderColor: "rgba(248,113,113,0.9)",
        background: "rgba(248,113,113,0.25)",
      }}
    />
  );
}

export function ShipLogisticsRundown({
  rows,
  onPaint,
  onUnpaint,
  onClose,
}: {
  rows: RundownRow[];
  onPaint: (row: RundownRow) => void;
  onUnpaint: (row: RundownRow) => void;
  onClose: () => void;
}) {
  const t = useT();
  return (
    <div
      data-testid="shipfc-rundown"
      className="pointer-events-auto w-[300px] max-w-[86vw] rounded-xl border border-cyan-200/50 bg-slate-950/92 shadow-2xl backdrop-blur-sm"
    >
      <div className="flex items-center justify-between gap-2 border-b border-cyan-200/25 px-3 py-2">
        <div className="text-[12px] font-black uppercase tracking-widest text-cyan-100">
          🧭 {t("shipfc.rundown.title", "Logistics — target rundown")}
        </div>
        <button
          type="button"
          data-testid="shipfc-rundown-close"
          onClick={onClose}
          className="rounded-md border border-cyan-200/40 px-2 py-0.5 text-[11px] font-bold text-cyan-100"
        >
          {t("shipfc.close", "Close")}
        </button>
      </div>
      <div className="max-h-[46vh] overflow-y-auto px-2 py-2">
        {rows.length === 0 ? (
          <p className="px-1 py-2 text-[12px] font-semibold text-slate-300">
            {t("shipfc.rundown.empty", "No red targets in the ship's awareness.")}
          </p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {rows.map((row) => (
              <li
                key={row.contact.id}
                data-testid={`shipfc-row-${row.contact.id}`}
                className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/55 px-2 py-1.5"
              >
                <span className="flex w-[14px] items-center justify-center">
                  {row.painted ? <PaintDiamond /> : null}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] font-bold text-red-100">
                    {row.contact.name}
                    <span className="font-semibold text-slate-300"> · {row.contact.kind}</span>
                  </span>
                  <span className="block text-[11px] font-semibold text-slate-400">
                    {Math.round(row.distM)} m · {String(Math.round(row.bearingDeg)).padStart(3, "0")}°
                    {row.painted
                      ? ` · ${t("shipfc.painted", "Painted")} ${Math.max(1, Math.ceil(row.paintLeftMs / 1000))}s`
                      : ""}
                  </span>
                </span>
                {row.painted ? (
                  <button
                    type="button"
                    data-testid={`shipfc-unpaint-${row.contact.id}`}
                    onClick={() => onUnpaint(row)}
                    className="rounded-md border border-slate-300/40 px-2 py-1 text-[11px] font-black tracking-wide text-slate-100"
                  >
                    {t("shipfc.unpaint", "Unpaint")}
                  </button>
                ) : (
                  <button
                    type="button"
                    data-testid={`shipfc-paint-${row.contact.id}`}
                    onClick={() => onPaint(row)}
                    className="rounded-md border border-red-300/60 bg-red-950/80 px-2 py-1 text-[11px] font-black tracking-wide text-red-50"
                  >
                    {t("shipfc.paint", "Paint")}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="border-t border-cyan-200/25 px-3 py-1.5 text-[11px] font-semibold text-slate-400">
        {t("shipfc.rundown.foot", "Painted targets stand as the Gunner's priority list.")}
      </p>
    </div>
  );
}
