// gleaning-drive.mjs — THE GLEANING drive (Nov 14 2026).
//
// The owner's order (Nov 13 2026 22:38): build gleaning for real —
// the explore card's Yes fields a party on the raid machinery, it
// flies the raid wire, works the husk, and hauls salvage home,
// capped by the hold; and the staleness race is REAL (intel ages —
// another gleaner may have beaten you to it).
//
// This drive proves it at phone size (390×844) on a fresh account:
//   found → seed two husks into the known book:
//     husk-1 "DEAD HAND" — intel promises 5,200 (5,000 supplies +
//       200 embers); truth holds 450 (400 + 50): the staleness race.
//     husk-2 "GONE BEFORE" — intel promises 800 supplies; truth 0:
//       the picked-clean arrival.
//   → World desk → DEAD HAND's card → Explore → the prompt names the
//   act → Yes: a GLEANING party stands on the desk panel, born bound
//   for the husk → assign the Scout, load 10 reavers → READY →
//   Launch Gleaning Run → the transit line names the gleaning run →
//   the War Room board counts it → (rig clock-walk: landsAt) →
//   WORKING, the panel's last-look promise stands → the board's
//   boots-abroad row names the work → (clock-walk: workEndsAt) →
//   returning → (clock-walk: returnedAt) → DONE: the salvage receipt
//   reads TOOK 450 with the shortfall line, the purse holds +50
//   embers, and the husk stands flipped to husk in the book.
//   → then husk-2's run end to end: TOOK 0 — "already picked clean".
//
// Clock-walks edit the save's stamps between legs (the rig's
// standing pattern — every transition itself is the engine's, on
// reload). Scaffolding (found/settle/boot) is the ops-board drive's,
// proven on this tree. Own loopback (127.0.0.129), own ports
// (serve 4850 · CDP 9759). Screenshots land in the goal files dir,
// never in the tree.
// Run: cd site && FLOW_CDP_PORT=9759 FLOW_BIND_IP=127.0.0.129 \
//   NO_PROXY=127.0.0.1,127.0.0.129,localhost bun flow-check/gleaning-drive.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile, readFile, readdir } from "node:fs/promises";
process.env.FLOW_BIND_IP = process.env.FLOW_BIND_IP || "127.0.0.129";
const { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } = await import("./lib.mjs");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const OUT = "/home/hatch/workspace/goals/deepspace-engine-game-code/files/gleaning-2026-11-14";
const PORT = 4850;
const BIND = process.env.FLOW_BIND_IP;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = {
  WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians",
  WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.",
  DEBUG_WORLD: "true",
};
const PROFILE = "/home/hatch/workspace/.flow-profile-gleaning";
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
    try { await screenshot(page, `${OUT}/fail-${id.replace(/\./g, "_")}.png`); } catch {}
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });
const flat = (x) => (x || "").replace(/\s+/g, " ").trim();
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
const tidText = (id) => evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); return e ? e.textContent.trim() : null; })()`).catch(() => null);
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
  console.log("[founding-diag] waitReady gave up; page text head:", JSON.stringify(lastText.slice(0, 300)));
  return false;
}
const inGame = async () => !!(await findBtn("World", true).catch(() => null));
const dismissCoach = async () => {
  for (let i = 0; i < 3; i++) {
    const cont = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="coach-continue"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
    if (!cont) break;
    await tap(page, cont.x, cont.y); await sleep(700);
  }
};
/** Dismiss every standing overlay that can eat a tap: the coach, the
 *  first-run notice, and the adjutant's card. The adjutant fires on
 *  ~45s of "stuck" — the drive's long panel waits trip it, and
 *  whether its card covers a given door is a timing race (run 6 lost
 *  it at the desk door). Called before every door. */
const dismissOverlays = async () => {
  await dismissCoach().catch(() => {});
  for (const label of ["Got it", "Not now"]) {
    const b = await findBtn(label, true).catch(() => null);
    if (b) { await tap(page, b.x, b.y); await sleep(700); }
  }
  // The first-visit walkthrough card re-stands after save-edit
  // reloads (the drive's file writes roll its seen-flag back) and
  // covers the desk's lower half — page it closed by its own Next.
  for (let i = 0; i < 4; i++) {
    if (!(await testIdPresent("walkthrough-card").catch(() => false))) break;
    const next = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="walk-next"]'); if (!e) return false; e.click(); return true; })()`).catch(() => false);
    if (!next) break;
    await sleep(700);
  }
};

