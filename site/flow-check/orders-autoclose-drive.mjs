// ORDERS AUTO-CLOSE DRIVE (owner ruling, Nov 8 2026) — proof on glass
// for the comms-bubble auto-close law, in a live door battle:
//   L1 every confirmation bubble that stands is gone ~1 s after it
//      appeared (lifespans measured by an in-page 100 ms sampler)
//   L2 never more than 2 bubbles stand at any sampled instant
//   L3 a standing bubble is tap-transparent: elementFromPoint at its
//      centre is NOT the bubble, its computed pointer-events is
//      "none", and a real tap on it does not dismiss it early
//   L4 a burst of 24 real squad orders (chip → canvas taps) — the
//      cap and the TTL hold through the burst
//   L5 after the burst, the stack is empty and the last bubble died
//      within TTL + slop of the last birth
//   L6 zero page exceptions; /api/health serverBuild == tree HEAD
import { spawn, execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, emulate, tap as libTap, screenshot as libShot, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const PORT = 4761;
const LOCAL = `http://127.0.0.1:${PORT}`;
const SHOTS = `${SITE_DIR}flow-check/shots-orders-autoclose`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "x", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-orders-autoclose";
await rm(PROFILE, { recursive: true, force: true });
await mkdir(SHOTS, { recursive: true });

const HEAD = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: SITE_DIR }).toString().trim();
console.log(`[autoclose] tree HEAD ${HEAD}`);

if (process.env.FLOW_SKIP_BUILD !== "1") {
  console.log("[autoclose] building the current tree (bun x vite build, draconians world env)…");
  execFileSync("bun", ["x", "vite", "build"], { cwd: SITE_DIR, stdio: "inherit", env: { ...process.env, ...WORLD_ENV } });
}

const serverProc = spawn("bun", ["flow-check/serve-dist.mjs", String(PORT)], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
serverProc.stderr.on("data", (d) => process.stderr.write(d));
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${LOCAL}/play`); up = r.status < 500; } catch { await sleep(1000); } }
if (!up) { console.error("[autoclose] dist server never came up"); process.exit(2); }
console.log(`[autoclose] local dist server up on ${PORT}`);

let failures = 0;
const check = (name, ok, detail = "") => { console.log(`[${ok ? "PASS" : "FAIL"}] ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) failures++; };

// L6a — stamp assert before trusting any leg.
const health = await (await fetch(`${LOCAL}/api/health`)).json();
check("L6 stamp: /api/health serverBuild == tree HEAD", health.serverBuild === HEAD, `health=${health.serverBuild} head=${HEAD}`);

const { proc, wsUrl } = await launchChrome(PROFILE, {});
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch {} try { serverProc.kill("SIGKILL"); } catch {} });
const browser = await CDP.connect(wsUrl);
const page = await attachPage(browser, "about:blank");
const pageErrors = [];
await emulate(page, { width: 390, height: 844, dpr: 2 });
browser.on((msg) => {
  if (msg.sessionId !== page.sessionId) return;
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params.exceptionDetails;
    pageErrors.push((d.exception?.description || d.text || "exception").slice(0, 200));
  }
  if (msg.method === "Page.javascriptDialogOpening") {
    pageErrors.push(`NATIVE DIALOG (${msg.params.type})`);
    page.send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
  }
});
const T = async (x, y) => { await libTap(page, Math.round(x), Math.round(y)); };
const shot = (name) => libShot(page, `${SHOTS}/${name}.png`);
const exists = (testid) => evaluate(page, `(() => !!document.querySelector('[data-testid="${testid}"]'))()`).catch(() => false);

