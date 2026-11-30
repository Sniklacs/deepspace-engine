// TARGETED DRIVE — TRANSPARENCY CATCH-UP (Nov 6 2026, second pass).
//
// The Hall was built before the vehicles / pilot-xp / keeper /
// raid-wire wave landed. This drive proves the record caught up, end
// to end at phone size (390×844, touch), on THIS tree's build:
//   1.1 a fresh viewer account founds a colony;
//   1.2 a SECOND colony is seeded into the local store by file (the
//       house seedSave pattern, cloned account + save) with the full
//       veteran book: hunter kills BY METHOD, kill ranks, a rewards
//       trail — PLUS the new books: pilot XP 1,234 on the seeded hero,
//       raid verdicts on the world map (led 2: won 1 / lost 1;
//       weathered 3: held 2 / overrun 1) with loot secrets planted on
//       the raw records, and a keeper log (3 asks, 1 draw) whose hero
//       keeps the seeded colony's buggy, detail lines planted;
//   1.3 Circuit → World → the Hall of Records lists BOTH colonies;
//   1.4 tapping the OTHER colony opens its record sheet — the Hunter
//       Book reads as before, the hero line carries the Pilot row
//       (1,234 XP + next-level line), the War Book's raid block reads
//       the seeded verdicts, the Keepers plate names the keeper and
//       counts the asks/draws — and NO planted secret (loot figures,
//       keeper detail text) appears anywhere in the sheet;
//   1.5 the sheet EXITS cleanly back to the Hall (Exit Law);
//   1.6 "My record" (parity door): the fresh viewer's raid block
//       reads honest zeros and NO Keepers plate renders (empty-book
//       honesty);
//   1.7 the Hall search filters by name and answers a miss honestly.
//
// Run: cd site && FLOW_PORT=4751 FLOW_CDP_PORT=9581 FLOW_BIND_IP=127.0.0.9 bun flow-check/transparency-catchup-drive.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile, readdir } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-transparency-catchup/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4751);
const CDP_PORT = process.env.FLOW_CDP_PORT || 9581;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-transparency-catchup";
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
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: b.textContent.trim().slice(0, 70), disabled: !!b.disabled };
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
const hasTestId = (id) => evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`);
const testIdTap = async (id) => {
  const pt = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="${id}"]'); if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (!pt) return false;
  await sleep(400);
  await tap(page, pt.x, pt.y);
  return true;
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
async function tapNav(testid) {
  const ok = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${testid}"]'); if (!e) return false; e.scrollIntoView({ block: 'nearest', inline: 'center' }); return true; })()`);
  if (!ok) return false;
  await sleep(700);
  return testIdTap(testid);
}
async function goCircuitWorld() {
  await tapNav("nav-circuit");
  await sleep(3500);
  await dismissCard();
  const tab = await evaluate(page, `(() => {
    const b = [...document.querySelectorAll('[role="tab"]')].find(x => x.offsetParent && x.textContent.trim() === 'World');
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (tab) { await tap(page, tab.x, tab.y); await sleep(3500); }
  await dismissCard();
}
// Read THE record sheet (aria-labelledby is unique to it) — never a
// generic first-dialog match: other sheets/windows share the dialog role,
// and a first-match read can silently grade the wrong surface (run 4's
// 1.4 read a same-titled surface without the plates; the sheet itself
// graded clean by screenshot in 1.6).
const sheetText = () => evaluate(page, `(() => {
  const el = document.querySelector('[aria-labelledby="record-sheet-title"]');
  return el ? el.innerText : '';
})()`);
/** settledRead (house pattern): poll until the needle lands or time runs out. */
const sheetTextSettled = async (needle, ms = 25000) => {
  const t0 = Date.now();
  let txt = "";
  while (Date.now() - t0 < ms) {
    txt = await sheetText().catch(() => "");
    if (needle.test(txt)) return txt;
    await sleep(1200);
  }
  return txt;
};
const closeSheet = async () => {
  const x = await evaluate(page, `(() => {
    const dlg = document.querySelector('[role="dialog"], .sheet');
    if (!dlg) return null;
    const b = [...dlg.querySelectorAll('button')].find(y => y.textContent.trim() === '✕' || /close/i.test(y.getAttribute('aria-label') || ''));
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (!x) return false;
  await tap(page, x.x, x.y);
  await sleep(1500);
  return true;
};

// ---------- boot (house pattern: claim 443, verify front identity) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
await sleep(500);
const { connect } = await import("node:net");
// Per-crew loopback isolation (field-log standing order): our front binds
// FLOW_BIND_IP — a sibling crew holding 127.0.0.1:443 is NOT contention.
const BIND_IP = process.env.FLOW_BIND_IP || "127.0.0.1";
// PROXY TRAP (proven Nov 6 2026 by the milestone crew, two burned runs):
// this box exports http(s)_proxy + NODE_USE_ENV_PROXY, and no_proxy
// covers 127.0.0.1 but NOT the loopback-extension bind IPs. Bun's fetch
// honors the proxy env, so the front-identity check would tunnel to
// the egress proxy and read the LIVE site's shell — an eternal
// asset-mismatch loop against a build that was never wrong. Extend
// no_proxy with our bind IP before any fetch.
{
  const merged = [process.env.NO_PROXY || process.env.no_proxy || "", BIND_IP, "127.0.0.0/8"]
    .filter(Boolean).join(",");
  process.env.NO_PROXY = merged;
  process.env.no_proxy = merged;
}
const portHeld = () => new Promise((resolve) => {
  const s = connect(443, BIND_IP);
  s.once("connect", () => { s.destroy(); resolve(true); });
  s.once("error", () => resolve(false));
});
const fetchFrontHtml = () => new Promise((resolve) => {
  import("node:https").then(({ get }) => {
    const req = get({ host: BIND_IP, port: 443, path: "/play", servername: WORLD_HOST, headers: { Host: WORLD_HOST }, rejectUnauthorized: false, timeout: 8000 }, (res) => {
      let body = "";
      res.on("data", (d) => { body += d; if (body.length > 400000) req.destroy(); });
      res.on("end", () => resolve(body));
    });
    req.on("error", () => resolve(""));
    req.on("timeout", () => { req.destroy(); resolve(""); });
  }).catch(() => resolve(""));
});
const assetSet = (html) => [...new Set([...html.matchAll(/\/assets\/[\w.-]+\.js/g)].map((m) => m[0]))].sort().join(",");
let tlsProc = null;
{
  const t0 = Date.now();
  while ((await portHeld()) && Date.now() - t0 < 20 * 60 * 1000) {
    console.log("[tp] port 443 is held by another probe run — waiting for it to free…");
    await sleep(15000);
  }
  if (!(await portHeld())) {
    tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
      { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: BIND_IP } });
    tlsProc.stderr.on("data", (d) => process.stderr.write(d));
    await sleep(1000);
    if (tlsProc.exitCode !== null) { console.log("[tp] first front claim lost the bind race — will re-claim after the build"); tlsProc = null; }
  }
}
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[tp] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[tp] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
{
  const localAssets = assetSet(await (await fetch(`${LOCAL_BASE}/play`)).text());
  const deadline = Date.now() + 20 * 60 * 1000;
  let verified = false;
  while (!verified && Date.now() < deadline) {
    if (!tlsProc || tlsProc.exitCode !== null) {
      if (await portHeld()) { await sleep(10000); continue; }
      tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
        { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: BIND_IP } });
      tlsProc.stderr.on("data", (d) => process.stderr.write(d));
      await sleep(1500);
      if (tlsProc.exitCode !== null) { tlsProc = null; await sleep(5000); continue; }
    }
    const frontAssets = assetSet(await fetchFrontHtml());
    if (frontAssets && frontAssets === localAssets) { verified = true; break; }
    console.log("[tp] front identity mismatch (foreign tree on 443?) — releasing and re-claiming…");
    try { tlsProc.kill("SIGKILL"); } catch {}
    tlsProc = null;
    await sleep(5000);
  }
  if (!verified) { console.error("[tp] could not claim a verified TLS front — lab failure, not a product verdict"); serverProc.kill("SIGKILL"); process.exit(2); }
  console.log("[tp] TLS front verified: the emulated host serves THIS tree's build");
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[tp] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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

