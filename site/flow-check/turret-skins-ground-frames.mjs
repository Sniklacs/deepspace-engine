// TURRET SKINS — GROUND CLOSE-UP FRAMES (companion to
// turret-skins-check.mjs). The main check proved the ground faces load
// (all 13 cutouts fetched + composited) but its blind walk never
// framed a gun: the turret boxes stand at the bunkers' shore-side
// corners, off the spawn's walk line. This drive navigates by the
// model's own numbers (ground-model.ts): FIELD 520×320, spawn
// (0, +154) facing the shore (−z); fixture bunker bk-bh-1-45 (bastion,
// 19×13) centers (16.5, 143.6); its Chaingun corner stands at
// (9.4, 135.0) and its Plasma Lance at (23.6, 135.0). Strafe + walk
// in short legs with a frame per leg, ending ~9 m out facing both guns.
// Run: FLOW_CDP_PORT=9585 bun flow-check/turret-skins-ground-frames.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-turret-skins/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4553);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-turret-skins-gframes";
const USER = process.env.SKIN_USER || "SkinCrew227045";
const PASS = "Pan!Pass2026x";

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
const setInput = (selector, value) => evaluate(page, `(() => {
  const inp = ${selector};
  if (!inp) return false;
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(value)});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);
const spriteFetches = () => evaluate(page, `performance.getEntriesByType('resource').map((e) => e.name).filter((n) => n.includes('/art/turrets/sprites/')).map((n) => n.split('/').pop())`);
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
  console.log("[groundframes] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, DATABASE_URL: "", POSTGRES_URL: "" } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[groundframes] dist server never came up"); process.exit(2); }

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

// ---------- login (existing local account — probe-proven sequence) ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const inGame = async () => !!(await findBtn("World", true).catch(() => null));
await sleep(5000);
for (let i = 0; i < 20; i++) {
  const hasPw = await evaluate(page, `[...document.querySelectorAll('input')].some(x => x.type === 'password')`).catch(() => false);
  if (hasPw || (await inGame())) break;
  await sleep(1500);
}
for (let attempt = 0; attempt < 2 && !(await inGame()); attempt++) {
  // the card's Log In tab (exact text), then the submit is the LAST
  // exact "Log In" button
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
  for (let i = 0; i < 12; i++) {
    const t = await bodyText().catch(() => "");
    if (!/FIRST VISIT/i.test(t)) return true;
    const acted = await evaluate(page, `(() => {
      const card = [...document.querySelectorAll('div')].find(d => d.offsetParent && /FIRST VISIT/i.test(d.textContent || '') && (d.textContent || '').length < 900);
      const scope = card || document;
      const btns = [...scope.querySelectorAll('button')].filter(b => b.offsetParent);
      const next = btns.find(b => /Next|Got it|Done|Begin|Close|Skip/i.test(b.textContent));
      const x = btns.find(b => (b.textContent || '').trim() === '×' || (b.textContent || '').trim() === '✕' || /close/i.test(b.getAttribute('aria-label') || ''));
      const b = next || x;
      if (!b) return false;
      b.click();
      return true;
    })()`).catch(() => false);
    if (!acted) break;
    await sleep(1200);
  }
  return !/FIRST VISIT/i.test(await bodyText().catch(() => ""));
}

// ---------- beachhead → ground ----------
await clearIntroCards();
await dismissLanguage();
for (let i = 0; i < 10; i++) {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="nav-beachhead"]'); if (!e) return null; e.scrollIntoView({ inline: 'center', block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (el) { await tap(page, el.x, el.y); await sleep(2000); }
  if (await byTestId("beachhead-page") || await byTestId("beachhead-view")) break;
  await sleep(1000);
}
await dismissDebrief();
const door = await evaluate(page, `(() => {
  const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /Take the ground/i.test(x.textContent));
  if (!b) return null;
  b.scrollIntoView({ block: 'center' });
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
})()`);
if (!door) { console.log("[groundframes] no Take-the-ground door"); process.exit(1); }
await tap(page, door.x, door.y);
let gv = null;
for (let i = 0; i < 20 && !gv; i++) { gv = await byTestId("ground-view"); if (!gv) await sleep(1000); }
console.log(gv ? "[groundframes] on the ground" : "[groundframes] GROUND NEVER MOUNTED");
await sleep(1500);
await clearIntroCards(); // the beachhead first-visit tour rides onto the ground
await sleep(600);
// wait for the faces to composite in
const t0 = Date.now();
while (Date.now() - t0 < 30000) {
  const got = await spriteFetches();
  if (got.some((n) => n.includes("chaingun")) && got.some((n) => n.includes("plasma"))) break;
  await sleep(1000);
}
await sleep(800);
await screenshot(page, `${SHOTS}/02-ground-distance.png`);

// ---------- walk past bk-45, turn back, CLOSE on its Chaingun ----------
// bk-45 spans x 7..26, z 137..150; Chaingun corner (9.4, 135). Walk
// straight south past the bunker, two drags back to ENE (the bearing
// that framed the corner box at ~15 m in the prior run), then close
// in 0.8 s steps with a frame per step — the box grows to fill the
// frame and the face can be graded pixel by pixel.
const key = (code, k, down) => page.send("Input.dispatchKeyEvent", { type: down ? "keyDown" : "keyUp", code, key: k });
const hold = async (code, k, ms) => { await key(code, k, true); await sleep(ms); await key(code, k, false); await sleep(250); };
for (let leg = 0; leg < 4; leg++) await hold("KeyW", "w", 2200);
await drag(page, 300, 420, 80, 420, 14);
await sleep(600);
await drag(page, 300, 420, 80, 420, 14);
await sleep(600);
await screenshot(page, `${SHOTS}/40-close-0.png`);
for (let step = 1; step <= 4; step++) {
  await hold("KeyW", "w", 800);
  await screenshot(page, `${SHOTS}/4${step}-close-${step}.png`);
}
console.log(`[groundframes] exceptions: ${exceptions.length} :: ${exceptions.slice(0, 4).join(" ;; ")}`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(0);
