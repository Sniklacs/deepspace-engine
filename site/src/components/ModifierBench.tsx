// ============================================================================
// THE MODIFIER BENCH (Nov 21 2026, game/modifiers.ts) — where a colony
// keeps its modifier PARTS and fits them on their things. The bench
// stands in the Loadout desk (the Armory's fitting room). Extractors
// are NOT fitted here: a machine is fitted standing at the machine —
// her own bench on the site ground does it, from the same hold.
//
// The ledger shape (Hans is dyslexic — short lines, one fact each):
//   CARGO — the loose parts, each with its line in plain words.
//   Each thing — its fitted line, or the bare word; the parts that
//   fit it, each with its own FIT button standing (Button Law).
// ============================================================================

import type { GameState } from "../game/types";
import {
  looseParts,
  modifierDef,
  partFittedOn,
  type ModifierHostKind,
  type ModifierPart,
} from "../game/modifiers";
import { SQUAD_VECTORS, squadOf, sanitizeSquadBook } from "../game/war/squads";
import { useT } from "./i18n/I18n";

interface Props {
  state: GameState;
  busy: boolean;
  onFit: (partId: string, hostKind: ModifierHostKind, hostRef: string) => void;
  onUnfit: (hostKind: ModifierHostKind, hostRef: string) => void;
}

interface HostRow {
  kind: ModifierHostKind;
  ref: string;
  label: string;
}

/** A part fits a host when EVERY line on it belongs on that host kind
 *  (the same judge the server verb runs). */
function partFitsHost(part: ModifierPart, kind: ModifierHostKind): boolean {
  return part.lines.every((id) => modifierDef(id)?.hosts.includes(kind) ?? false);
}

function partLabel(part: ModifierPart): string {
  return part.lines.map((id) => modifierDef(id)?.name ?? id).join(" + ");
}

export default function ModifierBench({ state, busy, onFit, onUnfit }: Props) {
  const t = useT();
  const loose = looseParts(state);
  const book = sanitizeSquadBook(state.squads);
  const ships = (state.worldMap?.shipyard?.ships ?? []).filter(
    (s) => s.status === "ready" || s.status === "deployed" || s.status === "reserved",
  );

  const hosts: HostRow[] = [
    { kind: "gun", ref: "hero-gun", label: t("modbench.gun") },
    ...SQUAD_VECTORS.map((vector) => {
      const sq = squadOf(book, vector);
      return {
        kind: "squad" as const,
        ref: vector,
        label: sq.name.trim() ? sq.name.trim() : t("modbench.squadNamed", { vector }),
      };
    }),
    { kind: "vehicle", ref: "buggy", label: t("modbench.buggy") },
    { kind: "vehicle", ref: "ship", label: t("modbench.shipMachine") },
    { kind: "ship", ref: "command", label: t("modbench.shipHull") },
    ...ships.map((s) => ({
      kind: "ship" as const,
      ref: s.id,
      label: `${s.name} (${s.class})`,
    })),
  ];

  return (
    <section className="mt-6" data-testid="modifier-bench">
      <h3 className="text-sm font-semibold tracking-wide text-text-1">{t("modbench.title")}</h3>
      <p className="mt-0.5 text-[12px] text-text-3">{t("modbench.intro")}</p>

      {/* CARGO — the loose parts. Loose = lootable; fitted = safe. */}
      <div className="mt-2 rounded-lg border border-line bg-surf-0 px-2 py-2">
        <p className="text-[12px] font-semibold text-text-1">{t("modbench.cargo")}</p>
        {loose.length === 0 ? (
          <p className="mt-0.5 text-[12px] text-text-3" data-testid="modifier-bench-empty">
            {t("modbench.empty")}
          </p>
        ) : (
          <ul className="mt-1 space-y-1.5">
            {loose.map((part) => (
              <li key={part.id} className="text-[12px] text-text-2" data-testid={`modifier-part-${part.id}`}>
                <span className="font-semibold text-text-1">{partLabel(part)}</span>
                {part.lines.map((id) => {
                  const def = modifierDef(id);
                  return def ? (
                    <span key={id} className="block ps-2 text-text-3">{def.line}</span>
                  ) : null;
                })}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-1 text-[11px] text-text-3">{t("modbench.cargoNote")}</p>
      </div>

      {/* THE THINGS — one row each: its line, or the bare word. */}
      <ul className="mt-2 space-y-2">
        {hosts.map((host) => {
          const fitted = partFittedOn(state, host);
          const candidates = loose.filter((p) => partFitsHost(p, host.kind));
          return (
            <li
              key={`${host.kind}:${host.ref}`}
              className="rounded-lg border border-line bg-surf-0 px-2 py-2"
              data-testid={`modifier-host-${host.kind}-${host.ref}`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[12px] font-semibold text-text-1">{host.label}</span>
                {fitted && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onUnfit(host.kind, host.ref)}
                    className="min-h-[36px] rounded-md border border-line px-2 text-[11px] text-text-2"
                    data-testid={`modifier-unfit-${host.kind}-${host.ref}`}
                  >
                    {t("modbench.unfit")}
                  </button>
                )}
              </div>
              {fitted ? (
                <div className="mt-0.5 text-[12px] text-text-2">
                  <span className="font-semibold text-text-1">{partLabel(fitted)}</span>
                  {fitted.lines.map((id) => {
                    const def = modifierDef(id);
                    return def ? (
                      <span key={id} className="block ps-2 text-text-3">{def.line}</span>
                    ) : null;
                  })}
                </div>
              ) : (
                <p className="mt-0.5 text-[12px] text-text-3">{t("modbench.noLine")}</p>
              )}
              {!fitted && candidates.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {candidates.map((part) => (
                    <button
                      key={part.id}
                      type="button"
                      disabled={busy}
                      onClick={() => onFit(part.id, host.kind, host.ref)}
                      className="min-h-[36px] rounded-md border border-orange-300/50 px-2 text-[11px] text-orange-100"
                      data-testid={`modifier-fit-${part.id}-${host.kind}-${host.ref}`}
                    >
                      {t("modbench.fit")}: {partLabel(part)}
                    </button>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
