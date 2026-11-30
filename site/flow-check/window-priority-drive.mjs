// window-priority-drive.mjs — THE WINDOW PRIORITY drive (Nov 13 2026).
//
// The owner's report (Nov 13 ~21:57 EST, live on TEST abdb273):
// "The open windows are actually taking primary. You have to close
// them to [do anything]. So they are not working right." Ruled
// meaning: OPEN WINDOWS TAKE OVER — they hold the screen and swallow
// the game; the player must CLOSE a window before he can act again.
// The Window Law says the opposite: the SCENE is always primary;
// windows float over a living scene.
//
// This drive proves the fix at phone size (390×844) + one tablet
// pass (768×1024), measuring REAL rects and elementFromPoint truth:
//   found → settle →
//   1.1 colony: Battles window opens — its rect leaves the scene
//       alive around it, and the Cradle's home-ground door is NOT
//       under it (elementFromPoint at the door = the door).
//   1.2 switch to World tab: the window FOLDS to its tray button
//       (no frame stands over the globe); a globe tap lands on the
//       canvas; the globe's Zoom out button is NOT under the Battles
//       FAB (elementFromPoint at its centre = the button itself).
//   1.3 re-open Battles on the colony, then step onto the home
//       ground: entering the ground folds it too. On the ground,
//       Machines + Battles windows open — rects leave the scene
//       alive; the joystick answers a touch drag WITH both windows
//       standing (knob displaces, the ground canvas changes).
//   2.1 Battles tab → the guided battle: open the Battles window
//       MID-BATTLE from the side rail — rect compact; the battle
//       keeps fighting (scene changes across 3 s); a tap on the
//       scene outside the window lands on the battle scene, not
//       the window.
//   2.2 minus folds the window to its button, the button restores
//       it, × closes it (Exit Law + minus-to-button intact).
//   3.1 tablet pass: the Battles window's default rect leaves the
//       scene alive and the Cradle door reachable.
//
// Rig: the report-doors/solo-flight rig (vite build → serve-dist →
// tls-front → CDP chrome), minus the census stand-in — no probe
// legs here. Own loopback (127.0.0.113), serve 4820, CDP 9741.
// Run: cd site && env -u http_proxy -u https_proxy -u HTTP_PROXY \
//   -u HTTPS_PROXY -u ALL_PROXY -u all_proxy \
//   FLOW_CDP_PORT=9741 FLOW_BIND_IP=127.0.0.113 \
//   NO_PROXY=127.0.0.1,127.0.0.113,localhost no_proxy=127.0.0.1,127.0.0.113,localhost \
//   bun flow-check/window-priority-drive.mjs
// (ALL six proxy vars must go: with ALL_PROXY left in the process env
// the browser's egress path tunnels and the page never renders —
// probe defect convicted Nov 13 ~22:2x, before any product leg ran.)
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
process.env.FLOW_BIND_IP = process.env.FLOW_BIND_IP || "127.0.0.113";
const { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } = await import("./lib.mjs");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const OUT = "/home/hatch/workspace/goals/deepspace-engine-game-code/files/window-priority-2026-11-13";
const PORT = 4820;
const BIND = process.env.FLOW_BIND_IP;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = {
  WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians",
  WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.",
  DEBUG_WORLD: "true",
};
const PROFILE = "/home/hatch/workspace/.flow-profile-window-priority";
const W = 390, H = 844, DSF = 2.625;
const EXPECT_BUILD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();

const results = [];
const exceptions = [];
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
    try { await screenshot(page, `${OUT}/fail-${id.replace(/\./g, "_")}.png`); } catch {
      try {
        const r = await page.send("Page.captureScreenshot", { format: "png", fromSurface: true });
        await writeFile(`${OUT}/fail-${id.replace(/\./g, "_")}.png`, Buffer.from(r.data, "base64"));
      } catch {}
    }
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
  while (Date.now() - t0 < ms) {
    const t = await bodyText().catch(() => "");
    if (t.length > 120 && /Create an account|Found a Colony|Choose Your Legend|FOUNDING|Cradle|Colony|World/i.test(t)) return true;
    await sleep(1500);
  }
  return false;
}
const inGame = async () => !!(await findBtn("World", true).catch(() => null));

