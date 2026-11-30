// NOW → NEXT TABLE — the shared progression-transparency presentation
// (owner, Nov 5 2026: attributes as what they are and what they can be
// on the next level, before the player commits anything).
//
// One row per attribute, one fact per line: NOW | NEXT | Δ, side by
// side so the change reads at a glance without comparing prose. The
// rows come from game/now-next.ts readers over the systems' own
// definition tables — this component holds no numbers. At a ladder's
// top the NEXT column disappears and a plain MAX stands in its place:
// the final attributes still show, and there is no fake next.
import { deltaKind, deltaText, valueText, type NowNextRow } from "../game/now-next";
import { formatNumber } from "../game/i18n/format";
import { useLang, useT } from "./i18n/I18n";

type T = ReturnType<typeof useT>;

function cellValue(row: NowNextRow, v: number | boolean, lang: string): string {
  if (row.format === "count" && typeof v === "number") return formatNumber(lang, v);
  return valueText(row, v);
}

function DeltaCell({ row, t }: { row: NowNextRow; t: T }) {
  const kind = deltaKind(row);
  if (kind === "none") return <span className="text-zinc-500">—</span>;
  if (kind === "flat") return <span className="text-zinc-500">—</span>;
  if (kind === "unlock") {
    return <span className="font-bold text-amber-200">{t("nownext.new", "New")}</span>;
  }
  const cls =
    kind === "gain" ? "font-bold text-emerald-300" : kind === "loss" ? "font-bold text-rose-300" : "font-bold text-amber-300";
  return <span className={cls}>{deltaText(row)}</span>;
}

export function NowNextTable({ rows, maxed, testId }: { rows: NowNextRow[]; maxed: boolean; testId?: string }) {
  const t = useT();
  const lang = useLang();
  return (
    <div className="mt-2" data-testid={testId ?? "nownext-table"}>
      {maxed && (
        <div className="mb-1 flex justify-end">
          <span className="rounded bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-200">
            {t("nownext.max", "MAX")}
          </span>
        </div>
      )}
      <div className="overflow-hidden rounded-lg border border-white/10">
        <table className="w-full text-[11px]">
          <thead>
            <tr className="bg-white/5 text-left text-zinc-400">
              <th className="px-2 py-1 font-semibold" />
              <th className="px-2 py-1 text-right font-semibold">{t("tiers.now", "Now")}</th>
              {!maxed && <th className="px-2 py-1 text-right font-semibold">{t("nownext.next", "Next")}</th>}
              {!maxed && <th className="px-2 py-1 text-right font-semibold">Δ</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.labelKey} className="border-t border-white/5 text-zinc-300" data-attr={row.labelKey}>
                <td className="px-2 py-1 font-semibold text-zinc-200">{t(row.labelKey, row.label)}</td>
                <td className="px-2 py-1 text-right tabular-nums">{cellValue(row, row.now, lang)}</td>
                {!maxed && (
                  <td className="px-2 py-1 text-right tabular-nums text-amber-100">
                    {row.next !== null ? cellValue(row, row.next, lang) : "—"}
                  </td>
                )}
                {!maxed && (
                  <td className="px-2 py-1 text-right tabular-nums">
                    <DeltaCell row={row} t={t} />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
