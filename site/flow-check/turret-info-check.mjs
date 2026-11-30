// TURRET INFO CARD CHECK — the owner's ask of Nov 2 2026, from
// his Bunker 0 frame: "can we bring up the description when we
// click on these so we know what we're looking at — whether
// they're artillery versus line of sight versus the range, what
// they need to use at their optimum — just brought up right
// there, click on things, nice little info."
// Driven through the real UI at 390x844 on a fresh local account:
// a held bastion carries a Trebuchet + Double Chaingun + EMP as
// kit and a Thresher as a fielded pack. For each gun: select it
// in the big bunker, tap INFO, and the card must show the class,
// range, rate, damage/feed lines — every value cross-checked in
// this same run against turretInfo() derived from the living
// TURRETS constants (no second table, in the drive either). The
// card must close by its ✕ AND by a tap outside it, and REPLACE /
// TAKE OFF must still stand afterwards.
// Run: FLOW_CDP_PORT=9597 FLOW_PORT=4541 bun flow-check/turret-info-check.mjs
import { spawn, execFileSync } from "node:child_process";
import { rm, readFile, writeFile, mkdir } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep, wheel } from "./lib.mjs";

const { turretInfo } = await import("../src/game/war/turret-info.ts");
const { TURRETS } = await import("../src/game/war/beachheads.ts");
const { rangeRadiiWu } = await import("../src/game/war/beachhead-tactical.ts");

const SITE_DIR = new URL("..", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT || 4541);
const LOCAL_BASE = `http://127.0.0.1:${PORT}`;
const WORLD_HOST = process.env.FLOW_WORLD_HOST || "the-unbound-draconians.vercel.app";
const BASE = `https://${WORLD_HOST}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "The Draconian test world — raid target practice. Only Draconian colonies may be founded here.", DEBUG_WORLD: "true" };
const PROFILE = process.env.FLOW_PROFILE || "/home/hatch/workspace/.flow-profile-turretinfo";
const W = 390, H = 844;

const results = [];
const exceptions = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(12)} ${id.padEnd(5)} ${name}${note ? " — " + note : ""}`);
}
let page;
const SHOTS = new URL("./shots-turret-info/", import.meta.url).pathname;
await mkdir(SHOTS, { recursive: true });
const shot = async (name) => { try { await screenshot(page, `${SHOTS}/${name}`); } catch {} };
async function step(id, name, fn) {
  try {
    const r = await fn();
    record(id, name, r?.status || "PASS", r?.note || "");
    if (r?.status === "FAIL") await shot(`fail-${id}.png`);
    return r?.value;
  } catch (err) {
    record(id, name, "FAIL", String(err.message || err).slice(0, 240));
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
    text: (el.textContent || '').trim().slice(0, 400), disabled: !!el.disabled };
})()`);
const tapTestId = async (id) => {
  // House pattern: scroll the target to centre BEFORE measuring —
  // a testid below the fold otherwise taps empty viewport.
  const el = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (!el) return false;
  await tap(page, el.x, el.y);
  return true;
};
const infoText = async () => {
  const raw = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="turret-info-card"]'); return el ? el.textContent : null; })()`);
  return raw === null ? null : norm(raw);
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
try { execFileSync("fuser", ["-k", `${PORT}/tcp`, `${process.env.FLOW_CDP_PORT || 9597}/tcp`], { stdio: "ignore" }); } catch {}
await sleep(1000);
if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[info] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}
const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try { const r = await fetch(`${LOCAL_BASE}/play`); up = r.status < 500; } catch { await sleep(1000); }
}
if (!up) { console.error("[info] dist server never came up"); serverProc.kill("SIGKILL"); process.exit(2); }
const tlsProc = spawn("node", ["flow-check/tls-front.mjs"],
  { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FLOW_WORLD_HOST: WORLD_HOST, FLOW_PORT: String(PORT) } });
tlsProc.stderr.on("data", (d) => process.stderr.write(d));
{
  const { connect } = await import("node:net");
  let frontUp = false;
  for (let i = 0; i < 30 && !frontUp; i++) {
    frontUp = await new Promise((resolve) => {
      const s = connect(443, process.env.FLOW_TLS_BIND || "127.0.0.1");
      s.once("connect", () => { s.destroy(); resolve(true); });
      s.once("error", () => resolve(false));
    });
    if (!frontUp) await sleep(500);
  }
  if (!frontUp) { console.error("[info] TLS front never came up"); tlsProc.kill("SIGKILL"); serverProc.kill("SIGKILL"); process.exit(2); }
}
let shellHealth = null;
try { shellHealth = await (await fetch(`${LOCAL_BASE}/api/health`)).json(); } catch {}
console.log(`[info] shell /api/health: ${shellHealth ? JSON.stringify(shellHealth).slice(0, 200) : "UNREACHABLE"}`);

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

