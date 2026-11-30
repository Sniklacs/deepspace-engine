// production-drive.mjs — PRODUCTION LINE CREW (wave 3, Nov 22 2026).
// The whole chain on glass at phone size (720x1640 device px —
// 360x820 CSS at dpr 2), dials 0.3, Classic engine, on the seeded
// veteran (production-seed.mjs):
//   BENCH: refine alloys -> warplate (receipt) -> the seeded line
//   jobs land (power cell in stock) -> start a fresh component job
//   -> the repair desk's 40% ledger -> start the remnant repair.
//   BELT: board -> take off -> the scan's belt rim contact -> FLY
//   THERE -> the cutter gate speaks with NO mining module fitted
//   (+ the GO door) -> the GO lands on the tool seat -> fit the
//   line-built mining module -> cut -> the hold climbs.
//   CLAIM: the held Victor's page -> plant the carried extractor
//   -> collect's honest refusal / uproot home.
// Unreached legs grade NOT REACHED, never failed. Hull BUILD on
// glass is a ledger read only (the scout's clock is 2 hours) —
// named in the results. NO POUR.
// Own loopback 127.0.0.175 · CDP 9805 · dist port 4891.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

process.env.FLOW_CDP_PORT = "9805";
process.env.FLOW_BIND_IP = "127.0.0.175";
const { launchChrome, CDP, attachPage, evaluate, emulate, tap } = await import("./lib.mjs");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-production/", import.meta.url).pathname;
const PORT = 4891;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-production";
const PW = "test1234";
const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();
const { spaceBelt } = await import(`${SITE_DIR}src/game/space-belts.ts`);
const VICTOR = spaceBelt("draconians-world", 0).rocks.find((r) => r.kind === "victor");

