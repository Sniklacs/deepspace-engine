// ============================================================================
// THE FOUNDING WAIT — GLASS PROOF (Nov 22 2026, founding-fix crew).
// One leg per invocation:  bun flow-check/founding-fix-drive.mjs <leg>
//   normal       unthrottled founding end-to-end; "Taking a while" must
//                NEVER stand on a healthy chain; exactly one colony.
//   slow         the createGameFn POST is held at the wire ~25 s (Fetch
//                pause): the slow state stands at the threshold, a
//                check during the hold truthfully finds no colony, the
//                released answer lands the player — one colony.
//   unreachable  the create POST is failed at the wire: the unreachable
//                line stands fast, a check finds no colony, the
//                proven-safe retry (same founding key) founds — one
//                colony, one key on the server's book.
//   doubletap    mash Found + check during a held create: one arc, one
//                colony.
//   exit         during a held create, leave by "Back to sign in", then
//                sign back in: the landed founding is found — the
//                player walks in; one colony.
// House pattern: local dist build + serve-dist + TLS front on the
// draconians host (see adjutant-founding-drive.mjs). Viewport 720x1640
// per the crew brief. 0 page exceptions is a hard requirement.
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readdir, readFile } from "node:fs/promises";
import { connect } from "node:net";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

const LEG = process.argv[2];
if (!["normal", "slow", "unreachable", "doubletap", "exit"].includes(LEG)) {
  console.error("usage: founding-fix-drive.mjs <normal|slow|unreachable|doubletap|exit>");
  process.exit(2);
}
const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL(`./shots-founding-fix-${LEG}/`, import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4725);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = `/home/hatch/workspace/.flow-profile-founding-fix-${LEG}`;
const W = 720, H = 1640;
const TS = String(Date.now()).slice(-6);
const ACCOUNT = `Fnd${LEG.slice(0, 3)}${TS}`;
const PASSWORD = "Fnd!CrewPass1";
const COLONY = `${LEG[0].toUpperCase() + LEG.slice(1)} Cradle ${TS}`;

const exceptions = [];
const results = [];
let page = null;
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[founding-fix:${LEG}] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
const T = async (x, y) => { try { await libTap(page, x, y); } catch { await sleep(1200); await libTap(page, x, y); } };
let shotIdx = 0;
async function shot(name) {
  shotIdx += 1;
  const p = `${SHOTS}/${String(shotIdx).padStart(2, "0")}-${name}.png`;
  try { await screenshot(page, p); } catch {}
  return p;
}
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
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  el.scrollIntoView({ block: 'center', inline: 'center' });
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: (el.textContent || '').trim().slice(0, 300) };
})()`);
// A button the probe can see but a card covers is NOT tappable — the
// tap lands on the card. This returns the button only with its cover
// state, judged by the top element at its center.
const btnUncovered = (re, exact = false) => evaluate(page, `(() => {
  const re = ${exact ? JSON.stringify(String(re)) : re}; const exact = ${exact ? "true" : "false"};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (exact ? x.textContent.trim() === re : re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  const covered = !(top === b || b.contains(top));
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, covered, disabled: !!b.disabled, text: b.textContent.trim().slice(0, 60) };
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
const hasBottomNav = () => evaluate(page, `!!document.querySelector('[data-testid="bottom-nav"]')`).catch(() => false);
const pastFounding = () => evaluate(page, `(() => !!document.querySelector('[data-testid="bottom-nav"]') || !!document.querySelector('[data-testid="founding-window-line"]') || /Choose your ground/i.test(document.body.innerText || ''))()`).catch(() => false);
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(700);
  }
  console.log(`[founding-fix:${LEG}] waitFor TIMEOUT: ${label}`);
  return null;
}

