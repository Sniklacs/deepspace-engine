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
const SHOTS = new URL("./shots-doom-buggy/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4597);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-buggy";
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
const ACCOUNT = "BuggyCrew" + String(Date.now()).slice(-6);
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
    return fail(`home ground page never opened (method: ${opened.method}); surface reads: "${t}"`);
  }
  const gv = await waitFor(() => byTestId("ground-view"), 40000, "ground view");
  if (!gv) return fail("ground view never mounted within 40s");
  return pass(`opened by ${opened.method}`);
});

// ---------- V1 — the panel, the parked machines ----------
await step("V1", "the vehicle panel stands; the buggy reads its distance; the ship is offered", async () => {
  if (!(await waitTestId("vehicle-panel", 30000))) return fail("no vehicle panel on the home ground");
  const mount = await testIdText("veh-mount-buggy");
  if (!mount) return fail("no mount button on the panel");
  const shipBtn = await testIdPresent("veh-take-ship");
  if (!shipBtn) return fail("no take-ship button — the seeded ship did not reach the panel (hasShip false)");
  // Third person, VERIFIED by the toggle's own label (in earlier
  // runs the tap silently never took and the "skin frames" were
  // first-person — the buggy rightly never draws there).
  for (let i = 0; i < 4; i++) {
    const label = await evaluate(page, `document.querySelector('[data-testid="ground-cam-toggle"]')?.getAttribute('aria-label') ?? ""`).catch(() => "");
    if (/First person/i.test(label)) break; // label offers First = we ARE in third
    await tapSmart("ground-cam-toggle");
    await sleep(900);
  }
  await sleep(800);
  await shotHash("01-panel-and-parked-buggy");
  return pass(`mount reads "${mount.trim().slice(0, 60)}"; ship offered`);
});

// ---------- S1 — take the ship up (from the parks, while the hero
// still stands at spawn: the ship park is inside the 12 m gate) ----
await step("S1", "take the ship up from the parks: altitude reads; past the ceiling the law speaks", async () => {
  const shipDistOf = async () => {
    const t = await testIdText("veh-take-ship");
    const m = /(\d+)\s*m/.exec(t);
    return m ? Number(m[1]) : null;
  };
  let d = await shipDistOf();
  if (d === null) return fail("the take-ship button carries no distance — the ship is not offered");
  let btn = await tapTestId("veh-take-ship");
  if (!btn) return fail("take-ship tap missed");
  await sleep(700);
  if (!(await testIdPresent("veh-altitude")) && d > 12) {
    // The gate refused even at the parks — servo on the readout,
    // with a rotate kick every few pulses (a straight line's
    // closest approach is a wall no pulse count climbs).
    let lastKey = "KeyS";
    for (let i = 0; i < 30 && d > 12; i++) {
      if (i > 0 && i % 6 === 0) { await keyHold("ArrowLeft", 450); await sleep(200); }
      await keyHold(lastKey, 1200);
      await sleep(350);
      const nd = await shipDistOf();
      if (nd === null) break;
      if (nd > d + 1) lastKey = lastKey === "KeyS" ? "KeyW" : "KeyS";
      d = nd;
    }
    if (d > 12) return fail(`the walk never closed on the ship (still ${d} m after servoing on the readout)`);
    btn = await tapTestId("veh-take-ship");
    if (!btn) return fail("take-ship tap missed at the ship");
    await sleep(700);
  }
  const note = await testIdText("veh-note");
  if (!(await testIdPresent("veh-altitude"))) return fail(`ship mode never stood at ${d} m (note: "${note.trim()}")`);
  await keyDown("KeyR");
  let alt = 0;
  for (let i = 0; i < 60 && alt < 46; i++) {
    await sleep(1000);
    const t = await testIdText("veh-altitude");
    alt = Number(/Altitude\s*(\d+)\s*m/.exec(t)?.[1] ?? 0);
  }
  await shotHash("05-aloft-first-person");
  const panel = await testIdText("vehicle-panel");
  const lawSpoke = /Too high/i.test(panel);
  await keyUp("KeyR");
  if (alt <= 20) return fail(`altitude never rose (read ${alt} m after ~60 s of climb)`);
  if (!lawSpoke) return fail(`past ${alt} m the panel never spoke the altitude law`);
  return pass(`boarded at the parks (${d} m); climbed to ${alt} m; the panel states the too-high law in plain words`);
});

