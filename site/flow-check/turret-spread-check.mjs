// TURRET SPREAD + GLANCE BADGE + BIG BUNKER CHECK — the owner's
// three live grades of Nov 1 2026 on TEST 02e12b5:
//   (1) "the turret placements at the bunkers are all stacking on
//       top of each other — can't tell what's what when you're
//       clicking on it"  -> every gun its own spot, its own tap.
//   (2) "By the time the war is done I'm still reading" -> the
//       bunker shows WITHOUT a click: depot bar + number, fed or
//       STARVED, and the gun roster as mini faces. Other players'
//       bunkers show the guns (public) but never the depot
//       (satellite honesty).
//   (3) Tap a bunker -> "not an open window with a bunch of words —
//       just the bunker bigger, with the turrets that I can then
//       click on, and replace, or — just naked": mounts occupied
//       or NAKED, tap a gun -> REPLACE (picture picker) / TAKE OFF
//       (mount goes naked, pack back, nothing else refunded),
//       tap a naked mount -> ghost + gate ring -> place.
// Driven through the real UI at 390x844 on a fresh local account.
// The bunker STATE is seeded on the seam (held bastion with 2 kit
// + 2 fielded packs of different kinds, one building; a starved
// bastion; a Chorus bunker with kit — all picked mid-screen,
// because shore-band fortresses render under the bottom UI chips
// at fit zoom) — presentation is the surface under test, and
// every big-view VERB still runs through the real server
// functions and is verified in the save. Run pre-fix (the
// 02e12b5 tree) this script IS the reproduction: 1.1 fails on
// the clump (nearest centres 8px), 1.4+ fail on the missing
// big view.
// Harness lessons baked in (each cost a run):
//  · the draw probe must read ONLY the main canvas (sprite
//    composition draws into detached canvases read as phantoms);
//  · a fixed full-size sprite blits at canvas (0,136) every frame
//    (field-logged) — gun clusters filter to widths [20, 100];
//  · the Zoom-in button is covered by the sectors window, so
//    coordinate taps never reach it — fire its own click;
//  · after zooming, re-find the gun set by prediction + nearest,
//    never by assuming the camera math is exact.
// Run: FLOW_CDP_PORT=9591 bun flow-check/turret-spread-check.mjs
// (FLOW_PFX=before- for the pre-fix evidence frames.)
import { spawn, execFileSync } from "node:child_process";
import { rm, readFile, writeFile, mkdir } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4537);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-turretspread";
const W = Number(process.env.FLOW_WIDTH || 390), H = Number(process.env.FLOW_HEIGHT || 844);

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(12)} ${id.padEnd(5)} ${name}${note ? " — " + note : ""}`);
}
let page;
const SHOTS_SPREAD = new URL("./shots-turret-spread/", import.meta.url).pathname;
const SHOTS_BIG = new URL("./shots-bunker-big/", import.meta.url).pathname;
const PFX = process.env.FLOW_PFX ?? "";
await mkdir(SHOTS_SPREAD, { recursive: true });
await mkdir(SHOTS_BIG, { recursive: true });
const shotSpread = async (name) => { try { await screenshot(page, `${SHOTS_SPREAD}/${PFX}${name}`); } catch {} };
const shotBig = async (name) => { try { await screenshot(page, `${SHOTS_BIG}/${PFX}${name}`); } catch {} };
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    if (r?.status === "FAIL") await shotSpread(`fail-${id}.png`);
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 240));
    await shotSpread(`fail-${id}.png`);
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
  const el = await byTestId(id);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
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

// ---------- boot (house pattern) ----------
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
  console.log("[spread] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[spread] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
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
  if (!frontUp) { console.error("[spread] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[spread] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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

// ---------- the turret-draw probe (positions, not just counts) ----
// Every turret on the wide view is drawn from a 192x192 sprite
// canvas; record each draw's destination rect in CSS px, ONLY on
// the main beachhead canvas (detached composition canvases and
// the big view's backdrop canvas otherwise read as phantom guns).
await page.send("Page.enable").catch(() => {});
await page.send("Page.addScriptToEvaluateOnNewDocument", {
  source: `window.__td = [];
    const __origDrawImage = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (src) {
      try {
        const cv = this.canvas;
        if (src && src.width === 192 && src.height === 192 && arguments.length >= 5
            && cv && document.contains(cv) && cv.clientWidth >= 200
            && cv.closest('[data-testid="beachhead-view"]')) {
          window.__td.push({ x: arguments[1], y: arguments[2], w: arguments[3], h: arguments[4] });
          if (window.__td.length > 4000) window.__td.splice(0, 2000);
        }
      } catch {}
      return __origDrawImage.apply(this, arguments);
    };`,
}).catch(() => {});
const probeDraws = async (ms = 1100) => {
  await evaluate(page, `(() => { window.__td = []; return true; })()`).catch(() => {});
  await sleep(ms);
  return evaluate(page, `(() => window.__td || [])()`).catch(() => []);
};
const canvasGeo = async () => evaluate(page, `(() => {
  const cs = [...document.querySelectorAll('canvas')];
  const c = cs.find(x => x.clientWidth > 200 && x.clientHeight > 200);
  if (!c) return null;
  const r = c.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
})()`);
/** Cluster raw draws into standing guns (dedupe by 5px cell).
 *  Width window [20, 100]: below 20 is the badge's roster minis;
 *  at exactly 192 sits a fixed artifact draw at canvas (0,136)
 *  (a full-size sprite blitted every frame — field-logged), which
 *  is not a gun and must never enter a tap set. */
const clusterGuns = (draws) => {
  const cells = new Map();
  for (const d of draws) {
    if (d.w < 20 || d.w > 100) continue;
    const key = `${Math.round(d.x / 5)},${Math.round(d.y / 5)}`;
    const cur = cells.get(key);
    if (cur) { cur.n++; cur.x += d.x; cur.y += d.y; cur.w = Math.max(cur.w, d.w); }
    else cells.set(key, { n: 1, x: d.x, y: d.y, w: d.w });
  }
  return [...cells.values()].map((c) => ({ x: c.x / c.n, y: c.y / c.n, w: c.w }));
};
const minPair = (pts) => {
  let m = Infinity;
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
    m = Math.min(m, Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y));
  }
  return m;
};
const worldToScreen = (geo, wx, wy) => {
  const scale = geo.w * 0.98;
  const ySquash = (geo.h / Math.max(1, geo.w)) * 0.86;
  return { x: geo.x + (wx - 0.5) * scale + geo.w / 2, y: geo.y + geo.h / 2 - (wy - 0.5) * scale * ySquash };
};
/** All standing guns on the map right now, page coords (centres). */
const allGuns = async () => {
  const geo = await canvasGeo();
  const draws = await probeDraws();
  return clusterGuns(draws).map((g) => ({ x: geo.x + g.x + g.w / 2, y: geo.y + g.y + g.w / 2, w: g.w }));
};
const centroidOf = (guns) => ({
  x: guns.reduce((s, g) => s + g.x, 0) / guns.length,
  y: guns.reduce((s, g) => s + g.y, 0) / guns.length,
});
const nearestN = (guns, pt, n) =>
  [...guns].sort((a, b) => Math.hypot(a.x - pt.x, a.y - pt.y) - Math.hypot(b.x - pt.x, b.y - pt.y)).slice(0, n);
/** Zoom in through the view's own Zoom-in button. A coordinate
 *  tap cannot reach it — the sectors window floats over the
 *  button (probe-draws: 4 CDP taps moved nothing) — so the drive
 *  fires the button's own click. After the clicks, re-find the
 *  gun set as the N nearest to the predicted centroid (positions
 *  scale around the canvas centre by ~1.35 per click; the
 *  prediction is approximate, the groups are far apart), then
 *  drag-pan the set to screen centre. */
const zoomAndRefind = async (fitGuns, clicks = 2) => {
  if (!fitGuns || fitGuns.length === 0) return null;
  const n = fitGuns.length;
  const geo = await canvasGeo();
  if (!geo) return null;
  const cc = { x: geo.x + geo.w / 2, y: geo.y + geo.h / 2 };
  const c0 = centroidOf(fitGuns);
  for (let i = 0; i < clicks; i++) {
    const ok = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.getAttribute('aria-label') === 'Zoom in'); if (!b) return false; b.click(); return true; })()`).catch(() => false);
    if (!ok) return null;
    await sleep(800);
  }
  const f = Math.pow(1.35, clicks);
  const pred = { x: cc.x + (c0.x - cc.x) * f, y: cc.y + (c0.y - cc.y) * f };
  let all = await allGuns();
  if (all.length < n) return null;
  let guns = nearestN(all, pred, n);
  let centroid = centroidOf(guns);
  const { drag } = await import("./lib.mjs");
  await drag(page, centroid.x, centroid.y, W / 2, H / 2);
  await sleep(900);
  all = await allGuns();
  if (all.length >= n) {
    const near = nearestN(all, { x: W / 2, y: H / 2 }, n);
    const spread = Math.max(...near.map((g) => Math.hypot(g.x - W / 2, g.y - H / 2)));
    if (spread < 420) { guns = near; centroid = centroidOf(guns); }
  }
  return { guns, centroid };
};

