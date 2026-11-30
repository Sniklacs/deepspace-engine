// ============================================================================
// VOICE COMMANDS CHECK (Nov 11 2026, owner's Dialect Law build).
//
// Drives the REAL door road on a fresh profile at 390×844 against a
// locally served build of THIS branch (health asserts serverBuild ==
// HEAD) and proves:
//
//   1. THE GATE — in the guided battle's comms lesson, Skip Lesson on
//      the configuration step is REFUSED with the plain gate note; the
//      lesson does not move.
//   2. THE BUILDER (the tutorial's configuration panel — the same
//      YourCommandsPanel component that stands on the Formations page
//      and the War Room page, mount-pinned in
//      components/commands-builder-mounts.test.ts):
//        a. a custom phrase enrolled through the TYPED fallback door
//           ("git em boys" → Charge, all squads), saved to the book;
//        b. a second phrase enrolled through the VOICE door — via a
//           STUBBED SpeechRecognition (a physical mic cannot be
//           exercised in this harness; the stub speaks the exact
//           transcript a recognizer would deliver, through the real
//           recognizer wrapper, hook and panel);
//        c. a squad named through the voice door (stub) — the spoken
//           alias stands on the squad's row;
//        d. TEST-IT matches the typed-enrolled phrase as YOUR phrase —
//           and only then does the gate open (the card advances to the
//           live exercise step).
//   3. THE EXERCISE — "Squad 1 hold" typed through comms completes the
//      comms lesson with an accepted kind-"order" log entry.
//   4. THE COMMANDS WINDOW — typed "commands" in comms opens the
//      Window-Law window listing standard commands AND the player's
//      personal phrase from leg 2a.
//   5. DUCKING (Audio Priority Law) — with the stub recognizer holding
//      a listening session open, the battle probe's duck factor reads
//      the pencil 0.25; after the session ends it reads 1 again. (The
//      factor is the engine value sound.ts and the intro music fold
//      into their gains; the transitions are asserted on it directly.)
//   6. ZERO JS exceptions across the whole drive.
//
// Run: cd site && FLOW_BIND_IP=127.0.0.85 bun flow-check/voice-commands-check.mjs
// Exit code 0 = every leg passed.
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-voice-commands/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4753);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-voice-commands";
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();
const W = 390, H = 844;

