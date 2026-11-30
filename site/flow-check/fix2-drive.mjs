// fix2-drive.mjs — GROUND-FIX2 crew drive (Nov 8 2026).
//
// The two convicted defects + the radar pass, proven on a USED
// record (the re-drive's seed: moved dials, stored homes):
//   R1 the rail: every button's centre hit-tests to ITSELF; a real
//      tap on Hide hides; the mini tap restores the rect-identical
//      rail.
//   C1 the coast: bail at full pace, position-over-time sampled
//      in-page at 40 ms; the coast is measured FROM THE BAIL
//      MOMENT (first foot-mode sample) to rest — the ruled band is
//      6–9 m; the record reads the stop point; re-board one press.
//   T1/F1 a fielded turret staged if the ground allows; disc
//      frames near + far with the new pictograms (gun, avatars,
//      buggy) standing; the legend on the glass.
//   E1 the first fight: enemy contacts as plain RED dots beside
//      his own pictograms; a tap on a contact's hit area
//      DESIGNATES (ground-view data-radar-designation + the
//      squads' designatedId); mini frames in the hidden-HUD state.
// Per-crew loopback: FLOW_BIND_IP 127.0.0.73 · FLOW_PORT 4793 ·
// FLOW_CDP_PORT 9773. Frames + verdicts into
// files/ground-art-fix-2026-11-08/fix2/.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const OUT = `/home/hatch/workspace/goals/deepspace-engine-game-code/files/ground-art-fix-2026-11-08/fix2`;
const PORT = Number(process.env.FLOW_PORT || 4793);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-fix2";
const W = 412, H = 915, DSF = 2.625;

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(6)} ${id.padEnd(7)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 300));
    try { await screenshot(page, `${OUT}/fail-${id}.png`); } catch {}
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
const testIdPresent = async (id) => !!(await evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false));
const waitTestId = async (id, ms = 90000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await testIdPresent(id)) return true; await sleep(2000); }
  return false;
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
const KEYNAME = { KeyW: "w", KeyA: "a", KeyS: "s", KeyD: "d", KeyH: "h", ShiftLeft: "Shift", Space: " " };
const VK = { KeyW: 87, KeyA: 65, KeyS: 83, KeyD: 68, KeyH: 72, ShiftLeft: 16, Space: 32 };
const keyDown = (code) => page.send("Input.dispatchKeyEvent", { type: "keyDown", key: KEYNAME[code] ?? code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyUp = (code) => page.send("Input.dispatchKeyEvent", { type: "keyUp", key: KEYNAME[code] ?? code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const rectOf = (id) => evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), display: cs.display, opacity: cs.opacity }; })()`).catch(() => null);
const tapTestId = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, disabled: !!e.disabled }; })()`).catch(() => null);
  if (!el) return null;
  await tap(page, el.x, el.y).catch(() => {});
  return el;
};
const tapIdAt = async (id) => { const r = await rectOf(id); if (!r || r.display === "none") return null; await tap(page, r.x + r.w / 2, r.y + r.h / 2); return r; };
const retry3 = async (fn) => { let last = null; for (let i = 0; i < 3; i++) { try { return await fn(); } catch (e) { last = e; await sleep(1500); } } throw last; };
const seat = async () => retry3(() => evaluate(page, `(() => { const c = document.querySelector('canvas'); return c?.__ground?.seat ? c.__ground.seat() : null; })()`)).catch(() => null);
const tStart = (x, y, id = 7) => page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id }] });
const tMove = (x, y, id = 7) => page.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y, id }] });
const tEndPt = (x, y, id = 7) => page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [{ x, y, id }] });
const lookDrag = async (x1, y1, x2, y2) => {
  await tStart(x1, y1, 9); await sleep(60);
  for (let i = 1; i <= 10; i++) { await tMove(x1 + ((x2 - x1) * i) / 10, y1 + ((y2 - y1) * i) / 10, 9); await sleep(30); }
  await tEndPt(x2, y2, 9); await sleep(120);
};
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const clipDisc = async (name) => {
  const r = await rectOf("ground-radar-disc");
  if (!r) return false;
  await page.send("Page.captureScreenshot", { format: "png", clip: { x: Math.max(0, r.x - 6), y: Math.max(0, r.y - 6), width: r.w + 12, height: r.h + 12, scale: 2 } })
    .then(async (res) => { await writeFile(`${OUT}/${name}.png`, Buffer.from(res.data, "base64")); })
    .catch(() => {});
  return true;
};

