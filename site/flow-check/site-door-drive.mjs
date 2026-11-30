// site-door-drive.mjs — THE SITE-DOOR drive (Nov 14 2026).
//
// MODE=repro (on the UNFIXED tree): found → enter site A → strand the
// visit (reload the tab; the visit never closes) → try site B →
// capture the refusal that names nothing over the black page.
// MODE=proof (on the FIXED tree): the full proof —
//   P1 the bench folds when the ground is tapped (scene primary);
//   P2 a normal visit end-to-end still works (enter, stock, door out);
//   P3 the refusal NAMES the occupying site + world, the refused page
//      RENDERS site B, and the GO door lands on site A's ground —
//      step out there, then B opens;
//   P4 strand a visit, CROSS to the Grays (probe + fly, the solo-
//      flight drive's road): the landing reconciles the visit with
//      a receipt in the colony log, and a charted site on the far
//      world ENTERS.
// Scaffolding (found/settle/seed/probe) is the solo-flight + site-
// ground drives', proven on this tree. Own loopback 127.0.0.127,
// own ports (serve 4827 · census 4828 · CDP 9757). 390×844.
// Run: cd site && FLOW_CDP_PORT=9757 FLOW_BIND_IP=127.0.0.127 \
//   NO_PROXY=127.0.0.1,127.0.0.127,localhost SITE_DOOR_MODE=repro \
//   bun flow-check/site-door-drive.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile, readFile, readdir } from "node:fs/promises";
process.env.FLOW_BIND_IP = process.env.FLOW_BIND_IP || "127.0.0.127";
const { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } = await import("./lib.mjs");
const { planetScreenPositions } = await import("../src/game/system-view.ts");

const MODE = process.env.SITE_DOOR_MODE || "proof";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const OUT = "/home/hatch/workspace/goals/deepspace-engine-game-code/files/site-door-2026-11-14";
const PORT = 4827;
const CENSUS_PORT = 4828;
const BIND = process.env.FLOW_BIND_IP;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const SHARED_SECRET = "site-door-drive-secret";
const WORLD_ENV = {
  WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians",
  WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.",
  DEBUG_WORLD: "true",
  RAID_SHARED_SECRET: SHARED_SECRET,
  WORLD_REGISTRY_JSON: JSON.stringify([{ worldId: "grays-world", url: `http://${BIND}:${CENSUS_PORT}`, raceLock: "grays" }]),
};
const PROFILE = `/home/hatch/workspace/.flow-profile-site-door-${MODE}`;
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
    try { await screenshot(page, `${OUT}/${MODE}-fail-${id.replace(/\./g, "_")}.png`); } catch {}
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
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  el.scrollIntoView({ block: 'center', inline: 'center' });
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height,
    text: (el.textContent || '').trim().slice(0, 240), disabled: !!el.disabled };
})()`).catch(() => null);
const testIdPresent = async (id) => !!(await evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false));
const tapTestId = async (id) => {
  const el = await byTestId(id);
  if (!el) return null;
  await tap(page, el.x, el.y).catch(() => {});
  return el;
};
const waitTestId = async (id, ms = 30000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await testIdPresent(id)) return true; await sleep(1200); }
  return false;
};
const tidText = (id) => evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); return e ? e.textContent.trim() : null; })()`).catch(() => null);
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

// ---------- save staging ----------
let savePath = null;
async function findSavePath(account) {
  const dir = `${SITE_DIR}data/saves`;
  const byName = `${dir}/${account.toLowerCase()}.json`;
  for (let attempt = 0; attempt < 20; attempt++) {
    try { await readFile(byName, "utf-8"); return byName; } catch {}
    await sleep(2500);
  }
  const files = await readdir(dir).catch(() => []);
  for (const f of files) {
    if (!f.endsWith(".json")) continue;
    try {
      const raw = JSON.parse(await readFile(`${dir}/${f}`, "utf-8"));
      const names = [raw.accountName, raw.username, raw.name];
      if (names.some((n) => typeof n === "string" && n.toLowerCase() === account.toLowerCase())) return `${dir}/${f}`;
    } catch {}
  }
  return null;
}
async function readGame() {
  if (!savePath) return null;
  try {
    const raw = JSON.parse(await readFile(savePath, "utf-8"));
    return raw.games?.[raw.activeGameId] ?? null;
  } catch { return null; }
}
async function editSave(fn) {
  const raw = JSON.parse(await readFile(savePath, "utf-8"));
  fn(raw.games[raw.activeGameId], raw);
  await writeFile(savePath, JSON.stringify(raw));
}

