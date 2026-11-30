// MatsStoreRow — the Territory materials row of the Cradle sheet, as a
// STACK (owner 2026-10-24, from his own walk of the stash): the row shows
// the one aggregate figure every store row shows, and tapping it unfolds
// the sub-stack UNDER the row — every race's material with its own held
// count — so the player can see what they have actually collected, and how
// much of each. Not a new page and not a category system ("I don't mean
// compartmentalizing"): the row expands in place, and folds shut on the
// next tap.
//
// The pattern follows the house expand/collapse (StackedShips): a real
// <button> carrying aria-expanded, a ▸/▾ glyph, and the unfolded body in a
// border-t block inside the same card. The toggle target is the whole row
// face at the 44px tap floor; the ⓘ explanation door stays a sibling
// button beside it and keeps its own tap.
//
// Truth rule: the folded figure and the unfolded parts come from ONE
// derivation (game/material-sheet territoryMaterialTotal/Rows over
// resources.mats), so the total on the face is always the sum of the
// parts beneath it. A race never collected reads an honest 0.
import { useId, useState } from "react";
import type { ReactNode } from "react";
import { Icon } from "../icons";
import { Bdi } from "../ui/Bdi";
import { useT } from "../i18n/I18n";
import { raceText } from "../../game/races";
import { territoryMaterialRows, territoryMaterialTotal } from "../../game/material-sheet";
import type { RaceId } from "../../game/types";

export default function MatsStoreRow({
  label,
  sub,
  mats,
  info,
  defaultOpen = false,
}: {
  label: string;
  /** a line, not a string (same contract as the sheet's StoreRow) */
  sub: ReactNode;
  /** per-race territory material counts — the same record the aggregate reads */
  mats: Partial<Record<RaceId, number>> | null | undefined;
  /** the ⓘ explanation-box door, kept as its own tap beside the toggle */
  info?: ReactNode;
  defaultOpen?: boolean;
}) {
  const t = useT();
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();
  const rows = territoryMaterialRows(mats);
  const total = territoryMaterialTotal(mats);
  return (
    <li className="rounded-xl border border-line bg-surf-3/60" data-testid="cradle-mats-row">
      <div className="flex min-h-tap items-center gap-3 px-3 py-2">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((v) => !v)}
          data-testid="cradle-mats-toggle"
          className="flex min-h-tap min-w-0 flex-1 items-center gap-3 text-left"
        >
          <Icon name="globe" size={16} className="shrink-0 text-ember-soft" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-semibold text-text-1">{label}</span>
            <span className="block text-[11px] leading-tight text-text-3">{sub}</span>
          </span>
          <b className="shrink-0 text-sm text-text-1">
            <Bdi dir="ltr" className="num">{total.toLocaleString()}</Bdi>
          </b>
          <span aria-hidden="true" className="shrink-0 text-sm text-text-3">
            {open ? "▾" : "▸"}
          </span>
        </button>
        {info}
      </div>
      {open && (
        <ul
          id={panelId}
          data-testid="cradle-mats-breakdown"
          className="space-y-1 border-t border-line px-3 py-2"
        >
          {rows.map(({ race, count }) => (
            <li
              key={race.id}
              data-testid={`cradle-mats-${race.id}`}
              className="flex items-center justify-between gap-3 py-0.5 text-[12px]"
            >
              <span className={count > 0 ? "text-text-2" : "text-text-3"}>
                {raceText(t, race, "name", race.name)}
              </span>
              <b className={count > 0 ? "text-text-1" : "text-text-3"}>
                <Bdi dir="ltr" className="num">{count.toLocaleString()}</Bdi>
              </b>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