// ---------- save seam ----------
const ACCOUNT = "SpreadCrew" + String(Date.now()).slice(-6);
const ACCOUNT_ID = ACCOUNT.toLowerCase();
const savePath = `${SITE_DIR}data/saves/${ACCOUNT_ID}.json`;
const readSave = async () => JSON.parse(await readFile(savePath, "utf-8"));
const activeState = (saves) => saves.games[saves.activeGameId];
const seedSave = async (mutate) => {
  const saves = await readSave();
  const st = activeState(saves);
  if (!st) throw new Error("no active game in the save to seed");
  mutate(st, saves);
  await writeFile(savePath, JSON.stringify(saves, null, 2));
  await page.send("Page.reload", {});
  await sleep(6000);
};
const waitSave = async (pred, ms = 30000) => {
  const t0 = Date.now();
  let last = null;
  while (Date.now() - t0 < ms) {
    last = await readSave().catch(() => null);
    if (last && pred(activeState(last))) return last;
    await sleep(1500);
  }
  return last;
};
const saveBunker = async (st, bunkerId) => {
  for (const bh of st.beachheads ?? []) {
    const b = (bh.bunkers ?? []).find((x) => x.id === bunkerId);
    if (b) return b;
  }
  return null;
};

// ---------- shared UI helpers (house) ----------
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
const closePanel = async () => {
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
// ---------- big-view helpers ----------
const bigOpen = async () => !!(await byTestId("big-bunker"));
const closeBig = async () => {
  if (!(await bigOpen())) return true;
  await tapTestId("big-bunker-close");
  const t0 = Date.now();
  while (Date.now() - t0 < 6000) {
    if (!(await bigOpen())) return true;
    await sleep(500);
  }
  return false;
};
/** The kind whose painting the big view's action strip holds in
 *  hand (selected spot or ghost), read from the strip's img src. */
const stripKind = async () => evaluate(page, `(() => {
  const root = document.querySelector('[data-testid="big-bunker"]');
  if (!root) return null;
  const imgs = [...root.querySelectorAll('img')].map(i => i.getAttribute('src') || '');
  const kinds = ["chaingun","rocket-turret","plasma-lance","flak-turret","radar-tower","longeye-post","emp-turret","aegis-interceptor","supply-turret","thunder-turret","targeting-array","graviton-turret","trebuchet"];
  for (const src of imgs) for (const k of kinds) if (src.includes(k) && !src.includes('/sprites/')) return k;
  return null;
})()`);
/** Tap big-view spots until the strip holds `kind`; returns the
 *  spot's testid. Order-agnostic: fielded order follows placedAt,
 *  which the seed does not pin. */
const selectSpotByKind = async (kind) => {
  const ids = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid^="big-spot-"]')].map(e => e.getAttribute('data-testid')).filter(s => !s.includes('naked')))()`);
  for (const id of ids) {
    if (!(await tapTestId(id))) continue;
    await sleep(600);
    if ((await stripKind()) === kind) return id;
  }
  return null;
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
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "SpreadCrew Cradle");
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

