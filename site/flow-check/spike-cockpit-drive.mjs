// ============================================================================
// 3D SPIKE — GLASS PROOF (Nov 22 2026, 3d-spike crew).
//   bun flow-check/spike-cockpit-drive.mjs
// Serves the local dist build and opens /spike-cockpit?on=1 at moto-class
// glass (720x1640, DPR 2.6) in TWO sessions, because this VM's headless
// compositor cannot both run an unthrottled WebGL loop and spare a
// surface for screenshots (proven by probe, /tmp/raf-probe.html):
//   SESSION A (--disable-gpu, the house lib's own mode): the compositor
//     ticks at ~8.7 Hz — slow, but capturable. Parked + hands-on proof
//     (throttle moves her, the wheel bends her, FIRE shoots) + shots.
//   SESSION B (--use-angle=swiftshader, frame-rate limit off): the same
//     SwiftShader renderer with a live GPU process — the loop runs at
//     the page's own paced cadence (~60 Hz gate in the scene). The
//     70-second auto-drive + FPS LEDGER live here; the end visual is the
//     GL canvas read back through the handle, not a CDP capture.
// PASS bar (Hans's pencil): >=30 fps sustained, no context loss, no
// multi-second hitches. Env: FLOW_CDP_PORT=9812, FLOW_PORT=4732,
// SPIKE_BASE=<url> to drive a dev server instead of dist.
// ============================================================================
import { spawn } from "node:child_process";
import { mkdir, rm, writeFile, readFile } from "node:fs/promises";
import { connect } from "node:net";
import { CDP, attachPage, evaluate, screenshot, emulate, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-3d-spike/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4732);
const BASE = process.env.SPIKE_BASE || `http://127.0.0.1:${PORT}`;
const CDP_PORT = Number(process.env.FLOW_CDP_PORT || 9812);
const CHROME = "/home/hatch/.cache/puppeteer/chrome/linux-152.0.7977.75/chrome-linux64/chrome";
const WORLD_ENV = {
  WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians",
  WORLD_TAGLINE: "The Draconian test world.", DEBUG_WORLD: "true",
};
const PROFILE = "/home/hatch/workspace/.flow-profile-3d-spike";
const W = 720, H = 1640, DPR = 2.6;

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[3d-spike] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
function note(name, detail = "") {
  console.log(`[3d-spike] NOTE  ${name}${detail ? " — " + detail : ""}`);
}

await rm(PROFILE, { recursive: true, force: true }).catch(() => {});
await mkdir(SHOTS, { recursive: true });

async function waitPort(port, timeoutMs) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const ok = await new Promise((res) => {
      const s = connect(port, "127.0.0.1");
      s.once("connect", () => { s.end(); res(true); });
      s.once("error", () => res(false));
    });
    if (ok) return true;
    await sleep(400);
  }
  return false;
}

