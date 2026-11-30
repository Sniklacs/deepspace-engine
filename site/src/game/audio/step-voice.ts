// Footsteps — THE GAIT LAW (owner, Nov 9 2026): "make it match to a
// normal walking gait when you're moving — and a faster gait when
// you're in boost or burst."
//
// The hero's feet used to loop boots-c at the take's own fixed pace
// whenever he moved (battle-sfx's boots loop) — a metronome under a
// man whose real pace changes with the stick. Now the steps are
// JUDGED FROM HIS REAL SPEED, the way the throttle law judges the
// engine from the throttle:
//
//   · Two single steps were cut from his picked take (boots-c, "the
//     natural pace", ABouch foley, freesound 174935, CC0 — picked
//     Nov 2 2026): the firm pair at 1.75 s and 2.15 s, shipped as
//     voice-step-a.m4a (peak −7.5 dB) and voice-step-b.m4a (peak
//     −1.4 dB) under /audio/sfx/. Each step stands WHOLE — played at
//     rate 1.0, never bent, never re-mastered (the standing sound
//     discipline). The two feet genuinely differ, the way his pick's
//     uneven tempo does.
//   · The gate below turns speed into CADENCE: at a full walk
//     (3.4 m/s) ≈ 1.8 steps a second; at the run (7 m/s) ≈ 2.7; in
//     burst (10 m/s) the cap, 3.4. Standing still is silent; the
//     first step after a stop lands half a beat in.
//   · Steps alternate feet. Troops in the battle scene still march
//     to the boots LOOP (a crowd at one pace is honest); this voice
//     is the hero's own feet on the ground.
//
// Every number below is a PENCIL — the owner's ears settle them.

import { sound } from "../sound";

/** Cadence at rest speed 0 — the curve's floor (steps/second). */
export const STEP_CADENCE_BASE = 0.9;
/** Cadence gained per m/s of real speed. */
export const STEP_CADENCE_PER_SPEED = 0.26;
/** The sprint cap — past this the feet would blur (steps/second). */
export const STEP_CADENCE_MAX = 3.4;
/** Below this speed the feet are still (m/s) — matches the camera
 *  bob's own movement truth the old boots call read. */
export const STEP_SPEED_FLOOR = 0.4;
/** Mix staging for a step in the hero's own ears. Pencil. */
export const STEP_GAIN = 0.9;

export const STEP_FILES = ["voice-step-a.m4a", "voice-step-b.m4a"] as const;
export const STEP_AUDIO_BASE = "/audio/sfx/";

/** The gait law as a number: steps per second at a real speed. */
export function stepCadence(speedMS: number): number {
  const s = Number.isFinite(speedMS) ? Math.max(0, speedMS) : 0;
  return Math.min(STEP_CADENCE_MAX, STEP_CADENCE_BASE + STEP_CADENCE_PER_SPEED * s);
}

/** The gate: feed it frames; it says which foot falls, if any. Pure —
 *  the player below is the only WebAudio in the file. */
export class StepGate {
  private phase = 0;
  private foot: 0 | 1 = 0;
  private wasMoving = false;

  /** Advance one frame. Returns the foot that falls this frame
   *  (0 = step A, 1 = step B) or null when no step lands. */
  advance(dt: number, speedMS: number): 0 | 1 | null {
    const moving = speedMS > STEP_SPEED_FLOOR;
    if (!moving) {
      this.wasMoving = false;
      this.phase = 0;
      return null;
    }
    if (!this.wasMoving) {
      // The first step lands half a beat in — a man setting off
      // puts a foot down at once, not a full stride later.
      this.phase = 0.5;
      this.wasMoving = true;
    }
    const step = Math.max(0, Math.min(dt, 0.1));
    this.phase += step * stepCadence(speedMS);
    if (this.phase < 1) return null;
    this.phase -= 1;
    const f = this.foot;
    this.foot = this.foot === 0 ? 1 : 0;
    return f;
  }

  reset(): void {
    this.phase = 0;
    this.wasMoving = false;
  }
}

// ---- the player (thin WebAudio shell over the gate) ----------------

class StepVoicePlayer {
  private buffers: (AudioBuffer | null)[] = [null, null];
  private loadStarted = false;
  private gate = new StepGate();

  private loadBuffers(ctx: AudioContext): void {
    if (this.loadStarted) return;
    this.loadStarted = true;
    STEP_FILES.forEach((file, i) => {
      fetch(`${STEP_AUDIO_BASE}${file}`)
        .then((r) => {
          if (!r.ok) throw new Error(`step ${file}: HTTP ${r.status}`);
          return r.arrayBuffer();
        })
        .then((ab) => ctx.decodeAudioData(ab))
        .then((buf) => {
          this.buffers[i] = buf;
        })
        .catch((e) => console.warn("[step-voice] take unavailable:", file, e));
    });
  }

  /** One frame of the hero's truth from the ground view: is he on
   *  foot and moving, and how fast. Silent in a seat, silent still. */
  update(input: { onFoot: boolean; speedMS: number; dt: number }): void {
    if (!input.onFoot) {
      this.gate.reset();
      return;
    }
    const foot = this.gate.advance(input.dt, input.speedMS);
    if (foot === null) return;
    if (sound.muted) return;
    const got = sound.getBattleBus();
    if (!got) return;
    const { ctx, bus } = got;
    this.loadBuffers(ctx);
    const buf = this.buffers[foot];
    if (!buf) return; // still landing; the next step plays
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 1.0; // the step stands whole — never bent
    const gain = ctx.createGain();
    gain.gain.value = STEP_GAIN;
    src.connect(gain);
    gain.connect(bus);
    src.start();
  }

  stopAll(): void {
    this.gate.reset();
  }
}

export const stepVoice = new StepVoicePlayer();
