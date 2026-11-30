// TARGETED CHECK — TURRET TESTBED SLICE 1 (design/turrets.md §6):
// the three turrets live on beachhead bunkers, THE SUPPLY LAW is real,
// and a captured gun changes sides. Driven through the real UI on a
// fresh account (house method, same boot as beachhead-slice1-check):
// signup → found → Barracks: one real muster order per type placed
// through the UI (the queues open — the road is real), then the
// trained army + wallet are seeded on the save seam (warplate/plasma
// and 24 trained bodies are mid-game goods; the exploration-scroll
// precedent — every TURRET behavior below is still driven through
// real buttons) → garrison an empty bastion/fortress through the
// orders UI → the held sheet grows the turret bench (depot line,
// mounts line, build ledgers, NEED/HAVE) → emplace the Chaingun
// through the UI → it reads SILENT at an empty depot → stock 10
// through the UI → FED, depot line "10 / cap" → emplace the Supply
// Turret → the depot cap line rises by half the base → fill the
// mounts → the mount-full line shows, every Emplace button disabled
// → a seeded Chorus bunker (chaingun + depot 20, placed on the seam
// the way slice-2 seeds kit) reads satellite-honest: defenses public,
// NO bench, NO depot line → assault it through the UI, let the strike
// march, settle with a real stock order → the battle log carries
// "fired on depot feed (−2)" and the save's depot pays 2 → drain
// that depot to 0 on the seam, assault again, settle → the log
// carries "stood silent", the depot stays 0 → a seeded near-complete
// conversion of a turreted Chorus bunker (crew = the player's own
// ref, lifted from his real garrison) goes solid and its sheet shows
// the captured Chaingun on HIS bench, fed from the captured depot.
// 0 JS exceptions throughout.
//
// Harness lessons baked in (runs 1–7): (a) getState advances the
// colony in memory but never persists — only a real withColony
// action writes the settled save, so waits end with a designated
// real action, never with polling alone; (b) long idle waits on the
// Barracks page wedge the headless renderer — waits here keep the
// page gently active with canvas taps; (c) fresh-profile Chrome
// raises a user-only permission card for its password leak check —
// the profile is seeded with the password manager off.
// Run: cd site && bun flow-check/beachhead-turret-check.mjs
// Desktop size: FLOW_WIDTH=1280 FLOW_HEIGHT=800 FLOW_PROFILE=<other>
import { spawn, execFileSync } from "node:child_process";
import { rm, readFile, writeFile, mkdir } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4524);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-turret";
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

// ---------- boot (house pattern, copied from beachhead-slice1-check) ----------
if (process.env.FLOW_FRESH !== "0") await rm(PROFILE, { recursive: true, force: true });
// Fresh-profile Chrome raises a browser-level permission card for
// its password LEAK CHECK the first time the crew password is
// submitted — only the user can answer that card, and a headless
// crew cannot wait on it. Seed the profile with the password
// manager and leak detection OFF so the check never fires.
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
  console.log("[turret-shot] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[turret-shot] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[turret-shot] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[turret-shot] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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
  // The Daily Debrief floats over the shell on a fresh account. At
  // desktop widths its window lands ON the bottom nav's centre —
  // elementFromPoint at nav-troops returns the debrief window, so
  // every nav tap is eaten (desktop run 1: 0.2 never landed). Close
  // it through its own ✕ (the Window Law gives it one) whenever it
  // is up; it does not reopen within the session.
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
// TARGETED TAP (run 9's lesson): the blind 170-probe tap-scan is
// what wedges the headless beachhead renderer — rapid touch input on
// the heavy canvas starves the main thread until CDP times out. The
// save file carries every bunker's true world coordinates, and the
// view opens at a deterministic fit zoom, so the exact screen point
// is computable: one tap, the right bunker. A small cross of retries
// covers pick-radius jitter; scanFor remains only as a fallback.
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
/** Open the panel of the bunker chosen by pick(bunkers) from the
 *  save, verifying the open panel satisfies panelPred. */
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
/** waitPanel, with one recovery rescan if the open panel went stale. */
const waitBench = async (pred, ms = 25000) => {
  const first = await waitPanel(pred, ms);
  if (first && pred(first)) return first;
  return scanFor(pred);
};
/** Keep the page gently active for ms (long idle waits wedge the
 *  headless renderer — runs 1/4/7): a canvas tap + card sweep every
 *  ~25s. The tap selects whatever bunker sits mid-field; harmless. */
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
const WANT = { bulwark: 4, reaver: 8, longeye: 4, thunder: 4, warden: 4 };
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
  // The queues are open and real. Training 24 bodies takes ~4 min of
  // wall time and this harness's long idle waits are what wedge the
  // renderer — so the trained army is seeded on the seam instead
  // (the exploration-scroll precedent: mid-game goods by seed, every
  // behavior under test still driven through the real UI). The seed
  // also clears the queues it substitutes for.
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
  return pass(`all five muster queues opened through the real Barracks UI; trained army seeded on the seam (4/8/4/4/4) + wallet (5000 supplies · 200 warplate · 100 plasma)`);
});

