// TARGETED DRIVE — DOOM BUGGY + SHIPS (owner-ordered Nov 6 2026).
// TEST-ONLY build; never poured by this script. Branch doom-buggy
// over b21011a.
//
// THE JOURNEY, all through the real UI on a fresh account (the road
// in is homeground-drive.mjs's, proven across its drives):
//   0.x sign up → found → settle (leave the guided battle twice,
//       walkthrough, appointment) so the home record exists.
//   S   seam-seed: chaingun pack + Defense Systems 3 + supplies +
//       ONE ready scout ship in the personal shipyard (mid-game
//       goods by seed, the exploration-scroll precedent; every
//       behavior under test is still driven through the real UI).
//   V1  the vehicle panel stands on the home ground; the parked
//       buggy reads its distance; the ship button proves the seed.
//   V2  mount → drive: speed reads live, the frame moves, third
//       person shows the painted buggy carrying the hero.
//   V3  load the chaingun pack onto the rack from the panel.
//   V4  deploy where the buggy stands → the save carries the
//       fielded record on a home plot, chair "ground", pack spent.
//   V5  step out, leave by the door law, re-enter (machines reset
//       to their parks by the door — the session seam, named).
//   V6  take the ship up: climb reads altitude; past the effective
//       ceiling the panel speaks the altitude law in plain words.
//   V7  third person: the ship's painted sprite aloft; LAND commits
//       the telegraphed descent (abort button + countdown stand in
//       for the shadow the screenshot frames); touchdown → parked;
//       step out.
//   V8  the mounted gun: call the first fight from the buggy, hold
//       the trigger (Space) — the Chorus count falls.
//   V9  run-over: drive the patrol down — the count falls again.
//   V10 leave by the door; exceptions tallied.
//
// The judge-level laws (no one-shots, Aegis-first, crush verdicts,
// pilot scaling) are pinned in vehicles.test.ts / ship-flight.test.ts
// / pilot-skills.test.ts — this drive proves the seams LIVE in the
// app: panel → judge → fight → save.
//
// Run: cd site && bun flow-check/doom-buggy-drive.mjs
// Ports are this crew's own (FLOW_PORT 4597 · CDP 9597); only this
// script's own PIDs are killed. Screenshots: flow-check/shots-doom-buggy/.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-burn-cascade/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4697);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-burn";
const W = 800, H = 1280;

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(6)} ${id.padEnd(6)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 260));
    try { await screenshot(page, `${SHOTS}/fail-${id.replace(/\./g, "_")}.png`); } catch {}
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
// COVERED-AWARE probes (adjutant-founding-drive's discipline,
// adopted after runs 1–5 graded DOM presence on stacked pages):
// an element counts only with a real rect, and a tap is refused
// when another element owns the point — elementFromPoint is the
// aim audit, every time.
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  const covered = !(top === el || el.contains(top));
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, covered, text: (el.textContent || '').trim().slice(0, 200) };
})()`);
const hitScrolled = async (id) => {
  await evaluate(page, `(() => { const b = document.querySelector('[data-testid="${id}"]'); if (b) b.scrollIntoView({ block: 'center', inline: 'center' }); })()`).catch(() => {});
  await sleep(450);
  return byTestId(id);
};
const tapTestId = async (id) => { const el = await hitScrolled(id); if (!el || el.covered) return false; await tap(page, el.x, el.y).catch(() => {}); return true; };
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(800);
  }
  console.log(`[buggy] waitFor TIMEOUT: ${label}`);
  return null;
}
const testIdPresent = async (id) => !!(await evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false));
const waitTestId = async (id, ms = 90000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await testIdPresent(id)) return true;
    await sleep(2000);
  }
  return false;
};
const testIdText = async (id) => (await evaluate(page, `document.querySelector('[data-testid="${id}"]')?.textContent ?? ""`).catch(() => "")) ?? "";
const VK = { KeyW: 87, KeyS: 83, KeyR: 82, KeyF: 70, Space: 32, ArrowLeft: 37, ArrowRight: 39 };
const KEYNAME = { Space: " ", KeyW: "w", KeyS: "s", KeyR: "r", KeyF: "f", ArrowLeft: "ArrowLeft", ArrowRight: "ArrowRight" };
const keyDown = (code) => page.send("Input.dispatchKeyEvent", { type: "keyDown", key: KEYNAME[code] ?? code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyUp = (code) => page.send("Input.dispatchKeyEvent", { type: "keyUp", key: KEYNAME[code] ?? code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyHold = async (code, ms) => { await keyDown(code); await sleep(ms); await keyUp(code); };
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
const walkHome = async (maxCycles = 44) => {
  let lastDist = null;
  let stalls = 0;
  for (let i = 0; i < maxCycles; i++) {
    if (!(await testIdPresent("home-ground-page"))) return true;
    const gateText = await evaluate(page, `document.querySelector('[data-testid="ground-door-gate"]')?.textContent ?? ""`).catch(() => "");
    const m = /([0-9]+(?:\.[0-9]+)?)\s*m/.exec(gateText ?? "");
    const dist = m ? Number(m[1]) : null;
    if (dist !== null && lastDist !== null) {
      if (dist >= lastDist - 0.5) stalls += 1; else stalls = 0;
    }
    if (dist !== null) lastDist = dist;
    if (stalls >= 2) { await keyHold("ArrowLeft", 1100); stalls = 0; lastDist = null; continue; }
    await keyHold("KeyW", 900);
    await sleep(350);
  }
  return !(await testIdPresent("home-ground-page"));
};
const openHomeGround = async () => {
  if (await testIdPresent("home-ground-page")) return { ok: true, method: "already-open" };
  const door = (await byTestId("cradle-home-ground-door").catch(() => null)) || (await byTestId("cradle-home-ground-door-fallback").catch(() => null));
  if (!door) return { ok: false, method: "no-door" };
  if (!door.covered) await tap(page, door.x, door.y).catch(() => {});
  if (await waitTestId("home-ground-page", 25000)) return { ok: true, method: "tap" };
  await evaluate(page, `document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]')?.click()`).catch(() => {});
  if (await waitTestId("home-ground-page", 60000)) return { ok: true, method: "dom-click (tap did not take)" };
  return { ok: false, method: "neither" };
};
const shotHash = async (name) => {
  const path = `${SHOTS}/${name}.png`;
  await screenshot(page, path);
  const buf = await readFile(path);
  return createHash("sha256").update(buf).digest("hex").slice(0, 16);
};

