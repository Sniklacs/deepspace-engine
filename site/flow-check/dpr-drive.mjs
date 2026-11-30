// artfix-drive.mjs — GROUND ART FIX crew drive (Nov 8 2026).
//
// Device-faithful: 412×915 CSS, DSF 2.625, per-crew loopback isolation
// (FLOW_BIND_IP 127.0.0.41 · FLOW_PORT 4893 · FLOW_CDP_PORT 9893).
// Seeds a USED device record (moved dials, stored rail/stick homes) via
// addScriptToEvaluateOnNewDocument — Hans's state, not a fresh profile.
// Legs (BEFORE phase): D hot-switch audit/restore/reload · E radar
// kinds · item-4 auto-open audit · F-before dismount · item5-before
// seated look · C fuel read · blink burst · A eye · H lean ·
// I-stranger designation hunt. Frames + verdicts into
// goals/.../files/ground-art-fix-2026-11-08/<phase>/.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const PHASE = process.env.ARTFIX_PHASE || "before";
const OUT = `/home/hatch/workspace/goals/deepspace-engine-game-code/files/dpr-buffer-2026-11-08`;
const PORT = Number(process.env.FLOW_PORT || 4795);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-dpr";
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
    record(id, name, "FAIL", String(err.message || err).slice(0, 260));
    try { await screenshot(page, `${OUT}/fail-${id.replace(/\./g, "_")}.png`); } catch {}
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
const tapTestId = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2, disabled: !!e.disabled }; })()`).catch(() => null);
  if (!el) return null;
  await tap(page, el.x, el.y).catch(() => {});
  return el;
};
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
const inGame = async () => !!(await findBtn("World", true).catch(() => null));
const KEYNAME = { KeyW: "w", KeyA: "a", KeyS: "s", KeyD: "d", KeyH: "h", ShiftLeft: "Shift", Space: " " };
const VK = { KeyW: 87, KeyA: 65, KeyS: 83, KeyD: 68, KeyH: 72, ShiftLeft: 16, Space: 32 };
const keyDown = (code) => page.send("Input.dispatchKeyEvent", { type: "keyDown", key: KEYNAME[code] ?? code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyUp = (code) => page.send("Input.dispatchKeyEvent", { type: "keyUp", key: KEYNAME[code] ?? code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyHold = async (code, ms) => { await keyDown(code); await sleep(ms); await keyUp(code); };
const rectOf = (id) => evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), display: cs.display, opacity: cs.opacity }; })()`).catch(() => null);
const groundProbe = () => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find((x) => x.__ground);
  if (!c || !c.__ground) return null;
  const p = c.__ground;
  const r = c.getBoundingClientRect();
  return { scale: p.scale(), buf: p.buffer ? p.buffer() : null, fps: Math.round(p.fps()), backing: [c.width, c.height], css: [Math.round(r.width), Math.round(r.height)] };
})()`).catch(() => null);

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
  console.log("[artfix] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[artfix] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(3000);
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[dpr] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 160) : "UNREACHABLE"}`);
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();
if (!shellHealth || shellHealth.serverBuild !== HEAD) { console.error(`[dpr] STAMP MISMATCH: health=${shellHealth?.serverBuild} HEAD=${HEAD} — no verdict from this drive`); process.exit(3); }
console.log(`[dpr] stamp asserted: ${HEAD} == HEAD`);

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
// THE USED DEVICE RECORD — moved dials + stored homes, set before any
// page script runs, on every navigation (Hans's state, not a fresh one).
const USED_DEVICE = {
  lang: "en", chosen: true,
  hudScale: 1.3, hudText: 1.2, stickOpacity: 0.5, stickSize: 1.1,
  stickHome: { x: 0.78, y: 0.62 }, railHome: { x: 0.9, y: 0.97 },
  rotSens: 1, autoFire: false, autoRun: false, prologueAutoplay: true,
};
await page.send("Page.addScriptToEvaluateOnNewDocument", {
  source: `try { localStorage.setItem("dse.device.v1", ${JSON.stringify(JSON.stringify(USED_DEVICE))}); } catch (e) {}`,
}).catch(() => {});