// ---------- Journey 1 — hold ground, grow the bench ----------
let stageA = null; // { bhId, bunkerId, cap, owner } — owner/bunker lifted from the save after the first persisting turret action
await step("1.1", "open the Beachhead page", async () => {
  if (!(await gotoBeachhead())) return fail("beachhead page/view never rendered");
  await sleep(1500);
  return pass("the wide view is on its own page");
});
await step("1.2", "garrison an empty bastion/fortress (2 bulwarks) — the held sheet grows the turret bench", async () => {
  // Targeted tap: the empty bastion/fortress nearest the home edge
  // (shortest march), chosen from the save's own coordinates.
  const emptyPred = (txt) => /Empty\. Whoever moves troops in/.test(txt) && /(Bastion|Fortress) bunker — holds (24|48)/.test(txt);
  const opened = await openBunkerWhere(
    (bs) => bs.filter((b) => !b.garrison && !b.conversion && (b.size === "bastion" || b.size === "fortress")).sort((a, b) => a.x - b.x)[0] ?? null,
    emptyPred,
  );
  let emptyPanel = opened?.txt ?? null;
  if (!opened) emptyPanel = await scanFor(emptyPred, 60);
  if (!emptyPanel) return fail(`no empty bastion/fortress sheet opened (targeted tap + short scan); panels seen: ${scanSamples.slice(0, 3).join(" || ").slice(0, 300)}`);
  const sizeM = /(Bastion|Fortress) bunker — holds (24|48)/.exec(emptyPanel);
  const cap = Number(sizeM[2]);
  const saves0 = await readSave();
  const bhId0 = (activeState(saves0).beachheads ?? [])[0]?.id;
  const titleM = /Bunker (\d+)/.exec(emptyPanel);
  stageA = { cap, bhId: bhId0, bunkerId: opened?.bunker.id ?? (titleM && bhId0 ? `bk-${bhId0}-${titleM[1]}` : undefined) };
  if (opened?.bunker) stageA.bunkerId = opened.bunker.id;
  if (!(await setPanelCount(0, "2"))) return fail("bulwark count input absent in the orders panel");
  await sleep(400);
  const btn = await tapPanelBtn("/Garrison/");
  if (!btn) return fail("no Garrison order button in the panel");
  if (btn.disabled) return fail("Garrison button disabled after picking 2 bulwarks");
  // The column marches ~5 min. Keep the page gently active, then a
  // full reload (boot getState settles in the client) and a fresh scan.
  await activeWait(330000);
  await page.send("Page.reload", {}).catch(() => {});
  await sleep(6000);
  if (!(await gotoBeachhead())) return fail("beachhead page gone after the march wait");
  const heldPred = (txt) => new RegExp(`2 / ${cap} inside`).test(txt) && /Depot:/.test(txt);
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
  if (!new RegExp(`Depot: 0 / ${cap === 24 ? 96 : 192} supplies`).test(sec)) return fail(`depot line missing/wrong on the fresh bench: "${sec.slice(0, 260)}"`);
  if (!/Build: 30 warplate · 10 plasma/.test(sec)) return fail(`Plasma Lance build ledger missing: "${sec.slice(0, 300)}"`);
  if (!/Have:/.test(sec)) return fail(`HAVE ledger line missing: "${sec.slice(0, 260)}"`);
  return pass(`${sizeM[1]} held ("2 / ${cap} inside"); bench renders depot 0 / ${cap === 24 ? 96 : 192}, lance ledger "30 warplate · 10 plasma", HAVE line present`);
});
await step("1.3", "the bench's HAVE ledger reads the real wallet", async () => {
  const sec = await turretSectionText();
  if (!sec) return fail("turret bench not open for the HAVE read");
  const m = /(\d+) supplies · 200 warplate · 100 plasma/.exec(sec);
  if (!m) return fail(`HAVE ledger does not read the seeded wallet (200 warplate · 100 plasma): "${sec.slice(0, 300)}"`);
  if (Number(m[1]) < 4900) return fail(`HAVE supplies read ${m[1]} — the wallet seed (5000) is not what the bench sees`);
  return pass(`HAVE line: "${m[0]}" — the bench prices against the real stores`);
});
await step("1.4", "emplace the Chaingun through the UI — at an empty depot it reads SILENT", async () => {
  const benchPred = (txt) => /Depot:/.test(txt) && /Emplaced turrets/.test(txt);
  const opened = await openBunkerWhere((bs) => bs.find((b) => b.id === stageA.bunkerId) ?? null, benchPred);
  const panel = opened?.txt ?? (await scanFor(benchPred, 60));
  if (!panel) return fail("never reopened my held bunker's bench (targeted tap + short scan)");
  if (!(await tapTestId("turret-emplace-chaingun"))) return fail("chaingun Emplace button absent");
  const after = await waitBench((txt) => /Chaingun Turret/.test(txt) && /Silent/.test(txt), 25000);
  if (!after) return fail(`chaingun never appeared as emplaced+silent: "${(await panelText().catch(() => ""))?.slice(0, 260) ?? ""}"`);
  if (!/Outside defenses: Chaingun Turret/.test(after)) return fail(`defenses line does not carry the chaingun: "${after.slice(0, 260)}"`);
  if (!/Chaingun Turret · Silent — depot short/.test(after)) return fail(`feed chip is not the silent one: "${after.slice(0, 300)}"`);
  // The emplace action persisted the colony — lift my identity and
  // the bunker id from the save for the later seam seeds.
  const saves = await readSave();
  const st = activeState(saves);
  for (const bh of st.beachheads ?? []) {
    const mine = (bh.bunkers ?? []).find((x) => x.garrison && x.garrison.owner.colonyId !== "chorus");
    if (mine) { stageA = { ...stageA, bhId: bh.id, bunkerId: mine.id, owner: mine.garrison.owner }; break; }
  }
  if (!stageA?.bunkerId) return fail("save shows no garrison owned by the player after the emplace");
  return pass("chaingun emplaced via the real button; defenses line lists it; chip reads 'Silent — depot short' at depot 0");
});
await step("1.5", "stock 10 through the UI — depot line fills, the gun reads FED", async () => {
  if (!(await setTestIdInput("turret-stock-input", "10"))) return fail("stock amount input absent");
  await sleep(300);
  if (!(await tapTestId("turret-stock-btn"))) return fail("stock button absent");
  const capBase = stageA.cap === 24 ? 96 : 192;
  const after = await waitBench((txt) => new RegExp(`Depot: 10 / ${capBase} supplies`).test(txt) && /Chaingun Turret · Fed/.test(txt), 25000);
  if (!after) return fail(`depot never read "10 / ${capBase}" with a Fed chip: "${(await panelText().catch(() => ""))?.slice(0, 300) ?? ""}"`);
  return pass(`depot line "Depot: 10 / ${capBase} supplies"; chip flipped to 'Fed' — the Supply Law, both directions, in the UI`);
});
await step("1.6", "emplace the Supply Turret — the depot cap line rises by half the base", async () => {
  const capBase = stageA.cap === 24 ? 96 : 192;
  const capRaised = Math.round(capBase * 1.5);
  if (!(await tapTestId("turret-emplace-supply-turret"))) return fail("supply turret Emplace button absent");
  const after = await waitBench((txt) => new RegExp(`Depot: 10 / ${capRaised} supplies`).test(txt) && /Depot cap \+50%/.test(txt), 25000);
  if (!after) return fail(`cap never rose to ${capRaised} with the supply chip: "${(await panelText().catch(() => ""))?.slice(0, 300) ?? ""}"`);
  return pass(`depot cap ${capBase} → ${capRaised} on the sheet; supply chip reads 'Depot cap +50% · refill ×3'`);
});
await step("1.7", "fill the mounts — the mount-full line shows, every Emplace button disabled", async () => {
  const secNow = await turretSectionText();
  const mountsM = /Mounts: (\d+) \/ (\d+) taken/.exec(secNow || "");
  if (!mountsM) return fail(`mounts line unreadable: "${(secNow || "").slice(0, 200)}"`);
  if (Number(mountsM[1]) < Number(mountsM[2])) {
    if (!(await tapTestId("turret-emplace-plasma-lance"))) return fail("lance Emplace button absent on the fortress");
    const after = await waitBench((txt) => /Plasma Lance/.test(txt) && /Outside defenses:/.test(txt), 25000);
    if (!after) return fail("lance never appeared in the defenses after emplacing");
  }
  const done = await waitBench((txt) => /No free mount on this bunker\./.test(txt), 20000);
  if (!done) return fail(`mount-full line never appeared: "${(await panelText().catch(() => ""))?.slice(0, 300) ?? ""}"`);
  const states = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid^="turret-emplace-"]')].map(b => ({ id: b.getAttribute('data-testid'), disabled: !!b.disabled })))()`);
  if (!states.length || states.some((s) => !s.disabled)) return fail(`not every Emplace button is disabled at full mounts: ${JSON.stringify(states)}`);
  return pass(`mounts full (${mountsM[2]}/${mountsM[2]}); 'No free mount on this bunker.' reads on the sheet; all Emplace buttons disabled`);
});