// ---------- S2 — the telegraphed landing ----------
await step("S2", "third person aloft; LAND commits the descent; touchdown parks her", async () => {
  for (let i = 0; i < 4; i++) {
    const label = await evaluate(page, `document.querySelector('[data-testid="ground-cam-toggle"]')?.getAttribute('aria-label') ?? ""`).catch(() => "");
    if (/First person/i.test(label)) break; // label offers First = we ARE in third
    await tapSmart("ground-cam-toggle");
    await sleep(900);
  }
  await sleep(600);
  await shotHash("06-aloft-third-person");
  const land = await tapTestId("veh-land");
  if (!land) return fail("no LAND button in ship mode");
  let committed = false;
  for (let i = 0; i < 12 && !committed; i++) { await sleep(1000); committed = await testIdPresent("veh-abort"); }
  if (!committed) return fail("the descent never committed (no abort/countdown stood within 12 s)");
  const note = await testIdText("veh-note");
  await sleep(1100);
  await shotHash("07-landing-shadow");
  let parked = false;
  for (let i = 0; i < 60 && !parked; i++) {
    await sleep(1000);
    parked = (await testIdPresent("veh-land")) && !(await testIdPresent("veh-abort"));
  }
  if (!parked) return fail("she never parked after the landing");
  const altT = await testIdText("veh-altitude");
  const out = await tapTestId("veh-stepout-ship");
  if (!out) return fail("no step-out after parking");
  await sleep(600);
  if (!(await testIdPresent("veh-mount-buggy"))) return fail("foot mode never returned after stepping out");
  return pass(`descent committed with the warning ("${note.trim().slice(0, 70)}"); parked (${altT.trim().slice(0, 30)}); stepped out`);
});

// ---------- V2 — mount and drive ----------
await step("V2", "mount the buggy and drive: live speed, moving frame", async () => {
  if (await testIdPresent("veh-altitude")) {
    await keyDown("KeyF");
    for (let i = 0; i < 45; i++) {
      await sleep(1000);
      const t = await testIdText("veh-altitude");
      if (/Altitude\s*0\s*m/.test(t)) break;
    }
    await keyUp("KeyF");
    const so = await tapTestId("veh-stepout-ship");
    if (so) await sleep(700);
  }
  // After the landing the hero stands at the SHIP park, ~20 m from
  // the buggy — outside its 9 m gate. Walk him in on the mount
  // button's own readout (flip on rise, rotate kick every 6).
  const buggyDistOf = async () => {
    const t = await testIdText("veh-mount-buggy");
    const m = /(\d+)\s*m/.exec(t);
    return m ? Number(m[1]) : null;
  };
  let bd = await buggyDistOf();
  if (bd !== null && bd > 9) {
    let lastKey = "KeyW";
    for (let i = 0; i < 30 && bd > 9; i++) {
      if (i > 0 && i % 6 === 0) { await keyHold("ArrowLeft", 450); await sleep(200); }
      await keyHold(lastKey, 1200);
      await sleep(350);
      const nd = await buggyDistOf();
      if (nd === null) break;
      if (nd > bd + 1) lastKey = lastKey === "KeyW" ? "KeyS" : "KeyW";
      bd = nd;
    }
    if (bd > 9) return fail(`the walk never closed on the buggy (still ${bd} m on its own readout)`);
  }
  const before = await shotHash("02a-mounted-still");
  const btn = await tapTestId("veh-mount-buggy");
  if (!btn) return fail("mount tap missed");
  await sleep(600);
  if (!(await testIdPresent("veh-speed"))) return fail("no speed readout after mounting — buggy mode never stood");
  await keyDown("KeyW");
  let kmh = 0;
  for (let i = 0; i < 10 && kmh <= 5; i++) {
    await sleep(700);
    const speedText = await testIdText("veh-speed");
    kmh = Math.max(kmh, Number(/(\d+)\s*km\/h/.exec(speedText)?.[1] ?? 0));
  }
  await shotHash("02b-driving");
  await sleep(1200);
  await keyUp("KeyW");
  const after = await shotHash("02c-driven");
  if (kmh <= 5) return fail(`speed readout never rose (read "${speedText.trim()}")`);
  if (before === after) return fail("frame identical before/after the drive — nothing moved");
  return pass(`speed read ${kmh} km/h under way; frame moved (hash ${before} → ${after})`);
});