const STAMP = String(Date.now()).slice(-6);
const ACCOUNT = "RecordCrew" + STAMP;
const GOOD_PW = "Fl0w!CrewPass";
const OTHER_NAME = `Other Record ${STAMP}`;
const OTHER_USER = "recordother" + STAMP;
const readJson = async (p) => JSON.parse(await readFile(p, "utf-8"));

// ---------- Founding (the circuit-prepare flow, verbatim shape) ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
await step("1.1", "fresh viewer account signs up and founds a colony", async () => {
  if (!firstReady) return fail("page never rendered a known surface within 180s");
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
  }
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, GOOD_PW);
  await sleep(400);
  const b = await findBtn(/Create Account/i);
  if (!b) return fail("no Create Account button");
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
    await evaluate(page, `window.scrollTo(0,0)`).catch(() => {});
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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Record Viewer");
    await sleep(500);
    const fb = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (fb) { await tap(page, fb.x, fb.y); await sleep(6000); }
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  await dismissDebrief();
  await dismissCard();
  return pass(`account ${ACCOUNT} founded and in game; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// ---------- Seed the second colony (file clone, house pattern) ----------
await step("1.2", "second colony seeded with the full veteran book (hunter, pilot, raid verdicts, keeper log)", async () => {
  const dataDir = `${SITE_DIR}data`;
  // accounts.json is a DICT keyed by lowercase username → {passwordHash,
  // salt, createdAt}; saves live at data/saves/<that key>.json (verified
  // against a real founding, Nov 6 2026 — the first run of this drive
  // guessed a list shape and failed here; the product was never at fault).
  const accounts = await readJson(`${dataDir}/accounts.json`);
  const mine = accounts[ACCOUNT.toLowerCase()];
  if (!mine) return fail("viewer account not found in accounts.json");
  const viewerFile = `${ACCOUNT.toLowerCase()}.json`;
  const viewerSaves = await readJson(`${dataDir}/saves/${viewerFile}`).catch(() => null);
  if (!viewerSaves || !viewerSaves.activeGameId) return fail("viewer saves file not found");
  const other = JSON.parse(JSON.stringify(viewerSaves));
  const st = other.games[other.activeGameId];
  const newGameId = `game-other-${STAMP}`;
  st.gameId = newGameId;
  st.playerName = OTHER_NAME;
  st.completedExpeditions = 9;
  st.techsResearched = ["t1", "t2", "t3"];
  st.totalCodicesEarned = 12;
  st.deedsCompleted = ["d1", "d2"];
  st.totalBreakthroughs = 1;
  st.devotion = 40;
  st.devotionStreak = 2;
  st.weaponsBuilt = 5;
  st.rewardLog = [
    { reason: "checkin", embers: 11, at: Date.now() - 2000 },
    { reason: "exploration", embers: 28, at: Date.now() - 1000 },
  ];
  const srcHero = (st.earnedHeroes && st.earnedHeroes[0]) || (st.prologue && st.prologue.heroes && st.prologue.heroes[0]);
  if (!srcHero) return fail("no hero record anywhere in the viewer state to clone");
  const hero = JSON.parse(JSON.stringify(srcHero));
  hero.id = "hero-seeded-other";
  hero.name = "Seeded Slayer";
  hero.warmongerKills = { total: 3, byShip: 1, onFoot: 2, other: 0 };
  hero.killRanks = 2;
  hero.killRankPairs = [];
  st.earnedHeroes = [hero];
  // THE CATCH-UP BOOKS. Pilot XP rides the hero's own pilot record
  // (the fit window's book); raid verdicts ride the world map with
  // loot/loss SECRETS planted on the raw records; the keeper log's
  // detail lines are planted secrets too — the sheet must count the
  // deeds and surface NONE of the secrets.
  st.pilotSkills = { "hero-seeded-other": { xp: 1234 } };
  st.worldMap = {
    ...(st.worldMap && typeof st.worldMap === "object" ? st.worldMap : {}),
    raids: [
      { id: "raid-seed-1", leaderId: newGameId, status: "done", won: true, lootTaken: { supplies: 888888 } },
      { id: "raid-seed-2", leaderId: newGameId, status: "landed", won: false, defenderLosses: 6543 },
      { id: "raid-seed-3", leaderId: newGameId, status: "in_transit" },
      { id: "raid-seed-4", leaderId: "game-someone-else", status: "done", won: true },
    ],
    incomingRaids: [
      { raidId: "in-seed-1", targetColonyId: newGameId, verdictAppliedAt: Date.now() - 5000, won: true, lootTaken: { embers: 999999 }, defenderLossesApplied: 4321, seen: true },
      { raidId: "in-seed-2", targetColonyId: newGameId, verdictAppliedAt: Date.now() - 4000, won: false, seen: true },
      { raidId: "in-seed-3", targetColonyId: newGameId, verdictAppliedAt: Date.now() - 3000, seen: true },
      { raidId: "in-seed-4", targetColonyId: newGameId, seen: false },
    ],
  };
  st.vehicleFits = {
    buggy: { gunKind: null, tier: 0, rack: [], hazardDuty: null, driverId: "hero-seeded-other", presets: {} },
    ship: { gunKind: null, tier: 0, rack: [], hazardDuty: null, pilotId: null, presets: {} },
    keeperAsks: { buggy: 1, ship: 0 },
    keeperLog: [
      { at: Date.now() - 3000, vehicle: "buggy", heroId: "hero-seeded-other", stage: "ask", askNumber: 1, detail: "SECRETDETAIL rack short one" },
      { at: Date.now() - 2000, vehicle: "buggy", heroId: "hero-seeded-other", stage: "ask", askNumber: 2, detail: "SECRETDETAIL rack short two" },
      { at: Date.now() - 1000, vehicle: "buggy", heroId: "hero-seeded-other", stage: "draw", detail: "Drew from stocks: SECRETDRAW", items: [{ type: "resource", id: "hazmat", qty: 77 }] },
      { at: Date.now() - 500, vehicle: "ship", heroId: null, stage: "ask", askNumber: 1, detail: "keeperless post" },
    ],
  };
  other.games = { [newGameId]: st };
  other.activeGameId = newGameId;
  await writeFile(`${dataDir}/saves/${OTHER_USER}.json`, JSON.stringify(other, null, 2));
  accounts[OTHER_USER] = JSON.parse(JSON.stringify(mine));
  await writeFile(`${dataDir}/accounts.json`, JSON.stringify(accounts, null, 2));
  return pass(`seeded ${OTHER_NAME} (${newGameId}) beside viewer file ${viewerFile} — pilot 1,234 XP, verdicts led 2 / weathered 3, keeper log 3 asks + 1 draw`);
});

// ---------- The Hall ----------
await step("1.3", "Circuit → World: the Hall of Records lists both colonies", async () => {
  await goCircuitWorld();
  const t = await bodyText();
  if (!/Hall of Records/i.test(t)) return fail("Hall of Records block not rendered");
  if (!t.includes(OTHER_NAME)) return fail("seeded colony missing from the directory");
  if (!/Record Viewer/i.test(t)) return fail("viewer's own colony missing from the directory");
  await screenshot(page, `${SHOTS}/hall-directory.png`);
  return pass("directory shows viewer + seeded colony");
});

await step("1.4", "open the OTHER colony's record — hunter + pilot + raid verdicts + keepers read true, secrets absent", async () => {
  // Tap with retry + settle (house discipline): find the row, tap, poll
  // for the record sheet to mount with the colony's name; re-tap once or
  // twice if the first tap raced a scroll settle.
  let st = "";
  let tapped = false;
  for (let attempt = 0; attempt < 3 && !st.includes(OTHER_NAME); attempt++) {
    const row = await evaluate(page, `(() => {
      // Scope to the HALL: only buttons AFTER the Hall search input count.
      // The World's Notice above also renders same-labelled colony rows,
      // but those open the ColonySheet — a first-match find graded the
      // wrong door for four runs (runs 4-8 field note).
      const inp = document.querySelector('#record-search');
      if (!inp) return null;
      const b = [...document.querySelectorAll('button')].filter(x => x.offsetParent && (inp.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING)).find(x => (x.getAttribute('aria-label') || '').includes(${JSON.stringify(OTHER_NAME)}) && /score/i.test(x.textContent));
      if (!b) return null;
      b.scrollIntoView({ block: 'center' });
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    if (!row) return fail("directory row for the seeded colony not tappable");
    await sleep(600);
    await tap(page, row.x, row.y);
    tapped = true;
    st = await sheetTextSettled(/Hunter Book|record is quiet/i, 12000);
  }
  if (!tapped) return fail("never tapped the directory row");
  if (!st.includes(OTHER_NAME)) {
    await screenshot(page, `${SHOTS}/record-other-fail.png`);
    const dbg = await evaluate(page, `(() => {
      const dialogs = [...document.querySelectorAll('[role="dialog"]')].map(d => ({ lb: d.getAttribute('aria-labelledby'), head: (d.innerText || '').slice(0, 90).replace(/\n/g, ' | ') }));
      const target = document.querySelector('[aria-labelledby="record-sheet-title"]');
      return JSON.stringify({ dialogs, targetExists: !!target, targetHead: target ? (target.innerText || '').slice(0, 200).replace(/\n/g, ' | ') : null, reading: document.body.innerText.includes('Reading the record'), quiet: document.body.innerText.includes('record is quiet') });
    })()`).catch(e => "dbg-failed: " + e.message);
    return fail("record sheet does not name the seeded colony — " + dbg);
  }
  if (!/Hunter Book/i.test(st)) { await screenshot(page, `${SHOTS}/record-other-fail.png`); return fail(`Hunter Book plate missing — read ${st.length} chars: ${st.slice(0, 160).replace(/\n/g, " | ")}`); }
  if (!/Seeded Slayer/.test(st)) return fail("hero line missing from the Hunter Book");
  if (!/By ship\s*\n?\s*1/.test(st) && !/By ship[^0-9]*1(?![0-9])/.test(st)) return fail("by-ship kill does not read 1");
  if (!/On foot[^0-9]*2(?![0-9])/.test(st)) return fail("on-foot kills do not read 2");
  if (!/\+5%/.test(st)) return fail("kill-rank bonus (+5% for 2 ranks) not shown");
  if (!/Exploration[^0-9]*28/.test(st)) return fail("rewards trail exploration line (28) not shown");
  // THE CATCH-UP BOOKS. Assert from the seeded state, not from hope:
  // the pilot row carries the exact seeded XP (formatted 1,234) and a
  // next-level NOW -> NEXT line; the raid block carries the verdict
  // counts; the Keepers plate names the buggy's keeper and counts the
  // kept log. Scroll the sheet so the lower plates mount for the frames.
  if (!/Pilot/.test(st)) return fail("pilot row missing from the hero line");
  if (!/1,234/.test(st)) return fail("pilot XP does not read 1,234 as seeded");
  if (!/Next pilot level at/.test(st)) return fail("pilot NOW -> NEXT line missing");
  if (!/Cross-world raids/i.test(st)) return fail("raid verdict block missing from the War Book");
  // Scope raid rows to the War Book segment — the Ladder Wall also
  // carries the word "Held" (the "Relics Held" ladder), and grading a
  // body-wide first match is how probes convict the wrong surface.
  const raidSeg = st.slice(st.search(/Cross-world raids/i), st.search(/Cross-world raids/i) + 500);
  if (!/Raids led[^0-9]*2(?![0-9])/.test(raidSeg)) return fail("raids led does not read 2");
  if (!/Raids won[^0-9]*1(?![0-9])/.test(raidSeg)) return fail("raids won does not read 1");
  if (!/Raids lost[^0-9]*1(?![0-9])/.test(raidSeg)) return fail("raids lost does not read 1");
  if (!/Raids weathered[^0-9]*3(?![0-9])/.test(raidSeg)) return fail("raids weathered does not read 3");
  if (!/Held[^0-9]*2(?![0-9])/.test(raidSeg)) return fail("held does not read 2");
  if (!/Overrun[^0-9]*1(?![0-9])/.test(raidSeg)) return fail("overrun does not read 1");
  // NOTE (probe lesson, convicted live Nov 6 2026): plate titles are
  // CSS-uppercase — innerText renders them as "THE KEEPERS", so a
  // case-sensitive /The Keepers/ graded a rendered plate as missing
  // while the DOM held it. Title checks are case-insensitive here.
  if (!/the keepers/i.test(st)) return fail("Keepers plate missing");
  if (!/Doom Buggy keeper/.test(st)) return fail("buggy keeper duty line missing");
  if (!/Keeper asks[^0-9]*3(?![0-9])/.test(st)) return fail("keeper asks do not read 3");
  if (!/Keeper draws[^0-9]*1(?![0-9])/.test(st)) return fail("keeper draws do not read 1");
  if (!/2 asks · 1 draws/.test(st)) return fail("buggy keeper vehicle line does not read 2 asks · 1 draws");
  // PRIVACY on the live sheet: the planted secrets must not appear.
  if (/SECRETDETAIL|SECRETDRAW/.test(st)) return fail("keeper log detail text leaked onto the sheet");
  if (/999,999|888,888/.test(st)) return fail("raid loot figures leaked onto the sheet");
  if (/4,321|6,543/.test(st)) return fail("raid loss figures leaked onto the sheet");
  if (/hazmat/i.test(st)) return fail("a drawn item's id leaked onto the sheet");
  // Graded frames — scroll a PLATE into view by its own title and
  // shoot it. (Run 1 graded air twice: scrollHeight put both shots on
  // the sheet's tail — identical files, no new section in either.)
  const framePlate = async (needle, filename) => {
    const found = await evaluate(page, `(() => { const secs = [...document.querySelectorAll('[aria-labelledby="record-sheet-title"] section')]; const sec = secs.find(s => ${needle}.test(s.querySelector('h4')?.textContent || "")); if (!sec) return false; sec.scrollIntoView({ block: "start" }); return true; })()`);
    await sleep(1100);
    await screenshot(page, `${SHOTS}/${filename}`);
    return found;
  };
  const warOk = await framePlate("/war book/i", "record-other-war.png");
  const keepOk = await framePlate("/keepers/i", "record-other-keepers.png");
  // Hero lines live INSIDE the Hunter Book plate (no own section) —
  // scroll to the seeded hero's line itself; it carries the Pilot row.
  const crewOk = await (async () => {
    const found = await evaluate(page, `(() => { const el = document.querySelector('[aria-labelledby="record-sheet-title"]'); const li = el && [...el.querySelectorAll('li')].find(n => n.textContent.includes("Seeded Slayer")); if (!li) return false; li.scrollIntoView({ block: "center" }); return true; })()`);
    await sleep(1100);
    await screenshot(page, `${SHOTS}/record-other.png`);
    return found;
  })();
  if (!warOk || !keepOk || !crewOk) return fail(`frame scroll missed a plate (war=${warOk} keepers=${keepOk} crew=${crewOk})`);
  return pass("hunter + pilot 1,234 + verdicts (2/1/1 · 3/2/1) + keepers (3 asks, 1 draw) all read as seeded; no secret surfaces; frames scrolled to their plates");
});

