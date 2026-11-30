// ============================================================================
// THE HUB — six races around a center, the Unbound whole in the middle
// (owner-graded design, Nov 26 2026). One component, three standings: the
// race PICK at game start, the founding pick, and the UNBOUND PAGE in play.
//
// THE HUB TURNS. It turns slowly on its own; a drag turns it by hand; a
// tap on a race turns that race to the front, and a tap on the race
// already standing at the front opens it. The race at the front shows
// its lines under the ring: what it FEEDS, what it IS, its STRENGTHS —
// on the pick. In play it shows her influence and what is still owed.
//
// NO borders: stations are figures standing on their faded grounds in
// open space. Nothing here draws a frame, ring, plate or outline around
// a race — the pentagon behind the center is the book itself, drawn as
// the graded mock draws it (soft, blurred, gold).
// ============================================================================

import { useEffect, useRef, useState } from "react";
import type { PointerEvent as RPointerEvent, ReactNode } from "react";
import type { RaceId } from "../../game/types";
import { getRace } from "../../game/races";
import {
  HUB_STATIONS,
  RACE_PICK,
  frontRace,
  rotationForRace,
  stationDepth,
  type TrustLight,
} from "../../game/race-pick";
import RaceFigure from "./RaceFigure";

const GOLD = "#f3cd6e";

function pentagonPoints(cx: number, cy: number, r: number, scale: number): string {
  return [0, 1, 2, 3, 4]
    .map((i) => {
      const a = (-90 + i * 72) * (Math.PI / 180);
      return `${(cx + r * scale * Math.cos(a)).toFixed(1)},${(cy + r * scale * Math.sin(a)).toFixed(1)}`;
    })
    .join(" ");
}

