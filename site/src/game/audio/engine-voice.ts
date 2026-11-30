// Engine voices — THE TWO-STATE LAW (owner, Nov 9 2026): "You take
// one clip of a buggy at idle, and then you take another clip of a
// buggy accelerating [a worked take, no idle in it]. When you touch
// the move bar, that clip goes to wide open throttle, and it stays in
// wide open throttle until the buggy stops. When the buggy stops, it
// goes back to idle. One clip for idle, one clip for moving — make
// it loop, and you can't tell it's looping. No up and down."
//
// His reason, same ruling: the old bent loop "obviously revs up and
// down and resets — you can tell it's a loop and it gets very
// annoying very fast; it does not flow." So there are exactly TWO
// states per voice, both FLAT seamless loops rendered from the seat's
// picked take (the method he named himself: "the way you did the
// footsteps — that's good": single cuts from his picked takes, tied
// to movement):
//
//   IDLE — the take's lowest, steadiest stretch, looped.
//   FULL — the take's flattest sustained worked stretch, looped.
//          No rise, no fall inside the loop.
//
// Touch the drive → FULL, and it STAYS full until the machine stops;
// stopped → IDLE. The switch is a short crossfade (a pencil, ~150 ms)
// — no click, no sweep. playbackRate is 1.0 ALWAYS: nothing bends,
// nothing stretches, nothing is pitch-corrected.
//
// HISTORY, preserved on purpose: the Nov 8 2026 THROTTLE LAW ("tie
// them to the throttle — more throttle, faster motor") bent each
// take's playbackRate with the drive, under a ruled exception to the
// no-bend law. The owner heard it, convicted it (above), and this
// ruling SUPERSEDES it — the bend and the speed-bent electric rise
// are removed, not quieted. The power cascade (game/vehicle-power.ts,
// the one truth: `active`) still chooses WHICH seat's pair sounds —
// battery speaks the shared electric pair, fuel speaks the race's
// pair, the flip swaps the pair, never a rate. A dry machine is dead
// and silent. The Unbound FUEL seat stays BLANK by his word (Nov 9
// 2026) — no pair, no substitute; their battery primary speaks the
// electric pair like everyone else's battery leg.
//
// THE TAKES STAND (provenance — owner-closed picks, Nov 8–9 2026;
// the shipped whole takes in this folder are untouched):
//   Draconians = run-A         (VW dune buggy drive-around, CC0 craigsmith 675200)
//   Nephilim   = hold-D        (supercharged V8 hot rod, CC BY 3.0 Ears68)
//   Grays      = hold-E        (two-stroke, CC0 Mihacappy)
//   Ashtar     = hold-F        (1974 VW Bug, hood contact mic, CC0 be_a_hero_not_a_patriot)
//   Annunaki   = boxerbuggy-A  (Huacachina dune-buggy pass, CC0 kyles 413905;
//                identity flag stands in its board INDEX — the owner's
//                ear closed the seat WITH the flag; wired as picked)
//   Watchers   = rotary-B-CLEAN (Mazda RX-8 Renesis sweep, CC BY 3.0 cz125cz125;
//                cleaned to the owner's order, HEART-APPROVED Nov 9 2026)
//   Electric   = electric-B    (Mitsubishi i-MiEV interior whir, CC BY 3.0
//                jakobthiesen — ALL races, the battery voice)
//
// THE LOOPS (rendered cuts, 2026-11-09 — the footsteps precedent
// sanctions rendered cuts; each loop's tail is crossfaded into its
// head over X seconds, so the file's end IS its start; joins verified
// by tiling the shipped file 4× and measuring per-50 ms RMS steps at
// the wraps against the file's own natural frame steps):
//   seat        state  cut from   len   fade  LUFS    TP     join step (natural)
//   draconians  idle   50.90 s    3.6 s  1.0  −35.25  −22.62  ≤2.8 dB (0.98)
//               full   66.50 s    6.0 s  1.5  −23.25  −10.51  ≤2.0 dB (0.56)
//   nephilim    idle    0.75 s    6.0 s  1.5  −15.32   +0.19  ≤4.9 dB (2.01, lope)
//               full   17.00 s    6.0 s  1.0  −11.94   +0.07  ≤3.4 dB (1.37)
//   grays       idle    3.75 s    6.0 s  1.5  −19.09   −4.15  ≤3.2 dB (2.05)
//               full   13.25 s    6.0 s  2.0  −13.81   −3.07  ≤2.3 dB (0.58)
//   ashtar      idle   54.00 s    6.0 s  1.5  −42.12  −24.76  ≤3.3 dB (0.74)
//               full  111.50 s    6.0 s  1.5  −29.25  −12.60  ≤3.6 dB (1.31)
//   annunaki    idle    0.30 s    6.0 s  1.5  −19.19   −5.52  ≤4.0 dB (1.36)
//               full   17.00 s    6.0 s  2.0  −10.04   +0.01  ≤2.4 dB (0.92)
//   watchers    idle    0.30 s    5.0 s  1.5  −23.43  −13.60  ≤2.5 dB (1.09)
//               full   12.50 s    5.5 s  2.0  −22.34  −12.18  ≤1.1 dB (0.68)
//   electric    idle   58.00 s    6.0 s  1.5  −37.05  −20.31  ≤2.5 dB (1.27)
//               full   23.50 s    6.0 s  1.5  −37.04  −24.22  ≤1.6 dB (1.09)
// Meters are as recorded (ffmpeg loudnorm on the shipped loop) — no
// re-mastering, no limiting, no gain rides were applied to any cut.
//
// NAMED SEAMS (the owner's ear settles these; nothing is faked):
//   WATCHERS — rotary-B-CLEAN is ONE RISING SWEEP: no flat stretch
//     exists in it. Its full loop is the sweep's most level high
//     stretch (12.5 s in) under the longest crossfade the stretch
//     allows; the JOIN measures clean (≤1.1 dB), but the pitch still
//     drifts slowly inside the loop because the take itself rises.
//     No pitch correction was applied — bending is dead by his word.
//   DRACONIANS — run-A is a drive-around: it holds no parked idle.
//     Its idle loop is the take's quietest steady stretch (the buggy
//     coasting/stopped mid-drive at 50.9 s), not a standstill idle.
//   ANNUNAKI — boxerbuggy-A is a pass: no parked idle either. Its
//     idle loop is the take's opening low stretch (the machine at
//     low work before the pass builds), named as such.
//   ELECTRIC — the i-MiEV interior take's two states sit at the same
//     level (−37.0 LUFS each): the state reads in PITCH (idle ≈145 Hz,
//     full ≈195 Hz dominant), not loudness. That is the take's truth.
//   NEPHILIM — a supercharged V8 idles with a lope: its idle loop's
//     own natural frame steps are ~2 dB and its joins measure at
//     that same pulse scale (≤4.9 dB), not above the take's voice.
//
// The staging gains below are carried over UNCHANGED from the
// throttle-law table (mix pencils — the owner's ears settle them).

