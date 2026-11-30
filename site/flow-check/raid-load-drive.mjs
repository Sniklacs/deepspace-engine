// raid-load-drive.mjs — THE RAID LOAD drive (Nov 13 2026).
//
// The owner's report (live TEST abdb273, Commandermax Prime): "I can't
// load shit… I can't carry chips, I can't carry the supplies… I want to
// raid somebody quick and I can't even tell if I'm ready to launch."
// His raid-3 stood with every ship "picked", 0 assigned, troops 0/0,
// and no readiness read anywhere. This drive walks his exact journey
// at phone size (390×844; FLOW_W/FLOW_H override for the tablet pass):
//   found → settle → seed (8 ready ships in Hans's own stack names,
//   a mustered roster, supplies + 25 chipsets, two ACTIVE foreign
//   colonies on two different worlds in the known book) → the World
//   desk → form the party → target NEPHILIM MALICE from its card →
//   try to LOAD before any ship is assigned (the answer is captured
//   verbatim, toast or receipt) → tap ships on/off (one act) → the
//   over-room clamp speaks → supplies + chipsets ride → the readiness
//   ledger reads READY → unassign all → NOT READY naming ships →
//   Launch explains itself and points at the ship list → re-assign →
//   the Athyrio tap: a party aimed at one world, Raid tapped on an
//   ACTIVE colony of ANOTHER world — the answer is captured verbatim
//   and must be a confirm in plain words, never a silent retarget.
//
// Run: cd site && FLOW_CDP_PORT=9742 FLOW_BIND_IP=127.0.0.114 \
//   NO_PROXY=127.0.0.1,127.0.0.114,localhost no_proxy=127.0.0.1,127.0.0.114,localhost \
//   bun flow-check/raid-load-drive.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile, readFile, readdir } from "node:fs/promises";
process.env.FLOW_BIND_IP = process.env.FLOW_BIND_IP || "127.0.0.114";
const { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } = await import("./lib.mjs");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const OUT = "/home/hatch/workspace/goals/deepspace-engine-game-code/files/raid-load-2026-11-13";
const PORT = 4871;
const CENSUS_PORT = 4872;
const BIND = process.env.FLOW_BIND_IP;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const SHARED_SECRET = "raid-load-drive-secret";
const WORLD_ENV = {
  WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians",
  WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.",
  DEBUG_WORLD: "true",
  RAID_SHARED_SECRET: SHARED_SECRET,
  WORLD_REGISTRY_JSON: JSON.stringify([{ worldId: "grays-world", url: `http://127.0.0.114:${CENSUS_PORT}`, raceLock: "grays" }]),
};
const PROFILE = "/home/hatch/workspace/.flow-profile-raid-load";
const W = Number(process.env.FLOW_W || 390), H = Number(process.env.FLOW_H || 844), DSF = 2.625;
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
    record(id, name, "FAIL", String(err.message || err).slice(0, 300));
    try { await screenshot(page, `${OUT}/fail-${id.replace(/\./g, "_")}.png`); } catch {}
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
const tidText = (id) => evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); return e ? e.textContent.replace(/\\s+/g, ' ').trim() : null; })()`).catch(() => null);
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
// The toast: play.tsx renders refusals in a fixed bottom div
// (bg-black/85 + border-amber-400/40). Capture verbatim, polling.
const toastNow = () => evaluate(page, `(() => {
  const d = [...document.querySelectorAll('div')].find(x => x.className && x.className.includes && x.className.includes('bg-black/85') && x.className.includes('fixed') && x.className.includes('z-50'));
  return d ? d.textContent.replace(/\\s+/g, ' ').trim() : null;
})()`).catch(() => null);
async function captureAnswer(ms = 6000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const t = await toastNow();
    if (t) return t;
    await sleep(250);
  }
  return null;
}
// The raid panel: post-fix it carries data-testid="raid-panel";
// pre-fix, find the card by its heading and walk up to the panel root.
const panelText = () => evaluate(page, `(() => {
  let root = document.querySelector('[data-testid="raid-panel"]');
  if (!root) {
    const h = [...document.querySelectorAll('h3')].find(x => /Raiding Party/.test(x.textContent || ''));
    if (!h) return null;
    root = h; for (let i = 0; i < 5 && root.parentElement; i++) root = root.parentElement;
  }
  return root ? root.innerText.replace(/\\s+/g, ' ').trim() : null;
})()`).catch(() => null);
const panelPoint = (re) => evaluate(page, `(() => {
  let root = document.querySelector('[data-testid="raid-panel"]');
  if (!root) {
    const h = [...document.querySelectorAll('h3')].find(x => /Raiding Party/.test(x.textContent || ''));
    if (!h) return null;
    root = h; for (let i = 0; i < 5 && root.parentElement; i++) root = root.parentElement;
  }
  const re = ${re};
  const b = [...root.querySelectorAll('button')].find(x => x.offsetParent && re.test(x.textContent));
  if (!b) return null;
  b.scrollIntoView({ block: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.replace(/\\s+/g, ' ').trim().slice(0, 60) };
})()`);
// A stack header in the ship picker: the StackedShips header button
// carries the ship name + "picked" count. Match by ship name.
const stackPoint = (name) => evaluate(page, `(() => {
  let root = document.querySelector('[data-testid="raid-panel"]');
  if (!root) {
    const h = [...document.querySelectorAll('h3')].find(x => /Raiding Party/.test(x.textContent || ''));
    if (!h) return null;
    root = h; for (let i = 0; i < 5 && root.parentElement; i++) root = root.parentElement;
  }
  const picker = root.querySelector('[data-testid="raid-ship-picker"]') || root;
  // The "N/N picked" count is stackExtra — a SIBLING of the header
  // button, not inside it (run-3 probe defect). Aim by the stack row:
  // the smallest container holding both the name and the picked count,
  // then its first button (the header toggle).
  const row = [...picker.querySelectorAll('li, div')].filter(x => x.textContent.includes(${JSON.stringify(name)}) && /picked|assigned/.test(x.textContent)).sort((a, b) => a.textContent.length - b.textContent.length)[0];
  const b = row ? [...row.querySelectorAll('button')].find(x => x.offsetParent) : null;
  if (!b) return null;
  b.scrollIntoView({ block: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.replace(/\\s+/g, ' ').trim().slice(0, 80) };
})()`);
// A colony card in the desk list: the card root holds "Name's Colony" +
// "Server:" lines; its buttons (Raid / confirm / GO) live inside.
const cardPoint = (name, re) => evaluate(page, `(() => {
  const heads = [...document.querySelectorAll('div')].filter(x => x.children.length && [...x.querySelectorAll(':scope > *')].some(c => (c.textContent || '').trim() === ${JSON.stringify(name)}));
  let card = null;
  for (const h of heads) { let n = h; for (let i = 0; i < 6 && n; i++) { if (/Server:/.test(n.textContent || '') && n.querySelectorAll('button').length) { card = n; break; } n = n.parentElement; } if (card) break; }
  if (!card) return null;
  const re = ${re};
  const b = [...card.querySelectorAll('button')].find(x => x.offsetParent && re.test(x.textContent));
  if (!b) { card.scrollIntoView({ block: 'center' }); return { cardOnly: true }; }
  b.scrollIntoView({ block: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.replace(/\\s+/g, ' ').trim().slice(0, 70) };
})()`);
const cardText = (name) => evaluate(page, `(() => {
  const heads = [...document.querySelectorAll('div')].filter(x => [...x.querySelectorAll(':scope > *')].some(c => (c.textContent || '').trim() === ${JSON.stringify(name)}));
  for (const h of heads) { let n = h; for (let i = 0; i < 6 && n; i++) { if (/Server:/.test(n.textContent || '')) return n.innerText.replace(/\\s+/g, ' ').trim().slice(0, 400); n = n.parentElement; } }
  return null;
})()`).catch(() => null);
const troopRowInput = (type, value) => evaluate(page, `(() => {
  let root = document.querySelector('[data-testid="raid-panel"]');
  if (!root) {
    const h = [...document.querySelectorAll('h3')].find(x => /Raiding Party/.test(x.textContent || ''));
    if (!h) return false;
    root = h; for (let i = 0; i < 5 && root.parentElement; i++) root = root.parentElement;
  }
  const row = [...root.querySelectorAll('div')].find(d => {
    const s = [...d.querySelectorAll(':scope > span')][0];
    return s && s.textContent.trim().toLowerCase().startsWith(${JSON.stringify(type)}) && d.querySelector('input[type="number"]');
  });
  if (!row) return false;
  const inp = row.querySelector('input[type="number"]');
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(value)});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);
const receiptText = () => tidText("raid-load-receipt");
const ledgerText = () => tidText("raid-readiness");

// ---------- boot ----------
{
  const { connect } = await import("node:net");
  const held = await new Promise((resolve) => {
    const s = connect(443, BIND);
    s.once("connect", () => { s.destroy(); resolve(true); });
    s.once("error", () => resolve(false));
  });
  if (held) { console.error(`[sf] ${BIND}:443 is held by another process — aborting rather than disturbing it`); process.exit(3); }
  // Serve ports are shared across crews (serve-dist binds locally
  // regardless of FLOW_BIND_IP): if either already answers, another
  // rig owns it — driving on would grade a stranger's build (proven
  // in run 1: EADDRINUSE + a foreign serverBuild ac6691d).
  for (const p of [PORT, CENSUS_PORT]) {
    const taken = await new Promise((resolve) => {
      const s = connect(p, "127.0.0.1");
      s.once("connect", () => { s.destroy(); resolve(true); });
      s.once("error", () => resolve(false));
    });
    if (taken) { console.error(`[sf] port ${p} already answers — another rig owns it, aborting`); process.exit(3); }
  }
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
    const r = await fetch(`http://127.0.0.114:${CENSUS_PORT}/api/world-census`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ secret: SHARED_SECRET }) });
    const j = await r.json().catch(() => null);
    censusUp = r.ok && j?.census?.worldId === "grays-world";
  } catch { await sleep(1000); }
}
if (!censusUp) { console.error("[sf] census stand-in never answered"); censusProc.kill("SIGKILL"); process.exit(2); }

