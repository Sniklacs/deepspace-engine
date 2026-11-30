// ============================================================================
// THE LAYERED FIGURE — the hub family's one way of standing a race in a
// scene (owner, Nov 26 2026: transparent cut-outs on layered grounds,
// screen-printing logic — one layer per pass, all registering true):
//
//   layer 1 (bottom): the CARPET — the race's own ground, baked from its
//     painting with the graded fade (ellipse inset 16%, blur 11% of width),
//     so it melts into the background and can never read as a frame.
//   layer 2: the gold glow, only where trust is given.
//   layer 3 (top): the transparent cut-out figure, sharp, registering on
//     the ground beneath it.
//
// NO borders anywhere: no frames, rings, plates, bars, outlines. State
// reads by the LIGHT the caller passes (game/race-pick.ts TRUST_LIGHT).
// ============================================================================

import { useRef, useState } from "react";
import type { CSSProperties, PointerEvent as RPointerEvent } from "react";
import { Suspense, lazy } from "react";
import type { RaceId } from "../../game/types";
import { raceCarpetSrc, raceFigureSrc, type TrustLight } from "../../game/race-pick";

const CaveHologram3D = lazy(() => import("../CaveHologram3D"));

/** The carpet art is baked at 0.85 brightness; lights name the mock's raw
 *  ground brightness, so the filter divides the bake back out. */
export function groundFilter(light: TrustLight): string {
  return `brightness(${(light.groundBright / 0.85).toFixed(3)}) saturate(${light.groundSat})`;
}

export function figureFilter(light: TrustLight): string {
  return `brightness(${light.figBright}) saturate(${light.figSat})`;
}

export default function RaceFigure({
  race,
  light,
  unit = "warden",
  className,
  style,
}: {
  race: RaceId | "unbound";
  light: TrustLight;
  unit?: string;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div className={className} style={{ position: "relative", ...style }} aria-hidden="true">
      {light.goldGlow && (
        <div
          className="absolute left-1/2 top-[38%] -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            width: "78%",
            height: "62%",
            background: "radial-gradient(closest-side, rgba(212,175,55,0.5), rgba(212,175,55,0) 72%)",
            filter: "blur(6px)",
          }}
        />
      )}
      <img
        src={raceCarpetSrc(race)}
        alt=""
        draggable={false}
        className="absolute inset-0 h-full w-full select-none object-contain"
        style={{ filter: groundFilter(light) }}
      />
      <img
        src={raceFigureSrc(race, unit)}
        alt=""
        draggable={false}
        className="absolute inset-x-0 bottom-[6%] mx-auto h-[88%] select-none object-contain"
        style={{ filter: `${figureFilter(light)} drop-shadow(0 10px 14px rgba(0,0,0,0.55))` }}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// THE SPIN FIGURE — the details page's standing figure. Where the race has
// a true 3D Warden (Draconians, Nephilim) he stands as the model and turns
// under the finger (the Cave's gesture: drag him sideways to turn him).
// Everywhere else the cut-outs turn through their drawn facings — front,
// side, back — the same drag, the same full turn.
// ---------------------------------------------------------------------------

function facingSrc(race: RaceId, unit: string, facing: number): { src: string; flip: boolean } {
  const f = ((facing % 360) + 360) % 360;
  if (f < 45 || f >= 315) return { src: `/art/battle/units/${race}/${unit}-front.webp`, flip: false };
  if (f < 135) return { src: `/art/battle/units/${race}/${unit}-side.webp`, flip: false };
  if (f < 225) return { src: `/art/battle/units/${race}/${unit}-back.webp`, flip: false };
  return { src: `/art/battle/units/${race}/${unit}-side.webp`, flip: true };
}

export function SpinFigure({
  race,
  modelUrl,
  name,
  height = 340,
}: {
  race: RaceId;
  modelUrl?: string;
  name: string;
  height?: number;
}) {
  const [facing, setFacing] = useState(0);
  const drag = useRef<{ x: number; last: number } | null>(null);
  const onDown = (e: RPointerEvent<HTMLDivElement>) => {
    drag.current = { x: e.clientX, last: e.clientX };
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: RPointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const dx = e.clientX - drag.current.last;
    drag.current.last = e.clientX;
    setFacing((f) => ((f + dx * 0.9) % 360 + 360) % 360);
  };
  const onUp = () => {
    drag.current = null;
  };
  const cut = facingSrc(race, "warden", facing);
  return (
    <div
      className="touch-none select-none"
      style={{ height, cursor: "grab" }}
      data-testid="race-spin-figure"
      role="img"
      aria-label={`${name} — drag to turn him`}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      {modelUrl ? (
        <Suspense
          fallback={
            <img src={raceFigureSrc(race)} alt="" draggable={false} className="mx-auto h-full object-contain" />
          }
        >
          <CaveHologram3D
            modelUrl={modelUrl}
            facing={facing}
            fallbackSrc={raceFigureSrc(race)}
            alt={`${name} in 3D — drag him to turn him`}
            className="block h-full w-full"
            style={{ filter: "drop-shadow(0 0 18px rgba(96,180,255,.35)) drop-shadow(0 8px 10px rgba(0,0,0,.6))" }}
          />
        </Suspense>
      ) : (
        <img
          src={cut.src}
          alt=""
          draggable={false}
          className="mx-auto h-full object-contain"
          style={{
            transform: cut.flip ? "scaleX(-1)" : undefined,
            filter: "drop-shadow(0 10px 14px rgba(0,0,0,0.55))",
          }}
        />
      )}
    </div>
  );
}
