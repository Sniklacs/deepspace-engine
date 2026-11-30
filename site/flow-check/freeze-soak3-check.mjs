// TARGETED CHECK — WORLD PAGE IDLE FREEZE (owner Oct 24 2026 ~10:27 EDT:
// "I'm still getting the freeze up on the world page — I was just sitting
// there and it just froze up"). SOAK, not a journey: found a fresh account,
// land on the World page (the globe), and SIT IDLE while instruments watch
// the main thread:
//   · rAF heartbeat (installed before load) — if frames stop while the tab
//     is visible, the render loop / main thread is stuck.
//   · 1s timer heartbeat — timers share the main thread; if BOTH stop, the
//     thread is hard-locked in JS (an infinite loop), not merely slow.
//   · PerformanceObserver 'longtask' — every >50ms block, with durations,
//     so a recurring per-poll block shows its cadence.
//   · window error / unhandledrejection capture + CDP exceptionThrown —
//     an exception thrown inside the 4s poll would surface here.
//   · evaluate round-trip latency per sample — a CDP eval that times out
//     while heartbeats are flat is the hard-lock signature.
// Phases: A = idle, nothing selected (6 min). B = a site sheet open, idle
// (6 min). C = AGED state (expedition out + study running seeded in the
// save), reload, idle on World (4 min) — the poll diff walks in-flight
// records every 4s there.
// Screenshots at phase boundaries: an animated globe's PNG bytes differ
// every capture; byte-identical frames across minutes = rendering frozen.
// Run: cd site && bun flow-check/freeze-soak2-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4545);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-freeze3";
const W = 390, H = 844;
const PHASE_A_MS = Number(process.env.SOAK_A_MIN || 6) * 60_000;
const PHASE_B_MS = Number(process.env.SOAK_B_MIN || 4) * 60_000;
const PHASE_C_MS = 0;
const SAMPLE_MS = 15_000;

const exceptions = [];
const exceptionTally = new Map();
const consoleTally = new Map();
const consoleSamples = [];
let page;

