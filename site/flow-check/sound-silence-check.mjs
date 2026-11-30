// SOUND SILENCE CHECK — proves (or kills) the owner's "NO sound at all"
// report on the REAL entry path, with objective PCM evidence. An init
// script wraps AudioContext before any page code runs: every context is
// registered, every connect() INTO a destination is tapped through an
// AnalyserNode, and a rAF sampler records the peak |sample| that actually
// reaches each destination. Media elements (intro voice/music) are read
// live from the DOM. Chromium runs with the DEFAULT autoplay policy —
// no relaxation flags — and every unlock comes from a real tap, exactly
// like the owner's phone.
//
// Journey: gate → TAP TO ENTER (real tap) → voice plays → dark → reveal
// (music starts, NOT from a gesture) → StarMap (entrance sound from a
// timer, NOT a gesture) → tap a world (playSelect) → drag (whoosh).
// Then a second leg with localStorage unbound.muted.v1=1 pre-seeded, to
// prove what an inherited mute does to the same journey.
//
// Run: cd site && bun flow-check/sound-silence-check.mjs
import { spawn } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-sound-silence/", import.meta.url).pathname;
const PORT = Number(process.env.SILENCE_PORT || 4603);
const BASE = `http://127.0.0.1:${PORT}`;
const PROFILE = "/home/hatch/workspace/.flow-profile-silence";
const W = 390, H = 844;

const results = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status });
  console.log(`${status.padEnd(6)} ${id.padEnd(5)} ${name}${note ? " — " + note : ""}`);
}
const info = (id, name, note) => console.log(`INFO   ${id.padEnd(5)} ${name} — ${note}`);

const PROBE = `(() => {
  if (window.__audioProbe) return;
  const probe = { contexts: [], plays: [], errors: [] };
  window.__audioProbe = probe;
  const NativeAC = window.AudioContext || window.webkitAudioContext;
  if (!NativeAC) { probe.errors.push("no AudioContext ctor"); return; }
  const origConnect = AudioNode.prototype.connect;
  const ctxs = [];
  probe._ctxs = ctxs; // raw handles — the suspension leg drives these
  function WrappedAC(...args) {
    const ctx = new NativeAC(...args);
    const rec = { id: ctxs.length, state: ctx.state, stateLog: [ctx.state], peak: 0, taps: 0, analyserLive: false };
    ctxs.push(ctx);
    probe.contexts.push(rec);
    ctx.addEventListener("statechange", () => { rec.state = ctx.state; rec.stateLog.push(ctx.state); });
    const sample = () => {
      if (rec._an) {
        const buf = new Float32Array(rec._an.fftSize);
        rec._an.getFloatTimeDomainData(buf);
        for (let i = 0; i < buf.length; i++) { const v = Math.abs(buf[i]); if (v > rec.peak) rec.peak = v; }
      }
      if (ctx.state !== "closed") requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
    return ctx;
  }
  WrappedAC.prototype = NativeAC.prototype;
  window.AudioContext = WrappedAC;
  if (window.webkitAudioContext) window.webkitAudioContext = WrappedAC;
  AudioNode.prototype.connect = function (dest, ...rest) {
    try {
      if (dest && dest instanceof AudioDestinationNode && this.context) {
        const idx = ctxs.indexOf(this.context);
        const rec = idx >= 0 ? probe.contexts[idx] : null;
        if (rec) {
          if (!rec._an) {
            rec._an = this.context.createAnalyser();
            rec._an.fftSize = 2048;
            origConnect.call(rec._an, dest);
            rec.analyserLive = true;
          }
          rec.taps++;
          origConnect.call(this, rec._an);
          return dest;
        }
      }
    } catch (e) { probe.errors.push(String(e && e.message || e)); }
    return origConnect.call(this, dest, ...rest);
  };
  const origPlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...a) {
    probe.plays.push({ src: (this.currentSrc || this.src || "").split("/").pop(), t: Math.round(performance.now()) });
    return origPlay.apply(this, a);
  };
  // The game's media (intro voice + music) lives in DETACHED elements
  // (new Audio(src), never appended to the DOM) — querySelectorAll is
  // blind to them. Register every constructed element instead.
  probe._mediaEls = [];
  const NativeAudio = window.Audio;
  function WrappedAudio(...args) {
    const el = new NativeAudio(...args);
    probe._mediaEls.push(el);
    return el;
  }
  WrappedAudio.prototype = NativeAudio.prototype;
  window.Audio = WrappedAudio;
})();`;

