// CrewSeatsPanel — THE CREW WINDOW (owner, Nov 12 2026: "I click on
// a seat. It pulls up the heroes that are most skilled or best fit
// for that position. And I select one, then I select another one.
// Then, when I'm done selecting all of them, there's a save button
// right there in the same window").
//
// THE LAW OF THIS SURFACE, in the owner's words made code:
//   · ALL SEATS AT A GLANCE — every seat the vehicle needs stands on
//     the window at once (the ship's four stations as a 2×2 of seat
//     cards; the buggy's driver and gunner cards). No pull-downs, no scroll
//     lists: the assignment area carries NO scrollable region at
//     phone size — candidates PAGE (◀ ▶), they never scroll.
//   · TAP A SEAT → ITS BEST FITS — the candidate row under the seats
//     ranks the roster by the game's own fit (game/crew-seats.ts:
//     station line level first, the Aptitude Law's bonus as its
//     mark — talent is a bonus, never a penalty). Six to a page.
//   · PICKS ARE STAGED, VISIBLE, AND REVERSIBLE — a tap seats the
//     hero in the card at once, in the STAGED picture (a hero seated
//     elsewhere MOVES: his old seat empties in the picture, one
//     hero one seat); a changed seat wears a plain NOT SAVED mark.
//     Nothing posts until SAVE.
//   · ONE SAVE, SAME WINDOW — the save proves the whole sequence
//     against a clone through the standing seat verbs (the parent
//     runs crew-seats' simulation), then posts each change through
//     the fit window's existing door. The state written is the fit
//     record every other reader already reads — new door, same
//     truth. Closing the window with unsaved picks DISCARDS them
//     (nothing staged ever left this component; the saved crew is
//     untouched) — the game's window convention, stated on the
//     checkpoint.
//
// TEACHING ANCHORS (the Adjutant's lesson crew reads these):
// crew-seat-<seat>, crew-unseat-<seat>, crew-candidate-<seat>-<hero>,
// crew-page-prev / crew-page-next, crew-save, crew-reset.
import { useEffect, useMemo, useState } from "react";
import type { GameState } from "../../game/types";
import { useT } from "../i18n/I18n";
import { heroPortraitSrc } from "../../game/hero-art";
import {
  crewAssignmentDirty,
  crewChangesFor,
  crewSeatsFor,
  rankCrewCandidates,
  savedCrewAssignment,
  seatOfHeroIn,
  stageCrewPick,
  type CrewAssignment,
  type CrewSeatId,
} from "../../game/crew-seats";
import type { VehicleFitChange, VehicleId } from "../../game/vehicle-loadouts";
import { useTutFocus } from "../../game/tutorial/ui-store";

/** Candidates per page — the recommended set, paged, never scrolled. */
const CREW_PAGE = 6;

const SEAT_NAME_KEY: Record<CrewSeatId, { key: string; fallback: string }> = {
  pilot: { key: "vehicle.crew.pilot", fallback: "Pilot" },
  engineer: { key: "vehicle.stations.engineer", fallback: "Engineer" },
  gunner: { key: "vehicle.stations.gunner", fallback: "Gunner" },
  logistics: { key: "vehicle.stations.logistics", fallback: "Logistics Officer" },
  driver: { key: "vehicle.crew.driver", fallback: "Driver" },
};

const SEAT_JOB_KEY: Record<CrewSeatId, string> = {
  pilot: "vehicle.seats.job.pilot",
  engineer: "vehicle.seats.job.engineer",
  gunner: "vehicle.seats.job.gunner",
  logistics: "vehicle.seats.job.logistics",
  driver: "vehicle.seats.job.driver",
};

export interface CrewSeatsPanelProps {
  state: GameState;
  vehicle: VehicleId;
  roster: readonly { id: string; name: string }[];
  /** The window's save door: proves then posts the change list. */
  onSaveCrew: (vehicle: VehicleId, changes: VehicleFitChange[]) => void;
}