const coverInfo = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return top ? (top.getAttribute && (top.getAttribute('data-testid') || top.className || top.tagName)) : null;
})()`).catch(() => null);
const tapSmart = async (id) => {
  const el = await hitScrolled(id);
  if (!el) return false;
  if (!el.covered) { await tap(page, el.x, el.y).catch(() => {}); return true; }
  const pts = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="${id}"]');
    if (!el) return [];
    const r = el.getBoundingClientRect();
    const out = [];
    for (const fx of [0.15, 0.3, 0.7, 0.85]) for (const fy of [0.3, 0.7]) {
      const x = r.x + r.width * fx, y = r.y + r.height * fy;
      const top = document.elementFromPoint(x, y);
      if (top === el || el.contains(top)) out.push({ x, y });
    }
    return out;
  })()`).catch(() => []);
  if (pts && pts.length) { await tap(page, pts[0].x, pts[0].y).catch(() => {}); return true; }
  return false;
};

const walkHomeFacingAway = async () => {
  let closed = !(await testIdPresent("home-ground-page"));
  if (closed) return true;
  await keyHold("KeyS", 2600);
  for (let i = 0; i < 8 && !closed; i++) {
    closed = !(await testIdPresent("home-ground-page"));
    if (!closed) { await keyHold("KeyS", 800); await sleep(300); }
  }
  if (!closed) closed = await walkHome();
  return closed;
};
const chorusStanding = async () => {
  const t = await testIdText("ground-fight-hud");
  const m = /standing:\s*(\d+)/.exec(t);
  return m ? Number(m[1]) : null;
};

// ---------- boot (house pattern; this crew's ports only) ----------
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({
  password_manager: { enabled: false },
  profile: { password_manager_leak_detection: false },
  credentials_enable_service: false,
  autofill: { enabled: false },
}));
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[buggy] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[buggy] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => {
      const s = connect(443, process.env.FLOW_BIND_IP || "127.0.0.1");
      s.once("connect", () => { s.destroy(); resolve(true); });
      s.once("error", () => resolve(false));
    });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[buggy] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[buggy] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: W, height: H, dpr: 2 });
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

