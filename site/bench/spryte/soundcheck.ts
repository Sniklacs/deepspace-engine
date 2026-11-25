// soundcheck.ts — the bench's sound pass. The full battle soundscape,
// inventoried from the live field's own sound map and verified through
// the game's own code (never re-implemented):
//   · every produced file (battle-sfx SFX_FILES + VOICE_FILES) exists
//     on the server AND decodes to a non-silent-length buffer;
//   · every event entry point fires the RIGHT file at the RIGHT gain —
//     proven by wrapping the instance's playFile/startLoopSource and by
//     the engine's own spatialEvents() paper trail;
//   · synth voices (stingers, tracers, impacts, orders) start real
//     oscillators / noise sources;
//   · NO file is ever played at a rate ≠ 1 — Hans's picks are never
//     sliced, sped, or bent;
//   · motors: engineVoiceCommand for every pair × state gives gain ===
//     pair.gain × earshot × MOTOR_VOLUME (0.5 — Hans, Nov 21 2026).

import {
  battleSfx, SFX_FILES, VOICE_FILES, SFX_BASE,
  explosionFile, voiceFile, VOICE_TUNING, blastGain, plasmaGain, PLASMA_FLOOR,
  type ShotVoice,
} from "../../src/game/war/battle-sfx";
import {
  MOTOR_VOLUME, engineVoiceCommand, ALL_ENGINE_PAIRS, ALL_ENGINE_FILES, ENGINE_AUDIO_BASE,
} from "../../src/game/audio/engine-voice";

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
async function waitFor(cond: () => boolean, timeoutMs: number, stepMs = 100): Promise<boolean> {
  const t0 = performance.now();
  while (performance.now() - t0 < timeoutMs) {
    if (cond()) return true;
    await sleep(stepMs);
  }
  return cond();
}
const approx = (a: number, b: number, tol = 1e-4) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

interface PlayRec { file: string; gain: number; rate: number | null; lpFreq: number | null }
interface LoopRec { file: string; gain: number }

/** All 35 engine files on disk (public/audio/engines) — 14 reachable via
 *  ALL_ENGINE_FILES, the rest retired ship cuts + source .mp3s, named in
 *  the report. Every one is fetched + decoded here regardless. */
const DISK_ENGINE_FILES = [
  "engine-annunaki-full.m4a", "engine-annunaki-idle.m4a", "engine-annunaki-ship-full.m4a", "engine-annunaki-ship-idle.m4a", "engine-annunaki.mp3",
  "engine-ashtar-full.m4a", "engine-ashtar-idle.m4a", "engine-ashtar-ship-full.m4a", "engine-ashtar-ship-idle.m4a", "engine-ashtar.mp3",
  "engine-draconians-full.m4a", "engine-draconians-idle.m4a", "engine-draconians-ship-full.m4a", "engine-draconians-ship-idle.m4a", "engine-draconians.mp3",
  "engine-electric-full.m4a", "engine-electric-idle.m4a", "engine-electric.mp3",
  "engine-grays-full.m4a", "engine-grays-idle.m4a", "engine-grays-ship-full.m4a", "engine-grays-ship-idle.m4a", "engine-grays.mp3",
  "engine-nephilim-full.m4a", "engine-nephilim-idle.m4a", "engine-nephilim-ship-full.m4a", "engine-nephilim-ship-idle.m4a", "engine-nephilim.mp3",
  "engine-ship-electric-full.m4a", "engine-ship-electric-idle.m4a",
  "engine-watchers-full.m4a", "engine-watchers-idle.m4a", "engine-watchers-ship-full.m4a", "engine-watchers-ship-idle.m4a", "engine-watchers.mp3",
];

export interface SoundResults {
  pass: boolean;
  failures: string[];
  files: { file: string; where: string; ok: boolean; durationS: number | null }[];
  events: { event: string; ok: boolean; detail: string }[];
  motors: { pairsChecked: number; commandsChecked: number; ok: boolean; detail: string };
  gaps: string[];
}