const REPORT = `(() => {
  const p = window.__audioProbe || { contexts: [], plays: [], errors: ["probe missing"] };
  const media = [...(p._mediaEls || []), ...document.querySelectorAll("audio")].map((el) => ({
    src: (el.currentSrc || el.src || "").split("/").pop(),
    paused: el.paused, ended: el.ended,
    ct: Math.round(el.currentTime * 100) / 100,
    dur: el.duration && isFinite(el.duration) ? Math.round(el.duration * 10) / 10 : null,
    vol: el.volume, muted: el.muted, ready: el.readyState,
    err: el.error ? el.error.code : null,
  }));
  return {
    contexts: p.contexts.map((c) => ({ id: c.id, state: c.state, log: c.stateLog.join(">"), peak: Math.round(c.peak * 10000) / 10000, taps: c.taps, tapLive: c.analyserLive })),
    media, plays: p.plays, errors: p.errors,
    lsMuted: (() => { try { return localStorage.getItem("unbound.muted.v1"); } catch { return "?"; } })(),
  };
})()`;

const RESET_PEAKS = `(() => { const p = window.__audioProbe; if (p) for (const c of p.contexts) c.peak = 0; return true; })()`;

await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });

const server = spawn("bun", ["x", "vite", "dev", "--port", String(PORT), "--strictPort"], {
  cwd: SITE_DIR,
  env: { ...process.env, DATABASE_URL: "", POSTGRES_URL: "" },
  stdio: ["ignore", "pipe", "pipe"],
  detached: true,
});
let serverLog = "";
server.stdout.on("data", (d) => { serverLog += d; });
server.stderr.on("data", (d) => { serverLog += d; });

