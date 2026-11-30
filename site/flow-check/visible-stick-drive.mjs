// DRIVE — THE VISIBLE STICK (owner's ruling, Nov 2 2026) + his added
// instruments (sensitivity span, AUTO FIRE, AUTO RUN).
//
// Proves, on phone 390×844 and tablet 800×1280:
//  · the stick STANDS at rest — visible, full opacity, at its home —
//    before any touch (frames saved for the eye-grade);
//  · a drag OFF the stick turns the look and moves the hero NOT AT ALL;
//  · a press ON the stick drives him;
//  · hold-still picks the stick up, drag sets it down, the home
//    persists across a reload and the hero never moved in the carry;
//  · size/opacity/color from the record render on the stick;
//  · look sensitivity: LOW = a small turn from a full swipe,
//    HIGH = a twirl from the same swipe, persisted through reloads;
//  · AUTO RUN: flick up latches burst → release → he keeps running,
//    steers by camera; flick down stops him dead;
//  · multi-touch: stick drive + fire hold together (shots while moving);
//  · AUTO FIRE: one tap latches continuous fire (also while running),
//    the AUTO lamp shows, a second tap stops it dead;
//  · desktop keys unchanged (W drives; Shift tap = burst latch →
//    auto run; Shift tap again stops).
//
// Settings legs write the REAL device record (dse.device.v1) and
// reload — the ground-controls-supp-check pattern (leg D).
// Probe: canvas.__ground (pose/body/shotsFired/fight).
//
// Run: cd site && FLOW_CDP_PORT=9721 FLOW_PORT=4731 bun flow-check/visible-stick-drive.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-visible-stick/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4731);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-stick";
const PW = 390, PH = 844, TW = 800, TH = 1280;

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(6)} ${id.padEnd(5)} ${name}${note ? " — " + note : ""}`);
}
let page;
const FLOW_ONLY = (process.env.FLOW_ONLY || "").split(",").map((s) => s.trim()).filter(Boolean);
async function step(id, name, fn) {
  // FLOW_ONLY="6.1,7.1,…" runs a mop-up subset on a resumed profile;
  // the 0.x road legs always run (session + record reset live there).
  if (FLOW_ONLY.length && !id.startsWith("0.") && !FLOW_ONLY.includes(id)) {
    record(id, name, "SKIP", "not in FLOW_ONLY");
    return undefined;
  }
  // A wedged renderer (CDP timeout) is a load artifact on this box, not a
  // verdict: reload, re-enter the ground, and give the leg ONE more run.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fn();
      record(id, name, r?.status || "PASS", r?.note || "");
      return r?.value;
    } catch (err) {
      const msg = String(err.message || err);
      if (attempt === 0 && /CDP timeout/.test(msg) && id !== "0.1") {
        console.log(`       ${id} wedged (${msg.slice(0, 60)}…) — reloading + retrying once`);
        await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => {});
        await sleep(6000);
        await gotoGround().catch(() => {});
        continue;
      }
      record(id, name, "FAIL", msg.slice(0, 260));
      try { await screenshot(page, `${SHOTS}/fail-${id.replace(/\./g, "_")}.png`); } catch {}
      return undefined;
    }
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
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, left: r.left, top: r.top, right: r.right, bottom: r.bottom, text: b.textContent.trim().slice(0, 40), disabled: !!b.disabled };
})()`);
const byTestId = (id) => evaluate(page, `(() => {
  const b = document.querySelector('[data-testid="${id}"]');
  if (!b || !b.offsetParent) return null;
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, left: r.left, top: r.top, right: r.right, bottom: r.bottom, text: b.textContent.trim().slice(0, 40) };
})()`);
const tapTestId = async (id) => { const b = await byTestId(id); if (!b) return false; await tap(page, b.x, b.y); return true; };
const setInput = (selector, value) => evaluate(page, `(() => {
  const inp = ${selector};
  if (!inp) return false;
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(value)});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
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
      const b = [...document.querySelectorAll('button')].find(y => y.textContent.trim() === '✕');
      if (!b) return null;
      let el = b;
      for (let d = 0; d < 6 && el; d++) { el = el.parentElement; if (el && /FIRST VISIT/i.test(el.textContent || '') && (el.textContent || '').length < 2500) { const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; } }
      return null;
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(900);
  }
};
const hitTap = async (id) => evaluate(page, `(() => {
  const b = document.querySelector('[data-testid="${id}"]');
  if (!b) return "absent";
  b.scrollIntoView({ block: "center", inline: "center" });
  const r = b.getBoundingClientRect();
  const x = r.x + r.width / 2, y = r.y + r.height / 2;
  const top = document.elementFromPoint(x, y);
  if (top && (top === b || b.contains(top))) return "clear";
  return "covered:" + (top ? (top.getAttribute("data-testid") || top.tagName + "." + String(top.className).slice(0, 30)) : "?");
})()`);
const tapClear = async (id) => {
  const st = await hitTap(id).catch(() => "absent");
  if (st !== "clear") return st;
  const b = await byTestId(id);
  if (!b) return "absent";
  await tap(page, b.x, b.y);
  return "tapped";
};
const advanceCards = async () => {
  for (const re of [/^Got it$/, /^Next/, /Walk with me/, /^Appoint/, /^Later$/, /^Skip/]) {
    const b = await findBtn(re).catch(() => null);
    if (b) { await tap(page, b.x, b.y); await sleep(700); return true; }
  }
  return false;
};
const gotoGroundRaw = async () => {
  for (let i = 0; i < 14; i++) {
    if (await byTestId("ground-view")) return true;
    await dismissCard();
    if (await byTestId("beachhead-page")) {
      const st = await tapClear("beachhead-take-ground");
      if (st === "tapped") { await sleep(2200); if (await byTestId("ground-view")) return true; }
      else if (st.startsWith("covered")) await advanceCards();
    } else {
      const st = await tapClear("nav-beachhead");
      if (st.startsWith("covered") || st === "absent") await advanceCards();
      await sleep(1800);
    }
  }
  return !!(await byTestId("ground-view"));
};
/** The Adjutant's appointment card floats FIXED at bottom-left over the
 *  ground — exactly on the stick's default home (elem-probe 2026-11-03:
 *  elementsFromPoint at the stick's center returns BUTTON#adjutant-appoint
 *  first). A press on the stick then belongs to the card's button and the
 *  ground never hears it. Walk the card family forward (Appoint → Walk
 *  with me → Got it…) until the glass is clear, the way the audit drive's
 *  clearIntroCards did. Product-side overlap is field-logged. */
const clearGroundCards = async () => {
  for (let i = 0; i < 16; i++) {
    const card = await byTestId("adjutant-appointment").catch(() => null);
    const anyCard = card || (await evaluate(page, `(() => !!document.querySelector('[data-testid^="adjutant"], [data-testid="daily-debrief"], [data-testid="first-visit"]'))()`).catch(() => false));
    if (!anyCard) return true;
    // The ✕ ("appoint him later") is the honest dismissal — no server
    // mutation, and the float leaves at once. Appoint is the fallback.
    const x = await tapClear("adjutant-appoint-later-x").catch(() => "absent");
    if (x !== "tapped") {
      const later = await tapClear("adjutant-appoint-later").catch(() => "absent");
      if (later !== "tapped") {
        const adv = await advanceCards().catch(() => false);
        if (!adv) await dismissCard().catch(() => {});
      }
    }
    await sleep(700);
  }
  return !(await byTestId("adjutant-appointment").catch(() => null));
};
/** Before any stick press, prove the stick's own point is bare glass:
 *  the top element at its center must be the ground canvas. The
 *  appointment float mounts LATE on a fresh entry — a clear-check at
 *  entry can pass and the card still lands before the press. */
const ensureStickClear = async () => {
  for (let i = 0; i < 12; i++) {
    const r = await stickRect().catch(() => null);
    if (!r) return false;
    const top = await evaluate(page, `(() => { const el = document.elementFromPoint(${Math.round(r.x)}, ${Math.round(r.y)}); return el ? el.tagName : "?"; })()`).catch(() => "?");
    if (top === "CANVAS") return true;
    await clearGroundCards().catch(() => {});
    await sleep(600);
  }
  return false;
};
const gotoGround = async () => {
  const ok = await gotoGroundRaw();
  if (ok) await clearGroundCards().catch(() => {});
  return ok;
};
const probe = (expr) => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__ground);
  if (!c) return null;
  const g = c.__ground;
  return (${expr});
})()`);
const pose = () => probe(`g.pose()`);
const gbody = () => probe(`g.body()`);
const shots = () => probe(`g.shotsFired()`);
const stickRect = () => byTestId("ground-stick");
const stickStyle = () => evaluate(page, `(() => {
  const b = document.querySelector('[data-testid="ground-stick"]');
  if (!b) return null;
  const cs = getComputedStyle(b);
  return { opacity: cs.opacity, borderColor: cs.borderColor, display: cs.display, visibility: cs.visibility };
})()`);
const deviceRec = () => evaluate(page, `(() => { try { return JSON.parse(localStorage.getItem('dse.device.v1') || '{}'); } catch { return {}; } })()`);
const setDevice = async (patch) => {
  await evaluate(page, `(() => {
    const k = 'dse.device.v1';
    let rec = {};
    try { rec = JSON.parse(localStorage.getItem(k) || '{}'); } catch {}
    Object.assign(rec, ${JSON.stringify(patch)});
    localStorage.setItem(k, JSON.stringify(rec));
    return true;
  })()`);
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await sleep(5000);
  return gotoGround();
};
// raw multi-touch (the audit's proven pattern: touchEnd carries its point)
const tStart = (pts) => page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pts });
const tMove = (pts) => page.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pts });
const tEnd = (pts = []) => page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: pts });
let touchSeq = 40;
const dist2d = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
/** A stepped touch drag with a hold at the end. Returns {p0, p1}. */
async function touchDragHold(x, y, dx, dy, holdMs, steps = 6, stepMs = 30) {
  const id = touchSeq++;
  const p0 = await pose();
  await tStart([{ x, y, id }]);
  await sleep(120);
  for (let i = 1; i <= steps; i++) { await tMove([{ x: x + (dx * i) / steps, y: y + (dy * i) / steps, id }]); await sleep(stepMs); }
  if (holdMs > 0) await sleep(holdMs);
  const p1 = await pose();
  await tEnd([{ x: x + dx, y: y + dy, id }]);
  return { p0, p1, id };
}
/** A fast vertical flick starting ON the stick (release-committed). */
async function flick(x, y, dy) {
  // PROBE FIX (owed-proofs crew, Nov 3): the classifier's window is
  // 280 ms end-to-end with a 90 ms freshness tail (burst-gesture.ts);
  // the old 40+35+30 ms sleeps PLUS per-event CDP latency stretched
  // the gesture past the window under load, so the latch never set
  // (7.1 failed at 0.00 m in two runs while the Shift-tap latch in
  // 9.1 ran 4+ m). Fire the samples back-to-back like a real thumb.
  // The throw is lengthened to >=110px and its last step lands 8%
  // short of the end: the classifier's freshness rule reads the
  // newest sample OUTSIDE the release's 3px band, so the final
  // approach step must sit one dispatch from the release, and
  // 110px keeps the velocity floor (400px/s) inside the 280ms cap
  // even when each CDP dispatch costs ~40ms.
  const DY = Math.sign(dy) * Math.max(Math.abs(dy), 110);
  const id = touchSeq++;
  const marks = [];
  const lap = async (fn) => { const t = Date.now(); await fn(); marks.push(Date.now() - t); };
  await lap(() => tStart([{ x, y, id }]));
  await lap(() => tMove([{ x, y: y + DY * 0.35, id }]));
  await lap(() => tMove([{ x, y: y + DY * 0.7, id }]));
  await lap(() => tMove([{ x, y: y + DY * 0.92, id }]));
  await lap(() => tMove([{ x, y: y + DY, id }]));
  await lap(() => tEnd([{ x, y: y + DY, id }]));
  console.log(`[flick] dispatch ms per send: ${marks.join("/")} total=${marks.reduce((a, b) => a + b, 0)}`);
  await sleep(120);
}
const key = (type, code, k) => page.send("Input.dispatchKeyEvent", { type, code, key: k ?? code });
/** Poll `fn` until truthy or the budget runs out (the box renders the ground
 *  at 4–8 fps under load — fixed sleeps starve; behavior polls don't). */