// ---------- save seam ----------
const ACCOUNT = "BurnCrew" + String(Date.now()).slice(-6);
const ACCOUNT_ID = ACCOUNT.toLowerCase();
const savePath = `${SITE_DIR}data/saves/${ACCOUNT_ID}.json`;
const readSave = async () => JSON.parse(await readFile(savePath, "utf-8"));
const activeState = (saves) => saves.games[saves.activeGameId];
const seedSave = async (mutate) => {
  const saves = await readSave();
  const st = activeState(saves);
  if (!st) throw new Error("no active game in the save to seed");
  mutate(st);
  await writeFile(savePath, JSON.stringify(saves, null, 2));
  await page.send("Page.reload", {});
  await sleep(6000);
};

// ---------- Journey 0 — the standard test player's road in ----------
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
    if (!stuck) return fail("sign-up inputs never stuck (hydration kept resetting them)");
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
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Buggy Cradle");
      await sleep(500);
      const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
      if (b) { await tap(page, b.x, b.y); await sleep(6000); }
    }
    if (await inGame()) break;
    await sleep(4000);
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  return pass(`account ${ACCOUNT} founded and in game; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// ---------- Journey 0.5 — settle the colony (adjutant-founding-
// drive's exact road at this shell generation): leave the guided
// battle by its own close (covered-aware), step away and back
// (nav-tab-troops → nav-tab-colony: a real tab CHANGE re-runs the
// place-entry effect), reload once (the door gate counts page
// loads), leave again, and the walkthrough fires into the clear
// air. Walk it through by walk-next, then the appointment card
// stands — take it by adjutant-appoint and wait for it to retire.
// Until this completes, the shell is guided and every later leg
// grades a half-open door (runs 1–5's whole education).
const leaveStandingBattle = async () => {
  let sceneGone = false;
  for (let i = 0; i < 10 && !sceneGone; i++) {
    const closeBtn = await hitScrolled("battle-scene-close").catch(() => null);
    if (!closeBtn) { sceneGone = true; break; }
    if (!closeBtn.covered) await tap(page, closeBtn.x, closeBtn.y);
    await sleep(1200);
    const still = await byTestId("battle-scene-close").catch(() => null);
    if (!still) sceneGone = true;
  }
  return sceneGone;
};
const enterColonyTab = async () => {
  await evaluate(page, `(() => { const b = document.getElementById('nav-tab-troops'); if (b) b.click(); })()`).catch(() => {});
  await sleep(1500);
  await evaluate(page, `(() => { const b = document.getElementById('nav-tab-colony'); if (b) b.click(); })()`).catch(() => {});
  await sleep(1200);
};
const hasBottomNav = () => evaluate(page, `!!document.querySelector('[data-testid="bottom-nav"]')`).catch(() => false);
await step("0.5", "settle: battle left, walkthrough walked, Vaskar appointed", async () => {
  if (!(await waitFor(() => hasBottomNav(), 90000, "game shell"))) return fail("the game shell never stood after founding");
  if (!(await leaveStandingBattle())) return fail("the guided battle would not leave by its own close");
  await enterColonyTab();
  await page.send("Page.reload", {});
  if (!(await waitFor(() => hasBottomNav(), 60000, "shell after reload"))) return fail("the shell never re-stood after the reload");
  await sleep(3000);
  if (!(await leaveStandingBattle())) return fail("the re-stood battle would not leave after reload");
  await enterColonyTab();
  // The walkthrough + appointment are graded by their own drives
  // (adjutant-founding, homeground); this drive walks them when
  // they fire and reports honestly when they do not — its legs
  // grade the VEHICLES, and runs 6–7 proved the ground legs stand
  // either way. (In this crew's runs the walkthrough has yet to
  // fire inside the settle window; it fired late, over the ground,
  // in run 5's frames. Filed as a probe observation, not a vehicle
  // verdict.)
  let tourNote = "walkthrough did not fire in the settle window";
  const walkCard = await waitFor(() => byTestId("walkthrough-card"), 45000, "cradle walkthrough");
  if (walkCard) {
    let walkGone = false;
    for (let i = 0; i < 14 && !walkGone; i++) {
      const card = await byTestId("walkthrough-card").catch(() => null);
      if (!card) { walkGone = true; break; }
      const next = await hitScrolled("walk-next").catch(() => null);
      if (next && !next.covered) await tap(page, next.x, next.y);
      else await sleep(1000);
      await sleep(800);
    }
    tourNote = walkGone ? "walkthrough completed" : "walkthrough stood but would not finish";
    if (walkGone) {
      const appt = await waitFor(() => byTestId("adjutant-appointment"), 30000, "appointment card");
      if (appt) {
        await tapTestId("adjutant-appoint");
        const retired = await waitFor(async () => ((await byTestId("adjutant-appointment")) ? null : true), 20000, "appointment card retires");
        tourNote += retired ? "; Vaskar appointed, card retired" : "; appointment taken, card lingered";
      } else tourNote += "; appointment did not stand";
    }
  }
  return pass(`battle left twice around a reload; shell settled; ${tourNote}`);
});

await step("S", "seam-seed: chaingun pack + Defense Systems 3 + a ready scout ship", async () => {
  // THE FULL SHAPE (runs 2–3's lessons): the colony save carries no
  // worldMap until a flush writes one, and a PARTIAL worldMap
  // ({ shipyard } alone) breaks the load — the session fell back to
  // the sign-up surface. Seed the map exactly as emptyWorldMap
  // makes it, with the personal shipyard attached the way
  // ensurePersonalShipyard attaches it, one ready scout aboard.
  await seedSave((st) => {
    st.defenseSystemsLevel = 3;
    st.turretPacks = { packs: { chaingun: 1 }, building: [], fielded: [] };
    st.resources = { ...(st.resources ?? {}), supplies: 5000 };
    st.worldMap = {
      lastActive: Date.now(),
      scoutTechResearched: false,
      probes: 0,
      inflight: [],
      reports: {},
      known: {},
      gleanRuns: [],
      visited: [],
      raids: [],
      raidWarnings: [],
      incomingRaids: [],
      seq: 1,
      shipyard: {
        queue: [],
        seq: 2,
        ships: [{ id: "ship-seam-1", class: "scout", raceId: st.race ?? "draconians", name: "Seam Scout", status: "ready" }],
      },
    };
  });
  const saves = await readSave();
  const st = activeState(saves);
  if (st.turretPacks?.packs?.chaingun !== 1) return fail("pack seed did not land");
  if ((st.worldMap?.shipyard?.ships ?? []).length !== 1) return fail("ship seed did not land on the save");
  if (!(await waitReady(60000)) || !(await inGame())) return fail("the seed reload knocked the session out of the game");
  await leaveStandingBattle();
  await enterColonyTab();
  return pass("full-shape worldMap seed (emptyWorldMap + attached shipyard, one ready scout); session survived the reload; the re-stood battle left again");
});
await step("G", "through the door: the home ground stands", async () => {
  // The door lives on the Colony place enterColonyTab leaves us on —
  // homeground-drive's 2.2 opens it from exactly here. (Run 1 of this
  // drive tapped a "Cradle" nav first and walked off the surface the
  // door stands on: probe defect, not a product defect.)
  const opened = await openHomeGround();
  if (!opened.ok) {
    const t = (await bodyText().catch(() => "")).replace(/\s+/g, " ").slice(0, 220);
    const cover = await coverInfo("cradle-home-ground-door").catch(() => null);
    const doorThere = await testIdPresent("cradle-home-ground-door").catch(() => false);
    return fail(`home ground page never opened (method: ${opened.method}); door present: ${doorThere}; cover at door center: ${cover}; surface reads: "${t}"`);
  }
  const gv = await waitFor(() => byTestId("ground-view"), 40000, "ground view");
  if (!gv) return fail("ground view never mounted within 40s");
  return pass(`opened by ${opened.method}`);
});


// ---------- BURN + CASCADE legs (Nov 9 2026) ----------
// Truth reads: the SAVE FILE (the server's own record — the machines
// block the ground view syncs home) + the supply chip's DOM text.
const saveMachines = async () => activeState(await readSave()).vehicleMachines ?? {};
const chipText = () => testIdText("ground-supply-count");
const noteText = () => testIdText("veh-note");
const driveArc = async (seconds) => {
  await keyDown("KeyW");
  const t0 = Date.now();
  let flip = false;
  while (Date.now() - t0 < seconds * 1000) {
    await keyDown(flip ? "ArrowLeft" : "ArrowRight");
    await sleep(1300);
    await keyUp(flip ? "ArrowLeft" : "ArrowRight");
    flip = !flip;
  }
  await keyUp("KeyW");
};
const reEnterGround = async () => {
  await leaveStandingBattle();
  await enterColonyTab();
  const opened = await openHomeGround();
  if (!opened.ok) return false;
  return !!(await waitFor(() => byTestId("ground-view"), 40000, "ground view"));
};
// SERVO WALK (doom-buggy S1's pattern): the mount gates are honest
// (buggy 9 m, ship 12 m) and the parks can stand outside them after
// a record restore — walk the readout down before tapping, with a
// rotate kick every few pulses so a wall's closest approach is not
// a stall. Returns the last distance read.
const servoToMachine = async (btnId, gate) => {
  const distOf = async () => {
    const t = await testIdText(btnId);
    const m = /(\d+)\s*m/.exec(t);
    return m ? Number(m[1]) : null;
  };
  let d = await distOf();
  if (d === null || d <= gate) return d;
  let lastKey = "KeyS";
  for (let i = 0; i < 40 && d !== null && d > gate; i++) {
    if (i > 0 && i % 6 === 0) { await keyHold("ArrowLeft", 450); await sleep(200); }
    await keyHold(lastKey, 1200);
    await sleep(350);
    const nd = await distOf();
    if (nd === null) break;
    if (nd > d + 1) lastKey = lastKey === "KeyS" ? "KeyW" : "KeyS";
    d = nd;
  }
  return d;
};
const mountBuggy = async () => {
  if (!(await waitTestId("vehicle-panel", 30000))) return false;
  const d = await servoToMachine("veh-mount-buggy", 9);
  if (d !== null && d > 9) return false;
  if (!(await tapTestId("veh-mount-buggy"))) return false;
  await sleep(1200);
  // the seat is proven by the chip standing (foot mode shows none)
  return !!(await waitTestId("ground-supply-count", 12000));
};

// ---------- DIAG (BURN_DIAG=1): how does the mount distance answer
// drags and keys from the entry spawn? Prints a table, then exits. --
if (process.env.BURN_DIAG === "1") {
  if (!(await testIdPresent("vehicle-panel"))) {
    const ok = await reEnterGround().catch(() => false);
    console.log(`[diag] reEnterGround -> ${ok}`);
  }
  await waitTestId("vehicle-panel", 30000).catch(() => {});
  const distOf = async (id) => {
    const t = await testIdText(id);
    const m = /(\d+)\s*m/.exec(t);
    return m ? Number(m[1]) : null;
  };
  console.log(`[diag] mount text: "${(await testIdText("veh-mount-buggy")).trim()}"`);
  console.log(`[diag] ship text: "${(await testIdText("veh-take-ship")).trim()}"`);
  const geo = await evaluate(page, `(() => { const c = document.querySelector('canvas'); const r = c ? c.getBoundingClientRect() : {x:0,y:0,width:800,height:600}; return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
  const { drag } = await import("./lib.mjs");
  const cx = geo.x + geo.w / 2, cy = geo.y + geo.h / 2;
  const probe = async (label, fn) => {
    await fn();
    await keyHold("KeyW", 2500);
    await sleep(400);
    console.log(`[diag] ${label}: buggy dist = ${await distOf("veh-mount-buggy")}`);
  };
  console.log(`[diag] start: buggy dist = ${await distOf("veh-mount-buggy")}`);
  await probe("walk, no drag", async () => {});
  await probe("drag LEFT 200px, walk", async () => { await drag(page, cx, cy, cx - 200, cy); await sleep(500); });
  await probe("drag LEFT 200px more, walk", async () => { await drag(page, cx, cy, cx - 200, cy); await sleep(500); });
  await probe("drag RIGHT 400px, walk", async () => { await drag(page, cx, cy, cx + 400, cy); await sleep(500); });
  await probe("drag RIGHT 200px more, walk", async () => { await drag(page, cx, cy, cx + 200, cy); await sleep(500); });
  await probe("KeyS walk (reverse?)", async () => { await keyHold("KeyS", 2500); await sleep(400); console.log(`[diag] after KeyS: dist = ${await distOf("veh-mount-buggy")}`); });
  process.exit(0);
}

await step("B0", "stamp: the served build IS this tree's HEAD", async () => {
  const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: SITE_DIR }).toString().trim();
  const sb = shellHealth?.serverBuild ?? "";
  if (!sb || sb.slice(0, 7) !== head.slice(0, 7)) {
    return fail(`serverBuild=${sb} vs HEAD=${head}`);
  }
  return pass(`serverBuild=${sb} · HEAD=${head.slice(0, 10)}`);
});