import { sound } from "../sound";
import type { PowerSourceId } from "../vehicle-power";

/** The two states of the law. Nothing between, nothing bent. */
export type EngineState = "idle" | "full";

/** The seat's machine (Nov 10 2026): a ship is NOT a buggy with a
 *  different hat — she carries her own pairs on both sources, and
 *  resolving a ship seat to a buggy pair is the exact fault the
 *  owner convicted by ear ("it sounded like a fucking buggy"). */
export type EngineMachineKind = "buggy" | "ship";

export interface EnginePair {
  id: string;
  /** Which machine this pair voices — a ship pair never serves a
   *  buggy seat, and no buggy pair ever serves a ship. */
  machine: EngineMachineKind;
  /** The board take both loops were cut from (provenance). */
  take: string;
  /** Shipped loop files under /audio/engines/ (rendered cuts). */
  idleFile: string;
  fullFile: string;
  /** Measured lengths of the shipped loops, seconds. */
  idleDurationS: number;
  fullDurationS: number;
  /** Mix staging gain for the seat — playback mixing only; the
   *  takes were recorded at very different levels. Pencil, carried
   *  over unchanged from the throttle-law table. */
  gain: number;
}

export const ENGINE_AUDIO_BASE = "/audio/engines/";

export const ELECTRIC_PAIR: EnginePair = {
  id: "electric",
  // The shared electric voice: every buggy's battery leg AND the
  // command ship's whole voice (owner ruling, Nov 10 2026 ~20:16
  // EST — see enginePairFor). The tag reads "buggy" because the
  // pair was born as the buggy family's battery pair; the resolver,
  // not the tag, decides who speaks it.
  machine: "buggy",
  take: "electric-B (Mitsubishi i-MiEV interior whir, CC BY 3.0 jakobthiesen)",
  idleFile: "engine-electric-idle.m4a",
  fullFile: "engine-electric-full.m4a",
  idleDurationS: 6.0,
  fullDurationS: 6.0,
  gain: 2.2,
};

