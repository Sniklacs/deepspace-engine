// FIXWAVE-G — proof drive for the two owner-ruled small fixes (Oct 22 2026):
//  1. BUTTON LAW: the globe site sheet's Explore ActionButton must render
//     >=44px tall (was 80x39.5). Measure via the sheet's real button rect.
//  2. LEDGER RULE: a LOCKED Forge recipe card must show cost numerals AND
//     the lock reason together on the roll button. Read the real button's
//     text and screenshot the card.
// Boots like fixwave-a/-c (fresh profile, draconians world, 390x844).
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
const log = (...a) => console.log("[fxg]", ...a);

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
const dismissFirstVisit = async () => {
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
    await sleep(1200);
  }
};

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

// ---------- arrival (fixwave-a verbatim path) ----------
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
    if (claim) { await tap(page, claim.x, claim.y); await sleep(3000); }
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

// ---------- LEG 1: globe site sheet — measure the Explore button ----------
{
  await dismissFirstVisit();
  const wp = await findBtn("World", true);
  if (wp) await tap(page, wp.x, wp.y);
  await sleep(6000);
  await evaluate(page, `(() => { const got = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Got it'); if (got) got.click(); return true; })()`).catch(() => {});
  await sleep(1000);
  await dismissFirstVisit();
  const layerRows = await evaluate(page, `[...document.querySelectorAll('button')].filter(b => b.offsetParent && /Your colony|World sites|Chorus sites/.test(b.textContent)).length`);
  if (layerRows > 0) {
    const lb = await findBtn(/Legend/i);
    if (lb) { await tap(page, lb.x, lb.y); await sleep(900); }
  }
  const aimed = await evaluate(page, `(() => {
    const c = document.querySelector('canvas');
    if (!c || !c.__markers) return null;
    const r = c.getBoundingClientRect();
    const ent = [...c.__markers.entries()].find(([id]) => id.startsWith('site:'));
    if (!ent) return null;
    return { id: ent[0], x: r.x + ent[1].x, y: r.y + ent[1].y };
  })()`);
  log("aimed site marker:", JSON.stringify(aimed));
  if (!aimed) { log("FAIL leg1: no site marker"); await done(1); }
  await tap(page, aimed.x, aimed.y);
  await sleep(1800);
  const s = await sheetOpen();
  log("sheet:", JSON.stringify(s && { title: s.title, explore: /Explore/i.test(s.text) }));
  if (!s || !/Explore/i.test(s.text)) { log("FAIL leg1: site sheet did not open with Explore"); await screenshot(page, `${SHOTS}/fxg-leg1-fail.png`); await done(1); }
  const b = await findBtn("Explore", true);
  log("EXPLORE BUTTON measured:", JSON.stringify(b));
  log("LEG1 VERDICT:", b && b.h >= 44 ? `PASS — height ${b.h}px >= 44` : `FAIL — height ${b && b.h}px < 44`);
  await screenshot(page, `${SHOTS}/fxg-sheet-explore.png`);
  // close the sheet by its own ✕
  const close = await evaluate(page, `(() => { const el = [...document.querySelectorAll('div')].find(d => d.className && String(d.className).includes('z-20') && d.querySelector('h3')); const bb = el && [...el.querySelectorAll('button')].find(y => y.textContent.trim() === '✕'); if (!bb) return null; const r = bb.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (close) { await tap(page, close.x, close.y); await sleep(800); }
}

// ---------- LEG 2: the Forge — a locked card shows cost + reason ----------
{
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await waitReady(90000);
  await sleep(2000);
  await dismissFirstVisit();
  const door = await findBtn("Forge", true) || await findBtn(/Forge/i);
  log("forge door:", JSON.stringify(door));
  if (!door) { log("FAIL leg2: no Forge door on home surface; body head:", (await bodyText()).slice(0, 200).replace(/\n/g, " | ")); await done(1); }
  await tap(page, door.x, door.y);
  await sleep(3500);
  const inForge = await evaluate(page, `!!document.querySelector('[data-testid="forge-room"]')`);
  log("forge room open:", inForge);
  if (!inForge) { log("FAIL leg2: forge room did not open"); await screenshot(page, `${SHOTS}/fxg-leg2-fail.png`); await done(1); }
  const roll = await evaluate(page, `(() => {
    const b = document.querySelector('[data-testid^="forge-roll-"]');
    if (!b) return null;
    b.scrollIntoView({ block: 'center', inline: 'center' });
    const r = b.getBoundingClientRect();
    return { testid: b.getAttribute('data-testid'), ariaDisabled: b.getAttribute('aria-disabled'), w: r.width, h: r.height, text: b.textContent.trim().replace(/\\s+/g, ' ') };
  })()`);
  await sleep(600);
  log("first roll button:", JSON.stringify(roll));
  const costRe = /\d+ Warplate · \d+ supplies · \d+ embers/;
  const reasonRe = /No Warplate yet|Needs .+ AI L\d+/;
  const hasCost = !!roll && costRe.test(roll.text);
  const hasReason = !!roll && reasonRe.test(roll.text);
  log("LEG2 VERDICT:", roll && roll.ariaDisabled === "true" && hasCost && hasReason
    ? "PASS — locked button shows cost numerals AND lock reason"
    : `CHECK — ariaDisabled=${roll && roll.ariaDisabled} cost=${hasCost} reason=${hasReason}`);
  await screenshot(page, `${SHOTS}/fxg-forge-locked.png`);
  log("exceptions:", exceptions.length, JSON.stringify(exceptions.slice(0, 4)));
  await done(0);
}
