// TARGETED CAPTURE — GRAPHICS RE-RENDER DIAGNOSIS + PROOF (Nov 6 2026).
//
// Owner device grade: "Our graphics are still too blotchy. There's
// still too big pixelated." This drive captures the SAME surfaces at
// the owner's phone class — 412×915 CSS px at DSF 2.625 (Galaxy A17:
// 1080×2340 panel) — BEFORE and AFTER the rendering-pipeline fix, and
// measures the pipeline truth on each surface: every canvas's backing
// store vs its CSS box vs the device DPR, the ground raycaster's
// adaptive buffer scale + fps (canvas.__ground probe), and the
// intrinsic vs rendered size of the big <img> art.
//
// Surfaces: landing (logged out) → Cradle → Beachhead satellite →
// Heroes (portrait list + one hero sheet) → Home Ground (raycaster).
//
// Run: cd site && GRAPHICS_PHASE=before FLOW_CDP_PORT=9593 bun flow-check/graphics-capture.mjs
// Ports are this crew's own (FLOW_PORT 4593 · CDP 9593).
// Shots + measurements: flow-check/shots-graphics-<phase>/.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const PHASE = process.env.GRAPHICS_PHASE || "before";
const SHOTS = new URL(`./shots-graphics-${PHASE}/`, import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4593);
const CDP_PORT = process.env.FLOW_CDP_PORT || 9593;
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-graphics";
const W = 412, H = 915, DSF = 2.625;

