// BEACHHEAD BUILD CHECK — the defense display + management loop
// (owner's walk, Oct 31 2026: "When I build a turret it needs to be
// shown. I don't see them — there's not one thing that shows me where
// they are. I can't even see it, I don't know where it is, I don't
// know what I've got built." + dismantle/rebuild as ground is gained).
// Driven through the real UI at 390x844 on a fresh local account
// (house boot copied from beachhead-turret-check.mjs): found -> real
// muster orders -> seam seeds (wallet, Defense Systems 5, one chaingun
// pack) -> real garrison march -> bench Emplace (kit) -> THE PROBES:
// a drawImage counter wrapped on the page counts 192x192 turret-sprite
// draws at the OPENING zoom (band 1) and zoomed in — the satellite
// truth a player's eye gets — then the management loop: bench pack
// deploy, the Defenses ledger, tap -> turret card, DISMANTLE (pack
// returns to inventory), REBUILD on a different bunker, kit dismantle.
// AMENDED the same night (owner, ~22:05 EDT — "see the turrets WHEN I'M
// BUILDING THEM"): the three construction moments are proven as their
// own frames — (g) PLACING: the ghost of the kind's face stands on the
// spot before commit, green on valid ground, no confirm door on
// foreign ground; (h) BUILDING: frame + rise + progress on the map,
// "Building — N min left" in the ledger; (i) READY: the completed gun
// stands in its skin, the ledger flips to Standing.
// Run pre-fix this script IS the reproduction: steps 1.4/2.x fail at
// exactly the breaks the owner hit. Run: FLOW_CDP_PORT=9589 bun
// flow-check/beachhead-build-check.mjs  (FLOW_PFX=repro- for the
// pre-fix evidence frames.)
import { spawn, execFileSync } from "node:child_process";
import { rm, readFile, writeFile, mkdir } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, wheel, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4531);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-beachbuild";
const W = Number(process.env.FLOW_WIDTH || 390), H = Number(process.env.FLOW_HEIGHT || 844);

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(12)} ${id.padEnd(5)} ${name}${note ? " — " + note : ""}`);
}
let page;
const SHOTS = new URL("./shots-beachhead-build/", import.meta.url).pathname;
const PFX = process.env.FLOW_PFX ?? "";
await mkdir(SHOTS, { recursive: true });
const shot = async (name) => { try { await screenshot(page, `${SHOTS}/${PFX}${name}`); } catch {} };
async function step(id, name, fn) {
  const dumpErrBoundary = async () => {
    try {
      const hit = await evaluate(page, `(() => {
        const t = document.body.innerText || "";
        if (!/Something went wrong/.test(t)) return false;
        const b = [...document.querySelectorAll('button')].find(x => /Show Error/i.test(x.textContent || ""));
        if (b) b.click();
        return true;
      })()`);
      if (hit) {
        await sleep(700);
        const full = await bodyText().catch(() => "");
        console.log(`[bhbuild] ERROR BOUNDARY at step ${id}: ${norm(full).slice(0, 900)}`);
      }
    } catch {}
  };
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    if (r?.status === "FAIL") { await dumpErrBoundary(); await shot(`fail-${id}.png`); }
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 240));
    await dumpErrBoundary();
    await shot(`fail-${id}.png`);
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
  console.log("[bhbuild] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[bhbuild] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[bhbuild] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[bhbuild] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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

// ---------- the turret-draw probe ----------
// Wrap drawImage on every document the page creates: the satellite
// painter draws each visible turret from a 192x192 sprite canvas
// (TURRET_SPRITE.size; bunker sprites are 384x312, terrain bakes far
// larger), so counting 192x192-source draws over a steady window at a
// fixed camera is the machine-readable form of "a turret is SHOWN
// here" — the exact fact the owner's eye reported missing.
await page.send("Page.enable").catch(() => {});
await page.send("Page.addScriptToEvaluateOnNewDocument", {
  source: `window.__turretDraws = 0;
    const __origDrawImage = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (src) {
      try { if (src && src.width === 192 && src.height === 192) window.__turretDraws++; } catch {}
      return __origDrawImage.apply(this, arguments);
    };`,
}).catch(() => {});
const probeReset = () => evaluate(page, `(() => { window.__turretDraws = 0; return true; })()`).catch(() => false);
const probeRead = () => evaluate(page, `(() => window.__turretDraws || 0)()`).catch(() => -1);
/** Count turret-sprite draws over a steady 1.6s window at the
 *  current camera (the rAF painter repaints ~60fps; a drawn turret
 *  counts many times, an undrawn one exactly zero). */
const probeDraws = async () => { await probeReset(); await sleep(1600); return probeRead(); };

// ---------- save seam (the exploration-scroll pattern) ----------
const ACCOUNT = "BuildCrew" + String(Date.now()).slice(-6);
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
  // VERIFIED close (run 5's lesson): an unverified ✕ tap that misses
  // leaves the panel open, and the NEXT step's coordinate taps land
  // on bench rows / card buttons through it — CDP taps ignore
  // occlusion, so one missed close compounds into phantom orders.
  for (let attempt = 0; attempt < 3; attempt++) {
    if (!(await panelText().catch(() => null))) return true;
    const btn = await evaluate(page, `(() => {
      const el = document.querySelector('[data-testid="beachhead-bunker-panel"]');
      if (!el) return null;
      const b = el.querySelector('button[aria-label="Close bunker panel"]');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    if (!btn) return false;
    await tap(page, btn.x, btn.y);
    await sleep(600);
  }
  return !(await panelText().catch(() => null));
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
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "BuildCrew Cradle");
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
  // The pack half of the loop is mid-game goods too: Defense Systems
  // researched to 5 (the adapter reads techsResearched defense_<n>)
  // and ONE chaingun pack in inventory — the pack a commander carries
  // to the bench. Building packs in the Armory has no UI caller in
  // this build (root-cause finding), so the pack arrives by seed,
  // exactly as the trained army does.
  await seedSave((st) => {
    st.techsResearched = [...new Set([...(st.techsResearched ?? []), "defense_1", "defense_2", "defense_3", "defense_4", "defense_5"])];
    st.turretPacks = { packs: { chaingun: 1 }, building: [], fielded: [] };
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

// ---------- helpers for this check ----------
const savePacks = async () => {
  const saves = await readSave().catch(() => null);
  if (!saves) return null;
  const st = activeState(saves);
  return { st, packs: st.turretPacks ?? { packs: {}, building: [], fielded: [] } };
};
const waitSave = async (pred, ms = 30000) => {
  const t0 = Date.now();
  let last = null;
  while (Date.now() - t0 < ms) {
    last = await savePacks().catch(() => null);
    if (last && pred(last)) return last;
    await sleep(1500);
  }
  return last;
};
const bunkerLabelOf = (bhId, bunkerId) => bunkerId.replace(`bk-${bhId}-`, "Bunker ");
const defensesText = async () => {
  const raw = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="beachhead-defenses-window"]'); return el ? el.textContent : null; })()`);
  return raw === null ? null : norm(raw);
};
const openDefenses = async () => {
  if (await defensesText()) return true;
  if (!(await tapTestId("beachhead-defenses-open"))) return false;
  await sleep(1200);
  return !!(await defensesText());
};
const cardText = async () => {
  const raw = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="turret-card"]'); return el ? el.textContent : null; })()`);
  return raw === null ? null : norm(raw);
};
const waitCard = async (pred, ms = 12000) => {
  const t0 = Date.now();
  let txt = null;
  while (Date.now() - t0 < ms) {
    txt = await cardText().catch(() => null);
    if (txt && pred(txt)) return txt;
    await sleep(700);
  }
  return txt;
};
/** Close the turret card AND VERIFY it is gone. CDP taps land on
 *  coordinates regardless of occlusion — a card left open across a
 *  step boundary lets the next step's taps act on the stale card
 *  (run 3: a fielded dismantle's aftermath ate the kit through an
 *  unverified close). A human tap cannot click through an overlay;
 *  the harness must not either. */