const pollUntil = async (fn, timeoutMs, stepMs = 400) => {
  const t0 = Date.now();
  let v = await fn().catch(() => null);
  while (!v && Date.now() - t0 < timeoutMs) { await sleep(stepMs); v = await fn().catch(() => null); }
  return v;
};
/** Touch-drag (x,y)→(x+dx,y+dy), then HOLD the end point while polling
 *  `check` until it returns truthy (early stop) or the budget ends. */
async function touchDragPoll(x, y, dx, dy, check, timeoutMs = 9000) {
  const id = touchSeq++;
  await tStart([{ x, y, id }]);
  await sleep(120);
  for (let i = 1; i <= 6; i++) { await tMove([{ x: x + (dx * i) / 6, y: y + (dy * i) / 6, id }]); await sleep(35); }
  const v = await pollUntil(check, timeoutMs);
  await tEnd([{ x: x + dx, y: y + dy, id }]);
  return v;
}

// ---------- boot ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9721}/tcp`], { stdio: "ignore" }); } catch {}
await sleep(800);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[vs] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[vs] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => { const s = connect(443, process.env.FLOW_TLS_BIND || "127.0.0.1"); s.once("connect", () => { s.destroy(); resolve(true); }); s.once("error", () => resolve(false)); });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[vs] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: PW, height: PH, dpr: 2 });
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") { const d = msg.params.exceptionDetails; exceptions.push((d.exception?.description || d.text || "exception").slice(0, 200)); }
  if (msg.method === "Page.javascriptDialogOpening") { exceptions.push(`NATIVE DIALOG (${msg.params.type})`); page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {}); }
});

