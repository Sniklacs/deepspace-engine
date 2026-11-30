// TARGETED CHECK — LIVING SITES (owner Oct 24 2026, design/living-sites.md),
// driven end to end at phone size (390×844, touch) against a locally
// served build of THIS tree, with TWO accounts feeding the SAME site:
//
//   · The world's ecology is seeded (data/world-sites.json) with The
//     Outer Ruins holding 90 units of capacity at velocity 1 — so six
//     real launches through the real launchFn walk it down in view.
//   · A and B alternate REAL UI launches (Commit Supplies): after each,
//     the destination's stability read and yield line must step with
//     the shared capacity — Sound → Thinning → Fading → Critical —
//     and the ember quote must thin as the ground thins.
//   · B's last launch is the finisher: its spend crosses zero. Rewound
//     and resolved, B's report carries the one line — "You finished
//     The Outer Ruins — its last plate is yours." — and B's warplate
//     rises by the guaranteed plate.
//   · The retired site leaves the picker as a launchable row, shows as
//     spent ground in its grace window, and the risen replacement
//     stands in the picker under a DIFFERENT name — count whole.
//
// Server truth is read from the save files + data/world-sites.json at
// every step (the ecology document is the shared ledger).
// Screenshots in shots/. Run: cd site && bun flow-check/living-sites-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4543);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
// A FRESH profile per run: a reused profile boots already signed in
// as the previous run's account and the signup surface never renders.
const PROFILE = process.env.FLOW_PROFILE || `/home/hatch/workspace/.flow-profile-living-${Date.now()}`;
const W = 390, H = 844;

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(6)} ${id.padEnd(5)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 240));
    try { await screenshot(page, `${SHOTS}/living-fail-${id.replace(/\./g, "_")}.png`); } catch {}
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

// ---- boot: build, seed the ecology, serve ---------------------------------
await mkdir(SHOTS, { recursive: true });
{
  const { connect } = await import("node:net");
  const held = () => new Promise((resolve) => {
    const s = connect(443, "127.0.0.1");
    s.once("connect", () => { s.destroy(); resolve(true); });
    s.once("error", () => resolve(false));
  });
  const t0 = Date.now();
  while ((await held()) && Date.now() - t0 < 15 * 60 * 1000) {
    console.log("[lv] port 443 is held by another probe run — waiting for it to free…");
    await sleep(20000);
  }
  if (await held()) { console.error("[lv] port 443 never freed"); process.exit(2); }
}
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[lv] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
// THE SEED — the shared ledger before anyone plays: The Outer Ruins
// holds 90 units (of a seeded 90) at velocity 1. Every other slot is
// born by the server's own ensure on first load.
const ecoPath = `${SITE_DIR}data/world-sites.json`;
await mkdir(`${SITE_DIR}data`, { recursive: true });
await writeFile(ecoPath, JSON.stringify({
  version: 1,
  lives: {
    "outer-ruins": { zoneId: "outer-ruins", slotId: "outer-ruins", generation: 0, capacityMax: 90, capacityLeft: 90, velocity: 1, bornAt: Date.now(), retiredAt: null },
  },
  risen: {},
  spends: {},
}, null, 2));
const readEco = async () => JSON.parse(await readFile(ecoPath, "utf-8"));
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[lv] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => {
      const s = connect(443, "127.0.0.1");
      s.once("connect", () => { s.destroy(); resolve(true); });
      s.once("error", () => resolve(false));
    });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[lv] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[lv] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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

