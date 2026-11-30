// GESTURE ART — the camera lesson's teaching pictures (owner,
// Nov 19 2026: his Explain-With-Art law applied to the lesson
// itself). Each camera step stands with one of these diagrams on the
// lesson card: the move DRAWN, animated, looping — two finger dots
// on a dark board for touch (twisting for rotate, sliding together
// for tilt, spreading for zoom), a drawn mouse for the mouse legs
// (wheel, drag, lit right button). One short adjutant line names the
// move; the picture carries the teaching. The proof bar the owner
// set: a stranger could copy the move from the picture alone, with
// the sound off and the text covered.
//
// Small reusable drawn components — inline SVG in the game's marks
// (amber on dark), CSS-keyframe animation, no stock icons, no emoji.
import type { CSSProperties } from "react";

export type GestureMove = "tilt" | "rotate" | "zoom" | "move";
export type GestureDevice = "touch" | "mouse";

const AMBER = "#f59e0b";
const AMBER_SOFT = "rgba(245,158,11,0.55)";
const FINGER = "#fbbf24";
const FINGER_CORE = "#92400e";

/** One fingertip from above: a filled dot with its print swirl —
 *  two of these together read unmistakably as two fingers. */
function Finger({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r="11" fill={FINGER} opacity="0.95" />
      <path
        d="M -5.5 2.5 A 6 6 0 1 1 5.5 -2.5 A 4.2 4.2 0 1 0 -3.5 3.5"
        fill="none"
        stroke={FINGER_CORE}
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.85"
      />
      <circle r="1.7" fill={FINGER_CORE} opacity="0.9" />
    </g>
  );
}

/** A straight double-headed arrow (the tilt / slide direction). */
function StraightArrow({ x, y1, y2, vertical = true }: { x: number; y1: number; y2: number; vertical?: boolean }) {
  if (vertical) {
    return (
      <g stroke={AMBER} strokeWidth="3" strokeLinecap="round" fill={AMBER}>
        <line x1={x} y1={y1 + 7} x2={x} y2={y2 - 7} />
        <polygon points={`${x},${y1} ${x - 5},${y1 + 9} ${x + 5},${y1 + 9}`} stroke="none" />
        <polygon points={`${x},${y2} ${x - 5},${y2 - 9} ${x + 5},${y2 - 9}`} stroke="none" />
      </g>
    );
  }
  return (
    <g stroke={AMBER} strokeWidth="3" strokeLinecap="round" fill={AMBER}>
      <line x1={y1 + 7} y1={x} x2={y2 - 7} y2={x} />
      <polygon points={`${y1},${x} ${y1 + 9},${x - 5} ${y1 + 9},${x + 5}`} stroke="none" />
      <polygon points={`${y2},${x} ${y2 - 9},${x - 5} ${y2 - 9},${x + 5}`} stroke="none" />
    </g>
  );
}

/** Curved arrows following a twist — one over the top, one under. */
function TwistArrows() {
  return (
    <g stroke={AMBER} strokeWidth="3" strokeLinecap="round" fill={AMBER} className="ga-pulse">
      <path d="M 66 40 A 46 30 0 0 1 148 34" fill="none" />
      <polygon points="156,33 143,29 146,41" stroke="none" />
      <path d="M 154 88 A 46 30 0 0 1 72 94" fill="none" />
      <polygon points="64,95 77,99 74,87" stroke="none" />
    </g>
  );
}

/** The drawn mouse: body, split buttons, a wheel. `litRight` fills
 *  the right button amber — the right-drag legs' whole point. */
function Mouse({ litRight = false, wheelHot = false }: { litRight?: boolean; wheelHot?: boolean }) {
  return (
    <g transform="translate(110 64)">
      <rect x="-18" y="-28" width="36" height="56" rx="16" fill="#11151d" stroke="#d4d4d8" strokeWidth="2" />
      <line x1="0" y1="-28" x2="0" y2="-8" stroke="#d4d4d8" strokeWidth="1.6" />
      <line x1="-18" y1="-8" x2="18" y2="-8" stroke="#3f3f46" strokeWidth="1.4" />
      {litRight && (
        <path
          d="M 0 -28 L 7 -28 A 16 16 0 0 1 18 -13 L 18 -8 L 0 -8 Z"
          fill={AMBER}
          className="ga-pulse"
        />
      )}
      <rect
        x="-3.5"
        y="-21"
        width="7"
        height="12"
        rx="3"
        fill={wheelHot ? AMBER : "#71717a"}
        className={wheelHot ? "ga-wheel" : undefined}
      />
    </g>
  );
}