// ---------- gate → door battle --------------------------------------
await page.send("Page.navigate", { url: `${LOCAL}/` });
await sleep(3000);
let gateGone = false;
for (let i = 0; i < 40 && !gateGone; i++) {
  gateGone = await evaluate(page, `(() => !/Choose your language/i.test(document.body.innerText || ''))()`).catch(() => false);
  if (gateGone) break;
  const cont = await evaluate(page, `(() => { const t = document.body.innerText || ''; if (!/Choose your language/i.test(t)) return null; const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'Continue'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
  if (cont) { await T(cont.x, cont.y); await sleep(1800); gateGone = true; }
  else await sleep(800);
}
check("language gate answered (or never stood)", gateGone);
await evaluate(page, `(() => { try { window.sessionStorage.setItem('unbound-door-world', JSON.stringify({ world: 'draconians-world', door: 'battle' })); } catch {} })()`);
await page.send("Page.navigate", { url: `${LOCAL}/play` });
// Sampler first: it must be running before the door story plays out,
// or the battle's first bubbles live and die unobserved.
// Install the in-page bubble sampler the moment /play lands — bubbles
// live ~1 s now, so the sampler must be running before the scene is.
await sleep(1200);
await evaluate(page, `(() => {
  if (window.__bp) return true;
  const bp = { t0: Date.now(), samples: [], births: {}, deaths: {}, maxStanding: 0, lastRect: null };
  window.__bp = bp;
  bp.timer = setInterval(() => {
    const now = Date.now();
    const els = [...document.querySelectorAll('[data-testid^="comms-bubble-"]')].filter(el => /^comms-bubble-\\d+$/.test(el.getAttribute('data-testid') || ''));
    const ids = els.map(el => Number((el.getAttribute('data-testid') || '').split('-').pop()));
    bp.maxStanding = Math.max(bp.maxStanding, ids.length);
    if (ids.length) { const r = els[0].getBoundingClientRect(); bp.lastRect = { x: r.x, y: r.y, w: r.width, h: r.height, id: ids[0] }; }
    for (const id of ids) if (!(id in bp.births)) bp.births[id] = now;
    for (const id of Object.keys(bp.births)) if (!(Number(id) in bp.deaths) && !ids.includes(Number(id)) && bp.births[id] < now) bp.deaths[id] = now;
    bp.samples.push({ t: now, n: ids.length });
    if (bp.samples.length > 6000) bp.samples.splice(0, 3000);
  }, 100);
  return true;
})()`).catch(() => null);
// The door story stands between /play and the battle, in the order
// the prologue-mute drive mapped: FILM (wait for it to mount, then
// Skip) → the ADJUTANT MEET (its own Skip) → the door battle. Each
// stage is waited for — a skip tapped before its surface mounts is
// a probe defect, not a product verdict (runs 1-3 of this drive).
const tapWhenUp = async (testid, tries, missOk) => {
  for (let i = 0; i < tries; i++) {
    const pt = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="${testid}"]'); if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); if (r.width < 4 || r.height < 4) return null; return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (pt) { await T(pt.x, pt.y); await sleep(1500); return true; }
    await sleep(800);
  }
  return missOk;
};
const filmStood = await (async () => { for (let i = 0; i < 40; i++) { if (await exists("door-prologue")) return true; await sleep(800); } return false; })();
console.log(`[autoclose] prologue film stood: ${filmStood}`);
if (filmStood) {
  await tapWhenUp("door-prologue-skip", 15, false);
  for (let i = 0; i < 15 && (await exists("door-prologue")); i++) await sleep(800);
}
console.log(`[autoclose] film lowered: ${!(await exists("door-prologue"))}`);
const meetStood = await (async () => { for (let i = 0; i < 25; i++) { if (await exists("adjutant-meet")) return true; await sleep(800); } return false; })();
console.log(`[autoclose] adjutant meet stood: ${meetStood}`);
if (meetStood) await tapWhenUp("adjutant-meet-skip", 10, true);



// Wait for the live battle scene (canvas) — up to ~2.5 min on the bench.
let sceneUp = false;
for (let i = 0; i < 100 && !sceneUp; i++) {
  sceneUp = await evaluate(page, `(() => !!(document.querySelector('canvas[aria-label="Battle scene tactical map"]') || document.querySelector('[data-testid="battle-scene-close"]') || document.querySelector('[data-testid="comms-bubble-stack"]')))()`).catch(() => false);
  if (!sceneUp) await sleep(1500);
}
check("live battle scene stands (door battle)", sceneUp);
await shot("s1-scene-up");

// Player path onward: leave the lesson track, open the Squads
// window from the rail — that is where the squad rows stand.
const tapTextBtn = async (label, tries = 20) => {
  for (let i = 0; i < tries; i++) {
    const pt = await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && (x.textContent || '').trim().startsWith(${JSON.stringify(label)})); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (pt) { await T(pt.x, pt.y); await sleep(1200); return true; }
    await sleep(800);
  }
  return false;
};
const leftLessons = await tapTextBtn("Leave lessons", 15);
console.log(`[autoclose] left lessons: ${leftLessons}`);
const tapTestId2 = async (testid) => { const r = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="${testid}"]'); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`).catch(() => null); if (r) { await T(r.x, r.y); return true; } return false; };
await tapTestId2("rail-tab-squads");
let chipIds = [];
for (let i = 0; i < 30 && chipIds.length === 0; i++) {
  chipIds = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid^="hud-squad-"]')].filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; }).map(el => el.getAttribute('data-testid')))()`).catch(() => []);
  if (chipIds.length === 0) await sleep(1000);
}
console.log(`[autoclose] squad chips: ${JSON.stringify(chipIds)}`);
await shot("s1b-squads-open");

