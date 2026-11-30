// FOUNDING PLACEMENT — the new colony's free first choice of ground
// (Wave 5 wiring, Nov 9 2026: the server verb placeHomeColonyFn has
// stood since Wave 5; this screen is its founding-flow door).
//
// THE LAW IT SERVES (Q1 — Hans, Nov 8 2026): NO walls, NO borders,
// FREE ROAM. A founding player picks a section on the grid; the only
// refusal is ground another colony already holds. Standing inside a
// stranger's Trebuchet reach is LEGAL — the read warns in words, it
// never walls. The founding floor leads with full-clearance ground
// (≥ 3 miles from any stranger's Trebuchet), free, inside the
// founding window.
//
// THE WINDOW (owner ruling, Nov 10 2026): the free founding placement
// stands for 7 DAYS from founding, and the first relocation inside
// 48 hours is free — this screen SPEAKS both, with the time left.
//
// PART A FIXES (owner's device report, Nov 10 2026 — "the founding a
// hive situation… getting in contact with others around you? That's
// not working on that screen"):
//  1. THE WORLD READ: this screen was born reading only the founder's
//     own map — a fresh founder knows nobody, so held ground read
//     empty (and the server then refused blessed picks) and the
//     others around you did not exist here at all. The screen now
//     fetches the server's founding read (foundingNeighboursFn — the
//     census truth the judge rules against) and falls back to the
//     local map only while it flies or if it fails.
//  2. THE OTHERS AROUND YOU: a neighbours panel stands on the screen
//     — the colonies nearest your ground, named, with the wrapped
//     distance, and a Message door (the game's own chat thread) on
//     every row.
//  3. THE DOOR back to this screen is fixed in play.tsx (the step
//     derives from the colony's truth now, not a session flag alone).
// THE WORLD WRAPS (Nov 10 2026): the grid window wraps around the
// world — a founder near the seam sees the other side's sections.
import { useEffect, useMemo, useState } from "react";
import type { GameState } from "../game/types";
import { foundingNeighboursFn, placeHomeColonyFn } from "../game/api";
import {
  DEFAULT_WORLD_SIZE,
  freeGroundNear,
  hasTrebuchetClearance,
  occupancyBySection,
  sectionCentre,
  sectionDistanceM,
  sectionId,
  wrapSection,
  type PlacedColony,
  type SectionRef,
} from "../game/world-grid";
import {
  FOUNDING_GRACE_MS,
  firstMoveFreeUntil,
  formatHiveDuration,
  foundingPlacementAvailable,
  homeSectionOf,
  placedColoniesForState,
  validateFoundingPlacement,
} from "../game/hive-relocation";
import { useT } from "./i18n/I18n";

interface FoundingNeighbour {
  id: string;
  ownerName: string;
  section: SectionRef;
  distanceM: number;
  allied: boolean;
}

const WINDOW_R = 5; // 11 × 11 sections around the centre
const PAN = 5;

