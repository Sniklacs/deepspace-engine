// TURRET GROUND PRESENTATION DRIVE — screenshot proof for the
// standing-turret rebuild (owner grade Nov 2 2026: "is that supposed
// to be a turret?" of a grey panel with the gun's painting pasted on).
//
// The after-state, at Hans's angle: behind the hero in third person,
// freshly emplaced turrets on a bunker — each machine must read as a
// standing weapon (silhouette, mount, contact shadow, honest scale
// next to the troops), NOT a picture on a slab. The before-state is
// Hans's own frame (~/workspace/user/files/1262_3_2ifc.png).
//
// Account: a FRESH LOCAL account founded through the real UI. The
// fixture seed then writes the exact fields the game itself writes —
// Ohya appointed + earned (the Appoint control's fields), and
// `emplaced` kit on the bunker nearest the command door (the field
// the Armory/bunker card writes when a gun is emplaced), depot full.
//
// Boot = the house pattern; FLOW_SKIP_BUILD=1 reuses dist/.
// Run: FLOW_BIND_IP=127.0.0.3 FLOW_CDP_PORT=9581 bun flow-check/turret-presentation-drive.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-turret-presentation/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4577);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-turretpresent";
const USER = "TurCrew" + String(Date.now()).slice(-6);
const PASS = "Pan!Pass2026x";
const FIELD_W = 520, FIELD_D = 320, DOOR = { x: 0, z: 125 };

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
    try { await screenshot(page, `${SHOTS}/fail-${id}.png`); } catch {}
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });
const bodyText = () => evaluate(page, `document.body.innerText`);
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height,
    text: (el.textContent || '').trim().slice(0, 300), disabled: !!el.disabled };
})()`);
const tapTestId = async (id) => {
  // PROBE FIX (owed-proofs crew, Nov 3): scroll the target to centre
  // BEFORE measuring — muster-bulwark sits at y=3058 on a 960-tall
  // stage, so the unscrolled tap landed outside the viewport and
  // leg 1.2 could never start a muster (house pattern, turret-info).
  const pt = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (!pt) return false;
  await tap(page, pt.x, pt.y);
  return true;
};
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
const ground = (expr) => evaluate(page, `(() => { const c = [...document.querySelectorAll('canvas')].find(x => x.__ground); return c ? (${expr})(c.__ground) : null; })()`).catch(() => null);
const pose = () => ground((g) => g.pose());
const key = async (code, k, down) => page.send("Input.dispatchKeyEvent", { type: down ? "keyDown" : "keyUp", code, key: k });

// Turn the hero by `delta` radians with the arrow keys (the look's
// own rate: 1.9 rad/s — ground-model input seam). Positive delta
// turns right (yaw increases).
async function turn(delta) {
  if (Math.abs(delta) < 0.02) return;
  const code = delta > 0 ? "ArrowRight" : "ArrowLeft";
  await key(code, delta > 0 ? "ArrowRight" : "ArrowLeft", true);
  await sleep(Math.round((Math.abs(delta) / 1.9) * 1000));
  await key(code, delta > 0 ? "ArrowRight" : "ArrowLeft", false);
  await sleep(120);
}
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// Walk toward (tx, tz), re-aiming every leg, until within `stop` m.
async function walkTo(tx, tz, stop = 7, budgetMs = 150000) {
  const t0 = Date.now();
  let p = await pose();
  while (Date.now() - t0 < budgetMs) {
    p = await pose();
    if (!p) throw new Error("pose lost");
    const dx = tx - p.x, dz = tz - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= stop) return { dist, pose: p };
    const want = Math.atan2(dx, dz);
    const err = wrapPi(want - p.yaw);
    if (Math.abs(err) > 0.12) { await turn(err); continue; }
    await key("KeyW", "w", true);
    await sleep(1200);
    await key("KeyW", "w", false);
    await sleep(150);
  }
  p = await pose();
  return { dist: Math.hypot(tx - p.x, tz - p.z), pose: p, timeout: true };
}

// ---------- boot ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[turretpresent] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, DATABASE_URL: "", POSTGRES_URL: "" } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[turretpresent] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[turretpresent] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 160) : "UNREACHABLE"}`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
// FLOW_DPR=1 halves the raster load — the multi-crew box wedges
// renderers at dpr 2 on this 600x960 stage (ground-troops pattern).
await emulate(page, { width: 600, height: 960, dpr: Number(process.env.FLOW_DPR || 2) });
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception?.description || d.text || "exception").slice(0, 160));
  }
});