// ---------- the turret-draw probe (house pattern) ----------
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
const worldToScreen = (geo, wx, wy) => {
  const scale = geo.w * 0.98;
  const ySquash = (geo.h / Math.max(1, geo.w)) * 0.86;
  return { x: geo.x + (wx - 0.5) * scale + geo.w / 2, y: geo.y + geo.h / 2 - (wy - 0.5) * scale * ySquash };
};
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
const ACCOUNT = "InfoCrew" + String(Date.now()).slice(-6);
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
// The beachhead slice is seeded lazily by the server and persisted
// on its own clock — poll the save until it lands (house pattern).
const waitSave = async (pred, ms = 45000) => {
  const t0 = Date.now();
  let last = null;
  while (Date.now() - t0 < ms) {
    last = await readSave().catch(() => null);
    if (last && pred(activeState(last))) return last;
    await sleep(1500);
  }
  return last;
};

// ---------- the canvas probe (the painter's own numbers) ----------
const probeCall = (method, ...args) => evaluate(page, `(() => {
  const c = document.querySelector('[data-testid="beachhead-view"] canvas');
  if (!c || !c.__bhProbe) return null;
  const f = c.__bhProbe[${JSON.stringify(method)}];
  return typeof f === "function" ? f(${args.map((a) => JSON.stringify(a)).join(",")}) : null;
})()`).catch(() => null);
const drawnRings = async () => (await probeCall("rings")) ?? [];
const ringOf = (rings, kind) => rings.find((r) => r.kind === kind);
/** Tap the painter's own hit point for the bastion's gun of a kind. */
const tapGun = async (kind) => {
  const geo = await canvasGeo();
  if (!geo || !seedInfo) return false;
  const pt = await probeCall("gunAt", seedInfo.crowdedId, kind);
  if (!pt) return false;
  await tap(page, geo.x + pt[0], geo.y + pt[1]);
  return true;
};
/** Pan the bastion to the frame's centre with drags that START at
 *  the centre (open canvas) — a drag that starts on the bastion
 *  itself can start under the minimap overlay and move nothing. */
const panBunkerToCenter = async () => {
  const { drag } = await import("./lib.mjs");
  for (let i = 0; i < 3; i++) {
    const geo = await canvasGeo();
    if (!geo || !seedInfo) return false;
    const bp = await probeCall("bunkerScreen", seedInfo.crowdedId);
    if (!bp) return false;
    const dx = geo.w / 2 - bp[0], dy = geo.h / 2 - bp[1];
    if (Math.abs(dx) < 24 && Math.abs(dy) < 24) return true;
    await drag(page, geo.x + geo.w / 2, geo.y + geo.h / 2, geo.x + geo.w / 2 + dx, geo.y + geo.h / 2 + dy);
    await sleep(600);
  }
  return true;
};
/** Wheel-steer the camera to a zoom ratio, probe-verified, keeping
 *  the bastion near the frame's centre while it grows. */
const zoomToRatio = async (target) => {
  for (let round = 0; round < 16; round++) {
    const cam = await probeCall("cam");
    if (!cam) return false;
    if (cam.zoomRatio >= target) return true;
    const geo = await canvasGeo();
    if (!geo || !seedInfo) return false;
    const bp = await probeCall("bunkerScreen", seedInfo.crowdedId);
    if (!bp) return false;
    if (Math.abs(bp[0] - geo.w / 2) > geo.w * 0.22 || Math.abs(bp[1] - geo.h / 2) > geo.h * 0.22) {
      await panBunkerToCenter();
      continue;
    }
    await wheel(page, geo.x + bp[0], geo.y + bp[1], -600, 1);
    await sleep(300);
  }
  const cam = await probeCall("cam");
  return !!cam && cam.zoomRatio >= target * 0.92;
};
const zoomOutTo = async (target) => {
  for (let round = 0; round < 16; round++) {
    const cam = await probeCall("cam");
    if (!cam) return false;
    if (cam.zoomRatio <= target) return true;
    const geo = await canvasGeo();
    if (!geo) return false;
    await wheel(page, geo.x + geo.w / 2, geo.y + geo.h / 2, 600, 1);
    await sleep(300);
  }
  const cam = await probeCall("cam");
  return !!cam && cam.zoomRatio <= target * 1.1;
};