export default function RaceHub({
  stations,
  lightFor,
  nameColorFor,
  centerLight,
  centerFill,
  centerCaption,
  onTapRace,
  renderFront,
  testid = "race-hub",
}: {
  /** The races standing on this hub (all six, or a world's allowed set). */
  stations: RaceId[];
  lightFor: (race: RaceId) => TrustLight;
  nameColorFor?: (race: RaceId) => string;
  centerLight: TrustLight;
  /** How full the book's pentagon stands (0..1) behind the Unbound. */
  centerFill: number;
  centerCaption: ReactNode;
  onTapRace: (race: RaceId) => void;
  /** Lines for the race standing at the front, under the ring. */
  renderFront?: (race: RaceId) => ReactNode;
  testid?: string;
}) {
  const [rot, setRot] = useState(0);
  const rotRef = useRef(0);
  const targetRef = useRef<number | null>(null);
  const resumeAtRef = useRef(0);
  const dragRef = useRef<{ x: number; last: number; moved: number } | null>(null);
  const suppressClickRef = useRef(false);
  const [, setTick] = useState(0);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const loop = (now: number) => {
      const dt = Math.min(100, now - last);
      last = now;
      if (targetRef.current !== null) {
        const diff = targetRef.current - rotRef.current;
        if (Math.abs(diff) < 0.4) {
          rotRef.current = targetRef.current;
          targetRef.current = null;
        } else {
          rotRef.current += diff * Math.min(1, dt / 160);
        }
        setRot(rotRef.current);
      } else if (!reduced && !dragRef.current && now > resumeAtRef.current && !document.hidden) {
        rotRef.current += (dt / 1000) * 7.2; // one slow turn ≈ 50 s
        setRot(rotRef.current);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const front = frontRace(rot);
  const visible = HUB_STATIONS.filter((s) => stations.includes(s.race));

  const tapStation = (race: RaceId) => {
    if (suppressClickRef.current) return;
    if (race === front) {
      onTapRace(race);
      return;
    }
    targetRef.current = rotationForRace(race, rotRef.current);
    resumeAtRef.current = performance.now() + 6000;
    setTick((n) => n + 1);
  };

  const onDown = (e: RPointerEvent<HTMLDivElement>) => {
    dragRef.current = { x: e.clientX, last: e.clientX, moved: 0 };
    suppressClickRef.current = false;
  };
  const onMove = (e: RPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.last;
    d.last = e.clientX;
    d.moved += Math.abs(dx);
    if (d.moved > 6) {
      suppressClickRef.current = true;
      targetRef.current = null;
      rotRef.current += dx * 0.22;
      setRot(rotRef.current);
    }
  };
  const onUp = () => {
    dragRef.current = null;
    resumeAtRef.current = performance.now() + 4000;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 50);
  };

  return (
    <div data-testid={testid}>
      <div
        className="relative mx-auto w-full max-w-[880px] touch-pan-y select-none"
        style={{ aspectRatio: "10 / 8.4" }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        {/* ambient sky glow (the mock's blurred center light) */}
        <div
          aria-hidden="true"
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            width: "72%",
            height: "72%",
            background: "radial-gradient(closest-side, rgba(70,80,130,0.5), rgba(70,80,130,0) 72%)",
            filter: "blur(10px)",
          }}
        />
        {/* the book's pentagon behind the center — fills as trust is given */}
        <svg aria-hidden="true" viewBox="0 0 100 100" className="absolute left-1/2 top-1/2 w-[46%] -translate-x-1/2 -translate-y-1/2" style={{ filter: "blur(0.6px)" }}>
          <polygon points={pentagonPoints(50, 50, 47, 1)} fill="none" stroke="rgba(212,175,55,0.4)" strokeWidth="1.6" />
          {centerFill > 0 && (
            <polygon points={pentagonPoints(50, 50, 47, centerFill)} fill="rgba(212,175,55,0.16)" stroke="rgba(212,175,55,0.55)" strokeWidth="1.2" />
          )}
        </svg>

        {/* the center — the Unbound, whole */}
        <div className="absolute left-1/2 top-1/2 w-[31%] -translate-x-1/2 -translate-y-[58%] text-center">
          <RaceFigure race="unbound" light={centerLight} style={{ aspectRatio: "900 / 610" }} />
          <p className="mt-1 text-[13px] font-bold uppercase tracking-[0.18em] sm:text-base" style={{ color: GOLD }}>
            The Unbound
          </p>
          {centerCaption}
        </div>

        {/* the six stations */}
        {visible.map(({ race, angle }) => {
          const a = ((angle + rot) * Math.PI) / 180;
          const depth = stationDepth(angle + rot);
          const x = 50 + 35.5 * Math.cos(a);
          const y = 47 + 31 * Math.sin(a);
          const w = 27 * (0.68 + 0.5 * depth);
          const light = lightFor(race);
          const info = getRace(race);
          const isFront = race === front;
          return (
            <button
              key={race}
              type="button"
              data-testid={`hub-station-${race}`}
              aria-label={`${info.name} — bring to the front${isFront ? " and see it up close" : ""}`}
              onClick={() => tapStation(race)}
              className="absolute text-center"
              style={{
                left: `${x}%`,
                top: `${y}%`,
                width: `${w}%`,
                transform: "translate(-50%, -56%)",
                zIndex: 10 + Math.round(depth * 10),
                opacity: 0.45 + 0.55 * depth,
              }}
            >
              <RaceFigure race={race} light={light} style={{ aspectRatio: "900 / 610" }} />
              <span
                className="mt-0.5 block font-bold uppercase"
                style={{
                  color: nameColorFor ? nameColorFor(race) : light.goldGlow ? GOLD : info.accentText,
                  fontSize: "clamp(10px, 2.6vw, 17px)",
                  letterSpacing: "0.08em",
                  textShadow: "0 2px 8px rgba(0,0,0,0.9)",
                }}
              >
                {race === "anunnaki" ? "Anunnaki" : info.name.replace(/^The /, "")}
              </span>
              <span
                className="block"
                style={{
                  color: depth > 0.25 ? "rgba(205,208,220,0.95)" : "rgba(150,154,168,0.8)",
                  fontSize: "clamp(8px, 2vw, 12.5px)",
                  textShadow: "0 2px 8px rgba(0,0,0,0.9)",
                  visibility: depth > 0.18 ? "visible" : "hidden",
                }}
              >
                {RACE_PICK[race].leanLine}
              </span>
            </button>
          );
        })}
      </div>

      {/* the front race's lines */}
      {renderFront && <div className="mx-auto mt-1 max-w-xl px-4 text-center">{renderFront(front)}</div>}
    </div>
  );
}