// ---------- the save-file floor: exactly one colony, keys on the book ----------
async function saveFloor() {
  const dir = `${SITE_DIR}data/saves`;
  let files = [];
  try { files = await readdir(dir); } catch { return { found: false, why: "no saves dir" }; }
  for (const f of files) {
    if (!f.endsWith(".json")) continue;
    let j = null;
    try { j = JSON.parse(await readFile(`${dir}/${f}`, "utf8")); } catch { continue; }
    const games = Object.values(j.games || {});
    if (games.some((g) => g && g.playerName === COLONY)) {
      return {
        found: true,
        file: f,
        gameCount: games.length,
        keyCount: Object.keys(j.foundingKeys || {}).length,
        keyTargets: Object.values(j.foundingKeys || {}),
        gameIds: Object.keys(j.games || {}),
      };
    }
  }
  return { found: false, why: "colony not in any save file" };
}

// ---------- boot ----------
await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9811}/tcp`], { stdio: "ignore" }); } catch {}
await sleep(800);
// Never steal another crew's TLS front: if 443 already answers, stop.
const port443Busy = await new Promise((resolve) => { const s = connect(443, "127.0.0.1"); s.once("connect", () => { s.destroy(); resolve(true); }); s.once("error", () => resolve(false)); });
if (port443Busy) { console.error("[founding-fix] port 443 already answers — another crew's TLS front is up; refusing to disturb it"); process.exit(3); }
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[founding-fix] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[founding-fix] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
let frontUp = false;
for (let i = 0; i < 30 && !frontUp; i++) {
  frontUp = await new Promise((resolve) => { const s = connect(443, "127.0.0.1"); s.once("connect", () => { s.destroy(); resolve(true); }); s.once("error", () => resolve(false)); });
  if (!frontUp) await sleep(500);
}
if (!frontUp) { console.error("[founding-fix] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: W, height: H, dpr: 1 });
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    const text = (d.exception?.description || d.text || "exception").slice(0, 200);
    exceptions.push(text);
    console.log(`[founding-fix:${LEG}] LIVE-EXC: ${text}`);
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    exceptions.push(`NATIVE DIALOG (${msg.params.type})`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});

// ---------- wire control: hold / fail the founding POST ----------
// The founding call is the only server-fn POST whose body carries a
// foundingKey — a clean discriminator. Everything else flows through.
let heldCreateId = null;
let createSeen = 0;
const wireMode = LEG === "normal" ? "off" : "on";
if (wireMode === "on") {
  browser.on((msg) => {
    if (msg.sessionId !== page.sessionId) return;
    if (msg.method !== "Fetch.requestPaused") return;
    const { requestId, request } = msg.params;
    const isCreate = request.method === "POST" && (request.postData || "").includes("foundingKey");
    if (!isCreate) { page.send("Fetch.continueRequest", { requestId }).catch(() => {}); return; }
    createSeen += 1;
    if (LEG === "unreachable" && createSeen === 1) {
      page.send("Fetch.failRequest", { requestId, errorReason: "Aborted" }).catch(() => {});
      console.log("[founding-fix] founding POST failed at the wire");
    } else {
      heldCreateId = requestId;
      console.log("[founding-fix] founding POST held at the wire");
    }
  });
  await page.send("Fetch.enable", { patterns: [{ urlPattern: "*", requestStage: "Request" }] });
}
const releaseCreate = async () => {
  if (heldCreateId) {
    const id = heldCreateId; heldCreateId = null;
    await page.send("Fetch.continueRequest", { requestId: id }).catch(() => {});
    console.log("[founding-fix] founding POST released");
  }
};

// ---------- signup ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const authUp = await waitFor(async () => {
  const t = await bodyText().catch(() => "");
  return /Create an account|Create Account|Log In/i.test(t) ? t : null;
}, 60000, "auth surface");
check("auth-surface", !!authUp);
let stuck = false;
for (let attempt = 0; attempt < 6 && !stuck; attempt++) {
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
  await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PASSWORD);
  await sleep(900);
  stuck = await evaluate(page, `(() => { const n = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const p = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!n && n.value === ${JSON.stringify(ACCOUNT)} && !!p && p.value.length >= 4; })()`).catch(() => false);
}
check("signup-inputs-stick", stuck);
// Clear the road to the form: a first-run card (the language picker)
// stands over the auth surface on a fresh profile, and its text never
// reaches body.innerText — judge by COVERAGE, not copy. While the
// Create Account button is covered, tap the standing card's own door
// (Continue / Got it); never tap through a cover.
for (let i = 0; i < 10; i++) {
  const b = await btnUncovered(/Create Account/i).catch(() => null);
  if (b && !b.covered) break;
  const door = await findBtn("Continue", true).catch(() => null) || await findBtn("Got it", true).catch(() => null);
  if (door) await T(door.x, door.y);
  await sleep(1200);
}
const createBtn = await btnUncovered(/Create Account/i).catch(() => null);
check("signup-button", !!createBtn && !createBtn.disabled && !createBtn.covered, createBtn ? `${createBtn.text}${createBtn.covered ? " (COVERED)" : ""}` : "none");
let formGone = false;
for (let attempt = 0; attempt < 4 && !formGone; attempt++) {
  const b = attempt === 0 ? createBtn : await btnUncovered(/Create Account/i).catch(() => null);
  if (b && !b.covered) await T(b.x, b.y);
  const t0 = Date.now();
  while (Date.now() - t0 < 25000 && !formGone) {
    const t = await bodyText().catch(() => "");
    if (!/Create an account/i.test(t || "")) formGone = true;
    else await sleep(1000);
  }
}
check("signup-submitted", formGone);

// ---------- server select (in-play StarMap claim) ----------
const planetPoints = () => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__planets);
  if (!c) return null;
  const r = c.getBoundingClientRect();
  const dpr = c.width / r.width;
  return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr, r: p.r / dpr }));
})()`);
const claimPresent = () => evaluate(page, `(() => [...document.querySelectorAll('button')].some(b => /Claim Colony Here/i.test(b.textContent || '')))()`).catch(() => false);
const starMapUp = await waitFor(async () => (await planetPoints().catch(() => null))?.length ? true : null, 45000, "in-play star map");
check("server-select-map", !!starMapUp);
if (starMapUp) {
  const stablePick = async () => {
    let prev = null;
    for (let i = 0; i < 20; i++) {
      const pts = await planetPoints().catch(() => null);
      const cur = pts && pts.length ? (pts.find((p) => /dracon/i.test(p.id)) || pts[0]) : null;
      if (cur && prev && Math.hypot(cur.x - prev.x, cur.y - prev.y) < 6) return cur;
      if (cur) prev = cur;
      await sleep(600);
    }
    return prev;
  };
  let picked = false;
  for (let attempt = 0; attempt < 5 && !picked; attempt++) {
    const pick = await stablePick();
    if (!pick) { await sleep(1200); continue; }
    await T(pick.x, pick.y);
    let present = false;
    for (let i = 0; i < 10 && !present; i++) { await sleep(500); present = await claimPresent(); }
    if (!present) continue;
    const sheetBtn = await findBtn(/Claim Colony Here/i).catch(() => null);
    if (sheetBtn) { await T(sheetBtn.x, sheetBtn.y); picked = true; }
  }
  check("server-selected", picked);
}

