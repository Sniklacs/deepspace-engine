// LOAD-STABILITY DRIVE — why does a weak phone get kicked out of the
// game ~10 times while loading before it stabilizes? (Hans, Nov 21 22:42,
// moto g play 2026: 720×1640, DPR ~2.6, Classic engine.)
//
// This drive does NOT grade game journeys. It grades LAUNCHES. Each
// attempt is one cold-ish launch of /play in a persistent profile (the
// phone keeps its caches, its SW and its session between launches —
// that persistence is the phenomenon under study), under a throttled
// weak-phone profile, watched until the game shell STANDS and HOLDS,
// the renderer dies, or the attempt times out.
//
// Modes (LOAD_MODE):
//   found    — unthrottled journey 0: sign up, found, in game. Writes
//              the account to /tmp/loadstab-account.json. Run once per
//              fresh profile.
//   campaign — LOAD_ATTEMPTS throttled launches against the LOCAL dist
//              build served by serve-dist-sw.mjs (the REAL service
//              worker, stamped FLOW_SW_BUILD) behind the TLS front.
//   live     — the same campaign against LOAD_LIVE_BASE (a real
//              deployment) via the egress forwarder. No account leg:
//              launches are measured to the auth surface / shell only.
//
// Throttle knobs: LOAD_CPU (rate, default 6), LOAD_DL / LOAD_UP
// (bytes/s, defaults 200000 / 93750 ≈ 1.6 Mbps down on a poor link),
// LOAD_RTT (ms, default 150), LOAD_TIMEOUT (ms per attempt, 150000),
// LOAD_MEMCAP (e.g. "1200M" — wraps Chrome in a systemd-run scope with
// MemoryMax so the box's 6 GB cannot hide a phone-class memory kill).
//
// Verdicts per attempt: STABLE (shell stood + held 8 s), STABLE-AUTH
// (a login form interrupted; re-login was needed first), CRASHED
// (renderer died), LOOP (≥4 main-frame navigations), TIMEOUT.
import { spawn } from "node:child_process";
import { mkdir, rm, writeFile, readFile } from "node:fs/promises";
import { CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";
import { startEgressForwarder } from "./egress-proxy.mjs";

const CHROME = "/home/hatch/.cache/puppeteer/chrome/linux-152.0.7977.75/chrome-linux64/chrome";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-load-stability", import.meta.url).pathname;
const PORT = 4799;
const CDP_PORT = 9799;
const BIND = "127.0.0.169";
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const MODE = process.env.LOAD_MODE || "campaign";
const LIVE = MODE === "live";
const BASE = LIVE ? (process.env.LOAD_LIVE_BASE || "https://theunboundgame.com") : `https://${WORLD_HOST}`;
const PROFILE = process.env.LOAD_PROFILE || "/home/hatch/workspace/.flow-profile-loadstab";
const CPU = Number(process.env.LOAD_CPU || 6);
const DL = Number(process.env.LOAD_DL || 200_000);
const UP = Number(process.env.LOAD_UP || 93_750);
const RTT = Number(process.env.LOAD_RTT || 150);
const ATTEMPTS = Number(process.env.LOAD_ATTEMPTS || 12);
const TIMEOUT_MS = Number(process.env.LOAD_TIMEOUT || 150_000);
const MEMCAP = process.env.LOAD_MEMCAP || "";
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };

await mkdir(SHOTS, { recursive: true });

