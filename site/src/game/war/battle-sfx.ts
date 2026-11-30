// Battle soundscape — WebAudio SFX. Explosions are PRODUCED FILES
// (the bake: site/public/audio/sfx/, derived from the opening's boom);
// tracers, impacts, stingers and comms remain synthesized for now.
// There is NO battle bed: the layered synth wash was removed
// 2026-11-02 on the owner's stranger-run verdict ("wave after wave of
// static… taking up the whole thing") — between events, quiet.
// (Owner 2026-10-05, his sound doctrine: "every transition gets generated SFX
// that coincides with the scene; your ears know where you are before your
// eyes catch up." "Sound is animation: distant bombardment
// sounds distant, T4s sniping crack." Generative music stays dead.)
//
// Runs on the game's single AudioContext: most voices via
// sound.getBattleBus() (a compressor-glued sub-mix under master);
// explosions via sound.getBoomTap() — the straight road past both EQ
// racks, so the graded files reach the speaker as themselves.
// Autoplay-safe: inert until attach() is called from a user gesture.

import { sound } from "../sound";
import type { ScenePhase } from "./battle-scene-model";
import { zoomBusGain, zoomVirtualRadius, clampZoomBand } from "../audio/zoom-audio";
import {
  eventPan, eventBehindDull, mulberry32, jit, clampPan,
  type ListenerPose,
} from "../audio/spatial";

// ---------------------------------------------------------------------------
// Pure mappings — unit-tested, no audio needed.
// ---------------------------------------------------------------------------

/** dist01: 0 = at the camera, 1 = at/beyond the view edge. Near-field punch
 *  falls off exponentially to a far-field whisper. Ground-cam hits harder. */
export function blastGain(dist01: number, groundCam: boolean): number {
  const d = Math.min(1.2, Math.max(0, dist01));
  let g = 0.9 * Math.exp(-2.6 * d);
  if (groundCam) g *= 1.3;
  return Math.min(1, Math.max(0, g));
}

/** Distance-muffled explosions: far blasts lose their top end. */
export function blastCutoff(dist01: number): number {
  const d = Math.min(1.2, Math.max(0, dist01));
  return Math.round(9000 * Math.pow(280 / 9000, d));
}

/** THE NEAR FLOOR (owner's design law, Nov 5 2026 — the sound-proof
 *  fix, Nov 6): a produced file voice must be heard WHOLE up front.
 *  The baked near/far takes already carry the depth read — the near
 *  take IS the bright master the owner picked — so inside the near
 *  zone (d < 0.45, where the near take plays) the live lowpass never
 *  closes below this floor: no double-darkening of a take he graded.
 *  (Before the fix, blastCutoff ran at every distance: 9,000 Hz at
 *  point blank, ~1,900 Hz by the split — the crack band stripped off
 *  the near takes across the whole up-front zone, worst on the Reaver
 *  whose take is a distant-perspective recording to begin with.)
 *  Beyond the split the Depth Rule runs exactly as before: the far
 *  take is baked dark AND blastCutoff continues the read. */
export const NEAR_CUTOFF_FLOOR = 16000;

/** The live lowpass a PRODUCED FILE voice plays under: blastCutoff
 *  with the near floor applied. (Synth paths — tracers, impacts —
 *  keep raw blastCutoff: they are recipes, not recordings.) */
export function voiceCutoff(dist01: number): number {
  const d = Math.min(1.2, Math.max(0, dist01));
  if (d < 0.45) return Math.max(blastCutoff(d), NEAR_CUTOFF_FLOOR);
  return blastCutoff(d);
}

/** Which stinger a doctrine phase transition earns. Null = no stinger.
 *  "approach" earns NONE (owner, Nov 3 2026): deployment is silent — nothing
 *  has touched down, so no battle noise may sound; the old synthesized
 *  approach drone was an uncaused sound and is struck under the Truth Law. */
export function stingerForPhase(phase: ScenePhase): "touchdown" | "contact" | "weaponsFree" | null {
  switch (phase) {
    case "touchdown": return "touchdown";
    case "contact": return "contact";
    case "weapons-free": return "weaponsFree";
    default: return null; // "approach" is silent; "resolved" is covered by victor()
  }
}

/** THE BAKE — produced explosion files (sound round 3, baked
 *  2026-11-02; landed 2026-11-02 in the sound-landing pour). The
 *  explosion family is DERIVED from the opening's title-slam recording
 *  (intro-boom.m4a) itself — resample / lowpass / body-lift transforms
 *  of the one sound the owner pointed at and said "that was an
 *  explosion." FROZEN: these files are the owner's graded set; do not
 *  rebake or substitute. Playback keeps the live distance model
 *  (blastGain / blastCutoff), pan and voice throttling — what retired
 *  is the live SYNTHESIS of the explosion voice (explosionParams and
 *  its layer stack are gone on purpose).
 *
 *  The manifest is EXPLOSIONS ONLY. There is deliberately no bed file
 *  and no comms file here: the bed is DEAD (owner, stranger run #2 —
 *  the synthesized wash he heard as "waves from the sea… static
 *  taking up the whole thing" is removed, not replaced; between
 *  events the battle is quiet), and comms keeps its existing plumbing
 *  this pour. Round 3's boom-distant voice is likewise not shipped:
 *  its only caller was the bed's ambient crackle timer — uncaused
 *  distant booms are exactly the fake noise the Sound Truth Law bans.
 *  Real far explosions still read far through explosionFile's far
 *  takes + the distance lowpass. */
export const SFX_BASE = "/audio/sfx/";
export const SFX_FILES = {
  bigNear: "boom-big-near.m4a",     // the reference recording, produced
  bigNearB: "boom-big-near-b.m4a",  // second take: +3% pitch, shorter tail
  bigFar: "boom-big-far.m4a",
  smallNear: "boom-small-near.m4a",
  smallFar: "boom-small-far.m4a",
} as const;
export type SfxFile = (typeof SFX_FILES)[keyof typeof SFX_FILES];

/** Which baked file an explosion plays. Near/far split at d = 0.45 —
 *  the live distance lowpass (blastCutoff) still interpolates the
 *  middle continuously. Big near blasts alternate the two takes by
 *  variant so a barrage doesn't machine-gun one identical sample. */
export function explosionFile(big: boolean, dist01: number, variant: number): SfxFile {
  const near = dist01 < 0.45;
  if (big) return near ? (variant % 2 === 0 ? SFX_FILES.bigNear : SFX_FILES.bigNearB) : SFX_FILES.bigFar;
  return near ? SFX_FILES.smallNear : SFX_FILES.smallFar;
}

// ---------------------------------------------------------------------------
// PHASE 2 — THE OWNER'S BOARD, WIRED (2026-11-02). Every voice below is
// a take the owner picked by ear from the candidate board (PICKS.md is
// the ledger) and a file baked from THAT take only — no substitutions,
// no synth shapers on the files: they ride the same post-rack straight
// road as the explosions (sound.getBoomTap). Depth is baked (near/far
// variants, darker far) AND live (blastGain / blastCutoff / pan), the
// same pattern as the boom family — except the ROCKET BANK, whose
// ladder is three REAL takes at three real distances, and the PLASMA
// LANCE, whose distance law is the owner's PRESENCE FLOOR (below).
//
// The firing model (owner, 2026-11-02): rate-of-fire weapons sound ONE
// SHOT PER SHOT; the only continuous voices are the EMP and the
// GRAVITRON, looping exactly while their weapon is active. Sporadic
// fire law: per-event seeded jitter + per-voice start spacing, so a
// squad firing on one sim pass sounds like individual weapons on
// human-irregular timings, never a unison volley. (The one true
// unison — a commanded Thresher salvo — is ONE bank event by design.)
// Sound Truth Law: no voice exists without its event — whistles sound
// only while a shell truly flies, boots only while troops move, loops
// only while their weapon is up. The GROWL is GONE (owner: "take it
// completely out") — no growl voice exists in this build.
// ---------------------------------------------------------------------------

