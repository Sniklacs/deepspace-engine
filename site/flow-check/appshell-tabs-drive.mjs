// ============================================================================
// APPSHELL TABS DRIVE — the last eject door, on glass, 412×915, against
// the REAL AppShell mounted by the dev harness
// (src/harness/appshell-harness.tsx; state built by newGame+advance,
// the server read path itself; the tab region wrapped in the SAME
// StageBoundary play.tsx now wraps it in — same component, same
// keying, same Back wiring):
//
//   throw   — the troops tab's child throws at render (a rig stand-in
//     for a scarred tab record): the boundary's fallback face must
//     stand INSIDE the shell — ribbon + bottom nav alive, #root never
//     empty — Try Again re-catches while the record is still scarred
//     and recovers once it heals, and Back leaves for the Cradle.
//   healthy — the REAL TroopsTab over the healed state, through the
//     wrap: renders, answers a tap, and the bottom nav switches tabs
//     and back with no fallback ever standing and no page errors.
//
// Run: cd site && bun flow-check/appshell-tabs-drive.mjs
// ============================================================================
import { spawn } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { launchChrome, CDP, attachPage, evaluate, screenshot, emulate, tap as libTap, sleep } from "./lib.mjs";

process.env.FLOW_PORT = process.env.FLOW_PORT || "4736";
process.env.FLOW_CDP_PORT = process.env.FLOW_CDP_PORT || "9578";
const SITE_DIR = new URL("..", import.meta.url).pathname;
const SHOTS = new URL("./shots-appshell-tabs/", import.meta.url).pathname;
const PORT = Number(process.env.FLOW_PORT);
const BASE = `http://127.0.0.1:${PORT}`;
const WORLD_ENV = { WORLD_ID: "draconians-world", WORLD_NAME: "The Ashen Wastes", RACE_LOCK: "draconians", WORLD_TAGLINE: "test", DEBUG_WORLD: "true" };
const PROFILE = "/home/hatch/workspace/.flow-profile-appshell";
const W = 412, H = 915;

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`[appshell] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
}
let shotIdx = 0;
let page = null;
async function shot(name) {
  shotIdx += 1;
  const p = `${SHOTS}${String(shotIdx).padStart(2, "0")}-${name}.png`;
  try { await screenshot(page, p); } catch {}
  return p;
}
const T = async (x, y) => { try { await libTap(page, x, y); } catch { await sleep(1200); await libTap(page, x, y); } };
const ev = (expr, awaitPromise = false) => evaluate(page, expr, awaitPromise);
const rectOf = (sel) => ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, top: r.top, left: r.left }; })()`);
const tapTestId = async (id) => {
  const r = await rectOf(`[data-testid="${id}"]`);
  if (r && r.x >= 0 && r.x <= W && r.y >= 0 && r.y <= H) { await T(r.x, r.y); return true; }
  // off-strip nav buttons: a DOM click is the same verb the tap fires
  return ev(`(() => { const el = document.querySelector('[data-testid="${id}"]'); if (!el) return false; el.click(); return true; })()`);
};
const calls = () => ev(`window.__calls`);
const errors = async () => ((await ev(`window.__errors`)) ?? []).filter((e) => !/WebSocket closed/.test(e));
async function waitFor(fn, timeoutMs, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn().catch(() => null);
    if (v) return v;
    await sleep(400);
  }
  console.log(`[appshell] waitFor TIMEOUT: ${label}`);
  return null;
}
async function goto(mode) {
  await page.send("Page.navigate", { url: `${BASE}/appshell-harness.html?mode=${mode}` });
  await sleep(600);
}

// --- boot -------------------------------------------------------------------
await mkdir(SHOTS, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });
const vite = spawn("bun", ["x", "vite", "dev", "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], { cwd: SITE_DIR, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...WORLD_ENV } });
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${BASE}/appshell-harness.html`); up = r.status === 200; } catch { await sleep(1000); } }
if (!up) { console.log("[appshell] FAIL — vite dev never came up"); vite.kill(); process.exit(1); }

const { proc: chromeProc, wsUrl } = await launchChrome(PROFILE);
const browser = await CDP.connect(wsUrl);
page = await attachPage(browser, "about:blank");
await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__errors = []; window.addEventListener('error', (e) => window.__errors.push(String(e.message || e.error || 'error'))); window.addEventListener('unhandledrejection', (e) => window.__errors.push('unhandledrejection: ' + String(e.reason)));` });
await emulate(page, { width: W, height: H, dpr: 2.625 });

