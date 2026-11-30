// AllianceHallScene — the alliance page as a place, not a page (owner 2026-10-04).
//
// The war band's home rendered as one illustrated scene: the player pans
// across it in every direction (drag on touch, wheel-zoom on desktop, pinch),
// and the BUILDINGS are the navigation — tap the shipyard gantry and you're
// at the Ship Factory, tap the arena and you walk in. No text-link menus; you
// walk the scene.
//
// The scene is the top of the alliance tab; the war band's business panels
// (reverb feed, settings, roster, rallies, shipyard…) live below it in the
// normal page scroll, reachable via the building hotspots and the floating
// pill.
//
// ART DIRECTION (owner 2026-10-04): GRANDIOSE — like looking out over a big
// valley with everything organized. A conglomeration of allied colonies on
// the horizon coming closer; the war band's complex spread across the valley
// floor in clean legible districts. 2D Plus realistic style — real, like the
// race artwork, never cartoony. One lean 1920×1080 WebP panorama; hotspots
// sit on the painted buildings. If the art ever fails to load the scene
// quietly removes itself and the panels below carry on.
//
// RACE-FIT (Nov 22 2026): the panorama is PER RACE now — each race's hall
// is its own stronghold (allianceSceneArtFor), the shared panorama is the
// fallback for a race without one. Hotspots are re-seated per painting
// (ALLIANCE_HOTSPOTS_BY_RACE).
import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, ReactNode } from "react";
import type { Tab } from "../game/nav-slots";
import { sound } from "../game/sound";
import { useT } from "./i18n/I18n";

export const SCENE_ART = "/art/alliance/scene-panorama.webp";

/** The races with a hall of their own (race-fit, Nov 22 2026 — Hans formed
 *  an alliance, landed on the shared panorama, and convicted it: every
 *  race's hall wears that race's stronghold, the way the hulls do). */
export const ALLIANCE_HALL_RACES: readonly string[] = [
  "draconians",
  "watchers",
  "grays",
  "ashtar",
  "annunaki",
  "nephilim",
];

/**
 * The hall art a race wears: its own stronghold panorama
 * (`/art/alliance/scene-{race}.webp`), or the shared panorama when the
 * race has no hall of its own — an unknown race, or the Unbound, whose
 * hall is still owed. The shared panorama is a fallback now, never the
 * final skin of a race that has its own.
 */
export function allianceSceneArtFor(raceId: string | null | undefined): string {
  const id = raceId?.trim().toLowerCase();
  return id && ALLIANCE_HALL_RACES.includes(id)
    ? `/art/alliance/scene-${id}.webp`
    : SCENE_ART;
}
// Natural size of the panorama — the pan world is measured in these units.
export const WORLD_W = 1920;
export const WORLD_H = 1080;
const MAX_ZOOM = 3;
const TAP_SLOP_PX = 10;

export interface AllianceHotspot {
  id: string;
  /** percent of the world width/height */
  x: number;
  y: number;
  labelKey: string;
  defaultLabel: string;
  /** tab to open, or a section testid below the scene to scroll to */
  target:
    | Tab
    | "alliance-shipyard"
    | "alliance-rally"
    | "alliance-roster"
    | "alliance-reinforce"
    | "alliance-reverb";
}

/**
 * Building → destination map. Positions are % coordinates on the panorama,
 * matched by eye to the painted buildings (grandiose valley vista: shipyard
 * gantry cranes · comms satellite dish and radio tower · colosseum arena ·
 * bannered war-room hall · member hut grid · logistics crate depot).
 */
export const ALLIANCE_HOTSPOTS: readonly AllianceHotspot[] = [
  { id: "shipyard", x: 16, y: 60, labelKey: "alliance.scene.shipyard", defaultLabel: "Ship Factory", target: "alliance-shipyard" },
  { id: "comms", x: 31, y: 73, labelKey: "alliance.scene.comms", defaultLabel: "Comms Center", target: "alliance-reverb" },
  { id: "arena", x: 59, y: 69, labelKey: "alliance.scene.arena", defaultLabel: "Arena", target: "arena" },
  { id: "rally", x: 71, y: 78, labelKey: "alliance.scene.rally", defaultLabel: "War Room", target: "alliance-rally" },
  { id: "roster", x: 83, y: 62, labelKey: "alliance.scene.roster", defaultLabel: "Roster Hall", target: "alliance-roster" },
  { id: "logistics", x: 87, y: 87, labelKey: "alliance.scene.logistics", defaultLabel: "Logistics Depot", target: "alliance-reinforce" },
];