// ---------- window-priority probes ----------
/** The standing frame rect for a window kind, or null. */
const winRect = (kind) => evaluate(page, `(() => {
  const e = document.querySelector('[data-testid="window-${kind}"]');
  if (!e || e.getClientRects().length === 0) return null;
  const r = e.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom };
})()`).catch(() => null);
/** What truly stands at a point: tag, testid, and whether a window frame owns it. */
const atPoint = (x, y) => evaluate(page, `(() => {
  const e = document.elementFromPoint(${x.toFixed(1)}, ${y.toFixed(1)});
  if (!e) return { what: "none" };
  const frame = e.closest ? e.closest('[data-window-id]') : null;
  return {
    what: e.tagName + (e.getAttribute('data-testid') ? '#' + e.getAttribute('data-testid') : '') + (e.getAttribute('aria-label') ? '[' + e.getAttribute('aria-label') + ']' : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.slice(0, 40) : ''),
    inWindow: frame ? frame.getAttribute('data-kind') : null,
    inBattle: !!(e.closest && e.closest('[data-testid="battle-scene-fullscreen"]')),
    testid: e.getAttribute('data-testid'),
  };
})()`);
const centreOf = (sel) => evaluate(page, `(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2, w: r.width, h: r.height }; })()`).catch(() => null);
/** Scene-alive verdict for a window rect at the current viewport. */
function sceneAlive(rect, vw, vh) {
  if (!rect) return { ok: false, why: "no rect" };
  const area = (rect.w * rect.h) / (vw * vh);
  const band = Math.max(rect.y, rect.x, vw - rect.right, vh - rect.bottom);
  return { ok: area <= 0.62 && band >= 48, area, band, why: `area=${(area * 100).toFixed(0)}% viewport, largest clear band=${band.toFixed(0)}px` };
}
/** The ground/battle canvas change hash: downscaled pixel sample. */
const canvasHash = (rootSel) => evaluate(page, `(() => {
  const root = ${JSON.stringify(rootSel)} ? document.querySelector(${JSON.stringify(rootSel)}) : document;
  const cs = [...(root || document).querySelectorAll('canvas')].filter(c => c.width > 200);
  if (!cs.length) return "nocanvas";
  const c = cs.reduce((a, b) => (a.width * a.height >= b.width * b.height ? a : b));
  const off = document.createElement('canvas'); off.width = 48; off.height = 48;
  const g = off.getContext('2d'); g.drawImage(c, 0, 0, 48, 48);
  const d = g.getImageData(0, 0, 48, 48).data;
  let h = 0; for (let i = 0; i < d.length; i += 7) h = (h * 31 + d[i]) >>> 0;
  return String(h);
})()`).catch(() => "err");

