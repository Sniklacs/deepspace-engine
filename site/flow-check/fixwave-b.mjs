// FIX WAVE B — diagnostic drive for reds 5.1 / 5.2 / 5.6 (battle door).
// Boots like run.mjs/warroom-check (fresh profile, draconians world),
// reaches the globe, cleans overlays the way a player would, then:
//  1. grid-taps canvas points like the crew probe, logging EVERY sheet seen
//  2. optionally (TAPX/TAPY env, CSS px) taps one precise point
//  3. if a site sheet opens, presses Explore and checks the room shows it
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, drag, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4517);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile";
const W = 390, H = 844;
const exceptions = [];
const log = (...a) => console.log("[fxb]", ...a);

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
const sheetOpen = () => evaluate(page, `(() => {
  const el = [...document.querySelectorAll('div')].find(d => d.className && String(d.className).includes('z-20') && d.querySelector('h3'));
  return el ? { title: el.querySelector('h3').textContent.trim(), text: el.innerText.slice(0, 500) } : null;
})()`);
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

// ---------- boot ----------
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  log("building…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("server never up"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => { const s = connect(443, "127.0.0.1"); s.once("connect", () => { s.destroy(); resolve(true); }); s.once("error", () => resolve(false)); });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("tls front never up"); process.exit(2); }
}
const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: W, height: H, dpr: 2 });
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    exceptions.push((d.exception?.description || d.text || "exception").slice(0, 160));
  }
});
const done = (code) => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} process.exit(code); };

