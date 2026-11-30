// ============================================================================
// COMMS POOL CHECK (Nov 12 2026, owner's Shared Comms Pool build).
//
// Drives the REAL door road on a fresh profile at 390x844 against a
// locally served build of THIS branch (health asserts serverBuild ==
// HEAD) and proves:
//
//   A. THE NOTICE + SWITCH — in the guided battle's configuration
//      panel (the same YourCommandsPanel as Formations / War Room),
//      the pool section stands with its plain notice and the switch
//      reads ON by default (the owner's amendment: default ON).
//   B. SHARE ON ENROLL — enrolling "git em boys" (typed door) lands
//      the pair in the server's pool ledger (site/data/command-pool
//      .json — the store's filesystem fallback shape). The pool legs
//      run under a REAL account created through the game's own auth
//      module (planted token; the guided-battle road itself is
//      pre-account by design, and there the calls rightly no-op).
//   C. SWITCH OFF — tapping the switch off withdraws EVERYTHING (the
//      ledger empties of this account) and a phrase enrolled while
//      OFF never reaches the ledger.
//   D. SWITCH BACK ON — the standing book re-shares under the notice.
//   E. THE FLOOR, IN THE PANEL — two phrases seeded in the ledger at
//      production thresholds (5 distinct players each, unanimous —
//      seeded at the ledger level; the verb + promotion math itself
//      is proven in game/war/command-pool.test.ts) are fetched as the
//      community floor: Test-it hears "smash the line" as a SHARED
//      phrase on a profile whose book does not hold it.
//   F. PERSONAL BEATS CROWD — the player enrolls "smash the line"
//      for HOLD; Test-it now hears it as HIS phrase, not the crowd's.
//   G. THE FLOOR, IN BATTLE — after the comms lesson, the second
//      seeded phrase ("break their line") typed in comms is heard
//      and lands an accepted order in the battle's log.
//   H. ZERO JS exceptions across the whole drive.
//
// Run: cd site && FLOW_BIND_IP=127.0.0.87 bun flow-check/comms-pool-check.mjs
// Exit code 0 = every leg passed.
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-comms-pool/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4754);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-comms-pool";
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();
const W = 390, H = 844;

