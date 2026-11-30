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
//
// THE LAB SKIN ON THE REAL SEAT (rooms 5+6 integration, Nov 23 2026):
// where the Lab painting exists for this world (Draconians), the
// painting itself frames the seat — its glass is transparent, so
// the REAL ground/flight stands behind it, never the Lab's mock
// world. The cut-outs ride at their painted seats and work the
// real controls through GroundView's hands (see play/GroundView):
//   · BUGGY — the wheel cut TURNS with the real steer and can be
//     DRAGGED to steer (its channel sums into the judges' steerIn);
//     the throttle cut rides the real drive input; the aim stick
//     cut tilts with the real aim (look vs heading), its drag aims
//     through the look pipeline, and FIRE SITS ON THE STICK — the
//     same press core as the fire pad (hold to fire, double-tap
//     auto, pack gate spoken). Painted gauge faces (SPEED / FUEL /
//     HULL hubs) carry live needles off the frame record.
//   · SHIP — the Green Halo skin: the jet stick cut rolls/pushes
//     with the real pitch/bank; the thrust lever cut is DRAGGED to
//     set the real throttle (and rides it when keys/autopilot set
//     it); painted dash buttons COMMS / NAV / SYS / WEAP fire the
//     seat's real verbs (comms window / nav book / seat recovery /
//     logistics wheel — FLARE and STEALTH have no verb in the game
//     today and carry NO hotspot: named gaps, never dead buttons);
//     the painted bottom LCDs carry real ALT / SPD / HULL / PWR
//     (the painting's SHIELD seat carries hull and its HEAT seat
//     carries power — this ship has no shield or heat state; the
//     words under the values say what they are); painted TEMP /
//     PWR gauges carry needles (load = throttle, PWR = tank frac);
//     radar top-left in its painted binnacle, tap to expand;
//     FIRE stands alone and is PLAYER-MOVABLE (press-and-drag
//     re-seats it; the place persists per device); the SNAPBACK
//     switch is drawn and real — it writes the device record's
//     stickSnapback, which gates the camera snapback in the loop.
// Other races have no cockpit painting (art owed, checkpoint):
// they keep the plate dash below, exactly as it stood.
// ============================================================================

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { MutableRefObject, PointerEvent as RPointerEvent } from "react";
import { useDeviceSettings, useT } from "./i18n/I18n";
import { setDeviceStickSnapback } from "../game/i18n/device";
import { RadarDiscGlass } from "./GroundRadarDisc";
import type { RadarDiscModel } from "../game/ground/ground-radar-disc";
import {
  BUGGY_COCKPIT_CUTS,
  SHIP_COCKPIT_CUTS,
  roomSkinResolution,
} from "../game/rooms-art";
import {
  cockpitPowerRead,
  leverTravelPct,
  needleDeg,
  relBearingDeg,
  speedFrac,
  BUGGY_SPEED_PEG_KMH,
  stickTiltDeg,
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

/** The Lab paintings' natural frame — every painted seat below is a
 *  % of THIS box, so the furniture tracks the painting wherever
 *  object-cover puts it on the player's screen. */
const SKIN_NATURAL = { w: 1152, h: 2048 };

interface CoverBox { w: number; h: number; ox: number; oy: number }

function coverBox(cw: number, ch: number): CoverBox {
  const s = Math.max(cw / SKIN_NATURAL.w, ch / SKIN_NATURAL.h);
  const w = SKIN_NATURAL.w * s;
  const h = SKIN_NATURAL.h * s;
  return { w, h, ox: (cw - w) / 2, oy: (ch - h) / 2 };
}

type DashButtonId = "comms" | "nav" | "sys" | "weap";

const FIRE_POS_KEY = "unbound-ship-fire-pos";
function loadFirePos(): { x: number; y: number } {
  try {
    const raw = window.localStorage.getItem(FIRE_POS_KEY);
    if (raw) {
      const p = JSON.parse(raw) as { x: number; y: number };
      if (Number.isFinite(p.x) && Number.isFinite(p.y)) return { x: Math.min(0.97, Math.max(0.03, p.x)), y: Math.min(0.95, Math.max(0.05, p.y)) };
    }
  } catch { /* a device that never moved it reads the painted seat */ }
  return { x: 0.895, y: 0.79 };
}

export default function CockpitDash({
  seat,
  frameRef,
  model,
  course,
  onMarkTap,
  autoFire,
  onFireDown,
  onFireUp,
  onSteer,
  onAimDrag,
  onThrottleSet,
  onDashButton,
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
  /** The auto-fire latch's face (GroundView's own state). */
  autoFire?: boolean;
  /** THE TRIGGER — GroundView's firePressCore / fireReleaseCore:
   *  the very press the fire pad speaks. */
  onFireDown?: (nowMs: number) => void;
  onFireUp?: () => void;
  /** The wheel's steering hand: −1..1 while dragged, 0 on release. */
  onSteer?: (v: number) => void;
  /** The aim stick's drag, fed into the look pipeline. */
  onAimDrag?: (dx: number, dy: number, nowMs: number) => void;
  /** The ship's thrust lever: set the real throttle setting 0..1. */
  onThrottleSet?: (v: number) => void;
  /** The ship's painted dash buttons, wired by GroundView. */
  onDashButton?: (id: DashButtonId) => void;
}) {
  const t = useT();
  const wheelGroupRef = useRef<SVGGElement | null>(null);
  const rotorRef = useRef<HTMLElement | null>(null);
  const wheelWrapRef = useRef<HTMLDivElement | null>(null);
  const leverRef = useRef<HTMLElement | null>(null);
  const stickRef = useRef<HTMLElement | null>(null);
  const needleRefs = useRef<(HTMLElement | null)[]>([]);
  const angleRef = useRef(0);
  const [snap, setSnap] = useState<DashSnap>(() => readSnap(frameRef.current));
  const [expanded, setExpanded] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState<CoverBox | null>(null);
  const [firePos, setFirePos] = useState<{ x: number; y: number }>(() => loadFirePos());
  const fireDragRef = useRef<{ id: number; sx: number; sy: number; moved: boolean; fired: boolean } | null>(null);
  const wheelDragRef = useRef<{ id: number; cx: number; cy: number; last: number } | null>(null);
  const leverDragRef = useRef<{ id: number; startY: number; startV: number } | null>(null);
  const aimDragRef = useRef<{ id: number; lx: number; ly: number } | null>(null);

  const skin = roomSkinResolution(seat === "buggy" ? "buggy-cockpit" : "ship-cockpit");
  const hasSkin = skin.source === "lab-painting" && !!skin.url;

  // Track the painting's rendered box (object-cover math) so the
  // cut-outs and needles sit on their painted seats at any size.
  useLayoutEffect(() => {
    if (!hasSkin) return;
    const el = rootRef.current;
    if (!el) return;
    const update = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setBox(coverBox(r.width, r.height));
    };
    update();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [hasSkin]);

  // THE WHEEL'S LIFE: one rAF — chase the steer input through the
  // follow law and write the rotation straight onto the drawing
  // (no React render per frame); the skin's levers, stick and
  // needles ride the same loop off the same record; the words
  // (speed, power, mode) refresh on a short beat.
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let acc = 1;
    const loop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const frame = frameRef.current;
      // THE SHIP'S YOKE FOLLOWS THE STICK (jet stick, Nov 10 2026):
      // in the ship seat the rotation target is the BANK the stick
      // produced, and the wrap rides push/pull with the PITCH; the
      // buggy's wheel still reads the steer input, as it always did.
      const target = seat === "ship" ? yokeRollDeg(frame.bank) : wheelTargetDeg(frame.steer, seat);
      angleRef.current = stepWheelAngle(angleRef.current, target, dt);
      const g = wheelGroupRef.current;
      if (g) g.setAttribute("transform", `rotate(${angleRef.current.toFixed(1)} 0 0)`);
      const rotor = rotorRef.current;
      if (rotor) rotor.style.transform = `rotate(${angleRef.current.toFixed(1)}deg)`;
      const wrap = wheelWrapRef.current;
      if (wrap) {
        wrap.dataset.angle = angleRef.current.toFixed(1);
        const push = seat === "ship" ? yokePushPx(frame.pitch) : 0;
        wrap.dataset.pitch = (frame.pitch ?? 0).toFixed(2);
        wrap.style.transform = `translateY(${push.toFixed(1)}px)`;
      }
      // THE LEVERS: the throttle cut rides the real drive input —
      // the ship's lever stands where her setting stands (unless a
      // hand is on it), the buggy's lever walks its quadrant with
      // the signed throttle the judges step on.
      const lever = leverRef.current;
      if (lever && !leverDragRef.current) {
        const pct = leverTravelPct(frame.throttle, seat === "buggy");
        lever.style.transform = `translateY(${((0.5 - pct) * 34).toFixed(1)}px)`;
      }
      // THE AIM STICK: tilts with the aim against her heading.
      const stick = stickRef.current;
      if (stick && seat === "buggy") {
        stick.style.transform = `rotate(${stickTiltDeg(frame.aimRelDeg).toFixed(1)}deg)`;
      }
      // THE NEEDLES on the painted faces, off the same record.
      const power = frame.power ? cockpitPowerRead(frame.power, frame.tank) : null;
      const fracs =
        seat === "buggy"
          ? [
              speedFrac(Math.abs(frame.speedMps) * 3.6, BUGGY_SPEED_PEG_KMH),
              power ? power.activeFrac : 0,
              frame.hull && frame.hull.maxPoints > 0 ? frame.hull.points / frame.hull.maxPoints : 0,
            ]
          : [leverTravelPct(frame.throttle, false), power ? power.activeFrac : 0];
      needleRefs.current.forEach((el, i) => {
        if (el && fracs[i] !== undefined) el.style.transform = `rotate(${needleDeg(fracs[i]).toFixed(1)}deg)`;
      });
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

  /** A painted seat's on-screen rect, from the cover box (% of the
   *  painting in, px out). Null until the box is measured — the
   *  furniture stands in on the first layout, never misplaced. */
  const seatRect = (xPct: number, yPct: number, wPct: number, hPct: number) =>
    box
      ? {
          left: box.ox + (xPct / 100) * box.w,
          top: box.oy + (yPct / 100) * box.h,
          width: (wPct / 100) * box.w,
          height: (hPct / 100) * box.h,
        }
      : null;

  const needleEl = (i: number, hubXPct: number, hubYPct: number, lenPctOfBox: number) => {
    if (!box) return null;
    const cx = box.ox + (hubXPct / 100) * box.w;
    const cy = box.oy + (hubYPct / 100) * box.h;
    const len = (lenPctOfBox / 100) * box.w;
    return (
      <span
        key={i}
        aria-hidden="true"
        className="pointer-events-none absolute z-20"
        style={{ left: cx, top: cy, width: 0, height: 0 }}
      >
        <span
          ref={(el) => { needleRefs.current[i] = el; }}
          className="absolute block"
          style={{
            left: -1,
            top: -len,
            width: 2.5,
            height: len,
            background: "linear-gradient(180deg, #d9ffe2, #3dff73)",
            borderRadius: 2,
            transformOrigin: "50% 100%",
            boxShadow: "0 0 6px rgba(61,255,115,0.7)",
          }}
        />
        <span className="absolute block rounded-full bg-[#0a1410]" style={{ left: -3.5, top: -3.5, width: 7, height: 7, border: "1px solid rgba(61,255,115,0.6)" }} />
      </span>
    );
  };

  // ---- the wheel's drag-to-steer (buggy, skin path) -------------------------
  const wheelDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (!onSteer) return;
    const r = e.currentTarget.getBoundingClientRect();
    wheelDragRef.current = { id: e.pointerId, cx: r.left + r.width / 2, cy: r.top + r.height / 2, last: Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* the drag itself is the contract */ }
  };
  const wheelMove = (e: RPointerEvent<HTMLDivElement>) => {
    const d = wheelDragRef.current;
    if (!d || d.id !== e.pointerId || !onSteer) return;
    const a = Math.atan2(e.clientY - d.cy, e.clientX - d.cx);
    let delta = ((a - d.last) * 180) / Math.PI;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    d.last = a;
    const next = Math.max(-1, Math.min(1, (angleRef.current + delta) / 135));
    onSteer(next);
  };
  const wheelUp = (e: RPointerEvent<HTMLDivElement>) => {
    if (wheelDragRef.current?.id === e.pointerId) {
      wheelDragRef.current = null;
      onSteer?.(0);
    }
  };

  return (
    <div data-testid="cockpit-dash" ref={rootRef} className="pointer-events-none absolute inset-0 z-30">
      {/* THE LAB SKIN — the painting frames the seat; its glass is
          transparent, so the real world stands behind it. */}
      {hasSkin && (
        <img
          src={skin.url!}
          alt=""
          aria-hidden="true"
          draggable={false}
          data-testid="cockpit-skin"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        />
      )}

      {/* THE PLATE — the dash itself (kept where no painting
          exists for this race; under a painting it would double
          the painted dash, so it stands down). */}
      {!hasSkin && (
        <div
          aria-hidden="true"
          className="absolute bottom-0 left-1/2 -translate-x-1/2 rounded-t-2xl border border-b-0 border-white/15 shadow-[0_-6px_24px_rgba(0,0,0,0.55)]"
          style={{ width: "min(32rem, 96vw)", height: "calc(4.9rem * var(--hud-s))", background: PLATE_BG }}
        >
          <Rivets />
        </div>
      )}

      {/* THE WHEEL POD — legacy seats (no painting): the SVG wheel
          (or the helm's yoke) standing on the plate. With the
          painting, the cut-out furniture below takes its place. */}
      {!hasSkin && (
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
      )}

      {/* ===== THE SKIN'S FURNITURE (painting seats only) ===== */}
      {hasSkin && box && seat === "buggy" && (
        <>
          {/* THE WHEEL CUT — turns with the real steer (rAF rotor);
              drag it and it steers her (release = hands off). */}
          <div
            ref={wheelWrapRef}
            data-testid="cockpit-wheel"
            data-angle="0"
            className="pointer-events-auto absolute z-20 touch-none"
            style={seatRect(32, 71, 36, 20) ?? undefined}
            onPointerDown={wheelDown}
            onPointerMove={wheelMove}
            onPointerUp={wheelUp}
            onPointerCancel={wheelUp}
            role="slider"
            aria-label={t("cockpit.wheelSteer", "Steering wheel — drag to steer")}
            aria-valuemin={-1}
            aria-valuemax={1}
            aria-valuenow={0}
          >
            <img
              ref={(el) => { rotorRef.current = el; }}
              src={BUGGY_COCKPIT_CUTS.wheel}
              alt=""
              aria-hidden="true"
              draggable={false}
              className="h-full w-full object-contain drop-shadow-[0_6px_16px_rgba(0,0,0,0.65)]"
            />
          </div>
          {/* THE THROTTLE CUT — rides the real drive input. */}
          <div className="pointer-events-none absolute z-20" style={seatRect(63.5, 68.5, 9, 10) ?? undefined}>
            <img
              ref={(el) => { leverRef.current = el; }}
              src={BUGGY_COCKPIT_CUTS.throttle}
              alt=""
              aria-hidden="true"
              draggable={false}
              data-testid="cockpit-throttle"
              className="h-full w-full object-contain"
            />
          </div>
          {/* THE AIM STICK — tilts with the real aim; drag aims
              through the look pipeline; FIRE sits on its head. */}
          <div
            className="pointer-events-auto absolute z-20 touch-none"
            style={seatRect(76, 69, 13, 13) ?? undefined}
            onPointerDown={(e) => {
              aimDragRef.current = { id: e.pointerId, lx: e.clientX, ly: e.clientY };
              try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* drag is the contract */ }
            }}
            onPointerMove={(e) => {
              const d = aimDragRef.current;
              if (!d || d.id !== e.pointerId) return;
              onAimDrag?.(e.clientX - d.lx, e.clientY - d.ly, e.timeStamp);
              d.lx = e.clientX;
              d.ly = e.clientY;
            }}
            onPointerUp={(e) => { if (aimDragRef.current?.id === e.pointerId) aimDragRef.current = null; }}
            onPointerCancel={(e) => { if (aimDragRef.current?.id === e.pointerId) aimDragRef.current = null; }}
            role="slider"
            aria-label={t("cockpit.aimStick", "Aim stick — drag to aim the gun")}
          >
            <img
              ref={(el) => { stickRef.current = el; }}
              src={BUGGY_COCKPIT_CUTS.stick}
              alt=""
              aria-hidden="true"
              draggable={false}
              data-testid="cockpit-aim-stick"
              className="h-full w-full object-contain"
              style={{ transformOrigin: "50% 92%" }}
            />
            <button
              type="button"
              data-testid="cockpit-stick-fire"
              aria-label={t("ground.fight.fire", "Fire")}
              className="absolute left-1/2 top-0 flex h-11 w-11 -translate-x-1/2 -translate-y-1/3 items-center justify-center rounded-full border-2 border-red-300/70 bg-red-950/85 text-[9px] font-black tracking-[0.14em] text-red-100 shadow-[0_0_16px_rgba(255,60,30,0.45)] active:scale-95"
              onPointerDown={(e) => {
                e.stopPropagation();
                e.preventDefault();
                onFireDown?.(e.timeStamp);
              }}
              onPointerUp={(e) => { e.stopPropagation(); onFireUp?.(); }}
              onPointerCancel={() => onFireUp?.()}
              onPointerLeave={() => onFireUp?.()}
            >
              {t("ground.fight.fire", "Fire")}
              {autoFire && (
                <span className="absolute -bottom-3 text-[8px] font-bold tracking-[0.2em] text-orange-300">
                  {t("ground.fight.autoTag", "Auto")}
                </span>
              )}
            </button>
          </div>
          {/* THE NEEDLES on the painted SPEED / FUEL / HULL faces
              (the Lab's measured hubs). */}
          {needleEl(0, 30.2, 64.6, 4.6)}
          {needleEl(1, 46.8, 64.9, 4.6)}
          {needleEl(2, 62.6, 64.8, 4.6)}
        </>
      )}

      {hasSkin && box && seat === "ship" && (
        <>
          {/* THE JET STICK CUT — rolls with the bank, rides the
              pitch (the wrap's rAF transform), at its painted seat
              (the painting's own stick ghost, lower left console). */}
          <div
            ref={wheelWrapRef}
            data-testid="cockpit-wheel"
            data-angle="0"
            className="pointer-events-none absolute z-20"
            style={seatRect(13, 66, 24, 21) ?? undefined}
          >
            <img
              ref={(el) => { rotorRef.current = el; }}
              src={SHIP_COCKPIT_CUTS.stick}
              alt=""
              aria-hidden="true"
              draggable={false}
              data-testid="cockpit-jet-stick"
              className="h-full w-full object-contain drop-shadow-[0_6px_16px_rgba(0,0,0,0.65)]"
              style={{ transformOrigin: "50% 88%" }}
            />
          </div>
          {/* THE THRUST LEVER CUT — drag it to set her throttle;
              it rides the setting when keys/autopilot move it. */}
          <div
            className="pointer-events-auto absolute z-20 touch-none"
            style={seatRect(17.5, 79, 12, 11) ?? undefined}
            role="slider"
            aria-label={t("veh.throttle", "Throttle")}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round((frameRef.current.throttle || 0) * 100)}
            onPointerDown={(e) => {
              leverDragRef.current = { id: e.pointerId, startY: e.clientY, startV: frameRef.current.throttle || 0 };
              try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* drag is the contract */ }
            }}
            onPointerMove={(e) => {
              const d = leverDragRef.current;
              if (!d || d.id !== e.pointerId || !box) return;
              const v = Math.max(0, Math.min(1, d.startV - (e.clientY - d.startY) / (box.h * 0.22)));
              onThrottleSet?.(v);
              const lever = leverRef.current;
              if (lever) lever.style.transform = `translateY(${((0.5 - v) * 34).toFixed(1)}px)`;
            }}
            onPointerUp={(e) => { if (leverDragRef.current?.id === e.pointerId) leverDragRef.current = null; }}
            onPointerCancel={(e) => { if (leverDragRef.current?.id === e.pointerId) leverDragRef.current = null; }}
          >
            <img
              ref={(el) => { leverRef.current = el; }}
              src={SHIP_COCKPIT_CUTS.throttle}
              alt=""
              aria-hidden="true"
              draggable={false}
              data-testid="cockpit-throttle"
              className="h-full w-full object-contain"
            />
          </div>
          {/* THE PAINTED DASH BUTTONS that carry real verbs —
              COMMS / NAV / SYS / WEAP at their painted seats.
              FLARE and STEALTH carry NO hotspot (no verb exists;
              named gaps in the checkpoint). */}
          {(
            [
              ["comms", 71.2, 3.4, "Comms"],
              ["nav", 79.9, 3.4, "Nav"],
              ["sys", 88.4, 3.4, "Systems"],
              ["weap", 71.2, 9.2, "Weapons — logistics"],
            ] as [DashButtonId, number, number, string][]
          ).map(([id, x, y, label]) => (
            <button
              key={id}
              type="button"
              data-testid={`cockpit-dash-${id}`}
              aria-label={label}
              title={label}
              className="pointer-events-auto absolute z-20 touch-manipulation rounded-[30%] bg-transparent active:bg-[radial-gradient(ellipse_at_center,rgba(61,255,115,0.25),transparent_70%)]"
              style={seatRect(x, y, 9.8, 5.2) ?? undefined}
              onClick={() => onDashButton?.(id)}
            />
          ))}
          {/* THE SNAPBACK SWITCH — drawn, and real: it writes the
              device record; the loop's snapback obeys it. */}
          <button
            type="button"
            role="switch"
            aria-checked={device.stickSnapback}
            data-testid="cockpit-snapback"
            aria-label={t("cockpit.snapback", "Stick snapback")}
            title={t("cockpit.snapback", "Stick snapback")}
            className="pointer-events-auto absolute z-20 flex touch-manipulation flex-col items-center justify-center bg-transparent"
            style={seatRect(83.5, 68.6, 11, 4.6) ?? undefined}
            onClick={() => setDeviceStickSnapback(!device.stickSnapback)}
          >
            <span className="text-[9px] font-black tracking-[0.18em] text-emerald-100/90" style={{ textShadow: "0 1px 4px rgba(0,0,0,0.95)" }}>
              SNAPBACK {device.stickSnapback ? "ON" : "OFF"}
            </span>
            <span aria-hidden="true" className="mt-0.5 block h-[6px] w-9 rounded-full bg-black/60" style={{ border: "1px solid rgba(61,255,115,0.5)" }}>
              <span
                className="block h-full rounded-full bg-emerald-400 transition-all"
                style={{ width: device.stickSnapback ? "100%" : "30%", opacity: device.stickSnapback ? 1 : 0.45 }}
              />
            </span>
          </button>
          {/* THE BOTTOM LCDs — real values on the painted screens.
              The painting's SHIELD seat carries HULL and its HEAT
              seat carries PWR: this ship keeps no shield or heat
              state, and the word under each value says what it is. */}
          {(
            [
              [16.2, "ALT", `${snap.altitudeM} m`],
              [38.8, "SPD", `${snap.speedKmh}`],
              [60.4, "HULL", snap.hull ? `${Math.round(snap.hull.frac * 100)}%` : "—"],
              [82.0, "PWR", snap.power ? `${Math.round(snap.power.activeFrac * 100)}%` : "—"],
            ] as [number, string, string][]
          ).map(([x, label, value]) => (
            <span
              key={label}
              aria-hidden="true"
              className="pointer-events-none absolute z-20 font-mono font-bold text-emerald-300"
              style={{
                left: box.ox + (x / 100) * box.w,
                top: box.oy + 0.947 * box.h,
                width: (17 / 100) * box.w,
                fontSize: "max(11px, calc(0.8rem * var(--hud-ts)))",
                textShadow: "0 0 8px rgba(61,255,115,0.55)",
              }}
            >
              {label}: {value}
            </span>
          ))}
          {/* THE NEEDLES on the painted TEMP / PWR gauges — TEMP's
              seat carries engine load (the throttle setting; she
              has no heat state), PWR carries the tank's frac. */}
          {needleEl(0, 62.5, 84.3, 3.6)}
          {needleEl(1, 78.5, 84.6, 3.6)}
          {/* FIRE — standalone and PLAYER-MOVABLE (the Lab's one
              deliberate exception): hold fires (the pad's own
              press core, double-tap auto included); press-and-
              drag re-seats it, and the seat persists per device. */}
          <button
            type="button"
            data-testid="cockpit-ship-fire"
            aria-label={t("ground.fight.fire", "Fire")}
            className="pointer-events-auto absolute z-30 flex h-14 w-14 touch-none flex-col items-center justify-center rounded-full border-2 border-red-300/70 bg-red-950/85 text-[10px] font-black tracking-[0.14em] text-red-100 shadow-[0_0_18px_rgba(255,60,30,0.5)] active:scale-95"
            style={{
              left: `${firePos.x * 100}%`,
              top: `${firePos.y * 100}%`,
              transform: "translate(-50%, -50%)",
            }}
            onPointerDown={(e) => {
              e.preventDefault();
              fireDragRef.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, moved: false, fired: true };
              try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* hold is the contract */ }
              onFireDown?.(e.timeStamp);
            }}
            onPointerMove={(e) => {
              const d = fireDragRef.current;
              if (!d || d.id !== e.pointerId) return;
              const root = rootRef.current;
              if (!root) return;
              const dx = e.clientX - d.sx;
              const dy = e.clientY - d.sy;
              if (!d.moved && Math.hypot(dx, dy) > 14) {
                d.moved = true;
                onFireUp?.();
                d.fired = false;
              }
              if (d.moved) {
                const r = root.getBoundingClientRect();
                setFirePos({
                  x: Math.min(0.97, Math.max(0.03, (e.clientX - r.left) / r.width)),
                  y: Math.min(0.95, Math.max(0.05, (e.clientY - r.top) / r.height)),
                });
              }
            }}
            onPointerUp={(e) => {
              const d = fireDragRef.current;
              if (d?.id !== e.pointerId) return;
              if (d.fired) onFireUp?.();
              if (d.moved) {
                try { window.localStorage.setItem(FIRE_POS_KEY, JSON.stringify(firePos)); } catch { /* session seat stands */ }
              }
              fireDragRef.current = null;
            }}
            onPointerCancel={() => {
              if (fireDragRef.current?.fired) onFireUp?.();
              fireDragRef.current = null;
            }}
          >
            {t("ground.fight.fire", "Fire")}
            {autoFire && (
              <span className="text-[8px] font-bold tracking-[0.2em] text-orange-300">{t("ground.fight.autoTag", "Auto")}</span>
            )}
          </button>
        </>
      )}

      {/* THE GAUGE ROW — on the plate, left of the wheel: SPEED.
          Right of the wheel: POWER (the burn's own read). Words
          ride --hud-ts, boxes ride --hud-s (the Display dials).
          Under a painting these reads stand down — the painted
          faces + needles and the LCDs carry them there. */}
      {!hasSkin && (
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
      )}

      {/* THE BINNACLE — the scope raised off the plate's right
          shoulder (legacy), or seated on the painting's own radar
          hub (skin: top-left, the cockpit ruling) — drawn INTO the
          dash either way. A tap on the glass expands it in place;
          a tap on a mark designates — the same resolveMarkTap the
          standing disc feeds. */}
      <div
        className="absolute flex flex-col items-center"
        style={
          hasSkin && box
            ? {
                left: box.ox + (seat === "ship" ? 0.16 : 0.165) * box.w,
                top: box.oy + (seat === "ship" ? 0.135 : 0.103) * box.h,
                transform: "translate(-50%, -50%)",
              }
            : { left: "56%", bottom: "calc(5.7rem * var(--hud-s))" }
        }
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