export const FUEL_PAIRS: Readonly<Record<string, EnginePair>> = {
  draconians: {
    id: "draconians-fuel",
    machine: "buggy",
    take: "run-A (VW dune buggy drive-around, CC0 craigsmith 675200)",
    idleFile: "engine-draconians-idle.m4a",
    fullFile: "engine-draconians-full.m4a",
    idleDurationS: 3.6,
    fullDurationS: 6.0,
    gain: 0.85,
  },
  nephilim: {
    id: "nephilim-fuel",
    machine: "buggy",
    take: "hold-D (supercharged V8 hot rod, CC BY 3.0 Ears68)",
    idleFile: "engine-nephilim-idle.m4a",
    fullFile: "engine-nephilim-full.m4a",
    idleDurationS: 6.0,
    fullDurationS: 6.0,
    gain: 0.3,
  },
  grays: {
    id: "grays-fuel",
    machine: "buggy",
    take: "hold-E (two-stroke, CC0 Mihacappy)",
    idleFile: "engine-grays-idle.m4a",
    fullFile: "engine-grays-full.m4a",
    idleDurationS: 6.0,
    fullDurationS: 6.0,
    gain: 0.75,
  },
  ashtar: {
    id: "ashtar-fuel",
    machine: "buggy",
    take: "hold-F (1974 VW Bug, hood contact mic, CC0 be_a_hero_not_a_patriot)",
    idleFile: "engine-ashtar-idle.m4a",
    fullFile: "engine-ashtar-full.m4a",
    idleDurationS: 6.0,
    fullDurationS: 6.0,
    gain: 1.1,
  },
  annunaki: {
    id: "annunaki-fuel",
    machine: "buggy",
    take: "boxerbuggy-A (Huacachina dune-buggy pass, CC0 kyles 413905; identity flag in its INDEX)",
    idleFile: "engine-annunaki-idle.m4a",
    fullFile: "engine-annunaki-full.m4a",
    idleDurationS: 6.0,
    fullDurationS: 6.0,
    gain: 0.85,
  },
  watchers: {
    id: "watchers-fuel",
    machine: "buggy",
    take: "rotary-B-CLEAN (Mazda RX-8 Renesis sweep, CC BY 3.0 cz125cz125; cleaned to the owner's order, heart-approved Nov 9 2026)",
    idleFile: "engine-watchers-idle.m4a",
    fullFile: "engine-watchers-full.m4a",
    idleDurationS: 5.0,
    fullDurationS: 5.5,
    gain: 0.95,
  },
  // unbound: NO ENTRY — the seat is blank by the owner's word.
};