const results = [];
const exceptions = [];
const measures = {};
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(6)} ${id.padEnd(6)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 260));
    try { await screenshot(page, `${SHOTS}/fail-${id.replace(/\./g, "_")}.png`); } catch {}
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });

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
const tapTestId = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2, disabled: !!e.disabled }; })()`).catch(() => null);
  if (!el) return null;
  await tap(page, el.x, el.y).catch(() => {});
  return el;
};
const testIdPresent = async (id) => !!(await evaluate(page, `!!document.querySelector('[data-testid="${id}"]')`).catch(() => false));
const waitTestId = async (id, ms = 90000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await testIdPresent(id)) return true;
    await sleep(2000);
  }
  return false;
};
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
const openHomeGround = async () => {
  if (await testIdPresent("home-ground-page")) return { ok: true, method: "already-open" };
  const door = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
  if (!door) return { ok: false, method: "no-door" };
  await tap(page, door.x, door.y).catch(() => {});
  if (await waitTestId("home-ground-page", 25000)) return { ok: true, method: "tap" };
  await evaluate(page, `document.querySelector('[data-testid="cradle-home-ground-door"], [data-testid="cradle-home-ground-door-fallback"]')?.click()`).catch(() => {});
  if (await waitTestId("home-ground-page", 60000)) return { ok: true, method: "dom-click (tap did not take)" };
  return { ok: false, method: "neither" };
};
// THE MEASUREMENT — every canvas's backing store vs CSS box, DPR,
// and the big visible <img> art's intrinsic vs rendered size.
const measureSurface = () => evaluate(page, `(() => {
  const dpr = window.devicePixelRatio;
  const canvases = [...document.querySelectorAll('canvas')].map((c) => {
    const r = c.getBoundingClientRect();
    return {
      testid: c.getAttribute('data-testid') || '',
      cls: String(c.className || '').slice(0, 50),
      backing: [c.width, c.height],
      css: [Math.round(r.width), Math.round(r.height)],
      ratio: r.width ? +(c.width / r.width).toFixed(3) : null,
    };
  });
  const imgs = [...document.querySelectorAll('img')]
    .filter((i) => i.offsetParent && i.getBoundingClientRect().width >= 56)
    .map((i) => {
      const r = i.getBoundingClientRect();
      return { src: i.src.split('/').slice(-3).join('/'), nat: [i.naturalWidth, i.naturalHeight], css: [Math.round(r.width), Math.round(r.height)] };
    })
    .slice(0, 14);
  return { dpr, canvases, imgs };
})()`);
const groundProbe = () => evaluate(page, `(() => {
  const c = [...document.querySelectorAll('canvas')].find((x) => x.__ground);
  if (!c || !c.__ground) return null;
  const p = c.__ground;
  const r = c.getBoundingClientRect();
  return { scale: p.scale(), fps: Math.round(p.fps()), backing: [c.width, c.height], css: [Math.round(r.width), Math.round(r.height)] };
})()`).catch(() => null);

// ---------- boot (house pattern; this crew's ports only) ----------
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({
  password_manager: { enabled: false },
  profile: { password_manager_leak_detection: false },
  credentials_enable_service: false,
  autofill: { enabled: false },
}));
await mkdir(SHOTS, { recursive: true });
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[graphics] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[graphics] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => {
      const s = connect(443, "127.0.0.1");
      s.once("connect", () => { s.destroy(); resolve(true); });
      s.once("error", () => resolve(false));
    });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[graphics] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[graphics] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: W, height: H, dpr: DSF });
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

const ACCOUNT = "GfxCrew" + String(Date.now()).slice(-6);

// ---------- M0 — the landing, logged out ----------
await step("M0", "landing: capture + measure", async () => {
  await page.send("Page.navigate", { url: `${BASE}/` });
  await sleep(9000);
  await screenshot(page, `${SHOTS}/00-landing.png`);
  measures.landing = await measureSurface();
  return pass(`dpr=${measures.landing.dpr} canvases=${measures.landing.canvases.length} imgs=${measures.landing.imgs.length}`);
});

// ---------- Journey 0 — the standard test player's road in ----------
await page.send("Page.navigate", { url: `${BASE}/play` });
const firstReady = await waitReady(180000);
await step("0.1", "land, sign up, found, in game", async () => {
  if (!firstReady) return fail("page never rendered a known surface within 180s");
  let t = await bodyText();
  if (/Create an account/i.test(t)) {
    const cont = await findBtn(/continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(1500); }
    let stuck = false;
    for (let attempt = 0; attempt < 6 && !stuck; attempt++) {
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type)`, ACCOUNT);
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'password')`, "Fl0w!CrewPass");
      await sleep(1200);
      stuck = await evaluate(page, `(() => { const name = [...document.querySelectorAll('input')].find(i => i.type === 'text' || !i.type); const pw = [...document.querySelectorAll('input')].find(i => i.type === 'password'); return !!name && name.value === ${JSON.stringify(ACCOUNT)} && !!pw && pw.value.length >= 4; })()`).catch(() => false);
    }
    if (!stuck) return fail("sign-up inputs never stuck (hydration kept resetting them)");
    const b = await findBtn(/Create Account/i);
    if (!b) return fail("no Create Account button after filling the form");
    await tap(page, b.x, b.y);
    await sleep(5000);
  }
  t = await bodyText();
  if (/Choose your language/i.test(t)) {
    const en = await findBtn(/English/i);
    if (en) { await tap(page, en.x, en.y); await sleep(600); }
    const cont = await findBtn(/Continue/i);
    if (cont) { await tap(page, cont.x, cont.y); await sleep(3000); }
  }
  const planetPts = () => evaluate(page, `(() => { const c = document.querySelector('canvas'); if (!c || !c.__planets) return null; const r = c.getBoundingClientRect(); const dpr = c.width / r.width; return [...c.__planets.entries()].map(([id, p]) => ({ id, x: r.x + p.x / dpr, y: r.y + p.y / dpr })); })()`);
  for (let attempt = 0; attempt < 2; attempt++) {
    let pts = await planetPts();
    if (pts && pts.length) {
      const geo = await evaluate(page, `(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
      const { drag } = await import("./lib.mjs");
      await drag(page, geo.x + geo.w * 0.5, geo.y + geo.h * 0.5, geo.x + geo.w * 0.28, geo.y + geo.h * 0.53);
      await sleep(1500);
      pts = await planetPts();
      const pick = pts.find((p) => /dracon/i.test(p.id)) || pts[0];
      await tap(page, pick.x, pick.y);
      await sleep(2800);
      const claim = await findBtn(/Claim|Found|Colonize|Settle|Enter/i);
      if (claim) { await tap(page, claim.x, claim.y); await sleep(3000); }
    }
    t = await bodyText();
    if (/FOUNDING A COLONY|Choose Your Legend/i.test(t)) {
      for (let i = 0; i < 5; i++) { const got = await findBtn("Got it", true).catch(() => null); if (!got) break; await tap(page, got.x, got.y); await sleep(900); }
      const race = await findBtn(/draconian/i);
      if (race) { await tap(page, race.x, race.y); await sleep(1000); }
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "Graphics Cradle");
      await sleep(500);
      const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
      if (b) { await tap(page, b.x, b.y); await sleep(6000); }
    }
    if (await inGame()) break;
    await sleep(4000);
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  return pass(`account ${ACCOUNT} founded and in game; serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// ---------- Journey 0.5 — settle the colony ----------
const leaveStandingBattle = async () => {
  let sceneGone = false;
  for (let i = 0; i < 10 && !sceneGone; i++) {
    const leave = await findBtn("Leave lessons", true).catch(() => null);
    if (leave) { await tap(page, leave.x, leave.y); await sleep(800); }
    const closeBtn = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="battle-scene-close"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
    if (!closeBtn) { sceneGone = true; break; }
    await tap(page, closeBtn.x, closeBtn.y);
    await sleep(1200);
    const still = await testIdPresent("battle-scene-close").catch(() => false);
    if (!still) sceneGone = true;
  }
  return sceneGone;
};
const enterColonyTab = async () => {
  await evaluate(page, `(() => { const b = document.getElementById('nav-tab-troops'); if (b) b.click(); })()`).catch(() => {});
  await sleep(1500);
  await evaluate(page, `(() => { const b = document.getElementById('nav-tab-colony'); if (b) b.click(); })()`).catch(() => {});
  await sleep(1200);
};
await step("0.5", "settle: leave the guided battle, walk the founding walkthrough", async () => {
  const gotIt = await findBtn("Got it", true).catch(() => null);
  if (gotIt) { await tap(page, gotIt.x, gotIt.y); await sleep(600); }
  if (!(await leaveStandingBattle())) return fail("the guided battle would not leave by its own close");
  await enterColonyTab();
  await page.send("Page.reload", {});
  await sleep(8000);
  if (!(await leaveStandingBattle())) return fail("the re-stood battle would not leave after reload");
  await enterColonyTab();
  let walkSeen = false;
  for (let i = 0; i < 16; i++) {
    const card = await testIdPresent("walkthrough-card").catch(() => false);
    if (!card) { if (walkSeen) break; await sleep(1500); continue; }
    walkSeen = true;
    const next = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="walk-next"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
    if (next) { await tap(page, next.x, next.y); await sleep(800); } else await sleep(1000);
  }
  for (let i = 0; i < 10; i++) {
    const appt = await testIdPresent("adjutant-appointment").catch(() => false);
    if (!appt) { await sleep(1200); continue; }
    const taken = !!(await tapTestId("adjutant-appoint").catch(() => null));
    if (taken) { await sleep(2500); break; }
  }
  return pass("colony settled");
});

// ---------- M1 — the Cradle ----------
await step("M1", "cradle: capture + measure", async () => {
  const cradleNav = await findBtn("Cradle", true).catch(() => null);
  if (cradleNav) { await tap(page, cradleNav.x, cradleNav.y); await sleep(3500); }
  await sleep(2500);
  await screenshot(page, `${SHOTS}/01-cradle.png`);
  measures.cradle = await measureSurface();
  return pass(`canvases=${JSON.stringify(measures.cradle.canvases.map((c) => `${c.backing[0]}x${c.backing[1]}@${c.ratio}`))}`);
});

// ---------- M3 — heroes: the portrait surface ----------
await step("M3", "heroes: portrait list + one sheet, capture + measure", async () => {
  const nav = await tapTestId("nav-heroes").catch(() => null);
  if (!nav) return fail("no nav-heroes tab on the shell");
  await sleep(3500);
  await screenshot(page, `${SHOTS}/03-heroes-list.png`);
  measures.heroesList = await measureSurface();
  // open the first hero card that carries a portrait
  const card = await evaluate(page, `(() => { const img = [...document.querySelectorAll('img')].find(i => i.offsetParent && /heroes\\//.test(i.src) && i.getBoundingClientRect().width >= 40); if (!img) return null; const host = img.closest('button, [role="button"], a') || img; const r = host.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`).catch(() => null);
  if (card) {
    await tap(page, card.x, card.y);
    await sleep(3000);
    await screenshot(page, `${SHOTS}/03-hero-sheet.png`);
    measures.heroSheet = await measureSurface();
  }
  return pass(`list imgs=${measures.heroesList.imgs.length} sheet=${measures.heroSheet ? measures.heroSheet.imgs.length : "none"}`);
});

// ---------- M4 — home ground: the raycaster ----------
await step("M4", "home ground: capture + probe the raycast buffer", async () => {
  const cradleNav = await tapTestId("nav-colony").catch(() => null);
  if (cradleNav) await sleep(3000);
  const opened = await openHomeGround();
  if (!opened.ok) return fail(`home ground never opened (${opened.method})`);
  await sleep(5000);
  const p0 = await groundProbe();
  await screenshot(page, `${SHOTS}/04-ground-early.png`);
  await sleep(9000); // let the adaptive scaler settle where it will
  const p1 = await groundProbe();
  await screenshot(page, `${SHOTS}/04-ground-settled.png`);
  measures.ground = await measureSurface();
  measures.groundProbe = { early: p0, settled: p1 };
  if (!p1) return fail("ground probe never answered");
  return pass(`scale early=${p0?.scale} settled=${p1.scale} fps=${p1.fps} backing=${p1.backing[0]}x${p1.backing[1]} css=${p1.css[0]}x${p1.css[1]}`);
});

// ---------- M2 — the beachhead satellite (last: its page covers the shell nav) ----------
await step("M2", "beachhead satellite: capture + measure", async () => {
  await page.send("Page.reload", {});
  await sleep(8000);
  await leaveStandingBattle().catch(() => false);
  await enterColonyTab().catch(() => {});
  let ok = false;
  for (let i = 0; i < 8 && !ok; i++) {
    await tapTestId("nav-beachhead").catch(() => null);
    await sleep(2200);
    ok = (await testIdPresent("beachhead-page")) || (await testIdPresent("beachhead-view"));
  }
  if (!ok) return fail("beachhead page/view never rendered");
  await sleep(5000); // bakes paint
  await screenshot(page, `${SHOTS}/02-beachhead-fit.png`);
  measures.beachhead = await measureSurface();
  // zoom in for the close read (the bake's magnification test)
  const zb = await findBtn(/Zoom in/i).catch(() => null);
  if (zb) { for (let k = 0; k < 4; k++) { await tap(page, zb.x, zb.y); await sleep(450); } await sleep(1500); await screenshot(page, `${SHOTS}/02-beachhead-close.png`); }
  return pass(`canvases=${JSON.stringify(measures.beachhead.canvases.map((c) => `${c.backing[0]}x${c.backing[1]}@${c.ratio}`))}`);
});

// ---------- summary ----------
await writeFile(`${SHOTS}/measurements.json`, JSON.stringify({ phase: PHASE, account: ACCOUNT, viewport: { w: W, h: H, dsf: DSF }, measures, exceptions: exceptions.slice(0, 10) }, null, 2));
const fails = results.filter((r) => r.status === "FAIL");
console.log(`\n[graphics] ${PHASE}: ${results.length - fails.length}/${results.length} steps PASS · exceptions=${exceptions.length}`);
console.log(`[graphics] measurements → ${SHOTS}measurements.json`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
try { tlsProc.kill("SIGKILL"); } catch {}
process.exit(fails.length ? 1 : 0);
