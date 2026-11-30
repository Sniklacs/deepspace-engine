// ============================================================================
// DIPLOMACY PANEL — the stance book's own section, standing on the
// Alliance module page (owner doctrine, Nov 8 2026; built Nov 9 2026).
//
// What stands here:
//   · THE DIPLOMAT — one of your heroes, appointed to diplomatic
//     relations. No diplomat, no stances: the refusal names it.
//   · THE CONTROLS, IN LEADER PERMISSIONS' SHAPE — the buttons stand
//     for everyone (the Button Law); without the diplomacy permission
//     the section says so in plain words and the server refuses the
//     same way. Leaders/officers hold the permission by right; the
//     leader grants it to a member from the alliance permissions.
//   · COMMANDERS YOU KNOW, WORLD BY WORLD — the same counterpart can
//     stand NEUTRAL here, ALIGNED on a second world, ENEMY on a
//     third. Three stance buttons per commander per world; the
//     standing stance wears its colour (blue / purple / red — THE
//     COLOR LAW, the same colours the radar paints).
//   · THE BOOK — every written stance, with its world and its date.
//
// All truth is server-held (game/diplomacy.ts): this panel renders
// the shipped state and sends the one verb. It invents nothing.
// ============================================================================

import { useMemo, useState } from "react";
import type { GameState } from "../game/types";
import { diplomacyVerbFn, type GameResult } from "../game/api";
import {
  diplomacyAuthority,
  diplomatOf,
  explicitStance,
  sharesAlliance,
  stanceRows,
  stanceToward,
  DIPLOMACY_STANCES,
  type DiplomacyStance,
} from "../game/diplomacy";
import { KNOWN_SERVERS } from "../game/servers";
import { WORLD_CONFIG_PUBLIC } from "../game/world-config";
import { useT } from "./i18n/I18n";

type Act = (fn: () => Promise<GameResult>, label: string) => void;

const STANCE_CHIP: Record<DiplomacyStance, string> = {
  neutral: "border-sky-400/40 bg-sky-400/10 text-sky-200",
  aligned: "border-purple-400/40 bg-purple-400/10 text-purple-200",
  enemy: "border-rose-400/40 bg-rose-400/10 text-rose-200",
};

const WORLD_NAME: Record<string, string> = Object.fromEntries(KNOWN_SERVERS.map((s) => [s.id, s.name]));

interface Counterpart {
  worldId: string;
  colonyId: string;
  name: string;
}