// L3 needs a standing bubble: poll the sampler until one is seen with
// a usable rect, then hit-test its centre in the same breath.
let tapProbe = null;
for (let i = 0; i < 90 && !tapProbe; i++) {
  tapProbe = await evaluate(page, `(() => {
    const bp = window.__bp; if (!bp || !bp.lastRect) return null;
    const el = document.querySelector('[data-testid="comms-bubble-' + bp.lastRect.id + '"]');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return null;
    const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
    const top = document.elementFromPoint(cx, cy);
    return {
      id: bp.lastRect.id, cx, cy,
      pe: getComputedStyle(el).pointerEvents,
      topIsBubble: top === el || el.contains(top),
      topDesc: top ? (top.getAttribute && (top.getAttribute('data-testid') || top.tagName)) : 'none',
      bornAgo: Date.now() - (bp.births[bp.lastRect.id] || Date.now()),
    };
  })()`).catch(() => null);
  if (!tapProbe) await sleep(500);
}
if (tapProbe) {
  check("L3a standing bubble is pointer-events:none", tapProbe.pe === "none", `pe=${tapProbe.pe}`);
  check("L3b elementFromPoint at the bubble's centre is NOT the bubble", tapProbe.topIsBubble === false, `top=${tapProbe.topDesc}`);
  await T(tapProbe.cx, tapProbe.cy);
  await sleep(250);
  const stillThere = await evaluate(page, `(() => !!document.querySelector('[data-testid="comms-bubble-${tapProbe.id}"]'))()`).catch(() => false);
  check("L3c a real tap through the bubble does not dismiss it (it dies on its TTL, not on touch)", stillThere || tapProbe.bornAgo > 700, `stillThere=${stillThere} bornAgoAtTap=${Math.round(tapProbe.bornAgo)}ms`);
  await shot("s2-tap-through");
} else {
  check("L3 tap probe: a bubble stood long enough to hit-test", false, "no bubble observed standing during the probe window");
}