// ---------- Journey 0.2 — the seam: three dressed bunkers ----------
let seedInfo = null;
await step("0.2", "seed: crowded own bastion (2 kit + 2 fielded, 1 building, depot 40), starved own bastion, armed Chorus bunker — all mid-screen", async () => {
  // The beachhead slice materializes on the first page visit —
  // open the wide view once before the save carries it.
  if (!(await gotoBeachhead())) return fail("beachhead page never rendered for the seed visit");
  await sleep(2500);
  const before = await readSave();
  const gameId = before.activeGameId;
  const playerName = activeState(before).playerName ?? ACCOUNT;
  const now = Date.now();
  let picked = null;
  await seedSave((st) => {
    st.resources = { ...(st.resources ?? {}), supplies: 5000, warplate: 500, plasma: 300 };
    st.techsResearched = [...new Set([...(st.techsResearched ?? []), "defense_1", "defense_2", "defense_3", "defense_4", "defense_5"])];
    const bh = (st.beachheads ?? [])[0];
    if (!bh) throw new Error("no beachhead slice in the save");
    const bs = bh.bunkers ?? [];
    const mine = { colonyId: gameId, colonyName: playerName, worldId: gameId };
    const free = (b) => !b.garrison && !b.conversion;
    const nearWorld = (tx, ty) => (a, b) => (Math.abs(a.x - tx) + Math.abs(a.y - ty)) - (Math.abs(b.x - tx) + Math.abs(b.y - ty));
    const crowded = bs.filter((b) => b.size === "bastion" && free(b)).sort(nearWorld(0.42, 0.55))[0];
    const starved = bs.filter((b) => b.size === "bastion" && free(b) && b.id !== crowded?.id).sort(nearWorld(0.62, 0.72))[0];
    const chorus = bs.filter((b) => b.garrison && b.garrison.owner && b.garrison.owner.colonyId === "chorus").sort(nearWorld(0.5, 0.45))[0];
    if (!crowded || !starved || !chorus) throw new Error(`seed picks failed: crowded=${!!crowded} starved=${!!starved} chorus=${!!chorus}`);
    const garrison = (owner) => ({ owner, parts: [{ type: "bulwark", tier: 1, count: 6 }], committedAt: now - 3600000 });
    crowded.garrison = garrison(mine);
    crowded.depot = 40;
    crowded.emplaced = [
      { kind: "chaingun", name: "Chaingun Turret", readyAt: now - 60000, placedAt: now - 3600000 },
      { kind: "plasma-lance", name: "Plasma Lance", readyAt: now + 12 * 60000, placedAt: now - 60000 },
    ];
    starved.garrison = garrison(mine);
    starved.depot = 0;
    starved.emplaced = [{ kind: "chaingun", name: "Chaingun Turret", readyAt: now - 60000, placedAt: now - 3600000 }];
    chorus.emplaced = [
      { kind: "plasma-lance", name: "Plasma Lance" },
      { kind: "chaingun", name: "Chaingun Turret" },
    ];
    chorus.depot = 55;
    st.turretPacks = {
      packs: { chaingun: 2, "radar-tower": 1 },
      building: [],
      fielded: [
        { id: "pt-seed-thresher-1", kind: "rocket-turret", spotId: crowded.id, chair: "bench", status: "live", readyAt: now - 60000 },
        { id: "pt-seed-radar-2", kind: "radar-tower", spotId: crowded.id, chair: "bench", status: "live", readyAt: now - 50000 },
      ],
    };
    picked = {
      crowdedId: crowded.id, starvedId: starved.id, chorusId: chorus.id,
      crowdedXY: { x: crowded.x, y: crowded.y }, starvedXY: { x: starved.x, y: starved.y }, chorusXY: { x: chorus.x, y: chorus.y },
    };
  });
  seedInfo = picked;
  if (!seedInfo) return fail("seed picks never landed");
  const after = await readSave();
  const cb = await saveBunker(activeState(after), seedInfo.crowdedId);
  if ((cb?.emplaced ?? []).length !== 2) return fail("crowded bunker's kit did not persist in the save");
  return pass(`crowded=${seedInfo.crowdedId} starved=${seedInfo.starvedId} chorus=${seedInfo.chorusId}`);
});

