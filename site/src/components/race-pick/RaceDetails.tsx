// ============================================================================
// RACE DETAILS — one race up close (owner-graded details mock v2, Nov 26
// 2026: "close but more than that in detail"). Reached by tapping a race
// on the hub; the BACK door to the pick hub stands at the top, always
// (the owner's explicit order).
//
// The figure stands big on the race's own ground — in 3D where the race
// has a model (Draconians, Nephilim: drag him to turn him), the drawn
// facings turning under the same drag everywhere else. Below: the full
// pentagon WITH scores, the four plain blocks (what it is · what it feeds
// your book · how it fights · where it is weak), the troop band standing
// in a row, and the caller's own footer — the CHOOSE door, or the
// founding name + Found door. Layered, no boxes.
// ============================================================================

import type { ReactNode } from "react";
import type { RaceId } from "../../game/types";
import { getRace } from "../../game/races";
import {
  PENTAGON_AXES,
  RACE_PICK,
  RACE_WARDEN_MODELS,
  TROOP_BAND,
  raceCarpetSrc,
  raceFigureSrc,
  type PentagonAxis,
} from "../../game/race-pick";
import { groundFilter } from "./RaceFigure";
import { SpinFigure } from "./RaceFigure";
import RaceStats from "../RaceStats";
import { useT } from "../i18n/I18n";

/** The graded mock's pentagon walk: POWER at the top, then clockwise. */
const PENTAGON_WALK: PentagonAxis[] = ["power", "fleet", "build", "guard", "craft"];

