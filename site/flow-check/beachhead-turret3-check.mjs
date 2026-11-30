// TARGETED CHECK — TURRET TESTBED SLICE 3 (design/turrets.md §6):
// Flak + Aegis Interceptor live on the slice-1/2 seams. Driven
// through the real UI on a fresh account (house method, same boot
// as beachhead-turret2-check): signup → found → Barracks muster
// orders through the UI, then the trained army + wallet seeded on
// the save seam → garrison an empty FORTRESS → the bench grows the
// two new build rows → emplace the Flak at an empty depot (SILENT)
// → stock 2 (FED · SKY WATCH) → emplace the Aegis (SILENT at the
// short depot) → stock 3 (chip reads 'Fed · Intercepting') →
// seam-seeded Chorus stages: the GUARDED stage (bulwark 4 + fed
// Aegis — a 4-thunder strike is halved by the umbrella and the
// bunker HOLDS; the log carries '4 of it never landed'), its
// UNGUARDED twin (the identical strike takes it), the SATURATION
// stage (12 thunder — the governor caps the interception at 6 and
// the strike leaks through), the FLAK stage (12 reavers on the
// ground walk in at the sky gun's feet — no flak fire in the log,
// the bunker falls like a bare one) → a seeded near-complete
// conversion passes a Flak + Aegis to me (my bench reads the
// captured pair FED off the captured depot) → drain my own depot
// to 0 on the seam: both chips SILENT; stock 10 through the UI:
// both wake — the resurrection. 0 JS exceptions throughout. The
// byte-identical silence, the governor arithmetic and the EMP
// composition are unit-proven in beachheads-turrets3.test.ts; this
// drive proves the seams hold in the real UI.
// Run: cd site && bun flow-check/beachhead-turret3-check.mjs
// Desktop size: FLOW_WIDTH=1280 FLOW_HEIGHT=800 FLOW_PROFILE=<other>
import { spawn, execFileSync } from "node:child_process";
import { rm, readFile, writeFile, mkdir } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4526);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-turret3";
const W = Number(process.env.FLOW_WIDTH || 390), H = Number(process.env.FLOW_HEIGHT || 844);

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(12)} ${id.padEnd(5)} ${name}${note ? " — " + note : ""}`);
}
let page;
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 240));
    return undefined;
  }
}
const pass = (note, value) => ({ status: "PASS", note, value });
const fail = (note) => ({ status: "FAIL", note });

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
const setInput = (selector, value) => setInputEl(selector, value);
const byTestId = (id) => evaluate(page, `(() => {
  const el = document.querySelector('[data-testid="${id}"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height,
    text: (el.textContent || '').trim().slice(0, 200), disabled: !!el.disabled };
})()`);
const tapTestId = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({block:'center'}); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
const setTestIdInput = (id, value) => setInputEl(`document.querySelector('[data-testid="${id}"]')`, value);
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

// ---------- boot (house pattern, copied from beachhead-turret-check) ----------
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
await mkdir(`${PROFILE}/Default`, { recursive: true });
await writeFile(`${PROFILE}/Default/Preferences`, JSON.stringify({
  password_manager: { enabled: false },
  profile: { password_manager_leak_detection: false },
  credentials_enable_service: false,
  autofill: { enabled: false },
}));
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9555}/tcp`, "443/tcp"], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[turret3] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[turret3] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[turret3] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[turret3] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