const closeCard = async () => {
  if (!(await cardText().catch(() => null))) return true;
  await tapTestId("turret-card-close");
  const t0 = Date.now();
  while (Date.now() - t0 < 6000) {
    if (!(await cardText().catch(() => null))) return true;
    await sleep(500);
  }
  return false;
};
let fieldedId = null;
let bunkerBId = null;

// ---------- Journey 1b — build a turret on the held bunker (kit path) ----------
await step("1.3", "emplace the Chaingun through the UI + stock 10 — the build is recorded", async () => {
  const benchPred = (txt) => /Depot:/.test(txt) && /Emplaced turrets/.test(txt);
  const opened = await openBunkerWhere((bs) => bs.find((b) => b.id === stageA.bunkerId) ?? null, benchPred);
  const panel = opened?.txt ?? (await scanFor(benchPred, 60));
  if (!panel) return fail("never reopened my held bunker's bench");
  if (!(await tapTestId("turret-emplace-chaingun"))) return fail("chaingun Emplace button absent");
  const after = await waitBench((txt) => /Chaingun Turret/.test(txt) && /Silent/.test(txt), 25000);
  if (!after) return fail("chaingun never appeared as emplaced+silent on the bench");
  if (!(await setTestIdInput("turret-stock-input", "10"))) return fail("stock amount input absent");
  await sleep(300);
  if (!(await tapTestId("turret-stock-btn"))) return fail("stock button absent");
  const fed = await waitBench((txt) => /Depot: 10 \//.test(txt) && /Chaingun Turret · Fed/.test(txt), 25000);
  if (!fed) return fail("chaingun never read Fed after stocking 10");
  const saved = await saveBunker(stageA.bunkerId);
  if (!(saved?.b.emplaced ?? []).some((k) => k.kind === "chaingun")) return fail("the save does NOT carry the emplaced chaingun — the build itself is not recorded");
  // Lift my owner ref from the real garrison (the seam seeds later
  // speak with this exact voice).
  const saves2 = await readSave();
  const st2 = activeState(saves2);
  for (const bh of st2.beachheads ?? []) {
    const mine = (bh.bunkers ?? []).find((x) => x.garrison && x.garrison.owner.colonyId !== "chorus");
    if (mine) { stageA = { ...stageA, owner: mine.garrison.owner }; break; }
  }
  if (!stageA.owner) return fail("could not lift my owner ref from the save's garrison");
  return pass("chaingun emplaced via the real button and stocked Fed; the save carries the kit record (the build IS recorded — what breaks is downstream of the record)");
});

await step("1.4", "REPRO — the wide view at the OPENING zoom shows the built turret", async () => {
  await closePanel();
  await sleep(800);
  const draws = await probeDraws();
  await shot("01-wide-default-zoom.png");
  const saved = await saveBunker(stageA.bunkerId);
  const recorded = (saved?.b.emplaced ?? []).length;
  if (draws <= 0) return fail(`ZERO turret sprites drawn at the opening zoom while the save holds ${recorded} emplaced turret(s) on this bunker — built, recorded, and invisible: the owner's exact report`);
  return pass(`${draws} turret-sprite draws at the opening zoom — the built chaingun stands on the wide view where the player lands`);
});

await step("1.5", "zoom in on the bunker — the turret under the lens (isolates the zoom gate)", async () => {
  const saved = await saveBunker(stageA.bunkerId);
  const geo = await canvasGeo();
  if (!saved || !geo) return fail("no save bunker / canvas geometry for the zoom");
  const pt = worldToScreen(geo, saved.b.x, saved.b.y);
  await wheel(page, pt.x, pt.y, -120, 16);
  await sleep(1200);
  const draws = await probeDraws();
  await shot("02-wide-zoomed.png");
  // Reset the camera for every later step: a reload re-fits the view.
  await page.send("Page.reload", {}).catch(() => {});
  await sleep(6000);
  if (!(await gotoBeachhead())) return fail("beachhead page gone after the camera reset reload");
  if (draws <= 0) return fail("no turret sprite drawn even zoomed in — the display break is deeper than the zoom gate");
  return pass(`${draws} turret-sprite draws zoomed in — the kit renders under the lens, so the opening-zoom blindness is the gate, not missing data`);
});

// ---------- Journey 2 — the pack path + the management loop ----------
await step("2.1", "(a) deploy a turret pack from the BENCH on the same bunker", async () => {
  const benchPred = (txt) => /Depot:/.test(txt) && /Emplaced turrets/.test(txt);
  const opened = await openBunkerWhere((bs) => bs.find((b) => b.id === stageA.bunkerId) ?? null, benchPred);
  const panel = opened?.txt ?? (await scanFor(benchPred, 60));
  if (!panel) return fail("never reopened my held bunker's bench for the deploy");
  const btn = await byTestId("turret-deploy-pack-chaingun");
  if (btn) {
    // (g) PLACING — the ghost moment. Arm the placement: the bench
    // must show the preview block, and the canvas must draw MORE
    // turret sprites than the un-armed baseline at the same camera —
    // the ghost of the chaingun's face standing on this bunker.
    const unarmed = await probeDraws();
    await tapTestId("turret-deploy-pack-chaingun");
    await sleep(900);
    const block = await byTestId("turret-place-block");
    if (!block) return fail("tapping Place never opened the placement preview block on the bench");
    if (!/ghosted|takes it/i.test(block.text)) return fail(`the placement block does not read the valid placement plainly: "${block.text.slice(0, 200)}"`);
    const armed = await probeDraws();
    if (!(armed > unarmed)) return fail(`no ghost drawn while placing (unarmed ${unarmed} draws, armed ${armed}) — the player cannot SEE the turret he is placing`);
    await shot("g-placing-ghost.png");
    // (g2) INVALID ground: move the selection to a Chorus bunker
    // while armed — the ghost goes there ringed red, and NO confirm
    // door exists on foreign ground.
    // Mid-map Chorus bunker (clear of the top chrome and of the
    // bottom panel, where the armed placement's own Confirm sits),
    // and the pred is the picked bunker's OWN title — a Chorus sheet
    // may legitimately show its emplaced guns, so content bans
    // misfire; the title cannot.
    let foreignB = null;
    const foreign = await openBunkerWhere(
      (bs) => {
        foreignB = bs
          .filter((b) => b.garrison && b.garrison.owner.colonyId === "chorus" && b.x > 0.2 && b.x < 0.8 && b.y > 0.25 && b.y < 0.75)
          .sort((p, q) => Math.hypot(p.x - 0.5, p.y - 0.5) - Math.hypot(q.x - 0.5, q.y - 0.5))[0]
          ?? bs.find((b) => b.garrison && b.garrison.owner.colonyId === "chorus")
          ?? null;
        return foreignB;
      },
      (txt) => !!foreignB && txt.includes(bunkerLabelOf(stageA.bhId, foreignB.id)),
    );
    if (!foreign) return fail("could not open a Chorus bunker's sheet for the invalid-placement read");
    if (await byTestId("turret-deploy-confirm")) return fail("a Deploy confirm exists on CHORUS ground — invalid placement is committable");
    await shot("g-placing-invalid.png");
    // Back to my bunker: the placement is still armed; confirm there.
    // The return leg is navigation, not product: open on the panel
    // title first, then let waitBench recover the bench if the first
    // paint lags; on failure the note carries what the panel DID say.
    await closePanel();
    const labelA = bunkerLabelOf(stageA.bhId, stageA.bunkerId);
    const back = await openBunkerWhere(
      (bs) => bs.find((b) => b.id === stageA.bunkerId) ?? null,
      (txt) => txt.includes(labelA),
    );
    if (!back) {
      const seen = await panelText().catch(() => null);
      return fail(`never returned to my bunker's panel to confirm the placement; last panel: "${(seen || "none").slice(0, 220)}"`);
    }
    const benchBack = await waitBench((txt) => /Emplaced turrets/.test(txt), 20000);
    if (!benchBack) {
      const seen = await panelText().catch(() => null);
      return fail(`returned to ${labelA} but its bench never rendered; panel: "${(seen || "none").slice(0, 220)}"`);
    }
    const confirm = await byTestId("turret-deploy-confirm");
    if (!confirm || confirm.disabled) return fail("the placement confirm is missing/disabled back on valid ground");
    await tapTestId("turret-deploy-confirm");
    const afterG = await waitSave((s) => (s.packs.fielded ?? []).some((f) => f.spotId === stageA.bunkerId && f.kind === "chaingun") && (s.packs.packs?.chaingun ?? 0) === 0, 30000);
    if (!afterG) return fail("the confirmed placement never landed in the save");
    fieldedId = afterG.packs.fielded.find((f) => f.spotId === stageA.bunkerId).id;
    await shot("a-deploy.png");
    return pass(`(g) placement seen before commit: ghost drawn on the bunker (draws ${unarmed} -> ${armed}), green read on the bench, no confirm door on Chorus ground; confirmed -> fielded ${fieldedId} (building), pack spent`);
  }
  if (!btn) {
    // REPRO fallback: the bench chair has no pack-deploy control at
    // all in this build. Seed the exact record deployPack writes so
    // the display steps below can judge the pack path on its merits.
    await seedSave((st) => {
      st.turretPacks = st.turretPacks ?? { packs: {}, building: [], fielded: [] };
      st.turretPacks.packs = {};
      st.turretPacks.fielded = [{ id: `pt-chaingun-${Date.now()}-0`, kind: "chaingun", spotId: stageA.bunkerId, chair: "bench", status: "live", readyAt: Date.now() - 1000 }];
    });
    const seeded = await savePacks();
    fieldedId = seeded?.packs.fielded?.[0]?.id ?? null;
    await shot("a-deploy.png");
    return fail(`the bench has NO pack-deploy control (turret-deploy-pack-chaingun absent) — a commander at the wide view cannot place a pack at all; fielded record seeded on the seam instead (id ${fieldedId})`);
  }
  return fail("unreachable: the bench pack control was neither present (fallback above) nor handled by the placement flow");
});

await step("2.2", "(b) the wide view at the opening zoom shows BOTH built turrets standing", async () => {
  await closePanel();
  await sleep(800);
  const draws = await probeDraws();
  await shot("b-wide-showing.png");
  if (draws <= 0) return fail("still zero turret sprites at the opening zoom with a kit turret AND a pack turret standing on the bunker");
  // One kit turret draws once per repaint; a second standing turret
  // must add its own draws. Compare against the kit-only baseline is
  // racy, so the hard gate is the ledger + canvas-tap steps below;
  // here we require draws well above zero and report the count.
  return pass(`${draws} turret-sprite draws at the opening zoom with two turrets standing on the bunker`);
});

await step("2.25", "(h) WHILE IT BUILDS — the construction state stands on the map and in the ledger", async () => {
  // The fielded chaingun is inside its 2-minute build window. On the
  // map it must read as UNDER CONSTRUCTION (frame + clipped rise +
  // progress bar all draw from the 192px turret canvases, so the
  // probe counts them); in the ledger its line must say Building
  // with the minutes left — not a bench timer, the gun itself.
  await closePanel();
  await closeCard();
  await sleep(600);
  const draws = await probeDraws();
  await shot("h-building.png");
  if (draws <= 0) return fail("nothing of the building turret draws on the wide view during its construction window");
  if (!(await openDefenses())) return fail("ledger would not open during the build window");
  const txt = await defensesText();
  if (!/Building — \d+ min left/.test(txt || "")) return fail(`the ledger does not read the build in progress: "${(txt || "").slice(0, 300)}"`);
  const closeBtn = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="beachhead-defenses-window"]'); if (!el) return null; const b = el.querySelector('button[aria-label="Close window"]'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (closeBtn) { await tap(page, closeBtn.x, closeBtn.y); await sleep(500); }
  return pass(`the building gun is on the map (${draws} draws: frame + rise + progress) and the ledger reads its construction: "${(txt.match(/Building — \d+ min left/) || [""])[0]}"`);
});