// ---- account helpers -------------------------------------------------------
const PW = "Living!Pass2026x";
async function foundAccount(suffix, colonyName) {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  const ready = await waitReady(180000);
  if (!ready) throw new Error("page never rendered a known surface");
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
  }
  const username = `Living${suffix}${String(Date.now()).slice(-5)}`;
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, username);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PW);
  await sleep(400);
  const b = await findBtn(/Create Account/i);
  if (!b) throw new Error("no Create Account button");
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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, colonyName);
    await sleep(500);
    const fb = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (fb) { await tap(page, fb.x, fb.y); await sleep(6000); }
  }
  if (!(await inGame())) throw new Error("never reached the in-game surface");
  await dismissDebrief();
  await dismissCard();
  const token = await evaluate(page, `localStorage.getItem('deepspace_session_token')`);
  return { username, id: username.toLowerCase(), token };
}
const savePathFor = (id) => `${SITE_DIR}data/saves/${id}.json`;
const readSave = async (id) => JSON.parse(await readFile(savePathFor(id), "utf-8"));
const writeSave = async (id, saves) => writeFile(savePathFor(id), JSON.stringify(saves, null, 2));
async function stockColony(id) {
  const saves = await readSave(id);
  const st = saves.games[saves.activeGameId];
  st.resources.supplies = 10_000_000;
  st.resources.embers = 100_000;
  st.resources.gas = 100_000;
  st.resources.battery = 100_000;
  st.resources.skmech = 100_000;
  st.resources.hazmat = 1_000;
  st.resources.shots = 1_000;
  st.resources.alloys = 1_000;
  st.resources.medkit = 1;
  st.resources.mechkit = 1;
  st.resources.armorkit = 1;
  st.scientists = 10;
  st.deployedDomains.agriculture = 10;
  st.deployedDomains.economy = 10;
  st.deployedDomains.industry = 5;
  st.deployedDomains.logistics = 5;
  delete st.energy;
  await writeSave(id, saves);
}
const dismissNotif = async () => {
  // The permissions packet asks once, at the first team launch: "Your
  // team is away — Turn on notifications…" / "Not now". Answer it the
  // way a player would (Not now) so it stops covering the page.
  const t = await bodyText().catch(() => "");
  if (!/Your team is away/i.test(t)) return;
  const b = await findBtn("Not now", true).catch(() => null);
  if (b) { await tap(page, b.x, b.y); await sleep(800); }
};
async function signInAs(acct) {
  await evaluate(page, `localStorage.setItem('deepspace_session_token', ${JSON.stringify(acct.token)})`);
  await page.send("Page.reload", {});
  await sleep(7000);
  await dismissDebrief();
  await dismissCard();
  await dismissNotif();
  if (!(await inGame())) throw new Error(`sign-in as ${acct.username} did not reach the game`);
}
async function gotoExploration() {
  // NOT an exact-text match: once a team is out, the tab carries an
  // in-flight badge and its text grows past the bare label.
  const b = await evaluate(page, `(() => {
    const el = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
      x.offsetParent && x.textContent.trim().startsWith('Exploration'));
    if (!el) return null;
    el.scrollIntoView({ block: 'nearest', inline: 'center' });
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (!b) throw new Error("no Exploration nav");
  await tap(page, b.x, b.y);
  await sleep(2500);
  await dismissCard();
  await dismissNotif();
}
// Read the destination's stability read (first on the page — the trip
// brief only exists on globe arrivals, which this drive doesn't use).
const bandNow = () => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="site-stability-read"]');
  return el ? { band: el.getAttribute('data-band'), text: el.innerText.replace(/\\s+/g, ' ').trim() } : null;
})()`);
// Open the picker, read The Outer Ruins row's yield quote, close it.
const ruinsYield = () => evaluate(page, `(() => {
  const row = document.querySelector('[data-testid="site-row-outer-ruins"]');
  if (!row) return null;
  const m = row.innerText.match(/~(\\d[\\d,]*) Embers/);
  return m ? Number(m[1].replace(/,/g, '')) : null;
})()`);
async function openPicker() {
  const b = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="site-picker-button"]');
    if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (!b) throw new Error("no site picker button");
  await tap(page, b.x, b.y);
  await sleep(900);
}
async function selectSite(rowTestid) {
  const b = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="${rowTestid}"]');
    if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (!b) throw new Error(`no picker row ${rowTestid}`);
  await tap(page, b.x, b.y);
  await sleep(900);
}
async function setScientists(n) {
  const ok = await evaluate(page, `(() => {
    const commit = [...document.querySelectorAll('button')].find(x => x.offsetParent && /Commit Supplies/.test(x.textContent));
    if (!commit) return false;
    let box = commit;
    for (let i = 0; i < 5 && box; i++) { box = box.parentElement; if (box && box.querySelector('input[type="number"]')) break; }
    const inp = box ? box.querySelector('input[type="number"]') : null;
    if (!inp) return false;
    const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
    p.set.call(inp, ${JSON.stringify(String(n))});
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  if (!ok) throw new Error("scientists input not found near Commit");
  await sleep(400);
}
async function commitLaunch() {
  const b = await findBtn(/Commit Supplies/);
  if (!b) throw new Error("no Commit Supplies button");
  await tap(page, b.x, b.y);
  await sleep(3500);
}
const outCount = async (id) => {
  const saves = await readSave(id);
  const st = saves.games[saves.activeGameId];
  return (st.expeditions || []).filter((e) => e.status === "out").length;
};

// ---- Journey 0 — two accounts, founded and stocked -------------------------
let acctA, acctB;
await step("0.1", "account A founded + stocked", async () => {
  acctA = await foundAccount("A", "Living A Cradle");
  await stockColony(acctA.id);
  await page.send("Page.reload", {});
  await sleep(6000);
  await dismissDebrief(); await dismissCard();
  return pass(`A=${acctA.username}; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});
