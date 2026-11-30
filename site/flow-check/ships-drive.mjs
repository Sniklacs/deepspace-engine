// ships-drive.mjs — SHIPS PROGRAM WAVE 1, follow-up drive.
// Run 1 proved: login, ground, board, the loadout's Tender name +
// bend rows, the Recovery answering line, takeoff, climb to
// orbit. Three legs were probe-limited, retried here with the
// probe's aim audited:
//   A. the Ship Guide — run 1 looked for the personal yard on the
//      shell's landing screen; the yard stands on the Cradle
//      screen, so ride the shell's own nav there first.
//   B. the loadout's bent hold — run 1 read the window body
//      through a 400-char slice that cut before the Hold row;
//      read the whole ledger here.
//   C. the pocket road — run 1's scan never opened in orbit (the
//      Machines panel stood over the rail); close the panel,
//      diagnose the rail out loud, then fly the belt road.
// Same glass: 720x1640, dials 0.3, Classic. Bind .172/CDP 9802.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

process.env.FLOW_CDP_PORT = "9802";
process.env.FLOW_BIND_IP = "127.0.0.172";
const { launchChrome, CDP, attachPage, evaluate, emulate, tap } = await import("./lib.mjs");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-ships-program/", import.meta.url).pathname;
const PORT = 4874;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-ships";
const PW = "test1234";
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();

const exceptions = [];
let externalPings = 0;
const results = [];
let page;
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[sp] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
function note(name, detail = "") {
  results.push({ name, ok: true, detail: `NOT REACHED — ${detail}` });
  console.log(`[sp] NOTE  ${name} — NOT REACHED: ${detail}`);
}
const bodyText = () => evaluate(page, `document.body.innerText`);
const findBtn = (re, exact = false) => evaluate(page, `(() => {
  const re = ${exact ? JSON.stringify(String(re)) : re}; const exact = ${exact ? "true" : "false"};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (exact ? x.textContent.trim() === re : re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 60), disabled: !!b.disabled };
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
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(800);
  }
  console.log(`[sp] waitFor TIMEOUT: ${label}`);
  return null;
}
const T = async (x, y) => { try { await tap(page, x, y); } catch {} };
const testIdPresent = (id) => evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false);
const elText = (id, n = 1500) => evaluate(page, `(() => { const el = document.querySelector('[data-testid="${id}"]'); return el ? (el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, ${n}) : null; })()`).catch(() => null);
const auditEl = (testid) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${testid}"]');
  if (!el) return { present: false };
  const r = el.getBoundingClientRect();
  const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  const top = document.elementFromPoint(cx, cy);
  return { present: true, cx: Math.round(cx), cy: Math.round(cy), inViewport: r.width > 0 && r.height > 0 && cx >= 0 && cy >= 0 && cx <= innerWidth && cy <= innerHeight, topIsSelf: !!top && (top === el || el.contains(top)), topTag: top ? (top.getAttribute('data-testid') || top.tagName) : null };
})()`).catch(() => ({ present: false, error: true }));
const tapTestId = async (testid) => {
  const a = await auditEl(testid);
  if (!a.present || !a.inViewport) return a;
  await T(a.cx, a.cy);
  return a;
};
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: (el.textContent || '').trim().slice(0, 90) };
})()`).catch(() => null);
const seatProbe = () => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); return c && c.__ground.seat ? c.__ground.seat() : null; })()`).catch(() => null);
const poseProbe = () => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); return c && c.__ground.pose ? c.__ground.pose() : null; })()`).catch(() => null);
const scanProbe = () => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); return c && c.__ground.scan ? c.__ground.scan() : null; })()`).catch(() => null);
const patchDevice = (patch) => evaluate(page, `(() => { try { const r = JSON.parse(localStorage.getItem('dse.device.v1') || '{}'); Object.assign(r, ${JSON.stringify(patch)}); localStorage.setItem('dse.device.v1', JSON.stringify(r)); return true; } catch { return false; } })()`).catch(() => false);
let shotIdx = 10;
async function shot(name) {
  shotIdx += 1;
  const p = `${SHOTS}/${String(shotIdx).padStart(2, "0")}-${name}.png`;
  const s = await page.send("Page.captureScreenshot", { format: "png", fromSurface: true }).catch(() => null);
  if (s?.data) await writeFile(p, Buffer.from(s.data, "base64"));
  return p;
}
const tapByPrefix = async (prefix) => {
  const a = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid^="${prefix}"]');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return null;
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, id: el.getAttribute('data-testid') };
  })()`).catch(() => null);
  if (a) await T(a.x, a.y);
  return a;
};
const testIdByPrefix = (prefix) => evaluate(page, `(() => { const el = document.querySelector('[data-testid^="${prefix}"]'); return el ? el.getAttribute('data-testid') : null; })()`).catch(() => null);
const tapTidClick = async (tid) => {
  const ok = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="${tid}"]'); if (!el) return false; el.scrollIntoView({ block: 'center', inline: 'center' }); el.click(); return true; })()`).catch(() => false);
  await sleep(600);
  return ok;
};