// ---------- boot ----------
{
  const { connect } = await import("node:net");
  const held = await new Promise((resolve) => {
    const s = connect(443, BIND);
    s.once("connect", () => { s.destroy(); resolve(true); });
    s.once("error", () => resolve(false));
  });
  if (held) { console.error(`[sf] ${BIND}:443 is held by another process — aborting rather than disturbing it`); process.exit(3); }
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
  console.log("[sf] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/cv-serve.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, FLOW_CHDIR_SITE: "1", FLOW_API_LOG: `${SITE_DIR}.flow-api.log` } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
serverProc.stdout.on("data", (d) => process.stderr.write("[serve-out] " + d));
serverProc.on("exit", (c, sig) => console.log(`[sf] serve-dist EXIT code=${c} signal=${sig}`));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[sf] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/cv-tls.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: BIND } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
tlsProc.stdout.on("data", (d) => process.stderr.write("[tls-out] " + d));
tlsProc.on("exit", (c, sig) => console.log(`[sf] tls-front EXIT code=${c} signal=${sig}`));
await sleep(3000);
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[sf] /api/health: ${JSON.stringify(shellHealth).slice(0, 160)} (expected serverBuild=${EXPECT_BUILD})`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
proc.on("exit", (c, sig) => console.log(`[sf] chrome EXIT code=${c} signal=${sig}`));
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

const ACCOUNT = "Glean" + String(Date.now()).slice(-6);
let savePath = null;
async function readSave() {
  if (!savePath) return null;
  try { return JSON.parse(await readFile(savePath, "utf-8")); } catch { return null; }
}
async function readGame() {
  const raw = await readSave();
  if (!raw) return null;
  return raw.games?.[raw.activeGameId] ?? null;
}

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
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Glean Cradle");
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
    const closeBtn = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="battle-scene-close"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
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
    const next = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="walk-next"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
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

// ---------- seed helpers ----------
async function findSavePath() {
  const dir = `${SITE_DIR}data/saves`;
  const byName = `${dir}/${ACCOUNT.toLowerCase()}.json`;
  for (let attempt = 0; attempt < 20; attempt++) {
    try { await readFile(byName, "utf-8"); return byName; } catch {}
    await sleep(3000);
  }
  const files = await readdir(dir).catch(() => []);
  for (const f of files) {
    if (!f.endsWith(".json")) continue;
    try {
      const raw = JSON.parse(await readFile(`${dir}/${f}`, "utf-8"));
      const names = [raw.accountName, raw.username, raw.name];
      if (names.some((n) => typeof n === "string" && n.toLowerCase() === ACCOUNT.toLowerCase())) return `${dir}/${f}`;
    } catch {}
  }
  return null;
}
/** Edit the save's active game, reload, and wait until we're in game. */
async function editSave(fn, note = "") {
  const raw = JSON.parse(await readFile(savePath, "utf-8"));
  const st = raw.games[raw.activeGameId];
  if (!st) throw new Error("no active game in the save");
  fn(st);
  await writeFile(savePath, JSON.stringify(raw));
  await page.send("Page.reload", {});
  // Poll for the in-game surface. A loaded rig can take >30s to boot
  // the app after a reload (runs 2 and 5 both died here on a blank
  // snapshot while the failure screenshot, taken seconds later,
  // showed the app fully rendered) — poll up to ~90s, re-reload once
  // if the page stays empty.
  let back = false;
  for (let i = 0; i < 50 && !back; i++) {
    await sleep(3000);
    back = await inGame().catch(() => false);
    if (!back && i === 12) {
      const txt = await bodyText().catch(() => "");
      if (txt.trim().length < 40) await page.send("Page.reload", {}).catch(() => {});
    }
    if (!back && i === 30) {
      // A wedged renderer sometimes only unsticks on a hard
      // navigation (seen on the saturated-box runs: >90s blank,
      // rendered seconds after the drive gave up).
      await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => {});
    }
  }
  if (!back) {
    const peek = (await bodyText().catch(() => "")).replace(/\s+/g, " ").slice(0, 220);
    throw new Error(`not in game after save edit ${note} — page says: ${peek}`);
  }
  // A reload can re-stand the first-run notice and the adjutant's
  // first-visit card (both seen eating the lower screen in the run-5
  // failure shot) — dismiss them by their own buttons.
  await dismissOverlays().catch(() => {});
  // The reload may re-stand the guided battle / walkthrough beats.
  await leaveStandingBattle().catch(() => {});
  await enterColonyTab().catch(() => {});
}
const LOOT0 = { supplies: 0, embers: 0, fuel: 0, battery: 0, medkit: 0, mechkit: 0, armorkit: 0, hazmat: 0, shots: 0 };
let embersBeforeRun = 0;

await step("0.7", "seed: a ready Scout, 500 reavers, and two husks in the known book", async () => {
  const sp = await findSavePath();
  if (!sp) return fail(`no save file found for ${ACCOUNT} under data/saves`);
  savePath = sp;
  await editSave((st) => {
    const race = st.race ?? "draconians";
    st.worldMap = st.worldMap ?? {};
    st.worldMap.shipyard = st.worldMap.shipyard ?? { queue: [], ships: [], seq: 1 };
    st.worldMap.shipyard.ships = [{ id: "gl-ship-1", class: "scout", raceId: race, name: "Ashen Eye", status: "ready" }];
    st.troops = st.troops ?? { home: { roster: { cohorts: [], seq: 1 } } };
    st.troops.home = st.troops.home ?? { roster: { cohorts: [], seq: 1 } };
    st.troops.home.roster = st.troops.home.roster ?? { cohorts: [], seq: 1 };
    st.troops.home.roster.cohorts = [{ id: "c-reaver-gl", type: "reaver", tier: 1, count: 500, veterans: 0, musteredAt: Date.now(), xp: 0 }];
    st.troops.home.roster.seq = 99;
    const nowS = Date.now();
    st.worldMap.known = st.worldMap.known ?? {};
    // Husk 1 — the staleness race: intel promises 5,200; truth holds 450.
    st.worldMap.known["watchers-beta:col-husk-1"] = {
      id: "col-husk-1", serverId: "watchers-beta", ownerName: "DEAD HAND", race: "watchers",
      status: "abandoned", lastScouted: nowS,
      lootObserved: { ...LOOT0, supplies: 5000, embers: 200 },
      loot: { ...LOOT0, supplies: 400, embers: 50 },
      mercenaries: null,
    };
    // Husk 2 — intel promises 800; truth is already gone.
    st.worldMap.known["watchers-beta:col-husk-2"] = {
      id: "col-husk-2", serverId: "watchers-beta", ownerName: "GONE BEFORE", race: "watchers",
      status: "abandoned", lastScouted: nowS,
      lootObserved: { ...LOOT0, supplies: 800 },
      loot: { ...LOOT0 },
      mercenaries: null,
    };
    st.worldMap.seq = 40;
    st.resources = { ...(st.resources ?? {}), supplies: 9000, gas: 900 };
  }, "seed");
  const g = await readGame();
  embersBeforeRun = Math.floor(g?.resources?.embers ?? 0);
  const k1 = g?.worldMap?.known?.["watchers-beta:col-husk-1"];
  const k2 = g?.worldMap?.known?.["watchers-beta:col-husk-2"];
  const ship = (g?.worldMap?.shipyard?.ships ?? []).find((x) => x.id === "gl-ship-1");
  return k1?.lootObserved?.supplies === 5000 && k2?.lootObserved?.supplies === 800 && ship?.status === "ready"
    ? pass(`seeded + reloaded (embers before runs: ${embersBeforeRun})`)
    : fail(`seed verify: husk1=${JSON.stringify(k1?.lootObserved ?? null)} husk2=${JSON.stringify(k2?.lootObserved ?? null)} ship=${JSON.stringify(ship ?? null)}`);
});

// ---------- journey helpers ----------
const openWorldTab = async () => {
  await dismissOverlays().catch(() => {});
  await evaluate(page, `(() => { const b = document.querySelector('[data-testid="nav-world"]'); if (b) b.click(); })()`).catch(() => {});
  await sleep(2500);
  await dismissCoach().catch(() => {});
  if (await testIdPresent("world-stage").catch(() => false)) return true;
  const w = await findBtn("World", true).catch(() => null);
  if (w) { await tap(page, w.x, w.y); await sleep(2500); }
  return testIdPresent("world-stage").catch(() => false);
};
let lastDeskDiag = "";
const openDesk = async () => {
  if (await testIdPresent("world-desk").catch(() => false)) return true;
  for (let attempt = 0; attempt < 4; attempt++) {
    await dismissOverlays().catch(() => {});
    if (attempt % 2 === 1) {
      // DOM click: bypasses any covering overlay — separates
      // "the door is covered" from "the door's handler is dead".
      await evaluate(page, `(() => { const e = document.querySelector('[data-testid="world-desk-door"]'); if (e) e.click(); })()`).catch(() => {});
    } else {
      await tapTestId("world-desk-door");
    }
    await sleep(1500);
    if (await waitTestId("world-desk", 8000)) return true;
  }
  lastDeskDiag = await evaluate(page, `(() => {
    const door = document.querySelector('[data-testid="world-desk-door"]');
    const r = door ? door.getBoundingClientRect() : null;
    const ids = [...document.querySelectorAll('[data-testid]')].map(e => e.getAttribute('data-testid')).slice(0, 40).join(',');
    return 'door=' + (door ? ('rect ' + Math.round(r.x) + ',' + Math.round(r.y) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)) : 'ABSENT')
      + ' | testids: ' + ids + ' | text: ' + document.body.innerText.replace(/\\s+/g, ' ').slice(0, 180);
  })()`).catch((e) => `diag failed: ${e.message || e}`);
  return false;
};
const panelStatus = async () => {
  const t = await tidText("raid-panel");
  return flat(t);
};
const waitPanelText = async (re, ms = 60000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const t = await panelStatus().catch(() => "");
    if (re.test(t)) return t;
    await sleep(2000);
  }
  return null;
};
/** Open a known colony's card in the desk and return its detail text.
 *  The detail is addressed by its aria-label (the colony's marker
 *  name) — the first [role="dialog"] in the document is the DESK
 *  itself, which only masqueraded as the detail in early runs
 *  because its text contains the open detail's text. The card tap
 *  retries until the detail stands. */
const openColonyCard = async (ownerName) => {
  const detailText = () => evaluate(page, `(() => {
    const name = ${JSON.stringify(ownerName)};
    const d = [...document.querySelectorAll('[role="dialog"]')].find(x => (x.getAttribute('aria-label') || '').includes(name));
    return d ? d.textContent.replace(/\\s+/g, ' ').trim() : null;
  })()`).catch(() => null);
  for (let attempt = 0; attempt < 4; attempt++) {
    const standing = await detailText();
    if (standing) return standing;
    // No offsetParent gate: a below-fold card inside the desk's own
    // scroll container can report a null offsetParent until it has
    // been scrolled to — gating on it dead-locked the finder (the
    // card stood in the DOM the whole time, per the run-10 dump).
    const tapped = await evaluate(page, `(() => {
      const name = ${JSON.stringify(ownerName)};
      const b = [...document.querySelectorAll('button[aria-expanded]')].find(x => x.textContent.includes(name));
      if (!b) return null;
      b.scrollIntoView({ block: 'center' });
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, expanded: b.getAttribute('aria-expanded') };
    })()`).catch(() => null);
    if (!tapped) { await sleep(2000); continue; }
    if (tapped.expanded !== "true") {
      if (attempt >= 2 || tapped.w === 0) {
        // Coordinate taps are not landing — fire the card's own
        // click (still the player's button, through the DOM).
        await evaluate(page, `(() => {
          const name = ${JSON.stringify(ownerName)};
          const b = [...document.querySelectorAll('button[aria-expanded]')].find(x => x.textContent.includes(name));
          if (b) b.click();
        })()`).catch(() => {});
      } else {
        await tap(page, tapped.x, tapped.y);
      }
    }
    await sleep(1800);
  }
  lastDeskDiag = await evaluate(page, `(() => {
    const cards = [...document.querySelectorAll('button[aria-expanded]')].map(b => b.textContent.replace(/\\s+/g, ' ').trim().slice(0, 50)).join(' || ');
    const desk = document.querySelector('[data-testid="world-desk"]');
    return 'cards: [' + cards + '] | desk text head: ' + (desk ? desk.textContent.replace(/\\s+/g, ' ').slice(0, 260) : 'NO DESK');
  })()`).catch((e) => `card diag failed: ${e.message || e}`);
  return detailText();
};
/** Answer the explore prompt's Yes (the door that fields the party).
 *  The Explore button unmounts while the prompt stands, so an
 *  already-open prompt (G.1 leaves it open for its screenshot) is
 *  answered directly. */
const tapExploreYes = async () => {
  // The prompt lives in the colony detail (a dialog nested in the
  // desk's own dialog) — search every dialog for the Yes.
  const promptOpen = await evaluate(page, `(() => {
    return [...document.querySelectorAll('[role="dialog"]')].some(d =>
      [...d.querySelectorAll('button')].some(x => x.offsetParent && x.textContent.trim() === 'Yes'));
  })()`).catch(() => false);
  if (!promptOpen) {
    const explored = await evaluate(page, `(() => {
      for (const d of document.querySelectorAll('[role="dialog"]')) {
        const b = [...d.querySelectorAll('button')].find(x => x.textContent.trim() === 'Explore');
        if (b) { b.click(); return true; }
      }
      return false;
    })()`).catch(() => false);
    if (!explored) return "no Explore button";
    await sleep(1200);
  }
  const yesClicked = await evaluate(page, `(() => {
    for (const d of document.querySelectorAll('[role="dialog"]')) {
      const b = [...d.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Yes');
      if (b) { b.click(); return true; }
    }
    return false;
  })()`).catch(() => false);
  if (!yesClicked) return "no Yes button in the prompt";
  await sleep(3500);
  return null;
};
/** Assign the one Scout in the desk panel's ship picker (DOM click —
 *  coordinate taps inside the desk's scroll stack miss on this rig). */
const assignShip = async () => {
  const clicked = await evaluate(page, `(() => {
    const root = document.querySelector('[data-testid="raid-ship-picker"]');
    if (!root) return false;
    const b = [...root.querySelectorAll('button')].find(x => /Ashen Eye|Scout/i.test(x.textContent));
    if (!b) return false;
    b.scrollIntoView({ block: 'center' });
    b.click();
    return true;
  })()`).catch(() => false);
  if (!clicked) return false;
  await sleep(2500);
  return true;
};
/** Load N reavers through the panel's load row. */
const loadTroops = async (n) => {
  const ok = await setInput(`(() => { const root = document.querySelector('[data-testid="raid-panel"]'); if (!root) return null; const rows = [...root.querySelectorAll('input[type="number"]')]; return rows[0] ?? null; })()`, String(n));
  if (!ok) return false;
  await sleep(400);
  const clicked = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="raid-load-troops"]'); if (!b) return false; b.click(); return true; })()`).catch(() => false);
  if (!clicked) return false;
  await sleep(2500);
  return true;
};
/** DOM-click the panel's Launch Gleaning Run button. */
const clickLaunch = async () => {
  const clicked = await evaluate(page, `(() => {
    const root = document.querySelector('[data-testid="raid-panel"]');
    if (!root) return false;
    const b = [...root.querySelectorAll('button')].find(x => /Launch Gleaning Run/i.test(x.textContent));
    if (!b) return false;
    b.scrollIntoView({ block: 'center' });
    b.click();
    return true;
  })()`).catch(() => false);
  if (clicked) await sleep(3000);
  return clicked;
};
/** Edit + verify the stamp survived: the server persists its own
 *  advance (e.g. work completion writes the natural +5:00 return
 *  stamp) on its own cadence, and a persist landing after the rig's
 *  file edit clobbers it (run 4 lost exactly this race — the save
 *  ended with the natural stamp and the panel honestly kept
 *  "Returning"). Re-apply until the file holds the edited stamp. */
