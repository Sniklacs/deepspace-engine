// TARGETED DRIVE — GROUND TURRETS FIRE FOR THEMSELVES (ground-turret-fire
// crew, Nov 3 2026). One local draconians world through the REAL
// vercel-entry handler (flow-check/serve-entry.mjs), seeded through the
// store (flow-check/ground-turret-fire-seed.mjs): colony "gtfcrew" holds
// the shore-most bunker of its first strip with a Chaingun Turret + a
// Plasma Lance emplaced and its depot stocked at 300.
//
//   L1  on the ground beside his own bunker, the auto-fire probe lists
//       both guns standing on that bunker and the shared depot book at
//       the seeded level (the bunker's own cap — the same ledger the
//       goggle's commanded fire spends).
//   L2  the fight starts; the hero NEVER fires (heroShots stays 0) —
//       the chaingun and the plasma fire on their own clocks, and the
//       depot drops by EXACTLY the ruled per-shot prices × the shots
//       the layer's own books counted (5 a chaingun round, 7 a plasma
//       bolt), while Chorus members take damage.
//   L3  the depot is drained to 0 on the save seam; re-entered, the
//       same guns stand SILENT through a live fight — zero shots, the
//       dry latch set, the stockpile untouched at 0. The Supply Law on
//       this ground, both directions.
//
// Per-kind damage numbers, ranges and rates are pinned at unit level
// (src/game/ground/ground-turret-auto.test.ts); this drive proves the
// LIVE loop in the real view. Server runs from its own scratch cwd;
// only this script's PIDs are killed. No fuser, no shared ports.
// Run: cd site && bun flow-check/ground-turret-fire-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, emulate, tap, sleep, screenshot } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const ROOT = "/home/hatch/workspace/ground-turret-fire-drive";
const SCRATCH = `${ROOT}/world`;
const SHOTS = new URL("./shots-ground-turret-fire/", import.meta.url).pathname;
const PORT = 4723;
const BASE = `http://127.0.0.1:${PORT}`;
const PROFILE = `${ROOT}/profile`;
const ACCOUNT = "gtfcrew";

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(12)} ${id.padEnd(4)} ${name}${note ? " — " + note : ""}`);
}
const pass = (note) => ({ status: "PASS", note });
const fail = (note) => ({ status: "FAIL", note });
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 300));
    try { await screenshot(page, `${SHOTS}/fail-${id}.png`); } catch {}
    return undefined;
  }
}
const norm = (s) => (s || "").replace(/\s+/g, " ").trim();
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
const setInputEl = (expr, value) => evaluate(page, `(() => {
  const inp = ${expr};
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
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height,
    text: (el.textContent || '').trim().slice(0, 200), disabled: !!el.disabled };
})()`);
const tapTestId = async (id) => {
  const el = await byTestId(id);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
const tapNav = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({ inline: 'center', block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
const probe = (expr) => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find(x => x.__ground);
  if (!c) return null;
  const g = c.__ground;
  return (${expr});
})()`);
const fight = () => probe(`g.fight()`);
const auto = () => probe(`g.turretAuto()`);
const pose = () => probe(`g.pose()`);
const shot = async (name) => { await screenshot(page, `${SHOTS}/${name}.png`); return true; };
// Steering (the groundtruth crew's closed loop, ported): turn with
// arrow pulses, run with Shift+W, closed on the probe's own pose.
const KEY_NAME = { ShiftLeft: "Shift", ArrowLeft: "ArrowLeft", ArrowRight: "ArrowRight", KeyW: "w", KeyS: "s" };
const key = (code, down) => page.send("Input.dispatchKeyEvent", { type: down ? "keyDown" : "keyUp", code, key: KEY_NAME[code] || code });
const steerTo = async (tx, tz, stopAt = 2.5, timeoutMs = 120000) => {
  const t0 = Date.now();
  await key("ShiftLeft", true);
  await key("KeyW", true);
  try {
    while (Date.now() - t0 < timeoutMs) {
      const p = await pose();
      if (!p) throw new Error("ground probe lost while steering");
      const d = Math.hypot(tx - p.x, tz - p.z);
      if (d <= stopAt) return p;
      const want = Math.atan2(tx - p.x, tz - p.z);
      let err = want - p.yaw;
      while (err > Math.PI) err -= 2 * Math.PI;
      while (err < -Math.PI) err += 2 * Math.PI;
      if (Math.abs(err) > 0.1) {
        const kc = err > 0 ? "ArrowRight" : "ArrowLeft";
        await key(kc, true);
        await sleep(Math.min(280, (Math.abs(err) / 1.9) * 1000));
        await key(kc, false);
      }
      await sleep(110);
    }
  } finally {
    await key("KeyW", false);
    await key("ShiftLeft", false);
  }
  return pose();
};
/** Walk the hero to a stand point ~45 m field-side of his chaingun —
 *  the brief's ground: beside his own bunker, the wave coming to him
 *  across the guns' own clearing. Route: down the spawn plain first,
 *  then across, so the legs stay on open ground. */