/**
 * Per-race hotspot seats. Each race's panorama keeps the shared
 * composition grammar (shipyard left · comms tower left-center · arena
 * low center · war hall right of the arena · dwellings right-center ·
 * depot bottom-right), but the buildings moved a few percent in each
 * painting — these maps re-seat the doors on the right buildings, the
 * same discipline as the Cradle's per-art hotspot sets. Matched by eye
 * to the generated panoramas (race-fit, Nov 22 2026).
 */
function hotspotMap(
  coords: Partial<Record<string, { x: number; y: number }>>,
): readonly AllianceHotspot[] {
  return ALLIANCE_HOTSPOTS.map((h) => ({ ...h, ...(coords[h.id] ?? {}) }));
}

export const ALLIANCE_HOTSPOTS_BY_RACE: Record<string, readonly AllianceHotspot[]> = {
  draconians: hotspotMap({
    shipyard: { x: 17, y: 57 }, comms: { x: 35, y: 72 }, arena: { x: 58, y: 66 },
    rally: { x: 66, y: 74 }, roster: { x: 77, y: 58 }, logistics: { x: 85, y: 87 },
  }),
  watchers: hotspotMap({
    shipyard: { x: 17, y: 57 }, comms: { x: 35, y: 70 }, arena: { x: 58, y: 66 },
    rally: { x: 66, y: 74 }, roster: { x: 77, y: 58 }, logistics: { x: 85, y: 87 },
  }),
  grays: hotspotMap({
    shipyard: { x: 17, y: 57 }, comms: { x: 35, y: 71 }, arena: { x: 58, y: 66 },
    rally: { x: 67, y: 74 }, roster: { x: 78, y: 58 }, logistics: { x: 85, y: 87 },
  }),
  ashtar: hotspotMap({
    shipyard: { x: 17, y: 57 }, comms: { x: 34, y: 72 }, arena: { x: 58, y: 66 },
    rally: { x: 66, y: 74 }, roster: { x: 76, y: 58 }, logistics: { x: 85, y: 87 },
  }),
  annunaki: hotspotMap({
    shipyard: { x: 17, y: 57 }, comms: { x: 35, y: 72 }, arena: { x: 58, y: 66 },
    rally: { x: 66, y: 74 }, roster: { x: 76, y: 58 }, logistics: { x: 85, y: 87 },
  }),
  nephilim: hotspotMap({
    shipyard: { x: 17, y: 55 }, comms: { x: 35, y: 72 }, arena: { x: 58, y: 66 },
    rally: { x: 68, y: 74 }, roster: { x: 76, y: 58 }, logistics: { x: 85, y: 87 },
  }),
};

/** The hotspot set for the art actually on screen: the race's own seats
 *  while its panorama stands, the shared seats on the fallback. */
export function allianceHotspotsFor(
  raceId: string | null | undefined,
  showingRaceArt: boolean,
): readonly AllianceHotspot[] {
  if (!showingRaceArt) return ALLIANCE_HOTSPOTS;
  const id = raceId?.trim().toLowerCase();
  return (id && ALLIANCE_HOTSPOTS_BY_RACE[id]) || ALLIANCE_HOTSPOTS;
}

export interface PanTransform {
  x: number;
  y: number;
  z: number;
}

/** Smallest zoom that still covers the viewport — the world never shows gaps. */
export function minZoom(viewW: number, viewH: number): number {
  if (viewW <= 0 || viewH <= 0) return 1;
  return Math.max(viewW / WORLD_W, viewH / WORLD_H);
}