const editSaveVerified = async (fn, check, note) => {
  for (let attempt = 0; attempt < 3; attempt++) {
    await editSave(fn, note);
    await sleep(6000);
    const g = await readGame();
    if (g && check(g)) return true;
  }
  return false;
};
const stampNear = (raid, field) => !!raid && typeof raid[field] === "number" && raid[field] <= Date.now() + 30000;
const gleanRaid = async (which) => {
  const g = await readGame();
  const raids = (g?.worldMap?.raids ?? []).filter((r) => r.purpose === "glean");
  return raids[raids.length - (which ?? 1)] ?? raids[0] ?? null;
};
const openWarRoom = async () => {
  await dismissOverlays().catch(() => {});
  await evaluate(page, `(() => { const b = document.querySelector('[data-testid="nav-arena"]'); if (b) b.click(); })()`).catch(() => {});
  await sleep(2500);
  await dismissOverlays().catch(() => {});
  const door = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="arena-war-room"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
  if (door) { await tap(page, door.x, door.y); await sleep(2000); }
  if (await testIdPresent("war-room").catch(() => false)) return true;
  const wr = await findBtn(/War Room/i).catch(() => null);
  if (wr) { await tap(page, wr.x, wr.y); await sleep(2000); }
  return testIdPresent("war-room").catch(() => false);
};