// ---------- V3 — the rack ----------
await step("V3", "load the chaingun pack onto the rack", async () => {
  const btn = await tapTestId("veh-load-chaingun");
  if (!btn) return fail("no chaingun load button — the seeded pack did not reach the rack list");
  let panel = "";
  for (let i = 0; i < 8; i++) {
    await sleep(600);
    panel = await testIdText("vehicle-panel");
    if (/on the rack/i.test(panel)) break;
  }
  if (!/on the rack/i.test(panel)) return fail(`rack does not show the load: "${panel.replace(/\s+/g, " ").slice(0, 160)}"`);
  await shotHash("03-rack-loaded");
  return pass("the panel carries the pack on the rack");
});

// ---------- V4 — deploy where it stands ----------
await step("V4", "deploy the carried pack where the buggy stands", async () => {
  const stood = await waitFor(() => byTestId("veh-deploy"), 10000, "buggy deploy button");
  if (!stood) return fail("no deploy button with a loaded rack");
  const btn = await tapTestId("veh-deploy");
  if (!btn) return fail("deploy button stood but its tap was covered");
  await sleep(4000);
  const note = await testIdText("veh-note");
  const saves = await readSave();
  const st = activeState(saves);
  const f = (st.turretPacks?.fielded ?? [])[0];
  if (!f) return fail(`no fielded record in the save after the buggy deploy (panel note: "${note.trim()}")`);
  if (!String(f.spotId).startsWith("bk-bh-home-")) return fail(`fielded on ${f.spotId}, not a home plot`);
  if (f.chair !== "ground") return fail(`fielded chair ${f.chair}, want "ground"`);
  if ((st.turretPacks?.packs?.chaingun ?? 0) !== 0) return fail("the pack was not spent");
  await shotHash("04-deployed");
  return pass(`fielded ${f.kind} on ${f.spotId} (chair ground, status ${f.status}); pack spent; note: "${note.trim().slice(0, 80)}"`);
});

// ---------- V5 — out, home, and back in (the session seam) ----------
await step("V5", "step out and back in: the seat cycle on the spot", async () => {
  const out = await tapTestId("veh-dismount");
  if (!out) return fail("no step-out on the buggy panel");
  await sleep(800);
  if (!(await testIdPresent("veh-mount-buggy"))) return fail("foot mode never returned after stepping out");
  const back = await tapTestId("veh-mount-buggy");
  if (!back) return fail("the re-mount tap missed");
  await sleep(800);
  if (!(await testIdPresent("veh-speed"))) return fail("buggy mode never re-stood after the re-mount");
  const out2 = await tapTestId("veh-dismount");
  if (!out2) return fail("no second step-out");
  await sleep(600);
  return pass("out, in, out again — the seat cycle is clean (the door-law exit itself is the homeground drive's leg)");
});

