// camera-follow.ts — THE CAMERA TURNS WITH YOU (owner ruling,
// Nov 21 2026, "this is a serious one," graphics): on the ship, the
// buggy, and the avatar, when the player turns, the camera turns
// with them — a smooth, eased, continuous chase that follows the
// heading, so the player always faces where they're going, like a
// jet in a fight. No snapping, no stepped angles. (This law is also
// why the ship needs no turntable of angle skins — the camera does
// that work.)
//
// THE GAP IT FILLS: seated, pose.yaw was set to the machine's
// heading once at the seating edge and then never followed it — the
// only re-centering was the SNAPBACK (camera-boom.ts), which waits
// a full second of look-hand quiet and then rides home in 200 ms.
// Through a sustained turn that is a staircase, and through the
// first second of every turn the machine turns out from under the
// camera and is drawn sideways (its paintings key off
// heading − pose.yaw). The follow is the missing delivery: the
// heading's OWN motion, eased into pose.yaw every frame.
//
// THE COMPOSITION (each ruling keeps its own job):
//   - the LOOK HAND owns the offset from the heading (free look,
//     Nov 8 2026) — this module never reads it and never moves it;
//   - the SNAPBACK owns that offset's return (1 s quiet, 200 ms
//     ride) — untouched; with delivery running, the offset it
//     judges is purely the player's, never a turn's leavings;
//   - the FOLLOW owns heading delivery — this module, this file.
// The frame order in GroundView is: vehicle step (the heading
// moves) → look drain (the hand's deltas land) → FOLLOW (this
// step) → snapback → camera. Additive channels, no fights.
//
// THE MODEL: integral-preserving, like ground-look's spring. Each
// frame banks the heading's wrapped delta into a residual and
// delivers an exponentially eased share of it (frame-rate
// independent). The total delivered always equals the total
// turned — the camera ends exactly on heading + the player's
// offset — while the turn's corners (steer in, steer out) are
// smoothed: the camera leans into a turn a beat behind the nose
// and settles onto it, never snapping, never stepping.
//
// On foot the machine stands down and its state clears: the
// avatar's facing IS pose.yaw (his turn is the look's own eased
// spring), so there is no second heading to chase.
//
// Every number here is PENCIL until the owner's hands grade them.

/** The chase's time constant. At the buggy's full turn rate
 *  (1.35 rad/s) the steady lag is rate × τ ≈ 0.14 rad ≈ 8° — the
 *  camera visibly leans into the turn and is home ~3τ after it
 *  ends. Pencil. */
export const FOLLOW_TAU_MS = 100;
/** Inside this the undelivered rest is handed over whole, so the
 *  camera truly lands on the heading instead of creeping at it
 *  forever (the look spring's snap-shut rule, same doctrine). */
export const FOLLOW_SETTLE_RAD = 0.0005;

export interface FollowState {
  /** The heading the last seated frame read; null standing down
   *  (on foot, or the first frame of a seat — adopted silently, so
   *  a boarding never delivers a stale turn). */
  prevHeading: number | null;
  /** Heading motion banked but not yet delivered to the camera. */
  residual: number;
}

export function createFollowState(): FollowState {
  return { prevHeading: null, residual: 0 };
}

function wrapAngle(a: number): number {
  let x = a;
  while (x > Math.PI) x -= 2 * Math.PI;
  while (x < -Math.PI) x += 2 * Math.PI;
  return x;
}

export interface FollowInput {
  /** Seated driving (buggy or command ship) with a live heading.
   *  False anywhere else — the machine stands down and clears. */
  seated: boolean;
  /** The machine's CURRENT heading (ground-model yaw). */
  heading: number;
  /** Frame step, ms. */
  dtMs: number;
}

/**
 * One frame of the follow. Returns the yaw delta to ADD to
 * pose.yaw this frame (0 standing down, adopting, or settled).
 */
export function stepCameraFollow(st: FollowState, inp: FollowInput): number {
  if (!inp.seated) {
    st.prevHeading = null;
    st.residual = 0;
    return 0;
  }
  if (st.prevHeading === null) {
    st.prevHeading = inp.heading;
    st.residual = 0;
    return 0;
  }
  const turned = wrapAngle(inp.heading - st.prevHeading);
  st.prevHeading = inp.heading;
  st.residual += turned;
  if (inp.dtMs <= 0) return 0;
  if (Math.abs(st.residual) < FOLLOW_SETTLE_RAD) {
    const rest = st.residual;
    st.residual = 0;
    return rest;
  }
  const k = 1 - Math.exp(-inp.dtMs / FOLLOW_TAU_MS);
  const step = st.residual * k;
  st.residual -= step;
  return step;
}