await step("P1", "chip: walk to her, mount — the seat reads the ACTIVE source aboard (Fuel 1, +1 Battery)", async () => {
  if (!(await mountBuggy())) return fail("mount failed");
  const chip = await chipText();
  if (!/Fuel/.test(chip)) return fail(`chip does not read Fuel: "${chip.trim()}"`);
  if (!/\b1\b/.test(chip)) return fail(`chip count is not the factory pack: "${chip.trim()}"`);
  if (!/Battery/.test(chip)) return fail(`chip sub-line does not name the reserve: "${chip.trim()}"`);
  await shotHash("p1-chip-fuel");
  return pass(`chip reads "${chip.trim().replace(/\s+/g, " ")}"`);
});

await step("P2", "burn: driving spends the active source in the server record", async () => {
  let before = null;
  for (let i = 0; i < 15 && !before; i++) {
    const m = await saveMachines();
    if (m.buggy?.power) before = m.buggy.power;
    else await sleep(2000);
  }
  if (!before) return fail("the save never carried a buggy power block (sync did not write it)");
  if (before.active !== "fuel") return fail(`a draconian machine's primary should be fuel, read ${before.active}`);
  await driveArc(26);
  await tapTestId("veh-dismount");
  await sleep(7000); // the record sync tick
  const m = await saveMachines();
  const after = m.buggy?.power;
  if (!after) return fail("the power block vanished from the save");
  if (!(after.fuel < before.fuel)) return fail(`no burn in the record: fuel ${before.fuel} -> ${after.fuel}`);
  if (after.battery !== before.battery) return fail(`the reserve moved while fuel burned: battery ${before.battery} -> ${after.battery}`);
  return pass(`fuel ${before.fuel.toFixed(4)} -> ${after.fuel.toFixed(4)} over ~26 s of driving; battery untouched at ${after.battery}`);
});