const { proc, wsUrl } = await launchChrome(PROFILE, { worldHost: WORLD_HOST });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} try { tlsProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Network.enable").catch(() => {});
await emulate(page, { width: W, height: H, dpr: 2 });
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

// ---------- save seam (the exploration-scroll pattern) ----------
const ACCOUNT = "TurretCrew" + String(Date.now()).slice(-6);
const ACCOUNT_ID = ACCOUNT.toLowerCase();
const savePath = `${SITE_DIR}data/saves/${ACCOUNT_ID}.json`;
const readSave = async () => JSON.parse(await readFile(savePath, "utf-8"));
const activeState = (saves) => saves.games[saves.activeGameId];
const seedSave = async (mutate) => {
  const saves = await readSave();
  const st = activeState(saves);
  if (!st) throw new Error("no active game in the save to seed");
  mutate(st);
  await writeFile(savePath, JSON.stringify(saves, null, 2));
  await page.send("Page.reload", {});
  await sleep(6000);
};
/** Home roster by type, from the save's cohorts. */
const rosterByType = (st) => {
  const by = { bulwark: 0, reaver: 0, longeye: 0, thunder: 0, warden: 0 };
  for (const c of st?.troops?.home?.roster?.cohorts ?? []) if (c.type in by) by[c.type] += c.count;
  return by;
};
const saveBunker = async (bunkerId) => {
  const saves = await readSave().catch(() => null);
  if (!saves) return null;
  const st = activeState(saves);
  for (const bh of st.beachheads ?? []) {
    const b = (bh.bunkers ?? []).find((x) => x.id === bunkerId);
    if (b) return { bh, b };
  }
  return null;
};

// ---------- shared UI helpers ----------
const dismissCard = async () => {
  for (let i = 0; i < 6; i++) {
    const t = await bodyText().catch(() => "");
    if (!/FIRST VISIT/i.test(t)) break;
    const x = await evaluate(page, `(() => {
      const btns = [...document.querySelectorAll('button')].filter(b => b.offsetParent && b.textContent.trim() === '✕');
      for (const b of btns) {
        let el = b;
        for (let d = 0; d < 6 && el; d++) {
          el = el.parentElement;
          if (el && /FIRST VISIT/i.test(el.textContent || '') && (el.textContent || '').length < 2500) {
            const r = b.getBoundingClientRect();
            return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
          }
        }
      }
      return null;
    })()`).catch(() => null);
    if (!x) break;
    await tap(page, x.x, x.y);
    await sleep(900);
  }
  const debrief = await evaluate(page, `(() => {
    const b = document.querySelector('[data-testid="debrief-close"]');
    if (!b || !b.offsetParent) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`).catch(() => null);
  if (debrief) { await tap(page, debrief.x, debrief.y); await sleep(900); }
};
const tapNav = async (id) => {
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({ inline: 'center', block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
const gotoTroops = async () => {
  for (let i = 0; i < 10; i++) {
    await dismissCard();
    await tapNav("nav-troops");
    await sleep(2000);
    if (await byTestId("troops-tab")) return true;
  }
  return false;
};
const gotoBeachhead = async () => {
  for (let i = 0; i < 10; i++) {
    await dismissCard();
    await tapNav("nav-beachhead");
    await sleep(2000);
    if ((await byTestId("beachhead-page")) || (await byTestId("beachhead-view"))) {
      await dismissCard();
      return true;
    }
  }
  return false;
};
const panelText = async () => {
  const raw = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="beachhead-bunker-panel"]'); return el ? el.textContent : null; })()`);
  return raw === null ? null : norm(raw);
};
const turretSectionText = async () => {
  const raw = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="beachhead-turrets"]'); return el ? el.textContent : null; })()`);
  return raw === null ? null : norm(raw);
};
const closePanel = async () => {
  const btn = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="beachhead-bunker-panel"]');
    if (!el) return null;
    const b = el.querySelector('button[aria-label="Close bunker panel"]');
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  if (btn) { await tap(page, btn.x, btn.y); await sleep(250); }
};
const scanPoints = async () => {
  const geo = await evaluate(page, `(() => {
    const cs = [...document.querySelectorAll('canvas')];
    const c = cs.find(x => x.clientWidth > 200 && x.clientHeight > 200);
    if (!c) return null;
    const r = c.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  })()`);
  if (!geo) return null;
  const centres = [];
  const offsets = [];
  const scale = geo.w * 0.98;
  const ySquash = (geo.h / Math.max(1, geo.w)) * 0.86;
  for (let row = 0; row < 5; row++) {
    const wy = (row + 0.5) / 5;
    const cy = geo.y + geo.h / 2 - (wy - 0.5) * scale * ySquash;
    for (let col = 0; col < 10; col++) {
      const wx = (col + 0.5) / 10;
      const cx = geo.x + (wx - 0.5) * scale + geo.w / 2;
      centres.push({ x: cx, y: cy });
      offsets.push({ x: cx, y: cy - 34 }, { x: cx, y: cy + 34 });
    }
  }
  return [...centres, ...offsets];
};
let scanSamples = [];
const scanFor = async (pred, maxProbes = 170) => {
  scanSamples = [];
  const pts = await scanPoints();
  if (!pts) return null;
  let n = 0;
  for (const p of pts) {
    if (n++ >= maxProbes) break;
    await closePanel();
    await tap(page, p.x, p.y);
    await sleep(650);
    const txt = await panelText().catch(() => null);
    if (txt && !scanSamples.includes(txt)) scanSamples.push(txt);
    if (txt && pred(txt)) return txt;
  }
  return null;
};
const canvasGeo = async () => evaluate(page, `(() => {
  const cs = [...document.querySelectorAll('canvas')];
  const c = cs.find(x => x.clientWidth > 200 && x.clientHeight > 200);
  if (!c) return null;
  const r = c.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
})()`);
const worldToScreen = (geo, wx, wy) => {
  const scale = geo.w * 0.98;
  const ySquash = (geo.h / Math.max(1, geo.w)) * 0.86;
  return { x: geo.x + (wx - 0.5) * scale + geo.w / 2, y: geo.y + geo.h / 2 - (wy - 0.5) * scale * ySquash };
};
const openBunkerWhere = async (pick, panelPred) => {
  const saves = await readSave().catch(() => null);
  if (!saves) return null;
  const st = activeState(saves);
  const bh = (st.beachheads ?? [])[0];
  const b = pick(bh?.bunkers ?? []);
  if (!b) return null;
  const geo = await canvasGeo();
  if (!geo) return null;
  const pt = worldToScreen(geo, b.x, b.y);
  const tries = [pt, { x: pt.x, y: pt.y - 22 }, { x: pt.x, y: pt.y + 22 }, { x: pt.x - 22, y: pt.y }, { x: pt.x + 22, y: pt.y }];
  for (const p of tries) {
    await closePanel();
    await tap(page, p.x, p.y);
    await sleep(900);
    const txt = await panelText().catch(() => null);
    if (txt && panelPred(txt)) return { bunker: b, txt };
  }
  return null;
};
const setPanelCount = async (idx, value) => evaluate(page, `(() => {
  const panel = document.querySelector('[data-testid="beachhead-bunker-panel"]');
  if (!panel) return false;
  const inputs = [...panel.querySelectorAll('input[type="number"]')];
  const inp = inputs[${idx}];
  if (!inp) return false;
  const p = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(inp), 'value');
  p.set.call(inp, ${JSON.stringify(String(value))});
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);
const tapPanelBtn = async (reSrc) => {
  const btn = await evaluate(page, `(() => {
    const panel = document.querySelector('[data-testid="beachhead-bunker-panel"]');
    if (!panel) return null;
    const b = [...panel.querySelectorAll('button')].find(x => ${reSrc}.test(x.textContent || ''));
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, disabled: !!b.disabled, text: (b.textContent || '').trim().slice(0, 60) };
  })()`);
  if (!btn || btn.disabled) return btn;
  await tap(page, btn.x, btn.y);
  return btn;
};
const waitPanel = async (pred, ms = 30000) => {
  const t0 = Date.now();
  let txt = null;
  while (Date.now() - t0 < ms) {
    txt = await panelText().catch(() => null);
    if (txt && pred(txt)) return txt;
    await sleep(1200);
  }
  return txt;
};
const waitBench = async (pred, ms = 25000) => {
  const first = await waitPanel(pred, ms);
  if (first && pred(first)) return first;
  return scanFor(pred);
};
/** Keep the page gently active for ms (long idle waits wedge the
 *  headless renderer): a canvas tap + card sweep every ~25s. */
const activeWait = async (ms) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    await sleep(25000);
    await dismissCard().catch(() => {});
    const pts = await scanPoints().catch(() => null);
    if (pts && pts[22]) await tap(page, pts[22].x, pts[22].y).catch(() => {});
    await sleep(600);
    await closePanel().catch(() => {});
  }
};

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
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "TurretCrew Cradle");
      await sleep(500);
      const b = await findBtn("Found The Cradle", true) || await findBtn(/Found The Cradle|Begin/i);
      if (b) { await tap(page, b.x, b.y); await sleep(6000); }
    }
    if (await inGame()) break;
    await sleep(4000);
  }
  if (!(await inGame())) return fail("never reached the in-game surface (no World nav)");
  return pass(`account ${ACCOUNT} founded and in game; health serverBuild=${shellHealth?.serverBuild ?? "?"}`);
});

// ---------- Journey 0.2 — real muster orders, then the seam ----------
// The strike plan (the unit-proven pairs in
// beachheads-turrets3.test.ts): 4 thunder at the guarded stage +
// 4 at its unguarded twin + 12 at the saturation stage + 12
// reavers at the Flak stage, with the garrison and losses on top —
// the roster covers all of it.
const WANT = { bulwark: 8, reaver: 30, longeye: 4, thunder: 28, warden: 8 };
await step("0.2", "Barracks: place one real muster order per type through the UI, then seed the trained army + wallet", async () => {
  if (!(await gotoTroops())) return fail("troops-tab absent on the Barracks page");
  for (const type of Object.keys(WANT)) {
    let started = false;
    for (let attempt = 0; attempt < 2 && !started; attempt++) {
      await dismissCard();
      const ok = await setInput(`document.querySelector('#muster-count-${type}')`, String(WANT[type]));
      if (!ok) return fail(`no muster-count input for ${type}`);
      await sleep(250);
      if (!(await tapTestId(`muster-${type}`))) return fail(`no muster button for ${type}`);
      await sleep(1500);
      started = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="muster-${type}"]'); return !!b && /Training/.test(b.textContent || ''); })()`).catch(() => false);
    }
    if (!started) return fail(`muster for ${type} never showed Training after 2 attempts`);
  }
  const now = Date.now();
  await seedSave((st) => {
    const types = Object.keys(WANT);
    st.troops.home.roster.cohorts = types.map((ty, i) => ({
      id: `c-${ty}-9${i}`, type: ty, tier: 1, count: WANT[ty], veterans: 0, musteredAt: now, xp: 0,
    }));
    st.troops.home.musterQueue = [];
    Object.assign(st.resources, { supplies: 5000, warplate: 200, plasma: 100 });
  });
  const saves = await readSave();
  const by = rosterByType(activeState(saves));
  if (Object.keys(WANT).some((ty) => by[ty] < WANT[ty])) return fail(`seeded roster wrong in the save: ${JSON.stringify(by)}`);
  return pass(`all five muster queues opened through the real Barracks UI; trained army seeded on the seam (8/30/4/28/8) + wallet (5000 supplies · 200 warplate · 100 plasma)`);
});