export default function FoundingPlacement({
  state,
  now,
  token,
  onDone,
  onMessage,
}: {
  state: GameState;
  now: number;
  token: string;
  /** placed = the section id the colony now stands on; null = the
   *  player settled on the surveyed ground (no placement made). */
  onDone: (placed: string | null) => void;
  /** The comms door the game already has: open a chat thread with
   *  the named colony. Wired by the host (play.tsx) to the chat
   *  store's startThread + openChat. Absent = the door still stands
   *  and names where it opens (the shell's chat) — never dead. */
  onMessage?: (colonyName: string) => void;
}) {
  const t = useT();
  const size = DEFAULT_WORLD_SIZE;
  const home = useMemo(() => homeSectionOf(state, size), [state, size]);
  const localColonies = useMemo(() => placedColoniesForState(state, size), [state, size]);
  // THE WORLD READ (Part A fix 1): the server's census truth, fetched
  // on mount. Until it lands (or if it fails) the local map read
  // stands in — the screen never waits blind.
  const [serverRead, setServerRead] = useState<{
    colonies: PlacedColony[];
    neighbours: FoundingNeighbour[];
  } | null>(null);
  useEffect(() => {
    let live = true;
    foundingNeighboursFn({ data: { token } })
      .then((res) => {
        if (!live || !res?.ok) return;
        const v = (res as { value?: unknown }).value as
          | { colonies?: PlacedColony[]; neighbours?: FoundingNeighbour[] }
          | undefined;
        if (v && Array.isArray(v.colonies)) {
          setServerRead({ colonies: v.colonies, neighbours: v.neighbours ?? [] });
        }
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [token]);
  const colonies = serverRead?.colonies ?? localColonies;
  const neighbours: FoundingNeighbour[] = useMemo(() => {
    if (serverRead) return serverRead.neighbours;
    // Local fallback: the founder's own map, same shape, same sort.
    return localColonies
      .filter((c) => !c.own)
      .map((c) => ({
        id: c.id,
        ownerName: c.ownerName,
        section: c.section,
        distanceM: Math.round(sectionDistanceM(home, c.section)),
        allied: c.allied === true,
      }))
      .sort((a, b) => a.distanceM - b.distanceM)
      .slice(0, 12);
  }, [serverRead, localColonies, home]);
  // THE WINDOW, spoken plainly (Part B): how long the free placement
  // stands, and the free first move's own deadline.
  const graceLeftMs = Math.max(0, (state.createdAt ?? 0) + FOUNDING_GRACE_MS - now);
  const firstMoveUntil = firstMoveFreeUntil(state);
  const firstMoveLeftMs = firstMoveUntil !== null ? Math.max(0, firstMoveUntil - now) : null;
  const occupancy = useMemo(() => occupancyBySection(colonies), [colonies]);
  const freeGround = useMemo(
    () => freeGroundNear(size, colonies, home, 6),
    [size, colonies, home],
  );
  const [center, setCenter] = useState<SectionRef>(home);
  const [candidate, setCandidate] = useState<SectionRef>(home);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [msgNote, setMsgNote] = useState<string | null>(null);

  const candidateCentre = sectionCentre(candidate, size);
  const verdict = useMemo(
    () => validateFoundingPlacement(state, candidateCentre, now),
    // candidateCentre is derived from candidate; depend on candidate
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state, candidate, now],
  );
  const holder = occupancy.get(sectionId(candidate)) ?? null;
  const holderIsMe = !!holder && holder.id === (state.gameId ?? "");
  const candidateClear = hasTrebuchetClearance(colonies, candidate);

  // THE WRAP (Nov 10 2026): the window pans AROUND the world — there
  // is no edge to clamp at; the centre resolves around the torus.
  const clampCenter = (c: SectionRef): SectionRef => wrapSection(c, size);
  const pan = (dx: number, dy: number) =>
    setCenter((c) => clampCenter({ col: c.col + dx, row: c.row + dy }));
  const pickFree = (s: SectionRef) => {
    setCandidate(s);
    setCenter(s);
    setError(null);
  };

  const doPlace = async () => {
    if (busy) return;
    // Button Law: the button always answers. A preview refusal is
    // spoken here, in the judge's own words — not a grey dead door.
    if (!verdict.ok) {
      setError(verdict.error ?? t("founding.place.refused", "That ground can't be founded on."));
      return;
    }
    if (!foundingPlacementAvailable(state, Date.now())) {
      setError(t("founding.place.graceSpent", "Your free founding placement is spent — ground changes from here are relocations."));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await placeHomeColonyFn({
        data: { token, lat: candidateCentre.lat, lon: candidateCentre.lon },
      }).catch(() => null);
      if (!res) {
        setError(t("founding.place.unreachable", "Failed to reach the server. Your surveyed ground still stands — try the placement again."));
        return;
      }
      if (res.ok) {
        // The server stamps the very section this pick resolved to
        // (applyFoundingPlacement sections the candidate point), so
        // the id the player picked is the id they now hold.
        onDone(sectionId(candidate));
        return;
      }
      // The server's census ruled against the preview (or the grace
      // closed): its words stand, the step stays open.
      setError(res.error ?? t("founding.place.refused", "That ground can't be founded on."));
    } finally {
      setBusy(false);
    }
  };

  const cells: SectionRef[] = [];
  for (let dy = -WINDOW_R; dy <= WINDOW_R; dy++) {
    for (let dx = -WINDOW_R; dx <= WINDOW_R; dx++) {
      // Wrapped: near the seam the window shows the world's other side.
      cells.push(wrapSection({ col: center.col + dx, row: center.row + dy }, size));
    }
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-3xl flex-col px-4 py-6">
      <p className="text-center text-xs uppercase tracking-[0.3em] text-amber-300/80">
        {t("founding.place.kicker", "Founding a Colony")}
      </p>
      <h1 className="mt-1 text-center text-2xl font-black text-white">
        {t("founding.place.title", "Choose your ground")}
      </h1>
      <p className="mx-auto mt-2 max-w-xl text-center text-sm text-gray-300">
        {t(
          "founding.place.intro",
          "Free roam: pick any section that stands empty. Ground inside a stranger's Trebuchet reach is yours to take — the read warns you in words, it never walls you out. Touch down anywhere in this patch to land — from there, the whole world is open: it wraps, there is no edge.",
        )}
      </p>
      {/* THE WINDOW, in words (Part B): the free placement's clock and
          the free first move — spoken before the choice, not after. */}
      <div className="mx-auto mt-3 w-full max-w-[560px] rounded-xl border border-amber-300/30 bg-amber-950/30 px-4 py-3 text-center">
        <p className="text-sm font-semibold text-amber-100" data-testid="founding-window-line">
          {t(
            "founding.place.windowLine",
            "Your free founding placement stands for {time} more — 7 days from your founding to choose your ground, free.",
            { time: formatHiveDuration(graceLeftMs) },
          )}
        </p>
        <p className="mt-1 text-sm text-amber-200/90" data-testid="founding-first-move-line">
          {firstMoveLeftMs !== null
            ? t(
                "founding.place.firstMoveLine",
                "And your first move is free: one relocation in the next {time} costs nothing — no kit, no fuel — so you can land now and still join a hive.",
                { time: formatHiveDuration(firstMoveLeftMs) },
              )
            : t(
                "founding.place.firstMoveSpent",
                "Your free first move is spent — moves from here ride the hive kit.",
              )}
        </p>
      </div>

      {/* Pan controls — the grid window moves over the world. */}
      <div className="mt-4 flex items-center justify-center gap-2">
        <button type="button" className="flex min-h-[44px] items-center rounded-lg border border-line bg-surf-2 px-3 text-sm text-gray-100" onClick={() => pan(0, -PAN)} aria-label={t("founding.place.panNorth", "Pan north")}>↑</button>
        <button type="button" className="flex min-h-[44px] items-center rounded-lg border border-line bg-surf-2 px-3 text-sm text-gray-100" onClick={() => pan(-PAN, 0)} aria-label={t("founding.place.panWest", "Pan west")}>←</button>
        <button
          type="button"
          className="flex min-h-[44px] items-center rounded-lg border border-amber-300/40 bg-amber-950/40 px-3 text-xs font-semibold text-amber-100"
          onClick={() => { setCenter(home); setCandidate(home); setError(null); }}
        >
          ⌂ {t("founding.place.surveyed", "Surveyed ground")} · {sectionId(home)}
        </button>
        <button type="button" className="flex min-h-[44px] items-center rounded-lg border border-line bg-surf-2 px-3 text-sm text-gray-100" onClick={() => pan(PAN, 0)} aria-label={t("founding.place.panEast", "Pan east")}>→</button>
        <button type="button" className="flex min-h-[44px] items-center rounded-lg border border-line bg-surf-2 px-3 text-sm text-gray-100" onClick={() => pan(0, PAN)} aria-label={t("founding.place.panSouth", "Pan south")}>↓</button>
      </div>

      {/* The section grid. */}
      <div
        className="mx-auto mt-3 grid w-full max-w-[560px] gap-[3px]"
        style={{ gridTemplateColumns: "repeat(11, minmax(0, 1fr))" }}
        role="grid"
        aria-label={t("founding.place.gridLabel", "World sections")}
      >
        {cells.map((s) => {
          const id = sectionId(s);
          const held = occupancy.get(id) ?? null;
          const isCandidate = s.col === candidate.col && s.row === candidate.row;
          const isHome = s.col === home.col && s.row === home.row;
          const clear = !held ? hasTrebuchetClearance(colonies, s) : false;
          const cls = held
            ? held.id === (state.gameId ?? "")
              ? "border-amber-300/60 bg-amber-500/25 text-amber-100"
              : "border-rose-400/50 bg-rose-950/60 text-rose-200"
            : clear
              ? "border-emerald-400/30 bg-emerald-950/40 text-emerald-200/70 hover:bg-emerald-900/50"
              : "border-orange-400/30 bg-orange-950/40 text-orange-200/70 hover:bg-orange-900/50";
          return (
            <button
              key={`${s.col}x${s.row}`}
              type="button"
              role="gridcell"
              data-testid={`founding-cell-${id}`}
              onClick={() => { setCandidate(s); setError(null); }}
              aria-label={
                held
                  ? `${id} — ${held.ownerName}`
                  : clear
                    ? `${id} — ${t("founding.place.cellClear", "empty, full clearance")}`
                    : `${id} — ${t("founding.place.cellThreat", "empty, inside a Trebuchet reach")}`
              }
              className={`flex aspect-square min-h-[36px] items-center justify-center rounded border text-[9px] font-bold leading-none ${cls} ${isCandidate ? "ring-2 ring-amber-300" : ""} ${isHome && !isCandidate ? "ring-1 ring-amber-200/60" : ""}`}
            >
              {held ? held.ownerName.slice(0, 1).toUpperCase() : isHome ? "⌂" : ""}
            </button>
          );
        })}
      </div>

      {/* Legend, in words. */}
      <div className="mx-auto mt-2 flex max-w-[560px] flex-wrap justify-center gap-x-4 gap-y-1 text-[11px] text-gray-400">
        <span>🟩 {t("founding.place.legendClear", "Empty — full clearance")}</span>
        <span>🟧 {t("founding.place.legendThreat", "Empty — under a Trebuchet")}</span>
        <span>🟥 {t("founding.place.legendHeld", "Held by a colony")}</span>
        <span>⌂ {t("founding.place.legendYours", "Your surveyed ground")}</span>
      </div>

      {/* The candidate read — the judge's words, before the tap. */}
      <div className="mx-auto mt-4 w-full max-w-[560px] rounded-xl border border-line bg-surf-2/60 p-4">
        <p className="text-sm font-bold text-white">
          {sectionId(candidate)}
          {holderIsMe && (
            <span className="ml-2 text-xs font-semibold text-amber-200">
              {t("founding.place.yoursLine", "— the ground the survey gave you")}
            </span>
          )}
          {holder && !holderIsMe && (
            <span className="ml-2 text-xs font-semibold text-rose-300">
              {t("founding.place.heldLine", "— held by {name}", { name: holder.ownerName })}
            </span>
          )}
          {!holder && candidateClear && (
            <span className="ml-2 text-xs font-semibold text-emerald-300">
              {t("founding.place.clearLine", "— empty, full clearance")}
            </span>
          )}
          {!holder && !candidateClear && (
            <span className="ml-2 text-xs font-semibold text-orange-300">
              {t("founding.place.threatLine", "— empty, inside a Trebuchet reach")}
            </span>
          )}
        </p>
        {!verdict.ok && verdict.error && (
          <p className="mt-1 text-sm text-rose-200">{verdict.error}</p>
        )}
        {verdict.warnings.map((w) => (
          <p key={w} className="mt-1 text-sm text-orange-200">⚠ {w}</p>
        ))}
        {freeGround.length > 0 && (
          <div className="mt-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
              {t("founding.place.freeGround", "Clear ground near your surveyed section")}
            </p>
            <div className="mt-1 flex flex-wrap gap-1">
              {freeGround.map((s) => (
                <button
                  key={sectionId(s)}
                  type="button"
                  className="rounded-full border border-emerald-400/40 bg-emerald-950/50 px-3 py-1 text-xs font-semibold text-emerald-100"
                  onClick={() => pickFree(s)}
                >
                  {sectionId(s)}
                </button>
              ))}
            </div>
          </div>
        )}
        {error && (
          <p role="alert" className="mt-3 rounded-lg border border-rose-400/40 bg-rose-950/50 px-3 py-2 text-sm text-rose-100">
            {error}
          </p>
        )}
        <div className="mt-4 grid gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void doPlace()}
            className="w-full rounded-lg bg-amber-500 px-4 py-3 text-base font-black text-black hover:bg-amber-400 disabled:opacity-60"
          >
            {busy
              ? t("founding.place.placing", "Founding…")
              : t("founding.place.foundHere", "Found my colony here — {section}", { section: sectionId(candidate) })}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onDone(null)}
            className="w-full rounded-lg border border-line bg-surf-1 px-4 py-3 text-sm font-semibold text-gray-100 hover:bg-surf-2"
          >
            {t("founding.place.settle", "Settle on the surveyed ground — {section}", { section: sectionId(home) })}
          </button>
          <p className="text-center text-xs text-gray-500">
            {t(
              "founding.place.settleNote",
              "Settling keeps the surveyed ground. The free choice stands for 7 days from your founding, and your first move inside 48 hours is free; after that, moving costs the hive kit (500 supplies + fuel).",
            )}
          </p>
        </div>
      </div>

      {/* THE OTHERS AROUND YOU (Part A fix 2): the colonies nearest
          your ground — named, distanced the short way around, each
          with the game's own comms door beside it. Presence-grade
          only: a name, a section, a distance — never a store, a
          depot, or a headcount (satellite honesty). */}
      <div className="mx-auto mt-4 w-full max-w-[560px] rounded-xl border border-line bg-surf-2/60 p-4" data-testid="founding-neighbours">
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
          {t("founding.place.neighboursTitle", "Colonies around you")}
        </p>
        {msgNote && (
          <p className="mt-2 text-sm text-amber-200" role="status">
            {t(
              "founding.place.messageNote",
              "Chat with {name} opens from the shell's Chat — their name stands in the world directory there.",
              { name: msgNote },
            )}
          </p>
        )}
        {neighbours.length === 0 ? (
          <p className="mt-2 text-sm text-gray-400">
            {t(
              "founding.place.neighboursEmpty",
              "No other colony stands near your ground yet — the country around you is empty. The globe and the world chat reach everyone, near or far.",
            )}
          </p>
        ) : (
          <ul className="mt-2 grid gap-1.5">
            {neighbours.map((n) => (
              <li
                key={n.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-line/60 bg-surf-1/60 px-3 py-2"
                data-testid={`founding-neighbour-${n.id}`}
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-gray-100">
                    {n.ownerName}
                    {n.allied && (
                      <span className="ml-2 text-xs font-semibold text-violet-300">
                        {t("founding.place.alliedTag", "allied")}
                      </span>
                    )}
                  </span>
                  <span className="block text-xs text-gray-400">
                    {sectionId(n.section)} ·{" "}
                    {t("founding.place.distanceAway", "{dist} away", {
                      dist:
                        n.distanceM >= 1000
                          ? `${(n.distanceM / 1000).toFixed(1)} km`
                          : `${n.distanceM} m`,
                    })}
                  </span>
                </span>
                <button
                  type="button"
                  className="flex min-h-[44px] shrink-0 items-center rounded-lg border border-sky-300/40 bg-sky-950/40 px-3 text-xs font-semibold text-sky-100"
                  onClick={() => {
                    setCandidate(n.section);
                    setCenter(n.section);
                    setError(null);
                  }}
                >
                  {t("founding.place.viewGround", "View")}
                </button>
                <button
                  type="button"
                  className="flex min-h-[44px] shrink-0 items-center rounded-lg border border-amber-300/40 bg-amber-950/40 px-3 text-xs font-semibold text-amber-100"
                  data-testid={`founding-message-${n.id}`}
                  onClick={() => {
                    if (onMessage) onMessage(n.ownerName);
                    else setMsgNote(n.ownerName);
                  }}
                >
                  {t("founding.place.message", "Message")}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