/** THE SHIP ELECTRIC PAIR (Nov 10 2026): on battery a ship speaks
 *  her OWN electric pair — never the shared car pair's files: the
 *  owner's ear convicted that substitution. INTERIM SOURCE, named
 *  in the open: the ship-scale recording chosen for this seat (a
 *  DJI quadcopter at close range, CC0, freesound 578270) could not
 *  be fetched — the freesound CDN refused every attempt this
 *  session — so these loops are cut from the electric take's
 *  UNCUT stretches (different seconds, different files from the
 *  buggy's pair) until the coordinator lands the drone take; the
 *  full account is in the jet-stick checkpoint. */
export const SHIP_ELECTRIC_PAIR: EnginePair = {
  id: "ship-electric",
  machine: "ship",
  take: "INTERIM — electric-B (Mitsubishi i-MiEV interior whir, CC BY 3.0 jakobthiesen), ship cuts from the take's uncut stretches; the sourced ship-scale replacement (DJI quadcopter, CC0 bruno.auzet freesound 578270) is named in the jet-stick checkpoint — its fetch was refused by the CDN all session",
  idleFile: "engine-ship-electric-idle.m4a",
  fullFile: "engine-ship-electric-full.m4a",
  idleDurationS: 6.0,
  fullDurationS: 6.0,
  gain: 2.2,
};

/** THE SHIP FUEL PAIRS (Nov 10 2026): per race, ship-scale, cut
 *  from the SAME board take's different stretches wherever the
 *  take carries them (the race's character at ship size, never the
 *  buggy's own cuts); the Watchers' ship pair is cut from the
 *  rotary take's uncut sweep stretches. Per-race provenance and
 *  gaps are named in the jet-stick checkpoint. The Unbound has NO
 *  entry — her fuel seat is blank in the ship exactly as in the
 *  buggy (the owner's word, three times). */
export const SHIP_FUEL_PAIRS: Readonly<Record<string, EnginePair>> = {
  draconians: {
    id: "draconians-ship-fuel",
    machine: "ship",
    take: "run-A (VW dune buggy drive-around, CC0 craigsmith 675200) — ship cuts from the take's later sustained stretch",
    idleFile: "engine-draconians-ship-idle.m4a",
    fullFile: "engine-draconians-ship-full.m4a",
    idleDurationS: 3.0,
    fullDurationS: 3.0,
    gain: 0.85,
  },
  nephilim: {
    id: "nephilim-ship-fuel",
    machine: "ship",
    take: "hold-D (supercharged V8 hot rod, CC BY 3.0 Ears68) — ship cuts from the take's remaining stretches",
    idleFile: "engine-nephilim-ship-idle.m4a",
    fullFile: "engine-nephilim-ship-full.m4a",
    idleDurationS: 4.5,
    fullDurationS: 5.0,
    gain: 0.3,
  },
  grays: {
    id: "grays-ship-fuel",
    machine: "ship",
    take: "hold-E (two-stroke, CC0 Mihacappy) — ship cuts from the take's late rev stretch",
    idleFile: "engine-grays-ship-idle.m4a",
    fullFile: "engine-grays-ship-full.m4a",
    idleDurationS: 2.0,
    fullDurationS: 3.0,
    gain: 0.75,
  },
  ashtar: {
    id: "ashtar-ship-fuel",
    machine: "ship",
    take: "hold-F (1974 VW Bug, hood contact mic, CC0 be_a_hero_not_a_patriot) — ship cuts from the take's far stretches",
    idleFile: "engine-ashtar-ship-idle.m4a",
    fullFile: "engine-ashtar-ship-full.m4a",
    idleDurationS: 5.0,
    fullDurationS: 6.0,
    gain: 1.1,
  },
  annunaki: {
    id: "annunaki-ship-fuel",
    machine: "ship",
    take: "boxerbuggy-A (Huacachina dune-buggy pass, CC0 kyles 413905; identity flag in its INDEX) — ship cuts from the take's other passes",
    idleFile: "engine-annunaki-ship-idle.m4a",
    fullFile: "engine-annunaki-ship-full.m4a",
    idleDurationS: 4.0,
    fullDurationS: 4.5,
    gain: 0.85,
  },
  watchers: {
    id: "watchers-ship-fuel",
    machine: "ship",
    take: "rotary-B-CLEAN (Mazda RX-8 Renesis sweep, CC BY 3.0 cz125cz125) — ship cuts from the sweep's uncut stretches",
    idleFile: "engine-watchers-ship-idle.m4a",
    fullFile: "engine-watchers-ship-full.m4a",
    idleDurationS: 3.5,
    fullDurationS: 2.0,
    gain: 0.95,
  },
  // unbound: NO ENTRY — the seat is blank by the owner's word, in
  // the ship exactly as in the buggy.
};

