// TARGETED CHECK — CIRCUIT MAP EXPLORE/PREPARE DEAD-END (owner Oct 24 2026,
// 11:29 EDT): "I click on a site, I want to commit supplies, it tells me
// I'm short... I hit the button to prepare, it does not take me into build
// anything... it says I'm 100% 100% covered then it tells me I'm short."
//
// Driven end to end at phone size (390×844, touch) on a fresh account,
// entering VIA THE CIRCUIT MAP (the globe path got its trip-brief fix at
// 565a4db; the Circuit's own pad → RiskModal never did).
//
// THE CONVICTED STATE (seeded exactly, engine-verified): Dark-Matter
// Observatory (radiation 95, deep), 1 scientist — Hazmat 4/4, Shots 4/4,
// Alloys 1/3. gearCoverage = 1/3 → lossPct = round(42.75 × 2/3) = 29%.
// The RiskModal therefore prints TWO "(100% cover)" rows over a 29%
// projected attrition, and its "Go Back & Prepare" (wired by
// SiteLaunchPad) closes the modal and leaves a text note — no walk.
//
// MODES: FLOW_MODE=repro (default) asserts the defects are present
// (conviction). FLOW_MODE=verify asserts the fixed behavior:
//   A — modal speaks Hold/Need/Short, attrition labeled, no "% cover";
//       Prepare WALKS to the Exploration bench (alloy row in view, the
//       shortfall flashed by name); Back retraces to the SAME Circuit
//       sheet; Commit-anyway launches with lossPct === the shown 29.
//   B — pad short on supplies: remedy line + Buy supplies → the store.
//   C — pad short on fuel: remedy line + Go to the bench → the gas row.
//
// Run: cd site && bun flow-check/circuit-prepare-check.mjs
//      FLOW_MODE=verify bun flow-check/circuit-prepare-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4541);
const CDP_PORT = process.env.FLOW_CDP_PORT || 9571;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-circuit-prepare";
const W = 390, H = 844;
const MODE = process.env.FLOW_MODE === "verify" ? "verify" : "repro";
// The Dark-Matter Observatory is the atlas's HEART node (game/map.ts:
// HEART_ZONE_ID — the deepest T3 site); its map aria-label is the heart's
// own title, not the zone name. The node sheet names the zone itself.
const ZONE_NAME = "Dark-Matter Observatory";
const NODE_LABEL = "Chorus-held heart";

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
    try { await screenshot(page, `${SHOTS}/circuit-prepare-fail-${id.replace(/\./g, "_")}.png`); } catch {}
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
const testIdText = (id) => evaluate(page, `(() => { const el = document.querySelector('[data-testid="${id}"]'); return el ? el.innerText : null; })()`);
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
const dismissAssignSheet = async () => {
  if (await hasTestId("escort-popup-defer").catch(() => false)) {
    await testIdTap("escort-popup-defer");
    await sleep(1000);
  }
};
/** Nav slots live in a horizontally scrolling strip: scroll the slot into
 *  view inside the strip, then tap its centre (the doors-check pattern). */
async function tapNav(testid) {
  const ok = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${testid}"]'); if (!e) return false; e.scrollIntoView({ block: 'nearest', inline: 'center' }); return true; })()`);
  if (!ok) return false;
  await sleep(700);
  return testIdTap(testid);
}
/** Open a Circuit node's sheet by its zone name (the node's aria-label
 *  carries the zone name — nodeTitle in CircuitPage). */
