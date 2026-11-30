// weapons-drive.mjs — WEAPONS & ARMOR WAVE 2, the glass proof
// (Nov 22 2026). One drive, the wave's whole claim on real glass:
// a Draconian FRIGATE at 720x1640, dials 0.3, Classic —
//   · the gun rows carry the catalogue card (class · damage word);
//   · the HEAVY row speaks its gate line before any tap (Button Law);
//   · a MEDIUM gun fits the frigate; the HEAVY fit is refused in
//     plain words at the same door;
//   · armor kind work: Tier 2, then Ablative — the fit result names
//     the kind and the full 300-point soak pool;
//   · the loadout ledger reads the judged fit back: Ablative ·
//     Tier 2, pool 300, the rocket's card (Medium · Explosive ·
//     900 m), and the chaingun's card carrying the Draconian
//     kinetic bend in damage (0.045 -> 0.052).
// Bind .173/CDP 9803 (this crew's glass).
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

process.env.FLOW_CDP_PORT = "9803";
process.env.FLOW_BIND_IP = "127.0.0.173";
const { launchChrome, CDP, attachPage, evaluate, emulate, tap } = await import("./lib.mjs");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-weapons-armor/", import.meta.url).pathname;
const PORT = 4875;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-weapons";
const PW = "test1234";
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();

const exceptions = [];
let externalPings = 0;
const results = [];
let page;
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[wa] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
function note(name, detail = "") {
  results.push({ name, ok: true, detail: `NOT REACHED — ${detail}` });
  console.log(`[wa] NOTE  ${name} — NOT REACHED: ${detail}`);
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
  console.log(`[wa] waitFor TIMEOUT: ${label}`);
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
execFileSync("bun", ["flow-check/weapons-seed.mjs"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, WORLD_ID: "draconians-world" } });
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[wa] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: "127.0.0.173" } });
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
    console.log(`[wa] LIVE-EXC: ${text}`);
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    exceptions.push(`NATIVE DIALOG (${msg.params.type}): ${(msg.params.message || "").slice(0, 120)}`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});