await step("1.5", "the record sheet EXITS back to the Hall (Exit Law)", async () => {
  if (!(await closeSheet())) return fail("no working close on the record sheet");
  await sleep(800);
  const t = await bodyText();
  if (/Seeded Slayer/.test(t)) return fail("record sheet still open after close");
  if (!/Hall of Records/i.test(t)) return fail("did not land back on the Hall");
  return pass("closed to the Hall, still in Circuit → World");
});

await step("1.6", "My record — parity door; a fresh book reads honest zeros and no Keepers plate", async () => {
  const b = await findBtn(/My record/i);
  if (!b) return fail("no My record button in the Hall");
  await tap(page, b.x, b.y);
  const st = await sheetTextSettled(/Hunter Book|record is quiet/i);
  if (!/Record Viewer/.test(st)) return fail("own record does not name the viewer's colony");
  if (!/Hunter Book/i.test(st)) return fail("own record lacks the Hunter Book plate");
  const raidSeg = st.slice(st.search(/Cross-world raids/i), st.search(/Cross-world raids/i) + 500);
  if (!/Raids led[^0-9]*0(?![0-9])/.test(raidSeg)) return fail("own raid block does not read an honest 0 led");
  if (!/Raids weathered[^0-9]*0(?![0-9])/.test(raidSeg)) return fail("own raid block does not read an honest 0 weathered");
  if (/the keepers/i.test(st)) return fail("a colony with no keeper book shows a Keepers plate (invented section)");
  if (/Keeper asks/.test(st)) return fail("a colony with no keeper book shows keeper counts");
  await screenshot(page, `${SHOTS}/record-mine.png`);
  if (!(await closeSheet())) return fail("own record sheet would not close");
  return pass("own record opens + closes through the same sheet; raids 0, keepers absent");
});