export const VOICE_FILES = {
  turretNear: "voice-turret-near.m4a",       // Chaingun Turret ← chaingun-b
  turretFar: "voice-turret-far.m4a",
  bulwarkNear: "voice-bulwark-near.m4a",     // Bulwark troops ← chaingun-a (the Vulcan)
  bulwarkFar: "voice-bulwark-far.m4a",
  reaverNear: "voice-reaver-near.m4a",       // Reaver troops ← chaingun-d
  reaverFar: "voice-reaver-far.m4a",
  longeyeNear: "voice-longeye-near.m4a",     // Longeye ← sniper-c (single .50 shots)
  longeyeFar: "voice-longeye-far.m4a",
  bankClose: "voice-bank-close.m4a",         // Thresher bank ← rocketbank-a/b/c,
  bankMid: "voice-bank-mid.m4a",             // a REAL distance ladder
  bankFar: "voice-bank-far.m4a",
  trebuchetNear: "voice-trebuchet-near.m4a", // Trebuchet ← trebuchet-c
  trebuchetFar: "voice-trebuchet-far.m4a",
  streakClose: "voice-streak-close.m4a",     // whistle tag-alongs ← streak-a (close),
  streakFar: "voice-streak-far.m4a",         // streak-e (far),
  streakPoolB: "voice-streak-pool-b.m4a",    // streak-b/c/d (overlap pool)
  streakPoolC: "voice-streak-pool-c.m4a",
  streakPoolD: "voice-streak-pool-d.m4a",
  plasmaNear: "voice-plasma-near.m4a",       // Plasma Lance ← plasma-recipe5
  plasmaFar: "voice-plasma-far.m4a",
  empLoop: "voice-emp-loop.m4a",             // EMP ← gravitron-recipe2 (reassigned by the owner)
  gravitronLoop: "voice-gravitron-loop.m4a", // Gravitron ← march-d (the march)
  bootsLoop: "voice-boots-loop.m4a",         // Boots ← boots-c (natural pace)
} as const;
export type VoiceFile = (typeof VOICE_FILES)[keyof typeof VOICE_FILES];

export type ShotVoice = "turret" | "bulwark" | "reaver" | "longeye" | "plasma" | "trebuchet" | "bank";

/** Which baked file a shot plays. One-shots split near/far at
 *  d = 0.45 like the booms; the bank walks its REAL ladder in thirds. */
export function voiceFile(voice: ShotVoice, dist01: number): VoiceFile {
  const d = Math.min(1.2, Math.max(0, dist01));
  switch (voice) {
    case "bank":
      return d < 0.33 ? VOICE_FILES.bankClose : d < 0.66 ? VOICE_FILES.bankMid : VOICE_FILES.bankFar;
    case "turret": return d < 0.45 ? VOICE_FILES.turretNear : VOICE_FILES.turretFar;
    case "bulwark": return d < 0.45 ? VOICE_FILES.bulwarkNear : VOICE_FILES.bulwarkFar;
    case "reaver": return d < 0.45 ? VOICE_FILES.reaverNear : VOICE_FILES.reaverFar;
    case "longeye": return d < 0.45 ? VOICE_FILES.longeyeNear : VOICE_FILES.longeyeFar;
    case "plasma": return d < 0.45 ? VOICE_FILES.plasmaNear : VOICE_FILES.plasmaFar;
    case "trebuchet": return d < 0.45 ? VOICE_FILES.trebuchetNear : VOICE_FILES.trebuchetFar;
  }
}

/** THE PRESENCE FLOOR (owner, refined 2026-11-02): plasma is audible
 *  and identifiable at ANY range — "if it's a mile away, I just want
 *  it to be known that it's there" — but never full-loud far, because
 *  loudness is threat direction and the sound must not lie. So the
 *  gain follows blastGain down to a floor and no further; the darkening
 *  (blastCutoff, floored in shot()) still tells the distance. */
export const PLASMA_FLOOR = 0.16;
export function plasmaGain(dist01: number, groundCam: boolean): number {
  return Math.max(blastGain(dist01, groundCam), groundCam ? PLASMA_FLOOR * 1.4 : PLASMA_FLOOR);
}

/** Sporadic fire: a seeded 0–150 ms human-irregular offset per shot,
 *  so simultaneous sim events land as individual weapons. */
export function shotJitterMs(seed: number): number {
  return Math.floor(mulberry32(seed)() * 150);
}

/** Per-voice tuning for shot(): the playback scale riding the live
 *  distance gain (the frozen boom plays at 1.0–1.35 on the same road
 *  and stays the top of the hierarchy — every voice here sits under
 *  it, per the loudness ladder), the minimum spacing between STARTS
 *  of one voice, and its simultaneous-file cap. Caps + spacing are
 *  the coexistence law in numbers: everything sounds at once, nothing
 *  stacks into mud, no voice overrides another into inaudibility. */
export const VOICE_TUNING: Record<ShotVoice, { gain: number; minGapMs: number; cap: number }> = {
  // WEAPON-SOUND CREW (Nov 20 2026): the chaingun's own cycle is
  // 280 ms (ground-turret-auto EXCHANGE_TICK_S) — a 320 ms spacing
  // floor sat ABOVE the gun's cycle, and the state is ONE per voice,
  // shared by every chaingun on the field (turrets + buggy + ship
  // guns): starts were rationed to ~2–3/s total and lagged the
  // muzzles, so a field of chainguns read to the owner's ear as
  // "the chain guns don't come through". Floor now sits under the
  // cycle (160 ms) with one more pending slot; the take still
  // overlaps itself into the wall of fire. Pencil — his ear grades.
  turret: { gain: 0.62, minGapMs: 160, cap: 3 },
  bulwark: { gain: 0.55, minGapMs: 75, cap: 4 },
  reaver: { gain: 0.5, minGapMs: 75, cap: 4 },
  longeye: { gain: 0.72, minGapMs: 115, cap: 4 },
  plasma: { gain: 0.92, minGapMs: 950, cap: 2 },
  trebuchet: { gain: 0.8, minGapMs: 700, cap: 2 },
  bank: { gain: 0.8, minGapMs: 950, cap: 2 },
};

// ---------------------------------------------------------------------------
// Depth pass (owner 2026-10-24: "our sounds suck — explosions and shit like
// that; I need more depth in my audio for sure"). The census it answers:
// direction was ABSENT (no panner anywhere in the game — a blast on your
// left sounded identical to one on your right); every explosion replayed
// the same noise buffer from offset 0 at identical constants, so repeat
// #50 was repeat #1; tracer fire took distance as gain only, its filter
// frequencies constant (far fire quieter but never duller); the battle
// mix was DRY while the star map owned a cathedral. The recipes below
// are pure functions of (size, dist01, ground, seed) — the engine renders
// them, tests and scripts/audio-measure.ts hold them accountable.
// ---------------------------------------------------------------------------

/** Weapon-fire dulling with distance: a multiplier on the fire recipes'
 *  filter frequencies. 1 at the muzzle, 0.35 at the view edge — far
 *  fire loses its top end, it doesn't just get quieter. */
export function fireDull(dist01: number): number {
  const d = Math.min(1, Math.max(0, dist01));
  return 1 - 0.65 * d;
}

export interface ImpactParams {
  gain: number;
  cutoff: number;   // chain lowpass — far strikes lose their ring
  detune: number[]; // per-partial detune multipliers (seeded, was Math.random)
  strikeFreq: number;
  groanFrom: number;
  groanTo: number;
}

/** Hull-impact recipe: struck-plate partials + the strike transient +
 *  the hull groan, parameterized so repeats vary and distance dulls. */
export function impactParams(dist01: number, ground: boolean, seed: number): ImpactParams {
  const d = Math.min(1.2, Math.max(0, dist01));
  const rng = mulberry32(seed);
  return {
    gain: blastGain(d, ground),
    cutoff: Math.max(500, blastCutoff(d)),
    detune: [0.97 + rng() * 0.06, 0.97 + rng() * 0.06, 0.97 + rng() * 0.06, 0.97 + rng() * 0.06],
    strikeFreq: jit(rng, 2600, 0.15),
    groanFrom: jit(rng, 96, 0.1),
    groanTo: 41,
  };
}

/** One spatialized one-shot, as the mix rendered it. The engine keeps a
 *  short log of these — the driven harness reads it through the battle
 *  probe to prove distance and direction were actually applied, event
 *  by event. (Ears are the owner's; this is the paper trail.) */
export interface SpatialEvent {
  kind: "explosion" | "tracer" | "impact" | "voice" | "streak" | "loop";
  x: number;
  y: number;
  dist01: number;
  gain: number;
  cutoff: number;
  pan: number;
  big?: boolean;
  tracerKind?: string;
  /** Phase-2 file voices: which seat sounded ("turret", "longeye",
   *  "emp", "gravitron", "boots", a streak take…) and which file. */
  voice?: string;
  file?: string;
}

// ---------------------------------------------------------------------------
// Engine
// ---------------------------------------------------------------------------

export interface BattleCamView {
  x: number; // world 0..1 camera center
  y: number;
  radius: number; // world-units view radius (shrinks as you zoom in)
  ground: boolean; // ground-cam: everything hits nearer and harder
}

const MAX_BOOM_VOICES = 6;
const TRACER_MIN_MS = 70;
const FAR_BOOM_MIN_MS = 400;
const DROPSHIP_MIN_MS = 6000;
const FLANK_MIN_MS = 4000;

