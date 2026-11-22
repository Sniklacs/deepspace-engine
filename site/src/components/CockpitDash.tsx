// ============================================================================
// THE COCKPIT DASH — the seat's own furniture (owner doctrine,
// Nov 8 2026; built Nov 9 2026 on his "build and pour it all").
//
// Hans's rulings, as built:
//   · THE WHEEL TURNS. Seated in the buggy, first person, the wheel
//     stands in the dash and TURNS with the steering — driven by the
//     very steerIn value stepBuggy steps on (GroundView publishes it
//     to the frame record every frame; this component's rAF chases
//     it through game/ground/cockpit-dash's follow law, so the turn
//     is animated, weighted, and never decorative). The ship's helm
//     wears the YOKE from his heart-approved helm plate — same
//     input, shorter arc.
//   · THE RADAR IS IN THE DASH. The scope sits in a riveted
//     binnacle raised off the dash plate — drawn INTO the cockpit,
//     never a floating window: no chrome, no drag, no close. The
//     glass is the ONE shared renderer (RadarDiscGlass) — the same
//     marks, colour law and tap-to-designate seam as the standing
//     disc, which stands DOWN while the cockpit stands (one radar
//     on the surface; its own state is untouched and returns with
//     the seat). Taps act: a mark designates (the spoke wheel
//     answers, as everywhere), the glass itself expands the scope
//     inside its binnacle, and a designation SETS THE COURSE — the
//     binnacle reads its bearing + distance back, or, for an enemy
//     presence, its sector and the no-fix word (presence law).
//   · INSTRUMENTS ARE DRAWN IN. Speed, the active power source and
//     its whole packs aboard (the burn build's read — SILENT while
//     she runs on battery), the reserve, the ship's altitude and
//     mode: all read off the seat's live truth, in the plate's own
//     language — riveted scrap panels, amber words, the scope's
//     green glow (the helm plate Hans heart-approved is the seed).
//   · It is NOT a window. Nothing here drags, minimizes or closes;
//     the ways out of the cockpit view are the seat's own standing
//     doors — the Camera button (to third person) and JUMP OUT /
//     Step out — which stand untouched beside it. Under the hot
//     switch the whole dash hides with the chrome (the mini disc,
//     ghost stick, fire and supply count are the survivors, as
//     ruled). The Display dials price its sizes (--hud-s) and its
//     words (--hud-ts) like every surface.
// ============================================================================

import { useEffect, useRef, useState } from "react";
import type { MutableRefObject } from "react";
import { useDeviceSettings, useT } from "./i18n/I18n";
import { RadarDiscGlass } from "./GroundRadarDisc";
import type { RadarDiscModel } from "../game/ground/ground-radar-disc";
import {
  cockpitPowerRead,
  relBearingDeg,
  stepWheelAngle,
  wheelTargetDeg,
  yokePushPx,
  yokeRollDeg,
  type CockpitCourse,
  type CockpitFrame,
  type CockpitSeat,
} from "../game/ground/cockpit-dash";

interface DashSnap {
  speedKmh: number;
  altitudeM: number;
  shipMode: string;
  latched: boolean;
  power: ReturnType<typeof cockpitPowerRead> | null;
  /** VEHICLE HIT POINTS (Nov 12 2026): the hull, in points, with the
   *  share left — the color follows the share (sound / hurt /
   *  critical / wrecked), so near death reads near death. */
  hull: { points: number; maxPoints: number; frac: number } | null;
}

function readSnap(frame: CockpitFrame): DashSnap {
  return {
    speedKmh: Math.round(Math.abs(frame.speedMps) * 3.6),
    altitudeM: Math.round(frame.altitudeM),
    shipMode: frame.shipMode,
    latched: frame.latched,
    power: frame.power ? cockpitPowerRead(frame.power, frame.tank) : null,
    hull: frame.hull
      ? {
          points: frame.hull.points,
          maxPoints: frame.hull.maxPoints,
          frac: frame.hull.maxPoints > 0 ? Math.max(0, Math.min(1, frame.hull.points / frame.hull.maxPoints)) : 0,
        }
      : null,
  };
}

/** Four rivets, one per corner — the plate language (the helm plate
 *  is patched, taped, riveted scrap; the dash wears the same make). */
function Rivets() {
  const dot = "absolute h-[5px] w-[5px] rounded-full bg-white/25 shadow-[inset_0_1px_1px_rgba(0,0,0,0.8)]";
  return (
    <>
      <span aria-hidden="true" className={`${dot} left-[5px] top-[5px]`} />
      <span aria-hidden="true" className={`${dot} right-[5px] top-[5px]`} />
      <span aria-hidden="true" className={`${dot} bottom-[5px] left-[5px]`} />
      <span aria-hidden="true" className={`${dot} bottom-[5px] right-[5px]`} />
    </>
  );
}

