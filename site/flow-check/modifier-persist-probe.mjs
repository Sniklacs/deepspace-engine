// ============================================================================
// MODIFIER FINISHER DRIVE — the modifier bench, driven (Nov 21 2026).
//
// Cloned from ship-loadout-drive.mjs (its road in: sign up → found →
// settle) with the vehicle legs replaced by the MODIFIER legs, at
// 720x1640, DPR 2.6, Hans's dials at 0.3, against the locally built
// tree of THIS worktree (branch modifiers). The seed is said out
// loud: THREE loose modifier parts placed in the colony's hold —
// Deep Racks (mod-deep-racks), Overdrive Governor (mod-overdrive),
// Chaff Choir (mod-chaff-choir) — exactly the ledger shape
// grantModifierPart mints. Nothing else is seeded; every fit is
// driven through the real bench UI and verified on the save.
//
//   S   seam-seed the three parts into the hold
//   M1  Loadout → the bench stands; cargo lists all three parts
//   M2  baseline: the buggy's rack reads 0 / 8 items aboard (desk)
//   M3  fit Deep Racks at the bench → rack reads 0 / 12 on glass
//   M4  swap: unfit, fit Overdrive Governor → rack back to 0 / 8,
//       the bench row carries the new line
//   M5  fit Chaff Choir (SCRAMBLER) on the command hull — fitted on
//       glass + save. The lock-attempt leg itself is NOT REACHED:
//       no enemy system holds a lock on the player anywhere in v1
//       (checkpoint §0), so there is no glass path; the judge is
//       proven by the unit pins (acquire refuses, a standing lock
//       breaks 'scrambled', the control holds).
//   M6  unfit the buggy → the part returns to cargo
//   M7  reload → the Chaff Choir fit persisted (glass + save)
//
// Run: cd site && FLOW_BIND_IP=127.0.0.161 FLOW_CDP_PORT=9791 \
//   NO_PROXY=127.0.0.1,127.0.0.161,localhost bun flow-check/modifier-drive.mjs
// Own rig: bind 127.0.0.161, serve 4761, CDP 9791, own profile;
// only this script's own PIDs are killed. Shots: shots-modifier/.
// ============================================================================
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-modifier-persist/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4761);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-modifier-persist";
const W = 720, H = 1640;

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(6)} ${id.padEnd(6)} ${name}${note ? " — " + note : ""}`);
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
// COVERED-AWARE probes (adjutant-founding-drive's discipline,
// adopted after runs 1–5 graded DOM presence on stacked pages):
// an element counts only with a real rect, and a tap is refused
// when another element owns the point — elementFromPoint is the
// aim audit, every time.
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  const covered = !(top === el || el.contains(top));
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, covered, text: (el.textContent || '').trim().slice(0, 200) };
})()`);
const hitScrolled = async (id) => {
  await evaluate(page, `(() => { const b = document.querySelector('[data-testid="${id}"]'); if (b) b.scrollIntoView({ block: 'center', inline: 'center' }); })()`).catch(() => {});
  await sleep(450);
  return byTestId(id);
};
const tapTestId = async (id) => { const el = await hitScrolled(id); if (!el || el.covered) return false; await tap(page, el.x, el.y).catch(() => {}); return true; };
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(800);
  }
  console.log(`[buggy] waitFor TIMEOUT: ${label}`);
  return null;
}
const testIdPresent = async (id) => !!(await evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false));
const waitTestId = async (id, ms = 90000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await testIdPresent(id)) return true;
    await sleep(2000);
  }
  return false;
};
const testIdText = async (id) => (await evaluate(page, `document.querySelector('[data-testid="${id}"]')?.textContent ?? ""`).catch(() => "")) ?? "";
const VK = { KeyW: 87, KeyS: 83, KeyR: 82, KeyF: 70, Space: 32, ArrowLeft: 37, ArrowRight: 39 };
const KEYNAME = { Space: " ", KeyW: "w", KeyS: "s", KeyR: "r", KeyF: "f", ArrowLeft: "ArrowLeft", ArrowRight: "ArrowRight" };
const keyDown = (code) => page.send("Input.dispatchKeyEvent", { type: "keyDown", key: KEYNAME[code] ?? code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyUp = (code) => page.send("Input.dispatchKeyEvent", { type: "keyUp", key: KEYNAME[code] ?? code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyHold = async (code, ms) => { await keyDown(code); await sleep(ms); await keyUp(code); };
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
const walkHome = async (maxCycles = 44) => {
  let lastDist = null;
  let stalls = 0;
  for (let i = 0; i < maxCycles; i++) {
    if (!(await testIdPresent("home-ground-page"))) return true;
    const gateText = await evaluate(page, `document.querySelector('[data-testid="ground-door-gate"]')?.textContent ?? ""`).catch(() => "");
    const m = /([0-9]+(?:\.[0-9]+)?)\s*m/.exec(gateText ?? "");
    const dist = m ? Number(m[1]) : null;
    if (dist !== null && lastDist !== null) {
      if (dist >= lastDist - 0.5) stalls += 1; else stalls = 0;
    }
    if (dist !== null) lastDist = dist;
    if (stalls >= 2) { await keyHold("ArrowLeft", 1100); stalls = 0; lastDist = null; continue; }
    await keyHold("KeyW", 900);
    await sleep(350);
  }
  return !(await testIdPresent("home-ground-page"));
};
const openHomeGround = async () => {
  if (await testIdPresent("home-ground-page")) return { ok: true, method: "already-open" };
  const door = (await byTestId("cradle-home-ground-door").catch(() => null)) || (await byTestId("cradle-home-ground-door-fallback").catch(() => null));
  if (!door) return { ok: false, method: "no-door" };
  if (!door.covered) await tap(page, door.x, door.y).catch(() => {});
  if (await waitTestId("home-ground-page", 25000)) return { ok: true, method: "tap" };
  await evaluate(page, `document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]')?.click()`).catch(() => {});
  if (await waitTestId("home-ground-page", 60000)) return { ok: true, method: "dom-click (tap did not take)" };
  return { ok: false, method: "neither" };
};
const shotHash = async (name) => {
  const path = `${SHOTS}/${name}.png`;
  await screenshot(page, path);
  const buf = await readFile(path);
  return createHash("sha256").update(buf).digest("hex").slice(0, 16);
};

const coverInfo = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return top ? (top.getAttribute && (top.getAttribute('data-testid') || top.className || top.tagName)) : null;
})()`).catch(() => null);
const tapSmart = async (id) => {
  const el = await hitScrolled(id);
  if (!el) return false;
  if (!el.covered) { await tap(page, el.x, el.y).catch(() => {}); return true; }
  const pts = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="${id}"]');
    if (!el) return [];
    const r = el.getBoundingClientRect();
    const out = [];
    for (const fx of [0.15, 0.3, 0.7, 0.85]) for (const fy of [0.3, 0.7]) {
      const x = r.x + r.width * fx, y = r.y + r.height * fy;
      const top = document.elementFromPoint(x, y);
      if (top === el || el.contains(top)) out.push({ x, y });
    }
    return out;
  })()`).catch(() => []);
  if (pts && pts.length) { await tap(page, pts[0].x, pts[0].y).catch(() => {}); return true; }
  return false;
};