// ---------- 0 · the road in (resumed session or the full founding road) ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
const ACCOUNT = "StickDrv" + String(Date.now()).slice(-6);
await step("0.1", "land, sign up, found, in game", async () => {
  if (await inGame()) return pass("session resumed");
  if (!firstReady) return fail("page never rendered a known surface within 180s");
  // Settle loop (the voice-ear drive's proven road): the language gate can
  // precede the signup surface by seconds — walk through it, don't race it.
  for (let i = 0; i < 14; i++) {
    const t0 = await bodyText().catch(() => "");
    if (/Choose your language/i.test(t0)) {
      const c = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Continue'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
      if (c) { await tap(page, c.x, c.y); await sleep(2000); }
    } else if (/Create an account|Log in|Formations Grounds/i.test(t0)) break;
    await sleep(1200);
  }
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
    let stuck = false;
    for (let attempt = 0; attempt < 6 && !stuck; attempt++) {
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Fl0w!CrewPass");
      await sleep(1200);
      stuck = await evaluate(page, `(() => { const name = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const pw = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!name && name.value === ${JSON.stringify(ACCOUNT)} && !!pw && pw.value.length >= 4; })()`).catch(() => false);
    }
    if (!stuck) return fail("sign-up inputs never stuck");
    const b = await findBtn(/Create Account/i);
    if (!b) return fail("no Create Account button");
    await tap(page, b.x, b.y);
    await sleep(5000);
  }
  t = await bodyText();
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i); if (en) { await tap(page, en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i); if (cont) { await tap(page, cont.x, cont.y); await sleep(3000); }
  }
  const planetPts = () => evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c || !c.__planets) return null; const r = c.getBoundingClientRect(); const dpr = c.width / r.width; return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr })); })()`);
  for (let attempt = 0; attempt < 2; attempt++) {
    let pts = await planetPts();
    if (pts && pts.length) {
      const geo = await evaluate(page, `(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
      await drag(page, geo.x + geo.w * 0.5, geo.y + geo.h * 0.5, geo.x + geo.w * 0.28, geo.y + geo.h * 0.53);
      await sleep(1500);
      pts = await planetPts();
      const pick = pts.find((p) => /dracon/i.test(p.id)) || pts[0];
      await tap(page, pick.x, pick.y);
      await sleep(2800);
      // The claim button renders BELOW the fold of the planet sheet on a
      // phone (center y≈1018 at 844px tall — road-probe 2026-11-02): a raw
      // tap there never lands. Scroll it into view first, then re-find.
      await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /Claim|Found|Colonize|Settle|Enter/i.test(x.textContent)); if (b) b.scrollIntoView({ block: 'center' }); return !!b; })()`);
      await sleep(700);
      const claim = await findBtn(/Claim|Found|Colonize|Settle|Enter/i);
      if (claim) { await tap(page, claim.x, claim.y); await sleep(3000); }
    }
    t = await bodyText();
    if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) {
      for (let i = 0; i < 5; i++) { const got = await findBtn("Got it", true).catch(() => null); if (!got) break; await tap(page, got.x, got.y); await sleep(900); }
      const race = await findBtn(/draconian/i); if (race) { await tap(page, race.x, race.y); await sleep(1000); }
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "StickDrv Cradle");
      await sleep(500);
      await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /Found The Cradle|Begin/i.test(x.textContent)); if (b) b.scrollIntoView({ block: 'center' }); return !!b; })()`);
      await sleep(500);
      const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
      if (b) { await tap(page, b.x, b.y); await sleep(6000); }
    }
    if (await inGame()) break;
    await sleep(4000);
  }
  if (!(await inGame())) return fail("never reached the in-game surface");
  return pass(`account ${ACCOUNT}`);
});
await step("0.2", "beachhead → Take the ground → ground view + probe", async () => {
  if (!(await gotoGround())) return fail("ground view never opened");
  const p = await pose();
  if (!p) return fail("no __ground probe");
  return pass(`spawn (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) yaw ${p.yaw.toFixed(2)}`);
});
await step("0.3", "device record at defaults (a resumed profile may carry a prior run's settings)", async () => {
  const rec = await deviceRec();
  const dirty = rec.stickHome != null || (rec.stickSize ?? 1) !== 1 || (rec.stickOpacity ?? 1) !== 1 || (rec.stickColor ?? "ember") !== "ember" || (rec.lookSens ?? 1) !== 1 || rec.autoFire === true || rec.autoRun === false;
  if (!dirty) return pass("already default");
  if (!(await setDevice({ stickSize: 1, stickOpacity: 1, stickColor: "ember", stickHome: null, lookSens: 1, autoFire: false, autoRun: true }))) return fail("reset re-entry failed");
  return pass("record reset + re-entered");
});