// ---------- Journey 1 — hold a fortress, grow the slice-3 bench ----------
let stageA = null; // { bhId, bunkerId, cap, owner }
/** Lift my ControllerRef from the PERSISTED save. The march settles
 *  in the client's memory first; the save file only carries my
 *  garrison after a real action persists the colony (the slice-1
 *  harness lesson) — so this is called after the garrison lands AND
 *  again after the first emplace, and step 2.1 refuses to seed
 *  without it: a conversion seeded with an undefined owner poisons
 *  the save and the beachhead page never renders again. */
const liftIdentity = async () => {
  const saves = await readSave().catch(() => null);
  if (!saves) return false;
  const st = activeState(saves);
  for (const bh of st.beachheads ?? []) {
    const mine = (bh.bunkers ?? []).find((x) => x.garrison && x.garrison.owner?.colonyId && x.garrison.owner.colonyId !== "chorus");
    if (mine) {
      stageA = { ...(stageA ?? {}), bhId: bh.id, bunkerId: mine.id, owner: mine.garrison.owner };
      return true;
    }
  }
  return false;
};
await step("1.1", "open the Beachhead page", async () => {
  if (!(await gotoBeachhead())) return fail("beachhead page/view never rendered");
  await sleep(1500);
  return pass("the wide view is on its own page");
});
await step("1.2", "garrison an empty FORTRESS (2 bulwarks) — the held sheet grows the bench with the two new sky-layer rows", async () => {
  const emptyPred = (txt) => /Empty\. Whoever moves troops in/.test(txt) && /Fortress bunker — holds 48/.test(txt);
  const opened = await openBunkerWhere(
    (bs) => bs.filter((b) => !b.garrison && !b.conversion && b.size === "fortress").sort((a, b) => a.x - b.x)[0] ?? null,
    emptyPred,
  );
  let emptyPanel = opened?.txt ?? null;
  if (!opened) emptyPanel = await scanFor(emptyPred, 60);
  if (!emptyPanel) return fail(`no empty fortress sheet opened (targeted tap + short scan); panels seen: ${scanSamples.slice(0, 3).join(" || ").slice(0, 300)}`);
  const saves0 = await readSave();
  const bhId0 = (activeState(saves0).beachheads ?? [])[0]?.id;
  const titleM = /Bunker (\d+)/.exec(emptyPanel);
  stageA = { cap: 48, bhId: bhId0, bunkerId: opened?.bunker.id ?? (titleM && bhId0 ? `bk-${bhId0}-${titleM[1]}` : undefined) };
  if (opened?.bunker) stageA.bunkerId = opened.bunker.id;
  if (!(await setPanelCount(0, "2"))) return fail("bulwark count input absent in the orders panel");
  await sleep(400);
  const btn = await tapPanelBtn("/Garrison/");
  if (!btn) return fail("no Garrison order button in the panel");
  if (btn.disabled) return fail("Garrison button disabled after picking 2 bulwarks");
  await activeWait(330000);
  await page.send("Page.reload", {}).catch(() => {});
  await sleep(6000);
  if (!(await gotoBeachhead())) return fail("beachhead page gone after the march wait");
  const heldPred = (txt) => /2 \/ 48 inside/.test(txt) && /Depot:/.test(txt);
  const reopened = await openBunkerWhere((bs) => bs.find((b) => b.id === stageA.bunkerId) ?? null, heldPred);
  const after = reopened?.txt ?? (await scanFor(heldPred, 60));
  if (!after) {
    const saves = await readSave().catch(() => null);
    const mine = saves ? (activeState(saves).beachheads ?? []).flatMap((bh) => bh.bunkers ?? []).find((x) => x.garrison && x.garrison.owner.colonyId !== "chorus") : null;
    return fail(`held sheet with the bench never reopened after the march; save shows my garrison: ${mine ? mine.id : "none"}; panels seen: ${scanSamples.slice(0, 2).join(" || ").slice(0, 200)}`);
  }
  if (!/2 bulwark/.test(after)) return fail(`own troop line missing on the held sheet: "${after.slice(0, 260)}"`);
  const sec = await turretSectionText();
  if (!sec) return fail("held sheet has NO turret bench (beachhead-turrets section absent)");
  if (!/Depot: 0 \/ 192 supplies/.test(sec)) return fail(`depot line missing/wrong on the fresh bench: "${sec.slice(0, 260)}"`);
  if (!/Flak Turret/.test(sec) || !/Anti-air\. Watches the sky/.test(sec)) return fail(`Flak build row missing: "${sec.slice(0, 500)}"`);
  if (!/Build: 45 supplies/.test(sec)) return fail(`Flak build ledger missing: "${sec.slice(0, 500)}"`);
  if (!/Aegis Interceptor/.test(sec) || !/Point defense\. Shoots down a capped share/.test(sec)) return fail(`Aegis build row missing: "${sec.slice(0, 500)}"`);
  if (!/Build: 40 supplies/.test(sec)) return fail(`Aegis build ledger missing: "${sec.slice(0, 500)}"`);
  if (!/Have:/.test(sec)) return fail(`HAVE ledger line missing: "${sec.slice(0, 260)}"`);
  await liftIdentity();
  if (!stageA?.bunkerId) return fail("save shows no garrison owned by the player after the march");
  return pass("fortress held ('2 / 48 inside'); bench renders depot 0 / 192 and both slice-3 build rows with their ledgers");
});
const benchPred = (txt) => /Depot:/.test(txt) && /Emplaced turrets/.test(txt);
const openMyBench = async () => {
  const opened = await openBunkerWhere((bs) => bs.find((b) => b.id === stageA.bunkerId) ?? null, benchPred);
  return opened?.txt ?? (await scanFor(benchPred, 60));
};
const stockViaUI = async (n) => {
  if (!(await setTestIdInput("turret-stock-input", String(n)))) return false;
  await sleep(300);
  if (!(await tapTestId("turret-stock-btn"))) return false;
  return true;
};
await step("1.3", "emplace the Flak through the UI — SILENT at an empty depot, then FED · SKY WATCH on 2 supplies", async () => {
  const panel = await openMyBench();
  if (!panel) return fail("never reopened my held bunker's bench (targeted tap + short scan)");
  if (!(await tapTestId("turret-emplace-flak-turret"))) return fail("flak Emplace button absent");
  let after = await waitBench((txt) => /Flak Turret · Silent — depot short/.test(txt), 25000);
  if (!after) return fail(`flak never appeared as emplaced+silent: "${(await panelText().catch(() => ""))?.slice(0, 300) ?? ""}"`);
  if (!/Outside defenses: Flak Turret/.test(after)) return fail(`defenses line does not carry the flak: "${after.slice(0, 260)}"`);
  if (!(await stockViaUI(2))) return fail("stock controls absent");
  after = await waitBench((txt) => /Depot: 2 \/ 192 supplies/.test(txt) && /Flak Turret · Fed · Sky watch/.test(txt), 25000);
  if (!after) return fail(`flak never read FED · SKY WATCH at depot 2: "${(await panelText().catch(() => ""))?.slice(0, 320) ?? ""}"`);
  await liftIdentity();
  return pass("flak emplaced via the real button; SILENT at depot 0; after stocking 2 the chip reads 'Fed · Sky watch'");
});
await step("1.4", "emplace the Aegis — SILENT at the short depot, then FED · INTERCEPTING at depot 5", async () => {
  if (!(await tapTestId("turret-emplace-aegis-interceptor"))) return fail("aegis Emplace button absent");
  let after = await waitBench((txt) => /Aegis Interceptor · Silent — depot short/.test(txt) && /Flak Turret · Fed · Sky watch/.test(txt), 25000);
  if (!after) return fail(`the unfed aegis should sit silent under the fed flak (depot 2 < feed 2+3): "${(await panelText().catch(() => ""))?.slice(0, 340) ?? ""}"`);
  if (!(await stockViaUI(3))) return fail("stock controls absent");
  after = await waitBench((txt) => /Depot: 5 \/ 192 supplies/.test(txt) && /Aegis Interceptor · Fed · Intercepting/.test(txt) && /Flak Turret · Fed · Sky watch/.test(txt), 25000);
  if (!after) return fail(`the aegis never read FED · INTERCEPTING at depot 5: "${(await panelText().catch(() => ""))?.slice(0, 340) ?? ""}"`);
  return pass("aegis chip flips to 'Fed · Intercepting' at depot 5 — its intercept state reads plainly on the bench; the flak still stands its sky watch");
});

