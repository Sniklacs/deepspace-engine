// Deepspace Engine sound layer — entirely WebAudio-synthesized, no audio asset
// files (keeps memory/disk low). Short UI blips for clicks / tabs / launch /
// study / deploy / purify / error, plus the chat chime. (The generative music
// engine was removed 2026-10-01 on the owner's order — "kill all the music";
// he'll put his own music together. This file is SFX only now.)
//
// Browser autoplay rule: the AudioContext is only created/resumed on the first
// user gesture (see start()) — the manager is inert until then, so nothing plays
// without interaction.

import { commsDuckFactor, subscribeCommsDuck } from "./audio/comms-duck";

type Ctx = AudioContext;

// The mute is a DEVICE setting (like the chat chime): a player who muted
// the game finds it still muted after a reload — the toggle writes the
// device record, the manager reads it at birth. Guarded for non-browser
// contexts (tests, SSR) and private modes where storage throws.
const MUTE_STORAGE_KEY = "unbound.muted.v1";
function readPersistedMute(): boolean {
  try {
    return typeof window !== "undefined" && window.localStorage.getItem(MUTE_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}
function persistMute(muted: boolean): void {
  try {
    if (typeof window !== "undefined") window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? "1" : "0");
  } catch {
    /* storage unavailable — the mute lasts the session only */
  }
}

// --- The unlock keeper (owner field report 2026-10-25: TOTAL SILENCE
// on Android) -----------------------------------------------------------
// Browsers only unlock WebAudio inside a user gesture, and Android
// re-suspends/interrupts contexts mid-session (audio-focus loss, screen
// off, an incoming call). Before this keeper, a context was resumed only
// when a sound method happened to run inside a tap handler — surfaces
// that schedule from timers/frame loops (the battle mix, the star map's
// timer-fired entrance) could sit on a suspended context forever and
// play into silence with no recovery. The keeper makes EVERY tap and
// keypress anywhere re-resume EVERY live context: the SoundManager's
// own (via start()) plus any registered by the other audio modules
// (audio-core registers its separate context on creation).
const extraResumes = new Set<() => void>();

/** Register a sibling context's resume with the unlock keeper. */
export function registerAudioResume(fn: () => void): void {
  extraResumes.add(fn);
}

let unlockInstalled = false;
/** Install the gesture keeper once. Called from SoundManager.start()
 *  and audio-core's ensure() — whichever makes sound first arms it. */
export function installAudioUnlock(): void {
  if (unlockInstalled || typeof window === "undefined") return;
  unlockInstalled = true;
  const wake = () => {
    sound.start();
    for (const fn of extraResumes) {
      try { fn(); } catch { /* a sibling's resume must not break the tap */ }
    }
  };
  window.addEventListener("pointerdown", wake, { capture: true, passive: true });
  window.addEventListener("keydown", wake, { capture: true });
  // Returning to the tab is worth one (gestureless, possibly refused)
  // attempt — the next tap lands it for certain via the listeners above.
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) wake();
  });
}

// Master staging (the LOUDNESS LAW, measured 2026-10-25): the drive
// measured the UI click family reaching the destination at ≈0.04 peak
// while the star-map entrance hit 0.81 — the SoundManager's recipes were
// the quiet half of the game on a small speaker.
//
// MAXED (owner's order, 2026-11-01: "the sound is way too low still —
// max it all out, max it to the max so I can hear it"): the master now
// runs the speaker-master chain the treated rack was built under (the
// v4 explosion master, itself the C1 v8 LIMIT recipe — the whole mix AT
// the ceiling, limited, full blast):
//   master gain → HP 55 (strip sub no phone speaker can play)
//   → lowshelf 110 Hz −5 dB → +3 dB @ 200 Hz (the body lift; the v4
//   retune dropped the 320/500 boosts — the treated recipes own the core
//   now, a stacked EQ double-counts it) → highshelf 7 kHz −4 dB
//   → density comp 2.5:1 @ −24 dB → MASTER_DRIVE of post-comp drive
//   → limiter (the ceiling: −1.5 dB threshold, 20:1, ~brickwall)
//   → destination.
// MASTER_LEVEL is the front gain (the mute toggle zeroes/restores it);
// MASTER_DRIVE sets how hard the mix rides into the limiter. Both
// contexts (this manager and audio-core's) run the same chain — one
// master recipe for the whole game (buildSpeakerMaster below).
const MASTER_LEVEL = 2.0;
const MASTER_DRIVE = 4.0; // +12 dB post-density drive into the limiter