await step("0.2", "account B founded + stocked (fresh profile state via token swap)", async () => {
  await evaluate(page, `localStorage.removeItem('deepspace_session_token')`);
  acctB = await foundAccount("B", "Living B Cradle");
  await stockColony(acctB.id);
  await page.send("Page.reload", {});
  await sleep(6000);
  await dismissDebrief(); await dismissCard();
  return pass(`B=${acctB.username}`);
});

// ---- Journey 1 — the shared walk down --------------------------------------
// Seeded: 90 units, velocity 1, 2-scientist runs spend 18 each.
// Reads are taken BEFORE each launch (the ground the run launches
// under); bands by remaining fraction: Sound >0.55, Thinning >0.30,
// Fading >0.12, Critical ≤0.12.
//   L1 A: 90 (1.00 Sound) → 72 · L2 B: 72 (0.80 Sound) → 54
//   L3 A: 54 (0.60 Sound) → 36 · L4 B: 36 (0.40 Thinning) → 18
//   L5 A (1 sci, spend 13.2): 18 (0.20 Fading) → 4.8
//   L6 B: 4.8 (0.05 Critical) → CROSSES ZERO — the finisher.
const walk = [];
async function launchAndRead(acct, scientists, expectBand, label) {
  await signInAs(acct);
  await gotoExploration();
  await openPicker();
  await selectSite("site-row-outer-ruins");
  await setScientists(scientists);
  // Reopen the picker: its row now quotes at THIS crew size — the quote
  // the run is about to launch under (richness at launch).
  await openPicker();
  const y = await ruinsYield();
  await openPicker(); // toggle closed
  const band = await bandNow();
  await commitLaunch();
  const eco = await readEco();
  const left = eco.lives["outer-ruins"].capacityLeft;
  walk.push({ label, yield: y, band: band?.band, left });
  if (band?.band !== expectBand) return fail(`${label}: expected stability ${expectBand}, read ${band?.band} (${band?.text || "no read"})`);
  return pass(`${label}: yield ~${y} embers · stability ${band.band} · capacity left ${Math.round(left)}`);
}
await step("1.1", "A launches (2 sci) — Sound, richest quote", () => launchAndRead(acctA, 2, "sound", "A run 1"));
await step("1.2", "B launches (2 sci) — the SAME site thins for everyone", () => launchAndRead(acctB, 2, "sound", "B run 1"));
await step("1.3", "A launches — Sound at 0.60 (the band edge is 0.55)", () => launchAndRead(acctA, 2, "sound", "A run 2"));
await step("1.4", "B launches — Thinning", () => launchAndRead(acctB, 2, "thinning", "B run 2"));
await step("1.5", "A launches (1 sci) — Fading", () => launchAndRead(acctA, 1, "fading", "A run 3"));
await step("1.6", "the yield line tracked the ground down (quotes follow the richness curve)", async () => {
  const ys = walk.map((w) => w.yield);
  if (ys.some((y) => y == null)) return fail(`a yield read came back empty: ${JSON.stringify(ys)}`);
  for (let i = 1; i < ys.length; i++) {
    if (!(ys[i] < ys[i - 1])) return fail(`quotes did not thin monotonically: ${JSON.stringify(ys)}`);
  }
  // Expected shape: quote ∝ scientistYieldFactor(crew) × richness(frac),
  // fracs before each launch 1.0/0.8/0.6/0.4/0.2 → richness 1.20/1.08/
  // 0.96/0.84/0.72; crews 2,2,2,2,1 → factors 1.5,1.5,1.5,1.5,1.1.
  const shape = [1.5 * 1.2, 1.5 * 1.08, 1.5 * 0.96, 1.5 * 0.84, 1.1 * 0.72];
  for (let i = 0; i < ys.length; i++) {
    const expected = (ys[0] / shape[0]) * shape[i];
    if (Math.abs(ys[i] - expected) > Math.max(2, expected * 0.18)) {
      return fail(`quote ${i} ~${ys[i]} off the curve (expected ≈${expected.toFixed(1)}); all: ${JSON.stringify(ys)}`);
    }
  }
  return pass(`quotes ${JSON.stringify(ys)} follow richness × crew within rounding`);
});
await step("1.7", "B's launch is the FINISHER — the spend crosses zero", async () => {
  await signInAs(acctB);
  await gotoExploration();
  await openPicker();
  await selectSite("site-row-outer-ruins");
  const band = await bandNow();
  if (band?.band !== "critical") return fail(`pre-finisher read should be critical, got ${band?.band}`);
  await setScientists(2);
  await commitLaunch();
  const eco = await readEco();
  const life = eco.lives["outer-ruins"];
  if (!life.retiredAt) return fail("the site did not retire on the crossing spend");
  if (!eco.risen["outer-ruins~1"]) return fail("no replacement rose on the slot");
  if (Object.keys(eco.spends).length !== 6) return fail(`expected 6 recorded spends, saw ${Object.keys(eco.spends).length}`);
  const finishers = Object.values(eco.spends).filter((s) => s.finisher);
  if (finishers.length !== 1) return fail(`expected exactly ONE finisher verdict, saw ${finishers.length}`);
  if (life.finisherExpeditionId !== Object.keys(eco.spends).find((k) => eco.spends[k].finisher)) return fail("the retired life names a different finisher than the ledger");
  return pass(`retired at ${new Date(life.retiredAt).toISOString()}; replacement: ${eco.risen["outer-ruins~1"].name} (${eco.risen["outer-ruins~1"].owner})`);
});

