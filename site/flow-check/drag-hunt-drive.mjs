// drag-hunt-drive.mjs — DRAG HUNT crew drive (Nov 14 2026).
//
// Device: 390x844 CSS, DSF 2.625 (Hans's Galaxy A17 class). Own loopback
// 127.0.0.120 · serve 4870 · CDP 9750. Strip ALL proxy env; the run line
// carries NO_PROXY for loopback.
//
// Legs:
//   0.0  stamp assert (serverBuild == tree HEAD)
//   0.1  land, sign up, found, in game        (belt scaffolding, proven)
//   0.5  settle: leave guided battle, walkthrough, adjutant appointment
//   S.1  SHELL CENSUS — canvases, decoded images, JS heap, resources
//   C.1  CHAT OPEN under Fetch interception of the translator model host
//        (pub-*.r2.dev): every model request is logged and BLOCKED, so
//        the trigger is proven without pulling 632 MB onto this box.
//        Census before/after: heap delta, long tasks, R2 hits.
//   C.2  SEND x3 in world chat — per-send latency, exceptions, page alive
//   G.1  GROUND — enter home ground, census, frame sample idle + walking
//   G.2  BENCH — open "The bench" if present, frame sample with it open
// Verdicts + raw measurements -> hidden_files/drag-hunt-evidence/
// Run: cd site && FLOW_CDP_PORT=9750 FLOW_BIND_IP=127.0.0.120 \
//   NO_PROXY=127.0.0.1,127.0.0.120,localhost no_proxy=127.0.0.1,127.0.0.120,localhost \
//   bun flow-check/drag-hunt-drive.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
process.env.FLOW_BIND_IP = process.env.FLOW_BIND_IP || "127.0.0.120";
for (const k of ["http_proxy", "https_proxy", "HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "all_proxy"]) delete process.env[k];
const { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } = await import("./lib.mjs");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const OUT = "/home/hatch/workspace/goals/deepspace-engine-game-code/hidden_files/drag-hunt-evidence";
const PORT = 4870;
const BIND = process.env.FLOW_BIND_IP;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = {
  WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians",
  WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.",
  DEBUG_WORLD: "true",
};
const PROFILE = "/home/hatch/workspace/.flow-profile-drag-hunt";
const W = 390, H = 844, DSF = 2.625;
const EXPECT_BUILD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();
const PHASE = process.env.DH_PHASE || "before";

const results = [];
const exceptions = [];
const measures = {};
const r2Hits = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(6)} ${id.padEnd(7)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 260));
    try { await screenshot(page, `${OUT}/fail-${PHASE}-${id.replace(/\./g, "_")}.png`); } catch {}
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });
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
const tapTestId = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2, disabled: !!e.disabled }; })()`).catch(() => null);
  if (!el) return null;
  await tap(page, el.x, el.y).catch(() => {});
  return el;
};
const testIdPresent = async (id) => !!(await evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false));
const waitTestId = async (id, ms = 90000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await testIdPresent(id)) return true; await sleep(2000); }
  return false;
};
async function waitReady(ms = 150000) {
  const t0 = Date.now();
  let lastText = "";
  while (Date.now() - t0 < ms) {
    const t = await bodyText().catch(() => "");
    lastText = t;
    if (t.length > 120 && /Create an account|Found a Colony|Choose Your Legend|FOUNDING|Cradle|Colony|World/i.test(t)) return true;
    if (await findBtn(/Enter the Shatterlands|Create an account/i).catch(() => null)) return true;
    await sleep(1500);
  }
  console.log("[dh] waitReady gave up; page text head:", JSON.stringify(lastText.slice(0, 300)));
  return false;
}
const inGame = async () => !!(await findBtn("World", true).catch(() => null));

// ---------- measurement helpers ----------
const census = () => evaluate(page, `(() => {
  const canvases = [...document.querySelectorAll('canvas')].map(c => ({ w: c.width, h: c.height, px: c.width * c.height, cssW: Math.round(c.getBoundingClientRect().width), cssH: Math.round(c.getBoundingClientRect().height) }));
  let imgPx = 0, imgLoaded = 0; const big = [];
  for (const im of document.images) {
    if (im.naturalWidth) { imgLoaded++; const px = im.naturalWidth * im.naturalHeight; imgPx += px; if (px >= 1000000) big.push({ src: im.currentSrc.split('/').slice(-2).join('/'), w: im.naturalWidth, h: im.naturalHeight, px }); }
  }
  const mem = performance.memory ? { usedMB: Math.round(performance.memory.usedJSHeapSize / 1048576), totalMB: Math.round(performance.memory.totalJSHeapSize / 1048576), limitMB: Math.round(performance.memory.jsHeapSizeLimit / 1048576) } : null;
  const resources = performance.getEntriesByType('resource');
  return {
    canvases, canvasPx: canvases.reduce((a, c) => a + c.px, 0),
    imgTags: document.images.length, imgLoaded, imgPx, big: big.slice(0, 12),
    mem, lt: (window.__lt || []).slice(),
    resCount: resources.length, resBytes: resources.reduce((a, r) => a + (r.transferSize || 0), 0),
    r2: resources.filter(r => r.name.includes('r2.dev')).map(r => ({ name: r.name.split('/').pop(), kb: Math.round((r.transferSize || 0) / 1024) })),
  };
})()`).catch(() => null);
const frameSample = (ms) => evaluate(page, `(new Promise(res => {
  const ts = []; let last = performance.now(); const t0 = last;
  const loop = (t) => { ts.push(t - last); last = t; if (t - t0 < ${ms}) requestAnimationFrame(loop); else { ts.sort((a, b) => a - b); res({ frames: ts.length, medMs: Math.round(ts[Math.floor(ts.length / 2)] * 10) / 10, p95Ms: Math.round(ts[Math.floor(ts.length * 0.95)] * 10) / 10, maxMs: Math.round(ts[ts.length - 1]), over33: ts.filter(x => x > 33).length, over100: ts.filter(x => x > 100).length }); } };
  requestAnimationFrame(loop);
}))`, true).catch(() => null);

// ---------- boot ----------
{
  const { connect } = await import("node:net");
  const held = await new Promise((resolve) => {
    const s = connect(443, BIND);
    s.once("connect", () => { s.destroy(); resolve(true); });
    s.once("error", () => resolve(false));
  });
  if (held) { console.error(`[dh] ${BIND}:443 is held by another process — aborting`); process.exit(3); }
}
await rm(PROFILE, { recursive: true, force: true });
await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({
  password_manager: { enabled: false },
  profile: { password_manager_leak_detection: false },
  credentials_enable_service: false,
  autofill: { enabled: false },
}));
await mkdir(OUT, { recursive: true });

if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[dh] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/dh-serve.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, FLOW_CHDIR_SITE: "1", FLOW_API_LOG: `${SITE_DIR}.flow-api.log` } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
serverProc.stdout.on("data", (d) => process.stderr.write("[serve-out] " + d));
serverProc.on("exit", (c, sig) => console.log(`[dh] dh-serve EXIT code=${c} signal=${sig}`));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[dh] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/dh-tls.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: BIND } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
tlsProc.stdout.on("data", (d) => process.stderr.write("[tls-out] " + d));
tlsProc.on("exit", (c, sig) => console.log(`[dh] dh-tls EXIT code=${c} signal=${sig}`));
await sleep(3000);
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[dh] /api/health: ${JSON.stringify(shellHealth).slice(0, 160)} (expected serverBuild=${EXPECT_BUILD})`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
proc.on("exit", (c, sig) => console.log(`[dh] chrome EXIT code=${c} signal=${sig}`));
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__lt = []; try { new PerformanceObserver((e) => { for (const x of e.getEntries()) window.__lt.push(Math.round(x.duration)); }).observe({ entryTypes: ["longtask"] }); } catch {}` }).catch(() => {});
await emulate(page, { width: W, height: H, dpr: DSF });
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200));
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    exceptions.push(`NATIVE DIALOG (${msg.params.type}): ${(msg.params.message || "").slice(0, 120)}`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
  if (msg.method === "Fetch.requestPaused") {
    const url = msg.params.request.url;
    r2Hits.push({ url, method: msg.params.request.method, at: new Date().toISOString() });
    console.log(`[dh] R2 INTERCEPTED: ${url}`);
    page.send("Fetch.failRequest", { requestId: msg.params.requestId, errorReason: "BlockedByClient" }).catch(() => {});
  }
  if (msg.method === "Inspector.targetCrashed" || msg.method === "Page.targetCrashed") {
    exceptions.push("TARGET CRASHED");
  }
});

const ACCOUNT = "Draghunt" + String(Date.now()).slice(-6);

// ---------- 0 — stamp assert ----------
await step("0.0", "stamp: /api/health serverBuild == tree HEAD", async () => {
  if (!shellHealth) return fail("health unreachable");
  return shellHealth.serverBuild === EXPECT_BUILD
    ? pass(`serverBuild=${shellHealth.serverBuild}`)
    : fail(`serverBuild=${shellHealth.serverBuild} != HEAD ${EXPECT_BUILD}`);
});

// ---------- the world-wrap placement step (belt pattern) ----------
const placeColony = async () => {
  const t = await bodyText().catch(() => "");
  if (!/Choose your ground/i.test(t)) return false;
  const chip = await evaluate(page, `(() => {
    const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /^sec:\\d+x\\d+$/.test((x.textContent || '').trim()));
    if (!b) return null;
    b.scrollIntoView({ block: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  if (chip) { await tap(page, chip.x, chip.y); await sleep(900); }
  const settle = await findBtn(/Found my colony here/i).catch(() => null) || await findBtn(/Settle on the surveyed ground/i).catch(() => null);
  if (!settle) return false;
  await tap(page, settle.x, settle.y);
  await sleep(6000);
  return true;
};

// ---------- Journey 0 — found (belt pattern) ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
await step("0.1", "land, sign up, found, in game", async () => {
  if (!firstReady) return fail("page never rendered a known surface within 180s");
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
    let stuck = false;
    for (let attempt = 0; attempt < 6 && !stuck; attempt++) {
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Fl0w!CrewPass");
      await sleep(1200);
      stuck = await evaluate(page, `(() => { const name = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const pw = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!name && name.value === ${JSON.stringify(ACCOUNT)} && !!pw && pw.value.length >= 4; })()`).catch(() => false);
    }
    if (!stuck) return fail("sign-up inputs never stuck");
    const b = await findBtn(/Create Account/i);
    if (!b) return fail("no Create Account button after filling the form");
    await tap(page, b.x, b.y);
    await sleep(5000);
  }
  t = await bodyText();
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await tap(page, en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(3000); }
  }
  const planetPts = () => evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c || !c.__planets) return null; const r = c.getBoundingClientRect(); const dpr = c.width / r.width; return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr })); })()`);
  for (let attempt = 0; attempt < 2; attempt++) {
    let pts = await planetPts();
    if (pts && pts.length) {
      const geo = await evaluate(page, `(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
      const { drag: libDrag } = await import("./lib.mjs");
      await libDrag(page, geo.x + geo.w * 0.5, geo.y + geo.h * 0.5, geo.x + geo.w * 0.28, geo.y + geo.h * 0.53);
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
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Panel Cradle");
      await sleep(500);
      const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
      if (b) { await tap(page, b.x, b.y); await sleep(6000); }
    }
    await placeColony().catch(() => false);
    if (await inGame()) break;
    await sleep(4000);
  }
  if (!(await inGame())) return fail("never reached the in-game surface");
  return pass(`account ${ACCOUNT} founded; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// ---------- Journey 0.5 — settle (belt pattern) ----------
const leaveStandingBattle = async () => {
  let sceneGone = false;
  for (let i = 0; i < 10 && !sceneGone; i++) {
    const leave = await findBtn("Leave lessons", true).catch(() => null);
    if (leave) { await tap(page, leave.x, leave.y); await sleep(800); }
    const closeBtn = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="battle-scene-close"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (!closeBtn) { sceneGone = true; break; }
    await tap(page, closeBtn.x, closeBtn.y);
    await sleep(1200);
    const still = await testIdPresent("battle-scene-close").catch(() => false);
    if (!still) sceneGone = true;
  }
  return sceneGone;
};
const enterColonyTab = async () => {
  await evaluate(page, `(() => { const b = document.querySelector('[data-testid="nav-troops"]'); if (b) b.click(); })()`).catch(() => {});
  await sleep(1500);
  await evaluate(page, `(() => { const b = document.querySelector('[data-testid="nav-colony"]'); if (b) b.click(); })()`).catch(() => {});
  await sleep(1200);
};
await step("0.5", "settle: leave guided battle, walk founding walkthrough", async () => {
  const gotIt = await findBtn("Got it", true).catch(() => null);
  if (gotIt) { await tap(page, gotIt.x, gotIt.y); await sleep(600); }
  if (!(await leaveStandingBattle())) return fail("the guided battle would not leave by its own close");
  await enterColonyTab();
  await page.send("Page.reload", {});
  await sleep(8000);
  if (!(await leaveStandingBattle())) return fail("the re-stood battle would not leave after reload");
  await enterColonyTab();
  let walkSeen = false;
  for (let i = 0; i < 16; i++) {
    const card = await testIdPresent("walkthrough-card").catch(() => false);
    if (!card) { if (walkSeen) break; await sleep(1500); continue; }
    walkSeen = true;
    const next = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="walk-next"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (next) { await tap(page, next.x, next.y); await sleep(800); } else await sleep(1000);
  }
  for (let i = 0; i < 10; i++) {
    const appt = await testIdPresent("adjutant-appointment").catch(() => false);
    if (!appt) { await sleep(1200); continue; }
    const taken = !!(await tapTestId("adjutant-appoint").catch(() => null));
    if (taken) { await sleep(2500); break; }
  }
  return pass("colony settled");
});

// ---------- S.1 — shell census ----------
await step("S.1", "shell census (canvases / decoded images / heap)", async () => {
  await sleep(3000);
  const c = await census();
  if (!c) return fail("census evaluate failed");
  measures.shell = c;
  return pass(`canvasPx=${c.canvasPx} imgPx=${(c.imgPx / 1e6).toFixed(1)}M heap=${c.mem ? c.mem.usedMB + "MB" : "?"} res=${c.resCount}/${(c.resBytes / 1048576).toFixed(1)}MB longtasks=${c.lt.length}`);
});

// ---------- C.1 — chat open under R2 interception ----------
await step("C.1", "chat open: translator model requests intercepted", async () => {
  const before = await census();
  measures.chatBefore = before;
  await page.send("Fetch.enable", { patterns: [{ urlPattern: "*r2.dev*" }] }).catch(() => {});
  const dock = await tapTestId("chat-dock-bar");
  if (!dock) return fail("no chat-dock-bar in the shell");
  const stood = await waitTestId("chat-message-list", 45000);
  if (!stood) return fail("chat window did not stand");
  await sleep(20000); // let any auto-prepare run: downloads start, engine loads
  const after = await census();
  measures.chatAfter = after;
  measures.r2Hits = r2Hits.slice();
  const notice = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="chat-translator-notice"]'); return e ? e.textContent.trim() : null; })()`).catch(() => null);
  measures.translatorNotice = notice;
  const heapDelta = before?.mem && after?.mem ? after.mem.usedMB - before.mem.usedMB : null;
  return pass(`r2Requests=${r2Hits.length} resourceR2=${after ? after.r2.length : "?"} heapDelta=${heapDelta === null ? "?" : heapDelta + "MB"} notice=${notice ? JSON.stringify(notice) : "none"} longtasks=${after ? after.lt.length : "?"}`);
});

