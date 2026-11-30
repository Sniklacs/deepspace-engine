// TARGETED CHECK — THE CRADLE ADVANCE BAR TELLS THE TRUTH (owner finding,
// Nov 3 2026): Hans, holding 99,935 Embers / 100,240 insight, was refused
// "Advance the Cradle" with "Not yet — the next advance costs 145 Embers
// and 440 insight." His account was not short — all five domains stand at
// the L10 cap; the advance is FINISHED, and the bar's single price-reason
// could not say so. This drive proves the four bar states at phone size
// (390×844, touch) against a locally served build of the current tree:
//
//   1.1 RICH-WORKS — Hans's exact balances, open lines: the bar offers the
//       pick ("Advance {slot} to Lv {n}"), the tap opens the slot sheet,
//       Deploy lands, and the bar flips to DRIVING ("The lab is driving
//       {slot}" + time left) instead of eating the tap.
//   2.1 POOR-NAMES-SHORTFALL — empty purses, open lines: the bar's reason
//       is the ledger (NEED · HAVE · SHORT per short purse), and BOTH Go
//       buttons stand (Lab for insight, Expeditions for Embers).
//   3.1 RICH-BUT-COMPLETE — Hans's balances, all five domains at L10:
//       the bar says COMPLETE ("Every domain stands at Lv 10 — the Cradle
//       is fully advanced. There is no next advance."), the old price lie
//       is nowhere on the page, and NO Go buttons stand (no purse is short).
//
// State is set by editing the local save file between reloads (the house
// living-sites pattern): balances and domain levels only — the exact
// fields the bar classifies on. Costs are never touched.
// Run: cd site && bun flow-check/cradle-advance-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-cradle-advance/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4671);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/tmp/cradle-adv-profile";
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
    try { await screenshot(page, `${SHOTS}/cradle-advance-fail-${id.replace(/\./g, "_")}.png`); } catch {}
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
// Screenshots are evidence, never assertions: on a loaded box a capture can
// time out while the page itself is fine — never let it fail a step.
const shot = async (name) => { try { await screenshot(page, `${SHOTS}/${name}`); } catch {} };
const fail = (note) => ({ status: "FAIL", note });
const bodyText = () => evaluate(page, `document.body.innerText`);
const findBtn = (re, exact = false) => evaluate(page, `(() => {
  const re = ${exact ? JSON.stringify(String(re)) : re}; const exact = ${exact ? "true" : "false"};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (exact ? x.textContent.trim() === re : re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: b.textContent.trim().slice(0, 60) };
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
const barText = () => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="advance-bar"]');
  if (!el) return null;
  el.scrollIntoView({ block: 'center' });
  return (el.textContent || '').replace(/\\s+/g, ' ').trim();
})()`);
const barTapPoint = () => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="advance-bar"] button');
  if (!el) return null;
  el.scrollIntoView({ block: 'center' });
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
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
const dismissBattle = async () => {
  // After a reload the door flow resumes the guided battle OVER the Cradle
  // (battle-scene-fullscreen + the Adjutant's tutorial card) — the colony
  // surface underneath is unreachable until the battle is exited through
  // its own close door.
  for (let i = 0; i < 3; i++) {
    const inBattle = await evaluate(page, `!!document.querySelector('[data-testid="battle-scene-fullscreen"]')`).catch(() => false);
    if (!inBattle) return;
    const closePt = await evaluate(page, `(() => {
      const el = document.querySelector('[data-testid="battle-scene-close"]');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (closePt) { await tap(page, closePt.x, closePt.y); await sleep(2500); }
    const still = await evaluate(page, `!!document.querySelector('[data-testid="battle-scene-fullscreen"]')`).catch(() => false);
    if (!still) return;
    const leave = await findBtn(/Leave|Exit battle|Abandon/i).catch(() => null);
    if (leave) { await tap(page, leave.x, leave.y); await sleep(2500); }
  }
};
async function gotoCradle() {
  await dismissBattle();
  await dismissDebrief();
  await dismissCard();
  if (await barText()) return true;
  // After founding the player lands on the Cradle SCENE (doors + globe);
  // the business panel — CradleScreen with the advance bar — opens from
  // the "▼ Colony business" expander on that scene.
  const biz = await findBtn(/Colony business/).catch(() => null);
  if (biz) { await tap(page, biz.x, biz.y); await sleep(2500); }
  await dismissDebrief();
  await dismissCard();
  if (await barText()) return true;
  const nav = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="nav-colony"]');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  if (nav) {
    await tap(page, nav.x, nav.y);
    await sleep(2500);
    const biz2 = await findBtn(/Colony business/).catch(() => null);
    if (biz2) { await tap(page, biz2.x, biz2.y); await sleep(2500); }
  }
  await dismissDebrief();
  await dismissCard();
  return !!(await barText());
}

// ---------- boot (house pattern: wait for the shared TLS front port to
// free — never kill another crew's processes) --------------------------
await mkdir(SHOTS, { recursive: true });
{
  const { connect } = await import("node:net");
  const held = () => new Promise((resolve) => {
    const s = connect(443, "127.0.0.1");
    s.once("connect", () => { s.destroy(); resolve(true); });
    s.once("error", () => resolve(false));
  });
  const t0 = Date.now();
  while ((await held()) && Date.now() - t0 < 20 * 60 * 1000) {
    console.log("[cradle-advance] port 443 held by another crew's drive — waiting…");
    await sleep(20000);
  }
  if (await held()) { console.error("[cradle-advance] port 443 never freed"); process.exit(2); }
}
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[cradle-advance] building the current tree (bun x vite build)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[cradle-advance] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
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
  if (!frontUp) { console.error("[cradle-advance] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[cradle-advance] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 160) : "UNREACHABLE"}`);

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
});