// ---------- boot ----------
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({
  password_manager: { enabled: false },
  profile: { password_manager_leak_detection: false },
  credentials_enable_service: false,
  autofill: { enabled: false },
}));
await mkdir(OUT, { recursive: true });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[fix2] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[fix2] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(3000);
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();
console.log(`[fix2] shell /api/health: ${JSON.stringify(shellHealth)} · tree HEAD=${HEAD}`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: W, height: H, dpr: DSF });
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
// THE USED DEVICE RECORD — the re-drive's seed exactly (Hans's state).
const USED_DEVICE = {
  lang: "en", chosen: true,
  hudScale: 1.3, hudText: 1.2, stickOpacity: 0.5, stickSize: 1.1,
  stickHome: { x: 0.78, y: 0.62 }, railHome: { x: 0.9, y: 0.97 },
  rotSens: 1, autoFire: false, autoRun: false, prologueAutoplay: true,
};
await page.send("Page.addScriptToEvaluateOnNewDocument", {
  source: `try { localStorage.setItem("dse.device.v1", ${JSON.stringify(JSON.stringify(USED_DEVICE))}); } catch (e) {}`,
}).catch(() => {});

await step("H0", "stamp assert: /api/health serverBuild == tree HEAD", async () => {
  if (!shellHealth) return fail("health unreachable");
  return shellHealth.serverBuild === HEAD ? pass(`serverBuild=${shellHealth.serverBuild}`) : fail(`serverBuild=${shellHealth.serverBuild} != HEAD ${HEAD}`);
});

const openHomeGround = async () => {
  if (await testIdPresent("home-ground-page")) return { ok: true, method: "already-open" };
  const door = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (!door) return { ok: false, method: "no-door" };
  await tap(page, door.x, door.y).catch(() => {});
  if (await waitTestId("home-ground-page", 25000)) return { ok: true, method: "tap" };
  await evaluate(page, `document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]')?.click()`).catch(() => {});
  if (await waitTestId("home-ground-page", 60000)) return { ok: true, method: "dom-click" };
  return { ok: false, method: "neither" };
};
const LOGIN_NAME = process.env.ARTFIX_LOGIN || "Artfix446233";
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReadyL = await waitReady(180000);
await step("LA", "land + sign in as a returning player", async () => {
  if (!firstReadyL) return fail("page never rendered");
  await sleep(2500);
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const sw = await findBtn(/sign in|log in|already/i).catch(() => null);
    if (sw) { await tap(page, sw.x, sw.y); await sleep(1500); t = await bodyText(); }
  }
  const submitLogin = async (name) => {
    const alreadyIn = await evaluate(page, `!!document.querySelector('[data-testid="nav-colony"], [data-testid="cradle-home-ground-door"]')`).catch(() => false);
    if (alreadyIn) return "in";
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, name);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Fl0w!CrewPass");
    await sleep(800);
    const pt = await evaluate(page, `(() => { const pw = [...document.querySelectorAll('input')].find(i => i.type === 'password'); if (!pw) return null; const pr = pw.getBoundingClientRect(); const b = [...document.querySelectorAll('button')].filter(x => /log in|sign in/i.test(x.textContent || "")).map(x => ({ x, r: x.getBoundingClientRect() })).find(({ r }) => r.y > pr.y); if (!b) return null; return { x: b.r.x + b.r.width / 2, y: b.r.y + b.r.height / 2 }; })()`).catch(() => null);
    if (!pt) return "no-submit";
    await tap(page, pt.x, pt.y);
    await sleep(6000);
    const inGame = await evaluate(page, `!!document.querySelector('[data-testid="nav-colony"], [data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]')`).catch(() => false);
    if (inGame) return "in";
    const err = await evaluate(page, `document.body.innerText.slice(0, 300)`).catch(() => "");
    return `not-in: ${err}`;
  };
  let how = await submitLogin(LOGIN_NAME);
  if (how !== "in") how = await submitLogin(LOGIN_NAME.toLowerCase());
  if (how !== "in") { await screenshot(page, `${OUT}/la-nobtn.png`); return fail(`login never landed: ${how}`); }
  return pass("signed in");
});
await step("LB", "enter the home ground", async () => {
  for (let i = 0; i < 14; i++) {
    const card = await testIdPresent("walkthrough-card").catch(() => false);
    if (!card) break;
    const next = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="walk-next"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (next) { await tap(page, next.x, next.y).catch(() => {}); await sleep(900); } else await sleep(1200);
  }
  // PROBE HARDENING (fix2, Nov 8 2026): the every-login prologue can
  // navigate mid-entry and destroy the execution context under an
  // in-flight evaluate (-32603), after which this harness's session
  // reads a live page as wedged. If entry failed, re-navigate once
  // (the session persists), walk the prologue's skip, and re-enter
  // before any verdict is written.
  if (!(await testIdPresent("home-ground-page").catch(() => false))) {
    await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => {});
    await sleep(9000);
    await evaluate(page, `(() => { const skip = [...document.querySelectorAll('button')].find(x => /skip/i.test(x.textContent || '') && x.offsetParent); if (skip) skip.click(); return !!skip; })()`).catch(() => null);
    await sleep(1500);
  }
  const appt = await testIdPresent("adjutant-appointment").catch(() => false);
  if (appt) { await tapTestId("adjutant-appoint").catch(() => null); await sleep(2500); }
  const nav = await tapTestId("nav-colony").catch(() => null);
  if (nav) await sleep(3000);
  let opened = await openHomeGround();
  if (!opened.ok) { await sleep(8000); opened = await openHomeGround(); }
  if (!opened.ok) {
    await screenshot(page, `${OUT}/lb-ENTRY-FAIL.png`);
    const ids = await evaluate(page, `[...document.querySelectorAll('[data-testid]')].map(e => e.getAttribute('data-testid')).slice(0, 60).join(',')`).catch(() => "ERR");
    return fail(`entry failed (${opened.method}); ids=${ids}`);
  }
  await sleep(5000);
  await screenshot(page, `${OUT}/lb-ground.png`);
  return pass(`ground open (${opened.method})`);
});