async function launchSpikeChrome(mode) {
  try {
    const squat = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`, { signal: AbortSignal.timeout(800) });
    if (squat.ok) throw new Error(`CDP port ${CDP_PORT} already answers — an orphaned Chrome is squatting; refusing to steer it`);
  } catch (e) {
    if (/already answers/.test(e.message)) throw e;
  }
  const args = [
    "--headless=new",
    "--no-sandbox",
    `--remote-debugging-port=${CDP_PORT}`,
    `--user-data-dir=${PROFILE}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-dev-shm-usage",
    "--no-zygote",
    "--window-size=420,900",
    "--disable-backgrounding-occluded-windows",
    "--disable-renderer-backgrounding",
    "--disable-background-timer-throttling",
    "--run-all-compositor-stages-before-draw",
  ];
  if (mode === "A") {
    args.push("--disable-gpu");
  } else {
    args.push("--use-angle=swiftshader", "--disable-frame-rate-limit", "--disable-gpu-vsync");
  }
  args.push("about:blank");
  const proc = spawn(CHROME, args, { stdio: ["ignore", "ignore", "pipe"] });
  let wsUrl = null;
  for (let i = 0; i < 120; i++) {
    if (proc.exitCode !== null) break;
    try {
      const r = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`);
      wsUrl = (await r.json()).webSocketDebuggerUrl;
      break;
    } catch { await sleep(400); }
  }
  if (!wsUrl) {
    try { proc.kill("SIGKILL"); } catch {}
    throw new Error("spike chrome devtools did not come up");
  }
  return { proc, wsUrl };
}

const useDist = !process.env.SPIKE_BASE;
const serverProc = useDist
  ? spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], {
      cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV },
    })
  : null;
if (serverProc) serverProc.stderr.on("data", (d) => process.stderr.write(d));

const liveProcs = new Set();
process.on("exit", () => {
  for (const p of liveProcs) { try { p.kill("SIGKILL"); } catch {} }
  try { serverProc?.kill("SIGKILL"); } catch {}
});

async function openSpikePage(mode, exceptions) {
  const launched = await launchSpikeChrome(mode);
  liveProcs.add(launched.proc);
  const browser = await CDP.connect(launched.wsUrl);
  let page = null;
  browser.on((msg) => {
    if (msg.method === "Runtime.exceptionThrown" && page && msg.sessionId === page.sessionId) {
      exceptions.push(msg.params?.exceptionDetails?.exception?.description || msg.params?.exceptionDetails?.text || "unknown");
    }
  });
  page = await attachPage(browser);
  await emulate(page, { width: W, height: H, dpr: DPR });
  await page.send("Page.bringToFront").catch(() => {});
  await page.send("Emulation.setFocusEmulationEnabled", { enabled: true }).catch(() => {});
  await page.send("Page.navigate", { url: `${BASE}/spike-cockpit?on=1` });
  // The root shell's first-run LANGUAGE SHEET stands over every route
  // on a fresh profile (the founding crew convicted the same cover).
  // The scene mounts beneath it, but no honest screenshot exists until
  // it is dismissed: English is pre-picked, so Continue is the door.
  for (let i = 0; i < 30; i++) {
    const sheet = await evaluate(page, `/choose your language/i.test(document.body.innerText || '') && !![...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Continue')`).catch(() => false);
    if (!sheet) break;
    await evaluate(page, `[...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Continue')?.click()`).catch(() => {});
    await sleep(900);
  }
  let ready = false;
  for (let i = 0; i < 90 && !ready; i++) {
    ready = await evaluate(page, `!!(window.__spikeCockpit && window.__spikeCockpit.ready)`).catch(() => false);
    if (!ready) await sleep(700);
  }
  return { proc: launched.proc, browser, page, ready };
}

try {
  if (useDist && !(await waitPort(PORT, 30000))) throw new Error("dist server never came up");
  const loadavg = await readFile("/proc/loadavg", "utf8").catch(() => "");
  note("box-load", loadavg.trim());

  // ================= SESSION A — capturable compositor =================
  // This compositor mode ticks slowly for a WebGL page (single-digit
  // fps), so hands-on proof polls for CONDITIONS, not wall-clock sleeps.
  const exceptionsA = [];
  const A = await openSpikePage("A", exceptionsA);
  check("A:scene-ready", A.ready);
  if (!A.ready) throw new Error("session A scene never became ready");
  const aStats = () => evaluate(A.page, `window.__spikeCockpit.stats()`);
  const aWait = async (fn, timeoutMs, label) => {
    const t0 = Date.now();
    while (Date.now() - t0 < timeoutMs) {
      const v = await fn().catch(() => null);
      if (v) return v;
      await sleep(900);
    }
    console.log(`[3d-spike] waitFor TIMEOUT: ${label}`);
    return null;
  };
  const s0 = await evaluate(A.page, `window.__spikeCockpit.stats()`);
  note("renderer", s0.rendererString);
  note("geometry", `css ${W}x${H} @dpr ${DPR} -> backing ${s0.backingWidth}x${s0.backingHeight} = ${(s0.backingPixels / 1e6).toFixed(2)}M px, ratio ${s0.pixelRatio.toFixed(2)}`);
  check("pixel-cap", s0.backingPixels <= 1_450_000, `${(s0.backingPixels / 1e6).toFixed(2)}M backing px`);
  check("draw-calls-sane", s0.drawCalls > 0 && s0.drawCalls <= 90, `${s0.drawCalls} calls, ${(s0.triangles / 1000).toFixed(1)}k tris`);
  await screenshot(A.page, `${SHOTS}01-parked.png`);

  await evaluate(A.page, `window.__spikeCockpit.setThrottle(0.75)`);
  const s1 = await aWait(async () => {
    const s = await aStats();
    return s.drive.speedKph > 25 ? s : null;
  }, 45000, "throttle builds speed");
  check("throttle-moves-her", !!s1, s1 ? `${s1.drive.speedKph.toFixed(0)} kph at 0.75 throttle` : "never passed 25 kph in 45 s");
  const odoBefore = s1 ? s1.drive.odometerM : 0;
  await evaluate(A.page, `window.__spikeCockpit.setWheel(1.15)`);
  const s2 = await aWait(async () => {
    const s = await aStats();
    return s.drive.odometerM > odoBefore + 25 ? s : null;
  }, 45000, "wheel on, odometer climbs");
  check("wheel-bends-her", !!s2 && Math.abs(s2.drive.wheelRad - 1.15) < 0.01,
    s2 ? `wheel ${s2.drive.wheelRad.toFixed(2)} rad, odometer ${s2.drive.odometerM.toFixed(0)} m` : "odometer never climbed 25 m with the wheel over");
  const shotsBefore = s2 ? s2.drive.shots : 0;
  await evaluate(A.page, `window.__spikeCockpit.pressFire()`);
  await sleep(2500);
  await evaluate(A.page, `window.__spikeCockpit.releaseFire()`);
  const s3 = await aStats();
  check("fire-shoots", s3.drive.shots > shotsBefore, `${s3.drive.shots - shotsBefore} rounds in a 2.5 s hold`);
  await evaluate(A.page, `window.__spikeCockpit.setThrottle(0); window.__spikeCockpit.setWheel(0)`);
  await screenshot(A.page, `${SHOTS}02-hands-on.png`);
  check("A:zero-page-exceptions", exceptionsA.length === 0, exceptionsA.slice(0, 2).join(" | "));
  try { A.proc.kill("SIGKILL"); } catch {}
  liveProcs.delete(A.proc);
  await sleep(1500);

  // ================= SESSION B — the ledger drive ======================
  const exceptionsB = [];
  const B = await openSpikePage("B", exceptionsB);
  check("B:scene-ready", B.ready);
  if (!B.ready) throw new Error("session B scene never became ready");
  await evaluate(B.page, `window.__spikeResult = null; window.__spikeCockpit.autoDrive(70).then(s => { window.__spikeResult = s; });`);
  let result = null;
  const driveT0 = Date.now();
  while (Date.now() - driveT0 < 110000) {
    await sleep(5000);
    const s = await evaluate(B.page, `window.__spikeCockpit.stats()`).catch(() => null);
    if (s) note("mid-drive", `fps ${s.ledger.fpsAvg.toFixed(1)} p95 ${s.ledger.frameP95Ms.toFixed(1)}ms work ${s.work.updateAvgMs.toFixed(1)}+${s.work.renderAvgMs.toFixed(1)}ms speed ${s.drive.speedKph.toFixed(0)}kph odo ${s.drive.odometerM.toFixed(0)}m hits ${s.drive.hits}/${s.drive.shots}`);
    result = await evaluate(B.page, `window.__spikeResult`).catch(() => null);
    if (result) break;
  }
  check("ledger-drive-completed", !!result, result ? `${result.ledger.seconds.toFixed(1)} s, ${result.ledger.frames} frames` : "no result");
  if (result) {
    const L = result.ledger;
    console.log(`[3d-spike] LEDGER  fpsAvg ${L.fpsAvg.toFixed(2)}  frameP50 ${L.frameP50Ms.toFixed(2)}ms  frameP95 ${L.frameP95Ms.toFixed(2)}ms  frameMax ${L.frameMaxMs.toFixed(0)}ms  hitches>250ms ${L.hitchesOver250Ms}  hitches>1000ms ${L.hitchesOver1000Ms}  contextLosses ${L.contextLosses}`);
    console.log(`[3d-spike] DRIVE   odometer ${result.drive.odometerM.toFixed(0)} m  shots ${result.drive.shots}  hits ${result.drive.hits}  drawCalls ${result.drawCalls}  tris ${(result.triangles / 1000).toFixed(1)}k`);
    console.log(`[3d-spike] WORK    update avg ${result.work.updateAvgMs.toFixed(2)}ms  render avg ${result.work.renderAvgMs.toFixed(2)}ms  work p95 ${result.work.workP95Ms.toFixed(2)}ms  (${result.work.samples} samples)`);
    check("fps-bar-30", L.fpsAvg >= 30, `${L.fpsAvg.toFixed(1)} fps sustained`);
    check("no-context-loss", L.contextLosses === 0, `${L.contextLosses} losses`);
    check("no-multi-second-hitch", L.hitchesOver1000Ms === 0, `${L.hitchesOver1000Ms} over 1 s, worst frame ${L.frameMaxMs.toFixed(0)}ms`);
    check("she-drove", result.drive.odometerM > 500, `${result.drive.odometerM.toFixed(0)} m in 70 s`);
    check("gun-loop-closes", result.drive.shots > 30 && result.drive.hits >= 1, `${result.drive.hits} hits from ${result.drive.shots} rounds`);
    let dataUrl = null;
    for (let i = 0; i < 3 && !dataUrl; i++) {
      dataUrl = await evaluate(B.page, `window.__spikeCockpit.snapshot()`).catch(() => null);
      if (!dataUrl) await sleep(2000);
    }
    if (dataUrl) await writeFile(`${SHOTS}03-end-gl.png`, Buffer.from(dataUrl.split(",")[1], "base64"));
    note("end-visual", dataUrl ? "GL canvas readback saved as 03-end-gl.png" : "snapshot failed after 3 tries");
  }
  check("B:zero-page-exceptions", exceptionsB.length === 0, exceptionsB.slice(0, 2).join(" | "));
  try { B.proc.kill("SIGKILL"); } catch {}
  liveProcs.delete(B.proc);
} catch (e) {
  console.error("[3d-spike] DRIVE ERROR:", e.message);
} finally {
  const failed = results.filter((r) => !r.ok).length;
  console.log(`[3d-spike] DONE  ${results.length - failed}/${results.length} checks passed`);
  for (const p of liveProcs) { try { p.kill("SIGKILL"); } catch {} }
  try { serverProc?.kill("SIGKILL"); } catch {}
  process.exit(0);
}