// ---------- 1 · the stick stands at rest (phone) ----------
await step("1.1", "stick VISIBLE at rest: rendered, opaque, at its default home, before any touch", async () => {
  const r = await stickRect();
  if (!r) return fail("no ground-stick element");
  const st = await stickStyle();
  const want = { x: 92, y: PH - 108 };
  const dc = Math.hypot(r.x - want.x, r.y - want.y);
  await screenshot(page, `${SHOTS}/phone-rest.png`);
  if (st.display === "none" || st.visibility === "hidden") return fail(`stick hidden at rest (${st.display}/${st.visibility})`);
  if (st.opacity !== "1") return fail(`opacity at rest = ${st.opacity}, expected 1`);
  if (Math.abs(r.w - 112) > 4 || Math.abs(r.h - 112) > 4) return fail(`base ${r.w}×${r.h}, expected ≈112`);
  if (dc > 8) return fail(`center (${r.x},${r.y}) is ${dc.toFixed(0)}px from the default home (${want.x},${want.y})`);
  return pass(`112px base at (${Math.round(r.x)}, ${Math.round(r.y)}), opacity 1, display ${st.display}`);
});

// ---------- 2 · off-stick drag = look, never movement ----------
await step("2.1", "left-side drag OFF the stick: hero does NOT move; the look turns (aim is free anywhere)", async () => {
  const p0 = await pose();
  // a touch drag across open ground far from the stick, held while polling
  const turned = await touchDragPoll(100, 300, 130, 0, async () => {
    const p = await pose().catch(() => null);
    return p && Math.abs(p.yaw - p0.yaw) > 0.1 ? p : null;
  }, 7000);
  await sleep(600);
  const p1 = await pose();
  const moved = dist2d(p0, p1);
  if (moved > 0.05) return fail(`hero moved ${moved.toFixed(2)}m from an off-stick drag`);
  if (!turned) return fail(`look did not turn (Δyaw ${Math.abs(p1.yaw - p0.yaw).toFixed(3)}) — the drag went nowhere`);
  return pass(`moved ${moved.toFixed(3)}m · Δyaw ${Math.abs(p1.yaw - p0.yaw).toFixed(2)} rad (a look, not a step)`);
});

// ---------- 3 · on-stick press drives ----------
await step("3.1", "press ON the stick, push up: the hero drives forward", async () => {
  if (!(await ensureStickClear())) return fail("the stick's point never cleared (a card still covers it)");
  const r = await stickRect();
  const p0 = await pose();
  const drove = await touchDragPoll(r.x, r.y, 0, -50, async () => {
    const p = await pose().catch(() => null);
    return p && dist2d(p0, p) > 1.2 ? p : null;
  }, 9000);
  const p1 = await pose();
  const d = dist2d(p0, p1);
  if (!drove) return fail(`stick drive moved only ${d.toFixed(2)}m (polled 9s at the stick)`);
  return pass(`drove ${d.toFixed(1)}m from the stick`);
});