/** Every pair the player may need (test surface). The retired
 *  ship tables (SHIP_ELECTRIC_PAIR / SHIP_FUEL_PAIRS, above) are
 *  deliberately ABSENT: since the owner's Nov 10 2026 ruling the
 *  ship speaks ELECTRIC_PAIR, so the retired loops are neither
 *  preloaded nor reachable — they stay in the file as the record
 *  of what his ear replaced, and their files stay on disk unused. */
export const ALL_ENGINE_PAIRS: readonly EnginePair[] = [
  ELECTRIC_PAIR,
  ...Object.values(FUEL_PAIRS),
];

/** Every loop file the player may need (the preload list): both
 *  states of every pair — a state switch never waits on a fetch. */
export const ALL_ENGINE_FILES: readonly string[] = ALL_ENGINE_PAIRS.flatMap((p) => [p.idleFile, p.fullFile]);

/** THE VOICE READ: which pair a machine speaks, from the one truth —
 *  the ACTIVE power source, in the seat's own machine family. A
 *  buggy on battery speaks the shared electric pair (silent mode,
 *  every race, the Unbound's primary voice). A SHIP speaks
 *  ELECTRIC-B HERSELF, on battery AND on fuel alike (owner ruling,
 *  Nov 10 2026 ~20:16 EST: he flew the jet build, heard a race fuel
 *  voice in the ship seat — "it's got an Annunaki freaking sound on
 *  it... give me electric B" — the command ship's voice IS the
 *  electric-B pair, the i-MiEV whir he picked; the interim
 *  ship-electric cuts and the per-race ship fuel pairs built that
 *  morning are retired by his ear). A BUGGY on fuel speaks the
 *  race's picked pair; a race with no entry (the Unbound's blank
 *  fuel seat; an unknown race) speaks NOTHING on fuel — never a
 *  substitute take. (The Unbound SHIP still speaks electric-B: her
 *  blank seat is the buggy's fuel seat and the ship's fuel leg
 *  alike read through this ruling — she glides in on the whir.) */
export function enginePairFor(
  race: string | null | undefined,
  source: PowerSourceId,
  machine: EngineMachineKind = "buggy",
): EnginePair | null {
  if (machine === "ship") return ELECTRIC_PAIR;
  if (source === "battery") return ELECTRIC_PAIR;
  if (!race) return null;
  return FUEL_PAIRS[race] ?? null;
}

/** The loop file a pair speaks in a state. */
export function engineFileFor(pair: EnginePair, state: EngineState): string {
  return state === "full" ? pair.fullFile : pair.idleFile;
}

/** MOVEMENT — the law's trigger (pencils): the machine is MOVING
 *  when the drive input is touched (the move bar, past a small dead
 *  floor) OR she is rolling above a small speed floor. FULL rides
 *  movement; the moment neither holds, she has stopped → IDLE. */
export const ENGINE_INPUT_FLOOR = 0.05;
export const ENGINE_MOVE_SPEED_FLOOR_MS = 0.5;

export function engineMoving(input01: number, speedMS: number): boolean {
  const input = Number.isFinite(input01) ? Math.abs(input01) : 0;
  const speed = Number.isFinite(speedMS) ? Math.abs(speedMS) : 0;
  return input > ENGINE_INPUT_FLOOR || speed > ENGINE_MOVE_SPEED_FLOOR_MS;
}