const walkHomeFacingAway = async () => {
  let closed = !(await testIdPresent("home-ground-page"));
  if (closed) return true;
  await keyHold("KeyS", 2600);
  for (let i = 0; i < 8 && !closed; i++) {
    closed = !(await testIdPresent("home-ground-page"));
    if (!closed) { await keyHold("KeyS", 800); await sleep(300); }
  }
  if (!closed) closed = await walkHome();
  return closed;
};
const chorusStanding = async () => {
  const t = await testIdText("ground-fight-hud");
  const m = /standing:\s*(\d+)/.exec(t);
  return m ? Number(m[1]) : null;
};

// ---------- boot (house pattern; this crew's ports only) ----------
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({
  password_manager: { enabled: false },
  profile: { password_manager_leak_detection: false },
  credentials_enable_service: false,
  autofill: { enabled: false },
}));
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[buggy] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[buggy] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => {
      const s = connect(443, process.env.FLOW_BIND_IP || "127.0.0.1");
      s.once("connect", () => { s.destroy(); resolve(true); });
      s.once("error", () => resolve(false));
    });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[buggy] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[buggy] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: W, height: H, dpr: 2.6 });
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

// ---------- save seam ----------
const ACCOUNT = "ModifierCrew441618";
const ACCOUNT_ID = ACCOUNT.toLowerCase();
const savePath = `${SITE_DIR}data/saves/${ACCOUNT_ID}.json`;
const readSave = async () => JSON.parse(await readFile(savePath, "utf-8"));
const activeState = (saves) => saves.games[saves.activeGameId];
const seedSave = async (mutate) => {
  const saves = await readSave();
  const st = activeState(saves);
  if (!st) throw new Error("no active game in the save to seed");
  mutate(st);
  await writeFile(savePath, JSON.stringify(saves, null, 2));
  await page.send("Page.reload", {});
  await sleep(6000);
};