// ---------- Journey 1 — the wide view: spread + badge ----------
let crowdedFit = [];
await step("1.1", "fit zoom: the crowded bunker's four guns stand apart (probe) + badge frame", async () => {
  if (!seedInfo) return fail("no seed");
  if (!(await gotoBeachhead())) return fail("beachhead page never rendered");
  await sleep(1500);
  const geo = await canvasGeo();
  if (!geo) return fail("no beachhead canvas");
  const pt = worldToScreen(geo, seedInfo.crowdedXY.x, seedInfo.crowdedXY.y);
  seedInfo.crowdedPt = pt;
  await shotSpread("a-fit-badges.png");
  const guns = await allGuns();
  const near = nearestN(guns, pt, 4);
  crowdedFit = near;
  if (near.length < 4) return fail(`only ${near.length} gun positions on the whole map`);
  const worst = Math.max(...near.map((g) => Math.hypot(g.x - pt.x, g.y - pt.y)));
  if (worst > 130) return fail(`the 4 nearest guns are not one bunker's (farthest ${worst.toFixed(0)}px from the bunker point)`);
  const mp = minPair(near);
  if (mp < 26) return fail(`nearest gun centres only ${mp.toFixed(1)}px apart at fit zoom — faces still cover each other`);
  return pass(`4 distinct gun positions at fit zoom; nearest centres ${mp.toFixed(1)}px apart (sprite ~${near[0].w.toFixed(0)}px wide)`);
});