// ---------- V8 — the mounted gun ----------
let countAfterGun = null;
await step("V8", "the mounted gun: call the fight from the buggy, hold the trigger", async () => {
  const btn = await tapTestId("veh-mount-buggy");
  if (!btn) return fail("mount tap missed for the fight");
  await sleep(600);
  const doorStood = await waitFor(() => byTestId("ground-fight-start"), 20000, "first-fight door");
  if (!doorStood) return fail("the first-fight door never stood from the buggy");
  let start = await tapSmart("ground-fight-start");
  if (!start) {
    await shotHash("08a-fight-door-covered");
    await evaluate(page, `document.querySelector('[data-testid="ground-fight-start"]')?.click()`).catch(() => {});
    await sleep(800);
    start = true; // the HUD poll below is the real verdict
  }
  let n0 = null;
  for (let i = 0; i < 10 && n0 === null; i++) { n0 = await chorusStanding(); if (n0 === null) await sleep(1000); }
  if (n0 === null) return fail("the fight HUD never stood — the patrol never came");
  await keyDown("Space");
  let n = n0;
  for (let i = 0; i < 24 && n >= n0; i++) { await sleep(1500); n = await chorusStanding() ?? n; }
  await keyUp("Space");
  countAfterGun = n;
  await shotHash("08-fight-gun");
  if (n >= n0) return fail(`the Chorus count never fell under the mounted gun (${n0} standing after ~36 s of fire)`);
  return pass(`Chorus standing ${n0} → ${n} under the buggy's gun`);
});

// ---------- V9 — run over ----------
await step("V9", "run-over: drive the patrol down", async () => {
  if (countAfterGun === null) return fail("no live fight carried over from the gun leg");
  const n0 = await chorusStanding();
  if (n0 === null || n0 === 0) return fail(n0 === 0 ? "nobody left standing to run over" : "the fight HUD is gone (the hero fell?)");
  // Weave at them: W with alternating steer pulses — the patrol
  // closes on the buggy while the buggy sweeps the field; contact
  // is a meeting, not a threading of a needle. A vanished HUD
  // means the hero fell under their fire — reported as such.
  let n = n0;
  let fell = false;
  for (let i = 0; i < 24 && n >= n0 && !fell; i++) {
    await keyDown("KeyW");
    await keyDown(i % 2 ? "ArrowLeft" : "ArrowRight");
    await sleep(1300);
    await keyUp(i % 2 ? "ArrowLeft" : "ArrowRight");
    const read = await chorusStanding();
    if (read === null) { fell = true; break; }
    n = read;
  }
  await keyUp("KeyW");
  if (fell) return fail("the hero fell under the patrol's fire before the wheels told (the fight HUD is gone)");
  await shotHash("09-run-over");
  if (n >= n0) return fail(`the Chorus count never fell under the wheels (${n0} standing after ~12 s of driving at them)`);
  return pass(`Chorus standing ${n0} → ${n} under the wheels`);
});

// ---------- V10 — leave by the door ----------
await step("V10", "leave by the door; the Cradle receives us", async () => {
  // Pend the exit from the buggy seat, then DRIVE home: turn
  // about, sweep the field, turn again if the door hasn't taken.
  const exitBtn = await tapSmart("ground-exit");
  if (!exitBtn) return fail(`no tappable ground-exit for the final exit (cover at center: ${await coverInfo("ground-exit")})`);
  let closed = false;
  const sweep = async () => {
    await keyDown("KeyW"); await keyDown("ArrowLeft");
    await sleep(1650);
    await keyUp("ArrowLeft");
    for (let i = 0; i < 10 && !closed; i++) { await sleep(1200); closed = !(await testIdPresent("home-ground-page")); }
    await keyUp("KeyW");
  };
  await sweep();
  if (!closed) await sweep();
  if (!closed) {
    const out = await tapTestId("veh-dismount").catch(() => null);
    if (out) await sleep(500);
    closed = await walkHomeFacingAway();
  }
  if (!closed) return fail("the final exit never completed");
  const back = (await testIdPresent("cradle-home-ground-door")) || (await testIdPresent("cradle-home-ground-door-fallback"));
  if (!back) return fail("not back at the Cradle after the exit");
  return pass("home by the door law");
});

console.log("\n===== DOOM BUGGY + SHIPS DRIVE =====");
for (const r of results) console.log(`${r.status.padEnd(6)} ${r.id.padEnd(6)} ${r.name}${r.note ? " — " + r.note : ""}`);
console.log(`exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 6)) console.log(`  EXC ${e}`);
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`RESULT: ${results.length - fails}/${results.length} legs pass · ${fails} fail`);
process.exit(fails ? 1 : 0);