// Dismiss first-visit coach cards (they stand over bottom doors and eat
// taps — a known fresh-account rig hazard, convicted in earlier drives).
const dismissCoach = async () => {
  for (let i = 0; i < 8; i++) {
    const acted = await evaluate(page, `(() => {
      const card = document.querySelector('[data-testid="walkthrough-card"]');
      if (!card) return false;
      const close = [...card.querySelectorAll('button')].find(b => /✕|×|Close/i.test(b.textContent || '') || (b.getAttribute('aria-label') || '').match(/close/i));
      if (close) { close.click(); return true; }
      const next = card.querySelector('[data-testid="walk-next"]') || [...card.querySelectorAll('button')].pop();
      if (next) { next.click(); return true; }
      return false;
    })()`).catch(() => false);
    if (!acted) return;
    await sleep(700);
  }
};

// ---------- C.2 — send x3 ----------
await step("C.2", "world chat send x3 (latency / exceptions / page alive)", async () => {
  const sends = [];
  for (let i = 1; i <= 3; i++) {
    const text = `draghunt ping ${i} ${Date.now()}`;
    const okInput = await setInput(`document.querySelector('[data-testid="chat-input"]')`, text);
    if (!okInput) return fail("no chat-input");
    await sleep(300);
    const pre = await evaluate(page, `(() => { const inp = document.querySelector('[data-testid="chat-input"]'); const btn = document.querySelector('[data-testid="chat-send"]'); let cover = null; if (btn) { const r = btn.getBoundingClientRect(); const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); cover = top === btn || btn.contains(top) ? "button-itself" : (top ? (top.getAttribute('data-testid') || top.className || top.tagName) : "none"); } return { value: inp ? inp.value : null, sendDisabled: btn ? !!btn.disabled : null, cover }; })()`).catch(() => null);
    const t0 = Date.now();
    const sendBtn = await tapTestId("chat-send");
    if (!sendBtn) return fail("no chat-send");
    // If a real tap was eaten (cover card), fall back to a DOM click after
    // 6s and say so in the measures — the latency split stays honest.
    let tapEaten = false;
    const tapDeadline = Date.now() + 6000;
    while (Date.now() < tapDeadline) {
      const list = await evaluate(page, `document.querySelector('[data-testid="chat-message-list"]')?.textContent ?? ""`).catch(() => "");
      if (list.includes(text)) break;
      await sleep(400);
    }
    {
      const listNow = await evaluate(page, `document.querySelector('[data-testid="chat-message-list"]')?.textContent ?? ""`).catch(() => "");
      if (!listNow.includes(text)) {
        tapEaten = true;
        await dismissCoach();
        await evaluate(page, `document.querySelector('[data-testid="chat-send"]')?.click()`).catch(() => {});
      }
    }
    let landed = false;
    let errText = "";
    while (Date.now() - t0 < 30000) {
      const list = await evaluate(page, `document.querySelector('[data-testid="chat-message-list"]')?.textContent ?? ""`).catch(() => "");
      if (list.includes(text)) { landed = true; break; }
      errText = await evaluate(page, `document.querySelector('[data-testid="chat-error"]')?.textContent ?? ""`).catch(() => "");
      if (errText) break;
      await sleep(500);
    }
    sends.push({ i, ms: Date.now() - t0, landed, pre, errText, tapEaten });
    if (!landed) return fail(`send ${i} never landed in the list after 30s (pre=${JSON.stringify(pre)} err=${JSON.stringify(errText)})`);
    await sleep(2500); // CHAT_MIN_GAP_MS is 2000 — stay legal
  }
  measures.sends = sends;
  const alive = await evaluate(page, `1 + 1`).catch(() => null);
  if (alive !== 2) return fail("page unresponsive after sends");
  return pass(`sends: ${sends.map((s) => s.ms + "ms").join(", ")}; exceptions so far=${exceptions.length}`);
});

