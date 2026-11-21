/**
 * gpu-cap.ts — the GPU ground's working-cap ladder (engine-freeze
 * crew, Nov 20 2026).
 *
 * Hans's ruling stands: the new engine's cap is 0.8M pixels (set
 * at 1.4M on the morning of Nov 20 2026; cut to 0.5M by Hans that
 * evening, then raised by him to 0.8M the same night after his
 * 0.5 walk — "bump it up to point eight something"). But on
 * a weak phone GPU the frame cost of the GPU scene is raster-bound
 * and scales with pixels — at the ceiling the delivered frame rate can
 * collapse so far that the frame loop's 50 ms dt clamp throttles
 * the simulation itself to a crawl: the hero effectively does not
 * move while the game stays alive (his moto g play report, Nov 20
 * 2026: footsteps sounding, no movement — "strange froze").
 *
 * The guard: while the GPU ground runs, if the DELIVERED frame
 * rate stays under the floor, the working cap steps down this
 * ladder — session-local, one rung at a time, never below the
 * floor rung — until the device holds a playable rate. A phone
 * that holds the rate at the ceiling never steps: the ruling cap
 * is the ceiling, this ladder is only the stairs down for hardware
 * that cannot hold it. Pure data + one pure function; GroundView
 * owns the clock and the fps signal.
 */

/** The ladder, top (Hans's ruling) to floor. Pixels. */
export const GPU_CAP_LADDER: readonly number[] = [
  800_000, 500_000, 350_000,
];

/** Delivered fps under which the ground is considered starved. */
export const GPU_FPS_FLOOR = 20;

/** How long fps must stay under the floor before a step (ms). */
export const GPU_SLOW_SUSTAIN_MS = 2_000;

/** Grace after the GPU scene comes up before any step (ms) —
 *  shader compilation and first-texture uploads are not starvation. */
export const GPU_START_GRACE_MS = 3_000;

/** The next rung down from `current`, or null when the floor
 *  rung (or below) is already in force. Off-ladder values step
 *  to the first rung strictly below them. */
export function gpuAutoCapNext(current: number): number | null {
  for (const rung of GPU_CAP_LADDER) {
    if (rung < current) return rung;
  }
  return null;
}