if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[sf] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, FLOW_CHDIR_SITE: "1", FLOW_API_LOG: `${SITE_DIR}.flow-api.log` } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
serverProc.stdout.on("data", (d) => process.stderr.write("[serve-out] " + d));
serverProc.on("exit", (c, sig) => console.log(`[sf] serve-dist EXIT code=${c} signal=${sig}`));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[sf] dist server never came up"); serverProc.kill("SIGKILL"); censusProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: BIND } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
tlsProc.stdout.on("data", (d) => process.stderr.write("[tls-out] " + d));
await sleep(3000);
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[sf] /api/health: ${JSON.stringify(shellHealth).slice(0, 160)} (expected serverBuild=${EXPECT_BUILD})`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
proc.on("exit", (c, sig) => console.log(`[sf] chrome EXIT code=${c} signal=${sig}`));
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

const ACCOUNT = "Raidload" + String(Date.now()).slice(-6);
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
const readRaid = async () => {
  const g = await readGame();
  const raids = g?.worldMap?.raids ?? [];
  return raids.find((r) => r.status === "preparing") ?? raids[raids.length - 1] ?? null;
};

// ---------- 0 — stamp assert ----------
await step("0.0", "stamp: /api/health serverBuild == tree HEAD", async () => {
  if (!shellHealth) return fail("health unreachable");
  return shellHealth.serverBuild === EXPECT_BUILD
    ? pass(`serverBuild=${shellHealth.serverBuild}`)
    : fail(`serverBuild=${shellHealth.serverBuild} != HEAD ${EXPECT_BUILD}`);
});
if (shellHealth?.serverBuild !== EXPECT_BUILD) {
  console.error("[sf] stamp mismatch — the server on the wire is not this tree; aborting before the journeys");
  try { proc.kill("SIGKILL"); } catch {}
  try { serverProc.kill("SIGKILL"); } catch {}
  try { tlsProc.kill("SIGKILL"); } catch {}
  try { censusProc.kill("SIGKILL"); } catch {}
  process.exit(2);
}

// ---------- founding (belt/report-doors pattern, copied) ----------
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

// ---------- seed: Hans's own shape — 8 ready ships, a mustered roster,
// supplies + chipsets, and two ACTIVE foreign colonies on two worlds ----------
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
await step("0.7", "seed: fleet + roster + chipsets + known colonies on two worlds", async () => {
  const sp = await findSavePath();
  if (!sp) return fail(`no save file found for ${ACCOUNT} under data/saves`);
  savePath = sp;
  const raw = JSON.parse(await readFile(savePath, "utf-8"));
  const st = raw.games[raw.activeGameId];
  if (!st) return fail("no active game in the save");
  const race = st.race ?? "draconians";
  const ship = (id, cls, name) => ({ id, class: cls, raceId: race, name, status: "ready" });
  st.worldMap = st.worldMap ?? {};
  st.worldMap.shipyard = st.worldMap.shipyard ?? { queue: [], ships: [], seq: 1 };
  st.worldMap.shipyard.ships = [
    ship("rl-ship-1", "scout", "Ashen Eye"),
    ship("rl-ship-2", "frigate", "Ashen Claw"),
    ship("rl-ship-3", "frigate", "Ashen Claw"),
    ship("rl-ship-4", "bulwark", "Ashen Bulwark"),
    ship("rl-ship-5", "vanguard", "Ashen Vanguard"),
    ship("rl-ship-6", "fatcat", "Hoard Drake"),
    ship("rl-ship-7", "fatcat", "Hoard Drake"),
    ship("rl-ship-8", "herald", "War-Drum"),
  ];
  st.worldMap.known = st.worldMap.known ?? {};
  st.worldMap.known["nephilim-world:col-neph-1"] = {
    id: "col-neph-1", serverId: "nephilim-world", ownerName: "NEPHILIM MALICE",
    race: "nephilim", status: "active", lastScouted: Date.now(),
  };
  st.worldMap.known["watchers-beta:col-ath-1"] = {
    id: "col-ath-1", serverId: "watchers-beta", ownerName: "Athyrio",
    race: "watchers", status: "active", lastScouted: Date.now(),
  };
  // Exhibit #3: THE EMBERHOLD — abandoned, intel 9h 33m stale (the
  // owner's screenshot), no loot observed.
  st.worldMap.known["watchers-beta:col-emb-1"] = {
    id: "col-emb-1", serverId: "watchers-beta", ownerName: "The Emberhold",
    race: "watchers", status: "abandoned",
    lastScouted: Date.now() - (9 * 3600 + 33 * 60) * 1000,
  };
  const cohort = (type, count, i) => ({ id: `c-${type}-${i}`, type, tier: 1, count, veterans: 0, musteredAt: Date.now() - i * 1000 });
  st.troops = st.troops ?? {};
  st.troops.home = st.troops.home ?? {};
  st.troops.home.roster = {
    cohorts: [cohort("bulwark", 119, 1), cohort("reaver", 146, 2), cohort("longeye", 100, 3), cohort("thunder", 104, 4), cohort("warden", 94, 5)],
    committedWeight: 0, seq: 5,
  };
  st.resources = { ...(st.resources ?? {}), supplies: 9000, gas: 900, chipsets: 25 };
  // RACE (proof run 2): a save initiated by the pre-reload page can
  // land AFTER the seed write and clobber it (the file came back with
  // known=[] once). Write → reload → verify, and re-seed up to 3
  // times: later passes land after the stale savers have flushed.
  for (let attempt = 1; attempt <= 3; attempt++) {
    const rawNow = JSON.parse(await readFile(savePath, "utf-8"));
    const stNow = rawNow.games[rawNow.activeGameId];
    if (stNow) {
      stNow.worldMap = stNow.worldMap ?? {};
      stNow.worldMap.shipyard = st.worldMap.shipyard;
      stNow.worldMap.known = st.worldMap.known;
      stNow.troops = st.troops;
      stNow.resources = st.resources;
      await writeFile(savePath, JSON.stringify(rawNow));
    }
    await page.send("Page.reload", {});
    await sleep(9000);
    if (!(await inGame())) {
      const peek = (await bodyText().catch(() => "")).replace(/\s+/g, " ").slice(0, 220);
      return fail(`not in game after seed reload — page says: ${peek}`);
    }
    const g = await readGame();
    const known = Object.keys(g?.worldMap?.known ?? {});
    if (known.includes("nephilim-world:col-neph-1") && known.includes("watchers-beta:col-ath-1")) {
      return pass(`seeded + reloaded (8 ships, 563 troops, 25 chipsets, 3 foreign colonies; attempt ${attempt})`);
    }
    if (attempt === 3) return fail(`known colonies after reload: ${known.join(", ").slice(0, 160)}`);
    await sleep(2000);
  }
  return fail("seed loop fell through");
});

// ---------- the desk ----------
const openWorldTab = async () => {
  const b = await findBtn("World", true).catch(() => null);
  if (b) { await tap(page, b.x, b.y); await sleep(2500); }
  return !!(await testIdPresent("world-stage").catch(() => false));
};
const openDesk = async () => {
  if (await testIdPresent("world-desk")) return true;
  const door = await tapTestId("world-desk-door");
  if (!door) return false;
  return waitTestId("world-desk", 15000);
};
const scrollPanelTop = async () => {
  await evaluate(page, `(() => { let root = document.querySelector('[data-testid="raid-panel"]'); if (!root) { const h = [...document.querySelectorAll('h3')].find(x => /Raiding Party/.test(x.textContent || '')); if (h) { root = h; for (let i = 0; i < 5 && root.parentElement; i++) root = root.parentElement; } } if (root) root.scrollIntoView({ block: 'start' }); })()`).catch(() => {});
  await sleep(700);
};

await step("1.1", "world desk opens: form-party panel + both seeded colonies listed", async () => {
  if (!(await openWorldTab())) return fail("world stage never stood");
  if (!(await openDesk())) return fail("the world desk never opened");
  const t = await bodyText();
  const neph = t.includes("NEPHILIM MALICE's Colony");
  const ath = t.includes("Athyrio's Colony");
  const formBtn = await panelPoint(/Form Raid Party/i);
  await screenshot(page, `${OUT}/01-desk.png`);
  return formBtn && neph && ath
    ? pass("Form Raid Party stands; NEPHILIM MALICE (nephilim-world) + Athyrio (watchers-beta) in the list")
    : fail(`formBtn=${!!formBtn} nephilimListed=${neph} athyrioListed=${ath}`);
});

await step("1.2", "form the party — panel stands, no target yet", async () => {
  const b = await panelPoint(/Form Raid Party/i);
  if (!b) return fail("no Form Raid Party button");
  await tap(page, b.x, b.y);
  await sleep(3500);
  const raid = await readRaid();
  const pt = await panelText();
  await screenshot(page, `${OUT}/02-party-formed.png`);
  return raid && raid.status === "preparing" && !raid.targetColonyId
    ? pass(`party ${raid.id} preparing, target empty; panel target line: "${(pt || "").match(/Target[^·]*/)?.[0] ?? "?"}"`)
    : fail(`raid=${JSON.stringify(raid && { id: raid.id, status: raid.status, target: raid.targetColonyId })}`);
});

// Target from the colony card — the road Hans took from the report.
await step("1.3", "tap Raid on NEPHILIM MALICE's card — the party targets it", async () => {
  // Expand the card first (the Raid button lives in the opened card).
  // Run 3 missed the expansion on a fresh list (probe aim/timing) —
  // retry the expand→find cycle instead of failing on one pass.
  let pt = null;
  for (let attempt = 0; attempt < 6 && (!pt || pt.cardOnly); attempt++) {
    pt = await cardPoint("NEPHILIM MALICE's Colony", /Raid/i);
    if (pt && !pt.cardOnly) break;
    const anyTap = await evaluate(page, `(() => { const el = [...document.querySelectorAll('*')].find(x => x.children.length === 0 && (x.textContent || '').trim() === "NEPHILIM MALICE's Colony"); if (!el) return null; el.scrollIntoView({block:'center'}); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (anyTap) { await tap(page, anyTap.x, anyTap.y); }
    await sleep(1500);
  }
  if (!pt || pt.cardOnly) return fail("no Raid button found on the NEPHILIM MALICE card after repeated expansion attempts");
  await tap(page, pt.x, pt.y);
  await sleep(3500);
  const raid = await readRaid();
  await scrollPanelTop();
  const ptxt = await panelText();
  await screenshot(page, `${OUT}/03-target-set.png`);
  const targeted = raid?.targetColonyId === "col-neph-1" && raid?.targetServerId === "nephilim-world";
  return targeted
    ? pass(`raid targets NEPHILIM MALICE (nephilim-world); card word: "${(await cardText("NEPHILIM MALICE's Colony") || "").slice(0, 140)}"`)
    : fail(`raid target = ${raid?.targetServerId}:${raid?.targetColonyId}; panel: ${(ptxt || "").slice(0, 160)}`);
});