// ---------- boot ----------
{
  const { connect } = await import("node:net");
  const held = await new Promise((resolve) => {
    const s = connect(443, BIND);
    s.once("connect", () => { s.destroy(); resolve(true); });
    s.once("error", () => resolve(false));
  });
  if (held) { console.error(`[sd] ${BIND}:443 is held by another process — aborting rather than disturbing it`); process.exit(3); }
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

const censusProc = spawn("bun", ["flow-check/grays-census-standin.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, WORLD_ID: "grays-world", RAID_SHARED_SECRET: SHARED_SECRET, GRAYS_CENSUS_PORT: String(CENSUS_PORT), FLOW_BIND_IP: BIND } });
censusProc.stderr.on("data", (d) => process.stderr.write("[census-err] " + d));
let censusUp = false;
for (let i = 0; i < 30 && !censusUp; i++) {
  try {
    const r = await fetch(`http://${BIND}:${CENSUS_PORT}/api/world-census`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ secret: SHARED_SECRET }) });
    const j = await r.json().catch(() => null);
    censusUp = r.ok && j?.census?.worldId === "grays-world" && Array.isArray(j?.census?.sites) && j.census.sites.length > 0;
    if (censusUp) console.log(`[sd] census stand-in up: ${j.census.sites.length} sites, first=${j.census.sites[0]?.name} T${j.census.sites[0]?.tier}`);
  } catch { await sleep(1000); }
}
if (!censusUp) { console.error("[sd] census stand-in never answered"); censusProc.kill("SIGKILL"); process.exit(2); }

if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[sd] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, FLOW_CHDIR_SITE: "1" } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[sd] dist server never came up"); serverProc.kill("SIGKILL"); censusProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: BIND } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(3000);
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[sd] /api/health: ${JSON.stringify(shellHealth).slice(0, 160)} (tree HEAD=${EXPECT_BUILD}, mode=${MODE})`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} try { censusProc.kill("SIGKILL"); } catch {} });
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

// ---------- founding scaffolding (solo-flight pattern) ----------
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
const ACCOUNT = "Sitedoor" + MODE + String(Date.now()).slice(-6);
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
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Door Cradle");
      await sleep(500);
      const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
      if (b) { await tap(page, b.x, b.y); await sleep(6000); }
    }
    await placeColony().catch(() => false);
    if (await inGame()) break;
    await sleep(4000);
  }
  if (!(await inGame())) return fail("never reached the in-game surface");
  savePath = await findSavePath(ACCOUNT);
  if (!savePath) return fail("no save file for the new account");
  return pass(`account ${ACCOUNT} founded; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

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
  await evaluate(page, `(() => { const b = document.getElementById('nav-tab-troops'); if (b) b.click(); })()`).catch(() => {});
  await sleep(1500);
  await evaluate(page, `(() => { const b = document.getElementById('nav-tab-colony'); if (b) b.click(); })()`).catch(() => {});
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

if (MODE === "proof") {
  await step("0.7", "seed: scout tech + 2 probes + stocked + ready scout ship at home", async () => {
    const g0 = await readGame();
    if (!g0) return fail("no active game in the save");
    await editSave((st) => {
      st.worldMap = st.worldMap ?? {};
      st.worldMap.shipyard = st.worldMap.shipyard ?? { queue: [], ships: [], seq: 1 };
      st.worldMap.shipyard.ships = [{ id: "site-door-scout", class: "scout", raceId: st.race ?? "draconians", name: "Door Eye", status: "ready" }];
      st.worldMap.scoutTechResearched = true;
      st.worldMap.probes = 2;
      st.resources = { ...(st.resources ?? {}), supplies: 9000, gas: 900 };
      st.vehicleMachines = { buggy: null, ship: { groundId: "bh-home", x: 0, z: 122.6, heading: 0, mode: "parked", hull01: 1, pilotHeroId: null, airMinutes: 0 } };
    });
    await page.send("Page.reload", {});
    await sleep(9000);
    if (!(await inGame())) return fail("not in game after seed reload");
    return pass("seeded + reloaded");
  });
}

