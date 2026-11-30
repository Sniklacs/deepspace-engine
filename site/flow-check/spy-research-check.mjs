// ============================================================================
// SPY RESEARCH + SPACE TRAINING + LOCKED CRATES — surface drive
// (owner 2026-11-08). Phone size, own loopback (127.0.0.79 · dist 4799 ·
// CDP 9779 · TLS 443 on the bind IP), stamp-asserted before any leg.
//
//   S0 · the answering server IS this tree (boot assertion)
//   L1 · a fresh colony founds and settles on the Cradle
//   L2 · LAB — the Spy section stands: Hacking chip at 0 of 3, the six
//        nodes listed, banked branches carrying the Version 2 chip
//   L3 · LAB — the Space Training section stands: the owner's two names
//        verbatim, Season 4 chips, 0 of 6 steps banked
//   L4 · CRADLE SHEET — the crates bench stands in Stores with its pack
//        form; a crate packs from stores (10 supplies)
//   L5 · the packed crate LOCKS (combo 4321 → "Tier 1 combo"), HAULS to
//        the buggy's rack, and OPENS by right — contents home, crate gone
//   L6 · zero JS exceptions across the whole drive
//
// The verb-level truth (gates, crack math, rack refusal, persistence)
// is pinned in src/game/crates.test.ts + spy-research.test.ts; this
// drive proves the SURFACES stand and answer in the real build.
// A fresh colony holds 0 Codices, so the appoint buttons' refusal
// hints are the honest in-drive read for L2/L3's starts.
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-spy/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4799);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-spy";
const PW = "Spyglass!Pass2026x";
const STAMP = String(Date.now()).slice(-6);
const ACCOUNT = `spy${STAMP}`;
const COLONY = `Spyworks ${STAMP}`;