// ---------- Journey 0 — found a colony ---------------------------------
const ACCOUNT = "CradleAdv" + String(Date.now()).slice(-6);
const PW = "Fl0w!CrewPass";
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
await step("0.1", "land, sign up, found, in game", async () => {
  if (!firstReady) return fail("page never rendered a known surface within 180s");
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PW);
    await sleep(300);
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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Cradle Advance");
    await sleep(500);
    const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (b) { await tap(page, b.x, b.y); await sleep(6000); }
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  return pass(`account ${ACCOUNT} in game; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// ---------- save-state plumbing -----------------------------------------
const savePath = `${SITE_DIR}data/saves/${ACCOUNT.toLowerCase()}.json`;
async function setState(mut) {
  const saves = JSON.parse(await readFile(savePath, "utf-8"));
  const st = saves.games[saves.activeGameId];
  mut(st);
  await writeFile(savePath, JSON.stringify(saves, null, 2));
}
async function reloadAs() {
  const token = await evaluate(page, `localStorage.getItem('deepspace_session_token')`);
  await evaluate(page, `localStorage.setItem('deepspace_session_token', ${JSON.stringify(token)})`);
  await page.send("Page.reload", {});
  await sleep(7000);
  await dismissBattle();
  await dismissDebrief();
  await dismissCard();
}
const DOMAINS = ["weaponry", "agriculture", "economy", "industry", "logistics"];
function openLines(st, level = 1) {
  for (const d of DOMAINS) st.deployedDomains[d] = level;
  st.programDeploy = null;
}

const ONLY = process.env.FLOW_STATE || "";
// ---------- State 1 — RICH-WORKS (+ DRIVING after Deploy) ---------------
if (!ONLY || ONLY === "rich") await step("1.1", "RICH: bar offers the pick, sheet opens, Deploy lands, bar reads DRIVING", async () => {
  await setState((st) => { openLines(st, 1); st.resources.embers = 99935; st.insight = 100240; });
  await reloadAs();
  if (!(await gotoCradle())) return fail("advance bar not found on the Cradle screen");
  const bar = await barText();
  if (!/Advance .+ to Lv 2/.test(bar)) return fail(`bar does not offer an advance: "${bar}"`);
  if (/fully advanced|NEED/.test(bar)) return fail(`rich/open bar carries a refusal line: "${bar}"`);
  await shot("1-rich-ready.png");
  const pt = await barTapPoint();
  await tap(page, pt.x, pt.y);
  await sleep(1800);
  const dep = await findBtn(/Deploy — advance to Lv 2/);
  if (!dep) return fail("tapping the ready bar did not open a slot sheet with a Deploy button");
  await tap(page, dep.x, dep.y);
  await sleep(3500);
  const bar2 = await barText();
  if (!/The lab is driving/.test(bar2 || "")) return fail(`after Deploy the bar does not read DRIVING: "${bar2}"`);
  if (!/left — one program at a time/.test(bar2 || "")) return fail(`DRIVING bar lacks the time-left line: "${bar2}"`);
  await shot("1b-driving.png");
  return pass(`READY "${bar}" → DRIVING "${bar2}"`);
});

// ---------- State 2 — POOR-NAMES-SHORTFALL -------------------------------
if (!ONLY || ONLY === "poor") await step("2.1", "POOR: bar names the shortfall as a NEED · HAVE · SHORT ledger, Go buttons stand", async () => {
  await setState((st) => { openLines(st, 1); st.resources.embers = 0; st.insight = 0; });
  await reloadAs();
  if (!(await gotoCradle())) return fail("advance bar not found on the Cradle screen");
  const bar = await barText();
  if (!/NEED/.test(bar) || !/HAVE/.test(bar) || !/SHORT/.test(bar)) return fail(`bar reason is not the ledger: "${bar}"`);
  if (/fully advanced/.test(bar)) return fail(`poor/open bar claims completion: "${bar}"`);
  const goLab = await findBtn(/Go to the Lab/);
  const goEmb = await findBtn(/Go earn embers/);
  if (!goLab || !goEmb) return fail(`Go buttons missing (lab=${!!goLab}, embers=${!!goEmb}) in SHORT state`);
  await shot("2-poor-short.png");
  return pass(`ledger "${bar}"`);
});

// ---------- State 3 — RICH-BUT-COMPLETE ----------------------------------
if (!ONLY || ONLY === "complete") await step("3.1", "COMPLETE: Hans's balances + all domains L10 → bar names completion, no price lie, no Go buttons", async () => {
  await setState((st) => { for (const d of DOMAINS) st.deployedDomains[d] = 10; st.programDeploy = null; st.resources.embers = 99935; st.insight = 100240; });
  await reloadAs();
  if (!(await gotoCradle())) return fail("advance bar not found on the Cradle screen");
  const bar = await barText();
  if (!/fully advanced/.test(bar || "")) return fail(`maxed bar does not name completion: "${bar}"`);
  if (!/no next advance/.test(bar || "")) return fail(`maxed bar lacks 'no next advance': "${bar}"`);
  const t = await bodyText();
  if (/next advance costs 145 Embers and 440 insight/.test(t)) return fail("the old price lie still renders somewhere on the page");
  if (/NEED/.test(bar)) return fail(`maxed bar carries a shortfall ledger: "${bar}"`);
  const goLab = await findBtn(/Go to the Lab/);
  const goEmb = await findBtn(/Go earn embers/);
  if (goLab || goEmb) return fail("Go buttons stand in the COMPLETE state (no purse is short)");
  await shot("3-complete.png");
  return pass(`completion "${bar}"`);
});

const fails = results.filter((r) => r.status === "FAIL");
console.log(`\n[cradle-advance] ${results.length - fails.length}/${results.length} PASS · exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 5)) console.log(`  EXC: ${e}`);
process.exit(fails.length ? 1 : 0);