// ---------- G.1 — the card: prompt names the act ----------
await step("G.1", "desk: DEAD HAND's card — Explore prompt names the gleaning party", async () => {
  if (!(await openWorldTab())) return fail("world stage never stood");
  if (!(await openDesk())) return fail(`the desk never opened — ${lastDeskDiag}`);
  const detail = await openColonyCard("DEAD HAND");
  if (!detail) return fail(`DEAD HAND's colony card never opened in the desk — ${lastDeskDiag}`);
  if (!/Scouts report supplies and materials remain/i.test(detail)) return fail(`card intel line missing — detail: ${detail.slice(0, 200)}`);
  // DOM click, dialog-scoped: coordinate taps inside the desk's
  // scroll stack have missed repeatedly on this rig (runs 6–11);
  // the button is the player's own — the flow is what's on trial.
  const explored = await evaluate(page, `(() => {
    const d = [...document.querySelectorAll('[role="dialog"]')].find(x => (x.getAttribute('aria-label') || '').includes('DEAD HAND'));
    if (!d) return false;
    const b = [...d.querySelectorAll('button')].find(x => x.textContent.trim() === 'Explore');
    if (!b) return false;
    b.click();
    return true;
  })()`).catch(() => false);
  if (!explored) return fail("no Explore button on the abandoned card");
  await sleep(1200);
  const prompt = await evaluate(page, `(() => { const d = [...document.querySelectorAll('[role="dialog"]')].find(x => (x.getAttribute('aria-label') || '').includes('DEAD HAND')); return d ? d.textContent.replace(/\\s+/g, ' ').trim() : ''; })()`).catch(() => "");
  await screenshot(page, `${OUT}/g1-card-prompt.png`);
  return /Send a gleaning party to work the husk/i.test(prompt)
    ? pass("prompt: “Send a gleaning party to work the husk?”")
    : fail(`prompt does not name the act — detail: ${prompt.slice(0, 220)}`);
});

