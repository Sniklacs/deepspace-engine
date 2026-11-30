// TARGETED CHECK — THE BOARD DROP-DOWNS (owner ruling, Nov 3 2026: each
// game row drops down with its explanation of what it is). Driven at
// phone size (390×844, touch) on a fresh profile against a locally
// served build of the current tree, house boot (same as oracle-check):
// land → sign up → found → open the Game Hall from the ribbon door →
// the Board: 12 rows, all collapsed → expand Week 1 (designed: Hero
// Wars — borrowed heroes) → expand Week 5 (proposed: marker line
// first, Week 1 folds — one open at a time) → expand Week 11
// (undecided: says so + standings points) → fold it shut → Exit Law:
// the sheet's ✕ closes the Hall.
// Own channel: FLOW_TLS_BIND=127.0.0.9, FLOW_PORT=4527, CDP 9571, own
// profile — never touches a sibling crew's port or server.
// Run: cd site && bun flow-check/board-dropdown-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

process.env.FLOW_TLS_BIND = process.env.FLOW_TLS_BIND || "127.0.0.9";
process.env.FLOW_CDP_PORT = process.env.FLOW_CDP_PORT || "9571";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-board-dropdown/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4527);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-board";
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
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height,
    text: (el.textContent || '').trim().slice(0, 400),
    expanded: el.getAttribute('aria-expanded') };
})()`);
const tapTestId = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!el) return false;
  await sleep(350);
  await tap(page, el.x, el.y);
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
  for (let i = 0; i < 4; i++) {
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

// ---------- boot (house pattern; NO fuser — this crew kills only its own) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[bd] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[bd] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_TLS_BIND: process.env.FLOW_TLS_BIND } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => {
      const s = connect(443, process.env.FLOW_TLS_BIND);
      s.once("connect", () => { s.destroy(); resolve(true); });
      s.once("error", () => resolve(false));
    });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[bd] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[bd] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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

// ---------- Journey 0 — the standard test player's road in ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
const ACCOUNT = "FlowCrew" + String(Date.now()).slice(-6);
await step("0.1", "land, sign up, found, in game", async () => {
  if (!firstReady) return fail("page never rendered a known surface within 180s");
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Fl0w!CrewPass");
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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "FlowCrew Cradle");
    await sleep(500);
    const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (b) { await tap(page, b.x, b.y); await sleep(6000); }
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  return pass(`account ${ACCOUNT} founded and in game; health serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// ---------- Journey 1 — the Board drop-downs ----------
await step("1.1", "Hall opens; 12 rows stand collapsed with honest chips", async () => {
  await dismissCard();
  const door = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="game-hall-door"]'); if (!e) return null; e.scrollIntoView({block:'nearest', inline:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!door) return fail("no game-hall-door in the ribbon");
  await tap(page, door.x, door.y);
  await sleep(2500);
  const hall = await byTestId("game-hall");
  if (!hall) return fail("game-hall did not open");
  for (let n = 1; n <= 12; n++) {
    if (!(await byTestId(`hall-week-toggle-${n}`))) return fail(`toggle ${n} missing`);
    if (await byTestId(`hall-week-detail-${n}`)) return fail(`detail ${n} visible while collapsed`);
  }
  const w1 = await byTestId("hall-week-1");
  if (!/Hero Wars/i.test(w1.text) || !/FORMAT DESIGNED/i.test(w1.text)) return fail(`week 1 collapsed face wrong: ${w1.text.slice(0, 120)}`);
  const w11 = await byTestId("hall-week-11");
  if (!/NOT YET DECIDED/i.test(w11.text)) return fail(`week 11 collapsed face wrong: ${w11.text.slice(0, 120)}`);
  await screenshot(page, `${SHOTS}/1-board-collapsed.png`);
  return pass("12 toggles, 0 details open, collapsed faces unchanged");
});

await step("1.2", "Week 1 drops down: Hero Wars explains itself", async () => {
  if (!(await tapTestId("hall-week-toggle-1"))) return fail("toggle 1 not tappable");
  await sleep(700);
  const d = await byTestId("hall-week-detail-1");
  if (!d) return fail("detail 1 did not open");
  if (!/borrowed heroes/i.test(d.text)) return fail(`detail 1 lacks the borrowed-heroes line: ${d.text.slice(0, 160)}`);
  if (!/Bloodless/i.test(d.text)) return fail("detail 1 lacks the bloodless line");
  const tg = await byTestId("hall-week-toggle-1");
  if (tg.expanded !== "true") return fail(`aria-expanded=${tg.expanded}`);
  await screenshot(page, `${SHOTS}/2-week1-open.png`);
  return pass("designed format explained from the design doc");
});

await step("1.3", "Week 5 drops down: a proposal, marked — Week 1 folds", async () => {
  if (!(await tapTestId("hall-week-toggle-5"))) return fail("toggle 5 not tappable");
  await sleep(700);
  const d = await byTestId("hall-week-detail-5");
  if (!d) return fail("detail 5 did not open");
  if (!/A proposal, not a ruling/.test(d.text)) return fail(`detail 5 lacks the proposal marker: ${d.text.slice(0, 160)}`);
  if (!/time trials on set sites/i.test(d.text)) return fail("detail 5 lacks the drafted game line");
  if (await byTestId("hall-week-detail-1")) return fail("detail 1 still open — one-at-a-time broken");
  await screenshot(page, `${SHOTS}/3-week5-open.png`);
  return pass("proposal explained and marked; previous row folded");
});

await step("1.4", "Week 11 drops down: not yet decided, and what it runs for", async () => {
  if (!(await tapTestId("hall-week-toggle-11"))) return fail("toggle 11 not tappable");
  await sleep(700);
  const d = await byTestId("hall-week-detail-11");
  if (!d) return fail("detail 11 did not open");
  if (!/not yet decided/i.test(d.text)) return fail(`detail 11 does not say undecided: ${d.text.slice(0, 160)}`);
  if (!/overall standings/i.test(d.text)) return fail("detail 11 lacks the standings-points line");
  if (await byTestId("hall-week-detail-5")) return fail("detail 5 still open");
  await screenshot(page, `${SHOTS}/4-week11-open.png`);
  return pass("undecided week is honest about what it runs for");
});

await step("1.5", "tap again folds it; the sheet's ✕ closes the Hall (Exit Law)", async () => {
  if (!(await tapTestId("hall-week-toggle-11"))) return fail("toggle 11 not tappable");
  await sleep(700);
  if (await byTestId("hall-week-detail-11")) return fail("detail 11 did not fold");
  const x = await evaluate(page, `(() => {
    const dlg = document.querySelector('[role="dialog"]');
    if (!dlg) return null;
    const b = [...dlg.querySelectorAll('button')].find(y => /close/i.test(y.getAttribute('aria-label') || ''));
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (!x) return fail("no close button in the sheet header");
  await tap(page, x.x, x.y);
  await sleep(1200);
  if (await byTestId("game-hall")) return fail("Hall still open after ✕");
  return pass("fold + close both work");
});

console.log(`\n[bd] exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 5)) console.log(`  EXC: ${e}`);
const fails = results.filter((r) => r.status !== "PASS");
console.log(`[bd] ${results.length - fails.length}/${results.length} PASS`);
process.exit(fails.length ? 1 : 0);