// ---------- founding screen ----------
const foundingUp = await waitFor(async () => {
  const t = await bodyText().catch(() => "");
  return /Choose Your Legend|FOUNDING A COLONY/i.test(t) ? t : null;
}, 60000, "founding screen");
check("founding-screen", !!foundingUp);
for (let i = 0; i < 6; i++) {
  const got = await findBtn("Got it", true).catch(() => null);
  if (!got) break;
  await T(got.x, got.y);
  await sleep(900);
}
const exitBtn0 = await byTestId("races-back");
check("exit-stands-before-founding", !!exitBtn0, exitBtn0?.text || "none");
const race = await findBtn(/draconian/i).catch(() => null);
if (race) { await T(race.x, race.y); await sleep(800); }
await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, COLONY);
await sleep(500);
const foundBtn = await findBtn("Found The Cradle", true).catch(() => null) || await findBtn(/Found The Cradle|Begin/i).catch(() => null);
check("founding-button", !!foundBtn && !foundBtn.disabled, foundBtn?.text || "none");

const waitPanel = () => byTestId("founding-wait");
const tapFound = async () => { const b = await findBtn("Found The Cradle", true).catch(() => null); if (b) await T(b.x, b.y); return !!b; };

// ============================== LEGS ==============================
if (LEG === "normal") {
  let sawSlow = false;
  const t0 = Date.now();
  await tapFound();
  while (Date.now() - t0 < 60000) {
    const p = await waitPanel().catch(() => null);
    if (p && /Taking a while/.test(p.text)) { sawSlow = true; break; }
    if (await pastFounding()) break;
    await sleep(400);
  }
  check("no-slow-flash-on-healthy-chain", !sawSlow);
  const landed = await waitFor(() => pastFounding(), 60000, "shell/placement after founding");
  check("founded-lands", !!landed);
  await sleep(2500);
  const floor = await saveFloor();
  check("exactly-one-colony", floor.found && floor.gameCount === 1, JSON.stringify(floor));
  check("founding-key-recorded", floor.found && floor.keyCount === 1, JSON.stringify(floor.keyTargets || []));
}

