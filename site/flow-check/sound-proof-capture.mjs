// SOUND-PROOF CAPTURE — renders the REAL battle file-voice chain in a
// headless browser and records what actually reaches the destination.
//
// A dev-only capture page (flow-check/sound-proof-capture.html) imports
// the game's own battle-sfx + sound modules, arms them on a real CDP
// tap, and fires a planned set of events from a ground listener pose
// (near x=6 → d≈0.05, far x=115 → d≈0.89). An init script taps every
// connect() into the AudioDestination: the source is ALSO routed into
// a gain tap, and an AudioWorklet counts and returns every rendered
// sample of the full master chain — EQ, comp, drive, limiter, trim —
// exactly as the speaker would receive it. (MediaRecorder was tried
// first and lost seconds to clock drift in this headless shell; the
// sample-counted PCM tap cannot drift.) The driver slices the master
// WAV at the event marks into per-voice clips.
//
// Env: TREE (site dir to serve, default this worktree's site),
//   TAG (after|before — output label), OUTDIR (default
//   ~/workspace/goals/deepspace-engine-game-code/files/sound-proof-2026-11-06),
//   VITE_PORT (4741), FLOW_CDP_PORT (9567).
// Run: bun flow-check/sound-proof-capture.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

// NOTE: no Bun-side HTTP readiness probe — on this box Bun's own
// sockets to 127.0.0.3 get reset by the proxy layer while Chrome's are
// fine (the house flow checks navigate Chrome for the same reason).
// Readiness here = the page publishing window.__cap, polled over CDP.

process.env.FLOW_CDP_PORT = process.env.FLOW_CDP_PORT || "9567";
const { launchChrome, CDP, attachPage, evaluate, tap } = await import("./lib.mjs");

const SITE = process.env.TREE || new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const TAG = process.env.TAG || "after";
const OUTDIR = process.env.OUTDIR || "/home/hatch/workspace/goals/deepspace-engine-game-code/files/sound-proof-2026-11-06";
const HOST = process.env.VITE_HOST || "127.0.0.3";
const VPORT = Number(process.env.VITE_PORT || 4741);
const PROFILE = `/home/hatch/workspace/.flow-profile-soundproof-${TAG}`;
const BASE = `http://${HOST}:${VPORT}`;

const NEAR_X = 6, FAR_X = 115;
// Two sessions (~30 s each): one long MediaRecorder take lost its
// tail past ~49 s in this headless shell (bank events never landed
// in the blob), so the plan runs in halves and each half is
// duration-verified against its own marks before slicing.
const SESSIONS = [
  { id: "a", plan: [
    { label: "boom-near", kind: "explosion", x: NEAR_X, waitMs: 6800 },
    { label: "boom-far", kind: "explosion", x: FAR_X, waitMs: 6800 },
    { label: "turret-near", kind: "turret", x: NEAR_X, waitMs: 3000 },
    { label: "turret-far", kind: "turret", x: FAR_X, waitMs: 3000 },
    { label: "reaver-near", kind: "reaver", x: NEAR_X, waitMs: 2400 },
    { label: "reaver-far", kind: "reaver", x: FAR_X, waitMs: 2400 },
    { label: "bulwark-near", kind: "bulwark", x: NEAR_X, waitMs: 2600 },
    { label: "bulwark-far", kind: "bulwark", x: FAR_X, waitMs: 2600 },
  ] },
  { id: "b", plan: [
    { label: "longeye-near", kind: "longeye", x: NEAR_X, waitMs: 4800 },
    { label: "longeye-far", kind: "longeye", x: FAR_X, waitMs: 4800 },
    { label: "plasma-near", kind: "plasma", x: NEAR_X, waitMs: 5000 },
    { label: "plasma-far", kind: "plasma", x: FAR_X, waitMs: 5000 },
    { label: "bank-near", kind: "bank", x: NEAR_X, waitMs: 6000 },
    { label: "bank-far", kind: "bank", x: FAR_X, waitMs: 6000 },
  ] },
];
const SLICE_S = {
  "boom-near": 6.2, "boom-far": 6.2, "turret-near": 2.9, "turret-far": 2.9,
  "reaver-near": 2.2, "reaver-far": 2.2, "bulwark-near": 2.4, "bulwark-far": 2.4,
  "longeye-near": 4.4, "longeye-far": 4.4, "plasma-near": 4.5, "plasma-far": 4.5,
  "bank-near": 5.5, "bank-far": 5.5,
};