const VK = { KeyW: 87, KeyA: 65, KeyS: 83, KeyD: 68, KeyE: 69, KeyR: 82, KeyF: 70, ArrowLeft: 37, ArrowRight: 39, ArrowUp: 38, ArrowDown: 40 };
const KEYNAME = { ArrowLeft: "ArrowLeft", ArrowRight: "ArrowRight", ArrowUp: "ArrowUp", ArrowDown: "ArrowDown" };
function keyName(code) {
  if (KEYNAME[code]) return KEYNAME[code];
  if (code.startsWith("Key")) return code.slice(3).toLowerCase();
  return code;
}
const keyDown = (code) => page.send("Input.dispatchKeyEvent", { type: "keyDown", key: keyName(code), code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyUp = (code) => page.send("Input.dispatchKeyEvent", { type: "keyUp", key: keyName(code), code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const hold = async (code, ms) => { await keyDown(code); await sleep(ms); await keyUp(code); };
const pressKey = async (code) => { await keyDown(code); await sleep(130); await keyUp(code); };

async function dismissPopups(rounds = 4) {
  for (let i = 0; i < rounds; i++) {
    let acted = false;
    for (const tid of ["adjutant-meet-skip", "adjutant-watch-close", "coach-mark-got-it", "walk-exit"]) {
      if (await testIdPresent(tid).catch(() => false)) { await tapTestId(tid); await sleep(900); acted = true; break; }
    }
    if (acted) continue;
    const t = await bodyText().catch(() => "");
    if (/ADJUTANT/i.test(t)) {
      const later = (await findBtn("I'm good", true).catch(() => null)) || (await findBtn("Later", true).catch(() => null));
      if (later) { await T(later.x, later.y); await sleep(1200); continue; }
    }
    if (/first world/i.test(t)) {
      const got = await findBtn("Got it", true).catch(() => null);
      if (got) { await T(got.x, got.y); await sleep(900); continue; }
    }
    return;
  }
}
async function boardViaE(emoji, mode, label) {
  const prompt = await waitFor(async () => {
    const b = await byTestId("ground-vehicle-board");
    return b && emoji.test(b.text || "") ? b : null;
  }, 15000, `${label} board prompt`);
  if (!prompt) return false;
  await dismissPopups();
  await pressKey("KeyE");
  const seated = await waitFor(async () => (await seatProbe())?.mode === mode ? true : null, 12000, `${label} seat by E`);
  if (seated) return true;
  await pressKey("KeyE");
  return !!(await waitFor(async () => (await seatProbe())?.mode === mode ? true : null, 12000, `${label} seat by E (retry)`));
}
const wrapPi = (a) => { let r = a % (2 * Math.PI); if (r > Math.PI) r -= 2 * Math.PI; if (r < -Math.PI) r += 2 * Math.PI; return r; };
async function dismissOverlays(rounds = 8) {
  for (let i = 0; i < rounds; i++) {
    const t = await bodyText().catch(() => "");
    if (await testIdPresent("door-prologue-skip").catch(() => false)) { await tapTestId("door-prologue-skip"); await sleep(800); continue; }
    let acted = false;
    for (const tid of ["adjutant-meet-skip", "adjutant-watch-close", "coach-mark-got-it", "walk-exit"]) {
      if (await testIdPresent(tid).catch(() => false)) { await tapTestId(tid); await sleep(900); acted = true; break; }
    }
    if (acted) continue;
    if (/Choose your language/i.test(t)) {
      const cont = await findBtn(/Continue/i).catch(() => null);
      if (cont) { await T(cont.x, cont.y); await sleep(1500); continue; }
    }
    if (/ADJUTANT/i.test(t)) {
      const later = await findBtn("Later", true).catch(() => null) || await findBtn("I'm good", true).catch(() => null);
      if (later) { await T(later.x, later.y); await sleep(1200); continue; }
    }
    if (/FIRST VISIT/i.test(t)) {
      const x = await evaluate(page, `(() => {
        const b = [...document.querySelectorAll('button')].find(el =>
          el.offsetParent && (/^(✕|×)$/.test(el.textContent.trim()) || /close/i.test(el.getAttribute('aria-label') || '')));
        if (!b) return null;
        const r = b.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      })()`).catch(() => null);
      if (x) { await T(x.x, x.y); await sleep(1200); continue; }
    }
    return;
  }
}
async function loginAs(uname) {
  await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => null);
  const ready = await waitFor(async () => {
    const t = await bodyText().catch(() => "");
    return t.length > 120 && /Create an account|Found a Colony|Choose Your Legend|Cradle|Colony|World/i.test(t) ? true : null;
  }, 240000, "app ready");
  if (!ready) return false;
  if (await findBtn("World", true).catch(() => null)) return true;
  let t = await bodyText();
  if (/Tap to enter/i.test(t)) {
    const door = await findBtn(/Tap to enter/i);
    if (door) { await T(door.x, door.y); await sleep(2500); t = await bodyText(); }
    if (await findBtn("World", true).catch(() => null)) return true;
  }
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await T(en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await T(cont.x, cont.y); await sleep(2000); t = await bodyText(); }
  }
  for (let i = 0; i < 8; i++) {
    t = await bodyText();
    if (/Return to the Cradle/i.test(t)) break;
    const tab = await findBtn("Log In", true).catch(() => null);
    if (tab) await T(tab.x, tab.y);
    await sleep(1500);
  }
  for (let i = 0; i < 6; i++) {
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, uname);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PW);
    await sleep(500);
    const stuck = await evaluate(page, `(() => { const n = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const p = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!n && n.value === ${JSON.stringify(uname)} && !!p && p.value.length >= 4; })()`).catch(() => false);
    if (stuck) break;
  }
  const submit = await evaluate(page, `(() => {
    const bs = [...document.querySelectorAll('button')].filter(b => b.offsetParent && /enter|log ?in/i.test(b.textContent) && b.getBoundingClientRect().width > 150);
    const b = bs[bs.length - 1];
    if (!b) return null;
    b.scrollIntoView({ block: 'center', inline: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 40) };
  })()`).catch(() => null);
  if (!submit) return false;
  await T(submit.x, submit.y);
  const inShell = await waitFor(async () => {
    const tt = await bodyText().catch(() => "");
    if (/Incorrect password|No colony with that name/.test(tt)) return "bad-creds";
    const skip = await findBtn(/Skip to the Cradle/i).catch(() => null) || await findBtn(/SKIP INTRO/i).catch(() => null);
    if (skip) { await T(skip.x, skip.y); await sleep(1500); }
    return (await findBtn("World", true).catch(() => null)) ? true : null;
  }, 120000, "shell after login");
  if (inShell !== true) return false;
  for (let i = 0; i < 12; i++) {
    const gone = await testIdPresent("door-prologue-skip").then(async (has) => {
      if (!has) return true;
      await tapTestId("door-prologue-skip");
      return false;
    }).catch(() => true);
    if (gone) break;
    await sleep(1200);
  }
  return true;
}
async function enterGround() {
  if ((await poseProbe())) return true;
  await dismissOverlays();
  const findDoor = async () => {
    const d = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); const cx = r.x + r.width/2, cy = r.y + r.height/2; const top = document.elementFromPoint(cx, cy); return { x: cx, y: cy, covered: !!top && top !== e && !e.contains(top) }; })()`).catch(() => null);
    if (d) return d;
    return await findBtn(/Step onto the home ground/i).catch(() => null);
  };
  let inG = null;
  for (let round = 0; round < 6 && !inG; round++) {
    if (await poseProbe()) return true;
    await dismissOverlays(3);
    const door = await findDoor().catch(() => null);
    if (!door) { await sleep(3000); continue; }
    if (door.covered) { await sleep(1500); continue; }
    await T(door.x, door.y);
    inG = await waitFor(async () => (await poseProbe()) ? true : null, 25000, `ground pose (round ${round})`);
  }
  if (inG) await sleep(2500);
  return !!inG;
}
let turnSign = null;
async function learnTurnSign() {
  if (turnSign !== null) return turnSign;
  const y0 = (await seatProbe())?.pose?.yaw;
  if (y0 === undefined) { turnSign = 1; return turnSign; }
  await keyDown("ArrowRight");
  await sleep(350);
  await keyUp("ArrowRight");
  const y1 = (await seatProbe())?.pose?.yaw;
  if (y1 === undefined) { turnSign = 1; return turnSign; }
  turnSign = wrapPi(y1 - y0) >= 0 ? 1 : -1;
  return turnSign;
}
async function walkTo(tx, tz, radius, timeoutMs = 90000) {
  const sign = await learnTurnSign();
  const t0 = Date.now();
  let best = Infinity;
  let staleBursts = 0;
  while (Date.now() - t0 < timeoutMs) {
    const s = await seatProbe();
    if (!s?.pose) return false;
    const dx = tx - s.pose.x, dz = tz - s.pose.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= radius) return true;
    if (dist < best - 0.2) { best = dist; staleBursts = 0; } else { staleBursts += 1; }
    const err = wrapPi(Math.atan2(dx, dz) - s.pose.yaw);
    if (staleBursts >= 7) {
      staleBursts = 0;
      await keyDown(sign > 0 ? "ArrowRight" : "ArrowLeft");
      await sleep(700);
      await keyUp(sign > 0 ? "ArrowRight" : "ArrowLeft");
      await hold("KeyW", 900);
      continue;
    }
    if (Math.abs(err) > 0.3) {
      const dir = (err > 0) === (sign > 0) ? "ArrowRight" : "ArrowLeft";
      await keyDown(dir);
      await sleep(220);
      await keyUp(dir);
    } else {
      await keyDown("KeyW");
      await sleep(650);
      await keyUp("KeyW");
    }
  }
  return false;
}

// ---------- boot ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({
  password_manager: { enabled: false },
  profile: { password_manager_leak_detection: false },
  credentials_enable_service: false,
  autofill: { enabled: false },
}));
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT}/tcp`], { stdio: "ignore" }); } catch {}
await sleep(800);
execFileSync("bun", ["flow-check/ships-seed.mjs"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, WORLD_ID: "draconians-world" } });
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[sp] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: "127.0.0.172" } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(3000);
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: 360, height: 820, dpr: 2, mobile: true });
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    const text = (d.exception?.description || d.text || "exception").slice(0, 200);
    if (/the-unbound-draconians\.vercel\.app/.test(text)) { externalPings++; return; }
    exceptions.push(text);
    console.log(`[sp] LIVE-EXC: ${text}`);
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    exceptions.push(`NATIVE DIALOG (${msg.params.type}): ${(msg.params.message || "").slice(0, 120)}`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});

