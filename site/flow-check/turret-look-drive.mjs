// TURRET LOOK AUDIT DRIVE — walk the seeded 13-kind row on the home
// ground and frame every kind at player distance (turret-look crew,
// Nov 14 2026). Fixture: flow-check/turret-look-seed.mjs (account
// tlcrew) — all 13 kinds free-placed in a row at z=100, x -60..+60
// step 10, wrecked chaingun at x=-70, wrecked thunder at x=+70.
// Spawn (0, 122.6) faces the shore (-z); WALK_SPEED 3.4 m/s, so the
// pass walks W to z~109 (9 m out), strafes the row in 2.94 s legs
// (10 m), and closes W 0.9 s (~6 m) per kind.
//
// Run: FLOW_BIND_IP=127.0.0.126 FLOW_CDP_PORT=9756 bun flow-check/turret-look-drive.mjs
// FLOW_PFX=before- | after- names the frames; FLOW_SKIP_BUILD=1 reuses dist.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const PFX = process.env.FLOW_PFX || "before-";
const SHOTS = new URL(`./shots-turret-look/`, import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4570);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-turret-look";
const USER = "tlcrew";
const PASS = "test1234";

const KINDS = [
  "chaingun", "rocket-turret", "longeye-post", "supply-turret",
  "plasma-lance", "emp-turret", "flak-turret", "thunder-turret",
  "targeting-array", "aegis-interceptor", "radar-tower",
  "graviton-turret", "trebuchet",
];

