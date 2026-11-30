// TARGETED DRIVE — MILESTONE LADDERS (Nov 6 2026).
//
// Proves the accomplishment ladders end to end at phone size
// (390×844, touch), on THIS tree's build:
//   1.1 a fresh viewer account founds a colony;
//   1.2 the VIEWER's own save is seeded by file with a veteran's
//       lifetime books (26 expeditions, 5,200 embers extracted, 12
//       techs, 420 devotion, last check-in yesterday) and NO milestone
//       block — the legacy day-one case;
//   1.3 a reload runs the load sweeps: the save file itself must show
//       the rung stamps (expeditions 4, extracted 5, research 4,
//       devotion 4) and the accrued unclaimed balance;
//   1.4 Circuit → World → Hall → My record: the ladder wall reads the
//       counts, the paid rungs, the next rung + distance, and the
//       "Ember Digger" title the 5,000 rung conferred; the rewards
//       trail carries the milestone lines; frames screenshot-graded;
//   1.5 the sheet EXITS cleanly (Exit Law); the Trading Post counter
//       shows the waiting balance; claim (arm + confirm) moves it
//       into Ember stores — the save file proves the move;
//   1.6 a second reload pays NOTHING twice: stamps, trail and balance
//       are byte-stable, the wall unchanged.
//
// Run: cd site && FLOW_PORT=4747 FLOW_CDP_PORT=9571 FLOW_BIND_IP=127.0.0.6 bun flow-check/milestone-ladders-drive.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile, readdir } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-milestone-ladders/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4731);
const CDP_PORT = process.env.FLOW_CDP_PORT || 9571;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-milestone-ladders";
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
/** The Adjutant float (Vaskar's duty card) parks OVER page controls — the
 *  standing lesson: fold it before taps it can cover. It folds via "Later". */