await step("2.3", "(c) the Defenses ledger answers 'what have I got built and where'", async () => {
  if (!(await openDefenses())) return fail("no Defenses ledger on the beachhead (beachhead-defenses-open / window absent) — nothing anywhere lists what I've built");
  const txt = await defensesText();
  const label = bunkerLabelOf(stageA.bhId, stageA.bunkerId);
  if (!/Chaingun/.test(txt)) return fail(`ledger does not name the chainguns: "${txt.slice(0, 300)}"`);
  if (!txt.includes(label)) return fail(`ledger does not place them at ${label}: "${txt.slice(0, 300)}"`);
  if (!/Standing|Building/.test(txt)) return fail(`ledger carries no state line: "${txt.slice(0, 300)}"`);
  await shot("c-ledger.png");
  return pass(`ledger lists the built turrets at ${label} with their states: "${txt.slice(0, 220)}"`);
});

await step("2.4", "(d) tap a ledger row -> the turret card, with Dismantle on it", async () => {
  if (!fieldedId) return fail("no fielded turret id from step 2.1");
  if (!(await openDefenses())) return fail("ledger would not open for the card step");
  if (!(await tapTestId(`defense-row-${fieldedId}`))) return fail(`ledger row defense-row-${fieldedId} absent`);
  const txt = await waitCard((c) => /Dismantle/.test(c), 12000);
  if (!txt) return fail("tapping the ledger row never opened a turret card with Dismantle");
  if (!/Chaingun/.test(txt)) return fail(`the card does not name the turret: "${txt.slice(0, 200)}"`);
  await shot("d-card.png");
  if (!(await closeCard())) return fail("the card's close door does not clear it (Exit Law)");
  return pass(`card opens off the ledger row — names the gun, its ground and its state, Dismantle aboard, close door works: "${txt.slice(0, 160)}"`);
});