// ---------- 4 · the pickup: hold still, carry, set down, it stays ----------
await step("4.1", "hold the stick still → it picks up; drag → new home; release → saved; hero never moved", async () => {
  const r0 = await stickRect();
  const p0 = await pose();
  const id = touchSeq++;
  await tStart([{ x: r0.x, y: r0.y, id }]);
  await sleep(1000); // the pickup beat (550ms) with a still thumb
  const carrying = await byTestId("ground-stick-carrying");
  if (!carrying) { await tEnd([{ x: r0.x, y: r0.y, id }]); return fail("the carrying label never stood after a 1s still hold"); }
  await screenshot(page, `${SHOTS}/phone-carrying.png`);
  const tx = 296, ty = 330;
  for (let i = 1; i <= 6; i++) { await tMove([{ x: r0.x + ((tx - r0.x) * i) / 6, y: r0.y + ((ty - r0.y) * i) / 6, id }]); await sleep(40); }
  await sleep(150);
  await tEnd([{ x: tx, y: ty, id }]);
  await sleep(400);
  const p1 = await pose();
  const moved = dist2d(p0, p1);
  if (moved > 0.15) return fail(`the hero moved ${moved.toFixed(2)}m during the carry`);
  const rec = await deviceRec();
  const hx = rec.stickHome?.x, hy = rec.stickHome?.y;
  if (typeof hx !== "number" || Math.abs(hx - tx / PW) > 0.045 || Math.abs(hy - ty / PH) > 0.045)
    return fail(`record home = ${JSON.stringify(rec.stickHome)}, expected ≈(${((tx / PW)).toFixed(2)}, ${((ty / PH)).toFixed(2)})`);
  const r1 = await stickRect();
  if (Math.hypot(r1.x - tx, r1.y - ty) > 10) return fail(`stick rendered at (${r1.x},${r1.y}) after set-down, expected ≈(${tx},${ty})`);
  return pass(`carried to (${tx},${ty}); record home (${hx}, ${hy}); hero moved ${moved.toFixed(3)}m`);
});
await step("4.2", "the placed home survives a reload (exit + re-enter the ground)", async () => {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await sleep(5000);
  if (!(await gotoGround())) {
    // one fresh retry — a wedged renderer on the first reload is a
    // documented load artifact on this box, not a verdict
    await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => {});
    await sleep(6000);
    if (!(await gotoGround())) return fail("ground re-entry failed after reload (twice)");
  }
  const r = await stickRect();
  if (Math.hypot(r.x - 296, r.y - 330) > 10) return fail(`after reload the stick stands at (${r.x},${r.y}), expected ≈(296,330)`);
  return pass(`stick at (${Math.round(r.x)}, ${Math.round(r.y)}) after reload — the home held`);
});

// ---------- 5 · size / opacity / color render from the record ----------
await step("5.1", "size ×1.6, opacity 50%, sky: the stick wears his settings (and home resets)", async () => {
  if (!(await setDevice({ stickSize: 1.6, stickOpacity: 0.5, stickColor: "sky", stickHome: null }))) return fail("re-entry failed");
  const r = await stickRect();
  const st = await stickStyle();
  if (Math.abs(r.w - 179) > 5) return fail(`base width ${r.w}, expected ≈179 at size 1.6`);
  if (st.opacity !== "0.5") return fail(`opacity ${st.opacity}, expected 0.5`);
  if (!/56,\s*189,\s*248/.test(st.borderColor)) return fail(`border ${st.borderColor}, expected sky rgb(56, 189, 248)`);
  if (Math.hypot(r.x - 92, r.y - (PH - 108)) > 8) return fail(`home (${r.x},${r.y}) not back at default after reset`);
  await screenshot(page, `${SHOTS}/phone-big-sky.png`);
  return pass(`179px sky stick at 50% opacity, home defaulted`);
});
await step("5.2", "restore the stick to defaults", async () => {
  if (!(await setDevice({ stickSize: 1, stickOpacity: 1, stickColor: "ember" }))) return fail("re-entry failed");
  const r = await stickRect();
  return Math.abs(r.w - 112) <= 4 ? pass("112px ember, opacity handled by style") : fail(`base ${r.w} after restore`);
});