if (LEG === "slow") {
  const t0 = Date.now();
  await tapFound();
  const panel = await waitFor(async () => {
    const p = await waitPanel().catch(() => null);
    return p && /Taking a while/.test(p.text) ? p : null;
  }, 30000, "slow state stands");
  const elapsed = Date.now() - t0;
  check("slow-state-stands", !!panel, panel ? `at ~${Math.round(elapsed / 1000)}s` : "never stood");
  check("create-was-held", createSeen >= 1, `createSeen=${createSeen}`);
  const exitBtn = await byTestId("races-back");
  check("exit-stands-during-wait", !!exitBtn);
  const checkBtn = await byTestId("founding-check");
  check("check-door-stands", !!checkBtn && checkBtn.h >= 40, checkBtn ? `h=${Math.round(checkBtn.h)}` : "none");
  await shot("slow-state");
  if (checkBtn) await T(checkBtn.x, checkBtn.y);
  const emptyLine = await waitFor(async () => {
    const p = await waitPanel().catch(() => null);
    return p && /No colony stands yet/.test(p.text) ? p : null;
  }, 15000, "check during hold finds no colony");
  check("check-during-hold-truthful", !!emptyLine);
  await releaseCreate();
  const landed = await waitFor(() => pastFounding(), 45000, "lands after release");
  check("lands-after-release", !!landed);
  await sleep(2500);
  const floor = await saveFloor();
  check("exactly-one-colony", floor.found && floor.gameCount === 1, JSON.stringify(floor));
}

if (LEG === "unreachable") {
  const t0 = Date.now();
  await tapFound();
  const panel = await waitFor(async () => {
    const p = await waitPanel().catch(() => null);
    return p && /Taking a while/.test(p.text) && /couldn't reach the server/i.test(p.text) ? p : null;
  }, 20000, "unreachable slow state");
  check("unreachable-line-stands-fast", !!panel, panel ? `at ~${Math.round((Date.now() - t0) / 1000)}s` : "never stood");
  await shot("unreachable-state");
  const checkBtn = await byTestId("founding-check");
  check("check-door-stands", !!checkBtn);
  if (checkBtn) await T(checkBtn.x, checkBtn.y);
  const emptyLine = await waitFor(async () => {
    const p = await waitPanel().catch(() => null);
    return p && /No colony stands yet/.test(p.text) ? p : null;
  }, 15000, "check finds no colony");
  check("check-finds-no-colony", !!emptyLine);
  const retryBtn = await byTestId("founding-retry");
  check("retry-stands-in-proven-safe-state", !!retryBtn && retryBtn.h >= 40, retryBtn ? `h=${Math.round(retryBtn.h)}` : "none");
  await page.send("Fetch.disable").catch(() => {});
  if (retryBtn) await T(retryBtn.x, retryBtn.y);
  const landed = await waitFor(() => pastFounding(), 45000, "lands after retry");
  check("retry-founds", !!landed);
  await sleep(2500);
  const floor = await saveFloor();
  check("exactly-one-colony", floor.found && floor.gameCount === 1, JSON.stringify(floor));
  check("one-key-one-colony", floor.found && floor.keyCount === 1 && floor.keyTargets[0] === floor.gameIds[0], JSON.stringify(floor));
}