const PLATE_BG =
  "linear-gradient(180deg, rgba(43,47,54,0.96) 0%, rgba(23,25,29,0.97) 78%), radial-gradient(120% 160% at 50% 0%, rgba(251,191,36,0.10), transparent 60%)";

export default function CockpitDash({
  seat,
  frameRef,
  model,
  course,
  onMarkTap,
}: {
  seat: CockpitSeat;
  /** The live per-frame record (GroundView writes; the dash reads). */
  frameRef: MutableRefObject<CockpitFrame>;
  /** The standing disc model (the tick's own build) — the glass is
   *  the same picture the standing disc draws. Null until the first
   *  tick lands: the binnacle stands dark, never absent. */
  model: RadarDiscModel | null;
  /** The set course, resolved from the standing designation. */
  course: CockpitCourse | null;
  /** A tap on a mark names it — GroundView's resolveMarkTap, the
   *  same seam the standing disc feeds. */
  onMarkTap: (mark: { kind: string; id: string }) => void;
}) {
  const t = useT();
  const wheelGroupRef = useRef<SVGGElement | null>(null);
  const wheelWrapRef = useRef<HTMLDivElement | null>(null);
  const angleRef = useRef(0);
  const [snap, setSnap] = useState<DashSnap>(() => readSnap(frameRef.current));
  const [expanded, setExpanded] = useState(false);

  // THE WHEEL'S LIFE: one rAF — chase the steer input through the
  // follow law and write the rotation straight onto the drawing
  // (no React render per frame); the words (speed, power, mode)
  // refresh on a short beat from the same record.
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let acc = 1;
    const loop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      // THE SHIP'S YOKE FOLLOWS THE STICK (jet stick, Nov 10 2026):
      // in the ship seat the rotation target is the BANK the stick
      // produced, and the wrap rides push/pull with the PITCH; the
      // buggy's wheel still reads the steer input, as it always did.
      const target = seat === "ship" ? yokeRollDeg(frameRef.current.bank) : wheelTargetDeg(frameRef.current.steer, seat);
      angleRef.current = stepWheelAngle(angleRef.current, target, dt);
      const g = wheelGroupRef.current;
      if (g) g.setAttribute("transform", `rotate(${angleRef.current.toFixed(1)} 0 0)`);
      const wrap = wheelWrapRef.current;
      if (wrap) {
        wrap.dataset.angle = angleRef.current.toFixed(1);
        const push = seat === "ship" ? yokePushPx(frameRef.current.pitch) : 0;
        wrap.dataset.pitch = (frameRef.current.pitch ?? 0).toFixed(2);
        wrap.style.transform = `translateY(${push.toFixed(1)}px)`;
      }
      acc += dt;
      if (acc >= 0.15) {
        acc = 0;
        setSnap(readSnap(frameRef.current));
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [frameRef, seat]);

  const word = { fontSize: "max(10px, calc(0.6875rem * var(--hud-ts)))" } as const;
  const bigWord = { fontSize: "max(17px, calc(1.375rem * var(--hud-ts)))" } as const;
  // THE RADAR'S OWN SIZE (owner, Nov 15 2026 — "sizable by
  // itself"): the binnacle's two stands (6.4rem / 10.5rem) are
  // priced by the player's radar factor, NOT the HUD dial — the
  // same stored number as the ground disc, so the radar he sized
  // on the ground is the radar that stands in the dash. The vw
  // caps stay: the dash's geometry is not the player's to break.
  const device = useDeviceSettings();
  const radarSize = expanded
    ? `min(${Math.round(168 * device.radarScale)}px, 42vw)`
    : `min(${Math.round(102 * device.radarScale)}px, 26vw)`;
  const wheelSize = "min(calc(7.6rem * var(--hud-s)), 30vw)";

  const markWord = (kind: string): string => {
    switch (kind) {
      case "contact": return t("cockpit.mark.contact", "Target");
      case "presence": return t("cockpit.mark.presence", "Enemy presence");
      case "door": return t("cockpit.mark.door", "The door");
      case "turret": return t("cockpit.mark.turret", "Turret");
      case "buggy": return t("cockpit.mark.buggy", "Buggy");
      case "ship": return t("cockpit.mark.ship", "Command ship");
      case "squad": return t("cockpit.mark.squad", "Squad");
      case "avatar": return t("cockpit.mark.avatar", "Avatar");
      case "base": return t("cockpit.mark.base", "Forward base");
      case "bunker": return t("cockpit.mark.bunker", "Bunker");
      case "waypoint": return t("cockpit.mark.waypoint", "Waypoint");
      default: return t("cockpit.mark.contact", "Target");
    }
  };

  const courseRel = course && model ? relBearingDeg(course.absDeg, model.headingDeg) : null;

  const shipState =
    seat === "ship"
      ? snap.shipMode === "flying"
        ? t("cockpit.shipFlying", "FLYING")
        : snap.shipMode === "landing"
          ? t("cockpit.shipLanding", "LANDING")
          : t("cockpit.shipParked", "PARKED")
      : snap.speedKmh > 0
        ? t("cockpit.rolling", "ROLLING")
        : t("cockpit.stopped", "STOPPED");

  return (
    <div data-testid="cockpit-dash" className="pointer-events-none absolute inset-0 z-30">
      {/* THE PLATE — the dash itself: a riveted scrap slab across
          the bottom center, the helm plate's make. The stick's home
          (left) and the seat's own doors (right: JUMP OUT, Camera,
          fire) stand clear of it; it takes no taps of its own. */}
      <div
        aria-hidden="true"
        className="absolute bottom-0 left-1/2 -translate-x-1/2 rounded-t-2xl border border-b-0 border-white/15 shadow-[0_-6px_24px_rgba(0,0,0,0.55)]"
        style={{ width: "min(32rem, 96vw)", height: "calc(4.9rem * var(--hud-s))", background: PLATE_BG }}
      >
        <Rivets />
      </div>

      {/* THE WHEEL POD — the wheel (or the helm's yoke) standing on
          the plate, its hub carrying the seat's name. */}
      <div className="absolute bottom-[calc(2.1rem*var(--hud-s))] left-1/2 flex -translate-x-[56%] flex-col items-center">
        <span
          className="mb-0.5 rounded border border-white/15 px-1.5 py-px font-black tracking-[0.18em] text-amber-100/90"
          style={{ ...word, background: "rgba(10,10,12,0.72)" }}
        >
          {seat === "buggy" ? t("cockpit.helmBuggy", "BUGGY") : t("cockpit.helmShip", "COMMAND SHIP")}
          {snap.latched && <span className="ml-1.5 text-sky-300">⚡ {t("veh.autoTag", "AUTO")}</span>}
        </span>
        <div ref={wheelWrapRef} data-testid="cockpit-wheel" data-angle="0" className="relative" style={{ width: wheelSize, height: wheelSize }}>
          {seat === "buggy" ? (
            <svg viewBox="-50 -50 100 100" className="h-full w-full drop-shadow-[0_4px_10px_rgba(0,0,0,0.6)]" aria-hidden="true">
              <g ref={wheelGroupRef}>
                {/* rim + spokes, one turning piece */}
                <circle cx={0} cy={0} r={42} fill="none" stroke="#8f9aa6" strokeWidth={7.5} />
                <circle cx={0} cy={0} r={42} fill="none" stroke="rgba(0,0,0,0.5)" strokeWidth={1.6} strokeDasharray="3 5" />
                {[0, 120, 240].map((deg) => (
                  <g key={deg} transform={`rotate(${deg})`}>
                    <rect x={-3.6} y={-41} width={7.2} height={29} rx={2.4} fill="#67727f" stroke="rgba(0,0,0,0.45)" strokeWidth={0.8} />
                  </g>
                ))}
                <circle cx={0} cy={0} r={13} fill="#22262c" stroke="#9aa7b4" strokeWidth={2.2} />
                <circle cx={0} cy={0} r={4.5} fill="#39424d" />
                {/* the top mark — the turn reads off it at a glance */}
                <polygon points="0,-47.5 4.4,-39.5 -4.4,-39.5" fill="#fbbf24" />
              </g>
            </svg>
          ) : (
            <svg viewBox="-50 -50 100 100" className="h-full w-full drop-shadow-[0_4px_10px_rgba(0,0,0,0.6)]" aria-hidden="true">
              {/* the fixed column the yoke rides on */}
              <rect x={-5} y={26} width={10} height={22} rx={2} fill="#22262c" stroke="rgba(255,255,255,0.18)" strokeWidth={0.8} />
              <g ref={wheelGroupRef}>
                {/* THE YOKE (the helm plate's own shape): a bar with
                    a grip at each end and the boss in the middle */}
                <rect x={-45} y={-7} width={90} height={14} rx={7} fill="#39424d" stroke="rgba(0,0,0,0.5)" strokeWidth={1} />
                <rect x={-45} y={-17} width={13} height={34} rx={5.5} fill="#59636f" stroke="rgba(0,0,0,0.5)" strokeWidth={1} />
                <rect x={32} y={-17} width={13} height={34} rx={5.5} fill="#59636f" stroke="rgba(0,0,0,0.5)" strokeWidth={1} />
                <rect x={-13} y={-13} width={26} height={26} rx={3.5} fill="#22262c" stroke="#9aa7b4" strokeWidth={1.8} />
                <polygon points="0,-24 4,-17 -4,-17" fill="#fbbf24" />
              </g>
            </svg>
          )}
        </div>
      </div>

      {/* THE GAUGE ROW — on the plate, left of the wheel: SPEED.
          Right of the wheel: POWER (the burn's own read). Words
          ride --hud-ts, boxes ride --hud-s (the Display dials). */}
      <div className="absolute bottom-[calc(0.55rem*var(--hud-s))] left-1/2 flex w-[min(30rem,92vw)] -translate-x-1/2 items-end justify-between">
        <div data-testid="cockpit-speed" className="flex min-w-[5.5rem] flex-col items-start leading-none">
          <span className="font-black tabular-nums text-amber-50" style={bigWord}>
            {snap.speedKmh}
            <span className="ml-1 font-bold text-amber-100/60" style={word}>
              {t("cockpit.speedUnit", "km/h")}
            </span>
          </span>
          <span className="mt-0.5 font-bold tracking-[0.14em] text-sky-100/75" style={word}>
            {shipState}
          </span>
          {seat === "ship" && (
            <span className="font-semibold text-sky-100/60" style={word}>
              {t("cockpit.altitude", "ALT {m} M", { m: snap.altitudeM })}
            </span>
          )}
        </div>
        <div data-testid="cockpit-power" className="flex min-w-[5.5rem] flex-col items-end leading-none">
          {snap.power ? (
            <>
              <span className="font-black text-amber-50" style={bigWord}>
                {snap.power.active === "battery" ? "🔋" : "⛽"}{" "}
                <span data-testid="cockpit-power-count">{snap.power.activeWhole}</span>
                <span className="ml-1 font-bold text-amber-100/60" style={word}>
                  {snap.power.active === "battery"
                    ? t("cockpit.cells", "CELLS")
                    : t("cockpit.packs", "PACKS")}
                </span>
              </span>
              <span className="mt-0.5 font-bold tracking-[0.14em] text-sky-100/75" style={word}>
                {snap.power.active === "battery"
                  ? t("ground.supply.battery", "Battery")
                  : t("ground.supply.fuel", "Fuel")}
                {snap.power.silent && (
                  <span className="ml-1.5 text-emerald-300">{t("ground.supply.silent", "silent")}</span>
                )}
                {snap.power.otherWhole > 0 && (
                  <span className="ml-1.5 text-white/55">
                    {t("cockpit.reserve", "+{n} reserve", { n: snap.power.otherWhole })}
                  </span>
                )}
              </span>
              {/* the tank's own bar: the active source's fill */}
              <span className="mt-1 block h-[5px] w-[5.5rem] overflow-hidden rounded bg-white/15">
                <span
                  className={`block h-full ${snap.power.dead ? "bg-red-400" : snap.power.silent ? "bg-emerald-300" : "bg-amber-300"}`}
                  style={{ width: `${Math.round(snap.power.activeFrac * 100)}%` }}
                />
              </span>
              {/* BOTH TANKS AT A GLANCE (stranded-recovery fix,
                  Nov 22 2026): the plain ledger on the helm itself —
                  have X of Y per tank, the word EMPTY at zero, so a
                  man can tell he is out of gas where he sits. */}
              <span className="mt-1 text-right font-semibold text-sky-100/75" style={word} data-testid="cockpit-tank-line">
                {t("cockpit.tankLine", "Fuel {f} of {ft}{fe} · Battery {b} of {bt}{be}", {
                  f: String(Math.round(snap.power.fuel * 10) / 10),
                  ft: String(snap.power.fuelTank),
                  fe: snap.power.fuel <= 0 ? ` — ${t("tank.empty", "EMPTY")}` : "",
                  b: String(Math.round(snap.power.battery * 10) / 10),
                  bt: String(snap.power.batteryTank),
                  be: snap.power.battery <= 0 ? ` — ${t("tank.empty", "EMPTY")}` : "",
                })}
              </span>
              {snap.power.dead && (
                <span className="mt-1 max-w-[11rem] text-right font-semibold text-red-200" style={word}>
                  {t("ground.power.dead", "She's dry — no fuel, no charge. Load packs from the stores, or walk.")}
                </span>
              )}
            </>
          ) : (
            <span className="font-bold text-white/50" style={word}>
              —
            </span>
          )}
          {/* THE HULL (Nov 12 2026): hit points beside the tank —
              the number the owner reads at a glance, the bar colored
              by what's left: she reads hurt before she reads dead. */}
          {snap.hull && (
            <div data-testid="cockpit-hull" className="mt-1.5 flex flex-col items-end leading-none">
              <span className="font-black text-amber-50" style={bigWord}>
                🛡 <span data-testid="cockpit-hull-points">{snap.hull.points}</span>
                <span className="ml-1 font-bold text-amber-100/60" style={word}>
                  / {snap.hull.maxPoints} {t("cockpit.hull", "HULL")}
                </span>
              </span>
              <span className="mt-1 block h-[5px] w-[5.5rem] overflow-hidden rounded bg-white/15">
                <span
                  className={`block h-full ${
                    snap.hull.points <= 0
                      ? "bg-red-500"
                      : snap.hull.frac <= 0.25
                        ? "bg-red-400"
                        : snap.hull.frac <= 0.5
                          ? "bg-amber-300"
                          : "bg-emerald-300"
                  }`}
                  style={{ width: `${Math.round(snap.hull.frac * 100)}%` }}
                />
              </span>
            </div>
          )}
        </div>
      </div>

      {/* THE BINNACLE — the scope raised off the plate's right
          shoulder, drawn INTO the dash (the helm plate's green
          scope, in the dash, labeled with its rim). A tap on the
          glass expands it in place; a tap on a mark designates —
          the same resolveMarkTap the standing disc feeds. */}
      <div
        className="absolute flex flex-col items-center"
        style={{ left: "56%", bottom: "calc(5.7rem * var(--hud-s))" }}
      >
        <button
          type="button"
          data-testid="cockpit-radar"
          aria-label={expanded ? t("cockpit.collapse", "Shrink the cockpit radar") : t("cockpit.expand", "Expand the cockpit radar")}
          onClick={() => setExpanded((v) => !v)}
          className="pointer-events-auto relative block rounded-full"
          style={{
            width: radarSize,
            height: radarSize,
            padding: "max(4px, calc(0.3rem * var(--hud-s)))",
            background: "radial-gradient(circle at 50% 38%, #3a4149 0%, #1b1e23 72%)",
            border: "1px solid rgba(255,255,255,0.22)",
            boxShadow: "0 0 0 2px rgba(0,0,0,0.55), 0 0 18px rgba(74,222,128,0.28), inset 0 0 12px rgba(0,0,0,0.6)",
          }}
        >
          <span className="block h-full w-full overflow-hidden rounded-full bg-[#02100a]">
            {model ? (
              <RadarDiscGlass model={model} onMarkTap={onMarkTap} />
            ) : (
              <span className="block h-full w-full rounded-full bg-[radial-gradient(circle,rgba(74,222,128,0.14)_0%,rgba(2,16,10,1)_70%)]" />
            )}
          </span>
        </button>
        <span
          className="mt-1 rounded border border-white/15 px-1.5 py-px font-black tracking-[0.18em] text-emerald-100/90"
          style={{ ...word, background: "rgba(6,14,10,0.82)" }}
        >
          {t("cockpit.radar", "RADAR")}
          {model ? ` — ${t("cockpit.radarRim", "RIM {m} M", { m: Math.round(model.rimM) })}` : ""}
        </span>
        {/* THE COURSE — set by designating a mark (here, or on any
            radar); read back as a bearing to steer by. A presence
            reads its sector and the no-fix word — never a distance
            (presence, not precision). */}
        {course && (
          <span
            data-testid="cockpit-course"
            className="mt-1 flex items-center gap-1.5 rounded border border-amber-200/25 px-1.5 py-px font-bold text-amber-100"
            style={{ ...word, background: "rgba(12,10,4,0.85)" }}
          >
            {courseRel !== null && (
              <span
                aria-hidden="true"
                className="inline-block text-amber-300"
                style={{ transform: `rotate(${courseRel.toFixed(0)}deg)` }}
              >
                ▲
              </span>
            )}
            <span>
              {markWord(course.markKind)}
              {course.kind === "point"
                ? ` · ${Math.round(course.distM)} m · ${Math.round(course.absDeg)}°`
                : ` · ~${Math.round(course.absDeg)}° · ${t("cockpit.coursePresence", "presence only — no fix")}`}
            </span>
          </span>
        )}
      </div>
    </div>
  );
}