// ---------- Journey 2 — the satellite read + the Supply Law in battle ----------
let stageBId = null;
let stageCId = null;
/** A real, succeeding order on my own bench (stock 1 supply) — the
 *  designated settle: its withColony round-trip advances the whole
 *  colony (arrivals resolve) and persists the save, log included. */
const settleViaStock = async () => {
  if (!(await gotoBeachhead())) return false;
  const benchPred = (txt) => /Depot:/.test(txt) && /Emplaced turrets/.test(txt);
  const opened = await openBunkerWhere((bs) => bs.find((b) => b.id === stageA.bunkerId) ?? null, benchPred);
  const panel = opened?.txt ?? (await scanFor(benchPred, 60));
  if (!panel) return false;
  if (!(await setTestIdInput("turret-stock-input", "1"))) return false;
  await sleep(250);
  if (!(await tapTestId("turret-stock-btn"))) return false;
  await sleep(3500);
  return true;
};
await step("2.1", "seed the seam: a Chorus bunker gains a fed Chaingun; another Chorus bunker sits mid-conversion to me, turreted", async () => {
  if (!stageA?.bunkerId) return fail("stage A never landed");
  let tierSample = 1;
  await seedSave((st) => {
    const bh = (st.beachheads ?? []).find((b) => b.id === stageA.bhId);
    if (!bh) throw new Error("stage A beachhead missing from the save");
    const mine = bh.bunkers.find((x) => x.id === stageA.bunkerId);
    tierSample = mine?.garrison?.parts?.[0]?.tier ?? 1;
    const chorus = bh.bunkers.filter((x) => x.garrison?.owner.colonyId === "chorus");
    const aPos = mine ?? { x: 0.5, y: 0.5 };
    const bB = chorus.slice().sort((p, q) => Math.hypot(p.x - aPos.x, p.y - aPos.y) - Math.hypot(q.x - aPos.x, q.y - aPos.y))[0];
    const bC = chorus.find((x) => x.id !== bB.id);
    if (!bB || !bC) throw new Error("not enough Chorus bunkers on the strip to seed");
    // Stage B: the fed gun the satellite must see and the judge must fire.
    bB.emplaced = [{ kind: "chaingun", name: "Chaingun Turret" }];
    bB.depot = 20;
    stageBId = bB.id;
    // Stage C: a bunker 30 seconds of work from going solid to ME,
    // its Chorus chaingun still bolted on, depot stocked at capture.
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
    bC.emplaced = [{ kind: "chaingun", name: "Chaingun Turret" }];
    bC.depot = 12;
    stageCId = bC.id;
    // Ten minutes on the lazy clock: the conversion finishes.
    bh.lastAdvanceAt = Date.now() - 10 * 60000;
  });
  if (!(await gotoBeachhead())) return fail("beachhead page gone after the seam seed");
  return pass(`stage B = ${stageBId} (chaingun, depot 20); stage C = ${stageCId} (converting to me, chaingun, depot 12, 30s of work left, clock wound 10 min)`);
});
await step("2.2", "satellite read of the turreted Chorus bunker: defenses public, NO bench, NO depot line", async () => {
  if (!stageBId) return fail("stage B never seeded");
  const chorusPred = (txt) => /Held by The Chorus/.test(txt) && /Outside defenses: Chaingun Turret/.test(txt);
  const opened = await openBunkerWhere((bs) => bs.find((b) => b.id === stageBId) ?? null, chorusPred);
  const panel = opened?.txt ?? (await scanFor(chorusPred, 60));
  if (!panel) return fail(`never opened the turreted Chorus sheet (targeted tap + short scan); panels seen: ${scanSamples.slice(0, 3).join(" || ").slice(0, 300)}`);
  const sec = await turretSectionText();
  if (sec !== null) return fail(`a FOREIGN bunker renders the holder's bench: "${sec.slice(0, 200)}"`);
  if (/Depot:/.test(panel)) return fail(`foreign sheet leaks the depot level: "${panel.slice(0, 260)}"`);
  if (!/garrison strength unknown/.test(panel)) return fail(`held-by line lost its satellite honesty: "${panel.slice(0, 260)}"`);
  return pass("orbit sees the gun (defenses line) and the occupation — never the depot, never the bench, never the count");
});
await step("2.3", "assault the fed gun through the UI — the log carries its fire, the depot pays the feed", async () => {
  if (!(await setPanelCount(1, "4"))) return fail("reaver count input absent in the assault panel");
  await sleep(400);
  const btn = await tapPanelBtn("/Assault/");
  if (!btn) return fail("no Assault order button in the panel");
  if (btn.disabled) return fail("Assault button disabled after picking 4 reavers");
  // The strike marches (~5 min); keep the page active, then settle
  // with a real order and read the persisted truth.
  await activeWait(360000);
  if (!(await settleViaStock())) return fail("the settle order (stock 1 on my bench) never landed");
  const saves = await readSave();
  const st = activeState(saves);
  const logText = (st.log ?? []).join("\n");
  if (!logText.includes("fired on depot feed")) return fail(`the battle log carries no turret fire line; log head: ${(st.log ?? []).slice(0, 3).join(" | ").slice(0, 240)}`);
  const after = await saveBunker(stageBId);
  const depotAfter = after?.b.depot ?? -1;
  // Seeded 20, feed is 2, refill over the leg adds at most ~+1.5 —
  // a fired gun lands in [18.4, 20.6]; an unfired one would sit ~21.5.
  if (!(depotAfter >= 18.4 && depotAfter <= 20.6)) return fail(`stage B depot after the fight: ${depotAfter} — outside the fed-gun window [18.4, 20.6] (seed 20, feed 2, refill ≤ +1.5)`);
  return pass(`log: "…fired on depot feed (−2)"; stage B depot ${depotAfter.toFixed(1)} after the fight (seed 20 − feed 2 + refill) — the gun ate to fire`);
});
await step("2.4", "drain that depot to 0, assault again — the log carries its SILENCE, the depot stays ~0", async () => {
  await seedSave((st) => {
    for (const bh of st.beachheads ?? []) {
      const b = (bh.bunkers ?? []).find((x) => x.id === stageBId);
      if (b) b.depot = 0;
    }
  });
  if (!(await gotoBeachhead())) return fail("beachhead page gone after the drain seed");
  const chorusPred = (txt) => /Held by The Chorus/.test(txt) && /Outside defenses: Chaingun Turret/.test(txt);
  const opened = await openBunkerWhere((bs) => bs.find((b) => b.id === stageBId) ?? null, chorusPred);
  const panel = opened?.txt ?? (await scanFor(chorusPred, 60));
  if (!panel) return fail("never reopened the drained bunker's sheet (targeted tap + short scan)");
  const saves0 = await readSave();
  const roster = rosterByType(activeState(saves0));
  const IDX = { bulwark: 0, reaver: 1, longeye: 2, thunder: 3, warden: 4 };
  const type = ["reaver", "longeye", "warden", "bulwark", "thunder"].find((ty) => (roster[ty] ?? 0) >= 4);
  if (!type) return fail(`home roster cannot field 4 of anything: ${JSON.stringify(roster)}`);
  if (!(await setPanelCount(IDX[type], "4"))) return fail(`${type} count input absent in the assault panel`);
  await sleep(400);
  const btn = await tapPanelBtn("/Assault/");
  if (!btn || btn.disabled) return fail("Assault button missing/disabled for the second strike");
  await activeWait(360000);
  if (!(await settleViaStock())) return fail("the settle order (stock 1 on my bench) never landed");
  const saves = await readSave();
  const st = activeState(saves);
  const logText = (st.log ?? []).join("\n");
  if (!logText.includes("stood silent")) return fail(`the battle log carries no silence line; log head: ${(st.log ?? []).slice(0, 3).join(" | ").slice(0, 240)}`);
  const after = await saveBunker(stageBId);
  const depotAfter = after?.b.depot ?? -1;
  if (!(depotAfter >= 0 && depotAfter < 1.4)) return fail(`depot after the silent fight: ${depotAfter} — a silent gun must not eat (refill trickle over the leg ≤ ~1.2 aside)`);
  return pass(`log: "…stood silent — no feed in the depot."; depot ${depotAfter.toFixed(2)} after a 4-${type} strike — THE SUPPLY LAW in battle`);
});