export function CrewSeatsPanel({ state, vehicle, roster, onSaveCrew }: CrewSeatsPanelProps) {
  const t = useT();
  // Vaskar points at what he names (tutorial, Nov 12 2026): while
  // the Loadout Run's crew step stands, the panel carries his light.
  const seatsLit = useTutFocus() === "crew-seats";
  const seats = useMemo(() => crewSeatsFor(vehicle), [vehicle]);
  const saved = useMemo(() => savedCrewAssignment(state, vehicle), [state, vehicle]);
  const savedKey = seats.map((s) => `${s}:${saved[s] ?? ""}`).join("|");

  const [staged, setStaged] = useState<CrewAssignment>(saved);
  const [openSeat, setOpenSeat] = useState<CrewSeatId>(seats[0]);
  const [page, setPage] = useState(0);

  // When the saved truth moves (a save landed, the host refetched),
  // the staging re-reads it — picks never pretend to be saved.
  useEffect(() => {
    setStaged(saved);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedKey]);

  useEffect(() => {
    setPage(0);
  }, [openSeat, vehicle]);

  const dirty = crewAssignmentDirty(saved, staged, vehicle);
  const ranked = useMemo(() => rankCrewCandidates(state, roster, openSeat), [state, roster, openSeat]);
  const pages = Math.max(1, Math.ceil(ranked.length / CREW_PAGE));
  const pageSafe = Math.min(page, pages - 1);
  const pageCandidates = ranked.slice(pageSafe * CREW_PAGE, pageSafe * CREW_PAGE + CREW_PAGE);

  const seatName = (seat: CrewSeatId) => t(SEAT_NAME_KEY[seat].key, SEAT_NAME_KEY[seat].fallback);

  const pick = (heroId: string) => setStaged((cur) => stageCrewPick(cur, openSeat, heroId));
  const unseat = (seat: CrewSeatId) => setStaged((cur) => stageCrewPick(cur, seat, null));

  return (
    <div data-testid="crew-seats" data-tut-lit={seatsLit ? "yes" : undefined} className={seatsLit ? "rounded-lg ring-2 ring-amber-300/80" : undefined}>
      {/* ALL THE SEATS AT ONCE */}
      <div className={`grid gap-1.5 ${vehicle === "ship" ? "grid-cols-2" : "grid-cols-1"}`}>
        {seats.map((seat) => {
          const holderId = staged[seat] ?? null;
          const holder = holderId ? roster.find((p) => p.id === holderId) ?? null : null;
          const seatDirty = (saved[seat] ?? null) !== holderId;
          const isOpen = openSeat === seat;
          const portrait = holder ? heroPortraitSrc(holder.id) : null;
          return (
            <div
              key={seat}
              className={`relative rounded-lg border px-2 py-1 ${isOpen ? "border-cyan-300/50 bg-cyan-400/10" : "border-white/10 bg-black/20"} ${seatDirty ? "border-dashed border-amber-300/70" : ""}`}
            >
              <button
                type="button"
                data-testid={`crew-seat-${seat}`}
                aria-pressed={isOpen}
                onClick={() => setOpenSeat(seat)}
                className="flex w-full items-center gap-2 text-left"
              >
                {holder ? (
                  portrait ? (
                    <img src={portrait} alt="" aria-hidden className="h-8 w-8 shrink-0 rounded-full border border-white/15 object-cover" />
                  ) : (
                    <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-xs font-bold text-text-1">
                      {holder.name.slice(0, 1)}
                    </span>
                  )
                ) : (
                  <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-dashed border-white/25 text-[9px] font-bold text-text-3">
                    {t("vehicle.seats.empty", "EMPTY")}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-text-3">
                    {seatName(seat)} · {t(SEAT_JOB_KEY[seat])}
                  </span>
                  <span className={`block truncate text-[13px] font-semibold ${holder ? "text-text-1" : "text-text-3"}`}>
                    {holder ? holder.name : t("vehicle.seats.empty", "EMPTY")}
                  </span>
                </span>
              </button>
              {seatDirty ? (
                <span className="absolute right-1.5 top-1 rounded bg-amber-400/20 px-1 text-[9px] font-bold uppercase tracking-wide text-amber-200">
                  {t("vehicle.seats.unsaved", "Not saved")}
                </span>
              ) : null}
              {holder ? (
                <button
                  type="button"
                  data-testid={`crew-unseat-${seat}`}
                  aria-label={t("vehicle.seats.emptySeat", "Empty this seat")}
                  onClick={() => unseat(seat)}
                  className="absolute bottom-1 right-1.5 min-h-[24px] rounded px-1 text-[11px] text-text-3 hover:bg-white/10 hover:text-text-1"
                >
                  ✕
                </button>
              ) : null}
            </div>
          );
        })}
      </div>

      {/* THE OPEN SEAT'S BEST FITS — ranked, paged, never scrolled */}
      <div className="mt-1.5 flex items-center justify-between gap-2">
        <h5 className="text-[11px] font-semibold uppercase tracking-wider text-text-3">
          {t("vehicle.seats.bestFit", { seat: seatName(openSeat) })}
        </h5>
        {pages > 1 ? (
          <span className="flex items-center gap-1">
            <button
              type="button"
              data-testid="crew-page-prev"
              aria-label="Previous page"
              disabled={pageSafe <= 0}
              onClick={() => setPage(pageSafe - 1)}
              className="min-h-[28px] min-w-[32px] rounded border border-white/15 text-xs text-text-1 disabled:opacity-30"
            >
              ◀
            </button>
            <span className="text-[10px] text-text-3">{t("vehicle.seats.page", { page: String(pageSafe + 1), pages: String(pages) })}</span>
            <button
              type="button"
              data-testid="crew-page-next"
              aria-label="Next page"
              disabled={pageSafe >= pages - 1}
              onClick={() => setPage(pageSafe + 1)}
              className="min-h-[28px] min-w-[32px] rounded border border-white/15 text-xs text-text-1 disabled:opacity-30"
            >
              ▶
            </button>
          </span>
        ) : null}
      </div>
      <div className="mt-1 grid grid-cols-3 gap-1.5">
        {pageCandidates.map((c) => {
          const seatedAt = seatOfHeroIn(staged, c.id);
          const isPick = staged[openSeat] === c.id;
          const portrait = heroPortraitSrc(c.id);
          return (
            <button
              key={c.id}
              type="button"
              data-testid={`crew-candidate-${openSeat}-${c.id}`}
              aria-pressed={isPick}
              onClick={() => pick(c.id)}
              className={`flex min-h-[38px] items-center gap-1.5 rounded-lg border px-1.5 py-1 text-left ${isPick ? "border-amber-300/70 bg-amber-400/15" : "border-white/10 bg-black/20 hover:bg-white/5"}`}
            >
              {portrait ? (
                <img src={portrait} alt="" aria-hidden className="h-6 w-6 rounded-full border border-white/15 object-cover" />
              ) : (
                <span aria-hidden className="flex h-6 w-6 items-center justify-center rounded-full border border-white/15 bg-white/10 text-[10px] font-bold text-text-1">
                  {c.name.slice(0, 1)}
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[11px] font-semibold leading-tight text-text-1">{c.name}</span>
                <span className="block truncate text-[10px] leading-tight text-text-3">
                  {t("vehicle.stations.level", "Level {level}", { level: String(c.level) })}
                  {c.aptitude.gifted ? " · ✦" : ""}
                  {seatedAt && seatedAt !== openSeat ? ` · ${t("vehicle.seats.seatedAt", { seat: seatName(seatedAt) })}` : ""}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {/* ONE SAVE — always standing in this window */}
      <div className="mt-1.5 flex items-center gap-2">
        <button
          type="button"
          data-testid="crew-save"
          disabled={!dirty}
          onClick={() => onSaveCrew(vehicle, crewChangesFor(saved, staged, vehicle))}
          className="min-h-[36px] flex-1 rounded-lg border border-emerald-300/50 bg-emerald-400/20 px-3 text-sm font-bold text-emerald-100 disabled:opacity-40"
        >
          {t("vehicle.seats.save", "Save crew")}
        </button>
        {dirty ? (
          <button
            type="button"
            data-testid="crew-reset"
            onClick={() => setStaged(saved)}
            className="min-h-[36px] rounded-lg border border-white/15 px-3 text-xs text-text-2 hover:bg-white/10"
          >
            {t("vehicle.seats.undo", "Undo picks")}
          </button>
        ) : null}
      </div>
    </div>
  );
}