// ---------- G.2 — Yes fields the party, bound for the husk ----------
await step("G.2", "Yes: a Gleaning Party stands on the panel, targeted at DEAD HAND", async () => {
  const err = await tapExploreYes().catch((e) => String(e.message || e));
  if (err) return fail(err);
  const t = await waitPanelText(/Gleaning Party/i, 30000);
  if (!t) return fail("no Gleaning Party title on the panel after Yes");
  if (!/TARGET/.test(t) || !/DEAD HAND/.test(t)) return fail(`readiness/target does not name the husk — panel: ${t.slice(0, 260)}`);
  await screenshot(page, `${OUT}/g2-party-formed.png`);
  return pass("panel title “Gleaning Party”, readiness names DEAD HAND");
});

// ---------- G.3+G.4 — field it: ship + troops → READY ----------
await step("G.3", "assign the Scout and load 10 reavers → READY TO LAUNCH", async () => {
  if (!(await assignShip())) return fail("the ship picker has no tappable Scout/Ashen Eye row");
  let t = await panelStatus();
  if (!/SHIPS — 1 assigned/i.test(t)) return fail(`ship not assigned — panel: ${t.slice(0, 260)}`);
  if (!(await loadTroops(10))) return fail("the load-troops row would not take 10 reavers");
  const receipt = flat(await tidText("raid-load-receipt"));
  if (!/Loaded 10 reaver/i.test(receipt)) return fail(`load receipt wrong — receipt: ${receipt}`);
  t = await panelStatus();
  if (!/READY TO LAUNCH/i.test(t)) return fail(`not ready — panel: ${t.slice(0, 300)}`);
  await screenshot(page, `${OUT}/g3-ready.png`);
  return pass("SHIPS 1 assigned · TROOPS 10/200 · READY TO LAUNCH");
});