// THE USED DEVICE RECORD — Hans's dials WAY DOWN (0.3), set before
// any page script runs, on every navigation (the artfix pattern).
const USED_DEVICE = {
  lang: "en", chosen: true,
  hudScale: 0.3, hudText: 0.3, stickOpacity: 0.5, stickSize: 1.1,
  stickHome: { x: 0.78, y: 0.62 }, railHome: { x: 0.9, y: 0.97 },
  rotSens: 1, autoFire: false, autoRun: false, prologueAutoplay: true,
};
await page.send("Page.addScriptToEvaluateOnNewDocument", {
  source: `try { localStorage.setItem("dse.device.v1", ${JSON.stringify(JSON.stringify(USED_DEVICE))}); } catch (e) {}`,
}).catch(() => {});

// ---------- Journey 0 — the standard test player's road in ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
const leaveStandingBattle = async () => {
  let sceneGone = false;
  for (let i = 0; i < 10 && !sceneGone; i++) {
    const closeBtn = await hitScrolled("battle-scene-close").catch(() => null);
    if (!closeBtn) { sceneGone = true; break; }
    if (!closeBtn.covered) await tap(page, closeBtn.x, closeBtn.y);
    await sleep(1200);
    const still = await byTestId("battle-scene-close").catch(() => null);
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
const hasBottomNav = () => evaluate(page, `!!document.querySelector('[data-testid="bottom-nav"]')`).catch(() => false);
// ---------- PERSISTENCE PROBE — fresh profile, log in, read the bench ----------
// The account ModifierCrew441618 was founded and fitted by
// modifier-drive.mjs (M5: Chaff Choir on the command hull). This
// probe proves the fit persisted across a FULL browser restart by
// logging in fresh and reading the bench on glass — then reloads
// with diagnostics to chase the M7 re-stand failure.
/** A returning log-in on a fresh device profile gets the prologue
 *  at the door (Hans's every-login rule) — it plays OVER the shell
 *  and the bench can't be reached through it (probe run 2's P2).
 *  Skip it by its own door, the way a player does. */
const skipPrologue = async () => {
  // Run 3's race: the film declares itself a beat AFTER the shell
  // stands — a check that polls too early reads "not playing" and
  // walks away, and the film then starts over the shell. Poll for
  // it to appear (up to ~24s); only then skip, by DOM click (the
  // overlay eats coordinate taps; the nav helpers in this harness
  // family use .click() the same way), and verify the text clears.
  let seen = false;
  for (let i = 0; i < 16; i++) {
    const t = await bodyText().catch(() => "");
    if (/prologue is playing/i.test(t || "")) { seen = true; break; }
    await sleep(1500);
  }
  if (!seen) return true;
  for (let i = 0; i < 10; i++) {
    await evaluate(page, `(() => {
      const bs = [...document.querySelectorAll('button')].filter(x => x.offsetParent && /skip to the cradle|skip intro/i.test(x.textContent || ''));
      if (bs.length) bs[0].click();
      return bs.length;
    })()`).catch(() => {});
    await sleep(1800);
    const t = await bodyText().catch(() => "");
    if (!/prologue is playing/i.test(t || "")) return true;
  }
  return false;
};
const openLoadout = async () => {
  if (await testIdPresent("modifier-bench")) return true;
  await evaluate(page, `(() => { const b = document.getElementById('nav-tab-loadout'); if (b) b.click(); })()`).catch(() => {});
  if (await waitTestId("modifier-bench", 20000)) return true;
  const btn = await findBtn("Loadout", true).catch(() => null);
  if (btn) { await tap(page, btn.x, btn.y).catch(() => {}); }
  return waitTestId("modifier-bench", 30000);
};
const surfaceDump = async (tag) => {
  const t = (await bodyText().catch(() => "")).replace(/\s+/g, " ").slice(0, 260);
  console.log(`[persist] surface @${tag}: "${t}"`);
  try { await screenshot(page, `${SHOTS}/surface-${tag}.png`); } catch {}
};

await step("P1", "log in fresh to the fitted account", async () => {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  if (!(await waitReady(180000))) { await surfaceDump("login-never-ready"); return fail("the landing/auth surface never stood"); }
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
    t = await bodyText();
  }
  // The auth card opens in Sign Up mode — flip to Log In (the field
  // log's known trap) and sign in as the existing colony.
  const loginTab = await findBtn("Log In", true).catch(() => null) || await findBtn(/Log In/i).catch(() => null);
  if (loginTab) { await tap(page, loginTab.x, loginTab.y); await sleep(1200); }
  let stuck = false;
  for (let attempt = 0; attempt < 6 && !stuck; attempt++) {
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Fl0w!CrewPass");
    await sleep(1200);
    stuck = await evaluate(page, `(() => { const name = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const pw = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!name && name.value === ${JSON.stringify(ACCOUNT)} && !!pw && pw.value.length >= 4; })()`).catch(() => false);
  }
  if (!stuck) { await surfaceDump("login-inputs"); return fail("the log-in inputs never stuck"); }
  let gone = false;
  for (let attempt = 0; attempt < 4 && !gone; attempt++) {
    // The tab AND the submit both read "Log In" (auth.tabLogin /
    // auth.submitLogin) — findBtn takes the first in DOM order,
    // which is the TAB (run 1 of this probe tapped the tab four
    // times and never submitted: probe defect). The submit is the
    // "Log In" button inside the form.
    const b = await evaluate(page, `(() => {
      const bs = [...document.querySelectorAll('button')].filter(x => x.offsetParent && x.textContent.trim() === 'Log In');
      const el = bs.find(x => x.closest('form')) || bs[bs.length - 1];
      if (!el) return null;
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: el.textContent.trim(), disabled: !!el.disabled };
    })()`).catch(() => null);
    if (b) await tap(page, b.x, b.y);
    const t0 = Date.now();
    while (Date.now() - t0 < 25000 && !gone) {
      const tt = await bodyText().catch(() => "");
      if (!/Create an account/i.test(tt || "") && !/password/i.test((tt || "").slice(0, 400))) gone = true;
      else await sleep(1000);
    }
  }
  if (!(await waitFor(() => hasBottomNav(), 90000, "shell after login"))) { await surfaceDump("login-no-shell"); return fail("the shell never stood after log-in"); }
  await skipPrologue();
  await leaveStandingBattle();
  await enterColonyTab();
  return pass("fresh profile, real log-in form, shell stood; prologue skipped by its own door; battle left");
});

await step("P2", "the bench on glass: Chaff Choir still fitted on the command hull", async () => {
  if (!(await skipPrologue())) { await surfaceDump("prologue-stuck"); return fail("the prologue would not skip by its own door — the bench is unreachable behind it in this session"); }
  if (!(await openLoadout())) { await surfaceDump("no-bench"); return fail("the bench never stood after log-in"); }
  const fitted = await waitFor(async () => ((await testIdPresent("modifier-unfit-ship-command")) ? true : null), 20000, "scrambler fit on glass");
  if (!fitted) { await surfaceDump("bench-bare"); return fail("the command hull reads bare in a fresh session — the fit did NOT persist"); }
  const row = await testIdText("modifier-host-ship-command");
  if (!/Chaff Choir/.test(row)) return fail(`the hull row does not name the part: "${row.slice(0, 120)}"`);
  try { await screenshot(page, `${SHOTS}/01-persisted-fresh-login.png`); } catch {}
  return pass("fresh browser, fresh log-in: the hull still carries Chaff Choir — fitted state persisted across a full restart");
});

await step("P3", "reload in this session: does the shell re-stand? (M7 diagnosis)", async () => {
  await page.send("Page.reload", {});
  const t0 = Date.now();
  let stood = false;
  while (Date.now() - t0 < 150000 && !stood) {
    if ((await hasBottomNav().catch(() => false)) && (await inGame().catch(() => null))) stood = true;
    else await sleep(3000);
  }
  if (!stood) {
    await surfaceDump("reload-150s");
    const ready = await waitReady(10000);
    return fail(`after reload the shell did not re-stand within 150s (waitReady=${ready}) — surface dumped to shots`);
  }
  await skipPrologue();
  await leaveStandingBattle();
  await enterColonyTab();
  if (!(await openLoadout())) return fail("the bench never re-stood after the reload");
  const fitted = await waitFor(async () => ((await testIdPresent("modifier-unfit-ship-command")) ? true : null), 20000, "scrambler fit after reload");
  if (!fitted) return fail("the hull reads bare after the in-session reload");
  try { await screenshot(page, `${SHOTS}/02-persisted-after-reload.png`); } catch {}
  return pass("the shell re-stood after reload and the fit still reads on the bench");
});

console.log("\n===== MODIFIER PERSISTENCE PROBE =====");
for (const r of results) console.log(`${r.status.padEnd(11)} ${r.id.padEnd(6)} ${r.name}${r.note ? " — " + r.note : ""}`);
console.log(`exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 6)) console.log(`  EXC ${e}`);
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`RESULT: ${results.length - fails}/${results.length} legs pass · ${fails} fail`);
process.exit(fails ? 1 : 0);