await step("2.5", "(d2) tap the turret ON THE MAP -> its card opens", async () => {
  // Close the ledger so the canvas tap is the map's own.
  const closeBtn = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="beachhead-defenses-window"]'); if (!el) return null; const b = el.querySelector('button[aria-label="Close window"]'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (closeBtn) { await tap(page, closeBtn.x, closeBtn.y); await sleep(600); }
  await closePanel();
  const saved = await saveBunker(stageA.bunkerId);
  const geo = await canvasGeo();
  if (!saved || !geo) return fail("no save bunker / canvas geometry for the map tap");
  // Recompute the drawn position of ring slot 0 (the kit chaingun)
  // with the painter's own math: glyph 14px at fit zoom, pad from the
  // bunker sprite proportions, ring at 0.58 of the pad, slot angles
  // spread around PI/2. Combined ring = kit entries then fielded.
  const b = saved.b;
  const rankScale = b.size === "fortress" ? 1.3 : b.size === "bastion" ? 1.06 : 0.88;
  const padW = 14 * 1.6 * rankScale;
  const padH = padW * (244 / 300);
  const packsNow = await savePacks();
  const fieldedHere = (packsNow?.packs.fielded ?? []).filter((f) => f.spotId === b.id).length;
  const n = (b.emplaced ?? []).length + fieldedHere; // kit + fielded, from the save itself
  const a = Math.PI / 2 + (0 - (n - 1) / 2) * (Math.PI / Math.max(3, n + 1));
  const ctr = worldToScreen(geo, b.x, b.y);
  const tx = ctr.x + Math.cos(a) * padW * 0.58;
  const ty = ctr.y + Math.sin(a) * padH * 0.58;
  // AIM (run 5's lesson): the formula's pad guess can land nearer
  // the NEIGHBOUR gun — and the painter's hit test honestly picks
  // the nearest drawn gun, so a formula tap can open the fielded
  // card in good faith. Search a small cross around the computed
  // slot, closing any wrong card (verified) between tries, until
  // the KIT's own card (Standing · Fed) is the one that opens.
  let txt = null;
  const cross = [[0, 0], [12, 0], [-12, 0], [0, -12], [0, 12], [20, -10], [-20, -10], [26, 6], [-26, 6]];
  for (const [dx, dy] of cross) {
    await tap(page, tx + dx, ty + dy);
    txt = await waitCard((c) => /Chaingun/.test(c), 3500);
    if (txt && /Standing · Fed/.test(txt)) break;
    if (txt) { await closeCard(); txt = null; }
  }
  if (!txt) return fail(`no tap in the cross around slot 0 (${Math.round(tx)},${Math.round(ty)}) opened the kit turret's card`);
  if (!(await closeCard())) return fail("the map-opened card's close door does not clear it");
  return pass("the map tap lands on the drawn gun itself and its card opens — the wide view is a working surface, not a picture");
});

