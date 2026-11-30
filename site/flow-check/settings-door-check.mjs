// ============================================================================
// SETTINGS-DOOR CHECK — the owner's Nov 8 2026 ruling, driven at phone size
// (412x915, touch) against a local build of THIS tree:
//
//   "Make sure that people know what the settings area is. I mean, that
//    they know that they can go and change things — that's very
//    important." + the steer: "I need to be able to access settings
//    while I'm on the ground."
//
//   B  · THE DOOR ON HOME — the ribbon's Settings door: present, the
//        WORD standing on it, >=44px tall, nothing covering its center
//        on a settled Cradle (elementFromPoint hit-test).
//   A1 · THE BEAT SERVES ONCE — a fresh player, founded and settled,
//        the Cradle walked and the appointment answered: the
//        Adjutant's card stands and names Settings. Standing is not
//        settling: the seen record is still unwritten.
//   A2 · THE BEAT'S DOOR WORKS — "Open Settings" lands in the sheet,
//        the card is gone, the record is written.
//   C  · THE DIAL MOVES AND PERSISTS — HUD scale 1.25x in the sheet,
//        close, reload, reopen through the RIBBON door: still 1.25x.
//   A3 · SECOND LOGIN, NO BEAT — after the reload the card never
//        stands again.
//   D  · NEVER DURING THE BEGINNING — no beat card while the door
//        film stands, none over the guided battle.
//   B2 · THE DISMISS PATH (second profile) — "Not now" settles it:
//        gone, recorded, and a reload serves nothing.
//   E  · THE GROUND (the steer) — from the live home ground (fight
//        state read off the ground probe): the rail's Settings tab
//        opens the sheet OVER the ground; the fight clock keeps
//        running under it; a dial changed there (0.75x) applies live
//        (--hud-s moves) and persists on the device record; closing
//        returns to the SAME ground element, the hero's pose
//        unchanged; and the exit law still holds — Escape answers
//        with the door guide, not a leave.
//
// Run: cd site && FLOW_BIND_IP=127.0.0.11 FLOW_TLS_PORT=443 \
//   FLOW_CDP_PORT=9713 FLOW_PORT=4761 NO_PROXY=127.0.0.11,127.0.0.1,localhost \
//   bun flow-check/settings-door-check.mjs
// Exit code 0 = every leg passed.
//
// PORT DISCIPLINE (learned the hard way, run 1): three crews' servers
// were live on this box; 4741 was already held by the prologue crew's
// serve-dist, this script's own server failed to bind, and its TLS
// front faithfully proxied into the OTHER crew's dist — every leg
// then "failed" against a build that was never this tree's. The boot
// now ABORTS unless /api/health's serverBuild equals THIS tree's git
// HEAD: the answering server must prove it is ours before any browser
// launches. Pick ports nobody holds (check `ss -tlnp` first).
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-settings-door/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4761);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const STAMP = String(Date.now()).slice(-6);
const PROFILES = {
  open: process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-settings-door-open",
  dismiss: "/home/hatch/workspace/.flow-profile-settings-door-dismiss",
};
const PW = "Settings!Pass2026x";