// ---------- login + founding (the proven house path) ----------
await step("1.1", "sign up + found a colony (fresh local account)", async () => {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  for (let i = 0; i < 16; i++) {
    const t = await bodyText().catch(() => "");
    if (/Choose your language/i.test(t)) {
      const c = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Continue'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
      if (c) { await tap(page, c.x, c.y); await sleep(2000); }
    } else if (/Create an account|Log in|Formations Grounds/i.test(t)) break;
    await sleep(1200);
  }
  const inGame = async () => !!(await findBtn("World", true).catch(() => null));
  if (await inGame()) return pass("session restored — already in game");
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
  }
  const userOk = await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, USER);
  const passOk = await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PASS);
  if (!userOk || !passOk) return fail(`signup inputs not found user=${userOk} pass=${passOk}`);
  await sleep(400);
  const b = await findBtn(/Create Account/i);
  if (!b) return fail("no Create Account button");
  await tap(page, b.x, b.y);
  await sleep(5000);
  t = await bodyText();
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await tap(page, en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(3000); }
  }
  const planetPts = () => evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c || !c.__planets) return null; const r = c.getBoundingClientRect(); const dpr = c.width / r.width; return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr })); })()`).catch(() => null);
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
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Turret Cradle");
    await sleep(500);
    const fb = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (fb) { await tap(page, fb.x, fb.y); await sleep(6000); }
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  return pass(`account ${USER} founded and in game; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

await step("1.2", "Barracks muster — one real order (forces the world state, beachheads included, to persist)", async () => {
  // PROBE FIX (owed-proofs crew, Nov 3): this leg ran with NO card
  // dismissal — FIRST VISIT cards and Vaskar's appointment float
  // ride above the Barracks and eat the muster taps (the turret-info
  // drive dismisses both inside its muster loop and passes; this
  // drive failed deterministically at 'never showed Training').
  await clearIntroCards().catch(() => {});
  await evaluate(page, `(() => { const x = document.querySelector('[data-testid="adjutant-appoint-later-x"]'); if (x) { x.click(); return true; } return false; })()`).catch(() => {});
  await sleep(700);
  let troopsUp = false;
  for (let i = 0; i < 10 && !troopsUp; i++) {
    const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="nav-troops"]'); if (!e) return null; e.scrollIntoView({ inline: 'center', block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (el) { await tap(page, el.x, el.y); await sleep(2000); }
    troopsUp = !!(await byTestId("troops-tab"));
    if (!troopsUp) await sleep(1000);
  }
  if (!troopsUp) return fail("troops-tab absent on the Barracks page");
  let started = false;
  for (let attempt = 0; attempt < 2 && !started; attempt++) {
    await clearIntroCards().catch(() => {});
    const ok = await setInput(`document.querySelector('#muster-count-bulwark')`, "2");
    if (!ok) return fail("no muster-count input for bulwark");
    await sleep(250);
    if (!(await tapTestId("muster-bulwark"))) return fail("no muster button for bulwark");
    await sleep(1500);
    started = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="muster-bulwark"]'); return !!b && /Training/.test(b.textContent || ''); })()`).catch(() => false);
  }
  if (!started) return fail("bulwark muster never showed Training after 2 attempts");
  // The mutation advances + persists state; ensureBeachheads seeds
  // the first strip on that advance. Poll the save for the bunkers.
  const savePath = `${SITE_DIR}data/saves/${USER.toLowerCase()}.json`;
  for (let i = 0; i < 20; i++) {
    try {
      const raw = JSON.parse(await readFile(savePath, "utf8"));
      const g = raw.games[raw.activeGameId];
      if (((g?.beachheads ?? [])[0]?.bunkers ?? []).length > 0) return pass("muster persisted; the strip's bunkers are in the save");
    } catch {}
    await sleep(1500);
  }
  return fail("beachheads never appeared in the save after the muster");
});