await step("2.6", "(e) DISMANTLE the pack turret — gone from view and ledger, pack back in inventory", async () => {
  if (!fieldedId) return fail("no fielded turret id from step 2.1");
  if (!(await closeCard())) return fail("a stale turret card would not clear before the dismantle (harness hygiene)");
  if (!(await openDefenses())) return fail("ledger would not open for the dismantle");
  if (!(await tapTestId(`defense-row-${fieldedId}`))) return fail("the fielded row is gone from the ledger before dismantling");
  const card = await waitCard((c) => /Dismantle/.test(c), 12000);
  if (!card) return fail("the fielded turret's card never opened");
  // The card must be the FIELDED gun's (Building, or bare Standing) —
  // never the kit's (Standing · Fed). Dismantling through the wrong
  // card is the run-3 failure, pinned here.
  if (/· Fed/.test(card)) return fail(`the row opened the KIT card, not the fielded one: "${card.slice(0, 160)}"`);
  if (!(await tapTestId("turret-card-dismantle"))) return fail("no Dismantle action on the card");
  const after = await waitSave((s) => (s.packs.fielded ?? []).length === 0 && (s.packs.packs?.chaingun ?? 0) === 1, 30000);
  if (!after || (after.packs.fielded ?? []).length !== 0 || (after.packs.packs?.chaingun ?? 0) !== 1) return fail("after Dismantle the save still fields the turret or the pack never came back to inventory");
  // REGRESSION PIN (run 3): the kit turret on the same bunker must
  // still be standing in the save — one dismantle, one turret.
  const bunkerAfter = await saveBunker(stageA.bunkerId);
  if (!(bunkerAfter?.b.emplaced ?? []).some((k) => k.kind === "chaingun")) return fail("the dismantle ALSO took the kit turret off the bunker — one verb ate two turrets");
  await sleep(1000);
  const txt = await defensesText();
  if (txt && txt.includes(fieldedId)) return fail("the ledger still lists the dismantled turret");
  await shot("e-after-dismantle.png");
  const draws = await probeDraws();
  if (draws <= 0) return fail("after the dismantle even the remaining kit turret vanished from the wide view");
  fieldedId = null;
  return pass(`dismantled: fielded empty in the save, the chaingun pack is back in inventory (x1), the ledger row is gone, and the wide view still draws the remaining gun (${draws} draws)`);
});