const results = [];
let failures = 0;
function leg(name, ok, detail = "") {
  results.push({ name, ok, detail });
  if (!ok) failures += 1;
  console.log(`[spy-drive] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
const exceptions = [];
let page = null;
async function shot(name) { try { await screenshot(page, `${SHOTS}/${name}.png`); } catch {} }
const T = async (x, y) => { try { await libTap(page, x, y); } catch {} };

const bodyText = () => evaluate(page, `document.body.innerText`);
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  el.scrollIntoView({ block: 'center', inline: 'center' });
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  const covered = !(top === el || el.contains(top));
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, covered, text: (el.textContent || '').trim().slice(0, 200) };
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
const setInputEl = (elExpr, value) => evaluate(page, `(() => {
  const inp = ${elExpr};
  if (!inp) return false;
  inp.scrollIntoView({ block: 'center' });
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(value)});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);
const setInput = (selector, value) => setInputEl(`[...document.querySelectorAll('input')].find(i => ${selector})`, value);
const planetPoints = () => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__planets);
  if (!c) return null;
  const r = c.getBoundingClientRect();
  const dpr = c.width / r.width;
  return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr, r: p.r / dpr }));
})()`);
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(800);
  }
  console.log(`[spy-drive] waitFor TIMEOUT: ${label}`);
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

// ---------- boot (house pattern; NO fuser — sister crews are live) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[spy-drive] building the current tree (vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[spy-drive] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: process.env.FLOW_BIND_IP || "127.0.0.79", FLOW_TLS_PORT: process.env.FLOW_TLS_PORT || "443" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  const bindIp = process.env.FLOW_BIND_IP || "127.0.0.79";
  const tlsPort = Number(process.env.FLOW_TLS_PORT || 443);
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => { const s = connect(tlsPort, bindIp); s.once("connect", () => { s.destroy(); resolve(true); }); s.once("error", () => resolve(false)); });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[spy-drive] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
{
  const myHead = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();
  const ok = !!shellHealth && shellHealth.serverBuild === myHead;
  leg("S0 stamp — the answering server is this tree", ok, `health=${shellHealth?.serverBuild ?? "?"} HEAD=${myHead}`);
  if (!ok) { serverProc.kill("SIGKILL"); tlsProc.kill("SIGKILL"); process.exit(2); }
}
process.on("exit", () => { try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });

// ---------- founding (Journey 0 choreography, trimmed) ----------
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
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

await page.send("Page.navigate", { url: `${BASE}/play` });
await waitReady(180000);
let t = await bodyText();
if (/Create an account/i.test(t)) {
  const cont = await findBtn(/continue/i);
  if (cont) { await T(cont.x, cont.y); await sleep(1500); }
}
await setInput(`i.type === 'text' || !i.type`, ACCOUNT);
await setInput(`i.type === 'password'`, PW);
await sleep(400);
const createBtn = await findBtn(/Create Account/i);
if (createBtn) { await T(createBtn.x, createBtn.y); await sleep(5000); }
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
  await setInput(`i.type === 'text'`, COLONY);
  await sleep(500);
  for (let attempt = 0; attempt < 3; attempt++) {
    const fb = await findBtn("Found The Cradle", true).catch(() => null) || await findBtn(/Found The Cradle|Begin/i);
    if (!fb) break;
    await T(fb.x, fb.y); await sleep(6000);
    if (await inGame()) break;
  }
}
// Settle: close any standing battle twice over (door sequence), stand on Colony.
async function leaveStandingBattle() {
  for (let i = 0; i < 10; i++) {
    const closeBtn = await byTestId("battle-scene-close").catch(() => null);
    if (!closeBtn) return true;
    await T(closeBtn.x, closeBtn.y);
    await sleep(1200);
    if (!(await testIdPresent("battle-scene-close"))) return true;
  }
  return false;
}
async function enterColonyTab() {
  await evaluate(page, `(() => { const b = document.querySelector('[data-testid="nav-colony"]'); if (b) b.click(); })()`).catch(() => {});
  await sleep(1500);
}
await leaveStandingBattle();
await enterColonyTab();
await page.send("Page.reload", {});
await waitReady(90000);
await sleep(2500);
await leaveStandingBattle();
await enterColonyTab();
await sleep(1500);
// Clear the standing furniture the settle leaves behind (run 1's
// conviction: the FIRST VISIT walkthrough card stood over the crates
// bench and ate every L5 tap; the feedback banner stood over the top).
{
  const got = await findBtn("Got it", true).catch(() => null);
  if (got) { await T(got.x, got.y); await sleep(800); }
}
for (let i = 0; i < 16; i++) {
  const c = await byTestId("walkthrough-card").catch(() => null);
  if (!c) break;
  const next = await byTestId("walk-next").catch(() => null);
  if (next && !next.covered) await T(next.x, next.y);
  else await sleep(1000);
  await sleep(800);
}
// The Adjutant's appointment card stands after the walk — defer it, so
// it can never cover a bench button later (run 2's L4 frame).
if (/ONE DUTY REMAINS/.test(await bodyText().catch(() => ""))) {
  const later = await findBtn("Later", true).catch(() => null);
  if (later) { await T(later.x, later.y); await sleep(1000); }
}
leg("L1 founded + settled on the Cradle", await inGame());
await shot("l1-cradle");

// Standing first-visit cards (the walkthrough, the Settings beat, the
// appointment) serve on their own schedule and eat taps meant for the
// surfaces under them — runs 1–3 each lost legs to a different card.
// A player dismisses them; so does the probe, before every tap that
// matters.
async function clearCards() {
  for (let i = 0; i < 8; i++) {
    const card = await byTestId("walkthrough-card").catch(() => null);
    if (card) {
      const next = await byTestId("walk-next").catch(() => null);
      if (next && !next.covered) { await T(next.x, next.y); await sleep(800); continue; }
    }
    const notNow = await findBtn("Not now", true).catch(() => null);
    if (notNow) { await T(notNow.x, notNow.y); await sleep(800); continue; }
    if (/ONE DUTY REMAINS/.test(await bodyText().catch(() => ""))) {
      const later = await findBtn("Later", true).catch(() => null);
      if (later) { await T(later.x, later.y); await sleep(800); continue; }
    }
    return true;
  }
  return false;
}
// Tap a testid only when its center is truly its own — retry through
// clearCards, never through a standing card.
async function tapTestId(id, tries = 4) {
  for (let i = 0; i < tries; i++) {
    const el = await byTestId(id).catch(() => null);
    if (!el) return false;
    if (!el.covered) { await T(el.x, el.y); return true; }
    await clearCards();
    await sleep(600);
  }
  return false;
}

// ---------- L2/L3: the Lab (nav-lab → the Research view tab) ----------
// Run 1 aimed at a "nav-tab-lab" id that does not exist; run 2 learned
// the ribbon's Learn chip opens the tutorial school, not the Lab. The
// real doors: the nav's nav-lab button, then the Lab's own Research
// view tab (LabTab's view state, default "deploy").
{
  await clearCards();
  await evaluate(page, `(() => { const b = document.querySelector('[data-testid="nav-lab"]'); if (b) b.click(); })()`).catch(() => {});
  await sleep(2000);
  // The Lab serves its OWN first-visit walk on arrival (run 4's frame:
  // "FIRST VISIT · THE LAB · 1/3" standing over the page) — clear it
  // here too, then switch the view by DOM click on the tab itself:
  // coordinate taps through this page's stacked cards kept missing.
  await clearCards();
  const switched = await evaluate(page, `(() => {
    const b = [...document.querySelectorAll('button')].find(x => (x.textContent || '').trim() === '🌳 Research');
    if (!b) return false;
    b.click();
    return true;
  })()`).catch(() => false);
  await sleep(1800);
  if (!switched) {
    const names = await evaluate(page, `[...document.querySelectorAll('button')].map(b => (b.textContent || '').trim().slice(0, 30)).filter(Boolean).slice(0, 40).join(' | ')`).catch(() => "?");
    leg("L2-diag 🌳 Research view tab reachable", false, String(names));
  }
}
const spySection = await waitFor(() => byTestId("spy-section"), 30000, "spy section");
leg("L2a Lab — Spy section stands", !!spySection);
t = await bodyText();
leg("L2b Spy nodes listed, banked branches chipped Version 2",
  /Hacking I — Quiet Hands/.test(t) && /The Quiet Network/.test(t) && /Version 2/.test(t));
const spyLevel = await byTestId("spy-level");
leg("L2c Hacking chip reads Level 0 of 3", !!spyLevel && /0 of 3/.test(spyLevel.text), spyLevel?.text ?? "");
await evaluate(page, `(() => { const el = document.querySelector('[data-testid="spy-section"]'); if (el) el.scrollIntoView({ block: 'start' }); })()`).catch(() => {});
await sleep(600);
await shot("l2-spy-section");

const spaceSection = await waitFor(() => byTestId("space-section"), 15000, "space section");
leg("L3a Lab — Space Training section stands", !!spaceSection);
t = await bodyText();
leg("L3b the owner's names verbatim + Season 4 honesty",
  /Graviton Boot Training/.test(t) && /Floating Like a Feather/.test(t) && /Asteroid Warfare/.test(t) && /Season 4/.test(t));
const spaceLevel = await byTestId("space-level");
leg("L3c Space chip reads 0 of 6 banked", !!spaceLevel && /0 of 6/.test(spaceLevel.text), spaceLevel?.text ?? "");
await evaluate(page, `(() => { const el = document.querySelector('[data-testid="space-section"]'); if (el) el.scrollIntoView({ block: 'start' }); })()`).catch(() => {});
await sleep(600);
await shot("l3-space-section");

// ---------- L4/L5: the crates bench ----------
await enterColonyTab();
await sleep(1000);
// Open the Cradle sheet through the ribbon's identity plate
// (data-testid ribbon-identity — the prologue drive's door).
await evaluate(page, `(() => { const b = document.querySelector('[data-testid="ribbon-identity"]'); if (b) b.click(); })()`).catch(() => {});
await sleep(1800);
let opened = await testIdPresent("crates-bench");
if (!opened) {
  const idn = await byTestId("ribbon-identity").catch(() => null);
  if (idn) { await T(idn.x, idn.y); await sleep(1800); }
  opened = await testIdPresent("crates-bench");
}
const bench = opened ? await byTestId("crates-bench") : null;
leg("L4a Cradle sheet — crates bench stands in Stores", !!bench);
if (bench) {
  await evaluate(page, `(() => { const el = document.querySelector('[data-testid="crates-bench"]'); if (el) el.scrollIntoView({ block: 'start' }); })()`).catch(() => {});
  await sleep(500);
  await shot("l4-bench-empty");
  // Pack 10 supplies (the bench's default composer values).
  await tapTestId("crate-pack");
  await sleep(2500);
  const row = await waitFor(() => byTestId("crate-row"), 15000, "crate row after pack");
  t = await bodyText();
  leg("L4b a crate packs from stores", !!row && /Your crate/.test(t) && /10 supplies/.test(t));
  if (row) {
    // Lock it with combo 4321 (Tier 1 by length).
    const crateId = await evaluate(page, `(() => { const b = document.querySelector('[data-testid^="crate-open-"]'); return b ? b.getAttribute('data-testid').slice('crate-open-'.length) : null; })()`);
    if (crateId) {
      await clearCards();
      await setInputEl(`document.querySelector('[data-testid="crate-combo-${crateId}"]')`, "4321");
      await tapTestId(`crate-lock-${crateId}`);
      await sleep(2500);
      t = await bodyText();
      leg("L5a the crate locks — Tier 1 combo stands", /Locked · Tier 1 combo/.test(t));
      await tapTestId(`crate-haul-buggy-${crateId}`);
      await sleep(2500);
      t = await bodyText();
      leg("L5b the crate hauls whole onto the buggy's rack", /On the buggy's rack/.test(t));
      await shot("l5-hauled");
      await tapTestId(`crate-open-${crateId}`);
      await sleep(2500);
      t = await bodyText();
      leg("L5c the owner opens by right — crate gone, bench empty", !await testIdPresent("crate-row") && /No crates yet/.test(t));
    } else {
      leg("L5a-c crate id discoverable", false, "crate-open testid not found");
    }
  }
} else {
  leg("L4b/L5 bench legs", false, "bench never opened — see l4 shot");
  await shot("l4-bench-missing");
}

leg("L6 zero JS exceptions", exceptions.length === 0, exceptions.slice(0, 2).join(" | "));
console.log(`[spy-drive] ${failures === 0 ? "ALL LEGS PASS" : failures + " LEG(S) FAILED"}`);
try { proc.kill("SIGKILL"); } catch {}
serverProc.kill("SIGKILL");
tlsProc.kill("SIGKILL");
process.exit(failures === 0 ? 0 : 1);