const clamp01 = (v: number): number => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);

/** One frame of engine truth, as the ground view knows it. */
export interface EngineVoiceInput {
  /** The machine is alive and attended: a driver seated, or the
   *  driverless coast right after a bail-out (she rolls on, engine
   *  still turning, until she rests). A parked, dry, or absent machine
   *  is silent. */
  running: boolean;
  race: string | null;
  /** The ACTIVE source — vehicle-power's read, never a guess. */
  source: PowerSourceId;
  /** The law's one question: is she MOVING? (engineMoving, judged by
   *  the caller from the drive input + the machine's true speed.) */
  moving: boolean;
  /** 1 in the seat; fades toward 0 on foot near the coasting machine. */
  earshot01: number;
  /** Which machine is speaking (Nov 10 2026). Absent = buggy — every
   *  pre-ship caller keeps its meaning untouched. */
  machine?: EngineMachineKind;
}

export interface EngineVoiceCommand {
  pair: EnginePair | null;
  state: EngineState;
  /** The loop file to sound (null = silence). */
  file: string | null;
  gain: number;
}

/** MOTOR VOLUME (owner, Nov 21 2026): every motor/engine voice
 *  sits at HALF — the motors were too loud and overran the mix.
 *  One multiplier at the command seam, so every seat (buggy and
 *  ship, every race pair) halves together; the voices themselves
 *  and their per-pair staging gains are untouched. */
export const MOTOR_VOLUME = 0.5;

/** The pure brain: frame truth → what should be sounding. Silent when
 *  the machine isn't running, when the seat is blank, or when the
 *  listener is out of earshot. The state is the movement read and
 *  nothing else; the gain is the seat's staging, flat in both states
 *  (no breathing — the loops' own recorded levels carry the states). */
export function engineVoiceCommand(input: EngineVoiceInput): EngineVoiceCommand {
  const silent: EngineVoiceCommand = { pair: null, state: "idle", file: null, gain: 0 };
  if (!input.running) return silent;
  const ear = clamp01(input.earshot01);
  if (ear <= 0) return silent;
  const pair = enginePairFor(input.race, input.source, input.machine ?? "buggy");
  if (!pair) return silent;
  const state: EngineState = input.moving ? "full" : "idle";
  return { pair, state, file: engineFileFor(pair, state), gain: pair.gain * ear * MOTOR_VOLUME };
}

// ---- the player (thin WebAudio shell over the brain) ---------------------

/** The state switch's crossfade (pencil): a setTargetAtTime tau that
 *  settles in ~150 ms — no click, no sweep, no bend. */
export const ENGINE_SWITCH_FADE_TC = 0.05;

interface LiveVoice {
  /** pair id + state — the standing voice's identity. */
  key: string;
  src: AudioBufferSourceNode;
  gain: GainNode;
}

/** The ground's engine player. Hangs off the battle bus (the ground's
 *  own sub-mix under the one master — mute governs it). Each shipped
 *  loop file IS the loop: it plays whole, looped, at rate 1.0 forever
 *  — the seamlessness is in the file (rendered + measured), never in
 *  playback tricks. A state or pair change crossfades the standing
 *  voice into the new file. Buffers load lazily on the first frame
 *  that wants a voice; a voice whose file hasn't landed yet starts
 *  the moment it decodes if the machine is still asking. */
class EngineVoicePlayer {
  private buffers = new Map<string, AudioBuffer>();
  private loadStarted = false;
  private live: LiveVoice | null = null;
  private wantedKey: string | null = null;
  private lastInput: EngineVoiceInput | null = null;