// ---------- G.5 — launch: the transit line names the gleaning run ----------
await step("G.5", "Launch Gleaning Run: in transit; the transit line names the run", async () => {
  if (!(await clickLaunch())) return fail("no Launch Gleaning Run button on the panel");
  const t = await panelStatus();
  if (!/In transit/i.test(t)) return fail(`party not in transit — panel: ${t.slice(0, 260)}`);
  const line = flat(await tidText("transit-line-raid-out"));
  if (!/Gleaning run to DEAD HAND/i.test(line)) return fail(`transit line wrong — line: ${line}`);
  await screenshot(page, `${OUT}/g5-in-transit.png`);
  return pass(`transit line: “${line.slice(0, 80)}”`);
});

// ---------- G.6 — the Operations board counts the crossing ----------
await step("G.6", "War Room board: the crossing section carries the gleaning run", async () => {
  if (!(await openWarRoom())) return fail("war room never stood");
  if (!(await waitTestId("warroom-ops", 20000))) return fail("no operations board in the war room");
  const count = flat(await tidText("warroom-ops-count"));
  const line = flat(await tidText("opsboard-line-raid-out"));
  await screenshot(page, `${OUT}/g6-board-crossing.png`);
  if (!/operation/i.test(count)) return fail(`count line wrong — ${count}`);
  if (!/Gleaning run to DEAD HAND/i.test(line)) return fail(`board crossing line wrong — line: ${line}`);
  return pass(`board: ${count} · line “${line.slice(0, 70)}”`);
});

// ---------- G.7 — touchdown: WORKING, the promise stands ----------
await step("G.7", "clock-walk landsAt: the party works the husk; last-look promise stands", async () => {
  const raid = await gleanRaid();
  if (!raid) return fail("no glean party in the save");
  await editSave((st) => {
    const r = (st.worldMap.raids ?? []).find((x) => x.id === raid.id);
    if (r) r.landsAt = Date.now() + 4000;
  }, "landsAt");
  if (!(await openWorldTab())) return fail("world stage never stood after reload");
  if (!(await openDesk())) return fail("desk never opened after reload");
  const t = await waitPanelText(/Working the husk/i, 60000);
  if (!t) return fail(`party not working — panel: ${(await panelStatus()).slice(0, 260)}`);
  const work = flat(await tidText("glean-working"));
  await screenshot(page, `${OUT}/g7-working.png`);
  if (!/LAST LOOK PROMISED — 5,200 units/i.test(work)) return fail(`working block wrong — ${work}`);
  return pass(`working block: “${work.slice(0, 120)}”`);
});