const walkToTheGuns = async () => {
  const a = await auto();
  const cg = a?.turrets.find((x) => x.kind === "chaingun");
  if (!cg || cg.x === undefined) return null;
  const dirx = 0 - cg.x, dirz = 55 - cg.z;
  const len = Math.hypot(dirx, dirz) || 1;
  const stand = { x: cg.x + (dirx / len) * 45, z: cg.z + (dirz / len) * 45 };
  await steerTo(0, 55, 3, 90000);
  const p = await steerTo(stand.x, stand.z, 3, 120000);
  return { stand, pose: p, cg };
};

async function dismissFirstVisit() {
  for (let i = 0; i < 6; i++) {
    const t = await bodyText().catch(() => "");
    if (!/FIRST VISIT/i.test(t)) return;
    const x = await evaluate(page, `(() => {
      const b = [...document.querySelectorAll('button')].find(el => el.offsetParent && el.textContent.trim() === '✕');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!x) return;
    await tap(page, x.x, x.y);
    await sleep(800);
  }
}
async function dismissFloats() {
  await dismissFirstVisit();
  for (const re of [/^Skip/i, /Not now/i, /Later/i, /Dismiss/i, /Got it/i]) {
    const b = await findBtn(re).catch(() => null);
    if (b) { await tap(page, b.x, b.y); await sleep(600); }
  }
  const t = await bodyText().catch(() => "");
  if (/THE DAILY DEBRIEF/i.test(t)) {
    const x = await evaluate(page, `(() => {
      const b = [...document.querySelectorAll('button')].find(el => el.offsetParent && el.textContent.trim() === '✕');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (x) { await tap(page, x.x, x.y); await sleep(800); }
  }
}

async function loginAs(uname) {
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await sleep(6000);
  let t = await bodyText();
  if (/Tap to enter/i.test(t)) {
    const door = await findBtn(/Tap to enter/i);
    if (door) { await tap(page, door.x, door.y); await sleep(2500); t = await bodyText(); }
  }
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await tap(page, en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(2000); t = await bodyText(); }
  }
  if (/Create an account|Sign Up/i.test(t)) {
    const tab = await findBtn("Log In", true);
    if (tab) { await tap(page, tab.x, tab.y); await sleep(800); }
  }
  if (!await setInputEl(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, uname)) return fail("no username input");
  if (!await setInputEl(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "test1234")) return fail("no password input");
  await sleep(600);
  const submit = await evaluate(page, `(() => {
    const bs = [...document.querySelectorAll('button')].filter(b => b.offsetParent && /enter|log ?in/i.test(b.textContent) && b.getBoundingClientRect().width > 150);
    const b = bs[bs.length - 1];
    if (!b) return null;
    b.scrollIntoView({ block: 'center', inline: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 40) };
  })()`);
  if (!submit) return fail("no wide enter/login submit found");
  await tap(page, submit.x, submit.y);
  await sleep(5000);
  t = await bodyText();
  const authErr = norm(t).match(/Incorrect password|No colony with that name/);
  if (authErr) return fail(`login refused: ${authErr[0]}`);
  const nav = await findBtn("World", true).catch(() => null) || await findBtn("Lab", true).catch(() => null);
  if (!nav) { await shot("00-login-stuck"); return fail(`no in-game nav after login; saw: ${norm(t).slice(0, 200)}`); }
  await dismissFloats();
  return pass(`in game as ${uname}`);
}

const gotoBeachhead = async () => {
  for (let i = 0; i < 10; i++) {
    await dismissFloats();
    await tapNav("nav-beachhead");
    await sleep(2000);
    if (await byTestId("beachhead-page")) { await dismissFloats(); return true; }
  }
  return false;
};
const enterGround = async () => {
  if (!(await tapTestId("beachhead-take-ground"))) return false;
  for (let i = 0; i < 24; i++) {
    if ((await byTestId("ground-view")) && (await pose())) return true;
    await sleep(750);
  }
  return false;
};
const startFight = async () => {
  for (let i = 0; i < 20; i++) {
    const f = await fight().catch(() => null);
    if (f && f.phase === "fighting") return true;
    await tapTestId("ground-fight-start").catch(() => false);
    await sleep(900);
  }
  const f = await fight().catch(() => null);
  return !!(f && f.phase === "fighting");
};

// PORT PRE-FLIGHT — refuse to start on an occupied port (an orphan
// would silently serve this drive someone else's world).
{
  const taken = await fetch(`${BASE}/api/health`).then(() => true).catch(() => false);
  if (taken) { console.error(`[gtf] port ${PORT} already held — kill the holder first (this drive kills only its own PIDs)`); process.exit(2); }
}
await rm(`${SCRATCH}/data`, { recursive: true, force: true });
await mkdir(SCRATCH, { recursive: true });
await mkdir(SHOTS, { recursive: true });
execFileSync("bun", [`${SITE_DIR}flow-check/ground-turret-fire-seed.mjs`], { cwd: SCRATCH, stdio: "inherit" });
// The seeded depot (exactly the bunker's cap) is the drive's expected
// opening stockpile — read it from the save the seed just wrote.
const SEEDED = JSON.parse(await readFile(`${SCRATCH}/data/saves/${ACCOUNT}.json`, "utf-8"));
const seedState = SEEDED.games[SEEDED.activeGameId];
let EXPECTED_OPEN = null;
for (const bh of seedState.beachheads ?? []) for (const b of bh.bunkers ?? []) {
  if ((b.emplaced ?? []).some((k) => k.kind === "chaingun")) EXPECTED_OPEN = b.depot;
}
console.log(`[gtf] seeded depot (at cap): ${EXPECTED_OPEN}`);

const server = spawn("bash", ["-c", `cd ${JSON.stringify(SCRATCH)} && exec bun ${JSON.stringify(SITE_DIR + "flow-check/serve-entry.mjs")} ${PORT}`], {
  stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "Drive-local world." },
});
server.stdout.on("data", (d) => process.stdout.write(d));
server.stderr.on("data", (d) => process.stderr.write(d));
let shellHealth = null;
for (let i = 0; i < 40 && !shellHealth; i++) {
  try { shellHealth = await (await fetch(`${BASE}/api/health`)).json(); } catch { await sleep(1000); }
}
console.log(`[gtf] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);
if (!shellHealth) { server.kill("SIGKILL"); process.exit(2); }

const { proc, wsUrl } = await launchChrome(PROFILE);
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { server.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: 390, height: 844, dpr: 2 });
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

await step("L0", "login as the seeded colony", async () => loginAs(ACCOUNT));

await step("L1", "ground beside his own bunker: both guns stand, depot book at the seeded cap", async () => {
  if (!(await gotoBeachhead())) return fail("beachhead page never rendered");
  if (!(await enterGround())) return fail("ground view never opened with a live probe");
  await sleep(1200);
  const a = await auto();
  if (!a) return fail("no turretAuto probe on the ground");
  const kinds = a.turrets.map((x) => x.kind).sort();
  if (JSON.stringify(kinds) !== JSON.stringify(["chaingun", "plasma-lance"])) {
    return fail(`auto layer should field the seeded chaingun + plasma-lance; got ${JSON.stringify(a.turrets)}`);
  }
  const depot = a.depots.find((d) => a.turrets[0] && d.bunkerId === a.turrets[0].bunkerId) || a.depots[0];
  if (!depot || EXPECTED_OPEN == null || Math.abs(depot.stockpile - EXPECTED_OPEN) > 0.01) return fail(`depot book should open at the seeded ${EXPECTED_OPEN}; got ${JSON.stringify(a.depots)}`);
  await shot("00-ground-guns-standing");
  return pass(`guns standing: ${a.turrets.map((x) => `${x.kind}@${x.id}`).join(", ")}; depot ${depot.stockpile}`);
});

await step("L2", "fed guns fire on their own clocks; depot pays the exact ruled prices; hero never fires", async () => {
  // The brief's ground is BESIDE HIS OWN BUNKER: the diagnostic run
  // measured the spawn fight ~290 m from the seeded bunker with a
  // container row between — honest LOS kept the chaingun silent
  // there (the plasma found the one open lane). So the hero walks
  // to his guns first; the wave pursues him onto their clearing.
  const walk = await walkToTheGuns();
  if (!walk || !walk.pose) return fail("hero never reached the bunker's ground");
  const dStand = Math.hypot(walk.pose.x - walk.stand.x, walk.pose.z - walk.stand.z);
  if (dStand > 12) return fail(`hero stopped ${dStand.toFixed(0)} m short of the stand point (pose ${JSON.stringify(walk.pose)})`);
  if (!(await startFight())) return fail(`fight never went live: ${JSON.stringify(await fight())?.slice(0, 160)}`);
  let a = null, f = null, shotTaken = false;
  const t0 = Date.now();
  while (Date.now() - t0 < 90000) {
    a = await auto(); f = await fight();
    const cg = a?.turrets.find((x) => x.kind === "chaingun");
    const pl = a?.turrets.find((x) => x.kind === "plasma-lance");
    if (cg && pl && cg.shots >= 5 && pl.shots >= 1) {
      if (!shotTaken) { shotTaken = true; await shot("01-fed-fire"); }
      break;
    }
    await sleep(600);
  }
  a = await auto(); f = await fight();
  if (!a || !f) return fail("probe lost mid-fight");
  const cg = a.turrets.find((x) => x.kind === "chaingun");
  const pl = a.turrets.find((x) => x.kind === "plasma-lance");
  if (!cg || cg.shots < 5) return fail(`chaingun should have fired ≥5 rounds by now; got ${cg?.shots} (phase ${f.phase})`);
  if (!pl || pl.shots < 1) return fail(`plasma should have fired ≥1 bolt by now; got ${pl?.shots}`);
  if (f.heroShots !== 0) return fail(`hero fired ${f.heroShots} shots — the turret proof must be the guns' own`);
  const depot = a.depots.find((d) => d.bunkerId === cg.bunkerId) || a.depots[0];
  const expected = EXPECTED_OPEN - 5 * cg.shots - 7 * pl.shots;
  if (!depot || Math.abs(depot.stockpile - expected) > 0.51) {
    return fail(`depot should read ${expected} (${EXPECTED_OPEN} − 5×${cg.shots} − 7×${pl.shots}); got ${depot?.stockpile}`);
  }
  const wounded = f.members.filter((m) => m.hp01 < 1).length;
  const dead = f.members.filter((m) => m.state === "dead" || m.hp01 <= 0).length;
  if (wounded === 0) return fail("no Chorus member has taken damage while the guns fired");
  return pass(`hero stood at (${walk.pose.x.toFixed(0)}, ${walk.pose.z.toFixed(0)}) beside the bunker; chaingun ${cg.shots} rounds, plasma ${pl.shots} bolts; depot ${EXPECTED_OPEN} → ${depot.stockpile} (exact); members wounded ${wounded}, down ${dead}; hero shots 0`);
});

