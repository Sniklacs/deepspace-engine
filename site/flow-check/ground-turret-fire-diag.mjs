// DIAGNOSTIC (ground-turret-fire crew) — geometry truth for the live
// ground fight: where the guns stand, where the wave spawns, how the
// distances close over 60 s. No assertions; prints a poll table.
// Run: cd site && bun flow-check/ground-turret-fire-diag.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, readFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const ROOT = "/home/hatch/workspace/ground-turret-fire-drive";
const SCRATCH = `${ROOT}/world`;
const PORT = 4723;
const BASE = `http://127.0.0.1:${PORT}`;
const PROFILE = `${ROOT}/profile`;
const ACCOUNT = "gtfcrew";

const bodyText = () => evaluate(page, `document.body.innerText`);
const findBtn = (re, exact = false) => evaluate(page, `(() => {
  const re = ${exact ? JSON.stringify(String(re)) : re}; const exact = ${exact ? "true" : "false"};
  const b = [...document.querySelectorAll('button, [role="button"], a')].find(x =>
    x.offsetParent && (exact ? x.textContent.trim() === re : re.test(x.textContent) || re.test(x.getAttribute('aria-label') || '')));
  if (!b) return null;
  b.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 60) };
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
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: (el.textContent || '').trim().slice(0, 120) };
})()`);
const tapTestId = async (id) => { const el = await byTestId(id); if (!el) return false; await tap(page, el.x, el.y); return true; };
const tapNav = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({ inline: 'center', block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!el) return false; await tap(page, el.x, el.y); return true;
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
const KEY_NAME = { ShiftLeft: "Shift", ArrowLeft: "ArrowLeft", ArrowRight: "ArrowRight", KeyW: "w" };
const key = (code, down) => page.send("Input.dispatchKeyEvent", { type: down ? "keyDown" : "keyUp", code, key: KEY_NAME[code] || code });
const steerTo = async (tx, tz, stopAt = 2.5, timeoutMs = 120000) => {
  const t0 = Date.now();
  await key("ShiftLeft", true);
  await key("KeyW", true);
  try {
    while (Date.now() - t0 < timeoutMs) {
      const p = await pose();
      if (!p) throw new Error("probe lost steering");
      if (Math.hypot(tx - p.x, tz - p.z) <= stopAt) return p;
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
async function dismissFloats() {
  for (let i = 0; i < 6; i++) {
    const t = await bodyText().catch(() => "");
    if (!/FIRST VISIT/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const b = [...document.querySelectorAll('button')].find(el => el.offsetParent && el.textContent.trim() === '✕');
      if (!b) return null; const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y); await sleep(800);
  }
  for (const re of [/^Skip/i, /Not now/i, /Later/i, /Dismiss/i, /Got it/i]) {
    const b = await findBtn(re).catch(() => null);
    if (b) { await tap(page, b.x, b.y); await sleep(500); }
  }
}

let page;
{
  const taken = await fetch(`${BASE}/api/health`).then(() => true).catch(() => false);
  if (taken) { console.error(`[diag] port ${PORT} held`); process.exit(2); }
}
await rm(`${SCRATCH}/data`, { recursive: true, force: true });
await mkdir(SCRATCH, { recursive: true });
execFileSync("bun", [`${SITE_DIR}flow-check/ground-turret-fire-seed.mjs`], { cwd: SCRATCH, stdio: "inherit" });
const server = spawn("bash", ["-c", `cd ${JSON.stringify(SCRATCH)} && exec bun ${JSON.stringify(SITE_DIR + "flow-check/serve-entry.mjs")} ${PORT}`], {
  stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "Drive-local world." },
});
server.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 40 && !up; i++) { try { up = !!(await (await fetch(`${BASE}/api/health`)).json()); } catch { await sleep(1000); } }
if (!up) { server.kill("SIGKILL"); process.exit(2); }
const { proc, wsUrl } = await launchChrome(PROFILE);
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { server.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await emulate(page, { width: 390, height: 844, dpr: 2 });

// login
await page.send("Page.navigate", { url: `${BASE}/play` });
await sleep(6000);
let t = await bodyText();
if (/Tap to enter/i.test(t)) { const d = await findBtn(/Tap to enter/i); if (d) { await tap(page, d.x, d.y); await sleep(2500); t = await bodyText(); } }
if (/Choose your language/i.test(t)) {
  const en = await findBtn(/English/i); if (en) { await tap(page, en.x, en.y); await sleep(600); }
  const cont = await findBtn(/Continue/i); if (cont) { await tap(page, cont.x, cont.y); await sleep(2000); t = await bodyText(); }
}
if (/Create an account|Sign Up/i.test(t)) { const tab = await findBtn("Log In", true); if (tab) { await tap(page, tab.x, tab.y); await sleep(800); } }
await setInputEl(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
await setInputEl(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "test1234");
await sleep(600);
const submit = await evaluate(page, `(() => {
  const bs = [...document.querySelectorAll('button')].filter(b => b.offsetParent && /enter|log ?in/i.test(b.textContent) && b.getBoundingClientRect().width > 150);
  const b = bs[bs.length - 1]; if (!b) return null;
  const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
})()`);
await tap(page, submit.x, submit.y);
await sleep(5000);
await dismissFloats();
console.log("[diag] logged in");

// beachhead -> ground
for (let i = 0; i < 10; i++) { await dismissFloats(); await tapNav("nav-beachhead"); await sleep(2000); if (await byTestId("beachhead-page")) break; }
await dismissFloats();
await tapTestId("beachhead-take-ground");
for (let i = 0; i < 24; i++) { if ((await byTestId("ground-view")) && (await pose())) break; await sleep(750); }
const a0 = await auto();
const p0 = await pose();
console.log(`[diag] ground open. hero pose=${JSON.stringify(p0)}`);
console.log(`[diag] turrets=${JSON.stringify(a0?.turrets)} depots=${JSON.stringify(a0?.depots)}`);
const f0 = await fight();
console.log(`[diag] fight before start: ${JSON.stringify(f0 && { phase: f0.phase, alive: f0.alive })}`);

// WALK to the guns first (the drive's L2 shape): stand ~45 m
// field-side of the chaingun, then start the fight there.
{
  const cg = a0?.turrets.find((x) => x.kind === "chaingun");
  const dirx = 0 - cg.x, dirz = 55 - cg.z;
  const len = Math.hypot(dirx, dirz) || 1;
  const stand = { x: cg.x + (dirx / len) * 45, z: cg.z + (dirz / len) * 45 };
  console.log(`[diag] walking: spawn -> (0,55) -> stand (${stand.x.toFixed(0)}, ${stand.z.toFixed(0)})`);
  await steerTo(0, 55, 3, 90000);
  const p = await steerTo(stand.x, stand.z, 3, 120000);
  console.log(`[diag] walked. pose=${JSON.stringify(p)}`);
  const party = await probe(`g.party()`);
  console.log(`[diag] party after walk: ${JSON.stringify(party?.squads)}`);
}

// start the fight
for (let i = 0; i < 20; i++) {
  const f = await fight().catch(() => null);
  if (f && f.phase === "fighting") break;
  await tapTestId("ground-fight-start").catch(() => false);
  await sleep(900);
}
console.log("[diag] fight started; polling 120 s");
const guns = a0?.turrets ?? [];
for (let s = 0; s <= 120; s += 3) {
  const f = await fight().catch(() => null);
  const a = await auto().catch(() => null);
  const hp = await pose().catch(() => null);
  const party = await probe(`g.party()`).catch(() => null);
  if (!f || !a) { console.log(`t+${s}s probe lost`); break; }
  const cg = a.turrets.find((x) => x.kind === "chaingun");
  const pl = a.turrets.find((x) => x.kind === "plasma-lance");
  const mem = f.members.map((m) => {
    const dCg = cg ? Math.hypot(m.x - cg.x, m.z - cg.z).toFixed(0) : "?";
    const dPl = pl ? Math.hypot(m.x - pl.x, m.z - pl.z).toFixed(0) : "?";
    return `${m.kind}@(${m.x},${m.z}) hp${m.hp01} ${m.state} dCG=${dCg} dPL=${dPl}`;
  });
  console.log(`t+${s}s phase=${f.phase} t=${f.t} hero@(${hp?.x},${hp?.z}) heroHp=${f.heroHp01} heroShots=${f.heroShots} cgShots=${cg?.shots} plShots=${pl?.shots} depot=${JSON.stringify(a.depots)}`);
  console.log(`    party=${JSON.stringify(party?.squads?.map((sq) => `${sq.n}@(${sq.x},${sq.z}) ${sq.order} alive=${sq.alive} firing=${sq.firing}`))}`);
  for (const line of mem) console.log(`    ${line}`);
  if (f.phase !== "fighting" && s > 6) { console.log("[diag] fight ended"); break; }
  await sleep(3000);
}
try { proc.kill("SIGKILL"); } catch {}
try { server.kill("SIGKILL"); } catch {}
process.exit(0);
