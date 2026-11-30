// TURRET SKINS — BATTLE FRAMES (companion to turret-skins-check.mjs).
// Run 4 of the main check proved the battle skins at the fetch level
// (plasma + all three defender cutouts drawn, 0 exceptions) but its
// frames were covered by the first-open Squads window + drag tip.
// This drive logs back into that run's account, reopens the proving
// ground, clears the window chrome, and takes clean field frames:
// helm early (attacker Plasma Lance), helm after scout reveal
// (defender Chaingun / Rocket — The Thresher / Thunder), and POV.
// Run: FLOW_CDP_PORT=9583 bun flow-check/turret-skins-battle-frames.mjs
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-turret-skins/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4553);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-turret-skins-frames";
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

await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[battleframes] building the current tree…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV, DATABASE_URL: "", POSTGRES_URL: "" } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[battleframes] dist server never came up"); process.exit(2); }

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

// ---------- login (existing local account — probe-proven sequence) ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const inGame = async () => !!(await findBtn("World", true).catch(() => null));
await sleep(5000);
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
{
  const t = await bodyText().catch(() => "");
  console.log("[LOGIN-DEBUG] text:", t.slice(0, 350).replace(/\n+/g, " | "));
  await screenshot(page, `${SHOTS}/99-login-debug.png`);
}
// debrief off the stage
for (let i = 0; i < 4; i++) {
  const t = await bodyText().catch(() => "");
  if (!/THE DAILY DEBRIEF/i.test(t)) break;
  const later = await findBtn("Later", true).catch(() => null);
  if (later) { await tap(page, later.x, later.y); await sleep(1200); } else break;
}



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

// ---------- arena → proving ground ----------
const tapTestId = async (id) => {
  await evaluate(page, `(() => { const el = document.querySelector('[data-testid="${id}"]'); if (el) el.scrollIntoView({ inline: 'center', block: 'center' }); return !!el; })()`).catch(() => {});
  await sleep(350);
  const pt = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="${id}"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (!pt) return false;
  await tap(page, pt.x, pt.y);
  return true;
};
await clearIntroCards();
await dismissLanguage();
await tapTestId("nav-arena");
await sleep(2500);
await clearIntroCards();
await dismissLanguage();
for (let i = 0; i < 4; i++) {
  const t = await bodyText().catch(() => "");
  if (!/THE DAILY DEBRIEF/i.test(t)) break;
  const later = await findBtn("Later", true).catch(() => null);
  if (later) { await tap(page, later.x, later.y); await sleep(1200); } else break;
}
let watched = false;
for (let i = 0; i < 10 && !watched; i++) {
  await clearIntroCards();
  await dismissLanguage();
  watched = await tapTestId("arena-watch-scene");
  if (!watched) { await tapTestId("nav-arena"); await sleep(2000); }
}
if (!watched) { console.log("[battleframes] no watch-scene button"); process.exit(1); }
let probe = false;
for (let i = 0; i < 40 && !probe; i++) { probe = await evaluate(page, `!!window.__unboundBattleProbe`).catch(() => false); if (!probe) await sleep(1500); }
console.log(probe ? "[battleframes] scene mounted" : "[battleframes] SCENE NEVER MOUNTED");
await sleep(2000);

// ---------- clear the field chrome: drag tip + Squads window ----------
const gotIt = await findBtn("Got it", true).catch(() => null);
if (gotIt) { await tap(page, gotIt.x, gotIt.y); await sleep(800); }
const closed = await evaluate(page, `(() => {
  // The Squads window: a floating panel whose header reads "Squads" —
  // click its ✕ (window close, top-right of the panel).
  const heads = [...document.querySelectorAll('div, h1, h2, h3, span')].filter(d => d.offsetParent && d.textContent.trim() === 'Squads');
  for (const h of heads) {
    let box = h;
    for (let up = 0; up < 6 && box; up++) {
      const b = [...box.querySelectorAll('button')].find(y => (y.textContent || '').trim() === '✕' || (y.getAttribute('aria-label') || '').match(/close/i));
      if (b) { b.click(); return true; }
      box = box.parentElement;
    }
  }
  return false;
})()`).catch(() => false);
console.log(`[battleframes] squads window closed=${closed}`);
await sleep(1200);
await screenshot(page, `${SHOTS}/06-battle-helm-early.png`);
console.log(`[battleframes] early fetches: ${[...new Set(await spriteFetches())].join(", ") || "none"}`);

// wait for the defender reveal (all three defender cutouts fetched)
const need = ["chaingun", "rocket-turret", "thunder-turret"];
const t0 = Date.now();
let got = [];
while (Date.now() - t0 < 240000) {
  got = await spriteFetches();
  if (need.every((n) => got.some((g) => g.includes(n)))) break;
  await sleep(2500);
}
console.log(`[battleframes] revealed fetches: ${[...new Set(got)].join(", ") || "none"}`);
await sleep(600);
await screenshot(page, `${SHOTS}/07-battle-helm-revealed.png`);

// POV: the bottom-bar toggle found in run 4 ("🛸 POV")
const pov = await findBtn(/POV/i).catch(() => null);
if (pov) { await tap(page, pov.x, pov.y); await sleep(2500); await screenshot(page, `${SHOTS}/08-battle-pov.png`); console.log("[battleframes] POV frame taken"); }
// back to MAP for a wide helm frame
const map = await findBtn(/MAP/i).catch(() => null);
if (map) { await tap(page, map.x, map.y); await sleep(2000); await screenshot(page, `${SHOTS}/09-battle-helm-wide.png`); console.log("[battleframes] wide helm frame taken"); }
console.log(`[battleframes] exceptions: ${exceptions.length}`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(0);