/** Clamp a pan so the world always covers the viewport (centers if smaller). */
export function clampPan(
  x: number,
  y: number,
  z: number,
  viewW: number,
  viewH: number,
): { x: number; y: number } {
  const w = WORLD_W * z;
  const h = WORLD_H * z;
  const cx = w <= viewW ? (viewW - w) / 2 : Math.min(0, Math.max(viewW - w, x));
  const cy = h <= viewH ? (viewH - h) / 2 : Math.min(0, Math.max(viewH - h, y));
  return { x: cx, y: cy };
}

/** Clearance above a scroll target: the sticky ribbon HUD is 56px plus the
 *  notch safe-area (up to ~103px total) — a section parked at the viewport
 *  top lands underneath it, so the heading is hidden and the tap looks like
 *  it did nothing. */
export const TARGET_CLEAR_PX = 112;

export function scrollToTestid(testid: string) {
  if (typeof document === "undefined") return;
  const el = document.querySelector<HTMLElement>(`[data-testid="${testid}"]`);
  if (!el) return;
  const land = () =>
    Math.max(0, el.getBoundingClientRect().top + window.scrollY - TARGET_CLEAR_PX);
  // Measured scroll instead of scrollIntoView: deterministic even if layout
  // shifts mid-animation (lazy art, dvh height changes on phones), and the
  // target lands below the sticky ribbon instead of underneath it.
  window.scrollTo({ top: land(), behavior: "smooth" });
  // Settle check — if the smooth animation mis-landed (a layout shift moved
  // the target mid-flight), snap to the measured spot. Only fires when the
  // target is fully outside the viewport, i.e. the scroll genuinely failed.
  window.setTimeout(() => {
    const r = el.getBoundingClientRect();
    if (r.bottom < -4 || r.top > window.innerHeight + 4) {
      window.scrollTo({ top: land(), behavior: "auto" });
    }
  }, 700);
}

