// ============================================================================
// THE CAMERA RIG — the boom's zoom band + the seated snapback (pure math;
// GroundView wires it). Owner rulings, Nov 9 2026 ~20:25 EST.
//
// RULING 1 — THIRD PERSON IS THE GROUND'S DEFAULT, WITH REAL ZOOM.
// His words: "it might be better for us to go with a third person,
// that can zoom out — the more I can zoom out, the more of the
// landscape I get to view, and it's better and the machine runs
// better, everything runs better." The existing boom view becomes
// the standard stand (on foot and seated — GroundView's camMode
// default), first person stays ONE TAP away on the Camera toggle
// and is never removed, and the boom carries a player ZOOM: pinch
// (the standing fingers-only camera law) plus the desktop wheel,
// over the band below. The zoom is REMEMBERED on the device record
// (game/i18n/device.ts `boomZoomM`), beside the rest of his camera
// prefs — a camera he sets is a camera that stands when he returns.
//
// COMPOSITION WITH THE VIEW LAW (game/ground/view-projection.ts):
// the 0.5 view scale is the projection's framing and is NOT repealed
// or doubled here. The boom DEFAULT stays the shipped 6.5 m stand,
// so at the default the subject reads exactly as the view-tune pour
// framed it (the pinned math: hero ≈71 px at 10 m). Zoom is pure
// camera POSITION, never magnification — the same doctrine
// view-projection.ts states. What a wide boom buys is landscape in
// frame and fewer screen-filling draws: his words, above.
//
// RULING 2 — THE SNAPBACK. His words: "I want a snapback on the
// camera, back to center when driving the buggy or the command
// ship. So I can look left or right or behind me, but when I let
// go, after a second, it snaps back to center — driving forward."
// Seated driving ONLY (buggy + command ship, both driving views —
// the rig steps the shared pose, so boom and cockpit ride it
// alike). On foot the machine is gated off at the call site and
// this module never engages.
//
// All numbers PENCIL until his hands grade them.
// ============================================================================

// ---- the boom band -----------------------------------------------------------

/** The closest the boom stands: a step inside the shipped 6.5 m
 *  stand, still clear of the hull/figure on every seat. Pencil. */
export const BOOM_MIN_M = 4;
/** The widest the boom stands: out where the near field of a whole
 *  beachhead reads at once — the landscape view he asked for (the
 *  brief's pencil was 60 m; it ships). Pencil. */
export const BOOM_MAX_M = 60;
/** The default stand — ground-model.ts's shipped BOOM_DIST, so the
 *  0.5 view law's framing is the default framing, undoubled. */
export const BOOM_DEFAULT_M = 6.5;

/** Pinch price: metres of boom per pixel of finger travel. Pencil. */
export const BOOM_PINCH_M_PER_PX = 0.08;
/** Wheel price: metres of boom per 100 units of wheel delta (one
 *  notch, the DOM convention). Pencil. */
export const BOOM_WHEEL_M_PER_STEP = 1.6;

/** Any zoom read clamps into the band: a corrupt record, an old
 *  save, a wild gesture — the boom never leaves its rails. */
export function clampBoomZoom(m: number): number {
  if (typeof m !== "number" || !Number.isFinite(m)) return BOOM_DEFAULT_M;
  return Math.max(BOOM_MIN_M, Math.min(BOOM_MAX_M, m));
}

/** The pinch's new boom: fingers SPREADING (travel > 0) push the
 *  boom IN (the subject grows); fingers closing pull it back out.
 *  Priced from the gesture's start each move, so the read never
 *  drifts inside one pinch. */
export function boomZoomAfterPinch(startM: number, travelPx: number): number {
  return clampBoomZoom(startM - travelPx * BOOM_PINCH_M_PER_PX);
}

/** The wheel's new boom: scroll DOWN (deltaY > 0) pulls the boom
 *  back — more land; scroll up pushes in. */
export function boomZoomAfterWheel(curM: number, deltaY: number): number {
  return clampBoomZoom(curM + (deltaY / 100) * BOOM_WHEEL_M_PER_STEP);
}

// ---- the snapback --------------------------------------------------------------

/** THE DELAY — his number: "when I let go, after a second, it
 *  snaps back." A look offset younger than this is never pulled. */