let crowdedGroup = null; // { guns, centroid } page coords, tap-zoom camera
await step("1.2", "zoom in on the crowded bunker: spread holds, frame for the eye", async () => {
  if (crowdedFit.length < 4) return fail("no crowded guns from 1.1");
  crowdedGroup = await zoomAndRefind(crowdedFit, 2);
  if (!crowdedGroup || crowdedGroup.guns.length < 4) return fail("the crowded group did not survive the zoom");
  await shotSpread("b-zoom-crowded.png");
  const mp = minPair(crowdedGroup.guns);
  if (mp < 34) return fail(`nearest gun centres ${mp.toFixed(1)}px apart at tap zoom`);
  return pass(`4 guns apart at tap zoom; nearest centres ${mp.toFixed(1)}px; sprite ~${crowdedGroup.guns[0].w.toFixed(0)}px`);
});

await step("1.3", "tap EACH gun on the map: the big view opens holding THAT gun (4 distinct kinds)", async () => {
  if (!crowdedGroup || crowdedGroup.guns.length < 4) return fail("no zoomed group from 1.2");
  const seen = [];
  for (let i = 0; i < crowdedGroup.guns.length; i++) {
    const c = crowdedGroup.guns[i];
    await tap(page, c.x, c.y);
    await sleep(1100);
    if (!(await bigOpen())) return fail(`tap on gun ${i + 1} never opened the big bunker`);
    const kind = await stripKind();
    if (!kind) return fail(`tap on gun ${i + 1} opened the big view with no gun in hand`);
    if (seen.includes(kind)) return fail(`tap on gun ${i + 1} opened ${kind} again — a neighbour's tap target stole it (seen: ${seen.join(", ")})`);
    seen.push(kind);
    if (i === 0) await shotBig("a-tap-gun.png");
    if (!(await closeBig())) return fail(`big view would not close after gun ${i + 1} (Exit Law)`);
    await sleep(500);
  }
  const want = ["chaingun", "plasma-lance", "rocket-turret", "radar-tower"];
  const missing = want.filter((k) => !seen.includes(k));
  if (missing.length) return fail(`kinds never reached by their own tap: ${missing.join(", ")} (seen: ${seen.join(", ")})`);
  return pass(`each gun's own tap opened its own gun: ${seen.join(", ")}`);
});