class BattleSfx {
  private ctx: AudioContext | null = null;
  private bus: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private cam: () => BattleCamView = () => ({ x: 0.5, y: 0.5, radius: 0.6, ground: false });
  private lastResumeTry = 0; // live() throttles its resume attempts
  private lastPhase: string | null = null;
  // Zoom-driven audio LOD (seamless-world spec §5): zoomBusGain() scales the
  // bus gain, zoomVirtualRadius() feeds dist() below. Defaults = Z4 ground,
  // i.e. byte-identical behavior to before the zoom LOD existed.
  private zoomBand: 1 | 2 | 3 | 4 = 4;
  private zoomGain = 1;
  private zoomRadius = 0;
  private busBaseGain = 0.9; // battle bus nominal gain, captured on attach
  private lastTracerMs = 0;
  private lastFarBoomMs = 0;
  private lastDropshipMs = 0;
  private lastFlankMs = 0;
  private boomVoices = 0;
  // Shared saturation — tanh grit so layered synth blasts (impacts)
  // bite instead of just getting louder. Built on attach, feeds the
  // bus. (Explosions used to run through it; the produced files play
  // straight since the sound-landing pour — a file is already
  // mastered, saturation is synth plumbing.)
  private boomShaper: WaveShaperNode | null = null;
  // The explosions' straight road (sound.getBoomTap) — acquired on
  // attach; null until then, and explosion() falls back to the bus.
  // A GainNode: detach() fades it to zero so file voices end with the
  // scene (see silenceOutputs).
  private boomTap: GainNode | null = null;
  // Exit teardown latch: true between detach() and the next attach() /
  // reset(). While latched, BOTH final battle gains sit at zero.
  private silenced = false;
  // Produced files (THE BAKE + the Phase-2 voice bake): decoded
  // buffers by file name, loaded once on first attach; loadStarted
  // latches the attempt.
  private buffers = new Map<string, AudioBuffer>();
  // Phase-2 voice state: per-voice start spacing + in-flight counts
  // (the sporadic-fire machinery), live streak whistles by handle,
  // and the continuous loops (EMP / Gravitron / boots) by key.
  private voiceStarts = new Map<ShotVoice, { lastStartMs: number; active: number }>();
  private streaks = new Map<number, { src: AudioBufferSourceNode; gain: GainNode; done: () => void }>();
  private streakSeq = 1;
  private streakPoolFlip = 0;
  private loops = new Map<string, { src: AudioBufferSourceNode; gain: GainNode; done: () => void }>();
  private loadStarted = false;
  private variantFlip = 0;
  // The ground layer's ears (fps-ground seam): when a listener pose is
  // registered it REPLACES the camera for all position math — distance,
  // pan, behind-dull. Null = the Helm camera drives, as before.
  private listenerGetter: (() => ListenerPose) | null = null;
  // Rolling seed for per-event recipe variation (a counter, not a clock:
  // deterministic per session, different for every event).
  private eventSeed = 1;
  // Paper trail of the last spatialized one-shots (see SpatialEvent).
  private spatialLog: SpatialEvent[] = [];
  // The battle space — a generated-impulse convolver the explosion
  // layers send into, so a blast happens SOMEWHERE. Built on attach.
  private spaceVerb: ConvolverNode | null = null;

  /** Camera supplier — the scene sets this so blasts get distance. */
  setCamera(getter: () => BattleCamView): void {
    this.cam = getter;
  }

  /** Register the ground layer's ears — a hero's position + heading
   *  (game/audio/spatial.ts ListenerPose; heading in atan2(dy, dx)
   *  world convention). While registered, explosion/tracer/impact are
   *  mixed from the hero's ears: distance from the hero, stereo pan by
   *  relative bearing, sounds behind duller than sounds ahead. Pass
   *  null to hand the mix back to the Helm camera. */
  setListenerPose(getter: (() => ListenerPose) | null): void {
    this.listenerGetter = getter;
  }

  /** The last 64 spatialized one-shots, as rendered. Read-only proof
   *  surface for tests and the driven harness (via the battle probe). */
  spatialEvents(): SpatialEvent[] {
    return [...this.spatialLog];
  }

  /** The effective listener the mix is using right now. */
  debugListener(): { x: number; y: number; radius: number; ground: boolean; heading: number | null } {
    const p = this.pose();
    return { x: p.x, y: p.y, radius: p.radius, ground: p.ground, heading: p.heading ?? null };
  }

  private logSpatial(e: SpatialEvent): void {
    this.spatialLog.push(e);
    if (this.spatialLog.length > 64) this.spatialLog.splice(0, this.spatialLog.length - 64);
  }

  private nextSeed(): number {
    this.eventSeed = (this.eventSeed * 1103515245 + 12345) & 0x7fffffff;
    return this.eventSeed;
  }

  /** Zoom-driven audio LOD (seamless-world spec §5) — the scene calls this
   *  from the frame loop with the current zoom band (1 = orbit … 4 = ground).
   *  Applies the zoom gain multiplier onto the bus gain and the zoom virtual
   *  radius into the EXISTING blastGain/blastCutoff distance curve — one
   *  curve, fed by zoom, no second distance model. Out-of-range clamps to
   *  the nearest band; non-finite fails safe to Z1 (silent). Mute toggle
   *  behavior unchanged — master still governs the bus. */
  setZoomAudioLevel(z: number): void {
    const band = clampZoomBand(z);
    if (band === this.zoomBand) return;
    this.zoomBand = band;
    this.zoomGain = zoomBusGain(band);
    this.zoomRadius = zoomVirtualRadius(band);
    this.applyZoomGain();
  }

  /** Push the zoom gain multiplier onto the bus gain (smoothed — no clicks).
   *  Scales the bus's nominal gain, so Z4 is identical to today's level. */
  private applyZoomGain(): void {
    if (!this.ctx || !this.bus) return;
    this.bus.gain.setTargetAtTime(this.busBaseGain * this.zoomGain, this.ctx.currentTime, 0.25);
  }

  /** Call from a user gesture (tap in the scene). Safe to call repeatedly. */
  attach(): void {
    const a = sound.getBattleBus();
    if (!a) return;
    const fresh = !this.ctx;
    this.ctx = a.ctx;
    this.bus = a.bus;
    const bt = sound.getBoomTap();
    if (bt) this.boomTap = bt.tap;
    if (fresh) {
      this.ensureNoise();
      this.ensureBoomShaper();
      this.ensureSpace();
      this.loadBuffers();
      this.busBaseGain = this.bus.gain.value;
    }
    this.applyZoomGain(); // a zoom level set pre-attach takes effect now
    this.wakeOutputs(); // a scene re-entered after exit teardown sounds again
  }

  /** Fetch + decode the produced explosion files once. Fire-and-forget:
   *  the first battle's opening second may race the decode, so
   *  explosions carry a one-oscillator fallback (boomFallback) that
   *  retires the moment the real sound can play. Same-origin static
   *  files — a failure here means the deploy is broken, not the mix. */
  private loadBuffers(): void {
    if (this.loadStarted || !this.ctx) return;
    this.loadStarted = true;
    const ctx = this.ctx;
    for (const file of [...Object.values(SFX_FILES), ...Object.values(VOICE_FILES)]) {
      fetch(`${SFX_BASE}${file}`)
        .then((r) => {
          if (!r.ok) throw new Error(`sfx ${file}: HTTP ${r.status}`);
          return r.arrayBuffer();
        })
        .then((ab) => ctx.decodeAudioData(ab))
        .then((buf) => {
          this.buffers.set(file, buf);
        })
        .catch((e) => console.warn("[battle-sfx] produced file unavailable:", file, e));
    }
  }

  /** Play a produced file into a destination at a gain, optionally
   *  through a distance lowpass and at a playback rate. Returns false
   *  when the buffer isn't there (caller decides the fallback). */
  private playFile(
    file: string,
    dest: AudioNode,
    gainValue: number,
    opts: { rate?: number; lpFreq?: number; alsoTo?: AudioNode; onEnded?: () => void } = {},
  ): boolean {
    const ctx = this.ctx;
    const buf = this.buffers.get(file);
    if (!ctx || !buf) return false;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    if (opts.rate) src.playbackRate.value = opts.rate;
    const g = ctx.createGain();
    g.gain.value = gainValue;
    let head: AudioNode = src;
    if (opts.lpFreq) {
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = opts.lpFreq;
      src.connect(lp);
      head = lp;
    }
    head.connect(g);
    g.connect(dest);
    if (opts.alsoTo) g.connect(opts.alsoTo);
    src.start();
    src.onended = () => {
      try { src.disconnect(); g.disconnect(); if (head !== src) head.disconnect(); } catch { /* gone */ }
      opts.onEnded?.();
    };
    return true;
  }

