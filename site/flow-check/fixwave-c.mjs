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
const log = (...a) => console.log("[fxc]", ...a);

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

// ---------- journey 6, crew-verbatim then the real forge ----------
{
  // 6.4 crew-verbatim: reload, then the store entrance from home.
  await page.send("Page.navigate", { url: `${BASE}/play` });
  await waitReady(90000);
  await sleep(2000);
  const ent = await findBtn(/Store|Depot|Supplies|Shop|Market/i);
  log("6.4 entrance btn:", JSON.stringify(ent));
  if (ent) { await tap(page, ent.x, ent.y); await sleep(3000); }
  await screenshot(page, `${SHOTS}/fxc-store-surface.png`);
  // 6.1 crew-verbatim: first build/forge/buy control.
  const b = await findBtn(/Forge|Build|Stock|Load|Buy|Craft/i);
  log("6.1 target btn:", JSON.stringify(b));
  if (b) {
    const cover = await evaluate(page, `(() => {
      const top = document.elementFromPoint(${b.x}, ${b.y});
      return top ? (top.tagName + ' :: ' + (top.textContent || '').trim().slice(0, 60)) : 'NONE';
    })()`);
    log("element at the tap point:", cover);
    const before = await bodyText();
    await tap(page, b.x, b.y);
    await sleep(1800);
    const after = await bodyText();
    log("numbers changed:", before !== after, "| receipt word:", /Forged|Stocked|Loaded|Built|Ordered|Crafted/i.test(after));
    await screenshot(page, `${SHOTS}/fxc-after-press.png`);
  }

  // The REAL forge: close the ledger sheet by its own close button
  // (SheetHeader: 44px, aria-label "Close", icon-only content).
  const x = await findBtn(/Close/i);
  log("sheet close btn:", JSON.stringify(x));
  if (x) { await tap(page, x.x, x.y); await sleep(1200); }
  const sheetGone = await evaluate(page, `![...document.querySelectorAll('h3')].some(d => /STORES/i.test(d.textContent || '') && d.offsetParent)`);
  log("ledger sheet closed:", sheetGone);
  const door = await findBtn("Forge", true);
  log("forge door:", JSON.stringify(door));
  if (door) { await tap(page, door.x, door.y); await sleep(3500); }
  const inForge = await evaluate(page, `!!document.querySelector('[data-testid="forge-room"]')`);
  log("forge room open:", inForge);
  await screenshot(page, `${SHOTS}/fxc-forge-room.png`);
  const roll = await evaluate(page, `(() => {
    const b = document.querySelector('[data-testid^="forge-roll-"]');
    if (!b) return null;
    b.scrollIntoView({ block: 'center', inline: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: b.textContent.trim().slice(0, 120), ariaDisabled: b.getAttribute('aria-disabled'), testid: b.getAttribute('data-testid') };
  })()`);
  log("roll button:", JSON.stringify(roll));
  if (roll) {
    const before = await bodyText();
    await tap(page, roll.x, roll.y);
    await sleep(400);
    const refused = await evaluate(page, `(() => { const b = document.querySelector('[data-testid^="forge-roll-"]'); return b ? { refused: b.getAttribute('data-refused'), cls: String(b.className).includes('btn-knock') } : null; })()`);
    log("after locked press — knock state:", JSON.stringify(refused));
    await screenshot(page, `${SHOTS}/fxc-forge-pressed.png`);
    const after = await bodyText();
    log("page changed after press:", before !== after);
  }
  // The new crew path: depot stall -> storefront -> a real buy press.
  // Reset first: close the Forge sheet, dismiss any walkthrough card.
  const fx = await findBtn(/Close/i);
  if (fx) { await tap(page, fx.x, fx.y); await sleep(1000); }
  for (let i = 0; i < 3; i++) {
    const has = await evaluate(page, `/FIRST VISIT/i.test(document.body.innerText)`).catch(() => false);
    if (!has) break;
    const cx = await evaluate(page, `(() => { const card = [...document.querySelectorAll('div')].find(d => /FIRST VISIT/i.test(d.textContent || '') && d.querySelector('button') && d.getBoundingClientRect().width > 200); const b = card && [...card.querySelectorAll('button')].find(y => y.textContent.trim() === '✕'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (!cx) break;
    await tap(page, cx.x, cx.y);
    await sleep(900);
  }
  const nav = await findBtn("Exploration", true);
  log("exploration nav:", JSON.stringify(nav));
  if (nav) { await tap(page, nav.x, nav.y); await sleep(3500); }
  const enter = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="expedition-market-enter"]'); if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent.trim().slice(0, 40) }; })()`);
  log("depot stall enter:", JSON.stringify(enter));
  if (enter) { await tap(page, enter.x, enter.y); await sleep(3000); }
  const buy = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="store-buy"]'); if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: el.textContent.trim().slice(0, 60), disabled: !!el.disabled }; })()`);
  log("store-buy button:", JSON.stringify(buy));
  await screenshot(page, `${SHOTS}/fxc-storefront.png`);
  if (buy && !buy.disabled) {
    await tap(page, buy.x, buy.y);
    await sleep(2500);
    const notice = await evaluate(page, `(() => { const n = document.querySelector('[data-testid="store-offer-notice"]'); const e = document.querySelector('[data-testid="store-buy-error"]'); return n ? { kind: 'receipt', text: n.textContent.trim().slice(0, 140) } : e ? { kind: 'refusal', text: e.textContent.trim().slice(0, 140) } : null; })()`);
    log("buy press answer:", JSON.stringify(notice));
    await screenshot(page, `${SHOTS}/fxc-buy-answer.png`);
  }
  log("exceptions:", exceptions.length, JSON.stringify(exceptions.slice(0, 4)));
  await done(0);
}