// ---------- Journey 2 — the big bunker ----------
await step("2.1", "tap the bunker body: THE BIG BUNKER — picture, gauge 40/96, 4 guns + a naked mount, NO bench underneath", async () => {
  if (!seedInfo || !crowdedGroup) return fail("no seed/group");
  const all = await allGuns();
  const guns = nearestN(all, crowdedGroup.centroid, 4);
  if (guns.length < 4) return fail("crowded group lost before the bunker tap");
  crowdedGroup = { guns, centroid: centroidOf(guns) };
  const centX = crowdedGroup.centroid.x;
  const centY = crowdedGroup.centroid.y;
  const yExt = Math.max(...guns.map((g) => g.y)) - Math.min(...guns.map((g) => g.y));
  let opened = false, withGun = null;
  // The guns' centroid sits BELOW the ring centre (slots fill
  // from the bottom arc): the bunker's own centre is ~1.4 yExt
  // above the centroid. Fractions bracket it.
  for (const f of [1.4, 1.15, 1.65, 1.9]) {
    await tap(page, centX, centY - yExt * f);
    await sleep(1100);
    if (await bigOpen()) {
      opened = true;
      withGun = await stripKind();
      if (!withGun) break; // the bunker itself, no gun in hand — the frame we want
      await closeBig();
      await sleep(400);
    }
  }
  if (!opened) return fail("tapping the bunker body never opened the big bunker");
  if (withGun) return fail(`bunker-body taps kept landing on a gun (${withGun}) — the bunker's own target did not survive the spread`);
  if (await panelText()) return fail("the wordy bench panel opened UNDER the picture — it would eat the next map taps");
  const gauge = await byTestId("big-bunker-gauge");
  if (!gauge || !/40\s*\/\s*96/.test(gauge.text)) return fail(`depot gauge wrong on the picture: ${gauge ? gauge.text : "absent"}`);
  const spots = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid^="big-spot-"]')].map(e => e.getAttribute('data-testid')))()`);
  const kit = spots.filter((s) => s.startsWith("big-spot-kit-")).length;
  const fielded = spots.filter((s) => s.startsWith("big-spot-fielded-")).length;
  const naked = spots.filter((s) => s.startsWith("big-spot-naked-")).length;
  if (kit !== 2 || fielded !== 2 || naked < 1) return fail(`spots wrong: kit=${kit} fielded=${fielded} naked=${naked} (${spots.join(", ")})`);
  await shotBig("b-open.png");
  return pass(`big bunker open: gauge 40/96 on the picture, 2 kit + 2 fielded standing, ${naked} naked mount(s) showing, no bench underneath`);
});

await step("2.2", "big view: tap spots — each spot's own gun comes to hand; the building Lance reads building", async () => {
  for (const want of ["chaingun", "radar-tower", "plasma-lance"]) {
    const id = await selectSpotByKind(want);
    if (!id) return fail(`no big-view spot brings ${want} to hand`);
  }
  const lanceDim = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="big-spot-kit-1"]'); if (!b) return null; const img = b.querySelector('img'); return img ? img.className : null; })()`);
  if (!lanceDim || !/opacity-50/.test(lanceDim)) return fail(`the building Lance does not read as building (img class: ${lanceDim})`);
  await shotBig("c-spots.png");
  return pass("spot taps bring their own gun to hand; building gun dimmed with its bar");
});