// ---------- G.1 — ground: census + frame samples ----------
await step("G.1", "home ground: census + frame times (idle, then walking)", async () => {
  await page.send("Fetch.disable").catch(() => {});
  // close chat first if it stands (the frame's close is window-close-<id>)
  await evaluate(page, `(() => { const e = document.querySelector('[data-testid="window-chat"] [data-testid^="window-close-"]'); if (e) e.click(); })()`).catch(() => {});
  for (let i = 0; i < 10 && (await testIdPresent("window-chat")); i++) await sleep(700);
  await enterColonyTab();
  await dismissCoach();
  const door = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]'); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (!door) return fail("no cradle home-ground door");
  await tap(page, door.x, door.y);
  const stood = await waitTestId("home-ground-page", 90000);
  if (!stood) {
    const head = (await bodyText().catch(() => "")).replace(/\s+/g, " ").slice(0, 220);
    return fail(`home ground never stood; page head: ${head}`);
  }
  await sleep(4000);
  const c = await census();
  measures.ground = c;
  const idle = await frameSample(6000);
  measures.groundIdle = idle;
  // walking: hold a drag on the left-half joystick zone while sampling
  const walkP = frameSample(8000);
  await sleep(300);
  for (let i = 0; i < 3; i++) {
    await drag(page, 90, 640, 90, 520, 24).catch(() => {});
    await sleep(600);
    await drag(page, 90, 520, 90, 640, 24).catch(() => {});
    await sleep(600);
  }
  const walk = await walkP;
  measures.groundWalk = walk;
  await screenshot(page, `${OUT}/ground-${PHASE}.png`).catch(() => {});
  return pass(`canvasPx=${c ? c.canvasPx : "?"} imgPx=${c ? (c.imgPx / 1e6).toFixed(1) + "M" : "?"} idle med/p95=${idle ? idle.medMs + "/" + idle.p95Ms + "ms" : "?"} walk med/p95=${walk ? walk.medMs + "/" + walk.p95Ms + "ms" : "?"}`);
});