const INIT_SCRIPT = `(() => {
  const probe = { decodes: 0 };
  window.__probe = probe;
  const NativeAC = window.AudioContext || window.webkitAudioContext;
  if (!NativeAC) return;
  const origDecode = NativeAC.prototype.decodeAudioData;
  NativeAC.prototype.decodeAudioData = function (...a) {
    const p = origDecode.apply(this, a);
    if (p && p.then) p.then(() => { probe.decodes++; }, () => {});
    return p;
  };
  // The tap: every connect() into the destination is ALSO routed into
  // a per-context gain the capture page hangs its PCM worklet off.
  const origConnect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (dest, ...rest) {
    try {
      if (dest && dest instanceof AudioDestinationNode && this.context) {
        if (!window.__capTap) window.__capTap = this.context.createGain();
        origConnect.call(this, window.__capTap);
      }
    } catch (e) { /* the tap must never break the game */ }
    return origConnect.call(this, dest, ...rest);
  };
})();`;

const say = (m) => console.log(`[sound-proof:${TAG}] ${m}`);
mkdirSync(`${OUTDIR}/clips-${TAG}`, { recursive: true });

// ---------- build the harness bundle from the tree under test, serve it ----
const DIST = `${OUTDIR}/.build-${TAG}`;
say(`building harness bundle from ${SITE} ...`);
execFileSync(process.execPath, [`${SITE}/node_modules/.bin/vite`, "build", "--config", `${SITE}/flow-check/capture.vite.config.mjs`], {
  cwd: SITE, env: { ...process.env, CAP_OUT: DIST }, stdio: "inherit",
});
const server = spawn(process.execPath, [`${SITE}/flow-check/capture-serve.mjs`], {
  env: { ...process.env, SITE, CAP_DIST: DIST, VITE_HOST: HOST, VITE_PORT: String(VPORT) }, stdio: ["ignore", "pipe", "pipe"],
});
let serverLog = "";
server.stdout.on("data", (d) => { serverLog += d; });
server.stderr.on("data", (d) => { serverLog += d; });
let chrome;
try {
  await sleep(1500); // the capture server binds in well under this
  say(`capture server spawned for ${BASE} (tree: ${SITE})`);
  chrome = await launchChrome(PROFILE);
  const browser = await CDP.connect(chrome.wsUrl);
  const page = await attachPage(browser, "about:blank");
  const exceptions = [];
  browser.on((msg) => {
    if (msg.sessionId !== page.sessionId) return;
    if (msg.method === "Runtime.exceptionThrown") {
      exceptions.push((msg.params.exceptionDetails.exception?.description || "").slice(0, 160));
    }
  });
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: INIT_SCRIPT });
  await page.send("Page.navigate", { url: `${BASE}/` });
  // wait for the module to publish __cap (this is the readiness proof)
  let capReady = false;
  for (let i = 0; i < 40; i++) {
    const ok = await evaluate(page, `!!window.__cap`).catch(() => false);
    if (ok) { capReady = true; break; }
    await sleep(750);
  }
  if (!capReady) throw new Error("capture page never published __cap; server log: " + serverLog.slice(-300));
  await tap(page, 210, 270); // the ARM pad — a real tap, the player's gesture path
  let armed = null;
  for (let i = 0; i < 30; i++) {
    armed = await evaluate(page, `(() => { const c = window.__cap; const s = window.__capBattle && window.__capBattle.sound; return c ? { state: c.state, error: c.error, ctx: s && s.ctx ? s.ctx.state : null } : null; })()`).catch(() => null);
    if (armed && armed.state === "armed" && armed.ctx === "running") break;
    if (armed && armed.state === "armed" && armed.ctx !== "running") await tap(page, 210, 270);
    await sleep(700);
  }
  say(`armed: ${JSON.stringify(armed)}`);
  if (!armed || armed.state !== "armed" || armed.ctx !== "running") throw new Error("audio never armed/running");

  const readCap = () => evaluate(page, `(() => { const c = window.__cap; return { state: c.state, error: c.error, decodesAtStart: c.decodesAtStart, marks: c.marks, totalSamples: c.totalSamples, sampleRate: c.sampleRate, bytes: c.bytes || 0, sfxLog: c.sfxLog || null, eventErrors: c.eventErrors || null, listener: window.__capBattle ? window.__capBattle.battleSfx.debugListener() : null }; })()`).catch(() => null);
  const stats = {};
  const allLogs = [];
  let lastCap = null;

  for (const sess of SESSIONS) {
    let wavPath = null, cap = null, okSession = false;
    for (let attempt = 1; attempt <= 2 && !okSession; attempt++) {
      await evaluate(page, `window.__runSession(${JSON.stringify(sess.plan)})`);
      cap = null;
      for (let i = 0; i < 80; i++) {
        cap = await readCap();
        if (cap && (cap.state === "done" || cap.state === "error" || cap.state === "no-tap")) break;
        await sleep(1500);
      }
      say(`session ${sess.id} attempt ${attempt}: ${JSON.stringify(cap && { state: cap.state, error: cap.error, decodes: cap.decodesAtStart, marks: cap.marks?.length, samples: cap.totalSamples, sr: cap.sampleRate })}`);
      if (!cap || cap.state !== "done") throw new Error(`capture session ${sess.id} failed: ${cap?.state} ${cap?.error || ""}`);
      const total = await evaluate(page, `window.__cap.b64.length`);
      let b64 = "";
      for (let off = 0; off < total; off += 400000) {
        b64 += await evaluate(page, `window.__cap.b64.slice(${off}, ${off + 400000})`);
      }
      wavPath = `${OUTDIR}/master-${TAG}-${sess.id}.wav`;
      writeFileSync(wavPath, Buffer.from(b64, "base64"));
      // Sample-count integrity: the tap must hold the last mark plus a
      // full tail — the timeline IS the sample count, so this is exact.
      const lastMark = cap.marks[cap.marks.length - 1];
      const tailS = (cap.totalSamples - lastMark.samples) / cap.sampleRate;
      say(`session ${sess.id}: master ${(cap.totalSamples / cap.sampleRate).toFixed(2)}s of samples, tail after last mark ${tailS.toFixed(2)}s`);
      okSession = tailS > 2.5;
      if (!okSession) say(`session ${sess.id}: sample tail short — retrying once`);
    }
    if (!okSession) throw new Error(`session ${sess.id}: sample tail short twice — refusing to slice`);
    lastCap = cap;
    if (cap.sfxLog) allLogs.push(...cap.sfxLog);
    for (const m of cap.marks) {
      // Marks carry the received-sample count at fire time; the fired
      // sound enters the tap within ~0.13 s (render + flush lag), so a
      // 0.35 s head pad guarantees the onset is inside the slice.
      const start = Math.max(0, m.samples / cap.sampleRate - 0.35);
      const dur = SLICE_S[m.label];
      const clipWav = `${OUTDIR}/clips-${TAG}/${m.label}.wav`;
      const clipM4a = `${OUTDIR}/clips-${TAG}/${m.label}.m4a`;
      execFileSync("ffmpeg", ["-y", "-v", "error", "-ss", String(start), "-t", String(dur), "-i", wavPath, clipWav]);
      execFileSync("ffmpeg", ["-y", "-v", "error", "-i", clipWav, "-c:a", "aac", "-b:a", "160k", clipM4a]);
      let mean = null, max = null;
      try {
        const out = execFileSync("bash", ["-c", `ffmpeg -i ${clipWav} -af volumedetect -f null - 2>&1 | grep -E "mean_volume|max_volume" || true`]).toString();
        mean = /mean_volume:\s*(-?[\d.]+)/.exec(out)?.[1] ?? null;
        max = /max_volume:\s*(-?[\d.]+)/.exec(out)?.[1] ?? null;
      } catch { /* measurement only — the clip itself is the evidence */ }
      stats[m.label] = { startS: +start.toFixed(2), durS: dur, meanDb: mean ? +mean : null, maxDb: max ? +max : null };
      say(`clip ${m.label}: start ${start.toFixed(2)}s mean ${mean} dB max ${max} dB`);
    }
  }
  if (exceptions.length) say(`page exceptions: ${exceptions.slice(0, 3).join(" ;; ")}`);
  const silent = Object.entries(stats).filter(([, s]) => s.meanDb === null || s.meanDb < -55);
  writeFileSync(`${OUTDIR}/stats-${TAG}.json`, JSON.stringify({ tag: TAG, tree: SITE, listener: lastCap?.listener, sfxLog: allLogs, clips: stats }, null, 2));
  say(`spatial log: ${JSON.stringify(allLogs.map((e) => `${e.kind}${e.voice ? ":" + e.voice : ""}@${typeof e.dist01 === "number" ? e.dist01.toFixed(2) : e.dist01} g=${typeof e.gain === "number" ? e.gain.toFixed(2) : e.gain} cut=${e.cutoff}`)).slice(0, 900)}`);
  if (silent.length) { say(`FAIL: silent/near-silent clips: ${silent.map(([k]) => k).join(", ")}`); process.exitCode = 2; }
  else say("all clips carry audible rendered audio");
} finally {
  try { chrome?.proc?.kill("SIGKILL"); } catch { /* gone */ }
  try { server.kill("SIGKILL"); } catch { /* gone */ }
}