// ---------- servers (local modes) ----------
let serverProc = null, tlsProc = null;
if (!LIVE) {
  serverProc = spawn("bun", ["flow-check/serve-dist-sw.mjs", String(PORT)], {
    cwd: SITE_DIR,
    env: { ...process.env, ...WORLD_ENV, FLOW_CHDIR_SITE: "1", FLOW_SW_BUILD: process.env.FLOW_SW_BUILD || "loadstab1" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  serverProc.stderr.on("data", (d) => process.stderr.write(d));
  let up = false;
  for (let i = 0; i < 60 && !up; i++) {
    try { const r = await fetch(`http://127.0.0.1:${PORT}/api/health`); up = r.ok; } catch { await sleep(500); }
  }
  if (!up) { console.error("[load] dist server never came up"); process.exit(2); }
  tlsProc = spawn("node", ["flow-check/tls-front.mjs"], {
    cwd: SITE_DIR,
    env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: BIND, FLOW_TLS_PORT: "443" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  tlsProc.stderr.on("data", (d) => process.stderr.write(d));
  // The world host only resolves inside Chrome (resolver rules); probe
  // the front's socket directly.
  const net = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 60 && !frontUp; i++) {
    frontUp = await new Promise((res) => { const s = net.connect(443, BIND, () => { s.end(); res(true); }); s.on("error", () => res(false)); });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[load] TLS front never came up"); process.exit(2); }
  console.log(`[load] local build up: dist :${PORT}, TLS front ${BIND}:443 → ${WORLD_HOST}, SW build ${process.env.FLOW_SW_BUILD || "loadstab1"}`);
}

// ---------- chrome ----------
async function launchLoadChrome() {
  try {
    const squat = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`, { signal: AbortSignal.timeout(800) });
    if (squat.ok) throw new Error(`CDP port ${CDP_PORT} already answers — orphaned Chrome squatting; refusing to steer it`);
  } catch (e) { if (/already answers/.test(e.message)) throw e; }
  const fwd = await startEgressForwarder().catch(() => null);
  const bypass = ["localhost", "127.0.0.1", "[::1]"];
  const args = [
    "--headless=new", "--no-sandbox", `--remote-debugging-port=${CDP_PORT}`,
    `--user-data-dir=${PROFILE}`, "--no-first-run", "--no-default-browser-check",
    "--disable-dev-shm-usage", "--disable-gpu", "--no-zygote", "--window-size=420,900",
  ];
  if (!LIVE) {
    bypass.push(WORLD_HOST);
    args.push(`--host-resolver-rules=MAP ${WORLD_HOST} ${BIND}`, "--ignore-certificate-errors");
  }
  if (fwd) args.push(`--proxy-server=http://127.0.0.1:${fwd.port}`, `--proxy-bypass-list=${bypass.join(",")}`);
  args.push("about:blank");
  let proc;
  if (MEMCAP) {
    proc = spawn("systemd-run", ["--scope", "--quiet", "-p", `MemoryMax=${MEMCAP}`, "-p", "MemorySwapMax=0", "--", CHROME, ...args], { stdio: ["ignore", "ignore", "pipe"] });
    console.log(`[load] chrome under systemd-run scope, MemoryMax=${MEMCAP}`);
  } else {
    proc = spawn(CHROME, args, { stdio: ["ignore", "ignore", "pipe"] });
  }
  if (fwd) proc.once("exit", () => { fwd.close().catch(() => {}); });
  let wsUrl = null;
  for (let i = 0; i < 120 && !wsUrl; i++) {
    try { const r = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`); wsUrl = (await r.json()).webSocketDebuggerUrl; } catch { await sleep(500); }
  }
  if (!wsUrl) throw new Error("chrome devtools did not come up");
  await sleep(750);
  return { proc, wsUrl };
}

const { proc, wsUrl } = await launchLoadChrome();
const browser = await CDP.connect(wsUrl);
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc?.kill("SIGKILL"); } catch {} try { tlsProc?.kill("SIGKILL"); } catch {} });

// ---------- shared helpers ----------
const bodyText = (page) => evaluate(page, `document.body ? document.body.innerText : ""`);
const findBtn = (page, re, exact = false) => evaluate(page, `(() => {
  const re = ${exact ? JSON.stringify(String(re)) : re}; const exact = ${exact ? "true" : "false"};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (exact ? x.textContent.trim() === re : re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 60) };
})()`);
const setInput = (page, selector, value) => evaluate(page, `(() => {
  const inp = ${selector};
  if (!inp) return false;
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(value)});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(900);
  }
  console.log(`[load] waitFor TIMEOUT: ${label}`);
  return null;
}

// ---------- MODE: found (journey 0, unthrottled) ----------
if (MODE === "found") {
  const page = await attachPage(browser);
  await emulate(page, { width: 720, height: 1640, dpr: 2.625 });
  const exceptions = [];
  browser.on((msg) => {
    if (msg.sessionId !== page.sessionId) return;
    if (msg.method === "Runtime.exceptionThrown") {
      const d = msg.params.exceptionDetails;
      exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200));
    }
    if (msg.method === "Page.javascriptDialogOpening") page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  });
  const inGame = async () => (await evaluate(page, `!!document.querySelector('[data-testid="bottom-nav"]')`).catch(() => false));
  await page.send("Page.navigate", { url: `${BASE}/play` });
  const ready = await waitFor(async () => {
    const t = await bodyText(page).catch(() => "");
    return /Create an account|Log in|Choose your language/i.test(t) ? t : null;
  }, 180000, "first surface");
  if (!ready) { console.log("FOUND-FAIL: page never rendered a known surface"); process.exit(1); }
  const ACCOUNT = "LoadCrew" + String(Date.now()).slice(-6);
  const PASSWORD = "Fl0w!CrewPass";
  let t = await bodyText(page);
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(page, /continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
    let stuck = false;
    for (let a = 0; a < 6 && !stuck; a++) {
      await setInput(page, `[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
      await setInput(page, `[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PASSWORD);
      await sleep(1200);
      stuck = await evaluate(page, `(() => { const name = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const pw = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!name && name.value === ${JSON.stringify(ACCOUNT)} && !!pw && pw.value.length >= 4; })()`).catch(() => false);
    }
    if (!stuck) { console.log("FOUND-FAIL: sign-up inputs never stuck"); process.exit(1); }
    const b = await findBtn(page, /Create Account/i);
    if (!b) { console.log("FOUND-FAIL: no Create Account button"); process.exit(1); }
    await tap(page, b.x, b.y);
    await sleep(5000);
  }
  t = await bodyText(page);
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(page, /English/i);
    if (en) { await tap(page, en.x, en.y); await sleep(600); }
    const cont = await findBtn(page, /Continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(3000); }
  }
  const planetPts = () => evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c || !c.__planets) return null; const r = c.getBoundingClientRect(); const dpr = c.width / r.width; return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr })); })()`);
  for (let attempt = 0; attempt < 2; attempt++) {
    let pts = await planetPts().catch(() => null);
    if (pts && pts.length) {
      const geo = await evaluate(page, `(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
      await drag(page, geo.x + geo.w * 0.5, geo.y + geo.h * 0.5, geo.x + geo.w * 0.28, geo.y + geo.h * 0.53);
      await sleep(1500);
      pts = await planetPts().catch(() => null);
      const pick = (pts || []).find((p) => /dracon/i.test(p.id)) || (pts || [])[0];
      if (pick) {
        await tap(page, pick.x, pick.y);
        await sleep(2800);
        const claim = await findBtn(page, /Claim|Found|Colonize|Settle|Enter/i);
        if (claim) { await tap(page, claim.x, claim.y); await sleep(3000); }
      }
    }
    t = await bodyText(page);
    if (/Found my colony here|Settle on the surveyed ground/i.test(t)) {
      const found = await findBtn(page, /Found my colony here/i);
      if (found) { await tap(page, found.x, found.y); await sleep(5000); }
      t = await bodyText(page);
    }
    if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) {
      for (let i = 0; i < 5; i++) { const got = await findBtn(page, "Got it", true).catch(() => null); if (!got) break; await tap(page, got.x, got.y); await sleep(900); }
      const race = await findBtn(page, /draconian/i);
      if (race) { await tap(page, race.x, race.y); await sleep(1000); }
      await setInput(page, `[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Load Stability Cradle");
      await sleep(500);
      const b = await findBtn(page, "Found The Cradle", true) || await findBtn(page, /Found The Cradle|Begin/i);
      if (b) { await tap(page, b.x, b.y); await sleep(6000); }
    }
    if (await inGame()) break;
    await sleep(4000);
  }
  if (!(await inGame())) { console.log("FOUND-FAIL: never reached the in-game surface"); await screenshot(page, `${SHOTS}/found-fail.png`).catch(() => {}); process.exit(1); }
  const swState = await evaluate(page, `({ controller: !!navigator.serviceWorker?.controller, caches: (await caches.keys()).catch(() => []) })`, true).catch(() => null);
  await writeFile("/tmp/loadstab-account.json", JSON.stringify({ account: ACCOUNT, password: PASSWORD, profile: PROFILE }));
  console.log(`FOUND-OK account=${ACCOUNT} sw=${JSON.stringify(swState)} exceptions=${exceptions.length}`);
  for (const e of exceptions.slice(0, 5)) console.log("  exc:", e);
  process.exit(0);
}

// ---------- MODE: campaign / live ----------
let creds = null;
try { creds = JSON.parse(await readFile("/tmp/loadstab-account.json", "utf8")); } catch {}

async function attachTracked(browser, url = "about:blank") {
  const { targetId } = await browser.send("Target.createTarget", { url });
  const { sessionId } = await browser.send("Target.attachToTarget", { targetId, flatten: true });
  const page = { sessionId, targetId, send: (m, p = {}) => browser.send(m, p, sessionId) };
  await page.send("Page.enable");
  await page.send("Runtime.enable");
  await page.send("DOM.enable");
  return page;
}

async function oneAttempt(browser, idx) {
  const rec = {
    attempt: idx, cls: "TIMEOUT", ms: null, navs: 0, navLog: [], failed: [], logErrors: [],
    exceptions: [], bytes: 0, byType: {}, peakHeapMB: 0, crashed: false, authBounce: false,
    swControlled: null, cacheNames: null, finalText: "", topUrls: [], fromCache: 0, fromSW: 0,
  };
  const page = await attachTracked(browser, "about:blank");
  const reqs = new Map();
  const t0 = Date.now();
  let lastNavAt = t0;
  browser.on((msg) => {
    if (msg.sessionId !== page.sessionId) return;
    const p = msg.params || {};
    if (msg.method === "Page.frameNavigated" && !p.frame?.parentId) {
      rec.navs++; lastNavAt = Date.now();
      rec.navLog.push({ url: (p.frame?.url || "").slice(0, 110), atMs: Date.now() - t0 });
    }
    if (msg.method === "Inspector.targetCrashed") rec.crashed = true;
    if (msg.method === "Runtime.exceptionThrown") {
      const d = p.exceptionDetails;
      rec.exceptions.push((d?.exception?.description || d?.text || "exception").slice(0, 220));
    }
    if (msg.method === "Log.entryAdded" && p.entry?.level === "error") {
      rec.logErrors.push((p.entry.text || "").slice(0, 220));
    }
    if (msg.method === "Network.requestWillBeSent") reqs.set(p.requestId, { url: p.request?.url || "", type: p.type || "?", bytes: 0 });
    if (msg.method === "Network.responseReceived") {
      const r = reqs.get(p.requestId);
      if (r) { if (p.response?.fromDiskCache) rec.fromCache++; if (p.response?.fromServiceWorker) rec.fromSW++; }
    }
    if (msg.method === "Network.loadingFailed") {
      const r = reqs.get(p.requestId) || {};
      rec.failed.push({ url: (r.url || "").slice(-90), type: r.type || "?", error: p.errorText, canceled: !!p.canceled });
    }
    if (msg.method === "Network.loadingFinished") {
      const r = reqs.get(p.requestId) || {};
      rec.bytes += p.encodedDataLength || 0;
      r.bytes = (r.bytes || 0) + (p.encodedDataLength || 0);
      const k = r.type || "?";
      rec.byType[k] = (rec.byType[k] || 0) + (p.encodedDataLength || 0);
    }
    if (msg.method === "Page.javascriptDialogOpening") page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  });
  try {
    await page.send("Network.enable");
    await page.send("Log.enable");
    await page.send("Inspector.enable").catch(() => {});
    await emulate(page, { width: 720, height: 1640, dpr: 2.625 });
    await page.send("Emulation.setCPUThrottlingRate", { rate: CPU });
    await page.send("Network.emulateNetworkConditions", { offline: false, latency: RTT, downloadThroughput: DL, uploadThroughput: UP });
    await page.send("Page.navigate", { url: `${BASE}/play` });
  } catch (e) {
    rec.cls = "LAUNCH-FAIL"; rec.exceptions.push(String(e.message || e).slice(0, 200));
    return rec;
  }
  let stableAt = null, heldUntil = null, loggedIn = false, stoodShell = false;
  while (Date.now() - t0 < TIMEOUT_MS) {
    if (rec.crashed) { rec.cls = "CRASHED"; break; }
    const s = await evaluate(page, `(() => {
      const t = document.body ? document.body.innerText : "";
      let heap = null;
      try { heap = performance.memory ? performance.memory.usedJSHeapSize : null; } catch {}
      return {
        url: location.href, ready: document.readyState,
        shell: !!document.querySelector('[data-testid="bottom-nav"]'),
        authForm: !!document.querySelector('input[type="password"]') && /Create an account|Log in/i.test(t),
        textHead: t.slice(0, 100), heap,
      };
    })()`).catch(() => null);
    if (!s) { // evaluate died — renderer may be gone or mid-navigation
      await sleep(1000);
      if (rec.crashed) { rec.cls = "CRASHED"; break; }
      continue;
    }
    if (s.heap) rec.peakHeapMB = Math.max(rec.peakHeapMB, Math.round(s.heap / 1048576));
    rec.finalText = s.textHead;
    if (s.authForm && creds && !loggedIn && !LIVE) {
      // The session did not resume: a bounce to the auth form. Record it,
      // then do what Hans would do — log back in — and keep measuring.
      rec.authBounce = true;
      loggedIn = true;
      await setInput(page, `[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, creds.account).catch(() => {});
      await setInput(page, `[...document.querySelectorAll('input')].find(i => i.type === 'password')`, creds.password).catch(() => {});
      await sleep(600);
      const b = await findBtn(page, /Log in|Log In|Sign in/i).catch(() => null);
      if (b) await tap(page, b.x, b.y).catch(() => {});
      await sleep(2000);
      continue;
    }
    // LIVE mode has no account: the boot's honest finish line there is
    // the auth surface standing steady (the signed-in shell is the
    // local campaigns' line, and the live in-game leg is NOT REACHED).
    const stood = s.shell || (LIVE && s.authForm);
    if (s.shell) stoodShell = true;
    if (stood && Date.now() - lastNavAt > 6000) {
      if (!stableAt) { stableAt = Date.now(); rec.ms = stableAt - t0; }
      if (Date.now() - stableAt > 8000) { heldUntil = Date.now(); break; }
    } else if (!stood) {
      stableAt = null;
    }
    await sleep(1000);
  }
  if (heldUntil) rec.cls = rec.authBounce ? "STABLE-AUTH" : (!stoodShell && LIVE ? "STABLE-AUTHSURFACE" : (rec.navs >= 4 ? "STABLE-LOOPISH" : "STABLE"));
  else if (rec.cls === "TIMEOUT" && rec.navs >= 4) rec.cls = "LOOP";
  rec.topUrls = [...reqs.values()].filter((r) => r.bytes > 0).sort((a, b) => b.bytes - a.bytes).slice(0, 12)
    .map((r) => ({ kb: Math.round(r.bytes / 1024), type: r.type, url: r.url.slice(-80) }));
  rec.swControlled = await evaluate(page, `!!navigator.serviceWorker?.controller`).catch(() => null);
  rec.cacheNames = await evaluate(page, `(async () => { try { return await caches.keys(); } catch { return null; } })()`, true).catch(() => null);
  try { await screenshot(page, `${SHOTS}/attempt-${String(idx).padStart(2, "0")}-${rec.cls}.png`); } catch {}
  await browser.send("Target.closeTarget", { targetId: page.targetId }).catch(() => {});
  return rec;
}