if (LEG === "doubletap") {
  await tapFound();
  const panel = await waitFor(async () => {
    const p = await waitPanel().catch(() => null);
    return p && /Taking a while/.test(p.text) ? p : null;
  }, 30000, "slow state stands");
  check("slow-state-stands", !!panel);
  // Mash everything: check, check again mid-check, the (disabled) Found
  // button, check once more. One arc must survive it all.
  const cb1 = await byTestId("founding-check");
  if (cb1) { await T(cb1.x, cb1.y); await sleep(150); await T(cb1.x, cb1.y); }
  const fb = await findBtn("Found The Cradle", true).catch(() => null);
  if (fb) await T(fb.x, fb.y);
  await sleep(2500);
  const cb2 = await byTestId("founding-check");
  if (cb2) await T(cb2.x, cb2.y);
  await sleep(1500);
  check("still-one-arc", !!(await waitPanel().catch(() => null)) || !!(await pastFounding()));
  await releaseCreate();
  const landed = await waitFor(() => pastFounding(), 45000, "lands after release");
  check("lands-after-mash", !!landed);
  await sleep(2500);
  const floor = await saveFloor();
  check("exactly-one-colony", floor.found && floor.gameCount === 1, JSON.stringify(floor));
}

if (LEG === "exit") {
  await tapFound();
  const panel = await waitFor(async () => {
    const p = await waitPanel().catch(() => null);
    return p && /Taking a while/.test(p.text) ? p : null;
  }, 30000, "slow state stands");
  check("slow-state-stands", !!panel);
  const exitBtn = await byTestId("races-back");
  check("exit-stands-during-wait", !!exitBtn);
  if (exitBtn) await T(exitBtn.x, exitBtn.y);
  const authBack = await waitFor(async () => {
    const t = await bodyText().catch(() => "");
    return /Create an account|Log In/i.test(t) && !/Choose Your Legend/i.test(t) ? t : null;
  }, 20000, "back at sign-in");
  check("exit-leaves-to-sign-in", !!authBack);
  await releaseCreate();
  await sleep(3000); // the held founding lands server-side, answer unseen
  // Sign back in: the boot load must find the colony and walk us in.
  let stuckIn = false;
  for (let attempt = 0; attempt < 6 && !stuckIn; attempt++) {
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PASSWORD);
    await sleep(700);
    stuckIn = await evaluate(page, `(() => { const n = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); return !!n && n.value === ${JSON.stringify(ACCOUNT)}; })()`).catch(() => false);
  }
  // The form carries TWO "Log In" buttons: the mode TAB and the SUBMIT
  // below it. Tapping the tab alone leaves the form standing filled —
  // tap the tab if needed, then the LOWEST match (the submit), with
  // retries while the form stands (slow scrypt on a loaded box).
  const loginSubmit = () => evaluate(page, `(() => {
    const bs = [...document.querySelectorAll('button')].filter(x => x.offsetParent && x.textContent.trim() === 'Log In');
    if (!bs.length) return null;
    const b = bs[bs.length - 1];
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim() };
  })()`).catch(() => null);
  const tabBtn = await findBtn("Log In", true).catch(() => null);
  check("login-button", !!tabBtn, tabBtn?.text || "none");
  let walkedIn = null;
  for (let attempt = 0; attempt < 5 && !walkedIn; attempt++) {
    const s = await loginSubmit();
    if (s) await T(s.x, s.y);
    walkedIn = await waitFor(() => pastFounding(), 20000, `walk-in attempt ${attempt + 1}`);
  }
  check("found-at-next-sign-in", !!walkedIn);
  await sleep(2500);
  const floor = await saveFloor();
  check("exactly-one-colony", floor.found && floor.gameCount === 1, JSON.stringify(floor));
}

await shot("final");
check("zero-page-exceptions", exceptions.length === 0, exceptions.slice(0, 2).join(" | "));
const fails = results.filter((r) => !r.ok);
console.log(`[founding-fix:${LEG}] DONE — ${results.length - fails.length}/${results.length} pass; account ${ACCOUNT}; colony "${COLONY}"`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails.length ? 1 : 0);