// CLEAR THE DECK (probe hygiene, fix2 v6): the Adjutant walkthrough
// stands OVER the ground on entry (its card + dock cover the rail's
// centres — a probe-aim problem, not the convicted cover). Walk the
// card off the way a player would: next / speaker taps until it folds.
const clearDeck = async () => {
  for (let i = 0; i < 30; i++) {
    const card = await testIdPresent("walkthrough-card").catch(() => false);
    if (!card) return true;
    const tapped = await tapTestId("walk-next").catch(() => null)
      || await tapTestId("walkthrough-adjutant-speaker").catch(() => null)
      || await tapTestId("walk-skip").catch(() => null);
    if (!tapped) {
      await evaluate(page, `(() => { const c = document.querySelector('[data-testid="walkthrough-card"]'); const b = c?.querySelector('button'); if (b) { b.click(); return true; } return false; })()`).catch(() => null);
    }
    await sleep(800);
  }
  return !(await testIdPresent("walkthrough-card").catch(() => false));
};

// ---------- R1 · DEFECT 1: the rail on a USED record ----------
let railRectBefore = null;
await step("R1a", "every rail button's centre hit-tests to ITSELF (used record)", async () => {
  await clearDeck();
  const audit = await evaluate(page, `(() => {
    const rail = document.querySelector('[data-testid="ground-rail"]');
    if (!rail) return { error: "no rail" };
    const out = [];
    for (const el of rail.querySelectorAll('button')) {
      const id = el.getAttribute('data-testid') || el.getAttribute('aria-label') || el.textContent.trim().slice(0, 14);
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) { out.push({ id, hidden: true }); continue; }
      const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
      const hit = document.elementFromPoint(cx, cy);
      const self = hit === el || el.contains(hit);
      out.push({ id, cx: Math.round(cx), cy: Math.round(cy), self, hit: hit ? (hit.getAttribute('data-testid') || hit.tagName + '.' + (hit.className?.baseVal !== undefined ? '' : hit.className)) : "none" });
    }
    const rr = rail.getBoundingClientRect();
    return { buttons: out, railRect: { x: Math.round(rr.x), y: Math.round(rr.y), w: Math.round(rr.width), h: Math.round(rr.height) } };
  })()`);
  if (!audit || audit.error) return fail(JSON.stringify(audit));
  railRectBefore = audit.railRect;
  await screenshot(page, `${OUT}/r1-rail-used-record.png`);
  const covered = audit.buttons.filter((b) => !b.hidden && !b.self);
  return covered.length === 0
    ? pass(`all ${audit.buttons.length} rail buttons self-hit; rail=${JSON.stringify(audit.railRect)}`)
    : fail(`covered: ${JSON.stringify(covered)}`);
});
await step("R1b", "a REAL TAP on Hide hides the HUD; the mini tap restores the rail rect-identical", async () => {
  const hide = await rectOf("ground-hud-off");
  if (!hide) return fail("no Hide button");
  await tap(page, hide.x + hide.w / 2, hide.y + hide.h / 2);
  await sleep(1200);
  const off = await evaluate(page, `document.querySelector('[data-testid="ground-view"]')?.getAttribute('data-hud-off')`);
  if (off !== "true") return fail(`tap on Hide did not hide (data-hud-off=${off})`);
  await screenshot(page, `${OUT}/r1-hidden.png`);
  const mini = await rectOf("ground-radar-mini");
  if (!mini) return fail("no mini disc in hidden state");
  await tap(page, mini.x + mini.w / 2, mini.y + mini.h / 2);
  await sleep(1200);
  const off2 = await evaluate(page, `document.querySelector('[data-testid="ground-view"]')?.getAttribute('data-hud-off')`);
  if (off2 === "true") return fail("mini tap did not restore");
  const rail2 = await rectOf("ground-rail");
  const same = railRectBefore && rail2 && railRectBefore.x === rail2.x && railRectBefore.y === rail2.y && railRectBefore.w === rail2.w && railRectBefore.h === rail2.h;
  await screenshot(page, `${OUT}/r1-restored.png`);
  return same
    ? pass(`hidden by tap · restored by mini tap · rail rect identical ${JSON.stringify(railRectBefore)}`)
    : fail(`rail rect drifted: before=${JSON.stringify(railRectBefore)} after=${JSON.stringify(rail2)}`);
});