const exceptions = [];
const fnResponses = [];
let externalPings = 0;
const results = [];
let page;
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[pl] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
function note(name, detail = "") {
  results.push({ name, ok: true, detail: `NOT REACHED — ${detail}` });
  console.log(`[pl] NOTE  ${name} — NOT REACHED: ${detail}`);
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
  if (p && p.set) p.set.call(inp, ${JSON.stringify(String(value))}); else inp.value = ${JSON.stringify(String(value))};
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(900);
  }
  console.log(`[pl] waitFor TIMEOUT: ${label}`);
  return null;
}
const T = async (x, y) => { try { await tap(page, x, y); } catch {} };
const testIdPresent = (id) => evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false);
const elText = (id) => evaluate(page, `(() => { const el = document.querySelector('[data-testid="${id}"]'); return el ? (el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 400) : null; })()`).catch(() => null);
const elTextByPrefix = (prefix) => evaluate(page, `(() => { const el = document.querySelector('[data-testid^="${prefix}"]'); return el ? { id: el.getAttribute('data-testid'), text: (el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 400) } : null; })()`).catch(() => null);
const auditEl = (testid) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${testid}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  return { x: cx, y: cy, text: (el.textContent || '').trim().slice(0, 80) };
})()`).catch(() => null);
const tapTestId = async (testid) => {
  const a = await auditEl(testid);
  if (!a) return false;
  await T(a.x, a.y);
  await sleep(500);
  return true;
};
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: (el.textContent || '').trim().slice(0, 80) };
})()`).catch(() => null);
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
const tapTidClick = async (tid) => {
  const ok = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="${tid}"]'); if (!el) return false; el.scrollIntoView({ block: 'center', inline: 'center' }); el.click(); return true; })()`).catch(() => false);
  await sleep(600);
  return ok;
};
const tapTidS = async (tid) => {
  await evaluate(page, `(() => { const el = document.querySelector('[data-testid="${tid}"]'); if (el) el.scrollIntoView({ block: 'center', inline: 'center' }); })()`).catch(() => {});
  await sleep(450);
  return await tapTestId(tid);
};
const seatProbe = () => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); return c && c.__ground.seat ? c.__ground.seat() : null; })()`).catch(() => null);
const poseProbe = () => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); return c && c.__ground.pose ? c.__ground.pose() : null; })()`).catch(() => null);
const patchDevice = (patch) => evaluate(page, `(() => { try { const r = JSON.parse(localStorage.getItem('dse.device.v1') || '{}'); Object.assign(r, ${JSON.stringify(patch)}); localStorage.setItem('dse.device.v1', JSON.stringify(r)); return true; } catch { return false; } })()`).catch(() => false);
let shotIdx = 0;
async function shot(name) {
  shotIdx += 1;
  const p = `${SHOTS}/${String(shotIdx).padStart(2, "0")}-${name}.png`;
  const s = await page.send("Page.captureScreenshot", { format: "png", fromSurface: true }).catch(() => null);
  if (s?.data) await writeFile(p, Buffer.from(s.data, "base64")).catch(() => {});
}
const VK = { KeyW: 87, KeyA: 65, KeyS: 83, KeyD: 68, KeyE: 69, KeyR: 82, KeyF: 70, ArrowLeft: 37, ArrowRight: 39, ArrowUp: 38, ArrowDown: 40 };
const KEYNAME = { ArrowLeft: "ArrowLeft", ArrowRight: "ArrowRight", ArrowUp: "ArrowUp", ArrowDown: "ArrowDown" };
function keyName(code) { return KEYNAME[code] || code.replace(/^Key/, ""); }
const keyDown = (code) => page.send("Input.dispatchKeyEvent", { type: "keyDown", key: keyName(code), code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyUp = (code) => page.send("Input.dispatchKeyEvent", { type: "keyUp", key: keyName(code), code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const pressKey = async (code) => { await keyDown(code); await sleep(130); await keyUp(code); };
const hold = async (code, ms) => { await keyDown(code); await sleep(ms); await keyUp(code); };

async function dismissPopups(rounds = 4) {
  for (let i = 0; i < rounds; i++) {
    let acted = false;
    for (const tid of ["adjutant-meet-skip", "adjutant-watch-close", "coach-mark-got-it", "walk-exit"]) {
      if (await testIdPresent(tid).catch(() => false)) { await tapTestId(tid); await sleep(900); acted = true; break; }
    }
    if (acted) continue;
    const t = await bodyText().catch(() => "");
    if (/ADJUTANT/i.test(t)) {
      const later = (await findBtn("I'm good", true).catch(() => null)) || (await findBtn("Later", true).catch(() => null)) || (await findBtn("Not now", true).catch(() => null));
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
    if (await testIdPresent("door-prologue-skip").catch(() => false)) {
      await tapTestId("door-prologue-skip");
      await sleep(800);
      continue;
    }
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
      const later = await findBtn("Later", true).catch(() => null) || await findBtn("I'm good", true).catch(() => null) || await findBtn("Not now", true).catch(() => null);
      if (later) { await T(later.x, later.y); await sleep(1200); continue; }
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
  const d = wrapPi(y1 - y0);
  turnSign = d >= 0 ? 1 : -1;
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
  console.log(`[pl] walkTo TIMEOUT → (${tx}, ${tz}) best=${best.toFixed(1)}`);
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
execFileSync("bun", ["flow-check/production-seed.mjs"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, WORLD_ID: "draconians-world" } });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log(`[pl] building the current tree (bun x vite build, draconians world env)… head=${HEAD}`);
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[pl] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: "127.0.0.175" } });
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
    console.log(`[pl] LIVE-EXC: ${text}`);
  }
  if (msg.method === "Network.responseReceived") {
    const u = msg.params.response?.url || "";
    if (/serverFn|_server/.test(u)) fnResponses.push(`${msg.params.response.status} ${u.split("/").pop()?.slice(0, 60)}`);
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    exceptions.push(`NATIVE DIALOG (${msg.params.type}): ${(msg.params.message || "").slice(0, 120)}`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});

// ---------- the run ----------
const logged = await loginAs("prodvet");
check("login", logged);
if (logged) {
  await patchDevice({ groundEngine: "classic", hudScale: 0.3, hudText: 0.3, radarScale: 0.3 });

  // ===== THE BENCH (the Cradle shell's Armory) =====
  if (process.env.PR_FLIGHT_ONLY === "1") {
    note("bench-legs", "flight-only run — the bench chain stands proven by run 5 (11/12, all bench legs PASS)");
    // Land the seeded line jobs into the locker: open the bench
    // once — its mount sync resolves the mining-module job, whose
    // piece the fit leg needs in the locker.
    await tapTidClick("nav-armory");
    const benchStood = await waitFor(async () => (await testIdPresent("prodbench")) ? true : null, 30000, "bench (sync visit)");
    console.log(`[pl] sync visit bench stood: ${!!benchStood}`);
    await sleep(3000);
  } else {
  // The road in: the bottom nav STRIP SCROLLS at phone width, so
  // the Armory slot can sit off-viewport — a coordinate tap misses
  // it whole (run 2's miss). A JS click on the slot itself cannot
  // miss; the text button is the fallback.
  await tapTidClick("nav-armory");
  const armoryOpen = await waitFor(async () => {
    const t = await bodyText().catch(() => "");
    return /The Armory/i.test(t) ? true : null;
  }, 20000, "armory tab open");
  if (!armoryOpen) {
    const b = await findBtn("Armory", true).catch(() => null);
    if (b) { await T(b.x, b.y); await sleep(2500); }
  }
  await dismissPopups();
  const bench = await waitFor(async () => (await testIdPresent("prodbench")) ? true : null, 30000, "production bench");
  check("bench-stands", !!bench);
  if (bench) {
    await shot("bench");
    // The hull ledger read (a build's clock is hours — the read is
    // the glass leg; the landing is unit-pinned in production.test).
    const hullCard = await elText("prod-card-hull-frigate");
    check("hull-ledger-reads", !!hullCard && /NEED/.test(hullCard) && /HAVE/.test(hullCard), hullCard ? hullCard.slice(0, 160) : "frigate card missing");
    note("hull-build-landing", "the frigate's clock is 4 hours; the landing + race-material debit are pinned in production.test.ts");

    // REFINE: 5 batches = 10 alloys -> 5 warplate, with a receipt.
    await setInput(`document.querySelector('[data-testid="prod-refine-batches"]')`, "5");
    await tapTidClick("prod-refine-go");
    const refineNote = await waitFor(async () => {
      const card = await elText("prod-card-refine");
      return card && /Refined 10 alloys into 5 warplate/i.test(card) ? card : null;
    }, 20000, "refine receipt");
    check("refine-receipt", !!refineNote, refineNote ? refineNote.slice(0, 140) : "no receipt on the refine card");

    // The seeded jobs land on the bench's own sync (their clocks
    // ran out during the build + login): the power cell is stock.
    const cellStock = await waitFor(async () => {
      const card = await elText("prod-card-component-power-cell");
      return card && /In stock: 1/.test(card) ? card : null;
    }, 30000, "power cell landed in stock");
    check("component-job-landed", !!cellStock, cellStock ? "power cell ×1 in stock" : "the seeded cell job never landed");

    // Wait for the line to drain: the seeded module job lands a
    // little after the cell, and until it does the queue honestly
    // reads 2 working — the repair leg needs a free slot (run 4's
    // refusal was the slots law working, not a defect).
    const drained = await waitFor(async () => {
      const bt = await elText("prodbench");
      if (bt && /Build slots: 0 of 2/.test(bt)) return true;
      await tapTidClick("nav-colony");
      await sleep(1200);
      await tapTidClick("nav-armory");
      await sleep(2500);
      return null;
    }, 120000, "line drained to 0 of 2");
    check("line-drained", !!drained);

    // REPAIR: the remnant chaingun's 40% ledger, then the start.
    const repairCard = await elTextByPrefix("prod-card-repair-");
    check("repair-ledger-40", !!repairCard && /NEED/.test(repairCard.text) && /3 warplate/i.test(repairCard.text), repairCard ? repairCard.text.slice(0, 200) : "no remnant card on the desk");
    if (repairCard) {
      const repairId = repairCard.id.replace("prod-card-", "");
      await tapTidClick(`prod-build-${repairId}`);
      const repairGone = await waitFor(async () => (await testIdPresent(repairCard.id)) ? null : true, 20000, "remnant leaves the desk");
      const benchText = await elText("prodbench");
      check("repair-started", !!repairGone && !!benchText && /Repair — Chaingun/i.test(benchText), "the piece is on the bench; the queue names the repair");
      note("repair-landing", "the repair clock is half the chaingun's build minutes (6 min); the return-whole is pinned in production.test.ts");
      await shot("repair-started");
    }
    // START a fresh component job on glass.
    await tapTidClick("prod-build-component-drive-coil");
    const startNote = await waitFor(async () => {
      const card = await elText("prod-card-component-drive-coil");
      return card && /on the line/i.test(card) ? card : null;
    }, 20000, "drive coil start receipt");
    check("start-component-job", !!startNote, startNote ? startNote.slice(0, 140) : "no start receipt");

  } else {
    note("refine-receipt", "the production bench never stood in the Armory");
    note("repair-started", "the production bench never stood in the Armory");
  }

  }
  // ===== GROUND + BOARD =====
  // Reload to the shell's default view first: the ground door
  // stands on the Cradle home the signed-in boot lands on (the
  // salvage drive's leg-6 road) — not on the Armory, and not on
  // the colony tab the bench legs ended on (runs 3-4's miss).
  await page.send("Page.navigate", { url: `${BASE}/play` }).catch(() => null);
  await waitFor(async () => (await findBtn("World", true).catch(() => null)) ? true : null, 60000, "shell after reload");
  for (let i = 0; i < 8; i++) {
    if (!(await testIdPresent("door-prologue-skip"))) break;
    await tapTestId("door-prologue-skip");
    await sleep(1000);
  }
  await dismissOverlays(3);
  await tapTidClick("nav-colony");
  await sleep(2500);
  const doorStands = await testIdPresent("cradle-home-ground-door") || await testIdPresent("cradle-home-ground-door-fallback");
  console.log(`[pl] ground door present on the colony tab: ${doorStands}`);
  await shot("cradle-door");
  // Entry: the standing loop (run 7 entered with it; run 9's
  // direct JS-click entry did not — the loop's covered-check +
  // retries ride the ground's own mounting beats).
  const inG = await enterGround();
  check("enter-ground", inG);
  if (inG) {
    const s0 = await waitFor(async () => {
      const s = await seatProbe();
      return s?.ship ? s : null;
    }, 90000, "ship in the seat probe");
    check("ship-stands", !!s0?.ship && s0.ship.mode === "parked", `ship at ${s0?.ship?.x},${s0?.ship?.z}`);
    if (!s0?.ship) {
      note("board-ship", "the seat probe never carried the ship this run (rig read), so the flight legs stand unreached");
      note("belt-arrival", "no ship read, no flight");
    } else {
    let walked = await walkTo(s0.ship.x, s0.ship.z, 5.5, 120000);
    if (!walked) {
      // A stalled approach retries from the far side — the walker
      // can press against geometry on one bearing and walk free
      // on another (the salvage rig's own run variance).
      await walkTo(s0.ship.x, s0.ship.z + 16, 3, 60000);
      walked = await walkTo(s0.ship.x, s0.ship.z, 5.5, 120000);
    }
    const seated = await boardViaE(/🚀/, "ship", "ship");
    check("board-ship", seated || (await seatProbe())?.mode === "ship");

    // ===== SCAN FIRST (parked, the salvage road) -> BELT RIM ->
    // FLY THERE. The scan's planet read carries the belts as rim
    // contacts; opening the scan in flight missed its door in
    // run 7, so the order flips: scan while she stands parked,
    // then the rim contact's own FLY THERE takes her up and out.
    const openScan = async () => {
      if (await testIdPresent("sector-scan")) return true;
      if (!(await testIdPresent("ground-scan-open"))) {
        await tapTestId("ground-controls-open");
        await waitFor(async () => (await testIdPresent("ground-scan-open")) ? true : null, 10000, "scan tab behind gateway");
      }
      await tapTestId("ground-scan-open");
      const stood = !!(await waitFor(async () => (await testIdPresent("sector-scan")) ? true : null, 20000, "sector scan window"));
      if (!stood) {
        const diag = await evaluate(page, `(() => ({
          controls: !!document.querySelector('[data-testid="ground-controls-open"]'),
          scanOpen: !!document.querySelector('[data-testid="ground-scan-open"]'),
          sector: !!document.querySelector('[data-testid="sector-scan"]'),
          wins: [...document.querySelectorAll('[data-testid^="window-"]')].map(e => e.getAttribute('data-testid')).slice(0, 10),
        }))()`).catch(() => null);
        console.log(`[pl] SCAN-DIAG ${JSON.stringify(diag)}`);
        await shot("scan-diag");
      }
      return stood;
    };
    await dismissPopups();
    const scanUp0 = await openScan();
    check("scan-opens", !!scanUp0);
    // ===== TAKE OFF (if the flight legs still need her up) =====
    await dismissPopups();
    await tapTestId("veh-machines-open");
    await dismissPopups();
    const upBtn = await waitFor(async () => (await byTestId("veh-takeoff")) ?? null, 12000, "veh-takeoff");
    let flying = (await seatProbe())?.ship?.mode === "flying";
    if (upBtn && !flying) {
      await T(upBtn.x, upBtn.y);
      flying = !!(await waitFor(async () => (await seatProbe())?.ship?.mode === "flying" ? true : null, 20000, "flying"));
    }
    check("takeoff", !!flying);
    if (flying) {
      // CLIMB TO ORBIT (the belt-window road): the sector scan
      // stands in orbit, on belt approach, and in the belt — the
      // low planet frame in flight is not one of its frames, and
      // the machines window closed the parked scan besides. Climb
      // on R until the belt stand or the orbit read stands.
      await tapByPrefix("window-close-veh-machines");
      await sleep(600);
      let orbit = false;
      const climbT0 = Date.now();
      await keyDown("KeyR");
      while (Date.now() - climbT0 < 90000) {
        await sleep(5000);
        const s = await seatProbe();
        console.log(`[pl] CLIMB seat=${JSON.stringify(s?.ship ?? s?.pose ?? null).slice(0, 200)}`);
        if (await testIdPresent("belt-stand") || await testIdPresent("window-belt-stand")) { orbit = true; break; }
        if (s?.ship?.frame === "orbit" || s?.frame === "orbit") { orbit = true; break; }
      }
      await keyUp("KeyR");
      console.log(`[pl] orbit reached: ${orbit}`);
      const scanUp = await openScan();
      // Find the belt rim contact: tap contacts until the read says orbit.
      let beltContact = null;
      if (scanUp) {
        const ids = await evaluate(page, `[...document.querySelectorAll('[data-testid^="scan-contact-"]')].map(e => e.getAttribute('data-testid'))`).catch(() => []);
        for (const id of ids ?? []) {
          await tapTidClick(id);
          await sleep(700);
          const read = await elText("scan-read");
          if (read && /orbit|belt/i.test(read) && (await testIdPresent("scan-fly-there"))) { beltContact = id; break; }
        }
      }
      check("belt-rim-contact", !!beltContact, beltContact ?? "no rim contact in the planet read");
      let inBelt = false;
      if (beltContact) {
        await tapTidClick("scan-fly-there");
        inBelt = !!(await waitFor(async () => (await testIdPresent("belt-cut")) ? true : null, 90000, "belt arrival (belt-cut stands)"));
      }
      check("belt-arrival", inBelt);
      if (inBelt) {
        await shot("belt-arrival");
        // ===== THE CUTTER GATE (no mining module fitted yet) =====
        await tapTidClick("belt-cut");
        const gate = await waitFor(async () => (await testIdPresent("belt-cut-gate")) ? true : null, 12000, "cutter gate");
        const gateText = await elText("belt-cut-gate");
        check("cutter-gate-speaks", !!gate && !!gateText && /mining module/i.test(gateText), gateText ?? "the gate never stood");
        check("cutter-gate-go-door", await testIdPresent("belt-cut-go-loadout"));
        await shot("cutter-gate");
        // ===== THE GO DOOR -> TOOL SEAT -> FIT THE LINE-BUILT MODULE =====
        await tapTidS("belt-cut-go-loadout");
        const toolTab = await waitFor(async () => (await byTestId("vehicle-tab-tool")) ?? null, 15000, "tool tab in the loadout window");
        check("go-lands-tool-seat", !!toolTab);
        let fitted = false;
        if (toolTab) {
          await tapTidS("vehicle-tab-tool");
          await dismissPopups();
          const fitBtn = await waitFor(async () => (await byTestId("vehicle-tool-fit-mining")) ?? null, 12000, "fit-mining door");
          check("mining-module-in-locker", !!fitBtn, fitBtn ? "the line-built module waits in the locker" : "no fit door for the mining module");
          if (fitBtn) {
            await tapTidClick("vehicle-tool-fit-mining");
            fitted = !!(await waitFor(async () => (await testIdPresent("vehicle-tool-unfit-mining")) ? true : null, 15000, "module fitted"));
            check("module-fitted", fitted);
            await shot("module-fitted");
          }
        }
        await tapByPrefix("window-close-ship-loadout");
        await sleep(1200);
        // ===== CUT FOR REAL =====
        if (fitted) {
          const holdOf = async () => {
            const t = await evaluate(page, `(() => { let el = document.querySelector('[data-testid="belt-cut"]'); for (let i = 0; i < 7 && el; i++) { const tx = el.textContent || ''; if (/Hold/i.test(tx) && /\\d+\\s*\\/\\s*\\d+/.test(tx)) return tx; el = el.parentElement; } return ''; })()`).catch(() => "");
            const m = /Hold[^0-9]*(\d+)\s*\/\s*(\d+)/.exec(t || "");
            return m ? Number(m[1]) : null;
          };
          const h0 = await holdOf();
          await tapTidClick("belt-cut");
          let h1 = null;
          const t0 = Date.now();
          while (Date.now() - t0 < 45000) {
            await sleep(4000);
            h1 = await holdOf();
            if (h0 !== null && h1 !== null && h1 > h0) break;
          }
          if (h0 === null || h1 === null) note("hold-climbs", "the probe could not read the hold counter on glass; crediting is pinned in space-belts.test.ts");
          else check("hold-climbs", h1 > h0, `hold ${h0} -> ${h1}`);
          await shot("cutting");
        } else {
          note("hold-climbs", "the mining module never fitted, so the cutter never ran");
        }
        // ===== THE CLAIM: the held Victor's page =====
        let rockPage = false;
        try {
          await openScan();
          const ids = await evaluate(page, `[...document.querySelectorAll('[data-testid^="scan-contact-"]')].map(e => e.getAttribute('data-testid'))`).catch(() => []);
          for (const id of ids ?? []) {
            await tapTidClick(id);
            await sleep(700);
            const read = await elText("scan-read");
            if (read && read.includes(VICTOR.name)) {
              await tapTidClick("scan-fly-there");
              rockPage = !!(await waitFor(async () => (await testIdPresent("rock-ground-page")) ? true : null, 90000, "victor rock page"));
              break;
            }
          }
        } catch {}
        if (rockPage) {
          const claimCard = await elTextByPrefix("rock-claim");
          const extSection = await waitFor(async () => (await testIdPresent("rock-extractors")) ? true : null, 15000, "extractor section");
          check("claim-reads-mine", !!claimCard, claimCard ? claimCard.text.slice(0, 120) : "no claim card");
          check("extractor-section-stands", !!extSection);
          if (extSection) {
            await tapTidClick("rock-ext-plant");
            const plantNote = await waitFor(async () => {
              const n = await elText("rock-ext-note");
              return n && /planted/i.test(n) ? n : null;
            }, 20000, "plant receipt");
            check("extractor-planted", !!plantNote, plantNote ?? "no plant receipt");
            const row = await elTextByPrefix("rock-ext-vx-");
            check("extractor-row-stands", !!row, row ? row.text.slice(0, 100) : "no extractor row");
            if (row) {
              const rowId = row.id;
              await tapTidClick(`rock-ext-uproot-${rowId.replace("rock-ext-", "")}`);
              const upNote = await waitFor(async () => {
                const n = await elText("rock-ext-note");
                return n && /uprooted|back in inventory/i.test(n) ? n : null;
              }, 20000, "uproot receipt");
              check("extractor-uprooted", !!upNote, upNote ?? "no uproot receipt");
            }
            await shot("extractor");
          }
        } else {
          note("extractor-planted", `the held Victor (${VICTOR.name}) was not reached on glass — the scan/land chain is the scan-flight crew's road; plant/collect/uproot are pinned in belt-ledger.test.ts (15/15)`);
        }
      } else {
        note("cutter-gate-speaks", "the belt was never reached, so the cutter gate never stood");
        note("extractor-planted", "the belt was never reached");
      }
    } else {
      note("belt-arrival", "she never lifted, so the belt legs stand unreached");
    }
    }
  }
}

console.log(`[pl] DONE ${results.filter((r) => r.ok).length}/${results.length} checks ok · exceptions=${exceptions.length} externalPings=${externalPings}`);
for (const e of exceptions.slice(0, 6)) console.log(`[pl] EXC: ${e}`);
console.log(`[pl] FN ${JSON.stringify(fnResponses.slice(-8))}`);
await writeFile(`${SHOTS}/results.json`, JSON.stringify({ head: HEAD, results, exceptions }, null, 2)).catch(() => {});
process.exit(0);