const bodyText = () => evaluate(page, `document.body.innerText`);
const findBtn = (re, exact = false) => evaluate(page, `(() => {
  const re = ${exact ? JSON.stringify(String(re)) : re}; const exact = ${exact ? "true" : "false"};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (exact ? x.textContent.trim() === re : re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: b.textContent.trim().slice(0, 60), disabled: !!b.disabled };
})()`);
const setInput = (selector, value) => evaluate(page, `(() => {
  const inp = ${selector};
  if (!inp) return false;
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(value)});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);
async function waitReady(ms = 150000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const t = await bodyText().catch(() => "");
    if (t.length > 120 && /Create an account|Found a Colony|Choose Your Legend|FOUNDING|Cradle|Colony|World/i.test(t)) return true;
    await sleep(1500);
  }
  return false;
}
const inGame = async () => !!(await findBtn("World", true).catch(() => null));
const dismissCard = async () => {
  for (let i = 0; i < 6; i++) {
    const t = await bodyText().catch(() => "");
    if (!/FIRST VISIT/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const card = [...document.querySelectorAll('div')].find(d => /FIRST VISIT/i.test(d.textContent || '') && d.querySelector('button') && d.getBoundingClientRect().width > 200);
      if (!card) return null;
      const b = [...card.querySelectorAll('button')].find(y => y.textContent.trim() === '✕');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(1000);
  }
};
const dismissDebrief = async () => {
  for (let i = 0; i < 4; i++) {
    const t = await bodyText().catch(() => "");
    if (!/THE DAILY DEBRIEF/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const head = [...document.querySelectorAll('div, h1, h2, h3')].find(d => /THE DAILY DEBRIEF/i.test(d.textContent || '') && d.getBoundingClientRect().width > 200);
      let box = head;
      while (box && ![...box.querySelectorAll('button')].some(y => y.textContent.trim() === '✕')) box = box.parentElement;
      if (!box) return null;
      const b = [...box.querySelectorAll('button')].find(y => y.textContent.trim() === '✕');
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(1200);
  }
};

// ---------- boot (house pattern) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
{
  const { connect } = await import("node:net");
  const held = () => new Promise((resolve) => {
    const s = connect(443, "127.0.0.1");
    s.once("connect", () => { s.destroy(); resolve(true); });
    s.once("error", () => resolve(false));
  });
  const t0 = Date.now();
  while ((await held()) && Date.now() - t0 < 15 * 60 * 1000) {
    console.log("[fz3] port 443 is held by another probe run — waiting for it to free…");
    await sleep(20000);
  }
  if (await held()) { console.error("[fz3] port 443 never freed"); process.exit(2); }
}
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[fz3] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[fz3] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[fz3] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
const CHROME_PID = proc.pid;
const chromeRssMb = () => {
  try {
    const out = execFileSync("bash", ["-c", `ps -eo pid,ppid,rss --no-headers | awk -v root=${CHROME_PID} '{rss[$1]=$3; ppid[$1]=$2} END {sum=0; for (p in rss) {q=p; seen=0; while (q && !seen) {if (q==root) {sum+=rss[p]; seen=1} q=ppid[q]}} print sum}'`], { encoding: "utf-8" });
    return Math.round(Number(out.trim()) / 1024);
  } catch { return -1; }
};
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await page.send("Runtime.enable").catch(() => {});
await emulate(page, { width: W, height: H, dpr: 2 });
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    const desc = (d.exception?.description || d.text || "exception").slice(0, 300);
    exceptions.push(desc);
    const key = desc.split("\n")[0].slice(0, 120);
    exceptionTally.set(key, (exceptionTally.get(key) || 0) + 1);
  }
  if (msg.method === "Runtime.consoleAPICalled") {
    const p = msg.params;
    if (p.type === "error" || p.type === "warning") {
      const text = (p.args || []).map((a) => String(a.value ?? a.description ?? a.type)).join(" ").slice(0, 200);
      const key = `${p.type}: ${text.split("\n")[0].slice(0, 110)}`;
      consoleTally.set(key, (consoleTally.get(key) || 0) + 1);
      if (consoleSamples.length < 12) consoleSamples.push(key);
    }
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    exceptions.push(`NATIVE DIALOG (${msg.params.type}): ${(msg.params.message || "").slice(0, 120)}`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});
await page.send("Page.enable").catch(() => {});
// THE INSTRUMENTS — installed before any page script runs.
await page.send("Page.addScriptToEvaluateOnNewDocument", {
  source: `(() => {
    if (window.__fz) return;
    const hb = { raf: 0, timer: 0, lastRafAt: performance.now() };
    window.__hb = hb;
    const loop = () => { hb.raf++; hb.lastRafAt = performance.now(); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    setInterval(() => { hb.timer++; }, 1000);
    window.__longtasks = [];
    try {
      const po = new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          if (window.__longtasks.length < 2000) window.__longtasks.push({ d: Math.round(e.duration), s: Math.round(e.startTime) });
        }
      });
      po.observe({ type: "longtask", buffered: true });
    } catch (err) { window.__longtasksError = String(err); }
    window.__fetches = [];
    const of = window.fetch.bind(window);
    window.fetch = async (...a) => {
      const t0 = performance.now();
      try {
        const r = await of(...a);
        if (window.__fetches.length < 600) window.__fetches.push({ u: String(a[0] && a[0].url || a[0]).slice(-70), s: r.status, ms: Math.round(performance.now() - t0) });
        return r;
      } catch (e) {
        if (window.__fetches.length < 600) window.__fetches.push({ u: String(a[0] && a[0].url || a[0]).slice(-70), s: -1, ms: Math.round(performance.now() - t0) });
        throw e;
      }
    };
    window.__drift = [];
    let expect = performance.now() + 1000;
    setInterval(() => {
      const now = performance.now();
      const drift = Math.round(now - expect);
      expect = now + 1000;
      if (drift > 150 && window.__drift.length < 300) window.__drift.push({ at: Math.round(now), drift });
    }, 1000);
    // DRAWIMAGE CENSUS — who blits what, how big, how often. Keyed by the
    // source's descriptor so the storm's composition is named, not guessed.
    window.__draw = { total: 0, px: 0, byKey: {} };
    const proto = CanvasRenderingContext2D.prototype;
    const odi = proto.drawImage;
    proto.drawImage = function (img, ...rest) {
      try {
        const d = window.__draw;
        d.total++;
        const w = img && (img.naturalWidth || img.width) || 0;
        const h = img && (img.naturalHeight || img.height) || 0;
        const dw = typeof rest[2] === "number" ? rest[2] : w;
        const dh = typeof rest[3] === "number" ? rest[3] : h;
        d.px += Math.abs(dw * dh);
        const tag = img && img.src ? "img:" + String(img.src).split("/").pop() : ((img && img.constructor ? img.constructor.name : "?") + ":" + w + "x" + h);
        d.byKey[tag] = (d.byKey[tag] || 0) + 1;
      } catch {}
      return odi.call(this, img, ...rest);
    };
    const opid = proto.putImageData;
    window.__putCount = 0;
    proto.putImageData = function (...a) { window.__putCount++; return opid.apply(this, a); };
    window.__pageErrors = [];
    window.addEventListener("error", (e) => { if (window.__pageErrors.length < 200) window.__pageErrors.push("error: " + String(e.message || e.type).slice(0, 200)); });
    window.addEventListener("unhandledrejection", (e) => { if (window.__pageErrors.length < 200) window.__pageErrors.push("reject: " + String(e.reason && e.reason.message || e.reason).slice(0, 200)); });
  })();`,
});

const ACCOUNT = "FreezeCensus" + String(Date.now()).slice(-6);
const ACCOUNT_ID = ACCOUNT.toLowerCase();
const GOOD_PW = "Freeze!Pass2026x";
const savePath = `${SITE_DIR}data/saves/${ACCOUNT_ID}.json`;
const readSaveWait = async () => {
  for (let i = 0; i < 40; i++) {
    try { return JSON.parse(await readFile(savePath, "utf-8")); }
    catch { await sleep(1500); }
  }
  throw new Error("save file never appeared: " + savePath);
};


// ---------- Founding (house journey, copied from dings-check) ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
if (!firstReady) { console.error("[fz3] page never rendered a known surface"); process.exit(3); }
{
  let t = await bodyText();
  // LAB HARDENING (freeze hunt): on a loaded VM the form hydrates slower
  // than this journey's original fixed sleeps — poll for the button for
  // up to ~90s, re-filling as surfaces settle, accepting either label.
  let b = null;
  for (let attempt = 0; attempt < 30 && !b; attempt++) {
    t = await bodyText();
    if (/Create an account/i.test(t)) {
      const cont = await findBtn(/continue/i).catch(() => null);
      if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
    }
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT).catch(() => false);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, GOOD_PW).catch(() => false);
    await sleep(600);
    b = await findBtn(/Create Account/i).catch(() => null) || await findBtn("Sign Up", true).catch(() => null);
    if (!b) await sleep(2400);
  }
  if (!b) { console.error("[fz3] no Create Account / Sign Up button after polling"); process.exit(3); }
  await tap(page, b.x, b.y);
  await sleep(5000);
  t = await bodyText();
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await tap(page, en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(3000); }
  }
  const planetPts = () => evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c || !c.__planets) return null; const r = c.getBoundingClientRect(); const dpr = c.width / r.width; return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr })); })()`);
  let pts = await planetPts();
  if (pts && pts.length) {
    const geo = await evaluate(page, `(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
    await drag(page, geo.x + geo.w * 0.5, geo.y + geo.h * 0.5, geo.x + geo.w * 0.28, geo.y + geo.h * 0.53);
    await sleep(1500);
    pts = await planetPts();
    const pick = pts.find((p) => /dracon/i.test(p.id)) || pts[0];
    await tap(page, pick.x, pick.y);
    await sleep(2800);
    const claim = await findBtn(/Claim|Found|Colonize|Settle|Enter/i);
    if (claim) { await tap(page, claim.x, claim.y); await sleep(3000); }
  }
  t = await bodyText();
  if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) {
    for (let i = 0; i < 5; i++) { const got = await findBtn("Got it", true).catch(() => null); if (!got) break; await tap(page, got.x, got.y); await sleep(900); }
    const race = await findBtn(/draconian/i);
    if (race) { await tap(page, race.x, race.y); await sleep(1000); }
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Freeze Aged Cradle");
    await sleep(500);
    const fb = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (fb) { await tap(page, fb.x, fb.y); await sleep(6000); }
  }
  if (!(await inGame())) { console.error("[fz3] never reached the in-game surface"); process.exit(3); }
  await dismissDebrief();
  await dismissCard();
  console.log(`[fz3] founded account ${ACCOUNT}; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
}

// ---------- Land on the World page ----------
{
  const w = await findBtn("World", true);
  if (w) { await tap(page, w.x, w.y); await sleep(3500); }
  await dismissDebrief(); await dismissCard();
  const t = await bodyText();
  console.log(`[fz3] on World page; body head: ${t.slice(0, 120).replace(/\n/g, " | ")}`);
}

// ---------- Sampling ----------
const samples = [];
async function sample(phase, tag) {
  const t0 = Date.now();
  let v = null, evalMs = null, evalErr = null;
  try {
    const raced = await Promise.race([
      evaluate(page, `(() => {
        const hb = window.__hb || { raf: -1, timer: -1, lastRafAt: -1 };
        const lt = window.__longtasks || [];
        let ltMax = 0, ltSum = 0;
        for (const e of lt) { ltSum += e.d; if (e.d > ltMax) ltMax = e.d; }
        return {
          raf: hb.raf, timer: hb.timer, rafAgeMs: Math.round(performance.now() - hb.lastRafAt),
          vis: document.visibilityState,
          ltCount: lt.length, ltMax, ltSum,
          ltTail: lt.slice(-6),
          pageErrors: (window.__pageErrors || []).slice(0, 8),
          pageErrorCount: (window.__pageErrors || []).length,
          heap: (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : -1),
          loginScreen: /Create an account/.test(document.body.innerText || ""),
          drawTotal: (window.__draw || {}).total || 0,
          drawPx: Math.round(((window.__draw || {}).px || 0) / 1e6),
          drawTop: Object.entries((window.__draw || {}).byKey || {}).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, n]) => k + "x" + n).join(" "),
          driftMax: (window.__drift || []).reduce((m, d) => Math.max(m, d.drift), 0),
          driftCount: (window.__drift || []).length,
          fetchCount: (window.__fetches || []).length,
          fetchSlow: (window.__fetches || []).filter((f) => f.ms > 1500).length,
          excCount: -1,
        };
      })()`),
      sleep(6000).then(() => { throw new Error("EVAL_TIMEOUT_6S"); }),
    ]);
    v = raced; evalMs = Date.now() - t0;
  } catch (err) { evalErr = String(err.message || err).slice(0, 120); }
  if (v && v.loginScreen) { console.error(`[fz3] CONTAMINATION TRIPWIRE: login screen at ${phase}/${tag} — session signed out mid-soak (frontAlive=${(() => { try { process.kill(tlsProc.pid, 0); return true; } catch { return false; } })()}). Aborting; this run's data is void.`); process.exit(4); }
  const row = { phase, tag, atMin: ((Date.now() - soakStart) / 60000).toFixed(2), evalMs, evalErr, excTotal: exceptions.length, rssMb: chromeRssMb(), frontAlive: (() => { try { process.kill(tlsProc.pid, 0); return true; } catch { return false; } })(), ...(v || {}) };
  samples.push(row);
  console.log(`[sample] ${JSON.stringify(row)}`);
  return row;
}
async function shotHash(name) {
  const p = `${SHOTS}/${name}`;
  await screenshot(page, p);
  const buf = await readFile(p);
  return createHash("sha256").update(buf).digest("hex").slice(0, 12);
}
async function soakPhase(phase, ms) {
  const end = Date.now() + ms;
  let n = 0;
  while (Date.now() < end) {
    await sample(phase, `t+${(++n * SAMPLE_MS) / 1000}s`);
    await sleep(Math.min(SAMPLE_MS, Math.max(0, end - Date.now())));
  }
}

const soakStart = Date.now();

// ---------- AGED SEED — every diff family populated, all in flight ----
console.log(`[fz3] seeding the AGED shape (all families in flight)…`);
{
  const saves = await readSaveWait();
  const st = saves.games[saves.activeGameId];
  const now = Date.now();
  st.expeditions = [
    { id: "exp-aged-1", zoneId: "watchtower-row", label: "Watchtower Row", assignedScientists: 1, suppliesCost: 100, startedAt: now, durationMs: 3_600_000, status: "out", lossPct: 0, protection: 1, pureAtLaunch: false },
    { id: "exp-aged-2", zoneId: "relay-spires", label: "The Relay Spires", assignedScientists: 2, suppliesCost: 200, startedAt: now, durationMs: 3_600_000, status: "out", lossPct: 0, protection: 1, pureAtLaunch: false },
  ];
  st.studies = [{ id: "study-aged-1", kind: "ember", startedAt: now, durationMs: 3_600_000, status: "studying" }];
  st.researchJobs = [{ id: "job-aged-1", techId: "scout-probes", leaderId: "l1", startedAt: now, durationMs: 3_600_000, status: "researching" }];
  st.armoryBuilds = { plasma: { targetTier: 1, startedAt: now, doneAt: now + 3_600_000 } };
  if (st.troops?.home) st.troops.home.musterQueue = [{ id: "m-aged-1", type: "warden", tier: 1, count: 4, startedAt: now, completesAt: now + 3_600_000 }];
  if (st.worldMap) {
    st.worldMap.inflight = [{ id: "probe-aged-1", targetServerId: "watchers", launchedAt: now, returnsAt: now + 3_600_000, status: "inflight" }];
  }
  st.mailbox = [
    { id: "mail-aged-1", subject: "Colony notice", body: "Stores report ready.", category: "update", sentAt: now - 60_000, read: false },
    { id: "mail-aged-2", subject: "Scout office", body: "Charts updated.", category: "update", sentAt: now - 30_000, read: false },
  ];
  st.earnedHeroes = [{ id: "vesper-syllabus" }];
  st.forgeItems = [{ id: "forge-aged-1", name: "Emberbrand", location: "transit" }];
  await writeFile(savePath, JSON.stringify(saves, null, 2));
  await page.send("Page.reload", {});
  await sleep(8000);
  await dismissDebrief(); await dismissCard();
  const w = await findBtn("World", true).catch(() => null);
  if (w) { await tap(page, w.x, w.y); await sleep(3000); }
  await dismissDebrief(); await dismissCard();
  const t = await bodyText();
  console.log(`[fz3] aged state loaded; on World; body head: ${t.slice(0, 100).replace(/\n/g, " | ")}`);
}

console.log(`[fz3] PHASE A2 — idle on World, AGED shape (${PHASE_A_MS / 60000} min)`);
const hashA0 = await shotHash("freeze2-a-start.png");
await sample("A2", "start");
await soakPhase("A2", PHASE_A_MS);
const hashA1 = await shotHash("freeze2-a-end.png");
console.log(`[fz3] phase A2 frame hashes: start=${hashA0} end=${hashA1} identical=${hashA0 === hashA1}`);

console.log(`[fz3] PHASE B2 — burst lands mid-idle (expedition + study rewound), then idle (${PHASE_B_MS / 60000} min)`);
{
  const saves = await readSaveWait();
  const st = saves.games[saves.activeGameId];
  const e1 = (st.expeditions || []).find((e) => e.id === "exp-aged-1");
  if (e1) e1.startedAt = Date.now() - 3_700_000;
  const s1 = (st.studies || []).find((s) => s.id === "study-aged-1");
  if (s1) s1.startedAt = Date.now() - 3_700_000;
  await writeFile(savePath, JSON.stringify(saves, null, 2));
  console.log("[fz3] burst rewound — completions land on the next polls");
}
await soakPhase("B2", PHASE_B_MS);
const hashB1 = await shotHash("freeze2-b-end.png");
console.log(`[fz3] phase B2 end frame hash: ${hashB1}`);

// ---------- Verdict ----------
await writeFile(`${SHOTS}/freeze-soak-samples.json`, JSON.stringify({ account: ACCOUNT, samples, exceptionTally: [...exceptionTally.entries()], exceptionsHead: exceptions.slice(0, 10) }, null, 2));
let flatRaf = 0, flatTimer = 0, evalTimeouts = 0, worstLt = 0, ltOver2s = 0;
for (let i = 1; i < samples.length; i++) {
  const a = samples[i - 1], b = samples[i];
  if (a.raf != null && b.raf != null && b.raf - a.raf === 0 && b.vis === "visible") flatRaf++;
  if (a.timer != null && b.timer != null && b.timer - a.timer === 0 && b.vis === "visible") flatTimer++;
  if (b.evalErr) evalTimeouts++;
  if (b.ltMax > worstLt) worstLt = b.ltMax;
}
for (const s of samples) for (const e of s.ltTail || []) if (e.d > 2000) ltOver2s++;
console.log(`[fz3] ===== SOAK SUMMARY =====`);
console.log(`[fz3] samples=${samples.length} flatRafIntervals=${flatRaf} flatTimerIntervals=${flatTimer} evalTimeouts=${evalTimeouts}`);
console.log(`[fz3] worst longtask=${worstLt}ms longtasksOver2s(in tails)=${ltOver2s}`);
console.log(`[fz3] CDP exceptions total=${exceptions.length} tally=${JSON.stringify([...exceptionTally.entries()].slice(0, 5))}`);
console.log(`[fz3] frame hashes: A2 start=${hashA0} end=${hashA1} identical=${hashA0 === hashA1} · B2 end=${hashB1}`);
console.log(`[fz3] console tally=${JSON.stringify([...consoleTally.entries()].slice(0, 8))}`);
console.log(`[fz3] console samples=${JSON.stringify(consoleSamples)}`);
process.exit(0);