await step("P3", "cascade: a seeded near-dry tank switches her to battery, live", async () => {
  await seedSave((st) => {
    if (!st.vehicleMachines?.buggy) throw new Error("no buggy record to seed");
    st.vehicleMachines.buggy.power = { battery: 1, fuel: 0.003, active: "fuel" };
  });
  if (!(await reEnterGround())) return fail("ground never re-stood after the seed reload");
  if (!(await mountBuggy())) return fail("mount failed after seed");
  let chip = "";
  let switched = false;
  await keyDown("KeyW");
  for (let i = 0; i < 45 && !switched; i++) {
    await sleep(2000);
    chip = await chipText();
    if (/Battery/.test(chip)) switched = true;
  }
  await keyUp("KeyW");
  if (!switched) return fail(`chip never flipped to Battery in ~90 s (last: "${chip.trim()}")`);
  await shotHash("p3-chip-battery");
  await tapTestId("veh-dismount");
  await sleep(7000);
  const m = await saveMachines();
  const p = m.buggy?.power;
  if (!p) return fail("power block gone after the cascade");
  if (p.active !== "battery" || p.fuel !== 0) return fail(`record disagrees with the chip: ${JSON.stringify(p)}`);
  if (!(p.battery < 1)) return fail(`battery never burned after the switch: ${p.battery}`);
  return pass(`chip flipped to Battery; record: active=battery, fuel=0, battery=${p.battery.toFixed(4)}`);
});