// ---------- G.8 — the board's boots-abroad row names the work ----------
await step("G.8", "War Room board: boots-abroad row — “Gleaning at DEAD HAND”", async () => {
  const raid = await gleanRaid();
  if (!raid) return fail("no glean party in the save");
  if (!(await openWarRoom())) return fail("war room never stood");
  if (!(await waitTestId("warroom-ops", 20000))) return fail("no operations board");
  const row = flat(await tidText(`warroom-ops-fight-${raid.id}`));
  await screenshot(page, `${OUT}/g8-board-working.png`);
  if (!/Gleaning at DEAD HAND/i.test(row)) return fail(`board work row wrong — row: ${row}`);
  return pass(`board row: “${row.slice(0, 100)}”`);
});

// ---------- G.9 — work done → haul home → the salvage receipt ----------
await step("G.9", "clock-walk work + return: DONE — TOOK 450, shortfall spoken", async () => {
  const raid = await gleanRaid();
  if (!raid) return fail("no glean party in the save");
  await editSaveVerified((st) => {
    const r = (st.worldMap.raids ?? []).find((x) => x.id === raid.id);
    if (r) r.workEndsAt = Date.now() + 4000;
  }, (g) => stampNear((g.worldMap.raids ?? []).find((x) => x.id === raid.id), "workEndsAt"), "workEndsAt");
  if (!(await openWorldTab())) return fail("world stage never stood");
  if (!(await openDesk())) return fail("desk never opened");
  const back = await waitPanelText(/Hauling the salvage home/i, 60000);
  if (!back) return fail(`party not returning — panel: ${(await panelStatus()).slice(0, 260)}`);
  await editSaveVerified((st) => {
    const r = (st.worldMap.raids ?? []).find((x) => x.id === raid.id);
    if (r) r.returnedAt = Date.now() + 4000;
  }, (g) => stampNear((g.worldMap.raids ?? []).find((x) => x.id === raid.id), "returnedAt"), "returnedAt");
  if (!(await openWorldTab())) return fail("world stage never stood (2)");
  if (!(await openDesk())) return fail("desk never opened (2)");
  const done = await waitPanelText(/Gleaning done — salvage delivered/i, 60000);
  if (!done) return fail(`party not done — panel: ${(await panelStatus()).slice(0, 300)}`);
  const receipt = flat(await tidText("glean-receipt"));
  await screenshot(page, `${OUT}/g9-receipt.png`);
  const want = [/TOOK — 450 units/i, /Supplies — 400/i, /Embers — 50/i, /someone worked this husk before you/i];
  const missing = want.filter((re) => !re.test(receipt));
  if (missing.length) return fail(`receipt missing ${missing.map(String).join(", ")} — receipt: ${receipt.slice(0, 320)}`);
  return pass(`receipt: “${receipt.slice(0, 200)}”`);
});

// ---------- G.10 — the truth landed: purse + the husk flipped ----------
await step("G.10", "save truth: embers +50 landed; the husk stands picked; the log speaks", async () => {
  const g = await readGame();
  const embers = Math.floor(g?.resources?.embers ?? -1);
  const husk = g?.worldMap?.known?.["watchers-beta:col-husk-1"];
  const logLines = (g?.log ?? []).join("\n");
  if (embers !== embersBeforeRun + 50) return fail(`embers ${embers} != before ${embersBeforeRun} + 50`);
  if (husk?.status !== "husk") return fail(`husk-1 status=${husk?.status} (want husk)`);
  const left = Object.values(husk?.loot ?? {}).reduce((a, b) => a + (Number(b) || 0), 0);
  if (left !== 0) return fail(`husk-1 truth still holds ${left}`);
  if (!/someone worked this husk before you/i.test(logLines)) return fail("the colony log does not speak the staleness");
  return pass(`embers ${embersBeforeRun} → ${embers}; husk-1 flipped to husk, truth 0`);
});

/** Clock-walk one stamp for G.11 WITHOUT a page reload first: the
 *  client polls state every 4s and the server advances on fetch —
 *  if the file edit is picked up on that cadence, the party moves
 *  on its own (watch the save for the new status). The reload path
 *  (editSaveVerified) is the fallback: on this saturated box a
 *  reload boot can take minutes, and runs 11–13 each lost G.11 to
 *  exactly one such boot — never to a gleaning assertion. */