// ---------- the run ----------
// The road: the LOADOUT DESK (at base — the cranes lift; the field
// gates sleep). Run 2 proved the seat road stands (boarded, the
// loadout read rendered from the pilot's seat, the heavy row's gate
// line + the class refusal both spoke) — and proved the field
// gates refuse field fits exactly as ruled ("Not at speed", "Armor
// kind is yard work"), so the fitting legs ride the desk, the
// surface the wave names first.
const logged = await loginAs("weapvet");
check("login", logged);
if (logged) {
  await patchDevice({ groundEngine: "classic", hudScale: 0.3, hudText: 0.3, radarScale: 0.3 });
  await dismissOverlays(3);
  const tabBtn = await waitFor(async () => (await findBtn(/Loadout/i).catch(() => null)), 30000, "loadout tab");
  check("loadout-tab", !!tabBtn);
  if (tabBtn) {
    await T(tabBtn.x, tabBtn.y);
    await sleep(2500);
    const deskBtn = await waitFor(async () => (await byTestId("ship-loadout-desk-open")) ?? null, 20000, "ship loadout desk door");
    check("desk-door", !!deskBtn);
    if (deskBtn) {
      // Open HER window and work INSIDE it: the desk grid below
      // carries a twin fit body with the same testids (run 3's taps
      // hit the buggy's rows — a probe defect, audited and fixed
      // here by scoping every tap and read to the window's body).
      await tapTidClick("ship-loadout-desk-open");
      const winUp = await waitFor(async () => (await testIdPresent("ship-loadout-body")) ? true : null, 20000, "ship loadout window");
      check("loadout-window", !!winUp);
      await dismissPopups();
      const tapInWin = async (tid) => {
        const ok = await evaluate(page, `(() => { const root = document.querySelector('[data-testid="ship-loadout-body"]'); if (!root) return false; const el = root.querySelector('[data-testid="${tid}"]'); if (!el) return false; el.scrollIntoView({ block: 'center', inline: 'center' }); el.click(); return true; })()`).catch(() => false);
        await sleep(700);
        return ok;
      };
      const winText = (tid, n = 600) => evaluate(page, `(() => { const root = document.querySelector('[data-testid="ship-loadout-body"]'); if (!root) return null; const el = root.querySelector('[data-testid="${tid}"]'); return el ? (el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, ${n}) : null; })()`).catch(() => null);
      const body0 = await elText("ship-loadout-body", 1500);
      check("loadout-frigate", !!body0 && /Frigate/i.test(body0), body0 ? body0.slice(0, 200) : "loadout body missing");

      // GUN SECTION — the gate line stands on the heavy row before any tap.
      await tapInWin("vehicle-tab-gun");
      await sleep(900);
      const gunText = await winText("vehicle-fit-ship", 4000);
      check("heavy-row-gate-line", !!gunText && /HEAVY/.test(gunText) && /LIGHT–MEDIUM/.test(gunText), gunText ? gunText.slice(0, 300) : "fit body missing");
      check("gun-row-card", !!gunText && /Medium · Explosive/.test(gunText), gunText ? gunText.slice(0, 300) : "fit body missing");

      // FIT the MEDIUM — a frigate may, at base the cranes lift.
      await tapInWin("vehicle-gun-rocket-turret");
      await sleep(1500);
      const r1 = await winText("vehicle-fit-result", 400);
      check("fit-medium-ok", !!r1 && /Rocket Turret.*fitted/.test(r1), r1 ?? "no result");
      // TRY the HEAVY — the class gate refuses in plain words.
      await tapInWin("vehicle-gun-thunder-turret");
      await sleep(1500);
      const r2 = await winText("vehicle-fit-result", 500);
      check("fit-heavy-refused", !!r2 && /HEAVY/.test(r2) && /LIGHT–MEDIUM/.test(r2), r2 ?? "no result");
      await shot("gun-gate");

      // ARMOR — tier 2, then the kind: Ablative, pool 300.
      await tapInWin("vehicle-tab-armor");
      await sleep(900);
      await tapInWin("vehicle-tier-2");
      await sleep(1500);
      await tapInWin("vehicle-kind-ablative");
      await sleep(1500);
      const r3 = await winText("vehicle-fit-result", 500);
      check("fit-ablative-pool", !!r3 && /ablative/i.test(r3) && /300/.test(r3), r3 ?? "no result");
      await shot("armor-kind");

      // THE READ — the ledger reads the judged fit back.
      const armorRow = await winText("ship-loadout-armor", 300);
      check("read-armor-kind", !!armorRow && /Ablative/.test(armorRow) && /Tier 2/.test(armorRow), armorRow ?? "armor row missing");
      const poolRow = await winText("ship-loadout-pool", 300);
      check("read-pool", !!poolRow && /300/.test(poolRow), poolRow ?? "pool row missing");
      const card1 = await winText("ship-loadout-gun-card", 300);
      check("read-gun-card-medium", !!card1 && /Medium/.test(card1) && /Explosive/.test(card1) && /900 m/.test(card1), card1 ?? "gun card missing");

      // THE BEND — fit the chaingun; her card damage is the bent 0.052.
      await tapInWin("vehicle-tab-gun");
      await sleep(900);
      await tapInWin("vehicle-gun-chaingun");
      await sleep(1500);
      const card2 = await winText("ship-loadout-gun-card", 300);
      check("read-kinetic-bend", !!card2 && /Light/.test(card2) && /Kinetic/.test(card2) && /0\.052/.test(card2), card2 ?? "gun card missing");
      await shot("gun-card-bend");
    }
  }
}
console.log(`[wa] exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 6)) console.log(`[wa] EXC ${e}`);
const fails = results.filter((r) => !r.ok).length;
console.log(`[wa] DONE ${results.length - fails}/${results.length} pass`);
process.exit(0);