async function openCircuitNode(name) {
  for (let i = 0; i < 4; i++) {
    const pt = await evaluate(page, `(() => {
      const g = [...document.querySelectorAll('g.circuit-node')].find(n => (n.getAttribute('aria-label') || '').includes(${JSON.stringify(name)}));
      if (!g) return null;
      const c = g.querySelector('circle');
      const r = (c || g).getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (pt) {
      await tap(page, pt.x, pt.y);
      await sleep(1800);
      if (await hasTestId("site-launch-pad")) return true;
    }
    await sleep(1200);
  }
  return false;
}
async function goCircuit() {
  await tapNav("nav-circuit");
  await sleep(3500);
  await dismissCard();
  await sleep(800);
}

// ---------- boot (house pattern: claim 443, verify front identity) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${CDP_PORT}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
const { connect } = await import("node:net");
const portHeld = () => new Promise((resolve) => {
  const s = connect(443, "127.0.0.1");
  s.once("connect", () => { s.destroy(); resolve(true); });
  s.once("error", () => resolve(false));
});
const fetchFrontHtml = () => new Promise((resolve) => {
  import("node:https").then(({ get }) => {
    const req = get({ host: "127.0.0.1", port: 443, path: "/play", servername: WORLD_HOST, headers: { Host: WORLD_HOST }, rejectUnauthorized: false, timeout: 8000 }, (res) => {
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
  while ((await portHeld()) && Date.now() - t0 < 50 * 60 * 1000) {
    console.log("[cp] port 443 is held by another probe run — waiting for it to free…");
    await sleep(20000);
  }
  if (!(await portHeld())) {
    tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
      { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
    tlsProc.stderr.on("data", (d) => process.stderr.write(d));
    await sleep(1000);
    if (tlsProc.exitCode !== null) { console.log("[cp] first front claim lost the bind race — will re-claim after the build"); tlsProc = null; }
  }
}
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[cp] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[cp] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
{
  const localAssets = assetSet(await (await fetch(`${LOCAL_BASE}/play`)).text());
  const deadline = Date.now() + 35 * 60 * 1000;
  let verified = false;
  while (!verified && Date.now() < deadline) {
    if (!tlsProc || tlsProc.exitCode !== null) {
      if (await portHeld()) { await sleep(15000); continue; }
      tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
        { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
      tlsProc.stderr.on("data", (d) => process.stderr.write(d));
      await sleep(1500);
      if (tlsProc.exitCode !== null) { tlsProc = null; await sleep(5000); continue; }
    }
    const frontAssets = assetSet(await fetchFrontHtml());
    if (frontAssets && frontAssets === localAssets) { verified = true; break; }
    console.log("[cp] front identity mismatch (foreign tree on 443?) — releasing and re-claiming…");
    try { tlsProc.kill("SIGKILL"); } catch {}
    tlsProc = null;
    await sleep(5000);
  }
  if (!verified) { console.error("[cp] could not claim a verified TLS front — lab failure, not a product verdict"); serverProc.kill("SIGKILL"); process.exit(2); }
  console.log("[cp] TLS front verified: the emulated host serves THIS tree's build");
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[cp] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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

const ACCOUNT = "CircuitCrew" + String(Date.now()).slice(-6);
const ACCOUNT_ID = ACCOUNT.toLowerCase();
const GOOD_PW = "Fl0w!CrewPass";
const savePath = `${SITE_DIR}data/saves/${ACCOUNT_ID}.json`;
const readJson = async (p) => JSON.parse(await readFile(p, "utf-8"));
const seedSave = async (mutate) => {
  const saves = await readJson(savePath);
  const st = saves.games[saves.activeGameId];
  if (!st) throw new Error("no active game in the save to seed");
  mutate(st);
  await writeFile(savePath, JSON.stringify(saves, null, 2));
  await page.send("Page.reload", {});
  await sleep(6000);
  await dismissDebrief();
  await dismissCard();
};

// ---------- Founding ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
await step("0.1", "fresh account signs up and founds a colony", async () => {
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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Circuit Cradle");
    await sleep(500);
    const fb = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (fb) { await tap(page, fb.x, fb.y); await sleep(6000); }
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  const mine = await readJson(savePath).catch(() => null);
  if (!mine?.activeGameId) return fail(`account save not found at ${savePath} — the browser was served a FOREIGN tree (lab contention), not this build`);
  await dismissDebrief();
  await dismissCard();
  return pass(`account ${ACCOUNT} founded and in game; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// ---------- Seed A: the convicted state (modal scenario) ----------
await step("0.2", "seed: stepped out + stocked, alloys 1 of 3 (the owner's shape)", async () => {
  await seedSave((st) => {
    Object.assign(st.resources, {
      supplies: 500000, embers: 100000, gas: 40, battery: 40, skmech: 10,
      medkit: 2, mechkit: 2, armorkit: 2, hazmat: 4, shots: 4, alloys: 1,
    });
    st.scientists = 3;
    st.expeditions = [];
  });
  return pass("hazmat 4/4 · shots 4/4 · alloys 1/3 → engine lossPct = 29 for a 1-scientist team");
});

// ---------- Journey A: Circuit → site → modal ----------
await step("A.1", "Circuit Map → Dark-Matter Observatory node → its sheet carries the launch pad", async () => {
  await goCircuit();
  const ok = await openCircuitNode(NODE_LABEL);
  if (!ok) return fail("the node's sheet (with site-launch-pad) never opened");
  const pad = await testIdText("site-launch-pad");
  if (!pad || !/You can explore this site now/i.test(pad)) return fail(`pad did not clear the run in place: ${(pad || "").slice(0, 160)}`);
  const t = await bodyText();
  if (!t.includes(ZONE_NAME)) return fail(`the opened sheet is not the ${ZONE_NAME}'s`);
  return pass(`the heart node's sheet is the ${ZONE_NAME}'s; its pad says the run can go (eligibility ok)`);
});

let shownAttrition = null;
await step("A.2", MODE === "repro"
  ? "REPRO: the modal contradicts itself — 100% cover rows over a 29% attrition"
  : "VERIFY: the modal speaks one ledger — attrition labeled, Hold/Need/Short, no % cover", async () => {
  const commit = await findBtn(/Commit Supplies/);
  if (!commit) return fail("no Commit Supplies button on the pad");
  if (commit.disabled) return fail("Commit is disabled in the seeded state (eligibility should pass)");
  await tap(page, commit.x, commit.y);
  await sleep(2200);
  if (!(await hasTestId("risk-modal"))) return fail("the RiskModal never opened");
  const modal = await testIdText("risk-modal");
  await screenshot(page, `${SHOTS}/circuit-prepare-A2-modal-${MODE}.png`);
  const m = modal.match(/(\d+)%/g) || [];
  if (MODE === "repro") {
    const coverRows = (modal.match(/\(100% cover\)/g) || []).length;
    const hasClean = /Clean return: 71%/.test(modal);
    const hasLoss = /projected loss 29%/.test(modal);
    if (coverRows >= 2 && hasClean && hasLoss) {
      return pass(`CONTRADICTION CONFIRMED: ${coverRows} rows read "(100% cover)" while the banner reads "Clean return: 71%" over "projected loss 29%: attrition"`);
    }
    return fail(`expected the contradiction; modal reads: ${modal.slice(0, 300)}`);
  }
  if (/cover\)|Clean return/i.test(modal)) return fail(`a mashed % survives: ${modal.slice(0, 300)}`);
  const am = modal.match(/Attrition risk: (\d+)%/);
  if (!am) return fail(`no labeled attrition line: ${modal.slice(0, 300)}`);
  shownAttrition = Number(am[1]);
  if (shownAttrition !== 29) return fail(`attrition reads ${shownAttrition}%, engine lossPct for this seed is 29%`);
  if (!/You hold/i.test(modal) || !/Need/i.test(modal) || !/Short/i.test(modal)) return fail("gear ledger lacks Hold/Need/Short columns");
  if (!/radiation's chance to hit/i.test(modal)) return fail("the attrition % is not labeled as what it is");
  return pass(`modal: "Attrition risk: 29%" labeled as the radiation's hit chance; gear as Hold/Need/Short (pct soup: ${m.join(" ")})`);
});

await step("A.3", MODE === "repro"
  ? "REPRO: Prepare is a dead end — modal closes, a note, no walk, no shortfall named"
  : "VERIFY: Prepare walks to the bench (alloy row), names the shortfall, Back retraces to the same sheet", async () => {
  const prep = await findBtn(/Go Back & Prepare/);
  if (!prep) return fail("no Go Back & Prepare button in the modal");
  await tap(page, prep.x, prep.y);
  await sleep(3500);
  if (await hasTestId("risk-modal")) return fail("the modal is still open after Prepare");
  if (MODE === "repro") {
    const onBench = await hasTestId("workshop-shelf");
    const pad = await testIdText("site-launch-pad");
    const note = pad && /The Workshop builds what's missing/.test(pad);
    if (!onBench && note) {
      await screenshot(page, `${SHOTS}/circuit-prepare-A3-deadend-repro.png`);
      return pass("DEAD END CONFIRMED: still on the Circuit; Prepare left only the note \"The Workshop builds what's missing\" in the pad — it names no shortfall (alloys ×2) and walks nowhere");
    }
    return fail(`unexpected state after Prepare (onBench=${onBench}, pad=${(pad || "").slice(0, 200)})`);
  }
  // VERIFY: landed on the Exploration bench. The shortfall flash is a
  // 4-second toast — catch it in its window, before checking the scroll.
  let flashSeen = "";
  for (let i = 0; i < 7 && !/Short:/.test(flashSeen); i++) {
    flashSeen = await bodyText().catch(() => "");
    if (!/Short:/.test(flashSeen)) await sleep(500);
  }
  await dismissAssignSheet();
  await sleep(1500);
  if (!(await hasTestId("workshop-shelf"))) return fail("Prepare did not land on the Exploration Workshop");
  const row = await evaluate(page, `(() => { const el = document.getElementById('workshop-row-alloy'); if (!el) return null; const r = el.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom) }; })()`);
  if (!row) return fail("no workshop-row-alloy anchor — the bench cannot be landed on the item");
  if (!(row.top >= -8 && row.bottom <= H + 8)) return fail(`the alloy row is not in view (top=${row.top}, bottom=${row.bottom} of ${H})`);
  if (!/Short:/.test(flashSeen) || !/Alloy/i.test(flashSeen)) return fail("the landing never named the shortfall (no \"Short: … Alloy …\" line in the flash window)");
  await screenshot(page, `${SHOTS}/circuit-prepare-A3-bench-verify.png`);
  // Back — the Origin Law: one step, to the Circuit sheet as it was left.
  const back = await testIdTap("origin-back");
  if (!back) return fail("no origin-back control on the Exploration landing");
  await sleep(3500);
  if (!(await hasTestId("site-launch-pad"))) return fail("Back did not reopen the Circuit node sheet (no launch pad)");
  const pad = await testIdText("site-launch-pad");
  if (!pad) return fail("pad unreadable after return");
  return pass(`Prepare walked: bench landed on the alloy row (top=${row.top}); the shortfall was named; Back reopened the same Circuit sheet`);
});

if (MODE === "verify") {
  await step("A.4", "commit-anyway: Go Anyway launches, and the engine snapshots the SHOWN attrition (29)", async () => {
    // The Exploration first-visit card (raised by A.3's walk) stands
    // over the returned sheet — the tap-theft was convicted in the
    // first instrumented run (its centre owned the Commit button).
    // A.4's subject is the commit path, so the card is closed by its
    // own ✕ first, the player's own act.
    await dismissCard();
    await sleep(600);
    const commit = await findBtn(/Commit Supplies/);
    if (!commit) return fail("no Commit Supplies on the returned pad");
    const hit = await evaluate(page, `(() => { const el = document.elementFromPoint(${commit.x}, ${commit.y}); return el ? el.tagName + ' "' + (el.textContent || '').trim().slice(0, 40) + '"' : null; })()`);
    await tap(page, commit.x, commit.y);
    let opened = false;
    for (let i = 0; i < 12 && !opened; i++) { opened = await hasTestId("risk-modal"); if (!opened) await sleep(500); }
    if (!opened) return fail(`modal did not reopen (tap point owned by: ${hit}; commit btn: "${commit.text}" disabled=${commit.disabled})`);
    const modal = await testIdText("risk-modal");
    const am = modal.match(/Attrition risk: (\d+)%/);
    if (!am) return fail("modal lost its attrition line");
    const shown = Number(am[1]);
    const go = await findBtn(/Go Anyway/);
    if (!go) return fail("no Go Anyway button");
    if (!/attrition/i.test(go.text)) return fail(`Go Anyway does not name what is accepted: "${go.text}"`);
    await tap(page, go.x, go.y);
    await sleep(4000);
    const pad = await testIdText("site-launch-pad");
    if (!pad || !/Team dispatched/i.test(pad)) return fail(`no dispatch note on the pad: ${(pad || "").slice(0, 160)}`);
    const saves = await readJson(savePath);
    const st = saves.games[saves.activeGameId];
    const exp = (st.expeditions || []).find((e) => e.zoneId === "dark-matter-observatory" && e.status === "out");
    if (!exp) return fail("no outbound expedition to the observatory in the save");
    if (exp.lossPct !== shown) return fail(`engine snapshot lossPct=${exp.lossPct} ≠ shown attrition ${shown}%`);
    return pass(`launched; the save's lossPct snapshot is ${exp.lossPct} — the exact number the modal showed (resolveExpedition rolls this snapshot)`);
  });
}

// ---------- Journey B: short on supplies ----------
await step("B.1", MODE === "repro"
  ? "REPRO: short on supplies — the pad refuses and offers NO remedy"
  : "VERIFY: short on supplies — remedy line + Buy supplies opens the store", async () => {
  await seedSave((st) => {
    st.resources.supplies = 25;
    st.expeditions = [];
  });
  await goCircuit();
  const ok = await openCircuitNode(NODE_LABEL);
  if (!ok) return fail("node sheet never opened");
  const pad = await testIdText("site-launch-pad");
  if (!pad || !/Not enough supplies/i.test(pad)) return fail(`pad did not refuse on supplies: ${(pad || "").slice(0, 200)}`);
  // The pad's own arithmetic must close: hold + short = the run's full
  // bill (2,139 for this site). Income ticks between seed and read, so
  // the numbers are parsed from the sheet itself, never assumed.
  const hm = pad.replace(/,/g, "").match(/You hold (\d+) 📦 — short (\d+) 📦/);
  if (!hm) return fail(`bill does not state hold/short in ledger form: ${pad.slice(0, 260)}`);
  if (Number(hm[1]) + Number(hm[2]) !== 2139) return fail(`hold ${hm[1]} + short ${hm[2]} ≠ the 2,139 bill`);
  const commit = await findBtn(/Commit Supplies/);
  if (!commit || !commit.disabled) return fail("Commit should be disabled while the bill cannot be paid");
  if (MODE === "repro") {
    const buy = await findBtn(/Buy supplies/);
    const bench = await findBtn(/Go to the bench/);
    if (!buy && !bench) return pass("DEAD END CONFIRMED: the refusal names the shortage but offers no door — no buy, no bench, nothing to tap toward a fix");
    return fail("a remedy button already exists in the repro build?");
  }
  if (!/refill/i.test(pad)) return fail("the remedy line (refill-or-buy) is missing from the pad");
  const buy = await findBtn(/Buy supplies/);
  if (!buy) return fail("no Buy supplies button beside the refusal");
  await tap(page, buy.x, buy.y);
  await sleep(3000);
  const storeOpen = await evaluate(page, `!!document.querySelector('[data-testid="store-buy"], [data-testid="store-buy-busy"]')`);
  if (!storeOpen) return fail("Buy supplies did not open the store");
  // close the store again for the next journey
  await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && (x.getAttribute('aria-label') === 'Close' || x.textContent.trim() === '✕') && x.closest('[class*="fixed"]')); if (b) b.click(); return !!b; })()`);
  await sleep(1200);
  return pass("the supplies refusal carries its remedy: a line + Buy supplies → the storefront opened");
});

// ---------- Journey C: short on fuel (bench-made refusal) ----------
await step("C.1", MODE === "repro"
  ? "REPRO: short on fuel — the pad refuses and offers NO bench door"
  : "VERIFY: short on fuel — Go to the bench lands on the gas row", async () => {
  await seedSave((st) => {
    // alloys FULL here: fuel must be the ONLY shortfall, so the bench
    // walk's first (and named) stop is the gas row.
    Object.assign(st.resources, { supplies: 500000, gas: 0, battery: 40, skmech: 10, hazmat: 4, shots: 4, alloys: 3 });
    st.expeditions = [];
  });
  await goCircuit();
  const ok = await openCircuitNode(NODE_LABEL);
  if (!ok) return fail("node sheet never opened");
  const pad = await testIdText("site-launch-pad");
  if (!pad || !/vehicle fuel/i.test(pad)) return fail(`pad did not refuse on fuel: ${(pad || "").slice(0, 200)}`);
  if (MODE === "repro") {
    const bench = await findBtn(/Go to the bench/);
    if (!bench) return pass("DEAD END CONFIRMED: the fuel refusal offers no door to the bench that makes fuel");
    return fail("a bench button already exists in the repro build?");
  }
  const bench = await findBtn(/Go to the bench/);
  if (!bench) return fail("no Go to the bench button beside the fuel refusal");
  await tap(page, bench.x, bench.y);
  await sleep(500);
  let flashSeen = "";
  for (let i = 0; i < 7 && !/Short:/.test(flashSeen); i++) {
    flashSeen = await bodyText().catch(() => "");
    if (!/Short:/.test(flashSeen)) await sleep(500);
  }
  await sleep(2500);
  await dismissAssignSheet();
  await sleep(1200);
  if (!(await hasTestId("workshop-shelf"))) return fail("the bench button did not land on the Workshop");
  const row = await evaluate(page, `(() => { const el = document.getElementById('workshop-row-gas'); if (!el) return null; const r = el.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom) }; })()`);
  if (!row) return fail("no workshop-row-gas anchor");
  if (!(row.top >= -8 && row.bottom <= H + 8)) return fail(`the gas row is not in view (top=${row.top}, bottom=${row.bottom})`);
  if (!/Short:/.test(flashSeen) || !/fuel/i.test(flashSeen)) return fail("the landing never named the fuel shortfall");
  await screenshot(page, `${SHOTS}/circuit-prepare-C1-gasrow-verify.png`);
  return pass(`fuel refusal → bench → landed on the gas row (top=${row.top}), shortfall named`);
});

// ---------- summary ----------
const fails = results.filter((r) => r.status === "FAIL");
console.log(`\n[cp] MODE=${MODE} — ${results.length - fails.length}/${results.length} steps passed; page exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 5)) console.log(`[cp] exception: ${e}`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails.length ? 1 : 0);