export default function AllianceHallScene({
  onNavigate,
  raceId,
}: {
  /** open a nav tab (the Arena lives on its own tab) */
  onNavigate: (tab: Tab) => void;
  /** the player's race — the hall wears that race's own stronghold
   *  panorama when it has one, the shared panorama otherwise */
  raceId?: string | null;
}) {
  const t = useT();
  const boxRef = useRef<HTMLDivElement>(null);
  const [artOk, setArtOk] = useState(true);
  // Race art first, shared panorama as fallback (the CradleScene
  // discipline): if the race's hall fails to load, the shared panorama
  // stands in — and the hotspots follow the art actually on screen.
  const raceArt = allianceSceneArtFor(raceId);
  const [sceneSrc, setSceneSrc] = useState(raceArt);
  useEffect(() => {
    setSceneSrc(raceArt);
    setArtOk(true);
  }, [raceArt]);
  const hotspots = allianceHotspotsFor(raceId, sceneSrc !== SCENE_ART);
  const [view, setView] = useState<PanTransform | null>(null);
  const viewRef = useRef<PanTransform | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinchDist = useRef(0);
  const downAt = useRef<{ x: number; y: number } | null>(null);
  const suppressClick = useRef(false);

  const setClamped = useCallback((x: number, y: number, z: number) => {
    const box = boxRef.current;
    if (!box) return;
    const vw = box.clientWidth;
    const vh = box.clientHeight;
    const mz = minZoom(vw, vh);
    const cz = Math.min(MAX_ZOOM, Math.max(mz, z));
    const c = clampPan(x, y, cz, vw, vh);
    const next = { x: c.x, y: c.y, z: cz };
    viewRef.current = next;
    setView(next);
  }, []);

  // Initial framing: slightly zoomed past cover, centered on the arena.
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const frame = () => {
      const vw = box.clientWidth;
      const vh = box.clientHeight;
      if (vw === 0 || vh === 0) return;
      const mz = minZoom(vw, vh);
      const z = Math.min(MAX_ZOOM, mz * 1.18);
      setClamped((vw - WORLD_W * z) / 2, (vh - WORLD_H * z) / 2, z);
    };
    frame();
    const ro = new ResizeObserver(frame);
    ro.observe(box);
    return () => ro.disconnect();
  }, [setClamped]);

  const zoomBy = useCallback(
    (factor: number, cx?: number, cy?: number) => {
      const v = viewRef.current;
      const box = boxRef.current;
      if (!v || !box) return;
      const px = cx ?? box.clientWidth / 2;
      const py = cy ?? box.clientHeight / 2;
      const mz = minZoom(box.clientWidth, box.clientHeight);
      const nz = Math.min(MAX_ZOOM, Math.max(mz, v.z * factor));
      // Keep the point under the cursor fixed while zooming.
      const nx = px - ((px - v.x) * nz) / v.z;
      const ny = py - ((py - v.y) * nz) / v.z;
      setClamped(nx, ny, nz);
    },
    [setClamped],
  );

  const recenter = useCallback(() => {
    const box = boxRef.current;
    if (!box) return;
    const vw = box.clientWidth;
    const vh = box.clientHeight;
    const mz = minZoom(vw, vh);
    const z = Math.min(MAX_ZOOM, mz * 1.18);
    setClamped((vw - WORLD_W * z) / 2, (vh - WORLD_H * z) / 2, z);
  }, [setClamped]);

  // ---- pointer pan + pinch (touch-action:none owns the gesture) -----------
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;

    const onDown = (e: PointerEvent) => {
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      downAt.current = { x: e.clientX, y: e.clientY };
      suppressClick.current = false;
      if (pointers.current.size === 2) {
        const [a, b] = [...pointers.current.values()];
        pinchDist.current = Math.hypot(a.x - b.x, a.y - b.y);
      }
    };

    const onMove = (e: PointerEvent) => {
      const prev = pointers.current.get(e.pointerId);
      if (!prev) return;
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (downAt.current) {
        const moved = Math.hypot(e.clientX - downAt.current.x, e.clientY - downAt.current.y);
        if (moved > TAP_SLOP_PX) suppressClick.current = true;
      }
      const v = viewRef.current;
      if (!v) return;
      if (pointers.current.size === 2) {
        const [a, b] = [...pointers.current.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinchDist.current > 0 && d > 0) {
          const rect = box.getBoundingClientRect();
          zoomBy(d / pinchDist.current, (a.x + b.x) / 2 - rect.left, (a.y + b.y) / 2 - rect.top);
        }
        pinchDist.current = d;
      } else {
        setClamped(v.x + (e.clientX - prev.x), v.y + (e.clientY - prev.y), v.z);
      }
    };

    const onUp = (e: PointerEvent) => {
      pointers.current.delete(e.pointerId);
      if (pointers.current.size < 2) pinchDist.current = 0;
      if (pointers.current.size === 0) downAt.current = null;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = box.getBoundingClientRect();
      zoomBy(Math.exp(-e.deltaY * 0.0016), e.clientX - rect.left, e.clientY - rect.top);
    };

    box.addEventListener("pointerdown", onDown);
    box.addEventListener("pointermove", onMove);
    box.addEventListener("pointerup", onUp);
    box.addEventListener("pointercancel", onUp);
    box.addEventListener("wheel", onWheel, { passive: false });
    // Mouse drags can end off-element (no implicit capture for mouse) —
    // clean up there too so a stray pointer never sticks the pan.
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      box.removeEventListener("pointerdown", onDown);
      box.removeEventListener("pointermove", onMove);
      box.removeEventListener("pointerup", onUp);
      box.removeEventListener("pointercancel", onUp);
      box.removeEventListener("wheel", onWheel);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [setClamped, zoomBy]);

  const onHotspot = (h: AllianceHotspot) => {
    if (suppressClick.current) return;
    if (h.target === "arena") {
      sound.tab();
      onNavigate("arena");
    } else {
      scrollToTestid(h.target);
    }
  };

  const onBoxKeyDown = (e: ReactKeyboardEvent) => {
    const v = viewRef.current;
    if (!v) return;
    const step = 72;
    if (e.key === "ArrowLeft") setClamped(v.x + step, v.y, v.z);
    else if (e.key === "ArrowRight") setClamped(v.x - step, v.y, v.z);
    else if (e.key === "ArrowUp") setClamped(v.x, v.y + step, v.z);
    else if (e.key === "ArrowDown") setClamped(v.x, v.y - step, v.z);
    else if (e.key === "+" || e.key === "=") zoomBy(1.25);
    else if (e.key === "-") zoomBy(0.8);
    else return;
    e.preventDefault();
  };

  if (!artOk) return null;

  const z = view?.z ?? 1;
  return (
    <section
      aria-label={t("alliance.scene.label", "Your alliance hall")}
      data-testid="alliance-scene"
      className="relative w-full overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-indigo-950/60 via-slate-900/40 to-amber-900/20"
      style={{ height: "clamp(420px, 82dvh, 760px)", touchAction: "none" }}
    >
      {/* the pan surface */}
      <div
        ref={boxRef}
        role="application"
        tabIndex={0}
        aria-label={t("alliance.scene.panLabel", "Alliance hall — drag to look around, tap a building to enter")}
        onKeyDown={onBoxKeyDown}
        className="absolute inset-0 cursor-grab outline-none active:cursor-grabbing"
      >
        {view && (
          <div
            className="absolute left-0 top-0"
            style={{
              width: WORLD_W,
              height: WORLD_H,
              transform: `translate(${view.x}px, ${view.y}px) scale(${view.z})`,
              transformOrigin: "0 0",
            }}
          >
            <img
              src={sceneSrc}
              alt=""
              aria-hidden="true"
              draggable={false}
              onError={() => {
                // The race's hall failed: stand the shared panorama in.
                // Only when the shared one fails too does the scene
                // quietly remove itself (the panels below carry on).
                if (sceneSrc !== SCENE_ART) {
                  setSceneSrc(SCENE_ART);
                } else {
                  setArtOk(false);
                }
              }}
              className="block h-full w-full select-none"
              style={{ WebkitUserDrag: "none" } as CSSProperties}
            />
            {/* building hotspots */}
            {hotspots.map((h) => (
              <button
                key={h.id}
                type="button"
                data-hotspot={h.id}
                aria-label={t(h.labelKey, h.defaultLabel)}
                onClick={() => onHotspot(h)}
                className="group absolute flex min-h-[48px] min-w-[48px] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1 p-2"
                style={{ left: `${h.x}%`, top: `${h.y}%` }}
              >
                <span
                  aria-hidden="true"
                  className="block h-4 w-4 rounded-full border-2 border-amber-200 bg-amber-400/90 shadow-[0_0_12px_rgba(251,191,36,0.9)] transition-transform group-hover:scale-125 group-active:scale-110"
                />
                <span className="whitespace-nowrap rounded-full border border-amber-200/50 bg-black/65 px-2.5 py-1 text-[11px] font-semibold text-amber-100 shadow-lg backdrop-blur-sm">
                  {t(h.labelKey, h.defaultLabel)}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* floating controls */}
      <div className="absolute right-3 top-3 flex flex-col gap-2">
        <SceneControl label={t("alliance.scene.zoomIn", "Zoom in")} onClick={() => zoomBy(1.3)}>
          <span aria-hidden="true" className="text-lg leading-none">+</span>
        </SceneControl>
        <SceneControl label={t("alliance.scene.zoomOut", "Zoom out")} onClick={() => zoomBy(0.77)}>
          <span aria-hidden="true" className="text-lg leading-none">−</span>
        </SceneControl>
        <SceneControl label={t("alliance.scene.recenter", "Back to the arena")} onClick={recenter}>
          <span aria-hidden="true" className="text-base leading-none">⌂</span>
        </SceneControl>
      </div>
      <button
        type="button"
        onClick={() => scrollToTestid("alliance-reverb")}
        className="absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-white/25 bg-black/65 px-4 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur-sm hover:bg-black/80"
      >
        {t("alliance.scene.business", "▼ Alliance business")}
      </button>
      {/* current zoom, for orientation */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-3 right-3 rounded-full bg-black/50 px-2 py-1 text-[10px] text-white/80"
      >
        {Math.round(z * 100)}%
      </div>
    </section>
  );
}

function SceneControl({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-black/65 text-white shadow-lg backdrop-blur-sm hover:bg-black/80"
    >
      {children}
    </button>
  );
}