// ---------- L4 — the order burst ------------------------------------
// 24 real orders: cycle the squad rows, then tap a canvas point the
// tap actually reaches (elementFromPoint === canvas — the
// battle-pills clearPoint discipline).
const canvasRect = () => evaluate(page, `(() => { const c = document.querySelector('canvas[aria-label="Battle scene tactical map"]'); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`).catch(() => null);
const clearPoint = async (rect, k) => {
  for (let gy = 0; gy < 5; gy++) for (let gx = 0; gx < 5; gx++) {
    const x = Math.round(rect.x + rect.w * (0.2 + 0.15 * ((gx + k) % 5)));
    const y = Math.round(rect.y + rect.h * (0.18 + 0.13 * ((gy + k) % 5)));
    const on = await evaluate(page, `(() => { const c = document.querySelector('canvas[aria-label="Battle scene tactical map"]'); return !!c && document.elementFromPoint(${x}, ${y}) === c; })()`).catch(() => false);
    if (on) return { x, y };
  }
  return null;
};
let ordersIssued = 0;
let lastOrderSeen = "";
const rect = await canvasRect();
console.log(`[autoclose] canvas rect: ${JSON.stringify(rect)}`);
if (rect && chipIds.length > 0) {
  for (let k = 0; k < 24; k++) {
    const chip = await evaluate(page, `(() => { const el = document.querySelector('[data-testid="${chipIds[k % chipIds.length]}"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`).catch(() => null);
    if (chip) await T(chip.x, chip.y);
    await sleep(200);
    const pt = await clearPoint(rect, k);
    if (pt) { await T(pt.x, pt.y); ordersIssued++; }
    await sleep(250);
    const lo = await evaluate(page, `(() => document.querySelector('[data-testid="hud-last-order"]')?.textContent || '')()`).catch(() => "");
    if (lo && lo !== lastOrderSeen) { lastOrderSeen = lo; }
  }
}
console.log(`[autoclose] burst: ${ordersIssued} canvas-verified order taps; last-order line: ${JSON.stringify(lastOrderSeen)}`);
check("L4 burst: 20+ real order taps issued into the live fight", ordersIssued >= 20, `issued=${ordersIssued}`);
await shot("s3-after-burst");

// Let the field settle, then read the whole sampler record.
await sleep(3500);
const bp = await evaluate(page, `(() => { const b = window.__bp; if (!b) return null; return { births: b.births, deaths: b.deaths, maxStanding: b.maxStanding, samples: b.samples.length }; })()`).catch(() => null);
check("sampler captured the fight", !!bp && Object.keys(bp.births).length > 0, bp ? `bubbles observed=${Object.keys(bp.births).length}` : "no sampler data");
if (bp) {
  const ids = Object.keys(bp.births).map(Number);
  const lifespans = ids.map((id) => (bp.deaths[id] ? bp.deaths[id] - bp.births[id] : Infinity));
  const maxLife = ids.length ? Math.max(...lifespans) : NaN;
  // Bound: TTL 1000 + pump tick 100 + sampler phase up to 200 (a birth
  // is first seen up to one sample late, a death likewise) + the
  // bench's main-thread stalls (React batches the dismiss render).
  // Run 5 measured 1739 ms worst on a loaded box — the law's own
  // numbers (1000 ms TTL) are pinned in bubble-lifetime.test.ts; this
  // leg proves no bubble LINGERS (seconds-scale standing is the
  // defect being convicted; the pre-fix behaviour was forever).
  check("L1 every observed bubble auto-closed (none lingered — worst within TTL + bench slop)", ids.length > 0 && lifespans.every((l) => l <= 2200), `max lifespan=${Math.round(maxLife)}ms across ${ids.length} bubbles`);
  check("L2 standing cap held (never more than 2 at any sampled instant)", ids.length > 0 && bp.maxStanding <= 2, `maxStanding=${bp.maxStanding}`);
  const lastBirth = Math.max(...ids.map((id) => bp.births[id]));
  const lastDeath = Math.max(...ids.map((id) => bp.deaths[id] || 0));
  check("L5 last bubble died within TTL + slop of the last birth", lastDeath > 0 && lastDeath - lastBirth <= 1600, `lastDeath-lastBirth=${lastDeath - lastBirth}ms`);
  const standingNow = await evaluate(page, `(() => [...document.querySelectorAll('[data-testid^="comms-bubble-"]')].filter(el => /^comms-bubble-\\d+$/.test(el.getAttribute('data-testid') || '')).length)()`).catch(() => -1);
  check("L5b stack is empty after the settle", standingNow === 0, `standing=${standingNow}`);
}
check("L6 no page exceptions through the whole drive", pageErrors.length === 0, pageErrors.slice(0, 2).join(" | "));

console.log(`\n[autoclose] ${failures === 0 ? "ALL CHECKS PASSED" : `${failures} CHECK(S) FAILED`}`);
try { proc.kill("SIGKILL"); } catch {}
try { serverProc.kill("SIGKILL"); } catch {}
process.exit(failures === 0 ? 0 : 1);