try {
  // --- leg 1: a tab window throws — the fallback stands INSIDE the shell ----
  await goto("throw");
  const fb = await waitFor(() => rectOf('[data-testid="stage-boundary-fallback"]'), 30000, "tab fallback stands");
  check("throw: the boundary's fallback face stands where the tab fell", !!fb);
  const fbStage = await ev(`document.querySelector('[data-testid="stage-boundary-fallback"]')?.dataset.stage`);
  check("throw: the fallback names its window", fbStage === "tab-troops", String(fbStage));
  const rootChildren = await ev(`document.getElementById('root')?.children.length ?? -1`);
  check("throw: #root never empties — no ejection", rootChildren > 0, `root children=${rootChildren}`);
  const shellUp = await ev(`!!document.querySelector('.app-shell') && !!document.querySelector('[data-testid="bottom-nav"]')`);
  check("throw: the shell stands around the fallen window (frame + bottom nav alive)", shellUp === true);
  await shot("throw-fallback-in-shell");

  // Try Again while the record is still scarred: re-catch, face stands again
  await tapTestId("stage-boundary-retry");
  await sleep(1200);
  const fb2 = await rectOf('[data-testid="stage-boundary-fallback"]');
  check("throw: Try Again re-catches while the record is still scarred — the face stands again", !!fb2);

  // The record heals (the flag drops, as a healed read stands the tab back up)
  await ev(`window.__throwArmed = false`);
  await tapTestId("stage-boundary-retry");
  await sleep(1200);
  const standing = await rectOf('[data-testid="harness-standing-face"]');
  const fbGone = await rectOf('[data-testid="stage-boundary-fallback"]');
  check("throw: once healed, Try Again stands the tab back up", !!standing && !fbGone);
  await shot("throw-recovered");

  // --- leg 2: the same throw, out the Back door ------------------------------
  await goto("throw");
  const fb3 = await waitFor(() => rectOf('[data-testid="stage-boundary-fallback"]'), 30000, "tab fallback stands (2nd)");
  check("back: the fallback stands again on a fresh mount", !!fb3);
  await tapTestId("stage-boundary-back");
  await sleep(800);
  const marker = await rectOf('[data-testid="harness-tab-marker"]');
  const cs = await calls();
  const sw = cs.find((c) => c.verb === "switch");
  check("back: the Back door leaves the fallen window for the Cradle", !!marker && !!sw && sw.args === "colony", JSON.stringify(sw ?? null));
  const shellUp2 = await ev(`!!document.querySelector('.app-shell') && !!document.querySelector('[data-testid="bottom-nav"]')`);
  check("back: the shell still stands after the leave", shellUp2 === true);
  await shot("back-to-cradle");

  // --- leg 3: the healthy path — the real TroopsTab through the wrap ---------
  await goto("healthy");
  const troops = await waitFor(() => rectOf('[data-testid="troops-tab"]'), 30000, "troops tab mounts");
  check("healthy: the real TroopsTab renders through the wrap", !!troops);
  const noFb = await rectOf('[data-testid="stage-boundary-fallback"]');
  check("healthy: no fallback stands on the healthy path", !noFb);
  await shot("healthy-troops-tab");
  await tapTestId("troops-war-room-door");
  await sleep(600);
  const cs2 = await calls();
  check("healthy: a tap inside the wrapped tab fires its real verb", cs2.some((c) => c.verb === "openWarRoom"), JSON.stringify(cs2.slice(-3)));
  await tapTestId("nav-colony");
  await sleep(800);
  const marker2 = await rectOf('[data-testid="harness-tab-marker"]');
  check("healthy: the bottom nav switches away clean", !!marker2);
  await tapTestId("nav-troops");
  await sleep(800);
  const troops2 = await rectOf('[data-testid="troops-tab"]');
  const noFb2 = await rectOf('[data-testid="stage-boundary-fallback"]');
  check("healthy: switching back remounts the tab clean — no stale fallback", !!troops2 && !noFb2);
  const errs = await errors();
  check("healthy: zero page errors across the healthy journey", (errs ?? []).length === 0, (errs ?? []).join(" | ").slice(0, 160));
} finally {
  const failed = results.filter((r) => !r.ok);
  console.log(`[appshell] ${results.length - failed.length}/${results.length} legs PASS`);
  try { await browser.close(); } catch {}
  try { chromeProc.kill(); } catch {}
  vite.kill();
  process.exit(failed.length ? 1 : 0);
}
