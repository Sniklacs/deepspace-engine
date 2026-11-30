// BETA PANEL UNBLOCK CHECK (production fix verification, Oct 25 2026) —
// the owner hit the trap on his phone minutes after the art-wave pour:
// the EXPANDED beta signup panel rode the StarMap screen (bottom-12,
// z-30) and covered the world-pick targets — he could not get past the
// beta signup into the game. The fix: the panel mounts COLLAPSED (slim
// bar) on the done/StarMap screen, stacks below the map's own sheets,
// and expanded it is a height-capped bottom sheet with internal scroll.
//
// This drive proves the entry journey at phone size 390×844, fresh
// signed-out profile, against a LOCALLY served vite dev server of this
// worktree (filesystem beta store; no DATABASE_URL):
//   Journey 1 — gate collage → TAP TO ENTER → intro (tap to skip) →
//     StarMap. WITHOUT touching the beta panel: hit-test every planet
//     center, tap a world, tap Claim. Locally every known server URL is
//     a production origin, so the claim hands off cross-origin to the
//     picked server's URL — that handoff URL is journey 1's terminus
//     (on production the same pick is same-origin → /play).
//   Journey 2 — back on the local StarMap: expand the panel (bottom
//     sheet; hit-test the worlds above it; tap one), submit a test
//     email → done state → Hide → pick a world again end to end.
//
// Run: cd site && bun flow-check/beta-unblock-check.mjs
import { spawn } from "node:child_process";
import { mkdir, rm, readFile } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap, sleep } from "./lib.mjs";

const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-unblock/", import.meta.url).pathname;
const PORT = Number(process.env.UNBLOCK_PORT || 4601);
const BASE = `http://127.0.0.1:${PORT}`;
const PROFILE = "/home/hatch/workspace/.flow-profile-unblock";
const W = 390, H = 844;
const TEST_EMAIL = "beta-unblock-check@example.com";

const results = [];
function record(id, name, status, note = "") {
  results.push({ id, name, status, note });
  console.log(`${status.padEnd(6)} ${id.padEnd(5)} ${name}${note ? " — " + note : ""}`);
}

await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });
await rm(`${SITE_DIR}data/beta-signups.json`, { force: true });

const server = spawn("bun", ["x", "vite", "dev", "--port", String(PORT), "--strictPort"], {
  cwd: SITE_DIR,
  env: { ...process.env, DATABASE_URL: "", POSTGRES_URL: "" },
  stdio: ["ignore", "pipe", "pipe"],
  detached: true, // own process group — `bun x` leaves an orphaned vite child otherwise
});
let serverLog = "";
server.stdout.on("data", (d) => { serverLog += d; });
server.stderr.on("data", (d) => { serverLog += d; });

let chrome, page;

// Center of an element matched by a JS predicate expression returning an element.
async function tapElement(expr, label) {
  const c = await evaluate(page, `(() => {
    const el = (${expr});
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
  })()`);
  if (!c) throw new Error(`element not found for tap: ${label}`);
  await tap(page, c.x, c.y);
  return c;
}

const byText = (re) => `[...document.querySelectorAll('button')].find(b => ${re}.test(b.textContent || ''))`;

// Drive gate → intro → StarMap. The intro legs use DOM .click() (the
// beta-signup-check pattern), NOT coordinate taps: the Skip button sits
// at (195,790) — the exact strip the collapsed beta bar docks into — and
// a coordinate tap's trailing synthesized click lands AFTER the phase
// flips, i.e. on the freshly mounted bar, expanding the very panel this
// drive must observe in its mounted state (proven by probe, 2026-10-25).
// The interactions under test — world picks, Claim, bar, SIGN UP, Hide —
// all use real coordinate taps. Returns when the StarMap canvas +
// collapsed beta bar are both mounted (strict: an expanded panel on
// arrival is a failure, not a state to repair).
async function driveToStarMap() {
  for (let i = 0; i < 45; i++) {
    const there = await evaluate(page, `!!document.querySelector('canvas') && !!document.querySelector('[data-testid="beta-signup-show"]')`);
    if (there) return true;
    await evaluate(page, `(() => {
      const by = (re) => [...document.querySelectorAll('button')].find(b => re.test(b.textContent || ''));
      const cont = by(/^\\s*Continue\\s*$/);
      if (cont) { cont.click(); return 'continue'; }
      const gate = by(/tap to enter/i);
      if (gate) { gate.click(); return 'gate'; }
      const skip = by(/skip/i);
      if (skip) { skip.click(); return 'skip'; }
      return 'none';
    })()`);
    await sleep(900);
  }
  return false;
}

