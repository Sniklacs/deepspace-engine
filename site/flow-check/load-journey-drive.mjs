// LOAD-JOURNEY DRIVE — after the fix, does the whole road still work
// under the weak-phone throttle? One throttled launch on a founded
// profile: shell stands → the every-login prologue is SKIPPED by its
// own door → the home ground stands → the hero MOVES (W key, the
// keyboard map's own handler) → a movement witness (two frames that
// must differ) + a failed-request inventory for the completeness
// question (did every asset the ground asked for actually land?).
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { CDP, attachPage, evaluate, screenshot, emulate, sleep } from "./lib.mjs";
import { startEgressForwarder } from "./egress-proxy.mjs";

const CHROME = "/home/hatch/.cache/puppeteer/chrome/linux-152.0.7977.75/chrome-linux64/chrome";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-load-stability", import.meta.url).pathname;
const PORT = 4799, CDP_PORT = 9799, BIND = "127.0.0.169";
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const PROFILE = process.env.LOAD_PROFILE || "/home/hatch/workspace/.flow-profile-loadproof";
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world", DEBUG_WORLD: "true" };

const serverProc = spawn("bun", ["flow-check/serve-dist-sw.mjs", String(PORT)], { cwd: SITE_DIR, env: { ...process.env, ...WORLD_ENV, FLOW_CHDIR_SITE: "1", FLOW_SW_BUILD: "loadstab1" }, stdio: ["ignore", "pipe", "pipe"] });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: BIND, FLOW_TLS_PORT: "443" }, stdio: ["ignore", "pipe", "pipe"] });
await sleep(2500);
const fwd = await startEgressForwarder().catch(() => null);
const args = ["--headless=new", "--no-sandbox", `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${PROFILE}`, "--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage", "--disable-gpu", "--no-zygote", `--host-resolver-rules=MAP ${WORLD_HOST} ${BIND}`, "--ignore-certificate-errors"];
if (fwd) args.push(`--proxy-server=http://127.0.0.1:${fwd.port}`, `--proxy-bypass-list=localhost,127.0.0.1,[::1],${WORLD_HOST}`);
args.push("about:blank");
const proc = spawn(CHROME, args, { stdio: ["ignore", "ignore", "pipe"] });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} if (fwd) fwd.close().catch(() => {}); });
let wsUrl = null;
for (let i = 0; i < 90 && !wsUrl; i++) { try { wsUrl = (await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`)).json()).webSocketDebuggerUrl; } catch { await sleep(500); } }
const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");
const reqs = new Map();
const failed = [];
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  const p = msg.params || {};
  if (msg.method === "Network.requestWillBeSent") reqs.set(p.requestId, p.request?.url || "");
  if (msg.method === "Network.loadingFailed") failed.push({ url: (reqs.get(p.requestId) || "").slice(-80), error: p.errorText });
  if (msg.method === "Page.javascriptDialogOpening") page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
});
await page.send("Network.enable");
await emulate(page, { width: 720, height: 1640, dpr: 2.625 });
await page.send("Emulation.setCPUThrottlingRate", { rate: 6 });
await page.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 93_750 });

const waitFor = async (fn, ms, label) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { const v = await fn().catch(() => null); if (v) return v; await sleep(1000); }
  console.log(`[journey] TIMEOUT ${label}`);
  return null;
};
const lines = [];
const verdict = (name, ok, note = "") => { lines.push(`${ok ? "PASS" : "FAIL"} ${name}${note ? " — " + note : ""}`); console.log(lines[lines.length - 1]); };

await page.send("Page.navigate", { url: `${BASE}/play` });
const shell = await waitFor(async () => (await evaluate(page, `!!document.querySelector('[data-testid="bottom-nav"]')`)) || null, 120000, "shell");
verdict("shell stands (throttled launch)", !!shell);

// The every-login prologue: skip it by its own door if it stands.
await sleep(2500);
const skipped = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="door-prologue-skip"]'); if (b) { b.click(); return true; } return false; })()`).catch(() => false);
verdict("prologue skipped by its own door", !!skipped);
await sleep(2000);
// The adjutant's cards stand over the shell after a founding-era login
// (the flow rig's standing lesson): dismiss them by their OWN controls
// — the Meet card's Skip/✕, the Watch card's "I'm good", the
// Appointment card's "Later" — polling, since they mount in sequence.
for (let i = 0; i < 12; i++) {
  const dismissed = await evaluate(page, `(() => {
    const byId = (id) => document.querySelector('[data-testid="' + id + '"]');
    const b = byId('adjutant-meet-skip-text') || byId('adjutant-meet-skip') || byId('adjutant-watch-good') || byId('adjutant-appoint-later');
    if (b) { b.click(); return true; }
    return false;
  })()`).catch(() => false);
  if (!dismissed) break;
  await sleep(1500);
}
// The first-visit teaching cards (adjutant "walking with you", 1/3…)
// stand over the Cradle's doors: walk them off by their own Next, or
// their ✕, until they are gone.
for (let i = 0; i < 8; i++) {
  const advanced = await evaluate(page, `(() => {
    const card = [...document.querySelectorAll('div')].find(x => x.offsetParent && /FIRST VISIT/i.test(x.textContent || '') && /Next|Skip/.test(x.textContent || ''));
    if (!card) return false;
    const next = [...card.querySelectorAll('button')].find(b => /Next/i.test(b.textContent || ''));
    const close = [...card.querySelectorAll('button')].find(b => (b.textContent || '').trim() === '✕' || (b.getAttribute('aria-label') || '') === 'Close');
    const b = close || next;
    if (b) { b.click(); return true; }
    return false;
  })()`).catch(() => false);
  if (!advanced) break;
  await sleep(1200);
}
// Into the ground itself: the Cradle's own door ("Step onto the home
// ground" — seen standing at the foot of the Cradle scene).
const door = await evaluate(page, `(() => {
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x => x.offsetParent && /home ground|step outside|take the field/i.test(x.textContent || ''));
  if (b) { b.click(); return b.textContent.trim().slice(0, 40); }
  return null;
})()`).catch(() => null);
console.log("[journey] ground door:", door);
const ground = await waitFor(async () => (await evaluate(page, `(() => { const c = document.querySelector('canvas'); return c && c.width > 100 ? true : null; })()`)) || null, 90000, "ground canvas");
verdict("home ground canvas stands", !!ground);
await screenshot(page, `${SHOTS}/journey-ground.png`).catch(() => {});

// Move: hold W (the keyboard map's forward) and compare frames.
const shotA = await screenshot(page, `${SHOTS}/journey-move-a.png`).catch(() => "");
await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "w", code: "KeyW", windowsVirtualKeyCode: 87 }).catch(() => {});
await sleep(2200);
await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "w", code: "KeyW", windowsVirtualKeyCode: 87 }).catch(() => {});
const shotB = await screenshot(page, `${SHOTS}/journey-move-b.png`).catch(() => "");
const differ = shotA && shotB && createHash("sha256").update(shotA).digest("hex") !== createHash("sha256").update(shotB).digest("hex");
verdict("hero/ground moves under W (frame witness)", !!differ);
const realFails = failed.filter((f) => !/prologue-narration/.test(f.url));
verdict("no failed asset requests on the road in", realFails.length === 0, realFails.slice(0, 4).map((f) => `${f.error} ${f.url}`).join("; "));
console.log("JOURNEY " + (lines.every((l) => l.startsWith("PASS")) ? "ALL-PASS" : "HAS-FAIL"));
process.exit(0);