const results = [];
let failures = 0;
function leg(name, ok, detail = "") {
  results.push({ name, ok, detail });
  if (!ok) failures += 1;
  console.log(`[settings-door] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
const exceptions = [];
let page = null;
async function shot(name) { try { await screenshot(page, `${SHOTS}/${name}.png`); } catch {} }
const T = async (x, y) => { try { await libTap(page, x, y); } catch {} };

// ---------- DOM helpers (house style) ----------
const bodyText = () => evaluate(page, `document.body.innerText`);
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  const covered = !(top === el || el.contains(top));
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, covered, text: (el.textContent || '').trim().slice(0, 160) };
})()`);
const testIdPresent = async (id) => !!(await evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false));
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
const planetPoints = () => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__planets);
  if (!c) return null;
  const r = c.getBoundingClientRect();
  const dpr = c.width / r.width;
  return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr, r: p.r / dpr }));
})()`);
const lsGet = (key) => evaluate(page, `(() => { try { return localStorage.getItem(${JSON.stringify(key)}); } catch { return null; } })()`).catch(() => null);
const deviceRec = () => evaluate(page, `(() => { try { return JSON.parse(localStorage.getItem('dse.device.v1') || 'null'); } catch { return null; } })()`).catch(() => null);
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(800);
  }
  console.log(`[settings-door] waitFor TIMEOUT: ${label}`);
  return null;
}
async function waitReady(ms = 180000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const t = await bodyText().catch(() => "");
    if (t.length > 120 && /Create an account|Found a Colony|Choose Your Legend|FOUNDING|Cradle|Colony|World/i.test(t)) return true;
    await sleep(1500);
  }
  return false;
}
const inGame = async () => !!(await findBtn("World", true).catch(() => null));
// The HUD scale dial is a SLIDER (an <input type="range"> carrying the
// testid itself, min .5 / max 1.5 / step .05) — run 2's segment hunt
// failed because there are no segments. Drive it the way the house
// drives inputs: the native value setter + input/change events.
const setRange = (testid, value) => evaluate(page, `(() => {
  const inp = document.querySelector('[data-testid="${testid}"]');
  if (!inp) return false;
  inp.scrollIntoView({ block: 'center' });
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(String(value))});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);
const rangeValue = (testid) => evaluate(page, `(() => {
  const inp = document.querySelector('[data-testid="${testid}"]');
  return inp ? inp.value : null;
})()`).catch(() => null);
const groundProbe = (expr) => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__ground);
  if (!c) return null;
  const g = c.__ground;
  return (${expr})(g);
})()`).catch(() => null);
const keyTap = async (key, code, vk) => {
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: vk }).catch(() => {});
  await sleep(120);
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk }).catch(() => {});
};

// ---------- boot (house pattern; NO fuser — a sister crew is live) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") {
  for (const p of Object.values(PROFILES)) await rm(p, { recursive: true, force: true });
}
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[settings-door] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[settings-door] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  const bindIp = process.env.FLOW_BIND_IP || "127.0.0.1";
  const tlsPort = Number(process.env.FLOW_TLS_PORT || 443);
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => { const s = connect(tlsPort, bindIp); s.once("connect", () => { s.destroy(); resolve(true); }); s.once("error", () => resolve(false)); });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[settings-door] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[settings-door] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);
// THE STAMP ASSERTION (run 1's lesson): serve-dist's health reads its
// OWN tree's git HEAD. If the port was already held by another crew's
// server, the fetch above answered from THEIR tree — abort before a
// single leg can lie about this build.
{
  const myHead = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();
  if (!shellHealth || shellHealth.serverBuild !== myHead) {
    console.error(`[settings-door] FATAL: the server on ${LOCAL_BASE} is not this tree (health serverBuild=${shellHealth?.serverBuild ?? "?"} vs HEAD ${myHead}) — port collision; pick free ports and rerun.`);
    serverProc.kill("SIGKILL"); tlsProc.kill("SIGKILL");
    process.exit(2);
  }
  console.log(`[settings-door] stamp verified: the answering server is this tree @ ${myHead}`);
}
process.on("exit", () => { try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });

async function withBrowser(profile, fn) {
  const { proc, wsUrl } = await launchChrome(profile, { worldHost: WORLD_HOST });
  const browser = await CDP.connect(wsUrl);
  page = await attachPage(browser, "about:blank");
  await page.send("Network.enable").catch(() => {});
  browser.on((msg) => {
    if (msg.sessionId !== page.sessionId) return;
    if (msg.method === "Runtime.exceptionThrown") {
      const d = msg.params.exceptionDetails;
      exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200));
    }
  });
  await emulate(page, { width: 412, height: 915, dpr: 2 });
  try { await fn(); } finally {
    try { proc.kill("SIGKILL"); } catch {}
    page = null;
    await sleep(800);
  }
}

// ---------- shared choreography (Journey 0 + the settle) ----------
async function foundColony(account, colonyName, watch) {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  const firstReady = await waitReady(180000);
  if (!firstReady) return false;
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await T(cont.x, cont.y); await sleep(1500); }
  }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, account);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PW);
  await sleep(400);
  const b = await findBtn(/Create Account/i);
  if (b) { await T(b.x, b.y); await sleep(5000); }
  t = await bodyText();
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await T(en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await T(cont.x, cont.y); await sleep(3000); }
  }
  const pts = await planetPoints().catch(() => null);
  if (pts && pts.length) {
    const pick = pts.find((p) => /dracon/i.test(p.id)) || pts[0];
    await T(pick.x, pick.y);
    await sleep(2800);
    const claim = await findBtn(/Claim|Found|Colonize|Settle|Enter/i);
    if (claim) { await T(claim.x, claim.y); await sleep(3000); }
  }
  t = await bodyText();
  if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) {
    for (let i = 0; i < 5; i++) { const got = await findBtn("Got it", true).catch(() => null); if (!got) break; await T(got.x, got.y); await sleep(900); }
    const race = await findBtn(/draconian/i);
    if (race) { await T(race.x, race.y); await sleep(1000); }
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, colonyName);
    await sleep(500);
    // The Found tap can land while the form is still settling (run 1,
    // profile A: the button stood untapped at the abort shot). Retry
    // the tap while the founding surface stands — a player would.
    for (let attempt = 0; attempt < 3; attempt++) {
      const fb = await findBtn("Found The Cradle", true).catch(() => null) || await findBtn(/Found The Cradle|Begin/i);
      if (!fb) break;
      await T(fb.x, fb.y); await sleep(6000);
      if (await inGame()) break;
    }
  }
  // The door's own sequence: film, then the meet, then the battle.
  // Watch the seams for the beat (leg D) while they stand.
  if (watch) await watch();
  return inGame();
}
const leaveStandingBattle = async () => {
  let gone = false;
  for (let i = 0; i < 10 && !gone; i++) {
    const closeBtn = await byTestId("battle-scene-close").catch(() => null);
    if (!closeBtn) { gone = true; break; }
    if (!closeBtn.covered) await T(closeBtn.x, closeBtn.y);
    await sleep(1200);
    if (!(await testIdPresent("battle-scene-close"))) gone = true;
  }
  return gone;
};
const enterColonyTab = async () => {
  await evaluate(page, `(() => { const b = document.getElementById('nav-tab-troops'); if (b) b.click(); })()`).catch(() => {});
  await sleep(1500);
  await evaluate(page, `(() => { const b = document.getElementById('nav-tab-colony'); if (b) b.click(); })()`).catch(() => {});
  await sleep(1200);
};
async function settleToCradle() {
  // battle -> close; reload (the second session: doorDone by the door's
  // own marker); battle re-stands -> close again; stand on Colony.
  await leaveStandingBattle();
  await enterColonyTab();
  await page.send("Page.reload", {});
  await waitReady(90000);
  await sleep(2500);
  await leaveStandingBattle();
  await enterColonyTab();
  await sleep(1500);
}
async function walkCradleTour() {
  const card = await waitFor(() => byTestId("walkthrough-card"), 60000, "cradle walkthrough");
  if (!card) return "walkthrough did not fire in the settle window";
  let gone = false;
  for (let i = 0; i < 16 && !gone; i++) {
    const c = await byTestId("walkthrough-card").catch(() => null);
    if (!c) { gone = true; break; }
    const next = await byTestId("walk-next").catch(() => null);
    if (next && !next.covered) await T(next.x, next.y);
    else await sleep(1000);
    await sleep(800);
  }
  return gone ? "walkthrough walked" : "walkthrough stood but would not finish";
}
async function answerAppointment() {
  const appt = await waitFor(() => byTestId("adjutant-appointment"), 30000, "appointment card");
  if (!appt) return "appointment did not stand";
  const btn = await byTestId("adjutant-appoint").catch(() => null);
  if (btn && !btn.covered) await T(btn.x, btn.y);
  const retired = await waitFor(async () => ((await byTestId("adjutant-appointment")) ? null : true), 20000, "appointment retires");
  return retired ? "Vaskar appointed, card retired" : "appointment taken, card lingered";
}

// ============================================================================
// PROFILE A — the open path: door, beat, dial, ground
// ============================================================================
const ACCOUNT_A = "SettingsCrewA" + STAMP;
await withBrowser(PROFILES.open, async () => {
  // D-SAMPLER: from the first founding moment until the settle is
  // complete, sample the beginning's surfaces every 2s. The beat must
  // NEVER stand while any of them stands — nor at any earlier moment:
  // its first stand belongs to A1, after the appointment is answered.
  // (Run 2's two timed guesses missed the film's window entirely; a
  // sampler cannot miss a stand that lasts longer than its interval.)
  const samples = [];
  let sampling = true;
  const sampler = (async () => {
    while (sampling) {
      const s = await evaluate(page, `(() => ({
        film: !!document.querySelector('[data-testid="door-prologue"]'),
        meet: !!document.querySelector('[data-testid="adjutant-meet"]'),
        battle: !!document.querySelector('[data-testid="battle-scene-close"]'),
        beat: !!document.querySelector('[data-testid="settings-beat-card"]'),
      }))()`).catch(() => null);
      if (s) samples.push(s);
      await sleep(2000);
    }
  })();
  const founded = await foundColony(ACCOUNT_A, "Settings Cradle A", null);
  leg("A0: account founded and in game", founded, `account=${ACCOUNT_A} serverBuild=${shellHealth?.serverBuild ?? "?"}`);
  if (!founded) { sampling = false; await sampler.catch(() => {}); await shot("a0-not-founded"); return; }

  await settleToCradle();

  // ---- B: the door on home ----
  {
    const door = await waitFor(() => byTestId("settings-door"), 30000, "ribbon settings door");
    leg("B: the Settings door stands on the home surface, labeled, >=44px, uncovered",
      !!door && /Settings/.test(door.text) && door.h >= 44 && !door.covered,
      door ? `text="${door.text}" ${Math.round(door.w)}x${Math.round(door.h)} covered=${door.covered}` : "door not found");
    await shot("b-ribbon-door");
  }

  const tour = await walkCradleTour();
  const appt = await answerAppointment();
  console.log(`[settings-door] settle notes: ${tour}; ${appt}`);
  sampling = false;
  await sampler.catch(() => {});
  {
    const filmSeen = samples.some((s) => s.film);
    const battleSeen = samples.some((s) => s.battle);
    const overStory = samples.filter((s) => s.beat && (s.film || s.meet || s.battle)).length;
    const earlyBeat = samples.filter((s) => s.beat).length;
    leg("D: the beat never stood during the beginning — not over the film, the meet, or the battle, not once before its moment",
      samples.length > 10 && overStory === 0 && earlyBeat === 0,
      `${samples.length} samples · film seen=${filmSeen} · battle seen=${battleSeen} · beat-over-story samples=${overStory} · any early beat=${earlyBeat}`);
  }

  // ---- A1: the beat serves ----
  const beat = await waitFor(() => byTestId("settings-beat-card"), 45000, "settings beat card");
  const seenWhileStanding = await lsGet("unbound-settings-beat-seen");
  leg("A1: the beat serves once on the first clear Cradle stand, and standing is not settling",
    !!beat && seenWhileStanding === null,
    beat ? `card="${beat.text.slice(0, 90)}" seenRecord=${JSON.stringify(seenWhileStanding)}` : "beat never stood");
  await shot("a1-beat-card");
  if (!beat) return;

  // ---- A2: the beat's door ----
  {
    const open = await byTestId("settings-beat-open");
    if (open && !open.covered) await T(open.x, open.y);
    await sleep(1500);
    const sheet = await testIdPresent("settings-hud-scale");
    const beatGone = !(await testIdPresent("settings-beat-card"));
    const seen = await lsGet("unbound-settings-beat-seen");
    leg("A2: 'Open Settings' lands in the sheet; the card is gone; the record is written",
      sheet && beatGone && seen === "1", `sheet=${sheet} beatGone=${beatGone} seen=${JSON.stringify(seen)}`);
    await shot("a2-settings-from-beat");
  }

  // ---- C: the dial moves and persists ----
  {
    const set = await setRange("settings-hud-scale", 1.25);
    await sleep(700);
    const rec = await deviceRec();
    leg("C: HUD scale moved to 1.25x on the device record", set && rec?.hudScale === 1.25, `slider set=${set} hudScale=${rec?.hudScale}`);
    const close = await byTestId("settings-close").catch(() => null);
    if (close && !close.covered) await T(close.x, close.y);
    await sleep(1000);
  }
  await page.send("Page.reload", {});
  await waitReady(90000);
  await sleep(2500);
  await leaveStandingBattle();
  await enterColonyTab();
  await sleep(1500);
  {
    // A3: no beat on the second login
    await sleep(5000);
    const beatAgain = await testIdPresent("settings-beat-card");
    leg("A3: second login serves no beat", !beatAgain, `beat present=${beatAgain}`);
    // C2: reopen through the ribbon door; the dial held
    const door = await byTestId("settings-door").catch(() => null);
    if (door && !door.covered) await T(door.x, door.y);
    await sleep(1500);
    const sel = await rangeValue("settings-hud-scale");
    const rec = await deviceRec();
    leg("C2: the dial persisted across the reload (record + the sheet's own read)",
      rec?.hudScale === 1.25 && sel === "1.25", `record=${rec?.hudScale} slider reads=${sel}`);
    const close = await byTestId("settings-close").catch(() => null);
    if (close && !close.covered) await T(close.x, close.y);
    await sleep(1000);
  }

  // ---- E: the ground (the steer) ----
  {
    await enterColonyTab();
    // The first-run feedback banner stands over the Cradle's top
    // strip (it is in the A2 frame); a player dismisses it — so do we.
    const gotIt0 = await findBtn("Got it", true).catch(() => null);
    if (gotIt0 && !gotIt0.disabled) { await T(gotIt0.x, gotIt0.y); await sleep(700); }
    // The HUD drive's proven entry: tap the door, wait for the PAGE,
    // and fall back to a DOM click if the tap did not take (run 2's
    // single covered-check tap never fired at all).
    let entered = await testIdPresent("home-ground-page");
    if (!entered) {
      const doorEl = (await byTestId("cradle-home-ground-door").catch(() => null)) || (await byTestId("cradle-home-ground-door-fallback").catch(() => null));
      if (doorEl && !doorEl.covered) await T(doorEl.x, doorEl.y);
      entered = !!(await waitFor(() => byTestId("home-ground-page"), 25000, "home ground page (tap)"));
    }
    if (!entered) {
      await evaluate(page, `document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]')?.click()`).catch(() => {});
      entered = !!(await waitFor(() => byTestId("home-ground-page"), 40000, "home ground page (dom click)"));
    }
    const gv = entered ? await waitFor(() => byTestId("ground-view"), 40000, "ground view") : null;
    leg("E0: the home ground stands", !!gv, gv ? "ground-view mounted" : `ground never mounted (page=${entered})`);
    if (!gv) await shot("e0-ground-failed");
    if (gv) {
      const gotIt = await findBtn("Got it", true).catch(() => null);
      if (gotIt && !gotIt.disabled) { await T(gotIt.x, gotIt.y); await sleep(700); }
      await sleep(2500);
      // The home ground's fight does not auto-start: it waits on its
      // own door — the "⚔ First fight" button (testid
      // ground-fight-start; the doom-buggy drive enters through it).
      // Runs 3-4 walked and waited for a fight that was never coming
      // because nobody pressed it. Press it, wait for the probe's
      // fight to stand, THEN baseline: a LIVE ground, fight present.
      const startBtn = await waitFor(() => byTestId("ground-fight-start"), 20000, "first-fight door");
      if (startBtn && !startBtn.covered) await T(startBtn.x, startBtn.y);
      let fight0 = null;
      for (let i = 0; i < 40 && !fight0; i++) {
        fight0 = await groundProbe((g) => g.fight());
        if (!fight0) await sleep(750);
      }
      const pose0 = await groundProbe((g) => g.pose());
      await evaluate(page, `(() => { const el = document.querySelector('[data-testid="ground-view"]'); if (el) el.__sdMark = 'same-ground'; })()`).catch(() => {});
      leg("E1: a live fight state stands on the ground (probe read)",
        !!fight0 && (fight0.members?.length ?? 0) > 0 && !!pose0, `fight=${fight0 ? `phase=${fight0.phase} members=${fight0.members?.length} heroHp=${fight0.heroHp01}` : "none"} pose=${pose0 ? `${pose0.x},${pose0.z}` : "none"}`);
      await shot("e1-ground-before");
      const tabBtn = await byTestId("ground-settings-open").catch(() => null);
      leg("E2: the rail carries a labeled Settings tab, >=44px, uncovered",
        !!tabBtn && /Settings/.test(tabBtn.text) && tabBtn.h >= 44 && !tabBtn.covered,
        tabBtn ? `text="${tabBtn.text}" ${Math.round(tabBtn.w)}x${Math.round(tabBtn.h)} covered=${tabBtn.covered}` : "tab not found");
      if (tabBtn && !tabBtn.covered) await T(tabBtn.x, tabBtn.y);
      await sleep(1500);
      const sheetUp = await testIdPresent("settings-hud-scale");
      const groundStill = await testIdPresent("ground-view");
      const t1 = await groundProbe((g) => g.fight()?.t ?? null);
      await sleep(1800);
      const t2 = await groundProbe((g) => g.fight()?.t ?? null);
      leg("E3: the sheet stands OVER the ground, and the fight clock keeps running under it",
        sheetUp && groundStill && t1 !== null && t2 !== null && t2 > t1,
        `sheet=${sheetUp} groundMounted=${groundStill} fight t ${t1} -> ${t2}`);
      await shot("e3-settings-over-ground");
      // the dial, changed from the ground: 0.75x, live + persisted.
      // The device record publishes --hud-dial on <html> (device.ts);
      // run 3 read --hud-s, a ground-local derivation, and saw nothing.
      const hudVarBefore = await evaluate(page, `getComputedStyle(document.documentElement).getPropertyValue('--hud-dial')`).catch(() => "");
      const setG = await setRange("settings-hud-scale", 0.75);
      await sleep(800);
      const hudVarAfter = await evaluate(page, `getComputedStyle(document.documentElement).getPropertyValue('--hud-dial')`).catch(() => "");
      const rec = await deviceRec();
      leg("E4: a dial changed from the ground applies live and persists",
        setG && rec?.hudScale === 0.75 && String(hudVarAfter).trim() !== String(hudVarBefore).trim(),
        `slider set=${setG} record hudScale=${rec?.hudScale} --hud-dial "${String(hudVarBefore).trim()}" -> "${String(hudVarAfter).trim()}"`);
      const close = await byTestId("settings-close").catch(() => null);
      if (close && !close.covered) await T(close.x, close.y);
      await sleep(1200);
      const mark = await evaluate(page, `document.querySelector('[data-testid="ground-view"]')?.__sdMark ?? null`).catch(() => null);
      const pose1 = await groundProbe((g) => g.pose());
      const fight1 = await groundProbe((g) => g.fight());
      const samePose = !!pose0 && !!pose1 && Math.abs(pose1.x - pose0.x) < 0.01 && Math.abs(pose1.z - pose0.z) < 0.01;
      leg("E5: closing returns to the SAME ground — same element, hero unmoved, fight unbroken",
        mark === "same-ground" && samePose && !!fight1 && fight1.phase === fight0.phase,
        `mark=${mark} pose ${pose0?.x},${pose0?.z} -> ${pose1?.x},${pose1?.z} phase ${fight0?.phase} -> ${fight1?.phase}`);
      // the exit law still holds: Escape answers with the door guide.
      // Poll for it (runs 3-4's instant reads raced the raise).
      await keyTap("Escape", "Escape", 27);
      let gate = !!(await waitFor(() => byTestId("ground-door-gate"), 8000, "door gate after Escape"));
      if (!gate) { await keyTap("Escape", "Escape", 27); gate = !!(await waitFor(() => byTestId("ground-door-gate"), 8000, "door gate after second Escape")); }
      const stillGround = !!(await waitFor(() => byTestId("ground-view"), 5000, "ground still mounted"));
      leg("E6: the exit law is intact after Settings — Escape lights the door guide and does not leave",
        gate && stillGround, `gate=${gate} stillOnGround=${stillGround}`);
      await shot("e6-door-guide-after-settings");
    }
  }
});

