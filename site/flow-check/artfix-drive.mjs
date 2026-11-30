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
const OUT = `/home/hatch/workspace/goals/deepspace-engine-game-code/files/ground-art-fix-2026-11-08/${PHASE}`;
const PORT = Number(process.env.FLOW_PORT || 4893);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-artfix2";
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
  return { scale: p.scale(), fps: Math.round(p.fps()), backing: [c.width, c.height], css: [Math.round(r.width), Math.round(r.height)] };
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
console.log(`[artfix] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 160) : "UNREACHABLE"}`);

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
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
await step("0.1", "land, sign up, found, in game", async () => {
  if (!firstReady) return fail("page never rendered a known surface within 180s");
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
    if (!b) return fail("no Create Account button after filling the form");
    await tap(page, b.x, b.y);
    await sleep(5000);
  }
  t = await bodyText();
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await tap(page, en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(3000); }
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
      const claim = await findBtn(/Claim|Found|Colonize|Settle|Enter/i);
      if (claim) { await tap(page, claim.x, claim.y); await sleep(3000); }
    }
    t = await bodyText();
    if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) {
      for (let i = 0; i < 5; i++) { const got = await findBtn("Got it", true).catch(() => null); if (!got) break; await tap(page, got.x, got.y); await sleep(900); }
      const race = await findBtn(/draconian/i);
      if (race) { await tap(page, race.x, race.y); await sleep(1000); }
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Artfix Cradle");
      await sleep(500);
      const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
      if (b) { await tap(page, b.x, b.y); await sleep(6000); }
    }
    if (await inGame()) break;
    await sleep(4000);
  }
  if (!(await inGame())) return fail("never reached the in-game surface");
  return pass(`account ${ACCOUNT} founded; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// ---------- Journey 0.5 — settle the colony (house pattern) ----------
const leaveStandingBattle = async () => {
  let sceneGone = false;
  for (let i = 0; i < 10 && !sceneGone; i++) {
    const leave = await findBtn("Leave lessons", true).catch(() => null);
    if (leave) { await tap(page, leave.x, leave.y); await sleep(800); }
    const closeBtn = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="battle-scene-close"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
    if (!closeBtn) { sceneGone = true; break; }
    await tap(page, closeBtn.x, closeBtn.y);
    await sleep(1200);
    const still = await testIdPresent("battle-scene-close").catch(() => false);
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
await step("0.5", "settle: leave guided battle, walk founding walkthrough", async () => {
  const gotIt = await findBtn("Got it", true).catch(() => null);
  if (gotIt) { await tap(page, gotIt.x, gotIt.y); await sleep(600); }
  if (!(await leaveStandingBattle())) return fail("the guided battle would not leave by its own close");
  await enterColonyTab();
  await page.send("Page.reload", {});
  await sleep(8000);
  if (!(await leaveStandingBattle())) return fail("the re-stood battle would not leave after reload");
  await enterColonyTab();
  let walkSeen = false;
  for (let i = 0; i < 16; i++) {
    const card = await testIdPresent("walkthrough-card").catch(() => false);
    if (!card) { if (walkSeen) break; await sleep(1500); continue; }
    walkSeen = true;
    const next = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="walk-next"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
    if (next) { await tap(page, next.x, next.y); await sleep(800); } else await sleep(1000);
  }
  for (let i = 0; i < 10; i++) {
    const appt = await testIdPresent("adjutant-appointment").catch(() => false);
    if (!appt) { await sleep(1200); continue; }
    const taken = !!(await tapTestId("adjutant-appoint").catch(() => null));
    if (taken) { await sleep(2500); break; }
  }
  return pass("colony settled");
});

// ---------- enter the home ground ----------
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
await step("0.6", "enter the home ground", async () => {
  const nav = await tapTestId("nav-colony").catch(() => null);
  if (nav) await sleep(3000);
  const opened = await openHomeGround();
  if (!opened.ok) return fail(`home ground never opened (${opened.method})`);
  await sleep(6000);
  await screenshot(page, `${OUT}/00-home-ground.png`);
  const probe = await groundProbe();
  return pass(`ground open (${opened.method}); probe=${JSON.stringify(probe)}`);
});

// ---------- LEG D — the hot switch on a USED record ----------
const auditSet = async () => {
  const ids = ["ground-rail", "ground-radar", "ground-radar-mini", "vehicle-panel", "ground-stick", "ground-fire", "ground-supply-count", "ground-cam-toggle", "ground-hud-off"];
  const out = {};
  for (const id of ids) out[id] = await rectOf(id);
  return out;
};
let beforeHide = null;
await step("D", "hot switch: hide, audit kept elements, restore, reload", async () => {
  beforeHide = await auditSet();
  const panelAtEntry = beforeHide["vehicle-panel"];
  record("4A", "item4: Machines panel at ground entry (auto-open audit)", panelAtEntry && panelAtEntry.display !== "none" ? "FAIL" : "PASS",
    panelAtEntry ? `panel stands at entry uninvited: ${JSON.stringify(panelAtEntry)}` : "panel not standing at entry");
  const hide = await tapTestId("ground-hud-off");
  if (!hide) return fail("no ground-hud-off button");
  await sleep(1000);
  await screenshot(page, `${OUT}/d01-hud-hidden.png`);
  const hidden = await auditSet();
  const mini = hidden["ground-radar-mini"];
  if (!(mini && mini.display !== "none" && mini.x >= 0 && mini.y >= 0 && mini.x + mini.w <= 412 && mini.y + mini.h <= 915))
    return fail(`mini-radar not standing on-screen while hidden: ${JSON.stringify(mini)}`);
  const fire = hidden["ground-fire"];
  const stick = hidden["ground-stick"];
  const supply = hidden["ground-supply-count"];
  record("D2", "fire button kept while hidden (idle phase)", fire && fire.display !== "none" ? "PASS" : "FAIL", `fire=${JSON.stringify(fire)}`);
  record("D3", "ghosted stick kept while hidden", stick && stick.display !== "none" ? "PASS" : "FAIL", `stick=${JSON.stringify(stick)}`);
  record("D4", "supply chip on foot while hidden (honest absence ok)", "PASS", `supply=${JSON.stringify(supply)}`);
  // restore by tapping the mini
  const tapped = await tapTestId("ground-radar-mini");
  if (!tapped) return fail("mini not tappable for restore");
  await sleep(1000);
  const restored = await auditSet();
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  record("D5", "restore returns rail exactly", same(restored["ground-rail"], beforeHide["ground-rail"]) ? "PASS" : "FAIL", `before=${JSON.stringify(beforeHide["ground-rail"])} after=${JSON.stringify(restored["ground-rail"])}`);
  await screenshot(page, `${OUT}/d02-hud-restored.png`);
  // hide again, then reload while hidden
  await tapTestId("ground-hud-off");
  await sleep(800);
  await page.send("Page.reload", {});
  await sleep(9000);
  const greet = await auditSet();
  record("D7", "reload while hidden greets with usable HUD", greet["ground-rail"] && greet["ground-rail"].display !== "none" ? "PASS" : "FAIL", `rail=${JSON.stringify(greet["ground-rail"])} mini=${JSON.stringify(greet["ground-radar-mini"])}`);
  await screenshot(page, `${OUT}/d03-reload-while-hidden.png`);
  return pass(`mini=${JSON.stringify(mini)} stickOpacity=${stick?.opacity}`);
});

// ---------- LEG E — radar kinds ----------
await step("E", "radar kinds enumerated (home ground, full disc)", async () => {
  const els = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid^="ground-radar-"]')].map((el) => ({ id: el.getAttribute("data-testid"), x: el.getAttribute("data-disc-x"), y: el.getAttribute("data-disc-y") })))()`).catch(() => []);
  const kinds = { vehicle: 0, troop: 0, turret: 0, base: 0, door: 0 };
  for (const el of els || []) {
    if (el.id.startsWith("ground-radar-vehicle")) kinds.vehicle++;
    if (el.id.startsWith("ground-radar-troop")) kinds.troop++;
    if (el.id.startsWith("ground-radar-turret")) kinds.turret++;
    if (el.id.startsWith("ground-radar-base")) kinds.base++;
    if (el.id === "ground-radar-door") kinds.door++;
  }
  await screenshot(page, `${OUT}/e01-radar-home.png`);
  return kinds.door === 1 ? pass(`kinds=${JSON.stringify(kinds)} els=${JSON.stringify(els).slice(0, 400)}`) : fail(`door glyph missing; kinds=${JSON.stringify(kinds)}`);
});