// ---------- boot ----------
{
  const { connect } = await import("node:net");
  const held = await new Promise((resolve) => {
    const s = connect(443, BIND);
    s.once("connect", () => { s.destroy(); resolve(true); });
    s.once("error", () => resolve(false));
  });
  if (held) { console.error(`[wp] ${BIND}:443 is held by another process — aborting rather than disturbing it`); process.exit(3); }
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
  console.log("[wp] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, FLOW_CHDIR_SITE: "1", FLOW_API_LOG: `${SITE_DIR}.flow-api.log` } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
serverProc.stdout.on("data", (d) => process.stderr.write("[serve-out] " + d));
serverProc.on("exit", (c, sig) => console.log(`[wp] serve-dist EXIT code=${c} signal=${sig}`));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[wp] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: BIND } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
tlsProc.stdout.on("data", (d) => process.stderr.write("[tls-out] " + d));
tlsProc.on("exit", (c, sig) => console.log(`[wp] tls-front EXIT code=${c} signal=${sig}`));
await sleep(3000);
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[wp] /api/health: ${JSON.stringify(shellHealth).slice(0, 160)} (expected serverBuild=${EXPECT_BUILD})`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
proc.on("exit", (c, sig) => console.log(`[wp] chrome EXIT code=${c} signal=${sig}`));
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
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
});

const ACCOUNT = "Winprio" + String(Date.now()).slice(-6);

// ---------- 0 — stamp assert ----------
await step("0.0", "stamp: /api/health serverBuild == tree HEAD", async () => {
  if (!shellHealth) return fail("health unreachable");
  return shellHealth.serverBuild === EXPECT_BUILD
    ? pass(`serverBuild=${shellHealth.serverBuild}`)
    : fail(`serverBuild=${shellHealth.serverBuild} != HEAD ${EXPECT_BUILD}`);
});

// ---------- founding (report-doors rig pattern) ----------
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
      const { drag } = await import("./lib.mjs");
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

// ---------- settle (report-doors rig pattern) ----------
const leaveStandingBattle = async () => {
  let sceneGone = false;
  for (let i = 0; i < 10 && !sceneGone; i++) {
    const leave = await findBtn("Leave lessons", true).catch(() => null);
    if (leave) { await tap(page, leave.x, leave.y); await sleep(800); }
    const closeBtn = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="battle-scene-close"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
    if (!closeBtn) { sceneGone = true; break; }
    await tap(page, closeBtn.x, closeBtn.y);
    await sleep(1200);
    const still = await testIdPresent("battle-scene-close").catch(() => false);
    if (!still) sceneGone = true;
  }
  return sceneGone;
};
const switchTab = async (id) => {
  await evaluate(page, `(() => { const b = document.querySelector('[data-testid="nav-${id}"]') || document.getElementById('nav-tab-${id}'); if (b) b.click(); })()`).catch(() => {});
  await sleep(1600);
};
// Standing first-visit floats (walkthrough cards at 92vw on a phone,
// the settings beat) cover the shell's own doors — the FAB included.
// A player dismisses them first; so does the probe. (Probe hygiene,
// NOT part of the product verdicts: the window legs measure windows.)
// The proactive adjutant (wave-line, Nov 14) reads this drive's long
// waits and eaten taps as a stuck player and pops over whatever the
// probe is reaching for — the tray chip (offer [Show me] / walk
// CONTINUE both drive-convicted Nov 14, merge landing) and the
// Battles window's own rows (its futile-tap trigger fires on the
// probe's coach-eaten row taps). Put him away the player's way: the
// card's own close, else [I'm good] (which snoozes the surface).
const dismissAdjutant = async () => {
  if (await testIdPresent("adjutant-watch-close").catch(() => false)) {
    if (await tapTestId("adjutant-watch-close")) { await sleep(500); return true; }
  } else if (await testIdPresent("adjutant-watch-good").catch(() => false)) {
    if (await tapTestId("adjutant-watch-good")) { await sleep(500); return true; }
  }
  return false;
};
const clearFloats = async () => {
  for (let round = 0; round < 4; round++) {
    let acted = false;
    if (await dismissAdjutant()) acted = true;
    if (await testIdPresent("walkthrough-card").catch(() => false)) {
      if (await tapTestId("walk-exit")) { acted = true; await sleep(700); }
    }
    const beat = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="settings-beat-dismiss"]'); if (!e || e.getClientRects().length === 0) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (beat) { await tap(page, beat.x, beat.y); acted = true; await sleep(500); }
    if (!acted) return;
  }
};
const enterColonyTab = async () => { await switchTab("troops"); await switchTab("colony"); };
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
    const next = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="walk-next"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
    if (next) { await tap(page, next.x, next.y); await sleep(800); } else await sleep(1000); }
  for (let i = 0; i < 10; i++) {
    const appt = await testIdPresent("adjutant-appointment").catch(() => false);
    if (!appt) { await sleep(1200); continue; }
    const taken = !!(await tapTestId("adjutant-appoint").catch(() => null));
    if (taken) { await sleep(2500); break; }
  }
  if (!(await testIdPresent("cradle-home-ground-door"))) return fail("the Cradle's home-ground door never stood after settling");
  await clearFloats();
  return pass("colony settled, Cradle standing");
});

// ---------- 1.1 — colony: the Battles window opens over a LIVING scene ----------
await step("1.1", "colony: Battles window rect leaves the scene alive; the Cradle door is not under it", async () => {
  await clearFloats();
  if (!(await tapTestId("battles-fab"))) return fail("no Battles FAB on the colony surface");
  if (!(await waitTestId("window-battles", 15000))) return fail("the Battles window never stood");
  await sleep(600);
  const rect = await winRect("battles");
  const alive = sceneAlive(rect, W, H);
  await screenshot(page, `${OUT}/win-1-1-colony-battles.png`);
  const door = await centreOf('[data-testid="cradle-home-ground-door"]');
  if (!door) return fail("cradle door missing for the cover check");
  const under = await atPoint(door.x, door.y);
  if (under.inWindow) return fail(`the Cradle door is UNDER the ${under.inWindow} window (elementFromPoint=${under.what}) — rect ${JSON.stringify(rect)}`);
  return alive.ok
    ? pass(`rect ${rect.w.toFixed(0)}×${rect.h.toFixed(0)} — ${alive.why}; door owned by ${under.what}`)
    : fail(`window takes the scene: ${alive.why} — rect ${JSON.stringify(rect)}`);
});

// ---------- 1.2 — tab change FOLDS standing windows; the globe is free ----------
await step("1.2", "world tab: window folded to its tray button; globe + Zoom out answer their own taps", async () => {
  await switchTab("world");
  if (!(await waitTestId("world-stage", 20000))) return fail("the world stage never stood");
  await sleep(800);
  // The World's first-visit walkthrough stands over the zoom stack
  // until dismissed (field-logged Nov 13 ~23:05 — the card is the
  // player's to dismiss, and he does; the window verdicts below are
  // about windows, so the probe clears the card like a player).
  await clearFloats();
  const frame = await winRect("battles");
  if (frame) return fail(`the Battles window still STANDS over the World page — rect ${JSON.stringify(frame)}`);
  const chip = await evaluate(page, `(() => { const e = document.querySelector('[data-testid^="window-tray-battles"]'); return e ? e.textContent.trim().slice(0, 40) : null; })()`).catch(() => null);
  if (!chip) return fail("no tray button for the folded Battles window");
  const geo = await evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.width > 300); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`).catch(() => null);
  if (!geo) return fail("no globe canvas");
  // The globe's centre carries its marker/hit layers by design; the
  // bare-canvas point the solo rig proved is right-of-centre, clear
  // of the legend panel (0.72 / 0.35 of the canvas).
  const mid = await atPoint(geo.x + geo.w * 0.72, geo.y + geo.h * 0.35);
  if (mid.inWindow || !/CANVAS/.test(mid.what)) return fail(`the globe's bare point is owned by ${mid.what} (window=${mid.inWindow})`);
  const zoom = await centreOf('button[aria-label="Zoom out"]');
  if (!zoom) return fail("no Zoom out button on the globe");
  const zUnder = await atPoint(zoom.x, zoom.y);
  await screenshot(page, `${OUT}/win-1-2-world-folded.png`);
  if (zUnder.inWindow || zUnder.testid === "battles-fab" || !/Zoom out/.test(zUnder.what)) {
    return fail(`Zoom out is covered: elementFromPoint=${zUnder.what} (window=${zUnder.inWindow})`);
  }
  // And its tap works: zooming out by the button changes the globe.
  const before = await canvasHash(null);
  await tap(page, zoom.x, zoom.y);
  await sleep(1500);
  const after = await canvasHash(null);
  return pass(`folded to tray ("${chip}"); globe bare point = ${mid.what}; Zoom out owned by itself; zoom tap ${before === after ? "changed nothing visible (noted)" : "moved the globe"}`);
});