await step("2.7", "(f) REBUILD the returned pack on a DIFFERENT bunker — the line moves as ground is gained", async () => {
  // A second held bunker: the first march proved the road; this
  // garrison is seeded on the seam with the owner's real ref lifted
  // from stage A's garrison (the mid-game-goods precedent).
  const saves = await readSave();
  const st = activeState(saves);
  const bh = (st.beachheads ?? []).find((b) => b.id === stageA.bhId);
  const aPos = bh.bunkers.find((b) => b.id === stageA.bunkerId);
  const cand = bh.bunkers
    .filter((b) => b.id !== stageA.bunkerId && !b.garrison && !b.conversion && (b.size === "bastion" || b.size === "fortress"))
    .sort((p, q) => Math.hypot(p.x - aPos.x, p.y - aPos.y) - Math.hypot(q.x - aPos.x, q.y - aPos.y))[0];
  if (!cand) return fail("no second empty bastion/fortress on the strip to gain");
  bunkerBId = cand.id;
  await seedSave((s2) => {
    const bh2 = (s2.beachheads ?? []).find((b) => b.id === stageA.bhId);
    const bb = bh2.bunkers.find((b) => b.id === bunkerBId);
    bb.garrison = { owner: stageA.owner, parts: [{ type: "bulwark", tier: 1, count: 2 }], committedAt: Date.now() };
  });
  await sleep(1500);
  if (!(await gotoBeachhead())) return fail("beachhead page gone after seeding the second garrison");
  const benchPred = (txt) => /Depot:/.test(txt) && /Emplaced turrets/.test(txt);
  const opened = await openBunkerWhere((bs) => bs.find((b) => b.id === bunkerBId) ?? null, benchPred);
  const panel = opened?.txt ?? (await scanFor(benchPred, 60));
  if (!panel) return fail("the second bunker's bench never opened — the gained ground does not take the bench");
  const btn = await byTestId("turret-deploy-pack-chaingun");
  if (!btn || btn.disabled) return fail("no bench placement control for the returned pack on the new bunker");
  await tapTestId("turret-deploy-pack-chaingun");
  await sleep(900);
  const confirmB = await byTestId("turret-deploy-confirm");
  if (!confirmB || confirmB.disabled) return fail("the placement on the NEW bunker would not arm/confirm — gained ground refuses the rebuild");
  await tapTestId("turret-deploy-confirm");
  const after = await waitSave((s) => (s.packs.fielded ?? []).some((f) => f.spotId === bunkerBId && f.kind === "chaingun"), 30000);
  if (!after) return fail("the returned pack never fielded on the new bunker");
  fieldedId = after.packs.fielded.find((f) => f.spotId === bunkerBId).id;
  await closePanel();
  if (!(await openDefenses())) return fail("ledger would not open over the rebuilt line");
  const txt = await defensesText();
  const labelB = bunkerLabelOf(stageA.bhId, bunkerBId);
  if (!txt || !txt.includes(labelB)) return fail(`the ledger does not show the rebuilt turret at ${labelB}: "${(txt || "").slice(0, 260)}"`);
  await shot("f-rebuilt.png");
  return pass(`the returned pack stands on ${labelB} now — dismantle, carry, rebuild: the line moved with the ground`);
});