const KEYFRAMES = `
  .ga-tilt { animation: ga-tilt 2.6s ease-in-out infinite; }
  @keyframes ga-tilt { 0%,100% { transform: translateY(-13px); } 50% { transform: translateY(13px); } }
  .ga-rot { animation: ga-rot 3.2s ease-in-out infinite; transform-box: view-box; transform-origin: 110px 64px; }
  @keyframes ga-rot { 0%,100% { transform: rotate(-27deg); } 50% { transform: rotate(27deg); } }
  .ga-zoom-l { animation: ga-zoom-l 2.6s ease-in-out infinite; }
  @keyframes ga-zoom-l { 0%,100% { transform: translateX(11px); } 50% { transform: translateX(-17px); } }
  .ga-zoom-r { animation: ga-zoom-r 2.6s ease-in-out infinite; }
  @keyframes ga-zoom-r { 0%,100% { transform: translateX(-11px); } 50% { transform: translateX(17px); } }
  .ga-slide { animation: ga-slide 2.8s ease-in-out infinite; }
  @keyframes ga-slide { 0%,100% { transform: translateX(-24px); } 50% { transform: translateX(24px); } }
  .ga-pulse { animation: ga-pulse 1.6s ease-in-out infinite; }
  @keyframes ga-pulse { 0%,100% { opacity: 0.45; } 50% { opacity: 1; } }
  .ga-wheel { animation: ga-wheel 1.4s ease-in-out infinite; }
  @keyframes ga-wheel { 0%,100% { transform: translateY(-2.5px); } 50% { transform: translateY(2.5px); } }
  .ga-bob { animation: ga-bob 1.4s ease-in-out infinite; }
  @keyframes ga-bob { 0%,100% { transform: translateY(-4px); } 50% { transform: translateY(4px); } }
  @media (prefers-reduced-motion: reduce) {
    .ga-tilt, .ga-rot, .ga-zoom-l, .ga-zoom-r, .ga-slide, .ga-pulse, .ga-wheel, .ga-bob { animation: none; }
  }
`;

const boardStyle: CSSProperties = { display: "block", width: "100%", height: "auto" };

export default function GestureArt({ move, device }: { move: GestureMove; device: GestureDevice }) {
  const label =
    device === "touch"
      ? { tilt: "Two fingers drag up or down to tilt", rotate: "Two fingers twist to rotate", zoom: "Pinch two fingers to zoom", move: "One finger drags to move the view" }[move]
      : { tilt: "Right-drag up or down to tilt", rotate: "Right-drag sideways to rotate", zoom: "Roll the wheel to zoom", move: "Drag to move the view" }[move];
  return (
    <svg
      viewBox="0 0 220 128"
      style={boardStyle}
      role="img"
      aria-label={label}
      data-testid={`gesture-art-${device}-${move}`}
    >
      <style>{KEYFRAMES}</style>
      {/* the board: a dark field diagram with a horizon seam */}
      <rect x="2" y="2" width="216" height="124" rx="12" fill="#0a0d13" stroke="rgba(251,191,36,0.28)" strokeWidth="1.5" />
      <line x1="10" y1="46" x2="210" y2="46" stroke="rgba(148,163,184,0.18)" strokeWidth="1" strokeDasharray="3 5" />
      <circle cx="34" cy="100" r="1.6" fill="rgba(148,163,184,0.35)" />
      <circle cx="188" cy="98" r="1.6" fill="rgba(148,163,184,0.35)" />
      <circle cx="52" cy="24" r="1.4" fill="rgba(148,163,184,0.3)" />
      <circle cx="172" cy="26" r="1.4" fill="rgba(148,163,184,0.3)" />

      {device === "touch" && move === "tilt" && (
        <>
          <StraightArrow x={42} y1={30} y2={98} />
          <StraightArrow x={178} y1={30} y2={98} />
          <g className="ga-tilt">
            <Finger x={88} y={64} />
            <Finger x={132} y={64} />
          </g>
        </>
      )}
      {device === "touch" && move === "rotate" && (
        <>
          <TwistArrows />
          <g className="ga-rot">
            <Finger x={84} y={64} />
            <Finger x={136} y={64} />
          </g>
        </>
      )}
      {device === "touch" && move === "zoom" && (
        <>
          <g stroke={AMBER_SOFT} strokeWidth="3" strokeLinecap="round" fill={AMBER_SOFT} className="ga-pulse">
            <line x1="66" y1="64" x2="44" y2="64" />
            <polygon points="36,64 48,58 48,70" stroke="none" />
            <line x1="154" y1="64" x2="176" y2="64" />
            <polygon points="184,64 172,58 172,70" stroke="none" />
          </g>
          <g className="ga-zoom-l">
            <Finger x={92} y={64} />
          </g>
          <g className="ga-zoom-r">
            <Finger x={128} y={64} />
          </g>
        </>
      )}
      {device === "touch" && move === "move" && (
        <>
          <g className="ga-slide">
            <Finger x={110} y={56} />
          </g>
          <StraightArrow x={102} y1={58} y2={162} vertical={false} />
        </>
      )}

      {device === "mouse" && move === "zoom" && (
        <>
          <Mouse wheelHot />
          <g className="ga-bob">
            <StraightArrow x={168} y1={38} y2={90} />
          </g>
        </>
      )}
      {device === "mouse" && move === "move" && (
        <>
          <g className="ga-slide">
            <Mouse />
          </g>
          <StraightArrow x={104} y1={58} y2={162} vertical={false} />
        </>
      )}
      {device === "mouse" && move === "tilt" && (
        <>
          <Mouse litRight />
          <StraightArrow x={44} y1={34} y2={94} />
          <StraightArrow x={176} y1={34} y2={94} />
        </>
      )}
      {device === "mouse" && move === "rotate" && (
        <>
          <TwistArrows />
          <Mouse litRight />
        </>
      )}
    </svg>
  );
}