  /** Gentle tanh saturation shared by all explosion layers — grit, not volume.
   *  Drive 0.6 since the v4 port (was 2.1): the hard shaper folded the mix
   *  into its strongest low component, squashing the playable core the v4
   *  recipe grows. At 0.6 the layers keep their own spectra. */
  private ensureBoomShaper(): void {
    if (!this.ctx || !this.bus || this.boomShaper) return;
    const ws = this.ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = i / 128 - 1;
      curve[i] = Math.tanh(0.6 * x);
    }
    ws.curve = curve;
    ws.connect(this.bus);
    this.boomShaper = ws;
  }

  /** Scene close hook. There is still no bed (removed 2026-11-02).
   *  The Phase-2 CONTINUOUS voices (EMP / Gravitron / boots loops,
   *  streak whistles) are caused sounds: when their battle ends, they
   *  end. And since Nov 3 2026 the ONE-SHOTS end too: detach fades both
   *  final battle gains to zero, so no stinger, dropship, explosion
   *  file or tracer tail can bleed into the shell after exit (owner:
   *  "the sound of the way after you exit that screen"). The context
   *  stays warm for the next battle. */
  detach(): void {
    this.stopAllLoops();
    this.silenceOutputs();
  }

  /** Forget phase state — call when a new battle starts. */
  reset(): void {
    this.lastPhase = null;
    this.spatialLog = [];
    this.stopAllLoops();
    this.wakeOutputs(); // a fresh battle is audible even before a gesture
  }

  /** Fade BOTH final battle gains to zero. Every battle sound funnels
   *  into exactly two gains: the battle bus (synth voices, loops, and
   *  anything not on the straight road) and the boom tap (explosions,
   *  streaks and file voices — which BYPASS the bus, so fading the bus
   *  alone would leave booms ringing in the shell). Fading both ends
   *  every present and future one-shot with the scene, with no
   *  per-call-site wiring. Guarded for detach-before-attach. */
  private silenceOutputs(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const node of [this.bus, this.boomTap]) {
      if (!node) continue;
      node.gain.cancelScheduledValues(t);
      node.gain.setTargetAtTime(0.0001, t, 0.05);
    }
    this.silenced = true;
  }

  /** Restore the battle outputs after an exit teardown. The bus
   *  returns through the zoom law (applyZoomGain); the tap returns to
   *  its unity master level — the file IS its own master there. */
  private wakeOutputs(): void {
    if (!this.silenced) return;
    this.silenced = false;
    this.applyZoomGain();
    if (this.ctx && this.boomTap) {
      this.boomTap.gain.setTargetAtTime(1, this.ctx.currentTime, 0.1);
    }
  }

  /** Every continuous voice off, now: loops ramp out and stop,
   *  whistles are cut. One-shots are untouched (they end themselves). */
  private stopAllLoops(): void {
    for (const id of [...this.streaks.keys()]) this.streakStop(id);
    for (const key of [...this.loops.keys()]) this.setLoop(key, false, 0.5, 0.5, 0, 0);
  }

  /** Attached = the engine has woken on a gesture (context in hand).
   *  (Was "the bed is running" until the bed's removal, 2026-11-02.) */
  get attached(): boolean {
    return this.ctx !== null;
  }

  // --- internals ----------------------------------------------------------

  private ensureNoise(): void {
    if (!this.ctx || this.noiseBuf) return;
    // 4s of white noise — long enough that a one-shot can start at a
    // seeded offset (up to 1.4s in) and still have its full tail inside
    // the buffer. The buffer is the instrument's string; the offset is
    // where each event plucks it.
    const len = this.ctx.sampleRate * 4;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
  }

  /** The battle space — a small generated-impulse convolver (decaying
   *  noise, no audio files) fed by explosion sends. The star map has
   *  its cathedral; the battlefield gets a shorter, dirtier room: a
   *  blast should happen SOMEWHERE, with a horizon that throws a
   *  little of it back. Output lands on the bus (post-saturation —
   *  space is what the grit echoes in, not more grit). */
  private ensureSpace(): void {
    if (!this.ctx || !this.bus || this.spaceVerb) return;
    const c = this.ctx;
    const seconds = 1.6;
    const len = Math.floor(c.sampleRate * seconds);
    const ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const n = Math.random() * 2 - 1;
        const prev = i > 0 ? d[i - 1] : 0;
        // progressively smoother = darker with distance into the tail
        const smooth = 0.25 + 0.55 * (i / len);
        d[i] = (n * (1 - smooth) + prev * smooth) * Math.pow(1 - i / len, 2.1);
      }
    }
    const verb = c.createConvolver();
    verb.buffer = ir;
    const outGain = c.createGain();
    outGain.gain.value = 0.85;
    verb.connect(outGain);
    outGain.connect(this.bus);
    this.spaceVerb = verb;
  }

  /** A send into the battle space at the recipe's wet level, or null
   *  when the space isn't built. Connect a layer's gain node here in
   *  ADDITION to its dry destination. */
  private spaceSend(wet: number): GainNode | null {
    if (!this.ctx || !this.spaceVerb || wet <= 0.01) return null;
    const g = this.ctx.createGain();
    g.gain.value = wet;
    g.connect(this.spaceVerb);
    return g;
  }

  /** 0 = live. Everything routes here so mute/state checks are uniform. */
  private live(): boolean {
    if (!this.ctx || !this.bus || sound.muted) return false;
    if (this.ctx.state !== "running") {
      // Android suspends/interrupts the context mid-session (audio-focus
      // loss, screen off, an incoming call). Scheduling into a frozen
      // clock is silence now and a stacked blast if it ever thaws, so
      // refuse this event, ask for resume, and let the unlock keeper /
      // the player's next tap land it. (Owner field report 2026-10-25:
      // in the beachhead, NO sound at all — the bed and one-shots kept
      // "playing" into a suspended context nothing ever re-resumed.)
      const nowMs = performance.now();
      if (nowMs - this.lastResumeTry > 250) {
        this.lastResumeTry = nowMs;
        try { void this.ctx.resume(); } catch { /* not resumable yet */ }
      }
      return false;
    }
    return true;
  }

  /** A slice of the shared noise buffer. `offsetSec` starts the slice
   *  that far into the buffer — the depth pass seeds it per event, so
   *  two explosions never share a waveform. Callers that use an offset
   *  must start the source with the same offset: start(t, offsetSec). */
  private noise(dur: number, offsetSec = 0): AudioBufferSourceNode | null {
    if (!this.ctx || !this.noiseBuf) return null;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    s.loop = true;
    s.loopStart = 0;
    s.loopEnd = Math.min(this.noiseBuf.duration, offsetSec + dur + 0.1);
    return s;
  }

  private adsrGain(peak: number, attack: number, dur: number): GainNode | null {
    if (!this.ctx) return null;
    const t = this.ctx.currentTime;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    return g;
  }

  private play(node: AudioNode, stopAfter: number): void {
    if (!this.ctx || !this.bus) return;
    node.connect(this.bus);
    const t = this.ctx.currentTime + stopAfter + 0.1;
    for (const n of [node]) {
      if (n instanceof AudioBufferSourceNode || n instanceof OscillatorNode) {
        try { n.start(); } catch { /* already started */ }
        try { n.stop(t); } catch { /* already stopped */ }
        n.onended = () => { try { n.disconnect(); } catch { /* gone */ } };
      }
    }
  }

  /** The effective listener: the ground layer's registered pose when
   *  one is set (its own radius, its own ground flag, its heading),
   *  otherwise the scene camera — with the zoom LOD virtual radius
   *  folded in exactly as dist() has always applied it. */
  private pose(): { x: number; y: number; radius: number; ground: boolean; heading?: number } {
    if (this.listenerGetter) {
      const l = this.listenerGetter();
      return {
        x: l.x,
        y: l.y,
        radius: Math.max(0.05, l.radius ?? 0.45),
        ground: l.ground ?? l.heading !== undefined,
        heading: l.heading,
      };
    }
    const c = this.cam();
    // Zoom LOD virtual radius: at altitude the audio pretends the camera's
    // view radius is small, so every explosion reads at/beyond the view edge
    // on the SAME blastGain/blastCutoff curve — distant rumble that opens up
    // as you descend. 0 = no override, the live camera's radius drives (Z4).
    const real = Math.max(0.05, c.radius);
    const r = this.zoomRadius > 0 ? this.zoomRadius : real;
    return { x: c.x, y: c.y, radius: r, ground: c.ground };
  }

  /** Everything the mix knows about an event's position, in one pass:
   *  normalized distance (the blastGain/blastCutoff input), stereo pan,
   *  and the behind-the-ears dull factor (1 outside the ground view). */
  private spatialAt(x: number, y: number): { d: number; pan: number; dull: number; ground: boolean } {
    const p = this.pose();
    let d = Math.hypot(x - p.x, y - p.y) / p.radius;
    if (p.ground) d *= 0.7; // down in the dirt: everything is nearer
    d = Math.min(1.2, Math.max(0, d));
    return {
      d,
      pan: eventPan(x, y, p, p.radius),
      dull: eventBehindDull(x, y, p),
      ground: p.ground,
    };
  }

  /** A per-event stereo chain: layers connect to `input`, the panned
   *  result lands on `dest`. Call done() when the event's longest layer
   *  ends (or on a timer past it) — a disconnected silent panner is the
   *  only garbage an event leaves behind. Falls back to a plain pass-
   *  through on engines without createStereoPanner. */
  private eventChain(pan: number, dest: AudioNode): { input: AudioNode; done: () => void } {
    const ctx = this.ctx!;
    if (typeof ctx.createStereoPanner !== "function") {
      return { input: dest, done: () => { /* nothing to release */ } };
    }
    const panner = ctx.createStereoPanner();
    panner.pan.value = clampPan(pan);
    panner.connect(dest);
    return {
      input: panner,
      done: () => { try { panner.disconnect(); } catch { /* gone */ } },
    };
  }

  // --- one-shots ----------------------------------------------------------

  /** Phase stingers — your ears know where you are before your eyes catch up. */
  phase(p: ScenePhase): void {
    if (p === this.lastPhase) return;
    this.lastPhase = p;
    const stinger = stingerForPhase(p);
    if (!stinger || !this.live()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;

    if (stinger === "touchdown") {
      // Heavy thump + dust rumble — boots on dirt.
      // (HARNESS TREATMENT 2026-10-29: audit core 0.9%, 81% sub — promote
      // the existing 350 Hz thud to carry the cue; the sub sine steps
      // back to garnish level.)
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.setValueAtTime(70, t);
      o.frequency.exponentialRampToValueAtTime(26, t + 0.5);
      const g = this.adsrGain(0.2, 0.008, 0.55)!;
      o.connect(g);
      this.play(g, 0.9);
      o.start(t); o.stop(t + 1);
      const n = this.noise(0.9);
      if (n) {
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass"; lp.frequency.value = 420;
        const ng = this.adsrGain(0.24, 0.02, 0.9)!;
        n.connect(lp); lp.connect(ng);
        this.play(ng, 1.1);
        n.start(t); n.stop(t + 1.2);
      }
      // Midrange thud — the transient phone speakers reproduce (the sub
      // sine above is felt on big speakers, lost on small ones).
      const thud = this.noise(0.25);
      if (thud) {
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass"; bp.frequency.value = 350; bp.Q.value = 0.7;
        const tg = this.adsrGain(1.25, 0.005, 0.5)!;
        thud.connect(bp); bp.connect(tg);
        this.play(tg, 0.4);
        thud.start(t); thud.stop(t + 0.65);
      }
    } else if (stinger === "contact") {
      // Warning swell — first radar visuals.
      for (let i = 0; i < 3; i++) {
        const o = ctx.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = i % 2 === 0 ? 520 : 392;
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass"; lp.frequency.value = 1200;
        const g = this.adsrGain(0.09, 0.05, 0.42)!;
        o.connect(lp); lp.connect(g);
        const at = t + i * 0.45;
        this.play(g, 1.6);
        o.start(at); o.stop(at + 0.6);
      }
    } else if (stinger === "weaponsFree") {
      // Eruption — the battle ignites.
      const n = this.noise(1.6);
      if (n) {
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.setValueAtTime(9000, t);
        lp.frequency.exponentialRampToValueAtTime(400, t + 1.4);
        const g = this.adsrGain(0.5, 0.01, 1.6)!;
        n.connect(lp); lp.connect(g);
        this.play(g, 1.8);
        n.start(t); n.stop(t + 2);
      }
      // Ignition band (sound-max build — the treated rack's documented
      // fix for this cue): the eruption sweep lives above 2 kHz early
      // and below 250 Hz late, and under the maxed master its long sub
      // tail measured 64.5% of the cue — mass a phone speaker cannot
      // play. A fixed 500–900 Hz band burning under the sweep gives the
      // ignition a core that survives the speaker; the sub steps back.
      const ig = this.noise(1.4);
      if (ig) {
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass"; bp.frequency.value = 700; bp.Q.value = 0.6;
        const gg = this.adsrGain(0.24, 0.01, 1.4)!;
        ig.connect(bp); bp.connect(gg);
        this.play(gg, 1.6);
        ig.start(t); ig.stop(t + 1.6);
      }
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.setValueAtTime(100, t);
      o.frequency.exponentialRampToValueAtTime(28, t + 1);
      const g = this.adsrGain(0.28, 0.01, 1.2)!;
      o.connect(g);
      this.play(g, 1.4);
      o.start(t); o.stop(t + 1.5);
      for (let i = 0; i < 4; i++) {
        window.setTimeout(() => this.tracer(i % 2 === 0 ? "crack" : "snipe"), 120 + i * 160);
      }
    }
  }

  /** Explosion at world coords — distance-muffled, direction-panned,
   *  ground-cam hits harder. THE BAKE (sound round 3, landed
   *  2026-11-02): the explosion is a PRODUCED FILE, played straight —
   *  the big near file IS the opening's boom (intro-boom.m4a's blast,
   *  produced), the rest of the family derived from that same
   *  recording, so every blast in the game is the sound the owner
   *  graded and picked. The live plumbing that was never the problem
   *  stays: distance gain (blastGain) and muffle (blastCutoff), pan,
   *  the convolver space send (wet grows with distance), the voice
   *  throttle, the zoom LOD gain (applied per-event now — the road
   *  bypasses the bus it used to ride). What is GONE is the live
   *  synthesis (the v4 layer stack) — a file cannot drift from its
   *  master.
   *
   *  THE STRAIGHT ROAD: the file plays into sound.getBoomTap() —
   *  downstream of BOTH EQ racks (the battle-family insert and the
   *  speaker master) and, since the sound-proof fix (2026-11-06),
   *  downstream of the density comp and the +12 dB master drive too:
   *  the tap hangs on the limiter itself, so what reaches the speaker
   *  measures as the file — not the file minus ≈16 dB at 35 Hz, and
   *  not the file pre-crushed by a comp + drive it never needed (it
   *  was mastered to the ceiling when the owner graded it). It does
   *  NOT pass the boom shaper: the file is already mastered;
   *  saturation is synth plumbing. If the file hasn't decoded yet (first-attach race) or
   *  its fetch failed, ONE sine dropping into the reference's dominant
   *  (~95 → 34 Hz) stands in — the reference's lead component, nothing
   *  else, and only until the real sound can play. */
  explosion(x: number, y: number, big = false): void {
    if (!this.live()) return;
    if (this.boomVoices >= MAX_BOOM_VOICES) return;
    const now = performance.now();
    const sp = this.spatialAt(x, y);
    const d = sp.d;
    if (d > 0.8 && now - this.lastFarBoomMs < FAR_BOOM_MIN_MS) return;
    if (d > 0.8) this.lastFarBoomMs = now;
    const g = blastGain(d, sp.ground) * (big ? 1.35 : 1) * this.zoomGain;
    const cutoff = voiceCutoff(d);
    const out = this.boomTap ?? this.bus!;
    const chain = this.eventChain(sp.pan, out);
    this.logSpatial({ kind: "explosion", x, y, dist01: d, gain: g, cutoff, pan: sp.pan, big });
    this.boomVoices++;

    const send = this.spaceSend(0.1 + 0.12 * d);
    const variant = this.variantFlip++;
    const release = () => {
      this.boomVoices = Math.max(0, this.boomVoices - 1);
      chain.done();
      if (send) { try { send.disconnect(); } catch { /* gone */ } }
    };
    // One gain stage feeds the dry chain AND the space send in
    // parallel — the same shape the old fused envelope used.
    // NO RATE (sound-proof fix, Nov 6 2026): the old deterministic
    // 0.94–1.06 playbackRate walk sped the graded boom up and slowed
    // it down event by event — pitch and tempo both moved. The
    // owner's law (Nov 5): the recording stands whole, "not faster."
    // The variant now chooses only WHICH take plays, never its speed.
    const played = this.playFile(explosionFile(big, d, variant), chain.input, g, {
      lpFreq: cutoff,
      alsoTo: send ?? undefined,
      onEnded: release,
    });
    if (!played) this.boomFallback(chain.input, send, g, big, release);
  }

  /** The one-oscillator stand-in for an explosion whose file isn't
   *  available (load race / failed fetch): a sine dropping into the
   *  reference's dominant band, through the same road + space. It
   *  exists so the game's core event is never silent; it is NOT a
   *  synth voice stack and it retires the moment files load. (Kept
   *  exactly as round 3 justified it — sound-landing pour, 2026-11-02.) */
  private boomFallback(dest: AudioNode, send: GainNode | null, g: number, big: boolean, release: () => void): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const dur = big ? 1.7 : 1.05;
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(big ? 95 : 110, t);
    o.frequency.exponentialRampToValueAtTime(34, t + dur * 0.8);
    const og = this.adsrGain(g * 0.9, 0.008, dur)!;
    o.connect(og); og.connect(dest);
    if (send) og.connect(send);
    o.start(t);
    o.stop(t + dur + 0.2);
    o.onended = () => {
      try { o.disconnect(); og.disconnect(); } catch { /* gone */ }
      release();
    };
  }

  // boomAtDist is GONE with the bed (2026-11-02): it existed to voice
  // the bed crackle's ambient distant booms — uncaused noise, which
  // the Sound Truth Law bans. Real far explosions arrive through
  // explosion() with real coordinates and play the far takes.

  // --- Phase-2 file voices --------------------------------------------------

  /** One shot of a picked voice, at world coords. The file rides the
   *  straight road (boom tap) like the explosions — already mastered,
   *  no synth shaper — under the live distance model: gain and muffle
   *  by position, pan by bearing, zoom LOD folded in. Plasma trades
   *  the gain curve for its presence floor and keeps a cutoff floor
   *  so a far bolt stays IDENTIFIABLE (dark, not gone). The bank walks
   *  its real ladder and takes no synthetic muffle — the takes ARE
   *  the distances.
   *
   *  Sporadic fire: the sim resolves a firing pass simultaneously,
   *  so each shot is scheduled at the voice's next honest start slot
   *  (minGapMs spacing) plus a seeded jitter — five Longeyes on one
   *  pass start as five rifles across ~half a second of ragged time,
   *  each playing its full crack-boom. If the file hasn't decoded yet
   *  the shot is simply silent (voices carry no synth fallback — a
   *  stand-in would be a sound the owner never picked). */
  shot(voice: ShotVoice, x: number, y: number): void {
    if (!this.live()) return;
    const tune = VOICE_TUNING[voice];
    let st = this.voiceStarts.get(voice);
    if (!st) {
      st = { lastStartMs: 0, active: 0 };
      this.voiceStarts.set(voice, st);
    }
    if (st.active >= tune.cap) return;
    const now = performance.now();
    const startAt = Math.max(now, st.lastStartMs + tune.minGapMs) + shotJitterMs(this.nextSeed());
    st.lastStartMs = startAt;
    st.active++;
    const sp = this.spatialAt(x, y);
    const file = voiceFile(voice, sp.d);
    const gain = voice === "plasma"
      ? plasmaGain(sp.d, sp.ground) * tune.gain * this.zoomGain
      : blastGain(sp.d, sp.ground) * tune.gain * this.zoomGain;
    const cutoff = voice === "bank" ? 0 : voice === "plasma"
      ? Math.max(voiceCutoff(sp.d), 850)
      : voiceCutoff(sp.d);
    this.logSpatial({ kind: "voice", x, y, dist01: sp.d, gain, cutoff, pan: sp.pan, voice, file });
    const state = st;
    window.setTimeout(() => {
      state.active = Math.max(0, state.active - 1);
      if (!this.ctx || !this.bus || sound.muted) return;
      const out = this.boomTap ?? this.bus;
      const chain = this.eventChain(sp.pan, out);
      const played = this.playFile(file, chain.input, gain, {
        lpFreq: cutoff > 0 ? cutoff : undefined,
        onEnded: () => chain.done(),
      });
      if (!played) chain.done();
    }, Math.max(0, startAt - now));
  }

  /** Start a looped buffer into a destination. Returns the nodes so
   *  the caller owns the stop, or null when the file isn't ready. */
  private startLoopSource(
    file: string,
    dest: AudioNode,
    gainValue: number,
  ): { src: AudioBufferSourceNode; gain: GainNode } | null {
    const ctx = this.ctx;
    const buf = this.buffers.get(file);
    if (!ctx || !buf) return null;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const gain = ctx.createGain();
    gain.gain.value = gainValue;
    src.connect(gain);
    gain.connect(dest);
    src.start();
    return { src, gain };
  }

  /** A whistle tag-along for a trebuchet shell: starts at the launch,
   *  sounds ONLY while the shell truly flies — the scene calls
   *  streakStop() from the shell's landing splice, and detach() cuts
   *  any whistle whose battle ended mid-flight. One shell = the close
   *  take (or the far take for a far launch); simultaneous flights
   *  draw the overlap pool so a salvo in the air sounds like many
   *  shells imitating each other. Returns a handle, or -1. */
  streakStart(x: number, y: number, far = false): number {
    if (!this.live()) return -1;
    const sp = this.spatialAt(x, y);
    let file: VoiceFile;
    if (far) file = VOICE_FILES.streakFar;
    else if (this.streaks.size > 0) {
      const pool = [VOICE_FILES.streakPoolB, VOICE_FILES.streakPoolC, VOICE_FILES.streakPoolD];
      file = pool[this.streakPoolFlip++ % pool.length];
    } else file = VOICE_FILES.streakClose;
    const out = this.boomTap ?? this.bus!;
    const chain = this.eventChain(sp.pan, out);
    const g = Math.max(blastGain(sp.d, sp.ground), 0.1) * 0.42 * this.zoomGain;
    const started = this.startLoopSource(file, chain.input, g);
    if (!started) {
      chain.done();
      return -1;
    }
    const id = this.streakSeq++;
    this.streaks.set(id, { ...started, done: chain.done });
    this.logSpatial({ kind: "streak", x, y, dist01: sp.d, gain: g, cutoff: blastCutoff(sp.d), pan: sp.pan, voice: "streak", file });
    return id;
  }

  /** The shell landed (or its battle ended): the whistle ends. */
  streakStop(id: number): void {
    const s = this.streaks.get(id);
    if (!s) return;
    this.streaks.delete(id);
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    try {
      s.gain.gain.cancelScheduledValues(t);
      s.gain.gain.setTargetAtTime(0.0001, t, 0.05);
      s.src.stop(t + 0.25);
    } catch { /* already stopped */ }
    window.setTimeout(() => {
      try { s.src.disconnect(); s.gain.disconnect(); } catch { /* gone */ }
      s.done();
    }, 300);
  }

  /** The continuous-voice engine: EMP, Gravitron, boots. Edge-
   *  triggered — the scene reports state every frame/pass; a loop
   *  starts when its cause starts, tracks the cause's position while
   *  it runs (gain rides the distance curve; the pan is set at start),
   *  and stops when the cause stops. Nothing here can sound without
   *  its event: that is the Truth Law for the continuous two. */
  private setLoop(key: string, on: boolean, x: number, y: number, gainScale: number, floor: number): void {
    const cur = this.loops.get(key);
    if (on) {
      if (!this.live()) return;
      const sp = this.spatialAt(x, y);
      const g = Math.max(blastGain(sp.d, sp.ground), floor) * gainScale * this.zoomGain;
      if (cur) {
        cur.gain.gain.setTargetAtTime(g, this.ctx!.currentTime, 0.25);
        return;
      }
      const file = key === "emp" ? VOICE_FILES.empLoop : key === "gravitron" ? VOICE_FILES.gravitronLoop : VOICE_FILES.bootsLoop;
      const out = this.boomTap ?? this.bus!;
      const chain = this.eventChain(sp.pan, out);
      const started = this.startLoopSource(file, chain.input, 0.0001);
      if (!started) {
        chain.done();
        return;
      }
      started.gain.gain.setTargetAtTime(g, this.ctx!.currentTime, 0.3);
      this.loops.set(key, { ...started, done: chain.done });
      this.logSpatial({ kind: "loop", x, y, dist01: sp.d, gain: g, cutoff: blastCutoff(sp.d), pan: sp.pan, voice: key, file });
    } else if (cur) {
      this.loops.delete(key);
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      try {
        cur.gain.gain.cancelScheduledValues(t);
        cur.gain.gain.setTargetAtTime(0.0001, t, 0.06);
        cur.src.stop(t + 0.3);
      } catch { /* already stopped */ }
      window.setTimeout(() => {
        try { cur.src.disconnect(); cur.gain.disconnect(); } catch { /* gone */ }
        cur.done();
      }, 350);
    }
  }

  /** The EMP's voice — the owner's screech build, reassigned by him
   *  from the Gravitron: it loops exactly while the EMP emits, and it
   *  is the QUIETEST seat in the mix (his spec: low in level, with
   *  body) — present on its own ground, never a takeover. */
  setEmitter(kind: "emp" | "gravitron", on: boolean, x = 0.5, y = 0.5): void {
    if (kind === "emp") this.setLoop("emp", on, x, y, 0.34, 0.3);
    else this.setLoop("gravitron", on, x, y, 0.55, 0.12);
  }

  /** Boots on dirt — boots-c's natural pace, sounding only while
   *  troops actually move. The scene reports the moving mass and its
   *  centroid; silence the moment the march halts. */
  setBoots(on: boolean, x = 0.5, y = 0.5): void {
    this.setLoop("boots", on, x, y, 0.5, 0.2);
  }

  /** Weapons fire — throttled so 40 tracers don't become 40 voices.
   *  Each kind has a real voice: lasers sweep down (the pew has a throat),
   *  railguns crack violent, turrets thump heavy. World coords let distant
   *  fire read distant — sound is animation. The depth pass: positioned
   *  fire is also PANNED to its bearing and DULLED by distance (fireDull
   *  scales every filter frequency — far fire loses its top end, not
   *  just its volume), and every shot's pitch is seeded-jittered so a
   *  held trigger doesn't machine-gun one identical sample. Calls with
   *  no position (UI volleys, stingers) keep the legacy centered voice. */
  tracer(kind: "crack" | "snipe" | "turret" = "crack", x?: number, y?: number): void {
    if (!this.live()) return;
    const now = performance.now();
    if (now - this.lastTracerMs < TRACER_MIN_MS) return;
    this.lastTracerMs = now;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    // Distance voice: far fire is quieter and duller. Defaults to mid-field
    // when the scene doesn't pass a position (backward compatible).
    const sp = x !== undefined && y !== undefined ? this.spatialAt(x, y) : null;
    const dg = sp ? blastGain(sp.d, sp.ground) : 0.55;
    if (dg < 0.04) return;
    const dull = sp ? fireDull(sp.d) * sp.dull : 1;
    const pitch = jit(mulberry32(this.nextSeed()), 1, 0.05);
    const chain = sp ? this.eventChain(sp.pan, this.bus!) : null;
    const bus = chain ? chain.input : this.bus!;
    if (sp && x !== undefined && y !== undefined) {
      this.logSpatial({ kind: "tracer", x, y, dist01: sp.d, gain: dg, cutoff: blastCutoff(sp.d), pan: sp.pan, tracerKind: kind });
    }
    if (chain) window.setTimeout(() => chain.done(), kind === "snipe" ? 340 : 300);

    if (kind === "crack") {
      // Laser — a sawtooth throat sweeping down, with a plasma snap on top.
      const o = ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(1450 * pitch, t);
      o.frequency.exponentialRampToValueAtTime(310 * pitch, t + 0.11);
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 4200 * dull;
      const g = this.adsrGain(0.13 * dg, 0.004, 0.14)!;
      o.connect(lp); lp.connect(g); g.connect(bus);
      o.start(t); o.stop(t + 0.22);
      o.onended = () => { try { o.disconnect(); lp.disconnect(); g.disconnect(); } catch { /* gone */ } };
      const n = this.noise(0.05);
      if (n) {
        const hp = ctx.createBiquadFilter();
        hp.type = "highpass"; hp.frequency.value = 3200 * (0.55 + 0.45 * dull);
        const ng = this.adsrGain(0.05 * dg, 0.002, 0.05)!;
        n.connect(hp); hp.connect(ng); ng.connect(bus);
        n.start(t); n.stop(t + 0.1);
        n.onended = () => { try { n.disconnect(); hp.disconnect(); ng.disconnect(); } catch { /* gone */ } };
      }
    } else if (kind === "snipe") {
      // T4 railgun — violent crack, deep punch underneath. The mean one.
      // (HARNESS TREATMENT 2026-10-29: audit core 13.4%, 31% sparkle —
      // trade the hiss for a 1–2 kHz crack body so the mean gun sounds
      // mean on a phone speaker too.)
      const n = this.noise(0.16);
      if (n) {
        const hp = ctx.createBiquadFilter();
        hp.type = "highpass"; hp.frequency.value = 1900 * (0.5 + 0.5 * dull);
        const g = this.adsrGain(0.085 * dg, 0.002, 0.16)!;
        n.connect(hp); hp.connect(g); g.connect(bus);
        n.start(t); n.stop(t + 0.26);
        n.onended = () => { try { n.disconnect(); hp.disconnect(); g.disconnect(); } catch { /* gone */ } };
      }
      const cb = this.noise(0.09);
      if (cb) {
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass"; bp.frequency.value = 1350; bp.Q.value = 1.1;
        const cg = this.adsrGain(0.2 * dg, 0.002, 0.09)!;
        cb.connect(bp); bp.connect(cg); cg.connect(bus);
        cb.start(t); cb.stop(t + 0.16);
        cb.onended = () => { try { cb.disconnect(); bp.disconnect(); cg.disconnect(); } catch { /* gone */ } };
      }
      const o = ctx.createOscillator();
      o.type = "square";
      o.frequency.setValueAtTime(2300 * pitch, t);
      o.frequency.exponentialRampToValueAtTime(420 * pitch, t + 0.1);
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass"; lp.frequency.value = 5000 * dull;
      const og = this.adsrGain(0.075 * dg, 0.002, 0.12)!;
      o.connect(lp); lp.connect(og); og.connect(bus);
      o.start(t); o.stop(t + 0.2);
      o.onended = () => { try { o.disconnect(); lp.disconnect(); og.disconnect(); } catch { /* gone */ } };
      const th = ctx.createOscillator();
      th.type = "sine";
      th.frequency.setValueAtTime(140 * pitch, t);
      th.frequency.exponentialRampToValueAtTime(55 * pitch, t + 0.12);
      const thg = this.adsrGain(0.055 * dg, 0.004, 0.16)!;
      th.connect(thg); thg.connect(bus);
      th.start(t); th.stop(t + 0.24);
      th.onended = () => { try { th.disconnect(); thg.disconnect(); } catch { /* gone */ } };
    } else {
      // Turret — heavy rotary thump, low and blunt.
      const o = ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(290 * pitch, t);
      o.frequency.exponentialRampToValueAtTime(85 * pitch, t + 0.1);
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass"; lp.frequency.value = 900 * (0.55 + 0.45 * dull);
      const g = this.adsrGain(0.1 * dg, 0.005, 0.14)!;
      o.connect(lp); lp.connect(g); g.connect(bus);
      o.start(t); o.stop(t + 0.22);
      o.onended = () => { try { o.disconnect(); lp.disconnect(); g.disconnect(); } catch { /* gone */ } };
      const n = this.noise(0.1);
      if (n) {
        const nbp = ctx.createBiquadFilter();
        nbp.type = "bandpass"; nbp.frequency.value = 500 * (0.65 + 0.35 * dull); nbp.Q.value = 0.8;
        const ng = this.adsrGain(0.07 * dg, 0.004, 0.1)!;
        n.connect(nbp); nbp.connect(ng); ng.connect(bus);
        n.start(t); n.stop(t + 0.18);
        n.onended = () => { try { n.disconnect(); nbp.disconnect(); ng.disconnect(); } catch { /* gone */ } };
      }
    }
  }

  /** Hull impact — rams, collisions, debris strikes. Struck-metal partials
   *  (inharmonic, like a real plate) over a strike transient, with the hull
   *  itself groaning underneath as the structure resonates. Distance-gated
   *  like everything else. The depth pass: the recipe is impactParams()
   *  (seeded detune — repeats vary), the whole strike runs through a
   *  distance lowpass (far metal loses its ring, keeps its groan), and
   *  the event is panned to its bearing. */
  impact(x: number, y: number, metal = true): void {
    if (!this.live()) return;
    const sp = this.spatialAt(x, y);
    const prm = impactParams(sp.d, sp.ground, this.nextSeed());
    const g = prm.gain;
    if (g < 0.05) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const out = this.boomShaper ?? this.bus!;
    const chain = this.eventChain(sp.pan, out);
    // One lowpass voices the whole event's distance.
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = Math.max(300, prm.cutoff * sp.dull);
    lp.connect(chain.input);
    const dest: AudioNode = lp;
    this.logSpatial({ kind: "impact", x, y, dist01: sp.d, gain: g, cutoff: lp.frequency.value, pan: sp.pan });
    window.setTimeout(() => chain.done(), 1400);

    if (metal) {
      // Struck plate — inharmonic partials, detuned per hit from the
      // event's seed so repeated impacts don't machine-gun.
      // (HARNESS TREATMENT 2026-10-29: audit core 0.5–1.1% — the groan
      // outweighed the partials ~35:1, so the metal never arrived.
      // Partials up, a plate-body noise band grown, groan stepped back.)
      const partials: Array<[number, number]> = [
        [211, 0.5], [347, 0.34], [522, 0.24], [833, 0.14],
      ];
      partials.forEach(([f, a], i) => {
        const o = ctx.createOscillator();
        o.type = "triangle";
        o.frequency.value = f * prm.detune[i];
        const og = this.adsrGain(g * 0.95 * a, 0.003, 0.65)!;
        o.connect(og); og.connect(dest);
        o.start(t);
        o.stop(t + 0.8);
        o.onended = () => { try { o.disconnect(); og.disconnect(); } catch { /* gone */ } };
      });
      // Plate body — the clang's chest, in the band small speakers play.
      // (Round 2: bandpassed noise delivers ~1/5 of its gain in band —
      // gains sized for that, plus a 720 Hz companion band.)
      const pb = this.noise(0.28);
      if (pb) {
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass"; bp.frequency.value = 480; bp.Q.value = 0.7;
        const pg = this.adsrGain(g * 0.9, 0.003, 0.5)!;
        pb.connect(bp); bp.connect(pg); pg.connect(dest);
        pb.start(t);
        pb.stop(t + 0.4);
        pb.onended = () => { try { pb.disconnect(); bp.disconnect(); pg.disconnect(); } catch { /* gone */ } };
      }
      const pb2 = this.noise(0.22);
      if (pb2) {
        const bp2 = ctx.createBiquadFilter();
        bp2.type = "bandpass"; bp2.frequency.value = 720; bp2.Q.value = 0.9;
        const pg2 = this.adsrGain(g * 0.55, 0.003, 0.4)!;
        pb2.connect(bp2); bp2.connect(pg2); pg2.connect(dest);
        pb2.start(t);
        pb2.stop(t + 0.32);
        pb2.onended = () => { try { pb2.disconnect(); bp2.disconnect(); pg2.disconnect(); } catch { /* gone */ } };
      }
      // The strike itself — bright transient.
      const n = this.noise(0.07);
      if (n) {
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass"; bp.frequency.value = prm.strikeFreq; bp.Q.value = 1.4;
        const ng = this.adsrGain(g * 0.38, 0.002, 0.07)!;
        n.connect(bp); bp.connect(ng); ng.connect(dest);
        n.start(t);
        n.stop(t + 0.14);
        n.onended = () => { try { n.disconnect(); bp.disconnect(); ng.disconnect(); } catch { /* gone */ } };
      }
    } else {
      // Soft strike — dirt and flesh take the round. (HARNESS TREATMENT
      // 2026-10-29: the raw recipe played ONLY the groan here — core
      // 0.1%. Grow the thump: a lowpassed dirt burst + a body knock.)
      const dn = this.noise(0.3);
      if (dn) {
        const lp2 = ctx.createBiquadFilter();
        lp2.type = "lowpass"; lp2.frequency.value = 700;
        const dg2 = this.adsrGain(g * 0.85, 0.004, 0.45)!;
        dn.connect(lp2); lp2.connect(dg2); dg2.connect(dest);
        dn.start(t);
        dn.stop(t + 0.45);
        dn.onended = () => { try { dn.disconnect(); lp2.disconnect(); dg2.disconnect(); } catch { /* gone */ } };
      }
      const dn2 = this.noise(0.25);
      if (dn2) {
        const bp3 = ctx.createBiquadFilter();
        bp3.type = "bandpass"; bp3.frequency.value = 430; bp3.Q.value = 0.8;
        const dg3 = this.adsrGain(g * 0.75, 0.004, 0.4)!;
        dn2.connect(bp3); bp3.connect(dg3); dg3.connect(dest);
        dn2.start(t);
        dn2.stop(t + 0.5);
        dn2.onended = () => { try { dn2.disconnect(); bp3.disconnect(); dg3.disconnect(); } catch { /* gone */ } };
      }
      const ko = ctx.createOscillator();
      ko.type = "sine";
      ko.frequency.setValueAtTime(340, t);
      ko.frequency.exponentialRampToValueAtTime(180, t + 0.3);
      const kg = this.adsrGain(g * 0.55, 0.004, 0.4)!;
      ko.connect(kg); kg.connect(dest);
      ko.start(t);
      ko.stop(t + 0.5);
      ko.onended = () => { try { ko.disconnect(); kg.disconnect(); } catch { /* gone */ } };
    }
    // Hull groan — low structure resonance, the ship complaining.
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(prm.groanFrom, t);
    o.frequency.exponentialRampToValueAtTime(prm.groanTo, t + 0.7);
    const og = this.adsrGain(g * 0.2, 0.012, 0.55)!;
    o.connect(og); og.connect(dest);
    o.start(t);
    o.stop(t + 1.05);
    o.onended = () => { try { o.disconnect(); og.disconnect(); lp.disconnect(); } catch { /* gone */ } };
  }

  /** Delayed-entry dropship engines rolling in. */
  dropship(): void {
    if (!this.live()) return;
    const now = performance.now();
    if (now - this.lastDropshipMs < DROPSHIP_MIN_MS) return;
    this.lastDropshipMs = now;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(60, t);
    o.frequency.linearRampToValueAtTime(115, t + 2);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass"; lp.frequency.value = 500;
    const g = this.adsrGain(0.1, 0.6, 2.2)!;
    o.connect(lp); lp.connect(g); g.connect(this.bus!);
    o.start(t); o.stop(t + 2.4);
    o.onended = () => { try { o.disconnect(); lp.disconnect(); g.disconnect(); } catch { /* gone */ } };
  }

  /** A flank crashing in hits different. */
  flankCrash(): void {
    if (!this.live()) return;
    const now = performance.now();
    if (now - this.lastFlankMs < FLANK_MIN_MS) return;
    this.lastFlankMs = now;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const n = this.noise(1.2);
    if (!n) return;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass"; bp.frequency.value = 850; bp.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22, t + 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
    n.connect(bp); bp.connect(g); g.connect(this.bus!);
    n.start(t); n.stop(t + 1.4);
    n.onended = () => { try { n.disconnect(); bp.disconnect(); g.disconnect(); } catch { /* gone */ } };
  }

  /** Order accepted — crisp military blip. */
  orderAccepted(): void {
    if (!this.live()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    for (const [f, dt] of [[660, 0], [990, 0.07]] as const) {
      const o = ctx.createOscillator();
      o.type = "triangle";
      o.frequency.value = f;
      const g = this.adsrGain(0.07, 0.005, 0.09)!;
      o.connect(g); g.connect(this.bus!);
      o.start(t + dt); o.stop(t + dt + 0.15);
      o.onended = () => { try { o.disconnect(); g.disconnect(); } catch { /* gone */ } };
    }
  }

  /** Order rejected — the judge's gavel. Illegal orders SOUND refused. */
  orderRejected(): void {
    if (!this.live()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    for (const [f, dt] of [[130, 0], [98, 0.13]] as const) {
      const o = ctx.createOscillator();
      o.type = "square";
      o.frequency.value = f;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass"; lp.frequency.value = 600;
      const g = this.adsrGain(0.14, 0.005, 0.12)!;
      o.connect(lp); lp.connect(g); g.connect(this.bus!);
      o.start(t + dt); o.stop(t + dt + 0.2);
      o.onended = () => { try { o.disconnect(); lp.disconnect(); g.disconnect(); } catch { /* gone */ } };
    }
  }

  /** Movement-report alert — Longeyes calling out an enemy maneuver.
   *  Two-tone high ping, distinct from the order blips. */
  ping(): void {
    if (!this.live()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    for (const [f, dt] of [[1180, 0], [880, 0.12]] as const) {
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.value = f;
      const g = this.adsrGain(0.09, 0.005, 0.1)!;
      o.connect(g); g.connect(this.bus!);
      o.start(t + dt); o.stop(t + dt + 0.18);
      o.onended = () => { try { o.disconnect(); g.disconnect(); } catch { /* gone */ } };
    }
  }

  /** Routine comms blip — softer than the alert ping. Battle-comms bubbles
   *  that don't need a pulse use this. Respects the same mute/live gate. */
  blip(): void {
    if (!this.live()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.value = 740;
    const g = this.adsrGain(0.05, 0.005, 0.07)!;
    o.connect(g); g.connect(this.bus!);
    o.start(t); o.stop(t + 0.12);
    o.onended = () => { try { o.disconnect(); g.disconnect(); } catch { /* gone */ } };
  }

  /** UI toggle throw. */
  uiClick(): void {
    sound.click();
  }

  /** Battle end — who holds the field. Raw, not musical. */
  victor(attackerWon: boolean): void {
    if (!this.live()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    if (attackerWon) {
      for (const f of [196, 197.5]) {
        const o = ctx.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = f;
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass"; lp.frequency.value = 900;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.12, t + 0.8);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
        o.connect(lp); lp.connect(g); g.connect(this.bus!);
        o.start(t); o.stop(t + 2.8);
        o.onended = () => { try { o.disconnect(); lp.disconnect(); g.disconnect(); } catch { /* gone */ } };
      }
      for (const dt of [0, 0.5, 1.0]) {
        const o = ctx.createOscillator();
        o.type = "sine";
        o.frequency.setValueAtTime(58, t + dt);
        o.frequency.exponentialRampToValueAtTime(32, t + dt + 0.3);
        const g = this.adsrGain(0.16, 0.01, 0.4)!;
        o.connect(g); g.connect(this.bus!);
        o.start(t + dt); o.stop(t + dt + 0.6);
        o.onended = () => { try { o.disconnect(); g.disconnect(); } catch { /* gone */ } };
      }
    } else {
      const o = ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(196, t);
      o.frequency.exponentialRampToValueAtTime(98, t + 2.2);
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass"; lp.frequency.value = 700;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.11, t + 0.5);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
      o.connect(lp); lp.connect(g); g.connect(this.bus!);
      o.start(t); o.stop(t + 2.8);
      o.onended = () => { try { o.disconnect(); lp.disconnect(); g.disconnect(); } catch { /* gone */ } };
    }
  }
}

export const battleSfx = new BattleSfx();
