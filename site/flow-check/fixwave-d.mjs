// FIX WAVE D — diagnostic drive for reds 5.1 / 5.2 / 5.6 (battle door).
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
const log = (...a) => console.log("[fxd]", ...a);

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

// ---------- cluster D proof legs (D_MODE selects one clean leg) ----------
const MODE = process.env.D_MODE || "settings";
const dismissCard = async () => {
  for (let i = 0; i < 3; i++) {
    const has = await evaluate(page, `/FIRST VISIT/i.test(document.body.innerText)`).catch(() => false);
    if (!has) break;
    const cx = await evaluate(page, `(() => { const card = [...document.querySelectorAll('div')].find(d => /FIRST VISIT/i.test(d.textContent || '') && d.querySelector('button') && d.getBoundingClientRect().width > 200); const b = card && [...card.querySelectorAll('button')].find(y => y.textContent.trim() === '✕'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (!cx) break;
    await tap(page, cx.x, cx.y);
    await sleep(900);
  }
};
if (MODE === "settings") {
  // 7.3: reload FIRST (the red's exact condition), then the player's door.
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await waitReady(90000);
  await sleep(2500);
  log("card standing post-reload:", await evaluate(page, `/FIRST VISIT/i.test(document.body.innerText)`));
  await dismissCard();
  const tile = await evaluate(page, `(() => { const btns = [...document.querySelectorAll('button')].filter(x => x.offsetParent && x.getBoundingClientRect().y < 70); const named = btns.find(x => /Colony commands/i.test(x.getAttribute('aria-label') || '')); const first = btns.sort((a, b) => a.getBoundingClientRect().x - b.getBoundingClientRect().x)[0]; const pick = named || first; if (!pick) return null; const r = pick.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  log("identity tile:", JSON.stringify(tile));
  if (tile) { await tap(page, tile.x, tile.y); await sleep(2000); }
  const row = await findBtn(/Settings/i);
  log("settings row:", JSON.stringify(row));
  if (row) { await tap(page, row.x, row.y); await sleep(2500); }
  const markers = await evaluate(page, `(() => ({ sound: !!document.querySelector('[data-testid="settings-sound"]'), file: !!document.querySelector('input[type="file"]') }))()`);
  log("7.3 settings reached after reload:", JSON.stringify(markers));
  await screenshot(page, `${SHOTS}/fxd-settings-open.png`);
  const flip = await evaluate(page, `(() => { const sec = document.querySelector('[data-testid="settings-sound"]'); if (!sec) return null; sec.scrollIntoView({ block: 'center' }); const tabs = [...sec.querySelectorAll('button')]; const active = tabs.find(b => b.getAttribute('aria-selected') === 'true'); const other = tabs.find(b => b !== active); if (!other) return null; const r = other.getBoundingClientRect(); return { from: active.textContent.trim(), to: other.textContent.trim(), x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  log("7.4 sound flip:", JSON.stringify(flip));
  if (flip) {
    await tap(page, flip.x, flip.y);
    await sleep(900);
    const nowSel = await evaluate(page, `(() => { const sec = document.querySelector('[data-testid="settings-sound"]'); const a = [...sec.querySelectorAll('button')].find(b => b.getAttribute('aria-selected') === 'true'); return a ? a.textContent.trim() : null; })()`);
    log("7.4 selection after flip:", nowSel, "(expected:", flip.to + ")");
    const backB = await evaluate(page, `(() => { const sec = document.querySelector('[data-testid="settings-sound"]'); const o = [...sec.querySelectorAll('button')].find(b => b.getAttribute('aria-selected') !== 'true'); if (!o) return null; const r = o.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    if (backB) { await tap(page, backB.x, backB.y); await sleep(600); log("7.4 restored"); }
  }
} else if (MODE === "store") {
  // 6.3: Exploration hall -> depot stall -> storefront -> scoped exit.
  await dismissCard();
  const navX = await findBtn("Exploration", true);
  if (navX) { await tap(page, navX.x, navX.y); await sleep(3500); }
  await dismissCard();
  const enter = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="expedition-market-enter"]'); if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  log("stall enter:", JSON.stringify(enter));
  if (enter) { await tap(page, enter.x, enter.y); await sleep(3000); }
  const exitBtn = await evaluate(page, `(() => { const dlg = [...document.querySelectorAll('[role="dialog"]')].find(d => /Cradle Ledger/i.test(d.getAttribute('aria-label') || '')); if (!dlg) return { dlg: false }; const btn = [...dlg.querySelectorAll('button')].find(x => (x.getAttribute('aria-label') || '') === 'Close') || [...dlg.querySelectorAll('button')].find(x => x.textContent.trim() === '✕'); if (!btn) return { dlg: true, btn: false }; const r = btn.getBoundingClientRect(); return { dlg: true, x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; })()`);
  log("6.3 store exit:", JSON.stringify(exitBtn));
  if (exitBtn && exitBtn.x) {
    await tap(page, exitBtn.x, exitBtn.y);
    await sleep(1500);
    const gone = await evaluate(page, `!document.querySelector('[data-testid="store-buy"], [data-testid="store-buy-busy"]')`);
    const backT = await bodyText();
    log("6.3 storefront closed:", gone, "| back at hall:", /Exploration|War Market|Shatterlands/i.test(backT));
    await screenshot(page, `${SHOTS}/fxd-store-exit.png`);
  }
} else if (MODE === "skip") {
  // 8.2: Learn -> Start an act -> the lesson's own Skip lesson.
  await dismissCard();
  const learn2 = await findBtn(/Learn/i);
  if (learn2) { await tap(page, learn2.x, learn2.y); await sleep(3000); }
  let skip = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="tutorial-skip-lesson"]'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: b.textContent.trim() }; })()`);
  if (!skip) {
    const start = await findBtn("Start", true);
    log("act start btn:", JSON.stringify(start));
    if (start) { await tap(page, start.x, start.y); await sleep(3000); }
    skip = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="tutorial-skip-lesson"]'); if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: b.textContent.trim() }; })()`);
  }
  log("8.2 skip lesson btn:", JSON.stringify(skip));
  if (skip && skip.w) { await tap(page, skip.x, skip.y); await sleep(1500); log("skip pressed; lesson card still up:", await evaluate(page, `!!document.querySelector('[data-testid="tutorial-skip-lesson"]')`)); }
  await screenshot(page, `${SHOTS}/fxd-lesson.png`);
}
log("exceptions:", exceptions.length, JSON.stringify(exceptions.slice(0, 5)));
await done(0);