let target = null; // { bunkerId, x, z } in ground meters
await step("1.3", "fixture seed — Ohya appointed; Trebuchet + Thunder emplaced on the bunker nearest the door", async () => {
  const savePath = `${SITE_DIR}data/saves/${USER.toLowerCase()}.json`;
  const raw = JSON.parse(await readFile(savePath, "utf8"));
  const game = raw.games[raw.activeGameId];
  if (!game) return fail("no active game in the local save");
  game.escortAssignments = { ...(game.escortAssignments || {}), beachhead: "ohya" };
  game.earnedHeroes = Array.from(new Set([...(game.earnedHeroes || []), "ohya"]));
  // The bunker nearest the command door gets the guns — the fields
  // the bunker card's own emplace verb writes.
  let best = null;
  for (const bh of game.beachheads ?? []) {
    for (const b of bh.bunkers ?? []) {
      const m = { x: (b.x - 0.5) * FIELD_W, z: (b.y - 0.5) * FIELD_D };
      const d = Math.hypot(m.x - DOOR.x, m.z - DOOR.z);
      if (!best || d < best.d) best = { bh, b, m, d };
    }
  }
  if (!best) return fail("no bunkers in the save's beachheads");
  best.b.emplaced = [
    { kind: "trebuchet", name: "Trebuchet" },
    { kind: "thunder-turret", name: "Thunder Turret" },
  ];
  best.b.depot = 96;
  target = { bunkerId: best.b.id, x: best.m.x, z: best.m.z };
  await writeFile(savePath, JSON.stringify(raw));
  await page.send("Page.navigate", { url: `${BASE}/play` });
  const t0 = Date.now();
  while (Date.now() - t0 < 120000) {
    if (await findBtn("World", true).catch(() => null)) return pass(`seeded ${best.b.id} at ${Math.round(best.m.x)},${Math.round(best.m.z)} (${Math.round(best.d)} m from the door)`);
    const t = await bodyText().catch(() => "");
    if (/Found a Colony|Create an account/i.test(t)) {
      await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Log In'); if (b) b.click(); return !!b; })()`).catch(() => {});
      await sleep(1200);
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, USER);
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, PASS);
      await sleep(400);
      await evaluate(page, `(() => { const bs = [...document.querySelectorAll('button')].filter(x => x.offsetParent && x.textContent.trim() === 'Log In'); const el = bs[bs.length - 1]; if (el) el.click(); return !!el; })()`).catch(() => {});
      await sleep(5000);
    }
    await sleep(1500);
  }
  return fail("reload never restored the in-game surface");
});

async function clearIntroCards() {
  for (let i = 0; i < 12; i++) {
    const t = await bodyText();
    if (!/FIRST VISIT/i.test(t)) return true;
    const acted = await evaluate(page, `(() => {
      const card = [...document.querySelectorAll('div')].find(d => d.offsetParent && /FIRST VISIT/i.test(d.textContent || '') && (d.textContent || '').length < 900);
      const scope = card || document;
      const btns = [...scope.querySelectorAll('button')].filter(b => b.offsetParent);
      const next = btns.find(b => /Next|Got it|Done|Begin|Close/i.test(b.textContent));
      const x = btns.find(b => (b.textContent || '').trim() === '×' || (b.textContent || '').trim() === '✕' || /close/i.test(b.getAttribute('aria-label') || ''));
      const b = next || x;
      if (!b) return false;
      b.click();
      return true;
    })()`);
    if (!acted) break;
    await sleep(1200);
  }
  return !/FIRST VISIT/i.test(await bodyText());
}
await step("1.5", "first-visit cards cleared", async () => ((await clearIntroCards()) ? pass("cleared") : fail("card still up")));