// ---------- Journey 3 — the captured gun changes sides ----------
await step("3.1", "the conversion went solid: the captured Chaingun sits on MY bench, fed from the captured depot", async () => {
  if (!stageCId) return fail("stage C never seeded");
  const convPred = (txt) => /8 bulwark/.test(txt) && /Depot:/.test(txt) && /Emplaced turrets/.test(txt);
  const opened = await openBunkerWhere((bs) => bs.find((b) => b.id === stageCId) ?? null, convPred);
  const panel = opened?.txt ?? (await scanFor(convPred, 60));
  if (!panel) return fail(`never opened the converted bunker's bench (targeted tap + short scan); panels seen: ${scanSamples.slice(0, 3).join(" || ").slice(0, 300)}`);
  if (!/Held by/.test(panel) || /The Chorus/.test(panel.split("Held by")[1]?.slice(0, 40) || "")) return fail(`converted bunker does not read held by me: "${panel.slice(0, 220)}"`);
  if (!/Chaingun Turret · Fed/.test(panel)) return fail(`captured chaingun is not on my bench as a fed gun: "${panel.slice(0, 300)}"`);
  const depotM = /Depot: (\d+) \/ \d+ supplies/.exec(panel);
  if (!depotM || Number(depotM[1]) < 2) return fail(`captured depot did not come across stocked: "${panel.slice(0, 260)}"`);
  const saved = await saveBunker(stageCId);
  if (!saved || saved.b.conversion) return fail("the save still shows the bunker converting");
  if (saved.b.garrison?.owner?.colonyId !== stageA.owner.colonyId) return fail("the save's garrison on the converted bunker is not mine");
  if (!(saved.b.emplaced ?? []).some((k) => k.kind === "chaingun")) return fail("the save lost the captured chaingun at conversion");
  return pass(`sheet + save agree: bunker solid under my name, the Chorus chaingun on my bench reading Fed, depot ${depotM[1]} carried across — emplaced kit passes to the taker`);
});