const exceptions = [];
let chrome, page;
try {
  chrome = await launchChrome(PROFILE);
  const browser = await CDP.connect(chrome.wsUrl);
  page = await attachPage(browser, "about:blank");
  browser.on((msg) => {
    if (msg.sessionId !== page.sessionId) return;
    if (msg.method === "Runtime.exceptionThrown") {
      exceptions.push(msg.params?.exceptionDetails?.exception?.description || msg.params?.exceptionDetails?.text || "unknown");
    }
  });
  await page.send("Runtime.enable").catch(() => {});
  await emulate(page, { width: W, height: H, dpr: 3, mobile: true });
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: PROBE });

  const waitFor = async (expr, timeoutMs, label) => {
    const t0 = Date.now();
    while (Date.now() - t0 < timeoutMs) {
      if (await evaluate(page, expr)) return true;
      await sleep(700);
    }
    throw new Error(`timeout waiting for ${label}`);
  };
  const report = async () => evaluate(page, REPORT);

  // A fresh profile first meets the LANGUAGE GATE (a full-screen modal,
  // z-90) over the collage — pick English with a real tap to lift it.
  const tapCenter = async (elExpr) => {
    const c = await evaluate(page, `(() => {
      const el = (${elExpr});
      if (!el) return null;
      el.scrollIntoView({ block: "center" });
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
    })()`);
    if (c) await tap(page, c.x, c.y);
    return !!c;
  };
  const dismissLanguageGate = async () => {
    // The first-run gate is two steps: a language ROW only selects; the
    // Continue button commits. Rows render by endonym — English's row is
    // testid lang-option-en.
    for (let i = 0; i < 12; i++) {
      const gate = await evaluate(page, `!!document.querySelector('[data-testid="language-gate"]')`);
      if (!gate) return true;
      await tapCenter(`document.querySelector('[data-testid="lang-option-en"]') || [...document.querySelectorAll('[data-testid="language-gate"] button')][0]`);
      await sleep(400);
      await tapCenter(`document.querySelector('[data-testid="lang-continue"]')`);
      await sleep(900);
    }
    return !(await evaluate(page, `!!document.querySelector('[data-testid="language-gate"]')`));
  };

  // The gate button exists in SSR HTML before React hydrates — a tap in
  // that window lands on a dead button. A player just taps again; the
  // probe does the same: tap, check whether begin() actually ran (a
  // context exists / a media element mounted / the phase flipped), retry.
  const tapGateUntilEntered = async () => {
    for (let i = 0; i < 14; i++) {
      // The language gate can mount LATE (after the collage is already
      // up) — re-check every round so a late gate is still dismissed.
      await dismissLanguageGate();
      const c = await evaluate(page, `(() => {
        const el = [...document.querySelectorAll('button')].find(b => /tap to enter/i.test(b.textContent || ''));
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const x = Math.round(r.left + r.width / 2), y = Math.round(r.top + r.height / 2);
        const top = document.elementFromPoint(x, y);
        return { x, y, covered: !!top && top !== el && !el.contains(top) };
      })()`);
      if (!c) { await sleep(800); continue; }
      if (c.covered) info("GATE", "tap point covered by another element", `attempt ${i + 1}`);
      await tap(page, c.x, c.y);
      await sleep(1300);
      const entered = await evaluate(page, `(() => {
        const p = window.__audioProbe;
        return !!((p && p.contexts.length > 0) || document.querySelector('audio') || [...document.querySelectorAll('button')].some(b => /skip/i.test(b.textContent || '')));
      })()`);
      if (entered) return true;
    }
    return false;
  };

  // ---- Leg 1: fresh profile, the real journey -------------------------
  // Wait for the dev server to actually answer before navigating (vite
  // cold-start on this VM varies 4-12s; first-hit route compile adds
  // more — the boot timeline showed the gate in DOM at ~21s worst case).
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(BASE + "/"); if (r.status < 500) break; } catch {}
    await sleep(1000);
  }
  await page.send("Page.navigate", { url: `${BASE}/` });
  await waitFor(`[...document.querySelectorAll('button')].some(b => /tap to enter/i.test(b.textContent || ''))`, 90000, "gate");
  await dismissLanguageGate();
  await sleep(1200);
  await screenshot(page, `${SHOTS}01-gate.png`);
  let r = await report();
  record("C0", "gate: no audio context before any gesture", r.contexts.length === 0 ? "PASS" : "FAIL", JSON.stringify(r.contexts));

  // Real coordinate tap(s) on TAP TO ENTER until begin() provably runs.
  await evaluate(page, RESET_PEAKS);
  const entered = await tapGateUntilEntered();
  if (!entered) throw new Error("gate never entered after 14 taps");
  await sleep(600);
  r = await report();
  const sm = r.contexts[0];
  record("C1", "tap creates SoundManager ctx and it RUNS", sm && sm.state === "running" ? "PASS" : "FAIL", JSON.stringify(r.contexts));
  record("C1b", "prime click PCM reached destination", sm && sm.peak > 0.01 ? "PASS" : "FAIL", `peak=${sm ? sm.peak : "n/a"}`);
  const voice1 = r.media.find((m) => /intro-hell/.test(m.src));
  info("C1c", "voice element after tap", JSON.stringify(voice1 || r.media));

  // Watch the voice play: currentTime must advance, element unpaused.
  await sleep(2500);
  const r2 = await report();
  const voice2 = r2.media.find((m) => /intro-hell/.test(m.src));
  const voiceAdv = voice1 && voice2 ? voice2.ct - voice1.ct : null;
  record("C2", "voice clip is actually playing (currentTime advances)", voice2 && (!voice2.paused || voice2.ended) && (voiceAdv === null || voiceAdv > 0.5 || voice2.ended) ? "PASS" : "FAIL", JSON.stringify(voice2 || r2.media));

  // Ride the whole intro WITHOUT skipping (music starts in reveal phase).
  await waitFor(`!!document.querySelector('canvas')`, 90000, "starmap canvas (done phase)");
  await sleep(1500);
  r = await report();
  await screenshot(page, `${SHOTS}02-starmap.png`);
  const music = r.media.find((m) => /intro-track/.test(m.src));
  info("C3a", "music element at done phase", JSON.stringify(music || r.media));
  await sleep(2500);
  const r3 = await report();
  const music2 = r3.media.find((m) => /intro-track/.test(m.src));
  const musicAdv = music && music2 ? music2.ct - music.ct : null;
  record("C3", "intro music playing at StarMap (element unpaused, time advancing, vol>0)",
    music2 && !music2.paused && music2.vol > 0 && (musicAdv === null || musicAdv > 0.5) ? "PASS" : "FAIL",
    `adv=${musicAdv} ${JSON.stringify(music2 || r3.media)}`);

  // Entrance sound fired from a timer ~600ms after mount: which ctx?
  r = r3;
  record("C4", "audio-core ctx exists after StarMap mount (entrance timer)", r.contexts.length >= 2 ? "PASS" : "FAIL", JSON.stringify(r.contexts));
  const core = r.contexts[1];
  if (core) info("C4b", "audio-core ctx state at mount+4s", `state=${core.state} log=${core.log} peak=${core.peak}`);

  // Tap a world -> playSelect (gesture path on the audio-core ctx).
  const centers = await evaluate(page, `(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas || !canvas.__planets) return null;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const out = {};
    for (const [id, p] of canvas.__planets) out[id] = { x: Math.round(p.x / dpr), y: Math.round(p.y / dpr), r: Math.round(p.r / dpr) };
    return out;
  })()`);
  const pick = centers && Object.entries(centers).find(([, p]) => p.r >= 8);
  if (!pick) throw new Error("no tappable planet found");
  await evaluate(page, RESET_PEAKS);
  await tap(page, pick[1].x, pick[1].y);
  await sleep(900);
  r = await report();
  const core2 = r.contexts[1];
  record("C5", "world tap: audio-core ctx RUNNING", core2 && core2.state === "running" ? "PASS" : "FAIL", JSON.stringify(core2 || r.contexts));
  record("C5b", "world tap: select-sound PCM reached destination", core2 && core2.peak > 0.005 ? "PASS" : "FAIL", `peak=${core2 ? core2.peak : "n/a"}`);
  await screenshot(page, `${SHOTS}03-world-tap.png`);

  // Drag the map -> whoosh.
  await evaluate(page, RESET_PEAKS);
  await drag(page, 200, 420, 110, 420, 14);
  await sleep(700);
  r = await report();
  const core3 = r.contexts[1];
  info("C6", "after drag (whoosh)", `core state=${core3 ? core3.state : "n/a"} peak=${core3 ? core3.peak : "n/a"}`);

  // ---- Leg 1.5: mid-session suspension + the unlock keeper ------------
  // Simulate what Android does to a live session (audio-focus loss,
  // screen off): force BOTH contexts to suspended, then make ONE tap
  // that itself plays no sound — the beta bar (expands the panel; the
  // panel makes no audio calls). Only the keeper's capture-phase
  // pointerdown wake can have resumed them.
  await evaluate(page, `Promise.all(window.__audioProbe._ctxs.map((c) => c.suspend())).then(() => true)`, true);
  await sleep(300);
  r = await report();
  record("C6s", "both contexts forced suspended (the Android interruption)", r.contexts.length >= 2 && r.contexts.every((c) => c.state === "suspended") ? "PASS" : "FAIL", JSON.stringify(r.contexts.map((c) => c.state)));
  const barC = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="beta-signup-show"]');
    if (!el) return null;
    const b = el.getBoundingClientRect();
    return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2) };
  })()`);
  if (!barC) throw new Error("collapsed beta bar not found for keeper leg");
  await tap(page, barC.x, barC.y);
  await sleep(400);
  r = await report();
  record("C6k", "one soundless tap re-runs BOTH contexts (unlock keeper)", r.contexts.length >= 2 && r.contexts.every((c) => c.state === "running") ? "PASS" : "FAIL", JSON.stringify(r.contexts.map((c) => c.state)));
  // Collapse the panel again for a clean map, then prove sound flows.
  await evaluate(page, `(() => { const el = document.querySelector('[data-testid="beta-signup-hide"]'); if (el) el.click(); return true; })()`);
  await sleep(300);

  // ---- Leg 2: inherited mute ------------------------------------------
  await page.send("Page.navigate", { url: `${BASE}/` });
  await evaluate(page, `localStorage.setItem("unbound.muted.v1", "1"); true`);
  await page.send("Page.reload", { ignoreCache: true });
  await waitFor(`[...document.querySelectorAll('button')].some(b => /tap to enter/i.test(b.textContent || ''))`, 90000, "gate (muted leg)");
  // The door must STATE the mute (fix 3): the recovery pill is present.
  await waitFor(`!!document.querySelector('[data-testid="gate-sound-on"]')`, 20000, "gate sound-on pill (muted leg)").catch(() => false);
  const pillThere = await evaluate(page, `!!document.querySelector('[data-testid="gate-sound-on"]')`);
  record("C8", "muted at the door: SOUND IS OFF pill is shown", pillThere ? "PASS" : "FAIL", "");
  await screenshot(page, `${SHOTS}04-gate-muted-pill.png`);
  // Enter WITHOUT the pill: the setting is honored — total silence.
  const entered2 = await tapGateUntilEntered();
  if (!entered2) throw new Error("gate never entered on muted leg");
  await sleep(900);
  r = await report();
  record("C7", "muted profile: tap still creates ctx but destination stays SILENT",
    r.contexts.length >= 1 && r.contexts.every((c) => c.peak < 0.005) ? "PASS" : "FAIL", JSON.stringify(r.contexts));
  info("C7b", "muted leg media (voice ignores mute in code)", JSON.stringify(r.media));
  // Back at the door: tap the pill -> unmuted, pill gone, sound returns.
  await page.send("Page.navigate", { url: `${BASE}/` });
  await waitFor(`!!document.querySelector('[data-testid="gate-sound-on"]')`, 90000, "gate sound-on pill (recovery leg)");
  const pillC = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="gate-sound-on"]');
    const b = el.getBoundingClientRect();
    return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2) };
  })()`);
  await tap(page, pillC.x, pillC.y);
  await sleep(600);
  const recovered = await evaluate(page, `(() => ({
    pill: !!document.querySelector('[data-testid="gate-sound-on"]'),
    ls: (() => { try { return localStorage.getItem("unbound.muted.v1"); } catch { return "?"; } })(),
  }))()`);
  record("C8b", "pill tap unmutes (persisted '0', pill gone)", !recovered.pill && recovered.ls === "0" ? "PASS" : "FAIL", JSON.stringify(recovered));
  const entered3 = await tapGateUntilEntered();
  if (!entered3) throw new Error("gate never entered on recovery leg");
  await sleep(900);
  r = await report();
  const smR = r.contexts[0];
  record("C9", "after pill recovery, entry sounds reach the destination", smR && smR.peak > 0.005 ? "PASS" : "FAIL", `peak=${smR ? smR.peak : "n/a"}`);

  // The vite dev client's HMR websocket cannot cross the lab egress
  // proxy and logs a reconnect error — a dev-harness artifact, not page
  // code. It is filtered BY NAME here and counted separately.
  const realExceptions = exceptions.filter((e) => !/vite|WebSocket closed/i.test(e));
  info("X0b", "vite HMR websocket artifacts filtered", `${exceptions.length - realExceptions.length}`);
  record("X0", "zero JS exceptions across both legs (page code)", realExceptions.length === 0 ? "PASS" : "FAIL", realExceptions.slice(0, 3).join(" | "));
} catch (e) {
  record("DRIVE", "drive completed", "FAIL", String(e && e.message || e));
  console.log(serverLog.slice(-1500));
} finally {
  try { chrome && chrome.proc.kill("SIGKILL"); } catch {}
  try { process.kill(-server.pid, "SIGKILL"); } catch {}
}
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`SOUND-SILENCE SUMMARY: ${results.filter((r) => r.status === "PASS").length} pass, ${fails} fail`);
process.exit(fails > 0 ? 1 : 0);