await step("2.0", "beachhead page opens", async () => {
  // PROBE FIX (owed-proofs crew, Nov 3): clear the first-visit /
  // walkthrough overlays before nav taps — run 7 looped 10 taps
  // without the page ever rendering while a card float was up.
  await clearIntroCards().catch(() => {});
  await evaluate(page, `(() => { const x = document.querySelector('[data-testid="walk-exit"]'); if (x) { x.click(); return true; } return false; })()`).catch(() => {});
  await sleep(600);
  for (let i = 0; i < 10; i++) {
    const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="nav-beachhead"]'); if (!e) return null; e.scrollIntoView({ inline: 'center', block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (el) { await tap(page, el.x, el.y); await sleep(2000); }
    if ((await byTestId("beachhead-page")) || (await byTestId("beachhead-view"))) return pass("beachhead mounted");
    await sleep(1000);
  }
  return fail("beachhead never rendered");
});
await step("2.1", "Take the ground — boots land", async () => {
  await clearIntroCards();
  const door = await evaluate(page, `(() => {
    const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /Take the ground/i.test(x.textContent));
    if (!b) return null;
    b.scrollIntoView({ block: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (!door) return fail("no 'Take the ground' door");
  await tap(page, door.x, door.y);
  let gv = null;
  for (let i = 0; i < 20 && !gv; i++) { gv = await byTestId("ground-view"); if (!gv) await sleep(1000); }
  if (!gv) return fail("ground-view never mounted");
  await sleep(3000);
  return pass("on the ground");
});

let turretBoxes = [];
await step("3.0", "scene carries the emplaced turrets; third person; cutouts fetched", async () => {
  if (!(await tapTestId("ground-cam-toggle"))) return fail("no cam toggle");
  await sleep(2000);
  const scene = await ground((g) => ({
    boxes: g.scene.boxes.filter((b) => b.kind === "turret").map((b) => ({ id: b.id, kind: b.kitKind, cx: Math.round(b.cx * 10) / 10, cz: Math.round(b.cz * 10) / 10, h: b.height })),
  }));
  turretBoxes = scene?.boxes ?? [];
  console.log("[turretpresent] turret boxes:", JSON.stringify(turretBoxes));
  if (turretBoxes.length < 2) return fail(`expected >=2 turret boxes, saw ${turretBoxes.length}`);
  let art = false;
  for (let i = 0; i < 20 && !art; i++) {
    art = await evaluate(page, `performance.getEntriesByType('resource').some((e) => e.name.includes('/art/turrets/sprites/'))`).catch(() => false);
    if (!art) await sleep(1000);
  }
  await sleep(1500);
  return art ? pass(`turret cutouts fetched; boxes=${turretBoxes.map((b) => b.kind).join("+")}`) : fail("turret sprite art never fetched");
});

await step("3.1", "walk to the guns — stand off 7 m, Hans's angle", async () => {
  const tb = turretBoxes[0];
  if (!tb) return fail("no turret box to walk to");
  const r = await walkTo(tb.cx, tb.cz, 7);
  console.log(`[turretpresent] walked: dist=${r.dist?.toFixed(1)} pose=${JSON.stringify(r.pose)} timeout=${!!r.timeout}`);
  // Face the turret squarely for the portrait frames.
  const p = await pose();
  await turn(wrapPi(Math.atan2(tb.cx - p.x, tb.cz - p.z) - p.yaw));
  await sleep(600);
  if (r.dist > 12) return fail(`walk ended ${r.dist.toFixed(1)} m out — too far for the portrait frames`);
  return pass(`standing ${r.dist.toFixed(1)} m from the ${tb.kind}`);
});
await screenshot(page, `${SHOTS}/01-turret-stand.png`);
await step("3.2", "BURST — 10 frames standing at the guns (whole machines, whole troops)", async () => {
  for (let i = 0; i < 10; i++) {
    await screenshot(page, `${SHOTS}/burst-${String(i).padStart(2, "0")}.png`);
    await sleep(450);
  }
  const st = await ground((g) => ({ fps: Math.round(g.fps()), pose: g.pose(), party: g.party() }));
  console.log("[turretpresent] at guns:", JSON.stringify(st));
  return pass("burst captured at the guns");
});
await step("3.3", "close-up — 3.5 m: the mount, the shadow, the silhouette", async () => {
  const tb = turretBoxes[0];
  if (!tb) return fail("no turret box for the close-up");
  const r = await walkTo(tb.cx, tb.cz, 3.5, 60000);
  const p = await pose();
  await turn(wrapPi(Math.atan2(tb.cx - p.x, tb.cz - p.z) - p.yaw));
  await sleep(600);
  await screenshot(page, `${SHOTS}/02-turret-close.png`);
  return pass(`close frame at ${r.dist.toFixed(1)} m`);
});
await step("3.4", "the other side — circle 180°: the machine stands from every side", async () => {
  const tb = turretBoxes[0];
  if (!tb) return fail("no turret box for the far-side frame");
  // Step to the far side of the turret and look back at it.
  const p0 = await pose();
  const away = Math.atan2(p0.x - tb.cx, p0.z - tb.cz);
  const fx = tb.cx + Math.sin(away) * 8, fz = tb.cz + Math.cos(away) * 8;
  await walkTo(fx, fz, 2.5, 90000);
  const p = await pose();
  await turn(wrapPi(Math.atan2(tb.cx - p.x, tb.cz - p.z) - p.yaw));
  await sleep(600);
  await screenshot(page, `${SHOTS}/03-turret-farside.png`);
  return pass("far-side frame captured");
});

record("Z", "JS exceptions", exceptions.length === 0 ? "PASS" : "FAIL", exceptions.slice(0, 3).join(" ;; "));
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`\n=== turret-presentation drive: ${results.length - fails}/${results.length} PASS ===`);
process.exit(fails ? 1 : 0);