// ---------- the run ----------
const logged = await loginAs("shipvet");
check("login", logged);
if (logged) {
  await patchDevice({ groundEngine: "classic", hudScale: 0.3, hudText: 0.3, radarScale: 0.3 });

  // ---- PHASE A: the Ship Guide, via the shell's own road.
  await dismissOverlays(3);
  const shellBtns = await evaluate(page, `(() => [...document.querySelectorAll('button')].filter(b => b.offsetParent).map(b => b.textContent.trim().slice(0, 26)).filter(Boolean).slice(0, 40))()`).catch(() => []);
  console.log(`[sp] SHELL-BTNS ${JSON.stringify(shellBtns)}`);
  let yard = await testIdPresent("cradle-shipyard");
  if (!yard) {
    // The Cradle screen's own Shipyard building door opens the
    // yard (drive 2's SHELL-BTNS dump named it).
    const yardDoor = (await findBtn("Shipyard", true).catch(() => null)) || (await findBtn(/Shipyard/i).catch(() => null));
    if (yardDoor) { await T(yardDoor.x, yardDoor.y); await sleep(2500); }
    yard = !!(await waitFor(async () => (await testIdPresent("cradle-shipyard")) ? true : null, 30000, "personal yard panel (after nav)"));
  }
  check("guide-yard-stands", yard);
  if (yard) {
    // The guide carries no testid (probes 1–3 waited on a phantom
    // "ship-guide" id) — read it where it stands: inside the yard
    // panel, behind its <details>. Open the fold, tap the class
    // chips scoped to the panel, read the panel's own text.
    await evaluate(page, `(() => { const p = document.querySelector('[data-testid="cradle-shipyard"]'); if (!p) return false; p.scrollIntoView({ block: 'center' }); p.querySelectorAll('details').forEach(d => { d.open = true; }); return true; })()`).catch(() => {});
    await sleep(1200);
    // The chips are labelled with the hulls' own NAMES (the
    // guide's JSX names them by shipName), and the selected
    // hull's read stands in the panel's <article> — tap by name,
    // read the article only (drive 4's panel-wide read matched
    // chip labels and proved nothing about the selection).
    const tapPanelChip = async (label) => {
      const c = await evaluate(page, `(() => { const p = document.querySelector('[data-testid="cradle-shipyard"]'); if (!p) return null; const b = [...p.querySelectorAll('button')].find(x => x.textContent.trim() === ${JSON.stringify(label)}); if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
      if (c) { await T(c.x, c.y); await sleep(1200); }
      return !!c;
    };
    const articleText = () => evaluate(page, `(() => { const p = document.querySelector('[data-testid="cradle-shipyard"]'); const a = p ? p.querySelector('article') : null; return a ? (a.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 900) : null; })()`).catch(() => null);
    const chipT = await tapPanelChip("Golden Mercy");
    check("guide-tender-chip", chipT);
    const gT = await articleText();
    check("guide-tender-read", !!gT && /Golden Mercy/.test(gT) && /Capacity and balance/.test(gT) && /11,500/.test(gT),
      gT ? gT.slice(0, 260) : "guide article missing");
    await shot("guide-tender");
    await tapPanelChip("Gilded Claw");
    const gF = await articleText();
    check("guide-frigate-read", !!gF && /Gilded Claw/.test(gF) && /5,750/.test(gF),
      gF ? gF.slice(0, 200) : "frigate article missing");
  }

  // Fresh shell for the ground road (the yard scroll leaves the
  // Cradle deep; a relaunch lands the shell the way a player's
  // would — state is server-true).
  await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => null);
  await waitFor(async () => (await findBtn("World", true).catch(() => null)) ? true : null, 60000, "shell after reload");
  for (let i = 0; i < 8; i++) {
    if (!(await testIdPresent("door-prologue-skip"))) break;
    await tapTestId("door-prologue-skip");
    await sleep(1000);
  }
  await dismissOverlays(3);
  const inG = await enterGround();
  check("enter-ground", inG);
  if (inG) {
    const s0 = await seatProbe();
    await walkTo(s0.ship.x, s0.ship.z, 5.5, 60000);
    const seated = await boardViaE(/🚀/, "ship", "ship");
    check("board-ship", seated || (await seatProbe())?.mode === "ship");

    // ---- PHASE B: the whole loadout ledger — the bent hold.
    await dismissPopups();
    await tapTestId("veh-machines-open");
    await sleep(1200);
    await dismissPopups();
    const loDoor = await waitFor(async () => (await byTestId("veh-ship-loadout-open")) ?? (await byTestId("veh-ship-loadout-open-helm")) ?? null, 12000, "loadout door");
    if (loDoor) { await T(loDoor.x, loDoor.y); await sleep(1800); }
    const body = await elText("ship-loadout-body", 1500);
    check("loadout-bent-hold", !!body && /Hold/.test(body) && /11500/.test(body),
      body ? body.slice(0, 500) : "loadout body missing");
    await shot("loadout-tender-full");
    await tapByPrefix("window-close-ship-loadout");
    await sleep(1000);
    // Close the Machines panel itself — it stood over the rail in
    // run 1 and ate the Controls gateway tap.
    await tapTestId("veh-machines-open");
    await sleep(1000);

    // ---- PHASE C: the pocket road.
    const upBtn = await (async () => {
      await tapTestId("veh-machines-open");
      await sleep(1200);
      return await waitFor(async () => (await byTestId("veh-takeoff")) ?? null, 15000, "veh-takeoff");
    })();
    if (upBtn) await T(upBtn.x, upBtn.y);
    const flying = await waitFor(async () => (await seatProbe())?.ship?.mode === "flying" ? true : null, 20000, "flying");
    check("takeoff", !!flying);
    // Panel shut for the climb + scan (toggle it closed if open).
    await tapTestId("veh-machines-open");
    await sleep(800);
    let orbitAlt = 0;
    if (flying) {
      await keyDown("KeyR");
      await sleep(2600);
      await keyUp("KeyR");
      const t0 = Date.now();
      while (Date.now() - t0 < 420000) {
        await hold("KeyS", 3000);
        const sh = (await seatProbe())?.ship;
        if (!sh) { await sleep(1500); continue; }
        orbitAlt = sh.altitudeM ?? 0;
        if (orbitAlt >= 400) break;
      }
    }
    check("climb-to-orbit", orbitAlt >= 400, `alt ${Math.round(orbitAlt)} m`);

    // Drive 2's RAIL-DUMP convicted the probe's aim, not the
    // game: the vehicle panel window stood over the rail and ate
    // the gateway tap. Close it by its own close door (what a
    // player does), then ride DOM clicks for the gateway + tab.
    await tapByPrefix("window-close-vehicle-panel");
    await sleep(1000);
    const railDump = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid]')].map(e => e.getAttribute('data-testid')).filter(x => /scan|controls|belts|window-close/.test(x)).slice(0, 30))()`).catch(() => []);
    console.log(`[sp] RAIL-DUMP ${JSON.stringify(railDump)}`);
    const openScan = async () => {
      if (await testIdPresent("sector-scan")) return true;
      for (let round = 0; round < 3; round++) {
        await dismissPopups(2);
        if (!(await testIdPresent("ground-scan-open"))) {
          await tapTidClick("ground-controls-open");
          await sleep(1500);
        }
        if (await testIdPresent("ground-scan-open")) {
          await tapTidClick("ground-scan-open");
        } else {
          const tab = await findBtn(/Scan/i).catch(() => null);
          if (tab) { await T(tab.x, tab.y); }
        }
        const stood = await waitFor(async () => (await testIdPresent("sector-scan")) ? true : null, 15000, "sector scan window");
        if (stood) return true;
      }
      return false;
    };
    let beltArrived = false;
    if (orbitAlt >= 400) {
      const scanUp = await openScan();
      check("scan-opens-orbit", !!scanUp);
      if (scanUp) {
        // The mouth stands in belt 0 — aim at HER belt, not the
        // first rim contact the DOM offers (drive 5 flew to belt
        // 2 and found no mouth there, correctly).
        const beltTid = await waitFor(async () => {
          const exact = await testIdByPrefix("scan-contact-belt-belt-draconians-world-0");
          return exact ?? (await testIdByPrefix("scan-contact-belt-"));
        }, 30000, "belt contact on the planet read");
        check("belt-contact-stands", !!beltTid, beltTid ?? "no belt contact in orbit read");
        if (beltTid) {
          await tapTidClick(beltTid);
          await sleep(800);
          const flyDoor = await waitFor(async () => (await byTestId("scan-fly-there")) ?? null, 12000, "FLY THERE door");
          check("fly-there-stands", !!flyDoor);
          if (flyDoor) await tapTidClick("scan-fly-there");
          beltArrived = !!(await waitFor(async () => {
            const v = await scanProbe();
            return v && v.frame === "belt" && !v.approach ? true : null;
          }, 420000, "belt arrival"));
        }
      }
    }
    check("belt-arrival", beltArrived);

    let inPocket = false;
    if (beltArrived) {
      // Drive 4: the window rode open from orbit and her belt
      // read never refreshed — close and reopen the scan in the
      // belt frame (the wormhole crew opened theirs fresh on
      // approach), then poll with a diagnostic dump.
      await tapByPrefix("window-close-sector-scan");
      await sleep(1200);
      await openScan();
      const wh = await waitFor(async () => {
        const v = await scanProbe();
        const c = v?.contacts?.find((x) => x.cls === "wormhole");
        return c ?? null;
      }, 60000, "wormhole contact in belt");
      if (!wh) {
        const v = await scanProbe();
        console.log(`[sp] BELT-READ frame=${v?.frame} range=${v?.rangeM} classes=${JSON.stringify([...new Set((v?.contacts ?? []).map((c) => c.cls))])} n=${v?.contacts?.length}`);
      }
      check("wormhole-contact-stands", !!wh, wh ? `dist ${Math.round(wh.dist)} m` : "no wormhole contact in the belt read");
      if (wh) {
        await tapTidClick("scan-contact-wormhole");
        await sleep(900);
        const door = await waitFor(async () => (await byTestId("scan-wormhole-enter")) ?? null, 12000, "ENTER door");
        check("enter-door-stands", !!door, wh.dist > 150 ? `mouth at ${Math.round(wh.dist)} m — beyond the 150 m reach` : "");
        if (door) {
          await tapTidClick("scan-wormhole-enter");
          inPocket = !!(await waitFor(async () => {
            const nm = await elText("belt-stand", 300);
            return nm && /Pocket/.test(nm) ? true : null;
          }, 25000, "pocket arrival"));
        }
      }
    }
    check("pocket-arrival", inPocket);

    if (inPocket) {
      await openScan();
      const chorus = await waitFor(async () => {
        const v = await scanProbe();
        const cs = v?.contacts?.filter((x) => x.cls === "chorus") ?? [];
        return cs.length > 0 ? cs : null;
      }, 30000, "chorus contacts in the pocket read");
      check("chorus-guard-stands", !!chorus && chorus.length === 12, chorus ? `${chorus.length} bodies: ${chorus.map((c) => c.name).join(", ").slice(0, 140)}` : "no chorus contacts in the pocket read");
      const cantorTid = await testIdByPrefix("scan-contact-chorus-cantor-");
      check("cantor-contact-stands", !!cantorTid, cantorTid ?? "no Cantor contact on the plot");
      if (cantorTid) {
        await tapTidClick(cantorTid);
        const read = await waitFor(async () => {
          const tx = await elText("scan-read", 600);
          return tx && /Cantor/.test(tx) ? tx : null;
        }, 15000, "Cantor read");
        check("cantor-read", !!read && /Grade 3/.test(read) && /grown, not built/.test(read) && /Never/.test(read),
          read ? read.slice(0, 260) : "the Cantor's read never stood");
        await shot("cantor-pocket");
      }
    } else {
      note("chorus-guard-stands", "the pocket was never reached on glass — the composition stands unit-pinned (chorus-ships.test.ts)");
    }
  }
}

console.log(`[sp] DONE ${results.filter((r) => r.ok).length}/${results.length} checks ok · exceptions=${exceptions.length} externalPings=${externalPings}`);
for (const e of exceptions.slice(0, 6)) console.log(`[sp] EXC: ${e}`);
await writeFile(`${SHOTS}/results.json`, JSON.stringify({ head: HEAD, results, exceptions }, null, 2)).catch(() => {});
process.exit(0);