// ---------- shared UI helpers (house) ----------
/** Vaskar's appointment float rides ABOVE the bunker surfaces
 *  (runs 12–13's blocker: it covered REPLACE / TAKE OFF / INFO and
 *  the Defenses button, eating every tap aimed at them). Dismiss
 *  it by its own Later ✕ wherever a surface is about to be used. */
const dismissAdjutant = async () => {
  const up = await byTestId("adjutant-appointment-float").catch(() => null);
  if (!up) return;
  if (await tapTestId("adjutant-appoint-later-x")) { await sleep(700); return; }
  await tapTestId("adjutant-appoint-later");
  await sleep(700);
};

const dismissCard = async () => {
  await dismissAdjutant();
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
// The door's first fight can present while the drive works (it
// found us after the seed reload in run 7): the battle scene has
// no main nav, so leave it first — result exit if the fight is
// done, the scene close if it is still running — then dismiss
// whatever story card the exit raises.
const exitBattle = async () => {
  const got = await findBtn("Got it", true).catch(() => null);
  if (got) { await tap(page, got.x, got.y); await sleep(600); }
  if (await byTestId("battle-result-exit")) { await tapTestId("battle-result-exit"); await sleep(2000); return true; }
  if (await byTestId("battle-scene-close")) { await tapTestId("battle-scene-close"); await sleep(2000); return true; }
  const skip = await findBtn(/Skip/i).catch(() => null);
  if (skip) { await tap(page, skip.x, skip.y); await sleep(1500); return true; }
  return false;
};
const gotoBeachhead = async () => {
  for (let i = 0; i < 10; i++) {
    await dismissCard();
    await exitBattle();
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
/** Select the big-view spot whose aria-label is the gun's living
 *  name (the spot buttons carry it) — and prove the selection took
 *  (the white ring) before returning. Painting-URL sniffing was
 *  run 8's dead end; the label is the contract. */
const selectSpotByKind = async (kind) => {
  const want = TURRETS[kind].name;
  const id = await evaluate(page, `(() => {
    const els = [...document.querySelectorAll('[data-testid^="big-spot-"]')].filter(e => !(e.getAttribute('data-testid') || '').includes('naked'));
    const el = els.find(e => (e.getAttribute('aria-label') || '') === ${JSON.stringify(want)});
    return el ? el.getAttribute('data-testid') : null;
  })()`);
  if (!id) return null;
  if (!(await tapTestId(id))) return null;
  await sleep(600);
  const sel = await evaluate(page, `(() => { const e = document.querySelector('[data-testid="${id}"]'); return !!e && (e.className || '').includes('ring-white'); })()`);
  return sel ? id : null;
};
/** Open the card for `kind` by `via` (big-info | big-info-chip)
 *  and verify EVERY row value turretInfo derives from the living
 *  constants appears on the card — the drive-side data-law check. */
const checkCard = async (kind, via) => {
  if (!(await selectSpotByKind(kind))) return fail(`no big-view spot brings ${kind} to hand`);
  await dismissAdjutant(); // Vaskar's float eats this tap if it rides in
  if (!(await tapTestId(via))) return fail(`no ${via} verb on the selected ${kind}`);
  await sleep(700);
  const text = await infoText();
  if (!text) return fail(`the info card never opened for ${kind}`);
  const info = turretInfo(kind);
  const missing = [];
  if (!text.includes(norm(TURRETS[kind].name))) missing.push(`name "${TURRETS[kind].name}"`);
  if (!text.includes(info.classLabel)) missing.push(`class "${info.classLabel}"`);
  if (!text.includes(norm(info.blurb))) missing.push("blurb");
  if (!text.includes(norm(info.optimum))) missing.push("optimum");
  for (const r of info.rows) {
    if (!text.includes(norm(r.value))) missing.push(`${r.label} "${r.value}"`);
  }
  if (missing.length) return fail(`${kind} card is missing: ${missing.join("; ")} — card read: ${text.slice(0, 300)}`);
  return pass(`${kind}: name, ${info.classLabel}, and all ${info.rows.length} derived rows on the card`);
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
      await setInput(`[...document.querySelectorAll('input')].find(i => i.type === 'text')`, "InfoCrew Cradle");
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

// ---------- Journey 0.15 — one REAL muster order (the persistence trigger) ----------
// getState advances in memory (ensureBeachheads seeds the slice)
// but a plain read never writes the file — the slice reaches disk
// only when a real mutation saves the colony. One muster order
// through the real Barracks UI is that mutation (the seed-shot
// precedent); without it the seam below reads a save with no
// beachheads in it, however long it polls.
await step("0.15", "Barracks: one real muster order — the mutation that persists the beachhead slice", async () => {
  let troopsUp = false;
  for (let i = 0; i < 10 && !troopsUp; i++) {
    await dismissCard();
    await tapNav("nav-troops");
    await sleep(2000);
    troopsUp = !!(await byTestId("troops-tab"));
  }
  if (!troopsUp) return fail("troops-tab absent on the Barracks page");
  let started = false;
  for (let attempt = 0; attempt < 2 && !started; attempt++) {
    await dismissCard();
    const ok = await setInput(`document.querySelector('#muster-count-bulwark')`, "2");
    if (!ok) return fail("no muster-count input for bulwark");
    await sleep(250);
    if (!(await tapTestId("muster-bulwark"))) return fail("no muster button for bulwark");
    await sleep(1500);
    started = await evaluate(page, `(() => { const b = document.querySelector('[data-testid="muster-bulwark"]'); return !!b && /Training/.test(b.textContent || ''); })()`).catch(() => false);
  }
  if (!started) return fail("the bulwark muster never showed Training after 2 attempts");
  const landed = await waitSave((st) => (st?.beachheads ?? []).length > 0, 20000);
  if (!landed) return fail("the muster saved, but the beachhead slice still is not in the file");
  return pass("muster order placed through the real UI; the save now carries the beachhead slice");
});

// ---------- Journey 0.2 — the seam: one dressed bastion ----------
let seedInfo = null;
await step("0.2", "seed: held bastion — Trebuchet + Double Chaingun + EMP as kit, Thresher fielded", async () => {
  if (!(await gotoBeachhead())) return fail("beachhead page never rendered for the seed visit");
  const landed = await waitSave((st) => (st?.beachheads ?? []).length > 0);
  if (!landed || !(activeState(landed).beachheads ?? []).length) {
    return fail("the beachhead slice never persisted to the save (waited 45s)");
  }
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
    // A FORTRESS (3 mounts) takes the 3-gun kit legally; a bastion
    // (2 mounts) is the fallback — never seed an impossible stand.
    // SCREEN TRUTH (runs 8–10's lesson): the pick must also stand
    // in the map's open ground at fit zoom — bk-bh-1-3 kept winning
    // the sort and its guns live under the MINIMAP overlay, where
    // no tap ever reaches the canvas. Fit-frame maths for the
    // harness's 390x844 stage (canvas ~390x788, scale 0.98W):
    const fitXY = (b) => ({
      x: (b.x - 0.5) * 382 + 195,
      y: 394 - (b.y - 0.5) * 382 * ((788 / 390) * 0.86),
    });
    const inOpen = (b) => {
      const p = fitXY(b);
      return p.x > 70 && p.x < 385 && p.y > 110 && p.y < 590 && !(p.x < 320 && p.y > 560);
    };
    const crowded = bs.filter((b) => b.size === "fortress" && free(b) && inOpen(b)).sort(nearWorld(0.5, 0.5))[0]
      ?? bs.filter((b) => b.size === "bastion" && free(b) && inOpen(b)).sort(nearWorld(0.5, 0.5))[0]
      ?? bs.filter((b) => b.size === "fortress" && free(b)).sort(nearWorld(0.42, 0.55))[0]
      ?? bs.filter((b) => b.size === "bastion" && free(b)).sort(nearWorld(0.42, 0.55))[0];
    if (!crowded) throw new Error("seed pick failed: no free fortress or bastion");
    crowded.garrison = { owner: mine, parts: [{ type: "bulwark", tier: 1, count: 6 }], committedAt: now - 3600000 };
    crowded.depot = 60;
    crowded.emplaced = [
      { kind: "trebuchet", name: "Trebuchet", readyAt: now - 60000, placedAt: now - 3600000 },
      { kind: "chaingun", name: "Double Chaingun Turret", readyAt: now - 60000, placedAt: now - 3500000 },
      { kind: "emp-turret", name: "EMP Turret", readyAt: now - 60000, placedAt: now - 3400000 },
    ];
    st.turretPacks = {
      packs: { chaingun: 1 },
      building: [],
      fielded: [
        { id: "pt-seed-thresher-1", kind: "rocket-turret", spotId: crowded.id, chair: "bench", status: "live", readyAt: now - 60000 },
      ],
    };
    picked = { crowdedId: crowded.id, crowdedXY: { x: crowded.x, y: crowded.y } };
  });
  seedInfo = picked;
  if (!seedInfo) return fail("seed pick never landed");
  const after = await readSave();
  const st = activeState(after);
  const cb = (st.beachheads ?? []).flatMap((bh) => bh.bunkers ?? []).find((x) => x.id === seedInfo.crowdedId);
  if ((cb?.emplaced ?? []).length !== 3) return fail("the seeded kit did not persist in the save");
  return pass(`bastion ${seedInfo.crowdedId} dressed: 3 kit + 1 fielded`);
});

// ---------- Journey 1 — open the big bunker ----------
await step("1.1", "map: pan the bastion clear of the overlays, tap a gun — the big bunker opens holding it", async () => {
  if (!seedInfo) return fail("no seed");
  if (!(await gotoBeachhead())) return fail("beachhead page never rendered");
  await sleep(1500);
  // The bastion stands in open ground now (seed pick avoids the
  // minimap's corner); centre it anyway, then tap the painter's
  // own hit points — below tactical altitude a gun tap opens the
  // picture with that gun in hand.
  await panBunkerToCenter();
  for (const kind of ["trebuchet", "chaingun", "emp-turret", "rocket-turret"]) {
    if (!(await tapGun(kind))) continue;
    await sleep(1100);
    if (await bigOpen()) {
      await shot("a-big-open.png");
      return pass(`big bunker open via the ${kind}, gun in hand`);
    }
  }
  // The bunker body is the same door (TAP BUNKER → THE BUNKER, BIGGER).
  const geo = await canvasGeo();
  const bp = geo && (await probeCall("bunkerScreen", seedInfo.crowdedId));
  if (geo && bp) {
    await tap(page, geo.x + bp[0], geo.y + bp[1]);
    await sleep(1300);
  }
  if (!(await bigOpen())) return fail("neither a gun tap nor the bunker body opened the picture");
  await shot("a-big-open.png");
  return pass("big bunker open via the bunker body");
});

// ---------- Journey 2 — the cards ----------
await step("2.1", "TREBUCHET card (via INFO): ARTILLERY, 4,828 m, one a minute, 75 — then ✕ closes, verbs stand", async () => {
  const r = await checkCard("trebuchet", "big-info");
  if (r.status === "FAIL") return r;
  await shot("b-card-trebuchet.png");
  const treb = turretInfo("trebuchet");
  const text = await infoText();
  for (const want of ["4,828 m", "One shot a minute", "75 at the center"]) {
    if (!text || !text.includes(want)) return fail(`trebuchet card lacks the owner's struck figure "${want}"`);
  }
  if (!(await tapTestId("turret-info-close"))) return fail("no ✕ on the trebuchet card");
  await sleep(500);
  if (await infoText()) return fail("the card stayed up after its ✕");
  if (!(await bigOpen())) return fail("closing the card closed the whole bunker (Exit Law: the card's exit is its own)");
  if (!(await byTestId("big-replace")) || !(await byTestId("big-takeoff"))) return fail("REPLACE / TAKE OFF missing after the card closed");
  return pass(`trebuchet card verified against the constants (range ${TURRETS.trebuchet.rangeM} m, cycle ${TURRETS.trebuchet.cycleS} s) and closed clean; ${r.note}`);
});

await step("2.2", "DOUBLE CHAINGUN card (via the painting chip): LINE OF SIGHT, 400 m, non-stop — backdrop tap closes", async () => {
  const r = await checkCard("chaingun", "big-info-chip");
  if (r.status === "FAIL") return r;
  await shot("c-card-chaingun.png");
  const text = await infoText();
  for (const want of ["Double Chaingun Turret", "LINE OF SIGHT", "400 m", "Non-stop"]) {
    if (!text || !text.includes(want)) return fail(`chaingun card lacks "${want}"`);
  }
  // Tap OUTSIDE the card (the backdrop's top-left corner).
  await tap(page, 8, 100);
  await sleep(500);
  if (await infoText()) return fail("the card stayed up after a tap outside it");
  if (!(await bigOpen())) return fail("the backdrop tap closed the whole bunker, not just the card");
  return pass("chaingun card right; tap-outside closes the card only");
});

await step("2.3", "EMP card: RADIUS, 250 m, what its field does", async () => {
  const r = await checkCard("emp-turret", "big-info");
  if (r.status === "FAIL") return r;
  await shot("d-card-emp.png");
  const text = await infoText();
  for (const want of ["RADIUS", "250 m", "shields stop recharging"]) {
    if (!text || !text.includes(want)) return fail(`EMP card lacks "${want}"`);
  }
  if (!(await tapTestId("turret-info-close"))) return fail("no ✕ on the EMP card");
  await sleep(500);
  if (await infoText()) return fail("the EMP card stayed up after its ✕");
  return pass("EMP card right: a radius field, 250 m, shields held down");
});

await step("2.4", "THRESHER card (fielded pack): ARTILLERY, 2,414 m, every 45 s, 15 a rocket × 4", async () => {
  const r = await checkCard("rocket-turret", "big-info");
  if (r.status === "FAIL") return r;
  await shot("e-card-thresher.png");
  const text = await infoText();
  for (const want of ["Thresher", "ARTILLERY", "2,414 m", "Every 45 seconds", "15 a rocket", "4 rockets a salvo"]) {
    if (!text || !text.includes(want)) return fail(`thresher card lacks "${want}"`);
  }
  if (!(await tapTestId("turret-info-close"))) return fail("no ✕ on the thresher card");
  await sleep(500);
  if (await infoText()) return fail("the thresher card stayed up after its ✕");
  if (!(await byTestId("big-replace")) || !(await byTestId("big-takeoff"))) return fail("verbs missing on the fielded gun after its card");
  return pass("thresher card right — a fielded pack reads the same living table as kit");
});

await step("2.5", "the big bunker itself still closes (Exit Law)", async () => {
  if (!(await closeBig())) return fail("big view would not close back to the beachhead");
  return pass("picture closed clean to the map");
});

// ---------- Journey 3 — the range rings (owner's expansion) ----------
// The painter reports what it DREW through the canvas probe
// (rings(): kind, centre, radii in px, class colour, mode) — the
// drive measures the drawn ring against rangeRadiiWu() struck from
// the living TURRETS constant, never a second computation in the UI.

await step("3.1", "rings together: class colours — artillery blue, radius red, standard green", async () => {
  if (!(await gotoBeachhead())) return fail("beachhead page never rendered");
  await dismissCard();
  // Past ratio 1.6 the painter stops skipping the widest rings as
  // scan noise (the Trebuchet's 4,828 m is legitimately wider
  // than the frame at fit zoom) — read the together-view there.
  await zoomToRatio(1.7);
  await panBunkerToCenter();
  await sleep(900);
  const rings = await drawnRings();
  if (!rings.length) return fail("no rings drawn with the arcs layer on");
  const want = [
    ["trebuchet", "#38bdf8"], ["rocket-turret", "#38bdf8"],
    ["emp-turret", "#f87171"], ["chaingun", "#4ade80"],
  ];
  const bad = [];
  for (const [kind, color] of want) {
    const r = ringOf(rings, kind);
    if (!r) { bad.push(`${kind}: no ring`); continue; }
    if (r.color !== color) bad.push(`${kind}: colour ${r.color}, want ${color}`);
    if (r.mode !== "normal") bad.push(`${kind}: mode ${r.mode}, want normal`);
  }
  if (bad.length) return fail(bad.join("; "));
  await shot("f-rings-together.png");
  return pass(`4 rings drawn together, colours split by class (${rings.length} total incl. any neighbours)`);
});

await step("3.2", "Defenses ledger → Trebuchet: card carries the facts, its ring alone stands full + labeled, radius measures TRUE", async () => {
  await dismissAdjutant();
  // The ledger is a toggle and the camera may still sit at
  // tactical from 3.1 — wait the rows in patiently, and only tap
  // the toggle when no row is on screen yet.
  let row = null;
  for (let attempt = 0; attempt < 4 && !row; attempt++) {
    row = await evaluate(page, `(() => {
      const el = [...document.querySelectorAll('[data-testid^="defense-row-"]')].find(e => /Trebuchet/.test(e.textContent || ''));
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`).catch(() => null);
    if (row) break;
    if (!(await tapTestId("beachhead-defenses-open"))) return fail("no Defenses ledger button");
    await sleep(1600);
  }
  if (!row) return fail("no Trebuchet row in the Defenses ledger");
  await tap(page, row.x, row.y);
  await sleep(900);
  const card = await byTestId("turret-card");
  if (!card) return fail("the ledger row opened no turret card");
  for (const want of ["ARTILLERY", "4,828 m", "One shot a minute", "75 at the center"]) {
    if (!card.text.includes(want)) return fail(`ledger card lacks "${want}" — read: ${card.text.slice(0, 260)}`);
  }
  const rings = await drawnRings();
  const full = rings.filter((r) => r.mode === "full");
  if (full.length !== 1 || full[0].kind !== "trebuchet") {
    return fail(`focused rings: ${JSON.stringify(full.map((r) => [r.kind, r.mode]))} — want exactly the trebuchet at full`);
  }
  const treb = full[0];
  if (treb.label !== "Trebuchet — 4,828 m") return fail(`ring label reads "${treb.label}", want "Trebuchet — 4,828 m"`);
  const others = rings.filter((r) => r.kind !== "trebuchet");
  if (others.some((r) => r.mode !== "ghost")) return fail(`other rings not ghosted: ${JSON.stringify(others.map((r) => [r.kind, r.mode]))}`);
  // THE PROPER CHECK: the DRAWN radii against the sim's constant.
  const sectors = await probeCall("sectors");
  const cam = await probeCall("cam");
  const geo = await canvasGeo();
  if (!sectors || !cam || !geo) return fail("probe could not price the yardstick (sectors/cam/geo missing)");
  const exp = rangeRadiiWu({ sectors: Array.from({ length: sectors }) }, TURRETS.trebuchet.rangeM);
  const expRx = exp.rx * cam.scale;
  const expRy = exp.ry * cam.scale * ((geo.h / Math.max(1, geo.w)) * 0.86);
  const dx = Math.abs(treb.rxPx - expRx), dy = Math.abs(treb.ryPx - expRy);
  if (dx > 2.5 || dy > 2.5) {
    return fail(`ring drawn off-scale: rx ${treb.rxPx.toFixed(1)}px vs ${expRx.toFixed(1)} expected (Δ${dx.toFixed(1)}), ry ${treb.ryPx.toFixed(1)} vs ${expRy.toFixed(1)} (Δ${dy.toFixed(1)})`);
  }
  await shot("g-ring-focus-trebuchet.png");
  return pass(`one ring full + labeled; others ghost; drawn radius TRUE — rx Δ${dx.toFixed(2)}px, ry Δ${dy.toFixed(2)}px of the ${TURRETS.trebuchet.rangeM} m constant on a ${sectors}-sector front`);
});

await step("3.3", "close the ledger card — the overlay restores exactly as it was", async () => {
  if (!(await tapTestId("turret-card-close"))) return fail("no ✕ on the ledger card");
  await sleep(800);
  const rings = await drawnRings();
  if (rings.some((r) => r.mode === "full" || r.mode === "ghost")) {
    return fail(`focus leaked after close: ${JSON.stringify(rings.map((r) => [r.kind, r.mode]))}`);
  }
  const treb = ringOf(rings, "trebuchet");
  if (!treb || treb.mode !== "normal") return fail("the trebuchet ring did not return to the together view");
  await tapTestId("beachhead-defenses-open"); // fold the ledger window back down
  await sleep(400);
  return pass("no focus, no ghosts — the together view is back untouched");
});

await step("3.4", "tap the Thresher on the map: gun card carries the facts, its ring focuses + labels", async () => {
  if (!seedInfo) return fail("no seed");
  // The map gun card lives at TACTICAL altitude — steer the camera
  // there (probe-verified) before tapping the painter's hit point.
  if (!(await zoomToRatio(1.7))) return fail("the camera never reached tactical altitude");
  if (!(await tapGun("rocket-turret"))) return fail("the painter holds no tap point for the fielded Thresher");
  await sleep(900);
  const card = await byTestId("beachhead-gun-card");
  if (!card) return fail("the gun tap opened no card");
  for (const want of ["ARTILLERY", "2,414 m", "15 a rocket"]) {
    if (!card.text.includes(want)) return fail(`gun card lacks "${want}" — read: ${card.text.slice(0, 260)}`);
  }
  const rings = await drawnRings();
  const full = rings.filter((r) => r.mode === "full");
  if (full.length !== 1 || full[0].kind !== "rocket-turret") {
    return fail(`focused rings: ${JSON.stringify(full.map((r) => [r.kind, r.mode]))} — want exactly the Thresher`);
  }
  // The label carries the gun's LIVING name (the locale's
  // "Rocket Turret — The Thresher") + its range in plain meters.
  if (!full[0].label || !full[0].label.includes("Thresher") || !full[0].label.endsWith("2,414 m")) return fail(`ring label reads "${full[0].label}", want the Thresher's name + "2,414 m"`);
  await shot("h-ring-focus-thresher.png");
  if (!(await tapTestId("beachhead-gun-close"))) return fail("no ✕ on the gun card");
  await sleep(700);
  const after = await drawnRings();
  if (after.some((r) => r.mode === "full")) return fail("the Thresher focus leaked after the gun card closed");
  return pass("map-tapped gun: facts on its card, ring focused + labeled, close restores");
});

// ---------- Journey 4 — a refusal speaks its reason (Button Law) ----------
// The bunker-supply crew's flag: on the big card a gated pick
// showed the red ghost + a dead confirm and NO reason. Re-seed
// poor (no build materials, one gun lifted so a naked mount
// stands), pick the Trebuchet on the empty mount — the ghost must
// come with its reason line and a disabled confirm.
await step("4.1", "gated pick on the big card: red ghost + disabled confirm + the reason, spelled out", async () => {
  if (!seedInfo) return fail("no seed");
  await seedSave((st) => {
    st.resources = { ...(st.resources ?? {}), supplies: 0, warplate: 0, plasma: 0 };
    const bh = (st.beachheads ?? [])[0];
    const cb = (bh?.bunkers ?? []).find((x) => x.id === seedInfo.crowdedId);
    if (cb) cb.emplaced = (cb.emplaced ?? []).filter((k) => k.kind === "trebuchet");
  });
  if (!(await gotoBeachhead())) return fail("beachhead page never rendered after the poor re-seed");
  await sleep(1500);
  for (let attempt = 0; attempt < 3 && !(await bigOpen()); attempt++) {
    const geo = await canvasGeo();
    if (!geo) return fail("no beachhead canvas");
    const bp = await probeCall("bunkerScreen", seedInfo.crowdedId);
    if (!bp) return fail("probe holds no screen point for the re-seeded bunker");
    await tap(page, geo.x + bp[0], geo.y + bp[1]);
    await sleep(1300);
  }
  if (!(await bigOpen())) return fail("the big bunker never opened after the re-seed");
  // PROBE FIX (owed-proofs crew, Nov 3): naked spots render as
  // big-spot-naked-<i> (BeachheadView) — the old finder hunted the
  // spot TYPE 'naked-kit' inside the testid, where it never appears,
  // so this leg could never find a mount. First naked spot in DOM
  // order is a kit mount (naked-pack renders last).
  const naked = await evaluate(page, `(() => {
    const el = [...document.querySelectorAll('[data-testid^="big-spot-"]')].find(e => (e.getAttribute('data-testid') || '').startsWith('big-spot-naked-'));
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, id: el.getAttribute('data-testid') };
  })()`);
  if (!naked) return fail("no naked mount stands on the re-seeded bunker");
  await tap(page, naked.x, naked.y);
  await sleep(700);
  if (!(await byTestId("big-picker"))) return fail("the empty mount opened no picker");
  if (!(await tapTestId("big-pick-kit-trebuchet"))) return fail("no Trebuchet pick in the picker");
  await sleep(700);
  const confirm = await byTestId("big-ghost-confirm");
  if (!confirm) return fail("the gated pick armed no ghost strip");
  if (!confirm.disabled) return fail("the gated ghost's confirm is ENABLED — the gate itself broke");
  const why = await byTestId("big-ghost-why");
  if (!why) return fail("the gated ghost shows NO reason line (the bunker-supply crew's flag, still open)");
  // PROBE FIX (owed-proofs crew, Nov 3): the seeded supplies:0 ticks
  // up by colony income before this leg reads the card (observed
  // "supplies 2/80 · warplate 0/20" — the product's ledger is right);
  // assert the NEED/HAVE ledger pattern, not the literal 0.
  if (!why.text.includes("Not enough to build it") || !/supplies \d+\/80/.test(why.text)) {
    return fail(`reason line does not name the shortage: "${why.text}"`);
  }
  await shot("i-ghost-why.png");
  if (!(await tapTestId("big-ghost-cancel"))) return fail("no ghost cancel");
  await sleep(500);
  if (await byTestId("big-ghost-why")) return fail("the reason line stayed after the ghost was cancelled");
  if (!(await closeBig())) return fail("big view would not close after the ghost leg");
  return pass(`refusal speaks: "${why.text}" — confirm disabled, cancel clears both`);
});

// ---------- summary ----------
console.log("\n===== TURRET INFO CARD CHECK =====");
for (const r of results) console.log(`${r.status.padEnd(12)} ${r.id.padEnd(5)} ${r.name}${r.note ? " — " + r.note : ""}`);
console.log(`exceptions: ${exceptions.length}`);
for (const e of exceptions.slice(0, 6)) console.log(`  EXC ${e}`);
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(fails === 0 ? "ALL PASS" : `${fails} FAIL`);
process.exit(fails === 0 && exceptions.length === 0 ? 0 : 1);