export const SNAPBACK_DELAY_MS = 1000;
/** The return's pace: a quick smooth ride home, not a cut and not
 *  a drift. Pencil. */
export const SNAPBACK_RETURN_MS = 200;
/** Inside this of center the look already stands home — nothing is
 *  owed and no timer runs. */
export const SNAPBACK_CENTER_EPS_RAD = 0.001;

export interface SnapbackState {
  /** Ms since the look hand last spoke, while an offset stands.
   *  null = settled (centered, or never pulled away). */
  idleMs: number | null;
  /** A return in flight: the offsets it started from + its
   *  progress (0..1 of SNAPBACK_RETURN_MS). Captured at engage, so
   *  the ride home is one smooth curve; the CENTER it rides to is
   *  read live each step (the machine's current heading), so the
   *  return tracks her turns. */
  ret: { yaw0: number; pitch0: number; t: number } | null;
}

export function createSnapbackState(): SnapbackState {
  return { idleMs: null, ret: null };
}

function wrapAngle(a: number): number {
  let x = a;
  while (x > Math.PI) x -= 2 * Math.PI;
  while (x < -Math.PI) x += 2 * Math.PI;
  return x;
}

/** The return's curve: fast off the mark, soft onto center — a
 *  camera settling, not a spring bouncing. */
function snapEase(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

export interface SnapbackInput {
  /** Seated driving (buggy or command ship). On foot this is false
   *  and the machine stands down — the ruling names the seats. */
  seated: boolean;
  /** The machine's CURRENT heading (ground-model yaw). The return's
   *  center — read fresh every step, so it tracks her turns. */
  heading: number;
  /** The look's current yaw/pitch (the shared ground-look pose). */
  yaw: number;
  pitch: number;
  /** The look hand is speaking: a look drag/steer claimed, or the
   *  look spring still carrying undrained motion (a flick's tail
   *  counts as held speech — the return never starts mid-gesture,
   *  and fresh input inside a return cancels it). Steering the
   *  MACHINE is not look input and never appears here. */
  looking: boolean;
  /** Frame step, ms. */
  dtMs: number;
}

/**
 * One frame of the snapback. Returns the look's yaw/pitch for this
 * frame (unchanged unless a return is riding). The state machine:
 *
 *   offset stands + hand speaking      → timer held at 0, no pull
 *   offset stands + hand quiet < delay → timer runs, no pull
 *   timer reaches SNAPBACK_DELAY_MS    → the return engages
 *   return riding                      → eased ride to (heading, 0)
 *   fresh look input mid-return        → the return cancels where
 *                                        it stands; the hand owns it
 *   centered / not seated              → settled, state cleared
 */
export function stepSnapback(st: SnapbackState, inp: SnapbackInput): { yaw: number; pitch: number } {
  if (!inp.seated) {
    st.idleMs = null;
    st.ret = null;
    return { yaw: inp.yaw, pitch: inp.pitch };
  }
  const offYaw = wrapAngle(inp.yaw - inp.heading);
  const offPitch = inp.pitch;
  if (inp.looking) {
    // The hand owns the look — a held offset is never pulled, and a
    // return in flight dies where it stands.
    st.idleMs = 0;
    st.ret = null;
    return { yaw: inp.yaw, pitch: inp.pitch };
  }
  if (st.ret) {
    st.ret.t += inp.dtMs / SNAPBACK_RETURN_MS;
    if (st.ret.t >= 1) {
      st.ret = null;
      st.idleMs = null;
      return { yaw: inp.heading, pitch: 0 };
    }
    const left = 1 - snapEase(st.ret.t);
    return { yaw: inp.heading + st.ret.yaw0 * left, pitch: st.ret.pitch0 * left };
  }
  if (Math.abs(offYaw) < SNAPBACK_CENTER_EPS_RAD && Math.abs(offPitch) < SNAPBACK_CENTER_EPS_RAD) {
    st.idleMs = null;
    return { yaw: inp.yaw, pitch: inp.pitch };
  }
  st.idleMs = (st.idleMs ?? 0) + inp.dtMs;
  if (st.idleMs >= SNAPBACK_DELAY_MS) {
    st.ret = { yaw0: offYaw, pitch0: offPitch, t: 0 };
  }
  return { yaw: inp.yaw, pitch: inp.pitch };
}