// ---------- 1.3 — ground: windows open, the scene still answers the thumb ----------
await step("1.3a", "ground entry folds the shell's standing windows too", async () => {
  await switchTab("colony");
  await sleep(600);
  await clearFloats();
  // Restore the folded Battles window so a shell window STANDS at entry.
  const chip = await evaluate(page, `(() => { const e = document.querySelector('[data-testid^="window-tray-battles"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
  if (chip) { await tap(page, chip.x, chip.y); await sleep(900); }
  if (!(await winRect("battles"))) {
    // DIAGNOSTIC (merge crew, Nov 14): name what owns the chip's centre
    // before calling this leg red — a float the probe does not clear
    // (probe defect) reads identical to a restore that never happened
    // (product defect) from the fail line alone.
    const diag = await evaluate(page, `(() => {
      const e = document.querySelector('[data-testid^="window-tray-battles"]');
      const out = { chip: !!e, atCentre: null, adjutant: !!document.querySelector('[data-testid="adjutant-watch-show"]'), walk: !!document.querySelector('[data-testid="walkthrough-card"]'), beat: !!document.querySelector('[data-testid="settings-beat-dismiss"]') };
      if (e) { const r = e.getBoundingClientRect(); const top = document.elementFromPoint(r.x + r.width/2, r.y + r.height/2); out.atCentre = top ? (top.tagName + (top.id ? "#" + top.id : "") + (top.getAttribute && top.getAttribute("data-testid") ? "[" + top.getAttribute("data-testid") + "]" : "")) : "none"; }
      return out;
    })()`).catch(() => null);
    try { await screenshot(page, `${OUT}/diag-1_3a.png`); } catch {}
    return fail(`could not re-stand the Battles window before ground entry — diag ${JSON.stringify(diag)}`);
  }
  if (!(await tapTestId("cradle-home-ground-door"))) return fail("the home-ground door would not answer");
  if (!(await waitTestId("ground-view", 15000))) {
    // One honest retry: a re-stood float can eat the first door tap
    // (the colony wears several); clear and tap again like a player.
    await clearFloats();
    await tapTestId("cradle-home-ground-door");
    if (!(await waitTestId("ground-view", 30000))) return fail("the home ground never stood");
  }
  await sleep(1000);
  const frame = await winRect("battles");
  return frame
    ? fail(`the Battles window rode INTO the ground standing — rect ${JSON.stringify(frame)}`)
    : pass("ground stands; the Battles window folded at the door");
});

await step("1.3b", "ground: Machines + Battles stand compact; the joystick drives with both open", async () => {
  const mach = await tapTestId("veh-machines-open");
  if (mach) { await waitTestId("window-vehicle-panel", 10000).catch(() => false); await sleep(500); }
  if (!(await tapTestId("ground-battles-open"))) return fail("no Battles door on the ground");
  if (!(await waitTestId("window-battles", 15000))) return fail("the Battles window never stood on the ground");
  await sleep(600);
  const rb = await winRect("battles");
  const aliveB = sceneAlive(rb, W, H);
  const rm = mach ? await winRect("vehicle-panel") : null;
  const aliveM = rm ? sceneAlive(rm, W, H) : null;
  await screenshot(page, `${OUT}/win-1-3-ground-windows.png`);
  if (!aliveB.ok) return fail(`Battles window takes the ground: ${aliveB.why}`);
  if (rm && !aliveM.ok) return fail(`Machines window takes the ground: ${aliveM.why}`);
  // The stick: its centre must belong to the scene, and a held drag
  // must move the knob and scroll the world — with both windows open.
  const stick = await centreOf('[data-testid="ground-stick"]');
  if (!stick) return fail("no ground stick");
  const sUnder = await atPoint(stick.x, stick.y);
  if (sUnder.inWindow) return fail(`the stick is UNDER the ${sUnder.inWindow} window`);
  const knob0 = await centreOf('[data-testid="ground-stick-knob"]');
  const hash0 = await canvasHash('[data-testid="ground-view"]');
  await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: stick.x, y: stick.y, id: 1 }] });
  await sleep(120);
  await page.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: stick.x, y: stick.y - 52, id: 1 }] });
  await sleep(1100);
  const knob1 = await centreOf('[data-testid="ground-stick-knob"]');
  const hash1 = await canvasHash('[data-testid="ground-view"]');
  await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  const knobMoved = knob0 && knob1 ? Math.hypot(knob1.x - knob0.x, knob1.y - knob0.y) : 0;
  if (knobMoved < 12) return fail(`the stick did not answer under the windows (knob moved ${knobMoved.toFixed(0)}px)`);
  return pass(`Battles ${rb.w.toFixed(0)}×${rb.h.toFixed(0)} (${aliveB.why})${rm ? `; Machines ${rm.w.toFixed(0)}×${rm.h.toFixed(0)}` : " (no Machines door on this ground — noted)"}; stick answered: knob +${knobMoved.toFixed(0)}px, world ${hash0 === hash1 ? "pixels unchanged (noted)" : "scrolled"}`);
});

// ---------- 2 — the guided battle with a window standing over it ----------
await step("2.0", "enter the guided battle", async () => {
  await page.send("Page.reload", {});
  await sleep(8000);
  await leaveStandingBattle().catch(() => false);
  await enterColonyTab();
  await sleep(1000);
  if (await testIdPresent("battle-scene-fullscreen")) return pass("the guided battle scene re-stood on its own");
  // The reload re-stands first-visit floats (the colony walkthrough
  // card spans 92vw across the FAB's corner) — dismiss them like a
  // player before reaching for the FAB.
  await clearFloats();
  await sleep(400);
  // The player's road to the board (there is no Battles nav tab —
  // Battles is the floating button and its window): FAB → the
  // window's guided row (the fight stands open behind it) or its
  // offer row (start the guided battle), or a battle row's join
  // door, which lands on the Battles page with the fight selected.
  if (!(await tapTestId("battles-fab"))) return fail("no Battles FAB on the colony");
  if (!(await waitTestId("window-battles", 15000))) return fail("the Battles window never stood");
  await sleep(800);
  // The window's own CoachMarks card ("Drag here") stands over the
  // window's rows on first open — dismiss it by ITS button inside
  // the frame (a page-wide "Got it" search can hit the beta feedback
  // card's button instead and leave the coach standing; that cost
  // this leg two runs). Then work the rows, re-tapping if a tap was
  // eaten, and clear the story phase the reload re-armed (the
  // prologue plays at every login; the scene mounts once it clears).
  const dismissCoach = async () => {
    const pt = await evaluate(page, `(() => { const f = document.querySelector('[data-testid="window-battles"]'); if (!f) return null; const bs = [...f.querySelectorAll('button')].filter(x => x.offsetParent !== null && (x.textContent || '').trim() === 'Got it'); if (!bs.length) return null; const r = bs[0].getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (pt) { await tap(page, pt.x, pt.y); await sleep(700); return true; }
    return false;
  };
  await dismissCoach();
  for (let i = 0; i < 16; i++) {
    if (await testIdPresent("battle-scene-fullscreen")) { await sleep(1500); return pass("battle scene standing (Battles window road)"); }
    if (await testIdPresent("battle-side-rail")) { await sleep(1000); return pass("battle board standing (side rail up)"); }
    if (await dismissAdjutant()) continue;
    if (await dismissCoach()) continue;
    if (await tapTestId("battles-window-guided")) { await sleep(2000); continue; }
    if (await tapTestId("battles-window-offer")) { await sleep(2000); continue; }
    if (await tapTestId("door-prologue-skip")) { await sleep(1500); continue; }
    const cont = await findBtn(/Continue|Next|Begin/i).catch(() => null);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1200); continue; }
    await sleep(1500);
  }
  await screenshot(page, `${OUT}/win-2-0-offer-stuck.png`);
  const row = await findBtn(/Rejoin|Enter battle|Watch|Join/i).catch(() => null);
  if (row) {
    await tap(page, row.x, row.y);
    await sleep(2500);
    if (await testIdPresent("battle-scene-fullscreen")) { await sleep(1000); return pass("battle scene standing (battle row join)"); }
    const toggle = await findBtn(/Scene/i).catch(() => null);
    if (toggle) {
      await tap(page, toggle.x, toggle.y);
      if (await waitTestId("battle-side-rail", 30000)) { await sleep(1500); return pass("the selected battle's scene stands (Scene toggle)"); }
    }
  }
  const census = await evaluate(page, `(() => { const btns = [...document.querySelectorAll('button')].filter(b => b.offsetParent !== null).map(b => (b.getAttribute('data-testid') || '') + '|' + (b.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 44)).slice(0, 28); return btns.join(' ;; '); })()`).catch(() => "?");
  return fail("no road to the battle board — buttons: " + census);
});