const ACCOUNT = "Artfix" + String(Date.now()).slice(-6);

// ---------- Journey 0 — found (house pattern, from graphics-capture) ----------
const openHomeGround = async () => {
  if (await testIdPresent("home-ground-page")) return { ok: true, method: "already-open" };
  const door = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
  if (!door) return { ok: false, method: "no-door" };
  await tap(page, door.x, door.y).catch(() => {});
  if (await waitTestId("home-ground-page", 25000)) return { ok: true, method: "tap" };
  await evaluate(page, `document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]')?.click()`).catch(() => {});
  if (await waitTestId("home-ground-page", 60000)) return { ok: true, method: "dom-click" };
  return { ok: false, method: "neither" };
};
// ---------- LOGIN (fast path): an already-founded account ----------
const LOGIN_NAME = process.env.ARTFIX_LOGIN || "Artfix446233";
const shot = async (p) => { for (let k = 0; k < 3; k++) { try { await screenshot(page, p); return; } catch { await sleep(800); } } };
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReadyL = await waitReady(180000);
await step("LA", "land + sign in as a returning player", async () => {
  if (!firstReadyL) return fail("page never rendered");
  await sleep(2500);
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    // the landing defaults to sign-up; find the sign-in switch
    const sw = await findBtn(/sign in|log in|already/i).catch(() => null);
    if (sw) { await tap(page, sw.x, sw.y); await sleep(1500); t = await bodyText(); }
  }
  const submitLogin = async (name) => {
    const alreadyIn = await evaluate(page, `!!document.querySelector('[data-testid="nav-colony"], [data-testid="cradle-home-ground-door"]')`).catch(() => false);
    if (alreadyIn) return "in"; // a persisted session walks straight in
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, name);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Fl0w!CrewPass");
    await sleep(800);
    // the SUBMIT is the Log In button BELOW the password field (the
    // same words also name the tab above the form — tapping that
    // was the first attempt's whole error)
    const pt = await evaluate(page, `(() => { const pw = [...document.querySelectorAll('input')].find(i => i.type === 'password'); if (!pw) return null; const pr = pw.getBoundingClientRect(); const b = [...document.querySelectorAll('button')].filter(x => /log in|sign in/i.test(x.textContent || "")).map(x => ({ x, r: x.getBoundingClientRect() })).find(({ r }) => r.y > pr.y); if (!b) return null; return { x: b.r.x + b.r.width/2, y: b.r.y + b.r.height/2 }; })()`).catch(() => null);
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
  const ids = await evaluate(page, `[...document.querySelectorAll('[data-testid]')].map(e => e.getAttribute('data-testid')).slice(0, 30).join(',')`).catch(() => "ERR");
  await screenshot(page, `${OUT}/la-after-login.png`);
  return pass(`after login ids=${ids}`);
});
await step("LB", "enter the home ground (instrumented)", async () => {
  // THE PROLOGUE serves at every login (the owner's Nov 8 ruling):
  // skip the film first — it stands over the Cradle's doors.
  for (let i = 0; i < 10; i++) {
    if (!(await testIdPresent("door-prologue-skip").catch(() => false))) break;
    await tapTestId("door-prologue-skip").catch(() => null);
    await sleep(1500);
  }
  // CLEAR THE DECK: walk off whatever stands over the Cradle — the
  // walkthrough cards, the adjutant's appointment, the settings
  // beat — then prove the ground door is actually HITTABLE (nothing
  // modal over its centre) before tapping it. (Probe-aim fix: the
  // first runs tapped through the adjutant's modal and read the
  // miss as an entry failure.)
  const doorHittable = () => evaluate(page, `(() => { const e = document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]'); if (!e) return null; const r = e.getBoundingClientRect(); const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { x: r.x + r.width / 2, y: r.y + r.height / 2, self: !!hit && (hit === e || e.contains(hit)) }; })()`).catch(() => null);
  for (let round = 0; round < 24; round++) {
    const d = await doorHittable();
    if (d && d.self) break;
    const adv = await evaluate(page, `(() => {
      const cand = ['[data-testid="walk-next"]', '[data-testid="adjutant-appoint"]', '[data-testid="walk-skip"]'];
      for (const s of cand) { const e = document.querySelector(s); if (e && e.offsetParent) { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, what: s }; } }
      const card = document.querySelector('[data-testid="walkthrough-card"], [data-testid="adjutant-appointment"], [data-testid="adjutant-meet"]');
      if (card) { const b = [...card.querySelectorAll('button')].find(x => x.offsetParent && /next|skip|appoint|begin|got it|meet|continue|enter|start|later|dismiss|close/i.test(x.textContent || '')) || [...card.querySelectorAll('button')].find(x => x.offsetParent); if (b) { const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, what: 'card-btn:' + b.textContent.trim().slice(0, 24) }; } }
      return null; })()`).catch(() => null);
    if (adv) { await tap(page, adv.x, adv.y).catch(() => {}); await sleep(1100); }
    else await sleep(1500);
  }
  const nav = await tapTestId("nav-colony").catch(() => null);
  if (nav) await sleep(2500);
  let opened = await openHomeGround();
  if (!opened.ok) { await sleep(8000); opened = await openHomeGround(); }
  if (!opened.ok) {
    await shot(`${OUT}/lb-ENTRY-FAIL.png`);
    const ids = await evaluate(page, `[...document.querySelectorAll('[data-testid]')].map(e => e.getAttribute('data-testid')).slice(0, 60).join(',')`).catch(() => "ERR");
    const txt = await evaluate(page, `document.body.innerText.slice(0, 500)`).catch(() => "ERR");
    return fail(`entry failed (${opened.method}); ids=${ids}; text=${JSON.stringify(txt)}`);
  }
  await sleep(5000);
  const probe = await groundProbe();
  await shot(`${OUT}/d01-entry.png`);
  return pass(`ground open (${opened.method}); probe=${JSON.stringify(probe)}`);
});
await step("T3", "settings tab on the ground at DPR-true size", async () => {
  const info = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="ground-settings-open"]'); if (!e) return null; const r = e.getBoundingClientRect(); const cx = r.x + r.width/2, cy = r.y + r.height/2; const hit = document.elementFromPoint(cx, cy); return { cx, cy, hitSelf: !!hit && (hit === e || e.contains(hit)), tag: hit ? (hit.getAttribute('data-testid') || hit.tagName) : null }; })()`).catch(() => null);
  if (!info) return fail("no ground-settings-open tab");
  if (!info.hitSelf) return fail(`elementFromPoint at the tab centre hit ${info.tag}, not the tab`);
  await tap(page, info.cx, info.cy); await sleep(2500);
  const stood = await evaluate(page, `/Screen size, controls and sound/i.test(document.body.innerText)`).catch(() => false);
  await shot(`${OUT}/d00-settings.png`);
  const closer = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /close/i.test(x.getAttribute('aria-label') || '') || (x.offsetParent && x.textContent.trim() === '✕')); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
  if (closer) { await tap(page, closer.x, closer.y); await sleep(1200); }
  return stood ? pass(`tab hit-tests to itself; the sheet stood; closed=${!!closer}`) : fail("the settings sheet never stood after the tap");
});
await step("LC", "fight series: buffer holds the 0.6M pixel-budget size, fps sampled", async () => {
  const start = await tapTestId("ground-fight-start");
  if (!start) return fail("no fight start");
  await sleep(1500);
  await keyDown("KeyW");
  const series = [];
  for (let i = 0; i < 6; i++) {
    await sleep(2800);
    const p = await groundProbe(); series.push(p ? { buf: p.buf, fps: p.fps } : null);
    if (i === 0) await shot(`${OUT}/d02-fight-early.png`);
    if (i === 3) await shot(`${OUT}/d03-fight-mid.png`);
  }
  await keyUp("KeyW");
  await shot(`${OUT}/d04-fight-late.png`);
  // THE PIXEL BUDGET (owner, Nov 9 2026 — 0.8M, amended to 0.6M the
  // same evening): at this harness's 412 CSS px width the budget
  // scale is √(600000/353908) ≈ 1.302, so the buffer is 536 px wide
  // and the probe scale (buffer ÷ full-DPR width) reads ≈0.495.
  const okAll = series.every((s) => s && s.buf && s.buf.w === 536 && s.buf.scale > 0.48 && s.buf.scale < 0.51);
  return okAll ? pass(`series=${JSON.stringify(series)}`) : fail(`buffer drifted: ${JSON.stringify(series)}`);
});
await step("T1", "fire pad: hit-test + hold fires the hero gun", async () => {
  const gp = () => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find((x) => x.__ground); return c && c.__ground ? c.__ground : null; })()`).catch(() => null);
  const info = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="ground-fire"]'); if (!e) return null; const r = e.getBoundingClientRect(); const cx = r.x + r.width/2, cy = r.y + r.height/2; const hit = document.elementFromPoint(cx, cy); return { cx, cy, hitSelf: !!hit && (hit === e || e.contains(hit)), tag: hit ? (hit.getAttribute('data-testid') || hit.tagName) : null }; })()`).catch(() => null);
  if (!info) return fail("no ground-fire pad");
  if (!info.hitSelf) return fail(`elementFromPoint at the pad centre hit ${info.tag}, not the pad`);
  const shots0 = await evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find((x) => x.__ground); const f = c.__ground.fight(); return f ? f.heroShots : -1; })()`).catch(() => -1);
  await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: info.cx, y: info.cy, id: 42 }] }).catch(() => {});
  await sleep(1600);
  await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }).catch(() => {});
  await sleep(400);
  const shots1 = await evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find((x) => x.__ground); const f = c.__ground.fight(); return f ? f.heroShots : -1; })()`).catch(() => -1);
  return shots1 > shots0 ? pass(`pad hit-tests to itself; heroShots ${shots0} -> ${shots1} over a 1.6s hold`) : fail(`pad hit-tests to itself but heroShots did not rise (${shots0} -> ${shots1})`);
});
await step("T2", "designation tap at DPR-true size names the tapped member", async () => {
  const { click } = await import("./lib.mjs");
  const gv = (expr) => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find((x) => x.__gvProbe); if (!c) return null; const g = c.__gvProbe; return (${expr}); })()`).catch(() => null);
  const opener = await tapTestId("ground-optics-open");
  if (!opener) return fail("no optics rail tab");
  await sleep(1200);
  const opt = await gv(`g.optics()`);
  if (opt && !opt.on) return fail(`optics did not open: ${JSON.stringify(opt)}`);
  const seats = (opt && opt.seats) || [];
  const cmd = seats.find((s) => s.commandable);
  if (cmd && opt.selectedId !== cmd.id) { await tapTestId(`ground-optics-seat-${cmd.id}`); await sleep(800); }
  let tapped = null;
  for (let attempt = 0; attempt < 2 && !tapped; attempt++) {
    const members = (await gv(`g.members()`)) || [];
    for (const m of members) {
      if (m.state === "dead") continue;
      const pt = await gv(`g.memberScreen(${JSON.stringify(m.id)})`);
      if (pt) { tapped = { id: m.id, pt }; break; }
    }
    if (!tapped) { await keyHold("KeyW", 2200); }
  }
  if (!tapped) return fail("no live member stood in a pick box on screen");
  await click(page, tapped.pt[0], tapped.pt[1]);
  await sleep(900);
  await shot(`${OUT}/d05-designation.png`);
  const diag = await gv(`g.diag()`);
  const last = diag ? String(diag.last || "") : "";
  return last.includes(tapped.id) ? pass(`tapped ${tapped.id} at [${Math.round(tapped.pt[0])},${Math.round(tapped.pt[1])}]; diag: ${last}`) : fail(`diag after tap: ${last || "(none)"} — tapped ${tapped.id}`);
});

// ---------- summary ----------
await writeFile(`${OUT}/verdicts-dpr.json`, JSON.stringify({ stamp: HEAD, login: LOGIN_NAME, results, exceptions: exceptions.slice(0, 10) }, null, 2));
const fails = results.filter((r) => r.status === "FAIL");
console.log(`\n[dpr] ${results.length - fails.length}/${results.length} PASS · exceptions=${exceptions.length}`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails.length ? 1 : 0);