// ---------- Journey 2 — the new guns in battle ----------
let stageGId = null; // guarded: bulwark 4 + fed Aegis (Chorus bastion, depot 10)
let stageUId = null; // unguarded twin: bulwark 4, no array
let stageSId = null; // saturation: bulwark 4 + fed Aegis, struck past the cap
let stageFId = null; // the Flak's blind spot: reaver 10 + fed Flak (Chorus fortress, depot 10)
let stageCId = null; // conversion carrying Flak + Aegis to me
/** A real, succeeding order on my own bench (stock 1 supply) — the
 *  designated settle: its withColony round-trip advances the whole
 *  colony (arrivals resolve) and persists the save, log included. */
const settleViaStock = async () => {
  if (!(await gotoBeachhead())) return false;
  const panel = await openMyBench();
  if (!panel) return false;
  if (!(await stockViaUI(1))) return false;
  await sleep(3500);
  return true;
};
/** Assault the open Chorus panel with the given panel counts
 *  ({inputIndex: count}), march, settle, and return the save truth. */
const assaultOpenPanel = async (counts) => {
  for (const [idx, n] of Object.entries(counts)) {
    if (!(await setPanelCount(Number(idx), String(n)))) return { ok: false, why: `count input ${idx} absent in the assault panel` };
    await sleep(300);
  }
  // The log lines standing BEFORE this strike — the note claims in
  // the steps below are judged on the DELTA (this fight's own new
  // lines), never on the whole accumulated log: earlier fights'
  // sentences (an Aegis answering at another bunker) are not this
  // fight's evidence, for or against.
  const beforeLog = (activeState(await readSave()).log ?? []).slice();
  const btn = await tapPanelBtn("/Assault/");
  if (!btn) return { ok: false, why: "no Assault order button in the panel" };
  if (btn.disabled) return { ok: false, why: "Assault button disabled after picking the strike" };
  await activeWait(360000);
  if (!(await settleViaStock())) return { ok: false, why: "the settle order (stock 1 on my bench) never landed" };
  const saves = await readSave();
  const st = activeState(saves);
  const afterLog = (st.log ?? []).slice();
  const pool = new Map();
  for (const line of beforeLog) pool.set(line, (pool.get(line) ?? 0) + 1);
  const delta = [];
  for (const line of afterLog) {
    const n = pool.get(line) ?? 0;
    if (n > 0) pool.set(line, n - 1);
    else delta.push(line);
  }
  return { ok: true, logText: afterLog.join("\n"), newLogText: delta.join("\n"), st };
};
const openChorusStage = async (bunkerId, pred) => {
  const opened = await openBunkerWhere((bs) => bs.find((b) => b.id === bunkerId) ?? null, pred);
  return opened?.txt ?? (await scanFor(pred, 60));
};
await step("2.1", "seed the seam: the guarded stage, its unguarded twin, the saturation stage, the Flak stage, and a turreted conversion — all Chorus-held", async () => {
  if (!stageA?.bunkerId) return fail("stage A never landed");
  if (!stageA?.owner?.colonyId) await liftIdentity();
  if (!stageA?.owner?.colonyId) return fail("player identity never lifted from the persisted save — refusing to seed a conversion without an owner (an ownerless conversion poisons the save)");
  let tierSample = 1;
  await seedSave((st) => {
    const bh = (st.beachheads ?? []).find((b) => b.id === stageA.bhId);
    if (!bh) throw new Error("stage A beachhead missing from the save");
    const mine = bh.bunkers.find((x) => x.id === stageA.bunkerId);
    tierSample = mine?.garrison?.parts?.[0]?.tier ?? 1;
    const aPos = mine ?? { x: 0.5, y: 0.5 };
    const chorus = bh.bunkers
      .filter((x) => x.garrison?.owner.colonyId === "chorus")
      .sort((p, q) => Math.hypot(p.x - aPos.x, p.y - aPos.y) - Math.hypot(q.x - aPos.x, q.y - aPos.y));
    const bastions = chorus.filter((x) => x.size === "bastion");
    const fortresses = chorus.filter((x) => x.size === "fortress");
    if (bastions.length < 3 || fortresses.length < 1 || chorus.length < 5) throw new Error(`not enough Chorus ground on the strip (bastions ${bastions.length}, fortresses ${fortresses.length}, chorus ${chorus.length})`);
    const [bG, bU, bS] = bastions;
    const bF = fortresses[0];
    const bC = chorus.find((x) => ![bG.id, bU.id, bS.id, bF.id].includes(x.id) && (x.size === "bastion" || x.size === "fortress")) ?? chorus.find((x) => ![bG.id, bU.id, bS.id, bF.id].includes(x.id));
    const kit = (kind, name) => ({ kind, name });
    // Stage G: the guarded pair (unit math: bulwark 4 = 4 power
    // behind a fed Aegis; a 4-thunder strike is 8 raw, 4 effective).
    bG.garrison.parts = [{ type: "bulwark", tier: 1, count: 4 }];
    bG.emplaced = [kit("aegis-interceptor", "Aegis Interceptor")];
    bG.depot = 10;
    stageGId = bG.id;
    // Stage U: the unguarded twin — same garrison, no array.
    bU.garrison.parts = [{ type: "bulwark", tier: 1, count: 4 }];
    bU.emplaced = [];
    bU.depot = 0;
    stageUId = bU.id;
    // Stage S: the saturation stage — same guarded pair; the strike
    // will be sized past the governor's cap.
    bS.garrison.parts = [{ type: "bulwark", tier: 1, count: 4 }];
    bS.emplaced = [kit("aegis-interceptor", "Aegis Interceptor")];
    bS.depot = 10;
    stageSId = bS.id;
    // Stage F: the Flak's blind spot — 10 reavers behind a fed Flak;
    // a 12-reaver ground strike walks in at its feet.
    bF.garrison.parts = [{ type: "reaver", tier: 1, count: 10 }];
    bF.emplaced = [kit("flak-turret", "Flak Turret")];
    bF.depot = 10;
    stageFId = bF.id;
    // Stage C: 30 seconds from going solid to ME, its Flak + Aegis
    // still bolted on, depot stocked.
    const chorusRef = bC.garrison.owner;
    bC.conversion = {
      by: stageA.owner,
      defender: chorusRef,
      startedAt: Date.now() - 10 * 60000,
      progressMs: 30 * 60000 - 30000,
      durationMs: 30 * 60000,
      crew: { owner: stageA.owner, parts: [{ type: "bulwark", tier: tierSample, count: 8 }], committedAt: Date.now() - 10 * 60000 },
      defenderForce: null,
    };
    bC.garrison = undefined;
    bC.emplaced = [kit("flak-turret", "Flak Turret"), kit("aegis-interceptor", "Aegis Interceptor")];
    bC.depot = 20;
    stageCId = bC.id;
    bh.lastAdvanceAt = Date.now() - 10 * 60000;
  });
  if (!(await gotoBeachhead())) return fail("beachhead page gone after the seam seed");
  return pass(`stage G (guarded) = ${stageGId}; stage U (unguarded) = ${stageUId}; stage S (saturation) = ${stageSId}; stage F (flak) = ${stageFId}; stage C (converting, flak+aegis) = ${stageCId}`);
});
await step("2.2", "satellite read of the guarded stage: the Aegis is public, NO bench, NO depot line", async () => {
  if (!stageGId) return fail("stage G never seeded");
  const chorusPred = (txt) => /Held by The Chorus/.test(txt) && /Outside defenses: Aegis Interceptor/.test(txt);
  const panel = await openChorusStage(stageGId, chorusPred);
  if (!panel) return fail(`never opened the guarded Chorus sheet (targeted tap + short scan); panels seen: ${scanSamples.slice(0, 3).join(" || ").slice(0, 300)}`);
  const sec = await turretSectionText();
  if (sec !== null) return fail(`a FOREIGN bunker renders the holder's bench: "${sec.slice(0, 200)}"`);
  if (/Depot:/.test(panel)) return fail(`foreign sheet leaks the depot level: "${panel.slice(0, 260)}"`);
  if (!/garrison strength unknown/.test(panel)) return fail(`held-by line lost its satellite honesty: "${panel.slice(0, 260)}"`);
  return pass("orbit sees the Aegis (defenses line) — never the depot, never the bench, never the count");
});
await step("2.3", "assault the GUARDED stage with 4 thunder — the Aegis cuts the strike in half and the bunker HOLDS; the log carries the interception", async () => {
  const chorusPred = (txt) => /Held by The Chorus/.test(txt) && /Outside defenses: Aegis Interceptor/.test(txt);
  const panel = await openChorusStage(stageGId, chorusPred);
  if (!panel) return fail("never opened the guarded stage's sheet (targeted tap + short scan)");
  const r = await assaultOpenPanel({ 3: 4 }); // 4 thunder (panel idx 3) — the unit-proven strike
  if (!r.ok) return fail(r.why);
  if (!r.newLogText.includes("Aegis answered the siege fire — 4 of it never landed")) return fail(`this fight's log lines carry no interception line; new lines: ${(r.newLogText || "").slice(0, 300)}`);
  const after = await saveBunker(stageGId);
  if (!after || after.b.garrison?.owner?.colonyId !== "chorus") return fail("the guarded bunker FELL to the 4-thunder strike (the unit pair: 8 − 4 intercepted = 4, not > 4 — it holds)");
  const depot = after.b.depot ?? -1;
  if (!(depot >= 6.0 && depot <= 9.5)) return fail(`stage G depot after the fight: ${depot} — outside the aegis-fed window [6.0, 9.5] (seed 10, feed 3, refill since the seed)`);
  return pass(`the umbrella halved the strike and the ground held (log: "…4 of it never landed"); depot ${depot.toFixed(1)} — the Aegis ate its burst`);
});
await step("2.4", "assault the UNGUARDED twin with the same 4 thunder — it FALLS into conversion (the identical strike, the opposite end)", async () => {
  const chorusPred = (txt) => /Held by The Chorus/.test(txt) && !/Aegis Interceptor/.test(txt);
  const panel = await openChorusStage(stageUId, chorusPred);
  if (!panel) return fail("never opened the unguarded twin's sheet (targeted tap + short scan)");
  const r = await assaultOpenPanel({ 3: 4 });
  if (!r.ok) return fail(r.why);
  if (r.newLogText.includes("Aegis answered")) return fail("the unguarded fight's own log lines carry an interception line — the umbrella acted where none stands");
  const after = await saveBunker(stageUId);
  const taken = after && (after.b.conversion?.by?.colonyId === stageA.owner.colonyId || after.b.garrison?.owner?.colonyId === stageA.owner.colonyId);
  if (!taken) return fail("the unguarded twin did NOT fall to the strike the guarded stage turned back (8 > 4 — check the save)");
  return pass("same 4 thunder, no umbrella: the bunker is converting to me — the Aegis's cut is the whole difference, measured in the live judge");
});
await step("2.5", "assault the SATURATION stage with 12 thunder — the governor caps the interception at 6 and the strike leaks through: the bunker FALLS anyway", async () => {
  const chorusPred = (txt) => /Held by The Chorus/.test(txt) && /Outside defenses: Aegis Interceptor/.test(txt);
  const panel = await openChorusStage(stageSId, chorusPred);
  if (!panel) return fail("never opened the saturation stage's sheet (targeted tap + short scan)");
  const r = await assaultOpenPanel({ 3: 12 }); // 12 thunder = 24 power; the cap lets the Aegis kill only 6
  if (!r.ok) return fail(r.why);
  if (!r.newLogText.includes("Aegis answered the siege fire — 6 of it never landed")) return fail(`this fight's interception line is not the capped 6; new lines: ${(r.newLogText || "").slice(0, 300)}`);
  const after = await saveBunker(stageSId);
  const taken = after && (after.b.conversion?.by?.colonyId === stageA.owner.colonyId || after.b.garrison?.owner?.colonyId === stageA.owner.colonyId);
  if (!taken) return fail("the saturated stage HELD — the cap did not leak (24 − 6 = 18 > 4 should take it; check the save)");
  const depot = after.b.depot ?? -1;
  if (!(depot >= 6.5 && depot <= 10.5)) return fail(`stage S depot after the fight: ${depot} — outside the aegis-fed window [6.5, 10.5] (seed 10, feed 3, refill since the seed)`);
  return pass(`the umbrella answered — and was drowned: log caps the interception at 6 of 24, the rest landed, depot ${depot.toFixed(1)}`);
});
await step("2.6", "assault the FLAK stage with 12 reavers on the ground — the sky gun answers nothing at its feet and the bunker FALLS like a turretless one", async () => {
  const chorusPred = (txt) => /Held by The Chorus/.test(txt) && /Outside defenses: Flak Turret/.test(txt);
  const panel = await openChorusStage(stageFId, chorusPred);
  if (!panel) return fail("never opened the Flak stage's sheet (targeted tap + short scan)");
  const r = await assaultOpenPanel({ 1: 12 }); // 12 reavers (panel idx 1) — boots under the sky gun
  if (!r.ok) return fail(r.why);
  // The blind-spot claim is judged on THIS fight's own note — the
  // log line that names THIS bunker. The rolling 60-line log also
  // carries world events from outside the fight (ambient traffic,
  // other fronts); a sentence about some other bunker's guns is not
  // this fight's evidence, for or against.
  const ownLines = (r.newLogText || "").split("\n").filter((l) => l.includes(stageFId));
  if (ownLines.length === 0) return fail(`no log line names the Flak stage (${stageFId}) after its assault; new lines: ${(r.newLogText || "").slice(0, 300)}`);
  if (ownLines.some((l) => l.includes("Flak Turret fired"))) return fail(`the Flak stage's own battle note claims the Flak fired on a ground strike: ${ownLines.join(" | ").slice(0, 400)}`);
  if (!ownLines.some((l) => l.includes("conversion begun"))) return fail(`the Flak stage did not fall to the ground strike (12 > 10 — the turretless outcome); its lines: ${ownLines.join(" | ").slice(0, 300)}`);
  const after = await saveBunker(stageFId);
  const taken = after && (after.b.conversion?.by?.colonyId === stageA.owner.colonyId || after.b.garrison?.owner?.colonyId === stageA.owner.colonyId);
  if (!taken) return fail("the Flak bunker did not convert to the ground strike — check the save");
  const depot = after.b.depot ?? -1;
  if (!(depot >= 9.0 && depot <= 12.0)) return fail(`stage F depot after the fight: ${depot} — outside the watch-fed window [9.0, 12.0] (seed 10, watch feed 2, refill since the seed; a never-fed watch would read ~12.6)`);
  return pass(`the ground strike walked in under the sky gun: no flak fire in the log, the bunker converts like a bare one; depot ${depot.toFixed(1)} — the watch ate to stand, and answered nothing`);
});