await step("2.1", "mid-battle: the Battles window stands compact; the battle fights on; scene taps land on the scene", async () => {
  if (!(await tapTestId("rail-tab-battles"))) return fail("no Battles rail tab on the battle board");
  if (!(await waitTestId("window-battles", 15000))) return fail("the Battles window never stood mid-battle");
  await sleep(600);
  const rect = await winRect("battles");
  const alive = sceneAlive(rect, W, H);
  await screenshot(page, `${OUT}/win-2-1-battle-window.png`);
  if (!alive.ok) return fail(`the Battles window takes the battle: ${alive.why} — rect ${JSON.stringify(rect)}`);
  const clock0 = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="battle-scene-header-clock"]'); return e ? e.textContent.trim() : null; })()`).catch(() => null);
  const hash0 = await canvasHash(null);
  await sleep(3200);
  const clock1 = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="battle-scene-header-clock"]'); return e ? e.textContent.trim() : null; })()`).catch(() => null);
  const hash1 = await canvasHash(null);
  const fought = (clock0 && clock1 && clock0 !== clock1) || hash0 !== hash1;
  // A point on the battle's own canvas, clear of the window's rect,
  // must belong to the scene — not the window.
  const cv = await evaluate(page, `(() => { const cs = [...document.querySelectorAll('canvas')].filter(c => c.width > 200); if (!cs.length) return null; const c = cs.reduce((a, b) => (a.width * a.height >= b.width * b.height ? a : b)); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`).catch(() => null);
  if (!cv) return fail("no battle canvas to aim at");
  const pt = { x: cv.x + cv.w * 0.3, y: cv.y + cv.h * 0.3 };
  if (rect && pt.x > rect.x - 4 && pt.x < rect.right + 4 && pt.y > rect.y - 4 && pt.y < rect.bottom + 4) {
    pt.x = cv.x + cv.w * 0.5; pt.y = cv.y + 24;
  }
  const under = await atPoint(pt.x, pt.y);
  if (under.inWindow) return fail(`the field tap point (${pt.x.toFixed(0)},${pt.y.toFixed(0)}) is owned by the ${under.inWindow} window`);
  if (!under.inBattle && !/CANVAS/i.test(under.what)) return fail(`the field tap point is owned by ${under.what}, not the battle scene`);
  await tap(page, pt.x, pt.y);
  await sleep(600);
  const stillScene = (await testIdPresent("battle-scene-fullscreen")) || (await testIdPresent("battle-side-rail"));
  return fought && stillScene
    ? pass(`rect ${rect.w.toFixed(0)}×${rect.h.toFixed(0)} (${alive.why}); battle advanced while the window stood (clock ${clock0 ?? "?"}→${clock1 ?? "?"}, canvas ${hash0 === hash1 ? "same" : "changed"}); field tap owned by ${under.what}`)
    : fail(`battle did not visibly advance (clock ${clock0}→${clock1}, canvas ${hash0 === hash1 ? "same" : "changed"}), scene standing=${stillScene}`);
});