/** The speaker master, built on a context: { input, output } — connect
 *  the program bus to input; output is the final trim node (post
 *  limiter), already connected to the destination. Exported for
 *  audio-core (the star map's separate context runs the identical
 *  chain) and for the measurement harness, which taps `output` to
 *  capture what actually reaches the speaker.
 *  `postEq` is the STRAIGHT ROAD tap (sound-landing, 2026-11-02): the
 *  density comp's input node — downstream of the whole EQ stack (HP 55
 *  + shelves), upstream of density/drive/limiter/trim. A source
 *  connected here skips both EQ racks (the battle-family insert and
 *  this master's) but keeps the comp + limiter guard. It was built for
 *  exactly one tenant: the produced explosion files, which the owner
 *  graded AS FILES — the two EQ stacks measured ≈ −16 dB at 35 Hz
 *  between them, so routing the files through them would deliver a
 *  different, thinner sound than the one he picked (the intro boom,
 *  his reference, bypasses the chain entirely as a raw element).
 *  `ceiling` is the road's end (sound-proof, 2026-11-06): the limiter
 *  node itself, as a connection target. The produced files moved here
 *  from postEq — they are already mastered to the ceiling, so the
 *  density comp and the +12 dB MASTER_DRIVE no longer pre-crush them
 *  on the way in; what reaches the speaker measures as the file, with
 *  the limiter + final trim still guarding the summed mix. postEq
 *  remains for the measurement harness. */
export function buildSpeakerMaster(c: Ctx): { input: GainNode; output: GainNode; postEq: AudioNode; ceiling: AudioNode } {
  const input = c.createGain();
  input.gain.value = 1;
  const hp = c.createBiquadFilter();
  hp.type = "highpass"; hp.frequency.value = 55;
  const ls = c.createBiquadFilter();
  ls.type = "lowshelf"; ls.frequency.value = 110; ls.gain.value = -5;
  const pk = c.createBiquadFilter();
  pk.type = "peaking"; pk.frequency.value = 200; pk.Q.value = 0.9; pk.gain.value = 3;
  const hs = c.createBiquadFilter();
  hs.type = "highshelf"; hs.frequency.value = 7000; hs.gain.value = -4;
  const comp = c.createDynamicsCompressor();
  comp.threshold.value = -24;
  comp.knee.value = 18;
  comp.ratio.value = 2.5;
  comp.attack.value = 0.004;
  comp.release.value = 0.26;
  const drive = c.createGain();
  drive.gain.value = MASTER_DRIVE;
  const lim = c.createDynamicsCompressor();
  lim.threshold.value = -1.5;
  lim.knee.value = 0;
  lim.ratio.value = 20;
  lim.attack.value = 0.001;
  lim.release.value = 0.15;
  // Final trim −2 dB: a DynamicsCompressor is not a true brickwall —
  // fast transients overshoot its threshold (sample peaks parked at
  // 0.0 dBFS, and loudnorm true-peak read +1.1 dBTP of inter-sample
  // overshoot on the fastest knock transients in the sound-max
  // captures). The trim guarantees the delivered ceiling the v4 master
  // promised instead of DAC-clipped overshoot: loudest legal sample
  // is also the loudest reconstructed one.
  const trim = c.createGain();
  trim.gain.value = 0.79;
  input.connect(hp);
  hp.connect(ls);
  ls.connect(pk);
  pk.connect(hs);
  hs.connect(comp);
  comp.connect(drive);
  drive.connect(lim);
  lim.connect(trim);
  trim.connect(c.destination);
  return { input, output: trim, postEq: comp, ceiling: lim };
}