await step("2.7b", "(i) the moment it completes — the rebuilt gun stands READY in its skin", async () => {
  // The chaingun build is 2 minutes. Poll the ledger (re-opening the
  // window each round so the row re-reads the clock) until the
  // rebuilt gun's line flips from Building to Standing, then frame
  // the wide view: the completed gun in its skin, no frame, no bar.
  if (!bunkerBId) return fail("no rebuilt bunker from step 2.7");
  const labelB = bunkerLabelOf(stageA.bhId, bunkerBId);
  const t0 = Date.now();
  let txt = null;
  let ready = false;
  while (Date.now() - t0 < 240000) {
    txt = await defensesText().catch(() => null);
    if (txt) {
      const rowB = txt.slice(txt.indexOf(labelB), txt.indexOf(labelB) + 260);
      if (/Standing/.test(rowB) && !/Building/.test(rowB)) { ready = true; break; }
    }
    await sleep(20000);
    // Re-open the window so the ledger re-reads state.
    const closeBtn = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="beachhead-defenses-window"]'); if (!el) return null; const b = el.querySelector('button[aria-label="Close window"]'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (closeBtn) { await tap(page, closeBtn.x, closeBtn.y); await sleep(500); }
    await openDefenses().catch(() => false);
  }
  if (!ready) return fail(`the rebuilt gun never flipped to Standing in the ledger within 4 min: "${(txt || "").slice(0, 260)}"`);
  const closeBtn2 = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="beachhead-defenses-window"]'); if (!el) return null; const b = el.querySelector('button[aria-label="Close window"]'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (closeBtn2) { await tap(page, closeBtn2.x, closeBtn2.y); await sleep(500); }
  await closePanel();
  const draws = await probeDraws();
  await shot("i-ready.png");
  if (draws <= 0) return fail("the completed gun does not draw on the wide view");
  return pass(`completion lands in the open: the ledger flips to Standing at ${labelB} and the finished gun stands in its skin on the wide view (${draws} draws)`);
});