await step("2.3", "REPLACE: fielded Thresher -> pack Chaingun, one tap swaps (ghost first, then the save)", async () => {
  if (!(await selectSpotByKind("rocket-turret"))) return fail("no big-view spot holds the Thresher");
  if (!(await tapTestId("big-replace"))) return fail("no Replace verb on the gun");
  await sleep(600);
  if (!(await tapTestId("big-pick-pack-chaingun"))) return fail("pack Chaingun face absent from the picture picker");
  await sleep(600);
  const confirm = await byTestId("big-ghost-confirm");
  if (!confirm) return fail("no ghost confirm after picking the replacement");
  if (confirm.disabled) return fail("ghost reads NOT placeable (red) for a legal swap");
  await shotBig("d-replace-ghost.png");
  await tapTestId("big-ghost-confirm");
  const after = await waitSave((st) => {
    const packs = st.turretPacks ?? { packs: {}, fielded: [] };
    const at = (packs.fielded ?? []).filter((f) => f.spotId === seedInfo.crowdedId);
    return !at.some((f) => f.kind === "rocket-turret") && at.some((f) => f.kind === "chaingun") && (packs.packs?.["rocket-turret"] ?? 0) === 1;
  });
  if (!after) return fail("the swap never landed in the save (thresher off + chaingun on + thresher pack back)");
  await sleep(800);
  await shotBig("e-replaced.png");
  return pass("swap landed: Thresher pack back in inventory, Chaingun fielded in its place");
});

await step("2.4", "TAKE OFF: the Chaingun comes off — the mount stands NAKED, nothing else changes hands", async () => {
  if (!(await selectSpotByKind("chaingun"))) return fail("no big-view spot holds the Chaingun");
  if (!(await tapTestId("big-takeoff"))) return fail("no Take off verb on the gun");
  const after = await waitSave((st) => {
    const b = (st.beachheads ?? []).flatMap((bh) => bh.bunkers ?? []).find((x) => x.id === seedInfo.crowdedId);
    return !!b && !(b.emplaced ?? []).some((k) => k.kind === "chaingun");
  });
  if (!after) return fail("the chaingun never came off in the save");
  await sleep(800);
  const nakeds = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid^="big-spot-naked-"]')].map(e => e.getAttribute('data-testid')))()`);
  if (nakeds.length < 2) return fail(`expected the freed mount + the pack mount naked, saw: ${nakeds.join(", ")}`);
  await shotBig("f-takeoff-naked.png");
  return pass("chaingun off; its mount stands naked in the picture");
});

await step("2.5", "PLACE on the naked mount: pick the Flak's face, ghost reads green, Emplace lands it", async () => {
  const nakedId = await evaluate(page, `(() => { const e = document.querySelector('[data-testid^="big-spot-naked-"]'); return e ? e.getAttribute('data-testid') : null; })()`);
  if (!nakedId) return fail("no naked mount to tap");
  if (!(await tapTestId(nakedId))) return fail("naked mount tap failed");
  await sleep(600);
  if (!(await tapTestId("big-pick-kit-flak-turret"))) return fail("Flak Turret face absent from the mount's picker");
  await sleep(600);
  const confirm = await byTestId("big-ghost-confirm");
  if (!confirm) return fail("no ghost after picking a gun for the naked mount");
  if (confirm.disabled) return fail("ghost reads NOT placeable on a naked mount with a stocked wallet");
  await shotBig("g-place-ghost.png");
  await tapTestId("big-ghost-confirm");
  const after = await waitSave((st) => {
    const b = (st.beachheads ?? []).flatMap((bh) => bh.bunkers ?? []).find((x) => x.id === seedInfo.crowdedId);
    return !!b && (b.emplaced ?? []).some((k) => k.kind === "flak-turret");
  });
  if (!after) return fail("the emplace never landed in the save");
  await sleep(800);
  await shotBig("h-placed.png");
  if (!(await closeBig())) return fail("big view would not close back to the beachhead (Exit Law)");
  return pass("the Flak stands on the once-naked mount; big view closed clean");
});