// ---- Journey 2 — retirement is honest on the surfaces ----------------------
await step("2.1", "picker: retired row gone, risen row stands under a new name, spent ground shows", async () => {
  await signInAs(acctB);
  await gotoExploration();
  await openPicker();
  const rows = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid^="site-row-"]')].map(el => el.getAttribute('data-testid')))()`);
  if (rows.includes("site-row-outer-ruins")) return fail("the retired site is still a picker row");
  if (!rows.includes("site-row-outer-ruins~1")) return fail(`the risen site has no picker row (rows: ${rows.slice(0, 8).join(",")}…)`);
  const eco = await readEco();
  const risenName = eco.risen["outer-ruins~1"].name;
  const rowText = await evaluate(page, `(() => document.querySelector('[data-testid="site-row-outer-ruins~1"]')?.innerText || '')()`);
  if (!rowText.includes(risenName)) return fail(`risen row does not carry its own name (${risenName})`);
  if (rowText.includes("Outer Ruins")) return fail("risen row still wears the retired name");
  await selectSite("site-row-outer-ruins~1");
  const band = await bandNow();
  if (band?.band !== "sound") return fail(`risen site should read Sound, got ${band?.band}`);
  const spent = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="spent-ground"]'); return el ? el.innerText.replace(/\\s+/g, ' ').slice(0, 200) : null; })()`);
  if (!spent || !spent.includes("Outer Ruins") || !/Spent/.test(spent)) return fail(`spent ground strip missing/wrong: ${spent}`);
  await screenshot(page, `${SHOTS}/living-2-retired.png`);
  return pass(`risen "${risenName}" reads Sound; spent strip: ${spent.slice(0, 90)}…`);
});
await step("2.2", "launching the risen site works — new ground is real ground", async () => {
  const before = await outCount(acctB.id);
  await commitLaunch();
  const after = await outCount(acctB.id);
  const eco = await readEco();
  if (after !== before + 1) return fail(`B's expeditions out: ${before} → ${after}`);
  if (!(eco.lives["outer-ruins~1"].capacityLeft < eco.lives["outer-ruins~1"].capacityMax)) return fail("the risen site's capacity did not spend");
  return pass("risen site launched; its own capacity now spends");
});

