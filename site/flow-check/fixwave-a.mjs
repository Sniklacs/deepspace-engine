// FIX WAVE A — diagnostic drive for reds 2.8 / 3.1 (globe site sheet chain).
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
const log = (...a) => console.log("[fxa]", ...a);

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

// ---------- globe ----------
{
  // House order (run.mjs goGlobe): dismiss the FIRST VISIT card FIRST,
  // then tap World — the card eats nav taps while it stands.
  for (let i = 0; i < 4; i++) {
    const t = await bodyText().catch(() => "");
    if (!/FIRST VISIT/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const els = [...document.querySelectorAll('div')];
      const card = els.find(d => /FIRST VISIT/i.test(d.textContent || '') && d.querySelector('button') && d.getBoundingClientRect().width > 200);
      if (!card) return null;
      const b = [...card.querySelectorAll('button')].find(y => y.textContent.trim() === '✕');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(1200);
  }
  log("walkthrough dismissed:", !(await evaluate(page, `/FIRST VISIT/i.test(document.body.innerText)`)));
  const wp = await findBtn("World", true);
  log("world nav btn:", JSON.stringify(wp));
  if (wp) await tap(page, wp.x, wp.y);
  else await tap(page, W * 0.91, H * 0.96);
  await sleep(6000);
  await evaluate(page, `(() => { const got = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Got it'); if (got) got.click(); const c = document.querySelector('canvas'); if (c && c.parentElement) c.parentElement.scrollIntoView({ block: 'start' }); return true; })()`).catch(() => {});
  await sleep(1000);
  const state1 = await evaluate(page, `(() => ({
    firstVisit: /FIRST VISIT/i.test(document.body.innerText),
    canvas: !!document.querySelector('canvas'),
    bodyStart: document.body.innerText.slice(0, 200).replace(/\\n/g, ' | ')
  }))()`);
  log("globe state:", JSON.stringify(state1));
  await screenshot(page, `${SHOTS}/fxa-globe-raw.png`);
  // Dismiss the GLOBE's own first-visit card (appears on arrival here)
  for (let i = 0; i < 4; i++) {
    const t = await bodyText().catch(() => "");
    if (!/FIRST VISIT/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const els = [...document.querySelectorAll('div')];
      const card = els.find(d => /FIRST VISIT/i.test(d.textContent || '') && d.querySelector('button') && d.getBoundingClientRect().width > 200);
      if (!card) return null;
      const b = [...card.querySelectorAll('button')].find(y => y.textContent.trim() === '✕');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(1200);
  }
  log("globe card dismissed:", !(await evaluate(page, `/FIRST VISIT/i.test(document.body.innerText)`)));
  // Close the legend panel if it stands open over the globe
  const legendState = await evaluate(page, `(() => {
    const rows = [...document.querySelectorAll('button')].filter(b => b.offsetParent && /Your colony|World sites|Chorus sites/.test(b.textContent));
    return { layerRows: rows.length };
  })()`);
  log("legend rows visible:", JSON.stringify(legendState));
  if (legendState.layerRows > 0) {
    const lb = await findBtn(/Legend/i);
    if (lb) { await tap(page, lb.x, lb.y); await sleep(900); }
    const after = await evaluate(page, `[...document.querySelectorAll('button')].filter(b => b.offsetParent && /Your colony|World sites|Chorus sites/.test(b.textContent)).length`);
    log("legend rows after toggle:", after);
  }
  await screenshot(page, `${SHOTS}/fxa-globe-clean.png`);
  const geo = await evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
  log("canvas rect:", JSON.stringify(geo));

  // 1) crew-style grid probe, logging every sheet
  const seen = [];
  if (process.env.TAP_FIRST === "1") {
    // Aim via the __markers hook (the mechanism run.mjs now uses);
    // TAPX/TAPY still override with raw coordinates.
    let tx = Number(process.env.TAPX || 0), ty = Number(process.env.TAPY || 0);
    if (!tx || !ty) {
      const aimed = await evaluate(page, `(() => {
        const c = document.querySelector('canvas');
        if (!c || !c.__markers) return null;
        const r = c.getBoundingClientRect();
        const ent = [...c.__markers.entries()].find(([id]) => id.startsWith('site:'));
        if (!ent) return null;
        return { id: ent[0], x: r.x + ent[1].x, y: r.y + ent[1].y, r: ent[1].r };
      })()`);
      log("aimed marker:", JSON.stringify(aimed));
      if (!aimed) { log("no site marker exposed"); await done(1); }
      tx = aimed.x; ty = aimed.y;
    }
    await tap(page, tx, ty);
    await sleep(1500);
    const s = await sheetOpen();
    log("precise tap sheet:", JSON.stringify(s && { title: s.title, explore: /Explore/i.test(s.text), arena: /ENTER ARENA/i.test(s.text), text: s.text.slice(0, 320) }));
    await screenshot(page, `${SHOTS}/fxa-sheet.png`);
    if (s && /Explore/i.test(s.text) && !/ENTER ARENA/i.test(s.text)) {
      const b = await findBtn("Explore", true) || await findBtn(/Explore/i);
      log("explore btn:", JSON.stringify(b));
      if (b) {
        await tap(page, b.x, b.y);
        await sleep(4500);
        const t = await bodyText();
        log("room shows site?", t.includes(s.title), "| room markers:", /Expedition|Exploration|Launch|Loadout/i.test(t));
        // dismiss the room's own first-visit card, then look at the room
        for (let i = 0; i < 3; i++) {
          const has = await evaluate(page, `/FIRST VISIT/i.test(document.body.innerText)`).catch(() => false);
          if (!has) break;
          const x = await evaluate(page, `(() => {
            const card = [...document.querySelectorAll('div')].find(d => /FIRST VISIT/i.test(d.textContent || '') && d.querySelector('button') && d.getBoundingClientRect().width > 200);
            if (!card) return null;
            const bb = [...card.querySelectorAll('button')].find(y => y.textContent.trim() === '✕');
            if (!bb) return null;
            const r = bb.getBoundingClientRect();
            return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
          })()`).catch(() => null);
          if (!x) break;
          await tap(page, x.x, x.y);
          await sleep(900);
        }
        log("room card dismissed; looking for the site as the room's subject…");
        await screenshot(page, `${SHOTS}/fxa-room.png`);
        const t2 = await bodyText();
        log("room (card off) shows site?", t2.includes(s.title));
        const where = await evaluate(page, `(() => {
          const title = ${JSON.stringify(s.title)};
          const els = [...document.querySelectorAll('h1,h2,h3,h4,button,div,span')].filter(e => e.children.length <= 2 && e.textContent.trim() === title);
          if (!els.length) return null;
          const r = els[0].getBoundingClientRect();
          return { viewportY: Math.round(r.y), docY: Math.round(r.y + window.scrollY), viewportH: window.innerHeight };
        })()`).catch(() => null);
        log("destination heading position:", JSON.stringify(where));
        // 3.2 exit back to globe via the World nav
        const back = await findBtn("World", true);
        log("room exit btn:", JSON.stringify(back));
        if (back) {
          await tap(page, back.x, back.y);
          await sleep(4000);
          const ok = await evaluate(page, `(() => !!document.querySelector('canvas') && /ALT/.test(document.body.textContent || ''))()`);
          log("exit lands back on globe:", ok);
        }
      }
    }
    log("exceptions:", exceptions.length, JSON.stringify(exceptions.slice(0, 4)));
    await done(0);
  }
  const pts = [[0.30, 0.75], [0.43, 0.64], [0.5, 0.5], [0.25, 0.4], [0.68, 0.35], [0.6, 0.68], [0.38, 0.3], [0.75, 0.55], [0.2, 0.6], [0.55, 0.82]];
  for (const [fx, fy] of pts) {
    await tap(page, geo.x + geo.w * fx, geo.y + geo.h * fy);
    await sleep(800);
    const s = await sheetOpen();
    if (s) {
      seen.push({ fx, fy, title: s.title, explore: /Explore/i.test(s.text), arena: /ENTER ARENA/i.test(s.text) });
      const close = await evaluate(page, `(() => { const el = [...document.querySelectorAll('div')].find(d => d.className && String(d.className).includes('z-20') && d.querySelector('h3')); const b = el && [...el.querySelectorAll('button')].find(y => y.textContent.trim() === '✕'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
      if (close) { await tap(page, close.x, close.y); await sleep(600); }
    }
  }
  log("grid probe sheets seen:", JSON.stringify(seen));

  // 2) precise tap if given (legacy path)
  if (process.env.TAPX && process.env.TAPY) {
    await tap(page, Number(process.env.TAPX), Number(process.env.TAPY));
    await sleep(1500);
    const s = await sheetOpen();
    log("precise tap sheet:", JSON.stringify(s && { title: s.title, explore: /Explore/i.test(s.text), text: s.text.slice(0, 300) }));
    await screenshot(page, `${SHOTS}/fxa-sheet.png`);
  }
  log("exceptions:", exceptions.length, JSON.stringify(exceptions.slice(0, 4)));
  await done(0);
}