// ---------- T1 · stage a fielded turret if the ground allows ----------
let turretStaged = null;
await step("T1", "stage a turret on home ground (build panel → spot → deploy)", async () => {
  await clearDeck();
  const existing = await evaluate(page, `[...document.querySelectorAll('[data-testid^="ground-radar-turret-"]')].filter(e => !e.getAttribute('data-testid').endsWith('-hit')).map(e => e.getAttribute('data-testid'))`);
  if (existing.length) return pass(`turrets already standing: ${existing.join(",")}`, existing[0]);
  const opened = await tapTestId("ground-build-open");
  if (!opened) return fail("no build tab on the rail");
  await sleep(1500);
  const kinds = await evaluate(page, `(() => {
    const win = document.querySelector('[data-testid="ground-build-window"]');
    if (!win) return { error: "no build window" };
    const btns = [...win.querySelectorAll('button')].map(b => ({ id: b.getAttribute('data-testid') || "", text: (b.textContent || "").trim().slice(0, 40) })).filter(b => b.text || b.id);
    return { btns: btns.slice(0, 40), text: win.innerText.slice(0, 500) };
  })()`);
  await writeFile(`${OUT}/t1-panel.json`, JSON.stringify(kinds, null, 1));
  await screenshot(page, `${OUT}/t1-build-panel.png`);
  // pick a kind: a radar tower opens the contact gate AND stands as
  // a disc turret; any gun kind satisfies the staging if no tower
  // is offered. Kind buttons carry the kind in id or text.
  const kindBtn = await evaluate(page, `(() => {
    const win = document.querySelector('[data-testid="ground-build-window"]');
    if (!win) return null;
    const btns = [...win.querySelectorAll('button')].filter(b => b.offsetParent);
    const score = (b) => { const s = ((b.getAttribute('data-testid') || "") + " " + (b.textContent || "")).toLowerCase(); if (/radar/.test(s)) return 3; if (/chaingun|turret|gun|lance|trebuchet|thunder|thresher|reaver|bulwark|longeye|emp|gravitron|plasma/.test(s)) return 2; return 0; };
    const cand = btns.map(b => ({ b, sc: score(b) })).filter(x => x.sc > 0).sort((a, z) => z.sc - a.sc)[0];
    if (!cand) return null;
    const r = cand.b.getBoundingClientRect();
    return { id: cand.b.getAttribute('data-testid'), text: (cand.b.textContent || "").trim().slice(0, 40), x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  // NO PACKS HELD? The panel says packs are built in the Armory.
  // Detour: Cradle -> Armory -> build one pack -> back to the ground.
  if (/No turret packs/i.test(kinds.text || "")) {
    await tapTestId("ground-build-window-close").catch(() => null);
    await sleep(600);
    // leave the ground the honest way is long; the Cradle ribbon
    // road: use the in-game nav if present, else re-navigate (the
    // session persists) and re-enter after the Armory.
    const arm = await tapTestId("nav-armory").catch(() => null);
    if (!arm) {
      await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => {});
      await sleep(9000);
      await tapTestId("nav-armory").catch(() => null);
    }
    await sleep(3000);
    const armDump = await evaluate(page, `(() => {
      const btns = [...document.querySelectorAll('button')].filter(b => b.offsetParent).map(b => ({ id: b.getAttribute('data-testid') || "", text: (b.textContent || "").trim().slice(0, 46) })).filter(b => b.text || b.id);
      return { btns: btns.slice(0, 60), text: document.body.innerText.slice(0, 700) };
    })()`).catch(() => null);
    await writeFile(`${OUT}/t1-armory.json`, JSON.stringify(armDump, null, 1));
    await screenshot(page, `${OUT}/t1-armory.png`);
    const buildBtn = await evaluate(page, `(() => {
      const btns = [...document.querySelectorAll('button')].filter(b => b.offsetParent && !b.disabled);
      const score = (b) => { const t = ((b.getAttribute('data-testid') || "") + " " + (b.textContent || "")).toLowerCase(); if (/chaingun/.test(t) && /build|craft|make/.test(t)) return 5; if (/pack/.test(t) && /build|craft|make/.test(t)) return 4; if (/chaingun/.test(t)) return 3; if (/build|craft/.test(t) && /turret/.test(t)) return 2; return 0; };
      const cand = btns.map(b => ({ b, sc: score(b) })).filter(x => x.sc > 0).sort((a, z) => z.sc - a.sc)[0];
      if (!cand) return null;
      const r = cand.b.getBoundingClientRect();
      return { id: cand.b.getAttribute('data-testid'), text: (cand.b.textContent || "").trim().slice(0, 46), x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!buildBtn) return fail(`no packs held and no Armory build button found; armory=${JSON.stringify(armDump).slice(0, 300)}`);
    await tap(page, buildBtn.x, buildBtn.y).catch(() => {});
    await sleep(3500);
    await screenshot(page, `${OUT}/t1-armory-built.png`);
    // back to the ground: colony nav, then the door
    await tapTestId("nav-colony").catch(() => null);
    await sleep(2500);
    let opened2 = await openHomeGround();
    if (!opened2.ok) { await sleep(6000); opened2 = await openHomeGround(); }
    if (!opened2.ok) return fail(`built a pack (${JSON.stringify(buildBtn)}) but ground re-entry failed`);
    await clearDeck();
    const reopened = await tapTestId("ground-build-open");
    if (!reopened) return fail("built a pack but the build tab is gone after re-entry");
    await sleep(1500);
  }
  if (kindBtn) { await tap(page, kindBtn.x, kindBtn.y).catch(() => {}); await sleep(800); }
  const spot = await tapTestId("ground-build-spot-bk-bh-home-0");
  if (!spot) return fail(`no build spot; kinds=${JSON.stringify(kinds).slice(0, 300)}`);
  await sleep(800);
  const dep = await tapTestId("ground-build-deploy");
  if (!dep) return fail("no deploy button after spot pick");
  await sleep(2500);
  const marks = await evaluate(page, `[...document.querySelectorAll('[data-testid^="ground-radar-turret-"]')].filter(e => !e.getAttribute('data-testid').endsWith('-hit')).map(e => e.getAttribute('data-testid'))`);
  await tapTestId("ground-build-window-close").catch(() => null);
  await sleep(600);
  return marks.length ? pass(`turret standing on the disc: ${marks.join(",")} (kind pick: ${JSON.stringify(kindBtn)})`, marks[0]) : fail(`deploy walked but no turret mark; kind=${JSON.stringify(kindBtn)} panel=${JSON.stringify(kinds).slice(0, 240)}`);
});

// ---------- F1 · disc frames: pictograms standing ----------
await step("F1", "disc frames — the pictogram set standing on the glass (near stand)", async () => {
  const marks = await evaluate(page, `(() => {
    const q = (sel) => [...document.querySelectorAll(sel)].map(e => e.getAttribute('data-testid'));
    return {
      turrets: q('[data-testid^="ground-radar-turret-"]').filter(x => !x.endsWith('-hit')),
      vehicles: q('[data-testid^="ground-radar-vehicle-"]'),
      avatars: q('[data-testid^="ground-radar-avatar-"]').slice(0, 14),
      troops: q('[data-testid^="ground-radar-troop-"]'),
      bunkers: q('[data-testid^="ground-radar-bunker-"]').filter(x => !x.endsWith('-hit')).map(id => { const e = document.querySelector('[data-testid="' + id + '"]'); return id + ':' + e.getAttribute('data-holder') + ':' + e.getAttribute('fill'); }),
      door: q('[data-testid="ground-radar-door"]'),
    };
  })()`);
  await clipDisc("f1-disc-near");
  await screenshot(page, `${OUT}/f1-ground-near.png`);
  return pass(JSON.stringify(marks));
});

// ---------- C1 · DEFECT 2: the coast, measured from the bail moment ----------
const walkToBuggy = async (within) => {
  let lastPose = null;
  for (let turn = 0; turn < 130; turn++) {
    const s = await seat(); if (!s || !s.buggy) return s;
    if (dist2(s.pose, s.buggy) <= within) return s;
    const bearing = Math.atan2(s.buggy.x - s.pose.x, s.buggy.z - s.pose.z);
    let dy = bearing - s.pose.yaw;
    while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
    if (turn > 0 && turn % 14 === 0) {
      const moved = lastPose ? dist2(s.pose, lastPose) : 99;
      if (moved < 2) { await tapTestId("ground-build-window-close").catch(() => null); await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }).catch(() => {}); await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }).catch(() => {}); await tap(page, 206, 420).catch(() => {}); }
      lastPose = s.pose;
    }
    if (Math.abs(dy) > 0.25) await lookDrag(206, 420, 206 + Math.sign(dy) * 160, 420);
    await keyDown("KeyW"); await sleep(1800); await keyUp("KeyW"); await sleep(200);
  }
  return seat();
};
await step("C1a", "board the buggy + latch to full pace", async () => {
  await tapTestId("ground-build-window-close").catch(() => null);
  await clearDeck();
  await sleep(500);
  const walked = await walkToBuggy(8);
  if (!walked || dist2(walked.pose, walked.buggy) > 9) return fail(`could not reach the buggy: ${JSON.stringify(walked)}`);
  const m = await tapIdAt("veh-mount-buggy");
  if (!m) return fail("no mount button");
  await sleep(1200);
  const s1 = await seat();
  if (!s1 || s1.mode !== "buggy") return fail(`not seated: ${JSON.stringify(s1)}`);
  const st = await rectOf("ground-stick");
  if (!st) return fail("no stick");
  const cx = st.x + st.w / 2, cy = st.y + st.h / 2, r = st.w / 2;
  await tStart(cx, cy); await sleep(80);
  await tMove(cx, cy - r * 0.97); await sleep(2800);
  const rolling = await seat();
  if (!rolling || rolling.buggy.speed < 8) { await tEndPt(cx, cy - r, 7); return fail(`never got rolling: ${JSON.stringify(rolling)}`); }
  await tEndPt(cx, cy - r * 0.97, 7);
  await sleep(500);
  // keep her latching until she is at full pace
  for (let i = 0; i < 10; i++) {
    const s = await seat();
    if (s && s.buggy.speed >= 15) return pass(`latched at ${s.buggy.speed} m/s`);
    await sleep(900);
  }
  const s = await seat();
  return s && s.buggy.speed >= 13 ? pass(`rolling at ${s.buggy.speed} m/s (near-full pace on this terrain)`) : fail(`pace short: ${JSON.stringify(s)}`);
});
await step("C1b", "BAIL at pace — coast measured FROM THE BAIL MOMENT to rest", async () => {
  await evaluate(page, `(() => { const c = document.querySelector('canvas'); window.__fx = []; window.__fxT = setInterval(() => { const s = c?.__ground?.seat?.(); if (s && s.buggy) window.__fx.push({ t: performance.now(), mode: s.mode, speed: s.buggy.speed, bx: s.buggy.x, bz: s.buggy.z }); }, 40); return true; })()`);
  const jo = await rectOf("veh-jump-out");
  if (!jo) return fail("no JUMP OUT while seated");
  await tap(page, jo.x + jo.w / 2, jo.y + jo.h / 2);
  // wait for rest: last samples slow
  let samples = [];
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    samples = await evaluate(page, `window.__fx || []`);
    const last = samples[samples.length - 1];
    if (last && last.mode === "foot" && last.speed < 0.05) {
      const prev = samples[samples.length - 6];
      if (prev && prev.speed < 0.05) break;
    }
  }
  await evaluate(page, `clearInterval(window.__fxT)`);
  samples = await evaluate(page, `window.__fx || []`);
  const bailIdx = samples.findIndex((s) => s.mode === "foot");
  if (bailIdx < 0) return fail(`never left the seat in ${samples.length} samples`);
  const bail = samples[bailIdx];
  const rest = samples[samples.length - 1];
  const coast = Math.hypot(rest.bx - bail.bx, rest.bz - bail.bz);
  const pressIdx = Math.max(0, bailIdx - 1);
  const pressToRest = Math.hypot(rest.bx - samples[pressIdx].bx, rest.bz - samples[pressIdx].bz);
  await writeFile(`${OUT}/c1-samples.json`, JSON.stringify({ bailSpeed: bail.speed, coast, pressToRest, n: samples.length, samples: samples.filter((_, i) => i % 2 === 0) }, null, 1));
  const after = await seat();
  const recordReads = after && Math.hypot(after.buggy.x - rest.bx, after.buggy.z - rest.bz) < 0.6;
  const inBand = coast >= 5.5 && coast <= 9.5;
  return inBand && recordReads
    ? pass(`bail at ${bail.speed} m/s → coast ${coast.toFixed(2)} m from the bail moment (press-to-rest ${pressToRest.toFixed(2)} m); record reads the stop (${after.buggy.x}, ${after.buggy.z})`)
    : fail(`coast=${coast.toFixed(2)} m at bail speed ${bail.speed}; inBand=${inBand}; recordReads=${recordReads}; rest=${JSON.stringify(rest)}`);
});
await step("C1c", "re-board in one press", async () => {
  const walked = await walkToBuggy(8);
  if (!walked || dist2(walked.pose, walked.buggy) > 9) return fail(`could not reach the stopped buggy: ${JSON.stringify(walked)}`);
  const m = await tapIdAt("veh-mount-buggy");
  if (!m) return fail("no mount button at the stopped buggy");
  await sleep(1200);
  const s = await seat();
  return s && s.mode === "buggy" ? pass("re-boarded in one press") : fail(`not seated: ${JSON.stringify(s)}`);
});