await step("P4", "dead: both tanks dry — she refuses to move and SAYS why", async () => {
  await seedSave((st) => {
    if (!st.vehicleMachines?.buggy) throw new Error("no buggy record to seed");
    st.vehicleMachines.buggy.power = { battery: 0, fuel: 0, active: "fuel" };
  });
  if (!(await reEnterGround())) return fail("ground never re-stood after the seed reload");
  if (!(await mountBuggy())) return fail("mount failed after seed");
  const m0 = await saveMachines();
  const x0 = m0.buggy.x, z0 = m0.buggy.z;
  await keyHold("KeyW", 8000);
  const note = await noteText();
  if (!/dry/i.test(note)) return fail(`the refusal line never stood (note: "${note.trim()}")`);
  await shotHash("p4-dead-note");
  await tapTestId("veh-dismount");
  await sleep(7000);
  const m1 = await saveMachines();
  const drift = Math.hypot(m1.buggy.x - x0, m1.buggy.z - z0);
  if (drift > 0.5) return fail(`a dry machine MOVED ${drift.toFixed(2)} m`);
  return pass(`note reads "${note.trim().slice(0, 70)}"; drift ${drift.toFixed(2)} m`);
});

await step("P5", "wreck: a destroyed buggy refuses the seat in plain words", async () => {
  await seedSave((st) => {
    if (!st.vehicleMachines?.buggy) throw new Error("no buggy record to seed");
    st.vehicleMachines.buggy.destroyed = true;
    st.vehicleMachines.buggy.hull01 = 0;
    st.vehicleMachines.buggy.power = { battery: 1, fuel: 1, active: "fuel" };
  });
  if (!(await reEnterGround())) return fail("ground never re-stood after the seed reload");
  if (!(await waitTestId("vehicle-panel", 30000))) return fail("no vehicle panel");
  await tapTestId("veh-mount-buggy");
  await sleep(1200);
  const note = await noteText();
  if (!/wreck/i.test(note)) return fail(`the wreck refusal never stood (note: "${note.trim()}")`);
  await shotHash("p5-wreck-note");
  return pass(`note reads "${note.trim().slice(0, 70)}"`);
});