// ---------- Exceptions + summary ----------
await step("3.2", "SHOT: the emplaced turrets from above (satellite evidence)", async () => {
  const saves = await readSave();
  const st = activeState(saves);
  let target = null;
  for (const bh of st.beachheads ?? []) {
    for (const b of bh.bunkers ?? []) {
      if ((b.emplaced ?? []).length >= 2) { target = { bhId: bh.id, x: b.x, y: b.y, kinds: b.emplaced.map((k) => k.kind) }; break; }
    }
    if (target) break;
  }
  if (!target) return fail("no bunker with 2+ emplaced kit in the save");
  if (!(await gotoBeachhead())) return fail("beachhead page did not open");
  await dismissCard();
  await sleep(1500);
  const geo = await evaluate(page, `(() => { const c = document.querySelector('[data-testid="beachhead-view"] canvas'); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
  if (!geo) return fail("no canvas");
  const scale = geo.w * 0.98;
  const ys = (geo.h / Math.max(1, geo.w)) * 0.86;
  const bx = geo.x + (target.x - 0.5) * scale + geo.w / 2;
  const by = geo.y + geo.h / 2 - (target.y - 0.5) * scale * ys;
  await drag(page, bx, by, geo.x + geo.w / 2, geo.y + geo.h / 2, 14);
  await sleep(700);
  const zoomIn = async (n) => { for (let i = 0; i < n; i++) { await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find((x) => x.getAttribute('aria-label') === 'Zoom in'); if (b) b.click(); return !!b; })()`); await sleep(200); } };
  const shotSave = async (name) => {
    const d = await evaluate(page, `(() => { const c = document.querySelector('[data-testid="beachhead-view"] canvas'); return c ? c.toDataURL('image/png') : null; })()`);
    if (d) await writeFile(new URL(`../../satshots/after-phone-${name}.png`, import.meta.url).pathname, Buffer.from(d.split(",")[1], "base64"));
    return !!d;
  };
  await zoomIn(3);
  await sleep(600);
  if (!(await shotSave("turret-mid"))) return fail("turret mid shot failed");
  await zoomIn(4);
  await sleep(600);
  if (!(await shotSave("turret"))) return fail("turret close shot failed");
  return pass(`turreted bunker at (${target.x.toFixed(2)}, ${target.y.toFixed(2)}): ${target.kinds.join(", ")} — shots saved`);
});
await step("4.1", "zero JS exceptions across the whole run", async () => {
  return exceptions.length ? fail(`${exceptions.length} exception(s): ${exceptions.slice(0, 3).join(" | ")}`) : pass("none thrown");
});

console.log(`\n[turret-shot] exceptions: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 3).join(" | ") : ""}`);
try {
  await writeFile("/home/hatch/workspace/turret1-results.txt", results.map((r) => `${r.status} ${r.id} ${r.name} — ${r.note}`).join("\n") + `\nexceptions: ${exceptions.length}\n`);
} catch {}
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`[turret-shot] ${results.filter((r) => r.status === "PASS").length}/${results.length} PASS, ${fails} FAIL`);
process.exit(fails ? 1 : 0);
