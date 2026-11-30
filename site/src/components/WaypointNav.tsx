// ============================================================================
// THE NAV DISPLAY — the waypoint panel (owner rulings, Nov 9 2026:
// player-set waypoints, "just like an aerial navigation"; the
// display toggles between this full-blown system and a lone
// triangle on the horizon).
//
// This component is the FULL mode's home: the standing marks with
// their bearings and true-meter ranges (the fighter-scope read),
// the active mark's course line, and the four doors a mark is set
// by — where I stand, the designated mark, typed coordinates, and
// (on the radar glass itself) the empty-ground long-press. The
// panel is pure presentation over game/waypoints.ts's book and
// the disc's own math: GroundView owns the book, the persistence
// and the arrival judge; nothing here writes anything.
//
// TEXT, NOT BOXES does not apply here — this is a window the
// player acts on, so it keeps its frame (GroundPanel, Window Law).
// ============================================================================

import { useState } from "react";
import { useT } from "./i18n/I18n";
import {
  WAYPOINT_CAP,
  activeWaypoint,
  sceneToTrueCoords,
  trueCoordsToScene,
  waypointNav,
  type WaypointBook,
} from "../game/waypoints";
import { courseDirect, courseToScenePoint } from "../game/ground/cockpit-dash";
import { planetCoordsOf, scenePointFromPlanetCoords } from "../game/ground/planet-frame";