  private loadBuffers(ctx: AudioContext): void {
    if (this.loadStarted) return;
    this.loadStarted = true;
    for (const pair of ALL_ENGINE_PAIRS) {
      for (const state of ["idle", "full"] as const) {
        const file = engineFileFor(pair, state);
        const key = `${pair.id}:${state}`;
        fetch(`${ENGINE_AUDIO_BASE}${file}`)
          .then((r) => {
            if (!r.ok) throw new Error(`engine ${file}: HTTP ${r.status}`);
            return r.arrayBuffer();
          })
          .then((ab) => ctx.decodeAudioData(ab))
          .then((buf) => {
            this.buffers.set(file, buf);
            // The machine asked for this voice before it landed: if
            // it is still the wanted one, the next update() starts it.
            if (this.wantedKey === key) this.kick();
          })
          .catch((e) => console.warn("[engine-voice] loop unavailable:", file, e));
      }
    }
  }

  /** Re-run the last command (used when a buffer lands late). */
  private kick(): void {
    if (this.lastInput) this.update(this.lastInput);
  }

  private fadeOut(live: LiveVoice, ctx: AudioContext, tc = 0.07, stopAfter = 0.3): void {
    const t = ctx.currentTime;
    try {
      live.gain.gain.cancelScheduledValues(t);
      live.gain.gain.setTargetAtTime(0.0001, t, tc);
      live.src.stop(t + stopAfter);
    } catch { /* already stopped */ }
    window.setTimeout(() => {
      try { live.src.disconnect(); live.gain.disconnect(); } catch { /* gone */ }
    }, 350);
  }

  /** One frame of truth from the ground view. Cheap when nothing
   *  changes: the standing voice just plays; an earshot drift is one
   *  smoothed gain write. The rate is never written after start —
   *  it is 1.0 by construction and by law. */
  update(input: EngineVoiceInput): void {
    this.lastInput = input;
    const cmd = engineVoiceCommand(input);
    this.wantedKey = cmd.pair ? `${cmd.pair.id}:${cmd.state}` : null;
    if (sound.muted) {
      this.stopAll();
      return;
    }
    const got = sound.getBattleBus();
    if (!got) {
      this.stopAll();
      return;
    }
    const { ctx, bus } = got;
    this.loadBuffers(ctx);
    const t = ctx.currentTime;

    if (!cmd.pair || !cmd.file) {
      if (this.live) {
        const old = this.live;
        this.live = null;
        this.fadeOut(old, ctx);
      }
      return;
    }
    const key = `${cmd.pair.id}:${cmd.state}`;
    if (this.live && this.live.key === key) {
      // Same voice, same state: just the earshot in the gain.
      this.live.gain.gain.setTargetAtTime(Math.max(0.0001, cmd.gain), t, 0.1);
      return;
    }
    // State switch or pair change (the cascade flip): crossfade.
    if (this.live) {
      const old = this.live;
      this.live = null;
      this.fadeOut(old, ctx, ENGINE_SWITCH_FADE_TC, 0.35);
    }
    const buf = this.buffers.get(cmd.file);
    if (!buf) return; // loadBuffers is fetching it; kick() restarts us
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.playbackRate.value = 1.0; // THE LAW: the rate never bends.
    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    gain.gain.setTargetAtTime(Math.max(0.0001, cmd.gain), t, ENGINE_SWITCH_FADE_TC);
    src.connect(gain);
    gain.connect(bus);
    src.start(0);
    this.live = { key, src, gain };
  }

  /** Every voice off, now (view unmount, mute). */
  stopAll(): void {
    this.wantedKey = null;
    if (!this.live) return;
    const old = this.live;
    this.live = null;
    const got = sound.getBattleBus();
    if (got) this.fadeOut(old, got.ctx, 0.05, 0.25);
    else {
      try { old.src.stop(); } catch { /* gone */ }
    }
  }

  /** Test/debug surface: the voice standing right now. The rate is
   *  reported so a bend, if one ever crept back in, shows itself. */
  debugLive(): { key: string; rate: number } | null {
    if (!this.live) return null;
    return { key: this.live.key, rate: this.live.src.playbackRate.value };
  }
}

export const engineVoice = new EngineVoicePlayer();