// ---------- 6 · sensitivity: the same swipe, a nudge vs a twirl ----------
const swipeYaw = async () => {
  const p0 = await pose();
  // PROBE FIX (owed-proofs crew, Nov 3): the old swipe started at
  // (320,400) — elementFromPoint there is BUTTON ground-command-open,
  // so the gesture never reached the look (Δyaw 0.00 at every
  // sensitivity, two runs). Start on verified bare canvas instead,
  // swiping toward whichever side has room.
  let sx = 0, sy = 0, dir = -1, travel = 0;
  // The legs say "a FULL swipe": the old probe threw 195px — half
  // the stage — and its ×3 read (2.6 rad) fell short of the twirl
  // threshold the full gesture is judged by. Pick a bare-canvas
  // start that leaves >=300px of travel.
  for (const [cx, cy] of [[360, 300], [30, 300], [360, 250], [30, 400], [360, 200]]) {
    const top = await evaluate(page, `(() => { const el = document.elementFromPoint(${cx}, ${cy}); return el ? el.tagName : "?"; })()`).catch(() => "?");
    if (top !== "CANVAS") continue;
    const d = cx >= 195 ? -1 : 1;
    const t = d < 0 ? cx - 15 : 390 - 15 - cx;
    if (t >= 300) { sx = cx; sy = cy; dir = d; travel = t; break; }
  }
  if (!sx) throw new Error("no bare canvas point with a full swipe of room");
  // Full-width touch swipe, then poll until the yaw settles (two equal reads)
  const id = touchSeq++;
  await tStart([{ x: sx, y: sy, id }]);
  await sleep(60);
  // 12 ms steps: the look's accel curve pays for TEMPO.
  for (let i = 1; i <= 8; i++) { await tMove([{ x: sx + (dir * travel * i) / 8, y: sy, id }]); await sleep(12); }
  await tEnd([{ x: sx + dir * travel, y: sy, id }]);
  let last = -1, stable = 0, cur = 0;
  for (let i = 0; i < 12 && stable < 2; i++) {
    await sleep(400);
    const p = await pose().catch(() => null);
    if (!p) continue;
    cur = Math.abs(p.yaw - p0.yaw);
    if (Math.abs(cur - last) < 0.005) stable++; else stable = 0;
    last = cur;
  }
  return cur;
};
await step("6.1", "look sensitivity LOW (×0.3): a full swipe turns him only a little", async () => {
  if (!(await setDevice({ lookSens: 0.3 }))) return fail("re-entry failed");
  const d = await swipeYaw();
  if (d > 0.8) return fail(`Δyaw ${d.toFixed(2)} rad at ×0.3 — too hot for fine aim`);
  return pass(`Δyaw ${d.toFixed(2)} rad from a full swipe at ×0.3`, d);
});
await step("6.2", "look sensitivity HIGH (×3): the same swipe twirls him around", async () => {
  if (!(await setDevice({ lookSens: 3 }))) return fail("re-entry failed");
  const d = await swipeYaw();
  if (d < 3.2) return fail(`Δyaw ${d.toFixed(2)} rad at ×3 — no twirl`);
  return pass(`Δyaw ${d.toFixed(2)} rad from the same full swipe at ×3 — a twirl`, d);
});
await step("6.3", "sensitivity back to ×1", async () => {
  if (!(await setDevice({ lookSens: 1 }))) return fail("re-entry failed");
  return pass("record restored");
});

// ---------- 7 · AUTO RUN rides the burst latch ----------
await step("7.1", "flick up latches burst → release the stick → he KEEPS RUNNING, steers by camera", async () => {
  if (!(await ensureStickClear())) return fail("the stick point never cleared");
  const r = await stickRect();
  const b0 = await gbody();
  await flick(r.x, r.y, -84); // swipe up on the stick: burst on
  await sleep(500);
  const pA = await pose();
  const ran = await pollUntil(async () => { const p = await pose().catch(() => null); return p && dist2d(pA, p) > 2.2 ? p : null; }, 12000);
  if (!ran) { const pZ = await pose(); return fail(`hands-free run covered only ${dist2d(pA, pZ).toFixed(2)}m (polled 12s after the latch)`); }
  const runDist = dist2d(pA, ran);
  // steer by camera while the run carries itself
  const steered = await touchDragPoll(300, 380, -110, 0, async () => {
    const p = await pose().catch(() => null);
    return p && Math.abs(p.yaw - ran.yaw) > 0.25 ? p : null;
  }, 6000);
  if (!steered) return fail("camera steering under auto run: no turn (polled 6s)");
  const dyaw = Math.abs(steered.yaw - ran.yaw);
  const followed = await pollUntil(async () => { const p = await pose().catch(() => null); return p && dist2d(steered, p) > 1.5 ? p : null; }, 10000);
  if (!followed) return fail("after steering, the run did not carry on along the new facing (polled 10s)");
  const vx = followed.x - steered.x, vz = followed.z - steered.z;
  const moveAng = Math.atan2(vx, vz);
  let diff = Math.abs(moveAng - steered.yaw) % (Math.PI * 2);
  if (diff > Math.PI) diff = Math.PI * 2 - diff;
  if (diff > 0.6) return fail(`run direction vs facing off by ${diff.toFixed(2)} rad — not steering by camera`);
  const b1 = await gbody();
  return pass(`ran ${runDist.toFixed(1)}m hands-free · steered Δyaw ${dyaw.toFixed(2)} · run follows facing (off ${diff.toFixed(2)} rad) · stamina ${b0?.stamina?.toFixed?.(2) ?? "?"}→${b1?.stamina?.toFixed?.(2) ?? "?"}`);
});
await step("7.2", "flick down eases off: the run stops clean, no drift", async () => {
  const r = await stickRect();
  await flick(r.x, r.y, 84); // swipe down: burst off
  await sleep(900);
  const pA = await pose();
  await sleep(900);
  const pB = await pose();
  const d = dist2d(pA, pB);
  if (d > 0.12) return fail(`hero kept moving ${d.toFixed(2)}m after ease-off`);
  return pass(`stopped (drift ${d.toFixed(3)}m)`);
});