export async function runSoundcheck(): Promise<SoundResults> {
  const failures: string[] = [];
  const files: SoundResults["files"] = [];
  const events: SoundResults["events"] = [];
  const ev = (event: string, ok: boolean, detail: string) => { events.push({ event, ok, detail }); if (!ok) failures.push(`${event}: ${detail}`); };

  // --- instrumentation -----------------------------------------------------
  const plays: PlayRec[] = [];
  const loopsStarted: LoopRec[] = [];
  let oscStarts = 0, bufStarts = 0;
  const oscStart = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (...a: never[]) { oscStarts++; return oscStart.apply(this, a); };
  const bufStart = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...a: never[]) { bufStarts++; return bufStart.apply(this, a); };
  const sfx = battleSfx as unknown as {
    playFile: (f: string, d: AudioNode, g: number, o?: { rate?: number; lpFreq?: number }) => boolean;
    startLoopSource: (f: string, d: AudioNode, g: number) => unknown;
    buffers: Map<string, AudioBuffer>;
    ctx: AudioContext | null;
  };
  const origPlay = sfx.playFile.bind(battleSfx);
  sfx.playFile = (f, d, g, o) => { plays.push({ file: f, gain: g, rate: o?.rate ?? null, lpFreq: o?.lpFreq ?? null }); return origPlay(f, d, g, o); };
  const origLoop = sfx.startLoopSource.bind(battleSfx);
  sfx.startLoopSource = (f, d, g) => { loopsStarted.push({ file: f, gain: g }); return origLoop(f, d, g); };

  // --- attach + wait for the produced files to decode ----------------------
  battleSfx.attach();
  const expectedBuffers = Object.keys(SFX_FILES).length + Object.keys(VOICE_FILES).length;
  const loaded = await waitFor(() => {
    if (sfx.ctx && sfx.ctx.state !== "running") void sfx.ctx.resume().catch(() => {});
    return sfx.buffers.size >= expectedBuffers;
  }, 25000);
  ev("attach + file decode preload", loaded, loaded ? `${sfx.buffers.size}/${expectedBuffers} produced files decoded by the game's own loader` : `only ${sfx.buffers.size}/${expectedBuffers} buffers loaded after 25s`);
  const ctx = sfx.ctx;
  if (!ctx) {
    failures.push("no AudioContext — sound engine never attached");
    return { pass: false, failures, files, events, motors: { pairsChecked: 0, commandsChecked: 0, ok: false, detail: "skipped — no ctx" }, gaps: [] };
  }

  // --- every produced file: fetch + decode independently -------------------
  const decodeCheck = async (url: string): Promise<number | null> => {
    try {
      const r = await fetch(url);
      if (!r.ok) return null;
      const buf = await ctx.decodeAudioData(await r.arrayBuffer());
      return buf.duration > 0 ? buf.duration : null;
    } catch { return null; }
  };
  for (const f of Object.values(SFX_FILES)) {
    const d = await decodeCheck(`${SFX_BASE}${f}`);
    files.push({ file: f, where: "battle-sfx SFX_FILES", ok: d !== null, durationS: d });
    if (d === null) failures.push(`file ${f}: fetch/decode failed`);
  }
  for (const f of Object.values(VOICE_FILES)) {
    const d = await decodeCheck(`${SFX_BASE}${f}`);
    files.push({ file: f, where: "battle-sfx VOICE_FILES", ok: d !== null, durationS: d });
    if (d === null) failures.push(`file ${f}: fetch/decode failed`);
  }
  for (const f of DISK_ENGINE_FILES) {
    const d = await decodeCheck(`${ENGINE_AUDIO_BASE}${f}`);
    const reachable = (ALL_ENGINE_FILES as readonly string[]).includes(f);
    files.push({ file: f, where: reachable ? "engines (reachable: ALL_ENGINE_FILES)" : "engines (on disk, not reachable)", ok: d !== null, durationS: d });
    if (d === null) failures.push(`engine file ${f}: fetch/decode failed`);
  }

  // --- event entry points ----------------------------------------------------
  // Camera at field center, radius 0.6: near event d≈0.1, far d≈0.9, max d=1.2.
  battleSfx.setCamera(() => ({ x: 0.5, y: 0.5, radius: 0.6, ground: false }));
  const NEAR = { x: 0.56, y: 0.5 }, FAR = { x: 1.04, y: 0.5 }, MAXD = { x: 1.22, y: 0.5 };
  const dOf = (p: { x: number; y: number }) => Math.min(1.2, Math.hypot(p.x - 0.5, p.y - 0.5) / 0.6);

  // explosions — variant alternation is call-ordered in the engine
  const boomCalls: { big: boolean; at: { x: number; y: number } }[] = [
    { big: false, at: NEAR }, { big: true, at: NEAR }, { big: true, at: NEAR }, { big: false, at: FAR }, { big: true, at: FAR },
  ];
  const playsBeforeBooms = plays.length;
  for (const b of boomCalls) { battleSfx.explosion(b.at.x, b.at.y, b.big); await sleep(550); }
  await waitFor(() => plays.length >= playsBeforeBooms + boomCalls.length, 4000);
  {
    const recs = plays.slice(playsBeforeBooms, playsBeforeBooms + boomCalls.length);
    let ok = recs.length === boomCalls.length;
    const detail: string[] = [];
    boomCalls.forEach((b, i) => {
      const d = dOf(b.at);
      const wantFile = explosionFile(b.big, d, i);
      const wantGain = blastGain(d, false) * (b.big ? 1.35 : 1);
      const rec = recs[i];
      if (!rec) { ok = false; detail.push(`#${i} no play recorded`); return; }
      if (rec.file !== wantFile) { ok = false; detail.push(`#${i} file ${rec.file} ≠ ${wantFile}`); }
      if (!approx(rec.gain, wantGain)) { ok = false; detail.push(`#${i} gain ${rec.gain.toFixed(4)} ≠ ${wantGain.toFixed(4)}`); }
    });
    ev("explosion() → baked boom files at blastGain", ok, ok ? `5 explosions: near/far takes, big-near alternates ${SFX_FILES.bigNear}/${SFX_FILES.bigNearB}, gains match blastGain×(1.35 big)` : detail.join("; "));
  }

  // shots — every voice, near + far, gain ordering + plasma floor
  const voices: ShotVoice[] = ["turret", "bulwark", "reaver", "longeye", "plasma", "trebuchet", "bank"];
  for (const v of voices) {
    const gap = VOICE_TUNING[v].minGapMs + 250;
    const before = plays.length;
    battleSfx.shot(v, NEAR.x, NEAR.y);
    await waitFor(() => plays.length > before, 3000);
    await sleep(gap);
    const beforeFar = plays.length;
    battleSfx.shot(v, FAR.x, FAR.y);
    await waitFor(() => plays.length > beforeFar, 3000);
    await sleep(150);
    const near = plays[before], far = plays[beforeFar];
    const tune = VOICE_TUNING[v];
    const wantNearGain = v === "plasma" ? plasmaGain(dOf(NEAR), false) * tune.gain : blastGain(dOf(NEAR), false) * tune.gain;
    const wantFarGain = v === "plasma" ? plasmaGain(dOf(FAR), false) * tune.gain : blastGain(dOf(FAR), false) * tune.gain;
    let ok = !!near && !!far;
    const detail: string[] = [];
    if (near && near.file !== voiceFile(v, dOf(NEAR))) { ok = false; detail.push(`near file ${near.file}`); }
    if (far && far.file !== voiceFile(v, dOf(FAR))) { ok = false; detail.push(`far file ${far.file}`); }
    if (near && !approx(near.gain, wantNearGain)) { ok = false; detail.push(`near gain ${near.gain.toFixed(4)} ≠ ${wantNearGain.toFixed(4)}`); }
    if (far && !approx(far.gain, wantFarGain)) { ok = false; detail.push(`far gain ${far.gain.toFixed(4)} ≠ ${wantFarGain.toFixed(4)}`); }
    if (near && far && !(near.gain > far.gain)) { ok = false; detail.push("near not louder than far"); }
    ev(`shot('${v}') near+far`, ok, ok ? `${near?.file} → ${far?.file}, gains ${near?.gain.toFixed(3)} > ${far?.gain.toFixed(3)}` : detail.join("; ") || "missing play records");
    await sleep(gap);
  }
  // plasma presence floor at max distance
  {
    const before = plays.length;
    battleSfx.shot("plasma", MAXD.x, MAXD.y);
    await waitFor(() => plays.length > before, 3000);
    const rec = plays[before];
    const floor = PLASMA_FLOOR * VOICE_TUNING.plasma.gain;
    const ok = !!rec && rec.gain >= floor * 0.999 && approx(rec.gain, plasmaGain(1.2, false) * VOICE_TUNING.plasma.gain);
    ev("plasma presence floor at d=1.2", ok, rec ? `gain ${rec.gain.toFixed(4)} vs floor ${floor.toFixed(4)} (PLASMA_FLOOR ${PLASMA_FLOOR} × tuning)` : "no play recorded");
  }

  // streaks (whistle tag-alongs) — close take, then the overlap pool, then far
  {
    const before = loopsStarted.length;
    const id1 = battleSfx.streakStart(NEAR.x, NEAR.y);
    const id2 = battleSfx.streakStart(FAR.x, FAR.y);
    const id3 = battleSfx.streakStart(FAR.x, FAR.y, true);
    const recs = loopsStarted.slice(before);
    const want = [VOICE_FILES.streakClose, VOICE_FILES.streakPoolB, VOICE_FILES.streakFar];
    const ok = id1 > 0 && id2 > 0 && id3 > 0 && recs.length === 3 && recs.every((r, i) => r.file === want[i]);
    ev("streakStart/stop → whistle takes", ok, ok ? `close ${want[0]}, overlap pool ${want[1]}, far ${want[2]}` : `ids ${id1}/${id2}/${id3}, files ${recs.map((r) => r.file).join(",")}`);
    battleSfx.streakStop(id1); battleSfx.streakStop(id2); battleSfx.streakStop(id3);
  }

  // continuous loops — gains read from the engine's own spatial log
  {
    battleSfx.setEmitter("emp", true, NEAR.x, NEAR.y);
    battleSfx.setEmitter("gravitron", true, NEAR.x, NEAR.y);
    battleSfx.setBoots(true, NEAR.x, NEAR.y);
    await sleep(300);
    const log = battleSfx.spatialEvents().filter((e) => e.kind === "loop");
    const byVoice = new Map(log.map((e) => [e.voice, e]));
    const d = dOf(NEAR);
    const checks: [string, string, number][] = [
      ["emp", VOICE_FILES.empLoop, Math.max(blastGain(d, false), 0.3) * 0.34],
      ["gravitron", VOICE_FILES.gravitronLoop, Math.max(blastGain(d, false), 0.12) * 0.55],
      ["boots", VOICE_FILES.bootsLoop, Math.max(blastGain(d, false), 0.2) * 0.5],
    ];
    let ok = true; const detail: string[] = [];
    for (const [voice, file, gain] of checks) {
      const e = byVoice.get(voice);
      if (!e || e.file !== file || !approx(e.gain, gain)) { ok = false; detail.push(`${voice}: ${e ? `${e.file}@${e.gain.toFixed(3)}` : "no log entry"} ≠ ${file}@${gain.toFixed(3)}`); }
    }
    const loopFiles = loopsStarted.map((r) => r.file);
    for (const [, file] of checks) if (!loopFiles.includes(file)) { ok = false; detail.push(`${file} never started`); }
    ev("setEmitter emp/gravitron + setBoots loops", ok, ok ? "all three loops started on their files at their ruled gains (spatial log)" : detail.join("; "));
    battleSfx.setEmitter("emp", false);
    battleSfx.setEmitter("gravitron", false);
    battleSfx.setBoots(false);
  }

  // synth voices — stingers, tracers, impacts, orders: real nodes must start
  const synthChecks: [string, () => void, number][] = [
    ["phase('touchdown') stinger", () => battleSfx.phase("touchdown"), 0],
    ["phase('contact') stinger", () => battleSfx.phase("contact"), 0],
    ["phase('weapons-free') stinger", () => battleSfx.phase("weapons-free"), 0],
    ["tracer('crack')", () => battleSfx.tracer("crack", NEAR.x, NEAR.y), 120],
    ["tracer('snipe')", () => battleSfx.tracer("snipe", NEAR.x, NEAR.y), 120],
    ["tracer('turret')", () => battleSfx.tracer("turret", NEAR.x, NEAR.y), 120],
    ["impact(metal)", () => battleSfx.impact(NEAR.x, NEAR.y, true), 0],
    ["impact(soft)", () => battleSfx.impact(NEAR.x, NEAR.y, false), 0],
    ["dropship()", () => battleSfx.dropship(), 0],
    ["flankCrash()", () => battleSfx.flankCrash(), 0],
    ["orderAccepted()", () => battleSfx.orderAccepted(), 0],
    ["orderRejected()", () => battleSfx.orderRejected(), 0],
    ["ping()", () => battleSfx.ping(), 0],
    ["blip()", () => battleSfx.blip(), 0],
    ["uiClick() → sound.click()", () => battleSfx.uiClick(), 0],
    ["victor(true)", () => battleSfx.victor(true), 0],
    ["victor(false)", () => battleSfx.victor(false), 0],
  ];
  for (const [name, fn, waitMs] of synthChecks) {
    if (waitMs) await sleep(waitMs);
    const o0 = oscStarts, b0 = bufStarts;
    fn();
    await sleep(120);
    const started = (oscStarts - o0) + (bufStarts - b0);
    ev(name, started > 0, started > 0 ? `${started} node starts (osc ${oscStarts - o0}, noise ${bufStarts - b0})` : "no oscillator/noise source started");
  }

  // picks never bent: no playFile call may carry a playback rate
  {
    const bent = plays.filter((p) => p.rate !== null && p.rate !== 1);
    ev("no playback-rate bending on any file", bent.length === 0, bent.length === 0 ? `${plays.length} file plays, all rate 1 (or unset)` : `${bent.length} plays with rate ≠ 1`);
  }

  // --- motors: the half-volume law at the command seam -----------------------
  let commandsChecked = 0;
  const resolvedPairs = new Set<string>();
  const producedFiles = new Set<string>();
  let motorOk = true;
  const motorDetail: string[] = [];
  const races: (string | null)[] = [null, "draconians", "nephilim", "grays", "ashtar", "annunaki", "watchers", "unbound"];
  for (const race of races) {
    for (const source of ["battery", "fuel"] as const) {
      for (const machine of ["buggy", "ship"] as const) {
        for (const moving of [false, true]) {
          for (const ear of [1, 0.5]) {
            const cmd = engineVoiceCommand({ running: true, race, source, moving, earshot01: ear, machine });
            commandsChecked++;
            if (cmd.file && cmd.pair) {
              resolvedPairs.add(cmd.pair.id);
              producedFiles.add(cmd.file);
              const want = cmd.pair.gain * ear * MOTOR_VOLUME;
              if (cmd.gain !== want) { motorOk = false; motorDetail.push(`${cmd.pair.id}/${cmd.state}@ear${ear}: ${cmd.gain} ≠ ${want}`); }
              const wantFile = moving ? cmd.pair.fullFile : cmd.pair.idleFile;
              if (cmd.file !== wantFile) { motorOk = false; motorDetail.push(`${cmd.pair.id}: file ${cmd.file} ≠ ${wantFile}`); }
            }
          }
        }
      }
    }
  }
  for (const p of ALL_ENGINE_PAIRS) if (!resolvedPairs.has(p.id)) { motorOk = false; motorDetail.push(`pair ${p.id} never resolved by any command`); }
  for (const f of ALL_ENGINE_FILES) if (!producedFiles.has(f)) { motorOk = false; motorDetail.push(`file ${f} never produced by any command`); }
  // designed silences: not running, out of earshot, the Unbound's blank fuel seat
  const silences: [string, ReturnType<typeof engineVoiceCommand>][] = [
    ["not running", engineVoiceCommand({ running: false, race: "draconians", source: "fuel", moving: true, earshot01: 1 })],
    ["earshot 0", engineVoiceCommand({ running: true, race: "draconians", source: "fuel", moving: true, earshot01: 0 })],
    ["unbound fuel seat (blank by the owner's word)", engineVoiceCommand({ running: true, race: "unbound", source: "fuel", moving: true, earshot01: 1 })],
  ];
  for (const [name, cmd] of silences) {
    if (cmd.file !== null || cmd.gain !== 0) { motorOk = false; motorDetail.push(`silence '${name}' not silent: ${cmd.file}@${cmd.gain}`); }
  }
  if (MOTOR_VOLUME !== 0.5) { motorOk = false; motorDetail.push(`MOTOR_VOLUME is ${MOTOR_VOLUME}, not 0.5`); }
  const motors = {
    pairsChecked: ALL_ENGINE_PAIRS.length, commandsChecked, ok: motorOk,
    detail: motorOk
      ? `${commandsChecked} commands across every race × source × machine × state × earshot: gain === pair.gain × earshot × 0.5 exactly; all ${ALL_ENGINE_PAIRS.length} pairs reachable, all ${ALL_ENGINE_FILES.length} files produced; designed silences silent`
      : motorDetail.join("; "),
  };
  if (!motorOk) failures.push(`motors: ${motorDetail.join("; ")}`);

  OscillatorNode.prototype.start = oscStart;
  AudioBufferSourceNode.prototype.start = bufStart;

  const gaps = [
    "Seeker tone, hard-lock tone, overheat alarm: NO cast recording exists — these cues are visual-only in the game today (recon finding, carried from the checkpoint). Inventory entries, not bench failures.",
    "voice-step-a.m4a / voice-step-b.m4a sit in public/audio/sfx but belong to step-voice.ts (footsteps), not the battle-sfx map — outside this bench's battle inventory.",
  ];
  return { pass: failures.length === 0, failures, files, events, motors, gaps };
}