// ---- Journey 3 — the finisher's prize lands --------------------------------
await step("3.1", "rewind B's finisher run → it resolves → the plate + the one line", async () => {
  const eco = await readEco();
  const finisherId = eco.lives["outer-ruins"].finisherExpeditionId;
  const saves = await readSave(acctB.id);
  const st = saves.games[saves.activeGameId];
  const exp = (st.expeditions || []).find((e) => e.id === finisherId);
  if (!exp) return fail(`finisher expedition ${finisherId} not found in B's save`);
  if (exp.finisherPrize !== true) return fail("the finisher expedition carries no prize flag");
  const plateBefore = st.resources.warplate || 0;
  exp.startedAt = Date.now() - exp.durationMs - 5000;
  await writeSave(acctB.id, saves);
  // The server's lazy advance resolves the run on the next touch; one
  // more real launch makes that resolution land in the persisted save
  // (and proves the risen ground keeps working after the finish).
  await signInAs(acctB);
  await gotoExploration();
  await openPicker();
  await selectSite("site-row-outer-ruins~1");
  await commitLaunch();
  await sleep(2000);
  const s2 = await readSave(acctB.id);
  const st2 = s2.games[s2.activeGameId];
  const line = (st2.log || []).find((m) => m.includes("You finished")) || null;
  if (!line) return fail("no finisher line landed in B's chronicle after resolve");
  if (!line.includes("You finished Outer Ruins — its last plate is yours.")) return fail(`line is not the spec line: ${line.slice(0, 160)}`);
  if (!line.includes("Finisher's Prize: +")) return fail(`line does not name the prize: ${line.slice(0, 160)}`);
  const plateAfter = st2.resources.warplate || 0;
  if (!(plateAfter > plateBefore)) return fail(`warplate did not rise (${plateBefore} → ${plateAfter})`);
  if ((st2.expeditions || []).some((e) => e.id === finisherId)) return fail("the finisher expedition is still in B's save after resolve");
  await screenshot(page, `${SHOTS}/living-3-finisher.png`);
  return pass(`warplate ${plateBefore} → ${plateAfter}; line: "${line.slice(0, 110)}…"`);
});

console.log("\n[lv] page exceptions:", exceptions.length ? exceptions.slice(0, 5) : "none");
const failed = results.filter((r) => r.status !== "PASS");
console.log(`[lv] ${results.length - failed.length}/${results.length} PASS`);
process.exit(failed.length ? 1 : 0);