// Snapshot of planet screen positions (CSS px), from the canvas' __planets.
async function planetCenters() {
  return evaluate(page, `(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas || !canvas.__planets) return null;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1); // StarMap's starmapDpr() cap — __planets lives in THESE units
    const out = {};
    for (const [id, p] of canvas.__planets) out[id] = { x: p.x / dpr, y: p.y / dpr, r: p.r / dpr };
    return out;
  })()`);
}

// elementFromPoint hit-test for every planet center + a chosen one.
async function hitTestPlanets() {
  return evaluate(page, `(() => {
    const canvas = document.querySelector('canvas');
    const dpr = Math.min(1.5, window.devicePixelRatio || 1); // StarMap's starmapDpr() cap — __planets lives in THESE units
    const res = {};
    for (const [id, p] of canvas.__planets) {
      const cx = p.x / dpr, cy = p.y / dpr;
      const top = document.elementFromPoint(cx, cy);
      res[id] = { x: Math.round(cx), y: Math.round(cy), r: Math.round(p.r / dpr),
        top: top ? (top === canvas ? 'canvas' : (top.tagName + '.' + (top.className && top.className.baseVal !== undefined ? '' : String(top.className).slice(0, 40)))) : 'none' };
    }
    return res;
  })()`);
}

async function pickWorld(id) {
  // Fresh position sample, then a real touch tap on the planet's center.
  // Two patience rules, both learned by probe: (1) POLL for the detail
  // sheet before any re-tap — a tap on an already selected world toggles
  // it OFF, so a hasty retry undoes a pick that landed; (2) a world whose
  // portal ping hasn't landed yet answers "Still checking … — one
  // moment." and opens nothing — the first poll round completes ~1–5s
  // after the map mounts (six cross-origin pings, slowest wins), so
  // retry through the hint the way a player would, for up to ~35s.
  for (let attempt = 0; attempt < 10; attempt++) {
    const centers = await planetCenters();
    const p = centers && centers[id];
    if (!p) { await sleep(600); continue; }
    await tap(page, Math.round(p.x), Math.round(p.y));
    if (await waitFor(`!!(${byText("/claim colony here/i")})`, 8, 250)) return true;
    const checking = await evaluate(page, `/still checking/i.test(document.body.innerText)`);
    await sleep(checking ? 2500 : 800);
  }
  return false;
}

async function waitFor(predicate, tries = 24, ms = 500) {
  for (let i = 0; i < tries; i++) {
    if (await evaluate(page, predicate)) return true;
    await sleep(ms);
  }
  return false;
}