await step("L3", "depot drained to 0: the same guns stand silent through a live fight", async () => {
  if (!(await tapTestId("ground-exit"))) return fail("no ground-exit");
  await sleep(2500);
  // Drain on the save seam (the beachhead-turret-check pattern): the
  // bunker's depot goes to 0; kit and holder stay.
  const savePath = `${SCRATCH}/data/saves/${ACCOUNT}.json`;
  const saves = JSON.parse(await readFile(savePath, "utf-8"));
  const st = saves.games[saves.activeGameId];
  let drained = null;
  for (const bh of st.beachheads ?? []) for (const b of bh.bunkers ?? []) {
    if ((b.emplaced ?? []).some((k) => k.kind === "chaingun")) { b.depot = 0; drained = b.id; }
  }
  if (!drained) return fail("seeded bunker not found in the save for the drain");
  await writeFile(savePath, JSON.stringify(saves, null, 2));
  await page.send("Page.reload", {});
  await sleep(6000);
  await dismissFloats();
  if (!(await gotoBeachhead())) return fail("beachhead page never re-rendered after the drain");
  if (!(await enterGround())) return fail("ground view never re-opened after the drain");
  await sleep(1000);
  const a0 = await auto();
  if (!a0 || a0.turrets.length === 0) return fail("guns missing on the drained ground");
  const depot0 = a0.depots.find((d) => d.bunkerId === a0.turrets[0].bunkerId) || a0.depots[0];
  if (!depot0 || depot0.stockpile !== 0) return fail(`drained depot book should open at 0; got ${JSON.stringify(a0.depots)}`);
  // Same ground as L2: beside the bunker, so the wave walks into the
  // guns' reach and each gun in turn comes due against a target it
  // can see — and cannot pay. The refusal is what latches dry.
  const walk = await walkToTheGuns();
  if (!walk || !walk.pose) return fail("hero never reached the bunker's ground (drained leg)");
  if (!(await startFight())) return fail("fight never went live on the drained ground");
  let a = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 90000) {
    a = await auto();
    const cg = a?.turrets.find((x) => x.kind === "chaingun");
    const pl = a?.turrets.find((x) => x.kind === "plasma-lance");
    if (cg?.dry && pl?.dry) break;
    const fNow = await fight().catch(() => null);
    if (fNow && fNow.phase !== "fighting") break; // the hero fell — read the books as they stand
    await sleep(1000);
  }
  a = await auto();
  const f = await fight();
  if (!a || !f) return fail("probe lost in the drained fight");
  const shots = a.turrets.reduce((n, x) => n + x.shots, 0);
  if (shots !== 0) return fail(`drained guns fired ${shots} shots — free fire`);
  const cg = a.turrets.find((x) => x.kind === "chaingun");
  if (!cg || !cg.dry) return fail(`chaingun should have latched dry (due, in reach, unpaid); turrets=${JSON.stringify(a.turrets)} phase=${f.phase}`);
  const pl = a.turrets.find((x) => x.kind === "plasma-lance");
  if (!pl || !pl.dry) return fail(`plasma should have latched dry too; turrets=${JSON.stringify(a.turrets)} phase=${f.phase}`);
  const depot = a.depots.find((d) => d.bunkerId === cg.bunkerId) || a.depots[0];
  if (!depot || depot.stockpile !== 0) return fail(`stockpile moved off 0: ${depot?.stockpile}`);
  await shot("02-dry-silence");
  return pass(`0 shots across the drained fight (phase ${f.phase}); both guns dry-latched on refusal; stockpile 0`);
});

console.log(`\n[gtf] done: ${results.filter((r) => r.status === "PASS").length}/${results.length} PASS; exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 5)) console.log(`  EXC: ${e}`);
try { proc.kill("SIGKILL"); } catch {}
try { server.kill("SIGKILL"); } catch {}
process.exit(results.every((r) => r.status === "PASS") ? 0 : 1);