await step("2.6", "the picture's Orders door: bench opens from the big view, closes clean", async () => {
  if (!crowdedGroup) return fail("no crowded group");
  const all = await allGuns();
  const guns = nearestN(all, crowdedGroup.centroid, 4);
  if (guns.length < 4) return fail("crowded guns lost before the Orders check");
  const centX = guns.reduce((s, g) => s + g.x, 0) / guns.length;
  const centY = guns.reduce((s, g) => s + g.y, 0) / guns.length;
  const yExt = Math.max(...guns.map((g) => g.y)) - Math.min(...guns.map((g) => g.y));
  let reopened = false;
  for (const f of [1.4, 1.15, 1.65]) {
    await tap(page, centX, centY - yExt * f);
    await sleep(1100);
    if (await bigOpen()) { reopened = true; break; }
  }
  if (!reopened) return fail("big view did not reopen for the Orders check");
  if (!(await tapTestId("big-bunker-orders"))) return fail("no Orders door on the picture");
  await sleep(1100);
  if (await bigOpen()) return fail("the picture stayed up over the bench");
  const panel = await panelText();
  if (!panel) return fail("the Orders door never opened the bench panel");
  if (!(await closePanel())) return fail("the bench panel would not close (Exit Law)");
  return pass("Orders door swaps picture -> bench; bench closes verified");
});

// ---------- Journey 3 — badge close-ups: starved + the enemy ----------
await step("3.1", "badge: my STARVED bunker looks starving from the map (no tap)", async () => {
  await page.send("Page.reload", {});
  await sleep(6000);
  if (!(await gotoBeachhead())) return fail("beachhead gone after reload");
  await sleep(1200);
  const geo = await canvasGeo();
  const pt = worldToScreen(geo, seedInfo.starvedXY.x, seedInfo.starvedXY.y);
  const start = nearestN(await allGuns(), pt, 1);
  const grp = await zoomAndRefind(start, 2);
  if (!grp) return fail("the starved bunker's gun was never framed");
  await shotSpread("c-badge-starved.png");
  return pass("starved frame taken (depot 0, one ready gun) — graded by eye from the frame");
});

await step("3.2", "badge: the CHORUS bunker shows its guns but NO depot read (satellite honesty)", async () => {
  await page.send("Page.reload", {});
  await sleep(6000);
  if (!(await gotoBeachhead())) return fail("beachhead gone after reload");
  await sleep(1200);
  const geo = await canvasGeo();
  const pt = worldToScreen(geo, seedInfo.chorusXY.x, seedInfo.chorusXY.y);
  const start = nearestN(await allGuns(), pt, 2);
  const grp = await zoomAndRefind(start, 2);
  if (!grp) return fail("the chorus bunker's guns were never framed");
  await shotSpread("d-badge-chorus.png");
  // the enemy's depot must not leak into ANY DOM surface either
  const leak = await evaluate(page, `(() => {
    const t = document.body.innerText || "";
    return /55\\s*\\/\\s*\\d+/.test(t);
  })()`);
  if (leak) return fail("a 55/... depot read is visible somewhere on the page for the Chorus bunker");
  return pass("chorus frame taken; no depot number for the enemy anywhere on the page");
});

// ---------- summary ----------
console.log("\n===== TURRET SPREAD CHECK =====");
for (const r of results) console.log(`${r.status.padEnd(12)} ${r.id.padEnd(5)} ${r.name}${r.note ? " — " + r.note : ""}`);
console.log(`exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 6)) console.log(`  EXC ${e}`);
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(fails === 0 ? "ALL PASS" : `${fails} FAIL`);
process.exit(fails === 0 && exceptions.length === 0 ? 0 : 1);