const results = [];
let failures = 0;
function leg(name, ok, detail = "") {
  results.push({ name, ok, detail });
  if (!ok) failures += 1;
  console.log(`[voice-cmds] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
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

// ---------- boot: build + serve + TLS front (house pattern) ----------
await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[voice-cmds] building the current tree (vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[voice-cmds] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: process.env.FLOW_BIND_IP || "127.0.0.85" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(2500);
let health = null;
try { health = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
leg("health: serverBuild is the branch HEAD", health?.serverBuild === HEAD, `serverBuild=${health?.serverBuild} HEAD=${HEAD}`);
if (health?.serverBuild !== HEAD) {
  console.error("[voice-cmds] refusing to trust any later leg against a stale build");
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
    console.log("[voice-cmds][diag] panel:", JSON.stringify(diag));
  }
}

// ===========================================================================
// LEG 1 — THE GATE: Skip on the comms lesson is refused, with the note
// ===========================================================================
{
  await tapTestId("tutorial-skip-lesson");
  await sleep(1100);
  const s = await cardState();
  const note = await textOf("tutorial-voice-gate-note");
  leg("leg1: Skip is refused at the gate — the lesson does not move", !!s && s.lesson === "comms" && s.step === "configure-your-voice", JSON.stringify(s));
  leg("leg1: the card says why, plainly (gate note stands)", note.includes("can't be skipped"), note.slice(0, 80));
  await shot("02-gate-note");
}

// ===========================================================================
// LEG 2 — THE BUILDER (in the tutorial's configuration panel)
// ===========================================================================
{
  // (a) TYPED enrollment: "git em boys" → Charge the line, all squads
  const picked = await tapButtonByText("tutorial-config-panel", "Charge the line");
  leg("leg2a: the action picker takes Charge", picked);
  await tapButtonByText("tutorial-config-panel", "All squads");
  await setInput("cmd-type-phrase", "git em boys");
  await tapPanelControl("cmd-use-typed");
  await sleep(500);
  const heard = await textOf("cmd-heard-phrase");
  leg("leg2a: the heard phrase shows back before saving", heard.includes("git em boys"), heard);
  await tapPanelControl("cmd-save");
  await sleep(600);
  const entries = await textOf("cmd-entries");
  leg("leg2a: the typed phrase is enrolled in the book", entries.includes("git em boys"), entries.slice(0, 90));
  await shot("03-enrolled-typed");

  // (b) VOICE enrollment (STUBBED recognizer): "hold the line boys" → Hold
  await setStub({ transcript: "hold the line boys", delayMs: 500 });
  await tapButtonByText("tutorial-config-panel", "Hold position");
  await tapPanelControl("cmd-record");
  await sleep(1400);
  const heard2 = await textOf("cmd-heard-phrase");
  leg("leg2b: the stub recognizer's phrase shows back (voice door)", heard2.includes("hold the line boys"), heard2);
  await tapPanelControl("cmd-save");
  await sleep(600);
  const entries2 = await textOf("cmd-entries");
  leg("leg2b: the voice phrase is enrolled too", entries2.includes("hold the line boys") && entries2.includes("git em boys"), entries2.slice(0, 120));
  await shot("04-enrolled-voice");

  // (c) NAME a squad by voice (STUBBED recognizer): MAIN answers to "Dream Squad"
  await setStub({ transcript: "Dream Squad", delayMs: 500 });
  await tapPanelControl("cmd-name-mic-MAIN");
  await sleep(1500);
  const row = await textOf("cmd-name-MAIN");
  leg("leg2c: the spoken name stands on the squad's row as its ear address", row.includes("Dream Squad"), row.slice(0, 110));
  await shot("05-squad-named");

  // (d) TEST-IT: the typed phrase matches as YOUR phrase — the gate opens
  await setInput("cmd-test-type", "git em boys");
  await tapPanelControl("cmd-test-go");
  // The match and the gate-opening are the same commit: the panel
  // unmounts the moment the step advances, so poll for the readout OR
  // the advance — either one is the match landing (the gate has no
  // other trigger: onConfigured fires only on a personal Test-it hit).
  let result = "";
  {
    const t0 = Date.now();
    while (Date.now() - t0 < 3000) {
      result = await textOf("cmd-test-result");
      if (result.includes("YOUR phrase")) break;
      const st = await cardState();
      if (st && st.step === "your-first-order") break;
      await sleep(150);
    }
  }
  leg("leg2d: Test-it hears the enrolled phrase as the player's own", result.includes("YOUR phrase") || (await cardState())?.step === "your-first-order", result.slice(0, 110));
  let s = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 10000) {
    s = await cardState();
    if (s && s.step === "your-first-order") break;
    await sleep(500);
  }
  leg("leg2d: the gate opens — the card advances to the live exercise", !!s && s.step === "your-first-order", JSON.stringify(s));
  await shot("06-gate-open");
}

// ===========================================================================
// LEG 3 — THE EXERCISE: one typed order through comms, receipt in the log
// ===========================================================================
{
  // page to the your-move action page (no Continue there)
  for (let i = 0; i < 6; i++) {
    const s = await cardState();
    if (s && Number(s.page) >= Number(s.pages)) break;
    await tapTestId("tutorial-continue");
    await sleep(450);
  }
  const typed = await setInput("voice-input", "Squad 1 hold");
  leg("leg3: the typed order goes into the real comms input", typed === true);
  await tapTestId("voice-send");
  let advanced = null;
  const t1 = Date.now();
  while (Date.now() - t1 < 12000) {
    const st = await cardState();
    if (st && st.lesson !== "comms") { advanced = st; break; }
    await sleep(600);
  }
  leg("leg3: the exercise order completes the comms lesson", !!advanced, JSON.stringify(advanced));
  const ui = await probe(`p.ui()`);
  const holdEntry = (ui?.orderLog || []).find((e) => e.kind === "order" && e.verdict === "accepted");
  leg("leg3: the order log carries the accepted kind-'order' entry", !!holdEntry, JSON.stringify((ui?.orderLog || []).slice(0, 2)));
  await shot("07-exercise-done");
}

// ===========================================================================
// LEG 4 — "commands" opens the Commands window: standard + personal
// ===========================================================================
{
  await setInput("voice-input", "commands");
  await tapTestId("voice-send");
  let wins = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 9000) {
    wins = await probe(`p.windows().windows.map(w => w.kind)`);
    if (Array.isArray(wins) && wins.includes("commands")) break;
    await sleep(400);
  }
  leg("leg4: typed 'commands' opens the Commands window", Array.isArray(wins) && wins.includes("commands"), JSON.stringify(wins));
  const winText = await evaluate(page, `(() => document.querySelector('[data-kind="commands"]')?.textContent || '')()`).catch(() => "");
  leg("leg4: the window lists standard commands AND the player's own phrase", /return fire/i.test(winText) && winText.includes("git em boys"), winText.slice(0, 300));
  await shot("08-commands-window");
  const closeBtn = await evaluate(page, `(() => { const el = document.querySelector('[data-kind="commands"] [data-testid^="window-close-"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (closeBtn) { await T(closeBtn.x, closeBtn.y); await sleep(600); }
}

// ===========================================================================
// LEG 5 — DUCKING: the factor drops while the (stub) mic listens, restores
// ===========================================================================
{
  const before = await probe(`p.duck()`);
  leg("leg5: at rest the mix stands full (factor 1)", before === 1, `factor=${before}`);
  await setStub({ transcript: "Squad 1 hold", delayMs: 5000 });
  await tapTestId("voice-mic");
  let ducked = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 4000) {
    ducked = await probe(`p.duck()`);
    if (ducked === 0.25) break;
    await sleep(250);
  }
  leg("leg5: while the mic listens, the mix ducks to the pencil 0.25", ducked === 0.25, `factor=${ducked}`);
  let restored = null;
  const t1 = Date.now();
  while (Date.now() - t1 < 12000) {
    restored = await probe(`p.duck()`);
    if (restored === 1) break;
    await sleep(400);
  }
  leg("leg5: when the session ends, the mix restores (factor 1)", restored === 1, `factor=${restored}`);
}

leg("leg6: zero JS exceptions across the drive", exceptions.length === 0, exceptions.slice(0, 3).join(" || "));

console.log(`\n[voice-cmds] ${results.filter((r) => r.ok).length}/${results.length} legs passed`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(failures === 0 ? 0 : 1);