class SoundManager {
  private ctx: Ctx | null = null;
  private master: GainNode | null = null;
  /** The speaker master's output trim — the last node before the
   *  destination. The measurement harness taps this to capture what
   *  actually reaches the speaker (post EQ / density / limiter). */
  masterOut: GainNode | null = null;
  /** The speaker master's ceiling tap (the limiter node — see
   *  buildSpeakerMaster): where the boom tap hangs since the
   *  sound-proof fix (2026-11-06). The chain's postEq point still
   *  exists on the buildSpeakerMaster return for measurement
   *  tooling; nothing in the game hangs off it now. */
  private masterCeiling: AudioNode | null = null;
  private boomTap: GainNode | null = null;
  muted = readPersistedMute();
  // Raid-alarm siren nodes (started/stopped as a unit).
  private siren: { osc: OscillatorNode; lfo: OscillatorNode; gain: GainNode } | null = null;
  // Battle SFX sub-mix (owner 2026-10-05): the battle soundscape runs through
  // this bus — a gain + gentle compressor under master, so the global mute
  // and master level govern it. One AudioContext for the whole game.
  private battleBus: GainNode | null = null;
  private battleBusBase = 0.9;
  // Action-feedback sub-mix (owner 2026-10-14, the Click Law's audible half):
  // every press/receipt/refusal in the game answers through this bus. Its
  // recipes live in game/audio/action-sounds.ts (the data-driven sound map).
  private actionBus: GainNode | null = null;
  // Ducking (owner 2026-10-14): while a receipt/order/voice line speaks, the
  // battle bed dips so the answer cuts through. Refcounted — overlapping
  // ducks nest, the bed restores when the last one releases.
  private duckCount = 0;
  private muteListeners = new Set<(muted: boolean) => void>();