const exceptions = [];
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
const spriteFetches = () => evaluate(page, `performance.getEntriesByType('resource').map((e) => e.name).filter((n) => n.includes('/art/turrets/')).map((n) => n.split('/').pop())`);
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
})()`);

await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[turretlook] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, DATABASE_URL: "", POSTGRES_URL: "" } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[turretlook] dist server never came up"); process.exit(2); }

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: 390, height: 844, dpr: 2 });
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception?.description || d.text || "exception").slice(0, 160));
  }
});
const dismissDebrief = async () => {
  for (let i = 0; i < 4; i++) {
    const t = await bodyText().catch(() => "");
    if (!/THE DAILY DEBRIEF/i.test(t)) return;
    const later = await findBtn("Later", true).catch(() => null);
    if (later) { await tap(page, later.x, later.y); await sleep(1200); } else break;
  }
};

// ---------- login (seeded local account — probe-proven sequence) ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const inGame = async () => !!(await findBtn("World", true).catch(() => null));
await sleep(5000);
for (let i = 0; i < 20; i++) {
  const hasPw = await evaluate(page, `[...document.querySelectorAll('input')].some(x => x.type === 'password')`).catch(() => false);
  if (hasPw || (await inGame())) break;
  await sleep(1500);
}
for (let attempt = 0; attempt < 2 && !(await inGame()); attempt++) {
  for (let i = 0; i < 10; i++) {
    const n = await evaluate(page, `[...document.querySelectorAll('button')].filter(x => x.offsetParent && x.textContent.trim() === 'Log In').length`).catch(() => 0);
    if (n >= 2) break;
    const tabClicked = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Log In'); if (!b) return false; b.click(); return true; })()`).catch(() => false);
    if (tabClicked) await sleep(1200);
    await sleep(800);
  }
  const filled = await evaluate(page, `(() => {
    const set = (inp, v) => { const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value'); p.set.call(inp, v); inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); };
    const t = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type);
    const pw = [...document.querySelectorAll('input')].find(i => i.type === 'password');
    if (t) set(t, ${JSON.stringify(USER)});
    if (pw) set(pw, ${JSON.stringify(PASS)});
    return { t: !!t, pw: !!pw };
  })()`).catch(() => ({ t: false, pw: false }));
  await sleep(500);
  const sb = await evaluate(page, `(() => { const bs = [...document.querySelectorAll('button')].filter(x => x.offsetParent && x.textContent.trim() === 'Log In'); const el = bs[bs.length - 1]; if (!el) return false; el.click(); return true; })()`).catch(() => false);
  console.log(`[LOGIN] attempt ${attempt + 1}: filled=${JSON.stringify(filled)} submit=${sb}`);
  if (sb) await sleep(4500);
}
console.log(await inGame() ? `[LOGIN] in game as ${USER}` : "[LOGIN] not in game yet — settling founding/language");
// A store-seeded account still owes the founding PLACEMENT step and
// the first-run language card (the flow probe's step-1.4 lesson:
// founding succeeds INTO the placement step, whose buttons read
// "Settle on the surveyed ground — <section>").
for (let i = 0; i < 24 && !(await inGame()); i++) {
  const t = await bodyText().catch(() => "");
  if (/Choose your language/i.test(t)) {
    const c = await findBtn("Continue", true).catch(() => null);
    if (c) { await tap(page, c.x, c.y); await sleep(1500); continue; }
  }
  if (/Settle on the surveyed ground|Found my colony here/i.test(t)) {
    const b = await evaluate(page, `(() => {
      const el = [...document.querySelectorAll('button')].find(x => x.offsetParent && /Settle on the surveyed ground/i.test(x.textContent))
        || [...document.querySelectorAll('button')].find(x => x.offsetParent && /Found my colony here/i.test(x.textContent));
      if (!el) return null;
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (b) { await tap(page, b.x, b.y); await sleep(2500); continue; }
  }
  const got = await findBtn("Got it", true).catch(() => null);
  if (got) { await tap(page, got.x, got.y); await sleep(1200); continue; }
  await sleep(1200);
}
console.log(await inGame() ? `[LOGIN] in game as ${USER}` : "[LOGIN] FAILED to reach in-game");
await dismissDebrief();

async function dismissLanguage() {
  for (let i = 0; i < 3; i++) {
    const t = await bodyText().catch(() => "");
    if (!/Choose your language/i.test(t)) return true;
    const c = await findBtn("Continue", true).catch(() => null);
    if (!c) return false;
    await tap(page, c.x, c.y);
    await sleep(1500);
  }
  return !/Choose your language/i.test(await bodyText().catch(() => ""));
}

async function clearIntroCards() {
  // Every first-run overlay that can stand over the Cradle and eat a
  // door tap: the FIRST VISIT tour, the ADJUTANT MEET card (Skip /
  // Next), a stray "Got it" beat. Loop until none of them matches.
  for (let i = 0; i < 16; i++) {
    const t = await bodyText().catch(() => "");
    const hasTour = /FIRST VISIT/i.test(t);
    const hasMeet = /YOUR ADJUTANT/i.test(t);
    if (!hasTour && !hasMeet) {
      const got = await findBtn("Got it", true).catch(() => null);
      if (!got) return true;
      await tap(page, got.x, got.y);
      await sleep(1000);
      continue;
    }
    const acted = await evaluate(page, `(() => {
      const card = [...document.querySelectorAll('div')].find(d => d.offsetParent && (/FIRST VISIT/i.test(d.textContent || '') || /YOUR ADJUTANT/i.test(d.textContent || '')) && (d.textContent || '').length < 900);
      const scope = card || document;
      const btns = [...scope.querySelectorAll('button')].filter(b => b.offsetParent);
      const skip = btns.find(b => (b.textContent || '').trim() === 'Skip');
      const next = btns.find(b => /Next|Got it|Done|Begin|Close/i.test(b.textContent));
      const x = btns.find(b => (b.textContent || '').trim() === '×' || (b.textContent || '').trim() === '✕' || /close/i.test(b.getAttribute('aria-label') || ''));
      const b = skip || next || x;
      if (!b) return false;
      b.click();
      return true;
    })()`).catch(() => false);
    if (!acted) break;
    await sleep(1200);
  }
  const t = await bodyText().catch(() => "");
  return !/FIRST VISIT|YOUR ADJUTANT/i.test(t);
}

// The PROLOGUE film plays at every login (owner law) with a hard
// SKIP INTRO from the first second — a drive that doesn't skip it
// walks a cinema, not the ground (this crew's first pass did
// exactly that: every frame was film). Skip whenever it stands.
const skipIntro = async () => {
  const b = await findBtn(/SKIP INTRO/i).catch(() => null);
  if (b) { await tap(page, b.x, b.y); await sleep(1500); return true; }
  return false;
};
for (let i = 0; i < 20; i++) { if (!(await skipIntro())) break; }

// ---------- cradle → beachhead → ground ----------
// The beachhead ground is the surface this audit grades on: the
// proven WASD-walking surface (turret-skins-ground-frames crew)
// and the ground Hans emplaces on. (The home-ground pass stood
// the same packs behind section terrain — frames inconclusive;
// logged in the checkpoint, not chased.)
await clearIntroCards();
await dismissLanguage();
await dismissDebrief();
for (let i = 0; i < 12; i++) {
  await clearIntroCards();
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="nav-beachhead"]'); if (!e) return null; e.scrollIntoView({ inline: 'center', block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (el) { await tap(page, el.x, el.y); await sleep(2000); }
  if (await byTestId("beachhead-page") || await byTestId("beachhead-view")) break;
  await sleep(1000);
}
await dismissDebrief();
await clearIntroCards();
let door = null;
for (let i = 0; i < 12 && !door; i++) {
  door = await evaluate(page, `(() => {
    const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /Take the ground/i.test(x.textContent));
    if (!b) return null;
    b.scrollIntoView({ block: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  if (!door) await sleep(1200);
}
if (!door) { console.log("[turretlook] no Take-the-ground door"); process.exit(1); }
await tap(page, door.x, door.y);
let gv = null;
for (let i = 0; i < 45 && !gv; i++) {
  await skipIntro();
  gv = await byTestId("ground-view");
  if (!gv) await sleep(1000);
}
console.log(gv ? "[turretlook] on the ground" : "[turretlook] GROUND NEVER MOUNTED");
if (!gv) {
  await screenshot(page, `${SHOTS}/${PFX}ground-never-mounted.png`);
  console.log("=== BODY ===\n", (await bodyText().catch(() => "")).slice(0, 1500));
  process.exit(1);
}
await sleep(1500);
await clearIntroCards();
await sleep(600);
// wait for every kind's cutout to land
const t0 = Date.now();
let fetched = [];
while (Date.now() - t0 < 45000) {
  fetched = await spriteFetches().catch(() => []);
  const have = KINDS.filter((k) => fetched.some((n) => n === `${k}.webp`));
  if (have.length === KINDS.length) break;
  await sleep(1000);
}
console.log(`[turretlook] sprite fetches: ${fetched.join(", ")}`);

// Fold the RADAR legend card: in the BEFORE frames it covers the
// frame-left where turrets land (Window Law: minus folds it away).
await evaluate(page, `(() => {
  const b = [...document.querySelectorAll('button')].find(x => {
    const r = x.getBoundingClientRect();
    return (x.getAttribute('aria-label') || '') === 'Minimise' && r.x < 220 && r.y < 220 && r.width > 0;
  });
  if (b) { b.click(); return true; }
  return false;
})()`).then((ok) => console.log(`[turretlook] radar legend minimised: ${ok}`)).catch(() => {});
await sleep(600);

// ---------- frame-cost probe (standing at spawn, row ahead) ----------
// Wall-clock capped: the CPU renderer's long tasks make a fixed
// 300-frame sample outlast the CDP window on this box (first pass
// timed out) — sample 6 s of wall time and report what arrived.
const frameCost = await evaluate(page, `new Promise((resolve) => {
  const deltas = [];
  let last = performance.now();
  const t0 = last;
  const tick = (t) => {
    deltas.push(t - last);
    last = t;
    if (t - t0 < 6000) requestAnimationFrame(tick);
    else {
      const sorted = [...deltas].sort((a, b) => a - b);
      const avg = deltas.reduce((a, b) => a + b, 0) / Math.max(1, deltas.length);
      resolve({ frames: deltas.length, avgMs: +avg.toFixed(2), p95Ms: +sorted[Math.floor(sorted.length * 0.95)].toFixed(2), maxMs: +sorted[sorted.length - 1].toFixed(2), fps: +(1000 / avg).toFixed(1) });
    }
  };
  requestAnimationFrame(tick);
})`, true).catch((e) => ({ error: String(e).slice(0, 120) }));
console.log(`[turretlook] frame cost at spawn: ${JSON.stringify(frameCost)}`);

// ---------- the walk ----------
const key = (code, k, down) => page.send("Input.dispatchKeyEvent", { type: down ? "keyDown" : "keyUp", code, key: k });
// FLOW_SLOW: on this throttled box the ground renderer runs ~2.6
// fps and movement integrates per (clamped) frame — wall-clock
// speed measured ~0.9 m/s against the model's 3.4. Leg times are
// written for true speed and scaled by this factor (calibrated
// from the first beachhead pass: 13.2 s of W ≈ 12 m).
const SLOW = Number(process.env.FLOW_SLOW || 3.8);
const hold = async (code, k, ms) => { await key(code, k, true); await sleep(Math.round(ms * SLOW)); await key(code, k, false); await sleep(250); };
const shot = async (name) => {
  // The proactive adjutant's dwell pop-up covers the lower frame —
  // send it away ("I'm good") before any graded frame.
  const good = await findBtn("I'm good", true).catch(() => null);
  if (good) { await tap(page, good.x, good.y); await sleep(500); }
  await screenshot(page, `${SHOTS}/${PFX}${name}.png`);
  console.log(`[shot] ${PFX}${name}`);
};

await shot("00-spawn");
// bh-1's spawn stands at (0, ~154) — findSpawn nudged it off the
// door apron (the turret-skins-ground-frames crew measured the
// same) — so the row at z=100 is ~54 m out, not 22.6. Approach in
// six 2.2 s legs (~7.5 m each at true speed) with a frame per leg.
for (let leg = 1; leg <= 6; leg++) {
  await hold("KeyW", "w", 2200);
  await shot(`approach-${leg}`);
}
await shot("01-center-9m");

// ---------- THE PROMPT ORACLE ----------
// GroundView offers "Work the <name>" when the avatar stands
// within 3.5 m of a fielded pack turret's center (the standing-
// turret door). Polling that chip turns positioning from dead
// reckoning into a closed loop: strafe in ~3.4 m steps, log the
// chip at every step, and shoot a close frame whenever a kind's
// window is ENTERED (name change, or the chip returning after a
// gap — the two wrecks prompt under their live kind's name, so a
// re-entry after a gap is a new stand). MEASURED on the first
// oracle pass: D strafes WEST (-x), A strafes EAST (+x) — the
// reverse of the naive mapping at this facing — and an avatar
// can wedge against a box (33 identical chips): a stuck chip
// earns a forward/back jiggle to break the wedge.
const promptNow = async () => {
  const t = await bodyText().catch(() => "");
  const m = t.match(/Work the ([^\n]{3,40})/);
  return m ? m[1].trim() : null;
};
const stepLog = [];
const runPass = async (dirKey, dirKeyName, dirLabel, steps) => {
  let lastPrompt = null, dry = 0, sameName = 0, nudges = 0;
  for (let s = 0; s < steps; s++) {
    await hold(dirKey, dirKeyName, 1000);
    const p = await promptNow();
    stepLog.push({ leg: `${dirLabel}-${s}`, prompt: p });
    const entered = !!p && (p !== lastPrompt || dry >= 2);
    if (p && p === lastPrompt) sameName++; else sameName = 0;
    if (sameName >= 4) {
      // wedged: jiggle forward and back to break the box corner
      await hold("KeyW", "w", 600);
      await hold("KeyS", "s", 600);
      stepLog.push({ leg: `${dirLabel}-${s}-jiggle`, prompt: await promptNow() });
      sameName = 0;
    }
    await shot(`pass-${dirLabel}-${String(s).padStart(2, "0")}`);
    if (entered) {
      await hold("KeyW", "w", 700); // close to ~2 m out
      await shot(`near-${dirLabel}-${String(s).padStart(2, "0")}`);
      await hold("KeyS", "s", 700);
      dry = 0;
    } else if (!p) {
      dry++;
      if (dry === 6 && nudges === 0) { await hold("KeyS", "s", 500); nudges++; dry = 0; }
      else if (dry === 6 && nudges === 1) { await hold("KeyW", "w", 1000); nudges++; dry = 0; }
    } else dry = 0;
    lastPrompt = p;
  }
};
// West first (D): thunder, flak, emp, plasma, supply, longeye,
// rocket, chaingun, and the chaingun wreck at the end of the row.
await runPass("KeyD", "d", "west", 30);
console.log("[turretlook] west pass done");
// East back (A): the whole row again, then targeting-array,
// aegis, radar, graviton, trebuchet, and the thunder wreck.
await runPass("KeyA", "a", "east", 58);
console.log("[turretlook] east pass done");
// step back south for the whole-row lineup
await hold("KeyS", "s", 8000);
await shot("99-lineup-wide");

const results = { pfx: PFX, spritesFetched: fetched, frameCost, stepLog, exceptions: exceptions.slice(0, 8) };
await writeFile(`${SHOTS}/${PFX}results.json`, JSON.stringify(results, null, 2));
console.log(`[turretlook] exceptions: ${exceptions.length} :: ${exceptions.slice(0, 4).join(" ;; ")}`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(0);