await step("1.7", "Hall search filters by name and answers a miss honestly", async () => {
  const ok = await setInput(`document.querySelector('#record-search')`, OTHER_NAME);
  if (!ok) return fail("search input not found");
  await sleep(1200);
  let t = await bodyText();
  if (!t.includes(OTHER_NAME)) return fail("search lost the matching colony");
  // Scope the filter check to the Hall's own list (the leaderboard above
  // also names colonies — counting body text would convict the wrong list).
  const hallRows = await evaluate(page, `(() => {
    const inp = document.querySelector('#record-search');
    if (!inp) return -1;
    let box = inp.parentElement;
    while (box && !box.querySelector('ol')) box = box.parentElement;
    if (!box) return -1;
    return [...box.querySelectorAll('ol > li > button')].length;
  })()`);
  if (hallRows !== 1) return fail(`search should leave exactly 1 directory row, left ${hallRows}`);
  await setInput(`document.querySelector('#record-search')`, "zzzz-no-such-colony");
  await sleep(1200);
  t = await bodyText();
  if (!/No colony matches/i.test(t)) return fail("a miss does not answer honestly");
  await setInput(`document.querySelector('#record-search')`, "");
  await sleep(800);
  return pass("filter + honest miss both read");
});

console.log(`\n[tp] exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 6)) console.log(`  EXC ${e}`);
const fails = results.filter((r) => r.status === "FAIL");
console.log(`[tp] ${results.length - fails.length}/${results.length} legs PASS`);
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
try { proc.kill("SIGKILL"); } catch {}
process.exit(fails.length ? 1 : 0);