export default function WaypointNav({
  book,
  homeWaypoint,
  onFlyHome,
  heroPose,
  planetFrame,
  sectorCount,
  navMode,
  designatedLabel,
  onSetMode,
  onAddHere,
  onAddDesignated,
  onAddAt,
  onActivate,
  onRename,
  onRemove,
  onClear,
}: {
  book: WaypointBook;
  /** THE PERMANENT HOME WAYPOINT (owner, Nov 13 2026): the
   *  synthetic colony mark — computed by the host from
   *  solo-flight's homeWaypointRead, never part of `book`: it
   *  renders pinned above the marks, offers no rename/delete/
   *  navigate (it is not a route mark), and never counts toward
   *  the cap. Absent = the host didn't wire the read. */
  homeWaypoint?: { id: string; name: string; here: boolean; abroad: boolean } | null;
  /** The FLY HOME door riding the home mark — handed only on a
   *  foreign (arrival) ground, where the flight home is the verb. */
  onFlyHome?: () => void;
  /** The hero's live pose (the disc tick's 4 Hz feed while the
   *  panel stands); null until the first tick lands. */
  heroPose: { x: number; z: number; yaw: number } | null;
  /** THE STITCH (Nov 20 2026): on the stitched home ground the
   *  panel speaks PLANET metres — coords are metres east/north of
   *  the home section's centre, typed coords land anywhere on the
   *  torus, and courses read in plain scene metres. Absent/false =
   *  the beachhead scale fiction every other ground speaks. */
  planetFrame?: boolean;
  sectorCount: number;
  navMode: "full" | "minimal";
  /** The standing designation's label when it carries a real
   *  ground point (door C's offer); null = nothing to mark. */
  designatedLabel: string | null;
  onSetMode: (mode: "full" | "minimal") => void;
  onAddHere: () => void;
  onAddDesignated: () => void;
  onAddAt: (at: { x: number; z: number }) => void;
  onActivate: (id: string | null) => void;
  onRename: (id: string, name: string) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
}) {
  const t = useT();
  const [east, setEast] = useState("");
  const [north, setNorth] = useState("");
  const [coordMsg, setCoordMsg] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const active = activeWaypoint(book);
  const atCap = book.list.length >= WAYPOINT_CAP;
  const activeRead =
    active && heroPose
      ? {
          nav: waypointNav(heroPose, active),
          course: planetFrame ? courseDirect(heroPose, active) : courseToScenePoint(heroPose, active, sectorCount),
          coords: planetFrame ? planetCoordsOf(active) : sceneToTrueCoords(active, sectorCount),
        }
      : null;

  const doorBtn =
    "flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border px-2 text-[13px] font-semibold disabled:opacity-45";

  return (
    <div data-testid="ground-nav-panel" className="flex flex-col gap-2 text-sky-50">
      {/* THE TOGGLE (owner, Nov 9 2026): the full-blown aerial
          navigation system, or toggled down to just a triangle on
          the horizon. A device preference — it stands when he
          comes back. */}
      <div className="flex gap-1.5" role="group" aria-label={t("nav.modeGroup", "Navigation display")}>
        <button
          type="button"
          data-testid="ground-nav-mode-full"
          aria-pressed={navMode === "full"}
          onClick={() => onSetMode("full")}
          className={`${doorBtn} flex-1 ${navMode === "full" ? "border-amber-300/70 bg-amber-400/15 text-amber-100" : "border-white/25 bg-white/5 text-white/80"}`}
        >
          🧭 {t("nav.modeFull", "Full nav")}
        </button>
        <button
          type="button"
          data-testid="ground-nav-mode-minimal"
          aria-pressed={navMode === "minimal"}
          onClick={() => onSetMode("minimal")}
          className={`${doorBtn} flex-1 ${navMode === "minimal" ? "border-amber-300/70 bg-amber-400/15 text-amber-100" : "border-white/25 bg-white/5 text-white/80"}`}
        >
          ▲ {t("nav.modeMinimal", "Horizon triangle")}
        </button>
      </div>

      {/* THE COURSE LINE — the active mark, read the cockpit's way */}
      {active && activeRead ? (
        <p data-testid="ground-nav-course" className="rounded-lg border border-amber-200/40 bg-amber-950/50 px-2.5 py-1.5 text-[13px] font-semibold text-amber-100">
          ▲ {active.name} · {Math.round(activeRead.course.distM)} m · {Math.round(activeRead.course.absDeg)}°
          <span className="ml-1.5 font-normal text-amber-200/70">
            {t("nav.coords", "E {e} · N {n}", { e: activeRead.coords.east, n: activeRead.coords.north })}
          </span>
        </p>
      ) : (
        <p className="px-0.5 text-[12.5px] text-sky-100/70">
          {book.list.length === 0
            ? t("nav.noneYet", "No waypoints yet — set one and it becomes your heading.")
            : t("nav.noneActive", "No waypoint is active — tap Navigate on a mark to head for it.")}
        </p>
      )}

      {/* THE SET DOORS */}
      <div className="flex flex-col gap-1.5">
        <button
          type="button"
          data-testid="ground-nav-mark-here"
          disabled={!heroPose}
          onClick={onAddHere}
          className={`${doorBtn} border-sky-200/50 bg-sky-950/70 text-sky-50`}
        >
          ⚑ {t("nav.markHere", "Mark where I stand")}
        </button>
        <button
          type="button"
          data-testid="ground-nav-mark-designated"
          disabled={!designatedLabel}
          onClick={onAddDesignated}
          className={`${doorBtn} border-sky-200/50 bg-sky-950/70 text-sky-50`}
        >
          ◎ {designatedLabel
            ? t("nav.markDesignatedNamed", "Mark the designated — {name}", { name: designatedLabel })
            : t("nav.markDesignatedNone", "Mark the designated (tap a radar mark first)")}
        </button>
        <div className="flex items-stretch gap-1.5">
          <input
            data-testid="ground-nav-coord-east"
            inputMode="numeric"
            value={east}
            onChange={(e) => { setEast(e.target.value); setCoordMsg(null); }}
            placeholder={t("nav.coordEast", "East m")}
            aria-label={t("nav.coordEast", "East m")}
            className="min-h-[44px] w-full min-w-0 flex-1 rounded-lg border border-white/25 bg-black/50 px-2 text-[13px] text-white placeholder:text-white/40"
          />
          <input
            data-testid="ground-nav-coord-north"
            inputMode="numeric"
            value={north}
            onChange={(e) => { setNorth(e.target.value); setCoordMsg(null); }}
            placeholder={t("nav.coordNorth", "North m")}
            aria-label={t("nav.coordNorth", "North m")}
            className="min-h-[44px] w-full min-w-0 flex-1 rounded-lg border border-white/25 bg-black/50 px-2 text-[13px] text-white placeholder:text-white/40"
          />
          <button
            type="button"
            data-testid="ground-nav-mark-coords"
            onClick={() => {
              const at = planetFrame
                ? scenePointFromPlanetCoords(Number(east), Number(north))
                : trueCoordsToScene(Number(east), Number(north), sectorCount);
              if (!at || east.trim() === "" || north.trim() === "") {
                setCoordMsg(t("nav.coordBad", "Those coordinates don't land on this ground."));
                return;
              }
              onAddAt(at);
              setEast("");
              setNorth("");
            }}
            className={`${doorBtn} border-sky-200/50 bg-sky-950/70 text-sky-50`}
          >
            ⚑ {t("nav.markCoords", "Set")}
          </button>
        </div>
        {coordMsg && <p className="text-[12px] font-semibold text-red-300">{coordMsg}</p>}
        {/* THE CAP, IN THE OPEN (Button Law): the refusal names
            the way through — delete a mark. */}
        {atCap && (
          <p data-testid="ground-nav-cap" className="text-[12px] font-semibold text-amber-200">
            {t("nav.cap", "{cap} marks stand — delete one below to set another.", { cap: WAYPOINT_CAP })}
          </p>
        )}
      </div>

      {/* THE HOME MARK — pinned above the route, always (owner,
          Nov 13 2026: "There's always a waypoint back to my
          colony"). Not a book mark: no number, no delete, no cap. */}
      {homeWaypoint && (
        <div
          data-testid="ground-nav-home-row"
          className="flex items-center gap-1.5 rounded-lg border border-emerald-300/50 bg-emerald-400/10 px-2 py-1.5"
        >
          <span aria-hidden="true" className="text-emerald-300">⌂</span>
          <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-white">
            {homeWaypoint.name}
          </span>
          <span className="whitespace-nowrap text-[11px] text-emerald-100/80">
            {homeWaypoint.here
              ? t("nav.homeHere", "Your colony — you stand on its ground")
              : homeWaypoint.abroad
                ? t("nav.homeAbroad", "Your colony — one flight home")
                : t("nav.homeAway", "Your colony — on your home world")}
          </span>
          {homeWaypoint.abroad && onFlyHome && (
            <button
              type="button"
              data-testid="ground-nav-fly-home"
              onClick={() => onFlyHome()}
              className="flex min-h-[36px] flex-none items-center rounded-md border border-emerald-300/60 bg-emerald-400/20 px-2 text-[12px] font-bold text-emerald-100"
            >
              🚀 {t("solo.flyHome", "Fly home")}
            </button>
          )}
        </div>
      )}

      {/* THE MARKS — order is the route */}
      <div className="flex max-h-56 flex-col gap-1 overflow-y-auto">
        {book.list.map((w, i) => {
          const nav = heroPose ? waypointNav(heroPose, w) : null;
          const course = heroPose ? (planetFrame ? courseDirect(heroPose, w) : courseToScenePoint(heroPose, w, sectorCount)) : null;
          const coords = planetFrame ? planetCoordsOf(w) : sceneToTrueCoords(w, sectorCount);
          const isActive = w.id === book.activeId;
          return (
            <div
              key={w.id}
              data-testid={`ground-nav-row-${w.id}`}
              className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 ${isActive ? "border-amber-300/60 bg-amber-400/10" : "border-white/15 bg-white/5"}`}
            >
              <span aria-hidden="true" className={isActive ? "text-amber-300" : "text-sky-300"}>⚑</span>
              {editingId === w.id ? (
                <span className="flex min-w-0 flex-1 items-center gap-1">
                  <input
                    data-testid={`ground-nav-rename-${w.id}`}
                    value={draft}
                    autoFocus
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") { onRename(w.id, draft); setEditingId(null); }
                      if (e.key === "Escape") setEditingId(null);
                    }}
                    className="min-h-[36px] w-full min-w-0 flex-1 rounded-md border border-white/30 bg-black/60 px-1.5 text-[13px] text-white"
                  />
                  <button
                    type="button"
                    data-testid={`ground-nav-rename-save-${w.id}`}
                    aria-label={t("nav.renameSave", "Save the name")}
                    onClick={() => { onRename(w.id, draft); setEditingId(null); }}
                    className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md border border-emerald-300/50 text-emerald-200"
                  >
                    ✓
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  data-testid={`ground-nav-name-${w.id}`}
                  onClick={() => { setEditingId(w.id); setDraft(w.name); }}
                  className="min-w-0 flex-1 truncate text-left text-[13px] font-semibold text-white"
                  title={t("nav.renameHint", "Tap to rename")}
                >
                  {i + 1}. {w.name}
                </button>
              )}
              <span className="whitespace-nowrap text-[11px] text-white/65">
                {course ? `${Math.round(course.distM)} m · ${Math.round(course.absDeg)}°` : t("nav.coords", "E {e} · N {n}", { e: coords.east, n: coords.north })}
                {nav === null && ""}
              </span>
              <button
                type="button"
                data-testid={`ground-nav-go-${w.id}`}
                aria-pressed={isActive}
                onClick={() => onActivate(isActive ? null : w.id)}
                className={`flex min-h-[36px] items-center rounded-md border px-2 text-[12px] font-bold ${isActive ? "border-amber-300/70 bg-amber-400/20 text-amber-100" : "border-sky-200/40 text-sky-100"}`}
              >
                {isActive ? t("nav.stop", "Stop") : t("nav.navigate", "Navigate")}
              </button>
              <button
                type="button"
                data-testid={`ground-nav-del-${w.id}`}
                aria-label={t("nav.delete", "Delete {name}", { name: w.name })}
                onClick={() => onRemove(w.id)}
                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md border border-white/25 text-white/80"
              >
                ✕
              </button>
            </div>
          );
        })}
      </div>
      {book.list.length > 0 && (
        <button
          type="button"
          data-testid="ground-nav-clear"
          onClick={onClear}
          className="flex min-h-[40px] items-center justify-center rounded-lg border border-white/20 bg-white/5 text-[12.5px] font-semibold text-white/75"
        >
          {t("nav.clearAll", "Clear all waypoints")}
        </button>
      )}
    </div>
  );
}
