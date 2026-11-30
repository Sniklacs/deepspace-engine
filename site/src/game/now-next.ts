// NOW → NEXT — the shared shape of progression transparency (owner,
// Nov 5 2026: "put the attributes as what they are and what they can be
// on the next level… on every building, on everything").
//
// One row = one attribute, one fact per line (the owner's reading law):
// its value NOW, its value at the NEXT level, and the delta between
// them, spelled out. Rows are built ONLY from the systems' own
// definition tables (building-tiers.ts, armory.ts, oracles.ts, …) —
// this module holds no numbers of its own; it is the shape, the delta
// math, and the honesty rules (MAX means next = null; a flat row says
// so instead of dressing up a zero).
//
// Pure module: no state, no UI, no i18n catalogue access. Labels ride
// as (key, fallback) pairs in the house t(key, fallback) pattern, and
// the component (components/NowNext.tsx) renders them.

/** How a row's numbers print. `mult` values are multipliers (×0.9);
 *  `pct` values are already percentages (25 means 25%). */
export type NowNextFormat = "count" | "mult" | "pct" | "bool";

/** Which way is good for this attribute — it colors the delta, nothing
 *  else. `up`: higher is better. `down`: lower is better (times, costs
 *  in time). `cost`: the number is a price the house charges (the Lab's
 *  ember burn) — rising is a cost to weigh, never dressed as a gain. */
export type NowNextTone = "up" | "down" | "cost";

export interface NowNextRow {
  /** Catalogue key for the attribute's label. */
  labelKey: string;
  /** English fallback label (the house pattern). */
  label: string;
  format: NowNextFormat;
  /** The value at the current level. */
  now: number | boolean;
  /** The value at the next level — null when the ladder's top is
   *  reached (MAX). The component renders the MAX shape from this,
   *  never a fake next column. */
  next: number | boolean | null;
  tone: NowNextTone;
}

/** A ladder reading: the rows plus whether a next level exists. */
export interface NowNextReading {
  rows: NowNextRow[];
  maxed: boolean;
}

/** Pair values at two levels into rows. `defs` carries label + format +
 *  tone per attribute; `now`/`next` carry the values read from the
 *  system's own tables at the two levels (next = null at MAX). */
export function pairRows(
  defs: ReadonlyArray<{ labelKey: string; label: string; format: NowNextFormat; tone: NowNextTone }>,
  now: ReadonlyArray<number | boolean>,
  next: ReadonlyArray<number | boolean> | null,
): NowNextRow[] {
  return defs.map((d, i) => ({
    ...d,
    now: now[i],
    next: next ? next[i] : null,
  }));
}

/** The arithmetic delta of a numeric row (next − now). Null for bool
 *  rows and at MAX. */
export function numericDelta(row: NowNextRow): number | null {
  if (typeof row.now !== "number" || typeof row.next !== "number") return null;
  return row.next - row.now;
}

/** How the delta reads: a gain, a loss, flat, a rising cost, or a bool
 *  unlocking. Drives color only — the printed number is the same math
 *  either way. */
export type DeltaKind = "gain" | "loss" | "flat" | "cost" | "unlock" | "none";

export function deltaKind(row: NowNextRow): DeltaKind {
  if (row.next === null) return "none";
  if (row.format === "bool") {
    return row.now === false && row.next === true ? "unlock" : "flat";
  }
  const d = numericDelta(row);
  if (d === null || d === 0) return "flat";
  if (row.tone === "cost") return "cost";
  const better = row.tone === "down" ? d < 0 : d > 0;
  return better ? "gain" : "loss";
}

/** The delta's printed form, in the row's own grammar:
 *  count → "+450" / "−200"; pct → "+25%"; mult → the percentage the
 *  multiplier itself moves ("−10%" for ×1 → ×0.9) because a raw
 *  "−0.1" tells a reader nothing; bool → handled by the component
 *  (an unlock reads as a word, not a number). "" when flat/none —
 *  the component prints its own flat mark. */
export function deltaText(row: NowNextRow): string {
  const kind = deltaKind(row);
  if (kind === "flat" || kind === "none" || kind === "unlock") return "";
  const now = row.now as number;
  const next = row.next as number;
  if (row.format === "mult") {
    if (now === 0) return "";
    const pct = Math.round((next / now - 1) * 100);
    if (pct === 0) return "";
    return `${pct > 0 ? "+" : "−"}${Math.abs(pct)}%`;
  }
  const d = next - now;
  const sign = d > 0 ? "+" : "−";
  const abs = Math.abs(d);
  const body = row.format === "pct" ? `${abs}%` : `${abs}`;
  return `${sign}${body}`;
}

/** A value's printed form (before locale grouping, which the component
 *  applies to counts): mult → "×0.9", pct → "25%", bool → "✓"/"—". */
export function valueText(row: NowNextRow, v: number | boolean): string {
  if (row.format === "bool") return v === true ? "✓" : "—";
  const n = v as number;
  if (row.format === "mult") return `×${n}`;
  if (row.format === "pct") return `${n}%`;
  return `${n}`;
}