await step("P6", "ship: chip reads her tanks; flight burns fuel in the record", async () => {
  await seedSave((st) => {
    if (!st.vehicleMachines?.ship) throw new Error("no ship record to seed (she never stood)");
    st.vehicleMachines.ship.power = { battery: 1, fuel: 1, active: "fuel" };
    st.vehicleMachines.ship.mode = "parked";
    st.vehicleMachines.ship.hull01 = 1;
  });
  if (!(await reEnterGround())) return fail("ground never re-stood after the seed reload");
  if (!(await waitTestId("vehicle-panel", 30000))) return fail("no vehicle panel");
  const sd = await servoToMachine("veh-take-ship", 12);
  if (sd !== null && sd > 12) return fail(`the walk never closed on the ship (still ${sd} m)`);
  if (!(await tapTestId("veh-take-ship"))) return fail("take-ship tap missed");
  await sleep(1200);
  if (!(await testIdPresent("veh-altitude"))) return fail(`ship mode never stood (note: "${(await noteText()).trim()}")`);
  const chip = await chipText();
  if (!/Fuel/.test(chip)) return fail(`ship chip does not read Fuel: "${chip.trim()}"`);
  await keyDown("KeyR");
  await sleep(9000);
  await keyUp("KeyR");
  await keyDown("KeyW");
  await sleep(14000);
  await keyUp("KeyW");
  await sleep(7000); // a sync tick lands while she is aloft
  const m = await saveMachines();
  const p = m.ship?.power;
  if (!p) return fail("the ship's power block never reached the save");
  if (!(p.fuel < 1)) return fail(`no flight burn in the record: fuel=${p.fuel}`);
  await shotHash("p6-ship-aloft");
  return pass(`chip "${chip.trim().replace(/\s+/g, " ")}"; flight burn: fuel 1 -> ${p.fuel.toFixed(4)}`);
});

console.log("\n===== BURN + CASCADE DRIVE =====");
for (const r of results) console.log(`${r.status.padEnd(6)} ${r.id.padEnd(6)} ${r.name}${r.note ? " — " + r.note : ""}`);
console.log(`exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 6)) console.log(`  EXC ${e}`);
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`RESULT: ${results.length - fails}/${results.length} legs pass · ${fails} fail`);
process.exit(fails ? 1 : 0);