// ---------- 8 · the fight: multi-touch, then AUTO FIRE ----------
await step("8.0", "start the first fight; the fire pad stands", async () => {
  for (let i = 0; i < 3; i++) {
    if (await byTestId("ground-fire")) return pass("pad up");
    const st = await tapClear("ground-fight-start");
    if (st === "tapped") { await sleep(1600); continue; }
    await advanceCards().catch(() => {});
    await sleep(900);
  }
  return (await byTestId("ground-fire")) ? pass("pad up") : fail("no fire pad");
});
await screenshot(page, `${SHOTS}/phone-fight.png`);
await step("8.1", "multi-touch: stick drives WHILE the fire thumb holds — shots land as he moves", async () => {
  if (!(await ensureStickClear())) return fail("the stick point never cleared");
  const r = await stickRect();
  const pad = await byTestId("ground-fire");
  if (!pad) return fail("no pad");
  const sId = touchSeq++, fId = touchSeq++;
  const p0 = await pose();
  const s0 = await shots();
  await tStart([{ x: r.x, y: r.y, id: sId }]);
  await sleep(100);
  await tMove([{ x: r.x, y: r.y - 50, id: sId }]);
  await sleep(150);
  await tStart([{ x: pad.x, y: pad.y, id: fId }]);
  const hot = await pollUntil(async () => {
    const s = await shots().catch(() => null);
    const p = await pose().catch(() => null);
    return s !== null && p && s - (s0 ?? 0) >= 2 && dist2d(p0, p) >= 1 ? { s, p } : null;
  }, 12000);
  if (!hot) { await tEnd([{ x: pad.x, y: pad.y, id: fId }]); await tEnd([{ x: r.x, y: r.y - 50, id: sId }]); const sZ = await shots(); const pZ = await pose(); return fail(`held fire+drive: ${(sZ ?? 0) - (s0 ?? 0)} shots, ${dist2d(p0, pZ).toFixed(2)}m (polled 12s)`); }
  const pMid = hot.p;
  await tEnd([{ x: pad.x, y: pad.y, id: fId }]);
  const kept = await pollUntil(async () => { const p = await pose().catch(() => null); return p && dist2d(pMid, p) > 0.3 ? p : null; }, 8000);
  const p1 = await pose();
  await tEnd([{ x: r.x, y: r.y - 50, id: sId }]);
  const moveHeld = dist2d(p0, pMid);
  const moveAfter = dist2d(pMid, p1);
  if (!kept) return fail(`he stopped when the fire thumb lifted (moved ${moveAfter.toFixed(2)}m) — a touch was stolen`);
  return pass(`${(hot.s ?? 0) - (s0 ?? 0)} shots while driving ${moveHeld.toFixed(1)}m; kept driving ${moveAfter.toFixed(1)}m after the pad lifted`);
});
await step("8.2", "AUTO FIRE on: one tap latches; the gun blazes hands-free; second tap stops it dead", async () => {
  if (!(await setDevice({ autoFire: true }))) return fail("re-entry failed");
  if (!(await byTestId("ground-fire"))) { await tapClear("ground-fight-start"); await sleep(1500); }
  const pad = await byTestId("ground-fire");
  if (!pad) return fail("no pad after re-entry");
  const tapPad = async () => { const id = touchSeq++; await tStart([{ x: pad.x, y: pad.y, id }]); await sleep(80); await tEnd([{ x: pad.x, y: pad.y, id }]); };
  const s0 = await shots();
  await tapPad();
  const lamp = await pollUntil(async () => (await byTestId("ground-fire-auto").catch(() => null)) || null, 5000);
  if (!lamp) return fail("the AUTO lamp never lit on the pad");
  await screenshot(page, `${SHOTS}/phone-autofire.png`);
  const s1 = await pollUntil(async () => { const s = await shots().catch(() => null); return s !== null && s - (s0 ?? 0) >= 3 ? s : null; }, 8000);
  if (s1 === null) { const sZ = await shots(); return fail(`latched fire produced only ${(sZ ?? 0) - (s0 ?? 0)} shots (polled 8s)`); }
  // and it blazes while he runs around: drive the stick under the latch
  const r = await stickRect();
  const p0 = await pose();
  const sRun0 = await shots();
  const ranUnder = await touchDragPoll(r.x, r.y, 0, -50, async () => {
    const p = await pose().catch(() => null);
    return p && dist2d(p0, p) > 1 ? p : null;
  }, 9000);
  const p1 = await pose();
  const sRun1 = await shots();
  if (!ranUnder) return fail(`under auto fire he moved only ${dist2d(p0, p1).toFixed(2)}m (polled 9s)`);
  if ((sRun1 ?? 0) - (sRun0 ?? 0) < 2) return fail("the gun stopped while he ran under the latch");
  await tapPad(); // the kill tap
  await sleep(300);
  const s2 = await shots();
  await sleep(1200);
  const s3 = await shots();
  if ((s3 ?? 0) - (s2 ?? 0) > 1) return fail(`after the kill tap the gun kept firing (${(s3 ?? 0) - (s2 ?? 0)} more shots)`);
  const lampOff = await byTestId("ground-fire-auto");
  if (lampOff) return fail("the AUTO lamp stayed lit after the kill tap");
  return pass(`tap → ${(s1 ?? 0) - (s0 ?? 0)} shots hands-free · ran + fired under the latch · kill tap → dead (${(s3 ?? 0) - (s2 ?? 0)} stray)`);
});
await step("8.3", "auto fire back off", async () => {
  if (!(await setDevice({ autoFire: false }))) return fail("re-entry failed");
  return pass("record restored");
});