export default function DiplomacyPanel({
  state,
  token,
  onAction,
}: {
  state: GameState;
  token?: string;
  onAction: Act;
}) {
  const t = useT();
  const me = state.gameId ?? "";
  const auth = useMemo(() => diplomacyAuthority(state), [state]);
  const diplomat = useMemo(() => diplomatOf(state), [state]);
  const rows = useMemo(() => stanceRows(state), [state]);
  const [worldFilter, setWorldFilter] = useState<string>(WORLD_CONFIG_PUBLIC.worldId);

  /** Every commander this colony knows, per world: the world map's
   *  known colonies (a sub colony answers for its claimer — the pact
   *  is with the commander) + the war band's own roster on this
   *  world. Deduped by (world, colony). */
  const counterparts = useMemo<Counterpart[]>(() => {
    const out = new Map<string, Counterpart>();
    const put = (worldId: string, colonyId: string, name: string) => {
      if (!colonyId || colonyId === me || colonyId === "chorus") return;
      const key = `${worldId}:${colonyId}`;
      if (!out.has(key)) out.set(key, { worldId, colonyId, name });
    };
    for (const c of Object.values(state.worldMap?.known ?? {})) {
      if (c.status === "active") put(c.serverId, c.id, c.ownerName);
      else if (c.status === "sub_colony" && c.subClaim?.claimedBy) {
        put(c.serverId, c.subClaim.claimedBy, c.subClaim.claimedByName ?? c.ownerName);
      }
    }
    const band = state.alliances ? Object.values(state.alliances).find((a) => a.members.some((m) => m.colonyId === me)) : undefined;
    for (const m of band?.members ?? []) put(WORLD_CONFIG_PUBLIC.worldId, m.colonyId, m.colonyName);
    return [...out.values()].sort(
      (a, b) => a.worldId.localeCompare(b.worldId) || a.name.localeCompare(b.name),
    );
  }, [state, me]);

  const worldsInPlay = useMemo(() => {
    const seen = new Set<string>([WORLD_CONFIG_PUBLIC.worldId]);
    for (const c of counterparts) seen.add(c.worldId);
    for (const r of rows) seen.add(r.worldId);
    return KNOWN_SERVERS.map((s) => s.id).filter((id) => seen.has(id));
  }, [counterparts, rows]);

  const shown = counterparts.filter((c) => c.worldId === worldFilter);
  const shownRows = rows.filter((r) => r.worldId === worldFilter);

  const stanceWord = (s: DiplomacyStance): string =>
    s === "aligned" ? t("diplo.stance.aligned", "ALIGNED — pact")
    : s === "enemy" ? t("diplo.stance.enemy", "ENEMY — war")
    : t("diplo.stance.neutral", "NEUTRAL");

  const act = (fn: () => Promise<GameResult>, label: string) => {
    if (token) onAction(fn, label);
  };

  return (
    <section data-testid="diplomacy-panel" className="rounded-2xl border border-line bg-surf-1 p-4">
      <h3 className="text-base font-bold text-text-1">🕊️ {t("diplo.title", "Diplomacy")}</h3>
      <p className="mt-0.5 text-[12px] text-text-3">{t("diplo.sub", "Pacts and war status — set world by world, conducted by your diplomat.")}</p>

      {!auth.can && (
        <p className="mt-3 rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-[12px] text-amber-200">
          {t("diplo.noAuthority", "Diplomacy in your alliance is leader's work — you don't hold the diplomacy permission. Your leader grants it from the alliance permissions.")}
        </p>
      )}

      {/* THE DIPLOMAT */}
      <div className="mt-4">
        <h4 className="text-[11px] font-semibold uppercase tracking-wide text-text-3">{t("diplo.diplomat", "Your diplomat")}</h4>
        {diplomat ? (
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-purple-400/40 bg-purple-400/10 px-2.5 py-1 text-[12px] font-semibold text-purple-200">
              {t("diplo.diplomatIs", "{name} conducts your relations.", { name: diplomat.name })}
            </span>
            {auth.can && (
              <button
                type="button"
                data-testid="diplomacy-stand-down"
                onClick={() => act(() => diplomacyVerbFn({ data: { token: token!, verb: "clear" } }), "diplomacy")}
                className="rounded-lg border border-line px-2 py-1 text-[11px] text-text-2 hover:bg-white/5"
              >
                {t("diplo.standDown", "Stand down")}
              </button>
            )}
          </div>
        ) : (
          <>
            <p className="mt-1.5 text-[12px] text-text-2">
              {t("diplo.noDiplomat", "No diplomat stands appointed. Appoint one of your heroes — relations are conducted by a named hero, not by a menu.")}
            </p>
            {auth.can && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(state.leaders ?? [])
                  .filter((l) => l.status === "active")
                  .map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      data-testid={`diplomacy-appoint-${l.id}`}
                      onClick={() => act(() => diplomacyVerbFn({ data: { token: token!, verb: "appoint", heroId: l.id } }), "diplomacy")}
                      className="rounded-lg border border-purple-400/40 bg-purple-400/10 px-2 py-1 text-[11px] font-semibold text-purple-200 hover:bg-purple-400/20"
                    >
                      {t("diplo.appoint", "Appoint as diplomat")}: {l.name}
                    </button>
                  ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* WORLD PICKER — stances are per world, so the book opens per world. */}
      <div className="mt-4 flex flex-wrap gap-1.5">
        {worldsInPlay.map((w) => (
          <button
            key={w}
            type="button"
            data-testid={`diplomacy-world-${w}`}
            onClick={() => setWorldFilter(w)}
            className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
              worldFilter === w ? "border-cyan-300/60 bg-cyan-300/15 text-cyan-100" : "border-line text-text-3 hover:bg-white/5"
            }`}
          >
            {WORLD_NAME[w] ?? w}
            {w === WORLD_CONFIG_PUBLIC.worldId ? ` · ${t("diplo.thisWorld", "this world")}` : ""}
          </button>
        ))}
      </div>

      {/* COMMANDERS ON THE OPEN WORLD */}
      <div className="mt-4">
        <h4 className="text-[11px] font-semibold uppercase tracking-wide text-text-3">{t("diplo.counterparts", "Commanders you know")}</h4>
        {shown.length === 0 ? (
          <p className="mt-1.5 text-[12px] text-text-3">
            {t("diplo.counterpartsEmpty", "No other colonies stand on your map yet. Scout the worlds — known commanders will stand here, world by world.")}
          </p>
        ) : (
          <ul className="mt-2 space-y-2">
            {shown.map((c) => {
              const eff = stanceToward(state, c.worldId, c.colonyId);
              const written = explicitStance(state, c.worldId, c.colonyId);
              const viaBand = written === null && eff === "aligned" && sharesAlliance(state, c.colonyId);
              return (
                <li key={`${c.worldId}:${c.colonyId}`} className="rounded-xl border border-line bg-surf-2 px-3 py-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[13px] font-semibold text-text-1">{c.name}</span>
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${STANCE_CHIP[eff]}`}>{stanceWord(eff)}</span>
                    {viaBand && <span className="text-[10px] italic text-text-3">{t("diplo.viaBand", "aligned by your war band")}</span>}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {DIPLOMACY_STANCES.map((s) => (
                      <button
                        key={s}
                        type="button"
                        data-testid={`diplomacy-set-${c.worldId}-${c.colonyId}-${s}`}
                        disabled={!auth.can}
                        onClick={() =>
                          act(
                            () =>
                              diplomacyVerbFn({
                                data: { token: token!, verb: "set", worldId: c.worldId, colonyId: c.colonyId, colonyName: c.name, stance: s },
                              }),
                            "diplomacy",
                          )
                        }
                        className={`rounded-lg border px-2 py-1 text-[11px] font-semibold ${
                          written === s ? STANCE_CHIP[s] : "border-line text-text-2 hover:bg-white/5"
                        } disabled:opacity-50`}
                      >
                        {stanceWord(s)}
                      </button>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {auth.can && !diplomat && shown.length > 0 && (
          <p className="mt-2 text-[11px] text-amber-200/80">
            {t("diplo.needDiplomat", "Appoint a diplomat first — no stance can be written until a hero conducts your relations.")}
          </p>
        )}
      </div>

      {/* THE BOOK — everything written, on the open world. */}
      <div className="mt-4">
        <h4 className="text-[11px] font-semibold uppercase tracking-wide text-text-3">{t("diplo.book", "The stance book")}</h4>
        {shownRows.length === 0 ? (
          <p className="mt-1.5 text-[12px] text-text-3">
            {t("diplo.bookEmpty", "Nothing written. Every commander is a neutral stranger until you write otherwise.")}
          </p>
        ) : (
          <ul className="mt-2 space-y-1">
            {shownRows.map((r) => (
              <li key={`${r.worldId}:${r.colonyId}`} className="flex flex-wrap items-center gap-2 text-[12px] text-text-2">
                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${STANCE_CHIP[r.stance]}`}>{stanceWord(r.stance)}</span>
                <span className="font-semibold text-text-1">{r.name}</span>
                <span className="text-text-3">
                  {t("diplo.worldLabel", "on {world}", { world: WORLD_NAME[r.worldId] ?? r.worldId })} · {new Date(r.setAt).toLocaleDateString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
