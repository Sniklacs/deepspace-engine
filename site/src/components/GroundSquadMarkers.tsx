// GroundSquadMarkers — SQUADS STAND IN THE FIELD (owner law, Hans,
// Nov 8 2026: "don't put them in a stacked list — make them look like
// squads... when we name these squads in the formations, that name
// will pop up underneath them... one click"). Each living squad wears
// a DOM marker standing at its own position on the screen: a kind
// symbol with the squad's NAME under it and its health as a strip.
// The marker IS the squad's door:
//   · TAP it — the squad's spoke wheel opens (its commands).
//   · LONG-PRESS it — comms open addressed to that squad, no wheel
//     first (the owner's fast door; the wheel's comms spoke is the
//     other one).
// Positions are not React state: GroundView's render loop writes each
// frame's projected spots (the same spots the nameplate pass gates by
// sight + depth) into a ref, and this layer's own rAF copies them
// onto the nodes directly — the markers ride the world at frame rate
// with zero re-render churn. A squad with no spot this frame (out of
// view, hidden by concrete, wiped) wears no marker.
import { useEffect, useRef, type RefObject } from "react";

/** One frame's projected marker spot (CSS px in the ground root). */
export interface SquadMarkerSpot {
  n: number;
  x: number;
  y: number;
  alpha: number;
  hp01: number;
}

/** The slow-changing truth the marker paints (name, kind, strength). */
export interface SquadMarkerInfo {
  n: number;
  name: string;
  kind: string;
  alive: number;
  of: number;
  hp01: number;
}

/** The kind's field glyph — a squad reads by what it IS. */
export function squadKindGlyph(kind: string): string {
  switch (kind) {
    case "bulwark": return "🛡";
    case "reaver": return "⚔";
    case "longeye": return "🎯";
    case "warden": return "🔰";
    case "thunder": return "⚡";
    default: return "◆";
  }
}

/** How long a press becomes the comms door (the owner's long click). */
export const SQUAD_LONG_PRESS_MS = 520;

export interface GroundSquadMarkersProps {
  markersRef: RefObject<SquadMarkerSpot[]>;
  squads: SquadMarkerInfo[];
  ariaFor: (name: string) => string;
  onTap: (n: number) => void;
  onLongPress: (n: number) => void;
}

export function GroundSquadMarkers({ markersRef, squads, ariaFor, onTap, onLongPress }: GroundSquadMarkersProps) {
  const nodeRefs = useRef(new Map<number, HTMLButtonElement>());
  const pressRefs = useRef(new Map<number, { timer: ReturnType<typeof setTimeout> | null; long: boolean }>());

  // The position pump: frame truth in the ref becomes node transforms.
  useEffect(() => {
    let raf = 0;
    const pump = () => {
      const spots = markersRef.current ?? [];
      const seen = new Set<number>();
      for (const spot of spots) {
        seen.add(spot.n);
        const node = nodeRefs.current.get(spot.n);
        if (!node) continue;
        node.style.visibility = "visible";
        node.style.opacity = String(Math.max(0, Math.min(1, spot.alpha)));
        node.style.transform = `translate(${Math.round(spot.x)}px, ${Math.round(spot.y)}px) translate(-50%, -100%)`;
        const bar = node.querySelector<HTMLElement>("[data-marker-hp]");
        if (bar) bar.style.width = `${Math.round(Math.max(0, Math.min(1, spot.hp01)) * 100)}%`;
      }
      for (const [n, node] of nodeRefs.current) {
        if (!seen.has(n)) node.style.visibility = "hidden";
      }
      raf = requestAnimationFrame(pump);
    };
    raf = requestAnimationFrame(pump);
    return () => cancelAnimationFrame(raf);
  }, [markersRef]);

  const press = (n: number) => {
    let p = pressRefs.current.get(n);
    if (!p) {
      p = { timer: null, long: false };
      pressRefs.current.set(n, p);
    }
    return p;
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden" data-testid="ground-squad-markers" aria-hidden={squads.length === 0}>
      {squads.filter((sq) => sq.alive > 0).map((sq) => (
        <button
          key={sq.n}
          type="button"
          ref={(el) => {
            if (el) nodeRefs.current.set(sq.n, el);
            else nodeRefs.current.delete(sq.n);
          }}
          data-testid={`ground-squad-marker-${sq.n}`}
          data-squad-name={sq.name}
          aria-label={ariaFor(sq.name)}
          className="pointer-events-auto absolute left-0 top-0 flex touch-none flex-col items-center"
          style={{ visibility: "hidden", willChange: "transform, opacity" }}
          onPointerDown={() => {
            const p = press(sq.n);
            p.long = false;
            if (p.timer) clearTimeout(p.timer);
            p.timer = setTimeout(() => {
              p.long = true;
              onLongPress(sq.n);
            }, SQUAD_LONG_PRESS_MS);
          }}
          onPointerUp={() => {
            const p = press(sq.n);
            if (p.timer) clearTimeout(p.timer);
            p.timer = null;
          }}
          onPointerCancel={() => {
            const p = press(sq.n);
            if (p.timer) clearTimeout(p.timer);
            p.timer = null;
          }}
          onPointerLeave={() => {
            const p = press(sq.n);
            if (p.timer) clearTimeout(p.timer);
            p.timer = null;
          }}
          onClick={() => {
            const p = press(sq.n);
            if (p.long) {
              p.long = false;
              return; // the long press already opened comms — not a tap
            }
            onTap(sq.n);
          }}
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-200/50 bg-black/75 text-lg shadow-[0_6px_18px_rgba(0,0,0,0.55)]">
            <span aria-hidden="true">{squadKindGlyph(sq.kind)}</span>
          </span>
          <span className="mt-0.5 max-w-[120px] truncate whitespace-nowrap rounded bg-black/70 px-1.5 py-px text-[11px] font-bold leading-tight text-white">
            {sq.name}
          </span>
          <span className="mt-px h-[3px] w-10 overflow-hidden rounded bg-white/20">
            <span data-marker-hp className="block h-full bg-emerald-400" style={{ width: `${Math.round(sq.hp01 * 100)}%` }} />
          </span>
        </button>
      ))}
    </div>
  );
}
