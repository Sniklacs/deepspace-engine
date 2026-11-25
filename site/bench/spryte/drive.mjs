// drive.mjs — CDP driver for the spryte bench. Patterned on
// site/flow-check/lib.mjs (own port, own profile, zombie guard), but
// launches Chrome with SwiftShader WebGL enabled (the flow rig's
// --disable-gpu would kill the very thing being measured) and with
// autoplay allowed (the sound pass needs a running AudioContext).
//
// Runs parity → sound → perf (perf last: longest; earlier results are
// already on disk if the box dies). Perf measurement runs under CDP
// CPU throttling rate 4 (moto-g-play-2026 class); pre-roll runs at
// rate 1 — the driver follows the page's status string.

import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { CDP, attachPage, evaluate } from "../../flow-check/lib.mjs";

const CHROME = "/home/hatch/.cache/puppeteer/chrome/linux-152.0.7977.75/chrome-linux64/chrome";
const PORT = 9671;
const BASE = "http://127.0.0.1:8931/bench/spryte/index.html";
const MODES = process.argv[2] ? process.argv[2].split(",") : ["parity", "sound", "perf"];
const TIMEOUTS = { parity: 240_000, sound: 300_000, perf: 1_200_000 };

async function launchChrome() {
  try {
    const squat = await fetch(`http://127.0.0.1:${PORT}/json/version`, { signal: AbortSignal.timeout(800) });
    if (squat.ok) throw new Error(`CDP port ${PORT} already answers — orphaned Chrome squatting; refusing to steer it`);
  } catch (e) {
    if (/already answers/.test(e.message)) throw e;
  }
  const args = [
    "--headless=new",
    "--no-sandbox",
    `--remote-debugging-port=${PORT}`,
    "--user-data-dir=/tmp/spryte-bench-profile",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-dev-shm-usage",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--autoplay-policy=no-user-gesture-required",
    "--window-size=780,920",
    "about:blank",
  ];
  const proc = spawn(CHROME, args, { stdio: ["ignore", "ignore", "pipe"] });
  let wsUrl = null;
  for (let i = 0; i < 120; i++) {
    if (proc.exitCode !== null) break;
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      const j = await r.json();
      wsUrl = j.webSocketDebuggerUrl;
      break;
    } catch { await sleep(500); }
  }
  if (!wsUrl) throw new Error(`chrome did not come up (exitCode ${proc.exitCode})`);
  await sleep(750);
  if (proc.exitCode !== null) throw new Error(`chrome died during startup (exitCode ${proc.exitCode})`);
  return { proc, wsUrl };
}

async function runMode(page, mode) {
  const timeout = TIMEOUTS[mode] ?? 300_000;
  const extra = process.argv[3] ? `&${process.argv[3]}` : "";
  await page.send("Page.navigate", { url: `${BASE}?mode=${mode}${extra}` });
  let throttle = 1;
  const t0 = Date.now();
  let lastStatus = "";
  while (Date.now() - t0 < timeout) {
    await sleep(2000);
    const b = await evaluate(page, "window.__bench ? { status: window.__bench.status, done: window.__bench.done, error: window.__bench.error } : null").catch(() => null);
    if (!b) continue;
    if (b.status !== lastStatus) { console.log(`[drive] ${mode}: ${b.status}`); lastStatus = b.status; }
    if (mode === "perf") {
      const want = b.status.startsWith("measuring") ? 4 : 1;
      if (want !== throttle) {
        throttle = want;
        await page.send("Emulation.setCPUThrottlingRate", { rate: want }).catch(() => {});
        if (want === 4) await evaluate(page, "window.__throttle = 4").catch(() => {});
        console.log(`[drive] cpu throttle → ${want}x`);
      }
    }
    if (b.error) throw new Error(`page error in ${mode}: ${b.error}`);
    if (b.done) {
      const results = await evaluate(page, "JSON.stringify(window.__bench.results)");
      return JSON.parse(results);
    }
  }
  throw new Error(`timeout in mode ${mode} after ${timeout}ms (last status: ${lastStatus})`);
}

const server = spawn("bun", ["serve.ts"], { cwd: import.meta.dir, stdio: ["ignore", "pipe", "pipe"] });
server.stdout.on("data", (d) => process.stdout.write(`[serve] ${d}`));
server.stderr.on("data", (d) => process.stderr.write(`[serve] ${d}`));
let chrome;
try {
  for (let i = 0; i < 40; i++) {
    try { const r = await fetch(`${BASE}`); if (r.ok) break; } catch { /* not up yet */ }
    await sleep(500);
  }
  chrome = await launchChrome();
  const browser = await CDP.connect(chrome.wsUrl);
  const page = await attachPage(browser, "about:blank");
  await page.send("Emulation.setCPUThrottlingRate", { rate: 1 }).catch(() => {});
  for (const mode of MODES) {
    const results = await runMode(page, mode);
    console.log(`[drive] ${mode} DONE:`, JSON.stringify(results).slice(0, 600));
  }
  console.log("[drive] ALL MODES DONE");
} finally {
  if (chrome) chrome.proc.kill("SIGKILL");
  server.kill("SIGKILL");
}