try {
  let up = false;
  for (let i = 0; i < 60 && !up; i++) {
    try { const r = await fetch(`${BASE}/`); up = r.status < 500; } catch { await sleep(500); }
  }
  if (!up) throw new Error("vite dev server did not come up: " + serverLog.slice(-400));
  record("U0", "local vite dev server up", "PASS", BASE);

  chrome = await launchChrome(PROFILE);
  const browser = await CDP.connect(chrome.wsUrl);
  page = await attachPage(browser, `${BASE}/`);
  await emulate(page, { width: W, height: H, dpr: 2, mobile: true });
  await sleep(1600);

  // ── Journey 1: in through the gate WITHOUT touching the beta panel ──
  const gateSeen = await waitFor(`!!(${byText("/tap to enter/i")})`, 12);
  record("U1", "gate collage offers TAP TO ENTER", gateSeen ? "PASS" : "FAIL");
  await screenshot(page, `${SHOTS}01-gate.png`);

  const atMap = await driveToStarMap();
  record("U2", "intro driven to the StarMap (gate → skip → map)", atMap ? "PASS" : "FAIL");
  if (!atMap) throw new Error("never reached the StarMap");

  const collapsedState = await evaluate(page, `(() => {
    const bar = document.querySelector('[data-testid="beta-signup-show"]');
    const panel = document.querySelector('[data-testid="beta-signup-panel"]');
    if (!bar) return { bar: false };
    const r = bar.getBoundingClientRect();
    return { bar: true, expandedPresent: !!panel, top: Math.round(r.top), height: Math.round(r.height) };
  })()`);
  record("U3", "beta panel mounts COLLAPSED on the StarMap (slim bar only)",
    collapsedState.bar && !collapsedState.expandedPresent && collapsedState.height >= 44 && collapsedState.height <= 64 ? "PASS" : "FAIL",
    JSON.stringify(collapsedState));
  await screenshot(page, `${SHOTS}02-starmap-collapsed.png`);

  const hits = await hitTestPlanets();
  const nonGate = Object.entries(hits || {}).filter(([id]) => id !== "jump-gate");
  const allCanvas = nonGate.length > 0 && nonGate.every(([, h]) => h.top === "canvas");
  record("U4", "hit-test: every world's center lands on the canvas (none under the bar)",
    allCanvas ? "PASS" : "FAIL",
    nonGate.map(([id, h]) => `${id}@${h.x},${h.y}→${h.top}`).join(" · "));
  const barRect = await evaluate(page, `(() => { const r = document.querySelector('[data-testid="beta-signup-show"]').getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; })()`);
  const centersClear = nonGate.every(([, h]) => h.y < barRect.top || h.y > barRect.bottom);
  record("U4b", "no world center sits inside the collapsed bar's strip", centersClear ? "PASS" : "FAIL",
    `bar strip y ${Math.round(barRect.top)}–${Math.round(barRect.bottom)} of ${H}`);

  const picked = await pickWorld("watchers-beta");
  record("U5", "tap a world → its detail sheet opens (Claim Colony Here)", picked ? "PASS" : "FAIL");
  await screenshot(page, `${SHOTS}03-world-detail.png`);
  if (!picked) throw new Error("world pick did not open the detail sheet");

  // The detail sheet is taller than its 62dvh cap — a player scrolls it
  // to reach Claim (the sheet's own internal scroll, by design). Do the
  // same, then hit-test the button where the player's thumb would land.
  await evaluate(page, `(() => { const b = ${byText("/claim colony here/i")}; if (b) b.scrollIntoView({ block: 'center' }); return !!b; })()`);
  await sleep(600);
  const claimHit = await evaluate(page, `(() => {
    const b = ${byText("/claim colony here/i")};
    if (!b) return null;
    const r = b.getBoundingClientRect();
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { isButton: top === b, topTag: top ? top.tagName : 'none', btnY: Math.round(r.top + r.height / 2), status: (b.closest('div').parentElement.innerText || '').includes('Online') ? 'Online' : 'see shot' };
  })()`);
  record("U6", "Claim button itself is tappable (hit-test lands on the button, not the beta bar)",
    claimHit && claimHit.isButton ? "PASS" : "FAIL", JSON.stringify(claimHit));

  // Wait for the world to report Online so the claim is live, then claim.
  const online = await waitFor(`document.body.innerText.includes('Online')`, 30);
  await tapElement(byText("/claim colony here/i"), "Claim Colony Here");
  const handedOff = await waitFor(`location.href.startsWith('https://the-unbound-chi.vercel.app')`, 20);
  const finalUrl = await evaluate(page, `location.href`);
  record("U7", "Claim fires the pick — journey hands off to the picked server",
    handedOff ? "PASS" : "FAIL",
    `world health Online seen: ${online}; landed: ${finalUrl} (locally cross-origin by design; on production this pick is same-origin → /play)`);
  await sleep(1200);
  await screenshot(page, `${SHOTS}04-after-claim.png`);

  // ── Journey 2: panel interaction, then pick again ──
  await page.send("Page.navigate", { url: `${BASE}/` }).catch(() => {});
  await evaluate(page, `location.href = ${JSON.stringify(BASE + "/")}`).catch(() => {});
  await sleep(1500);
  const atMap2 = await driveToStarMap();
  record("U8", "back on the local StarMap for the panel journey", atMap2 ? "PASS" : "FAIL");
  if (!atMap2) throw new Error("journey 2 never reached the StarMap");

  await tapElement(`document.querySelector('[data-testid="beta-signup-show"]')`, "BETA — SIGN UP bar");
  const sheetShown = await waitFor(`!!document.querySelector('[data-testid="beta-signup-panel"]')`, 10);
  const sheet = await evaluate(page, `(() => {
    const el = document.querySelector('[data-testid="beta-signup-panel"]');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { top: Math.round(r.top), bottom: Math.round(r.bottom), height: Math.round(r.height),
      cap: Math.round(0.62 * ${H}), scrolls: el.scrollHeight >= el.clientHeight, overflowY: getComputedStyle(el).overflowY };
  })()`);
  record("U9", "expanding the bar opens a bottom sheet (height capped at 62dvh, internal scroll)",
    sheetShown && sheet && sheet.height <= sheet.cap + 2 && sheet.bottom <= H ? "PASS" : "FAIL",
    JSON.stringify(sheet));
  await screenshot(page, `${SHOTS}05-panel-expanded.png`);

  // The map above the sheet: hit-test worlds whose centers are above it.
  const hits2 = await hitTestPlanets();
  const above = Object.entries(hits2 || {}).filter(([id, h]) => id !== "jump-gate" && sheet && h.y < sheet.top - 8);
  const aboveCanvas = above.length > 0 && above.every(([, h]) => h.top === "canvas");
  record("U10", "worlds above the expanded sheet still hit-test to the canvas",
    aboveCanvas ? "PASS" : "FAIL",
    above.map(([id, h]) => `${id}@${h.x},${h.y}→${h.top}`).join(" · ") || "no world above the sheet line");

  // Fill + submit through the real form, with a real tap on SIGN UP.
  await evaluate(page, `(() => {
    const input = document.querySelector('[data-testid="beta-signup-email"]');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(input, ${JSON.stringify(TEST_EMAIL)});
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await tapElement(`document.querySelector('[data-testid="beta-signup-submit"]')`, "SIGN UP");
  const doneSeen = await waitFor(`!!document.querySelector('[data-testid="beta-signup-done"]')`, 20);
  const doneText = doneSeen ? await evaluate(page, `document.querySelector('[data-testid="beta-signup-done"]').innerText`) : "";
  record("U11", "submit against the local endpoint shows the confirmation line",
    doneSeen && doneText.includes("You're on the list") ? "PASS" : "FAIL", doneText);
  await screenshot(page, `${SHOTS}06-signup-done.png`);
  const store = JSON.parse(await readFile(`${SITE_DIR}data/beta-signups.json`, "utf8"));
  const rows = store.signups.filter((s) => s.email === TEST_EMAIL);
  record("U11b", "the local store holds exactly one row for the test email",
    rows.length === 1 ? "PASS" : "FAIL", `rows=${rows.length}`);

  await tapElement(`document.querySelector('[data-testid="beta-signup-hide"]')`, "Hide");
  const hidden = await waitFor(`!!document.querySelector('[data-testid="beta-signup-show"]') && !document.querySelector('[data-testid="beta-signup-panel"]')`, 10);
  record("U12", "Hide folds the sheet back to the slim bar", hidden ? "PASS" : "FAIL");
  await screenshot(page, `${SHOTS}07-hidden-again.png`);

  const picked2 = await pickWorld("watchers-beta");
  record("U13", "after the panel round-trip, a world pick opens its detail sheet again", picked2 ? "PASS" : "FAIL");
  await screenshot(page, `${SHOTS}08-pick-again.png`);
  if (picked2) {
    await waitFor(`document.body.innerText.includes('Online')`, 20);
    await evaluate(page, `(() => { const b = ${byText("/claim colony here/i")}; if (b) b.scrollIntoView({ block: 'center' }); return !!b; })()`);
    await sleep(600);
    await tapElement(byText("/claim colony here/i"), "Claim Colony Here (again)");
    const handed2 = await waitFor(`location.href.startsWith('https://the-unbound-chi.vercel.app')`, 20);
    record("U14", "second claim hands off to the picked server too", handed2 ? "PASS" : "FAIL",
      await evaluate(page, `location.href`));
  }
} catch (err) {
  record("UX", "drive aborted", "FAIL", String(err && err.message || err).slice(0, 300));
  if (page) { try { await screenshot(page, `${SHOTS}fail-state.png`); } catch {} }
} finally {
  try { chrome?.proc?.kill("SIGKILL"); } catch {}
  try { process.kill(-server.pid, "SIGKILL"); } catch { try { server.kill("SIGKILL"); } catch {} }
}

const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`\nUNBLOCK CHECK: ${results.length - fails} PASS · ${fails} FAIL`);
process.exit(fails ? 1 : 0);