// JOB 1 core: load BEFORE any ship is assigned — capture the answer verbatim.
await step("2.1", "load troops + supplies with NO ships assigned — the answer, verbatim", async () => {
  await scrollPanelTop();
  const typed = await troopRowInput("thunder", "50");
  if (!typed) return fail("no thunder input row in the panel");
  // Aim at the THUNDER row's own button (panelPoint's first match is
  // the bulwark row, whose empty input only earns the count hint) and
  // read the RECEIPT FIRST: it fades in ~3.5s, while a toast hunt would
  // poll past the fade (both were run-5 probe defects).
  const loadBtn = await evaluate(page, `(() => {
    let root = document.querySelector('[data-testid="raid-panel"]');
    if (!root) { const h = [...document.querySelectorAll('h3')].find(x => /Raiding Party/.test(x.textContent || '')); if (!h) return null; root = h; for (let i = 0; i < 5 && root.parentElement; i++) root = root.parentElement; }
    const row = [...root.querySelectorAll('div')].find(d => { const s = [...d.querySelectorAll(':scope > span')][0]; return s && s.textContent.trim().toLowerCase().startsWith("thunder") && d.querySelector('button'); });
    if (!row) return null;
    const btn = [...row.querySelectorAll('button')].find(x => /Load Troops/.test(x.textContent));
    if (!btn) return null;
    btn.scrollIntoView({ block: 'center' });
    const r = btn.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (!loadBtn) return fail("no Load Troops button on the thunder row");
  await tap(page, loadBtn.x, loadBtn.y);
  let receipt = null;
  for (let i = 0; i < 8 && !receipt; i++) { await sleep(300); receipt = await receiptText(); }
  const toast = await captureAnswer(2000);
  const raid = await readRaid();
  const troopsLoaded = raid ? Object.values(raid.troops ?? {}).reduce((a, by) => a + Object.values(by).reduce((x, y) => x + (y ?? 0), 0), 0) : -1;
  await screenshot(page, `${OUT}/04-load-no-ships.png`);
  const saidShips = /no ships|ships assigned|tap ships/i.test(receipt || "");
  return troopsLoaded === 0 && saidShips
    ? pass(`nothing loaded; the panel itself says: "${receipt}"${toast ? ` (toast: "${toast}")` : ""}`)
    : fail(`troopsLoaded=${troopsLoaded} receipt="${receipt}" toast="${toast}" — the panel does not name the missing ships`);
});

// One-act ships: tap on = assigned, tap off = unassigned, counts live.
await step("2.2", "one-act ships: tap assigns, tap again unassigns, room follows", async () => {
  await scrollPanelTop();
  const eye = await stackPoint("Ashen Eye");
  if (!eye) return fail("no Ashen Eye stack in the picker");
  await tap(page, eye.x, eye.y);
  await sleep(3000);
  let raid = await readRaid();
  let pt = await panelText();
  const oneAssigned = raid?.shipIds?.length === 1 && /Ships \(1 assigned\)/.test(pt || "");
  const room200 = /\/ 200/.test(pt || "");
  await screenshot(page, `${OUT}/05-one-ship.png`);
  if (!oneAssigned) {
    // OBSERVE the old road: if an Assign Ships button stands, press it
    // and convict whether assignment takes in the real host wiring.
    const assignBtn = await panelPoint(/Assign Ships/i);
    if (assignBtn) {
      await tap(page, assignBtn.x, assignBtn.y);
      await sleep(3000);
      raid = await readRaid();
      pt = await panelText();
      // And once assigned the old way, do loads take? (wiring vs trap)
      let loadWord = "not probed";
      if (raid?.shipIds?.length) {
        if (await troopRowInput("thunder", "10")) {
          const rows = await evaluate(page, `(() => { let root = document.querySelector('[data-testid="raid-panel"]'); if (!root) { const h = [...document.querySelectorAll('h3')].find(x => /Raiding Party/.test(x.textContent || '')); if (h) { root = h; for (let i = 0; i < 5 && root.parentElement; i++) root = root.parentElement; } } if (!root) return 0; return [...root.querySelectorAll('button')].filter(b => /Load Troops/.test(b.textContent)).length; })()`);
          const lb = await panelPoint(/Load Troops/i);
          if (lb) { await tap(page, lb.x, lb.y); await sleep(3000); }
          const r2 = await readRaid();
          const tot = r2 ? Object.values(r2.troops ?? {}).reduce((a, by) => a + Object.values(by).reduce((x, y) => x + (y ?? 0), 0), 0) : -1;
          loadWord = `load-after-assign landed ${tot} troops (row buttons: ${rows})`;
        }
      }
      return fail(`tap alone assigned nothing (header: "${(pt || "").match(/Ships \(\d+ assigned\)/)?.[0] ?? "?"}"); after the separate Assign Ships tap: shipIds=${raid?.shipIds?.length ?? "?"} — assignment ${raid?.shipIds?.length ? "TAKES via the button (staging trap, not a wiring break)" : "does NOT take (wiring break)"}; ${loadWord}`);
    }
    return fail(`tap assigned nothing and no Assign Ships button stands; header: "${(pt || "").match(/Ships \(\d+ assigned\)/)?.[0] ?? "?"}"`);
  }
  if (!room200) return fail(`1 ship assigned but troop room does not read 200: "${(pt || "").match(/Troops loaded[^·]*/)?.[0] ?? pt?.slice(0, 140)}"`);
  const drum = await stackPoint("War-Drum");
  if (!drum) return fail("no War-Drum stack");
  await tap(page, drum.x, drum.y);
  await sleep(3000);
  raid = await readRaid();
  pt = await panelText();
  const twoAssigned = raid?.shipIds?.length === 2 && /\/ 500/.test(pt || "");
  if (!twoAssigned) return fail(`after War-Drum tap: shipIds=${raid?.shipIds?.length} room line="${(pt || "").match(/Troops loaded[^·]*/)?.[0] ?? "?"}"`);
  const eye2 = await stackPoint("Ashen Eye");
  await tap(page, eye2.x, eye2.y);
  await sleep(3000);
  raid = await readRaid();
  pt = await panelText();
  const backToOne = raid?.shipIds?.length === 1 && raid.shipIds[0] === "rl-ship-8";
  return backToOne
    ? pass("tap = assign, tap again = unassign; room 200 → 500 → back to the herald alone")
    : fail(`unassign tap left shipIds=${JSON.stringify(raid?.shipIds)}`);
});

// The over-room clamp: scout(200) + herald(300) stand assigned from 2.2's
// end state? No — 2.2 ends with ONLY the herald (300). Assign the scout
// too (room 500), fill 200, then ask 146 reaver: only 300 fit… roster
// reaver = 146 < 300. Use bulwark 119 + reaver 146 + longeye 100 = 365,
// then thunder 104 → 469 ≤ 500 fits. Tighten: room 500, load bulwark 119,
// reaver 146, longeye 100, warden 94 = 459; thunder ask 104 → 41 fit.
await step("2.3", "the over-room load loads what fits and SAYS so", async () => {
  const eye = await stackPoint("Ashen Eye");
  if (!eye) return fail("no Ashen Eye stack");
  await tap(page, eye.x, eye.y);
  await sleep(3000);
  let raid = await readRaid();
  if (raid?.shipIds?.length !== 2) return fail(`expected scout+herald assigned, got ${raid?.shipIds?.length}`);
  for (const [type, n] of [["bulwark", "119"], ["reaver", "146"], ["longeye", "100"], ["warden", "94"]]) {
    if (!(await troopRowInput(type, n))) return fail(`no ${type} input row`);
    const b = await panelPoint(/Load Troops/i);
    // The Load Troops buttons are per-row; panelPoint finds the first —
    // rows render in roster order (bulwark, reaver, longeye, thunder,
    // warden); aim by row instead:
    const rowBtn = await evaluate(page, `(() => {
      let root = document.querySelector('[data-testid="raid-panel"]');
      if (!root) { const h = [...document.querySelectorAll('h3')].find(x => /Raiding Party/.test(x.textContent || '')); if (!h) return null; root = h; for (let i = 0; i < 5 && root.parentElement; i++) root = root.parentElement; }
      const row = [...root.querySelectorAll('div')].find(d => { const s = [...d.querySelectorAll(':scope > span')][0]; return s && s.textContent.trim().toLowerCase().startsWith(${JSON.stringify(type)}) && d.querySelector('button'); });
      if (!row) return null;
      const btn = [...row.querySelectorAll('button')].find(x => /Load Troops/.test(x.textContent));
      if (!btn) return null;
      btn.scrollIntoView({ block: 'center' });
      const r = btn.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    if (!rowBtn) return fail(`no Load Troops button on the ${type} row`);
    await tap(page, rowBtn.x, rowBtn.y);
    await sleep(2800);
  }
  raid = await readRaid();
  const loaded1 = raid ? Object.values(raid.troops ?? {}).reduce((a, by) => a + Object.values(by).reduce((x, y) => x + (y ?? 0), 0), 0) : -1;
  if (loaded1 !== 459) return fail(`setup loads landed at ${loaded1}, expected 459`);
  if (!(await troopRowInput("thunder", "104"))) return fail("no thunder row");
  const tBtn = await evaluate(page, `(() => {
    let root = document.querySelector('[data-testid="raid-panel"]');
    if (!root) { const h = [...document.querySelectorAll('h3')].find(x => /Raiding Party/.test(x.textContent || '')); if (!h) return null; root = h; for (let i = 0; i < 5 && root.parentElement; i++) root = root.parentElement; }
    const row = [...root.querySelectorAll('div')].find(d => { const s = [...d.querySelectorAll(':scope > span')][0]; return s && s.textContent.trim().toLowerCase().startsWith("thunder") && d.querySelector('button'); });
    if (!row) return null;
    const btn = [...row.querySelectorAll('button')].find(x => /Load Troops/.test(x.textContent));
    if (!btn) return null;
    btn.scrollIntoView({ block: 'center' });
    const r = btn.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (!tBtn) return fail("no thunder Load button");
  await tap(page, tBtn.x, tBtn.y);
  await sleep(3000);
  const receipt = await receiptText();
  raid = await readRaid();
  const loaded2 = raid ? Object.values(raid.troops ?? {}).reduce((a, by) => a + Object.values(by).reduce((x, y) => x + (y ?? 0), 0), 0) : -1;
  await screenshot(page, `${OUT}/06-clamp.png`);
  return loaded2 === 500 && /Only 41 of 104/.test(receipt || "")
    ? pass(`room filled to exactly 500; receipt: "${receipt}"`)
    : fail(`loaded=${loaded2} (want 500) receipt="${receipt}"`);
});

// Supplies ride.
await step("2.4", "load supplies — receipt + totals move", async () => {
  await scrollPanelTop();
  const ok = await evaluate(page, `(() => {
    let root = document.querySelector('[data-testid="raid-panel"]');
    if (!root) { const h = [...document.querySelectorAll('h3')].find(x => /Raiding Party/.test(x.textContent || '')); if (!h) return false; root = h; for (let i = 0; i < 5 && root.parentElement; i++) root = root.parentElement; }
    const inp = root.querySelector('[data-testid="raid-supply-input"]') || [...root.querySelectorAll('input[type="number"]')].find(i => i.closest('div'));
    return !!inp;
  })()`);
  if (!ok) return fail("no supplies input in the panel");
  const typed = await evaluate(page, `(() => {
    let root = document.querySelector('[data-testid="raid-panel"]');
    if (!root) { const h = [...document.querySelectorAll('h3')].find(x => /Raiding Party/.test(x.textContent || '')); if (!h) return false; root = h; for (let i = 0; i < 5 && root.parentElement; i++) root = root.parentElement; }
    const inp = root.querySelector('[data-testid="raid-supply-input"]');
    if (!inp) return false;
    const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
    p.set.call(inp, "500");
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  if (!typed) return fail("supplies input has no testid handle (raid-supply-input)");
  const b = await panelPoint(/Load Supplies/i);
  if (!b) return fail("no Load Supplies button");
  await tap(page, b.x, b.y);
  await sleep(3000);
  const raid = await readRaid();
  const receipt = await receiptText();
  return raid?.supplies === 500 && /Loaded 500 supplies/.test(receipt || "")
    ? pass(`supplies aboard: 500; receipt: "${receipt}"`)
    : fail(`raid.supplies=${raid?.supplies} receipt="${receipt}"`);
});

// Chipsets ride — the door that did not exist.
await step("2.5", "chipsets: load 10 from the colony, unload 4 back", async () => {
  const typed = await evaluate(page, `(() => {
    const inp = document.querySelector('[data-testid="raid-chipset-input"]');
    if (!inp) return false;
    const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
    p.set.call(inp, "10");
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  if (!typed) return fail("no chipset row in the panel (raid-chipset-input missing)");
  const b = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="raid-chipset-load"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!b) return fail("no chipset Load button");
  await tap(page, b.x, b.y);
  await sleep(3000);
  let g = await readGame();
  let raid = await readRaid();
  const carried1 = raid?.chipsets ?? 0;
  const colony1 = g?.resources?.chipsets ?? -1;
  if (carried1 !== 10 || colony1 !== 15) return fail(`after load: carried=${carried1} colony chipsets=${colony1} (want 10 / 15)`);
  const typed2 = await evaluate(page, `(() => {
    const inp = document.querySelector('[data-testid="raid-chipset-input"]');
    if (!inp) return false;
    const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
    p.set.call(inp, "4");
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  if (!typed2) return fail("chipset input vanished before unload");
  const u = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="raid-chipset-unload"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!u) return fail("no chipset Unload button");
  await tap(page, u.x, u.y);
  await sleep(3000);
  g = await readGame();
  raid = await readRaid();
  const receipt = await receiptText();
  await screenshot(page, `${OUT}/07-chipsets.png`);
  return (raid?.chipsets ?? 0) === 6 && (g?.resources?.chipsets ?? -1) === 19
    ? pass(`chipsets aboard 6, colony back to 19; receipt: "${receipt}"`)
    : fail(`carried=${raid?.chipsets} colony=${g?.resources?.chipsets} receipt="${receipt}"`);
});

// The readiness ledger reads READY.
await step("2.6", "readiness ledger: five lines + READY TO LAUNCH", async () => {
  await scrollPanelTop();
  const ledger = await ledgerText();
  await screenshot(page, `${OUT}/08-ready.png`);
  if (!ledger) return fail("no readiness ledger stands over Launch (raid-readiness missing)");
  const checks = {
    target: /TARGET/.test(ledger) && /NEPHILIM MALICE/.test(ledger),
    ships: /SHIPS/.test(ledger) && /2 assigned/.test(ledger),
    troops: /TROOPS/.test(ledger) && /500 \/ 500/.test(ledger),
    supplies: /SUPPLIES/.test(ledger) && /500/.test(ledger),
    chipsets: /CHIPSETS/.test(ledger) && /6/.test(ledger),
    verdict: /READY TO LAUNCH/.test(ledger),
  };
  const bad = Object.entries(checks).filter(([, v]) => !v).map(([k]) => k);
  return bad.length === 0
    ? pass(`ledger: "${ledger}"`)
    : fail(`ledger lines failing: ${bad.join(", ")} — ledger reads: "${ledger}"`);
});

// Unassign everything: NOT READY, naming ships; Launch explains + points.
await step("2.7", "unassign all — NOT READY names ships; Launch tap points at the ship list", async () => {
  for (const name of ["Ashen Eye", "War-Drum"]) {
    const s = await stackPoint(name);
    if (!s) return fail(`no ${name} stack to unassign`);
    await tap(page, s.x, s.y);
    await sleep(2800);
  }
  const raid = await readRaid();
  if ((raid?.shipIds?.length ?? -1) !== 0) return fail(`ships not all off: ${JSON.stringify(raid?.shipIds)}`);
  const ledger = await ledgerText();
  if (!/NOT READY/.test(ledger || "")) return fail(`ledger after unassign-all: "${ledger}"`);
  const launch = await panelPoint(/Launch Raid/i);
  if (!launch) return fail("no Launch Raid button");
  await tap(page, launch.x, launch.y);
  await sleep(1500);
  const gate = await tidText("raid-launch-gate");
  const pickerInView = await evaluate(page, `(() => {
    const p = document.querySelector('[data-testid="raid-ship-picker"]');
    if (!p) return false;
    const r = p.getBoundingClientRect();
    return r.bottom > 0 && r.top < window.innerHeight;
  })()`).catch(() => false);
  const raid2 = await readRaid();
  await screenshot(page, `${OUT}/09-not-ready.png`);
  return /ship/i.test(gate || "") && pickerInView && raid2?.status === "preparing"
    ? pass(`gate line: "${gate}"; ship picker scrolled into view; raid still preparing (no launch)`)
    : fail(`gate="${gate}" pickerInView=${pickerInView} status=${raid2?.status}`);
});

// Re-assign one ship — READY returns (the loads stayed with the party).
await step("2.8", "re-assign one ship — READY returns, loads stayed aboard", async () => {
  const eye = await stackPoint("Ashen Eye");
  if (!eye) return fail("no Ashen Eye stack");
  await tap(page, eye.x, eye.y);
  await sleep(3000);
  const ledger = await ledgerText();
  const raid = await readRaid();
  const troops = raid ? Object.values(raid.troops ?? {}).reduce((a, by) => a + Object.values(by).reduce((x, y) => x + (y ?? 0), 0), 0) : -1;
  // Room is now the scout's 200 with 500 troops riding — loads belong
  // to the PARTY, not the hulls (raid.troops is per-party in the data
  // model), and the verdict mirrors raidLaunchBlocker exactly:
  // target + ≥1 ship + ≥1 troop = READY.
  await screenshot(page, `${OUT}/10-reassign.png`);
  return troops === 500 && /READY TO LAUNCH/.test(ledger || "")
    ? pass(`loads stayed with the party (500 troops, ${raid?.supplies} supplies, ${raid?.chipsets} chipsets); verdict READY again`)
    : fail(`troops after re-assign = ${troops}; ledger: "${ledger}"`);
});

// JOB 1 (added exhibit) + JOB 2: the cross-world Raid tap. The party is
// aimed at NEPHILIM MALICE (nephilim-world). Raid tapped on Athyrio —
// ACTIVE, watchers-beta, a DIFFERENT world. Capture the answer verbatim.
await step("3.1", "Raid on Athyrio (different world) — confirm in plain words, no silent retarget", async () => {
  await scrollPanelTop();
  const before = await readRaid();
  if (before?.targetColonyId !== "col-ath-1" && before?.targetServerId !== "nephilim-world") {
    // Legs above end targeted on Nephilim; if a prior leg moved it,
    // say so rather than pretend.
    console.log(`[sf] note: target before Athyrio tap = ${before?.targetServerId}:${before?.targetColonyId}`);
  }
  let pt = await cardPoint("Athyrio's Colony", /Raid/i);
  if (!pt || pt.cardOnly) {
    const nameTap = await evaluate(page, `(() => { const el = [...document.querySelectorAll('*')].find(x => x.children.length === 0 && (x.textContent || '').trim() === "Athyrio's Colony"); if (!el) return null; el.scrollIntoView({block:'center'}); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (nameTap) { await tap(page, nameTap.x, nameTap.y); await sleep(1200); }
    pt = await cardPoint("Athyrio's Colony", /Raid/i);
  }
  if (!pt || pt.cardOnly) return fail("no Raid button on Athyrio's card");
  const ansP = captureAnswer(5000);
  await tap(page, pt.x, pt.y);
  const toast = await ansP;
  await sleep(1500);
  const card = await cardText("Athyrio's Colony");
  const raid = await readRaid();
  await screenshot(page, `${OUT}/11-athyrio-tap.png`);
  const stillNephilim = raid?.targetColonyId === "col-neph-1";
  // The confirm line lives in the detail (a sibling of the card root
  // cardText reads) — search the document for the sentence itself.
  const confirmText = await evaluate(page, `(() => {
    const el = [...document.querySelectorAll('p, div')].filter(x => /one target/i.test(x.textContent || '')).sort((a, b) => (a.textContent || '').length - (b.textContent || '').length)[0];
    return el ? (el.textContent || '').replace(/\\s+/g, ' ').trim() : null;
  })()`).catch(() => null);
  const confirmShown = !!confirmText && /NEPHILIM MALICE/i.test(confirmText) && /watchers-beta/i.test(confirmText);
  return stillNephilim && confirmShown
    ? pass(`target untouched (still Nephilim); the card answers: "${(card || "").slice(0, 220)}"${toast ? ` toast: "${toast}"` : ""}`)
    : fail(`target after tap = ${raid?.targetServerId}:${raid?.targetColonyId} (silent retarget if Athyrio); toast="${toast}"; card: "${(card || "").slice(0, 220)}"`);
});

await step("3.2", "KEEP the current target — the confirm stands down", async () => {
  const keep = await cardPoint("Athyrio's Colony", /Keep/i);
  if (!keep || keep.cardOnly) return fail("no Keep button on the Athyrio confirm");
  await tap(page, keep.x, keep.y);
  await sleep(1500);
  const raid = await readRaid();
  return raid?.targetColonyId === "col-neph-1"
    ? pass("Kept NEPHILIM MALICE; the party never moved")
    : fail(`target = ${raid?.targetServerId}:${raid?.targetColonyId}`);
});

await step("3.3", "Raid Athyrio instead — replaces, says so, GO walks to the panel", async () => {
  let pt = await cardPoint("Athyrio's Colony", /Raid/i);
  if (!pt || pt.cardOnly) return fail("no Raid button for the second tap");
  await tap(page, pt.x, pt.y);
  await sleep(1200);
  const swap = await cardPoint("Athyrio's Colony", /instead/i);
  if (!swap || swap.cardOnly) return fail("no 'Raid Athyrio instead' confirm button");
  await tap(page, swap.x, swap.y);
  await sleep(3500);
  const raid = await readRaid();
  const card = await cardText("Athyrio's Colony");
  const go = await cardPoint("Athyrio's Colony", /Go to the party/i);
  await screenshot(page, `${OUT}/12-athyrio-swapped.png`);
  if (raid?.targetColonyId !== "col-ath-1" || raid?.targetServerId !== "watchers-beta") {
    return fail(`after swap: target = ${raid?.targetServerId}:${raid?.targetColonyId}; card: "${(card || "").slice(0, 200)}"`);
  }
  if (!go || go.cardOnly) return fail(`target swapped but no GO button on the card; card: "${(card || "").slice(0, 200)}"`);
  await tap(page, go.x, go.y);
  await sleep(1500);
  const panelInView = await evaluate(page, `(() => {
    const p = document.querySelector('[data-testid="raid-panel"]');
    if (!p) return false;
    const r = p.getBoundingClientRect();
    return r.bottom > 0 && r.top < window.innerHeight;
  })()`).catch(() => false);
  const pt2 = await panelText();
  return panelInView && /Athyrio/.test(pt2 || "")
    ? pass(`target now Athyrio (watchers-beta); GO scrolled the party panel into view, target line: "${(pt2 || "").match(/Target[^·]*/)?.[0] ?? "?"}"`)
    : fail(`panelInView=${panelInView}; panel target: "${(pt2 || "").match(/Target[^·]*/)?.[0] ?? "?"}"`);
});

// ---------- 4. exhibit #3: the Emberhold Explore-Yes ----------
// The detail root: walk up from its h3 (the panelText-proven pattern).
// Run 4's aria-label selector never matched in the real DOM — probe
// defect, replaced by this.
const embRootExpr = `(() => {
  const h = [...document.querySelectorAll('h3')].find(x => (x.textContent || '').trim() === "The Emberhold's Colony");
  if (!h) return null;
  let root = h; for (let i = 0; i < 5 && root.parentElement; i++) root = root.parentElement;
  return root;
})()`;
const embDetailText = () => evaluate(page, `(() => { const d = ${embRootExpr}; return d ? d.innerText.replace(/\\s+/g, ' ').trim() : null; })()`).catch(() => null);
const embBtn = async (re) => {
  const inRoot = await evaluate(page, `(() => {
    const d = ${embRootExpr};
    if (!d) return null;
    const re = ${re};
    const b = [...d.querySelectorAll('button')].find(x => x.offsetParent && re.test((x.textContent || '').trim()));
    if (!b) return null;
    b.scrollIntoView({ block: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.replace(/\\s+/g, ' ').trim().slice(0, 50) };
  })()`).catch(() => null);
  if (inRoot) return inRoot;
  // Fallback: the cardPoint walk (proven on the Athyrio confirm).
  const viaCard = await cardPoint("The Emberhold's Colony", re).catch(() => null);
  return viaCard && !viaCard.cardOnly ? viaCard : null;
};
async function openEmberhold() {
  for (let attempt = 0; attempt < 6; attempt++) {
    if (await embDetailText()) return true;
    // Ground truth: an Explore button reachable inside the card's
    // wrapper also means the detail stands (embDetailText's h3 hunt
    // is the flakier signal — stop toggling once Explore is findable,
    // or the loop opens and re-closes the accordion).
    const ex = await cardPoint("The Emberhold's Colony", /^Explore/);
    if (ex && !ex.cardOnly) return true;
    // The expansion tap that works (1.3's pattern): tap the name LEAF
    // directly — cardPoint's head hunt can't see the header button
    // (the name's parent chain holds no matching div), so a
    // cardPoint-only loop taps nothing at all (run 6 diag:
    // nameLeaves=1, yet no tap ever landed).
    const leaf = await evaluate(page, `(() => { const el = [...document.querySelectorAll('*')].find(x => x.children.length === 0 && (x.textContent || '').trim() === "The Emberhold's Colony"); if (!el) return null; el.scrollIntoView({block:'center'}); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (leaf) await tap(page, leaf.x, leaf.y).catch(() => {});
    await sleep(1500);
  }
  return !!(await embDetailText()) || !!((await cardPoint("The Emberhold's Colony", /^Explore/))?.x);
}

await step("4.1", "Emberhold card: abandoned, stale intel, the no-loot line names the fresh look", async () => {
  if (!(await openEmberhold())) {
    const diag = await evaluate(page, `(() => ({
      h3s: [...document.querySelectorAll('h3')].map(x => (x.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 60)),
      nameLeaves: [...document.querySelectorAll('*')].filter(x => x.children.length === 0 && (x.textContent || '').trim() === "The Emberhold's Colony").length,
      bodyHas: document.body.innerText.includes("The Emberhold"),
    }))()`).catch((e) => ({ error: String(e) }));
    await screenshot(page, `${OUT}/13-emberhold-card.png`);
    return fail(`Emberhold detail never opened — diag: ${JSON.stringify(diag).slice(0, 260)}`);
  }
  const txt = await embDetailText();
  if (!/ABANDONED/i.test(txt || "")) return fail(`detail does not read ABANDONED: ${(txt || "").slice(0, 160)}`);
  await screenshot(page, `${OUT}/13-emberhold-card.png`);
  return /fresh look/i.test(txt || "")
    ? pass(`no-loot line: "${(txt || "").match(/No loot observed[^·]*/)?.[0] ?? ""}"`)
    : fail(`loot line still contradicts the Explore offer: "${(txt || "").match(/No loot observed[^·]*/)?.[0] ?? (txt || "").slice(0, 160)}"`);
});

await step("4.2", "Explore → No: the prompt closes, nothing dispatched", async () => {
  const ex = await embBtn("/^Explore/");
  if (!ex) return fail("no Explore button on the Emberhold card");
  await tap(page, ex.x, ex.y);
  await sleep(1200);
  let txt = await embDetailText();
  if (!/explore further/i.test(txt || "")) return fail(`the explore-further prompt never stood: ${(txt || "").slice(-160)}`);
  const no = await embBtn("/^No$/");
  if (!no) return fail("no No button on the prompt");
  await tap(page, no.x, no.y);
  await sleep(800);
  txt = await embDetailText();
  const gate = await testIdPresent("explore-gate");
  return !/explore further/i.test(txt || "") && !gate
    ? pass("prompt closed on No; no gate line, nothing dispatched")
    : fail(`after No: promptUp=${/explore further/i.test(txt || "")} gatePresent=${gate}`);
});

await step("4.3", "Explore → Yes: the answer stands AT THE CARD, naming the gate + the probe road", async () => {
  const ex = await embBtn("/^Explore/");
  if (!ex) return fail("no Explore button for the Yes pass");
  await tap(page, ex.x, ex.y);
  await sleep(1200);
  let txt = await embDetailText();
  if (!/explore further/i.test(txt || "")) return fail("the explore-further prompt never stood (Yes pass)");
  const yes = await embBtn("/^Yes$/");
  if (!yes) return fail("no Yes button on the prompt");
  await tap(page, yes.x, yes.y);
  await sleep(1200);
  await screenshot(page, `${OUT}/14-emberhold-yes.png`);
  const gate = await evaluate(page, `(() => {
    const g = document.querySelector('[data-testid="explore-gate"]');
    if (!g) return null;
    const d = ${embRootExpr};
    return { text: g.innerText.replace(/\\s+/g, ' ').trim(), insideCard: !!(d && d.contains(g)), buttons: [...g.querySelectorAll('button')].map(b => b.textContent.replace(/\\s+/g, ' ').trim()) };
  })()`).catch(() => null);
  if (gate) {
    return /built|launchable/i.test(gate.text) && gate.insideCard && gate.buttons.some((b) => /Probe/.test(b) && /watchers-beta/.test(b))
      ? pass(`gate at the card: "${gate.text}" GO=${JSON.stringify(gate.buttons)}`)
      : fail(`gate stands but wrong: insideCard=${gate.insideCard} buttons=${JSON.stringify(gate.buttons)} text="${gate.text.slice(0, 160)}"`);
  }
  // Pre-fix evidence: hunt the "Expedition noted" note wherever it
  // stands in the document and measure it against the tapped card.
  const hunt = await evaluate(page, `(() => {
    const note = [...document.querySelectorAll('p')].find(p => /Gleaning runs aren't launchable/.test(p.textContent || ''));
    const d = ${embRootExpr};
    if (!note) return { note: null };
    const r = note.getBoundingClientRect();
    const dr = d ? d.getBoundingClientRect() : null;
    return { note: note.textContent.replace(/\\s+/g, ' ').trim(), noteDocY: Math.round(r.top + window.scrollY), cardDocY: dr ? Math.round(dr.top + window.scrollY) : -1, inViewport: r.bottom > 0 && r.top < window.innerHeight };
  })()`).catch(() => ({ note: null }));
  return fail(hunt && hunt.note
    ? `YES answered ${Math.max(0, hunt.noteDocY - hunt.cardDocY)}px BELOW the tapped card, inViewport=${hunt.inViewport}, verbatim: "${hunt.note}" — gleaning is unwired in this host and unbuilt in the engine`
    : "Yes produced NO visible answer anywhere (no gate at the card, no note found in the document)");
});

await step("4.4", "GO on the gate walks to the probe door for watchers-beta", async () => {
  const go = await evaluate(page, `(() => {
    const g = document.querySelector('[data-testid="explore-gate"]');
    if (!g) return null;
    const b = [...g.querySelectorAll('button')].find(x => x.offsetParent && /Probe/.test(x.textContent || ''));
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  if (!go) return fail("no Probe GO button on the gate (see 4.3)");
  await tap(page, go.x, go.y);
  await sleep(2500);
  await screenshot(page, `${OUT}/15-emberhold-probe-door.png`);
  const bt = await bodyText().catch(() => "");
  // The sheet names the PLANET ("The Shattered Academies — Watchers"),
  // not the raw serverId — the assertion keys on the sheet + its probe
  // door standing (run 7: the GO worked; the regex hunted the id).
  const sheet = /PLANET/.test(bt) && /Scout this world|Launch scout probe/i.test(bt);
  return sheet ? pass(`the watchers-beta planet sheet stands with its probe door: "${bt.match(/PLANET[^]*?Scout this world/)?.[0]?.replace(/\s+/g, " ").slice(0, 120) ?? ""}"`) : fail(`GO landed nowhere readable: ${bt.slice(0, 160)}`);
});

// ---------- 5. ruling #4: a second operation while one stands ----------
await step("5.1", "one party standing: the desk offers NO second form act (engine allows many — unit-pinned)", async () => {
  const raid = await readRaid();
  if (!raid || raid.status !== "preparing") return fail(`no standing party to test against (raid=${JSON.stringify(raid)})`);
  const form = await findBtn(/Form Raid Party/);
  const pt = await panelText();
  return !form
    ? pass(`party ${raid.id} stands (target ${raid.targetServerId}); no "Form Raid Party" anywhere on the desk — the second operation has no door here`)
    : fail(`a Form Raid Party button stands while ${raid.id} is preparing: "${form.text}" — recheck the funnel conviction; panel: ${(pt || "").slice(0, 120)}`);
});

// ---------- verdict ----------
const fails = results.filter((r) => r.status === "FAIL");
console.log(`\n[sf] ===== RAID LOAD DRIVE (${W}×${H}): ${results.length - fails.length}/${results.length} PASS · ${exceptions.length} JS exceptions =====`);
for (const e of exceptions.slice(0, 6)) console.log(`[sf] exception: ${e}`);
await writeFile(`${OUT}/drive-results-${W}x${H}.json`, JSON.stringify({ build: EXPECT_BUILD, account: ACCOUNT, results, exceptions }, null, 2));
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
try { censusProc.kill("SIGKILL"); } catch {}
process.exit(fails.length ? 1 : 0);