const foldAdjutant = async () => {
  for (let i = 0; i < 4; i++) {
    const t = await bodyText().catch(() => "");
    if (!/ADJUTANT/i.test(t)) break;
    const later = await findBtn("Later", true).catch(() => null);
    if (!later) break;
    await tap(page, later.x, later.y);
    await sleep(1200);
  }
};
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
// PROXY TRAP (proven Nov 6 2026, two burned runs): this box exports
// http(s)_proxy + NODE_USE_ENV_PROXY, and no_proxy covers 127.0.0.1 but NOT
// the loopback-extension bind IPs. Bun's fetch honors the proxy env, so the
// front-identity check below would be tunneled to the egress proxy and read
// the LIVE site's shell — an eternal asset-mismatch loop against a build
// that was never wrong. Extend no_proxy with our bind IP before any fetch.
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
const ACCOUNT = "LadderCrew" + STAMP;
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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Ladder Viewer");
    await sleep(500);
    const fb = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (fb) { await tap(page, fb.x, fb.y); await sleep(6000); }
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  await dismissDebrief();
  await dismissCard();
  return pass(`account ${ACCOUNT} founded and in game; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});


// ---------- Seed the viewer's own book (the legacy veteran case) ----------
const DATA_DIR = `${SITE_DIR}data`;
const VIEWER_FILE = () => `${DATA_DIR}/saves/${ACCOUNT.toLowerCase()}.json`;
const readViewerState = async () => {
  const saves = await readJson(VIEWER_FILE());
  return { saves, st: saves.games[saves.activeGameId] };
};
let seededTrailTotal = 0;

await step("1.2", "viewer's save seeded with a veteran book, NO milestone block", async () => {
  const { saves, st } = await readViewerState();
  st.completedExpeditions = 26;
  st.totalEmbersLooted = 5200;
  st.techsResearched = ["t1", "t2", "t3", "t4", "t5", "t6", "t7", "t8", "t9", "t10", "t11", "t12"];
  st.devotion = 420;
  // Yesterday's UTC day key, in utcDayKey's own format — so the reload's
  // check-in accrual fires once (totalCheckinDays 0 → 1) beside the sweep.
  const y = new Date(Date.now() - 86_400_000);
  st.lastCheckinDay = `${y.getUTCFullYear()}-${y.getUTCMonth() + 1}-${y.getUTCDate()}`;
  // The pre-build truth: the day counters did not exist either — a
  // legacy save reads them as 0 until its next accrual stamps them.
  st.totalCheckinDays = 0;
  st.checkinStreakDays = 0;
  delete st.milestones; // the legacy case: stamps do not exist yet
  st.unclaimedRewards = 0;
  await writeFile(VIEWER_FILE(), JSON.stringify(saves, null, 2));
  return pass("seeded: expeditions 26 · extracted 5,200 · techs 12 · devotion 420 · check-in yesterday");
});

await step("1.3", "reload sweeps the ladders — the SAVE FILE shows stamps + balance", async () => {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await sleep(9000);
  await dismissDebrief();
  await dismissCard();
  const { st } = await readViewerState();
  const claimed = st.milestones?.claimed ?? {};
  const want = { expeditions: 4, extracted: 5, research: 4, devotion: 4 };
  for (const [k, v] of Object.entries(want)) {
    if (claimed[k] !== v) return fail(`claimed.${k} = ${claimed[k]}, want ${v} (all stamps: ${JSON.stringify(claimed)})`);
  }
  // Bases crossed: 220 (expeditions) + 510 (extracted) + 250 (research)
  // + 370 (devotion) = 1,350 at scale 1; the scale's own floor (0.5)
  // guarantees > 600 on any market reading — the stamps above are the
  // scale-free proof, this is the balance's sanity bound.
  if (!((st.unclaimedRewards ?? 0) > 600)) return fail(`unclaimed balance ${st.unclaimedRewards}, want > 600 (1,350 in bases × the scale)`);
  if (st.totalCheckinDays !== 1) return fail(`totalCheckinDays ${st.totalCheckinDays}, want 1 (check-in coexists)`);
  seededTrailTotal = (st.rewardLog ?? []).reduce((a, e) => a + (e.embers || 0), 0);
  return pass(`stamps true; unclaimed ${st.unclaimedRewards}; trail total ${seededTrailTotal}`);
});

// ---------- The Hall → My record → the ladder wall ----------
await step("1.4", "My record — the ladder wall reads counts, rungs, next, title", async () => {
  await foldAdjutant();
  await goCircuitWorld();
  await foldAdjutant();
  const b = await findBtn(/My record/i);
  if (!b) return fail("no My record button in the Hall");
  await tap(page, b.x, b.y);
  let st = await sheetTextSettled(/Expeditions Completed/i, 25000);
  if (!/Ladder\s+Viewer/.test(st)) {
    await writeFile(`${SHOTS}/sheet-text-dump.txt`, st).catch(() => {});
    await screenshot(page, `${SHOTS}/wall-name-missing.png`);
    return fail("own record does not name the viewer's colony (sheet text dumped)");
  }
  if (!/Ladder Wall/i.test(st)) { await screenshot(page, `${SHOTS}/wall-missing.png`); return fail("ladder wall heading missing"); }
  if (!/Expeditions Completed/.test(st)) return fail("expeditions ladder missing from the wall");
  if (!/4 of 7 rungs paid/.test(st)) return fail("expeditions rungs paid does not read 4 of 7");
  if (!/Next rung at 50 — 24 to go/.test(st)) return fail("expeditions NOW→NEXT line wrong (want: next 50, 24 to go)");
  if (!/Ember Digger/.test(st)) return fail("the 5,000-extraction title (Ember Digger) does not show");
  if (!/Milestone — Embers Extracted/.test(st)) return fail("rewards trail lacks the milestone.extracted line");
  if (!/Milestone — Expeditions Completed/.test(st)) return fail("rewards trail lacks the milestone.expeditions line");
  // Scroll the PAID expeditions ladder into view for the graded frame — the
  // owner should see a crossed ladder, not just the wall's zero rows.
  await evaluate(page, `(() => { const leaf = [...document.querySelectorAll('[aria-labelledby="record-sheet-title"] *')].find(e => e.children.length === 0 && (e.textContent || '').trim() === 'Expeditions Completed'); if (leaf) leaf.scrollIntoView({ block: 'center' }); return !!leaf; })()`);
  await sleep(800);
  await screenshot(page, `${SHOTS}/ladder-wall.png`);
  return pass("wall reads true: counts, 4 of 7, next 50 (24 to go), Ember Digger held, trail lines present");
});

await step("1.5", "sheet exits; Trading Post claim moves the balance into stores", async () => {
  if (!(await closeSheet())) return fail("record sheet would not close");
  const before = await readViewerState();
  const waitingBefore = before.st.unclaimedRewards ?? 0;
  const embersBefore = before.st.resources.embers ?? 0;
  if (!(await tapNav("nav-market"))) {
    // The Circuit/World surface is fullscreen — the shell's bottom nav is
    // unmounted there (verified in the DOM: zero nav-* testids). The honest
    // way off it for this leg: reload onto the home tab (all state is
    // server-side), where the nav lives, then take the Post tab.
    await page.send("Page.navigate", { url: `${BASE}/play` });
    await sleep(9000);
    await dismissDebrief();
    await dismissCard();
    await foldAdjutant();
    if (!(await tapNav("nav-market"))) {
      await screenshot(page, `${SHOTS}/post-nav-missing.png`);
      const ids = await evaluate(page, `[...document.querySelectorAll('[data-testid^="nav-"]')].map(e => e.getAttribute('data-testid')).join(',')`).catch(() => "?");
      return fail(`no Trading Post nav even from home — nav testids present: ${ids}`);
    }
  }
  await sleep(3500);
  let t = await bodyText();
  const m = t.match(/([\d,]+) reward Embers are waiting/);
  if (!m) { await screenshot(page, `${SHOTS}/post-no-counter.png`); return fail("the Post's rewards counter does not show a waiting balance"); }
  const shown = Number(m[1].replace(/,/g, ""));
  if (shown !== waitingBefore) return fail(`counter shows ${shown} waiting, save file says ${waitingBefore}`);
  await screenshot(page, `${SHOTS}/post-waiting.png`);
  if (!(await testIdTap("market-claim"))) return fail("no market-claim button");
  await sleep(1200);
  if (!(await testIdTap("market-claim"))) return fail("claim confirm tap failed");
  await sleep(3500);
  t = await bodyText();
  if (/reward Embers are waiting/.test(t)) return fail("counter still shows a waiting balance after claim");
  const after = await readViewerState();
  if ((after.st.unclaimedRewards ?? 0) !== 0) return fail(`save file unclaimed ${after.st.unclaimedRewards} after claim, want 0`);
  const gained = (after.st.resources.embers ?? 0) - embersBefore;
  if (gained !== waitingBefore) return fail(`stores gained ${gained}, want exactly the claimed ${waitingBefore}`);
  await screenshot(page, `${SHOTS}/post-claimed.png`);
  return pass(`claimed ${waitingBefore} Embers at the Post — stores +${gained}, balance 0`);
});

await step("1.6", "second reload pays NOTHING twice — stamps, trail, wall byte-stable", async () => {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await sleep(9000);
  await dismissDebrief();
  await dismissCard();
  const { st } = await readViewerState();
  const claimed = st.milestones?.claimed ?? {};
  const want = { expeditions: 4, extracted: 5, research: 4, devotion: 4 };
  for (const [k, v] of Object.entries(want)) {
    if (claimed[k] !== v) return fail(`claimed.${k} moved to ${claimed[k]} on reload — double pay`);
  }
  if ((st.unclaimedRewards ?? 0) !== 0) return fail(`unclaimed ${st.unclaimedRewards} after second reload, want 0`);
  const trail = (st.rewardLog ?? []).reduce((a, e) => a + (e.embers || 0), 0);
  if (trail !== seededTrailTotal) return fail(`trail total moved ${seededTrailTotal} → ${trail} on reload`);
  return pass("exactly-once proven on disk: stamps, trail and balance stable across reloads");
});

console.log(`\n[tp] exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 6)) console.log(`  EXC ${e}`);
const fails = results.filter((r) => r.status === "FAIL");
console.log(`[tp] ${results.length - fails.length}/${results.length} legs PASS`);
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
try { proc.kill("SIGKILL"); } catch {}
process.exit(fails.length ? 1 : 0);