function Pentagon({ race }: { race: RaceId }) {
  const info = RACE_PICK[race];
  const cx = 130;
  const cy = 118;
  const r = 86;
  const pt = (i: number, scale: number): [number, number] => {
    const a = (-90 + i * 72) * (Math.PI / 180);
    return [cx + r * scale * Math.cos(a), cy + r * scale * Math.sin(a)];
  };
  const shape = PENTAGON_WALK.map((axis, i) => pt(i, info.pentagon[axis] / 100).join(",")).join(" ");
  const frame = PENTAGON_WALK.map((_, i) => pt(i, 1).join(",")).join(" ");
  const labelOf = (axis: PentagonAxis) => PENTAGON_AXES.find((a) => a.key === axis)!.label;
  return (
    <svg viewBox="0 0 260 236" className="mx-auto w-full max-w-[340px]" role="img" aria-label={`${info.lean} pentagon scores`}>
      <polygon points={shape} fill="rgba(255,150,60,0.20)" stroke="rgba(255,170,90,0.85)" strokeWidth="2" />
      <polygon points={frame} fill="none" stroke="rgba(210,212,225,0.4)" strokeWidth="1.4" />
      {PENTAGON_WALK.map((axis, i) => {
        const [x, y] = pt(i, 1);
        const [lx, ly] = pt(i, 1.34);
        const top = info.pentagon[axis] === Math.max(...PENTAGON_WALK.map((a) => info.pentagon[a]));
        return (
          <g key={axis}>
            <circle cx={x} cy={y} r="3.4" fill="rgba(225,228,240,0.9)" />
            <text x={lx} y={ly - 2} textAnchor="middle" fontSize="12.5" fontWeight="700" fill={top ? "#ffaa5a" : "#a8acbc"}>
              {labelOf(axis)}
            </text>
            <text x={lx} y={ly + 15} textAnchor="middle" fontSize="13" fontWeight="700" fill="#e1e4f0">
              {info.pentagon[axis]}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export default function RaceDetails({
  race,
  onBack,
  backLabel,
  footer,
}: {
  race: RaceId;
  onBack: () => void;
  backLabel: string;
  footer?: ReactNode;
}) {
  const t = useT();
  const info = RACE_PICK[race];
  const def = getRace(race);
  const model = RACE_WARDEN_MODELS[race];
  const blocks: { head: string; body: string }[] = [
    { head: t("racepick.whatItIs", "WHAT IT IS"), body: info.isLine },
    { head: t("racepick.whatItFeeds", "WHAT IT FEEDS YOUR BOOK"), body: info.feedsLine },
    { head: t("racepick.howItFights", "HOW IT FIGHTS"), body: info.fightsLine },
    { head: t("racepick.whereWeak", "WHERE IT IS WEAK"), body: info.weakLine },
  ];
  return (
    <div data-testid={`race-details-${race}`} className="relative mx-auto w-full max-w-[760px] px-4 pb-10">
      {/* the race's ground, standing behind the whole page, faded to nothing */}
      <img
        src={raceCarpetSrc(race)}
        alt=""
        aria-hidden="true"
        draggable={false}
        className="pointer-events-none absolute inset-x-0 top-16 mx-auto w-full max-w-[720px] select-none"
        style={{ filter: `${groundFilter({ groundBright: 0.62, groundSat: 1, figBright: 1, figSat: 1, goldGlow: false })}`, opacity: 0.9 }}
      />
      <div className="relative">
        <div className="flex items-center justify-between gap-3 pt-4">
          <button
            type="button"
            data-testid="race-details-back"
            onClick={onBack}
            className="flex min-h-[48px] items-center rounded-full bg-black/55 px-5 text-sm font-bold text-gray-100 transition hover:bg-black/80"
            style={{ textShadow: "0 2px 8px rgba(0,0,0,0.9)" }}
          >
            ← {backLabel}
          </button>
          <span className="text-[11px] uppercase tracking-[0.24em] text-gray-400">
            {t("racepick.detailsKicker", "The race up close")}
          </span>
        </div>

        <h2
          className="mt-3 text-center text-4xl font-black uppercase tracking-wide sm:text-5xl"
          style={{ color: def.accentText, textShadow: "0 3px 14px rgba(0,0,0,0.95)" }}
        >
          {def.name.replace(/^The /, "")}
        </h2>
        <p className="mt-2 text-center text-base text-gray-200" style={{ textShadow: "0 2px 8px rgba(0,0,0,0.95)" }}>
          {info.leanLine} · {t("racepick.home", "Home:")} {def.homeRegion}
        </p>

        <div className="mt-2">
          <SpinFigure race={race} modelUrl={model} name={def.name} height={330} />
          <p className="text-center text-[11px] text-sky-200/70" style={{ textShadow: "0 2px 8px rgba(0,0,0,0.95)" }}>
            {model
              ? t("racepick.spin3d", "He stands here in 3D — drag him to turn him.")
              : t("racepick.spin2d", "Drag him to turn him — front, side, and back.")}
          </p>
        </div>

        <div className="mt-4">
          <Pentagon race={race} />
        </div>

        <div className="mx-auto mt-2 max-w-[560px] space-y-5 text-center">
          {blocks.map((b) => (
            <div key={b.head}>
              <p className="text-[12px] font-bold uppercase tracking-[0.22em]" style={{ color: "#ffaa5a" }}>
                {b.head}
              </p>
              <p className="mt-1 text-[15px] leading-relaxed text-gray-100" style={{ textShadow: "0 2px 8px rgba(0,0,0,0.95)" }}>
                {b.body}
              </p>
            </div>
          ))}
          <p className="text-sm italic leading-relaxed text-amber-200/85" style={{ textShadow: "0 2px 8px rgba(0,0,0,0.95)" }}>
            {def.flavorQuote}
          </p>
        </div>

        <div className="mt-8">
          <p className="text-center text-[12px] font-bold uppercase tracking-[0.22em]" style={{ color: "#ffaa5a" }}>
            {t("racepick.theBand", "THE BAND")}
          </p>
          <div className="mt-3 flex items-end justify-center gap-1.5 sm:gap-3">
            {TROOP_BAND.map(({ unit, label }) => (
              <figure key={unit} className="w-[13%] min-w-[40px] text-center">
                <img
                  src={raceFigureSrc(race, unit)}
                  alt={`${def.name} ${label}`}
                  loading="lazy"
                  draggable={false}
                  className="mx-auto h-16 object-contain sm:h-24"
                  style={{ filter: "drop-shadow(0 6px 8px rgba(0,0,0,0.6))" }}
                />
                <figcaption className="mt-1 text-[10px] text-gray-300 sm:text-[11px]">{label}</figcaption>
              </figure>
            ))}
          </div>
        </div>

        <div className="mx-auto mt-8 max-w-[560px]">
          <RaceStats race={def} />
        </div>

        {footer && <div className="mt-8">{footer}</div>}
      </div>
    </div>
  );
}