// ============================================================================
// PROFILE B — the dismiss path
// ============================================================================
const ACCOUNT_B = "SettingsCrewB" + STAMP;
await withBrowser(PROFILES.dismiss, async () => {
  const founded = await foundColony(ACCOUNT_B, "Settings Cradle B", null);
  leg("B0: second account founded and in game", founded, `account=${ACCOUNT_B}`);
  if (!founded) { await shot("b0-not-founded"); return; }
  await settleToCradle();
  const tour = await walkCradleTour();
  const appt = await answerAppointment();
  console.log(`[settings-door] settle notes (B): ${tour}; ${appt}`);
  const beat = await waitFor(() => byTestId("settings-beat-card"), 45000, "settings beat card (B)");
  leg("B1: the beat serves for the second player too", !!beat, beat ? "card stood" : "beat never stood");
  if (!beat) return;
  const dismiss = await byTestId("settings-beat-dismiss").catch(() => null);
  if (dismiss && !dismiss.covered) await T(dismiss.x, dismiss.y);
  await sleep(1200);
  const gone = !(await testIdPresent("settings-beat-card"));
  const seen = await lsGet("unbound-settings-beat-seen");
  leg("B2: 'Not now' settles it in one tap — gone, and recorded seen", gone && seen === "1", `gone=${gone} seen=${JSON.stringify(seen)}`);
  await page.send("Page.reload", {});
  await waitReady(90000);
  await sleep(2500);
  await leaveStandingBattle();
  await enterColonyTab();
  await sleep(5000);
  const again = await testIdPresent("settings-beat-card");
  leg("B3: dismissed is seen — a later login serves nothing", !again, `beat present=${again}`);
});

console.log(`\n[settings-door] ${results.filter((r) => r.ok).length}/${results.length} legs PASS · JS exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 6)) console.log(`[settings-door] exception: ${e}`);
process.exit(failures ? 1 : 0);