const results = [];
let failures = 0;
function leg(name, ok, detail = "") {
  results.push({ name, ok, detail });
  if (!ok) failures += 1;
  console.log(`[comms-pool] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
const exceptions = [];
let page = null;
async function shot(name) {
  try { await screenshot(page, `${SHOTS}${name}.png`); } catch {}
}
const T = async (x, y) => { try { await libTap(page, Math.round(x), Math.round(y)); } catch {} };

// ---------- DOM helpers ----------
const rectOf = (testid) => evaluate(page, `(() => { const el = document.querySelector('[data-testid="${testid}"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; })()`).catch(() => null);
const tapTestId = async (testid) => {
  const r = await rectOf(testid);
  if (!r) return false;
  await T(r.cx, r.cy);
  return true;
};
const textOf = (testid) => evaluate(page, `(() => document.querySelector('[data-testid="${testid}"]')?.textContent || '')()`).catch(() => "");
const cardState = () => evaluate(page, `(() => { const el = document.querySelector('[data-testid="tutorial-card"]'); if (!el) return null; return { lesson: el.getAttribute('data-tutorial-lesson'), step: el.getAttribute('data-tutorial-step'), page: el.getAttribute('data-page'), pages: el.getAttribute('data-pages') }; })()`).catch(() => null);
const probe = (expr) => evaluate(page, `(() => { const p = window.__unboundBattleProbe; if (!p) return null; return (${expr}); })()`).catch(() => null);
const setInput = (testid, value) => evaluate(page, `(() => { const inp = document.querySelector('[data-testid="${testid}"]'); if (!inp) return false; const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value'); p.set.call(inp, ${JSON.stringify(value)}); inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
const tapButtonByText = (rootTestid, text) => evaluate(page, `(() => { const root = document.querySelector('[data-testid="${rootTestid}"]'); if (!root) return false; const b = [...root.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === ${JSON.stringify(text)}); if (!b) return false; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).then(async (pt) => { if (pt && typeof pt === "object" && "x" in pt) { await sleep(250); await T(pt.x, pt.y); return true; } return false; });
const setStub = (patch) => evaluate(page, `(() => { Object.assign(window.__srStub, ${JSON.stringify(patch)}); return true; })()`);
/** Tap a control INSIDE the internally-scrolling config panel: scroll it
 *  into view, verify the tap point actually lands on it (the aim audit —
 *  a tap that lands on the canvas is a probe defect, not a product
 *  defect), then tap. Retries while the panel settles. */
const tapPanelControl = async (testid, tries = 5) => {
  for (let i = 0; i < tries; i++) {
    const pt = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="${testid}"]'); if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); const cx = r.x + r.width / 2, cy = r.y + r.height / 2; const hit = document.elementFromPoint(cx, cy); const onIt = !!hit && (hit === el || el.contains(hit)); return { cx, cy, onIt }; })()`).catch(() => null);
    if (pt && pt.onIt) { await T(pt.cx, pt.cy); return true; }
    await sleep(600);
  }
  return false;
};

/** Settle discipline (box-load lesson): wait until the tutorial card
 *  reads the SAME state twice in a row before tapping further — under
 *  load, taps that race a settling panel are probe defects. */
const settleCard = async (tries = 8) => {
  let prev = JSON.stringify(await cardState());
  for (let i = 0; i < tries; i++) {
    await sleep(700);
    const cur = JSON.stringify(await cardState());
    if (cur === prev) return;
    prev = cur;
  }
};

// ---------- the pool ledger (the store's filesystem fallback) ----------
import { readFileSync, existsSync, writeFileSync, mkdirSync } from "node:fs";
const LEDGER_PATH = `${SITE_DIR}data/command-pool.json`;
function readLedger() {
  try {
    if (!existsSync(LEDGER_PATH)) return { version: 1, shares: [] };
    return JSON.parse(readFileSync(LEDGER_PATH, "utf8"));
  } catch { return { version: 1, shares: [] }; }
}
function ledgerHas(phrase, templateId) {
  return readLedger().shares.some((s) => s.phrase === phrase && (!templateId || s.templateId === templateId));
}
async function pollLedger(phrase, want, templateId, timeoutMs = 9000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    if (ledgerHas(phrase, templateId) === want) return true;
    await sleep(400);
  }
  return ledgerHas(phrase, templateId) === want;
}
// Seed the floor at production thresholds BEFORE the server boots:
// two phrases, five distinct players each, unanimous — ledger-level
// seeding in the store's own shape (verb/promotion math is unit- and
// store-proven in command-pool.test.ts).
{
  mkdirSync(`${SITE_DIR}data`, { recursive: true });
  const seedRow = (accountId, phrase) => ({
    accountId, phrase, phraseDisplay: phrase, templateId: "charge",
    addresseeKind: "all", dir: null, paces: null, coverVector: null,
    createdAt: 1700000000000,
  });
  const shares = [];
  for (let i = 1; i <= 5; i++) {
    shares.push(seedRow(`pool-seed-${i}`, "smash the line"));
    shares.push(seedRow(`pool-seed-${i}`, "break their line"));
  }
  writeFileSync(LEDGER_PATH, JSON.stringify({ version: 1, shares }, null, 2));
}

// ---------- boot: build + serve + TLS front (house pattern) ----------
await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[comms-pool] building the current tree (vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, DATABASE_URL: "", POSTGRES_URL: "" } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[comms-pool] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: process.env.FLOW_BIND_IP || "127.0.0.87" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(2500);
let health = null;
try { health = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
leg("health: serverBuild is the branch HEAD", health?.serverBuild === HEAD, `serverBuild=${health?.serverBuild} HEAD=${HEAD}`);
if (health?.serverBuild !== HEAD) {
  console.error("[comms-pool] refusing to trust any later leg against a stale build");
  try { tlsProc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {}
  process.exit(2);
}

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200));
  }
});
await emulate(page, { width: W, height: H, dpr: 2 });

// THE SPEECH STUB — installed before any page script runs. It plays a
// recognizer honestly: start() opens a listening session, delivers ONE
// final transcript after delayMs through onresult, then ends.
await page.send("Page.addScriptToEvaluateOnNewDocument", {
  source: `(() => {
    window.__srStub = { transcript: "git em boys", delayMs: 400 };
    window.__srListening = false;
    class StubSR {
      constructor() { this.continuous = false; this.interimResults = false; this.lang = ""; this.onresult = null; this.onerror = null; this.onend = null; this._t = null; }
      start() {
        const stub = window.__srStub;
        window.__srListening = true;
        this._t = setTimeout(() => {
          window.__srListening = false;
          const item = [{ transcript: stub.transcript, confidence: 0.99 }];
          item.isFinal = true;
          try { this.onresult && this.onresult({ resultIndex: 0, results: [item] }); } catch (e) {}
          try { this.onend && this.onend(); } catch (e) {}
        }, stub.delayMs);
      }
      stop() { if (this._t) clearTimeout(this._t); window.__srListening = false; try { this.onend && this.onend(); } catch (e) {} }
      abort() { this.stop(); }
    }
    window.SpeechRecognition = StubSR;
    window.webkitSpeechRecognition = StubSR;
  })()`,
});

// ---------- the door road: language → seed the claim stash → /play ----------
await page.send("Page.navigate", { url: `${BASE}/` });
await sleep(4000);
{
  const gateText = await evaluate(page, `document.body.innerText`).catch(() => "");
  if (/Choose your language/i.test(gateText || "")) {
    const en = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /English/i.test(x.textContent)); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    if (en) { await T(en.x, en.y); await sleep(600); }
    const cont = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Continue'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    if (cont) { await T(cont.x, cont.y); await sleep(1500); }
  }
}
await evaluate(page, `(() => { try { sessionStorage.setItem('unbound-door-world', JSON.stringify({ world: 'draconians-world', door: 'battle' })); sessionStorage.removeItem('unbound-door-spent'); } catch {} return true; })()`);
await page.send("Page.navigate", { url: `${BASE}/play` });

// prologue → meet → guided battle
let battleUp = false;
{
  const t0 = Date.now();
  while (Date.now() - t0 < 120000 && !battleUp) {
    const sid = await probe(`p.sceneId`);
    if (sid) { battleUp = true; break; }
    if (await tapTestId("door-prologue-skip")) { await sleep(1500); continue; }
    if (await tapTestId("adjutant-meet-next")) { await sleep(900); continue; }
    if (await tapTestId("adjutant-meet-done")) { await sleep(1200); continue; }
    if (await tapTestId("adjutant-meet-skip")) { await sleep(1200); continue; }
    await sleep(800);
  }
}
leg("door: guided battle mounts (prologue skipped, adjutant met)", battleUp);
await sleep(1500);

// ---------- a REAL account + its session token ----------
// The guided-battle road runs pre-account by design (signup/founding
// comes after the first battle), so the tutorial panel's pool calls
// rightly no-op there. For the pool legs the drive creates a real
// account through the game's OWN auth module against the same data
// dir (the account-recovery-check pattern — the login FORM is that
// drive's proof, not re-driven here) and plants the issued token in
// localStorage exactly where the app itself puts it (play.tsx).
let poolToken = "";
{
  const stamp = Date.now().toString(36);
  const code = `const auth = await import(${JSON.stringify(SITE_DIR + "src/game/auth.ts")});
    const su = await auth.signup(${JSON.stringify("poolcaptain" + stamp)}, "Comms!Pool2026x", ${JSON.stringify("pool" + stamp + "@example.com")});
    console.log(JSON.stringify({ token: su.token || "" }));`;
  try {
    const out = execFileSync("bun", ["-e", code], { cwd: SITE_DIR, env: { ...process.env, DATABASE_URL: "", POSTGRES_URL: "" }, encoding: "utf8" });
    poolToken = JSON.parse(out.trim().split("\n").pop()).token || "";
  } catch (e) { console.error("[comms-pool] account mint failed:", e?.message || e); }
  leg("account: a real account + session token minted via the game's auth module", poolToken.length > 10);
  if (poolToken) {
    await evaluate(page, `(() => { try { localStorage.setItem("deepspace_session_token", ${JSON.stringify(poolToken)}); } catch {} return true; })()`);
    const len = await evaluate(page, `(() => (localStorage.getItem("deepspace_session_token") || "").length)()`).catch(() => 0);
    leg("account: the token stands where the app itself stores it", len === poolToken.length, `len=${len}`);
    await sleep(800);
  }
}

// ---------- travel to the comms lesson by Skip (the rebuild's road) ----------
{
  let s = await cardState();
  let guard = 0;
  while (s && s.lesson !== "comms" && guard < 8) {
    await tapTestId("tutorial-skip-lesson");
    await sleep(1100);
    s = await cardState();
    guard += 1;
  }
  leg("travel: Skip Lesson travel lands on the comms lesson", !!s && s.lesson === "comms", JSON.stringify(s));
}

// ---------- advance within comms to the configuration steps ----------
/** Page/perform the current step, whatever kind it is, once. */
async function advanceOnce() {
  const s = await cardState();
  if (!s) return;
  if (await rectOf("tutorial-demo-play")) { await tapTestId("tutorial-demo-play"); await sleep(1200); return; }
  if (s.step === "open-comms-yours") { await tapTestId("rail-tab-comms"); await sleep(900); return; }
  await tapTestId("tutorial-continue");
  await sleep(500);
}
async function advanceUntil(stepId, maxTries = 60) {
  for (let i = 0; i < maxTries; i++) {
    const s = await cardState();
    if (s && s.step === stepId) return s;
    await advanceOnce();
  }
  return await cardState();
}
{
  const s = await advanceUntil("demo-commands-config", 70);
  leg("comms: paging reaches the configuration demo", !!s && s.step === "demo-commands-config", JSON.stringify(s));
}
// the demo: Vaskar opens the Commands window, points, closes it
{
  let sawWindow = false;
  const playP = (async () => {
    for (let i = 0; i < 12; i++) {
      if (await rectOf("tutorial-demo-play")) { await tapTestId("tutorial-demo-play"); return; }
      await tapTestId("tutorial-continue");
      await sleep(400);
    }
  })();
  const t0 = Date.now();
  while (Date.now() - t0 < 12000) {
    const wins = await probe(`p.windows().windows.map(w => w.kind)`);
    if (Array.isArray(wins) && wins.includes("commands")) { sawWindow = true; await shot("01-demo-commands-window"); break; }
    const s = await cardState();
    if (s && s.step === "configure-your-voice") break;
    await sleep(200);
  }
  await playP;
  leg("demo: Vaskar's demonstration opens the Commands window", sawWindow);
  const s = await advanceUntil("configure-your-voice", 20);
  leg("comms: the configuration step stands, panel mounted", !!s && s.step === "configure-your-voice" && !!(await rectOf("tutorial-config-panel")), JSON.stringify(s));
  if (process.env.VC_DIAG === "1") {
    for (let i = 0; i < 20; i++) {
      if (await rectOf("tutorial-config-panel")) break;
      await sleep(400);
    }
    const diag = await evaluate(page, `(() => {
      const el = document.querySelector('[data-testid="tutorial-config-panel"]');
      if (!el) return "NO PANEL";
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const chain = [];
      let n = el;
      while (n && n !== document.body) { const c = getComputedStyle(n); if (c.transform !== 'none' || c.filter !== 'none' || c.perspective !== 'none') chain.push(n.tagName + ' tf=' + c.transform.slice(0, 60)); n = n.parentElement; }
      const atPoint = document.elementFromPoint(Math.min(r.x + r.width / 2, 389), Math.min(Math.max(r.y + 20, 0), 843));
      const stack = (x, y) => document.elementsFromPoint(x, y).slice(0, 6).map((n) => n.tagName + '[' + (n.getAttribute('data-testid') || n.getAttribute('data-kind') || String(n.className).slice(0, 24)) + ']z' + getComputedStyle(n).zIndex);
      return { rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }, position: cs.position, zIndex: cs.zIndex, scrollH: el.scrollHeight, clientH: el.clientHeight, chain, atPoint: atPoint ? atPoint.tagName + '.' + String(atPoint.className).slice(0, 40) : null, innerH: window.innerHeight, stack500: stack(195, 500), stack300: stack(195, 300) };
    })()`).catch((e) => String(e));
    console.log("[comms-pool][diag] panel:", JSON.stringify(diag));
  }
}

await settleCard();

if (process.env.CP_DIAG === "1") {
  const diag = await evaluate(page, `(() => {
    const ls = {};
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); ls[k] = (localStorage.getItem(k) || "").length; }
    return { keys: ls, tokenLen: (localStorage.getItem("deepspace_session_token") || "").length };
  })()`).catch((e) => String(e));
  console.log("[comms-pool][diag] localStorage:", JSON.stringify(diag));
}

// ===========================================================================
// LEG A — THE NOTICE + THE SWITCH (default ON, owner's amendment)
// ===========================================================================
{
  const poolText = await textOf("cmd-pool");
  leg("legA: the pool section stands in the panel", poolText.length > 0);
  const notice = await textOf("cmd-pool-notice");
  leg("legA: the notice is plain and visible — sharing is ON, words only, voice stays on the phone",
    notice.includes("Sharing is ON") && notice.includes("your voice never leaves your phone"),
    notice.slice(0, 110));
  const sw = await evaluate(page, `(() => document.querySelector('[data-testid="cmd-pool-switch"]')?.getAttribute('data-on') || '')()`).catch(() => "");
  leg("legA: the switch reads ON out of the box (default ON)", sw === "yes", `data-on=${sw}`);
  await shot("01-pool-notice-on");
}

// ===========================================================================
// LEG B — ENROLL WITH SHARING ON: the pair lands in the pool ledger
// ===========================================================================
{
  await tapButtonByText("tutorial-config-panel", "Charge the line");
  await tapButtonByText("tutorial-config-panel", "All squads");
  await setInput("cmd-type-phrase", "git em boys");
  await tapPanelControl("cmd-use-typed");
  await sleep(500);
  await tapPanelControl("cmd-save");
  await sleep(600);
  const entries = await textOf("cmd-entries");
  leg("legB: the typed phrase is enrolled in the book", entries.includes("git em boys"), entries.slice(0, 90));
  const landed = await pollLedger("git em boys", true, "charge", 45000);
  leg("legB: with sharing ON, the pair lands in the server pool ledger", landed,
    JSON.stringify(readLedger().shares.map((s) => [s.accountId, s.phrase, s.templateId])));
  await shot("02-shared-on-enroll");
}

// ===========================================================================
// LEG C — SWITCH OFF: everything withdraws; an OFF enroll never lands
// ===========================================================================
{
  await tapPanelControl("cmd-pool-switch");
  await sleep(700);
  const sw = await evaluate(page, `(() => document.querySelector('[data-testid="cmd-pool-switch"]')?.getAttribute('data-on') || '')()`).catch(() => "");
  leg("legC: the switch turns off", sw === "no", `data-on=${sw}`);
  const status = await textOf("cmd-pool-status");
  leg("legC: the status line says what OFF means — withdrawn", /withdrawn/i.test(status), status.slice(0, 90));
  const withdrawn = await pollLedger("git em boys", false, undefined, 20000);
  leg("legC: turning OFF withdraws the account's shares from the ledger", withdrawn,
    JSON.stringify(readLedger().shares.map((s) => [s.accountId, s.phrase])));
  // enroll while OFF — Hold, all squads
  await tapButtonByText("tutorial-config-panel", "Hold position");
  await tapButtonByText("tutorial-config-panel", "All squads");
  await setInput("cmd-type-phrase", "hold fast now");
  await tapPanelControl("cmd-use-typed");
  await sleep(500);
  await tapPanelControl("cmd-save");
  await sleep(1500);
  const entries = await textOf("cmd-entries");
  leg("legC: the OFF enrollment still lands in the player's own book", entries.includes("hold fast now"), entries.slice(0, 110));
  leg("legC: …and never reaches the pool ledger", !ledgerHas("hold fast now"),
    JSON.stringify(readLedger().shares.map((s) => [s.accountId, s.phrase])));
  await shot("03-pool-off");
}

// ===========================================================================
// LEG D — SWITCH BACK ON: the standing book re-shares under the notice
// ===========================================================================
{
  await tapPanelControl("cmd-pool-switch");
  await sleep(700);
  const both = await pollLedger("hold fast now", true, "hold", 30000) && await pollLedger("git em boys", true, "charge", 20000);
  leg("legD: switching ON re-shares the standing book (both phrases land)", both,
    JSON.stringify(readLedger().shares.map((s) => [s.accountId, s.phrase, s.templateId])));
  await shot("04-pool-back-on");
}

// ===========================================================================
// LEG E — THE FLOOR IN THE PANEL: Test-it hears a SHARED phrase
// ===========================================================================
{
  let result = "";
  const t0 = Date.now();
  while (Date.now() - t0 < 40000) {
    await setInput("cmd-test-type", "smash the line");
    await tapPanelControl("cmd-test-go");
    await sleep(900);
    result = await textOf("cmd-test-result");
    if (result.includes("SHARED phrase")) break;
    await sleep(600);
  }
  leg("legE: Test-it hears the seeded floor phrase as a SHARED phrase (not the player's own)",
    result.includes("SHARED phrase"), result.slice(0, 130));
  await shot("05-floor-shared-phrase");
}

// ===========================================================================
// LEG F — PERSONAL BEATS CROWD: enroll the same words for HOLD
// ===========================================================================
{
  await tapButtonByText("tutorial-config-panel", "Hold position");
  await tapButtonByText("tutorial-config-panel", "All squads");
  await setInput("cmd-type-phrase", "smash the line");
  const usedOk = await tapPanelControl("cmd-use-typed");
  await sleep(500);
  const heardBack = await textOf("cmd-heard-phrase");
  const saveOk = await tapPanelControl("cmd-save");
  await sleep(700);
  const bookRaw = await evaluate(page, `(() => { try { const b = JSON.parse(localStorage.getItem("dse.commandbook.v1") || "{}"); return (b.commands || []).map(c => c.phrase + "->" + c.kind); } catch { return ["<unreadable>"]; } })()`).catch(() => []);
  leg("legF: the enrollment lands in the book (localStorage truth)",
    Array.isArray(bookRaw) && bookRaw.some((x) => String(x).startsWith("smash the line")),
    `use-typed=${usedOk} heard=${heardBack} save=${saveOk} book=${JSON.stringify(bookRaw)}`);
  let result = "";
  const t0 = Date.now();
  while (Date.now() - t0 < 20000) {
    await setInput("cmd-test-type", "smash the line");
    await tapPanelControl("cmd-test-go");
    await sleep(800);
    result = await textOf("cmd-test-result");
    if (result.includes("YOUR phrase")) break;
    // The personal hit also opens the tutorial gate and unmounts the
    // panel in the same commit — the step advancing IS the match
    // (the voice drive's leg-2d reading).
    const st = await cardState();
    if (st && st.step === "your-first-order") break;
    await sleep(400);
  }
  leg("legF: the player's own meaning for the same words wins — Test-it hears YOUR phrase",
    result.includes("YOUR phrase") || (await cardState())?.step === "your-first-order", result.slice(0, 130));
  await shot("06-personal-beats-crowd");
}

// ===========================================================================
// LEG G — THE EXERCISE + THE FLOOR IN BATTLE
// ===========================================================================
{
  // the gate opens on the leg-F personal Test-it hit; ride to the exercise
  let s = null;
  const t1 = Date.now();
  while (Date.now() - t1 < 12000) {
    s = await cardState();
    if (s && s.step === "your-first-order") break;
    await sleep(500);
  }
  leg("legG: the gate opens — the card advances to the live exercise", !!s && s.step === "your-first-order", JSON.stringify(s));
  for (let i = 0; i < 6; i++) {
    const st = await cardState();
    if (st && Number(st.page) >= Number(st.pages)) break;
    await tapTestId("tutorial-continue");
    await sleep(450);
  }
  const before = await probe(`(p.ui()?.orderLog || []).filter(e => e.kind === 'order' && e.verdict === 'accepted').length`);
  await setInput("voice-input", "Squad 1 hold");
  await tapTestId("voice-send");
  let advanced = null;
  const t2 = Date.now();
  while (Date.now() - t2 < 12000) {
    const st = await cardState();
    if (st && st.lesson !== "comms") { advanced = st; break; }
    await sleep(600);
  }
  leg("legG: the exercise order completes the comms lesson", !!advanced, JSON.stringify(advanced));
  // the second seeded floor phrase, typed in comms on the live battle:
  // count AFTER the exercise's own accepted order, so only the floor
  // phrase can move the number.
  const mid = await probe(`(p.ui()?.orderLog || []).filter(e => e.kind === 'order' && e.verdict === 'accepted').length`);
  await setInput("voice-input", "break their line");
  await tapTestId("voice-send");
  let after = null;
  const t3 = Date.now();
  while (Date.now() - t3 < 10000) {
    after = await probe(`(p.ui()?.orderLog || []).filter(e => e.kind === 'order' && e.verdict === 'accepted').length`);
    if (typeof after === "number" && typeof mid === "number" && after > mid) break;
    await sleep(500);
  }
  leg("legG: the floor phrase 'break their line' is heard in battle — an accepted order lands",
    typeof after === "number" && typeof mid === "number" && after > mid,
    `accepted orders before=${before} after-exercise=${mid} after-floor-phrase=${after}`);
  await shot("07-floor-in-battle");
}

leg("legH: zero JS exceptions across the drive", exceptions.length === 0, exceptions.slice(0, 3).join(" || "));

console.log(`\n[comms-pool] ${results.filter((r) => r.ok).length}/${results.length} legs passed`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(failures === 0 ? 0 : 1);