// ---------- G.2 — the bench ----------
await step("G.2", "site bench open: frame times with the bench standing", async () => {
  const bench = await findBtn(/The bench/i).catch(() => null);
  if (!bench) return pass("no bench door on home ground — leg not applicable", undefined);
  await tap(page, bench.x, bench.y);
  await sleep(3000);
  const c = await census();
  measures.bench = c;
  const fs = await frameSample(6000);
  measures.benchFrames = fs;
  await screenshot(page, `${OUT}/bench-${PHASE}.png`).catch(() => {});
  return pass(`bench open: med/p95=${fs ? fs.medMs + "/" + fs.p95Ms + "ms" : "?"} heap=${c?.mem ? c.mem.usedMB + "MB" : "?"}`);
});

// ---------- verdict ----------
const fails = results.filter((r) => r.status === "FAIL");
await writeFile(`${OUT}/verdicts-${PHASE}.json`, JSON.stringify({ phase: PHASE, build: EXPECT_BUILD, account: ACCOUNT, results, measures, r2Hits, exceptions: exceptions.slice(0, 20) }, null, 2));
console.log(`[dh] DONE ${PHASE}: ${results.length - fails.length}/${results.length} legs passed; measures in ${OUT}/verdicts-${PHASE}.json`);
process.exit(fails.length ? 1 : 0);