// ---------- Journey 3 — the captured sky layer + the resurrection ----------
await step("3.1", "the conversion went solid: the captured Flak + Aegis sit on MY bench — Sky watch and Intercepting off the captured depot", async () => {
  if (!stageCId) return fail("stage C never seeded");
  const convPred = (txt) => /8 bulwark/.test(txt) && /Depot:/.test(txt) && /Emplaced turrets/.test(txt);
  const opened = await openBunkerWhere((bs) => bs.find((b) => b.id === stageCId) ?? null, convPred);
  const panel = opened?.txt ?? (await scanFor(convPred, 60));
  if (!panel) return fail(`never opened the converted bunker's bench (targeted tap + short scan); panels seen: ${scanSamples.slice(0, 3).join(" || ").slice(0, 300)}`);
  if (!/Flak Turret · Fed · Sky watch/.test(panel)) return fail(`captured flak does not read Fed · Sky watch on my bench: "${panel.slice(0, 340)}"`);
  if (!/Aegis Interceptor · Fed · Intercepting/.test(panel)) return fail(`captured aegis does not read Fed · Intercepting on my bench: "${panel.slice(0, 340)}"`);
  const saved = await saveBunker(stageCId);
  if (!saved || saved.b.conversion) return fail("the save still shows the bunker converting");
  if (saved.b.garrison?.owner?.colonyId !== stageA.owner.colonyId) return fail("the save's garrison on the converted bunker is not mine");
  const kinds = (saved.b.emplaced ?? []).map((k) => k.kind);
  if (!kinds.includes("flak-turret") || !kinds.includes("aegis-interceptor")) return fail(`the save lost captured kit at conversion: ${JSON.stringify(kinds)}`);
  return pass("sheet + save agree: the taken bunker's Flak and Aegis passed to the taker, fed from the captured depot");
});
await step("3.2", "drain my fortress depot to 0 on the seam — both chips SILENT; stock 10 through the UI — both wake (the resurrection)", async () => {
  await seedSave((st) => {
    for (const bh of st.beachheads ?? []) {
      const b = (bh.bunkers ?? []).find((x) => x.id === stageA.bunkerId);
      if (b) b.depot = 0;
    }
  });
  if (!(await gotoBeachhead())) return fail("beachhead page gone after the drain seed");
  let panel = await openMyBench();
  if (!panel) return fail("never reopened my bench after the drain");
  for (const kind of ["Flak Turret", "Aegis Interceptor"]) {
    if (!new RegExp(`${kind} · Silent — depot short`).test(panel)) return fail(`at depot 0 the ${kind} chip is not silent: "${panel.slice(0, 340)}"`);
  }
  if (!(await stockViaUI(10))) return fail("stock controls absent");
  panel = await waitBench((txt) => /Flak Turret · Fed · Sky watch/.test(txt) && /Aegis Interceptor · Fed · Intercepting/.test(txt), 25000);
  if (!panel) return fail(`the pair never woke after restocking 10: "${(await panelText().catch(() => ""))?.slice(0, 340) ?? ""}"`);
  return pass("depot 0: Flak and Aegis both read 'Silent — depot short'; one stock order of 10 and the sky layer wakes FED — sky watch standing, umbrella intercepting");
});

// ---------- Exceptions + summary ----------
await step("4.1", "zero JS exceptions across the whole run", async () => {
  return exceptions.length ? fail(`${exceptions.length} exception(s): ${exceptions.slice(0, 3).join(" | ")}`) : pass("none thrown");
});

console.log(`\n[turret3] exceptions: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 3).join(" | ") : ""}`);
try {
  await writeFile("/home/hatch/workspace/turret3-results.txt", results.map((r) => `${r.status} ${r.id} ${r.name} — ${r.note}`).join("\n") + `\nexceptions: ${exceptions.length}\n`);
} catch {}
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`[turret3] ${results.filter((r) => r.status === "PASS").length}/${results.length} PASS, ${fails} FAIL`);
process.exit(fails ? 1 : 0);