// ---------- seat work: F-before, item5-before, C, item-4 seat audit ----------
await step("F5C", "board the buggy; dismount audit; seated look; fuel read", async () => {
  // Seek the buggy by the panel's own distance read: walk, and if the
  // gap grows, turn about and walk the other way.
  const buggyDist = async () => {
    const txt = await evaluate(page, `document.querySelector('[data-testid="vehicle-panel"]')?.textContent ?? ""`).catch(() => "");
    const m = /—\s*(\d+)\s*m/.exec(txt || "");
    return m ? Number(m[1]) : null;
  };
  let work = null;
  let prev = await buggyDist();
  for (let i = 0; i < 7 && !work; i++) {
    await keyHold("KeyW", 2200);
    await sleep(400);
    work = await testIdPresent("ground-work-buggy");
    if (work) break;
    const now = await buggyDist();
    if (prev !== null && now !== null && now > prev + 1) {
      await drag(page, 100, 450, 330, 450, 14); // turn about
      await sleep(400);
    }
    if (now !== null) prev = now;
  }
  if (!work) return fail(`no ground-work-buggy prompt after seeking (dist=${prev})`);
  work = await tapTestId("ground-work-buggy");
  await sleep(1200);
  await screenshot(page, `${OUT}/f00-wheel.png`);
  const spokes = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid^="vehicle-wheel-"]')].map((el) => ({ id: el.getAttribute("data-testid"), text: (el.textContent || "").trim().slice(0, 40) })))()`).catch(() => []);
  const mount = (spokes || []).find((s) => /mount|drive|board/i.test(s.id + " " + s.text));
  if (!mount) return fail(`no mount spoke; spokes=${JSON.stringify(spokes)}`);
  await tapTestId(mount.id);
  await sleep(1500);
  const speedo = await evaluate(page, `document.querySelector('[data-testid="veh-speed"]')?.textContent ?? null`).catch(() => null);
  if (speedo === null) return fail("not seated after mount spoke (no veh-speed)");
  const dis = await rectOf("veh-dismount");
  record("F1", "dismount button in fold while seated", dis && dis.y >= 0 && dis.y + dis.h <= 915 ? "PASS" : "FAIL", `dismount=${JSON.stringify(dis)}`);
  await screenshot(page, `${OUT}/f01-seated-panel.png`);
  const supply0 = await evaluate(page, `document.querySelector('[data-testid="ground-supply-count"]')?.textContent ?? null`).catch(() => null);
  // drive straight ~14 s, drag-look hard left then right mid-drive
  await keyDown("KeyW");
  await sleep(3000);
  await drag(page, 206, 420, 60, 420, 12);
  await sleep(400);
  await screenshot(page, `${OUT}/s01-look-left-while-driving.png`);
  await drag(page, 206, 420, 360, 420, 12);
  await sleep(400);
  await screenshot(page, `${OUT}/s02-look-right-while-driving.png`);
  await sleep(8000);
  await keyUp("KeyW");
  const supply1 = await evaluate(page, `document.querySelector('[data-testid="ground-supply-count"]')?.textContent ?? null`).catch(() => null);
  record("C", "fuel/supply read across a long drive", "PASS", `start="${supply0}" after="${supply1}"`);
  await screenshot(page, `${OUT}/c01-after-drive.png`);
  // item-4 seat audit: is the panel standing while seated?
  const panelSeated = await rectOf("vehicle-panel");
  record("4B", "item4: panel state while seated", "PASS", `panel=${JSON.stringify(panelSeated)}`);
  // step out for the foot legs
  const out = await tapTestId("veh-dismount");
  await sleep(1200);
  const speedoAfter = await evaluate(page, `document.querySelector('[data-testid="veh-speed"]')?.textContent ?? null`).catch(() => null);
  record("F2", "dismount works from the panel button", out && speedoAfter === null ? "PASS" : "FAIL", `speedoAfter=${speedoAfter}`);
  return pass(`seated ok; supply ${supply0} -> ${supply1}`);
});