const results = [];
for (let i = 1; i <= ATTEMPTS; i++) {
  const rec = await oneAttempt(browser, i);
  results.push(rec);
  console.log(`attempt ${i}: ${rec.cls} ms=${rec.ms ?? "-"} navs=${rec.navs} bytes=${(rec.bytes / 1048576).toFixed(2)}MB heap=${rec.peakHeapMB}MB failed=${rec.failed.length} exc=${rec.exceptions.length} auth=${rec.authBounce} diskCache=${rec.fromCache} swServed=${rec.fromSW}`);
  for (const u of rec.topUrls.slice(0, 5)) console.log(`    ${u.kb}KB ${u.type} ${u.url}`);
  for (const f of rec.failed.slice(0, 4)) console.log(`    FAILED ${f.type} ${f.error} ${f.url}`);
  for (const e of rec.exceptions.slice(0, 3)) console.log(`    EXC ${e}`);
  for (const e of rec.logErrors.slice(0, 3)) console.log(`    LOG ${e}`);
  await sleep(1200);
}
const firstStable = results.findIndex((r) => r.cls.startsWith("STABLE"));
console.log(`\n=== CAMPAIGN mode=${MODE} cpu=${CPU}x dl=${DL} rtt=${RTT} memcap=${MEMCAP || "none"} attempts=${results.length} loadsToStable=${firstStable === -1 ? "NEVER" : firstStable + 1} ===`);
await writeFile(`${SHOTS}/campaign-${MODE}-${Date.now()}.json`, JSON.stringify(results, null, 2));
process.exit(0);