// ---------- arrival ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
await waitReady(180000);
const ACCOUNT = "FlowCrew" + String(Date.now()).slice(-6);
{
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Fl0w!CrewPass");
    await sleep(300);
    const b = await findBtn(/Create Account/i);
    await tap(page, b.x, b.y);
    for (let i = 0; i < 16; i++) { await sleep(1500); const tt = await bodyText(); if (/Choose your language|Sealed System|FOUNDING|Choose Your Legend/i.test(tt) || (await inGame())) break; }
  }
  t = await bodyText();
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i); if (en) { await tap(page, en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i); if (cont) { await tap(page, cont.x, cont.y); await sleep(3000); }
    t = await bodyText();
  }
  if (/Create an account/i.test(t)) {
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Fl0w!CrewPass");
    const b = await findBtn(/Create Account/i);
    if (b) { await tap(page, b.x, b.y); await sleep(5000); }
  }
  // star map → draconians
  const planetPts = () => evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c || !c.__planets) return null; const r = c.getBoundingClientRect(); const dpr = c.width / r.width; return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr })); })()`);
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
    log("claim btn:", JSON.stringify(claim));
    if (claim) { await tap(page, claim.x, claim.y); await sleep(3000); }
    log("after claim, body head:", (await bodyText()).slice(0, 150).replace(/\n/g, " | "));
  }
  const tt = await bodyText();
  if (/FOUNDING A COLONY|Choose Your Legend/i.test(tt)) {
    for (let i = 0; i < 5; i++) { const got = await findBtn("Got it", true).catch(() => null); if (!got) break; await tap(page, got.x, got.y); await sleep(900); }
    const race = await findBtn(/draconian/i);
    if (race) { await tap(page, race.x, race.y); await sleep(1000); }
    await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "FlowCrew Cradle");
    await sleep(500);
    const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
    if (b) { await tap(page, b.x, b.y); await sleep(6000); }
  }
  log("in game:", await inGame());
}

// ---------- battle door (crew-identical first steps) ----------
{
  // Start from the globe, as the crew does at 5.1 (post 3.2/2.9): the
  // Cradle walkthrough card dismissed first (it eats nav taps), then the
  // World nav, then the globe's own card dismissed (fix-wave A helper
  // semantics, mirrored here).
  const dismissCard = async () => {
    for (let i = 0; i < 4; i++) {
      const t = await bodyText().catch(() => "");
      if (!/FIRST VISIT/i.test(t)) break;
      const x = await evaluate(page, `(() => {
        const card = [...document.querySelectorAll('div')].find(d => /FIRST VISIT/i.test(d.textContent || '') && d.querySelector('button') && d.getBoundingClientRect().width > 200);
        if (!card) return null;
        const b = [...card.querySelectorAll('button')].find(y => y.textContent.trim() === '✕');
        if (!b) return null;
        const r = b.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      })()`).catch(() => null);
      if (!x) break;
      await tap(page, x.x, x.y);
      await sleep(1000);
    }
  };
  await dismissCard();
  const wp = await findBtn("World", true);
  if (wp) await tap(page, wp.x, wp.y);
  await sleep(5000);
  await dismissCard();
  log("on globe:", await evaluate(page, `!!document.querySelector('canvas')`));
  // Enumerate every visible button matching the crew's goBattles regex, in DOM order.
  const candidates = await evaluate(page, `(() => [...document.querySelectorAll('button, [role="button"], a')]
    .filter(x => x.offsetParent && (/Battles|Battle/i.test(x.textContent) || /Battles|Battle/i.test(x.getAttribute('aria-label') || '')))
    .map(x => { const r = x.getBoundingClientRect(); return { text: x.textContent.trim().slice(0, 50), x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), w: Math.round(r.width), h: Math.round(r.height) }; }))()`);
  log("goBattles candidates (DOM order):", JSON.stringify(candidates));
  // Crew step: tap the first /Battles|Battle/ button.
  const first = await findBtn(/Battles|Battle/i) || await findBtn(/Arena/i);
  log("crew goBattles taps:", JSON.stringify(first));
  if (first) { await tap(page, first.x, first.y); await sleep(3500); }
  let t = await bodyText();
  log("after goBattles: start-affordance words?", /Practice|Spar|Call out|Launch|Start|Begin/i.test(t));
  log("surface text head:", t.slice(0, 600).replace(/\n/g, " | "));
  await screenshot(page, `${SHOTS}/fxb-after-gobattles.png`);

  // Path 2: the Arena tab via the bottom nav.
  const arenaNav = await evaluate(page, `(() => {
    const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Arena');
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  log("arena nav btn:", JSON.stringify(arenaNav));
  if (arenaNav) { await tap(page, arenaNav.x, arenaNav.y); await sleep(4000); }
  t = await bodyText();
  log("arena surface: start words?", /Practice|Spar|Call out|Launch|Start|Begin/i.test(t), "| head:", t.slice(0, 400).replace(/\n/g, " | "));
  await screenshot(page, `${SHOTS}/fxb-arena.png`);
  const watch = await findBtn(/Watch practice battle/i) || await findBtn(/Practice|Spar|Demo|Call out|Start Battle|Begin/i);
  log("start affordance on arena:", JSON.stringify(watch));
  if (watch) {
    await tap(page, watch.x, watch.y);
    await sleep(7000);
    const canvas = await evaluate(page, `!!document.querySelector('canvas')`);
    t = await bodyText();
    log("battle scene canvas?", canvas, "| AUTO/MANUAL badge?", /\bAUTO\b|\bMANUAL\b/.test(t));
    log("battle text hits:", JSON.stringify((t.match(/.{0,40}\b(AUTO|MANUAL)\b.{0,40}/g) || []).slice(0, 3)));
    await screenshot(page, `${SHOTS}/fxb-battle.png`);
    // 5.6: exit and confirm windows retire
    const inBattle = await evaluate(page, `document.body.innerText.includes('Battle Controls') || document.body.innerText.includes('Enemy Forces')`);
    log("battle windows present in view:", inBattle);
    const exitGeo = await evaluate(page, `(() => {
      const b = document.querySelector('[data-testid="battle-scene-close"]');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
      const top = document.elementFromPoint(cx, cy);
      return { x: cx, y: cy, w: r.width, h: r.height, coveredBy: top ? (top === b || b.contains(top) ? "SELF" : (top.textContent || top.tagName).trim().slice(0, 40)) : "NONE" };
    })()`);
    log("battle-scene-close geometry/cover:", JSON.stringify(exitGeo));
    // Crew 5.6 as fixed in run.mjs: close covering windows by their own
    // x until the exit is clear, then tap it.
    let exit = null;
    for (let i = 0; i < 4 && !exit; i++) {
      const probe = await evaluate(page, `(() => {
        const b = document.querySelector('[data-testid="battle-scene-close"]');
        if (!b) return { state: 'absent' };
        const r = b.getBoundingClientRect();
        const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
        const top = document.elementFromPoint(cx, cy);
        if (top === b || b.contains(top)) return { state: 'clear', x: cx, y: cy };
        const frame = top && top.closest ? top.closest('.win-frame') : null;
        if (frame) {
          const btns = [...frame.querySelectorAll('.win-titlebar button')];
          const x = btns[btns.length - 1];
          if (x) { const xr = x.getBoundingClientRect(); return { state: 'covered', x: xr.x + xr.width / 2, y: xr.y + xr.height / 2 }; }
        }
        return { state: 'blocked' };
      })()`);
      log("exit probe:", JSON.stringify(probe));
      if (probe.state === "clear") exit = probe;
      else if (probe.state === "covered") { await tap(page, probe.x, probe.y); await sleep(900); }
      else break;
    }
    log("exit btn:", JSON.stringify(exit));
    if (exit) {
      await tap(page, exit.x, exit.y);
      await sleep(3000);
      const still = await evaluate(page, `document.body.innerText.includes('Battle Controls') || document.body.innerText.includes('Enemy Forces')`);
      log("windows still up after exit:", still);
      await screenshot(page, `${SHOTS}/fxb-after-exit.png`);
    }
  }
  log("exceptions:", exceptions.length, JSON.stringify(exceptions.slice(0, 4)));
  await done(0);
}