// ---------- the first fight: burst + A + H + I ----------
await step("B", "first fight: blink burst (30 frames under fire)", async () => {
  const start = await tapTestId("ground-fight-start");
  if (!start) return fail("no ground-fight-start on the home ground");
  await sleep(1500);
  await keyDown("KeyW");
  for (let i = 0; i < 30; i++) {
    await screenshot(page, `${OUT}/burst-${String(i).padStart(2, "0")}.png`);
    await sleep(110);
  }
  await keyUp("KeyW");
  await screenshot(page, `${OUT}/b00-burst-end.png`);
  return pass("burst captured");
});
await step("A", "the eye: tap to third, tap back", async () => {
  const eye = await tapTestId("ground-cam-toggle");
  if (!eye) return fail("no ground-cam-toggle");
  await sleep(700);
  await screenshot(page, `${OUT}/a01-eye-third.png`);
  await tapTestId("ground-cam-toggle");
  await sleep(700);
  await screenshot(page, `${OUT}/a02-eye-first.png`);
  return pass("eye tapped twice; frames show what changed");
});
await step("H", "lean arrows move the lean state", async () => {
  const compass = () => evaluate(page, `[...document.querySelectorAll('[data-testid="ground-compass"]')].map((e) => e.textContent).join(" | ")`).catch(() => "");
  await tapTestId("ground-posture-lean-l");
  await sleep(600);
  const l = await compass();
  await screenshot(page, `${OUT}/h01-lean-left.png`);
  await tapTestId("ground-posture-lean-r");
  await sleep(600);
  const r = await compass();
  await screenshot(page, `${OUT}/h02-lean-right.png`);
  return l.includes("◀") && r.includes("▶") ? pass(`L="${l}" R="${r}"`) : fail(`compass after taps: L="${l}" R="${r}"`);
});
await step("I", "designation: stranger hunt (plain tap, then optics tap)", async () => {
  const { click } = await import("./lib.mjs");
  await click(page, 206, 400);
  await sleep(800);
  await screenshot(page, `${OUT}/i00-plain-tap.png`);
  const optics = await tapTestId("ground-optics-open");
  if (!optics) return fail("no optics rail tab");
  await sleep(1000);
  await screenshot(page, `${OUT}/i01-optics-open.png`);
  await click(page, 206, 400);
  await sleep(800);
  await screenshot(page, `${OUT}/i02-optics-tap.png`);
  const railText = await evaluate(page, `document.querySelector('[data-testid="ground-optics-rail"]')?.textContent?.slice(0, 200) ?? null`).catch(() => null);
  return pass(`optics rail text="${railText}"`);
});

// ---------- summary ----------
await writeFile(`${OUT}/verdicts-${PHASE}.json`, JSON.stringify({ phase: PHASE, account: ACCOUNT, results, exceptions: exceptions.slice(0, 10) }, null, 2));
const fails = results.filter((r) => r.status === "FAIL");
console.log(`\n[artfix] ${PHASE}: ${results.length - fails.length}/${results.length} PASS · exceptions=${exceptions.length}`);
console.log(`[artfix] verdicts → ${OUT}/verdicts-${PHASE}.json`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails.length ? 1 : 0);
