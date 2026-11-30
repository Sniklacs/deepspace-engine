// TARGETED DRIVE — THE SITE BUILD, PHASE 2: THE EXTRACTOR
// (Nov 7 2026). The journey, on a fresh account (Phase 1's opening,
// condensed): found, Circuit, through the Walk-this-site door onto
// the ground. Then the machine's whole life, in person:
//   2.1 Stage packs in the save (a fresh colony holds none), walk to
//       the nearest deposit, the plant offer stands (ground-site-
//       plant), plant in person — the save grows the machine.
//   2.2 Fill the rack: six cells seated, home battery drawn down.
//   2.3 Three working hours pass (save time-travel on the tick's
//       watermark): a haul settles first — the machine pulled ~3.6
//       units, burned a cell and change, wore, banked yield in the
//       pool ledger, and the haul carried it home.
//   2.4 Service the wear for one mechanic pack; fit the Ember Sifter
//       on the machine's modifier line.
//   2.5 Back at the deposit: the machine STANDS on the ground
//       (graded frame) and the bench card reads its state.
//   2.6 Leave only through the pickup point; the machine persists
//       on the site after the party leaves.
// Frames land in the goal's files/site-build-2026-11-07/ folder.
// Run: cd site && FLOW_CDP_PORT=9721 FLOW_BIND_IP=127.0.0.21 NO_PROXY=127.0.0.1,127.0.0.21,localhost bun flow-check/site-extractor-drive.mjs
// Ports are this crew's own (FLOW_PORT 4751 · CDP 9721 · bind
// 127.0.0.21); only this script's own PIDs are killed.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, readdir, stat } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = "/home/hatch/workspace/goals/deepspace-engine-game-code/files/site-build-2026-11-07";
const PORT = Number(process.env.FLOW_PORT || 4751);
const BIND = process.env.FLOW_BIND_IP || "127.0.0.21";
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-sitebuild";
const W = 412, H = 915;

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(12)} ${id.padEnd(5)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 240));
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
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  el.scrollIntoView({ block: 'center', inline: 'center' });
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height,
    text: (el.textContent || '').trim().slice(0, 200), disabled: !!el.disabled, display: el.style.display };
})()`);
const hasTestId = async (id) => !!(await byTestId(id).catch(() => null));
const tapTestId = async (id) => {
  const el = await byTestId(id);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
const waitTestId = async (id, ms = 25000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const el = await byTestId(id).catch(() => null);
    if (el) return el;
    await sleep(1200);
  }
  return null;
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
const dismissCard = async () => {
  for (let i = 0; i < 6; i++) {
    const t = await bodyText().catch(() => "");
    if (!/FIRST VISIT/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const btns = [...document.querySelectorAll('button')].filter(b => b.offsetParent && b.textContent.trim() === '✕');
      for (const b of btns) {
        let el = b;
        for (let d = 0; d < 6 && el; d++) {
          el = el.parentElement;
          if (el && /FIRST VISIT/i.test(el.textContent || '') && (el.textContent || '').length < 2500) {
            const r = b.getBoundingClientRect();
            return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
          }
        }
      }
      return null;
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(900);
  }
};
async function reachCradle() {
  await dismissCard();
  for (let i = 0; i < 8; i++) {
    const close = await byTestId("battle-scene-close").catch(() => null);
    if (!close) break;
    const got = await findBtn("Got it", true).catch(() => null);
    if (got) { await tap(page, got.x, got.y); await sleep(600); }
    await tap(page, close.x, close.y);
    await sleep(1500);
  }
  await dismissCard();
  for (let i = 0; i < 4; i++) {
    const meet = await byTestId("adjutant-meet").catch(() => null);
    if (!meet) break;
    await tapTestId("adjutant-meet-next").catch(() => false);
    await sleep(700);
    await tapTestId("adjutant-meet-done").catch(() => false);
    await sleep(1000);
  }
  if (!(await tapTestId("nav-colony"))) {
    const cradle = (await findBtn("Cradle", true).catch(() => null)) || (await findBtn(/Cradle/i).catch(() => null));
    if (cradle) { await tap(page, cradle.x, cradle.y); }
  }
  await sleep(1500);
  await dismissCard();
}

// ---------- ground probe + walking (exit-door choreography) ----------
const probe = (expr) => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__ground);
  if (!c) return null;
  const g = c.__ground;
  return (${expr});
})()`);
const pose = () => probe(`g.pose()`);
const doorAt = () => probe(`({ x: g.scene.door.x, z: g.scene.door.z })`);
const doorDist = async () => {
  const p = await pose(); const d = await doorAt();
  if (!p || !d) return null;
  return Math.hypot(d.x - p.x, d.z - p.z);
};
const VK = { KeyW: 87, KeyS: 83, Escape: 27, ArrowLeft: 37, ArrowRight: 39 };
const KEYNAME = { KeyW: "w", KeyS: "s", Escape: "Escape", ArrowLeft: "ArrowLeft", ArrowRight: "ArrowRight" };
const keyDown = (code) => page.send("Input.dispatchKeyEvent", { type: "keyDown", key: KEYNAME[code] ?? code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyUp = (code) => page.send("Input.dispatchKeyEvent", { type: "keyUp", key: KEYNAME[code] ?? code, code, windowsVirtualKeyCode: VK[code] ?? 0 }).catch(() => {});
const keyHold = async (code, ms) => { await keyDown(code); await sleep(ms); await keyUp(code); };
const keyTap = async (code) => { await keyDown(code); await sleep(120); await keyUp(code); };
const wrapA = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const TURN_RATE = 0.57;
async function turnToward(tx, tz) {
  const p = await pose();
  if (!p) return false;
  const dyaw = wrapA(Math.atan2(tx - p.x, tz - p.z) - p.yaw);
  if (Math.abs(dyaw) > 0.06) {
    const code = dyaw > 0 ? "ArrowRight" : "ArrowLeft";
    const ms = Math.min(1500, Math.max(120, Math.round((Math.abs(dyaw) / TURN_RATE) * 1000)));
    await keyHold(code, ms);
    await sleep(120);
  }
  return true;
}
async function steerToward(tx, tz, holdMs = 650) {
  if (!(await turnToward(tx, tz))) return false;
  await keyHold("KeyW", holdMs);
  await sleep(150);
  return true;
}
const makeNav = () => {
  let detour = null, stalls = 0, lastD = null, side = 1;
  return async (tx, tz, holdMs = 900) => {
    const p = await pose();
    if (!p) return null;
    const d = Math.hypot(tx - p.x, tz - p.z);
    if (detour && Math.hypot(p.x - detour.fx, p.z - detour.fz) >= 16) detour = null;
    if (detour) { await steerToward(detour.x, detour.z, holdMs); return d; }
    if (lastD !== null && d >= lastD - 0.3) stalls += 1; else stalls = 0;
    lastD = d;
    if (stalls >= 3 && d > 6) {
      const ang = side * 0.95; side = -side;
      const ux = (tx - p.x) / (d || 1), uz = (tz - p.z) / (d || 1);
      const c = Math.cos(ang), s = Math.sin(ang);
      detour = { x: p.x + (ux * c - uz * s) * 40, z: p.z + (ux * s + uz * c) * 40, fx: p.x, fz: p.z };
      stalls = 0; lastD = null;
      await steerToward(detour.x, detour.z, holdMs);
      return d;
    }
    await steerToward(tx, tz, holdMs);
    return d;
  };
};

// ---------- save staging ----------
const SAVES_DIR = `${SITE_DIR}data/saves`;
let saveFile = null;
async function findSave() {
  const files = (await readdir(SAVES_DIR)).filter((f) => f.endsWith(".json"));
  let best = null, bestT = 0;
  for (const f of files) {
    const s = await stat(`${SAVES_DIR}/${f}`);
    if (s.mtimeMs > bestT) { bestT = s.mtimeMs; best = `${SAVES_DIR}/${f}`; }
  }
  saveFile = best;
  return saveFile;
}
async function readGame() {
  const raw = JSON.parse(await readFile(saveFile, "utf8"));
  const gid = raw.activeGameId;
  return { raw, gid, game: raw.games[gid] };
}

// ---------- boot (house pattern, this crew's own loopback) ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
await sleep(1000);
{
  const { connect } = await import("node:net");
  const held = await new Promise((resolve) => {
    const s = connect(443, BIND);
    s.once("connect", () => { s.destroy(); resolve(true); });
    s.once("error", () => resolve(false));
  });
  if (held) { console.error(`[sitebuild] ${BIND}:443 is held by another process — aborting rather than disturbing it`); process.exit(3); }
}
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[sitebuild] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[sitebuild] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT), FLOW_BIND_IP: BIND } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => {
      const s = connect(443, BIND);
      s.once("connect", () => { s.destroy(); resolve(true); });
      s.once("error", () => resolve(false));
    });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[sitebuild] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[sitebuild] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: W, height: H, dpr: 2 });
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