  // Resume/create the AudioContext on a user gesture. Safe to call repeatedly.
  start(): void {
    if (typeof window === "undefined") return;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: Ctx }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : MASTER_LEVEL;
      // The speaker master (see MASTER_LEVEL): EQ + density + drive into
      // the limiter ceiling. Supersedes the 2026-10-14 single gentle
      // compressor (−8 dB / 12:1) — the mix now rides AT the ceiling,
      // limited, per the owner's max order.
      const chain = buildSpeakerMaster(this.ctx);
      this.master.connect(chain.input);
      this.masterOut = chain.output;
      this.masterCeiling = chain.ceiling;
    }
    installAudioUnlock();
    if (this.ctx.state === "suspended") this.ctx.resume();
  }

  private tone(
    freq: number,
    { type = "sine", dur = 0.09, gain = 0.12, delay = 0, ramp = "exp", dest }:
      { type?: OscillatorType; dur?: number; gain?: number; delay?: number; ramp?: "exp" | "lin"; dest?: AudioNode }
  ): void {
    if (!this.ctx || !this.master || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    if (ramp === "exp") g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    else g.gain.linearRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(dest ?? this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  // --- UI blips (sci-fi) ---
  // LEVELS (owner field report 2026-10-14): "the sounds ARE there — just turn
  // them up." The original recipes peaked at 0.05–0.09 (−26…−21 dBFS) — a
  // whisper under any music on a phone speaker. These now peak ≈0.15, and the
  // master limiter keeps the lift clean. The rich action recipes live in
  // game/audio/action-sounds.ts and peak higher still.
  click(): void { this.start(); this.tone(660, { type: "triangle", dur: 0.06, gain: 0.15 }); }

  /** THE WARD — the barrier's answer when the hero's own body meets
   *  the field's edge (the True Barrier, Oct 26 2026): a soft low
   *  thud with a short hum above it. Felt more than heard — the
   *  ground saying "the world ends here" through the boots. */
  ward(): void {
    this.start();
    this.tone(84, { type: "sine", dur: 0.24, gain: 0.17 });
    this.tone(168, { type: "sine", dur: 0.3, gain: 0.055, delay: 0.015 });
    // TREATED RACK ported 2026-11-01 (owner's max-it-out order): the audit
    // measured this cue at core 0.1% (one 84 Hz tone = 98.7% of it, sim
    // −47 — silence on a tablet). A 300–500 Hz knock beside the thud: the
    // barrier answers in a band the speaker can play; the thud stays for
    // big speakers.
    this.tone(392, { type: "triangle", dur: 0.12, gain: 0.19, delay: 0.005 });
    this.tone(308, { type: "sine", dur: 0.2, gain: 0.16, delay: 0.012 });
  }

  tab(): void {
    this.start();
    this.tone(520, { type: "triangle", dur: 0.09, gain: 0.15, ramp: "lin" });
    this.tone(780, { type: "sine", dur: 0.1, gain: 0.1, delay: 0.035 });
  }

  launch(): void {
    this.start();
    this.tone(300, { type: "sawtooth", dur: 0.28, gain: 0.11, ramp: "lin" });
    this.tone(150, { type: "sine", dur: 0.3, gain: 0.14 });
    this.tone(880, { type: "triangle", dur: 0.08, gain: 0.09, delay: 0.12 });
  }

  success(): void {
    this.start();
    this.tone(660, { type: "triangle", dur: 0.1, gain: 0.15 });
    this.tone(880, { type: "triangle", dur: 0.12, gain: 0.13, delay: 0.09 });
    this.tone(1100, { type: "sine", dur: 0.16, gain: 0.09, delay: 0.18 });
  }

  deploy(): void {
    this.start();
    this.tone(440, { type: "sawtooth", dur: 0.12, gain: 0.1 });
    this.tone(660, { type: "triangle", dur: 0.12, gain: 0.13, delay: 0.05 });
    this.tone(990, { type: "triangle", dur: 0.2, gain: 0.15, delay: 0.1 });
  }

  error(): void {
    this.start();
    this.tone(220, { type: "square", dur: 0.12, gain: 0.11 });
    this.tone(180, { type: "square", dur: 0.16, gain: 0.11, delay: 0.1 });
  }

  purify(): void {
    this.start();
    this.tone(520, { type: "sine", dur: 0.14, gain: 0.12 });
    this.tone(700, { type: "sine", dur: 0.2, gain: 0.11, delay: 0.08 });
  }

  /** A new chat message landed: two sine notes, warm and unmissable. */
  chime(): void {
    this.start();
    this.tone(880, { type: "sine", dur: 0.16, gain: 0.15 });
    this.tone(1174.66, { type: "sine", dur: 0.22, gain: 0.13, delay: 0.11 });
  }

  // --- Arrival announcements (owner 2026-10-24: "we need freaking
  // notifications — BAD. We need ding ding ding ding ding") -----------------
  // Every asynchronous completion in the game (a team home, research done, a
  // tier standing, a patient healed…) announces itself through this pair: ONE
  // warm ding for a batch of report-carrying arrivals, a softer tick when
  // only mail landed. The collapse rule lives in game/announce.ts — callers
  // never ding per event, so a burst can never machine-gun. Muted players
  // hear nothing (the visual flag — the reports bell / mailbox badge — is
  // the other channel and is complete alone; see the Dual-Channel Law in
  // game/announce.ts). The counters are the layer's observable record: the
  // driven harness reads them to prove a ding fired (or was mute-dropped).
  announceStats = { dinged: 0, ticked: 0, mutedDrops: 0, lastAt: 0 };

  /** True when an AudioContext exists AND is running — a gesture has
   *  unlocked sound on this page. The missed-completion catch-up checks
   *  this on arrival: with a locked (never-created or suspended) context
   *  its ding waits for the player's first tap rather than being
   *  scheduled into a context the browser is holding silent. */
  audioUnlocked(): boolean {
    return !!this.ctx && this.ctx.state === "running";
  }

  /** The arrival ding: two warm sine notes (E6 → A6), pitched above the
   *  chat chime so a completion never reads as a message. */
  ding(): void {
    if (this.muted) { this.announceStats.mutedDrops++; return; }
    this.announceStats.dinged++;
    this.announceStats.lastAt = Date.now();
    this.start();
    this.tone(1318.5, { type: "sine", dur: 0.16, gain: 0.15 });
    this.tone(1760, { type: "sine", dur: 0.24, gain: 0.12, delay: 0.1 });
  }

  /** The minor-arrival tick: one soft high note (mail landing). */
  tick(): void {
    if (this.muted) { this.announceStats.mutedDrops++; return; }
    this.announceStats.ticked++;
    this.announceStats.lastAt = Date.now();
    this.start();
    this.tone(1567.98, { type: "triangle", dur: 0.08, gain: 0.08 });
  }

  // --- THE DOOR BEACON (owner ruling, Nov 20 2026; corrected the
  // same night) ------------------------------------------------------
  // "When the player comes WITHIN the exit radius, a DINGER sounds —
  // under heavy fire he is not watching for the door; the sound has
  // to tell him the exit is in reach." The first shape rang ONCE on
  // the crossing, and the owner graded it a failure in his own
  // words — "that little ding dong didn't do shit": too short, too
  // easy to miss. The corrected law: the doorbell REPEATS as a
  // steady beacon the whole time the player stands inside the
  // door's reach, and STOPS the moment he steps out — no tail, no
  // extra final ding. Its own voice, deliberately unlike every
  // other signal in the game: NOT the arrival ding (E6→A6 sines,
  // high and warm), NOT the chat chime, NOT a comms blip — a
  // DOORBELL's falling major third (E5 → C5) on a triangle body,
  // low enough to read as a place, not an event. The caller
  // (GroundView's frame loop) owns the positional law: it asserts
  // doorBeaconStart() every frame in range and doorBeaconStop()
  // every frame out of it, so unmuting mid-stand resumes the beacon
  // and leaving silences it, each within a frame. Muted players get
  // the door's flare and guidance pillar instead (each channel is
  // complete alone). The counters are the layer's observable
  // record, like announceStats: the driven harness reads them to
  // prove the beacon rang, repeated, and stopped.
  doorStats = { rung: 0, mutedDrops: 0, lastAt: 0 };

  /** The doorbell pair itself: E5 → C5, triangle, a door's voice.
   *  `dest` routes the pair through a bus instead of the master —
   *  the beacon hangs its pair off its own gain so a stop can cut
   *  a ring mid-pair (no tail). */
  private doorPair(dest?: AudioNode): void {
    this.tone(659.25, { type: "triangle", dur: 0.22, gain: 0.16, dest });
    this.tone(523.25, { type: "triangle", dur: 0.36, gain: 0.14, delay: 0.13, dest });
  }

  /** The single doorbell ring (kept as the beacon's one voice and
   *  the counters' unit: one ring = one rung). */
  doorDing(): void {
    if (this.muted) { this.doorStats.mutedDrops++; return; }
    this.doorStats.rung++;
    this.doorStats.lastAt = Date.now();
    this.start();
    this.doorPair();
  }

  // The beacon's sounding state: its own gain bus (the stop cut)
  // and the cycle timer. Null = silent.
  private doorBeacon: { gain: GainNode; timer: ReturnType<typeof setInterval> } | null = null;

  /** Start the door beacon: the doorbell pair, rung at once and
   *  then on a steady 1.4 s cycle (the pair itself runs ≈0.5 s —
   *  ring, a breath, ring: a place announcing itself, not an
   *  alarm). Idempotent — calling it every frame is the intended
   *  drive, and a second beacon can never stack on the first.
   *  Silent when muted (toggleMute also kills a sounding beacon,
   *  like the klaxon); the caller's next frame restarts it after
   *  an unmute. */
  doorBeaconStart(): void {
    if (this.doorBeacon) return; // already sounding — never stack
    this.start();
    if (!this.ctx || !this.master || this.muted) return;
    const gain = this.ctx.createGain();
    gain.gain.value = 1;
    gain.connect(this.master);
    const ring = () => {
      if (this.muted) { this.doorStats.mutedDrops++; return; }
      this.doorStats.rung++;
      this.doorStats.lastAt = Date.now();
      this.doorPair(gain);
    };
    ring(); // entering range speaks at once — no waiting a cycle
    const timer = setInterval(ring, 1400);
    this.doorBeacon = { gain, timer };
  }

  /** Stop the door beacon: the cycle ends and a pair caught
   *  mid-ring is cut where it stands — no tail, no final ding.
   *  Safe to call when already silent (the frame loop does, every
   *  frame out of range). */
  doorBeaconStop(): void {
    const b = this.doorBeacon;
    this.doorBeacon = null;
    if (!b) return;
    clearInterval(b.timer);
    if (!this.ctx) return;
    try {
      const t = this.ctx.currentTime;
      b.gain.gain.setTargetAtTime(0.0001, t, 0.03);
      setTimeout(() => { try { b.gain.disconnect(); } catch { /* already gone */ } }, 250);
    } catch {
      /* context already torn down */
    }
  }

  /** True while the door beacon is sounding. */
  get doorBeaconOn(): boolean {
    return this.doorBeacon !== null;
  }

  /** RAID KLAXON (owner 2026-10-03): a wailing siren — sawtooth carrier swept
   *  by a slow LFO, looping until sirenStop(). No audio files; pure WebAudio.
   *  Silent when muted (never starts). Safe to call repeatedly. */
  sirenStart(): void {
    if (this.siren) return;
    this.start();
    if (!this.ctx || !this.master || this.muted) return;
    const osc = this.ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.value = 750;
    const lfo = this.ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 0.6; // one wail ≈ 1.7s
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 320; // sweep ±320 Hz around the carrier
    const g = this.ctx.createGain();
    g.gain.value = 0.085; // an alarm is meant to be heard (lifted 2026-10-14)
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    osc.connect(g);
    g.connect(this.master);
    osc.start();
    lfo.start();
    this.siren = { osc, lfo, gain: g };
  }

  /** Stop the raid klaxon. Safe to call when not sounding. */
  sirenStop(): void {
    const s = this.siren;
    this.siren = null;
    if (!s || !this.ctx) return;
    try {
      const t = this.ctx.currentTime;
      s.gain.gain.setTargetAtTime(0.0001, t, 0.05);
      s.osc.stop(t + 0.3);
      s.lfo.stop(t + 0.3);
    } catch {
      /* already stopped */
    }
  }

  /** True while the klaxon is sounding. */
  get sirenOn(): boolean {
    return this.siren !== null;
  }

  // Wait for a sound to be audible before reporting — used during early start.
  prime(): void { this.start(); this.click(); }

  /** Duck the beds under something that must be heard — a spoken line (the
   *  voice engine calls this), a receipt, a refusal, an accepted order.
   *  (2026-10-14: this was a no-op stub — "no music bus anymore." The battle
   *  bed IS a bus, and it now dips for real: see duckBed.) */
  duck(on: boolean): void { this.duckBed(on); }

  /** Dip the battle bed to ACTION_DUCK_DEPTH of its base gain (action-sounds
   *  owns the numbers; this owns the nodes). Refcounted so a receipt landing
   *  inside a voice line doesn't restore the bed early. No-op until the
   *  battle bus exists — ducking a silent bed is free. */
  duckBed(on: boolean): void {
    this.duckCount = Math.max(0, this.duckCount + (on ? 1 : -1));
    this.applyBusGains();
  }

  /** THE AUDIO PRIORITY LAW (owner 2026-11-11): while comms is live
   *  (mic listening, or a voice room joined), the battle bed AND the
   *  boom tap — where the battle-sfx files play — sit at
   *  COMMS_DUCK_LEVEL under it, with the same short fade everything
   *  here uses. The claims live in game/audio/comms-duck.ts; this
   *  folds the factor into the one place the gains are computed, so
   *  duckBed's action dip and the comms duck compose instead of
   *  fighting over the node. */
  applyCommsDuck(): void {
    this.applyBusGains();
  }

  private applyBusGains(): void {
    if (!this.ctx) return;
    const duck = commsDuckFactor();
    if (this.battleBus) {
      const bed = this.duckCount > 0 ? this.battleBusBase * 0.42 : this.battleBusBase;
      this.battleBus.gain.setTargetAtTime(bed * duck, this.ctx.currentTime, 0.06);
    }
    if (this.boomTap) {
      this.boomTap.gain.setTargetAtTime(duck, this.ctx.currentTime, 0.06);
    }
  }

  // --- Action-feedback primitives (the sound map's instrument) --------------
  // Recipes in game/audio/action-sounds.ts are DATA (layers); these two
  // players render a layer each onto the action bus. Both are gesture-safe
  // (start() creates/resumes the context inside the press handler) and
  // mute-governed (private tone() already refuses when muted; the bus hangs
  // under master, which the mute toggle zeroes).

  /** The action bus, created lazily like the battle bus. Since the
   *  sound-max build it carries the rack's KNOCK family EQ (treat.py's
   *  knock build, live): HP 100 + lowshelf 160 Hz −6 dB strips the low
   *  punch that eats these cues, +5 @ 320 / +3 @ 500 grows the knock's
   *  body in the band a phone speaker plays — the action recipes are
   *  low-thud-heavy by design and measured core 10–33% raw. */
  private ensureActionBus(): GainNode | null {
    this.start();
    if (!this.ctx || !this.master) return null;
    if (!this.actionBus) {
      const ctx = this.ctx;
      this.actionBus = ctx.createGain();
      this.actionBus.gain.value = 1;
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass"; hp.frequency.value = 100;
      const ls = ctx.createBiquadFilter();
      ls.type = "lowshelf"; ls.frequency.value = 160; ls.gain.value = -6;
      const p1 = ctx.createBiquadFilter();
      p1.type = "peaking"; p1.frequency.value = 320; p1.Q.value = 1.0; p1.gain.value = 5;
      const p2 = ctx.createBiquadFilter();
      p2.type = "peaking"; p2.frequency.value = 500; p2.Q.value = 1.2; p2.gain.value = 3;
      this.actionBus.connect(hp);
      hp.connect(ls);
      ls.connect(p1);
      p1.connect(p2);
      p2.connect(this.master);
    }
    return this.actionBus;
  }

  /** One enveloped tone layer on the action bus, with optional pitch slide
   *  and lowpass — the anvil partials, knocks and chirps of the sound map. */
  toneFx(
    freq: number,
    { type = "sine", dur = 0.09, gain = 0.15, delay = 0, slideTo, lowpass }:
      { type?: OscillatorType; dur?: number; gain?: number; delay?: number; slideTo?: number; lowpass?: number }
  ): void {
    const bus = this.ensureActionBus();
    if (!this.ctx || !bus || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(1, freq), t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t + dur);
    let head: AudioNode = osc;
    if (lowpass) {
      const lp = this.ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = lowpass;
      osc.connect(lp);
      head = lp;
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    head.connect(g);
    g.connect(bus);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  /** One shaped noise layer on the action bus — strikes, thocks, latches.
   *  Noise carries the transient that makes a sound READ on a phone speaker
   *  whose woofer can't reproduce the low fundamentals. */
  noiseFx(
    { dur = 0.06, gain = 0.12, delay = 0, filterType = "highpass", filterFreq = 2000, filterQ = 0.8, sweepTo }:
      { dur?: number; gain?: number; delay?: number; filterType?: BiquadFilterType; filterFreq?: number; filterQ?: number; sweepTo?: number }
  ): void {
    const bus = this.ensureActionBus();
    if (!this.ctx || !bus || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.setValueAtTime(filterFreq, t);
    flt.Q.value = filterQ;
    if (sweepTo) flt.frequency.exponentialRampToValueAtTime(Math.max(10, sweepTo), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(bus);
    src.start(t);
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    persistMute(this.muted);
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : MASTER_LEVEL, this.ctx.currentTime, 0.02);
    }
    // Muting kills the klaxon immediately — the alarm stays visible, silent.
    if (this.muted) this.sirenStop();
    // Muting kills the door beacon on the same law — and the frame
    // loop's standing doorBeaconStart() restarts it on unmute if
    // the player is still standing in the door's reach.
    if (this.muted) this.doorBeaconStop();
    for (const fn of this.muteListeners) {
      try { fn(this.muted); } catch { /* listener error must not break the toggle */ }
    }
    // A soft click lets the user confirm the toggle state.
    this.click();
    return this.muted;
  }

  /** Subscribe to mute changes (e.g. a battle-scene speaker button). Returns
   *  an unsubscribe function. */
  onMuteChange(fn: (muted: boolean) => void): () => void {
    this.muteListeners.add(fn);
    return () => { this.muteListeners.delete(fn); };
  }

  /** The explosions' straight road: { ctx, tap } — a unity gain hung off
   *  the speaker master's CEILING tap (see buildSpeakerMaster).
   *  Produced files connect here so what reaches the speaker measures
   *  as the file the owner graded: they skip both EQ racks (the
   *  sound-landing road) AND — since the sound-proof fix, 2026-11-06 —
   *  the density comp and the +12 dB master drive, which pre-crushed
   *  files that are already mastered to the ceiling. The limiter and
   *  final trim still guard the road (summed voices can still meet
   *  the ceiling; a single file arrives at its own dynamics).
   *  Two governances move with the road and are stated plainly: the
   *  master LEVEL does not scale it (the file is its own master; the
   *  per-event blastGain sets level), and mute is enforced by the
   *  caller's per-event gate (battle-sfx's live() refuses every event
   *  while muted) rather than by the master gain. Battle-SFX is the
   *  only tenant. Like getBattleBus, call only from a gesture handler. */
  getBoomTap(): { ctx: Ctx; tap: GainNode } | null {
    this.start();
    if (!this.ctx || !this.masterCeiling) return null;
    if (!this.boomTap) {
      const tap = this.ctx.createGain();
      // Born at the live comms-duck factor — a tap created mid-comms
      // starts ducked, never loud (Audio Priority Law, 2026-11-11).
      tap.gain.value = commsDuckFactor();
      tap.connect(this.masterCeiling);
      this.boomTap = tap;
    }
    return { ctx: this.ctx, tap: this.boomTap };
  }

  /** The battle soundscape's sub-mix: { ctx, bus }. Creates the context on a
   *  user gesture via start() — call only from a gesture handler. The bus
   *  runs through a gentle compressor so layered battle noise glues instead
   *  of clipping, and sits under master so global mute governs it. */
  getBattleBus(): { ctx: Ctx; bus: GainNode } | null {
    this.start();
    if (!this.ctx || !this.master) return null;
    if (!this.battleBus) {
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.knee.value = 12;
      comp.ratio.value = 6;
      comp.attack.value = 0.004;
      comp.release.value = 0.24;
      comp.connect(this.master);
      // The battle family's bus EQ (sound-max build): the treated rack
      // ran every battle cue through the HEAVY bus — +6 @ 200/320,
      // +3 @ 500 over a sub strip. The master chain already strips sub
      // and lifts 200; this insert adds the family's 320/500 body lift
      // (the plate-body and chaingun-bark bands) plus a touch more low
      // cut, so battle cues get their rack treatment without touching
      // the UI/action families sharing the master.
      const ctx = this.ctx;
      const ls = ctx.createBiquadFilter();
      ls.type = "lowshelf"; ls.frequency.value = 110; ls.gain.value = -3;
      const p1 = ctx.createBiquadFilter();
      p1.type = "peaking"; p1.frequency.value = 320; p1.Q.value = 1.0; p1.gain.value = 5;
      const p2 = ctx.createBiquadFilter();
      p2.type = "peaking"; p2.frequency.value = 500; p2.Q.value = 1.2; p2.gain.value = 3;
      const hs = ctx.createBiquadFilter();
      hs.type = "highshelf"; hs.frequency.value = 7000; hs.gain.value = -2;
      ls.connect(p1);
      p1.connect(p2);
      p2.connect(hs);
      hs.connect(comp);
      const bus = ctx.createGain();
      bus.gain.value = this.battleBusBase * commsDuckFactor();
      bus.connect(ls);
      this.battleBus = bus;
    }
    return { ctx: this.ctx, bus: this.battleBus };
  }
}

export const sound = new SoundManager();

// AUDIO PRIORITY LAW wiring (owner 2026-11-11): the comms-duck claims
// live in game/audio/comms-duck.ts; the manager re-folds its bus gains
// whenever a claim stands or falls.
subscribeCommsDuck(() => sound.applyCommsDuck());