// ---------- shell + circuit helpers (site-ground pattern) ----------
const dismissCard = async () => {
  for (let i = 0; i < 6; i++) {
    const t = await bodyText().catch(() => "");
    if (!/FIRST VISIT/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const btns = [...document.querySelectorAll('button')].filter(b => b.offsetParent && b.textContent.trim() === '✕');
      for (const b of btns) {
        let el = b;
        for (let d = 0; d < 6 && el; d++) {
          el = el.parentElement;
          if (el && /FIRST VISIT/i.test(el.textContent || '') && (el.textContent || '').length < 2500) {
            const r = b.getBoundingClientRect();
            return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
          }
        }
      }
      return null;
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(900);
  }
};
async function reachShell() {
  await dismissCard();
  for (let i = 0; i < 8; i++) {
    const close = await byTestId("battle-scene-close").catch(() => null);
    if (!close) break;
    const got = await findBtn("Got it", true).catch(() => null);
    if (got) { await tap(page, got.x, got.y); await sleep(600); }
    await tap(page, close.x, close.y);
    await sleep(1500);
  }
  await dismissCard();
  for (let i = 0; i < 4; i++) {
    const meet = await byTestId("adjutant-meet").catch(() => null);
    if (!meet) break;
    await tapTestId("adjutant-meet-next").catch(() => null);
    await sleep(700);
    await tapTestId("adjutant-meet-done").catch(() => null);
    await sleep(1000);
  }
  if (!(await tapTestId("nav-colony"))) {
    const cradle = (await findBtn("Cradle", true).catch(() => null)) || (await findBtn(/Cradle/i).catch(() => null));
    if (cradle) { await tap(page, cradle.x, cradle.y); }
  }
  await sleep(1500);
  await dismissCard();
}
async function openCircuit() {
  if (await testIdPresent("site-ground-page")) return false;
  if (!(await tapTestId("nav-circuit"))) {
    const c = await findBtn(/Circuit/i).catch(() => null);
    if (c) { await tap(page, c.x, c.y); await sleep(2000); }
  }
  await sleep(3000);
  await dismissCard();
  return (await evaluate(page, `document.querySelectorAll('g.circuit-node').length`).catch(() => 0)) > 3;
}
/** Quiet-ground preference for the PROOF legs (probe lesson, proof
 *  runs 1–3): the first node with a door is Boneyard Ranges — a
 *  Burning-Rim front with a standing Chorus line at the spawn, and
 *  the hero FELL mid-walk three runs running (the Fall is the game
 *  working as designed; a door test is not a combat patrol). The
 *  walking legs stand on the quiet southern grounds instead. */
const QUIET = /Cinder Farms|Hearth Lanes/i;
/** Open the sheet of the first circuit node (optionally skipping a
 *  label) whose sheet carries the site door. Returns its label.
 *  With `prefer`, matching labels are tried before all others. */
async function openSiteSheet(skipLabel = null, prefer = null) {
  const all = await evaluate(page, `[...document.querySelectorAll('g.circuit-node')].map(n => n.getAttribute('aria-label') || '')`);
  const labels = prefer ? [...all.filter((l) => prefer.test(l)), ...all.filter((l) => !prefer.test(l))] : all;
  for (const label of labels) {
    if (skipLabel && label === skipLabel) continue;
    const pt = await evaluate(page, `(() => {
      const g = [...document.querySelectorAll('g.circuit-node')].find(n => (n.getAttribute('aria-label') || '') === ${JSON.stringify(label)});
      if (!g) return null;
      const r = g.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    if (!pt) continue;
    await tap(page, pt.x, pt.y);
    const door = await waitTestId("site-enter-door", 6000);
    if (door) return label;
    await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && (x.textContent.trim() === '✕' || /close/i.test(x.getAttribute('aria-label') || ''))); if (b) b.click(); return true; })()`).catch(() => {});
    await sleep(800);
  }
  return null;
}
/** Open the sheet of ONE named node (its exact circuit label),
 *  retrying the tap — later legs must re-open THE site they mean,
 *  never a preference's second choice (run 6: the QUIET preference
 *  re-opened Hearth Lanes when Cinder Farms' sheet was slow, and
 *  the leg entered the wrong site). */
async function openSiteSheetExact(label) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const pt = await evaluate(page, `(() => {
      const g = [...document.querySelectorAll('g.circuit-node')].find(n => (n.getAttribute('aria-label') || '') === ${JSON.stringify(label)});
      if (!g) return null;
      const r = g.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!pt) { await sleep(1500); continue; }
    await tap(page, pt.x, pt.y);
    if (await waitTestId("site-enter-door", 8000)) return label;
    await sleep(1000);
  }
  return null;
}

/** Through the sheet's door onto the site ground; resolves when the
 *  bench's deposit list stands (entered) or the refusal stands. A
 *  refusal over the player's OWN still-open visit offers the step
 *  back in (THE SITE DOOR) — taking it is an entry too. */
async function enterThroughDoor() {
  if (!(await tapTestId("site-enter-door"))) return "no-door";
  if (!(await waitTestId("site-ground-page", 30000))) return "no-page";
  const t0 = Date.now();
  let refusedAt = 0;
  while (Date.now() - t0 < 45000) {
    if (await testIdPresent("site-deposit-list")) return "in";
    if (await testIdPresent("site-enter-step-back-in")) {
      await tapTestId("site-enter-step-back-in");
      await sleep(2500);
      if (await testIdPresent("site-deposit-list")) return "in";
      return "step-back-in-failed";
    }
    if (await testIdPresent("site-enter-refused")) {
      // The banner renders a beat before the client's state sync
      // lands the visit that decides WHICH door it carries (step
      // back in vs GO door) — give the sync its grace before
      // calling this a refusal. A GO door standing = a true
      // refusal over another site.
      if (!refusedAt) refusedAt = Date.now();
      if (await testIdPresent("site-enter-go-door")) return "refused";
      if (Date.now() - refusedAt > 9000) return "refused";
    }
    await sleep(1200);
  }
  return "stuck";
}

// ---------- ground walking (site-ground pattern) ----------
const probe = (expr) => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__ground);
  if (!c) return null;
  const g = c.__ground;
  return (${expr});
})()`);
const pose = () => probe(`g.pose()`);
const fight = () => probe(`g.fight()`);
const doorAt = () => probe(`({ x: g.scene.door.x, z: g.scene.door.z })`);
const doorDist = async () => {
  const p = await pose(); const d = await doorAt();
  if (!p || !d) return null;
  return Math.hypot(d.x - p.x, d.z - p.z);
};
const VK = { KeyW: 87, Escape: 27, ArrowLeft: 37, ArrowRight: 39 };
const KEYNAME = { KeyW: "w", Escape: "Escape", ArrowLeft: "ArrowLeft", ArrowRight: "ArrowRight" };
const keyDown = (code) => page.send("Input.dispatchKeyEvent", { type: "keyDown", key: KEYNAME[code] ?? code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyUp = (code) => page.send("Input.dispatchKeyEvent", { type: "keyUp", key: KEYNAME[code] ?? code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyHold = async (code, ms) => { await keyDown(code); await sleep(ms); await keyUp(code); };
const wrapA = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const TURN_RATE = 0.57;
async function turnToward(tx, tz) {
  const p = await pose();
  if (!p) return false;
  const dyaw = wrapA(Math.atan2(tx - p.x, tz - p.z) - p.yaw);
  if (Math.abs(dyaw) > 0.06) {
    const code = dyaw > 0 ? "ArrowRight" : "ArrowLeft";
    const ms = Math.min(1500, Math.max(120, Math.round((Math.abs(dyaw) / TURN_RATE) * 1000)));
    await keyHold(code, ms);
    await sleep(120);
  }
  return true;
}
async function steerToward(tx, tz, holdMs = 650) {
  if (!(await turnToward(tx, tz))) return false;
  await keyHold("KeyW", holdMs);
  await sleep(150);
  return true;
}
const makeNav = () => {
  let detour = null, stalls = 0, lastD = null, side = 1;
  return async (tx, tz, holdMs = 900) => {
    const p = await pose();
    if (!p) return null;
    const d = Math.hypot(tx - p.x, tz - p.z);
    if (detour && Math.hypot(p.x - detour.fx, p.z - detour.fz) >= 16) detour = null;
    if (detour) { await steerToward(detour.x, detour.z, holdMs); return d; }
    if (lastD !== null && d >= lastD - 0.3) stalls += 1; else stalls = 0;
    lastD = d;
    if (stalls >= 3 && d > 6) {
      const ang = side * 0.95; side = -side;
      const ux = (tx - p.x) / (d || 1), uz = (tz - p.z) / (d || 1);
      const c = Math.cos(ang), s = Math.sin(ang);
      detour = { x: p.x + (ux * c - uz * s) * 40, z: p.z + (ux * s + uz * c) * 40, fx: p.x, fz: p.z };
      stalls = 0; lastD = null;
      await steerToward(detour.x, detour.z, holdMs);
      return d;
    }
    await steerToward(tx, tz, holdMs);
    return d;
  };
};
/** Step out through the pickup door; the page must close and the
 *  save's visit with it. THE EXIT IS TAKEN FROM THE SPAWN (probe
 *  lesson, proof runs 1–5, convicted by the fight read): a site
 *  visit is a combat drop — the section's Chorus advances on the
 *  spawn, and ground-fight's own tuning note reads "five rifles at
 *  full bearing still take the hero in ~6 s of standing in the
 *  open". The long walk out-and-back this helper inherited from
 *  the site-ground drive is a combat patrol: the drive's hero,
 *  who never fires back, fell mid-walk in five straight runs (at
 *  a front site AND at never-contestable Cinder Farms: heroHp01
 *  0.033 at fight t=6.6, a Bulwark advancing). The pickup step
 *  stands at the spawn (the run-1 screenshot: the prompt over the
 *  hero where he landed) — a door test steps out from there, with
 *  only a short homing walk if the prompt is not standing. The
 *  no-other-way-out property is the site-ground drive's own proven
 *  leg (its 1.4: Return and Escape answer, the ground stands). */
async function walkOutTheDoor() {
  let stepBtn = await waitTestId("ground-door-step", 8000);
  if (!stepBtn) {
    // Short homing: walk the few metres to the post, no patrol.
    const dr = await doorAt();
    if (!dr) {
      await screenshot(page, `${OUT}/proof-walkout-stall.png`);
      const downText = /hero is down/i.test(await bodyText().catch(() => ""));
      const f = await fight();
      return `no-probe-no-step: downCard=${downText} fight=${JSON.stringify(f)?.slice(0, 160)} (screenshot: proof-walkout-stall.png)`;
    }
    const nav = makeNav();
    let d = await doorDist();
    for (let i = 0; i < 16 && (d ?? 99) > 2.8; i++) { d = await nav(dr.x, dr.z, 700); if (d === null) return "hero-fell-homing-to-the-door"; }
    stepBtn = await waitTestId("ground-door-step", 10000);
    if (!stepBtn) {
      const p = await pose();
      await screenshot(page, `${OUT}/proof-walkout-stall.png`);
      return `no-step at d=${d?.toFixed(1)} pose=${JSON.stringify(p)} (screenshot: proof-walkout-stall.png)`;
    }
  }
  // Step out: tap the step until the page closes. A far site's
  // spawn can stand a few metres off the step's own radius — the
  // first tap walks him up to the post, a later one steps (run 13:
  // one tap at the Grays site left the page standing). And the
  // adjutant's idle nudge ("standing on this page a while…") can
  // stand over the ground and eat the taps (runs 13–15, convicted
  // by the stall screenshot) — a player taps "I'm good" first;
  // so does the probe, every round.
  for (let i = 0; i < 5; i++) {
    const good = await findBtn(/I'm good/i).catch(() => null);
    if (good) { await tap(page, good.x, good.y); await sleep(900); }
    const btn = await byTestId("ground-door-step");
    if (btn) { await tap(page, btn.x, btn.y); }
    await sleep(2800);
    if (!(await testIdPresent("site-ground-page"))) break;
    const dd = await doorDist();
    console.log(`[sd] step loop round ${i}: doorDist=${dd === null ? "null" : dd.toFixed(1)}`);
    const dr2 = await doorAt();
    if (dd !== null && dd > 3.2 && dr2) {
      const nav = makeNav();
      let d = dd;
      for (let k = 0; k < 10 && (d ?? 99) > 2.8; k++) { d = await nav(dr2.x, dr2.z, 700); if (d === null) break; }
    }
  }
  if (await testIdPresent("site-ground-page")) {
    await screenshot(page, `${OUT}/proof-step-stall.png`);
    const downText = /hero is down/i.test(await bodyText().catch(() => ""));
    const f = await fight();
    const stepThere = await testIdPresent("ground-door-step");
    const p = await pose();
    const dr3 = await doorAt();
    const dd3 = await doorDist();
    const stepRect = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="ground-door-step"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; })()`).catch(() => null);
    return `page-stood: downCard=${downText} stepPrompt=${stepThere} stepRect=${JSON.stringify(stepRect)} pose=${JSON.stringify(p)} door=${JSON.stringify(dr3)} doorDist=${dd3} fight=${JSON.stringify(f)?.slice(0, 120)} (screenshot: proof-step-stall.png)`;
  }
  await sleep(2000);
  const g = await readGame();
  return g && !g.siteVisit ? "out" : `visit-open:${JSON.stringify(g?.siteVisit ?? null).slice(0, 80)}`;
}

// ---------- shared journey state ----------
let labelA = null, zoneA = null, nameA = null;

await step("1.1", "enter site A — the visit opens", async () => {
  await reachShell();
  if (!(await openCircuit())) return fail("Circuit map never stood");
  labelA = await openSiteSheet(null, MODE === "proof" ? QUIET : null);
  if (!labelA) return fail("no site node carried the door");
  const how = await enterThroughDoor();
  if (how !== "in") return fail(`entry to A resolved "${how}", not "in"`);
  await sleep(2500);
  const g = await readGame();
  if (!g?.siteVisit?.zoneId) return fail("no siteVisit in the save after entering A");
  zoneA = g.siteVisit.zoneId;
  nameA = g.siteVisit.zoneName ?? g.siteVisit.zoneDef?.name ?? labelA;
  return pass(`visit open on ${zoneA} ("${nameA}"), node label "${labelA}"`);
});

if (MODE === "repro") {
  await step("R.2", "strand it: reload the tab (no door used) — the visit stands", async () => {
    await page.send("Page.navigate", { url: `${BASE}/play` });
    await sleep(10000);
    const g = await readGame();
    return g?.siteVisit?.zoneId === zoneA
      ? pass(`visit still open on ${zoneA} after a full reload — stranded`)
      : fail(`visit after reload: ${JSON.stringify(g?.siteVisit ?? null)}`);
  });
  await step("R.3", "try site B: the refusal names NOTHING, over a black page", async () => {
    await reachShell();
    if (!(await openCircuit())) return fail("Circuit map never stood after reload");
    const labelB = await openSiteSheet(labelA);
    if (!labelB) return fail("no second site node carried the door");
    const how = await enterThroughDoor();
    if (how !== "refused") return fail(`entry to B resolved "${how}", not "refused"`);
    const refusal = await tidText("site-enter-refused");
    const groundMounted = await evaluate(page, `!!([...document.querySelectorAll('canvas')].find(x => x.__ground))`).catch(() => false);
    await screenshot(page, `${OUT}/repro-refusal-black-page.png`);
    const g = await readGame();
    const namesA = !!refusal && nameA && refusal.includes(nameA);
    return pass(`refusal reads: "${(refusal || "").slice(0, 160)}" · names site A: ${namesA} · ground mounted: ${groundMounted} · visit still on ${g?.siteVisit?.zoneId ?? "NONE"} (screenshot: repro-refusal-black-page.png)`);
  });
}

if (MODE === "proof") {
  await step("P.1", "the bench folds when the ground is tapped (scene primary)", async () => {
    if (!(await testIdPresent("site-bench"))) return fail("the bench did not stand open on entry");
    await screenshot(page, `${OUT}/proof-bench-open.png`);
    // Tap the scene itself, low centre — clear of the bench and the header.
    await tap(page, W / 2, H - 120);
    await sleep(1200);
    const benchGone = !(await testIdPresent("site-bench"));
    const pageStood = await testIdPresent("site-ground-page");
    const p = await pose();
    await screenshot(page, `${OUT}/proof-bench-folded.png`);
    return benchGone && pageStood && p
      ? pass("one tap on the ground folded the bench; the ground stands full-frame")
      : fail(`benchGone=${benchGone} pageStood=${pageStood} pose=${JSON.stringify(p)}`);
  });

  await step("P.2", "a normal visit still works: stock at the bench, out by the door", async () => {
    await tapTestId("site-bench-toggle");
    await sleep(800);
    if (!(await tapTestId("site-pool-stock"))) return fail("no Stock door at the bench");
    await sleep(2500);
    const g = await readGame();
    const stocked = g?.siteWorks?.[zoneA]?.pool?.balances?.supplies ?? 0;
    if (stocked !== 100) return fail(`pool supplies after Stock = ${stocked}, expected 100`);
    const out = await walkOutTheDoor();
    return out === "out" ? pass("stocked 100 into the pool; left only at the pickup door; the save's visit is closed") : fail(`walk-out resolved "${out}"`);
  });

  await step("P.3", "strand A, try B: refusal NAMES A + world, B renders, GO door lands on A", async () => {
    // Leg independence + a known map: reload to the shell whatever
    // state the last leg left — a failed leg may have left the site
    // page standing (openCircuit refuses then), and a walked map
    // keeps its pan/zoom, which strands the exact node tap (run 7).
    // The visit, open or closed, is read fresh from the save.
    await page.send("Page.navigate", { url: `${BASE}/play` });
    await sleep(10000);
    await reachShell();
    if (!(await openCircuit())) return fail("Circuit map never stood");
    const l2 = await openSiteSheetExact(labelA);
    if (!l2) return fail("site A's sheet would not reopen");
    const how = await enterThroughDoor();
    if (how !== "in") return fail(`re-entry to A resolved "${how}"`);
    await sleep(2000);
    // Strand: reload away from the ground — no door used.
    await page.send("Page.navigate", { url: `${BASE}/play` });
    await sleep(10000);
    const g0 = await readGame();
    if (g0?.siteVisit?.zoneId !== zoneA) return fail(`visit did not survive the reload: ${JSON.stringify(g0?.siteVisit ?? null)}`);
    await reachShell();
    if (!(await openCircuit())) return fail("Circuit map never stood after reload");
    const labelB = await openSiteSheet(labelA, QUIET);
    if (!labelB) return fail("no second site node carried the door");
    const howB = await enterThroughDoor();
    if (howB !== "refused") return fail(`entry to B resolved "${howB}", not "refused"`);
    const refusal = await tidText("site-enter-refused");
    const card = await tidText("site-refused-card");
    const headerB = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="site-ground-page"] h1'); return e ? e.textContent.trim() : null; })()`).catch(() => null);
    await screenshot(page, `${OUT}/proof-refusal-named.png`);
    if (!refusal || !nameA || !refusal.includes(nameA)) return fail(`refusal does not name A ("${nameA}"): "${(refusal || "").slice(0, 160)}"`);
    if (!/Ashen Wastes/i.test(refusal)) return fail(`refusal does not name the world: "${refusal.slice(0, 160)}"`);
    if (!card || !headerB || !card.includes(headerB)) return fail(`refused page does not render B ("${headerB}"): card="${(card || "").slice(0, 120)}"`);
    if (!(await byTestId("site-enter-go-door"))) return fail("no GO door on the refusal");
    // The GO door: back to A's own ground, standing in the visit.
    // Fresh coords at tap time — the banner re-renders on every
    // state sync, and a stale point taps through to nothing.
    if (!(await tapTestId("site-enter-go-door"))) return fail("the GO door would not tap");
    await sleep(4000);
    if (!(await waitTestId("site-ground-page", 20000))) {
      await screenshot(page, `${OUT}/proof-go-door-fail.png`);
      const stood = await evaluate(page, `[...document.querySelectorAll('[data-testid]')].map(e => e.getAttribute('data-testid')).filter((v, i, a) => a.indexOf(v) === i).slice(0, 40).join(',')`).catch(() => "?");
      return fail(`A's ground never stood after the GO door — standing testids: ${stood} (screenshot: proof-go-door-fail.png)`);
    }
    if (!(await waitTestId("site-deposit-list", 30000))) {
      await screenshot(page, `${OUT}/proof-go-door-fail.png`);
      const txt = (await bodyText().catch(() => "")).replace(/\s+/g, " ").slice(0, 240);
      return fail(`A's bench never read (not standing in the visit) — page reads: "${txt}" (screenshot: proof-go-door-fail.png)`);
    }
    const headerA = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="site-ground-page"] h1'); return e ? e.textContent.trim() : null; })()`).catch(() => null);
    await screenshot(page, `${OUT}/proof-go-door-landed.png`);
    if (headerA !== nameA && headerA !== headerB && !String(headerA ?? "").includes(String(nameA).split("—")[0].trim())) {
      // header is the zone name; nameA is the stamped zone name — they should match exactly.
      if (headerA !== nameA) return fail(`GO door landed on "${headerA}", expected A's ground "${nameA}"`);
    }
    const out = await walkOutTheDoor();
    if (out !== "out") return fail(`stepping out of A after the GO door resolved "${out}"`);
    // And now B opens — from a fresh reload, the known-map rule
    // (run 9: the walked map's framing stranded the exact tap).
    await page.send("Page.navigate", { url: `${BASE}/play` });
    await sleep(10000);
    await reachShell();
    if (!(await openCircuit())) return fail("Circuit map never stood after the step-out");
    const labelB2 = await openSiteSheetExact(labelB);
    if (!labelB2) return fail("B's sheet would not reopen");
    const howB2 = await enterThroughDoor();
    if (howB2 !== "in") return fail(`entry to B after closing A resolved "${howB2}"`);
    const outB = await walkOutTheDoor();
    return outB === "out"
      ? pass(`refusal named "${nameA}" + The Ashen Wastes; B rendered on its refused page; GO door landed on A; stepped out; B then entered and left clean`)
      : fail(`leaving B resolved "${outB}"`);
  });

  await step("P.4", "strand A, CROSS to the Grays: the visit stands reconciled with a receipt; a far site enters", async () => {
    // Leg independence + a known map, same as P.3.
    await page.send("Page.navigate", { url: `${BASE}/play` });
    await sleep(10000);
    await reachShell();
    // Open the visit on A once more.
    if (!(await openCircuit())) return fail("Circuit map never stood");
    const l3 = await openSiteSheetExact(labelA);
    if (!l3) return fail("site A's sheet would not reopen");
    const how = await enterThroughDoor();
    if (how !== "in") return fail(`entry to A resolved "${how}"`);
    await sleep(2000);
    // Strand it and go to the World tab.
    await page.send("Page.navigate", { url: `${BASE}/play` });
    await sleep(10000);
    const g0 = await readGame();
    if (g0?.siteVisit?.zoneId !== zoneA) return fail(`visit did not survive the reload: ${JSON.stringify(g0?.siteVisit ?? null)}`);
    // World tab → system → Grays sheet.
    const w = await findBtn("World", true).catch(() => null);
    if (w) { await tap(page, w.x, w.y); await sleep(2500); }
    if (!(await testIdPresent("world-stage"))) return fail("world stage never stood");
    const openSheet = async () => {
      for (let round = 0; round < 7; round++) {
        const geo = await evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.width > 300); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, bw: c.width, bh: c.height }; })()`).catch(() => null);
        if (!geo) return false;
        const pos = planetScreenPositions({ homeWorldId: "draconians-world", cx: geo.bw / 2, cy: geo.bh / 2, maxOrbit: Math.min(geo.bw, geo.bh) * 0.47, minDim: Math.min(geo.bw, geo.bh), nowMs: Date.now(), phaseOffset: 0 });
        const p = pos.find((q) => q.serverId === "grays-world");
        if (!p) continue;
        await tap(page, geo.x + p.x * (geo.w / geo.bw), geo.y + p.y * (geo.h / geo.bh));
        await sleep(1800);
        if (await testIdPresent("planet-sheet")) return true;
      }
      return false;
    };
    // Wheel out to the system first (the solo drive's road).
    {
      const { wheel } = await import("./lib.mjs");
      for (let z = 0; z < 8; z++) {
        const geo = await evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.width > 300); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`).catch(() => null);
        if (!geo) break;
        await wheel(page, geo.x + geo.w * 0.72, geo.y + geo.h * 0.35, 720, 5);
        await sleep(900);
      }
    }
    if (!(await openSheet())) return fail("the Grays' sheet never opened");
    // A FIRST VISIT coach card stands over the sheet on a fresh
    // account and EATS the Launch tap (run 11's screenshot: the
    // button dimmed behind the card's Next). Dismiss it first.
    await dismissCard();
    await sleep(800);
    // Scroll the Launch button into view before tapping (run 9:
    // the sheet's button sat below the fold and the tap landed on
    // nothing — the save's probes stayed 2, inflight empty), then
    // prove the launch from the save before waiting on it.
    const launchPt = await evaluate(page, `(() => { const e = [...document.querySelectorAll('button')].find(b => b.offsetParent && /Launch scout probe/i.test(b.textContent || '')); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2, text: (e.textContent || '').trim().slice(0, 60) }; })()`).catch(() => null);
    if (!launchPt) return fail("no Launch probe button on the Grays' sheet");
    await tap(page, launchPt.x, launchPt.y);
    await sleep(2500);
    {
      const gL = await readGame();
      if (!((gL?.worldMap?.inflight ?? []).length > 0)) {
        await screenshot(page, `${OUT}/proof-probe-launch-fail.png`);
        return fail(`the probe never launched (button read "${launchPt.text}"; inflight=${JSON.stringify(gL?.worldMap?.inflight ?? null)}, probes=${gL?.worldMap?.probes}) (screenshot: proof-probe-launch-fail.png)`);
      }
    }
    // Wait out the 30 s probe flight on the save's clock.
    const t0 = Date.now();
    let returned = false;
    while (Date.now() - t0 < 90000 && !returned) {
      const g = await readGame();
      const f = g?.worldMap?.inflight?.[0];
      if (f && Date.now() >= f.returnsAt) returned = true;
      else await sleep(3000);
    }
    if (!returned) return fail("probe never came due in the save");
    await page.send("Page.reload", {});
    await sleep(8000);
    const w2 = await findBtn("World", true).catch(() => null);
    if (w2) { await tap(page, w2.x, w2.y); await sleep(2500); }
    // The reload re-frames the globe on home — wheel out to the
    // system again before the sheet hunt (run 12: the reopen
    // skipped it and tapped a zoomed-in sky for seven rounds).
    {
      const { wheel } = await import("./lib.mjs");
      for (let z = 0; z < 8; z++) {
        const geo = await evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.width > 300); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`).catch(() => null);
        if (!geo) break;
        await wheel(page, geo.x + geo.w * 0.72, geo.y + geo.h * 0.35, 720, 5);
        await sleep(900);
      }
    }
    if (!(await openSheet())) return fail("the Grays' sheet would not reopen after the probe");
    await dismissCard();
    await sleep(800);
    const collect = await findBtn(/Collect scout report/i);
    if (!collect) return fail("no Collect button for the returned probe");
    await tap(page, collect.x, collect.y);
    await sleep(4000);
    const flyBtn = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="planet-fly-there"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
    if (!flyBtn) return fail("no FLY THERE door after collecting");
    await tap(page, flyBtn.x, flyBtn.y);
    await sleep(5000);
    let g = await readGame();
    if (!g?.soloFlight || g.soloFlight.toWorldId !== "grays-world") return fail(`crossing never stood: ${JSON.stringify(g?.soloFlight ?? null).slice(0, 120)}`);
    // Compress the crossing (the solo drive's own trick, return leg).
    await editSave((st) => { if (st.soloFlight) st.soloFlight.arrivesAt = Date.now() - 1000; });
    const t1 = Date.now();
    let landed = false;
    while (Date.now() - t1 < 120000 && !landed) {
      g = await readGame();
      if (g?.presence?.stand?.groundId === "xw:grays-world" && !g?.soloFlight) landed = true;
      else await sleep(3000);
    }
    if (!landed) return fail(`never landed: stand=${g?.presence?.stand?.groundId} soloFlight=${JSON.stringify(g?.soloFlight ?? null).slice(0, 80)}`);
    // The landing's advance must have reconciled the stranded visit.
    await sleep(3000);
    g = await readGame();
    if (g?.siteVisit) return fail(`visit still open after landing abroad: ${JSON.stringify(g.siteVisit).slice(0, 120)}`);
    const logLines = Array.isArray(g?.log) ? g.log : [];
    const receipt = logLines.find((l) => typeof l === "string" && nameA && l.includes(nameA));
    if (!receipt) return fail(`no receipt naming A in the colony log; log head: ${JSON.stringify(logLines.slice(0, 3)).slice(0, 200)}`);
    // Onto the arrival ground; enter a charted site there.
    await page.send("Page.reload", {});
    await sleep(8000);
    if (!(await waitTestId("arrival-page", 15000))) {
      const door = (await testIdPresent("cradle-return-to-avatar").catch(() => false)) ? "cradle-return-to-avatar" : "return-to-avatar";
      if (!(await waitTestId(door, 30000))) return fail("no return door stood abroad");
      await tapTestId(door);
      if (!(await waitTestId("arrival-page", 30000))) return fail("the arrival page never opened");
    }
    const rows = await evaluate(page, `document.querySelectorAll('[data-testid="arrival-site-list"] li').length`).catch(() => 0);
    if (rows < 1) return fail("the arrival bench lists no charted sites");
    await screenshot(page, `${OUT}/proof-arrival-bench.png`);
    const enterBtn = await evaluate(page, `(() => { const e = document.querySelector('[data-testid^="arrival-enter-"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2, id: e.getAttribute('data-testid') }; })()`).catch(() => null);
    if (!enterBtn) return fail("no Enter door in the arrival bench");
    await tap(page, enterBtn.x, enterBtn.y);
    if (!(await waitTestId("site-ground-page", 30000))) return fail("the far site's page never stood");
    if (!(await waitTestId("site-deposit-list", 45000))) {
      const ref = await tidText("site-enter-refused");
      return fail(`far site did not enter (refusal: "${(ref || "").slice(0, 140)}")`);
    }
    await screenshot(page, `${OUT}/proof-enter-abroad.png`);
    return pass(`crossing landed; by landing the stranded visit stood reconciled — receipt in the log: "${receipt.slice(0, 150)}"; a charted Grays site then ENTERED clean (its bench read — no refusal stood over it)`);
  });

  await step("P.5", "leave the far site by its own pickup door", async () => {
    // The far spawn stands ~111 m from the post (run 17's capture:
    // pose (-3, 14), door (0, 125)) — this leg is a navigation
    // proof as much as a door proof, and it reports its own truth.
    const outFar = await walkOutTheDoor();
    return outFar === "out"
      ? pass("the far site was left by its pickup door; the save's visit is closed")
      : fail(`leaving the far site resolved "${outFar}"`);
  });
}

await writeFile(`${OUT}/${MODE}-results.json`, JSON.stringify({ mode: MODE, build: EXPECT_BUILD, account: ACCOUNT, results, exceptions }, null, 2)).catch(() => {});
console.log(`\n[sd] exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 6)) console.log(`  JS: ${e}`);
const fails = results.filter((r) => r.status !== "PASS");
console.log(`[sd] ${results.length - fails.length}/${results.length} legs PASS (${MODE})`);
process.exit(fails.length || exceptions.length ? 1 : 0);