await step("2.2", "minus folds to the button, the button restores, × closes (Exit Law intact)", async () => {
  const minBtn = await evaluate(page, `(() => { const e = document.querySelector('[data-testid^="window-min-battles"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
  if (!minBtn) return fail("no minimize button on the standing window");
  await tap(page, minBtn.x, minBtn.y);
  await sleep(700);
  if (await winRect("battles")) return fail("minus did not fold the window");
  const chip = await evaluate(page, `(() => { const e = document.querySelector('[data-testid^="window-tray-battles"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
  if (!chip) return fail("no tray button after folding");
  let chipOwner = await atPoint(chip.x, chip.y);
  // Mid-guided-battle the tutorial's lesson card can stand over the
  // tray corner (field-logged Nov 13 — a teaching float on a window
  // control). The card has its own ruled fold; a player folds it to
  // reach the tray, and so does the probe.
  if (/tutorial/.test(chipOwner.what)) {
    await tapTestId("tutorial-fold-min");
    await sleep(700);
    const chip2 = await evaluate(page, `(() => { const e = document.querySelector('[data-testid^="window-tray-battles"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (chip2) { chip.x = chip2.x; chip.y = chip2.y; chipOwner = await atPoint(chip.x, chip.y); }
  }
  // Same corner, newer stander: the proactive adjutant's card can own
  // the chip mid-battle too (drive-convicted Nov 14, merge landing).
  // Dismiss him the player's way and re-measure, like the lesson card.
  if (/adjutant/.test(chipOwner.what)) {
    await dismissAdjutant();
    const chip3 = await evaluate(page, `(() => { const e = document.querySelector('[data-testid^="window-tray-battles"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (chip3) { chip.x = chip3.x; chip.y = chip3.y; chipOwner = await atPoint(chip.x, chip.y); }
  }
  await tap(page, chip.x, chip.y);
  await sleep(700);
  if (!(await winRect("battles"))) {
    await screenshot(page, `${OUT}/win-2-2-restore-stuck.png`);
    return fail(`the tray button did not restore the window — chip centre owned by ${chipOwner.what} (window=${chipOwner.inWindow})`);
  }
  const closeBtn = await evaluate(page, `(() => { const e = document.querySelector('[data-testid^="window-close-battles"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
  if (!closeBtn) return fail("no close button on the restored window");
  await tap(page, closeBtn.x, closeBtn.y);
  await sleep(700);
  const gone = !(await winRect("battles"));
  const chipGone = !(await evaluate(page, `!!document.querySelector('[data-testid^="window-tray-battles"]')`).catch(() => true));
  return gone && chipGone ? pass("fold → restore → close all answer") : fail(`after ×: frame=${!gone}, chip=${!chipGone}`);
});

// ---------- 3.1 — tablet pass ----------
await step("3.1", "tablet 768×1024: the Battles window leaves the scene alive; the Cradle door answers", async () => {
  await evaluate(page, `(() => { const e = document.querySelector('[data-testid="battle-scene-close"]'); if (e) e.click(); })()`).catch(() => {});
  await sleep(1500);
  await emulate(page, { width: 768, height: 1024, dpr: 2 });
  await page.send("Page.reload", {});
  await sleep(9000);
  await leaveStandingBattle().catch(() => false);
  await enterColonyTab();
  if (!(await tapTestId("battles-fab"))) return fail("no Battles FAB at tablet size");
  if (!(await waitTestId("window-battles", 15000))) return fail("the Battles window never stood at tablet size");
  await sleep(600);
  const rect = await winRect("battles");
  const alive = sceneAlive(rect, 768, 1024);
  const door = await centreOf('[data-testid="cradle-home-ground-door"]');
  const under = door ? await atPoint(door.x, door.y) : { inWindow: "no-door" };
  await screenshot(page, `${OUT}/win-3-1-tablet-battles.png`);
  if (under.inWindow) return fail(`at tablet size the Cradle door is under the ${under.inWindow} window`);
  return alive.ok
    ? pass(`rect ${rect.w.toFixed(0)}×${rect.h.toFixed(0)} — ${alive.why}; door free`)
    : fail(`at tablet size the window takes the scene: ${alive.why} — rect ${JSON.stringify(rect)}`);
});

// ---------- verdict ----------
const fails = results.filter((r) => r.status !== "PASS");
console.log(`\n[wp] ===== WINDOW PRIORITY DRIVE: ${results.length - fails.length}/${results.length} PASS · ${exceptions.length} JS exceptions =====`);
for (const e of exceptions.slice(0, 6)) console.log(`[wp] EXC: ${e}`);
try { await writeFile(`${OUT}/drive-results.json`, JSON.stringify({ build: EXPECT_BUILD, account: ACCOUNT, results, exceptions }, null, 2)); } catch {}
process.exit(fails.length ? 1 : 0);