// ---------- Journey 0 — found ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
const ACCOUNT = "SiteX" + String(Date.now()).slice(-6);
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
    if (!stuck) return fail("sign-up inputs never stuck (hydration kept resetting them)");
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
      const { drag } = await import("./lib.mjs");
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
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "SiteBuild Cradle");
      await sleep(500);
      const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
      if (b) { await tap(page, b.x, b.y); await sleep(6000); }
    }
    if (await inGame()) break;
    await sleep(4000);
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  await findSave();
  if (!saveFile) return fail("no save file appeared for the new account");
  return pass(`account ${ACCOUNT} founded; save ${saveFile.split("/").pop()}; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

await step("0.2", "exit the door battle — reach the shell, open the Circuit", async () => {
  await evaluate(page, `(() => { try { localStorage.setItem("unbound-door-first-load", "1"); localStorage.setItem("unbound-door-prologue-seen", "1"); } catch {} return true; })()`).catch(() => {});
  await reachCradle();
  console.log("[sitebuild] 0.2: cradle reached");
  await screenshot(page, `${SHOTS}/phase2-shell.png`).catch((e) => console.log(`[sitebuild] 0.2: shell screenshot failed: ${String(e.message || e).slice(0, 80)}`));
  if (!(await tapTestId("nav-circuit"))) return fail("no nav-circuit door on the shell");
  await sleep(3500);
  await dismissCard();
  const nodes = await evaluate(page, `document.querySelectorAll('g.circuit-node').length`).catch(() => 0);
  console.log(`[sitebuild] 0.2: circuit nodes=${nodes}`);
  await screenshot(page, `${SHOTS}/phase2-circuit.png`).catch((e) => console.log(`[sitebuild] 0.2: circuit screenshot failed: ${String(e.message || e).slice(0, 80)}`));
  return nodes > 3 ? pass(`Circuit map stands with ${nodes} nodes`) : fail(`Circuit map thin: ${nodes} nodes`);
});

// ---------- Journey 1 — reach the ground (Phase 1's proof, condensed) ----------
let siteName = "";
await step("1.1", "a site node's sheet carries the Walk-this-site door", async () => {
  const labels = await evaluate(page, `[...document.querySelectorAll('g.circuit-node')].map(n => n.getAttribute('aria-label') || '')`);
  for (const label of labels) {
    const pt = await evaluate(page, `(() => {
      const g = [...document.querySelectorAll('g.circuit-node')].find(n => (n.getAttribute('aria-label') || '') === ${JSON.stringify(label)});
      if (!g) return null;
      const r = g.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    if (!pt) continue;
    await tap(page, pt.x, pt.y);
    const door = await waitTestId("site-enter-door", 6000);
    if (door) { siteName = label; return pass(`node "${label}"`); }
    await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && (x.textContent.trim() === '✕' || /close/i.test(x.getAttribute('aria-label') || ''))); if (b) b.click(); return true; })()`).catch(() => {});
    await sleep(800);
  }
  return fail(`no site node carried the door (tried ${labels.length} nodes)`);
});

await step("1.2", "through the door: the ground stands, spawn at the pickup point", async () => {
  if (!(await tapTestId("site-enter-door"))) return fail("the door would not tap");
  const pg = await waitTestId("site-ground-page", 30000);
  if (!pg) return fail("site-ground-page never stood");
  const entering = await waitTestId("site-deposit-list", 30000);
  if (!entering) return fail("the bench never read the deposits");
  const d = await doorDist();
  if (d === null || d > 4) return fail(`spawn not at the pickup point: doorDist=${d}`);
  return pass(`spawned ${d.toFixed(1)} m from the door`);
});

// ---------- Journey 2 — the extractor ----------
// Save staging (the house pattern): the fresh colony holds no packs,
// so the drive stages battery/mechkit into the save; the server loads
// the file per request, so the next verb picks the staging up.
async function stageSave(mut) {
  const { raw, gid } = await readGame();
  mut(raw.games[gid]);
  const { writeFile } = await import("node:fs/promises");
  await writeFile(saveFile, JSON.stringify(raw));
  await sleep(400);
}
let zoneId = "";
let exId = "";
let depPos = null;
await step("2.1", "stage packs, walk to the nearest deposit, the plant offer stands, plant in person", async () => {
  await sleep(2000);
  const { game } = await readGame();
  zoneId = game.siteVisit?.zoneId;
  if (!zoneId) return fail("no visit in the save");
  await stageSave((g) => {
    g.resources.battery = 12;
    g.resources.mechkit = 2;
    g.resources.skmech = 1;
  });
  // The deposits, from the bench itself (kind + ground position).
  const rows = await evaluate(page, `[...document.querySelectorAll('[data-testid="site-deposit-list"] li')].map(li => li.textContent)`);
  const deps = rows.map((txt, idx) => {
    const m = /(-?\d+)\s*,\s*(-?\d+)\s*$/.exec(txt || "");
    return m ? { idx, x: Number(m[1]), z: Number(m[2]), txt } : null;
  }).filter(Boolean);
  if (!deps.length) return fail("no deposit rows on the bench");
  const door = await doorAt();
  deps.sort((a, b) => Math.hypot(a.x - door.x, a.z - door.z) - Math.hypot(b.x - door.x, b.z - door.z));
  depPos = deps[0];
  console.log(`[sitebuild] 2.1: walking to deposit ${depPos.idx} at (${depPos.x}, ${depPos.z}) — ${depPos.txt.trim().slice(0, 40)}`);
  const nav = makeNav();
  let d = Math.hypot(depPos.x - door.x, depPos.z - door.z);
  for (let i = 0; i < 60 && d > 5; i++) { d = await nav(depPos.x, depPos.z, 800); if (d === null) break; }
  if (d === null || d > 8) return fail(`the walk to the deposit stalled at ${d?.toFixed(1)} m`);
  const prompt = await waitTestId("ground-site-plant", 15000);
  if (!prompt || prompt.display === "none") return fail(`the plant offer never stood at the deposit (display=${prompt?.display})`);
  await screenshot(page, `${SHOTS}/phase2-plant-offer.png`);
  await tap(page, prompt.x, prompt.y);
  const card = await waitTestId("site-extractor-list", 20000);
  if (!card) return fail("no extractor card on the bench after the plant tap");
  await sleep(2000);
  const g2 = (await readGame()).game;
  const exs = g2.siteWorks?.[zoneId]?.extractors ?? [];
  if (exs.length !== 1) return fail(`the save holds ${exs.length} extractors after planting`);
  exId = exs[0].id;
  return pass(`planted ${exId} at deposit ${exs[0].depositIdx}, standing at (${exs[0].x.toFixed(0)}, ${exs[0].z.toFixed(0)})`);
});

await step("2.2", "fill the rack from stores — six cells seated, packs drawn down", async () => {
  if (!(await tapTestId(`site-extractor-load-fill-${exId}`))) return fail("no Fill-the-rack button");
  await sleep(2500);
  const { game } = await readGame();
  const ex = game.siteWorks?.[zoneId]?.extractors?.[0];
  if (!ex) return fail("the extractor left the save");
  if (ex.cells !== 6) return fail(`cells=${ex.cells}, want 6`);
  if (game.resources.battery !== 6) return fail(`battery=${game.resources.battery}, want 6 (12 staged − 6 seated)`);
  return pass("rack full: 6 cells seated; home battery 12 → 6");
});

await step("2.3", "three hours pass (save time-travel): the settle pulls, burns, wears — the haul banks the yield home", async () => {
  const before = (await readGame()).game;
  const embersBefore = before.resources.embers;
  // The tick's window opens at max(lastTickAt, plantedAt, setupUntil)
  // — a machine cannot pull before it was planted, nor before setup
  // completed, so the travel moves all three stamps back together:
  // planted 3h05m ago, setup done at the plant, watermark at the
  // plant — three working hours since.
  await stageSave((g) => {
    const w = g.siteWorks[zoneId];
    const ex = w.extractors[0];
    ex.plantedAt = Date.now() - 3 * 3_600_000 - 5 * 60_000;
    ex.lastTickAt = ex.plantedAt;
    w.setupUntil = ex.plantedAt;
  });
  if (!(await tapTestId("site-pool-haul"))) return fail("no Haul button");
  await sleep(3000);
  const { game } = await readGame();
  const w = game.siteWorks?.[zoneId];
  const ex = w?.extractors?.[0];
  if (!ex) return fail("the extractor left the save");
  if (!(ex.pulledTotal > 3)) return fail(`pulledTotal=${ex.pulledTotal} — the machine did not pull its 3 hours (want ≈3.6)`);
  if (ex.cells !== 5) return fail(`cells=${ex.cells} — the burn did not empty a cell (3h at 2h/cell)`);
  if (!(ex.wear > 0)) return fail("wear did not climb while working");
  const extractionLines = (w.pool.ledger || []).filter((l) => l.reason === "extraction");
  if (!extractionLines.length) return fail("no extraction line in the pool ledger");
  const gained = game.resources.embers - embersBefore;
  const dustLines = extractionLines.some((l) => l.kind === "relic-dust");
  if (!dustLines && !(gained > 0)) return fail("the haul banked nothing home (no ember gain, no dust line)");
  return pass(`pulled ${ex.pulledTotal.toFixed(2)} units; cells 6→5; wear ${ex.wear.toFixed(0)}%; pool ledger carries the extraction; home gained ${dustLines ? "relic dust (vault)" : gained + " embers"}`);
});

await step("2.4", "service the wear for a mechanic pack; fit the Sifter on the modifier line", async () => {
  if (!(await tapTestId(`site-extractor-service-routine-${exId}`))) return fail("no routine service button at wear > 0");
  await sleep(2500);
  let g = (await readGame()).game;
  let ex = g.siteWorks?.[zoneId]?.extractors?.[0];
  if (ex.wear !== 0) return fail(`wear=${ex.wear} after service`);
  if (g.resources.mechkit !== 1) return fail(`mechkit=${g.resources.mechkit}, want 1 (2 staged − 1 service)`);
  if (!(await tapTestId(`site-extractor-mod-mod-sifter-${exId}`))) return fail("no Sifter chip on the modifier line");
  await sleep(2500);
  g = (await readGame()).game;
  ex = g.siteWorks?.[zoneId]?.extractors?.[0];
  if (ex.modifier !== "mod-sifter") return fail(`modifier=${ex.modifier}, want mod-sifter`);
  return pass("wear serviced to clean for 1 mechkit; the Sifter is fitted on the machine's line");
});

await step("2.5", "the machine stands on the ground — back at the deposit, face it, grade the frame", async () => {
  const nav = makeNav();
  let d = null;
  for (let i = 0; i < 50 && (d === null || d > 9); i++) { d = await nav(depPos.x + 6, depPos.z + 6, 800); }
  await turnToward(depPos.x, depPos.z);
  await sleep(2500); // the working frame's skin loads
  await screenshot(page, `${SHOTS}/phase2-extractor-ground.png`);
  const card = await byTestId(`site-extractor-${exId}`);
  if (!card) return fail("the bench card left");
  return pass(`frame graded at phase2-extractor-ground.png; bench card reads: ${card.text.slice(0, 90)}`);
});

await step("2.6", "leave through the pickup point — the visit closes", async () => {
  const dr = await doorAt();
  const nav = makeNav();
  let d = await doorDist();
  for (let i = 0; i < 50 && (d ?? 99) > 2.8; i++) { d = await nav(dr.x, dr.z, 800); }
  if ((d ?? 99) > 3.2) return fail(`the walk home stalled: doorDist=${d?.toFixed(1)}`);
  const stepBtn = await waitTestId("ground-door-step", 12000);
  if (!stepBtn) return fail("the door step never stood");
  await tap(page, stepBtn.x, stepBtn.y);
  await sleep(3000);
  if (await hasTestId("site-ground-page")) return fail("the step did not close the page");
  await sleep(2500);
  const { game } = await readGame();
  if (game.siteVisit) return fail("the visit still stands after the step");
  const ex = game.siteWorks?.[zoneId]?.extractors?.[0];
  if (!ex) return fail("the machine vanished when the party left — turrets/machines must persist");
  return pass("out only at the step; the machine stands on the site, waiting for the next visit");
});

console.log(`\n[sitebuild] exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 6)) console.log(`  JS: ${e}`);
const fails = results.filter((r) => r.status !== "PASS");
console.log(`[sitebuild] ${results.length - fails.length}/${results.length} legs PASS`);
process.exit(fails.length || exceptions.length ? 1 : 0);