await step("2.8", "dismantle the EMPLACED kit turret too — it comes back as a pack (the flagged default)", async () => {
  if (!(await closeCard())) return fail("a stale turret card would not clear before the kit dismantle (harness hygiene)");
  if (!(await openDefenses())) return fail("ledger would not open for the kit dismantle");
  // Discover the kit row from the DOM rather than reconstructing its
  // testid from ids — the row that renders is the row that counts.
  const kitRow = await evaluate(page, `(() => { const el = document.querySelector('[data-testid^="defense-row-kit-"]'); return el ? el.getAttribute('data-testid') : null; })()`);
  if (!kitRow) {
    const lt = await defensesText().catch(() => null);
    return fail(`no ledger row for the emplaced kit turret; ledger says: "${(lt || "none").slice(0, 240)}"`);
  }
  if (!(await tapTestId(kitRow))) return fail(`the kit row ${kitRow} would not take a tap`);
  const card = await waitCard((c) => /Dismantle/.test(c), 12000);
  if (!card) return fail("the kit turret's card never opened");
  if (!(await tapTestId("turret-card-dismantle"))) return fail("no Dismantle action on the kit card");
  const after = await waitSave((s) => {
    const bhNow = (s.st.beachheads ?? []).find((b) => b.id === stageA.bhId);
    const bNow = bhNow?.bunkers.find((b) => b.id === stageA.bunkerId);
    return (bNow?.emplaced ?? []).length === 0 && (s.packs.packs?.chaingun ?? 0) === 1;
  }, 30000);
  if (!after) return fail("after dismantling the kit: the bunker still carries it in the save, or the pack never landed in inventory");
  return pass("emplaced kit dismantled through the same card: bunker clear in the save, one chaingun pack in inventory — one loop for every turret on the beachhead");
});

// ---------- Exceptions + summary ----------
await step("4.1", "zero JS exceptions across the whole run", async () => {
  return exceptions.length ? fail(`${exceptions.length} exception(s): ${exceptions.slice(0, 3).join(" | ")}`) : pass("none thrown");
});

console.log(`\n[bhbuild] exceptions: ${exceptions.length}${exceptions.length ? " — " + exceptions.slice(0, 3).join(" | ") : ""}`);
try {
  await writeFile("/home/hatch/workspace/beachbuild-results.txt", results.map((r) => `${r.status} ${r.id} ${r.name} — ${r.note}`).join("\n") + `\nexceptions: ${exceptions.length}\n`);
} catch {}
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`[bhbuild] ${results.filter((r) => r.status === "PASS").length}/${results.length} PASS, ${fails} FAIL`);
process.exit(fails ? 1 : 0);