const walkStamp = async (raidId, field, expectStatus) => {
  const raw = JSON.parse(await readFile(savePath, "utf-8"));
  const st = raw.games[raw.activeGameId];
  const r = (st.worldMap.raids ?? []).find((x) => x.id === raidId);
  if (!r) return false;
  r[field] = Date.now() + 4000;
  await writeFile(savePath, JSON.stringify(raw));
  for (let i = 0; i < 10; i++) {
    await sleep(5000);
    const g = await readGame();
    const cur = (g?.worldMap?.raids ?? []).find((x) => x.id === raidId);
    if (cur?.status === expectStatus) return true;
  }
  return editSaveVerified((st2) => {
    const r2 = (st2.worldMap.raids ?? []).find((x) => x.id === raidId);
    if (r2) r2[field] = Date.now() + 4000;
  }, (g) => stampNear((g.worldMap.raids ?? []).find((x) => x.id === raidId), field), `walk-${field}`);
};

// ---------- G.11 — the picked-clean run on husk-2 ----------
await step("G.11", "husk-2 end to end: TOOK 0 — “already picked clean”, answered honestly", async () => {
  if (!(await openWorldTab())) return fail("world stage never stood");
  if (!(await openDesk())) return fail(`desk never opened — ${lastDeskDiag}`);
  const detail = await openColonyCard("GONE BEFORE");
  if (!detail) return fail(`GONE BEFORE's card never opened — ${lastDeskDiag}`);
  const err = await tapExploreYes().catch((e) => String(e.message || e));
  if (err) return fail(err);
  const t = await waitPanelText(/Gleaning Party/i, 30000);
  if (!t || !/GONE BEFORE/.test(t)) return fail(`second party not bound for GONE BEFORE — panel: ${(t ?? "").slice(0, 240)}`);
  if (!(await assignShip())) return fail("ship picker would not assign for run 2");
  if (!(await loadTroops(10))) return fail("troops would not load for run 2");
  const ready = await panelStatus();
  if (!/READY TO LAUNCH/i.test(ready)) return fail(`run 2 not ready — panel: ${ready.slice(0, 260)}`);
  if (!(await clickLaunch())) return fail("no Launch Gleaning Run for run 2");
  const raid = await gleanRaid();
  if (!raid) return fail("no second glean party in the save");
  if (!(await walkStamp(raid.id, "landsAt", "working"))) return fail("run 2 touchdown never processed");
  if (!(await openWorldTab())) return fail("world stage never stood (run 2)");
  if (!(await openDesk())) return fail("desk never opened (run 2)");
  const working = await waitPanelText(/Working the husk/i, 60000);
  if (!working) return fail(`run 2 not working — panel: ${(await panelStatus()).slice(0, 260)}`);
  if (!(await walkStamp(raid.id, "workEndsAt", "returning"))) return fail("run 2 work completion never processed");
  if (!(await openWorldTab())) return fail("world stage never stood (run 2b)");
  if (!(await openDesk())) return fail("desk never opened (run 2b)");
  const back = await waitPanelText(/Hauling the salvage home/i, 60000);
  if (!back) return fail(`run 2 not returning — panel: ${(await panelStatus()).slice(0, 260)}`);
  if (!(await walkStamp(raid.id, "returnedAt", "done"))) return fail("run 2 homecoming never processed");
  if (!(await openWorldTab())) return fail("world stage never stood (run 2c)");
  if (!(await openDesk())) return fail("desk never opened (run 2c)");
  const done = await waitPanelText(/Gleaning done — the husk was picked clean/i, 60000);
  if (!done) return fail(`run 2 not done-picked-clean — panel: ${(await panelStatus()).slice(0, 300)}`);
  const receipt = flat(await tidText("glean-receipt"));
  await screenshot(page, `${OUT}/g11-picked-clean.png`);
  if (!/TOOK — 0 units/i.test(receipt)) return fail(`run 2 receipt wrong — receipt: ${receipt.slice(0, 300)}`);
  if (!/already picked clean/i.test(receipt)) return fail(`run 2 receipt does not say picked clean — receipt: ${receipt.slice(0, 300)}`);
  return pass(`receipt: “${receipt.slice(0, 180)}”`);
});

// ---------- close-out ----------
const finalSave = await readGame();
const finalLog = (finalSave?.log ?? []).slice(-4).join(" | ");
const fails = results.filter((r) => r.status !== "PASS").length;
console.log(`\n[gleaning-drive] ${results.length - fails}/${results.length} steps passed · ${exceptions.length} page exceptions`);
console.log(`[gleaning-drive] colony log tail: ${finalLog}`);
await writeFile(`${OUT}/drive-results.json`, JSON.stringify({
  when: new Date().toISOString(), account: ACCOUNT, build: EXPECT_BUILD,
  steps: results, exceptions,
  counts: { total: results.length, failed: fails },
}, null, 2));
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails > 0 || exceptions.length > 0 ? 1 : 0);