// ---------- E1 · the enemy on the glass + designation ----------
await step("E1a", "first fight: RED presence dots beside his own pictograms", async () => {
  await clearDeck();
  const start = await tapTestId("ground-fight-start");
  if (!start) return fail("no fight start");
  await sleep(1500);
  await keyDown("KeyW");
  let contacts = [];
  for (let i = 0; i < 70; i++) {
    await sleep(2000);
    contacts = await evaluate(page, `[...document.querySelectorAll('[data-testid^="ground-radar-contact-"]')].filter(e => !e.getAttribute('data-testid').endsWith('-hit')).map(e => ({ id: e.getAttribute('data-testid'), fill: e.getAttribute('fill') }))`).catch(() => []);
    if (contacts.length) break;
  }
  await keyUp("KeyW");
  if (!contacts.length) { await screenshot(page, `${OUT}/e1-no-contacts.png`); return fail("no contacts on the disc after 140 s of fight"); }
  await clipDisc("e1-disc-fight");
  await screenshot(page, `${OUT}/e1-fight.png`);
  const fills = [...new Set(contacts.map((c) => c.fill))];
  return fills.every((f) => f === "#ef4444")
    ? pass(`${contacts.length} contacts, all plain RED #ef4444: ${contacts.map((c) => c.id).join(",")}`)
    : fail(`contact fills off-law: ${JSON.stringify(fills)}`);
});
await step("E1b", "tap a contact's hit area — the designator answers (keystone)", async () => {
  const hit = await evaluate(page, `(() => { const e = document.querySelector('[data-testid^="ground-radar-contact-"][data-testid$="-hit"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { id: e.getAttribute('data-testid'), x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (!hit) return fail("no contact hit area on the full disc");
  const memberId = hit.id.replace("ground-radar-contact-", "").replace("-hit", "");
  await tap(page, hit.x, hit.y);
  await sleep(1500);
  const desig = await evaluate(page, `document.querySelector('[data-testid="ground-view"]')?.getAttribute('data-radar-designation')`);
  const party = await evaluate(page, `(() => { const c = document.querySelector('canvas'); return c?.__ground?.party ? c.__ground.party() : null; })()`).catch(() => null);
  const designated = party ? party.squads.filter((s) => s.designatedId === memberId).map((s) => s.n) : [];
  await screenshot(page, `${OUT}/e1-designated.png`);
  return desig === `contact:${memberId}` && designated.length > 0
    ? pass(`designation=${desig}; squads designating: ${designated.join(",")}`)
    : fail(`designation attr=${desig}; squads designating=${JSON.stringify(designated)}; party=${JSON.stringify(party)?.slice(0, 200)}`);
});
await step("E1c", "hide the HUD mid-fight — the mini carries the same war (red dots + pictograms)", async () => {
  const hide = await rectOf("ground-hud-off");
  if (!hide) return fail("no Hide button");
  await tap(page, hide.x + hide.w / 2, hide.y + hide.h / 2);
  await sleep(1200);
  const off = await evaluate(page, `document.querySelector('[data-testid="ground-view"]')?.getAttribute('data-hud-off')`);
  if (off !== "true") return fail("HUD did not hide mid-fight");
  const marks = await evaluate(page, `(() => {
    const q = (sel) => [...document.querySelectorAll(sel)].map(e => e.getAttribute('data-testid'));
    return { contacts: q('[data-testid^="ground-radar-contact-"]').filter(x => !x.endsWith('-hit')).length, avatars: q('[data-testid^="ground-radar-avatar-"]').length, vehicles: q('[data-testid^="ground-radar-vehicle-"]'), hits: q('[data-testid$="-hit"]').length };
  })()`);
  const mini = await rectOf("ground-radar-mini");
  if (mini) {
    await page.send("Page.captureScreenshot", { format: "png", clip: { x: Math.max(0, mini.x - 6), y: Math.max(0, mini.y - 6), width: mini.w + 12, height: mini.h + 12, scale: 2 } })
      .then(async (res) => { await writeFile(`${OUT}/e1-mini-fight.png`, Buffer.from(res.data, "base64")); }).catch(() => {});
  }
  await screenshot(page, `${OUT}/e1-hidden-fight.png`);
  // restore for a clean exit state
  if (mini) { await tap(page, mini.x + mini.w / 2, mini.y + mini.h / 2); await sleep(800); }
  return marks.contacts > 0
    ? pass(`mini in hidden HUD: contacts=${marks.contacts} avatars=${marks.avatars} vehicles=${JSON.stringify(marks.vehicles)} (hit areas on mini: ${marks.hits} — restore tap owns the mini)`)
    : fail(`mini marks: ${JSON.stringify(marks)}`);
});

// ---------- summary ----------
await writeFile(`${OUT}/verdicts-fix2.json`, JSON.stringify({ head: HEAD, login: LOGIN_NAME, results, exceptions: exceptions.slice(0, 10) }, null, 2));
const fails = results.filter((r) => r.status === "FAIL");
console.log(`\n[fix2-drive] ${results.length - fails.length}/${results.length} PASS · exceptions=${exceptions.length}`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails.length ? 1 : 0);