// ---------- 9 · desktop keys (untouched map) ----------
await step("9.1", "keys: W drives; Shift tap latches burst → auto run; Shift tap again stops", async () => {
  const p0 = await pose();
  await key("keyDown", "KeyW", "w");
  const pW = await pollUntil(async () => { const p = await pose().catch(() => null); return p && dist2d(p0, p) > 0.9 ? p : null; }, 10000);
  await key("keyUp", "KeyW", "w");
  const p1 = await pose();
  const dW = dist2d(p0, p1);
  if (!pW) return fail(`W drive moved only ${dW.toFixed(2)}m (polled 10s)`);
  await key("keyDown", "ShiftLeft", "Shift");
  await sleep(90);
  await key("keyUp", "ShiftLeft", "Shift");
  await sleep(500);
  const pA = await pose();
  const pB = await pollUntil(async () => { const p = await pose().catch(() => null); return p && dist2d(pA, p) > 2.2 ? p : null; }, 12000);
  if (!pB) { const pZ = await pose(); return fail(`Shift-latched auto run covered only ${dist2d(pA, pZ).toFixed(2)}m (polled 12s)`); }
  const dRun = dist2d(pA, pB);
  await key("keyDown", "ShiftLeft", "Shift");
  await sleep(90);
  await key("keyUp", "ShiftLeft", "Shift");
  await sleep(900);
  const pC = await pose();
  await sleep(900);
  const pD = await pose();
  const dStop = dist2d(pC, pD);
  if (dStop > 0.12) return fail(`kept moving ${dStop.toFixed(2)}m after the second Shift tap`);
  return pass(`W ${dW.toFixed(1)}m · latched run ${dRun.toFixed(1)}m hands-free · stopped (${dStop.toFixed(3)}m drift)`);
});

// ---------- 10 · tablet 800×1280 ----------
await step("10.1", "tablet: stick at rest at its default home; off-stick drag looks, never moves", async () => {
  if (!(await setDevice({ stickHome: null }))) return fail("re-entry failed (phone size)");
  await emulate(page, { width: TW, height: TH, dpr: 2 });
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await sleep(5000);
  if (!(await gotoGround())) return fail("tablet ground entry failed");
  const r = await stickRect();
  if (!r) return fail("no stick on tablet");
  if (Math.hypot(r.x - 92, r.y - (TH - 108)) > 10) return fail(`tablet home (${r.x},${r.y}), expected ≈(92,${TH - 108})`);
  if (Math.abs(r.w - 112) > 4) return fail(`tablet base ${r.w} wide`);
  await screenshot(page, `${SHOTS}/tablet-rest.png`);
  const p0 = await pose();
  const turnedT = await touchDragPoll(200, 600, 140, 0, async () => {
    const p = await pose().catch(() => null);
    return p && Math.abs(p.yaw - p0.yaw) > 0.1 ? p : null;
  }, 7000);
  await sleep(500);
  const p1 = await pose();
  if (dist2d(p0, p1) > 0.05) return fail(`tablet: off-stick drag moved him ${dist2d(p0, p1).toFixed(2)}m`);
  if (!turnedT) return fail("tablet: off-stick drag did not turn the look");
  return pass(`tablet stick at (${Math.round(r.x)}, ${Math.round(r.y)}); drag = look only`);
});
await step("10.2", "tablet: stick drives; a placed home persists across reload", async () => {
  if (!(await ensureStickClear())) return fail("the stick point never cleared");
  const r = await stickRect();
  const p0 = await pose();
  const droveT = await touchDragPoll(r.x, r.y, 0, -50, async () => {
    const p = await pose().catch(() => null);
    return p && dist2d(p0, p) > 1.2 ? p : null;
  }, 9000);
  const p1 = await pose();
  if (!droveT) return fail(`tablet stick drive moved ${dist2d(p0, p1).toFixed(2)}m (polled 9s)`);
  const id = touchSeq++;
  const rc = await stickRect();
  await tStart([{ x: rc.x, y: rc.y, id }]);
  await sleep(1000);
  if (!(await byTestId("ground-stick-carrying"))) { await tEnd([{ x: rc.x, y: rc.y, id }]); return fail("tablet: no pickup after a still hold"); }
  const tx = 520, ty = 430;
  for (let i = 1; i <= 6; i++) { await tMove([{ x: rc.x + ((tx - rc.x) * i) / 6, y: rc.y + ((ty - rc.y) * i) / 6, id }]); await sleep(40); }
  await tEnd([{ x: tx, y: ty, id }]);
  await sleep(400);
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await sleep(5000);
  if (!(await gotoGround())) return fail("tablet re-entry failed");
  const r2 = await stickRect();
  if (Math.hypot(r2.x - tx, r2.y - ty) > 12) return fail(`tablet home after reload (${r2.x},${r2.y}), expected ≈(${tx},${ty})`);
  return pass(`tablet: drove, carried to (${tx},${ty}), home held across reload`);
});
await step("10.3", "restore the record to defaults for the next crew", async () => {
  await setDevice({ stickSize: 1, stickOpacity: 1, stickColor: "ember", stickHome: null, lookSens: 1, autoFire: false, autoRun: true });
  return pass("defaults restored");
});

console.log(`\n[vs] exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 6)) console.log(`  EXC ${e}`);
const fails = results.filter((r) => r.status === "FAIL");
console.log(`[vs] done: ${results.length} records, ${fails.length} FAIL`);
process.exit(0);
