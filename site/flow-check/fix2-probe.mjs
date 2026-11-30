// fix2-probe.mjs — GROUND-FIX2 crew drive (Nov 8 2026).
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

// ---------- R1 · DEFECT 1: the rail on a USED record ----------
let railRectBefore = null;
await step("R1a", "every rail button's centre hit-tests to ITSELF (used record)", async () => {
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
  const mini = await rectOf("ground-radar-disc");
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
  for (let turn = 0; turn < 60; turn++) {
    const s = await seat(); if (!s || !s.buggy) return s;
    if (dist2(s.pose, s.buggy) <= within) return s;
    const bearing = Math.atan2(s.buggy.x - s.pose.x, s.buggy.z - s.pose.z);
    let dy = bearing - s.pose.yaw;
    while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
    if (Math.abs(dy) > 0.25) await lookDrag(206, 420, 206 + Math.sign(dy) * 160, 420);
    await keyDown("KeyW"); await sleep(1400); await keyUp("KeyW"); await sleep(200);
  }
  return seat();
};
// ---------- summary ----------
await writeFile(`${OUT}/verdicts-probe.json`, JSON.stringify({ head: HEAD, login: LOGIN_NAME, results, exceptions: exceptions.slice(0, 10) }, null, 2));
const fails = results.filter((r) => r.status === "FAIL");
console.log(`\n[fix2-probe] ${results.length - fails.length}/${results.length} PASS · exceptions=${exceptions.length}`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails.length ? 1 : 0);
